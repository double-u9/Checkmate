'use client';
import { Chess } from 'chess.js';
import { AudioLines, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Clapperboard, FlipVertical2, Lightbulb, RotateCcw, Route, Share2, Smartphone, Split, Swords } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GameReview, Rating, ReviewedMove } from '@/core/types';
import { material, parseBoard } from '@/core/board';
import { numbered } from '@/core/explain';
import { winOf } from '@/core/winprob';
import { ask, engineMessage } from '@/lib/engine';
import type { Game, Saved } from '@/lib/games';
import { useKept } from '@/lib/keep';
import { Together } from './Together';
import { hush, sayAloud, useVoice } from '@/lib/say';
import { cueFor, play, playRating } from '@/lib/sound';
import { isCalm, NODES, updateSettings, useSettings, type Settings } from '@/lib/settings';
import { useReview } from '@/lib/useReview';
import { Badge } from '@/ui/Badge';
import { Board, type Arrow } from '@/ui/Board';
import { EvalBar, EvalGraph, whiteShare } from '@/ui/Eval';
import { SlowMate } from '@/ui/SlowMate';
import { MoveList } from '@/ui/MoveList';
import { Pulse } from '@/ui/Pulse';
import { Report } from '@/ui/Report';
import { RATING_LABEL } from '@/ui/art';
import { go } from '@/lib/route';
import { Film } from './Film';
import { ReelView } from './Reel';
import { Alike } from './Alike';
import { ShareSheet } from './Share';

const MADE: Record<Settings['depth'], string> = { quick: 'quick review', standard: 'standard review', deep: 'deep review' };
const RETRY: Rating[] = ['inaccuracy', 'mistake', 'miss', 'blunder'];

export function ReviewView({ game }: { game: Game }) {
  const { depth } = useSettings();
  const { moves, state, again } = useReview(game, depth);
  if (state.status === 'error') {
    return (
      <div className="notice" role="alert">
        <h1>The review stopped</h1>
        <p>{state.message}</p>
        <div className="row"><button className="btn red" onClick={again}>Try again</button><button className="btn" onClick={() => go('review')}>Back to start</button></div>
      </div>
    );
  }
  if (state.status === 'working') return <Working game={game} fens={[moves[0].before, ...moves.map((m) => m.after)]} done={state.done} total={state.total} />;
  return <Walk game={game} review={state.review} again={again} saved={state.saved} renewing={state.renewing} />;
}

function Working({ game, fens, done, total }: { game: Game; fens: string[]; done: number; total: number }) {
  const at = Math.min(fens.length - 1, done);
  return (
    <div className="working">
      <div className="working-board"><Board fen={fens[at]} label="The game being read" /><i className="scan" /></div>
      <div className="working-text">
        <h1>{game.white}<br /><span>against</span><br />{game.black}</h1>
        <div className="bar" role="progressbar" aria-label="Review progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={Math.round(done)}><i style={{ width: `${(done / total) * 100}%` }} /></div>
        <p>{done === 0 ? 'Starting the engine…' : done < fens.length ? `Position ${done} of ${fens.length}` : 'A second look at the sharpest moves…'}</p>
        <p className="dim">The engine runs on this device. Your game is not uploaded.</p>
      </div>
    </div>
  );
}

function Strip({ game, side, fen, accuracy }: { game: Game; side: 'w' | 'b'; fen: string; accuracy: number }) {
  const b = parseBoard(fen);
  const lead = material(b, side) - material(b, side === 'w' ? 'b' : 'w');
  const elo = side === 'w' ? game.whiteElo : game.blackElo;
  return (
    <div className="strip" data-side={side}>
      <i aria-hidden /><b>{side === 'w' ? game.white : game.black}</b>{elo && <small>{elo}</small>}
      {lead > 0 && <em aria-label={`${lead} points of material ahead`}>+{lead}</em>}
      <span aria-label={`accuracy ${accuracy.toFixed(1)}`}>{accuracy.toFixed(1)}</span>
    </div>
  );
}

type Try = { ply: number; stage: 'try' | 'thinking' | 'right' | 'wrong' | 'shown'; note: string; fen?: string; last?: { from: string; to: string }; hint?: boolean; /** Asked on the way through, before the move of the game was seen. */ first?: boolean };

