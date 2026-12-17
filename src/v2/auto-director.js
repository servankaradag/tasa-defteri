import fetch from 'node-fetch';

export const ALLOWED_TEMPLATES = new Set([
  'broll_placeholder',
  'rolling_counter',
  'timeline_strip',
  'brand_vs',
  'bar_chart',
  'headline_card',
  'stat_grid',
  'progress_meter',
  'versus_split',
  'checklist_card',
  'line_chart',
  'callout_zoom',
  'process_flow',
  'spectrum_gauge',
]);

const ALLOWED_ICONS = new Set(['none', 'car', 'money', 'warning', 'target']);
const ALLOWED_END_VARIANTS = new Set(['goal', 'danger', 'neutral']);
const ALLOWED_THEMES = new Set(['dark_slate', 'newsprint']);
const CAMERA_MOVES = ['zoom_in', 'zoom_out', 'pan_left', 'pan_right'];
const ALLOWED_CAMERA_MOVES = new Set(CAMERA_MOVES);
const ALLOWED_ACCENT_STYLES = new Set(['hand_circle', 'highlighter', 'underline', 'bracket']);
const ALLOWED_LAYOUTS = new Set(['centered', 'split_left', 'split_right']);
const ALLOWED_MASCOT_POSES = new Set(['none', 'skeptical', 'working', 'curious', 'panic', 'fleeced']);
const ALLOWED_MASCOT_ANCHORS = new Set(['bottom-right', 'bottom-left']);

/**
 * Infers a dry, editorial sheep mascot reaction (pose + short 2-4 word EN/TR margin note)
 * strictly from scene context & template.
 */
function inferMascotReaction(scene, lang = 'en') {
  const isTr = lang === 'tr';
  const text = String(scene?.scriptExcerpt || '').trim();
  const lower = text.toLocaleLowerCase('tr-TR');
  const tpl = scene?.template || '';
  const props = scene?.props || {};

  // 1) Error / crash / crisis / danger / fire -> panic
  if (
    isDangerTone(text) ||
    /\b(panic|broken|bug|error|exploded|fail|failed|hata|patla|yandı|panik)\b/i.test(lower)
  ) {
    return {
      pose: 'panic',
      anchor: 'bottom-right',
      scale: 0.32,
      note: isTr ? 'Bu hiç iyi değil.' : 'Not great.',
      enterDelaySec: 0.25,
    };
  }

  // 2) Budget $0 / zero dollars / broke / loss / fleeced -> fleeced
  if (
    /\b(zero dollars|at zero|still at zero|\$0|broke|loss|lost|no money|sıfır dolar|beş parasız|zarar|kaybet)\b/i.test(lower) ||
    (tpl === 'rolling_counter' && Number(props.toValue ?? props.endValue) === 0) ||
    (tpl === 'progress_meter' && Number(props.current) === 0)
  ) {
    return {
      pose: 'fleeced',
      anchor: 'bottom-right',
      scale: 0.32,
      note: isTr ? 'Hâlâ sıfırdayız.' : 'Still at $0.',
      enterDelaySec: 0.25,
    };
  }

  // 3) Testing / building / AI / engine / tools / process -> working
  if (
    /\b(test|build|built|ai |web project|engine|code|coding|tool|scratch|kur|deney|kod|araç)\b/i.test(lower) ||
    tpl === 'process_flow' ||
    tpl === 'timeline_strip'
  ) {
    return {
      pose: 'working',
      anchor: 'bottom-right',
      scale: 0.32,
      note: isTr ? 'Canlı testteyiz.' : 'Testing live.',
      enterDelaySec: 0.25,
    };
  }

  // 4) Evidence / weird stat / rule / quote spotlight -> curious (bottom-left points cleanly at content!)
  if (
    tpl === 'callout_zoom' ||
    tpl === 'stat_grid' ||
    /\b(rule|proof|report|only one|wait|weird|strange|garip|tuhaf|kural|belge)\b/i.test(lower)
  ) {
    return {
      pose: 'curious',
      anchor: 'bottom-left',
      scale: 0.32,
      note: isTr ? 'Bir dakika?' : 'Wait. What?',
      enterDelaySec: 0.25,
    };
  }

  // 5) Suspicious claim / contrast / skepticism -> skeptical
  return {
    pose: 'skeptical',
    anchor: 'bottom-right',
    scale: 0.32,
    note: isTr ? 'Emin misin?' : 'Really?',
    enterDelaySec: 0.25,
  };
}

function sanitizeMascotProp(rawMascot) {
  if (!rawMascot || typeof rawMascot !== 'object') return undefined;
  const pose = String(rawMascot.pose || 'none').trim().toLowerCase();
  if (!ALLOWED_MASCOT_POSES.has(pose) || pose === 'none') return undefined;
  const anchor = ALLOWED_MASCOT_ANCHORS.has(String(rawMascot.anchor || '').toLowerCase())
    ? String(rawMascot.anchor).toLowerCase()
    : pose === 'curious'
      ? 'bottom-left'
      : 'bottom-right';
  const rawScale = Number(rawMascot.scale);
  const scale = Number.isFinite(rawScale) ? Math.max(0.2, Math.min(0.42, rawScale)) : 0.32;
  const rawDelay = Number(rawMascot.enterDelaySec);
  const enterDelaySec = Number.isFinite(rawDelay) ? Math.max(0, Math.min(2, rawDelay)) : 0.25;
  const note = shortenLabel(rawMascot.note || '', 5, 36);
  return { pose, anchor, scale, note, enterDelaySec };
}

export const KNOWN_BRAND_CATALOG = [
  { key: 'bmw', display: 'BMW' },
  { key: 'toyota', display: 'TOYOTA' },
  { key: 'ford', display: 'FORD' },
  { key: 'nvidia', display: 'NVIDIA' },
  { key: 'mercedes', display: 'MERCEDES' },
  { key: 'audi', display: 'AUDI' },
  { key: 'volkswagen', display: 'VW' },
  { key: 'tesla', display: 'TESLA' },
  { key: 'porsche', display: 'PORSCHE' },
  { key: 'honda', display: 'HONDA' },
  { key: 'hyundai', display: 'HYUNDAI' },
  { key: 'kia', display: 'KIA' },
  { key: 'volvo', display: 'VOLVO' },
  { key: 'fiat', display: 'FIAT' },
  { key: 'renault', display: 'RENAULT' },
  { key: 'peugeot', display: 'PEUGEOT' },
  { key: 'byd', display: 'BYD' },
  { key: 'nissan', display: 'NISSAN' },
  { key: 'chery', display: 'CHERY' },
  { key: 'togg', display: 'TOGG' },
  { key: 'apple', display: 'APPLE' },
  { key: 'amd', display: 'AMD' },
  { key: 'intel', display: 'INTEL' },
  { key: 'samsung', display: 'SAMSUNG' },
  { key: 'google', display: 'GOOGLE' },
  { key: 'openai', display: 'OPENAI' },
  { key: 'youtube', display: 'YOUTUBE' },
  { key: 'tiktok', display: 'TIKTOK' },
  { key: 'instagram', display: 'INSTAGRAM' },
  { key: 'meta', display: 'META' },
  { key: 'amazon', display: 'AMAZON' },
  { key: 'microsoft', display: 'MICROSOFT' },
  { key: 'netflix', display: 'NETFLIX' },
  { key: 'ferrari', display: 'FERRARI' },
  { key: 'mazda', display: 'MAZDA' },
  { key: 'subaru', display: 'SUBARU' },
  { key: 'lexus', display: 'LEXUS' },
];

const EN_WORD_NUMS = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  fifteen: 15,
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  hundred: 100,
};

function getCurrentYearStr() {
  return String(new Date().getFullYear());
}

function formatShortNumber(num, prefix = '', suffix = '') {
  const abs = Math.abs(num);
  let body;
  if (abs >= 1_000_000_000) body = `${Number((num / 1_000_000_000).toFixed(1))}B`;
  else if (abs >= 1_000_000) body = `${Number((num / 1_000_000).toFixed(1))}M`;
  else if (abs >= 10_000) body = `${Number((num / 1_000).toFixed(1)).toString().replace(/\.0$/, '')}K`;
  else body = num.toLocaleString('en-US');
  return `${prefix}${body}${suffix}`;
}

