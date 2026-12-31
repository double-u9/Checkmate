'use client';
import { Chess, type Square } from 'chess.js';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Rating, Side } from '@/core/types';
import { PIECE_NAME } from '@/core/board';
import { CSS_CAMERA, ground, project, TALL, under } from '@/core/view3d';
import { Solid, type SolidHandle } from './Solid';
import { isCalm, useSettings, type BoardTheme } from '@/lib/settings';
import { Badge, Piece } from './Badge';
import { RATING_LABEL } from './art';

export interface Arrow { from: string; to: string; kind: 'best' | 'threat' | 'play' | 'plan'; /** Its place in a plan. */ n?: number }
interface Props {
  fen: string;
  flipped?: boolean;
  /** Which side's pieces may be moved. */
  movable?: Side | 'both' | null;
  onMove?: (from: string, to: string, promotion?: string) => void;
  last?: { from: string; to: string } | null;
  badge?: { square: string; rating: Rating } | null;
  arrows?: Arrow[];
  marks?: Record<string, string>;
  /** Replaces normal play: a tap on any square is reported as is (used by the editor). */
  onSquare?: (square: string) => void;
  label?: string;
  /** White's chances, 0 to 100. The light and the cracks follow them. */
  mood?: number;
  /** Moves in on a Brilliant, a Blunder and a mate. */
  camera?: boolean;
  /** Everything at a fifth of the speed. */
  slow?: boolean;
  /** In the fog, the only squares that are shown. */
  sight?: Set<string>;
  /** Moves that the ordinary rules do not know, such as castling in Chess960. */
  more?: { from: string; to: string }[];
  /** May be shown as a solid board, when the reader chose that. */
  solid?: boolean;
  /** A look other than the reader's own. */
  look?: BoardTheme;
  children?: React.ReactNode;
}

interface Man { id: number; code: string; sq: string }
const FILES = 'abcdefgh';
let nextId = 1;

function placement(fen: string): Record<string, string> {
  const out: Record<string, string> = {};
  fen.split(' ')[0].split('/').forEach((row, r) => {
    let f = 0;
    for (const c of row) {
      if (/\d/.test(c)) f += Number(c);
      else { out[FILES[f] + (8 - r)] = c; f++; }
    }
  });
  return out;
}

/** Keeps each piece's identity from one position to the next, so that it slides instead of jumping. */
function follow(prev: Man[], fen: string): Man[] {
  const now = placement(fen);
  const left = { ...now };
  const kept: Man[] = [], loose: Man[] = [];
  for (const m of prev) {
    if (left[m.sq] === m.code) { kept.push(m); delete left[m.sq]; } else loose.push(m);
  }
  const far = (a: string, b: string) => Math.abs(a.charCodeAt(0) - b.charCodeAt(0)) + Math.abs(Number(a[1]) - Number(b[1]));
  for (const [sq, code] of Object.entries(left)) {
    const from = loose.filter((m) => m.code === code).sort((a, b) => far(a.sq, sq) - far(b.sq, sq))[0]
      ?? (/[18]/.test(sq[1]) || /[18]/.test(loose[0]?.sq[1] ?? '') ? loose.find((m) => m.code.toLowerCase() === 'p' && (m.code === 'P') === (code < 'a')) : undefined);
    if (from) { loose.splice(loose.indexOf(from), 1); kept.push({ id: from.id, code, sq }); }
    else kept.push({ id: nextId++, code, sq });
  }
  return kept.sort((a, b) => a.id - b.id);
}

export function describeSquare(sq: string, code?: string) {
  return code ? `${sq}, ${code < 'a' ? 'white' : 'black'} ${PIECE_NAME[code.toLowerCase()]}` : `${sq}, empty`;
}

