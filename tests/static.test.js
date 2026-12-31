const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const read = (f) => fs.readFileSync(require('node:path').join(__dirname, '..', f), 'utf8');

test('service worker version matches every ?v= in the page', () => {
  const v = read('sw.js').match(/CACHE_NAME = '180-v([^']+)'/)[1];
  const used = [...read('index.html').matchAll(/\?v=([^"]+)"/g)].map((m) => m[1]);
  assert.equal(used.length, 4);
  assert.ok(used.every((u) => u === v), `sw ${v}, page ${used}`);
});
test('precached files exist and all paths are relative', () => {
  const list = read('sw.js').match(/PRECACHE = \[([\s\S]*?)\]/)[1];
  const paths = [...list.matchAll(/[`'](\.\/[^`'?]+)/g)].map((m) => m[1]);
  assert.equal(paths.length, 10);
  paths.forEach((p) => read(p));
  assert.doesNotMatch(read('index.html'), /(src|href)="\//);
  assert.doesNotMatch(read('sw.js'), /ignoreSearch/);
});
