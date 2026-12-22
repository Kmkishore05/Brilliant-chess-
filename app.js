const $ = id => document.getElementById(id);
const GLYPH = { k:'♚', q:'♛', r:'♜', b:'♝', n:'♞', p:'♟\uFE0E' };
const PREFIX = 'brilliant-chess-';
let state, history = [], sel = -1, targets = [], flipped = false, online = false, myColor = 'w', peer, conn, notice = '';

function start(isOnline, color = 'w') {
  online = isOnline; myColor = color; flipped = color === 'b';
  $('menu').hidden = true; $('game').hidden = false;
  $('undoBtn').hidden = $('flipBtn').hidden = online;
  reset();
}
function reset() {
  state = newState(); history = []; sel = -1; targets = []; notice = '';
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
  $('status').textContent = notice || over ||
    (online ? (state.t === myColor ? 'Your turn' : "Opponent’s turn") : `${turn} to move`) + (check ? ' (check)' : '');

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
  if (notice || result(state) || (online && state.t !== myColor)) return;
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

function play(from, to, promo = 'q', remote = false) {
  history.push(state);
  state = makeMove(state, from, to, promo);
  sel = -1; targets = [];
  if (online && !remote) conn.send({ type: 'move', from, to, promo });
  render(true);
}

// ---------- Online play (WebRTC through PeerJS) ----------
const say = text => $('msg').textContent = text;

function connect(c, color) {
  conn = c;
  c.on('open', () => { say(''); start(true, color); });
  c.on('data', d => {
    if (d.type === 'new') return reset();
    const p = state.b[d.from];
    if (d.type === 'move' && p && p !== ' ' && colorOf(p) === state.t && state.t !== myColor &&
        legal(state, d.from).includes(d.to) && 'qrbn'.includes(d.promo))
      play(d.from, d.to, d.promo, true);
  });
  c.on('close', () => { notice = 'Opponent disconnected. Press Exit to start again.'; render(); });
}

function makePeer(id) {
  if (typeof Peer === 'undefined') { say('Online play needs an internet connection.'); return null; }
  peer?.destroy();
  peer = id ? new Peer(id) : new Peer();
  peer.on('error', e => say(e.type === 'peer-unavailable' ? 'Room not found. Check the code.' : 'Connection failed. Try again.'));
  return peer;
}

function host() {
  const code = Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.random() * 32 | 0]).join('');
  if (!makePeer(PREFIX + code)) return;
  say('Creating room…');
  peer.on('open', () => {
    say('Waiting for your opponent…');
    $('lobby').hidden = false;
    $('code').textContent = code;
    $('qr').innerHTML = '';
    new QRCode($('qr'), { text: location.href.split(/[?#]/)[0] + '?room=' + code, width: 180, height: 180 });
  });
  peer.on('connection', c => {
    if (conn) return c.on('open', () => c.close());
    connect(c, 'w');
  });
}

function join(code) {
  code = code.trim().toUpperCase();
  if (code.length !== 6) return say('Enter the 6-character room code.');
  if (!makePeer()) return;
  conn = null; $('lobby').hidden = true;
  say('Joining…');
  peer.on('open', () => connect(peer.connect(PREFIX + code, { reliable: true }), 'b'));
}

$('offlineBtn').onclick = () => { peer?.destroy(); conn = null; start(false); };
$('hostBtn').onclick = () => { conn = null; host(); };
$('joinBtn').onclick = () => join($('codeInput').value);
$('newBtn').onclick = () => {
  if (!confirm('Start a new game?')) return;
  if (online && conn?.open) conn.send({ type: 'new' });
  else if (online) return;
  reset();
};
$('undoBtn').onclick = () => { if (history.length) { state = history.pop(); sel = -1; targets = []; render(); } };
$('flipBtn').onclick = () => { flipped = !flipped; render(); };
$('exitBtn').onclick = () => { peer?.destroy(); location.href = location.pathname; };

const room = new URLSearchParams(location.search).get('room');
if (room) join(room);
