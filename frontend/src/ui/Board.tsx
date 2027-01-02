'use client';
import { Chess, type Square } from 'chess.js';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import type { Rating, Side } from '@/core/types';
import { PIECE_NAME } from '@/core/board';
import { CSS_CAMERA, ground, project, TALL, under } from '@/core/view3d';
import { Solid, type SolidHandle } from './Solid';
import { isCalm, useSettings, type BoardTheme } from '@/lib/settings';
import { wakeSound } from '@/lib/sound';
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
  /** A game with little time: pieces travel faster. */
  swift?: boolean;
  /** A look other than the reader's own. */
  look?: BoardTheme;
  children?: React.ReactNode;
}

interface Man { id: number; code: string; sq: string }
/** Lets go of a piece that was on its way down. */
function unhand(board: HTMLElement | null) {
  const man = board?.querySelector<HTMLElement>('.man[data-held]'), art = man?.firstElementChild as SVGElement | undefined;
  if (man) delete man.dataset.held;
  if (art) art.style.transition = '';
}
/** A piece in the hand. */
interface Press {
  id: number; sq: string; man: HTMLElement | null; art: SVGElement | null; /** Its size when it was picked up, and the moment. */ size: number; t0: number; touch: boolean;
  /** Where the finger is, and where it came down. */
  x: number; y: number; x0: number; y0: number;
  /** From the finger to the middle of the square, in squares. */
  dx: number; dy: number;
  /** When it left its place, or 0 while it may still be a tap. */
  gone: number; was: string | null; over: string | null; reach: number;
  /** Its square is marked as chosen. */
  shown: boolean;
  /** Where the board is. The page does not scroll while a piece is held, so this is read once. */
  box: DOMRect;
}
const FILES = 'abcdefgh';
const clock = () => performance.now();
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

