'use client';
/** Your own pieces: other colours, a shape drawn with the finger, or a picture for each. */
import { ImageUp, RotateCcw, Undo2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { OURS, pieceFromFile, savePieces, usePieces, type OwnSet } from '@/lib/pieces';
import { ownMarkup, type Drawn } from '@/ui/art';
import { Board } from '@/ui/Board';

const NAMES: [string, string][] = [['k', 'King'], ['q', 'Queen'], ['r', 'Rook'], ['b', 'Bishop'], ['n', 'Knight'], ['p', 'Pawn']];
const PALETTES: [string, Pick<OwnSet, 'wf' | 'wl' | 'bf' | 'bl'>][] = [
  ['Ours', { wf: OURS.wf, wl: OURS.wl, bf: OURS.bf, bl: OURS.bl }], ['Bone and blood', { wf: '#f3ead8', wl: '#5c0f1b', bf: '#7a0c1e', bl: '#f3ead8' }],
  ['Neon', { wf: '#0b0b0c', wl: '#ff3b57', bf: '#0b0b0c', bl: '#f6f2eb' }], ['Copper and steel', { wf: '#e39a63', wl: '#3a1d0d', bf: '#59636e', bl: '#eef2f5' }],
];
const FEN = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 6 5';
const light = (h: string) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
const apart = (a: string, b: string) => (Math.max(light(a), light(b)) + 0.05) / (Math.min(light(a), light(b)) + 0.05);

export function PiecesView() {
  const set = usePieces(), [pick, setPick] = useState('k'), [said, setSaid] = useState('');
  const change = (patch: Partial<OwnSet>) => setSaid(savePieces({ on: true, ...patch }) ? '' : 'There is no room left in this browser to keep this.');
  const upload = (code: string) => async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
    try { change({ pictures: { ...set.pictures, [code]: await pieceFromFile(f) } }); } catch (x) { setSaid((x as Error).message); }
  };
  const Name = NAMES.find(([k]) => k === pick)![1], drawn = set.drawn[pick] ?? { body: [], line: [], base: true };
  const alikeSides = Object.keys(set.pictures).length === 0 && apart(set.wf, set.bf) < 1.5 && apart(set.wl, set.bl) < 1.5, faint = apart(set.wf, set.wl) < 2 || apart(set.bf, set.bl) < 2;
  const colour = (key: 'wf' | 'wl' | 'bf' | 'bl', label: string) => <label className="dye"><input type="color" value={set[key]} onChange={(e) => change({ [key]: e.target.value })} /><span>{label}</span></label>;
  return (
    <div className="walk studio">
      <div className="stage"><Board fen={FEN} label="Your pieces on a board" /></div>
      <div className="side">
        <h1 className="status">Your own pieces</h1>
        <p className="dim">Change the colours, draw a piece with your finger, or use a picture. They appear everywhere in the app.</p>
        <label className="flip"><span>Use my pieces</span><input type="checkbox" role="switch" checked={set.on} onChange={() => savePieces({ on: !set.on })} /><i aria-hidden /></label>
        <h2>Colours</h2>
        <div className="row">{PALETTES.map(([n, c]) => <button key={n} type="button" className="btn tint" onClick={() => change(c)}><i style={{ background: c.wf, borderColor: c.wl }} /><i style={{ background: c.bf, borderColor: c.bl }} />{n}</button>)}</div>
        <div className="dyes">{colour('wf', 'White pieces')}{colour('wl', 'Their outline')}{colour('bf', 'Black pieces')}{colour('bl', 'Their outline')}</div>
        {alikeSides ? <p className="error" role="status">The two sides look almost the same. Make one of them lighter.</p> : faint && <p className="error" role="status">One outline is hard to see on its piece.</p>}
        <h2>Shapes</h2>
        <div className="set-of" role="group" aria-label="Which piece">{NAMES.map(([k, n]) => (
          <button key={k} type="button" aria-pressed={pick === k} aria-label={n} onClick={() => setPick(k)}><Shape set={set} code={k.toUpperCase()} /><Shape set={set} code={k} /></button>))}</div>
        <Pad key={pick} name={Name} drawn={drawn} fill={set.wf} line={set.wl} onChange={(d) => change({ drawn: { ...set.drawn, [pick]: d } })} />
        <div className="row">
          <label className="btn file"><ImageUp size={18} />Picture for White<input type="file" accept="image/*" onChange={(e) => void upload(pick.toUpperCase())(e)} /></label>
          <label className="btn file"><ImageUp size={18} />Picture for Black<input type="file" accept="image/*" onChange={(e) => void upload(pick)(e)} /></label>
          {(set.drawn[pick] || set.pictures[pick] || set.pictures[pick.toUpperCase()]) && <button type="button" className="btn" onClick={() => {
            const d = { ...set.drawn }, p = { ...set.pictures }; delete d[pick]; delete p[pick]; delete p[pick.toUpperCase()]; change({ drawn: d, pictures: p });
          }}><RotateCcw size={18} />Back to our shape</button>}
        </div>
        <small className="dim">A picture with a transparent background looks best. It stays in this browser.</small>
        {said && <p className="error" role="alert">{said}</p>}
      </div>
    </div>
  );
}
const Shape = ({ set, code }: { set: OwnSet; code: string }) => <svg viewBox="0 0 100 100" aria-hidden dangerouslySetInnerHTML={{ __html: ownMarkup(set, code) }} />;

