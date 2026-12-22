// Board: 64 squares, index 0 = a8. Uppercase = white, lowercase = black.
const colorOf = p => p === p.toUpperCase() ? 'w' : 'b';
const other = c => c === 'w' ? 'b' : 'w';
const N = [[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]];
const DIAG = [[1,1],[1,-1],[-1,1],[-1,-1]], LINE = [[1,0],[-1,0],[0,1],[0,-1]];
const at = (r, f) => r >= 0 && r < 8 && f >= 0 && f < 8 ? r * 8 + f : -1;

function newState() {
  const s = { b: [...('rnbqkbnr' + 'p'.repeat(8) + ' '.repeat(32) + 'P'.repeat(8) + 'RNBQKBNR')],
    t: 'w', castle: 'KQkq', ep: -1, half: 0, seen: {} };
  s.seen[key(s)] = 1;
  return s;
}
const key = s => s.b.join('') + s.t + s.castle + s.ep;

function attacked(b, sq, by) {
  const r = sq >> 3, f = sq % 8;
  const is = (i, types) => i >= 0 && b[i] !== ' ' && colorOf(b[i]) === by && types.includes(b[i].toLowerCase());
  const pr = by === 'w' ? r + 1 : r - 1;
  if (is(at(pr, f - 1), 'p') || is(at(pr, f + 1), 'p')) return true;
  if (N.some(([y, x]) => is(at(r + y, f + x), 'n'))) return true;
  if ([...DIAG, ...LINE].some(([y, x]) => is(at(r + y, f + x), 'k'))) return true;
  const ray = (dirs, types) => dirs.some(([y, x]) => {
    for (let i = 1; i < 8; i++) {
      const j = at(r + y * i, f + x * i);
      if (j < 0) return false;
      if (b[j] !== ' ') return is(j, types);
    }
  });
  return ray(DIAG, 'bq') || ray(LINE, 'rq');
}
const inCheck = (b, c) => attacked(b, b.indexOf(c === 'w' ? 'K' : 'k'), other(c));

function pseudo(s, from) {
  const b = s.b, p = b[from], c = colorOf(p), type = p.toLowerCase(), r = from >> 3, f = from % 8, out = [];
  const add = to => { if (to >= 0 && (b[to] === ' ' || colorOf(b[to]) !== c)) out.push(to); };
  if (type === 'p') {
    const d = c === 'w' ? -1 : 1, one = at(r + d, f);
    if (one >= 0 && b[one] === ' ') {
      out.push(one);
      if (r === (c === 'w' ? 6 : 1) && b[at(r + 2 * d, f)] === ' ') out.push(at(r + 2 * d, f));
    }
    for (const x of [-1, 1]) {
      const to = at(r + d, f + x);
      if (to >= 0 && (to === s.ep || (b[to] !== ' ' && colorOf(b[to]) !== c))) out.push(to);
    }
  } else if (type === 'n') N.forEach(([y, x]) => add(at(r + y, f + x)));
  else if (type === 'k') {
    [...DIAG, ...LINE].forEach(([y, x]) => add(at(r + y, f + x)));
    const home = c === 'w' ? 60 : 4, e = other(c), rook = c === 'w' ? 'R' : 'r';
    const [ks, qs] = c === 'w' ? 'KQ' : 'kq';
    const safe = list => list.every(i => !attacked(b, i, e));
    const empty = list => list.every(i => b[i] === ' ');
    if (from === home) {
      if (s.castle.includes(ks) && b[home + 3] === rook && empty([home + 1, home + 2]) && safe([home, home + 1, home + 2])) out.push(home + 2);
      if (s.castle.includes(qs) && b[home - 4] === rook && empty([home - 1, home - 2, home - 3]) && safe([home, home - 1, home - 2])) out.push(home - 2);
    }
  } else {
    const dirs = type === 'b' ? DIAG : type === 'r' ? LINE : [...DIAG, ...LINE];
    for (const [y, x] of dirs) for (let i = 1; i < 8; i++) {
      const to = at(r + y * i, f + x * i);
      if (to < 0) break;
      add(to);
      if (b[to] !== ' ') break;
    }
  }
  return out;
}

// Returns a new state; the old one is left untouched (used for undo).
function makeMove(s, from, to, promo = 'q') {
  const b = [...s.b], p = b[from], c = colorOf(p), type = p.toLowerCase();
  let captured = b[to];
  b[to] = p; b[from] = ' ';
  if (type === 'p' && to === s.ep) {
    const i = to + (c === 'w' ? 8 : -8);
    captured = b[i]; b[i] = ' ';
  }
  if (type === 'p' && (to < 8 || to > 55)) b[to] = c === 'w' ? promo.toUpperCase() : promo;
  if (type === 'k' && Math.abs(to - from) === 2) {
    const rf = to > from ? from + 3 : from - 4, rt = (from + to) / 2;
    b[rt] = b[rf]; b[rf] = ' ';
  }
  let castle = s.castle;
  for (const [sq, lost] of [[60,'KQ'],[4,'kq'],[63,'K'],[56,'Q'],[7,'k'],[0,'q']])
    if (from === sq || to === sq) castle = [...castle].filter(x => !lost.includes(x)).join('');
  const n = { b, t: other(c), castle, ep: type === 'p' && Math.abs(to - from) === 16 ? (from + to) / 2 : -1,
    half: type === 'p' || captured !== ' ' ? 0 : s.half + 1, seen: { ...s.seen }, last: [from, to], captured };
  n.seen[key(n)] = (n.seen[key(n)] || 0) + 1;
  return n;
}

const legal = (s, from) => pseudo(s, from).filter(to => !inCheck(makeMove(s, from, to).b, colorOf(s.b[from])));

function result(s) {
  const canMove = s.b.some((p, i) => p !== ' ' && colorOf(p) === s.t && legal(s, i).length);
  if (!canMove) return inCheck(s.b, s.t) ? `Checkmate. ${s.t === 'w' ? 'Black' : 'White'} wins` : 'Draw by stalemate';
  if (s.half >= 100) return 'Draw by the fifty-move rule';
  if (s.seen[key(s)] >= 3) return 'Draw by repetition';
  const rest = s.b.map((p, i) => ({ p: p.toLowerCase(), shade: ((i >> 3) + i) % 2 })).filter(x => x.p !== ' ' && x.p !== 'k');
  if (!rest.length || (rest.length === 1 && 'bn'.includes(rest[0].p)) ||
      rest.every(x => x.p === 'b' && x.shade === rest[0].shade)) return 'Draw: not enough pieces to checkmate';
  return '';
}