function shortenLabel(text, maxWords = 4, maxChars = 34) {
  const clean = String(text || '')
    .replace(/["""''.,!?;:]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return '';
  const words = clean.split(' ').slice(0, maxWords);
  let joined = words.join(' ');
  if (joined.length > maxChars) {
    joined = joined.slice(0, maxChars).trim();
  }
  return joined;
}

function isAutomotiveContext(fullScript) {
  const lower = String(fullScript || '').toLocaleLowerCase('tr-TR');
  const autoRx =
    /(?:^|[^a-zA-ZçğıöşüÇĞİÖŞÜ])(bmw|toyota|ford|mercedes|audi|tesla|porsche|honda|otomotiv|otomobil|araba|arabalar|araç|araçlar|garaj|cars?|vehicles?|automotive|recalls?|garage|sedan|suv)(?=$|[^a-zA-ZçğıöşüÇĞİÖŞÜ])/i;
  return autoRx.test(lower);
}

function isDangerTone(text) {
  const lower = String(text || '').toLocaleLowerCase('tr-TR');
  const dangerWords = [
    'crisis',
    'recall',
    'fire',
    'crash',
    'warning',
    'danger',
    'scandal',
    'lawsuit',
    'bankrupt',
    'collapse',
    'kriz',
    'yangın',
    'tehlike',
    'uyarı',
    'geri çağır',
    'çöküş',
    'skandal',
    'felaket',
    'yasak',
  ];
  return dangerWords.some((w) => lower.includes(w));
}

function isGoalTone(text) {
  const lower = String(text || '').toLocaleLowerCase('tr-TR');
  const goalWords = [
    'goal',
    'target',
    'fund',
    'challenge',
    'build',
    'grow',
    'growth',
    'launch',
    'roadmap',
    'milestone',
    'wedding',
    'experiment',
    'hedef',
    'büyüme',
    'meydan okuma',
    'plan',
    'başarı',
    'kazan',
  ];
  return goalWords.some((w) => lower.includes(w));
}

/**
 * Prevents hallucinated years like "2024" in badges/kickers unless explicitly mentioned in script.
 */
function sanitizeContextualDate(rawDate, excerpt = '', fullScript = '') {
  const val = String(rawDate || '').trim();
  const scriptYears = new Set(extractYearsFromSentence(fullScript || excerpt).map(String));
  if (/^(19|20)\d{2}$/.test(val)) {
    if (scriptYears.has(val)) return val;
    // Never output stale hallucinated year (e.g. "2024") — return contextual kicker instead
    return pickContextualKicker(excerpt);
  }
  if (!val) return pickContextualKicker(excerpt);
  return val;
}

function pickContextualKicker(excerpt = '') {
  const l = String(excerpt || '').toLocaleLowerCase('tr-TR');
  if (l.includes('episode') || l.includes('bölüm')) return 'EPISODE 01';
  if (l.includes('day 1') || l.includes('gün 1')) return 'DAY 01';
  if (l.includes('rule') || l.includes('kural')) return 'THE RULE';
  if (l.includes('goal') || l.includes('fund') || l.includes('marry') || l.includes('hedef')) return 'THE GOAL';
  if (l.includes('plan') || l.includes('30 days') || l.includes('next ')) return 'THE PLAN';
  if (l.includes('zero') || l.includes('right now') || l.includes('reality') || l.includes('gerçek')) return 'REALITY';
  return 'DAY 01';
}

function extractMetricsFromSentence(sentence) {
  const s = String(sentence || '');
  const found = [];

  // 1) Currency digits: "$10,000", "$500", "€2,000", "$10K", "$1.5M", "$0"
  const currDigitRx = /([€£$])\s*(\d+(?:[.,]\d{3})*(?:[.,]\d+)?)\s*(k|m|b|milyar|billion|milyon|million|bin|thousand)?\b/gi;
  let m;
  while ((m = currDigitRx.exec(s)) !== null) {
    const prefix = m[1];
    const unit = (m[3] || '').toLowerCase();
    const rawNum = unit
      ? Number(m[2].replace(',', '.'))
      : Number(m[2].replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.'));
    if (!Number.isFinite(rawNum)) continue;
    let mult = 1;
    if (unit === 'b' || unit === 'milyar' || unit === 'billion') mult = 1_000_000_000;
    else if (unit === 'm' || unit === 'milyon' || unit === 'million') mult = 1_000_000;
    else if (unit === 'k' || unit === 'bin' || unit === 'thousand') mult = 1_000;
    const toValue = Math.round(rawNum * mult);
    found.push({
      toValue,
      prefix,
      suffix: '',
      decimals: 0,
      unitType: 'currency',
      shortLabel: formatShortNumber(toValue, prefix),
      badge: prefix === '$' ? 'USD' : '',
      raw: m[0],
      kind: 'currency',
    });
  }

  // 1b) Explicit zero-currency phrases ("zero dollars", "still at zero", "sıfır dolar")
  if (/\b(zero\s+(?:dollars?|bucks?|revenue|income|made)|still\s+at\s+zero|sıfır\s+(?:dolar|tl|lira|gelir))\b/i.test(s)) {
    if (!found.some((f) => f.toValue === 0 && f.unitType === 'currency')) {
      found.push({
        toValue: 0,
        prefix: '$',
        suffix: '',
        decimals: 0,
        unitType: 'currency',
        shortLabel: '$0',
        badge: 'CURRENT FUND',
        raw: 'zero dollars',
        kind: 'currency',
      });
    }
  }

  // 2) English spelled-out scaled numbers: "ten thousand dollars", "five million users"
  const enWordScaledRx =
    /\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)\s+(thousand|million|billion)(?:\s+(dollars?|euros?|bucks?|followers?|subscribers?|users?|views?|vehicles?|cars?))?\b/gi;
  while ((m = enWordScaledRx.exec(s)) !== null) {
    const base = EN_WORD_NUMS[m[1].toLowerCase()];
    const unit = m[2].toLowerCase();
    const noun = (m[3] || '').toLowerCase();
    if (!Number.isFinite(base)) continue;
    const mult = unit === 'billion' ? 1_000_000_000 : unit === 'million' ? 1_000_000 : 1_000;
    const toValue = Math.round(base * mult);
    const isDollar = noun.startsWith('dollar') || noun.startsWith('buck');
    const isEuro = noun.startsWith('euro');
    const prefix = isDollar ? '$' : isEuro ? '€' : '';
    const badge = isDollar
      ? s.toLowerCase().includes('fund')
        ? 'TARGET FUND'
        : 'TARGET GOAL'
      : noun
        ? noun.replace(/s$/, '').toUpperCase() + 'S'
        : '';
    if (!found.some((f) => f.toValue === toValue)) {
      found.push({
        toValue,
        prefix,
        suffix: '',
        decimals: 0,
        unitType: isDollar || isEuro ? 'currency' : noun || 'count',
        shortLabel: formatShortNumber(toValue, prefix),
        badge,
        raw: m[0],
        kind: isDollar || isEuro ? 'currency' : 'scaled',
      });
    }
  }

  // 3) Digit scaled numbers (TR + EN): "32 milyon", "1.5 milyar", "500 bin", "10k"
  const scaledRx =
    /(\d+(?:[.,]\d+)?)\s*(milyar|billion|milyon|million|bin|thousand|k|m|b)(?=$|[^a-zA-ZçğıöşüÇĞİÖŞÜ])/gi;
  while ((m = scaledRx.exec(s)) !== null) {
    const base = Number(m[1].replace(',', '.'));
    const unit = m[2].toLowerCase();
    if (!Number.isFinite(base) || base <= 0) continue;
    let toValue;
    if (unit === 'milyar' || unit === 'billion' || unit === 'b') toValue = Math.round(base * 1_000_000_000);
    else if (unit === 'milyon' || unit === 'million' || unit === 'm') toValue = Math.round(base * 1_000_000);
    else toValue = Math.round(base * 1_000);
    const isDollar = /dollar|dolar|usd/i.test(s);
    const prefix = isDollar ? '$' : '';
    if (!found.some((f) => f.toValue === toValue)) {
      found.push({
        toValue,
        prefix,
        suffix: '',
        decimals: 0,
        unitType: isDollar ? 'currency' : 'count',
        shortLabel: formatShortNumber(toValue, prefix),
        badge: '',
        raw: m[0],
        kind: 'scaled',
      });
    }
  }

  // 4) Percentages: "%85" or "85%"
  const pctRx = /%\s*(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*%/g;
  while ((m = pctRx.exec(s)) !== null) {
    const val = Number((m[1] || m[2]).replace(',', '.'));
    if (Number.isFinite(val) && val > 0) {
      const isInt = Number.isInteger(val);
      found.push({
        toValue: isInt ? val : Number(val.toFixed(1)),
        prefix: '',
        suffix: '%',
        decimals: isInt ? 0 : 1,
        unitType: 'percent',
        shortLabel: `${val}%`,
        badge: '',
        raw: m[0],
        kind: 'percent',
      });
    }
  }

  // 5) Contextual numeric stats like "55 followers", "120 users", "100 dollars"
  const unitStatRx =
    /\b(\d+(?:[.,]\d{3})*)\s+(followers?|subscribers?|subs|users?|customers?|clients?|views?|downloads?|dollars?|dolar|euros?|lira|projects?|tools?|ideas?|companies|brands|takipçi|abone|kullanıcı|müşteri|proje|araç)\b/gi;
  while ((m = unitStatRx.exec(s)) !== null) {
    const num = Number(m[1].replace(/[.,]/g, ''));
    const noun = m[2].toLowerCase();
    if (!Number.isFinite(num) || num <= 0) continue;
    const isDollar = noun.startsWith('dollar') || noun === 'dolar';
    const isEuro = noun.startsWith('euro');
    const prefix = isDollar ? '$' : isEuro ? '€' : '';
    const badgeMap = {
      follower: 'FOLLOWERS',
      followers: 'FOLLOWERS',
      subscriber: 'SUBSCRIBERS',
      subscribers: 'SUBSCRIBERS',
      subs: 'SUBSCRIBERS',
      user: 'USERS',
      users: 'USERS',
      customer: 'CUSTOMERS',
      customers: 'CUSTOMERS',
      view: 'VIEWS',
      views: 'VIEWS',
      project: 'PROJECTS',
      projects: 'PROJECTS',
      takipçi: 'FOLLOWERS',
      abone: 'SUBSCRIBERS',
      kullanıcı: 'USERS',
      proje: 'PROJECTS',
    };
    const badge = badgeMap[noun] || (isDollar ? 'USD' : '');
    if (!found.some((f) => f.toValue === num && f.badge === badge)) {
      found.push({
        toValue: Math.round(num),
        prefix,
        suffix: '',
        decimals: 0,
        unitType: isDollar || isEuro ? 'currency' : badge || noun,
        shortLabel: formatShortNumber(num, prefix),
        badge,
        raw: m[0],
        kind: 'unit_stat',
      });
    }
  }

  // 6) Large formatted or plain numbers (>= 100, excluding plain 4-digit years 1950..2039)
  const plainMatches = s.match(/(?<!\d)(\d{1,3}(?:[.,]\d{3})+|\d{3,})(?!\d)/g) || [];
  for (const raw of plainMatches) {
    const digitsOnly = raw.replace(/[.,]/g, '');
    const num = Number(digitsOnly);
    if (!Number.isFinite(num) || num < 100) continue;
    if (raw.length === 4 && !raw.includes('.') && !raw.includes(',') && num >= 1950 && num <= 2039) {
      continue;
    }
    if (found.some((f) => f.toValue === num)) continue;
    found.push({
      toValue: Math.round(num),
      prefix: '',
      suffix: '',
      decimals: 0,
      unitType: 'count',
      shortLabel: formatShortNumber(num),
      badge: '',
      raw,
      kind: 'large',
    });
  }

  // 7) Multiplier phrases: "3 katı", "5x", "10 times"
  const multMatch = s.match(/(\d+(?:[.,]\d+)?)\s*(?:kat(?:ı|i|a|ına|ina)?|times|x)\b/i);
  if (multMatch && found.length === 0) {
    const v = Number(multMatch[1].replace(',', '.'));
    if (Number.isFinite(v) && v >= 2) {
      found.push({
        toValue: Math.round(v),
        prefix: '',
        suffix: 'x',
        decimals: 0,
        unitType: 'multiplier',
        shortLabel: `${v}x`,
        badge: '',
        raw: multMatch[0],
        kind: 'multiplier',
      });
    }
  }

  return found;
}

function extractDurationChallenge(sentence) {
  const s = String(sentence || '');
  const m = s.match(/\b(\d{1,3})\s*(days?|weeks?|months?|gün|hafta|ay)\b/i);
  if (!m) return null;
  const count = Number(m[1]);
  if (!Number.isFinite(count) || count < 3) return null;
  const rawUnit = m[2].toLowerCase();
  const unitLabel =
    rawUnit.startsWith('day') || rawUnit === 'gün'
      ? 'DAY'
      : rawUnit.startsWith('week') || rawUnit === 'hafta'
        ? 'WEEK'
        : 'MONTH';
  const pluralEn = unitLabel === 'DAY' ? 'DAYS' : unitLabel === 'WEEK' ? 'WEEKS' : 'MONTHS';
  return { count, unitLabel, pluralEn, raw: m[0] };
}

function detectBrandsInSentence(sentence, availableLogos = []) {
  const s = String(sentence || '');
  const logoSet = new Set((availableLogos || []).map((l) => String(l).toLowerCase()));
  const found = [];
  for (const b of KNOWN_BRAND_CATALOG) {
    const rx = new RegExp(
      `(?:^|[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ])${b.key}(?=$|[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ']|'[a-zçğıöşü]+)`,
      'i'
    );
    const m = rx.exec(s);
    if (m) {
      found.push({
        key: b.key,
        display: b.display,
        hasLogo: logoSet.has(b.key),
        pos: m.index,
      });
    }
  }
  found.sort((a, b) => a.pos - b.pos);
  return found;
}

function extractYearsFromSentence(sentence) {
  return Array.from(
    new Set((String(sentence || '').match(/(?<!\d)(19[5-9]\d|20[0-3]\d)(?!\d)/g) || []).map((y) => Number(y)))
  ).sort((a, b) => a - b);
}

function countKeywordHits(textLower, words) {
  let hits = 0;
  for (const w of words) {
    if (textLower.includes(w)) hits++;
  }
  return hits;
}

function pickHighlightPhrase(sentence) {
  const clean = String(sentence || '').replace(/["""'']/g, '').trim();
  const exactPhrases = [
    /public experiment/i,
    /only one rule/i,
    /approves or rejects/i,
    /video engine from scratch/i,
    /every mistake stays public/i,
    /stays public/i,
    /episode one/i,
    /wedding fund/i,
    /zero dollars/i,
    /how far zero gets us/i,
    /marry my girlfriend/i,
    /garaja sokmayın/i,
    /geri çağırma/i,
    /resmi bülten/i,
    /acil servis/i,
    /kritik uyarı/i,
  ];
  for (const rx of exactPhrases) {
    const em = clean.match(rx);
    if (em) return em[0];
  }
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length <= 4) return clean;
  return words.slice(-3).join(' ');
}

function pickRollingCounterIcon(metric, sentence, { isAutomotive = false } = {}) {
  if (isAutomotive) return 'car';
  if (metric?.kind === 'currency' || metric?.prefix === '$' || metric?.prefix === '€') return 'money';
  if (isDangerTone(sentence)) return 'warning';
  if (isGoalTone(sentence)) return 'target';
  return 'none';
}

function hasMixedUnitsInBarChart(props) {
  const bars = Array.isArray(props?.bars) ? props.bars : [];
  if (bars.length < 2) return true;

  const prefixes = new Set(bars.map((b) => String(b.prefix ?? props.prefix ?? '').trim()));
  const suffixes = new Set(bars.map((b) => String(b.suffix ?? props.suffix ?? '').trim()));
  if (prefixes.size > 1 || suffixes.size > 1) return true;

  const classifyLabel = (lbl) => {
    const l = String(lbl || '').toLowerCase();
    if (/\$|€|£|dollar|usd|euro|fund|cash|money|revenue|income|cost|price|lira|dolar|para|gelir/.test(l))
      return 'currency';
    if (/follow|sub|user|member|client|customer|view|takip|abone|kullanıcı/.test(l)) return 'audience';
    if (/day|week|month|year|hour|gün|hafta|ay|yıl/.test(l)) return 'time';
    return 'generic';
  };
  const cats = new Set(bars.map((b) => classifyLabel(b.label)).filter((c) => c !== 'generic'));
  if (cats.size > 1) return true;

  return false;
}

