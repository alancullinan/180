/* Browser checks: play-throughs, layout at real device sizes, offline, and the upgrade path.
   Run with: npm run test:browser (needs Playwright with Chromium). Set SHOTS=dir to keep screenshots. */
const { chromium } = require('playwright');
const assert = require('node:assert');
const fs = require('node:fs'), http = require('node:http'), os = require('node:os'), path = require('node:path');
const ROOT = path.join(__dirname, '..');
const SHOTS = process.env.SHOTS;
const PART = process.argv[2] || 'all'; // flows, layout or offline, so they can run side by side
const part = (n) => PART === 'all' || PART === n;
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };

// Serve a copy under a subpath, as GitHub Pages does.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'darts-'));
for (const f of ['index.html', 'style.css', 'engine.js', 'games.js', 'app.js', 'sw.js', 'manifest.webmanifest', 'icons', 'fonts']) fs.cpSync(path.join(ROOT, f), path.join(dir, f), { recursive: true });
const server = http.createServer((q, r) => {
  const p = new URL(q.url, 'http://x').pathname;
  const f = path.join(dir, p.replace(/^\/180\//, '') || 'index.html');
  if (!p.startsWith('/180/') || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[f.split('.').pop()], 'cache-control': 'max-age=600' }); r.end(fs.readFileSync(f));
});

const SIZES = { se: [375, 667], phone: [393, 852], small: [360, 640], safari: [402, 680], phoneSide: [852, 393], ipad: [1180, 820], ipadUp: [820, 1180], mini: [1133, 744], miniUp: [744, 1133], pro: [1376, 1032], split: [700, 1000] };
const names = ['Alan', 'Christopher', 'Mo', 'Siobhán', 'Pat', 'Jo', 'Bernadette', 'Lee'];
const OPTS = { x01: { start: 501, out: 'double' }, cricket: { points: 'on' }, killer: { mode: 'easy' }, shanghai: { rounds: 7 } };
const T = (v) => ({ k: 'total', v }), H = (n) => ({ k: 'hit', n }), N = { k: 'next' }, D = (m) => ({ k: 'dart', m });
const LOGS = {
  x01: [T(140), T(60), T(100), T(85), T(140), T(45), T(180), T(26)],
  cricket: [H(20), H(20), H(20), H(20), H(19), N, H(20), H(19), N, H(18), H(18), H(18), N, H(25)],
  killer: [{ k: 'deal', nums: [7, 12, 3, 18, 20, 5, 9, 14] }, { k: 'hit', i: 0 }, { k: 'hit', i: 0 }, { k: 'hit', i: 0 }, N, { k: 'hit', i: 1 }],
  shanghai: [D(1), D(1), D(3), D(0), D(1), D(2), D(1), D(2)],
};
const saved = (game, n, log) => ({ players: names.slice(0, n).map((name, i) => ({ id: 'p' + i, name })), picked: names.slice(0, n).map((_, i) => 'p' + i), opts: {}, coach: true,
  current: { setup: { game, opts: OPTS[game], first: 0, wins: {}, players: names.slice(0, n).map((name, i) => ({ id: 'p' + i, name })) }, log } });

(async () => {
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/180/`;
  const browser = await chromium.launch();
  const errors = [];
  const open = async (size, data, extra = {}) => {
    const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, hasTouch: true, serviceWorkers: 'block', ...extra });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    if (data) await page.addInitScript((d) => { if (!localStorage['180:data']) localStorage['180:data'] = JSON.stringify(d); }, data);
    await page.goto(url);
    return page;
  };
  const tap = (p, act, v) => p.tap(`[data-act="${act}"]${v !== undefined ? `[data-v="${v}"]` : ''}`);
  const scores = (p) => p.$$eval('[data-score]', (l) => l.sort((a, b) => a.dataset.i - b.dataset.i).map((e) => e.dataset.score));
  const score = async (p, n) => { for (const d of String(n)) await tap(p, 'digit', d); await tap(p, 'enter'); };
  const step = (t) => console.log('ok  ' + t);

  // ---- 1. Play through by tapping ----
  let p;
  if (part('flows')) {
  p = await open(SIZES.phone);
  await tap(p, 'setup', 'x01'); await tap(p, 'opt', 'start:0');
  const order = () => p.locator('.order li span').allTextContents();
  assert.deepEqual(await order(), ['Home', 'Away']);
  await p.tap('.order [data-act=up]'); assert.deepEqual(await order(), ['Away', 'Home']);
  await p.locator('.order [data-act=pick]').first().tap(); assert.deepEqual(await order(), ['Home']);
  await p.tap('.bench button'); assert.deepEqual(await order(), ['Home', 'Away']);
  step('setup: reorder, leave out and add players');
  await tap(p, 'start');
  await score(p, 180); await tap(p, 'digit', 4); await tap(p, 'digit', 1); await tap(p, 'enter');
  assert.deepEqual(await scores(p), ['121', '260']);
  assert.equal(await p.locator('.route').textContent(), 'Treble20Treble11Double14');
  assert.equal(await p.locator('.alts span').count(), 2);
  await p.reload();
  assert.deepEqual(await scores(p), ['121', '260']);
  await score(p, 121);
  assert.match(await p.locator('.won h2').textContent(), /Home wins/);
  await tap(p, 'undo'); await tap(p, 'undo'); await tap(p, 'undo');
  assert.deepEqual(await scores(p), ['301', '301']);
  await score(p, 180); await score(p, 0); await score(p, 121); await tap(p, 'again');
  assert.match(await p.locator('.rival').textContent(), /1 won/);
  assert.equal(await p.locator('.hero .nm').textContent(), 'Away');
  assert.equal(await p.evaluate(() => Object.keys(localStorage).join()), '180:data');
  const b = await open(SIZES.phone, { ...saved('x01', 2, []), current: { log: [T(180), T(180)], setup: { ...saved('x01', 2, []).current.setup, opts: { start: 301, out: 'any' } } } });
  await tap(b, 'bust');
  assert.match(await b.locator('.pop').textContent(), /Bust/);
  assert.ok(await b.locator('.route').count(), 'the finish still shows after a rival busts, and when finishing on anything');
  assert.equal(await b.locator('[data-act=enter]').textContent(), 'Finish121');
  await tap(b, 'enter'); assert.match(await b.locator('.won h2').textContent(), /wins/);
  step('501/301: score, resume after reload, win, undo to the start, rematch');

  await tap(p, 'go', 'home'); await tap(p, 'setup', 'shanghai');
  await p.fill('#newname', '<b>Zed</b>'); await p.keyboard.press('Enter');
  assert.equal(await p.locator('.order li').count(), 3);
  await tap(p, 'start');
  for (const m of [1, 0, 0, 0, 0, 0]) await tap(p, 'dart', m);
  assert.equal(await p.locator('.tile.on .nm').textContent(), '<b>Zed</b>');
  for (const m of [3, 2, 1]) await tap(p, 'dart', m);
  assert.match(await p.locator('.won h2').textContent(), /Zed/);
  step('Shanghai: players change over automatically, instant win');

  await tap(p, 'go', 'home'); await tap(p, 'setup', 'killer'); await tap(p, 'start');
  await tap(p, 'num', 7); await tap(p, 'deal');
  for (let i = 0; i < 3; i++) await tap(p, 'target', 0);
  assert.match(await p.locator('.say').textContent(), /killer/);
  await tap(p, 'target', 1); await tap(p, 'target', 2);
  assert.match(await p.locator('.won h2').textContent(), /Home wins/);
  step('Killer: numbers, becoming a killer, knock-outs');

  await tap(p, 'go', 'home'); await tap(p, 'setup', 'cricket'); await tap(p, 'start');
  for (let i = 0; i < 4; i++) await tap(p, 'hit', 20);
  assert.equal(await p.locator('.line.top .sc').first().textContent(), '20');
  await tap(p, 'next'); await tap(p, 'rules'); await tap(p, 'go', 'play');
  assert.match(await p.locator('.ctrl .go').textContent(), /No hits/);
  step('Cricket: close, score, rules and back');

  }

  // ---- 2. Layout: everything visible, nothing cut off, targets big enough ----
  const bad = [];
  if (part('layout')) {
  const jobs = [];
  for (const [size, wh] of Object.entries(SIZES)) for (const game of Object.keys(OPTS)) for (const n of [2, 4, 8]) for (const mode of ['mid', 'start', 'finish']) {
    if (mode === 'mid' || (mode === 'start' && game === 'killer') || (mode === 'finish' && game === 'x01')) jobs.push([size, wh, game, n, mode]);
  }
  await Promise.all([1, 2, 3, 4].map(async () => { for (let j; (j = jobs.shift());) {
    const [size, wh, game, n, mode] = j;
    const pg = await open(wh, saved(game, n, mode === 'start' ? [] : mode === 'finish' ? Array(n * 2).fill(T(140)).concat(Array(n).fill(T(100))) : LOGS[game]));
    const found = await pg.evaluate(() => {
      const out = [], W = innerWidth, H = innerHeight;
      document.querySelectorAll('.play button, .tile, .say, .rival, .turn, .route span, .alts span').forEach((b) => {
        const r = b.getBoundingClientRect(), t = b.textContent.trim().slice(0, 14);
        if (r.left < -.5 || r.top < -.5 || r.right > W + .5 || r.bottom > H + .5) out.push(`off screen: ${t}`);
        if (b.tagName === 'BUTTON' && (r.height < 32 || r.width < 40)) out.push(`too small: ${t} ${r.width | 0}x${r.height | 0}`);
        if (b.tagName === 'BUTTON' && !b.disabled) { const h = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); if (!b.contains(h)) out.push(`covered: ${t}`); }
      });
      document.querySelectorAll('.tile .sc, .line.top .sc, .rows .num, .rival .sc, .big svg').forEach((s) => {
        const r = s.getBoundingClientRect(), q = s.closest('.tile, .line.top > div, .rows button, .rival, .big').getBoundingClientRect();
        if (r.right > q.right + 1 || r.left < q.left - 1 || r.height > q.height + 6 || (s.closest('.big') && r.height < 60)) out.push(`score cut: ${s.textContent} ${r.width | 0}x${r.height | 0} in ${q.width | 0}x${q.height | 0}`);
      });
      document.querySelectorAll('.play .nm').forEach((s) => { if (s.clientWidth < 25 && s.scrollWidth > s.clientWidth + 1) out.push(`name hidden: ${s.textContent}`); });
      const big = document.querySelector('.big text')?.getBoundingClientRect(), slot = document.querySelector('.hero .slot')?.getBoundingClientRect();
      if (big && document.querySelector('.big').getBoundingClientRect().bottom > slot.top) out.push('score runs into the line below it');
      return [...new Set(out)];
    });
    if (found.length) bad.push(`${size} ${game} ${n}p ${mode}: ${found.slice(0, 4).join('; ')}`);
    if (SHOTS) await pg.screenshot({ path: `${SHOTS}/${size}-${game}-${n}-${mode}.png` });
    await pg.context().close();
  } }));
  console.log(bad.length ? 'BAD layout\n' + bad.join('\n') : 'ok  layout: 11 screen sizes, 4 games, 2/4/8 players');
  if (SHOTS) {
    p = await open(SIZES.phone); await p.screenshot({ path: `${SHOTS}/home.png` });
    await tap(p, 'rules', 'killer'); await p.screenshot({ path: `${SHOTS}/rules.png` });
    await tap(p, 'setup'); await p.screenshot({ path: `${SHOTS}/setup.png` });
    const x = (n, log) => saved('x01', n, log.map(T));
    for (const [k, d] of Object.entries({ start: x(2, []), mid: x(2, [140, 60, 100, 85, 45]), finish: x(2, [180, 60, 140, 100, 60, 45]), won: x(2, [180, 60, 140, 100, 60, 45]), four: x(4, []) })) {
      p = await open(SIZES.phone, d);
      if (k === 'won') await score(p, 121);
      if (k === 'mid') { await tap(p, 'digit', 8); await tap(p, 'digit', 5); }
      if (k === 'four') await p.setViewportSize({ width: 402, height: 680 });
      await p.waitForTimeout(400); await p.screenshot({ path: `${SHOTS}/x-${k}.png` });
    }
    p = await open(SIZES.phone, { ...x(4, []), picked: ['p0', 'p2', 'p1'], current: null }); await tap(p, 'setup', 'x01'); await p.screenshot({ path: `${SHOTS}/order.png` });
    for (const o of ['ipad', 'ipadUp']) {
      p = await open(SIZES[o]); await p.screenshot({ path: `${SHOTS}/${o}-home.png` }); await tap(p, 'setup', 'x01'); await p.screenshot({ path: `${SHOTS}/${o}-setup.png` });
      p = await open(SIZES[o], x(2, [180, 60, 140, 100, 60, 45])); await p.screenshot({ path: `${SHOTS}/${o}-finish.png` });
      await score(p, 121); await p.waitForTimeout(400); await p.screenshot({ path: `${SHOTS}/${o}-won.png` });
    }
    p = await open(SIZES.phone, saved('x01', 2, [T(180), T(1), T(180), T(1), T(141)])); await p.screenshot({ path: `${SHOTS}/resume.png` });
  }

  }

  // ---- 3. Offline, then a new release over an old install ----
  if (part('offline')) {
  p = await open(SIZES.phone, null, { serviceWorkers: 'allow' });
  await p.evaluate(() => caches.open('other-app-v1'));
  await p.waitForFunction(() => navigator.serviceWorker.controller);
  await p.context().setOffline(true); await p.reload();
  await tap(p, 'setup', 'cricket'); await tap(p, 'start'); await tap(p, 'hit', 20);
  await p.reload(); assert.equal(await p.locator('.mark').count(), 1);
  step('offline: opens, plays and resumes');
  await p.context().setOffline(false);
  const edit = (f, fn) => fs.writeFileSync(path.join(dir, f), fn(fs.readFileSync(path.join(dir, f), 'utf8')));
  edit('index.html', (t) => t.replace(/\?v=\d+/g, '?v=99')); edit('app.js', (t) => t + '\nwindow.NEW = 2;');
  await p.reload(); assert.equal(await p.evaluate(() => window.NEW), 2);
  step('a release reaches an old install even if its worker has not updated');
  edit('sw.js', (t) => t.replace(/180-v\d+/, '180-v99'));
  await p.reload();
  let keys = '';
  for (let i = 0; i < 100 && keys !== '180-v99,other-app-v1'; i++) {
    await p.waitForTimeout(100);
    keys = await p.evaluate(async () => (await caches.keys()).sort().join());
  }
  assert.equal(keys, '180-v99,other-app-v1');
  await p.context().setOffline(true); await p.reload();
  assert.equal(await p.evaluate(() => window.NEW), 2); assert.equal(await p.locator('.mark').count(), 1);
  step('the new worker takes over, keeps the game, and leaves other apps alone');

  }

  assert.deepEqual(errors, []); assert.equal(bad.length, 0, 'layout problems');
  await browser.close(); server.close(); fs.rmSync(dir, { recursive: true });
  console.log(`Passed: ${PART}`);
})().catch((e) => { console.error(e); process.exit(1); });
