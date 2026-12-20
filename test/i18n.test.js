// A magyar és az angol szövegkészlet teljes, és minden használt kulcs létezik.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
global.chrome = { i18n: { getUILanguage: () => 'en-GB' } };
const I = require('../src/i18n.js');
const Q = require('../src/query.js');
const { hu, en } = I.MESSAGES;
assert.deepStrictEqual(Object.keys(en).sort(), Object.keys(hu).sort(), 'HU and EN keys differ');
for (const k of Object.keys(hu)) {
  const ph = (s) => (s.match(/\{\d\}/g) || []).sort().join();
  assert.strictEqual(ph(en[k]), ph(hu[k]), 'placeholder mismatch: ' + k);
}
// minden T('…') / data-i18n kulcs létezik
const src = ['src/content.js', 'src/background.js', 'options/options.js', 'options/options.html']
  .map((f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n');
const used = new Set([...src.matchAll(/\bT\('([\w.]+)'/g), ...src.matchAll(/data-i18n(?:-html|-ph)?="([\w.]+)"/g)].map((m) => m[1]));
for (const k of used) if (!k.endsWith('.')) assert.ok(k in hu, 'missing key: ' + k);
for (const m of ['Reggeli', 'Tízórai', 'Ebéd', 'Uzsonna', 'Vacsora']) assert.ok(('meal.' + m) in en);
// nyelvválasztás
assert.strictEqual(I.resolve('auto'), 'en');
assert.strictEqual(I.resolve('hu'), 'hu');
I.setLang('en');
assert.strictEqual(I.t('badgeTitle', 'A'), 'The mouse is over menu “A”');
assert.strictEqual(I.data('csak személyes használatra'), 'personal use only');
assert.strictEqual(I.data('Brave képkeresés: nosalty.hu'), 'Brave image search: nosalty.hu');
assert.strictEqual(I.day('01-08 P'), '01-08 Fri');
assert.strictEqual(I.day('01-07 Cs'), '01-07 Thu');
I.setLang('hu');
assert.strictEqual(I.day('01-08 P'), '01-08 P');
assert.strictEqual(I.data('csak személyes használatra'), 'csak személyes használatra');
// angol ételnév-megfelelő
assert.strictEqual(Q.gloss('Csurgatott tésztaleves'), 'Egg drop soup');
assert.strictEqual(Q.gloss('Brokkolikrémleves brokkolirózsával'), 'Broccoli cream soup');
assert.strictEqual(Q.gloss('Rakott kelkáposzta'), 'Savoy cabbage casserole');
console.log('i18n tests OK');