function Walk({ game, review, again, saved, renewing }: { game: Game; review: GameReview; again: () => void; saved?: Saved; renewing?: boolean }) {
  const n = review.moves.length;
  // The place in the game is kept, so that Explore and the way back lead to the same move.
  const [place, setPly] = useKept(`review:${game.id}:ply`, 0);
  const ply = Math.min(n, place);
  const [tab, setTab] = useKept<'report' | 'coach'>(`review:${game.id}:tab`, 'report');
  const [flipped, setFlipped] = useKept(`review:${game.id}:flip`, false);
  const [best, setBest] = useState(false);
  const [film, setFilm] = useKept(`review:${game.id}:film`, false);
  const [share, setShare] = useState(false);
  const [reel, setReel] = useState(false);
  const [line, setLine] = useState<{ steps: { fen: string; from: string; to: string; san: string }[]; i: number } | null>(null);
  /** Another move from the same position, and where it leads. */
  const [other, setOther] = useState<{ stage: 'pick' | 'thinking' | 'shown'; fen?: string; last?: { from: string; to: string }; note?: string } | null>(null);
  const [plan, setPlan] = useState(false);
  const [slow, setSlow] = useState(false);
  /** With this on, the walk stops before each mistake and each strong move, and asks you first. */
  const [asking, setAsking] = useKept('review:asking', false);
  const canSay = useVoice();
  const [aloud, setAloud] = useKept('aloud', false);
  const [practice, setRetry] = useKept<Try | null>(`review:${game.id}:retry`, null);
  // A move that was still being checked when the page closed is simply asked for again.
  const [fresh] = useState(practice);
  const retry: Try | null = practice && practice === fresh && practice.stage === 'thinking' ? { ply: practice.ply, stage: 'try', note: '' } : practice;
  const { depth } = useSettings();
  const move: ReviewedMove | undefined = review.moves[ply - 1];
  const top = useRef<HTMLDivElement>(null);
  const sans = useMemo(() => review.moves.map((m) => m.san), [review.moves]);

  const jump = useCallback((to: number, quiet = false) => {
    const p = Math.max(0, Math.min(n, to));
    setLine(null); setRetry(null); setBest(false); setOther(null); setPlan(false);
    setPly(p);
    if (p) setTab('coach');
    const m = review.moves[p - 1];
    if (m && !quiet) { play(cueFor(m.san)); playRating(m.rating); }
  }, [n, review.moves, setPly, setTab, setRetry]);

  const askable = (p: number) => { const m = review.moves[p - 1]; return !!m?.best && ((RETRY.includes(m.rating) && m.best.san !== m.san) || m.rating === 'brilliant' || m.rating === 'great'); };
  const startRetry = (p: number, stay = false) => { setOther(null); setPlan(false); setLine(null); setBest(false); setPly(p); setTab('coach'); if (!stay) setFlipped(review.moves[p - 1].side === 'b'); setRetry({ ply: p, stage: 'try', note: '', first: stay }); };
  const ahead = () => {
    if (retry) return jump(retry.stage === 'right' || retry.stage === 'shown' ? retry.ply : ply);
    if (asking && !line && !other && askable(ply + 1)) return startRetry(ply + 1, true);
    jump(ply + 1);
  };
  useEffect(() => {
    if (film || share || reel || slow) return;
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.altKey || e.ctrlKey || e.metaKey || t.closest('input:not([type=checkbox]),textarea,select')) return;
      if (e.key === 'ArrowRight') { e.preventDefault(); ahead(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); jump(ply - 1); }
      else if (e.key === 'Home') { e.preventDefault(); jump(0); }
      else if (e.key === 'End') { e.preventDefault(); jump(n); }
      else if (e.key === 'f') setFlipped((v) => !v);
      else if (e.key === 'b' && move) setBest((v) => !v);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  // With the voice on, each move is explained aloud as you come to it.
  useEffect(() => { if (aloud && canSay && tab === 'coach' && move && !film && !reel) sayAloud(move.explanation); return hush; }, [aloud, canSay, tab, move, film, reel]);

  const whatIf = async (from: string, to: string, promotion?: string) => {
    if (!move) return;
    const g = new Chess(move.before), m = g.move({ from, to, promotion });
    play(cueFor(m.san));
    setOther({ stage: 'thinking', fen: m.after, last: { from, to } });
    try {
      const steps = [{ fen: move.before, from: '', to: '', san: '' }, { fen: m.after, from, to, san: m.san }];
      let chance = g.isCheckmate() ? 100 : 50;
      if (!g.isGameOver()) {
        const l = (await ask(m.after, { nodes: 400_000 })).lines[0]; chance = 100 - winOf(l);
        for (const u of l.pv.slice(0, 6)) { const r = g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); steps.push({ fen: r.after, from: r.from, to: r.to, san: r.san }); }
      }
      const gap = chance - move.winAfter, now = Math.round(chance), then = Math.round(move.winAfter);
      const note = m.lan === move.uci ? 'That is the move from the game. Try a different one.' : gap >= 5 ? `Better. Your chances would be ${now} percent, not ${then}.` : gap <= -5 ? `Worse. Your chances would be ${now} percent, not ${then}.` : `About the same: ${now} percent.`;
      setOther((o) => (o?.stage === 'thinking' ? { stage: 'shown', note } : o)); setLine({ steps, i: 1 });
    } catch (e) { setOther({ stage: 'pick', note: engineMessage(e) }); }
  };

  // The best line plays itself out on the board.
  useEffect(() => {
    if (!line || line.i >= line.steps.length - 1) return;
    const t = setTimeout(() => {
      play(cueFor(line.steps[line.i + 1].san));
      setLine({ ...line, i: line.i + 1 });
    }, 850);
    return () => clearTimeout(t);
  }, [line]);

  const showLine = () => {
    if (!move?.best) return;
    const g = new Chess(move.before);
    const steps = [{ fen: move.before, from: '', to: '', san: '' }];
    for (const san of move.best.line.slice(0, 6)) { const m = g.move(san); steps.push({ fen: m.after, from: m.from, to: m.to, san }); }
    setLine({ steps, i: 0 });
  };

  const slips = useMemo(() => review.moves.filter((m) => RETRY.includes(m.rating) && m.best && m.best.san !== m.san), [review]);
  const nextSlip = retry && slips.find((m) => m.ply > retry.ply && m.side === review.moves[retry.ply - 1].side);

  const answer = async (from: string, to: string, promotion?: string) => {
    if (!retry) return;
    const target = review.moves[retry.ply - 1];
    const g = new Chess(target.before);
    const m = g.move({ from, to, promotion });
    const base = { ply: retry.ply, first: retry.first, fen: m.after, last: { from, to } };
    play(cueFor(m.san));
    if (m.lan === target.best!.uci) { play('right'); return setRetry({ ...base, stage: 'right', note: `${m.san} is the best move.` }); }
    if (m.lan === target.uci) { play('wrong'); return setRetry({ ...base, stage: 'wrong', note: `${m.san} is what happened in the game.` }); }
    setRetry({ ...base, stage: 'thinking', note: 'Checking your move…' });
    try {
      let after = 100;
      if (!g.isCheckmate()) after = g.isGameOver() ? 50 : 100 - winOf((await ask(m.after, { nodes: 250_000 })).lines[0]);
      const loss = target.winBefore - after;
      if (loss <= 5) { play('right'); setRetry({ ...base, stage: 'right', note: loss <= 2 ? `${m.san} is just as strong as ${target.best!.san}.` : `${m.san} is good too. ${target.best!.san} was a little stronger.` }); }
      else { play('wrong'); setRetry({ ...base, stage: 'wrong', note: after < 50 && target.winBefore >= 50 ? `${m.san} lets the advantage go.` : `${m.san} gives something away.` }); }
    } catch (e) { setRetry({ ...base, stage: 'wrong', note: engineMessage(e) }); }
  };

  const step = line?.steps[line.i], hidden = !!retry?.first && ['try', 'wrong', 'thinking'].includes(retry.stage);
  const before = best && move ? move.before : undefined;
  const fen = retry ? retry.fen ?? review.moves[retry.ply - 1].before : step?.fen ?? (other ? other.fen ?? move!.before : undefined) ?? before ?? move?.after ?? review.moves[0].before;
  const target = retry ? review.moves[retry.ply - 1] : undefined;
  const last = retry ? retry.last : step ? (step.from ? step : null) : other ? other.last ?? null : best ? null : move ?? null;
  const badge = !retry && !line && !best && !other && move ? { square: move.to, rating: move.rating } : null;
  const arrows: Arrow[] = [];
  if (best && plan && move?.best && !line) {
    // Your own next moves in the best line. What the other side does in between is left out.
    const g = new Chess(move.before);
    move.best.line.slice(0, 5).forEach((san, i) => { const m = g.move(san); if (i % 2 === 0) arrows.push({ from: m.from, to: m.to, kind: i ? 'plan' : 'best', n: i / 2 + 1 }); });
  } else if (best && move?.best && !line) {
    if (move.best.uci !== move.uci) arrows.push({ from: move.from, to: move.to, kind: 'play' });
    arrows.push({ from: move.best.uci.slice(0, 2), to: move.best.uci.slice(2, 4), kind: 'best' });
  }
  const marks: Record<string, string> = retry?.hint && target?.best ? { [target.best.uci.slice(0, 2)]: 'var(--red)' } : {};

  /** On a phone the buttons stand below the board. What they start happens on it. */
  const look = () => { const b = top.current?.getBoundingClientRect(); if (b && b.top < -40) top.current!.scrollIntoView({ block: 'start', behavior: isCalm() ? 'auto' : 'smooth' }); };
  const onReport = (rating: string, side: 'w' | 'b') => {
    const list = review.moves.filter((m) => m.rating === rating && m.side === side);
    jump((list.find((m) => m.ply > ply) ?? list[0]).ply);
    top.current?.scrollIntoView({ block: 'start' });
  };
  const key = review.keyMoments.find((k) => k > ply);

  return (
    <div className="walk" ref={top}>
      <div className="stage">
        <Strip game={game} side={flipped ? 'w' : 'b'} fen={fen} accuracy={review[flipped ? 'white' : 'black'].accuracy} />
        <div className="boardwrap">
          <EvalBar score={hidden ? (ply > 1 ? review.moves[ply - 2].evalAfter : review.startEval) : ply ? move!.evalAfter : review.startEval} flipped={flipped} mated={!hidden && move?.san.endsWith('#') ? (move.side === 'w' ? 'b' : 'w') : undefined} />
          <Board solid fen={fen} flipped={flipped} last={last} badge={badge} arrows={arrows} marks={marks}
            movable={retry && retry.stage === 'try' ? target!.side : other?.stage === 'pick' ? move!.side : null} onMove={retry ? answer : other ? whatIf : undefined}
            camera mood={best || line || other || retry ? undefined : whiteShare(ply ? move!.evalAfter : review.startEval, move?.san.endsWith('#') ? (move.side === 'w' ? 'b' : 'w') : undefined)}
            label={retry ? 'Find the better move' : other ? 'Try another move' : 'Game board'} />
        </div>
        <Strip game={game} side={flipped ? 'b' : 'w'} fen={fen} accuracy={review[flipped ? 'black' : 'white'].accuracy} />
      </div>

      <div className="side">
        <Together sans={sans} ply={ply} onPly={jump} />
        {tab === 'coach' && (retry && target ? (
              <article className="coach" data-tone={retry.stage === 'right' ? 'win' : undefined} aria-live="polite">
                <header><RotateCcw size={26} /><div><h2>{retry.stage === 'right' ? 'Found it' : retry.stage === 'wrong' ? 'Not that one' : retry.stage === 'shown' ? 'The better move' : `${target.side === 'w' ? 'White' : 'Black'} to move`}</h2>
                  <small>{retry.first && ['try', 'wrong', 'thinking'].includes(retry.stage) ? (RETRY.includes(target.rating) ? 'The game went wrong here. What would you play?' : 'There is a strong move here. Can you see it?') : <>{numbered(target.before, [target.san])} was {/^[aeiou]/i.test(target.rating) ? 'an' : 'a'} {RATING_LABEL[target.rating].toLowerCase()}</>}</small></div></header>
                <p>{retry.stage === 'try' ? (retry.hint ? 'The marked piece makes the move.' : retry.first ? 'Play it on the board.' : 'Play a better move on the board.') : retry.note}</p>
                <div className="row">
                  {retry.stage === 'wrong' && <button className="btn red" onClick={() => setRetry({ ply: retry.ply, stage: 'try', note: '', first: retry.first })}>Try again</button>}
                  {retry.stage === 'try' && !retry.hint && <button className="btn" onClick={() => setRetry({ ...retry, hint: true })}><Lightbulb size={16} />Hint</button>}
                  {['try', 'wrong'].includes(retry.stage) && <button className="btn" onClick={() => {
                    const g = new Chess(target.before); const m = g.move(target.best!.san); play(cueFor(m.san));
                    setRetry({ ply: retry.ply, stage: 'shown', note: `${numbered(target.before, target.best!.line.slice(0, 5))}`, fen: m.after, last: { from: m.from, to: m.to } });
                  }}>Show it</button>}
                  {['right', 'shown'].includes(retry.stage) && nextSlip && <button className="btn red" onClick={() => startRetry(nextSlip.ply)}>Next mistake</button>}
                  <button className="btn" onClick={() => jump(retry.ply, true)}>Back to the game</button>
                </div>
              </article>
            ) : move && other ? (
              <article className="coach" aria-live="polite">
                <header><Split size={28} aria-hidden /><div><h2>What if?</h2><small>{`Instead of ${numbered(move.before, [move.san])}`}</small></div></header>
                <p>{other.note ?? (other.stage === 'thinking' ? 'Looking into the future…' : 'Play any other move on the board, and see where it leads.')}</p>
                {line && <p className="played"><b dir="ltr">{numbered(move.before, line.steps.slice(1, line.i + 1).map((s) => s.san))}</b></p>}
                <div className="row">
                  {other.stage === 'shown' && <button className="btn red" onClick={() => { setLine(null); setOther({ stage: 'pick' }); look(); }}>Try another move</button>}
                  {other.stage === 'shown' && line && line.i >= line.steps.length - 1 && <button className="btn" onClick={() => setLine({ ...line, i: 0 })}>Play it again</button>}
                  {step && <button className="btn" onClick={() => go(`board/${encodeURIComponent(step.fen)}`)}><Swords size={16} />Explore</button>}
                  <button className="btn" onClick={() => { setLine(null); setOther(null); }}>Back to the game</button>
                </div>
              </article>
            ) : move ? (
              <article className="coach" data-tone={move.rating === 'brilliant' ? 'win' : undefined} aria-live="polite">
                <header key={move.ply} className="arrive"><Badge rating={move.rating} size={44} />
                  <div><h2>{RATING_LABEL[move.rating]}</h2><small>{numbered(move.before, [move.san])}</small></div>
                  {canSay && <button type="button" className="icon aloud" aria-pressed={aloud} aria-label="Read it to me" title="Read it to me" onClick={() => setAloud(!aloud)}><AudioLines size={20} /></button>}</header>
                <p lang={line ? 'en' : undefined}>{line ? numbered(move.before, line.steps.slice(1, line.i + 1).map((s) => s.san)) || 'From the position before the move…' : move.explanation}</p>
                <div className="row">
                  {move.san.endsWith('#') && !isCalm() && <button className="btn red" onClick={() => setSlow(true)}><Clapperboard size={16} />The mate, slowly</button>}
                  {move.best && move.best.san !== move.san && move.rating !== 'best' && (move.rating !== 'book' || move.loss > 2) && <button className="btn" aria-pressed={best && !line} onClick={() => { setLine(null); setBest((v) => !v); look(); }}><Lightbulb size={16} />Best was {move.best.san}</button>}
                  {best && !line && move.best && move.best.line.length > 2 && <button className="btn" aria-pressed={plan} onClick={() => { setPlan((v) => !v); look(); }}><Route size={16} />The plan</button>}
                  {move.best && move.best.line.length > 1 && <button className="btn" onClick={() => { if (line) setLine(null); else showLine(); look(); }}>{line ? 'Back to the game' : 'Play the best line'}</button>}
                  {RETRY.includes(move.rating) && move.best && <button className="btn" onClick={() => startRetry(move.ply)}><RotateCcw size={16} />Retry</button>}
                  <button className="btn" onClick={() => { setLine(null); setBest(false); setPlan(false); setOther({ stage: 'pick' }); look(); }}><Split size={16} />What if?</button>
                  <button className="btn" onClick={() => go(`board/${encodeURIComponent(fen)}`)}><Swords size={16} />Explore</button>
                </div>
              </article>
            ) : <article className="coach"><p>The starting position. Step forward to begin.</p></article>)}
        <div className="tabs" role="tablist" aria-label="Review">
          <button role="tab" aria-selected={tab === 'report'} onClick={() => setTab('report')}>Report</button>
          <button role="tab" aria-selected={tab === 'coach'} onClick={() => { setTab('coach'); if (!ply) jump(1); }}>Moves</button>
          <span />
          <button type="button" className="icon" onClick={() => setFlipped((v) => !v)} aria-label="Turn the board" title="Turn the board (F)"><FlipVertical2 size={18} /></button>
          <button type="button" className="icon" onClick={() => setShare(true)} aria-label="Share this game" title="Share"><Share2 size={18} /></button>
        </div>

        <EvalGraph review={review} ply={ply} onPick={(p) => jump(p, true)} />

        {tab === 'report' ? (
          <div className="panel" role="tabpanel">
            {renewing && <p className="dim" role="status">These ratings were made by older rules. They are being worked out again.</p>}
            <div className="actions">
              <button className="btn red" onClick={() => jump(1)}><ChevronRight size={18} />Walk through the game</button>
              {review.keyMoments.length > 0 && <button className="btn" onClick={() => setFilm(true)}><Clapperboard size={18} />Watch the film</button>}
              {n > 3 && <button className="btn" onClick={() => setReel(true)}><Smartphone size={18} />As a story</button>}
              {slips.length > 0 && <button className="btn" onClick={() => startRetry(slips[0].ply)}><RotateCcw size={18} />Retry the mistakes ({slips.length})</button>}
            </div>
            <label className="check"><input type="checkbox" checked={asking} onChange={(e) => setAsking(e.target.checked)} />Ask me first, before each mistake and each strong move</label>
            <Report game={game} review={review} onJump={onReport} />
            <Pulse review={review} pgn={game.pgn} names={[game.white, game.black]} onPick={(p) => jump(p, true)} />
            <Alike moves={review.moves} onPick={(p) => { jump(p, true); top.current?.scrollIntoView({ block: 'start' }); }} />
            {review.opening && <p className="opening"><Badge rating="book" size={20} />{review.opening.eco} {review.opening.name}</p>}
            {(saved === 'none' || saved === 'plain') && <p className="error" role="status">There is no room left in this browser, so this review will be gone when you close it. Remove some of your games in Review.</p>}
            <p className="foot">
              {review.made && <span>{review.made.engine}, {MADE[Object.keys(NODES).find((k) => NODES[k as Settings['depth']] === review.made!.nodes) as Settings['depth']] ?? ''}, <bdi>{new Date(review.made.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'numeric', year: 'numeric' })}</bdi>. </span>}
              Next review:{' '}
              <select aria-label="Review strength" value={depth} onChange={(e) => updateSettings({ depth: e.target.value as typeof depth })}>
                <option value="quick">Quick</option><option value="standard">Standard</option><option value="deep">Deep</option>
              </select>{' '}
              <button type="button" className="link" onClick={again}>Review again</button>
            </p>
          </div>
        ) : (
          <div className="panel" role="tabpanel">
            <MoveList moves={hidden ? review.moves.slice(0, ply - 1) : review.moves} ply={hidden ? ply - 1 : ply} onPick={jump} />
          </div>
        )}

        <nav className="steps" aria-label="Step through the game">
          <button onClick={() => jump(0)} disabled={!ply} aria-label="First position"><ChevronFirst /></button>
          <button onClick={() => jump(ply - 1)} disabled={!ply} aria-label="Previous move"><ChevronLeft /></button>
          <button className="key" onClick={() => jump(key ?? review.keyMoments[0] ?? 0)} disabled={!review.keyMoments.length}>Next key moment</button>
          <button onClick={ahead} disabled={ply >= n && !retry} aria-label="Next move"><ChevronRight /></button>
          <button onClick={() => jump(n)} disabled={ply >= n} aria-label="Last position"><ChevronLast /></button>
        </nav>
      </div>
      {slow && move && <SlowMate move={move} flipped={flipped} onClose={() => setSlow(false)} />}
      {film && <Film game={game} review={review} flipped={flipped} onClose={() => setFilm(false)} />}
      {reel && <ReelView game={game} review={review} onClose={() => setReel(false)} />}
      {share && <ShareSheet game={game} review={review} ply={ply} flipped={flipped} onClose={() => setShare(false)} />}
    </div>
  );
}
