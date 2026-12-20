// Content script az e-menza oldalra.
// Csak azt olvassa, ami az "A"/"B" cella fölé húzott egérhez tartozó menü-tooltipben van.
// Nevet, felhasználói adatot, űrlapot NEM olvas, és semmit nem küld el, csak az ételneveket a képkereséshez.
(() => {
  if (window.__menzaKepek) return;
  window.__menzaKepek = true;

  const { parseMenuText, parseStatus, looksLikeMenu } = self.MenzaParse;
  const { t: T, data: D } = self.MenzaI18n;
  // nyelvváltáskor (beállítások) a nyitott panel azonnal újrarajzolódik
  self.MenzaI18n.init(() => { shown.key = null; if (current && host && host.style.display !== 'none') detect(); });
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

  // Megrendelt (vagy lezárt) nap: nincs A/B gomb, csak egy üres színes sáv a dátum alatt,
  // és a menü-tooltip erre a sávra mutatva jelenik meg.
  function findDayBar(target) {
    let el = target instanceof Element ? target : target?.parentElement;
    for (let i = 0; el && i < 3; i++, el = el.parentElement) {
      if (host && (el === host || host.contains(el))) return null;
      if (el === document.body || el === document.documentElement) return null;
      const t = (el.textContent || '').trim();
      if (t.length > 3) return null;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || r.width > 220 || r.height > 90) continue;
      const date = dateAbove(el, r);
      if (date) return { el, letter: null, date };
    }
    return null;
  }

  // Dátumfelirat (pl. "01-04 H") közvetlenül az elem fölött, ugyanabban az oszlopban.
  function dateAbove(el, r) {
    const scope = el.closest('.rendelesWizzard, .selectDays, .gwt-PopupPanel, .gwt-DialogBox') || document.body;
    const cx = r.left + r.width / 2;
    let best = null, bestD = Infinity;
    for (const d of scope.querySelectorAll('div, span, td, th, label')) {
      if (d.childElementCount > 0) continue;
      const t = (d.textContent || '').trim();
      if (!DATE_RE.test(t)) continue;
      const dr = d.getBoundingClientRect();
      if (!dr.width || dr.bottom > r.top + 4 || r.top - dr.bottom > 140) continue;
      const dc = dr.left + dr.width / 2;
      if (Math.abs(dc - cx) > Math.max(r.width, dr.width) / 2 + 6) continue;
      const dist = r.top - dr.bottom;
      if (dist < bestD) { bestD = dist; best = t; }
    }
    return best;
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
    current.status = parseStatus(text);
    showPanel(groups, anchorRect, current, text);
  }

  function scheduleDetect() {
    detectTimers.forEach(clearTimeout);
    detectTimers = [60, 250, 700].map((ms) => setTimeout(detect, ms));
  }

  document.addEventListener('mouseover', (e) => {
    if (host && host.contains(e.target)) return;
    const cell = findChoiceCell(e.target) || findDayBar(e.target);
    if (!cell) return;
    clearTimeout(hideTimer);
    if (!current || current.el !== cell.el) {
      current = { date: null, ...cell };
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
    if (modalOpen) return; // nagy nézet nyitva – a panel maradjon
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
  let resultsAt = Date.now();
  function lookup(name) {
    // a közös képtárban közben más szülő is választhatott: 2 percnél régebbi eredményt újrakérünk
    if (Date.now() - resultsAt > 120000) { results.clear(); resultsAt = Date.now(); }
    if (!results.has(name)) {
      results.set(name, (async () => {
        const en = await toEnglish(name);
        const r = await chrome.runtime.sendMessage({ type: 'lookup', name, en });
        return r && !r.error ? r : null;
      })().catch(() => null));
    }
    return results.get(name);
  }

  // ---------- „nem működött a keresés” jelzés ----------
  // Ha a Brave keresés nem ment (elfogyott a keret, kulcshiba, hálózat), a képek tartalék forrásból jönnek –
  // ezt a panel tetején egy sárga sáv és a képeken a „tartalék” címke jelzi.
  let warnEl = null;
  function showWarn(fb) {
    if (!warnEl || !fb) return;
    const why = T('why.' + (['quota', 'rate', 'key', 'perm'].includes(fb.kind) ? fb.kind : 'error'));
    const when = fb.kind === 'quota' && fb.until ? T('worksAgain', self.MenzaI18n.date(fb.until)) : '';
    warnEl.replaceChildren(el('b', null, `⚠️ ${why}${when}`), document.createTextNode(T('fallbackNote')));
    warnEl.title = fb.msg || '';
    warnEl.hidden = false;
  }
  function checkStatus() {
    chrome.runtime.sendMessage({ type: 'status' }).then((s) => {
      if (s?.brave && !s.brave.ok) showWarn(s.brave);
    }).catch(() => {});
    chrome.runtime.sendMessage({ type: 'cloudStatus' }).then((c) => {
      // a közös képtárból kiléptetett (pl. jelszócsere) vagy nem elérhető felhő jelzése
      if (!warnEl || !c?.configured) return;
      const k = c.problem?.kind;
      if (!c.signedIn && k === 'signedOut') { warnEl.replaceChildren(el('b', null, T('cloud.warnSignedOut'))); warnEl.hidden = false; }
      else if (c.signedIn && k && k !== 'signedOut') { warnEl.replaceChildren(el('b', null, T('cloud.warnDown'))); warnEl.title = c.problem.msg || ''; warnEl.hidden = false; }
    }).catch(() => {});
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
    const key = (cell.date || '') + '|' + (cell.letter || '-') + '|' + text;
    if (Date.now() - resultsAt > 120000) shown.key = null;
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
    logo.src = chrome.runtime.getURL('assets/logo.png');
    logo.alt = 'Orchidea';
    const title = el('div', 'title');
    title.append(el('div', 'brand', T('brand')), el('div', 'date', cell.date ? self.MenzaI18n.day(cell.date) : T('today')));
    let badge;
    if (cell.letter) {
      badge = el('div', 'badge badge-' + cell.letter);
      badge.append(el('span', 'letter', cell.letter), el('span', 'blabel', T('menuWord')));
      badge.title = T('badgeTitle', cell.letter);
    } else {
      // megrendelt nap: nincs A/B – helyette a rendelés állapota
      const ordered = /megrendel|rendelve/i.test(cell.status || '');
      badge = el('div', 'badge badge-day' + (ordered ? ' badge-ordered' : ''));
      badge.append(el('span', 'blabel', ordered ? T('orderedBadge') : T('menuWord')));
      if (cell.status) badge.title = T('statusTitle', D(cell.status));
    }
    head.append(logo, title, badge);
    warnEl = el('div', 'warn');
    warnEl.hidden = true;
    panel.append(head, warnEl);
    checkStatus();

    for (const g of groups) {
      panel.append(el('div', 'meal', T('meal.' + g.meal)));
      const grid = el('div', 'grid');
      for (const name of g.items) grid.append(card(name));
      panel.append(grid);
    }
    panel.append(el('div', 'foot', T('foot')));
  }

  function card(name) {
    const c = el('figure', 'card');
    const box = el('div', 'imgbox loading');
    box.append(el('span', 'ph', '🍽️'));
    const cap = el('figcaption', 'name', name);
    if (self.MenzaI18n.lang === 'en') addGloss(cap, name);
    const credit = el('div', 'credit');
    c.append(box, cap, credit);
    fill(c, box, credit, name, lookup(name));
    return c;
  }

  function fill(c, box, credit, name, promise) {
    promise.then((r) => {
      box.classList.remove('loading');
      credit.replaceChildren();
      box.onclick = null;
      box.classList.remove('zoom');
      if (r?.fallback) showWarn(r.fallback);
      if (!r || !r.thumb) {
        const fb = r?.fallback;
        r = null;
        box.replaceChildren(el('span', 'ph', emojiFor(name)));
        if (fb) box.append(el('span', 'fb', T('noSearch')));
        credit.append(el('span', 'muted', fb ? T('searchFailedClick') : T('noImageClick')));
        box.classList.add('zoom');
        box.onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); openModal(name, null, (nr) => {
          results.set(name, Promise.resolve(nr));
          fill(c, box, credit, name, Promise.resolve(nr));
        }); };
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
      if (r.fallback) {
        const t = el('span', 'fb', T('fallbackTag'));
        t.title = T('fallbackTagTitle', r.fallback.msg || '');
        box.append(t);
      } else if (r.approx) box.append(el('span', 'approx', T('approx')));
      if (r.cloud) {
        const cb = el('span', 'cloud', T('cloud.badge'));
        cb.title = T('cloud.badgeTitle');
        box.append(cb);
        if (r.locked) { const lk = el('span', 'pinned lock', '🔒'); lk.title = T('cloud.lockedTitle'); box.append(lk); }
      } else if (r.pinned) box.append(el('span', 'pinned', '✓'));
      box.classList.add('zoom');
      box.title = T('zoomTitle');
      box.onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); openModal(name, r, (nr) => {
        results.set(name, Promise.resolve(nr));
        fill(c, box, credit, name, Promise.resolve(nr));
      }); };

      const info = el('a', 'src', T('source'));
      info.href = r.page || (/^data:/.test(r.thumb) ? 'about:blank' : r.thumb);
      info.target = '_blank';
      info.rel = 'noopener noreferrer';
      info.title = T('creditTitle', srcLabel(r), D(r.author), D(r.license)) + (r.via ? `\n(${D(r.via)})` : '');
      const meta = el('div', 'meta', `© ${D(r.author)} · ${D(r.license)}`);
      meta.title = info.title;
      const bad = el('button', 'bad', '🚫');
      bad.title = T('badTitle');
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
      row.append(info);
      // a közös képet nem tiltjuk le egyedül – kattintással lehet mindenkinek jobbat választani
      if (!r.cloud) row.append(bad);
      credit.append(row, meta);
    });
  }

  // a forrás felirata: a közös képtárból jött képnél „közös képtár (felhő) · eredeti forrás”
  function srcLabel(r) { return r?.cloud ? T('cloud.source', D(r.source || '')) : D(r?.source); }

  // ---------- nagy nézet + képválasztó (kattintásra) ----------
  let modalOpen = false;
  function openModal(name, cur, onPick) {
    if (modalOpen) return;
    modalOpen = true;
    clearTimeout(hideTimer);
    const ov = el('div', 'overlay');
    const box = el('div', 'modal');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', name);
    const close = el('button', 'x', '✕');
    close.title = T('close');
    const h = el('div', 'mhead');
    const mt = el('div', 'mtitle', name);
    if (self.MenzaI18n.lang === 'en') addGloss(mt, name);
    h.append(mt, close);
    const stage = el('div', 'stage');
    const bigImg = el('img', 'big');
    bigImg.referrerPolicy = 'no-referrer';
    const cap = el('div', 'mcap');
    const okBtn = el('button', 'ok', T('okBtn'));
    okBtn.hidden = true;
    stage.append(bigImg);
    let selected = cur;
    const cloud = { role: null, signedIn: false }; // közös képtár állapota (lent töltjük be)
    function show(r, isNew) {
      selected = r;
      cap.replaceChildren();
      if (!r) { bigImg.hidden = true; stage.classList.add('empty'); stage.dataset.emoji = emojiFor(name); return; }
      stage.classList.remove('empty');
      bigImg.hidden = false;
      bigImg.alt = name;
      bigImg.src = r.thumb; // gyorsan megjelenik, aztán jön a nagy változat
      if (r.big && r.big !== r.thumb) {
        const hi = new Image();
        hi.referrerPolicy = 'no-referrer';
        hi.onload = () => { if (selected === r) bigImg.src = r.big; };
        hi.src = r.big;
      }
      const a = el('a', 'src', T('source'));
      a.href = r.page || (/^data:/.test(r.thumb) ? 'about:blank' : r.thumb); a.target = '_blank'; a.rel = 'noopener noreferrer';
      cap.append(a, el('span', 'meta2', ` © ${D(r.author)} · ${D(r.license)} · ${srcLabel(r)}`));
      okBtn.hidden = !isNew;
      // zárolt közös képet csak az admin cserélhet
      okBtn.disabled = !!(isNew && cur?.locked && cloud.role !== 'admin');
      okBtn.title = okBtn.disabled ? T('cloud.lockedTitle') : '';
    }
    show(cur, false);

    const sub = el('div', 'msub', T('pickBetter'));
    const grid = el('div', 'alts loading');
    grid.append(el('div', 'hint', T('searching')));
    const form = el('form', 'search');
    const inp = el('input');
    inp.type = 'search';
    inp.placeholder = T('searchPh');
    inp.maxLength = 80;
    const go = el('button', 'go', T('searchBtn'));
    go.type = 'submit';
    form.append(inp, go);
    form.addEventListener('submit', (e) => { e.preventDefault(); loadAlts(inp.value); });
    for (const t of ['keydown', 'keyup', 'keypress']) inp.addEventListener(t, (e) => e.stopPropagation());

    // Saját kép: a nyílt licencű képtárakban sok magyar menzaétel nincs meg (pl. rakott kelkáposzta).
    // A bővítmény nem olvassa a Google-t; a felhasználó maga keres, és ő illeszti be a kiválasztott képet.
    const own = el('div', 'own');
    const gq = encodeURIComponent(name);
    const gl = el('a', 'glink', T('googleLink'));
    gl.href = 'https://www.google.com/search?udm=2&safe=active&q=' + gq;
    gl.target = '_blank'; gl.rel = 'noopener noreferrer';
    gl.title = T('googleTitle');
    const drop = el('div', 'drop', T('dropHint'));
    drop.tabIndex = 0;
    own.append(el('div', 'msub', T('ownTitle')), gl, drop);
    const ownMsg = (t) => { drop.textContent = t; };
    async function useOwn(item) {
      if (!item) { ownMsg(T('ownBad')); return; }
      grid.querySelectorAll('.alt.on').forEach((x) => x.classList.remove('on'));
      show(item, true);
      ownMsg(T('ownOk'));
      stage.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
    // a „Kép másolása” a vágólapra a kép eredeti címét is felteszi (text/html <img src>) – a közös képtárba csak ez kerülhet
    function htmlImg(html) {
      const m = html && html.match(/<img[^>]+src="(https:\/\/[^"]+)"/i);
      return m && m[1].length < 2000 ? m[1].replace(/&amp;/g, '&') : '';
    }
    async function fromFile(file, orig) {
      if (!file || !/^image\//.test(file.type) || file.size > 25e6) return null;
      try {
        const bmp = await createImageBitmap(file);
        const k = Math.min(1, 640 / Math.max(bmp.width, bmp.height));
        const cv = document.createElement('canvas');
        cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
        cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
        let q = 0.85, url = cv.toDataURL('image/jpeg', q);
        while (url.length > 380000 && q > 0.4) { q -= 0.15; url = cv.toDataURL('image/jpeg', q); }
        const it = ownItem(url, '');
        if (orig) {
          it.orig = orig;
          try { it.author = new URL(orig).hostname.replace(/^www\./, ''); it.source = 'saját kép: ' + it.author; } catch { /* marad */ }
        }
        return it;
      } catch { return null; }
    }
    function ownItem(url, from) {
      let host = '';
      try { host = from ? new URL(from).hostname.replace(/^www\./, '') : ''; } catch { host = ''; }
      return { thumb: url, big: url, page: /^https:/.test(from) ? from : '', author: host || 'saját beillesztés',
        license: 'saját választás, csak személyes használatra', source: host ? 'saját kép: ' + host : 'saját kép', via: 'saját kép' };
    }
    function fromText(t) {
      const u = String(t || '').trim().split(/\s+/)[0];
      if (/^https:\/\/\S+$/i.test(u) && u.length < 2000) return ownItem(u, u);
      if (/^data:image\/(jpeg|png|webp);base64,/.test(u) && u.length < 400000) return ownItem(u, '');
      return null;
    }
    function onPaste(e) {
      if (!modalOpen) return;
      const dt = e.clipboardData;
      if (!dt) return;
      const file = [...dt.files].find((f) => /^image\//.test(f.type));
      const inInput = e.composedPath().includes(inp);
      if (file) { e.preventDefault(); fromFile(file, htmlImg(dt.getData('text/html'))).then(useOwn); return; }
      if (inInput) return; // a keresőmezőbe írt szöveg maradjon szöveg
      const it = fromText(dt.getData('text/uri-list') || dt.getData('text/plain'));
      if (it) { e.preventDefault(); useOwn(it); }
    }
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('over'));
    drop.addEventListener('drop', (e) => {
      e.preventDefault(); drop.classList.remove('over');
      const dt = e.dataTransfer;
      const file = [...(dt.files || [])].find((f) => /^image\//.test(f.type));
      if (file) { fromFile(file, htmlImg(dt.getData('text/html'))).then(useOwn); return; }
      const html = dt.getData('text/html');
      const m = html && html.match(/<img[^>]+src="([^"]+)"/i);
      useOwn(fromText(m ? m[1].replace(/&amp;/g, '&') : (dt.getData('text/uri-list') || dt.getData('text/plain'))));
    });
    document.addEventListener('paste', onPaste, true);

    // közös képtár: állapot, visszaállítás, admin zárolás
    const cbar = el('div', 'cbar');
    cbar.hidden = true;
    function renderCloudBar() {
      cbar.replaceChildren();
      if (!cloud.signedIn) {
        cbar.hidden = true;
        own.querySelector('.cnote')?.remove();
        return;
      }
      cbar.hidden = false;
      cbar.append(el('span', 'cinfo', cur?.cloud ? (cur.locked ? T('cloud.modalLocked') : T('cloud.modalShared')) : T('cloud.modalNone')));
      if (cur?.cloud && cur.hasPrev && (!cur.locked || cloud.role === 'admin')) {
        const u = el('button', 'cbtn', T('cloud.undo'));
        u.addEventListener('click', () => cloudAct({ type: 'cloudUndo', name }));
        cbar.append(u);
      }
      if (cur?.cloud && cloud.role === 'admin') {
        const l = el('button', 'cbtn', cur.locked ? T('cloud.unlock') : T('cloud.lock'));
        l.addEventListener('click', () => cloudAct({ type: 'cloudLock', name, locked: !cur.locked }));
        const rm = el('button', 'cbtn', T('cloud.remove'));
        rm.addEventListener('click', async () => {
          if (!confirm(T('cloud.removeConfirm'))) return;
          const en = await toEnglish(name);
          cloudAct({ type: 'cloudRemove', name, en });
        });
        cbar.append(l, rm);
      }
      if (!own.querySelector('.cnote')) own.append(el('div', 'cnote', T('cloud.pasteNote')));
    }
    async function cloudAct(m) {
      let nr = null;
      try { nr = await chrome.runtime.sendMessage(m); } catch { nr = { error: T('cloud.err.error') }; }
      if (nr?.error) { cbar.append(el('span', 'cerr', nr.error)); return; }
      onPick(nr);
      cur = nr;
      show(nr, false);
      renderCloudBar();
    }
    chrome.runtime.sendMessage({ type: 'cloudStatus' }).then((c) => {
      cloud.role = c?.role || null;
      cloud.signedIn = !!c?.signedIn;
      renderCloudBar();
    }).catch(() => {});

    box.append(h, stage, cap, okBtn, cbar, sub, form, grid, own);
    ov.append(box);
    shadow.append(ov);
    close.focus();

    let seq = 0;
    async function loadAlts(q) {
      const my = ++seq;
      grid.classList.add('loading');
      grid.replaceChildren(el('div', 'hint', T('searching')));
      let res = null;
      try {
        const en = q ? null : await toEnglish(name);
        res = await chrome.runtime.sendMessage({ type: 'candidates', name, en, q: q || '' });
      } catch { res = null; }
      if (my !== seq || !modalOpen) return;
      grid.classList.remove('loading');
      grid.replaceChildren();
      const items = (res && res.items) || [];
      if (res?.fallback) {
        showWarn(res.fallback);
        const w = el('div', 'hint warn2', T('altsBraveFail', res.fallback.msg || T('unknownError')));
        grid.append(w);
      }
      if (!items.length) {
        if (res?.fallback) return;
        grid.append(el('div', 'hint', res && res.error ? T('altsOffline') : T('altsNone')));
        return;
      }
      for (const it of items) {
        const b = el('button', 'alt');
        const im = el('img');
        im.referrerPolicy = 'no-referrer';
        im.loading = 'lazy';
        im.src = it.thumb;
        im.alt = '';
        im.onerror = () => b.remove();
        b.title = `${D(it.author)} · ${D(it.license)} (${D(it.via || it.source)})`;
        if (cur && it.thumb === cur.thumb) b.classList.add('on');
        b.append(im);
        b.addEventListener('click', () => {
          grid.querySelectorAll('.alt.on').forEach((x) => x.classList.remove('on'));
          b.classList.add('on');
          show(it, !cur || it.thumb !== cur.thumb);
        });
        grid.append(b);
      }
    }
    okBtn.addEventListener('click', async () => {
      if (!selected) return;
      okBtn.disabled = true;
      let nr = null;
      try { nr = await chrome.runtime.sendMessage({ type: 'pick', name, item: selected }); } catch { nr = null; }
      okBtn.disabled = false;
      if (nr && !nr.error) {
        onPick(nr); cur = nr; okBtn.hidden = true;
        if (nr.cloudError) {
          // a gépen elmentve, de a közös képtárba nem került (pl. zárolt, link nélküli beillesztett kép, nincs net)
          renderCloudBar();
          cbar.hidden = false;
          cbar.append(el('span', 'cerr', T('cloud.savedLocalOnly', nr.cloudError.msg)));
          return;
        }
        okBtn.textContent = T('saved'); done();
      }
    });

    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); done(); } }
    function done() {
      modalOpen = false;
      seq++;
      ov.remove();
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('paste', onPaste, true);
    }
    document.addEventListener('keydown', onKey, true);
    close.addEventListener('click', done);
    ov.addEventListener('click', (e) => { if (e.target === ov) done(); });
    loadAlts('');
  }

  // Angol módban az (oldalról magyarul jövő) ételnév alatt az angol megfelelője:
  // a Chrome beépített fordítója, ha elérhető, különben a bővítmény saját szóelemzője.
  function addGloss(parent, name) {
    const g = el('div', 'gloss', self.MenzaQuery.gloss(name));
    g.title = T('glossTitle');
    if (!g.textContent) g.hidden = true;
    parent.append(g);
    toEnglish(name).then((en) => {
      if (en && en.toLowerCase() !== name.toLowerCase()) { g.textContent = en; g.hidden = false; }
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
  .badge-day { background: #8a7a99; align-items: center; padding: 6px 12px; }
  .badge-day .blabel { font-size: 14px; font-weight: 800; opacity: 1; }
  .badge-ordered { background: #2e9e3f; }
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
  .imgbox { position: relative; }
  .imgbox.zoom { cursor: zoom-in; }
  .imgbox.zoom:hover .pic { transform: scale(1.04); }
  .pic { transition: transform .15s ease; }
  .approx { position: absolute; left: 4px; bottom: 4px; background: rgba(255,255,255,.9); color: #7b2f9e;
    font-size: 10px; font-weight: 700; border-radius: 6px; padding: 1px 5px; }
  .pinned { position: absolute; right: 4px; top: 4px; background: #3bb273; color: #fff; font-size: 11px;
    font-weight: 800; border-radius: 999px; width: 18px; height: 18px; display: flex; align-items: center; justify-content: center; }
  .overlay { position: fixed; inset: 0; background: rgba(45,20,60,.55); display: flex; align-items: center;
    justify-content: center; z-index: 2; font: 14px/1.35 "Nunito", "Open Sans", system-ui, sans-serif; color: #2d2340; }
  .modal { background: #fff; border: 3px solid #b86fd6; border-radius: 20px; padding: 14px 16px; box-sizing: border-box;
    width: min(720px, calc(100vw - 24px)); max-height: calc(100vh - 24px); overflow: auto;
    box-shadow: 0 16px 50px rgba(40,10,60,.45); }
  .mhead { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
  .mtitle { flex: 1; font-weight: 800; font-size: 20px; color: #7b2f9e; }
  .x { border: 0; background: #f2e8f8; color: #7b2f9e; font-size: 18px; width: 34px; height: 34px; border-radius: 999px; cursor: pointer; }
  .x:hover { background: #e6d3f2; }
  .stage { width: 100%; height: min(52vh, 420px); background: #faf5fd; border-radius: 14px; overflow: hidden;
    display: flex; align-items: center; justify-content: center; }
  .stage.empty::after { content: attr(data-emoji); font-size: 90px; }
  .big { max-width: 100%; max-height: 100%; object-fit: contain; display: block; }
  .mcap { font-size: 11px; color: #6b5a7a; margin: 6px 2px; overflow-wrap: anywhere; }
  .ok { display: block; margin: 4px auto 8px; border: 0; background: #3bb273; color: #fff; font-weight: 800; font-size: 15px;
    padding: 8px 18px; border-radius: 999px; cursor: pointer; box-shadow: inset 0 -3px 0 rgba(0,0,0,.15); }
  .ok[hidden] { display: none; }
  .msub { font-weight: 700; color: #7b2f9e; margin: 6px 0 4px; }
  .search { display: flex; gap: 6px; margin-bottom: 8px; }
  .search input { flex: 1; min-width: 0; border: 2px solid #e1cdee; border-radius: 999px; padding: 6px 12px; font: inherit; }
  .search input:focus { outline: none; border-color: #b86fd6; }
  .go { border: 0; background: #2f8fe0; color: #fff; font-weight: 700; border-radius: 999px; padding: 6px 12px; cursor: pointer; }
  .alts { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: 8px; min-height: 60px; }
  .alts.loading .hint { animation: pulse 1s ease-in-out infinite alternate; }
  .hint { grid-column: 1 / -1; color: #9a8ba8; text-align: center; padding: 14px; }
  .alt { padding: 0; border: 3px solid transparent; border-radius: 12px; overflow: hidden; aspect-ratio: 1 / 1;
    background: #efe4f6; cursor: pointer; }
  .alt img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .alt:hover { border-color: #e1cdee; }
  .alt.on { border-color: #3bb273; }
  .own { margin-top: 10px; border-top: 2px dashed #e1cdee; padding-top: 6px; }
  .glink { display: inline-block; background: #fff; border: 2px solid #2f8fe0; color: #2f8fe0; font-weight: 700;
    border-radius: 999px; padding: 5px 12px; text-decoration: none; margin-bottom: 6px; }
  .glink:hover { background: #eaf4fd; }
  .drop { border: 2px dashed #b86fd6; border-radius: 12px; padding: 12px; text-align: center; color: #6b5a7a; background: #faf5fd; }
  .drop.over, .drop:focus { outline: none; background: #f0e2f8; border-color: #7b2f9e; }
  .warn { background: #fff4d6; border: 2px solid #f2b84b; color: #6b4a00; border-radius: 10px;
    padding: 5px 9px; font-size: 12px; margin: 0 0 8px; }
  .warn[hidden] { display: none; }
  .fb { position: absolute; left: 4px; bottom: 4px; background: #f2b84b; color: #3d2a00;
    font-size: 10px; font-weight: 800; border-radius: 6px; padding: 1px 5px; }
  .hint.warn2 { color: #6b4a00; background: #fff4d6; border-radius: 10px; padding: 8px; }
  .gloss { font-weight: 600; font-size: 11px; color: #6b5a7a; font-style: italic; margin-top: 1px; }
  .mtitle .gloss { font-size: 13px; }
  .gloss[hidden] { display: none; }
  .cloud { position: absolute; left: 4px; top: 4px; background: #2f8fe0; color: #fff; font-size: 10px; font-weight: 800;
    border-radius: 6px; padding: 1px 5px; box-shadow: 0 1px 3px rgba(0,0,0,.2); }
  .pinned.lock { background: #6b5a7a; font-size: 10px; }
  .cbar { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; background: #eaf4fd; border: 2px solid #b9dbf6;
    border-radius: 12px; padding: 6px 10px; margin: 4px 0 6px; font-size: 12px; }
  .cbar[hidden] { display: none; }
  .cinfo { flex: 1 1 200px; color: #1d5f99; font-weight: 700; }
  .cbtn { border: 2px solid #2f8fe0; background: #fff; color: #2f8fe0; font-weight: 700; border-radius: 999px; padding: 3px 10px; cursor: pointer; font-size: 12px; }
  .cbtn:hover { background: #eaf4fd; }
  .cerr { flex-basis: 100%; color: #8a3b00; background: #fff4d6; border-radius: 8px; padding: 4px 8px; }
  .cnote { font-size: 11px; color: #6b5a7a; margin-top: 6px; }
  .ok:disabled { opacity: .5; cursor: not-allowed; }
  .foot { font-size: 10px; color: #9a8ba8; margin-top: 8px; text-align: right; }
  `;
})();
