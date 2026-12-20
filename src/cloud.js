// Közös képtár (felhő): az osztály szülei közösen választják ki az ételek képét.
// Google Firebase (Firestore + Authentication) a hivatalos REST API-n át – saját szerver nincs.
// A felhőbe CSAK ételnév + kép (https link, vagy link nélküli beillesztett képnél kicsinyített másolat) + forrás/licenc kerül. Név, e-mail, gyerekadat soha.
// Belépés: egy közös osztályjelszó (szülő-fiók) vagy az admin jelszava. A jelszót nem tároljuk,
// csak a Firebase frissítő tokenjét (refresh token) – jelszócsere után mindenkinek újra be kell lépnie.
(function (root) {
  const DEFAULTS = {
    projectId: '',
    apiKey: '',
    parentEmail: 'menza-szulo@tsw-ai.hu',
    adminEmail: 'menza-admin@tsw-ai.hu',
  };
  const AUTH_KEY = 'cloudAuth'; // { refreshToken, role: 'parent'|'admin', uid }
  const CFG_KEY = 'cloudConfig'; // osztálykódból betöltött beállítás (ha a csomagba nincs beégetve)
  const MIRROR_KEY = 'cloudPicks'; // { [ételkulcs]: dokumentum }
  const SYNC_KEY = 'cloudSync'; // { last: utolsó updatedAt (Firestore időbélyeg), at: ms }
  const STATUS_KEY = 'cloudStatus';
  const SYNC_EVERY_MS = 60 * 1000;
  // Névtelen gépszámláló (2.1): véletlen gép-azonosító + bővítményverzió + utolsó használat NAPJA. Más semmi.
  const DEVICE_KEY = 'deviceId';
  const PING_KEY = 'devicePing'; // { day, v, since } – az utolsó sikeres jelentés
  const COUNT_KEY = 'countDevice'; // false = a felhasználó kikapcsolta
  const DEVICE_RE = /^g_[A-Za-z0-9_-]{22}$/;
  const FIELDS = ['name', 'thumb', 'big', 'page', 'author', 'license', 'licenseUrl', 'source', 'via'];
  const store = () => chrome.storage.local;

  // ---------- beállítás ----------
  let hosts = null; // csak teszthez (Firebase emulátor): { auth: 'http://127.0.0.1:9099', firestore: 'http://127.0.0.1:8080' }
  function setTestHosts(h) { hosts = h; tokenMem = null; }
  async function getConfig() {
    const baked = root.MENZA_CLOUD_CONFIG || {};
    const saved = (await store().get(CFG_KEY))[CFG_KEY] || {};
    const c = { ...DEFAULTS, ...strip(baked), ...strip(saved) };
    // csak a helyi E2E-teszthez: a beégetett beállítás a Firebase emulátorra mutathat (osztálykóddal nem állítható)
    if (!hosts && baked.testHosts && typeof baked.testHosts.auth === 'string') hosts = baked.testHosts;
    return c.projectId && c.apiKey ? c : null;
  }
  const strip = (o) => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => typeof v === 'string' && v));
  // Osztálykód: „MK1.” + base64url(JSON) – a projekt azonosítója és a (nyilvános) Firebase webes kulcs.
  // Jelszót NEM tartalmaz; a jelszót külön kell megadni.
  function encodeCode(c) {
    const j = JSON.stringify({ p: c.projectId, k: c.apiKey, pe: c.parentEmail, ae: c.adminEmail });
    return 'MK1.' + b64url(j);
  }
  function decodeCode(code) {
    const raw = String(code || '').trim();
    // a Firebase-konzolból bemásolt webes konfiguráció is elfogadott (firebaseConfig = { apiKey: "…", projectId: "…", … })
    const ak = raw.match(/apiKey["']?\s*:\s*["']([\w-]{20,60})["']/), pid = raw.match(/projectId["']?\s*:\s*["']([a-z0-9-]{4,40})["']/);
    if (ak && pid) return { projectId: pid[1], apiKey: ak[1] };
    const m = raw.match(/^MK1\.([A-Za-z0-9_-]{10,2000})$/);
    if (!m) return null;
    try {
      const j = JSON.parse(unb64url(m[1]));
      if (!/^[a-z0-9-]{4,40}$/.test(j.p || '') || !/^[\w-]{20,60}$/.test(j.k || '')) return null;
      const em = (e) => (typeof e === 'string' && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? e : undefined);
      return { projectId: j.p, apiKey: j.k, parentEmail: em(j.pe), adminEmail: em(j.ae) };
    } catch { return null; }
  }
  async function setCode(code) {
    const c = decodeCode(code);
    if (!c) return false;
    await store().set({ [CFG_KEY]: strip(c) });
    await signOut();
    await store().remove([MIRROR_KEY, SYNC_KEY]);
    return true;
  }
  function b64url(s) {
    const bytes = new TextEncoder().encode(s);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64url(s) {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4));
    return new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)));
  }
  // Firestore dokumentumazonosító az ételkulcsból (a „/” és a „.” nem lehet benne) – visszafejthető.
  const docId = (key) => 'd_' + b64url(key);
  const keyOf = (id) => { try { return id.startsWith('d_') ? unb64url(id.slice(2)) : null; } catch { return null; } };

  function cloudError(kind, msg) { const e = new Error(msg); e.kind = kind; return e; }

  // ---------- belépés (Firebase Authentication, e-mail + jelszó) ----------
  const authBase = () => (hosts ? hosts.auth + '/' : 'https://');
  let tokenMem = null; // { idToken, exp }
  async function authPost(url, body, form) {
    let res;
    try {
      res = await fetch(url, {
        method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json' },
        body: form ? new URLSearchParams(body).toString() : JSON.stringify(body),
      });
    } catch { throw cloudError('network', 'network'); }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      const code = String(j.error?.message || res.status).split(' ')[0];
      const kind = /INVALID_LOGIN|INVALID_PASSWORD|EMAIL_NOT_FOUND|INVALID_EMAIL/.test(code) ? 'password'
        : /TOO_MANY_ATTEMPTS/.test(code) ? 'tooMany'
        : /TOKEN_EXPIRED|INVALID_REFRESH_TOKEN|USER_DISABLED|USER_NOT_FOUND|INVALID_ID_TOKEN/.test(code) ? 'signedOut'
        : /API_KEY|PROJECT|CONFIGURATION|OPERATION_NOT_ALLOWED/.test(code) ? 'config' : 'error';
      throw cloudError(kind, code);
    }
    return j;
  }
  async function signIn(password, asAdmin) {
    const c = await getConfig();
    if (!c) throw cloudError('config', 'no config');
    const pw = String(password || '');
    if (!pw) throw cloudError('password', 'empty');
    const j = await authPost(`${authBase()}identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(c.apiKey)}`,
      { email: asAdmin ? c.adminEmail : c.parentEmail, password: pw, returnSecureToken: true });
    const role = asAdmin ? 'admin' : 'parent';
    await store().set({ [AUTH_KEY]: { refreshToken: j.refreshToken, role, uid: j.localId } });
    tokenMem = { idToken: j.idToken, exp: Date.now() + (Number(j.expiresIn) || 3600) * 1000 - 60000 };
    await setStatus(null);
    await sync(true).catch(() => {});
    return { role };
  }
  async function signOut(reason) {
    tokenMem = null;
    await store().remove([AUTH_KEY]);
    if (reason) await setStatus({ kind: 'signedOut', msg: reason });
  }
  async function idToken() {
    if (tokenMem && Date.now() < tokenMem.exp) return tokenMem.idToken;
    const a = (await store().get(AUTH_KEY))[AUTH_KEY];
    const c = await getConfig();
    if (!a?.refreshToken || !c) throw cloudError('signedOut', 'not signed in');
    try {
      const j = await authPost(`${authBase()}securetoken.googleapis.com/v1/token?key=${encodeURIComponent(c.apiKey)}`,
        { grant_type: 'refresh_token', refresh_token: a.refreshToken }, true);
      if (j.refresh_token && j.refresh_token !== a.refreshToken) await store().set({ [AUTH_KEY]: { ...a, refreshToken: j.refresh_token } });
      tokenMem = { idToken: j.id_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 - 60000 };
      return tokenMem.idToken;
    } catch (e) {
      // jelszócsere / letiltott fiók → mindenkit kiléptetünk, újra meg kell adni a jelszót
      if (e.kind === 'signedOut') await signOut('password changed or account disabled');
      throw e;
    }
  }
  async function session() {
    const c = await getConfig();
    const a = (await store().get(AUTH_KEY))[AUTH_KEY];
    return { configured: !!c, signedIn: !!(c && a?.refreshToken), role: a?.role || null };
  }

  // ---------- Firestore REST ----------
  async function fsPost(path, body) {
    const c = await getConfig();
    if (!c) throw cloudError('config', 'no config');
    const base = hosts ? hosts.firestore : 'https://firestore.googleapis.com';
    const tok = await idToken();
    let res;
    try {
      res = await fetch(`${base}/v1/projects/${c.projectId}/databases/(default)/documents${path}`, {
        method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
        body: JSON.stringify(body),
      });
    } catch { throw cloudError('network', 'network'); }
    const j = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = Array.isArray(j) ? j[0]?.error : j.error;
      const st = String(err?.status || res.status);
      if (res.status === 401) { tokenMem = null; throw cloudError('signedOut', st); }
      if (st === 'PERMISSION_DENIED' || res.status === 403) throw cloudError('denied', st);
      if (st === 'RESOURCE_EXHAUSTED' || res.status === 429) throw cloudError('quota', st);
      throw cloudError('error', st + ' ' + String(err?.message || '').slice(0, 120));
    }
    return j;
  }
  const docName = (c, key) => `projects/${c.projectId}/databases/(default)/documents/dishes/${docId(key)}`;
  function toFs(v) {
    if (v === null || v === undefined) return { nullValue: null };
    if (typeof v === 'boolean') return { booleanValue: v };
    if (typeof v === 'number') return { integerValue: String(Math.round(v)) };
    if (typeof v === 'object') return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toFs(x)])) } };
    return { stringValue: String(v) };
  }
  function fromFs(v) {
    if (!v) return null;
    if ('stringValue' in v) return v.stringValue;
    if ('booleanValue' in v) return v.booleanValue;
    if ('integerValue' in v) return Number(v.integerValue);
    if ('timestampValue' in v) return v.timestampValue;
    if ('nullValue' in v) return null;
    if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, fromFs(x)]));
    return null;
  }
  const docFields = (d) => Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, fromFs(v)]));

  // ---------- szinkron: csak a legutóbbi frissítés óta változott dokumentumokat kérjük le ----------
  let syncing = null;
  async function sync(force) {
    if (syncing) return syncing;
    syncing = (async () => {
      const s = (await store().get(SYNC_KEY))[SYNC_KEY] || {};
      if (!force && s.at && Date.now() - s.at < SYNC_EVERY_MS) return { changed: 0 };
      const mirror = (await store().get(MIRROR_KEY))[MIRROR_KEY] || {};
      let last = s.last || null;
      let changed = 0;
      for (let page = 0; page < 20; page++) {
        const q = { from: [{ collectionId: 'dishes' }], orderBy: [{ field: { fieldPath: 'updatedAt' }, direction: 'ASCENDING' }], limit: 300 };
        if (last) q.where = { fieldFilter: { field: { fieldPath: 'updatedAt' }, op: 'GREATER_THAN', value: { timestampValue: last } } };
        const rows = (await fsPost(':runQuery', { structuredQuery: q })).filter((r) => r.document);
        for (const r of rows) {
          const key = keyOf(r.document.name.split('/').pop());
          if (!key) continue;
          mirror[key] = docFields(r.document);
          last = mirror[key].updatedAt || last;
          changed++;
        }
        if (rows.length < 300) break;
      }
      await store().set({ [MIRROR_KEY]: mirror, [SYNC_KEY]: { last, at: Date.now() } });
      await setStatus(null);
      await ping().catch(() => {}); // a számláló hibája soha nem zavarhatja a képeket
      return { changed };
    })();
    try { return await syncing; }
    catch (e) { await setStatus({ kind: e.kind || 'error', msg: String(e.message || e) }); throw e; }
    finally { syncing = null; }
  }
  async function mirror() { return (await store().get(MIRROR_KEY))[MIRROR_KEY] || {}; }
  /** A felhőben lévő közös választás az ételhez (vagy null). */
  async function get(key) {
    const d = (await mirror())[key];
    return d && !d.deleted && d.thumb ? d : null;
  }

  // ---------- írás ----------
  const pickOf = (o) => Object.fromEntries(FIELDS.map((f) => [f, typeof o?.[f] === 'string' ? o[f].slice(0, f === 'name' || /thumb|big|page|licenseUrl/.test(f) ? 2000 : 200) : '']));
  // Beillesztett kép eredeti link nélkül (2.2-től): helyben kicsinyített JPEG másolatként kerül a közös tárba.
  const DATA_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
  const DATA_MAX = 150000; // karakter (~110 KB kép) – a Firestore-szabály 200 000-ig enged
  /** A kép megosztható változata: https link, vagy (link nélküli beillesztett képnél) kicsinyített data:-kép. */
  function shareable(item) {
    const https = (u) => typeof u === 'string' && /^https:\/\//.test(u) && u.length <= 2000;
    if (https(item?.thumb)) return { ...item, big: https(item.big) ? item.big : item.thumb };
    if (https(item?.orig)) return { ...item, thumb: item.orig, big: item.orig };
    if (typeof item?.thumb === 'string' && DATA_RE.test(item.thumb)) return { ...item, big: '' };
    return null;
  }
  async function shrink(url) {
    if (url.length <= DATA_MAX) return url;
    if (typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined') return null;
    try {
      const [head, b64] = url.split(',');
      const bmp = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))], { type: head.slice(5, head.indexOf(';')) }));
      for (const side of [640, 480, 360]) {
        const k = Math.min(1, side / Math.max(bmp.width, bmp.height));
        const cv = new OffscreenCanvas(Math.max(1, Math.round(bmp.width * k)), Math.max(1, Math.round(bmp.height * k)));
        const g = cv.getContext('2d');
        g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
        g.drawImage(bmp, 0, 0, cv.width, cv.height);
        for (const q of [0.8, 0.65, 0.5]) {
          const b = await cv.convertToBlob({ type: 'image/jpeg', quality: q });
          const bin = new Uint8Array(await b.arrayBuffer());
          let s = '';
          for (let i = 0; i < bin.length; i += 0x8000) s += String.fromCharCode(...bin.subarray(i, i + 0x8000));
          const out = 'data:image/jpeg;base64,' + btoa(s);
          if (out.length <= DATA_MAX) return out;
        }
      }
    } catch { /* nem sikerült */ }
    return null;
  }
  async function prepare(item) {
    const it = shareable(item);
    if (!it || !/^data:/.test(it.thumb)) return it;
    const thumb = await shrink(it.thumb);
    return thumb ? { ...it, thumb, big: '' } : null;
  }
  function writeOf(c, key, data) {
    return {
      update: { name: docName(c, key), fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, toFs(v)])) },
      updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
    };
  }
  async function commit(writes) {
    const c = await getConfig();
    const j = await fsPost(':commit', { writes: writes.map((w) => writeOf(c, w.key, w.data)) });
    const m = await mirror();
    (j.writeResults || []).forEach((r, i) => {
      const w = writes[i];
      m[w.key] = { ...w.data, updatedAt: r.transformResults?.[0]?.timestampValue || new Date().toISOString() };
    });
    await store().set({ [MIRROR_KEY]: m });
    return writes.map((w) => m[w.key]);
  }
  const prevOf = (d) => (d && !d.deleted && d.thumb ? pickOf(d) : null);
  /** Új közös választás. Az előző kép a „prev” mezőben megmarad (visszaállítható). */
  async function put(key, name, item) {
    const it = await prepare(item);
    if (!it) throw cloudError('noLink', 'image too large');
    await sync().catch(() => {});
    const cur = (await mirror())[key];
    if (cur?.locked && (await session()).role !== 'admin') throw cloudError('locked', 'locked');
    const data = { ...pickOf({ ...it, name }), locked: !!cur?.locked, deleted: false, prev: prevOf(cur) };
    return (await commit([{ key, data }]))[0];
  }
  /** Visszaállítja az előző közös képet (a mostani lesz az „előző”). */
  async function undo(key) {
    await sync(true).catch(() => {});
    const cur = (await mirror())[key];
    if (!cur?.prev?.thumb) throw cloudError('noPrev', 'no previous');
    if (cur.locked && (await session()).role !== 'admin') throw cloudError('locked', 'locked');
    const data = { ...pickOf(cur.prev), name: cur.name, locked: !!cur.locked, deleted: false, prev: prevOf(cur) };
    return (await commit([{ key, data }]))[0];
  }
  /** Admin: zárolás / feloldás. */
  async function setLock(key, locked) {
    const cur = (await mirror())[key];
    if (!cur || cur.deleted) throw cloudError('error', 'no shared pick');
    const { updatedAt, ...rest } = cur;
    return (await commit([{ key, data: { ...rest, prev: rest.prev || null, locked: !!locked } }]))[0];
  }
  /** Admin: a közös választás törlése (törlésjelzővel, hogy a többi gép is észrevegye). */
  async function remove(key) {
    const cur = (await mirror())[key];
    if (!cur) return null;
    const data = { ...pickOf({ name: cur.name }), locked: false, deleted: true, prev: prevOf(cur) };
    return (await commit([{ key, data }]))[0];
  }
  /**
   * A gépen lévő saját választások feltöltése. A felhőben már meglévő ételt NEM írja felül.
   * picks: { [ételkulcs]: kép }. Vissza: { uploaded, skipped, localOnly: [ételnevek] }.
   */
  async function uploadAll(picks, nameOf) {
    await sync(true);
    const m = await mirror();
    const out = { uploaded: 0, skipped: 0, localOnly: [] };
    const writes = [];
    for (const [key, item] of Object.entries(picks || {})) {
      const name = (nameOf && nameOf(key, item)) || item.name || key;
      if (m[key] && !m[key].deleted && m[key].thumb) { out.skipped++; continue; }
      const it = await prepare(item);
      if (!it) { out.localOnly.push(name); continue; }
      writes.push({ key, data: { ...pickOf({ ...it, name }), locked: false, deleted: false, prev: null } });
    }
    // egy kérés legfeljebb ~10 MB lehet: a képes (data:) bejegyzések kisebb csomagokban mennek
    let batch = [], size = 0;
    const flush = async () => { if (batch.length) { await commit(batch); out.uploaded += batch.length; batch = []; size = 0; } };
    for (const w of writes) {
      const n = w.data.thumb.length + 1000;
      if (batch.length >= 100 || size + n > 4000000) await flush();
      batch.push(w); size += n;
    }
    await flush();
    return out;
  }

  // ---------- névtelen gépszámláló ----------
  const today = () => new Date().toISOString().slice(0, 10); // UTC nap, időpont nélkül
  const version = () => { try { return String(root.chrome?.runtime?.getManifest?.().version || '0').slice(0, 20); } catch { return '0'; } };
  async function deviceId() {
    let id = (await store().get(DEVICE_KEY))[DEVICE_KEY];
    if (typeof id === 'string' && DEVICE_RE.test(id)) return id;
    const raw = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16)))); // 16 véletlen bájt
    id = 'g_' + raw.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    await store().set({ [DEVICE_KEY]: id });
    return id;
  }
  async function counting() { return (await store().get(COUNT_KEY))[COUNT_KEY] !== false; }
  const deviceName = (c, id) => `projects/${c.projectId}/databases/(default)/documents/devices/${id}`;
  /** Naponta legfeljebb egyszer (vagy verzióváltáskor) jelzi: „ez a gép ma használta”. */
  async function ping(force) {
    if (!(await counting()) || !(await session()).signedIn) return false;
    const day = today(), v = version();
    const last = (await store().get(PING_KEY))[PING_KEY] || {};
    if (!force && last.day === day && last.v === v) return false;
    const c = await getConfig();
    const id = await deviceId();
    const since = /^\d{4}-\d{2}-\d{2}$/.test(last.since || '') ? last.since : day;
    await fsPost(':commit', { writes: [{ update: { name: deviceName(c, id), fields: { v: toFs(v), day: toFs(day), since: toFs(since) } } }] });
    await store().set({ [PING_KEY]: { day, v, since } });
    return true;
  }
  /** Ki-/bekapcsolás. Kikapcsoláskor a gép bejegyzése törlődik a közös tárból (ha be van lépve). */
  async function setCounting(on) {
    await store().set({ [COUNT_KEY]: !!on });
    if (on) { await ping(true).catch(() => {}); return true; }
    const id = (await store().get(DEVICE_KEY))[DEVICE_KEY];
    if (id && (await session()).signedIn) {
      const c = await getConfig();
      await fsPost(':commit', { writes: [{ delete: deviceName(c, id) }] }).catch(() => {});
    }
    await store().remove([PING_KEY, DEVICE_KEY]); // újrabekapcsoláskor új azonosító
    return false;
  }
  /** Admin: hány gépen fut a bővítmény. { total, active7, active30, versions: { '2.1.0': 3 } } */
  async function deviceStats() {
    const rows = (await fsPost(':runQuery', { structuredQuery: { from: [{ collectionId: 'devices' }], limit: 2000 } })).filter((r) => r.document);
    const t = Date.parse(today() + 'T00:00:00Z');
    const ago = (d) => (t - Date.parse(d + 'T00:00:00Z')) / 86400000;
    const out = { total: 0, active7: 0, active30: 0, versions: {} };
    for (const r of rows) {
      const d = docFields(r.document);
      if (typeof d.day !== 'string') continue;
      out.total++;
      if (ago(d.day) < 7) out.active7++;
      if (ago(d.day) < 30) out.active30++;
      out.versions[d.v || '?'] = (out.versions[d.v || '?'] || 0) + 1;
    }
    return out;
  }

  async function setStatus(st) {
    if (st) await store().set({ [STATUS_KEY]: { ...st, ts: Date.now() } });
    else await store().remove(STATUS_KEY);
  }
  async function status() {
    const s = await session();
    const x = await store().get([STATUS_KEY, SYNC_KEY, MIRROR_KEY]);
    const n = Object.values(x[MIRROR_KEY] || {}).filter((d) => !d.deleted && d.thumb).length;
    return { ...s, count: n, lastSync: x[SYNC_KEY]?.at || 0, problem: x[STATUS_KEY] || null, counting: await counting() };
  }
  async function shareCode() { const c = await getConfig(); return c ? encodeCode(c) : ''; }

  const api = { getConfig, setCode, decodeCode, encodeCode, signIn, signOut, session, sync, get, put, undo, setLock, remove,
    uploadAll, status, shareCode, shareable, prepare, docId, keyOf, setTestHosts, mirror, ping, setCounting, deviceStats, deviceId };
  root.MenzaCloud = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
