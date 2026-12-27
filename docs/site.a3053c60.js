import { Chess } from './vendor/chess.76c7c34f.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const FILES = 'abcdefgh';
const NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const SIDE = c => (c === 'w' ? 'White' : 'Black');
const opp = c => (c === 'w' ? 'b' : 'w');

const POS = {
  fork: 'r3kb1r/pp3ppp/8/1N2p3/4P3/8/PPP2PPP/R3KB1R w KQkq - 0 1',
  pin: 'r1bqk2r/ppp2ppp/2np1n2/1B2p3/1b2P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 0 6',
  hang: 'rnb1kbnr/pppp1ppp/8/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
  disc: 'r5k1/4qppp/8/8/4N3/8/5PPP/4R1K1 w - - 0 1',
  mate: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1',
  start: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
};

/* ---------- attacks (own copy, so we can ask "what does this piece hit") ---------- */
const sqName = (f, r) => FILES[f] + (r + 1);
const fr = sq => [FILES.indexOf(sq[0]), +sq[1] - 1];
const DIRS = { b: [[1, 1], [1, -1], [-1, 1], [-1, -1]], r: [[1, 0], [-1, 0], [0, 1], [0, -1]] };
DIRS.q = DIRS.b.concat(DIRS.r);
const KN = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
function attacksFrom(c, sq) {
  const p = c.get(sq); if (!p) return [];
  const [f, r] = fr(sq), out = [];
  const add = (a, b) => { if (a >= 0 && a < 8 && b >= 0 && b < 8) out.push(sqName(a, b)); };
  if (p.type === 'p') { const d = p.color === 'w' ? 1 : -1; add(f - 1, r + d); add(f + 1, r + d); }
  else if (p.type === 'n') KN.forEach(([a, b]) => add(f + a, r + b));
  else if (p.type === 'k') DIRS.q.forEach(([a, b]) => add(f + a, r + b));
  else DIRS[p.type].forEach(([a, b]) => { let x = f + a, y = r + b; while (x >= 0 && x < 8 && y >= 0 && y < 8) { const s = sqName(x, y); out.push(s); if (c.get(s)) break; x += a; y += b; } });
  return out;
}
function pieces(c, color) { const o = []; c.board().forEach(row => row.forEach(p => { if (p && (!color || p.color === color)) o.push(p); })); return o; }

