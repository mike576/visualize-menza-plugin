// Az osztálykód és a dokumentumazonosító tesztje (emulátor nélkül). A teljes teszt: test/cloud.emulator.js
const assert = require('assert');
global.chrome = { storage: { local: { get: async () => ({}), set: async () => {}, remove: async () => {} } } };
const C = require('../src/cloud.js');
const cfg = { projectId: 'menza-kepek-12ab3', apiKey: 'test-web-key-0123456789abcdefghijklmn', parentEmail: 'szulo@menza-kepek.example.com', adminEmail: 'admin@menza-kepek.example.com' };
const code = C.encodeCode(cfg);
assert.ok(code.startsWith('MK1.'));
assert.deepStrictEqual(C.decodeCode(code), cfg);
assert.strictEqual(C.decodeCode('MK1.semmi'), null);
assert.strictEqual(C.decodeCode('hello'), null);
// a Firebase-konzol „firebaseConfig” részlete is jó
const snippet = `const firebaseConfig = {\n  apiKey: "${cfg.apiKey}",\n  authDomain: "menza-kepek-12ab3.firebaseapp.com",\n  projectId: "menza-kepek-12ab3",\n  storageBucket: "x", appId: "1:2:web:3"\n};`;
assert.deepStrictEqual(C.decodeCode(snippet), { projectId: cfg.projectId, apiKey: cfg.apiKey });
for (const k of ['rakott kelkáposzta', 'a/b.c', 'tészta köret']) assert.strictEqual(C.keyOf(C.docId(k)), k);
assert.ok(/^d_[A-Za-z0-9_-]+$/.test(C.docId('csiberagú leves / 2.')));
// beillesztett kép: csak az eredeti https link osztható meg
assert.strictEqual(C.shareable({ thumb: 'data:image/jpeg;base64,AA' }), null);
assert.strictEqual(C.shareable({ thumb: 'data:image/jpeg;base64,AA', orig: 'https://x.hu/a.jpg' }).thumb, 'https://x.hu/a.jpg');
assert.strictEqual(C.shareable({ thumb: 'http://x.hu/a.jpg' }), null);
console.log('cloud tests OK');
