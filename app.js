const $ = id => document.getElementById(id);
const GLYPH = { k:'♚', q:'♛', r:'♜', b:'♝', n:'♞', p:'♟\uFE0E' };
let state, history = [], sel = -1, targets = [], flipped = false, vsAI = false, timer;

function start(ai) {
  vsAI = ai; flipped = false;
  $('menu').hidden = true; $('game').hidden = false;
  $('flipBtn').hidden = ai;
  reset();
}
function reset() {
  clearTimeout(timer);
  state = newState(); history = []; sel = -1; targets = [];
  $('promo').hidden = true;
  render();
}

function render(animate) {
  const board = $('board'), over = result(state), check = inCheck(state.b, state.t);
  board.innerHTML = '';
  for (let v = 0; v < 64; v++) {
    const i = flipped ? 63 - v : v, p = state.b[i], el = document.createElement('button');
    el.className = 'sq' + (((i >> 3) + i) % 2 ? ' d' : '');
    if (state.last?.includes(i)) el.classList.add('last');
    if (i === sel) el.classList.add('sel');
    if (targets.includes(i)) el.classList.add('hint', ...(p !== ' ' ? ['cap'] : []));
    if (check && p === (state.t === 'w' ? 'K' : 'k')) el.classList.add('check');
    el.setAttribute('aria-label', 'abcdefgh'[i % 8] + (8 - (i >> 3)) + ' ' + p);
    if (p !== ' ') el.innerHTML = `<span class="p ${colorOf(p)}">${GLYPH[p.toLowerCase()]}</span>`;
    el.onclick = () => tap(i);
    board.appendChild(el);
  }
  if (animate && state.last) slide(...state.last);

  const turn = state.t === 'w' ? 'White' : 'Black';
  $('status').textContent = over ||
    (vsAI ? (state.t === 'w' ? 'Your turn' : 'Computer is thinking…') : `${turn} to move`) + (check ? ' (check)' : '');

  const taken = { w: '', b: '' };
  [...history, state].forEach(s => {
    if (s.captured && s.captured !== ' ') taken[colorOf(s.captured)] += GLYPH[s.captured.toLowerCase()];
  });
  $('takenTop').textContent = taken[flipped ? 'b' : 'w'];
  $('takenBottom').textContent = taken[flipped ? 'w' : 'b'];
}

function slide(from, to) {
  const cells = $('board').children, view = i => flipped ? 63 - i : i;
  const a = cells[view(from)], z = cells[view(to)], piece = z.querySelector('.p');
  if (!piece) return;
  piece.style.transition = 'none';
  piece.style.transform = `translate(${a.offsetLeft - z.offsetLeft}px,${a.offsetTop - z.offsetTop}px)`;
  piece.getBoundingClientRect();
  piece.style.transition = piece.style.transform = '';
}

function tap(i) {
  if (result(state) || (vsAI && state.t === 'b')) return;
  if (targets.includes(i)) {
    const from = sel, p = state.b[from];
    if (p.toLowerCase() === 'p' && (i < 8 || i > 55)) return choosePromotion(from, i);
    return play(from, i);
  }
  const p = state.b[i];
  sel = p !== ' ' && colorOf(p) === state.t && i !== sel ? i : -1;
  targets = sel < 0 ? [] : legal(state, sel);
  render();
}

function choosePromotion(from, to) {
  const box = $('promo').firstElementChild;
  box.innerHTML = '';
  for (const t of 'qrbn') {
    const btn = document.createElement('button');
    btn.textContent = GLYPH[t];
    btn.onclick = () => { $('promo').hidden = true; play(from, to, t); };
    box.appendChild(btn);
  }
  $('promo').hidden = false;
}

function play(from, to, promo = 'q') {
  history.push(state);
  state = makeMove(state, from, to, promo);
  sel = -1; targets = [];
  render(true);
  if (vsAI && state.t === 'b' && !result(state)) timer = setTimeout(computerMove, 400);
}

// ---------- Computer player (plays Black) ----------
const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };

// Score from the point of view of the side to move
function evaluate(s) {
  let score = 0;
  s.b.forEach((p, i) => {
    if (p === ' ') return;
    const type = p.toLowerCase(), r = i >> 3, f = i % 8;
    let v = VALUE[type];
    if (type === 'p') v += (colorOf(p) === 'w' ? 6 - r : r - 1) * 8;
    if ('pnbq'.includes(type)) v += (6 - Math.abs(3.5 - r) - Math.abs(3.5 - f)) * 5;
    score += colorOf(p) === s.t ? v : -v;
  });
  return score;
}

const allMoves = s => s.b.flatMap((p, from) => p !== ' ' && colorOf(p) === s.t ? legal(s, from).map(to => [from, to]) : [])
  .sort((a, b) => (VALUE[s.b[b[1]].toLowerCase()] || 0) - (VALUE[s.b[a[1]].toLowerCase()] || 0));

function search(s, depth, alpha, beta) {
  if (s.half >= 100 || s.seen[key(s)] >= 3) return 0;
  const moves = allMoves(s);
  if (!moves.length) return inCheck(s.b, s.t) ? -100000 - depth : 0;
  if (!depth) return evaluate(s);
  for (const [from, to] of moves) {
    const score = -search(makeMove(s, from, to), depth - 1, -beta, -alpha);
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function computerMove() {
  const depth = +$('level').value - 1;
  let best, bestScore = -Infinity;
  for (const [from, to] of allMoves(state)) {
    const score = -search(makeMove(state, from, to), depth, -Infinity, -bestScore) + Math.random() * (depth ? 1 : 80);
    if (score > bestScore) { bestScore = score; best = [from, to]; }
  }
  play(...best);
}

$('aiBtn').onclick = () => start(true);
$('offlineBtn').onclick = () => start(false);
$('newBtn').onclick = () => { if (confirm('Start a new game?')) reset(); };
$('undoBtn').onclick = () => {
  if (!history.length) return;
  clearTimeout(timer);
  do state = history.pop(); while (vsAI && state.t === 'b' && history.length);
  sel = -1; targets = []; $('promo').hidden = true; render();
};
$('flipBtn').onclick = () => { flipped = !flipped; render(); };
$('exitBtn').onclick = () => { clearTimeout(timer); $('game').hidden = true; $('menu').hidden = false; };
