const assert = require('assert');
const P = require('../src/parse.js');
const cases = [
  ['Ebéd: Csiberagú leves [9], Reszelt sajt [7], Tejfölös mártás [7], Tészta köret [1,3]\nÖsszetevők, tápértékek:\nAllergének:',
   ['Csiberagú leves', 'Reszelt sajt', 'Tejfölös mártás', 'Tészta köret']],
  ['Ebéd: Paradicsomleves betűtésztával [1,3,9], Paprikásburgonya (6), Savanyúság (12), Félbarna\nkenyér [1]\nÖsszetevők, tápértékek:\nAllergének:',
   ['Paradicsomleves betűtésztával', 'Paprikásburgonya', 'Savanyúság', 'Félbarna kenyér']],
  ['Ebéd: Meleg gyümölcsleves [1,7], Görög rakott burgonya csirkehússal [1,7], Savanyúság [12]\nÖsszetevők, tápértékek:\nAllergének:',
   ['Meleg gyümölcsleves', 'Görög rakott burgonya csirkehússal', 'Savanyúság']],
];
for (const [txt, exp] of cases) {
  const r = P.parseMenuText(txt);
  assert.strictEqual(r.length, 1); assert.strictEqual(r[0].meal, 'Ebéd'); assert.deepStrictEqual(r[0].items, exp);
}
const multi = P.parseMenuText('Tízórai: Kifli [1], Kakaó [7] Ebéd: Gulyásleves, Palacsinta (1,3,7) Uzsonna: Alma');
assert.deepStrictEqual(multi.map((g) => g.meal), ['Tízórai', 'Ebéd', 'Uzsonna']);
assert.deepStrictEqual(multi[1].items, ['Gulyásleves', 'Palacsinta']);
assert.ok(!P.looksLikeMenu('Tóth Flóra')); assert.ok(P.looksLikeMenu('Ebéd: x'));
assert.strictEqual(P.normalize('  Paprikásburgonya (6) '), 'paprikásburgonya');
console.log('parse tests OK');
// megrendelt nap: nincs A/B, a sor végén állapot áll (képernyőkép, 2026-12-20)
const ordered = 'Ebéd: Paradicsomleves betűtésztával [1,3,9], Paprikásburgonya (6), Savanyúság (12), Félbarna kenyér\n[1] - megrendelt, kifizetett\nÖsszetevők, tápértékek:\nAllergének:';
assert.deepStrictEqual(P.parseMenuText(ordered)[0].items, ['Paradicsomleves betűtésztával', 'Paprikásburgonya', 'Savanyúság', 'Félbarna kenyér']);
assert.strictEqual(P.parseStatus(ordered), 'megrendelt, kifizetett');
assert.strictEqual(P.parseStatus(cases[0][0]), null);
assert.deepStrictEqual(P.parseMenuText('Ebéd: Gulyásleves [1] – lemondva\nÖsszetevők:')[0].items, ['Gulyásleves']);
console.log('ordered-day parse OK');