function buildHeadlineCardForSentence(text, { badge = 'KEY POINT', source = 'NOTE · LOG', date = '' } = {}) {
  const clean = String(text || '').trim();
  const shortHeadline = clean.length > 88 ? `${clean.slice(0, 85).trim()}…` : clean;
  return {
    source,
    date: date || pickContextualKicker(clean),
    badge,
    headline: shortHeadline,
    highlightText: pickHighlightPhrase(shortHeadline),
    excerpt: '',
    roughEmphasis: { type: 'circle', color: '#D93829' },
  };
}

function buildCalloutZoomForSentence(text, { sourceLabel = 'KEY QUOTE', calloutNote = '' } = {}) {
  const clean = String(text || '').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  const shortQuote = words.length > 12 ? `${words.slice(0, 12).join(' ')}…` : clean;
  return {
    sourceLabel,
    contextTop: '',
    highlightQuote: shortQuote,
    contextBottom: '',
    calloutNote: calloutNote || pickContextualKicker(clean),
    imagePath: '',
  };
}

/**
 * Generates concrete, actionable CapCut B-Roll / Meme suggestions for placeholder scenes (EN default, TR supported).
 */
export function generateBrollHint(excerpt = '', { isAutomotive = false, lang = 'en' } = {}) {
  const isTr = lang === 'tr';
  const l = String(excerpt || '').toLocaleLowerCase('tr-TR');
  if (!l.trim()) {
    return isTr ? 'Genel atmosferik B-Roll veya ekran kaydı (2-4s)' : 'General atmospheric B-roll or screen recording (2–4s)';
  }
  if (l.includes('follower') || l.includes('takipçi') || l.includes('no company cares')) {
    return isTr
      ? 'Ekran kaydı: Sosyal medya profilinde takipçi sayısı yakın çekim + boş gelen kutusu (2s)'
      : 'Screen recording: close-up of follower count on profile + empty inbox (2s)';
  }
  if (l.includes('loan') || l.includes('sponsor') || l.includes('beg')) {
    return isTr
      ? "Kısa tepki meme'i (1.5s) + reddedilen sponsor e-postası / banka kredi ekranı"
      : 'Quick reaction meme (1.5s) + rejected sponsor email / bank loan screen';
  }
  if (l.includes('honestly') || l.includes('right') || l.includes('fail') || l.includes('fine')) {
    return isTr
      ? 'Kısa tepki meme\'i (1.5-2s, örn. "this is fine") veya doğal yüz ifadesi kesiti'
      : 'Short reaction meme (1.5–2s, e.g. "this is fine") or candid talking-head cut';
  }
  if (l.includes('video engine') || l.includes('code') || l.includes('web project') || l.includes('ai')) {
    return isTr
      ? 'Ekran kaydı: VS Code / terminal render akışı veya AI arayüzü hızlı zaman atlamalı çekim'
      : 'Screen recording: fast timelapse of code editor / terminal render or AI workflow';
  }
  if (l.includes('girlfriend') || l.includes('marry') || l.includes('wedding')) {
    return isTr
      ? 'Samimi çift fotoğrafı / yüzük veya düğün bütçe tablosu B-Roll kesiti'
      : 'Warm couple photo / ring close-up or wedding budget spreadsheet B-roll';
  }
  if (l.includes('zero') || l.includes('dollar') || l.includes('fund') || l.includes('cost')) {
    return isTr
      ? 'Ekran kaydı: Banka/Stripe $0 bakiye veya maliyet kalemleri listesi'
      : 'Screen recording: bank/Stripe $0 balance or real expense breakdown sheet';
  }
  if (isAutomotive || l.includes('car') || l.includes('araba') || l.includes('garaj')) {
    return isTr
      ? 'Otomotiv B-Roll: Gece otoyol / garajda araç yakın çekim + servis uyarısı'
      : 'Automotive B-roll: night highway / garage close-up + service warning clip';
  }
  return isTr
    ? 'Anlatımı destekleyen 2-3 saniyelik hızlı B-Roll kesiti veya ekran kaydı'
    : 'Fast 2–3s supporting B-roll cut or relevant screen recording';
}

/**
 * Scores all 13 editorial templates for a single sentence (Bilingual EN default + TR, Unit-Safe & Topic-Agnostic).
 */