/* ---------- threat radar: a JavaScript copy of threats.py ---------- */
function detect(c) {
  const T = [], side = c.turn(), them = opp(side);
  // hanging pieces (both colours)
  pieces(c).forEach(p => {
    if (p.type === 'k') return;
    if (c.attackers(p.square, opp(p.color)).length && !c.attackers(p.square, p.color).length) {
      const by = c.attackers(p.square, opp(p.color))[0];
      T.push({ type: 'Hanging', sev: p.type === 'q' || p.type === 'r' ? 'high' : 'medium', text: `${SIDE(p.color)}'s ${NAME[p.type]} on ${p.square} has no defender and can be taken.`, arrows: [[by, p.square]], hot: [p.square] });
    }
  });
  const moves = c.moves({ verbose: true }).sort((a, b) => /[+#]/.test(b.san) - /[+#]/.test(a.san));
  // mate in one
  for (const m of moves) { c.move(m); const mate = c.isCheckmate(); c.undo(); if (mate) { T.push({ type: 'Mate in one', sev: 'critical', text: `${m.san} ends the game. ${SIDE(side)} has mate in one.`, arrows: [[m.from, m.to]], hot: [m.to] }); break; } }
  // forks
  let forks = 0;
  for (const m of moves) {
    if (forks >= 3) break;
    c.move(m);
    const hit = attacksFrom(c, m.to).filter(s => { const t = c.get(s); return t && t.color === them && 'qrk'.includes(t.type); });
    c.undo();
    if (hit.length >= 2) {
      forks++;
      const names = hit.map(s => `the ${NAME[c.get(s).type]} on ${s}`).join(' and ');
      T.push({ type: 'Fork', sev: 'critical', text: `${m.san} puts a ${NAME[m.piece]} on ${m.to} that hits ${names} at once.`, arrows: [[m.from, m.to], ...hit.map(s => [m.to, s])], hot: hit });
    }
  }
  // pins (both colours)
  ['w', 'b'].forEach(col => {
    const king = pieces(c, col).find(p => p.type === 'k'); if (!king) return;
    const [kf, kr] = fr(king.square);
    DIRS.q.forEach(([a, b]) => {
      let x = kf + a, y = kr + b, mine = null;
      while (x >= 0 && x < 8 && y >= 0 && y < 8) {
        const s = sqName(x, y), p = c.get(s);
        if (p) {
          if (!mine) { if (p.color !== col) break; mine = { s, p }; }
          else {
            const diag = a !== 0 && b !== 0;
            if (p.color !== col && (p.type === 'q' || (diag ? p.type === 'b' : p.type === 'r')))
              T.push({ type: 'Pin', sev: 'high', text: `${SIDE(col)}'s ${NAME[mine.p.type]} on ${mine.s} is pinned to its king by the ${NAME[p.type]} on ${s}.`, arrows: [[s, king.square]], hot: [mine.s] });
            break;
          }
        }
        x += a; y += b;
      }
    });
  });
  // discovered attacks
  const target = pieces(c, them).filter(p => p.type === 'k' || p.type === 'q').map(p => p.square);
  const sliders = pieces(c, side).filter(p => 'bqr'.includes(p.type));
  const before = new Map(sliders.map(p => [p.square, attacksFrom(c, p.square)]));
  let disc = 0;
  for (const m of moves) {
    if (disc >= 2) break;
    c.move(m);
    for (const s of sliders) {
      if (s.square === m.from) continue;
      const now = attacksFrom(c, s.square);
      const t = target.find(x => now.includes(x) && !before.get(s.square).includes(x));
      if (t) { disc++; T.push({ type: 'Discovered', sev: 'critical', text: `Moving the ${NAME[m.piece]} with ${m.san} opens the ${NAME[s.type]} on ${s.square} onto the ${NAME[c.get(t).type]} on ${t}.`, arrows: [[m.from, m.to], [s.square, t]], hot: [t] }); break; }
    }
    c.undo();
  }
  const seen = new Set();
  const rank = { critical: 0, high: 1, medium: 2, low: 3 };
  return T.filter(t => !seen.has(t.text) && seen.add(t.text)).sort((a, b) => rank[a.sev] - rank[b.sev]);
}

/* ---------- board drawing ---------- */
function pieceSvg(p) { return `<svg class="pc ${p.color}" viewBox="0 0 45 45" aria-hidden="true"><use href="#${p.type}"/></svg>`; }
function drawBoard(el, c, flip, coords) {
  const out = [];
  for (let i = 0; i < 64; i++) {
    const row = Math.floor(i / 8), col = i % 8;
    const f = flip ? 7 - col : col, r = flip ? row : 7 - row, s = sqName(f, r), p = c.get(s);
    const lbl = p ? `${SIDE(p.color)} ${NAME[p.type]} on ${s}` : s;
    let co = '';
    if (coords) { if (row === 7) co += `<span class="co f">${FILES[f]}</span>`; if (col === 0) co += `<span class="co r">${r + 1}</span>`; }
    out.push(`<button type="button" class="sq${(f + r) % 2 === 0 ? ' dk' : ''}" data-sq="${s}" aria-label="${lbl}" tabindex="${i === 0 ? 0 : -1}">${p ? pieceSvg(p) : ''}${co}</button>`);
  }
  el.innerHTML = out.join('');
}
const center = (s, flip) => { const [f, r] = fr(s); return [(flip ? 7 - f : f) * 100 + 50, (flip ? r : 7 - r) * 100 + 50]; };
function drawArrows(svg, list, flip, animate) {
  const defs = `<defs><marker id="ah${svg.id}r" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto"><path d="M0 0L10 5 0 10z" fill="#c8321f"/></marker><marker id="ah${svg.id}g" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto"><path d="M0 0L10 5 0 10z" fill="#b5862c"/></marker></defs>`;
  svg.innerHTML = defs + list.map(([a, b, sev], i) => {
    const [x1, y1] = center(a, flip), [x2, y2] = center(b, flip);
    const len = Math.hypot(x2 - x1, y2 - y1), k = (len - 34) / len;
    const ex = x1 + (x2 - x1) * k, ey = y1 + (y2 - y1) * k, col = sev === 'medium' ? 'g' : 'r';
    const dash = animate && !reduce ? ` style="stroke-dasharray:${len};stroke-dashoffset:${len};animation:draw .6s ${0.35 * i + 0.3}s ease forwards"` : '';
    return `<line x1="${x1}" y1="${y1}" x2="${ex}" y2="${ey}" stroke="${col === 'g' ? '#b5862c' : '#c8321f'}" stroke-width="16" opacity=".85" marker-end="url(#ah${svg.id}${col})"${dash}/>`;
  }).join('');
}
const st = document.createElement('style'); st.textContent = '@keyframes draw{to{stroke-dashoffset:0}}'; document.head.appendChild(st);

/* ---------- cover ---------- */
(() => {
  const c = new Chess(POS.fork);
  drawBoard($('#coverBoard'), c, false, false);
  $$('#coverBoard .sq').forEach(b => { b.tabIndex = -1; b.setAttribute('aria-hidden', 'true'); });
  drawArrows($('#coverArrows'), [['b5', 'c7'], ['c7', 'e8'], ['c7', 'a8']], false, true);
  ['e8', 'a8'].forEach(s => $(`#coverBoard [data-sq="${s}"]`).classList.add('hot'));
})();

/* ---------- radar ---------- */
const radar = (() => {
  const el = $('#board'), svg = $('#arrows'), list = $('#threats');
  let c = new Chess(POS.fork), flip = false, sel = null, last = null;
  function render() {
    drawBoard(el, c, flip, true);
    if (last) [last.from, last.to].forEach(s => $(`[data-sq="${s}"]`, el).classList.add('last'));
    if (c.inCheck()) { const k = pieces(c, c.turn()).find(p => p.type === 'k'); if (k) $(`[data-sq="${k.square}"]`, el).classList.add('chk'); }
    const T = detect(c);
    const arrows = [];
    T.slice(0, 4).forEach(t => { t.arrows.forEach(a => arrows.push([a[0], a[1], t.sev])); t.hot.forEach(s => $(`[data-sq="${s}"]`, el).classList.add('hot')); });
    drawArrows(svg, arrows, flip, true);
    if (!T.length) list.innerHTML = `<li class="none">The radar is quiet. Nothing is hanging, pinned or forked right now.</li>`;
    else list.innerHTML = T.slice(0, 6).map(t => `<li class="${t.sev}"><span class="tag">${t.type}</span><b>${t.text}</b><small>${t.sev}</small></li>`).join('');
    const over = c.isCheckmate() ? `Checkmate. ${SIDE(opp(c.turn()))} wins.` : c.isDraw() ? 'Draw.' : `${SIDE(c.turn())} to move${c.inCheck() ? ', in check' : ''}`;
    $('#turnTxt').textContent = over; $('#turnDot').className = c.turn();
    $('#fen').textContent = c.fen();
  }
  function clear() { $$('.sel,.tgt', el).forEach(b => b.classList.remove('sel', 'tgt', 'cap')); }
  function pick(s) {
    const p = c.get(s);
    if (sel) {
      const m = c.moves({ square: sel, verbose: true }).find(m => m.to === s);
      if (m) { c.move({ from: sel, to: s, promotion: 'q' }); last = m; sel = null; render(); $('#hint').textContent = `${m.san}. You play both sides, so it's ${SIDE(c.turn())}'s turn.`; focusSq(s); return; }
    }
    clear(); sel = null;
    if (p && p.color === c.turn()) {
      sel = s; $(`[data-sq="${s}"]`, el).classList.add('sel');
      c.moves({ square: s, verbose: true }).forEach(m => { const b = $(`[data-sq="${m.to}"]`, el); b.classList.add('tgt'); if (m.captured) b.classList.add('cap'); });
    }
  }
  function focusSq(s) { const b = $(`[data-sq="${s}"]`, el); if (b) { $$('.sq', el).forEach(x => x.tabIndex = -1); b.tabIndex = 0; } }
  el.addEventListener('click', e => { const b = e.target.closest('.sq'); if (b) pick(b.dataset.sq); });
  el.addEventListener('keydown', e => {
    const b = e.target.closest('.sq'); if (!b) return;
    const i = $$('.sq', el).indexOf(b), d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 8, ArrowUp: -8 }[e.key];
    if (d) { e.preventDefault(); const n = $$('.sq', el)[Math.max(0, Math.min(63, i + d))]; b.tabIndex = -1; n.tabIndex = 0; n.focus(); }
  });
  function load(k) { c = new Chess(POS[k]); sel = null; last = null; render(); $$('.presets button').forEach(b => b.setAttribute('aria-pressed', b.dataset.pos === k)); $('#hint').textContent = k === 'start' ? 'A fresh board. Tap a piece, then a square.' : 'Try the move the radar points at, or any other.'; }
  $$('.presets button').forEach(b => b.addEventListener('click', () => load(b.dataset.pos)));
  $('#undo').addEventListener('click', () => { if (c.undo()) { last = null; sel = null; render(); } });
  $('#flip').addEventListener('click', () => { flip = !flip; render(); });
  $('#copyFen').addEventListener('click', e => copy(c.fen(), e.currentTarget));
  render();
  return { render };
})();

/* ---------- vision story ---------- */
(() => {
  const sec = $('#vision'), vb = $('#vBoard'), fenEl = $('#vFen'), steps = $$('#vSteps li');
  const FEN = fenEl.textContent.trim(), c = new Chess(FEN);
  const cells = [];
  for (let i = 0; i < 64; i++) {
    const row = Math.floor(i / 8), col = i % 8, s = sqName(col, 7 - row), p = c.get(s);
    const letter = p ? (p.color === 'w' ? p.type.toUpperCase() : p.type) : '';
    cells.push(`<div class="${(col + 7 - row) % 2 === 0 ? 'dk' : ''}">${p ? pieceSvg(p) : ''}<span>${letter}</span></div>`);
  }
  vb.innerHTML = cells.join('');
  const clamp = v => Math.max(0, Math.min(1, v));
  function set(p) {
    const box = clamp(p / 0.2), w = clamp((p - 0.24) / 0.22), lab = clamp((p - 0.5) / 0.2), typ = clamp((p - 0.74) / 0.2);
    vb.style.setProperty('--box', (box * (1 - lab * .7)).toFixed(3)); vb.style.setProperty('--w', w.toFixed(3)); vb.style.setProperty('--lab', lab.toFixed(3));
    const n = Math.round(FEN.length * typ); fenEl.textContent = typ > 0 ? FEN.slice(0, n) + (n < FEN.length ? '▍' : '') : '';
    const on = p < 0.24 ? 0 : p < 0.5 ? 1 : p < 0.74 ? 2 : 3;
    steps.forEach((li, i) => li.classList.toggle('on', i === on));
  }
  if (reduce) { set(1); steps.forEach(li => li.classList.add('on')); return; }
  let tick = false;
  function onScroll() { if (tick) return; tick = true; requestAnimationFrame(() => { tick = false; const r = sec.getBoundingClientRect(); set(clamp(-r.top / (r.height - innerHeight))); }); }
  addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll); onScroll();
})();