export function Board({ fen, flipped = false, movable = null, onMove, last, badge, arrows = [], marks = {}, onSquare, label = 'Chess board', mood, camera, slow, sight, look, solid, swift, more, children }: Props) {
  const { theme, coords, mood: feels, view } = useSettings();
  const [broken, setBroken] = useState(false), deep = !!solid && view === 'solid' && !onSquare && !broken;
  const hands = useRef<SolidHandle>(null);
  const root = useRef<HTMLDivElement>(null);
  const [men, setMen] = useState<Man[]>(() => follow([], fen));
  const [shown, setShown] = useState(fen);
  // Counts the positions shown, so that the same effect can play twice in a row.
  const [beat, setBeat] = useState(0);
  const [taken, setTaken] = useState<Man | null>(null);
  /** How the last move came about: dropped by hand, tapped here, or played by the other side. */
  const [how, setHow] = useState<{ from: string; by: 'hand' | 'tap' } | null>(null), [felt, setFelt] = useState<'hand' | 'tap' | 'far'>('far');
  /** The rook that castled, and a pawn that became something else. */
  const [tail, setTail] = useState<string | null>(null), [grown, setGrown] = useState<string | null>(null);
  if (shown !== fen) {
    const next = follow(men, fen);
    const gone = men.filter((m) => !next.some((n) => n.id === m.id));
    setShown(fen); setMen(next); setBeat(beat + 1);
    // One man missing is a capture. More than that is a jump to another part of the game.
    setTaken(gone.length === 1 && men.length - next.length === 1 ? gone[0] : null);
    const was = new Map(men.map((m) => [m.id, m])), went = next.filter((m) => was.get(m.id)?.sq !== m.sq), king = went.find((m) => m.code.toLowerCase() === 'k'), rook = went.find((m) => m.code.toLowerCase() === 'r');
    setTail(went.length === 2 && king && rook && men.length === next.length && king.code < 'a' === rook.code < 'a' ? rook.sq : null);
    setGrown(went.length === 1 && was.get(went[0].id)?.code.toLowerCase() === 'p' && went[0].code.toLowerCase() !== 'p' ? went[0].sq : null);
    setFelt(how && last?.from === how.from ? how.by : 'far'); setHow(null);
  }

  const press = useRef<Press | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [focus, setFocus] = useState('e2');
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);
  /** The choice outlived the touch that made it. Until then the board's own touch rules stay as they are, as changing them is slow. */
  const [fixed, setFixed] = useState(false);
  if (fixed && !picked) setFixed(false);
  const stand = `${fen} ${movable ?? ''}`, [pickedAt, setPickedAt] = useState(stand);
  if (pickedAt !== stand) { setPickedAt(stand); setPicked(null); setPromo(null); }
  // A board that was yours to play stays the same board while the other side thinks.
  const [seat, setSeat] = useState<Side | 'both' | null>(null);
  if (movable && onMove && movable !== seat) setSeat(movable);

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
  const boxOf = () => press.current?.box ?? root.current!.getBoundingClientRect();
  const groundAt = (x: number, y: number) => { const b = boxOf(); return ground((x - b.left) / b.width - 0.5, (y - b.top) / b.height - 0.5); };
  const squareAt = (x: number, y: number, tall = false): string | null => {
    const b = boxOf();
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

  const legal = (from: string, to: string) => targets.has(to) || !!game?.moves({ square: from as Square, verbose: true }).some((m) => m.to === to) || !!more?.some((m) => m.from === from && m.to === to);
  const promotes = (from: string, to: string) => pieces[from]?.toLowerCase() === 'p' && /[18]/.test(to[1]);
  const attempt = (from: string, to: string) => {
    if (!legal(from, to)) return false;
    if (promotes(from, to)) { setPromo({ from, to }); return true; }
    setPicked(null); setHow({ from, by: 'tap' });
    onMove?.(from, to);
    return true;
  };

  const activate = (sq: string) => {
    if (onSquare) return onSquare(sq);
    if (picked && picked !== sq && attempt(picked, sq)) return;
    setPicked(picked === sq || !canMove(sq) ? null : sq); setFixed(true);
  };

  /* One pointer handler serves tap-tap and drag, on touch and with a mouse.
     While a piece is in the hand nothing is drawn by React: the piece and the mark under it are moved directly. */
  const swallow = useRef(false), aim = useRef<HTMLElement>(null), frame = useRef(0);
  /** A drop that has landed on screen and is about to be played. */
  const pending = useRef(false), homeward = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** The newest values, for work that starts now and ends a moment later. */
  const now = useRef({ fen, movable, onMove, flipped });
  const place = (sq: string) => { const { x, y } = at(sq); return `translate(${x * 100}%, ${y * 100}%)`; };
  const manAt = (sq: string) => root.current!.querySelector<HTMLElement>(`[data-man="${sq}"]`);
  const pointAt = (sq: string | null, good = false) => {
    const el = aim.current; if (!el) return;
    if (!sq) { delete el.dataset.on; return; }
    el.style.transform = place(sq); el.dataset.on = good ? 'yes' : 'no';
  };
  /** Puts the piece where the finger is. The distance at which it was picked up closes during the first moments. */
  const carry = () => {
    const h = press.current; if (!h || !root.current) return;
    const b = h.box, k = h.gone ? Math.max(0, 1 - (clock() - h.gone) / 110) ** 2 : 1;
    const x = ((h.x - b.left) / b.width) * 8 + h.dx * k, y = ((h.y - b.top) / b.height) * 8 + h.dy * k;
    if (deep) { const g = groundAt(b.left + (x / 8) * b.width, b.top + ((y - (h.touch ? 0.55 : 0)) / 8) * b.height), m = men.find((q) => q.sq === h.sq); if (m) hands.current?.hold(m.id, g.u, g.v); }
    else if (h.man) h.man.style.transform = `translate(${(x - 0.5) * 100}%, ${(y - 0.5) * 100}%)`;
    // It grows from the very first frame, by the clock, so that a slow phone skips and does not lag.
    const q = isCalm() ? 1 : Math.min(1, (clock() - h.t0 + 26) / 120), e = 1 - (1 - q) ** 3, [big, high] = h.touch ? [1.75, -66] : [1.16, -7];
    if (h.art) h.art.style.transform = `translateY(${high * e}%) scale(${h.size + (big - h.size) * e})`;
    cancelAnimationFrame(frame.current);
    if (q < 1 || (h.gone && k > 0)) frame.current = requestAnimationFrame(carry);
  };
  /** Opens the hand. What happens to the piece is up to the caller. */
  const release = () => {
    const h = press.current; press.current = null; cancelAnimationFrame(frame.current);
    if (h?.man) delete h.man.dataset.held;
    if (h?.art) h.art.style.transition = '';
    if (root.current) delete root.current.dataset.drag;
    pointAt(null);
    return h;
  };
  /** Every piece goes back to the square it stands on. */
  const settle = (ms: number) => {
    hands.current?.hold(null);
    root.current?.querySelectorAll<HTMLElement>('.man').forEach((el) => {
      const art = el.firstElementChild as SVGElement; if (art.style.transform) art.style.transform = '';
      const to = place(el.dataset.man!); if (el.style.transform === to) return;
      el.style.transition = `transform ${ms}ms cubic-bezier(.2, .8, .2, 1)`; el.style.transform = to;
    });
  };
  const choose = (h: Press) => { if (!h.shown) { h.shown = true; setPicked(h.sq); } };
  const onPointerDown = (e: React.PointerEvent) => {
    // A second finger does not disturb the piece in the hand.
    if (press.current || pending.current) return;
    swallow.current = false;
    zoom.current?.cancel();
    if (e.button !== 0 || promo || onSquare) return;
    const sq = squareAt(e.clientX, e.clientY, true);
    // A tap on the rook finishes castling when the king was picked first.
    if (!sq || !canMove(sq) || more?.some((m) => m.from === picked && m.to === sq)) return;
    const b = root.current!.getBoundingClientRect(), { x, y } = at(sq), man = manAt(sq), touch = e.pointerType !== 'mouse';
    // On the solid board a tall piece is grabbed by its head, which is not over its square.
    press.current = { id: e.pointerId, sq, man, art: (man?.firstElementChild as SVGElement) ?? null, size: picked === sq ? 1.07 : 1, t0: clock(), touch, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, dx: x + 0.5 - ((e.clientX - b.left) / b.width) * 8, dy: y + 0.5 - ((e.clientY - b.top) / b.height) * 8, gone: 0, was: picked, over: sq, shown: picked === sq, box: b, reach: touch ? Math.max(9, b.width / 34) : 4 };
    clearTimeout(homeward.current);
    if (man) { man.style.transition = ''; man.dataset.held = touch ? 'touch' : 'mouse'; }
    if (press.current.art) press.current.art.style.transition = 'none';
    root.current!.dataset.drag = '';
    carry();
    root.current!.setPointerCapture(e.pointerId);
    // The lift is on screen first. The squares it may go to are drawn one frame later.
    const h = press.current; if (picked !== sq) requestAnimationFrame(() => setTimeout(() => { if (press.current === h) choose(h); }));
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const h = press.current;
    if (!h || e.pointerId !== h.id) return;
    h.x = e.clientX; h.y = e.clientY;
    // A wheel can move the page under a mouse.
    if (!h.touch) h.box = root.current!.getBoundingClientRect();
    if (!h.gone) { if (Math.hypot(h.x - h.x0, h.y - h.y0) < h.reach) { carry(); return; } h.gone = clock(); }
    carry();
    const over = squareAt(e.clientX, e.clientY);
    if (over !== h.over) { h.over = over; pointAt(over === h.sq ? null : over, !!over && (picked === h.sq ? targets.has(over) : legal(h.sq, over))); }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (e.pointerId !== press.current?.id) return;
    const h = release()!, to = e.type === 'pointerup' && h.gone ? squareAt(e.clientX, e.clientY) : null;
    swallow.current = true; choose(h);
    if (to && to !== h.sq && legal(h.sq, to)) return drop(h, to);
    settle(h.gone ? 210 : 120); setFixed(true);
    if (e.type !== 'pointerup' || (!h.gone && h.was === h.sq)) setPicked(null);
  };
  /** The piece lands first and the move is played when it stands, so that a busy page cannot hold the landing up. */
  const drop = (h: Press, to: string) => {
    wakeSound();
    const { man, art } = h, from = h.sq, { fen: then } = now.current, goal = at(to), t0 = clock(), ms = isCalm() || deep ? 0 : swift ? 60 : 85;
    const box = root.current!.getBoundingClientRect(), own = man?.getBoundingClientRect(), m = art ? new DOMMatrix(getComputedStyle(art).transform) : new DOMMatrix();
    const x0 = own ? ((own.left - box.left) / box.width) * 8 : goal.x, y0 = own ? ((own.top - box.top) / box.height) * 8 : goal.y;
    if (man) man.dataset.held = 'land';
    const play = () => {
      if (!pending.current) return;
      pending.current = false; clearTimeout(late); cancelAnimationFrame(frame.current);
      if (man) { man.style.transform = place(to); delete man.dataset.held; } if (art) { art.style.transition = ''; art.style.transform = ''; }
      const n = now.current;
      if (n.fen !== then || !n.movable) return settle(160);
      if (promotes(from, to)) return setPromo({ from, to });
      flushSync(() => { setPicked(null); setHow({ from, by: 'hand' }); n.onMove?.(from, to); });
      // Not taken, or not yet: the piece waits a moment and goes back.
      if (now.current.fen === then) homeward.current = setTimeout(() => { if (!press.current) { setHow(null); settle(240); } }, 260); else settle(160);
    };
    const step = () => {
      const t = ms ? Math.min(1, (clock() - t0 + 12) / ms) : 1, k = (1 - t) ** 2;
      if (t === 1) return play();
      if (man) man.style.transform = `translate(${(goal.x + (x0 - goal.x) * k) * 100}%, ${(goal.y + (y0 - goal.y) * k) * 100}%)`;
      if (art) { art.style.transition = 'none'; art.style.transform = `translateY(${m.f * k}px) scale(${1 + (m.a - 1) * k})`; }
      frame.current = requestAnimationFrame(step);
    };
    pending.current = true;
    const late = setTimeout(play, 300);
    step();
  };
  // When the position, the turn or the view changes under a held piece, the hand lets go of it.
  useLayoutEffect(() => {
    now.current = { fen, movable, onMove, flipped };
    if (press.current) { release(); swallow.current = true; settle(160); }
    // The same for a piece that is just landing, unless it is the landing that changed the position.
    else if (pending.current) { pending.current = false; cancelAnimationFrame(frame.current); unhand(root.current); settle(160); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fen, movable, flipped]);
  useLayoutEffect(() => { now.current.onMove = onMove; });
  useEffect(() => () => { cancelAnimationFrame(frame.current); clearTimeout(homeward.current); pending.current = false; }, []);
  // Without this a phone may take the touch for a swipe of the page. React listens too late for that.
  useEffect(() => {
    const el = root.current!, hold = (e: TouchEvent) => { if (press.current && e.cancelable) e.preventDefault(); };
    el.addEventListener('touchstart', hold, { passive: false });
    return () => el.removeEventListener('touchstart', hold);
  }, []);

  // The piece that just moved: it leans into its way, knights jump, a Brilliant one rises, a dropped one settles.
  const zoom = useRef<Animation | null>(null);
  const landed = last?.to, struck = !!taken, king = checked, hero = badge?.rating === 'brilliant';
  const way = last ? { x: at(last.to).x - at(last.from).x, y: at(last.to).y - at(last.from).y } : { x: 0, y: 0 }, far = Math.hypot(way.x, way.y);
  /** How long the piece is on its way, in milliseconds. Everything else in a move is timed by it. */
  const ms = Math.round(felt === 'hand' ? 20 : (felt === 'tap' ? 145 + far * 13 : 185 + far * 17) * (swift ? 0.72 : 1));
  useLayoutEffect(() => {
    zoom.current?.cancel();
    root.current?.querySelectorAll<HTMLElement>('.man[style*="transition"]').forEach((el) => { if (felt !== 'hand' || el.dataset.man !== landed) el.style.transition = ''; });
    if (!beat || !landed || isCalm()) return;
    if (slow || (camera && (hero || mated || badge?.rating === 'blunder'))) zoom.current = closeUp(root.current!, at(landed), slow ? 1.7 : 1.32, slow ? 4600 : hero ? 1500 : 1150);
    const el = manAt(landed), code = el?.dataset.code?.toLowerCase();
    if (!el) return;
    const art = el.firstElementChild!, lean = Math.max(-1, Math.min(1, way.x / 3)) * 7;
    if (slow) { art.animate([{ transform: 'none' }, { transform: 'scale(1.3)', offset: 0.5 }, { transform: 'scale(1.25)', offset: 0.85 }, { transform: 'none' }], { duration: 2050, easing: 'ease-in-out' }); return; }
    if (code === 'r') root.current!.animate([0, 1.1, -0.7, 0.35, 0].map((y) => ({ translate: `0 ${y}%` })), { duration: 300, delay: ms * 0.8, easing: 'ease-out' });
    if (grown) art.animate([{ transform: 'scale(.3) rotate(-50deg)' }, { transform: 'translateY(-14%) scale(1.38) rotate(6deg)', offset: 0.45 }, { transform: 'scale(1.1, .9)', offset: 0.75 }, { transform: 'none' }], { duration: 430, delay: felt === 'hand' ? 0 : ms * 0.6, easing: 'cubic-bezier(.3, .6, .3, 1)' });
    else if (felt === 'hand') art.animate([{ transform: 'none' }, { transform: 'translateY(3%) scale(1.1, .9)', offset: 0.35 }, { transform: 'translateY(-2%) scale(.97, 1.04)', offset: 0.7 }, { transform: 'none' }], { duration: 190, easing: 'ease-out' });
    else if (code === 'n') art.animate([{ transform: 'none' }, { transform: `translateY(-46%) scale(1.24) rotate(${lean * 1.6 || -7}deg)`, offset: 0.42 }, { transform: 'translateY(4%) scale(1.1, .88)', offset: 0.76 }, { transform: 'translateY(-2%) scale(.98, 1.03)', offset: 0.9 }, { transform: 'none' }], { duration: ms * 1.3 + 50, easing: 'ease-in-out' });
    else art.animate([{ transform: 'none' }, { transform: `translateY(-7%) scale(1.14) rotate(${lean}deg)`, offset: 0.3 }, { transform: `translateY(2%) scale(1.08, .92) rotate(${-lean * 0.35}deg)`, offset: 0.72 }, { transform: 'scale(.98, 1.03)', offset: 0.88 }, { transform: 'none' }], { duration: ms * 1.35 + 30, easing: 'ease-out' });
    if (hero) art.animate([{ transform: 'none' }, { transform: 'translateY(-10%) scale(1.42)', offset: 0.35 }, { transform: 'none' }], { duration: 760, delay: 230, easing: 'cubic-bezier(.2,.8,.2,1)' });
    // The rook leaps over its king.
    if (tail) manAt(tail)?.firstElementChild?.animate([{ transform: 'none' }, { transform: `translateY(-40%) scale(1.16) rotate(${way.x > 0 ? -8 : 8}deg)`, offset: 0.45 }, { transform: 'translateY(3%) scale(1.12, .86)', offset: 0.8 }, { transform: 'none' }], { duration: 330, delay: 70, easing: 'ease-in-out' });
    // A capture shoves the pieces around it, and a check makes the king flinch.
    const push = (sq: string, frames: Keyframe[], options: KeyframeAnimationOptions) => manAt(sq)?.firstElementChild?.animate(frames, options);
    if (struck) for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) {
      if (!dx && !dy) continue;
      const sq = String.fromCharCode(landed.charCodeAt(0) + dx) + (Number(landed[1]) + dy), side = flipped ? -1 : 1;
      push(sq, [{ transform: 'none' }, { transform: `translate(${dx * side * 13}%, ${-dy * side * 13}%) rotate(${dx * side * 9}deg)`, offset: 0.3 }, { transform: `translate(${-dx * side * 3}%, 0)`, offset: 0.7 }, { transform: 'none' }], { duration: 360, delay: ms * 0.65, easing: 'ease-out' });
    }
    if (king && !mated) push(king, [0, -9, 8, -6, 4, 0].map((x) => ({ transform: `translateX(${x}%) rotate(${x * 0.8}deg)` })), { duration: 420, delay: ms * 0.9 + 90, easing: 'ease-out' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beat, landed, hero]);
  // The board holds the pointer while a piece is dragged, so clicks are read here, not on the squares.
  const onClick = (e: React.MouseEvent) => {
    const el = e.target as HTMLElement;
    if (el.closest('.promo') || promo || press.current) return;
    // After a touch there is no click to swallow, so a press from the keyboard is never taken for one.
    if (swallow.current) { swallow.current = false; if (e.detail) return; }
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

  const interactive = !!onSquare || (!!onMove && !!(movable || seat));
  // The page scrolls from empty squares. It does not from your own pieces, nor while one is chosen, nor while you wait for your turn.
  const own = movable ?? (seat !== turn && !game?.isGameOver() ? seat : null), free = interactive && !onSquare && !deep && !(picked && fixed);
  const grip = (sq: string) => !!own && !!pieces[sq] && (own === 'both' || (pieces[sq] < 'a' ? 'w' : 'b') === own);
  const rows = flipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1];
  const cols = flipped ? [...FILES].reverse() : [...FILES];
  const flatSpot = (sq: string) => ({ left: `${at(sq).x * 12.5}%`, top: `${at(sq).y * 12.5}%` });

  const spot = (sq: string) => {
    if (!deep) return flatSpot(sq);
    const { u, v } = spotOf(sq), p = project(u, v, (TALL[pieces[sq]?.toLowerCase()] ?? 0) * 0.09);
    return { left: `${(p.x + 0.5) * 100 - 6.25}%`, top: `${(p.y + 0.5) * 100 - 6.25}%` };
  };
  const solidMen = useMemo(() => (deep ? men.filter((m) => !sight || sight.has(m.sq)).map((m) => { const f = FILES.indexOf(m.sq[0]), r = 8 - Number(m.sq[1]); return { id: m.id, code: m.code, u: ((flipped ? 7 - f : f) + 0.5) / 8 - 0.5, v: ((flipped ? 7 - r : r) + 0.5) / 8 - 0.5 }; }) : []), [deep, men, sight, flipped]);
  /** The squares that the check comes from. */
  const rays = useMemo(() => { try { return checked && game ? game.attackers(checked as Square, turn === 'w' ? 'b' : 'w').filter((sq) => !sight || sight.has(sq)) : []; } catch { return []; } }, [checked, game, turn, sight]);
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
            if (targets.has(sq)) cls.push(targets.get(sq) ? 'take' : 'go');
            if (free && grip(sq)) cls.push('grip');
            const near = picked && targets.has(sq) ? { ['--d' as string]: Math.max(Math.abs(at(sq).x - at(picked).x), Math.abs(at(sq).y - at(picked).y)) } : undefined;
            const inner = (
              <>
                {marks[sq] && <i className="mark" style={{ background: marks[sq] }} />}
                {coords && x === 0 && <b className="rk">{r}</b>}
                {coords && y === 7 && <b className="fl">{f}</b>}
              </>
            );
            return interactive ? (
              <button key={sq} type="button" role="gridcell" data-sq={sq} className={cls.join(' ')} style={near} tabIndex={focus === sq ? 0 : -1}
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
      {beat > 0 && last && last.from !== last.to && see(last.from) && see(last.to) && felt !== 'hand' && <Streak key={`streak${beat}`} a={at(last.from)} b={at(last.to)} />}
      {beat > 0 && tail && see(tail) && <i key={`tail${beat}`} className="land" data-p="r" data-late style={flatSpot(tail)} aria-hidden><b /></i>}
      {beat > 0 && grown && see(grown) && <i key={`grow${beat}`} className="grow" style={flatSpot(grown)} aria-hidden><b /></i>}
      {beat > 0 && checked && rays.map((sq) => <Streak key={`ray${beat}${sq}`} kind="ray" a={at(sq)} b={at(checked)} />)}
      <i className="aim" ref={aim} aria-hidden />
      {beat > 0 && checked && !mated && <i key={`alarm${beat}`} className="alarm" style={flatSpot(checked)} aria-hidden />}
      <div className="men" aria-hidden>
        {taken && (() => { const { x, y } = at(taken.sq); return (
          <div key={`cut${beat}`} className="cut" style={{ left: `${x * 12.5}%`, top: `${y * 12.5}%`, ['--px' as string]: far ? way.x / far : 0, ['--py' as string]: far ? way.y / far : 0 }}>
            <Piece code={taken.code} /><Piece code={taken.code} /><i />{[-52, -24, 4, 31, 58].map((a, i) => <b key={a} style={{ ['--a' as string]: `${(Math.atan2(way.y, way.x) * 180) / Math.PI + a}deg`, ['--r' as string]: `${[120, 175, 210, 160, 130][i]}%` }} />)}
          </div>
        ); })()}
        {men.filter((m) => see(m.sq)).map((m, i) => {
          const { x, y } = at(promo?.from === m.sq ? promo.to : m.sq), cls = ['man'];
          if (mated && m.sq === checked) cls.push('mated');
          if (picked === m.sq) cls.push('raised');
          if (beat > 0 && m.sq === landed) cls.push('mover');
          if (beat > 0 && m.sq === tail) cls.push('tail');
          return (
            <div key={m.id} data-man={m.sq} data-code={m.code} className={cls.join(' ')} style={{ ['--i' as string]: i, transform: `translate(${x * 100}%, ${y * 100}%)` }}>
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
    <div className="board" data-solid={deep || undefined} data-theme={look ?? theme} data-free={free || undefined} data-beat={beat ? (beat % 2 ? 'a' : 'b') : '0'} data-slow={slow || undefined} data-hit={mated ? 'mate' : badge?.rating} style={{ ['--go' as string]: `${ms}ms` }} ref={root} role={interactive ? 'grid' : 'img'}
      aria-label={interactive ? label : `${label}. ${Object.keys(pieces).length} pieces, ${turn === 'w' ? 'White' : 'Black'} to move.`}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp} onContextMenu={(e) => { if (press.current) e.preventDefault(); }} onClick={interactive ? onClick : undefined} onKeyDown={interactive ? onKey : undefined}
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
        up={at(promo.to).y !== 0} onPick={(p) => { setPromo(null); setPicked(null); setHow({ from: promo.from, by: 'hand' }); onMove?.(promo.from, promo.to, p); }} onClose={() => { setPromo(null); setPicked(null); }} />}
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
function Streak({ a, b, kind = 'streak' }: { a: { x: number; y: number }; b: { x: number; y: number }; kind?: 'streak' | 'ray' }) {
  const dx = b.x - a.x, dy = b.y - a.y;
  return <i className={kind} aria-hidden style={{ left: `${a.x * 12.5 + 6.25}%`, top: `${a.y * 12.5 + 6.25}%`, width: `${Math.hypot(dx, dy) * 12.5}%`, rotate: `${Math.atan2(dy, dx)}rad` }}><b /></i>;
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
