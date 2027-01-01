/* Scoring rules for every game. No DOM here, so it can be tested in Node.
   A game is { setup, log }. State is always rebuilt by replaying the log,
   which is what makes unlimited undo and resume trivial. */
(function (root) {
  'use strict';

  // ---------- X01 ----------
  const SINGLES = [...Array(20)].map((_, i) => i + 1);
  const DART_VALUES = new Set([0, 25, 50]);
  SINGLES.forEach((n) => [1, 2, 3].forEach((m) => DART_VALUES.add(n * m)));
  const DOUBLES = SINGLES.map((n) => n * 2).concat(50);
  const TOTALS = new Set();
  const DOUBLE_FINISHES = new Set();
  for (const a of DART_VALUES) for (const b of DART_VALUES) {
    for (const c of DART_VALUES) TOTALS.add(a + b + c);
    for (const d of DOUBLES) DOUBLE_FINISHES.add(a + b + d);
  }

  const ROUTES = {};
  `170 T20 T20 Bull|167 T20 T19 Bull|164 T20 T18 Bull|161 T20 T17 Bull|160 T20 T20 D20|158 T20 T20 D19
  157 T20 T19 D20|156 T20 T20 D18|155 T20 T19 D19|154 T20 T18 D20|153 T20 T19 D18|152 T20 T20 D16
  151 T20 T17 D20|150 T20 T18 D18|149 T20 T19 D16|148 T20 T20 D14|147 T20 T17 D18|146 T20 T18 D16
  145 T20 T19 D14|144 T20 T20 D12|143 T20 T17 D16|142 T20 T14 D20|141 T20 T19 D12|140 T20 T20 D10
  139 T20 T13 D20|138 T20 T18 D12|137 T20 T19 D10|136 T20 T20 D8|135 T20 T17 D12|134 T20 T14 D16
  133 T20 T19 D8|132 T20 T16 D12|131 T20 T13 D16|130 T20 T18 D8|129 T19 T16 D12|128 T18 T14 D16
  127 T20 T17 D8|126 T19 T19 D6|125 T20 T19 D4|124 T20 T16 D8|123 T19 T16 D9|122 T18 T18 D7
  121 T20 T11 D14|120 T20 20 D20|119 T19 T12 D13|118 T20 18 D20|117 T20 17 D20|116 T20 16 D20
  115 T20 15 D20|114 T20 14 D20|113 T20 13 D20|112 T20 12 D20|111 T20 11 D20|110 T20 10 D20
  109 T20 9 D20|108 T20 8 D20|107 T19 10 D20|106 T20 6 D20|105 T20 5 D20|104 T18 10 D20
  103 T19 6 D20|102 T20 10 D16|101 T17 10 D20|100 T20 D20|99 T19 10 D16|98 T20 D19|97 T19 D20
  96 T20 D18|95 T19 D19|94 T18 D20|93 T19 D18|92 T20 D16|91 T17 D20|90 T18 D18|89 T19 D16
  88 T20 D14|87 T17 D18|86 T18 D16|85 T15 D20|84 T20 D12|83 T17 D16|82 T14 D20|81 T19 D12
  80 T20 D10|79 T19 D11|78 T18 D12|77 T19 D10|76 T20 D8|75 T17 D12|74 T14 D16|73 T19 D8
  72 T16 D12|71 T13 D16|70 T18 D8|69 T19 D6|68 T20 D4|67 T17 D8|66 T10 D18|65 T19 D4
  64 T16 D8|63 T13 D12|62 T10 D16|61 T15 D8|39 7 D16|37 5 D16|35 3 D16|33 1 D16|31 15 D8
  29 13 D8|27 11 D8|25 9 D8|23 7 D8|21 5 D8|19 3 D8|17 9 D4|15 7 D4|13 5 D4|11 3 D4|9 1 D4
  7 3 D2|5 1 D2|3 1 D1`.split(/[|\n]/).forEach((r) => {
    const [n, ...darts] = r.trim().split(' ');
    ROUTES[n] = darts;
  });
  for (let n = 41; n <= 60; n++) ROUTES[n] = [String(n - 40), 'D20'];
  ROUTES[41] = ['9', 'D16'];
  for (let n = 2; n <= 40; n += 2) ROUTES[n] = ['D' + n / 2];

  // Every dart, with how awkward it is to aim at. Lower is better.
  const ALL_DARTS = [];
  const TREBLE_COST = { 20: 0, 19: 1, 18: 2, 17: 3, 16: 5, 15: 6, 14: 7 };
  const DOUBLE_COST = { 20: 0, 16: 0, 18: 2, 12: 2, 10: 2, 8: 2, 4: 3, 14: 3, 6: 4, 2: 5 };
  SINGLES.forEach((n) => {
    ALL_DARTS.push({ t: String(n), v: n, cost: 1, last: 1 }, { t: 'T' + n, v: 3 * n, cost: TREBLE_COST[n] ?? 9, last: 5 },
      { t: 'D' + n, v: 2 * n, cost: 10, last: DOUBLE_COST[n] ?? 7, out: true });
  });
  ALL_DARTS.push({ t: '25', v: 25, cost: 4, last: 4 }, { t: 'Bull', v: 50, cost: 9, last: 6, out: true });

  /** Ways to finish n in three darts, best first. Each one starts on a different dart where possible,
      so there is a choice of where to aim. Empty if it can't be done. */
  const routeCache = {};
  function routes(n, out, max = 3) {
    const key = n + out;
    if (routeCache[key]) return routeCache[key];
    const double = out === 'double';
    const found = [];
    const lasts = ALL_DARTS.filter((d) => !double || d.out);
    const add = (lead, last) => {
      // Trebles first, then the bigger number, which is how people throw them
      const order = lead.slice().sort((a, b) => (b.t[0] === 'T') - (a.t[0] === 'T') || b.v - a.v);
      found.push({ darts: order.concat(last).map((d) => d.t),
        cost: lead.reduce((t, d) => t + d.cost, 0) + (double && last.out ? last.last : last.last + (double ? 0 : last.out ? 4 : 0)) + lead.length * 6 });
    };
    lasts.forEach((last) => {
      const left = n - last.v;
      if (left === 0) add([], last);
      if (left <= 0) return;
      ALL_DARTS.forEach((a, i) => {
        if (a.v === left) add([a], last);
        for (let j = i; j < ALL_DARTS.length; j++) if (a.v + ALL_DARTS[j].v === left) add([a, ALL_DARTS[j]], last);
      });
    });
    found.sort((a, b) => a.cost - b.cost);
    const picked = [];
    if (double && ROUTES[n]) picked.push(ROUTES[n]);
    const same = (a, b) => a.slice().sort().join() === b.slice().sort().join();
    const take = (ok) => found.forEach((f) => {
      if (picked.length < max && !picked.some((p) => same(p, f.darts)) && ok(f.darts)) picked.push(f.darts);
    });
    take((d) => !picked.some((p) => p[0] === d[0]));
    take(() => true);
    return (routeCache[key] = picked);
  }

  const x01 = {
    init(s, o) { s.players.forEach((p) => { p.score = o.start; p.last = null; p.hist = []; }); },
    apply(s, a, o) {
      const p = s.players[s.turn];
      const before = p.score;
      if (a.k === 'bust') {
        p.last = 'Bust'; p.hist.push(0);
        s.note = 'Bust. Score stays at ' + before;
        return advance(s);
      }
      if (a.k !== 'total') return 'Unknown input';
      if (!Number.isInteger(a.v) || a.v < 0 || a.v > 180) return 'The most you can score is 180';
      if (!TOTALS.has(a.v)) return `Three darts can't score ${a.v}`;
      const left = before - a.v;
      if (left === 0) {
        if (o.out === 'double' && !DOUBLE_FINISHES.has(before)) return `${before} can't be finished in three darts`;
        p.score = 0; p.last = a.v; p.hist.push(a.v);
        return finish(s, [s.turn]);
      }
      if (left < 0 || (left === 1 && o.out === 'double')) {
        p.last = 'Bust'; p.hist.push(0);
        s.note = 'Bust. Score stays at ' + before;
      } else { p.score = left; p.last = a.v; p.hist.push(a.v); }
      advance(s);
    },
    // Only speaks up when there is a finish on. Anything more is noise at the oche.
    coach(s, o) {
      const route = routes(s.players[s.turn].score, o.out)[0];
      return route ? 'Finish: ' + route.join(', ') : '';
    },
  };

  // ---------- Cricket ----------
  const CRICKET = [20, 19, 18, 17, 16, 15, 25];
  const cricket = {
    init(s) { s.players.forEach((p) => { p.score = 0; p.marks = {}; CRICKET.forEach((n) => { p.marks[n] = 0; }); }); },
    apply(s, a, o) {
      if (a.k === 'next') return void advance(s);
      if (a.k !== 'hit' || !CRICKET.includes(a.n)) return 'Unknown input';
      const p = s.players[s.turn];
      const others = s.players.filter((q) => q !== p);
      const scores = o.points === 'on' && others.some((q) => q.marks[a.n] < 3);
      const name = a.n === 25 ? 'Bull' : a.n;
      if (p.marks[a.n] >= 3 && !scores) return `${name} is closed`;
      if (dartsNeeded(s.visit.concat(a.n)) > 3) return "That's more than three darts. Tap Next";
      s.visit.push(a.n);
      if (p.marks[a.n] < 3) p.marks[a.n]++; else p.score += a.n;
      if (CRICKET.every((n) => p.marks[n] >= 3) && others.every((q) => p.score >= q.score)) finish(s, [s.turn]);
    },
    coach(s, o) {
      const p = s.players[s.turn];
      const others = s.players.filter((q) => q !== p);
      const label = (n) => (n === 25 ? 'the bull' : n + 's');
      const open = CRICKET.find((n) => p.marks[n] < 3);
      const best = Math.max(0, ...others.map((q) => q.score));
      const scoring = o.points === 'on' && CRICKET.find((n) => p.marks[n] >= 3 && others.some((q) => q.marks[n] < 3));
      if (p.score < best && scoring) return `${best - p.score} behind. Score on ${label(scoring)}`;
      if (open) {
        const need = 3 - p.marks[open];
        return `Aim at ${label(open)}: ${need} more ${need === 1 ? 'hit' : 'hits'} to close`;
      }
      return 'All closed, but you need more points to win';
    },
  };
  /** Fewest darts that could produce these hits: a treble is 3, a double bull 2. */
  function dartsNeeded(hits) {
    const c = {};
    hits.forEach((n) => { c[n] = (c[n] || 0) + 1; });
    return Object.keys(c).reduce((t, n) => t + Math.ceil(c[n] / (n === '25' ? 2 : 3)), 0);
  }

  // ---------- Killer ----------
  const LIVES = 3;
  const killer = {
    init(s, o) {
      s.phase = 'numbers';
      s.players.forEach((p) => { p.num = null; p.killer = false; p.lives = o.mode === 'doubles' ? LIVES : 0; });
    },
    apply(s, a, o) {
      if (s.phase === 'numbers') {
        if (a.k === 'num') {
          if (!SINGLES.includes(a.n)) return 'Pick a number from 1 to 20';
          if (s.players.some((p) => p.num === a.n)) return `${a.n} is taken`;
          s.players[s.turn].num = a.n;
          advance(s);
        } else if (a.k === 'deal') {
          s.players.filter((p) => !p.num).forEach((p, i) => { p.num = a.nums[i]; });
        } else return 'Unknown input';
        if (s.players.every((p) => p.num)) { s.phase = 'play'; s.turn = s.first; }
        return;
      }
      if (a.k === 'next') return void advance(s);
      const me = s.players[s.turn];
      const t = a.k === 'hit' && s.players[a.i];
      if (!t || t.out) return 'Unknown input';
      const doubles = o.mode === 'doubles';
      if (t !== me && !me.killer) return `Not a killer yet. Hit your own ${me.num} first`;
      if (t === me && me.killer && (doubles || me.lives >= LIVES)) return "You're already a killer. Aim at the others";
      const hits = s.visit.concat(t.num);
      if (doubles ? hits.length > 3 : dartsNeeded(hits) > 3) return "That's more than three darts. Tap Next";
      s.visit.push(t.num);
      if (t === me) {
        if (!doubles) me.lives++;
        if (!me.killer && (doubles || me.lives >= LIVES)) { me.killer = true; s.note = `${me.name} is a killer!`; }
      } else {
        t.lives--;
        if (doubles ? t.lives <= 0 : t.lives < 0) { t.out = true; t.lives = 0; s.note = `${t.name} is out!`; }
        const alive = s.players.filter((p) => !p.out);
        if (alive.length === 1) finish(s, [s.turn]);
      }
    },
    coach(s, o) {
      const p = s.players[s.turn];
      if (s.phase === 'numbers') return `${p.name}: throw one dart with your other hand. Tap the number it hits`;
      const d = o.mode === 'doubles' ? 'double ' : '';
      if (!p.killer) {
        if (d) return `Hit double ${p.num} to become a killer`;
        const need = LIVES - p.lives;
        return `${need} more ${need === 1 ? 'hit' : 'hits'} on ${p.num} and you're a killer`;
      }
      const target = s.players.filter((q) => q !== p && !q.out).sort((a, b) => (b.killer - a.killer) || (a.lives - b.lives))[0];
      return target ? `You're a killer. Try ${d}${target.num} to hit ${target.name}` : '';
    },
  };

  // ---------- Shanghai ----------
  const shanghai = {
    init(s) { s.round = 1; s.players.forEach((p) => { p.score = 0; p.visits = 0; p.last = null; }); },
    apply(s, a, o) {
      if (a.k !== 'dart' || ![0, 1, 2, 3].includes(a.m)) return 'Unknown input';
      const p = s.players[s.turn];
      s.visit.push(a.m);
      p.score += a.m * s.round;
      if ([1, 2, 3].every((m) => s.visit.includes(m))) { s.note = 'Shanghai!'; return finish(s, [s.turn]); }
      if (s.visit.length < 3) return;
      p.last = s.visit.reduce((t, m) => t + m, 0) * s.round;
      p.visits++;
      if (s.players.every((q) => q.visits === o.rounds)) {
        const best = Math.max(...s.players.map((q) => q.score));
        return finish(s, s.players.map((q, i) => (q.score === best ? i : -1)).filter((i) => i >= 0));
      }
      advance(s);
      s.round = s.players[s.turn].visits + 1;
    },
    coach(s) {
      const n = s.round;
      const left = [1, 2, 3].filter((m) => !s.visit.includes(m));
      if (left.length === 1 && s.visit.length === 2) return `${['', 'Single', 'Double', 'Treble'][left[0]]} ${n} now wins the game!`;
      return `Only ${n}s count. Treble ${n} scores ${n * 3}`;
    },
  };

  // ---------- Shared ----------
  const RULES = { x01, cricket, killer, shanghai };

  function advance(s) {
    s.visit = [];
    do { s.turn = (s.turn + 1) % s.players.length; } while (s.players[s.turn].out);
  }
  function finish(s, winners) { s.over = true; s.winners = winners; }

  function start(setup) {
    const first = (setup.first || 0) % setup.players.length;
    const s = { game: setup.game, first, turn: first, visit: [], over: false, winners: [], note: '',
      players: setup.players.map((p) => ({ id: p.id, name: p.name })) };
    RULES[setup.game].init(s, setup.opts);
    return s;
  }
  /** Applies one input. Returns an error message, or undefined if accepted.
      A rejected input never changes the state. */
  function apply(s, action, setup) {
    if (s.over) return 'Game over';
    const note = s.note;
    s.note = '';
    const err = RULES[setup.game].apply(s, action, setup.opts);
    if (err) s.note = note;
    return err;
  }
  function replay(setup, log) {
    const s = start(setup);
    log.forEach((a) => apply(s, a, setup));
    return s;
  }
  const coach = (s, setup) => (s.over ? '' : RULES[setup.game].coach(s, setup.opts));
  const canFinish = (n, opts) => (opts.out === 'double' ? DOUBLE_FINISHES.has(n) : TOTALS.has(n));

  const Engine = { start, apply, replay, coach, canFinish, routes, ROUTES, TOTALS, DOUBLE_FINISHES, CRICKET, LIVES };
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
  else root.Engine = Engine;
})(typeof self !== 'undefined' ? self : this);
