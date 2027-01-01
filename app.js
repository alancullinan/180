(function () {
  'use strict';
  const VERSION = document.querySelector('script[src*="app.js"]')?.src.split('v=')[1] || 'preview';
  const KEY = '180:data'; // prefixed because other apps may share this origin
  const app = document.getElementById('app');
  const live = document.getElementById('live');
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const uid = () => Math.random().toString(36).slice(2, 10);
  const gameOf = (id) => GAMES.find((g) => g.id === id);

  // ---------- Saved data (one store only) ----------
  let data = load();
  function load() {
    const fresh = { players: [{ id: uid(), name: 'Home' }, { id: uid(), name: 'Away' }], picked: null, opts: {}, coach: true, current: null };
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d && Array.isArray(d.players)) {
        // The first placeholders had numbers, which clashed with the throwing order.
        d.players.forEach((p) => { p.name = { 'Player 1': 'Home', 'Player 2': 'Away' }[p.name] || p.name; });
        return Object.assign(fresh, d);
      }
    } catch (e) { /* unreadable or blocked storage: start fresh */ }
    return fresh;
  }
  let saveFailed = false;
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); saveFailed = false; } catch (e) { saveFailed = true; }
    return !saveFailed;
  }

  // ---------- Screen state ----------
  let ui = { screen: 'home', game: null, back: 'home', filter: {}, editing: false, typed: '', err: '', status: '' };
  let state = null;
  if (data.current) {
    try { state = Engine.replay(data.current.setup, data.current.log); } catch (e) { data.current = null; }
    if (state && !state.over) ui.screen = 'play';
  }
  if (!data.picked) data.picked = data.players.slice(0, 2).map((p) => p.id);

  const optsFor = (g) => Object.fromEntries(g.opts.map((o) => [o.key, data.opts[g.id]?.[o.key] ?? o.def]));

  // ---------- Screens ----------
  const btn = (act, label, o = {}) => `<button data-act="${act}"${o.v !== undefined ? ` data-v="${esc(o.v)}"` : ''}${o.c ? ` class="${o.c}"` : ''}${o.s ? ` style="${o.s}"` : ''}${o.off ? ' disabled' : ''}${o.on !== undefined ? ` aria-pressed="${!!o.on}"` : ''}${o.a ? ` aria-label="${esc(o.a)}"` : ''}>${label}</button>`;

  const FILTERS = [
    ['solo', 'On my own', (g) => g.min === 1], ['group', '3 or more players', (g) => g.id !== 'x01'],
    ['easy', 'Good for beginners', (g) => g.easy], ['short', '15 minutes or less', (g) => g.mins <= 15]];

  // One colour per player, in throwing order. All dark enough for white text.
  const COLOURS = ['#5a1f5c', '#0b5563', '#7a1f3a', '#8a4b12', '#1f5a3c', '#2b3c8c', '#5c5a14', '#56505f'];

  const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

  function home() {
    const list = GAMES.filter((g) => g.id !== 'x01' && FILTERS.every(([k, , ok]) => !ui.filter[k] || ok(g)));
    const unfinished = state && !state.over;
    return `<div class="page">
      <section class="feature rays"><div class="wrap"><div class="bar"><h1>180</h1>${btn('go', 'Settings', { v: 'settings', c: 'quiet' })}</div>
        <div class="giant">501</div><p>${gameOf('x01').aim}</p>
        <div class="row">${btn('setup', 'Play', { v: 'x01', c: 'go' })}${btn('rules', 'How to play', { v: 'x01', c: 'glass' })}</div></div></section>
      <div class="wrap">
      ${unfinished ? btn('go', `Carry on with ${esc(gameOf(state.game).name)}`, { v: 'play', c: 'go resume' }) : ''}
      <h2>More games</h2>
      <div class="chips">${FILTERS.map(([k, l]) => btn('filter', l, { v: k, on: ui.filter[k] })).join('')}</div>
      <div class="cards">${list.map((g) => `<section class="card"><h3>${g.name}</h3><p>${g.aim}</p>
        <div class="meta">${g.best} · about ${g.mins} min</div>
        <div class="row">${btn('rules', 'How to play', { v: g.id })}${btn('setup', 'Play', { v: g.id, c: 'go' })}</div></section>`).join('')
        || '<p>No game fits all of those. Turn one off to see more.</p>'}</div>
    </div></div>`;
  }

  function setup() {
    const g = gameOf(ui.game), opts = optsFor(g), n = data.picked.length;
    const bench = data.players.filter((p) => !data.picked.includes(p.id));
    const players = ui.editing
      ? data.players.map((p) => `<div class="edit"><input data-name="${p.id}" value="${esc(p.name)}" maxlength="16" aria-label="Player name">${btn('remove', 'Remove', { v: p.id, a: 'Remove ' + p.name })}</div>`).join('')
      : `<ol class="order">${data.picked.map((id, i) => {
        const name = data.players.find((p) => p.id === id).name;
        return `<li style="--c:${COLOURS[i]}"><b>${ORDINAL[i]}</b><span>${esc(name)}</span>${i ? btn('up', '↑', { v: id, a: `Move ${name} up` }) : ''}${btn('pick', '✕', { v: id, a: `Leave ${name} out` })}</li>`;
      }).join('')}</ol>${bench.length ? `<p class="note">Not playing. Tap to add</p><div class="chips bench">${bench.map((p) => btn('pick', '+ ' + esc(p.name), { v: p.id })).join('')}</div>` : ''}`;
    const why = n < g.min ? `Pick at least ${g.min} player${g.min > 1 ? 's' : ''}` : '';
    return `<div class="page"><div class="wrap">
      <div class="bar">${btn('go', 'Back', { v: 'home' })}<h1>${g.name}</h1>${btn('rules', 'How to play', { v: g.id, c: 'quiet' })}</div>
      ${g.opts.map((o) => `<h2>${o.label}</h2><div class="chips">${o.choices.map(([v, l], i) => btn('opt', l, { v: o.key + ':' + i, on: opts[o.key] === v })).join('')}</div>`).join('')}
      <div class="bar" style="margin:24px 0 6px"><h2 style="flex:1;margin:0">Throwing order</h2>${btn('edit', ui.editing ? 'Done' : 'Edit names', { c: 'quiet' })}</div>
      ${players}
      <form class="edit" id="add" style="margin-top:12px"><input id="newname" maxlength="16" placeholder="New player" aria-label="New player name" autocomplete="off" autocapitalize="words"><button>Add</button></form>
      <p class="note">${ui.err ? esc(ui.err) : 'Up to 8 players.'}</p>
      ${state && !state.over ? `<p class="note">Starting this replaces your unfinished ${esc(gameOf(state.game).name)} game.</p>` : ''}
      ${btn('start', why || 'Start', { c: 'go start', off: !!why })}
    </div></div>`;
  }

  function rules() {
    const g = gameOf(ui.game);
    return `<div class="page"><div class="wrap">
      <div class="bar">${btn('go', 'Back', { v: ui.back })}<h1>${g.name}</h1></div>
      <dl class="rules"><dt>The aim</dt><dd>${g.aim}</dd><dt>Your turn</dt><dd>${g.turn}</dd><dt>Example</dt><dd>${g.example}</dd>
      <dt>To win</dt><dd>${g.win}</dd><dt>Good to know</dt><dd><ul>${g.tips.map((t) => `<li>${t}</li>`).join('')}</ul></dd>
      <dt>Scoring it here</dt><dd>${g.scoring}</dd></dl>
      ${ui.back === 'play' ? btn('go', 'Back to the game', { v: 'play', c: 'go start' }) : btn('setup', 'Play', { v: g.id, c: 'go start' })}
    </div></div>`;
  }

  function settings() {
    return `<div class="page"><div class="wrap">
      <div class="bar">${btn('go', 'Back', { v: 'home' })}<h1>Settings</h1></div>
      <h2>Tips during play</h2><div class="chips">${btn('coach', 'On', { v: 1, on: data.coach })}${btn('coach', 'Off', { v: 0, on: !data.coach })}</div>
      <p class="note">Suggests a finish or what to aim at next.</p>
      <h2>Put it on your Home Screen</h2><p>In Safari, tap Share, then Add to Home Screen. After that it opens full screen and works with no signal.</p>
      <h2>Updates</h2><div class="chips">${btn('update', 'Check for an update')}${btn('repair', 'Repair the app')}</div>
      <p class="note" role="status">${esc(ui.status) || 'Repair downloads the app again. Your players and current game are kept.'}</p>
      <p class="note" id="diag">${diag()}</p>
    </div></div>`;
  }
  function diag() {
    const p = document.createElement('div');
    p.style.cssText = 'position:absolute;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom)';
    document.body.append(p);
    const c = getComputedStyle(p), t = c.paddingTop, b = c.paddingBottom;
    p.remove();
    const mode = matchMedia('(display-mode: standalone)').matches ? 'installed' : 'browser';
    return `Version ${esc(VERSION)} · ${innerWidth}×${innerHeight} · top ${t}, bottom ${b} · ${mode}`;
  }

  // ---------- Play ----------
  const setupNow = () => data.current.setup;
  const wins = (p) => setupNow().wins?.[p.id] || 0;
  const winText = (p) => (wins(p) ? `${wins(p)} won` : '');

  /** A number that scales to whatever box it is in. */
  const bigNumber = (v, width = 156, align = 'xMidYMid') => `<svg viewBox="0 0 ${width} 74" preserveAspectRatio="${align}" role="img" aria-label="${v}"><text x="${align === 'xMaxYMid' ? width : width / 2}" y="72" text-anchor="${align === 'xMaxYMid' ? 'end' : 'middle'}">${v}</text></svg>`;

  function tiles() {
    const n = state.players.length, wide = innerWidth >= 700;
    const cols = n <= 2 ? 1 : n <= 4 ? (wide ? 2 : 1) : 2;
    const best = Math.max(...state.players.map((p) => p.score));
    return `<div class="board tiles ${n === 3 || n === 4 ? 'roomy' : ''}" style="--cols:${cols};--rows:${Math.ceil(n / cols)}">${state.players.map((p, i) => {
      const sub = [p.last === null ? '' : `Last ${p.last}`, winText(p)].filter(Boolean).join(' · ');
      return `<div data-i="${i}" data-score="${p.score}" style="--c:${COLOURS[i]}" class="tile ${i === state.turn && !state.over ? 'on' : ''} ${best > 0 && p.score === best ? 'lead' : ''}">
        <div class="who"><div class="nm">${esc(p.name)}</div><div class="last">${sub}</div></div><div class="sc">${bigNumber(p.score, 156, 'xMaxYMid')}</div></div>`;
    }).join('')}</div>`;
  }

  /** Fills the space above the buttons on a sideways iPad, so the thrower is clear from the oche. */
  const turnPanel = (label, body) => `<div class="turn rays"><b class="nm">${esc(state.players[state.turn].name)}</b><span>${label}</span><div class="body">${body}</div></div>`;

  // ---------- 501: the thrower fills the board, everyone else waits in a strip ----------
  const average = (p) => (p.hist.length ? (p.hist.reduce((t, v) => t + v, 0) / p.hist.length).toFixed(1) : '');
  const KIND = { T: 'Treble', D: 'Double' };
  const dartName = (d) => (d === 'Bull' ? 'Bull' : `${KIND[d[0]] || 'Single'} ${d.replace(/\D/, '')}`);
  /** The best finish as big tiles, with other ways to do it underneath. */
  const finishes = ([best, ...others]) => `<div class="route" role="img" aria-label="Finish: ${best.map(dartName).join(', ')}">${best.map((d) => (d === 'Bull'
    ? '<span>Bull</span>' : `<span><small>${KIND[d[0]] || 'Single'}</small>${d.replace(/\D/, '')}</span>`)).join('')}</div>${others.length
    ? `<div class="alts">${others.map((r) => `<span role="img" aria-label="Or ${r.map(dartName).join(', ')}">${r.map((d) => `<i>${d}</i>`).join('')}</span>`).join('')}</div>` : ''}`;
  const routesNow = () => (data.coach && !state.over ? Engine.routes(state.players[state.turn].score, setupNow().opts.out) : []);

  function heroLine(p) {
    const [c, text] = sayText();
    // A bust is flashed up instead, so it never hides the next player's finish
    if (c === 'err' || ui.typed) return `<div class="msg ${c}">${esc(text)}</div>`;
    if (state.over) return '<div class="msg">Checkout</div>';
    if (routesNow().length) return finishes(routesNow());
    const limit = setupNow().opts.out === 'double' ? 170 : 180;
    if (data.coach && p.score <= limit) return `<div class="msg">No finish from ${p.score}</div>`;
    if (p.hist.length) return `<div class="hist">${p.hist.slice(-5).map((v) => `<span>${v}</span>`).join('')}</div>`;
    return '';
  }
  function x01Screen() {
    const n = state.players.length, p = state.players[state.turn];
    const rivals = [...Array(n - 1)].map((_, k) => (state.turn + 1 + k) % n);
    const avg = average(p);
    const sub = [!state.over && avg && `Average ${avg}`, winText(p)].filter(Boolean).join(' · ');
    return `<div class="play x01${n > 4 ? ' crowd' : ''}" style="--c:${COLOURS[state.turn]}">
      <section class="hero rays ${ui.turned ? 'turned' : ''}"><div class="head">${btn('go', 'Leave', { v: 'home', c: 'quiet' })}<strong>${setupNow().opts.start}</strong>${btn('rules', 'Rules', { v: 'x01', c: 'quiet' })}</div>
        <div class="who"><b class="nm">${esc(p.name)}</b><span>${sub}</span></div>
        <div class="big" data-i="${state.turn}" data-score="${p.score}">${bigNumber(state.over ? p.last : p.score)}</div>
        <div class="slot say ${!ui.err && !ui.typed && routesNow().length > 1 ? 'more' : ''}">${heroLine(p)}</div>
        ${ui.pop ? `<div class="pop ${ui.pop.v === 180 ? 'max' : ''}" style="--c:${COLOURS[ui.pop.i]}" aria-hidden="true">${ui.pop.v}</div>` : ''}</section>
      ${n > 1 ? `<div class="rivals" style="--cols:${n - 1 > 3 ? Math.ceil((n - 1) / 2) : n - 1}">${rivals.map((i) => {
        const q = state.players[i];
        return `<div class="rival" data-i="${i}" data-score="${q.score}" style="--c:${COLOURS[i]}"><span class="nm">${esc(q.name)}${n === 2 ? `<small>${[q.last === null ? '' : q.last === 'Bust' ? 'Bust' : 'Last ' + q.last, winText(q)].filter(Boolean).join(' · ')}</small>` : ''}</span><span class="sc">${q.score}</span></div>`;
      }).join('')}</div>` : ''}
      ${state.over ? wonPanel() : x01Pad()}</div>`;
  }

  function x01Pad() {
    const left = state.players[state.turn].score, opts = setupNow().opts;
    const fin = left <= 180 && Engine.canFinish(left, opts);
    const quick = [0, 26, 41, 45, 60, 81, 85, 100, 140].map((v) => btn('total', v, { v, a: `Score ${v}`, off: v > left }));
    quick.push(fin ? btn('total', `Finish ${left}`, { v: left, c: 'fin' }) : btn('total', 180, { v: 180, a: 'Score 180', off: left < 180 }));
    const d = (v) => btn('digit', v, { v });
    return `<div class="pad"><div class="quick">${quick.join('')}</div><div class="keys">
      ${d(1)}${d(2)}${d(3)}${btn('del', '⌫', { a: 'Delete digit' })}${d(4)}${d(5)}${d(6)}${btn('enter', ui.typed ? `<span>${ui.typed}</span>Enter` : 'Enter', { c: 'go enter' })}
      ${d(7)}${d(8)}${d(9)}${btn('undo', 'Undo', { c: 'small', off: !data.current.log.length })}${d(0)}${btn('bust', 'Bust', { c: 'small bust' })}</div></div>`;
  }

  function nextName() {
    const n = state.players.length;
    let i = state.turn;
    do { i = (i + 1) % n; } while (state.players[i].out);
    return state.players[i].name;
  }
  const undoBtn = () => btn('undo', 'Undo', { off: !data.current.log.length });
  function control() {
    const names = state.visit.map((v) => (v === 25 ? 'Bull' : v));
    const hits = [...new Set(names)].map((v) => `${v}${names.filter((x) => x === v).length > 1 ? ' ×' + names.filter((x) => x === v).length : ''}`).join(', ');
    const me = state.players[state.turn];
    const chipsHit = hits ? `<div class="hist">${hits.split(', ').map((h) => `<span>${h}</span>`).join('')}</div>` : '';
    const panel = state.game === 'killer' ? turnPanel(me.killer ? 'Killer. Aim at the others' : 'Aim at', me.killer ? chipsHit : bigNumber(me.num, 110)) : turnPanel(hits ? 'Hit this turn' : 'To throw', chipsHit);
    return `<div class="pad ctrl">${panel}${undoBtn()}${btn('next', `Next: ${esc(nextName())}<small>${hits ? 'Hit ' + hits : 'No hits'}</small>`, { c: 'go' })}</div>`;
  }

  const MARKS = ['', '<path d="M25 75 75 25"/>', '<path d="M25 75 75 25M25 25 75 75"/>', '<circle cx="50" cy="50" r="42"/><path d="M30 70 70 30M30 30 70 70"/>'];
  const mark = (m) => (m ? `<svg class="mark ${m === 3 ? 'full' : ''}" viewBox="0 0 100 100" aria-hidden="true">${MARKS[m]}</svg>` : '');
  function cricketBoard() {
    const ps = state.players, on = (i) => (i === state.turn && !state.over ? ' class="on"' : '');
    const me = ps[state.turn];
    return `<div class="board table" style="--n:${ps.length}"><div class="line top"><div></div>${ps.map((p, i) => `<div${on(i)}><span class="nm">${esc(p.name)}</span><span class="sc">${setupNow().opts.points === 'on' ? p.score : Engine.CRICKET.filter((n) => p.marks[n] > 2).length + '/7'}</span></div>`).join('')}</div>
      ${Engine.CRICKET.map((n) => {
        const dead = ps.every((p) => p.marks[n] >= 3) && ps.length > 1;
        const name = n === 25 ? 'Bull' : n;
        return `<button class="line ${dead ? 'dead' : ''}" data-act="hit" data-v="${n}" aria-label="${name}, ${esc(me.name)} has ${me.marks[n]} of 3"${state.over ? ' disabled' : ''}><span class="n">${name}</span>${ps.map((p, i) => `<span${on(i)}>${mark(p.marks[n])}</span>`).join('')}</button>`;
      }).join('')}</div>`;
  }

  function killerBoard() {
    const n = state.players.length;
    return `<div class="board rows" style="--cols:${n > 4 && (innerWidth >= 700 || state.phase === 'numbers') ? 2 : 1}">${state.players.map((p, i) => `<button data-act="target" data-v="${i}" class="${p.out ? 'out' : i === state.turn && !state.over ? 'on' : ''}"${p.out || state.over || state.phase !== 'play' ? ' disabled' : ''} style="--c:${COLOURS[i]};opacity:${p.out ? '.35' : 1}" aria-label="${esc(p.name)}, number ${p.num || 'not set'}, ${p.lives} lives${p.killer ? ', killer' : ''}${p.out ? ', out' : ''}">
      <span class="num">${p.num || '–'}</span><span class="nm">${esc(p.name)}${p.out ? '<small>Out</small>' : p.killer ? '<small>Killer</small>' : ''}</span>
      ${state.phase === 'numbers' ? '' : `<span class="pips">${[1, 2, 3].map((l) => `<i class="${p.lives >= l ? 'f' : ''}"></i>`).join('')}</span>`}</button>`).join('')}</div>`;
  }
  function numberPad() {
    const taken = state.players.map((p) => p.num);
    return `<div class="pad"><div class="nums">${[...Array(20)].map((_, i) => btn('num', i + 1, { v: i + 1, off: taken.includes(i + 1) })).join('')}${btn('deal', 'Deal numbers for us', { c: 'deal go' })}</div>${undoBtn()}</div>`;
  }

  const DART = ['Miss', 'Single', 'Double', 'Treble'];
  function shanghaiPad() {
    const n = state.round;
    return `<div class="pad">${turnPanel(`Round ${n}. Aim at`, bigNumber(n, 110))}<div class="darts">${[0, 1, 2].map((i) => `<span>${state.visit[i] === undefined ? `Dart ${i + 1}` : DART[state.visit[i]]}</span>`).join('')}</div>
      <div class="four">${[1, 2, 3, 0].map((m) => btn('dart', `${DART[m]}<small>${m ? n * m : 'no score'}</small>`, { v: m, c: ['', 's', 'd', 't'][m] })).join('')}</div>${undoBtn()}</div>`;
  }

  function wonPanel() {
    const w = state.winners.map((i) => state.players[i]);
    const text = state.players.length === 1 ? (state.game === 'shanghai' && !state.note ? `You scored ${w[0].score}` : 'Done!')
      : w.length > 1 ? `Draw: ${w.map((p) => esc(p.name)).join(' and ')}` : `${esc(w[0].name)} wins`;
    const h = state.game === 'x01' ? w[0].hist : null;
    const stats = h ? `<p>${h.length} ${h.length === 1 ? 'turn' : 'turns'} · highest score ${Math.max(...h)}</p>` : '';
    return `<div class="won"><h2>${text}</h2>${stats}${btn('again', 'Play again', { c: 'again' })}<div class="row">${btn('undo', 'Undo last')}${btn('go', 'All games', { v: 'home' })}</div></div>`;
  }

  function sayText() {
    if (ui.err) return ['err', ui.err];
    if (ui.typed && state.game === 'x01') {
      const left = state.players[state.turn].score - Number(ui.typed);
      return ['', left >= 0 ? `${ui.typed} scored leaves ${left}` : `${ui.typed} is a bust`];
    }
    const tip = data.coach && !state.over ? Engine.coach(state, setupNow()) : '';
    if (state.note) return ['note', state.note];
    if (saveFailed) return ['err', "This game can't be saved on this device. Keep the app open"];
    return ['', tip];
  }

  function play() {
    if (state.game === 'x01') return x01Screen();
    const g = gameOf(state.game);
    const title = state.game === 'shanghai' ? `Round ${state.round} of ${setupNow().opts.rounds}: hit ${state.round}s` : g.name;
    const board = state.game === 'cricket' ? cricketBoard() : state.game === 'killer' ? killerBoard() : tiles();
    const pad = state.over ? wonPanel() : state.game === 'shanghai' ? shanghaiPad()
      : state.game === 'killer' && state.phase === 'numbers' ? numberPad() : control();
    const [c, text] = sayText();
    return `<div class="play" style="--c:${COLOURS[state.turn]}"><div class="head">${btn('go', 'Leave', { v: 'home', c: 'quiet' })}<strong>${title}</strong>${btn('rules', 'Rules', { v: g.id, c: 'quiet' })}</div>
      ${board}<div class="say ${c}">${esc(text)}</div>${pad}</div>`;
  }

  // ---------- Render ----------
  let shown = '';
  function render() {
    const el = document.activeElement;
    const focus = el?.dataset?.act && `[data-act="${el.dataset.act}"]${el.dataset.v !== undefined ? `[data-v="${el.dataset.v}"]` : ''}`;
    const top = app.firstElementChild?.scrollTop || 0;
    app.innerHTML = { home, setup, rules, settings, play }[ui.screen]();
    if (shown === ui.screen) app.firstElementChild.scrollTop = top;
    shown = ui.screen;
    if (focus) app.querySelector(focus)?.focus({ preventScroll: true });
    if (ui.screen === 'play') {
      live.textContent = [ui.err || state.note, state.over ? '' : `${state.players[state.turn].name} to throw`].filter(Boolean).join('. ');
    }
    document.querySelector('meta[name=theme-color]')?.setAttribute('content',
      ui.screen === 'home' || (ui.screen === 'play' && app.querySelector('.x01')) ? (ui.screen === 'home' ? COLOURS[0] : COLOURS[state.turn]) : '#131217');
    keepAwake();
  }

  // ---------- Keep the screen on during play ----------
  let lock = null, locking = false;
  async function keepAwake() {
    const want = ui.screen === 'play' && document.visibilityState === 'visible';
    if (!want) { lock?.release().catch(() => {}); lock = null; return; }
    if (lock || locking || !navigator.wakeLock) return;
    locking = true;
    try {
      lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => { lock = null; });
    } catch (e) { /* low battery or unsupported: play on */ }
    locking = false;
  }
  document.addEventListener('visibilitychange', keepAwake);

  // ---------- Actions ----------
  function send(action) {
    ui.typed = '';
    const thrower = state.turn;
    const err = Engine.apply(state, action, setupNow());
    if (err) { ui.err = err; return; }
    ui.turned = true;
    if (state.game === 'x01' && !state.over && state.players[thrower].last === 'Bust') ui.pop = { v: 'Bust', i: thrower };
    else if (action.k === 'total' && action.v >= 100 && !state.over) ui.pop = { v: action.v, i: thrower };
    data.current.log.push(action);
    save();
  }
  function begin(setupObj) {
    data.current = { setup: setupObj, log: [] };
    state = Engine.start(setupObj);
    ui.screen = 'play';
    save();
  }

  const ACTIONS = {
    go(v) { ui.screen = v; ui.typed = ''; ui.status = ''; ui.editing = false; },
    filter(v) { ui.filter[v] = !ui.filter[v]; },
    rules(v) { ui.back = ui.screen; ui.screen = 'rules'; ui.game = v; },
    setup(v) { ui.game = v; ui.screen = 'setup'; },
    opt(v) {
      const [key, i] = v.split(':');
      const g = gameOf(ui.game);
      data.opts[g.id] = { ...data.opts[g.id], [key]: g.opts.find((o) => o.key === key).choices[i][0] };
      save();
    },
    pick(v) {
      if (data.picked.includes(v)) data.picked = data.picked.filter((x) => x !== v);
      else if (data.picked.length >= 8) ui.err = 'Eight players is the most';
      else data.picked.push(v);
      save();
    },
    up(v) {
      const i = data.picked.indexOf(v);
      if (i > 0) data.picked.splice(i - 1, 2, v, data.picked[i - 1]);
      save();
    },
    edit() { ui.editing = !ui.editing; },
    remove(v) {
      data.players = data.players.filter((p) => p.id !== v);
      data.picked = data.picked.filter((x) => x !== v);
      save();
    },
    start() {
      const players = data.picked.map((id) => ({ ...data.players.find((p) => p.id === id) }));
      begin({ game: ui.game, opts: optsFor(gameOf(ui.game)), players, first: 0, wins: {} });
    },
    again() {
      const s = setupNow(), won = { ...s.wins };
      if (state.winners.length === 1 && s.players.length > 1) { const id = state.players[state.winners[0]].id; won[id] = (won[id] || 0) + 1; }
      begin({ ...s, wins: won, first: (s.first + 1) % s.players.length });
    },
    undo() {
      data.current.log.pop();
      state = Engine.replay(setupNow(), data.current.log);
      state.note = ''; ui.typed = '';
      save();
    },
    digit(v) {
      const t = String(Number(ui.typed + v));
      if (Number(t) > 180) ui.err = 'The most you can score is 180'; else ui.typed = t;
    },
    del() { ui.typed = ui.typed.slice(0, -1); },
    enter() { if (ui.typed) send({ k: 'total', v: Number(ui.typed) }); else ui.err = 'Type your score first. For no score, tap 0'; },
    total(v) { send({ k: 'total', v: Number(v) }); },
    bust() { send({ k: 'bust' }); },
    hit(v) { send({ k: 'hit', n: Number(v) }); },
    target(v) { send({ k: 'hit', i: Number(v) }); },
    next() { send({ k: 'next' }); },
    num(v) { send({ k: 'num', n: Number(v) }); },
    deal() {
      const free = [...Array(20)].map((_, i) => i + 1).filter((n) => !state.players.some((p) => p.num === n));
      for (let i = free.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [free[i], free[j]] = [free[j], free[i]]; }
      send({ k: 'deal', nums: free.slice(0, 8) });
    },
    dart(v) { send({ k: 'dart', m: Number(v) }); },
    coach(v) { data.coach = v === '1'; save(); },
    async update() {
      ui.status = 'Checking…'; render();
      try {
        const r = await fetch('sw.js?probe=' + Date.now(), { cache: 'no-store' });
        const latest = (await r.text()).match(/CACHE_NAME = '180-v([^']+)'/)?.[1];
        if (!latest) throw new Error('no version');
        if (latest === VERSION) ui.status = `You have the latest version (${VERSION}).`;
        else { location.reload(); return; }
      } catch (e) { ui.status = "Couldn't check. Are you online?"; }
    },
    async repair() {
      ui.status = 'Repairing…'; render();
      try {
        await fetch('sw.js?probe=' + Date.now(), { cache: 'no-store' }); // never wipe the offline copy while offline
        const reg = await navigator.serviceWorker?.getRegistration();
        await reg?.unregister();
        for (const k of await caches.keys()) if (k.startsWith('180-')) await caches.delete(k);
        location.reload();
      } catch (e) { ui.status = 'You need to be online to repair the app.'; }
    },
  };
  async function run(act, v) {
    ui.err = ''; ui.pop = null; ui.turned = false;
    if (act !== 'undo' && ui.screen === 'play' && ['digit', 'del'].includes(act)) state.note = '';
    await ACTIONS[act](v);
    render();
  }
  app.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (b && !b.disabled) run(b.dataset.act, b.dataset.v);
  });
  app.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('newname').value.trim();
    ui.err = '';
    if (!name) return;
    const p = { id: uid(), name };
    data.players.push(p);
    if (data.picked.length < 8) data.picked.push(p.id);
    save(); render();
    document.getElementById('newname').focus();
  });
  app.addEventListener('change', (e) => {
    const p = data.players.find((q) => q.id === e.target.dataset.name);
    if (p) { p.name = e.target.value.trim() || p.name; e.target.value = p.name; save(); }
  });
  document.addEventListener('keydown', (e) => {
    if (ui.screen !== 'play' || state.over || state.game !== 'x01' || e.metaKey || e.ctrlKey) return;
    if (/^\d$/.test(e.key)) run('digit', e.key);
    else if (e.key === 'Backspace') run('del');
    else if (e.key === 'Enter') run('enter');
    else return;
    e.preventDefault();
  });
  let wide = innerWidth >= 700;
  addEventListener('resize', () => { if (wide !== innerWidth >= 700) { wide = !wide; if (ui.screen === 'play') render(); } });

  if ('serviceWorker' in navigator && VERSION !== 'preview') {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
    navigator.storage?.persist?.().catch(() => {});
  }
  render();
})();