/** With the mirror on, half an outline from top to bottom becomes a whole piece. */
function Pad({ name, drawn, fill, line, onChange }: { name: string; drawn: Drawn; fill: string; line: string; onChange: (d: Drawn) => void }) {
  const box = useRef<SVGSVGElement>(null), points = useRef<[number, number][]>([]);
  const [now, setNow] = useState(''), [mirror, setMirror] = useState(true), [tool, setTool] = useState<'body' | 'line'>('body'), [order, setOrder] = useState<('body' | 'line')[]>([]);
  const r = (v: number) => Math.max(0, Math.min(100, Math.round(v * 10) / 10));
  const path = (p: [number, number][], closed: boolean) => `M${p.map((q) => q.join(' ')).join('L')}${closed ? 'z' : ''}`;
  const shape = (p: [number, number][]) => {
    const other = p.map(([x, y]): [number, number] => [r(100 - x), y]);
    return tool === 'body' ? path(mirror ? [...p, ...other.reverse()] : p, true) : path(p, false) + (mirror ? path(other, false) : '');
  };
  const at = (e: React.PointerEvent): [number, number] => { const b = box.current!.getBoundingClientRect(); return [r(((e.clientX - b.left) / b.width) * 100), r(((e.clientY - b.top) / b.height) * 100)]; };
  const end = () => {
    const p = points.current; points.current = []; setNow('');
    if (p.length < 3) return;
    onChange({ ...drawn, [tool]: [...drawn[tool], shape(p)] }); setOrder((o) => [...o, tool]);
  };
  const undo = () => { const last = order[order.length - 1] ?? (drawn.line.length ? 'line' : 'body'); setOrder((o) => o.slice(0, -1)); onChange({ ...drawn, [last]: drawn[last].slice(0, -1) }); };
  const empty = !drawn.body.length && !drawn.line.length;
  return (
    <div className="pad">
      <svg ref={box} viewBox="0 0 100 100" role="img" aria-label={`${name}: draw here`} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); points.current = [at(e)]; }}
        onPointerMove={(e) => { const p = points.current; if (!p.length || p.length > 220) return; const q = at(e), l = p[p.length - 1]; if (Math.hypot(q[0] - l[0], q[1] - l[1]) < 1.4) return; p.push(q); setNow(shape(p)); }}
        onPointerUp={end} onPointerCancel={() => { points.current = []; setNow(''); }}>
        {mirror && <path d="M50 0V100" className="axis" />}
        <g fill={fill} stroke={line} strokeWidth={4} strokeLinejoin="round" strokeLinecap="round">
          {drawn.body.map((d, i) => <path key={i} d={d} />)}{drawn.base && <path d="M22 90V82l7-6h42l7 6v8z" />}{drawn.line.map((d, i) => <path key={i} d={d} fill="none" />)}
          {now && <path d={now} fill={tool === 'line' ? 'none' : undefined} opacity={0.75} />}
        </g>
        {empty && !now && <text x="50" y="40" textAnchor="middle">{mirror ? 'Draw one half, top to bottom' : 'Draw the outline'}</text>}
      </svg>
      <div className="row">
        <div className="seg" role="group" aria-label="What you draw"><button type="button" aria-pressed={tool === 'body'} onClick={() => setTool('body')}>Shape</button><button type="button" aria-pressed={tool === 'line'} onClick={() => setTool('line')}>Line</button></div>
        <button type="button" className="btn" aria-pressed={mirror} onClick={() => setMirror(!mirror)}>Mirror</button>
        <button type="button" className="btn" aria-pressed={drawn.base} disabled={empty} onClick={() => onChange({ ...drawn, base: !drawn.base })}>Stand</button>
        <button type="button" className="btn" disabled={empty} onClick={undo}><Undo2 size={18} />Undo</button>
      </div>
    </div>
  );
}
