// Content script az e-menza oldalra.
// Csak azt olvassa, ami az "A"/"B" cella fölé húzott egérhez tartozó menü-tooltipben van.
// Nevet, felhasználói adatot, űrlapot NEM olvas, és semmit nem küld el, csak az ételneveket a képkereséshez.
(() => {
  if (window.__menzaKepek) return;
  window.__menzaKepek = true;

  const { parseMenuText, looksLikeMenu } = self.MenzaParse;
  const DATE_RE = /^\d{2}-\d{2}\s+[A-ZÁÉÍÓÖŐÚÜŰ]{1,3}$/;
  const POPUP_SELECTORS = '.gwt-PopupPanel, .gwt-DecoratedPopupPanel, .gwt-ToolTip, .tooltip, [role="tooltip"], .popover, .qtip';
  const HIDE_DELAY = 500;

  let current = null; // { el, letter, date, key }
  let hideTimer = null;
  let detectTimers = [];
  const shown = { key: null, text: null };

  // ---------- A / B cella felismerése ----------
  function findChoiceCell(target) {
    let el = target instanceof Element ? target : target?.parentElement;
    for (let i = 0; el && i < 4; i++, el = el.parentElement) {
      if (host && (el === host || host.contains(el))) return null;
      const t = (el.textContent || '').trim();
      if ((t === 'A' || t === 'B') && el.childElementCount <= 2) return { el, letter: t };
      if (t.length > 3) break;
    }
    return null;
  }

  function findDateLabel(cellEl) {
    const r = cellEl.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    // A nap-cellát tartalmazó oszlop (pl. ".dayItem") közelében keresünk, különben a teljes oldalon.
    const scope = cellEl.closest('.rendelesWizzard, .selectDays, .gwt-PopupPanel') || document.body;
    let best = null, bestD = Infinity;
    for (const el of scope.querySelectorAll('div, span, td, th, label')) {
      if (el.childElementCount > 0) continue;
      const t = (el.textContent || '').trim();
      if (!DATE_RE.test(t)) continue;
      const er = el.getBoundingClientRect();
      if (!er.width || er.top > r.top) continue;
      const d = Math.abs(er.left + er.width / 2 - cx) + (r.top - er.bottom) * 0.2;
      if (d < bestD) { bestD = d; best = t; }
    }
    return best;
  }

  // ---------- a menü-tooltip szövegének kiolvasása ----------
  function titleText(el) {
    for (let e = el, i = 0; e && i < 5; e = e.parentElement, i++) {
      const t = e.getAttribute && e.getAttribute('title');
      if (t && looksLikeMenu(t)) return t;
      const stash = e.dataset && e.dataset.menzaTitle; // ha mi rejtettük el a natív tooltipet
      if (stash && looksLikeMenu(stash)) return stash;
    }
    return null;
  }

  function isVisible(el) {
    if (!el.getClientRects().length) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0';
  }

  function findPopup() {
    const cands = new Set([...document.querySelectorAll(POPUP_SELECTORS), ...document.body.children]);
    let found = null;
    for (const el of cands) {
      if (el === host || el.tagName === 'SCRIPT' || el.tagName === 'IFRAME') continue;
      const txt = el.innerText || '';
      if (txt.length > 2000 || !looksLikeMenu(txt) || !isVisible(el)) continue;
      // a legbelső, legrövidebb egyező elem a legvalószínűbb tooltip
      if (!found || txt.length <= found.text.length) found = { el, text: txt };
    }
    return found && { el: refine(found.el), text: found.text };
  }

  // Lefelé lépünk a legkisebb olyan elemig, amely még a teljes tooltip-szöveget tartalmazza
  // (így a panel pontosan a tooltip doboza alá kerül, nem egy nagyobb konténer alá).
  function refine(el) {
    for (let guard = 0; guard < 30; guard++) {
      const len = (el.innerText || '').length;
      const next = [...el.children].find((c) => looksLikeMenu(c.innerText || '') && (c.innerText || '').length >= len * 0.8);
      if (!next) return el;
      el = next;
    }
    return el;
  }

  function detect() {
    if (!current) return;
    let text = titleText(current.el);
    let anchorRect = null;
    if (!text) {
      const p = findPopup();
      if (p) { text = p.text; anchorRect = p.el.getBoundingClientRect(); }
    }
    if (!text) return;
    const groups = parseMenuText(text);
    if (!groups.length) return;
    if (!current.date) current.date = findDateLabel(current.el);
    showPanel(groups, anchorRect, current, text);
  }

  function scheduleDetect() {
    detectTimers.forEach(clearTimeout);
    detectTimers = [60, 250, 700].map((ms) => setTimeout(detect, ms));
  }

  document.addEventListener('mouseover', (e) => {
    if (host && host.contains(e.target)) return;
    const cell = findChoiceCell(e.target);
    if (!cell) return;
    clearTimeout(hideTimer);
    if (!current || current.el !== cell.el) {
      current = { ...cell, date: null };
      scheduleDetect();
    }
  }, true);

  document.addEventListener('mouseout', (e) => {
    if (!current) return;
    const to = e.relatedTarget;
    if (to && (current.el.contains(to) || (host && host.contains(to)))) return;
    if (e.target !== current.el && !current.el.contains(e.target)) return;
    scheduleHide();
  }, true);

  // Ha a tooltip késve jelenik meg (GWT popup), a DOM-változásra is reagálunk.
  let moTimer = null;
  new MutationObserver(() => {
    if (!current) return;
    clearTimeout(moTimer);
    moTimer = setTimeout(detect, 40);
  }).observe(document.body, { childList: true, subtree: true });

  function scheduleHide() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      current = null;
      hidePanel();
    }, HIDE_DELAY);
  }

  // ---------- fordítás (Chrome beépített Translator API, ha van) ----------
  let translatorP = null;
  const trCache = new Map();
  async function getTranslator(withActivation) {
    try {
      if (!('Translator' in self)) return null;
      const opts = { sourceLanguage: 'hu', targetLanguage: 'en' };
      const a = await self.Translator.availability(opts);
      if (a === 'unavailable') return null;
      if (a !== 'available' && !withActivation) return null; // letöltéshez felhasználói kattintás kell
      return await self.Translator.create(opts);
    } catch { return null; }
  }
  function translator() {
    if (!translatorP) translatorP = getTranslator(false).then((t) => { if (!t) translatorP = null; return t; });
    return translatorP;
  }
  // Az első kattintásnál (felhasználói aktiválás) elindítjuk a nyelvi modell letöltését, ha szükséges.
  document.addEventListener('pointerdown', function once() {
    document.removeEventListener('pointerdown', once, true);
    if (!translatorP) translatorP = getTranslator(true).then((t) => { if (!t) translatorP = null; return t; });
  }, true);
  async function toEnglish(name) {
    if (trCache.has(name)) return trCache.get(name);
    let en = null;
    try {
      const t = await translator();
      if (t) en = (await t.translate(name)).trim();
    } catch { en = null; }
    trCache.set(name, en);
    return en;
  }

  // ---------- képek lekérése a service workertől ----------
  const results = new Map();
  function lookup(name) {
    if (!results.has(name)) {
      results.set(name, (async () => {
        const en = await toEnglish(name);
        const r = await chrome.runtime.sendMessage({ type: 'lookup', name, en });
        return r && !r.error ? r : null;
      })().catch(() => null));
    }
    return results.get(name);
  }

  // ---------- megjelenítés ----------
  let host = null, shadow = null, panel = null;
  function ensurePanel() {
    if (host) return;
    host = document.createElement('menza-kepek-panel');
    host.style.cssText = 'all: initial; position: fixed; z-index: 2147483647; top: 0; left: 0; display: none;';
    shadow = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = CSS;
    panel = document.createElement('div');
    panel.className = 'panel';
    shadow.append(style, panel);
    host.addEventListener('mouseenter', () => clearTimeout(hideTimer));
    host.addEventListener('mouseleave', scheduleHide);
    document.documentElement.appendChild(host);
  }

  function hidePanel() {
    if (host) host.style.display = 'none';
    shown.key = null;
  }

  function showPanel(groups, anchorRect, cell, text) {
    ensurePanel();
    const key = (cell.date || '') + '|' + cell.letter + '|' + text;
    if (shown.key !== key) {
      shown.key = key;
      render(groups, cell);
    }
    host.style.display = 'block';
    position(anchorRect, cell.el.getBoundingClientRect());
  }

  function position(anchorRect, cellRect) {
    const vw = innerWidth, vh = innerHeight;
    const pw = panel.offsetWidth || 520, ph = panel.offsetHeight || 260;
    let left, top;
    if (anchorRect) {
      left = anchorRect.left;
      top = anchorRect.bottom + 8; // közvetlenül a tooltip alatt
    } else {
      left = cellRect.left;
      top = cellRect.bottom + 96; // natív tooltip helye alatt
    }
    if (top + ph > vh - 8) top = Math.max(8, (anchorRect ? anchorRect.top : cellRect.top) - ph - 8);
    left = Math.min(Math.max(8, left), Math.max(8, vw - pw - 8));
    host.style.left = left + 'px';
    host.style.top = top + 'px';
  }

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function render(groups, cell) {
    panel.replaceChildren();
    const head = el('div', 'head');
    const logo = el('img', 'logo');
    logo.src = chrome.runtime.getURL('assets/logo.svg');
    logo.alt = 'Orchidea';
    const title = el('div', 'title');
    title.append(el('div', 'brand', 'Orchidea menza'), el('div', 'date', cell.date ? cell.date : 'Mai menü'));
    const badge = el('div', 'badge badge-' + cell.letter);
    badge.append(el('span', 'letter', cell.letter), el('span', 'blabel', 'menü'));
    badge.title = `Az egér a(z) „${cell.letter}” menü fölött áll`;
    head.append(logo, title, badge);
    panel.append(head);

    for (const g of groups) {
      panel.append(el('div', 'meal', g.meal));
      const grid = el('div', 'grid');
      for (const name of g.items) grid.append(card(name));
      panel.append(grid);
    }
    panel.append(el('div', 'foot', 'A képek tájékoztató jellegűek – a valódi étel eltérhet. 😊'));
  }

  function card(name) {
    const c = el('figure', 'card');
    const box = el('div', 'imgbox loading');
    box.append(el('span', 'ph', '🍽️'));
    const cap = el('figcaption', 'name', name);
    const credit = el('div', 'credit');
    c.append(box, cap, credit);
    fill(c, box, credit, name, lookup(name));
    return c;
  }

  function fill(c, box, credit, name, promise) {
    promise.then((r) => {
      box.classList.remove('loading');
      credit.replaceChildren();
      if (!r) {
        box.replaceChildren(el('span', 'ph', emojiFor(name)));
        credit.append(el('span', 'muted', 'nincs kép'));
        return;
      }
      const img = el('img', 'pic');
      img.alt = name;
      img.loading = 'lazy';
      img.referrerPolicy = 'no-referrer'; // az iskola oldalának címe se menjen át a képszolgáltatóhoz
      img.src = r.thumb;
      img.onerror = () => box.replaceChildren(el('span', 'ph', emojiFor(name)));
      img.onload = () => {
        // nagyon széles/magas képnél a négyzetes vágás furcsa lenne – ilyenkor egészben mutatjuk
        const ar = img.naturalWidth / (img.naturalHeight || 1);
        if (ar > 1.7 || ar < 0.6) img.classList.add('fit');
      };
      box.replaceChildren(img);

      const info = el('a', 'src', 'ℹ️ forrás');
      info.href = r.page || r.thumb;
      info.target = '_blank';
      info.rel = 'noopener noreferrer';
      info.title = `Forrás: ${r.source}\nSzerző: ${r.author}\nLicenc: ${r.license}` + (r.via ? `\n(${r.via})` : '');
      const meta = el('div', 'meta', `© ${r.author} · ${r.license}`);
      meta.title = info.title;
      const bad = el('button', 'bad', '🚫');
      bad.title = 'Nem jó ez a kép? Kérj másikat!';
      bad.addEventListener('click', (ev) => {
        ev.preventDefault();
        box.classList.add('loading');
        const p = (async () => {
          const en = await toEnglish(name);
          const nr = await chrome.runtime.sendMessage({ type: 'ban', name, url: r.thumb, en });
          return nr && !nr.error ? nr : null;
        })().catch(() => null);
        results.set(name, p);
        fill(c, box, credit, name, p);
      });
      const row = el('div', 'row');
      row.append(info, bad);
      credit.append(row, meta);
    });
  }

  function emojiFor(name) {
    const n = name.toLowerCase();
    const map = [
      ['leves', '🍲'], ['főzelék', '🥣'], ['tészta', '🍝'], ['spagetti', '🍝'], ['rizs', '🍚'],
      ['burgonya', '🥔'], ['krumpli', '🥔'], ['csirke', '🍗'], ['hal', '🐟'], ['kenyér', '🍞'],
      ['sajt', '🧀'], ['saláta', '🥗'], ['savanyúság', '🥒'], ['alma', '🍎'], ['banán', '🍌'],
      ['palacsinta', '🥞'], ['tojás', '🥚'], ['hús', '🥩'], ['gyümölcs', '🍉'], ['sütemény', '🍰'],
    ];
    for (const [k, e] of map) if (n.includes(k)) return e;
    return '🍽️';
  }

  const CSS = `
  .panel { font: 14px/1.35 "Nunito", "Open Sans", system-ui, sans-serif; color: #2d2340;
    background: #fff; border: 3px solid #b86fd6; border-radius: 18px; padding: 12px 14px 10px;
    box-shadow: 0 10px 30px rgba(80,30,110,.25); width: min(560px, calc(100vw - 24px)); box-sizing: border-box; }
  .head { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
  .logo { width: 44px; height: 44px; flex: none; }
  .title { flex: 1; min-width: 0; }
  .brand { font-weight: 800; font-size: 16px; color: #7b2f9e; }
  .date { font-size: 13px; color: #6b5a7a; }
  .badge { display: flex; align-items: baseline; gap: 4px; padding: 4px 12px; border-radius: 999px;
    color: #fff; font-weight: 800; box-shadow: inset 0 -3px 0 rgba(0,0,0,.15); }
  .badge .letter { font-size: 26px; line-height: 1; }
  .badge .blabel { font-size: 12px; opacity: .95; }
  .badge-A { background: #2f8fe0; }
  .badge-B { background: #f28c1c; }
  .meal { font-weight: 700; font-size: 13px; color: #7b2f9e; margin: 6px 0 4px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 10px; }
  .card { margin: 0; background: #faf5fd; border-radius: 14px; padding: 6px; display: flex; flex-direction: column; }
  .imgbox { width: 100%; aspect-ratio: 1 / 1; border-radius: 10px; overflow: hidden; background: #efe4f6;
    display: flex; align-items: center; justify-content: center; }
  .imgbox.loading { animation: pulse 1s ease-in-out infinite alternate; }
  @keyframes pulse { from { opacity: .55 } to { opacity: 1 } }
  .pic { width: 100%; height: 100%; object-fit: cover; display: block; }
  .pic.fit { object-fit: contain; background: #fff; }
  .ph { font-size: 44px; }
  .name { font-weight: 700; font-size: 13px; margin: 6px 2px 2px; text-align: center; }
  .credit { font-size: 10px; color: #6b5a7a; margin-top: auto; }
  .row { display: flex; justify-content: space-between; align-items: center; }
  .src { color: #7b2f9e; text-decoration: none; font-size: 11px; }
  .src:hover { text-decoration: underline; }
  .meta { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .muted { color: #9a8ba8; }
  .bad { border: 0; background: transparent; cursor: pointer; font-size: 11px; padding: 0 2px; opacity: .5; }
  .bad:hover { opacity: 1; }
  .foot { font-size: 10px; color: #9a8ba8; margin-top: 8px; text-align: right; }
  `;
})();
