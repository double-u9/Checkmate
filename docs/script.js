(() => {
  const P = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘', P: '♙', k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
  // positions given as FEN piece placement; the page draws them, then "scans" them back into FEN
  const POS = [
    { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R', side: 'b', castle: 'KQkq', note: 'Italian opening' },
    { fen: 'r2q1rk1/pp2bppp/2n1pn2/3p4/3P1B2/2PBPN2/PP3PPP/RN1Q1RK1', side: 'w', castle: '-', note: 'London setup' },
    { fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1', side: 'w', castle: '-', note: 'Back-rank endgame' },
    { fen: 'rnbqkb1r/pp2pppp/3p1n2/8/3NP3/8/PPP2PPP/RNBQKB1R', side: 'w', castle: 'KQkq', note: 'Open Sicilian' }
  ];
  const board = document.getElementById('board'), fenEl = document.getElementById('fen');
  const status = document.getElementById('status'), line = document.getElementById('scanline');
  const scanBtn = document.getElementById('scan'), nextBtn = document.getElementById('next');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let idx = 0, grid = [], busy = false;

  function expand(f) { return f.split('/').map(r => r.replace(/\d/g, d => '.'.repeat(+d)).split('')); }
  function draw() {
    grid = expand(POS[idx].fen); board.innerHTML = '';
    const files = 'abcdefgh';
    grid.forEach((row, r) => row.forEach((c, f) => {
      const s = document.createElement('div');
      s.className = 'sq ' + ((r + f) % 2 ? 'd' : 'l');
      s.dataset.lab = c === '.' ? '·' : c;
      s.title = files[f] + (8 - r);
      if (c !== '.') { const sp = document.createElement('span'); sp.className = 'pc ' + (c === c.toUpperCase() ? 'w' : 'b'); sp.textContent = P[c]; s.appendChild(sp); }
      board.appendChild(s);
    }));
    fenEl.textContent = '—'; status.textContent = 'IDLE · ' + POS[idx].note.toUpperCase();
  }
  // read the grid back like the classifier output would be read
  function toFen(g) {
    return g.map(row => { let out = '', e = 0; row.forEach(c => { if (c === '.') e++; else { if (e) out += e; e = 0; out += c; } }); return out + (e || ''); }).join('/');
  }
  function scan() {
    if (busy) return; busy = true; scanBtn.disabled = nextBtn.disabled = true;
    const sqs = [...board.children]; sqs.forEach(s => s.classList.remove('hit'));
    status.textContent = 'DETECTING BOARD…';
    const fen = toFen(grid) + ' ' + POS[idx].side + ' ' + POS[idx].castle + ' - 0 1';
    const bh = board.offsetHeight, top0 = board.offsetTop;
    line.style.opacity = 1;
    const T = reduce ? 1 : 1600, t0 = performance.now();
    let shown = 0;
    function frame(now) {
      const k = Math.min(1, (now - t0) / T);
      line.style.top = (top0 + k * bh) + 'px';
      const rows = Math.floor(k * 8.001);
      while (shown < rows * 8) sqs[shown++].classList.add('hit');
      status.textContent = 'CLASSIFYING ' + Math.min(64, rows * 8) + '/64';
      if (k < 1) return requestAnimationFrame(frame);
      line.style.opacity = 0; status.textContent = 'FEN READY';
      typeOut(fen);
    }
    requestAnimationFrame(frame);
  }
  function typeOut(s) {
    let i = 0; fenEl.textContent = '';
    const step = () => {
      i += reduce ? s.length : 2; fenEl.textContent = s.slice(0, i);
      if (i < s.length) setTimeout(step, 18);
      else { busy = false; scanBtn.disabled = nextBtn.disabled = false; setTimeout(() => [...board.children].forEach(x => x.classList.remove('hit')), 1200); }
    };
    step();
  }
  scanBtn.addEventListener('click', scan);
  nextBtn.addEventListener('click', () => { if (busy) return; idx = (idx + 1) % POS.length; draw(); });
  draw();
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver(es => { if (es[0].isIntersecting) { io.disconnect(); setTimeout(scan, 600); } });
    io.observe(board);
  }
})();
