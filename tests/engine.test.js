const test = require('node:test');
const assert = require('node:assert');
const E = require('../engine.js');

const setup = (game, n, opts, first = 0) => ({ game, opts, first, players: [...Array(n)].map((_, i) => ({ id: i, name: 'P' + (i + 1) })) });
const play = (su, log) => { const s = E.start(su); const errs = log.map((a) => E.apply(s, a, su)); return { s, errs, last: errs.at(-1) }; };
const T = (v) => ({ k: 'total', v });
const H = (n) => ({ k: 'hit', n });
const K = (i) => ({ k: 'hit', i });
const D = (m) => ({ k: 'dart', m });
const N = { k: 'next' };
const DBL = { start: 501, out: 'double' };

test('checkout routes add up, end on a double, and cover every possible finish', () => {
  const val = (d) => (d === 'Bull' ? 50 : d[0] === 'T' ? 3 * d.slice(1) : d[0] === 'D' ? 2 * d.slice(1) : +d);
  for (const [n, darts] of Object.entries(E.ROUTES)) {
    assert.equal(darts.reduce((t, d) => t + val(d), 0), +n, n);
    assert.ok(darts.length <= 3 && /^(D\d+|Bull)$/.test(darts.at(-1)), n);
  }
  assert.deepEqual(Object.keys(E.ROUTES).map(Number), [...E.DOUBLE_FINISHES].sort((a, b) => a - b));
  assert.deepEqual([169, 168, 166, 165, 163, 162, 159].filter((n) => E.DOUBLE_FINISHES.has(n)), []);
});
test('every possible finish has correct routes, and the rest have none', () => {
  const val = (d) => (d === 'Bull' ? 50 : d[0] === 'T' ? 3 * d.slice(1) : d[0] === 'D' ? 2 * d.slice(1) : +d);
  for (const out of ['double', 'any']) for (let n = 1; n <= 501; n++) {
    const list = E.routes(n, out);
    assert.equal(list.length > 0, E.canFinish(n, { out }), `${n} ${out}`);
    for (const r of list) {
      assert.ok(r.length <= 3 && r.reduce((t, d) => t + val(d), 0) === n, `${n} ${r}`);
      if (out === 'double') assert.match(r.at(-1), /^(D\d+|Bull)$/);
    }
    assert.equal(new Set(list.map((r) => r.slice().sort().join())).size, list.length);
    const su = setup('x01', 1, { start: n, out });
    assert.equal(!!E.coach(E.start(su), su), list.length > 0);
  }
  assert.deepEqual(E.routes(121, 'double')[0], ['T20', 'T11', 'D14']);
});
test('impossible totals', () => {
  const bad = [...Array(181).keys()].filter((n) => !E.TOTALS.has(n));
  assert.deepEqual(bad, [163, 166, 169, 172, 173, 175, 176, 178, 179]);
  const { s, last } = play(setup('x01', 2, DBL), [T(179)]);
  assert.ok(last); assert.equal(s.turn, 0); assert.equal(s.players[0].score, 501);
});
test('x01 scoring, bust, finish', () => {
  const su = setup('x01', 2, { start: 301, out: 'double' });
  let { s } = play(su, [T(180), T(60), T(120)]);          // 121, then 120 leaves 1: bust
  assert.equal(s.players[0].score, 121); assert.equal(s.players[0].last, 'Bust'); assert.equal(s.turn, 1);
  ({ s } = play(su, [T(180), T(60), T(121)]));
  assert.ok(s.over); assert.deepEqual(s.winners, [0]);
  let r = play(su, [T(132), T(0), T(169)]);
  assert.match(r.last, /Three darts/);
  r = play(su, [T(139), T(0), T(162)]);
  assert.match(r.last, /can't be finished/); assert.equal(r.s.players[0].score, 162);
  ({ s } = play(setup('x01', 1, { start: 301, out: 'any' }), [T(180), T(120), T(1)]));
  assert.ok(s.over);
});
test('cricket closes, scores, and stops scoring when all close', () => {
  const su = setup('cricket', 2, { points: 'on' });
  let r = play(su, [H(20), H(20), H(20), H(20)]);
  assert.equal(r.s.players[0].score, 20);
  r = play(su, [H(20), H(20), H(20), N, H(20), H(20), H(20), N, H(20)]);
  assert.match(r.last, /closed/); assert.equal(r.s.players[0].score, 0);
  r = play(su, [H(20), H(19), H(18), H(17)]);
  assert.match(r.last, /three darts/);
  r = play(su, [H(25), H(25), H(25), H(25), H(25), H(25), H(25)]);
  assert.match(r.last, /three darts/);                    // bull has no treble
});
test('cricket needs points as well as everything closed', () => {
  const su = setup('cricket', 2, { points: 'on' });
  const x3 = (n) => [H(n), H(n), H(n)];
  const base = [...x3(20), ...x3(20), N, ...x3(19), ...x3(18), ...x3(17), N, N, ...x3(16), ...x3(15), N, N];
  let r = play(su, [...base, H(25), H(25), H(25), N]);
  assert.equal(r.s.players[0].score, 60);
  r = play(su, [...base, ...x3(20), H(25), H(25), H(25)]);
  assert.equal(r.s.over, false);                          // all closed, 0 v 60
  r = play(su, [...base, ...x3(20), H(25), H(25), H(25), N, N, ...x3(19), H(19)]);
  assert.deepEqual([r.s.over, r.s.winners], [true, [1]]); // 57 then 76
});
test('killer build-up', () => {
  const su = setup('killer', 3, { mode: 'easy' });
  const nums = [{ k: 'num', n: 7 }, { k: 'num', n: 7 }, { k: 'num', n: 12 }, { k: 'num', n: 3 }];
  let r = play(su, nums);
  assert.match(r.errs[1], /taken/); assert.equal(r.s.phase, 'play'); assert.equal(r.s.turn, 0);
  r = play(su, [...nums, K(1)]); assert.match(r.last, /Not a killer/);
  r = play(su, [...nums, K(0), K(0), K(0), K(1)]);
  assert.ok(r.s.players[0].killer && r.s.players[1].out);
  r = play(su, [...nums, K(0), K(0), K(0), K(1), N]);
  assert.equal(r.s.turn, 2);                              // skips the player who is out
  r = play(su, [...nums, K(0), K(0), K(0), K(1), K(2)]);
  assert.deepEqual(r.s.winners, [0]);
});
test('killer doubles only', () => {
  const su = setup('killer', 2, { mode: 'doubles' });
  const r = play(su, [{ k: 'deal', nums: [4, 9] }, K(0), K(1), K(1), K(1), N, N, K(1)]);
  assert.match(r.errs[4], /three darts/); assert.ok(r.s.over);
});
test('shanghai rounds, instant win and draw', () => {
  const su = setup('shanghai', 2, { rounds: 7 }, 1);
  let r = play(su, [D(1), D(1), D(3), D(0), D(0), D(0)]);
  assert.equal(r.s.players[1].score, 5); assert.equal(r.s.round, 2); assert.equal(r.s.turn, 1);
  r = play(su, [D(3), D(1), D(2)]); assert.deepEqual(r.s.winners, [1]);
  r = play(su, Array(42).fill(D(1)));
  assert.deepEqual(r.s.winners, [0, 1]); assert.equal(r.s.players[0].score, 84);
});
test('random play: rejected input changes nothing, undo equals replay, games end', () => {
  const cfg = { x01: { start: 301, out: 'any' }, cricket: { points: 'on' }, killer: { mode: 'easy' }, shanghai: { rounds: 7 } };
  const R = (n) => Math.floor(Math.random() * n);
  for (const game of Object.keys(cfg)) for (let g = 0; g < 40; g++) {
    const n = 2 + R(7), su = setup(game, n, cfg[game], R(n)); const log = []; const s = E.start(su);
    for (let i = 0; i < 6000 && !s.over; i++) {
      const a = game === 'x01' ? T(R(181)) : game === 'shanghai' ? D(R(4)) : R(4) === 0 ? N
        : game === 'cricket' ? H(E.CRICKET[R(7)]) : s.phase === 'numbers' ? { k: 'num', n: 1 + R(20) } : K(R(n));
      const before = JSON.stringify(s);
      if (E.apply(s, a, su)) assert.equal(JSON.stringify(s), before); else log.push(a);
      if (!s.over && game !== 'x01') assert.ok(E.coach(s, su));
    }
    assert.ok(s.over, game);
    assert.deepEqual(E.replay(su, log), s);
    assert.equal(E.replay(su, log.slice(0, -1)).over, false);
  }
});