function evaluateSceneLocally(scene, availableLogos = [], { isAutomotive = false, fullScript = '', lang = 'en' } = {}) {
  const isTr = lang === 'tr';
  const text = String(scene.scriptExcerpt || '').trim();
  const lower = text.toLocaleLowerCase('tr-TR');
  if (!text) {
    return {
      best: null,
      candidates: [],
      isHumorOrStory: true,
      placeholderReason: isTr
        ? 'Metinsiz aralık → CapCut B-Roll alanı bırakıldı'
        : 'Pause / non-spoken interval → CapCut B-roll slot',
      brollHint: generateBrollHint('', { isAutomotive, lang }),
    };
  }

  const years = extractYearsFromSentence(text);
  const durationChallenge = extractDurationChallenge(text);
  const metrics = extractMetricsFromSentence(text);
  const brands = detectBrandsInSentence(text, availableLogos);
  const sentenceDanger = isDangerTone(text);
  const sentenceGoal = isGoalTone(text);

  // Extract overall script currency goal (e.g., $10,000) for progress_meter context
  const scriptMetrics = extractMetricsFromSentence(fullScript);
  const scriptCurrencyGoal = scriptMetrics.find((m) => m.unitType === 'currency' && m.toValue >= 100);

  const humorHits = countKeywordHits(lower, [
    'şaka',
    'komik',
    'dayı',
    'mangal',
    'komşu',
    'saçma',
    'pes',
    'ölümsüz',
    'hayal et',
    'düşünün',
    'peki ya',
    'ama dur',
    'trajikomik',
    'honestly',
    'they are right',
    'funny',
    'crazy',
    'ridiculous',
  ]);

  const comparisonHits = countKeywordHits(lower, [
    'daha fazla',
    'katı',
    'karşısında',
    'karşı',
    'lider',
    'rakip',
    'yerine',
    'fark',
    'geçti',
    'yarış',
    'kıyas',
    'versus',
    ' vs ',
    'compared',
    'instead of',
    'most people',
    'or beg',
    'more than',
    'less than',
    'better than',
    'worse than',
    'difference',
  ]);

  const ruleListHits = countKeywordHits(lower, [
    'only one rule',
    'one rule',
    'rules',
    'every dollar',
    'every mistake',
    'stays public',
    'approves or rejects',
    'no loan',
    'no sponsor',
    'kural',
    'kurallar',
    'şart',
    'madde',
    'adım',
  ]);

  const processHits = countKeywordHits(lower, [
    'from scratch',
    'using only',
    'build small',
    'test ai',
    'video engine',
    'workflow',
    'pipeline',
    'process',
    'how it works',
    'system',
    'nasıl çalışır',
    'sıfırdan',
    'sistem',
    'akış',
  ]);

  const riskScoreHits = countKeywordHits(lower, [
    'might fail',
    'risk',
    'odds',
    'chance',
    'probability',
    'score',
    'hard',
    'impossible',
    'no company cares',
    'ihtimal',
    'olasılık',
    'skor',
    'puan',
    'zorluk',
  ]);

  const trendHits = countKeywordHits(lower, [
    'surge',
    'crash',
    'growth',
    'skyrocket',
    'drop',
    'trend',
    'chart',
    'trajectory',
    'rise',
    'yükseldi',
    'düştü',
    'tırman',
    'büyüme',
    'çöküş',
    'trend',
  ]);

  const evidenceHits = countKeywordHits(lower, [
    'rapor',
    'belge',
    'bülten',
    'resmi',
    'uyarı',
    'mesaj',
    'duyuru',
    'bildirim',
    'mahkeme',
    'soruşturma',
    'açıklama',
    'geri çağır',
    'skandal',
    'nhtsa',
    'report',
    'official',
    'warning',
    'bulletin',
    'lawsuit',
    'recall',
    'public experiment',
    'experiment',
    'episode one',
    'proof',
    'document',
  ]);

  const humorPenalty = humorHits > 0 ? 22 * humorHits : 0;
  const candidates = [];

  // 1) stat_grid — Heterogeneous metrics in the SAME sentence (e.g. "55 followers and zero dollars made")
  const distinctUnitTypes = new Set(metrics.map((m) => m.unitType));
  if (metrics.length >= 2 && distinctUnitTypes.size >= 2) {
    const items = metrics.slice(0, 4).map((mt, idx) => ({
      label: shortenLabel(mt.badge || (mt.unitType === 'currency' ? 'FUND MADE' : 'METRIC'), 3),
      value: mt.toValue,
      prefix: mt.prefix || '',
      suffix: mt.suffix || '',
      decimals: mt.decimals ?? 0,
      highlight: idx === metrics.length - 1 || mt.toValue === 0,
    }));
    candidates.push({
      template: 'stat_grid',
      score: 94 - humorPenalty,
      aiReason: isTr
        ? 'Farklı birimdeki veriler tek panoda → Çoklu Metrik Panosu (stat_grid) seçildi'
        : 'Mixed-unit stats grouped cleanly → Stat Grid selected',
      props: {
        title: 'STARTING POINT',
        items,
        accentStyle: 'hand_circle',
      },
    });
  }

  // 2) progress_meter — Current vs Target budget/fund/goal
  const hasFundOrGoal = /(fund|budget|goal|target|bütçe|hedef|fon)/i.test(lower);
  const currMetric = metrics.find((m) => m.unitType === 'currency');
  if (hasFundOrGoal && (currMetric || scriptCurrencyGoal)) {
    const isZeroNow = currMetric?.toValue === 0 || /\b(still at zero|from scratch|at zero|sıfır)\b/i.test(lower);
    const targetAmt =
      currMetric && currMetric.toValue > 0 ? currMetric.toValue : scriptCurrencyGoal?.toValue || 10000;
    const currentAmt = isZeroNow ? 0 : Math.min(targetAmt, currMetric?.toValue || 0);
    candidates.push({
      template: 'progress_meter',
      score: 88 - humorPenalty,
      aiReason: isTr
        ? `Hedef bütçe takibi ($${currentAmt.toLocaleString('en-US')} / $${targetAmt.toLocaleString('en-US')}) → İlerleme Çubuğu seçildi`
        : `Budget / goal tracking ($${currentAmt.toLocaleString('en-US')} / $${targetAmt.toLocaleString('en-US')}) → Progress Meter selected`,
      props: {
        title: lower.includes('wedding') ? 'WEDDING FUND' : 'TARGET PROGRESS',
        current: currentAmt,
        target: targetAmt,
        prefix: currMetric?.prefix || scriptCurrencyGoal?.prefix || '$',
        suffix: '',
        subtitle: isZeroNow ? 'STARTING FROM SCRATCH' : '',
        milestones: [],
      },
    });
  }

  // 3) versus_split — Concept / strategy contrast (no brand logos needed!)
  if (comparisonHits > 0 && brands.length < 2) {
    const isLoanVsAi = lower.includes('loan') || lower.includes('sponsor') || lower.includes('beg');
    candidates.push({
      template: 'versus_split',
      score: 82 + comparisonHits * 8 - humorPenalty,
      aiReason: isTr
        ? 'İki farklı yaklaşım kıyası → Konsept Kıyas (versus_split) seçildi'
        : 'Two opposing approaches contrasted → Versus Split selected',
      props: isLoanVsAi
        ? {
            title: 'THE USUAL PATH VS THIS',
            left: { heading: 'USUAL WAY', points: ['Take Bank Loan', 'Beg Sponsors'], tone: 'negative' },
            right: { heading: 'THIS EXPERIMENT', points: ['AI Tools', 'Small Web Apps'], tone: 'positive' },
          }
        : {
            title: 'CONTRAST',
            left: { heading: 'OLD APPROACH', points: ['Slow Process', 'High Risk'], tone: 'negative' },
            right: { heading: 'NEW APPROACH', points: ['Fast Iteration', 'Public Proof'], tone: 'positive' },
          },
    });
  }

  // 4) checklist_card — Rules / constraints / public commitments
  if (ruleListHits > 0) {
    let items;
    if (lower.includes('approves') || lower.includes('rejects') || lower.includes('one rule')) {
      items = [
        { text: 'Pitch Every Idea', status: 'check' },
        { text: 'Girlfriend Approves', status: 'check' },
        { text: 'No Secret Moves', status: 'cross' },
      ];
    } else if (lower.includes('every dollar') || lower.includes('every mistake')) {
      items = [
        { text: 'Every Dollar Public', status: 'check' },
        { text: 'Every Mistake Public', status: 'check' },
        { text: 'Zero Hidden Numbers', status: 'cross' },
      ];
    } else {
      items = [
        { text: 'No Bank Loans', status: 'cross' },
        { text: 'No Begging Sponsors', status: 'cross' },
        { text: 'Build In Public', status: 'check' },
      ];
    }
    candidates.push({
      template: 'checklist_card',
      score: 80 + ruleListHits * 7 - humorPenalty,
      aiReason: isTr
        ? 'Kural / şart vurgusu → Kurallar Kartı (checklist_card) seçildi'
        : 'Rule / constraint list → Checklist Card selected',
      props: {
        title: lower.includes('rule') || lower.includes('kural') ? 'THE ONLY RULE' : 'PUBLIC RULES',
        subtitle: '',
        items,
      },
    });
  }

  // 5) process_flow — Mechanism / system / how it works
  if (processHits > 0) {
    let steps;
    if (lower.includes('video engine')) {
      steps = [
        { label: 'VOICE', sublabel: 'Real Script', highlight: false },
        { label: 'ENGINE', sublabel: 'Custom Built', highlight: true },
        { label: 'OUTPUT', sublabel: 'Public Log', highlight: false },
      ];
    } else {
      steps = [
        { label: 'IDEA', sublabel: 'Daily Pitch', highlight: false },
        { label: 'AI TOOLS', sublabel: 'Fast Build', highlight: false },
        { label: 'WEB APP', sublabel: 'Real Test', highlight: false },
        { label: 'FUND', sublabel: '$10K Goal', highlight: true },
      ];
    }
    candidates.push({
      template: 'process_flow',
      score: 79 + processHits * 7 - humorPenalty,
      aiReason: isTr
        ? 'Sistem / çalışma akışı anlatımı → Akış Diyagramı (process_flow) seçildi'
        : 'System / workflow breakdown → Process Flow selected',
      props: {
        title: lower.includes('video engine') ? 'CUSTOM VIDEO ENGINE' : 'THE SYSTEM',
        steps,
      },
    });
  }

  // 6) spectrum_gauge — Risk / failure chance / odds / score
  if (riskScoreHits > 0) {
    const isFail = lower.includes('fail') || lower.includes('no company') || lower.includes('impossible');
    candidates.push({
      template: 'spectrum_gauge',
      score: 76 + riskScoreHits * 8 - humorPenalty,
      aiReason: isTr
        ? 'Risk / başarı ihtimali vurgusu → Risk Ölçeği (spectrum_gauge) seçildi'
        : 'Risk / probability beat → Spectrum Gauge selected',
      props: {
        title: isFail ? 'FAILURE RISK' : 'DIFFICULTY LEVEL',
        leftLabel: 'SAFE',
        rightLabel: 'EXTREME',
        value: isFail ? 82 : 68,
        valueDisplay: isFail ? 'HIGH RISK' : 'TOUGH ODDS',
        zone: 'high',
      },
    });
  }

  // 7) timeline_strip — Calendar years OR duration challenge ("30 days")
  if (years.length > 0) {
    const peakYear = years[years.length - 1];
    const primaryMetric = metrics[0];
    const endVariant = sentenceDanger ? 'danger' : sentenceGoal ? 'goal' : 'neutral';
    const nodes =
      years.length >= 2
        ? years.slice(0, 4).map((yr, idx) => ({
            year: String(yr),
            value: idx === years.length - 1 && primaryMetric ? primaryMetric.shortLabel : idx === 0 ? 'START' : 'SHIFT',
            label: idx === years.length - 1 ? (endVariant === 'danger' ? 'CRISIS' : 'MILESTONE') : '',
            critical: idx === years.length - 1,
          }))
        : [
            { year: String(peakYear - 4), value: 'PREV', label: '', critical: false },
            { year: String(peakYear - 2), value: 'RISE', label: '', critical: false },
            {
              year: String(peakYear),
              value: primaryMetric ? primaryMetric.shortLabel : String(peakYear),
              label: endVariant === 'danger' ? 'CRISIS' : 'FOCUS',
              critical: true,
            },
          ];
    candidates.push({
      template: 'timeline_strip',
      score: 82 + (years.length >= 2 ? 12 : 0) - humorPenalty,
      aiReason: isTr ? 'Yıl geçişi → Zaman Çizelgesi seçildi' : 'Chronological progression → Timeline Strip selected',
      props: {
        title: `${nodes[0].year} — ${nodes[nodes.length - 1].year}`,
        endVariant,
        nodes,
        roughEmphasis: { type: 'circle', color: endVariant === 'danger' ? '#D93829' : '#E5A93C' },
      },
    });
  } else if (durationChallenge) {
    const { count, unitLabel, pluralEn, raw } = durationChallenge;
    const mid = Math.max(2, Math.round(count / 2));
    const endVariant = sentenceDanger ? 'danger' : 'goal';
    candidates.push({
      template: 'timeline_strip',
      score: 85 - humorPenalty,
      aiReason: isTr
        ? `${raw} süreç planı → Zaman Çizelgesi (${endVariant}) seçildi`
        : `${raw} roadmap → Timeline Strip (${endVariant}) selected`,
      props: {
        title: `${count}-${unitLabel} CHALLENGE`,
        endVariant,
        nodes: [
          { year: `${unitLabel} 1`, value: 'START', label: 'LAUNCH', critical: false },
          { year: `${unitLabel} ${mid}`, value: 'BUILD', label: 'ITERATE', critical: false },
          { year: `${unitLabel} ${count}`, value: `${count} ${pluralEn}`, label: 'GOAL', critical: true },
        ],
        roughEmphasis: { type: 'circle', color: endVariant === 'danger' ? '#D93829' : '#E5A93C' },
      },
    });
  }

  // 8) rolling_counter — Clean single hero metric (zero static bug-free!)
  if (metrics.length > 0) {
    const topM = metrics[0];
    const iconChoice = pickRollingCounterIcon(topM, text, { isAutomotive });
    candidates.push({
      template: 'rolling_counter',
      score: (topM.kind === 'currency' || topM.toValue >= 1000 ? 83 : 71) - humorPenalty,
      aiReason: isTr
        ? `Vurucu sayısal veri (${topM.shortLabel}) → Sayaç seçildi`
        : `Hero numeric metric (${topM.shortLabel}) → Rolling Counter selected`,
      props: {
        fromValue: 0,
        toValue: topM.toValue,
        prefix: topM.prefix || '',
        suffix: topM.suffix || '',
        decimals: topM.decimals ?? 0,
        topBadge: topM.badge || (brands[0] ? brands[0].display : ''),
        accentColor: sentenceDanger ? '#D93829' : '#E5A93C',
        icon: iconChoice,
        roughEmphasis: { type: 'circle', color: sentenceDanger ? '#D93829' : '#E5A93C' },
      },
    });
  }

  // 9) brand_vs — Strictly >= 2 distinct brands
  if (brands.length >= 2) {
    const b1 = brands[0];
    const b2 = brands[1];
    candidates.push({
      template: 'brand_vs',
      score: 78 + comparisonHits * 8 - humorPenalty,
      aiReason: isTr
        ? `${b1.display} ve ${b2.display} kıyaslaması → Marka VS seçildi`
        : `${b1.display} vs ${b2.display} face-off → Brand VS selected`,
      props: {
        title: `${b1.display} VS ${b2.display}`,
        left: { logo: b1.hasLogo ? b1.key : '', brand: b1.display, metricLabel: '', metricValue: '', barPercent: '', color: '#D93829' },
        right: { logo: b2.hasLogo ? b2.key : '', brand: b2.display, metricLabel: '', metricValue: '', barPercent: '', color: '#E5A93C' },
      },
    });
  }

  // 10) bar_chart — Strictly >= 2 metrics sharing the SAME unit
  const sameUnitGroups = new Map();
  for (const mt of metrics) {
    const list = sameUnitGroups.get(mt.unitType) || [];
    list.push(mt);
    sameUnitGroups.set(mt.unitType, list);
  }
  const comparableGroup = Array.from(sameUnitGroups.values()).find((g) => g.length >= 2) || null;
  if (comparableGroup) {
    candidates.push({
      template: 'bar_chart',
      score: 77 - humorPenalty,
      aiReason: isTr
        ? 'Aynı birimde kıyaslanabilir veriler → Çubuk Grafik seçildi'
        : 'Comparable same-unit data → Bar Chart selected',
      props: {
        title: brands.length >= 2 ? 'BRAND COMPARISON' : 'DATA COMPARISON',
        prefix: comparableGroup[0].prefix || '',
        suffix: comparableGroup[0].suffix || '',
        decimals: comparableGroup.every((x) => Number.isInteger(x.toValue)) ? 0 : 1,
        bars: comparableGroup.slice(0, 4).map((mt, i) => ({
          label: shortenLabel(brands[i]?.display || mt.badge || `ITEM ${i + 1}`, 2),
          value: mt.toValue,
          highlight: i === 0,
        })),
        roughEmphasis: { type: 'circle', color: '#D93829' },
      },
    });
  }

  // 11) line_chart — Explicit trend / growth / crash
  if (trendHits > 0 && metrics.length > 0) {
    const peak = Math.max(10, metrics[0].toValue || 100);
    candidates.push({
      template: 'line_chart',
      score: 74 + trendHits * 7 - humorPenalty,
      aiReason: isTr
        ? 'Zaman içi trend / kırılma vurgusu → Çizgi Grafik (line_chart) seçildi'
        : 'Trend / inflection curve → Line Chart selected',
      props: {
        title: 'TRAJECTORY',
        prefix: metrics[0].prefix || '',
        suffix: metrics[0].suffix || '',
        points: [
          { label: 'START', value: Math.round(peak * 0.15) },
          { label: 'MID', value: Math.round(peak * 0.45) },
          { label: 'SHIFT', value: Math.round(peak * 0.72) },
          { label: 'PEAK', value: peak },
        ],
        highlightIndex: 3,
        highlightLabel: 'PEAK',
      },
    });
  }

  // 12) callout_zoom — Key quote / proof / public experiment highlight
  if (evidenceHits > 0 || text.length >= 30) {
    candidates.push({
      template: 'callout_zoom',
      score: (evidenceHits > 0 ? 73 + evidenceHits * 6 : 56) - humorPenalty,
      aiReason: isTr
        ? 'Kilit cümle / kanıt odağı → Büyüteç Alıntı (callout_zoom) seçildi'
        : 'Key quote / evidence spotlight → Callout Zoom selected',
      props: buildCalloutZoomForSentence(text, {
        sourceLabel: lower.includes('experiment') ? 'PUBLIC EXPERIMENT' : lower.includes('rule') ? 'RULE #01' : 'KEY EXCERPT',
        calloutNote: pickContextualKicker(text),
      }),
    });
  }

  // 13) headline_card — High-impact thesis / bulletin (strictly capped at <=2 per video in guardrails!)
  if (evidenceHits > 0) {
    candidates.push({
      template: 'headline_card',
      score: 68 + evidenceHits * 8 - humorPenalty,
      aiReason: isTr
        ? 'Vurucu başlık / bülten → Küpür Kartı seçildi'
        : 'High-impact statement → Headline Card selected',
      props: buildHeadlineCardForSentence(text, {
        source: lower.includes('episode') ? 'SERIES LOG' : lower.includes('experiment') ? 'PUBLIC LOG' : 'KEY NOTE',
        badge: lower.includes('episode') ? 'EPISODE 01' : lower.includes('rule') ? 'RULE #01' : 'FOCUS',
        date: years[0] ? String(years[0]) : pickContextualKicker(text),
      }),
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  return {
    best: candidates[0] || null,
    candidates,
    isHumorOrStory: humorHits > 0 || candidates.length === 0,
    placeholderReason: isTr
      ? humorHits > 0
        ? 'Esprili / samimi anlatım → CapCut Meme veya B-Roll alanı'
        : 'Anlatım sahnesi → CapCut B-Roll alanı bırakıldı'
      : humorHits > 0
        ? 'Playful / candid beat → CapCut Meme or B-roll slot'
        : 'Storytelling beat → CapCut B-roll slot',
    brollHint: generateBrollHint(text, { isAutomotive, lang }),
  };
}

function splitOverlongGraphicScenes(
  scenes,
  maxGraphicSec = 6.0,
  targetGraphicSec = 5.0,
  { isAutomotive = false, lang = 'en' } = {}
) {
  const isTr = lang === 'tr';
  const round3 = (n) => Number(n.toFixed(3));
  const out = [];

  for (const sc of scenes) {
    const dur = Number(sc.durationSec) || Number(sc.endSec) - Number(sc.startSec) || 0;
    if (sc.template !== 'broll_placeholder' && dur > maxGraphicSec && dur - targetGraphicSec >= 1.2) {
      const splitPoint = round3(Number(sc.startSec) + targetGraphicSec);
      const words = String(sc.scriptExcerpt || '').trim().split(/\s+/).filter(Boolean);
      const splitWordIdx = Math.max(1, Math.round(words.length * (targetGraphicSec / dur)));
      const headText = words.length > 3 ? words.slice(0, splitWordIdx).join(' ') : sc.scriptExcerpt || '';
      const tailText = words.length > 3 ? words.slice(splitWordIdx).join(' ') : sc.scriptExcerpt || '';

      out.push({
        ...sc,
        endSec: splitPoint,
        durationSec: round3(splitPoint - Number(sc.startSec)),
        scriptExcerpt: headText,
      });
      out.push({
        id: `${sc.id}_broll`,
        startSec: splitPoint,
        endSec: round3(Number(sc.endSec)),
        durationSec: round3(Number(sc.endSec) - splitPoint),
        scriptExcerpt: tailText,
        template: 'broll_placeholder',
        props: {},
        aiReason: isTr
          ? 'Grafik 5 sn sonra B-Roll alanına devredildi (ekran donmasını önler)'
          : 'Handed off to B-roll after 5s to keep visual pacing crisp',
        brollHint: generateBrollHint(tailText, { isAutomotive, lang }),
      });
    } else {
      out.push(sc);
    }
  }

  return out.map((s, idx) => ({
    ...s,
    id: `scene_${String(idx + 1).padStart(2, '0')}`,
  }));
}

/**
 * Sanitizes template-specific props for all 13 templates (minimal text, zero-countdown fix, no stale 2024 year, unit safety).
 */
function sanitizeTemplateProps(tpl, rawProps, excerpt, { isAutomotive = false, fullScript = '', localEval = null } = {}) {
  let template = ALLOWED_TEMPLATES.has(tpl) ? tpl : 'broll_placeholder';
  let props = rawProps && typeof rawProps === 'object' ? { ...rawProps } : {};
  let overrideReason = '';

  // Block mixed-unit bar_chart -> promote to stat_grid!
  if (template === 'bar_chart' && hasMixedUnitsInBarChart(props)) {
    const statAlt = (localEval?.candidates || []).find((c) => c.template === 'stat_grid');
    if (statAlt) {
      template = 'stat_grid';
      props = { ...statAlt.props };
      overrideReason = 'Farklı birimler bar grafik yerine Çoklu Metrik Panosuna (stat_grid) taşındı';
    } else {
      template = 'stat_grid';
      const bars = Array.isArray(props.bars) ? props.bars.slice(0, 4) : [];
      props = {
        title: shortenLabel(props.title || 'KEY STATS', 4),
        items: bars.map((b, i) => ({
          label: shortenLabel(b.label || `METRIC ${i + 1}`, 3),
          value: b.value ?? 0,
          prefix: b.prefix ?? props.prefix ?? '',
          suffix: b.suffix ?? props.suffix ?? '',
          decimals: b.decimals ?? 0,
          highlight: Boolean(b.highlight),
        })),
      };
      overrideReason = 'Farklı birimler bar grafik yerine stat_grid olarak düzenlendi';
    }
  }

  if (template === 'rolling_counter') {
    const toVal = Number(props.toValue ?? props.endValue ?? 0) || 0;
    // CRITICAL BUG FIX: target === 0 MUST start at 0 (never countdown $12 -> $0!)
    props.toValue = toVal;
    props.fromValue = toVal === 0 ? 0 : Number(props.fromValue ?? props.startValue ?? 0) || 0;
    delete props.startValue;
    delete props.endValue;
    let iconVal = String(props.icon || 'none').toLowerCase();
    if (iconVal === 'car_alert') iconVal = 'car';
    if (!ALLOWED_ICONS.has(iconVal)) iconVal = 'none';
    if (iconVal === 'car' && !isAutomotive) iconVal = 'none';
    props.icon = iconVal;
    props.prefix = props.prefix || '';
    props.suffix = props.suffix || '';
    if (props.topBadge && /^(19|20)\d{2}$/.test(String(props.topBadge).trim())) {
      props.topBadge = sanitizeContextualDate(props.topBadge, excerpt, fullScript);
    }
    if (props.decimals === undefined || props.decimals === null || props.decimals === '') {
      props.decimals = Number.isInteger(toVal) ? 0 : 1;
    }
  } else if (template === 'headline_card') {
    props.date = sanitizeContextualDate(props.date, excerpt, fullScript);
    if (props.badge && /^(19|20)\d{2}$/.test(String(props.badge).trim())) {
      props.badge = sanitizeContextualDate(props.badge, excerpt, fullScript);
    }
  } else if (template === 'bar_chart') {
    props.prefix = props.prefix || '';
    props.suffix = props.suffix ?? '';
    if (props.decimals === undefined || props.decimals === null || props.decimals === '') {
      const allInts = (props.bars || []).every((b) => Number.isInteger(Number(b.value) || 0));
      props.decimals = allInts ? 0 : 1;
    }
  } else if (template === 'timeline_strip') {
    let ev = String(props.endVariant || '').toLowerCase();
    if (!ALLOWED_END_VARIANTS.has(ev)) {
      ev = isDangerTone(excerpt) ? 'danger' : isGoalTone(excerpt) ? 'goal' : 'neutral';
    }
    if (ev === 'danger' && !isDangerTone(excerpt) && isGoalTone(excerpt)) ev = 'goal';
    props.endVariant = ev;
  } else if (template === 'brand_vs') {
    for (const sideKey of ['left', 'right']) {
      if (props[sideKey] && typeof props[sideKey] === 'object') {
        const val = String(props[sideKey].metricValue || '').trim();
        const lbl = String(props[sideKey].metricLabel || '').trim();
        if (val === '#1' || val.toUpperCase() === 'AVG') props[sideKey].metricValue = '';
        if (lbl.toUpperCase() === 'FOCUS' || lbl.toUpperCase() === 'BENCHMARK') props[sideKey].metricLabel = '';
      }
    }
  } else if (template === 'stat_grid') {
    const rawItems = Array.isArray(props.items) ? props.items.slice(0, 4) : [];
    props.title = shortenLabel(props.title || '', 4);
    props.items =
      rawItems.length >= 2
        ? rawItems.map((it, idx) => ({
            label: shortenLabel(it.label || `STAT ${idx + 1}`, 3, 24),
            value: it.value ?? 0,
            prefix: it.prefix || '',
            suffix: it.suffix || '',
            decimals: it.decimals ?? (Number.isInteger(Number(it.value)) ? 0 : 1),
            highlight: Boolean(it.highlight),
          }))
        : [
            { label: 'START', value: 0, prefix: '$', suffix: '', decimals: 0, highlight: true },
            { label: 'TARGET', value: 10000, prefix: '$', suffix: '', decimals: 0, highlight: false },
          ];
  } else if (template === 'progress_meter') {
    props.title = shortenLabel(props.title || 'PROGRESS', 4);
    props.current = Math.max(0, Number(props.current) || 0);
    props.target = Math.max(1, Number(props.target) || 10000);
    props.prefix = props.prefix ?? '$';
    props.suffix = props.suffix || '';
    props.subtitle = shortenLabel(props.subtitle || '', 5, 42);
  } else if (template === 'versus_split') {
    props.title = shortenLabel(props.title || '', 5);
    for (const sideKey of ['left', 'right']) {
      const side = props[sideKey] && typeof props[sideKey] === 'object' ? props[sideKey] : {};
      const pts = Array.isArray(side.points) ? side.points.map((x) => shortenLabel(x, 4, 28)).filter(Boolean).slice(0, 3) : [];
      props[sideKey] = {
        heading: shortenLabel(side.heading || (sideKey === 'left' ? 'OPTION A' : 'OPTION B'), 3, 22),
        points: pts.length > 0 ? pts : [sideKey === 'left' ? 'Old Way' : 'New Way'],
        tone: ['negative', 'neutral', 'positive'].includes(String(side.tone || '').toLowerCase())
          ? String(side.tone).toLowerCase()
          : sideKey === 'left'
            ? 'negative'
            : 'positive',
      };
    }
  } else if (template === 'checklist_card') {
    props.title = shortenLabel(props.title || 'THE RULES', 4);
    props.subtitle = shortenLabel(props.subtitle || '', 5, 44);
    const items = Array.isArray(props.items) ? props.items.slice(0, 5) : [];
    props.items =
      items.length >= 2
        ? items.map((it) => ({
            text: shortenLabel(it.text || '', 4, 34),
            status: ['check', 'cross', 'pending'].includes(String(it.status || '').toLowerCase())
              ? String(it.status).toLowerCase()
              : 'check',
          }))
        : [
            { text: 'Rule One', status: 'check' },
            { text: 'Stay Public', status: 'check' },
          ];
  } else if (template === 'process_flow') {
    props.title = shortenLabel(props.title || 'HOW IT WORKS', 4);
    const steps = Array.isArray(props.steps) ? props.steps.slice(0, 4) : [];
    props.steps =
      steps.length >= 2
        ? steps.map((st, idx) => ({
            label: shortenLabel(st.label || `STEP ${idx + 1}`, 2, 18),
            sublabel: shortenLabel(st.sublabel || '', 3, 22),
            highlight: Boolean(st.highlight),
          }))
        : [
            { label: 'IDEA', sublabel: 'Start', highlight: false },
            { label: 'BUILD', sublabel: 'Iterate', highlight: false },
            { label: 'RESULT', sublabel: 'Goal', highlight: true },
          ];
  } else if (template === 'line_chart') {
    props.title = shortenLabel(props.title || 'TREND', 4);
    props.prefix = props.prefix || '';
    props.suffix = props.suffix || '';
    const pts = Array.isArray(props.points) ? props.points.slice(0, 8) : [];
    props.points =
      pts.length >= 2
        ? pts.map((pt, i) => ({
            label: shortenLabel(pt.label || `P${i + 1}`, 2, 14),
            value: Number(pt.value) || 0,
          }))
        : [
            { label: 'START', value: 0 },
            { label: 'MID', value: 40 },
            { label: 'END', value: 100 },
          ];
    props.highlightLabel = shortenLabel(props.highlightLabel || '', 3, 20);
  } else if (template === 'callout_zoom') {
    props.sourceLabel = sanitizeContextualDate(props.sourceLabel || 'KEY EXCERPT', excerpt, fullScript);
    const words = String(props.highlightQuote || excerpt || '').trim().split(/\s+/).filter(Boolean);
    props.highlightQuote = words.length > 12 ? `${words.slice(0, 12).join(' ')}…` : words.join(' ');
    props.calloutNote = props.calloutNote ? sanitizeContextualDate(props.calloutNote, excerpt, fullScript) : '';
  } else if (template === 'spectrum_gauge') {
    props.title = shortenLabel(props.title || 'RISK LEVEL', 4);
    props.leftLabel = shortenLabel(props.leftLabel || 'LOW', 2, 14);
    props.rightLabel = shortenLabel(props.rightLabel || 'HIGH', 2, 14);
    props.value = Math.max(0, Math.min(100, Number(props.value) || 50));
    props.valueDisplay = shortenLabel(props.valueDisplay || `${Math.round(props.value)}%`, 3, 18);
    props.zone = ['low', 'mid', 'high'].includes(String(props.zone || '').toLowerCase())
      ? String(props.zone).toLowerCase()
      : props.value >= 67
        ? 'high'
        : props.value >= 34
          ? 'mid'
          : 'low';
  }

  // Validate shared art-direction params & optional 2D sheep mascot if provided
  if (props.accentStyle && !ALLOWED_ACCENT_STYLES.has(props.accentStyle)) delete props.accentStyle;
  if (props.layout && !ALLOWED_LAYOUTS.has(props.layout)) props.layout = 'centered';
  if (props.cameraMove && !ALLOWED_CAMERA_MOVES.has(props.cameraMove)) delete props.cameraMove;
  const cleanMascot = sanitizeMascotProp(props.mascot);
  if (cleanMascot) props.mascot = cleanMascot;
  else delete props.mascot;

  return { template, props, overrideReason };
}

/**
 * Enforces all Phase 1 Auto-Director Guardrails:
 * 1) Unit safety + static-$0 fix + no hallucinated 2024 years + minimal text across all 13 templates.
 * 2) Opening hook (00:00) & closing punch (headline_card or progress_meter).
 * 3) Strict headline_card quota: MAX 2 per video (and <= 30% of graphic scenes), converting excess to callout_zoom / checklist_card / versus_split / stat_grid!
 * 4) Balanced graphic density (~35%-55%), zero consecutive identical templates.
 * 5) Long-gap prevention: NEVER allow > 16s continuous broll_placeholder silence!
 * 6) Split graphic scenes > 6.0s into 5.0s graphic + broll_placeholder tail.
 * 7) Alternate dark_slate <-> newsprint AND vary cameraMove across sequential graphic scenes.
 * 8) Ensure every broll_placeholder scene carries a concrete, actionable brollHint for CapCut!
 */
function enforceDirectorGuardrails(
  plannedScenes,
  evalsByIndex = [],
  { isAutomotive = false, fullScript = '', lang = 'en' } = {}
) {
  const isTr = lang === 'tr';
  const total = plannedScenes.length;
  if (total === 0) return [];

  const maxGraphics = total <= 2 ? 1 : Math.max(2, Math.min(total - 1, Math.round(total * 0.54)));

  // Step 1: Sanitize all 13 templates & props
  const sanitized = plannedScenes.map((sc, idx) => {
    const excerpt = String(sc.scriptExcerpt || '');
    const localEval = evalsByIndex[idx] || null;
    const { template, props, overrideReason } = sanitizeTemplateProps(sc.template, sc.props, excerpt, {
      isAutomotive,
      fullScript,
      localEval,
    });
    const aiReason = overrideReason || String(sc.aiReason || '').trim();
    const brollHint =
      template === 'broll_placeholder'
        ? String(sc.brollHint || '').trim() || localEval?.brollHint || generateBrollHint(excerpt, { isAutomotive, lang })
        : '';

    return {
      ...sc,
      template,
      props: template === 'broll_placeholder' ? {} : props,
      aiReason:
        aiReason ||
        (template === 'broll_placeholder'
          ? localEval?.placeholderReason ||
            (isTr ? 'Anlatım sahnesi → CapCut B-Roll alanı bırakıldı' : 'Storytelling beat → CapCut B-roll slot')
          : isTr
            ? 'AI Yönetmen seçimi'
            : 'AI Director pick'),
      brollHint,
      _priorityScore: Number(sc._priorityScore ?? localEval?.best?.score ?? 72),
    };
  });

  // Step 2: Opening hook (00:00) — never start on blank broll_placeholder
  if (sanitized[0] && sanitized[0].template === 'broll_placeholder' && sanitized[0].scriptExcerpt) {
    const firstEval = evalsByIndex[0];
    const nonHlBest = (firstEval?.candidates || []).find((c) => c.template !== 'headline_card' && c.score >= 62);
    if (nonHlBest) {
      sanitized[0].template = nonHlBest.template;
      sanitized[0].props = { ...nonHlBest.props };
      sanitized[0].aiReason = isTr
        ? `Açılış kancası (00:00) → ${nonHlBest.aiReason}`
        : `Opening hook (00:00) → ${nonHlBest.aiReason}`;
    } else if (firstEval?.best && firstEval.best.score >= 52) {
      sanitized[0].template = firstEval.best.template;
      sanitized[0].props = { ...firstEval.best.props };
      sanitized[0].aiReason = isTr
        ? `Açılış kancası (00:00) → ${firstEval.best.aiReason}`
        : `Opening hook (00:00) → ${firstEval.best.aiReason}`;
    } else {
      sanitized[0].template = 'headline_card';
      sanitized[0].props = buildHeadlineCardForSentence(sanitized[0].scriptExcerpt, {
        source: 'THE GOAL',
        badge: 'DAY 01',
        date: pickContextualKicker(sanitized[0].scriptExcerpt),
      });
      sanitized[0].aiReason = isTr
        ? 'Açılış kancası (00:00) → İzleyiciyi yakalamak için Küpür Kartı seçildi'
        : 'Opening hook (00:00) → Headline Card selected to hook viewers immediately';
    }
    sanitized[0].brollHint = '';
    sanitized[0]._priorityScore = 115;
  } else if (sanitized[0] && sanitized[0].template !== 'broll_placeholder') {
    sanitized[0]._priorityScore = Math.max(sanitized[0]._priorityScore, 115);
  }

  // Step 3: Closing punch (Final scene) — prioritize headline_card or progress_meter
  const lastIdx = sanitized.length - 1;
  if (lastIdx >= 2 && sanitized[lastIdx].scriptExcerpt) {
    if (sanitized[lastIdx].template === 'broll_placeholder') {
      const lastEval = evalsByIndex[lastIdx];
      const pmAlt = (lastEval?.candidates || []).find((c) => c.template === 'progress_meter');
      if (pmAlt) {
        sanitized[lastIdx].template = 'progress_meter';
        sanitized[lastIdx].props = { ...pmAlt.props };
        sanitized[lastIdx].aiReason = isTr
          ? 'Final kapanış hedefi → İlerleme Çubuğu (progress_meter) seçildi'
          : 'Closing punch → Progress Meter selected';
      } else {
        sanitized[lastIdx].template = 'headline_card';
        sanitized[lastIdx].props = buildHeadlineCardForSentence(sanitized[lastIdx].scriptExcerpt, {
          source: 'FINAL TAKEAWAY',
          badge: 'OUTRO',
          date: pickContextualKicker(sanitized[lastIdx].scriptExcerpt),
        });
        sanitized[lastIdx].aiReason = isTr
          ? 'Sert kapanış özeti → Küpür Kartı seçildi'
          : 'Strong closing takeaway → Headline Card selected';
      }
      sanitized[lastIdx].brollHint = '';
    }
    sanitized[lastIdx]._priorityScore = Math.max(sanitized[lastIdx]._priorityScore, 108);
  }

  // Step 4: Enforce strict headline_card quota (MAX 2 per video & <= 30% of graphic scenes!)
  const totalGraphicNow = sanitized.filter((s) => s.template !== 'broll_placeholder').length;
  const maxHeadlines = Math.min(2, Math.max(1, Math.floor(Math.max(3, totalGraphicNow) * 0.34)));
  const headlineIndices = sanitized
    .map((s, idx) => ({
      idx,
      priority: idx === lastIdx ? 120 : idx === 0 ? 110 : s._priorityScore,
    }))
    .filter((x) => sanitized[x.idx].template === 'headline_card')
    .sort((a, b) => b.priority - a.priority);

  if (headlineIndices.length > maxHeadlines) {
    const keepHl = new Set(headlineIndices.slice(0, maxHeadlines).map((x) => x.idx));
    for (const h of headlineIndices) {
      if (keepHl.has(h.idx)) continue;
      const sc = sanitized[h.idx];
      const localAlt = (evalsByIndex[h.idx]?.candidates || []).find(
        (c) =>
          c.template !== 'headline_card' &&
          ['stat_grid', 'versus_split', 'checklist_card', 'callout_zoom', 'process_flow', 'progress_meter'].includes(
            c.template
          )
      );
      if (localAlt) {
        sc.template = localAlt.template;
        sc.props = { ...localAlt.props };
        sc.aiReason = isTr
          ? `Küpür Kartı kotası (maks 2) → ${localAlt.aiReason}`
          : `Headline quota (max 2) → ${localAlt.aiReason}`;
      } else {
        sc.template = 'callout_zoom';
        sc.props = buildCalloutZoomForSentence(sc.scriptExcerpt, {
          sourceLabel: 'KEY EXCERPT',
          calloutNote: pickContextualKicker(sc.scriptExcerpt),
        });
        sc.aiReason = isTr
          ? 'Küpür Kartı kotası (maks 2) → Büyüteç Alıntı (callout_zoom) seçildi'
          : 'Headline quota (max 2) → Switched to Callout Zoom';
      }
    }
  }

  // Step 5: Cap graphic density to ~35%-55% (protecting opening hook & closing punch)
  const graphicIndices = sanitized
    .map((s, idx) => ({ idx, score: s._priorityScore, tpl: s.template }))
    .filter((x) => x.tpl !== 'broll_placeholder');

  if (graphicIndices.length > maxGraphics) {
    graphicIndices.sort((a, b) => b.score - a.score);
    const keepSet = new Set(graphicIndices.slice(0, maxGraphics).map((x) => x.idx));
    sanitized.forEach((s, idx) => {
      if (s.template !== 'broll_placeholder' && !keepSet.has(idx)) {
        s.template = 'broll_placeholder';
        s.props = {};
        s.aiReason = isTr
          ? 'Ritim ve görsel denge koruması → CapCut B-Roll alanı bırakıldı'
          : 'Visual pacing balance → CapCut B-roll slot';
        s.brollHint = evalsByIndex[idx]?.brollHint || generateBrollHint(s.scriptExcerpt, { isAutomotive, lang });
      }
    });
  }

  // Step 6: Long-gap prevention — NEVER leave > 16s of consecutive broll_placeholder silence!
  const MAX_BROLL_GAP_SEC = 16.0;
  let gapStart = -1;
  let gapDur = 0;

  const breakGapIfTooLong = (startIdx, endIdxExclusive) => {
    if (startIdx < 0 || endIdxExclusive <= startIdx) return;
    let curRunDur = 0;
    let runStart = startIdx;
    for (let k = startIdx; k < endIdxExclusive; k++) {
      curRunDur += Number(sanitized[k].durationSec) || 0;
      if (curRunDur > MAX_BROLL_GAP_SEC) {
        let bestIdx = Math.floor((runStart + k) / 2);
        let bestCand = null;
        let bestScore = -1;
        const hlCountNow = sanitized.filter((s) => s.template === 'headline_card').length;

        for (let m = runStart; m <= k; m++) {
          const prevT = m > 0 ? sanitized[m - 1].template : null;
          const nextT = m + 1 < sanitized.length ? sanitized[m + 1].template : null;
          const cands = evalsByIndex[m]?.candidates || [];
          const pick = cands.find(
            (c) =>
              c.template !== prevT &&
              c.template !== nextT &&
              (c.template !== 'headline_card' || hlCountNow < maxHeadlines)
          );
          if (pick && pick.score > bestScore) {
            bestScore = pick.score;
            bestIdx = m;
            bestCand = pick;
          }
        }

        const targetSc = sanitized[bestIdx];
        if (bestCand) {
          targetSc.template = bestCand.template;
          targetSc.props = { ...bestCand.props };
          targetSc.aiReason = isTr
            ? `Uzun B-Roll boşluğu kırıldı → ${bestCand.aiReason}`
            : `Long B-roll gap broken → ${bestCand.aiReason}`;
        } else {
          targetSc.template = 'callout_zoom';
          targetSc.props = buildCalloutZoomForSentence(targetSc.scriptExcerpt, {
            sourceLabel: 'STORY BEAT',
            calloutNote: pickContextualKicker(targetSc.scriptExcerpt),
          });
          targetSc.aiReason = isTr
            ? 'Uzun B-Roll boşluğu kırıldı → Büyüteç Alıntı (callout_zoom) eklendi'
            : 'Long B-roll gap broken → Callout Zoom inserted';
        }
        targetSc.brollHint = '';
        runStart = bestIdx + 1;
        curRunDur = 0;
        for (let r = runStart; r <= k; r++) {
          curRunDur += Number(sanitized[r].durationSec) || 0;
        }
      }
    }
  };

  for (let i = 0; i < sanitized.length; i++) {
    if (sanitized[i].template === 'broll_placeholder') {
      if (gapStart === -1) gapStart = i;
      gapDur += Number(sanitized[i].durationSec) || 0;
    } else {
      if (gapStart !== -1 && gapDur > MAX_BROLL_GAP_SEC) {
        breakGapIfTooLong(gapStart, i);
      }
      gapStart = -1;
      gapDur = 0;
    }
  }
  if (gapStart !== -1 && gapDur > MAX_BROLL_GAP_SEC) {
    breakGapIfTooLong(gapStart, sanitized.length);
  }

  // Step 7: Eliminate consecutive identical graphic templates
  for (let i = 1; i < sanitized.length; i++) {
    const prev = sanitized[i - 1];
    const cur = sanitized[i];
    if (cur.template !== 'broll_placeholder' && cur.template === prev.template) {
      const hlCountNow = sanitized.filter((s) => s.template === 'headline_card').length;
      const alt = (evalsByIndex[i]?.candidates || []).find(
        (c) =>
          c.template !== prev.template &&
          sanitized[i + 1]?.template !== c.template &&
          (c.template !== 'headline_card' || hlCountNow < maxHeadlines)
      );
      if (alt) {
        cur.template = alt.template;
        cur.props = { ...alt.props };
        cur.aiReason = isTr ? `${alt.aiReason} (çeşitlilik dengesi)` : `${alt.aiReason} (variety balance)`;
      } else {
        cur.template = 'broll_placeholder';
        cur.props = {};
        cur.aiReason = isTr
          ? 'Ardışık aynı grafik önlendi → CapCut B-Roll alanı bırakıldı'
          : 'Consecutive duplicate prevented → CapCut B-roll slot';
        cur.brollHint = evalsByIndex[i]?.brollHint || generateBrollHint(cur.scriptExcerpt, { isAutomotive, lang });
      }
    }
  }

  // Step 8: Split overlong (> 6.0s) graphic scenes so animations never freeze on screen
  const cleaned = sanitized.map(({ _priorityScore, ...rest }) => rest);
  const paced = splitOverlongGraphicScenes(cleaned, 6.0, 5.0, { isAutomotive, lang });

  // Step 9: Strictly alternate themes ("dark_slate" <-> "newsprint") AND vary cameraMove across sequential graphics
  let graphicCounter = 0;
  for (const sc of paced) {
    if (sc.template === 'broll_placeholder') {
      if (!sc.brollHint) {
        sc.brollHint = generateBrollHint(sc.scriptExcerpt, { isAutomotive, lang });
      }
      continue;
    }
    const assignedTheme = graphicCounter % 2 === 0 ? 'dark_slate' : 'newsprint';
    const assignedCam = CAMERA_MOVES[graphicCounter % CAMERA_MOVES.length];
    sc.props = {
      ...(sc.props || {}),
      theme: assignedTheme,
      cameraMove: sc.props?.cameraMove && ALLOWED_CAMERA_MOVES.has(sc.props.cameraMove) ? sc.props.cameraMove : assignedCam,
    };
    if (graphicCounter > 0) {
      const prevGfx = paced.slice(0, paced.indexOf(sc)).reverse().find((x) => x.template !== 'broll_placeholder');
      if (prevGfx && prevGfx.props?.cameraMove === sc.props.cameraMove) {
        sc.props.cameraMove = CAMERA_MOVES[(CAMERA_MOVES.indexOf(sc.props.cameraMove) + 1) % CAMERA_MOVES.length];
      }
    }
    graphicCounter++;
  }

  // Step 10: Selective 2D Sheep Mascot Budget (~35%–45% of total scenes, on punchy graphic moments only)
  const gfxList = paced.filter((s) => s.template !== 'broll_placeholder');
  if (gfxList.length > 0) {
    const minMascots = Math.min(gfxList.length, Math.max(1, Math.floor(paced.length * 0.35)));
    const maxMascots = Math.min(gfxList.length, Math.max(minMascots, Math.round(paced.length * 0.45)));

    let withMascot = gfxList.filter((s) => s.props?.mascot?.pose && s.props.mascot.pose !== 'none');

    // Trim if AI over-assigned mascot beyond 45% budget
    if (withMascot.length > maxMascots) {
      const keep = new Set(withMascot.slice(0, maxMascots));
      for (const s of withMascot) {
        if (!keep.has(s)) delete s.props.mascot;
      }
      withMascot = gfxList.filter((s) => s.props?.mascot?.pose && s.props.mascot.pose !== 'none');
    }

    // Top up to ~35-42% on the most reactive graphic scenes when sparse (or in local fallback mode)
    if (withMascot.length < minMascots) {
      const targetCount = Math.min(maxMascots, Math.max(minMascots, Math.round(paced.length * 0.4)));
      const candidates = gfxList.filter((s) => !s.props?.mascot?.pose || s.props.mascot.pose === 'none');
      // Prioritize reaction-heavy templates first
      const rankTpl = (t) =>
        t === 'progress_meter' || t === 'stat_grid' || t === 'spectrum_gauge'
          ? 3
          : t === 'callout_zoom' || t === 'versus_split' || t === 'rolling_counter'
            ? 2
            : 1;
      candidates.sort((a, b) => rankTpl(b.template) - rankTpl(a.template));
      for (const sc of candidates) {
        if (withMascot.length >= targetCount) break;
        sc.props.mascot = inferMascotReaction(sc, lang);
        withMascot.push(sc);
      }
    }

    // Prevent identical mascot pose on consecutive graphic scenes
    let prevPose = null;
    const altPoses = ['skeptical', 'curious', 'working', 'fleeced', 'panic'];
    for (const sc of gfxList) {
      if (!sc.props?.mascot?.pose) continue;
      if (sc.props.mascot.pose === prevPose) {
        const nextPose = altPoses.find((p) => p !== prevPose) || 'skeptical';
        sc.props.mascot.pose = nextPose;
        if (nextPose === 'curious') sc.props.mascot.anchor = 'bottom-left';
      }
      prevPose = sc.props.mascot.pose;
    }
  }

  return paced;
}

/**
 * Priority 2: Advanced Bilingual (EN default + TR) Local Scoring Auto-Director (All 13 Templates).
 */
function runLocalAutoDirector(scenes, availableLogos = [], lang = 'en') {
  const fullScript = scenes.map((s) => s.scriptExcerpt || '').join(' ');
  const isAutomotive = isAutomotiveContext(fullScript);
  const evals = scenes.map((sc) => evaluateSceneLocally(sc, availableLogos, { isAutomotive, fullScript, lang }));
  const total = scenes.length;
  const maxGraphics = total <= 2 ? 1 : Math.max(2, Math.min(total - 1, Math.round(total * 0.52)));

  const ranked = evals
    .map((ev, idx) => ({ idx, ev, best: ev.best, score: ev.best ? ev.best.score : -1 }))
    .filter((r) => r.best && r.score >= 54)
    .sort((a, b) => b.score - a.score);

  const chosenMap = new Map();
  let hlCount = 0;
  for (const r of ranked) {
    if (chosenMap.size >= maxGraphics) break;
    const prevTpl = chosenMap.get(r.idx - 1)?.template || null;
    const nextTpl = chosenMap.get(r.idx + 1)?.template || null;
    const validPick = (r.ev.candidates || []).find(
      (c) =>
        c.score >= 54 &&
        c.template !== prevTpl &&
        c.template !== nextTpl &&
        (c.template !== 'headline_card' || hlCount < 2)
    );
    if (validPick) {
      chosenMap.set(r.idx, validPick);
      if (validPick.template === 'headline_card') hlCount++;
    }
  }

  const rawPlanned = scenes.map((sc, idx) => {
    const pick = chosenMap.get(idx);
    if (pick) {
      return {
        ...sc,
        template: pick.template,
        props: pick.props,
        aiReason: pick.aiReason,
        brollHint: '',
        _priorityScore: pick.score,
      };
    }
    const ev = evals[idx];
    return {
      ...sc,
      template: 'broll_placeholder',
      props: {},
      aiReason: ev.placeholderReason,
      brollHint: ev.brollHint,
      _priorityScore: 0,
    };
  });

  return enforceDirectorGuardrails(rawPlanned, evals, { isAutomotive, fullScript, lang });
}

/**
 * Priority 1: Gemini Flash LLM Auto-Director V2 (All 13 Templates + Quota + Pacing + CapCut brollHint).
 */
async function runGeminiAutoDirector(scenes, availableLogos = [], apiKey, lang = 'en') {
  const isTr = lang === 'tr';
  const models = ['gemini-3-flash-preview', 'gemini-3.1-flash-lite', 'gemini-flash-latest'];
  const fullScript = scenes.map((s) => s.scriptExcerpt || '').join(' ');
  const isAutomotive = isAutomotiveContext(fullScript);
  const curYear = getCurrentYearStr();

  const sceneSummary = scenes.map((s, idx) => ({
    index: idx,
    id: s.id,
    startSec: s.startSec,
    endSec: s.endSec,
    durationSec: s.durationSec,
    text: s.scriptExcerpt || '',
  }));

  const reasonLangInstruction = isTr
    ? 'Her sahne için 1 kısa satırlık Türkçe "aiReason" ve her "broll_placeholder" için somut Türkçe "brollHint" yaz.'
    : 'Write a concise 1-line English "aiReason" for every scene and a concrete, actionable English "brollHint" for every "broll_placeholder" scene (e.g. "Screen recording: close-up of 55 followers on profile + empty inbox").';

  const prompt = `You are a broadcast-grade YouTube documentary art director (Vox / Johnny Harris / MagnatesMedia level, "AI Director V2").
Analyze the timed voiceover scenes below (may be English, Turkish, or any language) and select the strongest visual storytelling beat for a CapCut Base Track from 13 editorial templates.

AVAILABLE 14 TEMPLATES (broll_placeholder + 13 Infographics):
0. "broll_placeholder": props: {} — Clean dark matte canvas for CapCut B-roll/meme overlays. MUST include a concrete "brollHint".
1. "rolling_counter": Single hero number. props: { "fromValue": 0, "toValue": <num>, "prefix": "$/€ or empty", "suffix": "+/%/K or empty", "decimals": 0, "topBadge": "<short label>", "accentColor": "#E5A93C"|"#D93829", "icon": "none"|"car"|"money"|"warning"|"target" }
   - CRITICAL: If toValue === 0, fromValue MUST be 0 (NEVER count down from a positive number!).
2. "stat_grid": 2-4 heterogeneous metrics in one clean board (e.g. 55 Followers + $0 Made). props: { "title": "SHORT TITLE", "items": [{ "label": "FOLLOWERS", "value": 55, "prefix": "", "suffix": "", "decimals": 0, "highlight": false }, ...] }
3. "progress_meter": Current vs target budget/goal ($0 / $10,000). props: { "title": "WEDDING FUND", "current": 0, "target": 10000, "prefix": "$", "suffix": "", "subtitle": "SHORT NOTE", "milestones": [] }
4. "versus_split": Topic-agnostic 2-column idea/strategy contrast (no brand logos required). props: { "title": "SHORT TITLE", "left": { "heading": "USUAL WAY", "points": ["Take A Loan", "Beg Sponsors"], "tone": "negative" }, "right": { "heading": "THIS WAY", "points": ["AI Tools", "Web Apps"], "tone": "positive" } }
5. "checklist_card": Rules / steps card (2-5 short items). props: { "title": "THE RULES", "subtitle": "", "items": [{ "text": "No Bank Loans", "status": "cross" }, { "text": "All Public", "status": "check" }] }
6. "process_flow": System / workflow diagram (A -> B -> C -> D). props: { "title": "THE SYSTEM", "steps": [{ "label": "IDEA", "sublabel": "Daily", "highlight": false }, ...] }
7. "callout_zoom": Document / quote / rule magnifier (yellow highlighter + red arrow). props: { "sourceLabel": "RULE #01", "contextTop": "", "highlightQuote": "<max 10-12 words>", "contextBottom": "", "calloutNote": "SHORT NOTE" }
8. "line_chart": Time-series rise/drop curve (3-8 points). props: { "title": "TREND", "prefix": "$", "suffix": "", "points": [{ "label": "DAY 1", "value": 0 }, ...], "highlightIndex": 3, "highlightLabel": "GOAL" }
9. "spectrum_gauge": Risk / odds / difficulty / score needle (0-100). props: { "title": "FAILURE RISK", "leftLabel": "LOW", "rightLabel": "HIGH", "value": 80, "valueDisplay": "HIGH RISK", "zone": "low"|"mid"|"high" }
10. "timeline_strip": Years or day/week challenge strip. props: { "title": "30-DAY CHALLENGE", "endVariant": "goal"|"danger"|"neutral", "nodes": [{ "year": "DAY 1", "value": "$0", "label": "START", "critical": false }, ...] }
11. "brand_vs": ONLY when comparing >= 2 distinct real brands. props: { "title": "BMW VS TOYOTA", "left": { "logo": "", "brand": "BMW", "metricLabel": "", "metricValue": "", "barPercent": "", "color": "#D93829" }, "right": { ... } }
12. "bar_chart": ONLY when comparing 2-4 values sharing the EXACT SAME UNIT. props: { "title": "COMPARISON", "prefix": "$", "suffix": "", "decimals": 0, "bars": [{ "label": "A", "value": 100, "highlight": true }, ...] }
13. "headline_card": Editorial clipping card (QUOTA: MAX 2 PER VIDEO!). props: { "source": "THE GOAL", "date": "DAY 01", "badge": "START", "headline": "<short headline>", "highlightText": "<2-4 words>" }

AVAILABLE LOCAL LOGOS: ${JSON.stringify(availableLogos)}

CRITICAL DIRECTOR RULES:
1. headline_card QUOTA: Use AT MOST 2 "headline_card" scenes per video! Actively distribute "callout_zoom", "checklist_card", "versus_split", "process_flow", "stat_grid", "progress_meter", and "spectrum_gauge".
2. NEVER HALLUCINATE "2024": Do not invent years in badges/dates unless explicitly spoken; use contextual tags like "DAY 01", "THE GOAL", "REALITY", "THE PLAN", "EPISODE 01". If a year is truly required, use current year ${curYear}.
3. UNIT SAFETY: Never mix different units (e.g. followers + dollars) in "bar_chart" — use "stat_grid" instead.
4. ZERO COUNTER: If target is 0, set "fromValue": 0 and "toValue": 0.
5. NO LONG GAPS: Never leave > 15s of continuous "broll_placeholder". Scene #1 (00:00) MUST open with a strong graphic; final scene should close strongly ("headline_card" or "progress_meter").
6. MINIMAL TEXT: Max 2-4 words per bullet/label.
7. VARIETY: Target 40%-55% graphic density, zero consecutive identical templates; alternate "theme" ("dark_slate"|"newsprint") and vary "cameraMove" ("zoom_in"|"zoom_out"|"pan_left"|"pan_right").
8. TOPIC-AGNOSTIC VISUALS: Never use "icon": "car" on non-automotive videos; use "endVariant": "goal" for goal/challenge narratives.
9. 2D SHEEP MASCOT (SELECTIVE — ~35%-45% OF TOTAL SCENES):
   - Do NOT put the mascot on every scene! Attach optional "mascot" inside "props" ONLY on punchy reaction/data graphic moments (~35%-45% of total scenes; never on "broll_placeholder"):
     "mascot": { "pose": "skeptical"|"working"|"curious"|"panic"|"fleeced", "anchor": "bottom-right"|"bottom-left", "scale": 0.32, "note": "<dry 2-4 word editorial margin note in ${isTr ? 'Turkish' : 'English'}>", "enterDelaySec": 0.25 }
   - Pose guide: error/crash/crisis -> "panic"; $0 budget/loss/failed result -> "fleeced"; weird stat/evidence/rule -> "curious" (prefer "bottom-left"); skeptical claim/contrast -> "skeptical"; building/testing/AI process -> "working".
10. LANGUAGE: ${reasonLangInstruction}

SCENES:
${JSON.stringify(sceneSummary, null, 2)}

Reply strictly in JSON:
{ "scenes": [{ "id": "scene_01", "template": "...", "props": {}, "aiReason": "...", "brollHint": "..." }] }`;

  let lastErr = null;
  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 40000);
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            temperature: 0.32,
          },
        }),
      });
      clearTimeout(timer);

      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        lastErr = new Error(`Gemini ${model} HTTP ${res.status}: ${errBody.slice(0, 180)}`);
        continue;
      }

      const data = await res.json();
      const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      const cleanedJson = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
      const parsed = JSON.parse(cleanedJson);
      const aiList = Array.isArray(parsed?.scenes) ? parsed.scenes : null;
      if (!aiList || aiList.length === 0) {
        lastErr = new Error(`Gemini ${model} returned empty scenes.`);
        continue;
      }

      const localEvals = scenes.map((sc) => evaluateSceneLocally(sc, availableLogos, { isAutomotive, fullScript, lang }));
      const merged = scenes.map((sc, idx) => {
        const match = aiList.find((x) => x.id === sc.id) || aiList[idx] || {};
        const tpl = ALLOWED_TEMPLATES.has(match.template) ? match.template : 'broll_placeholder';
        return {
          ...sc,
          template: tpl,
          props: tpl === 'broll_placeholder' ? {} : match.props && typeof match.props === 'object' ? match.props : {},
          aiReason: String(match.aiReason || '').trim(),
          brollHint: tpl === 'broll_placeholder' ? String(match.brollHint || '').trim() : '',
          _priorityScore: localEvals[idx]?.best?.score || 76,
        };
      });

      const guarded = enforceDirectorGuardrails(merged, localEvals, { isAutomotive, fullScript, lang });
      return { scenes: guarded, model };
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
    }
  }

  throw lastErr || new Error('Gemini API unreachable.');
}

