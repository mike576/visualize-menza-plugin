// A keresőkifejezés-építő és a találat-pontozó tesztjei (a felhasználó képernyőképeinek ételeivel).
const assert = require('assert');
const Q = require('../src/query.js');

const q = (n) => Q.analyze(n).queries;
assert.ok(q('Brokkolikrémleves brokkolirózsával').includes('broccoli cream soup'));
assert.ok(q('Csiberagú leves').includes('chicken soup'));
assert.ok(q('Temesvári csirketokány bulgurral').includes('chicken stew'));
assert.ok(q('Pórés csirkeragu').includes('chicken ragout'));
assert.ok(q('Csurgatott tésztaleves').includes('egg drop soup'));
assert.deepStrictEqual(q('Reszelt sajt').slice(0, 1), ['grated cheese']);
assert.ok(q('Rántott csirkemell').includes('chicken schnitzel'));
assert.ok(q('Spenótfőzelék tükörtojással').includes('creamed spinach'));
assert.strictEqual(Q.analyze('Temesvári csirketokány bulgurral').sides[0], 'bulgur');

const s = (t, n) => Q.score(t, Q.analyze(n));
// a régi rossz képek most elbuknak, a jók átmennek
assert.ok(!s('Asparagus cream soup', 'Brokkolikrémleves brokkolirózsával').good);
assert.ok(s('Cream of broccoli soup Broccoli soups', 'Brokkolikrémleves brokkolirózsával').good);
assert.ok(!s('Pasta machine making tagliatelle', 'Tészta köret').good);
assert.ok(!s('(Pasta) by David Adam Kess Tortellini Tagliatelle Spaghetti Fusilli Pappardelle', 'Tészta köret').good);
assert.ok(!s("Max's Roasted Chicken", 'Pórés csirkeragu').good);
assert.ok(s('Chicken stew with leeks', 'Pórés csirkeragu').good);
assert.ok(s('Egg drop soup', 'Csurgatott tésztaleves').good);
assert.ok(s('Einlaufsuppe im Teller', 'Csurgatott tésztaleves').good);
assert.ok(s('Lencsefőzelék', 'Lencsefőzelék').good);
// gyerekbarát szűrés
assert.ok(s('Vegetable soup and beer', 'Zöldségleves').bad);
assert.ok(s('Egg drop soup ingredients Visuals of dishes', 'Csurgatott tésztaleves').bad);
console.log('query tests OK');