export function Board({ fen, flipped = false, movable = null, onMove, last, badge, arrows = [], marks = {}, onSquare, label = 'Chess board', mood, camera, slow, sight, look, solid, more, children }: Props) {
  const { theme, coords, mood: feels, view } = useSettings();
  const [broken, setBroken] = useState(false), deep = !!solid && view === 'solid' && !onSquare && !broken;
  const hands = useRef<SolidHandle>(null);
  const root = useRef<HTMLDivElement>(null);
  const [men, setMen] = useState<Man[]>(() => follow([], fen));
  const [shown, setShown] = useState(fen);
  // Counts the positions shown, so that the same effect can play twice in a row.
  const [beat, setBeat] = useState(0);
  const [taken, setTaken] = useState<Man | null>(null);
  if (shown !== fen) {
    const next = follow(men, fen);
    const gone = men.filter((m) => !next.some((n) => n.id === m.id));
    setShown(fen); setMen(next); setBeat(beat + 1);
    // One man missing is a capture. More than that is a jump to another part of the game.
    setTaken(gone.length === 1 && men.length - next.length === 1 ? gone[0] : null);
  }

  const [picked, setPicked] = useState<string | null>(null);
  const [focus, setFocus] = useState('e2');
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);
  const [drag, setDrag] = useState<{ sq: string; over: string | null } | null>(null);
  const [pickedAt, setPickedAt] = useState(fen);
  if (pickedAt !== fen) { setPickedAt(fen); setPicked(null); setPromo(null); setDrag(null); }

  const pieces = useMemo(() => placement(fen), [fen]);
  const turn = fen.split(' ')[1] as Side;
  const game = useMemo(() => { try { return new Chess(fen, { skipValidation: !/K.*k|k.*K/.test(fen.split(' ')[0]) }); } catch { return null; } }, [fen]);
  const canMove = (sq: string) => {
    const p = pieces[sq];
    if (!p || !movable || !onMove || !game) return false;
    const side = p < 'a' ? 'w' : 'b';
    return side === turn && (movable === 'both' || movable === side);
  };
  const targets = useMemo(() => {
    if (!picked || !game) return new Map<string, boolean>();
    return new Map(game.moves({ square: picked as Square, verbose: true }).map((m) => [m.to as string, !!m.captured] as [string, boolean]).concat((more ?? []).filter((m) => m.from === picked).map((m) => [m.to, !!pieces[m.to]])));
  }, [picked, game, more, pieces]);
  const mated = !onSquare && !!last && !!game?.isCheckmate();
  const see = (sq: string) => !sight || sight.has(sq);
  const inCheck = game?.inCheck() ? Object.keys(pieces).find((s) => pieces[s] === (turn === 'w' ? 'K' : 'k')) : undefined, checked = inCheck && see(inCheck) ? inCheck : undefined;

  const at = (sq: string) => {
    const f = FILES.indexOf(sq[0]), r = 8 - Number(sq[1]);
    return flipped ? { x: 7 - f, y: 7 - r } : { x: f, y: r };
  };
  /** The middle of a square on the solid board. */
  const spotOf = (sq: string) => { const { x, y } = at(sq); return { u: (x + 0.5) / 8 - 0.5, v: (y + 0.5) / 8 - 0.5 }; };
  const groundAt = (x: number, y: number) => { const b = root.current!.getBoundingClientRect(); return ground((x - b.left) / b.width - 0.5, (y - b.top) / b.height - 0.5); };
  const squareAt = (x: number, y: number, tall = false): string | null => {
    const b = root.current!.getBoundingClientRect();
    if (deep) {
      const { u, v } = groundAt(x, y), f = Math.floor((u + 0.5) * 8), r = Math.floor((v + 0.5) * 8);
      const flat = f < 0 || f > 7 || r < 0 || r > 7 ? null : flipped ? FILES[7 - f] + (r + 1) : FILES[f] + (8 - r);
      if (!tall || (flat && targets.has(flat))) return flat;
      // Tall pieces hide the square behind them, so a tap on a piece means that piece.
      const mine = men.filter((m) => canMove(m.sq) || targets.has(m.sq)), hit = under((x - b.left) / b.width - 0.5, (y - b.top) / b.height - 0.5, mine.map((m) => ({ ...spotOf(m.sq), code: m.code })));
      return hit < 0 ? flat : mine[hit].sq;
    }
    let f = Math.floor(((x - b.left) / b.width) * 8), r = Math.floor(((y - b.top) / b.height) * 8);
    if (f < 0 || f > 7 || r < 0 || r > 7) return null;
    if (flipped) { f = 7 - f; r = 7 - r; }
    return FILES[f] + (8 - r);
  };

  const attempt = (from: string, to: string) => {
    if (!targets.has(to) && !game?.moves({ square: from as Square, verbose: true }).some((m) => m.to === to) && !more?.some((m) => m.from === from && m.to === to)) return false;
    if (pieces[from]?.toLowerCase() === 'p' && /[18]/.test(to[1])) { setPromo({ from, to }); return true; }
    setPicked(null);
    onMove?.(from, to);
    return true;
  };

  const activate = (sq: string) => {
    if (onSquare) return onSquare(sq);
    if (picked && picked !== sq && attempt(picked, sq)) return;
    setPicked(picked === sq || !canMove(sq) ? null : sq);
  };

  // One pointer handler serves tap-tap and drag, on touch and with a mouse.
  const press = useRef<{ sq: string; x: number; y: number; moved: boolean; was: string | null } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    swallow.current = false;
    zoom.current?.cancel();
    if (e.button !== 0 || promo || onSquare) return;
    const sq = squareAt(e.clientX, e.clientY, true);
    // A tap on the rook finishes castling when the king was picked first.
    if (!sq || !canMove(sq) || more?.some((m) => m.from === picked && m.to === sq)) return;
    press.current = { sq, x: e.clientX, y: e.clientY, moved: false, was: picked };
    root.current!.setPointerCapture(e.pointerId);
    setPicked(sq);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const p = press.current;
    if (!p) return;
    if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6) return;
    p.moved = true;
    const man = root.current!.querySelector<HTMLElement>(`[data-man="${p.sq}"]`);
    const b = root.current!.getBoundingClientRect();
    if (deep) { const g = groundAt(e.clientX, e.clientY), held = men.find((m) => m.sq === p.sq); if (held) hands.current?.hold(held.id, g.u, g.v); }
    else if (man) {
      const lift = e.pointerType === 'touch' ? b.width / 14 : 0;
      man.style.transform = `translate(${((e.clientX - b.left) / b.width) * 800 - 50}%, ${((e.clientY - b.top - lift) / b.height) * 800 - 50}%) scale(1.18)`;
    }
    const over = squareAt(e.clientX, e.clientY);
    if (!drag || drag.over !== over) setDrag({ sq: p.sq, over });
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const p = press.current;
    press.current = null;
    if (!p) return;
    const man = root.current!.querySelector<HTMLElement>(`[data-man="${p.sq}"]`);
    if (man) { const { x, y } = at(p.sq); man.style.transform = `translate(${x * 100}%, ${y * 100}%)`; }
    dropped.current = p.moved;
    // A dropped piece settles from where it was let go.
    if (deep) setTimeout(() => hands.current?.hold(null), 40);
    setDrag(null);
    if (e.type === 'pointercancel') return setPicked(null);
    if (p.moved) {
      const to = squareAt(e.clientX, e.clientY);
      if (to && to !== p.sq) attempt(p.sq, to);
    } else if (p.was === p.sq) setPicked(null);
    swallow.current = true;
  };
  const swallow = useRef(false);

  // The piece that just moved: knights jump, a Brilliant one rises, a dropped one settles.
  const dropped = useRef(false), zoom = useRef<Animation | null>(null);
  const landed = last?.to, struck = !!taken, king = checked, hero = badge?.rating === 'brilliant';
  useLayoutEffect(() => {
    const set = dropped.current;
    dropped.current = false; zoom.current?.cancel();
    if (!beat || !landed || isCalm()) return;
    if (slow || (camera && (hero || mated || badge?.rating === 'blunder'))) zoom.current = closeUp(root.current!, at(landed), slow ? 1.7 : 1.32, slow ? 4600 : hero ? 1500 : 1150);
    const el = root.current?.querySelector<HTMLElement>(`[data-man="${landed}"]`);
    const code = el?.dataset.code?.toLowerCase();
    if (!el) return;
    const art = el.firstElementChild!;
    if (slow) { art.animate([{ transform: 'none' }, { transform: 'scale(1.3)', offset: 0.5 }, { transform: 'scale(1.25)', offset: 0.85 }, { transform: 'none' }], { duration: 2050, easing: 'ease-in-out' }); return; }
    if (code === 'r') root.current!.animate([0, 1.1, -0.7, 0.35, 0].map((y) => ({ translate: `0 ${y}%` })), { duration: 300, delay: 170, easing: 'ease-out' });
    if (set) art.animate([{ transform: 'scale(1.18)' }, { transform: 'scale(.94)', offset: 0.6 }, { transform: 'none' }], { duration: 180, easing: 'ease-out' });
    else if (code === 'n') art.animate([{ transform: 'none' }, { transform: 'translateY(-46%) scale(1.22) rotate(-7deg)', offset: 0.45 }, { transform: 'translateY(4%) scale(1.08, .9)', offset: 0.8 }, { transform: 'none' }], { duration: 340, easing: 'ease-in-out' });
    else art.animate([{ transform: 'none' }, { transform: 'scale(1.12)', offset: 0.4 }, { transform: 'scale(1.06, .95)', offset: 0.75 }, { transform: 'none' }], { duration: 290, easing: 'ease-out' });
    if (hero) art.animate([{ transform: 'none' }, { transform: 'translateY(-10%) scale(1.42)', offset: 0.35 }, { transform: 'none' }], { duration: 760, delay: 230, easing: 'cubic-bezier(.2,.8,.2,1)' });
    // A capture shoves the pieces around it, and a check makes the king flinch.
    const push = (sq: string, frames: Keyframe[], options: KeyframeAnimationOptions) => root.current?.querySelector(`[data-man="${sq}"]`)?.firstElementChild?.animate(frames, options);
    if (struck) for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) {
      if (!dx && !dy) continue;
      const sq = String.fromCharCode(landed.charCodeAt(0) + dx) + (Number(landed[1]) + dy), way = flipped ? -1 : 1;
      push(sq, [{ transform: 'none' }, { transform: `translate(${dx * way * 13}%, ${-dy * way * 13}%) rotate(${dx * way * 9}deg)`, offset: 0.3 }, { transform: `translate(${-dx * way * 3}%, 0)`, offset: 0.7 }, { transform: 'none' }], { duration: 360, delay: 150, easing: 'ease-out' });
    }
    if (king && !mated) push(king, [0, -9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}%) rotate(${x * 0.8}deg)` })), { duration: 420, delay: 200, easing: 'ease-out' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat, landed, hero]);
  // The board holds the pointer while a piece is dragged, so clicks are read here, not on the squares.
  const onClick = (e: React.MouseEvent) => {
    const el = e.target as HTMLElement;
    if (el.closest('.promo') || promo) return;
    if (swallow.current) { swallow.current = false; return; }
    const sq = e.detail === 0 ? el.closest<HTMLElement>('[data-sq]')?.dataset.sq : squareAt(e.clientX, e.clientY, true);
    if (sq) activate(sq);
  };

  const onKey = (e: React.KeyboardEvent) => {
    const step: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    if (e.key === 'Escape') { setPicked(null); setPromo(null); return; }
    const d = step[e.key];
    if (!d) return;
    e.preventDefault(); e.stopPropagation();
    const s = flipped ? -1 : 1;
    const f = Math.max(0, Math.min(7, FILES.indexOf(focus[0]) + d[0] * s)), r = Math.max(1, Math.min(8, Number(focus[1]) + d[1] * s));
    const sq = FILES[f] + r;
    setFocus(sq);
    root.current!.querySelector<HTMLElement>(`[data-sq="${sq}"]`)?.focus();
  };

  const interactive = !!onSquare || (!!movable && !!onMove);
  const rows = flipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
  const cols = flipped ? [...FILES].reverse() : [...FILES];
  const flatSpot = (sq: string) => ({ left: `${at(sq).x * 12.5}%`, top: `${at(sq).y * 12.5}%` });

  const spot = (sq: string) => {
    if (!deep) return flatSpot(sq);
    const { u, v } = spotOf(sq), p = project(u, v, (TALL[pieces[sq]?.toLowerCase()] ?? 0) * 0.09);
    return { left: `${(p.x + 0.5) * 100 - 6.25}%`, top: `${(p.y + 0.5) * 100 - 6.25}%` };
  };
  const solidMen = useMemo(() => (deep ? men.filter((m) => !sight || sight.has(m.sq)).map((m) => { const f = FILES.indexOf(m.sq[0]), r = 8 - Number(m.sq[1]); return { id: m.id, code: m.code, u: ((flipped ? 7 - f : f) + 0.5) / 8 - 0.5, v: ((flipped ? 7 - r : r) + 0.5) / 8 - 0.5 }; }) : []), [deep, men, sight, flipped]);
  const idAt = (sq?: string | null) => (sq ? men.find((m) => m.sq === sq)?.id : undefined);
  const base = (
    <>
      {rows.map((r, y) => (
        <div role={interactive ? 'row' : undefined} className="rank" key={r}>
          {cols.map((f, x) => {
            const sq = f + r;
            const cls = ['sq', (FILES.indexOf(f) + r) % 2 ? 'dark' : 'light'];
            if (last && (last.from === sq || last.to === sq) && see(sq)) cls.push('last');
            if (!see(sq)) cls.push('fogged');
            if (picked === sq) cls.push('picked');
            if (checked === sq) cls.push('checked');
            if (drag?.over === sq && targets.has(sq)) cls.push('over');
            if (targets.has(sq)) cls.push(targets.get(sq) ? 'take' : 'go');
            const inner = (
              <>
                {marks[sq] && <i className="mark" style={{ background: marks[sq] }} />}
                {coords && x === 0 && <b className="rk">{r}</b>}
                {coords && y === 7 && <b className="fl">{f}</b>}
              </>
            );
            return interactive ? (
              <button key={sq} type="button" role="gridcell" data-sq={sq} className={cls.join(' ')} tabIndex={focus === sq ? 0 : -1}
                aria-label={(see(sq) ? describeSquare(sq, pieces[sq]) : `${sq}, in the fog`) + (targets.has(sq) ? ', can move here' : '')} aria-selected={picked === sq}
                onFocus={() => setFocus(sq)}>
                {inner}
              </button>
            ) : <span key={sq} className={cls.join(' ')}>{inner}</span>;
          })}
        </div>
      ))}

      {mood !== undefined && feels && <Mood share={flipped ? 100 - mood : mood} />}
      {beat > 0 && last && last.from !== last.to && pieces[last.to] && see(last.from) && see(last.to) && <i key={`land${beat}`} className="land" data-p={pieces[last.to].toLowerCase()} style={{ ...flatSpot(last.to), ['--turn' as string]: `${Math.atan2(at(last.to).y - at(last.from).y, at(last.to).x - at(last.from).x)}rad` }} aria-hidden><b /></i>}
      {beat > 0 && last && last.from !== last.to && see(last.from) && see(last.to) && <Streak key={`streak${beat}`} a={at(last.from)} b={at(last.to)} />}
      {beat > 0 && checked && !mated && <i key={`alarm${beat}`} className="alarm" style={flatSpot(checked)} aria-hidden />}
      <div className="men" aria-hidden>
        {taken && (() => { const { x, y } = at(taken.sq); return (
          <div key={`cut${beat}`} className="cut" style={{ left: `${x * 12.5}%`, top: `${y * 12.5}%` }}>
            <Piece code={taken.code} /><Piece code={taken.code} /><i />
          </div>
        ); })()}
        {men.filter((m) => see(m.sq)).map((m, i) => {
          const { x, y } = at(m.sq);
          return (
            <div key={m.id} data-man={m.sq} data-code={m.code} className={`man${drag?.sq === m.sq ? ' held' : ''}${mated && m.sq === checked ? ' mated' : ''}`} style={{ ['--i' as string]: i, transform: `translate(${x * 100}%, ${y * 100}%)` }}>
              <Piece code={m.code} />
            </div>
          );
        })}
      </div>

      {arrows.length > 0 && (
        <svg className="arrows" viewBox="0 0 800 800" aria-hidden>
          {arrows.map((a) => <ArrowPath key={`${a.from}${a.to}${a.kind}`} a={at(a.from)} b={at(a.to)} kind={a.kind} />)}
          {arrows.filter((a) => a.n).map((a) => { const p = at(a.to); return <g key={`n${a.n}`} className="plan-n"><circle cx={p.x * 100 + 78} cy={p.y * 100 + 22} r={20} /><text x={p.x * 100 + 78} y={p.y * 100 + 31}>{a.n}</text></g>; })}
        </svg>
      )}

      {badge?.rating === 'blunder' && <Crack key={`crack${beat}`} {...at(badge.square)} />}
    </>
  );

  return (
    <div className="board" data-solid={deep || undefined} data-theme={look ?? theme} data-drag={!!drag || undefined} data-beat={beat ? (beat % 2 ? 'a' : 'b') : '0'} data-slow={slow || undefined} data-hit={mated ? 'mate' : badge?.rating} ref={root} role={interactive ? 'grid' : 'img'}
      aria-label={interactive ? label : `${label}. ${Object.keys(pieces).length} pieces, ${turn === 'w' ? 'White' : 'Black'} to move.`}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onClick={interactive ? onClick : undefined} onKeyDown={interactive ? onKey : undefined}
      data-live={interactive || undefined}>
      {deep ? <><div className="ground" style={{ transform: CSS_CAMERA }}>{base}</div><Solid ref={hands} men={solidMen} flipped={flipped} picked={idAt(picked)} fallen={mated ? idAt(checked) : undefined} slow={slow} onFail={() => setBroken(true)} /></> : base}
      {mated && <div key={`mate${beat}`} className="mate" aria-hidden><b>Checkmate</b></div>}
      {badge && (
        <div key={`${badge.square}${badge.rating}${fen}`} className="stamp" data-r={badge.rating} style={spot(badge.square)}>
          <span className="burst" />
          {hero && <span className="shards" aria-hidden>{Array.from({ length: 12 }, (_, i) => <i key={i} style={{ ['--a' as string]: `${i * 30 + (i % 3) * 7}deg`, ['--d' as string]: `${210 + (i * 67) % 160}%` }} />)}</span>}
          <Badge rating={badge.rating} size={100} />
          <span className="sr" role="status">{RATING_LABEL[badge.rating]}</span>
        </div>
      )}
      {promo && <Promotion white={turn === 'w'} style={{ left: `${at(promo.to).x * 12.5}%`, [at(promo.to).y === 0 ? 'top' : 'bottom']: 0 }}
        up={at(promo.to).y !== 0} onPick={(p) => { setPromo(null); setPicked(null); onMove?.(promo.from, promo.to, p); }} onClose={() => { setPromo(null); setPicked(null); }} />}
      {children}
    </div>
  );
}

/** Moves in on one square and back out. The frame of the board stays where it is. */
function closeUp(el: HTMLElement, { x, y }: { x: number; y: number }, most: number, ms: number) {
  const ox = (x + 0.5) * 12.5, oy = (y + 0.5) * 12.5, frames: Keyframe[] = [];
  for (let k = 0; k <= 24; k++) {
    const t = k / 24, way = t < 0.4 ? t / 0.4 : t > 0.75 ? (1 - t) / 0.25 : 1, s = 1 + (most - 1) * way * way * (3 - 2 * way), cut = 1 - 1 / s;
    frames.push({ transform: `scale(${s})`, transformOrigin: `${ox}% ${oy}%`, clipPath: `inset(${oy * cut}% ${(100 - ox) * cut}% ${(100 - oy) * cut}% ${ox * cut}%)` });
  }
  return el.animate(frames, { duration: ms, delay: 60 });
}

/** Light falls on the side that is winning. The edge of the other side goes dark and cracks, deeper as it gets worse. */
function Mood({ share }: { share: number }) {
  const side = (bottom: boolean) => {
    const own = bottom ? share : 100 - share, bad = Math.max(0, (50 - own) / 50);
    return (
      <div className="mood" key={bottom ? 'b' : 't'} data-at={bottom ? 'bottom' : 'top'}>
        <i style={{ opacity: Math.min(1, bad * 1.15) }} /><b style={{ opacity: Math.max(0, (own - 50) / 50) }} />
        <svg viewBox="0 0 800 800">{WEAR.map((d, n) => <g key={n} style={{ opacity: bad > [0.3, 0.55, 0.8][n] ? 1 : 0 }}><path d={d} className="glint" transform="translate(2 2)" /><path d={d} /></g>)}</svg>
      </div>
    );
  };
  return <div className="moods" aria-hidden>{side(true)}{side(false)}</div>;
}
/** Three layers of cracks from the lower edge upwards. */
const WEAR = [[130, 610], [330, 760], [40, 470]].map((starts, n) => starts.map((x0, i) => {
  let x = x0, y = 804, d = `M${x} ${y}`;
  for (let k = 0; k < 3 + n * 2; k++) {
    const r = ((x0 * 7 + k * 53 + n * 31) % 19) / 19;
    x += (r - 0.5) * 74; y -= 26 + ((x0 + k * 37) % 30); d += `L${x.toFixed(0)} ${y.toFixed(0)}`;
    if (k === 1 + n) d += `l${i ? 34 : -38} ${-18 - r * 20}l${i ? 20 : -14} -24M${x.toFixed(0)} ${y.toFixed(0)}`;
  }
  return d;
}).join(''));

/** The path of the last move, which burns out behind the piece. */
function Streak({ a, b }: { a: { x: number; y: number }; b: { x: number; y: number } }) {
  const dx = b.x - a.x, dy = b.y - a.y;
  return <i className="streak" aria-hidden style={{ left: `${a.x * 12.5 + 6.25}%`, top: `${a.y * 12.5 + 6.25}%`, width: `${Math.hypot(dx, dy) * 12.5}%`, rotate: `${Math.atan2(dy, dx)}rad` }}><b /></i>;
}

/** A Blunder breaks the board, from the square where it happened to the edges. */
function Crack({ x, y }: { x: number; y: number }) {
  const cx = x * 100 + 50, cy = y * 100 + 50;
  const lines = Array.from({ length: 9 }, (_, i) => {
    let a = (i / 9) * Math.PI * 2 + ((x * 3 + y * 5) % 7) / 7, d = `M${cx} ${cy}`, px = cx, py = cy;
    for (let k = 0; k < 9; k++) {
      const len = 50 + ((i * 37 + k * 53) % 80), turn = (((i * 29 + k * 71) % 17) / 17 - 0.5) * 1.1;
      px += Math.cos(a + turn) * len; py += Math.sin(a + turn) * len; a += turn * 0.12;
      d += `L${px.toFixed(0)} ${py.toFixed(0)}`;
    }
    return d;
  });
  return (
    <svg className="crack" viewBox="0 0 800 800" aria-hidden>
      {lines.map((d, i) => <g key={i}><path d={d} pathLength={1} className="glint" transform="translate(3 3)" /><path d={d} pathLength={1} style={{ strokeWidth: i % 3 ? 5 : 10 }} /></g>)}
    </svg>
  );
}

function ArrowPath({ a, b, kind }: { a: { x: number; y: number }; b: { x: number; y: number }; kind: Arrow['kind'] }) {
  const x1 = a.x * 100 + 50, y1 = a.y * 100 + 50, x2 = b.x * 100 + 50, y2 = b.y * 100 + 50;
  const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
  const knight = Math.abs(dx * dy) === 20000;
  const w = 12, head = 46;
  if (knight) {
    // Knights turn a corner: long leg first.
    const cx = Math.abs(dx) > Math.abs(dy) ? x2 : x1, cy = Math.abs(dx) > Math.abs(dy) ? y1 : y2;
    const ux = Math.sign(x2 - cx), uy = Math.sign(y2 - cy), sx = Math.sign(cx - x1), sy = Math.sign(cy - y1);
    const ex = x2 - ux * 30, ey = y2 - uy * 30;
    return (
      <g className={`arrow ${kind}`}>
        <path d={`M${x1 + sx * 24} ${y1 + sy * 24}L${cx} ${cy}L${ex} ${ey}`} fill="none" strokeWidth={w * 2} strokeLinejoin="miter" />
        <path className="tip" d={`M${x2 + ux * 14} ${y2 + uy * 14}L${ex + uy * 32} ${ey + ux * 32}L${ex - uy * 32} ${ey - ux * 32}z`} />
      </g>
    );
  }
  const ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
  const s = [x1 + ux * 28, y1 + uy * 28], e = [x2 + ux * 6, y2 + uy * 6], n = [e[0] - ux * head, e[1] - uy * head];
  const p = (o: number[], k: number) => `${o[0] + nx * k} ${o[1] + ny * k}`;
  return (
    <g className={`arrow ${kind}`}>
      <path className="tip" d={`M${p(s, w)}L${p(n, w)}L${p(n, 32)}L${e[0]} ${e[1]}L${p(n, -32)}L${p(n, -w)}L${p(s, -w)}z`} />
    </g>
  );
}

function Promotion({ white, style, up, onPick, onClose }: { white: boolean; style: React.CSSProperties; up: boolean; onPick: (p: string) => void; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { ref.current?.querySelector('button')?.focus(); }, []);
  useEffect(() => {
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const t = setTimeout(() => document.addEventListener('pointerdown', away));
    return () => { clearTimeout(t); document.removeEventListener('pointerdown', away); };
  }, [onClose]);
  const list = up ? ['n', 'b', 'r', 'q'] : ['q', 'r', 'b', 'n'];
  return (
    <div className="promo" ref={ref} style={style} role="dialog" aria-label="Choose the new piece">
      {list.map((p) => (
        <button key={p} type="button" aria-label={PIECE_NAME[p]} onClick={() => onPick(p)}><Piece code={white ? p.toUpperCase() : p} /></button>
      ))}
    </div>
  );
}