// ============================================================================
// CAPCUT EDIT GUIDE EXPORTERS (.md & .srt)
// ============================================================================

function formatMmSs(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

function formatSrtTime(sec) {
  const totalMs = Math.max(0, Math.round((Number(sec) || 0) * 1000));
  const hrs = Math.floor(totalMs / 3600000);
  const mins = Math.floor((totalMs % 3600000) / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function buildEditGuideMarkdown(project, lang = 'en') {
  const isTr = (lang || project?.uiLang) === 'tr';
  const scenes = Array.isArray(project?.scenes) ? project.scenes : [];
  const title = project?.title || project?.id || 'Base Track';
  const dur = Number(project?.durationSec || 0).toFixed(2);
  const gfxCount = scenes.filter((s) => s.template && s.template !== 'broll_placeholder').length;
  const brollScenes = scenes.filter((s) => !s.template || s.template === 'broll_placeholder');

  const lines = isTr
    ? [
        `# CapCut Kurgu Rehberi — ${title}`,
        '',
        `- **Proje ID:** \`${project?.id || ''}\``,
        `- **Toplam Süre:** ${dur} sn`,
        `- **Sahne Dağılımı:** ${scenes.length} sahne (${gfxCount} İnfografik · ${brollScenes.length} CapCut B-Roll / Meme alanı)`,
        `- **AI Yönetmen:** ${project?.directorMeta?.engineLabel || 'AI Yönetmen'}`,
        '',
        '## 1. CapCut Üst Katman B-Roll & Meme Listesi',
        '',
        '| Zaman | Süre | Sahne Sözleri | CapCut B-Roll / Meme Önerisi |',
        '| --- | --- | --- | --- |',
      ]
    : [
        `# CapCut Edit Guide — ${title}`,
        '',
        `- **Project ID:** \`${project?.id || ''}\``,
        `- **Total Duration:** ${dur}s`,
        `- **Scene Breakdown:** ${scenes.length} scenes (${gfxCount} Infographics · ${brollScenes.length} CapCut B-Roll / Meme slots)`,
        `- **AI Director:** ${project?.directorMeta?.engineLabel || 'AI Director'}`,
        '',
        '## 1. CapCut Overlay B-Roll & Meme Checklist',
        '',
        '| Time | Duration | Spoken Line | CapCut B-Roll / Meme Suggestion |',
        '| --- | --- | --- | --- |',
      ];

  for (const sc of brollScenes) {
    const range = `${formatMmSs(sc.startSec)} – ${formatMmSs(sc.endSec)}`;
    const d = `${Number(sc.durationSec || 0).toFixed(1)}s`;
    const quote = String(sc.scriptExcerpt || '').replace(/\|/g, '/').trim();
    const hint = String(sc.brollHint || generateBrollHint(sc.scriptExcerpt, { lang: isTr ? 'tr' : 'en' }))
      .replace(/\|/g, '/')
      .trim();
    lines.push(`| \`${range}\` | ${d} | ${quote || '—'} | ${hint} |`);
  }

  lines.push(
    '',
    isTr ? '## 2. Tam Zaman Çizelgesi (Tüm Sahneler)' : '## 2. Full Timeline Breakdown (All Scenes)',
    ''
  );
  lines.push(
    isTr
      ? '| # | Zaman | Şablon | Tema / Kamera | Sözler / Not |'
      : '| # | Time | Template | Theme / Camera | Script / Note |'
  );
  lines.push('| --- | --- | --- | --- | --- |');
  scenes.forEach((sc, idx) => {
    const range = `${formatMmSs(sc.startSec)} – ${formatMmSs(sc.endSec)}`;
    const isBroll = !sc.template || sc.template === 'broll_placeholder';
    const meta = isBroll ? 'CapCut B-Roll' : `${sc.props?.theme || 'dark_slate'} · ${sc.props?.cameraMove || 'zoom_in'}`;
    const note = isBroll
      ? `B-Roll: ${sc.brollHint || generateBrollHint(sc.scriptExcerpt, { lang: isTr ? 'tr' : 'en' })}`
      : sc.scriptExcerpt || sc.aiReason || '';
    lines.push(
      `| ${idx + 1} | \`${range}\` | \`${sc.template || 'broll_placeholder'}\` | ${meta} | ${String(note).replace(/\|/g, '/')} |`
    );
  });

  lines.push('');
  return lines.join('\n');
}

export function buildEditGuideSrt(project, lang = 'en') {
  const safeLang = (lang || project?.uiLang) === 'tr' ? 'tr' : 'en';
  const scenes = Array.isArray(project?.scenes) ? project.scenes : [];
  const blocks = [];
  scenes.forEach((sc, idx) => {
    const start = formatSrtTime(sc.startSec);
    const end = formatSrtTime(Math.max(Number(sc.startSec || 0) + 0.2, Number(sc.endSec || 0)));
    const isBroll = !sc.template || sc.template === 'broll_placeholder';
    const line1 = isBroll
      ? `[B-ROLL] ${sc.brollHint || generateBrollHint(sc.scriptExcerpt, { lang: safeLang })}`
      : `[GFX: ${sc.template}] (${sc.props?.theme || 'dark_slate'})`;
    const line2 = String(sc.scriptExcerpt || '').trim();
    blocks.push(`${idx + 1}\n${start} --> ${end}\n${line1}${line2 ? `\n${line2}` : ''}`);
  });
  return `${blocks.join('\n\n')}\n`;
}

/**
 * Main Auto-Director V2 entrypoint (EN default + TR, 13 Templates):
 * - Priority 1: Gemini Flash API if GEMINI_API_KEY is configured in .env
 * - Priority 2: Advanced Bilingual Local Multi-Signal Scoring Director (automatic fallback)
 */
export async function planBaseTrackWithDirector({
  scenes = [],
  availableLogos = ['bmw', 'ford', 'toyota'],
  lang = 'en',
  onLog = () => {},
} = {}) {
  const safeLang = lang === 'tr' ? 'tr' : 'en';
  const isTr = safeLang === 'tr';

  if (!Array.isArray(scenes) || scenes.length === 0) {
    return {
      scenes: [],
      directorMeta: {
        engine: 'local',
        engineLabel: isTr ? 'Yerel Akıllı Motor (TR/EN)' : 'Local Smart Engine (EN/TR)',
        graphicCount: 0,
        sceneCount: 0,
        graphicRatioPct: 0,
        lang: safeLang,
        plannedAt: new Date().toISOString(),
      },
    };
  }

  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  let plannedScenes = null;
  let engine = 'local';
  let engineLabel = isTr ? 'Yerel Akıllı Motor (TR/EN)' : 'Local Smart Engine (EN/TR)';
  let fallbackReason = null;

  if (apiKey) {
    try {
      onLog(
        isTr
          ? '[AI Yönetmen V2] Gemini Flash ile 13 şablonlu bağlamsal planlama yapılıyor...'
          : '[AI Director V2] Planning 13 editorial templates with Gemini Flash...'
      );
      const res = await runGeminiAutoDirector(scenes, availableLogos, apiKey, safeLang);
      plannedScenes = res.scenes;
      engine = 'gemini';
      engineLabel = `Gemini Flash (${res.model})`;
      onLog(
        isTr
          ? `[AI Yönetmen V2] ${engineLabel} planı başarıyla üretti.`
          : `[AI Director V2] Plan generated successfully via ${engineLabel}.`
      );
    } catch (err) {
      fallbackReason = err.message;
      onLog(
        isTr
          ? `[AI Yönetmen V2] Gemini erişilemedi (${err.message}) → Yerel Akıllı Motor devreye alındı.`
          : `[AI Director V2] Gemini unavailable (${err.message}) → Falling back to Local Smart Engine.`
      );
    }
  }

  if (!plannedScenes) {
    plannedScenes = runLocalAutoDirector(scenes, availableLogos, safeLang);
    engine = 'local';
    engineLabel = isTr
      ? fallbackReason
        ? 'Yerel Akıllı Motor (TR/EN Fallback)'
        : 'Yerel Akıllı Motor (TR/EN)'
      : fallbackReason
        ? 'Local Smart Engine (EN/TR Fallback)'
        : 'Local Smart Engine (EN/TR)';
  }

  const graphicCount = plannedScenes.filter((s) => s.template !== 'broll_placeholder').length;
  const graphicRatioPct = Math.round((graphicCount / plannedScenes.length) * 100);

  return {
    scenes: plannedScenes,
    directorMeta: {
      engine,
      engineLabel,
      graphicCount,
      sceneCount: plannedScenes.length,
      graphicRatioPct,
      lang: safeLang,
      fallbackReason,
      plannedAt: new Date().toISOString(),
    },
  };
}
