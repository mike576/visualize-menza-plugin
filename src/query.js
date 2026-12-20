// Okos keresőkifejezés-építő: a magyar ételnevet szóelemekre bontja (pl. „brokkoli·krém·leves”),
// angol keresőkifejezést épít belőle („broccoli cream soup”), és pontozza a talált képeket,
// hogy a „leves” ne egy spárgakrémleves, a „tészta” ne egy tésztagép képe legyen.
// Tisztán helyben fut, semmit nem küld el.
(function (root) {
  /** Ékezetek nélküli, kisbetűs alak az egyeztetéshez (a toldalékos hosszú magánhangzók miatt: rózsá-val → rozsa). */
  const fold = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

  // Teljes kifejezések (előnyt élveznek a szóelemekkel szemben).
  // t = étel típusa (angol), i = fő összetevők, m = jelzők
  const PHRASES = {
    'csurgatott tesztaleves': { t: 'soup', i: ['egg drop', 'einlauf'], en: 'Einlaufsuppe', en2: 'egg drop soup' },
    'csurgatott teszta': { t: 'soup', i: ['egg drop', 'einlauf'], en: 'Einlaufsuppe', en2: 'egg drop soup' },
    'tejfolos martas': { t: 'sauce', i: ['sour cream'], en: 'sour cream sauce' },
    'rantott hus': { t: 'schnitzel', i: ['pork'], en: 'schnitzel' },
    'becsi szelet': { t: 'schnitzel', i: [], en: 'wiener schnitzel' },
    'rakott krumpli': { t: 'casserole', i: ['potato'], en: 'layered potato casserole' },
    'rakott burgonya': { t: 'casserole', i: ['potato'], en: 'layered potato casserole' },
    'rakott kelkaposzta': { t: 'casserole', i: ['savoy cabbage'], en: 'savoy cabbage casserole', en2: 'cabbage casserole' },
    'rakott kel': { t: 'casserole', i: ['savoy cabbage'], en: 'savoy cabbage casserole', en2: 'cabbage casserole' },
    'rakott kaposzta': { t: 'casserole', i: ['cabbage'], en: 'cabbage casserole', en2: 'kolozsvari rakott kaposzta' },
    'rakott teszta': { t: 'casserole', i: ['pasta'], en: 'pasta bake' },
    'rakott karfiol': { t: 'casserole', i: ['cauliflower'], en: 'cauliflower casserole' },
    'rakott brokkoli': { t: 'casserole', i: ['broccoli'], en: 'broccoli casserole' },
    'rakott cukkini': { t: 'casserole', i: ['zucchini'], en: 'zucchini casserole' },
    'toltott kaposzta': { t: 'cabbage roll', i: ['cabbage'], en: 'stuffed cabbage rolls' },
    'toltott paprika': { t: 'stuffed pepper', i: ['pepper'], en: 'stuffed peppers tomato sauce' },
    'turos csusza': { t: 'pasta', i: ['cottage cheese'], en: 'turos csusza pasta cottage cheese' },
    'kakaos csiga': { t: 'pastry', i: ['cocoa'], en: 'cocoa roll pastry' },
    'rizibizi': { t: 'rice', i: ['pea'], en: 'rice with peas' },
    'hasab burgonya': { t: 'fries', i: ['potato'], en: 'french fries' },
    'hasabburgonya': { t: 'fries', i: ['potato'], en: 'french fries' },
    'sult krumpli': { t: 'fries', i: ['potato'], en: 'french fries' },
    'burgonyapure': { t: 'mashed', i: ['potato'], en: 'mashed potatoes' },
    'krumplipure': { t: 'mashed', i: ['potato'], en: 'mashed potatoes' },
    'petrezselymes burgonya': { t: 'potato', i: ['parsley'], en: 'parsley potatoes' },
    'teszta koret': { t: 'pasta', i: [], en: 'cooked pasta' },
    'zoldseges rizs': { t: 'rice', i: ['vegetable'], en: 'vegetable rice' },
    'parolt rizs': { t: 'rice', i: [], en: 'steamed rice' },
    'reszelt sajt': { t: 'cheese', i: [], en: 'grated cheese' },
    'tejberizs': { t: 'rice pudding', i: [], en: 'rice pudding' },
    'tejbegriz': { t: 'semolina pudding', i: [], en: 'semolina pudding' },
    'gyumolcsjoghurt': { t: 'yogurt', i: ['fruit'], en: 'fruit yogurt' },
    'kaposztas teszta': { t: 'pasta', i: ['cabbage'], en: 'cabbage pasta' },
    'makos teszta': { t: 'pasta', i: ['poppy seed'], en: 'poppy seed pasta' },
    'dios teszta': { t: 'pasta', i: ['walnut'], en: 'walnut pasta' },
    'grizes teszta': { t: 'pasta', i: ['semolina'], en: 'semolina pasta' },
  };

  // Szóelemek. role: t = típus (étel fajtája), i = összetevő, m = jelző, x = elhagyandó.
  const LEX = {
    // típusok
    kremleves: ['t', 'cream soup'], leves: ['t', 'soup'], fozelek: ['t', 'vegetable stew'], porkolt: ['t', 'stew'],
    paprikas: ['t', 'paprikash'], tokany: ['t', 'stew'], ragu: ['t', 'ragout'], gulyas: ['t', 'goulash'],
    szelet: ['t', 'cutlet'], fasirt: ['t', 'meatballs'], fasirozott: ['t', 'meatballs'], gombo: ['t', 'dumplings'],
    gomboc: ['t', 'dumplings'], salata: ['t', 'salad'], martas: ['t', 'sauce'], szosz: ['t', 'sauce'],
    teszta: ['t', 'pasta'], spagetti: ['t', 'spaghetti'], makaroni: ['t', 'macaroni'], lasagne: ['t', 'lasagna'],
    pure: ['t', 'mashed'], rizotto: ['t', 'risotto'], palacsinta: ['t', 'pancakes'], puding: ['t', 'pudding'],
    sutemeny: ['t', 'cake'], suti: ['t', 'cake'], lepeny: ['t', 'pie'], pite: ['t', 'pie'], retes: ['t', 'strudel'],
    kenyer: ['t', 'bread'], zsemle: ['t', 'bread roll'], kifli: ['t', 'bread roll'], pogacsa: ['t', 'scones'],
    muffin: ['t', 'muffin'], joghurt: ['t', 'yogurt'], kakao: ['t', 'cocoa drink'], tea: ['t', 'tea'],
    pizza: ['t', 'pizza'], hamburger: ['t', 'hamburger'], gyros: ['t', 'gyros'], virsli: ['t', 'frankfurter'],
    rakottas: ['t', 'casserole'], felfujt: ['t', 'souffle'], lecso: ['t', 'lecso'], halaszle: ['t', 'fish soup'],
    nokedli: ['t', 'spaetzle'], galuska: ['t', 'spaetzle'], tarhonya: ['t', 'egg barley'], csusza: ['t', 'pasta'],
    rizs: ['t', 'rice'], kuszkusz: ['t', 'couscous'], bulgur: ['t', 'bulgur'], sasliko: ['t', 'skewers'],
    nyars: ['t', 'skewers'], rolo: ['t', 'roulade'], tekercs: ['t', 'roll'], krokett: ['t', 'croquettes'],
    savanyusag: ['t', 'pickles'], kompot: ['t', 'compote'], gyumolcs: ['t', 'fruit'], szendvics: ['t', 'sandwich'],
    // összetevők
    csirke: ['i', 'chicken'], csibe: ['i', 'chicken'], pulyka: ['i', 'turkey'], kacsa: ['i', 'duck'],
    sertes: ['i', 'pork'], diszno: ['i', 'pork'], marha: ['i', 'beef'], borju: ['i', 'veal'], hus: ['i', 'meat'],
    hal: ['i', 'fish'], tonhal: ['i', 'tuna'], lazac: ['i', 'salmon'], tojas: ['i', 'egg'], sajt: ['i', 'cheese'],
    turo: ['i', 'cottage cheese'], tejfol: ['i', 'sour cream'], tejszin: ['i', 'cream'], brokkoli: ['i', 'broccoli'],
    karfiol: ['i', 'cauliflower'], zoldborso: ['i', 'pea'], borso: ['i', 'pea'], zoldbab: ['i', 'green bean'],
    bab: ['i', 'bean'], lencse: ['i', 'lentil'], krumpli: ['i', 'potato'], burgonya: ['i', 'potato'],
    paradicsom: ['i', 'tomato'], gomba: ['i', 'mushroom'], por: ['i', 'leek'], hagyma: ['i', 'onion'],
    fokhagyma: ['i', 'garlic'], sargarepa: ['i', 'carrot'], repa: ['i', 'carrot'], zoldseg: ['i', 'vegetable'],
    kelkaposzta: ['i', 'savoy cabbage'], kaposzta: ['i', 'cabbage'], spenot: ['i', 'spinach'], sosk: ['i', 'sorrel'],
    tok: ['i', 'squash'], cukkini: ['i', 'zucchini'], kukorica: ['i', 'corn'], paprika: ['i', 'pepper'],
    alma: ['i', 'apple'], meggy: ['i', 'sour cherry'], cseresznye: ['i', 'cherry'], barack: ['i', 'apricot'],
    szilva: ['i', 'plum'], eper: ['i', 'strawberry'], malna: ['i', 'raspberry'], banan: ['i', 'banana'],
    narancs: ['i', 'orange'], citrom: ['i', 'lemon'], csoki: ['i', 'chocolate'], csokolade: ['i', 'chocolate'],
    vanilia: ['i', 'vanilla'], dio: ['i', 'walnut'], mak: ['i', 'poppy seed'], mogyoro: ['i', 'hazelnut'],
    sonka: ['i', 'ham'], kolbasz: ['i', 'sausage'], szalonna: ['i', 'bacon'], maj: ['i', 'liver'],
    csipetke: ['i', 'pinched noodles'], betu: ['i', 'alphabet pasta'], cernametelt: ['i', 'vermicelli'],
    daragaluska: ['i', 'semolina dumplings'], griz: ['i', 'semolina'], rozsa: ['m', 'florets'], mell: ['m', 'breast'],
    comb: ['m', 'leg'], szarny: ['m', 'wings'], file: ['m', 'fillet'], tukortojas: ['i', 'fried egg'], tojasos: ['i', 'egg'], zeller: ['i', 'celery'], uborka: ['i', 'cucumber'],
    salata_level: ['i', 'lettuce'], retek: ['i', 'radish'], cekla: ['i', 'beetroot'], kel: ['i', 'savoy cabbage'],
    // jelzők
    krem: ['m', 'cream'], rantott: ['m', 'breaded'], sult: ['m', 'roasted'], fott: ['m', 'boiled'],
    parolt: ['m', 'steamed'], roston: ['m', 'grilled'], grill: ['m', 'grilled'], reszelt: ['m', 'grated'],
    toltott: ['m', 'stuffed'], rakott: ['m', 'layered'], mazas: ['m', 'glazed'], csurgatott: ['m', 'egg drop'],
    natur: ['m', 'plain'], panirozott: ['m', 'breaded'], tejfolos: ['i', 'sour cream'],
    // elhagyandó
    koret: ['x'], hazi: ['x'], modra: ['x'], friss: ['x'], kiegeszito: ['x'], szezonalis: ['x'], es: ['x'], vagy: ['x'],
  };
  const STEMS = Object.keys(LEX).sort((a, b) => b.length - a.length);
  // Toldalékok, amelyek egy szóelem után maradhatnak (pórés, sajtos, bulgurral, rózsával, csirkéből …)
  const SUFFIX_RE = /^(s|os|es|as|os|us|val|vel|ral|rel|zal|zel|lal|lel|nal|nel|sal|sel|ttal|tal|tel|bol|bel|ban|ben|on|en|an|i|ja|je|a|e|ok|ek|ak|k|t|ot|et|at|re|ra|hoz|hez|nak|nek|ke|ka|s)?$/;
  const COMITATIVE_RE = /(val|vel|ral|rel|zal|zel|lal|lel|nal|nel|sal|sel|tal|tel|jal|jel|bal|bel|gal|gel|dal|del|kal|kel|mal|mel|pal|pel|ccal|ttal)$/;

  /** Egy szó felbontása szóelemekre (mohó, leghosszabb egyezés). Visszaad: [{stem, role, en}] vagy null. */
  function segment(word) {
    const out = [];
    let rest = word;
    for (let guard = 0; rest && guard < 6; guard++) {
      const stem = STEMS.find((s) => rest.startsWith(s));
      if (!stem) {
        if (SUFFIX_RE.test(rest)) return out.length ? out : null;
        return out.length && rest.length <= 4 ? out : null;
      }
      const [role, en] = LEX[stem];
      out.push({ stem, role, en });
      rest = rest.slice(stem.length);
      if (rest && SUFFIX_RE.test(rest)) break;
    }
    return out.length ? out : null;
  }

  /**
   * Ételnév elemzése. Visszaad:
   *  { type, ingredients[], mods[], sides[], unknown[], queries[], terms{type[], ing[], mod[]} }
   */
  function analyze(name, translated) {
    const f = fold(name);
    let phrase = null;
    for (const p of Object.keys(PHRASES).sort((a, b) => b.length - a.length)) {
      if (f === p || f.startsWith(p + ' ') || f.includes(p)) { phrase = p; break; }
    }
    // a kifejezés szavait már a PHRASES leírja, ezeket nem bontjuk újra
    const words = (phrase ? f.replace(phrase, ' ') : f).split(' ').filter(Boolean);
    const main = [], sides = [], unknown = [];
    let inSide = false;
    for (const w of words) {
      // „…val/vel” (bulgurral, brokkolirózsával) → kísérő, nem a fő étel
      const isSide = COMITATIVE_RE.test(w) && w.length > 5;
      if (isSide) inSide = true;
      const seg = segment(w);
      if (!seg) {
        // tájjelző melléknév (temesvári, szegedi, bakonyi) – nem befolyásolja a képet
        if (!/i$/.test(w) || w.length < 5) unknown.push(w);
        continue;
      }
      (inSide ? sides : main).push(...seg);
    }
    let type = null, typeHu = null;
    const ingredients = [], mods = [], ingHu = [];
    // az utolsó típus a fő (csiberagú leves → leves; a ragu jelzővé válik)
    for (let k = main.length - 1; k >= 0; k--) if (main[k].role === 't') { type = main[k].en; typeHu = main[k].stem; break; }
    for (const s of main) {
      if (s.role === 'i' && !ingredients.includes(s.en)) { ingredients.push(s.en); ingHu.push(s.stem); }
      else if (s.role === 'm' && !mods.includes(s.en)) mods.push(s.en);
      else if (s.role === 't' && s.en !== type && !mods.includes(s.en)) mods.push(s.en);
    }
    const sideEn = sides.filter((s) => s.role !== 'x' && s.role !== 'm').map((s) => s.en);
    let ph = phrase && PHRASES[phrase];
    if (ph) {
      type = ph.t;
      const lastSeg = segment(phrase.split(' ').pop());
      const tSeg = lastSeg && lastSeg.filter((x) => x.role === 't').pop();
      typeHu = tSeg ? tSeg.stem : null;
      for (const i of ph.i) if (!ingredients.includes(i)) ingredients.unshift(i);
    }
    if (!type && mods.includes('breaded')) type = 'schnitzel';
    // „rakott X” = egytálétel, nem maga a nyers X (rakott kelkáposzta ≠ kelkáposzta a földön)
    if (!type && mods.includes('layered')) { type = 'casserole'; typeHu = 'rakott'; }
    if (!type && mods.includes('stuffed') && ingredients.length) { type = 'stuffed ' + ingredients[ingredients.length - 1]; }
    if (!type && ingredients.length) {
      // pl. „Reszelt sajt”, „Alma” – maga az összetevő a téma
      type = ingredients.pop();
    }

    const queries = [];
    const push = (q) => { q = (q || '').replace(/\s+/g, ' ').trim(); if (q && !queries.includes(q)) queries.push(q); };
    const crem = mods.includes('cream') && type === 'soup' ? 'cream soup' : type;
    const mods2 = mods.filter((m) => !(m === 'cream' && crem === 'cream soup'));
    if (ph) { push(ph.en); push(ph.en2); push(String(name).toLowerCase()); }
    // magyar fő-név (kísérő nélkül), pl. „csirketokány” – a Commons magyar képaláírásait is megtalálja
    const huMain = String(name).split(/\s+/).filter((w) => !(COMITATIVE_RE.test(fold(w)) && w.length > 5))
      .filter((w) => !/i$/.test(fold(w)) || w.length < 5).join(' ').toLowerCase();
    if (!ph && main.length >= 2 && huMain && !unknown.length) push(huMain);
    if (type === 'vegetable stew' && ingredients.length) {
      const ing = ingredients[ingredients.length - 1];
      push(/lentil|bean|pea/.test(ing) ? ing + ' stew' : 'creamed ' + ing);
    }
    push([...mods2, ...ingredients, crem].join(' '));
    if (ingredients.length) push([ingredients[ingredients.length - 1], crem].join(' '));
    if (ingredients.length) push([ingredients[ingredients.length - 1], type].join(' '));
    if (translated && unknown.length) queries.splice(0, 0, translated); // ismeretlen szó → a fordítás többet tud
    else if (translated) push(translated);
    if (sideEn.length && ingredients.length) push([ingredients[ingredients.length - 1], type, sideEn[0]].join(' '));
    if (type) push(type === 'soup' ? 'bowl of soup' : type);

    return {
      name, folded: f, mainFolded: fold(huMain).replace(/ /g, ''), type, typeHu, ingredients, ingHu, mods: mods2, sides: sideEn, unknown, queries,
      complete: !unknown.length && !!type,
    };
  }

  // ---------- találatok pontozása ----------
  const TYPE_SYNONYMS = {
    soup: ['soup', 'soups', 'suppe', 'broth', 'leves', 'consomme', 'bouillon', 'pho', 'ramen'],
    'cream soup': ['soup', 'soups', 'suppe', 'veloute', 'potage', 'leves'],
    'vegetable stew': ['fozelek', 'stew', 'creamed', 'puree', 'potage'],
    stew: ['stew', 'stews', 'goulash', 'ragout', 'ragu', 'paprikash', 'porkolt', 'tokany', 'casserole', 'fricassee', 'curry'],
    ragout: ['ragout', 'ragu', 'stew', 'fricassee', 'goulash', 'paprikash', 'casserole'],
    paprikash: ['paprikash', 'paprikas', 'paprika', 'stew', 'goulash'],
    goulash: ['goulash', 'gulyas', 'stew'],
    pasta: ['pasta', 'noodles', 'noodle', 'spaghetti', 'macaroni', 'penne', 'fusilli', 'tagliatelle', 'teszta', 'farfalle'],
    sauce: ['sauce', 'gravy', 'dip', 'dressing', 'martas'],
    salad: ['salad', 'salata', 'coleslaw'],
    cutlet: ['cutlet', 'schnitzel', 'steak', 'chop'],
    chicken: ['chicken', 'poultry'],
    fruit: ['fruit', 'fruits', 'apple', 'banana', 'orange', 'pear', 'tangerine'],
    schnitzel: ['schnitzel', 'cutlet', 'breaded'],
    meatballs: ['meatball', 'meatballs', 'patty', 'patties', 'fasirt', 'kofta', 'rissole'],
    rice: ['rice', 'pilaf', 'risotto', 'rizs'],
    cheese: ['cheese', 'sajt'],
    mashed: ['mashed', 'puree', 'mash'],
    pancakes: ['pancake', 'pancakes', 'crepe', 'crepes', 'palacsinta'],
    cake: ['cake', 'cakes', 'pastry', 'dessert', 'sponge', 'slice'],
    casserole: ['casserole', 'casseroles', 'bake', 'baked', 'gratin', 'gratinated', 'layered', 'rakott', 'auflauf', 'lasagna', 'moussaka'],
  };
  const BAD = /\b(ingredients|visuals|infographic|icon|clipart|vector|cartoon|emoji|beer|wine|alcohol|cocktail|vodka|whisky|liquor|cigarette|smoking|herstellung|maschine|epulet|nude|naked|sexy|blood|bloody|dead|slaughter|slaughtered|carcass|butcher|hunting|hunter|kill|killed|exterior|pdf|djvu|book|books|manual|cookbook|cookery|receipts|logo|map|diagram|label|sign|signboard|menu|advert|advertisement|poster|plant|plants|field|garden|flower|flowers|seed|seeds|tree|farm|farming|harvest|market|machine|maker|factory|package|packaging|packet|shop|store|supermarket|uncooked|dried|dry|illustration|drawing|painting|stamp|coin|sculpture|statue|toy|museum|nutrition|portrait|wedding|protest|truck|restaurant exterior|building|kitchen appliance|recipe card|screenshot|chart|graph|stall|vendor|crowd|people|man|woman|girl|boy|child|children|chef|asteroid|galaxy|nebula|comet|telescope|observatory|minor planet|star field|stars|landscape|village|church|castle|house|street|pflanze|pflanzen|pflanzung|feld|sorte|sorten|anbau|acker|beet|sowing|cultivar|variety|varieties|leaves|leaf|frost|soil|herbarium|botanical)s?\b/;
  // a nyers alapanyag (pl. kel a földön) csak akkor jó, ha maga az étel is nyers (alma, saláta)
  const COOKED = /\b(dish|dishes|meal|meals|lunch|dinner|served|plate|plates|bowl|cooked|baked|bake|casserole|stew|soup|fried|roasted|boiled|steamed|homemade|cuisine|recipe|food|gericht|essen|teller|auflauf|eintopf|gemuse|beilage|portion)\b/;
  const RAW_OK = new Set(['fruit', 'apple', 'banana', 'orange', 'salad', 'cheese', 'grated cheese', 'yogurt', 'bread', 'bread roll', 'pickles', 'cucumber', 'tomato', 'pear', 'grapes']);
  const ALL_EN = [...new Set(Object.values(LEX).filter((v) => v[0] === 'i').map((v) => v[1]))]
    .concat(['asparagus', 'pumpkin', 'beetroot', 'shrimp', 'prawn', 'clam', 'seafood', 'crab', 'lobster', 'octopus', 'squid', 'mussel', 'oyster', 'kimchi', 'tofu', 'pizza', 'sushi', 'burger', 'salami', 'miso', 'curry', 'ginger', 'coconut', 'avocado', 'chili']);

  // szóhatáron, vagy (≥5 betűnél) összetett szó részeként is (einlaufsuppe, hühnersuppe)
  const has = (text, term) => new RegExp('\\b' + term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(s|es)?\\b').test(text)
    || (term.length >= 5 && text.replace(/ /g, '').includes(term.replace(/ /g, '')));

  /** Pontszám egy jelölt kép szövegére (cím + kategóriák/címkék, angolul vagy magyarul). */
  function score(text, a) {
    const t = fold(text);
    let s = 0, typeHit = !a.type, ingHit = 0;
    if (a.type) {
      const syn = TYPE_SYNONYMS[a.type] || [a.type];
      if (syn.some((w) => has(t, fold(w))) || (a.typeHu && t.includes(a.typeHu))) { s += 5; typeHit = true; }
      else s -= 3;
    }
    a.ingredients.forEach((ing, k) => {
      const hu = a.ingHu[k];
      if (has(t, fold(ing)) || (hu && t.includes(hu)) || (ing === 'chicken' && /\bpoultry\b/.test(t))) { s += 3; ingHit++; }
    });
    for (const m of a.mods) if (has(t, fold(m))) s += 1;
    for (const sd of a.sides) if (has(t, fold(sd))) s += 1;
    // olyan összetevő, ami nincs az ételben (pl. „asparagus” a brokkolikrémlevesnél)
    const mine = new Set([...a.ingredients, ...a.sides, a.type].filter(Boolean).map(fold));
    let conflict = 0;
    for (const other of ALL_EN) {
      const o = fold(other);
      if (mine.has(o) || [...mine].some((x) => x.includes(o) || o.includes(x))) continue;
      if (has(t, o)) conflict += 2;
    }
    s -= Math.min(conflict, 4);
    if (BAD.test(t)) s -= 8;
    if (a.type && !RAW_OK.has(a.type) && !COOKED.test(t)) s -= 2;
    // tálalt étel előny; nyers „választék” (sokféle tésztaforma egy képen) hátrány
    if (/\b(dish|dishes|meal|meals|lunch|dinner|served|plate|bowl|homemade|cuisine)\b/.test(t)) s += 1;
    if (a.type === 'pasta' && /\b(cooked|plate|dish|served|bowl|with)\b/.test(t)) s += 1;
    const shapes = (t.match(/\b(tortellini|tagliatelle|spaghetti|fusilli|pappardelle|penne|farfalle|rigatoni|macaroni|linguine|conchiglie|orecchiette)\b/g) || []);
    if (new Set(shapes).size >= 3) s -= 6;
    const needIng = a.ingredients.length ? 1 : 0;
    const bad = BAD.test(t);
    const good = typeHit && ingHit >= needIng && !bad && s >= 5;
    return { score: s, good, bad };
  }

  /** Angol megfelelő a felülethez (angol módban az ételnév alatt): az első tiszta angol keresőkifejezés. */
  function gloss(name) {
    const f = fold(name);
    const q = analyze(name).queries.find((x) => /^[a-z ]+$/.test(x) && fold(x) !== f && !/^(bowl of|cooked) /.test(x))
      || analyze(name).queries.map((x) => x.replace(/^(bowl of|cooked) /, '')).find((x) => /^[a-z ]+$/.test(x) && fold(x) !== f);
    return q ? q.charAt(0).toUpperCase() + q.slice(1) : '';
  }

  const api = { fold, analyze, score, segment, gloss, TYPE_SYNONYMS };
  root.MenzaQuery = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