/* ---------- grades ---------- */
(() => {
  const inp = $('#delta'), out = $('#deltaOut'), line = $('#gradeLine');
  const LINES = { brilliant: 'Brilliant. The position swung your way by more than a pawn and a half.', excellent: 'Excellent. You found more than the position was offering.', good: 'A solid move. You kept what you had.', inaccuracy: 'An inaccuracy. Small, but the engine noticed.', mistake: 'A mistake. Up to a pawn and a half slipped away.', blunder: 'A blunder. The game turned on this move.' };
  function grade(d) { return d > 1.5 ? 'brilliant' : d > 0.5 ? 'excellent' : d > -0.1 ? 'good' : d > -0.5 ? 'inaccuracy' : d > -1.5 ? 'mistake' : 'blunder'; }
  function upd() { const d = inp.value / 10, g = grade(d); out.textContent = (d > 0 ? '+' : d < 0 ? '−' : '+') + Math.abs(d).toFixed(1); $$('#badges li').forEach(li => li.classList.toggle('on', li.dataset.g === g)); line.textContent = LINES[g]; }
  inp.addEventListener('input', upd); upd();
  $$('#badges li').forEach(li => li.addEventListener('click', () => { const m = { blunder: -22, mistake: -9, inaccuracy: -3, good: 2, excellent: 9, brilliant: 22 }[li.dataset.g]; inp.value = m; upd(); }));
})();

/* ---------- copy ---------- */
function copy(text, btn) {
  const done = () => { const t = btn.textContent; btn.textContent = 'Copied'; setTimeout(() => (btn.textContent = t), 1400); };
  if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, () => {}); 
}
$$('.term .copy').forEach(b => b.addEventListener('click', () => copy($('code', b.parentNode).textContent, b)));

/* ---------- reveal ---------- */
(() => {
  const els = $$('.cols article, .prints figure');
  if (reduce || !('IntersectionObserver' in window)) return;
  els.forEach(e => e.classList.add('rv'));
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  els.forEach(e => io.observe(e));
  const sweep = () => els.forEach(e => { if (e.getBoundingClientRect().top < innerHeight) e.classList.add('in'); });
  addEventListener('hashchange', () => setTimeout(sweep, 60)); addEventListener('load', sweep); addEventListener('scroll', () => { if (Math.abs(scrollY - (sweep.y || 0)) > innerHeight * 1.5) sweep(); sweep.y = scrollY; }, { passive: true });
})();
