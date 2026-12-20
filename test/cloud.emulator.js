// A közös képtár (src/cloud.js) és a Firestore-szabályok (firebase/firestore.rules) tesztje
// a hivatalos Firebase emulátoron. Futtatás (firebase-tools kell hozzá, Java 11+):
//   cd firebase && npx firebase emulators:exec --project demo-menza "node ../test/cloud.emulator.js"
const assert = require('assert');
const path = require('path');
const AUTH = 'http://127.0.0.1:9099';
const FS = 'http://127.0.0.1:8080';
const PROJECT = 'demo-menza';
const KEY = 'fake-api-key-for-emulator-0001';

function fakeChrome() {
  const data = {};
  return {
    data,
    storage: { local: {
      async get(k) {
        const ks = k == null ? Object.keys(data) : Array.isArray(k) ? k : [k];
        return Object.fromEntries(ks.filter((x) => x in data).map((x) => [x, structuredClone(data[x])]));
      },
      async set(o) { for (const [k, v] of Object.entries(o)) data[k] = structuredClone(v); },
      async remove(k) { for (const x of [].concat(k)) delete data[x]; },
    } },
  };
}
// két külön „böngésző” (két szülő gépe) – mindegyiknek saját tárolója és saját modulpéldánya
function client() {
  const chrome = fakeChrome();
  global.chrome = chrome;
  const p = path.join(__dirname, '..', 'src', 'cloud.js');
  delete require.cache[require.resolve(p)];
  const api = require(p);
  api.setTestHosts({ auth: AUTH, firestore: FS });
  return { chrome, api };
}
const use = (c) => { global.chrome = c.chrome; return c.api; };
async function post(url, body, tok) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(tok ? { Authorization: 'Bearer ' + tok } : {}) }, body: JSON.stringify(body) });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}
const signUp = (email, password) => post(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=${KEY}`, { email, password, returnSecureToken: true });
const rawWrite = (tok, id, fields) => post(`${FS}/v1/projects/${PROJECT}/databases/(default)/documents:commit`, {
  writes: [{ update: { name: `projects/${PROJECT}/databases/(default)/documents/dishes/${id}`, fields },
    updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }] }],
}, tok);
const S = (s) => ({ stringValue: s });
const B = (b) => ({ booleanValue: b });

(async () => {
  // fiókok: szülő (közös osztályjelszó), admin, és egy idegen
  for (const [e, p] of [['menza-szulo@tsw-ai.hu', 'osztaly-jelszo-1'], ['menza-admin@tsw-ai.hu', 'admin-jelszo-1'], ['idegen@example.com', 'idegen-jelszo']]) {
    const r = await signUp(e, p);
    assert.strictEqual(r.status, 200, 'signUp ' + e + ' ' + JSON.stringify(r.json));
  }
  const code = require('../src/cloud.js').encodeCode({ projectId: PROJECT, apiKey: KEY, parentEmail: 'menza-szulo@tsw-ai.hu', adminEmail: 'menza-admin@tsw-ai.hu' });

  // ---- 1. szülő gépe ----
  const A = client();
  let c = use(A);
  assert.strictEqual(await c.setCode('rossz kód'), false);
  assert.strictEqual(await c.setCode(code), true);
  await assert.rejects(c.signIn('rossz-jelszo'), (e) => e.kind === 'password');
  assert.strictEqual((await c.session()).signedIn, false);
  assert.deepStrictEqual(await c.signIn('osztaly-jelszo-1'), { role: 'parent' });
  assert.ok(!JSON.stringify(A.chrome.data).includes('osztaly-jelszo-1'), 'a jelszó nem tárolódhat');

  const k1 = 'csurgatott tésztaleves';
  const img1 = { thumb: 'https://imgs.search.brave.com/a.jpg', big: 'https://imgs.search.brave.com/a.jpg', page: 'https://nosalty.hu/x', author: 'nosalty.hu', license: 'csak személyes használatra', source: 'Brave képkeresés: nosalty.hu', via: 'Brave' };
  const img2 = { ...img1, thumb: 'https://imgs.search.brave.com/b.jpg', big: 'https://imgs.search.brave.com/b.jpg' };
  let d = await c.put(k1, 'Csurgatott tésztaleves', img1);
  assert.strictEqual(d.thumb, img1.thumb);
  assert.strictEqual(d.prev, null);
  d = await c.put(k1, 'Csurgatott tésztaleves', img2);
  assert.strictEqual(d.prev.thumb, img1.thumb, 'az előző kép megmarad');
  d = await c.undo(k1);
  assert.strictEqual(d.thumb, img1.thumb, 'visszaállítás');
  assert.strictEqual(d.prev.thumb, img2.thumb);
  // beillesztett kép link nélkül: kicsinyített másolatként megy fel (2.2)
  assert.strictEqual((await c.put('x', 'X', { thumb: 'data:image/jpeg;base64,AAAA' })).thumb, 'data:image/jpeg;base64,AAAA');
  await assert.rejects(c.put('y', 'Y', { thumb: 'data:image/jpeg;base64,' + 'A'.repeat(160000) }), (e) => e.kind === 'noLink');

  // a gépen lévő választások feltöltése (a meglévő közös képet nem írja felül)
  const local = {
    [k1]: { ...img2, name: 'Csurgatott tésztaleves' },
    'rakott kelkáposzta': { ...img1, thumb: 'https://imgs.search.brave.com/rk.jpg', name: 'Rakott kelkáposzta' },
    'brokkolikrémleves': { thumb: 'data:image/jpeg;base64,BBBB', orig: 'https://example.org/brokkoli.jpg', page: 'https://example.org/', name: 'Brokkolikrémleves' },
    'lencsefőzelék': { thumb: 'data:image/jpeg;base64,CCCC', name: 'Lencsefőzelék' },
  };
  const up = await c.uploadAll(local, (k, v) => v.name);
  assert.deepStrictEqual(up, { uploaded: 3, skipped: 1, localOnly: [] });
  assert.strictEqual((await c.get('lencsefőzelék')).thumb, 'data:image/jpeg;base64,CCCC', 'link nélküli beillesztett kép másolatként');
  assert.strictEqual((await c.get('brokkolikrémleves')).thumb, 'https://example.org/brokkoli.jpg', 'beillesztett kép linkként');
  assert.strictEqual((await c.get(k1)).thumb, img1.thumb, 'a közös kép nem íródott felül');

  // ---- 2. másik szülő gépe: azonnal látja a közös képeket ----
  const Bc = client();
  c = use(Bc);
  await c.setCode(code);
  await c.signIn('osztaly-jelszo-1');
  assert.strictEqual((await c.get(k1)).thumb, img1.thumb);
  assert.strictEqual((await c.get('rakott kelkáposzta')).thumb, 'https://imgs.search.brave.com/rk.jpg');
  assert.strictEqual((await c.get('lencsefőzelék')).thumb, 'data:image/jpeg;base64,CCCC');
  assert.strictEqual((await c.status()).count, 5);
  // a szülő nem zárolhat
  await assert.rejects(c.setLock(k1, true), (e) => e.kind === 'denied');

  // ---- 3. admin gépe: zárol ----
  const Ad = client();
  c = use(Ad);
  await c.setCode(code);
  assert.deepStrictEqual(await c.signIn('admin-jelszo-1', true), { role: 'admin' });
  d = await c.setLock(k1, true);
  assert.strictEqual(d.locked, true);
  assert.strictEqual(d.thumb, img1.thumb);

  // ---- vissza az 1. szülőhöz: a zárolt képet nem írhatja át (kliens és szabály szinten sem) ----
  c = use(A);
  // csak a legutóbbi szinkron óta változott dokumentumok jönnek le (a 3 saját feltöltés + a zárolás)
  assert.strictEqual((await c.sync(true)).changed, 4, 'csak a változott dokumentumok jönnek le');
  assert.strictEqual((await c.get(k1)).locked, true);
  await assert.rejects(c.put(k1, 'Csurgatott tésztaleves', img2), (e) => e.kind === 'locked');
  // szabályszintű próbák nyers REST-hívással
  const tokP = (await post(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${KEY}`, { email: 'menza-szulo@tsw-ai.hu', password: 'osztaly-jelszo-1', returnSecureToken: true })).json.idToken;
  const id1 = c.docId(k1);
  const base = { name: S('Csurgatott tésztaleves'), thumb: S(img2.thumb), locked: B(false), deleted: B(false) };
  assert.strictEqual((await rawWrite(tokP, id1, base)).status, 403, 'zárolt kép felülírása tiltott');
  const id2 = c.docId('uj etel');
  assert.strictEqual((await rawWrite(tokP, id2, { ...base, thumb: S('data:text/html;base64,AAAA') })).status, 403, 'nem-kép data: tiltott');
  assert.strictEqual((await rawWrite(tokP, id2, { ...base, thumb: S('data:image/jpeg;base64,' + 'A'.repeat(200001)) })).status, 403, 'túl nagy kép tiltott');
  assert.strictEqual((await rawWrite(tokP, id2, { ...base, thumb: S('data:image/jpeg;base64,' + 'A'.repeat(199000)) })).status, 200, 'kicsinyített kép engedett');
  assert.strictEqual((await rawWrite(tokP, id2, { ...base, email: S('valaki@example.com') })).status, 403, 'extra mező tiltott');
  assert.strictEqual((await rawWrite(tokP, id2, { ...base, locked: B(true) })).status, 403, 'szülő nem zárolhat');
  assert.strictEqual((await rawWrite(tokP, id2, base)).status, 200, 'érvényes írás megy');
  // idegen fiók semmit nem olvashat / írhat
  const tokX = (await post(`${AUTH}/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${KEY}`, { email: 'idegen@example.com', password: 'idegen-jelszo', returnSecureToken: true })).json.idToken;
  const rq = await post(`${FS}/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`, { structuredQuery: { from: [{ collectionId: 'dishes' }] } }, tokX);
  assert.strictEqual(rq.status, 403, 'idegen nem olvashat');
  assert.strictEqual((await rawWrite(tokX, c.docId('z'), base)).status, 403, 'idegen nem írhat');
  const anon = await post(`${FS}/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`, { structuredQuery: { from: [{ collectionId: 'dishes' }] } });
  assert.strictEqual(anon.status, 403, 'bejelentkezés nélkül nem olvasható');

  // ---- admin: feloldás, törlés (törlésjelzővel), a szülő gépén is eltűnik ----
  c = use(Ad);
  await c.sync(true);
  await c.setLock(k1, false);
  await c.remove('rakott kelkáposzta');
  c = use(Bc);
  await c.sync(true);
  assert.strictEqual(await c.get('rakott kelkáposzta'), null, 'törölt kép eltűnik a másik gépen is');
  assert.strictEqual((await c.get(k1)).locked, false);
  d = await c.put(k1, 'Csurgatott tésztaleves', img2);
  assert.strictEqual(d.thumb, img2.thumb, 'feloldás után cserélhető');

  // ---- névtelen gépszámláló ----
  // A, Bc, Ad már belépett és szinkronizált → mindhárom gép jelentett (naponta egyszer)
  for (const x of [A, Bc, Ad]) {
    assert.ok(/^g_[A-Za-z0-9_-]{22}$/.test(x.chrome.data.deviceId), 'véletlen gép-azonosító');
    assert.deepStrictEqual(Object.keys(x.chrome.data.devicePing).sort(), ['day', 'since', 'v']);
  }
  c = use(Bc);
  assert.strictEqual(await c.ping(), false, 'ugyanazon a napon nem jelent újra');
  await assert.rejects(c.deviceStats(), (e) => e.kind === 'denied', 'szülő nem látja a számlálót');
  c = use(Ad);
  let st = await c.deviceStats();
  assert.strictEqual(st.total, 3); assert.strictEqual(st.active7, 3);
  // nyers szabálypróbák: csak a 3 mező, csak véletlen azonosító
  const devW = (tok, id, fields) => post(`${FS}/v1/projects/${PROJECT}/databases/(default)/documents:commit`,
    { writes: [{ update: { name: `projects/${PROJECT}/databases/(default)/documents/devices/${id}`, fields } }] }, tok);
  const okDev = { v: S('2.1.0'), day: S('2026-12-20'), since: S('2026-12-20') };
  const gid = 'g_' + 'A'.repeat(22);
  assert.strictEqual((await devW(tokP, gid, { ...okDev, email: S('x@y.hu') })).status, 403, 'extra mező tiltott');
  assert.strictEqual((await devW(tokP, gid, { ...okDev, v: S('Valaki Neve') })).status, 403, 'szöveg a verzióban tiltott');
  assert.strictEqual((await devW(tokP, 'janos-gepe', okDev)).status, 403, 'nem véletlen azonosító tiltott');
  assert.strictEqual((await devW(tokX, gid, okDev)).status, 403, 'idegen nem írhat');
  assert.strictEqual((await devW(tokP, gid, okDev)).status, 200, 'érvényes jelentés megy');
  const listP = await post(`${FS}/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`, { structuredQuery: { from: [{ collectionId: 'devices' }] } }, tokP);
  assert.strictEqual(listP.status, 403, 'szülő nem listázhat');
  st = await c.deviceStats();
  assert.strictEqual(st.total, 4);
  // kikapcsolás: a gép bejegyzése törlődik, és többé nem jelent
  c = use(Bc);
  assert.strictEqual(await c.setCounting(false), false);
  assert.strictEqual(Bc.chrome.data.deviceId, undefined);
  assert.strictEqual(await c.ping(true), false);
  assert.strictEqual((await c.status()).counting, false);
  c = use(Ad);
  assert.strictEqual((await c.deviceStats()).total, 3, 'kikapcsolás után törlődött');
  c = use(Bc);
  await c.setCounting(true);
  c = use(Ad);
  assert.strictEqual((await c.deviceStats()).total, 4, 'visszakapcsolva új azonosítóval jelent');
  c = use(Bc);

  // kilépés: a token törlődik
  await c.signOut();
  assert.strictEqual((await c.session()).signedIn, false);
  await assert.rejects(c.sync(true), (e) => e.kind === 'signedOut');
  console.log('cloud emulator test OK');
})().catch((e) => { console.error(e); process.exit(1); });
