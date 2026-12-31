'use client';
import { Chess } from 'chess.js';
import { ArrowRight, ExternalLink, Eye, Lightbulb, Puzzle as Piece } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { answers, mateIn, type Puzzle } from '@/core/puzzles';
import type { ReviewedMove } from '@/core/types';
import { numbered } from '@/core/explain';
import { engineMessage } from '@/lib/engine';
import { useKept } from '@/lib/keep';
import { cueFor, play } from '@/lib/sound';
import { rateMove } from '@/lib/train';
import { RATING_LABEL } from './art';
import { Badge } from './Badge';
import { Board } from './Board';

export interface Result { wrong: number; hints: number; shown: boolean }
interface State extends Result { at: number; stage: 'try' | 'wait' | 'done'; line: string[] }
const START: State = { at: 0, stage: 'try', line: [], wrong: 0, hints: 0, shown: false };
const cut = (uci: string) => ({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
const GOOD = ['brilliant', 'great', 'best', 'excellent'];

/** What the first hint gives away. */
function clue(p: Puzzle, fen: string, at: number): string {
  const m = new Chess(fen).move(cut(p.line[at]));
  const kind = m.san.endsWith('#') ? 'The move is mate.' : m.san.endsWith('+') ? 'The move gives check.' : m.captured ? 'The move takes something.' : 'It is a quiet move.';
  return p.goal === 'mate' && !m.san.endsWith('#') ? `Look for mate. ${kind}` : p.goal === 'win' ? `Something can be won. ${kind}` : kind;
}

/** Why a try fails, without giving the answer away. */
const secret = (text: string) => text.split(/(?<=\.) (?=[A-Za-h])/).filter((x) => !/ was stronger/.test(x)).join(' ') || 'There is something better here.';

/** One puzzle on the board. A wrong try is rated, explained and taken back. */
export function Solver({ puzzle: p, title, note, onSolved, next, blind, children }: {
  puzzle: Puzzle; title: string; note?: string; onSolved: (r: Result) => void; next?: { label: string; go: () => void }; children?: React.ReactNode;
  /** Seconds to look at the pieces before they disappear. */
  blind?: number;
}) {
  const [look, setLook] = useState(blind ?? 0), [looks, setLooks] = useState(1);
  const [s, set] = useKept<State>(`solve:${title}:${p.id}`, START);
  const [intro, setIntro] = useState(!!p.lead && s.at === 0 && s.stage === 'try' && !s.wrong);
  /** A wrong try, shown until it is taken back. */
  const [slip, setSlip] = useState<{ uci: string; san: string; fen: string; said?: ReviewedMove; error?: string } | null>(null);
  const [said, setSaid] = useState<ReviewedMove | null>(null);
  const told = useRef(s.stage === 'done');

  const g = new Chess(p.fen);
  let last = p.lead ? cut(p.lead.uci) : undefined;
  s.line.forEach((u) => { g.move(cut(u)); last = cut(u); });
  const fen = g.fen();

  useEffect(() => {
    if (!intro) return;
    const t = setTimeout(() => { setIntro(false); play('move'); }, 900);
    return () => clearTimeout(t);
  }, [intro]);

  const sight = !blind || look > 0;
  useEffect(() => {
    if (!blind || look <= 0 || intro || s.stage === 'done') return;
    const t = setTimeout(() => setLook(look - 1), 1000);
    return () => clearTimeout(t);
  }, [blind, look, intro, s.stage]);

  // The answer to your move.
  useEffect(() => {
    if (s.stage !== 'wait') return;
    const t = setTimeout(() => {
      const c = new Chess(fen); const m = c.move(cut(p.line[s.at]));
      play(cueFor(m.san)); set({ ...s, line: [...s.line, m.lan], at: s.at + 1, stage: 'try' });
    }, 550);
    return () => clearTimeout(t);
  }, [s, set, fen, p.line]);

  useEffect(() => {
    if (s.stage !== 'done') return;
    if (!told.current) { told.current = true; onSolved({ wrong: s.wrong, hints: s.hints, shown: s.shown }); }
    const stop = new AbortController();
    rateMove(p.fen, s.shown ? p.line[0] : s.line[0], p.lead, stop.signal).then((m) => { if (!stop.signal.aborted) setSaid(m); }, () => undefined);
    return () => stop.abort();
    // Said once, when the puzzle ends.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.stage]);

  const forward = (uci: string, over = false) => {
    const line = [...s.line, uci], end = over || s.at + 1 >= p.line.length;
    set({ ...s, line, at: s.at + 1, stage: end ? 'done' : 'wait' });
    if (end) setTimeout(() => play('right'), 180);
  };
  const judge = async (uci: string, after: string, san: string) => {
    setSlip({ uci, san, fen: after });
    try {
      const m = await rateMove(fen, uci, s.at === 0 ? p.lead : undefined);
      // In your own games more than one move can be right. The engine decides.
      if ((p.was ? uci !== p.was.uci : p.open) && GOOD.includes(m.rating) && m.loss <= 5) { setSlip(null); return forward(uci, true); }
      play('wrong');
      set((v) => ({ ...v, wrong: v.wrong + 1 })); setSlip({ uci, san, fen: after, said: m });
    } catch (e) { play('wrong'); set((v) => ({ ...v, wrong: v.wrong + 1 })); setSlip({ uci, san, fen: after, error: engineMessage(e) }); }
  };
  const onMove = (from: string, to: string, promotion?: string) => {
    const c = new Chess(fen), m = c.move({ from, to, promotion });
    play(cueFor(m.san));
    if (answers(p, fen, m.lan, s.at)) return forward(m.lan, c.isCheckmate());
    void judge(m.lan, m.after, m.san);
  };
  const show = () => {
    const line = [...s.line, ...p.line.slice(s.at)];
    setSlip(null); play('move'); set({ ...s, line, at: p.line.length, stage: 'done', shown: true });
  };

  const done = s.stage === 'done', n = mateIn(p);
  const colour = p.side === 'w' ? 'White' : 'Black';
  const want = cut(p.line[Math.min(s.at, p.line.length - 1)]);
  const head = done ? (s.shown ? 'The answer' : s.wrong ? 'Solved' : s.hints ? 'Solved with a hint' : 'Solved at first sight')
    : slip ? (slip.said || slip.error ? 'Not that one' : 'Checking your move…') : `${colour} to move`;
  const ask = p.was ? 'Find a better move than the one you played.' : p.goal === 'better' ? 'Find the best move.' : n ? (n === 1 ? 'Mate in one.' : `Mate in ${n}.`) : 'Find the move that wins.';
  const sans = (() => { const c = new Chess(p.fen); return numbered(p.fen, s.line.map((u) => c.move(cut(u)).san)); })();
  const shown = slip?.fen ?? (intro ? p.lead!.fen : fen);

  return (
    <div className="walk puzzle">
      <div className="stage" data-blind={(!sight && !done && !slip) || undefined}>
        <Board solid fen={shown} flipped={p.side === 'b'} movable={!slip && !intro && s.stage === 'try' ? p.side : null} onMove={onMove}
          last={slip ? cut(slip.uci) : intro ? null : last} label={`Puzzle, ${colour} to move`}
          badge={slip?.said ? { square: slip.uci.slice(2, 4), rating: slip.said.rating } : done && said && !s.shown && s.line.length === 1 ? { square: s.line[0].slice(2, 4), rating: said.rating } : null}
          marks={s.hints === 2 && !slip && !done ? { [want.from]: 'var(--red)' } : {}}
          arrows={s.hints === 3 && !slip && s.stage === 'try' ? [{ from: want.from, to: want.to, kind: 'best' }] : []} />
      </div>
      <div className="side">
        <h1 className="status">{title}</h1>
        {note && <p className="dim">{note}</p>}
        {blind && !done && <p className="blind-note" role="status">{sight ? <><b>{look}</b>Remember where everything stands.</> : 'The pieces are still there. You just cannot see them.'}</p>}
        <article className="coach" data-tone={done && !s.shown ? 'win' : undefined} aria-live="polite">
          <header>{slip?.said ? <Badge rating={slip.said.rating} size={44} /> : <Piece size={28} aria-hidden />}
            <div><h2>{head}</h2>{slip?.said ? <small>{RATING_LABEL[slip.said.rating]}, {slip.san}</small> : p.was ? <small>You played {p.was.san} against {p.was.against}</small> : p.level ? <small>{['Easy', 'Medium', 'Hard'][p.level - 1]}</small> : null}</div></header>
          {done ? <><p>{said?.explanation ?? 'The engine is writing down why…'}</p>{sans && <p className="played"><b dir="ltr">{sans}</b></p>}</>
            : slip ? <p>{(slip.said && secret(slip.said.explanation)) ?? slip.error ?? 'One moment.'}</p>
              : <p>{s.hints ? clue(p, fen, s.at) : s.at ? 'Right. Go on.' : ask}</p>}
          <div className="row">
            {done ? <>
              {next && <button className="btn red" onClick={next.go}>{next.label}<ArrowRight size={16} /></button>}
              <a className="btn" href={`#/board/${encodeURIComponent(p.fen)}`}><ExternalLink size={16} />On the board</a>
              {p.was && <a className="btn" href={`#/review/${p.was.game}`}>The whole game</a>}
            </> : <>
              {slip && (slip.said || slip.error) && <button className="btn red" onClick={() => setSlip(null)}>Try again</button>}
              {!slip && s.hints < 3 && <button className="btn" disabled={s.stage !== 'try'} onClick={() => set({ ...s, hints: s.hints + 1 })}><Lightbulb size={16} />{s.hints ? 'Another hint' : 'Hint'}</button>}
              {!sight && !slip && <button className="btn" onClick={() => { setLook(5); setLooks(looks + 1); }}><Eye size={16} />Look again</button>}
              {(s.wrong > 0 || s.hints > 0) && <button className="btn" disabled={!!slip && !slip.said && !slip.error} onClick={show}>Show the answer</button>}
            </>}
          </div>
        </article>
        {blind && done && <p className="dim">{looks === 1 ? 'You looked once.' : `You looked ${looks} times.`}</p>}
        {children}
      </div>
    </div>
  );
}
