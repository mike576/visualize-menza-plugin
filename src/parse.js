// Tiszta szövegfeldolgozó függvények – a content script és a tesztek is használják.
// Csak a menü szövegét dolgozza fel; az oldalon látható személyes adatot (pl. név) nem olvassa.
(function (root) {
  const MEAL_LABELS = ['Reggeli', 'Tízórai', 'Ebéd', 'Uzsonna', 'Vacsora'];
  const MEAL_RE = new RegExp('(' + MEAL_LABELS.join('|') + ')\\s*:', 'g');
  const STOP_RE = /(Összetevők|Allergének|Tápérték)/i;

  /** Elválasztja a vesszővel tagolt ételeket, a [..] és (..) zárójeleken belüli vesszőket figyelmen kívül hagyva. */
  function splitItems(s) {
    const out = [];
    let depth = 0, cur = '';
    for (const ch of s) {
      if (ch === '[' || ch === '(') depth++;
      if (ch === ']' || ch === ')') depth = Math.max(0, depth - 1);
      if (ch === ',' && depth === 0) { out.push(cur); cur = ''; continue; }
      cur += ch;
    }
    out.push(cur);
    return out;
  }

  /** Allergénkódok ([1,3], (12)) és felesleges szóközök eltávolítása. */
  function cleanName(s) {
    return s
      .replace(/[\[(]\s*[\d\s,;.]*[\])]/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, '')
      .trim();
  }

  /** "Ebéd: A [1], B (6)\nÖsszetevők..." → [{meal:'Ebéd', items:['A','B']}] */
  function parseMenuText(text) {
    if (!text) return [];
    let body = String(text).replace(/\u00a0/g, ' ');
    const stop = body.search(STOP_RE);
    if (stop >= 0) body = body.slice(0, stop);
    const marks = [];
    let m;
    MEAL_RE.lastIndex = 0;
    while ((m = MEAL_RE.exec(body))) marks.push({ meal: m[1], start: m.index, after: MEAL_RE.lastIndex });
    const result = [];
    marks.forEach((mk, i) => {
      const end = i + 1 < marks.length ? marks[i + 1].start : body.length;
      const items = splitItems(body.slice(mk.after, end).replace(/\s*\n\s*/g, ' '))
        .map(cleanName)
        .filter((x) => x.length > 1);
      if (items.length) result.push({ meal: mk.meal, items });
    });
    return result;
  }

  function looksLikeMenu(text) {
    if (!text) return false;
    MEAL_RE.lastIndex = 0;
    return MEAL_RE.test(text);
  }

  /** Normalizált kulcs a gyorsítótárhoz és a szótárhoz. */
  function normalize(s) {
    return cleanName(String(s)).toLowerCase().replace(/[„"'’]/g, '').replace(/\s+/g, ' ').trim();
  }

  const api = { parseMenuText, looksLikeMenu, cleanName, splitItems, normalize, MEAL_LABELS };
  root.MenzaParse = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
