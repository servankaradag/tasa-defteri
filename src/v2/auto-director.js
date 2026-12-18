import fetch from 'node-fetch';
import { ALLOWED_ICON_SET, ICON_NAMES, sanitizeIconName } from './template/icon-registry.js';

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
  'kinetic_beat',
  'code_window',
  'browser_card',
  'social_toast',
]);

export { ALLOWED_ICON_SET, ICON_NAMES, sanitizeIconName };

export const ALLOWED_DENSITIES = new Set(['balanced', 'high', 'full']);
export const TEMPLATE_COOLDOWN = 3;

const ALLOWED_ICONS = new Set(['none', 'car', 'money', 'warning', 'target']);
const ALLOWED_END_VARIANTS = new Set(['goal', 'danger', 'neutral']);
const CAMERA_MOVES = ['zoom_in', 'zoom_out', 'pan_left', 'pan_right'];
const ALLOWED_CAMERA_MOVES = new Set(CAMERA_MOVES);
const ALLOWED_ACCENT_STYLES = new Set(['hand_circle', 'highlighter', 'underline', 'bracket']);
const ALLOWED_LAYOUTS = new Set(['centered', 'split_left', 'split_right']);
const ALLOWED_MASCOT_POSES = new Set(['none', 'skeptical', 'working', 'curious', 'panic', 'fleeced']);
const ALLOWED_MASCOT_ANCHORS = new Set(['bottom-right', 'bottom-left']);

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'if', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from',
  'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do', 'does', 'did',
  'it', 'its', 'this', 'that', 'these', 'those', 'i', 'me', 'my', 'we', 'our', 'you', 'your', 'they',
  'their', 'he', 'she', 'him', 'her', 'so', 'just', 'very', 'really', 'only', 'also', 'too', 'as',
  'into', 'about', 'then', 'than', 'when', 'while', 'where', 'how', 'what', 'who', 'which', 'will',
  'would', 'could', 'should', 'can', 'may', 'might', 'not', 'no', 'yes', 'all', 'any', 'some', 'more',
  'most', 'much', 'many', 'up', 'out', 'off', 'over', 'down', 'here', 'there', 'now', 'still', 'even',
  've', 'veya', 'ama', 'fakat', 'ancak', 'bir', 'bu', 'şu', 'o', 'de', 'da', 'ki', 'mi', 'mı', 'mu',
  'mü', 'ile', 'için', 'gibi', 'daha', 'çok', 'en', 'ben', 'sen', 'biz', 'siz', 'onlar', 'her', 'hiç',
  'olan', 'olarak', 'diye', 'kadar', 'sonra', 'önce', 'şimdi', 'artık', 'sadece', 'yani', 'çünkü',
]);

export function normalizeDensity(raw) {
  const v = String(raw || '').trim().toLowerCase();
  if (ALLOWED_DENSITIES.has(v)) return v;
  return 'full';
}

function getDensityBounds(total, density) {
  const d = normalizeDensity(density);
  if (d === 'full') {
    return { min: total, target: total, max: total, allowBroll: false };
  }
  if (d === 'high') {
    const target = Math.max(1, Math.min(total, Math.round(total * 0.75)));
    const min = Math.max(1, Math.min(total, Math.floor(total * 0.7)));
    const max = Math.max(target, Math.min(total, Math.ceil(total * 0.82)));
    return { min, target, max, allowBroll: true };
  }
  // balanced (~45%)
  const target = total <= 2 ? 1 : Math.max(2, Math.min(total - 1, Math.round(total * 0.45)));
  const min = total <= 2 ? 1 : Math.max(1, Math.floor(total * 0.38));
  const max = total <= 2 ? 1 : Math.max(target, Math.min(total - 1, Math.round(total * 0.52)));
  return { min, target, max, allowBroll: true };
}

/**
 * Infers a dry, editorial sheep mascot reaction (pose + short 2-4 word EN/TR margin note)
 * strictly from scene context & template. Only used when autoMascot === true.
 */
function inferMascotReaction(scene, lang = 'en') {
  const isTr = lang === 'tr';
  const text = String(scene?.scriptExcerpt || '').trim();
  const lower = text.toLocaleLowerCase('tr-TR');
  const tpl = scene?.template || '';
  const props = scene?.props || {};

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

function extractContentWords(text) {
  return String(text || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/[^a-z0-9çğıöşü.$%-]+/gi, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^[.,!?;:'"()-]+|[.,!?;:'"()-]+$/g, ''))
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

function toTitlePhrase(text, maxWords = 3, maxChars = 26) {
  const clean = shortenLabel(text, maxWords, maxChars);
  if (!clean) return '';
  return clean.replace(/\b([a-zA-Z])(\w*)/g, (_, first, rest) => `${first.toUpperCase()}${rest}`);
}

function extractShortTitleFromSentence(text, maxWords = 3) {
  const words = String(text || '')
    .replace(/["""''.,!?;:()[\]]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const meaningful = words.filter((w) => w.length >= 2 && !STOPWORDS.has(w.toLocaleLowerCase('tr-TR')));
  const pick = (meaningful.length >= 2 ? meaningful : words).slice(0, maxWords);
  return shortenLabel(pick.join(' ').toUpperCase(), maxWords, 28) || 'KEY POINT';
}

/**
 * Splits a sentence into real, grounded clause fragments (strictly from the sentence itself).
 */
function extractGroundedClauses(text, maxItems = 4) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return [];

  // Split by natural clause delimiters: comma, semicolon, colon, em-dash, or conjunctions
  const rawParts = clean
    .split(/(?:[,;:—–]|\s+(?:and|or|but|then|instead of|while|versus|vs\.?|ve|veya|ama|fakat|sonra)\s+)/i)
    .map((p) => p.replace(/^["'“”‘’(\s]+|["'“”‘’).!?;:\s]+$/g, '').trim())
    .filter((p) => p.split(/\s+/).filter(Boolean).length >= 2);

  if (rawParts.length >= 2) {
    return rawParts.slice(0, maxItems).map((p) => shortenLabel(p, 4, 30));
  }

  // Fallback: chunk the sentence's own words cleanly into 2-3 balanced short segments
  const words = clean.replace(/[.!?]+$/, '').split(/\s+/).filter(Boolean);
  if (words.length <= 4) return [shortenLabel(clean, 4, 30)];
  const count = Math.min(maxItems, words.length >= 10 ? 3 : 2);
  const perChunk = Math.ceil(words.length / count);
  const chunks = [];
  for (let i = 0; i < words.length; i += perChunk) {
    const seg = words.slice(i, i + perChunk).join(' ');
    if (seg) chunks.push(shortenLabel(seg, 4, 30));
  }
  return chunks;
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
    'crisis', 'recall', 'fire', 'crash', 'warning', 'danger', 'scandal', 'lawsuit', 'bankrupt',
    'collapse', 'fail', 'broken', 'bug', 'error', 'kriz', 'yangın', 'tehlike', 'uyarı',
    'geri çağır', 'çöküş', 'skandal', 'felaket', 'yasak', 'hata',
  ];
  return dangerWords.some((w) => lower.includes(w));
}

function isGoalTone(text) {
  const lower = String(text || '').toLocaleLowerCase('tr-TR');
  const goalWords = [
    'goal', 'target', 'fund', 'challenge', 'build', 'grow', 'growth', 'launch', 'roadmap',
    'milestone', 'wedding', 'experiment', 'hedef', 'büyüme', 'meydan okuma', 'plan', 'başarı', 'kazan',
  ];
  return goalWords.some((w) => lower.includes(w));
}

function sanitizeContextualDate(rawDate, excerpt = '', fullScript = '') {
  const val = String(rawDate || '').trim();
  const scriptYears = new Set(extractYearsFromSentence(fullScript || excerpt).map(String));
  if (/^(19|20)\d{2}$/.test(val)) {
    if (scriptYears.has(val)) return val;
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
  if (l.includes('goal') || l.includes('fund') || l.includes('hedef')) return 'THE GOAL';
  if (l.includes('plan') || l.includes('30 days') || l.includes('next ')) return 'THE PLAN';
  if (l.includes('zero') || l.includes('right now') || l.includes('reality') || l.includes('gerçek')) return 'REALITY';
  return extractShortTitleFromSentence(excerpt, 2);
}

function extractMetricsFromSentence(sentence) {
  const s = String(sentence || '');
  const found = [];

  // 1) Currency digits: "$10,000", "$500", "€2,000", "$10K", "$1.5M", "$0", "$10.50"
  const currDigitRx = /([€£$])\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(k|m|b|milyar|billion|milyon|million|bin|thousand)?\b/gi;
  let m;
  while ((m = currDigitRx.exec(s)) !== null) {
    const prefix = m[1];
    const unit = (m[3] || '').toLowerCase();
    const cleanedNum = m[2].replace(/,/g, '');
    const rawNum = Number(cleanedNum);
    if (!Number.isFinite(rawNum)) continue;
    let mult = 1;
    if (unit === 'b' || unit === 'milyar' || unit === 'billion') mult = 1_000_000_000;
    else if (unit === 'm' || unit === 'milyon' || unit === 'million') mult = 1_000_000;
    else if (unit === 'k' || unit === 'bin' || unit === 'thousand') mult = 1_000;
    const val = mult > 1 ? Math.round(rawNum * mult) : rawNum;
    const isInt = Number.isInteger(val);
    found.push({
      toValue: val,
      prefix,
      suffix: '',
      decimals: isInt ? 0 : 2,
      unitType: 'currency',
      metricKey: `currency:${val}`,
      shortLabel: formatShortNumber(val, prefix),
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
        metricKey: 'currency:0',
        shortLabel: '$0',
        badge: 'CURRENT',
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
    const unitType = isDollar || isEuro ? 'currency' : noun || 'count';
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
        unitType,
        metricKey: `${unitType}:${toValue}`,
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
    const unitType = isDollar ? 'currency' : 'count';
    if (!found.some((f) => f.toValue === toValue)) {
      found.push({
        toValue,
        prefix,
        suffix: '',
        decimals: 0,
        unitType,
        metricKey: `${unitType}:${toValue}`,
        shortLabel: formatShortNumber(toValue, prefix),
        badge: '',
        raw: m[0],
        kind: 'scaled',
      });
    }
  }

  // 4) Percentages: "%85" or "85%" or "55.0%"
  const pctRx = /%\s*(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*%/g;
  while ((m = pctRx.exec(s)) !== null) {
    const val = Number((m[1] || m[2]).replace(',', '.'));
    if (Number.isFinite(val) && val >= 0) {
      const isInt = Number.isInteger(val);
      found.push({
        toValue: isInt ? val : Number(val.toFixed(1)),
        prefix: '',
        suffix: '%',
        decimals: isInt ? 0 : 1,
        unitType: 'percent',
        metricKey: `percent:${val}`,
        shortLabel: `${val}%`,
        badge: '',
        raw: m[0],
        kind: 'percent',
      });
    }
  }

  // 5) Contextual numeric stats like "55 followers", "120 users", "100 dollars", "13 templates"
  const unitStatRx =
    /\b(\d+(?:[.,]\d{3})*)\s+(followers?|subscribers?|subs|users?|customers?|clients?|views?|downloads?|dollars?|dolar|euros?|lira|projects?|tools?|ideas?|companies|brands|templates?|scenes?|seconds?|minutes?|hours?|days?|weeks?|months?|takipçi|abone|kullanıcı|müşteri|proje|araç|şablon|sahne|saniye)\b/gi;
  while ((m = unitStatRx.exec(s)) !== null) {
    const num = Number(m[1].replace(/[.,]/g, ''));
    const noun = m[2].toLowerCase();
    if (!Number.isFinite(num) || num <= 0) continue;
    const isDollar = noun.startsWith('dollar') || noun === 'dolar';
    const isEuro = noun.startsWith('euro');
    const prefix = isDollar ? '$' : isEuro ? '€' : '';
    const badgeMap = {
      follower: 'FOLLOWERS', followers: 'FOLLOWERS',
      subscriber: 'SUBSCRIBERS', subscribers: 'SUBSCRIBERS', subs: 'SUBSCRIBERS',
      user: 'USERS', users: 'USERS',
      customer: 'CUSTOMERS', customers: 'CUSTOMERS',
      view: 'VIEWS', views: 'VIEWS',
      project: 'PROJECTS', projects: 'PROJECTS',
      template: 'TEMPLATES', templates: 'TEMPLATES',
      scene: 'SCENES', scenes: 'SCENES',
      second: 'SECONDS', seconds: 'SECONDS',
      minute: 'MINUTES', minutes: 'MINUTES',
      day: 'DAYS', days: 'DAYS',
      takipçi: 'FOLLOWERS', abone: 'SUBSCRIBERS', kullanıcı: 'USERS', proje: 'PROJECTS',
    };
    const badge = badgeMap[noun] || (isDollar ? 'USD' : noun.toUpperCase());
    const unitType = isDollar || isEuro ? 'currency' : badge || noun;
    if (!found.some((f) => f.toValue === num && f.badge === badge)) {
      found.push({
        toValue: Math.round(num),
        prefix,
        suffix: '',
        decimals: 0,
        unitType,
        metricKey: `${unitType}:${Math.round(num)}`,
        shortLabel: formatShortNumber(num, prefix),
        badge,
        raw: m[0],
        kind: 'unit_stat',
      });
    }
  }

  // 6) Large formatted or plain numbers (>= 100, excluding plain 4-digit years 1950..2039 and ports like :3001)
  const plainMatches = s.match(/(?<![\d:])(\d{1,3}(?:,\d{3})+|\d{3,})(?!\d)/g) || [];
  for (const raw of plainMatches) {
    const digitsOnly = raw.replace(/,/g, '');
    const num = Number(digitsOnly);
    if (!Number.isFinite(num) || num < 100) continue;
    if (raw.length === 4 && !raw.includes(',') && num >= 1950 && num <= 2039) continue;
    if (found.some((f) => f.toValue === num)) continue;
    found.push({
      toValue: Math.round(num),
      prefix: '',
      suffix: '',
      decimals: 0,
      unitType: 'count',
      metricKey: `count:${Math.round(num)}`,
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
        metricKey: `multiplier:${Math.round(v)}`,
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
  const words = clean.split(/\s+/).filter(Boolean);
  if (words.length <= 4) return clean;
  // Pick the most salient 2-4 word span from the sentence itself (prefer numbers/caps or final punch)
  const numIdx = words.findIndex((w) => /\d|[$€£%]/.test(w));
  if (numIdx >= 0) {
    const start = Math.max(0, numIdx - 1);
    return words.slice(start, Math.min(words.length, start + 3)).join(' ');
  }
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
  const bars =
    Array.isArray(props?.items) && props.items.length > 0
      ? props.items
      : Array.isArray(props?.bars)
        ? props.bars
        : [];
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

// ============================================================================
// STRICTLY GROUNDED TEMPLATE BUILDERS (100% derived from the scene's own text!)
// ============================================================================

function buildHeadlineCardForSentence(text, { badge = '', source = '', date = '' } = {}) {
  const clean = String(text || '').trim();
  const shortHeadline = clean.length > 88 ? `${clean.slice(0, 85).trim()}…` : clean;
  return {
    source: source || extractShortTitleFromSentence(clean, 2),
    date: date || pickContextualKicker(clean),
    badge: badge || extractShortTitleFromSentence(clean, 2),
    headline: shortHeadline,
    highlightText: pickHighlightPhrase(shortHeadline),
    excerpt: '',
    roughEmphasis: { type: 'circle', color: '#D93829' },
  };
}

function buildCalloutZoomForSentence(text, { sourceLabel = '', calloutNote = '' } = {}) {
  const clean = String(text || '').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  const shortQuote = words.length > 12 ? `${words.slice(0, 12).join(' ')}…` : clean;
  return {
    sourceLabel: sourceLabel || extractShortTitleFromSentence(clean, 2),
    contextTop: '',
    highlightQuote: shortQuote,
    contextBottom: '',
    calloutNote: calloutNote || pickContextualKicker(clean),
    imagePath: '',
  };
}

function buildGroundedVersusSplit(text) {
  const clean = String(text || '').replace(/[.!?]+$/, '').trim();
  const pivotRx = /\s+(?:instead of|rather than|versus|vs\.?|compared to|but|while|whereas|or|yerine|karşısında|ama|fakat|ancak)\s+/i;
  const parts = clean.split(pivotRx).map((s) => s.trim()).filter(Boolean);

  let leftSide = '';
  let rightSide = '';
  if (parts.length >= 2) {
    leftSide = parts[0];
    rightSide = parts.slice(1).join(' ');
  } else {
    const clauses = extractGroundedClauses(clean, 2);
    leftSide = clauses[0] || clean;
    rightSide = clauses[1] || clean;
  }

  const leftPts = extractGroundedClauses(leftSide, 2).map((p) => toTitlePhrase(p, 4, 28));
  const rightPts = extractGroundedClauses(rightSide, 2).map((p) => toTitlePhrase(p, 4, 28));
  const leftIsNeg = /\b(no|not|never|don't|without|loan|beg|fail|wrong|slow|old|zero|yok|değil|hata)\b/i.test(leftSide);

  return {
    title: extractShortTitleFromSentence(clean, 3),
    left: {
      heading: extractShortTitleFromSentence(leftSide, 2),
      points: leftPts.length > 0 ? leftPts : [toTitlePhrase(leftSide, 4, 28)],
      tone: leftIsNeg ? 'negative' : 'neutral',
    },
    right: {
      heading: extractShortTitleFromSentence(rightSide, 2),
      points: rightPts.length > 0 ? rightPts : [toTitlePhrase(rightSide, 4, 28)],
      tone: 'positive',
    },
  };
}

function buildGroundedChecklist(text) {
  const clean = String(text || '').trim();
  const clauses = extractGroundedClauses(clean, 4);
  const items = (clauses.length >= 2 ? clauses : [clean, pickHighlightPhrase(clean)]).slice(0, 4).map((c) => {
    const isNeg = /\b(no|not|never|without|don't|cannot|can't|zero|avoid|stop|yok|değil|asla|hayır)\b/i.test(c);
    return {
      text: toTitlePhrase(c, 4, 32),
      status: isNeg ? 'cross' : 'check',
    };
  });
  return {
    title: extractShortTitleFromSentence(clean, 3),
    subtitle: '',
    items,
  };
}

function buildGroundedProcessFlow(text) {
  const clean = String(text || '').trim();
  const clauses = extractGroundedClauses(clean, 4);
  let rawSteps = clauses;
  if (rawSteps.length < 3) {
    // Split salient content words from the sentence into 3 ordered grounded steps
    const words = clean.replace(/["""''.,!?;:()]/g, ' ').split(/\s+/).filter(Boolean);
    const stepSize = Math.max(1, Math.ceil(words.length / 3));
    rawSteps = [];
    for (let i = 0; i < words.length && rawSteps.length < 3; i += stepSize) {
      rawSteps.push(words.slice(i, i + stepSize).join(' '));
    }
  }
  const steps = rawSteps.slice(0, 4).map((st, idx, arr) => {
    const parts = st.split(/\s+/).filter(Boolean);
    const label = shortenLabel(parts.slice(0, 2).join(' ').toUpperCase(), 2, 16) || `STEP ${idx + 1}`;
    const sublabel = parts.length > 2 ? toTitlePhrase(parts.slice(2).join(' '), 3, 20) : '';
    return {
      label,
      sublabel,
      highlight: idx === arr.length - 1,
    };
  });
  return {
    title: extractShortTitleFromSentence(clean, 3),
    steps,
  };
}

function buildGroundedSpectrumGauge(text) {
  const clean = String(text || '').trim();
  const lower = clean.toLocaleLowerCase('tr-TR');
  const metrics = extractMetricsFromSentence(clean);
  const pct = metrics.find((m) => m.unitType === 'percent');
  const isHigh = isDangerTone(clean) || /\b(high|extreme|hard|impossible|fail|risk|max|critical|zor|kritik|yüksek)\b/i.test(lower);
  const isLow = /\b(low|zero|none|minimal|safe|easy|small|tiny|düşük|sıfır|kolay|az)\b/i.test(lower);

  const val = pct
    ? Math.max(0, Math.min(100, Math.round(pct.toValue)))
    : isHigh
      ? 80
      : isLow
        ? 22
        : 55;
  const zone = val >= 67 ? 'high' : val >= 34 ? 'mid' : 'low';
  const valueDisplay = pct
    ? `${pct.toValue}%`
    : shortenLabel(pickHighlightPhrase(clean).toUpperCase(), 2, 16);

  return {
    title: extractShortTitleFromSentence(clean, 3),
    leftLabel: 'LOW',
    rightLabel: 'HIGH',
    value: val,
    valueDisplay,
    zone,
  };
}

function buildGroundedKineticBeat(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  const words = clean.split(/\s+/).filter(Boolean);
  const clipped = words.length > 14 ? `${words.slice(0, 14).join(' ')}…` : clean;
  const mood = isDangerTone(clean) ? 'warning' : isGoalTone(clean) ? 'accent' : 'neutral';
  return {
    kicker: pickContextualKicker(clean),
    text: clipped,
    highlightWord: pickHighlightPhrase(clipped),
    mood,
    icon: mood === 'warning' ? 'alert' : mood === 'accent' ? 'sparkles' : '',
  };
}

function buildGroundedCodeWindow(text) {
  const clean = String(text || '').trim();
  const lower = clean.toLocaleLowerCase('tr-TR');
  const fileMatch = clean.match(/\b([a-zA-Z0-9_-]+\.(?:js|ts|py|json|sh|md|html|css|env))\b/i);
  const isTerminal = /\b(npm|node|git|ffmpeg|curl|terminal|cli|bash|komut|command)\b/i.test(lower);
  const filename = fileMatch ? fileMatch[1] : isTerminal ? 'terminal' : 'pipeline.js';
  const language = isTerminal
    ? 'bash'
    : filename.endsWith('.json')
      ? 'json'
      : 'js';

  const clauses = extractGroundedClauses(clean, 4);
  const tools = Array.from(
    new Set(
      (clean.match(/\b(Rough\.js|Playwright|FFmpeg|Whisper|Express|Gemini|Groq|Node\.js|CapCut|Canvas|JSON|API|localhost:\d+)\b/gi) || [])
    )
  ).slice(0, 3);

  const codeLines = isTerminal
    ? [
        `# ${shortenLabel(clean, 7, 52)}`,
        `$ ${tools.length > 0 ? tools.map((t) => t.toLowerCase()).join(' --') : 'npm run build-v2'}`,
        ...(clauses.slice(0, 2).map((c) => `> ${shortenLabel(c, 6, 48)}`)),
        '✓ done',
      ]
    : [
        `// ${shortenLabel(clean, 7, 52)}`,
        `const stack = ${JSON.stringify(tools.length > 0 ? tools : [extractShortTitleFromSentence(clean, 2)])};`,
        ...clauses.slice(0, 2).map((c, idx) => `const step${idx + 1} = "${shortenLabel(c, 5, 40)}";`),
        'export default { stack, ready: true };',
      ];

  return {
    filename,
    language,
    codeLines: codeLines.slice(0, 6),
    highlightLine: Math.min(codeLines.length, 2),
    callout: shortenLabel(pickHighlightPhrase(clean), 4, 28),
  };
}

function buildGroundedBrowserCard(text) {
  const clean = String(text || '').trim();
  const urlMatch = clean.match(/(?:https?:\/\/)?(?:localhost:\d+|[a-zA-Z0-9-]+\.(?:com|io|dev|ai|org|net|app)(?:\/[^\s.,!?]+)?)/i);
  let url = urlMatch ? urlMatch[0].replace(/^https?:\/\//i, '') : '';
  if (!url) {
    if (/\b(x\.com|twitter|tweet)\b/i.test(clean)) url = 'x.com/timeline';
    else if (/\b(youtube|yt)\b/i.test(clean)) url = 'youtube.com/studio';
    else if (/\b(tiktok)\b/i.test(clean)) url = 'tiktok.com/creator';
    else if (/\b(instagram)\b/i.test(clean)) url = 'instagram.com/profile';
    else url = 'localhost:3001';
  }
  const metrics = extractMetricsFromSentence(clean);
  const metricPill =
    metrics.length > 0
      ? metrics
          .slice(0, 2)
          .map((m) => (m.badge ? `${m.shortLabel} ${toTitlePhrase(m.badge, 1, 14)}` : m.shortLabel))
          .join(' • ')
      : '';
  const clauses = extractGroundedClauses(clean, 2);
  const title = toTitlePhrase(clauses[0] || clean, 6, 48);
  const body = clauses[1] ? shortenLabel(clauses[1], 12, 86) : '';

  return {
    url,
    badge: isDangerTone(clean) ? 'ALERT' : 'LIVE',
    title,
    body,
    metricPill,
    calloutStyle: metricPill ? 'circle' : 'none',
    icon: /\b(youtube|video|play)\b/i.test(clean) ? 'video' : 'globe',
  };
}

function buildGroundedSocialToast(text) {
  const clean = String(text || '').trim();
  const lower = clean.toLocaleLowerCase('tr-TR');
  const metrics = extractMetricsFromSentence(clean);
  const isNeg = isDangerTone(clean) || /\b(0|zero|no |none|reject|fail|error|bug|sıfır|hata|ret)\b/i.test(lower);
  const isPos = !isNeg && /\b(paid|payout|earned|sold|gained|jumped|growth|launched|kazan|ödeme|artış)\b/i.test(lower);
  const tone = isNeg ? 'negative' : isPos ? 'positive' : 'neutral';

  const pickIcon = () => {
    if (/\b(dollar|\$|stripe|payout|payment|fund|revenue|para|ödeme|fiş|receipt)\b/i.test(lower)) return 'receipt';
    if (/\b(like|heart|beğeni)\b/i.test(lower)) return 'heart';
    if (/\b(view|izlenme|watch)\b/i.test(lower)) return 'eye';
    if (/\b(follower|takipçi|user|subscriber|abone)\b/i.test(lower)) return 'user';
    if (/\b(bug|error|fail|crash|hata)\b/i.test(lower)) return 'bug';
    if (/\b(message|email|dm|mesaj|inbox)\b/i.test(lower)) return 'message';
    return 'bell';
  };

  const clauses = extractGroundedClauses(clean, 2);
  const toasts = [];

  if (metrics.length >= 2) {
    metrics.slice(0, 2).forEach((mt, idx) => {
      const tTone = mt.toValue === 0 ? 'negative' : tone;
      toasts.push({
        icon: sanitizeIconName(mt.unitType === 'currency' ? 'dollar' : pickIcon(), 'bell'),
        app: mt.badge || (mt.unitType === 'currency' ? 'PAYOUT' : 'STATS'),
        title: toTitlePhrase(clauses[idx] || clean, 5, 38),
        subtitle: pickContextualKicker(clean),
        value: mt.shortLabel,
        tone: tTone,
      });
    });
  } else {
    const valStr = metrics[0]
      ? metrics[0].shortLabel
      : tone === 'negative'
        ? 'ALERT'
        : tone === 'positive'
          ? 'DONE'
          : 'UPDATE';
    toasts.push({
      icon: sanitizeIconName(pickIcon(), 'bell'),
      app: /\b(stripe|bank|payout)\b/i.test(lower)
        ? 'STRIPE'
        : /\b(x\.com|twitter|follower)\b/i.test(lower)
          ? 'SOCIAL'
          : /\b(bug|error|terminal|code)\b/i.test(lower)
            ? 'SYSTEM'
            : 'NOTIFICATION',
      title: toTitlePhrase(clauses[0] || clean, 6, 42),
      subtitle: clauses[1] ? shortenLabel(clauses[1], 6, 44) : pickContextualKicker(clean),
      value: valStr,
      tone,
    });
  }

  return {
    kicker: extractShortTitleFromSentence(clean, 2),
    toasts,
  };
}

/**
 * Generates a strictly grounded graphic for ANY narrative template from the scene's own text,
 * used when density='high'/'full' or cooldown=3 needs a non-repeating grounded visual.
 */
function buildGroundedFallbackForTemplate(template, text, { isAutomotive = false } = {}) {
  const clean = String(text || '').trim();
  if (template === 'kinetic_beat') {
    return buildGroundedKineticBeat(clean);
  }
  if (template === 'code_window') {
    return buildGroundedCodeWindow(clean);
  }
  if (template === 'browser_card') {
    return buildGroundedBrowserCard(clean);
  }
  if (template === 'social_toast') {
    return buildGroundedSocialToast(clean);
  }
  if (template === 'callout_zoom') {
    return buildCalloutZoomForSentence(clean);
  }
  if (template === 'headline_card') {
    return buildHeadlineCardForSentence(clean);
  }
  if (template === 'checklist_card') {
    return buildGroundedChecklist(clean);
  }
  if (template === 'versus_split') {
    return buildGroundedVersusSplit(clean);
  }
  if (template === 'process_flow') {
    return buildGroundedProcessFlow(clean);
  }
  if (template === 'spectrum_gauge') {
    return buildGroundedSpectrumGauge(clean);
  }
  if (template === 'timeline_strip') {
    const clauses = extractGroundedClauses(clean, 3);
    const steps = (clauses.length >= 2 ? clauses : [clean, pickHighlightPhrase(clean)]).slice(0, 3).map((c, idx, arr) => ({
      date: `0${idx + 1}`,
      label: extractShortTitleFromSentence(c, 2),
      detail: idx === arr.length - 1 ? 'FOCUS' : '',
      active: idx === arr.length - 1,
    }));
    const endVariant = isDangerTone(clean) ? 'danger' : isGoalTone(clean) ? 'goal' : 'neutral';
    return {
      kicker: pickContextualKicker(clean),
      title: extractShortTitleFromSentence(clean, 3),
      endVariant,
      steps,
      roughEmphasis: { type: 'circle', color: endVariant === 'danger' ? '#D93829' : '#E5A93C' },
    };
  }
  return buildGroundedKineticBeat(clean);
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
 * Scores all 13 editorial templates strictly grounded in scene.scriptExcerpt (and immediate prevExcerpt only).
 */
function evaluateSceneLocally(
  scene,
  availableLogos = [],
  { isAutomotive = false, prevExcerpt = '', lang = 'en' } = {}
) {
  const isTr = lang === 'tr';
  const text = String(scene.scriptExcerpt || '').trim();
  const lower = text.toLocaleLowerCase('tr-TR');
  if (!text) {
    return {
      best: null,
      candidates: [],
      metrics: [],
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
  const prevMetrics = prevExcerpt ? extractMetricsFromSentence(prevExcerpt) : [];
  const brands = detectBrandsInSentence(text, availableLogos);
  const sentenceDanger = isDangerTone(text);
  const sentenceGoal = isGoalTone(text);

  const humorHits = countKeywordHits(lower, [
    'şaka', 'komik', 'dayı', 'mangal', 'komşu', 'saçma', 'pes', 'ölümsüz', 'hayal et',
    'düşünün', 'peki ya', 'ama dur', 'trajikomik', 'honestly', 'they are right', 'funny', 'crazy', 'ridiculous',
  ]);

  const comparisonHits = countKeywordHits(lower, [
    'daha fazla', 'katı', 'karşısında', 'karşı', 'lider', 'rakip', 'yerine', 'fark', 'geçti',
    'yarış', 'kıyas', 'versus', ' vs ', 'compared', 'instead of', 'rather than', 'most people',
    'or beg', 'more than', 'less than', 'better than', 'worse than', 'difference',
  ]);

  const ruleListHits = countKeywordHits(lower, [
    'only one rule', 'one rule', 'rules', 'every dollar', 'every mistake', 'stays public',
    'approves or rejects', 'no loan', 'no sponsor', 'kural', 'kurallar', 'şart', 'madde', 'adım',
    'checklist', 'requirement', 'must', 'never',
  ]);

  const processHits = countKeywordHits(lower, [
    'from scratch', 'using only', 'build ', 'workflow', 'pipeline', 'process', 'how it works',
    'system', 'engine', 'step', 'first ', 'then ', 'finally', 'nasıl çalışır', 'sıfırdan', 'sistem', 'akış',
  ]);

  const riskScoreHits = countKeywordHits(lower, [
    'might fail', 'risk', 'odds', 'chance', 'probability', 'score', 'hard', 'impossible',
    'no company cares', 'difficult', 'level', 'rating', 'ihtimal', 'olasılık', 'skor', 'puan', 'zorluk',
  ]);

  const trendHits = countKeywordHits(lower, [
    'surge', 'crash', 'growth', 'skyrocket', 'drop', 'trend', 'chart', 'trajectory', 'rise',
    'climb', 'fall', 'yükseldi', 'düştü', 'tırman', 'büyüme', 'çöküş',
  ]);

  const evidenceHits = countKeywordHits(lower, [
    'rapor', 'belge', 'bülten', 'resmi', 'uyarı', 'mesaj', 'duyuru', 'bildirim', 'mahkeme',
    'soruşturma', 'açıklama', 'geri çağır', 'skandal', 'nhtsa', 'report', 'official', 'warning',
    'bulletin', 'lawsuit', 'recall', 'public experiment', 'experiment', 'episode', 'proof', 'document',
  ]);

  const humorPenalty = humorHits > 0 ? 18 * humorHits : 0;
  const candidates = [];

  // 1) stat_grid — Heterogeneous metrics in THIS sentence
  const distinctUnitTypes = new Set(metrics.map((m) => m.unitType));
  if (metrics.length >= 2 && distinctUnitTypes.size >= 2) {
    const items = metrics.slice(0, 4).map((mt, idx) => ({
      label: shortenLabel(mt.badge || (mt.unitType === 'currency' ? 'AMOUNT' : 'METRIC'), 3),
      value: mt.toValue,
      prefix: mt.prefix || '',
      suffix: mt.suffix || '',
      decimals: mt.decimals ?? 0,
      highlight: idx === metrics.length - 1 || mt.toValue === 0,
    }));
    candidates.push({
      template: 'stat_grid',
      score: 94 - humorPenalty,
      metricKeys: metrics.map((m) => m.metricKey),
      aiReason: isTr
        ? 'Farklı birimdeki veriler tek panoda → Çoklu Metrik Panosu (stat_grid) seçildi'
        : 'Mixed-unit stats from this line → Stat Grid selected',
      props: {
        title: extractShortTitleFromSentence(text, 3),
        items,
        accentStyle: 'hand_circle',
      },
    });
  }

  // 2) progress_meter — ONLY when THIS sentence mentions currency/goal (or immediate prev sentence had the target)
  const hasFundOrGoal = /(fund|budget|goal|target|progress|bütçe|hedef|fon|ilerleme)/i.test(lower);
  const currMetric = metrics.find((m) => m.unitType === 'currency');
  const prevCurrGoal = prevMetrics.find((m) => m.unitType === 'currency' && m.toValue >= 100);
  if (hasFundOrGoal && (currMetric || prevCurrGoal)) {
    const targetMetric =
      metrics.find((m) => m.unitType === 'currency' && m.toValue > 0) ||
      (currMetric?.toValue === 0 ? prevCurrGoal : null);
    if (targetMetric) {
      const isZeroNow = currMetric?.toValue === 0 || /\b(still at zero|from scratch|at zero|sıfır)\b/i.test(lower);
      const targetAmt = targetMetric.toValue;
      const currentAmt = isZeroNow ? 0 : Math.min(targetAmt, currMetric?.toValue || 0);
      candidates.push({
        template: 'progress_meter',
        score: 88 - humorPenalty,
        metricKeys: [targetMetric.metricKey],
        aiReason: isTr
          ? `Hedef takibi (${targetMetric.prefix}${currentAmt.toLocaleString('en-US')} / ${targetMetric.prefix}${targetAmt.toLocaleString('en-US')}) → İlerleme Çubuğu seçildi`
          : `Goal tracking (${targetMetric.prefix}${currentAmt.toLocaleString('en-US')} / ${targetMetric.prefix}${targetAmt.toLocaleString('en-US')}) → Progress Meter selected`,
        props: {
          title: extractShortTitleFromSentence(text, 3),
          current: currentAmt,
          target: targetAmt,
          prefix: targetMetric.prefix || '$',
          suffix: '',
          subtitle: isZeroNow ? 'STARTING AT ZERO' : '',
          milestones: [],
        },
      });
    }
  }

  // 3) versus_split — Grounded contrast strictly extracted from THIS sentence
  if (comparisonHits > 0 && brands.length < 2) {
    candidates.push({
      template: 'versus_split',
      score: 82 + comparisonHits * 7 - humorPenalty,
      metricKeys: [],
      aiReason: isTr
        ? 'Cümledeki iki yaklaşım kıyası → Konsept Kıyas (versus_split) seçildi'
        : 'Two contrasting ideas in this line → Versus Split selected',
      props: buildGroundedVersusSplit(text),
    });
  }

  // 4) checklist_card — Grounded rules/items strictly extracted from THIS sentence
  if (ruleListHits > 0) {
    candidates.push({
      template: 'checklist_card',
      score: 80 + ruleListHits * 7 - humorPenalty,
      metricKeys: [],
      aiReason: isTr
        ? 'Kural / şart vurgusu → Kurallar Kartı (checklist_card) seçildi'
        : 'Rule / constraint points → Checklist Card selected',
      props: buildGroundedChecklist(text),
    });
  }

  // 5) process_flow — Grounded mechanism/steps strictly extracted from THIS sentence
  if (processHits > 0) {
    candidates.push({
      template: 'process_flow',
      score: 79 + processHits * 6 - humorPenalty,
      metricKeys: [],
      aiReason: isTr
        ? 'Sistem / çalışma akışı anlatımı → Akış Diyagramı (process_flow) seçildi'
        : 'System / workflow breakdown → Process Flow selected',
      props: buildGroundedProcessFlow(text),
    });
  }

  // 6) spectrum_gauge — Grounded risk/odds/difficulty from THIS sentence
  if (riskScoreHits > 0) {
    candidates.push({
      template: 'spectrum_gauge',
      score: 76 + riskScoreHits * 7 - humorPenalty,
      metricKeys: [],
      aiReason: isTr
        ? 'Risk / seviye vurgusu → Risk Ölçeği (spectrum_gauge) seçildi'
        : 'Risk / intensity beat → Spectrum Gauge selected',
      props: buildGroundedSpectrumGauge(text),
    });
  }

  // 7) timeline_strip — Calendar years OR duration challenge in THIS sentence
  if (years.length > 0) {
    const peakYear = years[years.length - 1];
    const primaryMetric = metrics[0];
    const endVariant = sentenceDanger ? 'danger' : sentenceGoal ? 'goal' : 'neutral';
    const nodes =
      years.length >= 2
        ? years.slice(0, 4).map((yr, idx) => ({
            year: String(yr),
            value: idx === years.length - 1 && primaryMetric ? primaryMetric.shortLabel : idx === 0 ? 'START' : 'SHIFT',
            label: idx === years.length - 1 ? (endVariant === 'danger' ? 'ALERT' : 'FOCUS') : '',
            critical: idx === years.length - 1,
          }))
        : [
            { year: String(peakYear - 2), value: 'BEFORE', label: '', critical: false },
            {
              year: String(peakYear),
              value: primaryMetric ? primaryMetric.shortLabel : String(peakYear),
              label: endVariant === 'danger' ? 'ALERT' : 'FOCUS',
              critical: true,
            },
          ];
    candidates.push({
      template: 'timeline_strip',
      score: 82 + (years.length >= 2 ? 12 : 0) - humorPenalty,
      metricKeys: primaryMetric ? [primaryMetric.metricKey] : [],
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
      metricKeys: [],
      aiReason: isTr
        ? `${raw} süreç planı → Zaman Çizelgesi (${endVariant}) seçildi`
        : `${raw} roadmap → Timeline Strip (${endVariant}) selected`,
      props: {
        title: `${count}-${unitLabel} TIMELINE`,
        endVariant,
        nodes: [
          { year: `${unitLabel} 1`, value: 'START', label: 'BEGIN', critical: false },
          { year: `${unitLabel} ${mid}`, value: 'MID', label: 'PROGRESS', critical: false },
          { year: `${unitLabel} ${count}`, value: `${count} ${pluralEn}`, label: 'TARGET', critical: true },
        ],
        roughEmphasis: { type: 'circle', color: endVariant === 'danger' ? '#D93829' : '#E5A93C' },
      },
    });
  }

  // 8) rolling_counter — Clean single hero metric from THIS sentence
  if (metrics.length > 0) {
    const topM = metrics[0];
    const iconChoice = pickRollingCounterIcon(topM, text, { isAutomotive });
    candidates.push({
      template: 'rolling_counter',
      score: (topM.kind === 'currency' || topM.toValue >= 1000 ? 83 : 72) - humorPenalty,
      metricKeys: [topM.metricKey],
      aiReason: isTr
        ? `Vurucu sayısal veri (${topM.shortLabel}) → Sayaç seçildi`
        : `Hero numeric metric (${topM.shortLabel}) → Rolling Counter selected`,
      props: {
        fromValue: 0,
        toValue: topM.toValue,
        prefix: topM.prefix || '',
        suffix: topM.suffix || '',
        decimals: topM.decimals ?? 0,
        topBadge: topM.badge || (brands[0] ? brands[0].display : extractShortTitleFromSentence(text, 2)),
        accentColor: sentenceDanger ? '#D93829' : '#E5A93C',
        icon: iconChoice,
        roughEmphasis: { type: 'circle', color: sentenceDanger ? '#D93829' : '#E5A93C' },
      },
    });
  }

  // 9) brand_vs — Strictly >= 2 distinct brands in THIS sentence
  if (brands.length >= 2) {
    const b1 = brands[0];
    const b2 = brands[1];
    candidates.push({
      template: 'brand_vs',
      score: 78 + comparisonHits * 8 - humorPenalty,
      metricKeys: [],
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

  // 10) bar_chart — Strictly >= 2 metrics sharing the SAME unit in THIS sentence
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
      metricKeys: comparableGroup.map((m) => m.metricKey),
      aiReason: isTr
        ? 'Aynı birimde kıyaslanabilir veriler → Çubuk Grafik seçildi'
        : 'Comparable same-unit data → Bar Chart selected',
      props: {
        title: extractShortTitleFromSentence(text, 3),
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

  // 11) line_chart — STRICTLY ONLY when sentence has >= 2 comparable numbers AND explicit trend words (zero fabricated points!)
  if (trendHits > 0 && comparableGroup && comparableGroup.length >= 2) {
    const pts = comparableGroup.slice(0, 6).map((mt, idx, arr) => ({
      label: shortenLabel(mt.badge || (idx === 0 ? 'START' : idx === arr.length - 1 ? 'NOW' : `P${idx + 1}`), 2, 12),
      value: mt.toValue,
    }));
    candidates.push({
      template: 'line_chart',
      score: 76 + trendHits * 7 - humorPenalty,
      metricKeys: comparableGroup.map((m) => m.metricKey),
      aiReason: isTr
        ? 'Gerçek verili trend / kırılma vurgusu → Çizgi Grafik (line_chart) seçildi'
        : 'Grounded numeric trend → Line Chart selected',
      props: {
        kicker: pickContextualKicker(text),
        title: extractShortTitleFromSentence(text, 3),
        unit: comparableGroup[0].prefix || comparableGroup[0].suffix || '',
        prefix: comparableGroup[0].prefix || '',
        suffix: comparableGroup[0].suffix || '',
        points: pts,
        highlightIndex: pts.length - 1,
        annotation: comparableGroup[comparableGroup.length - 1].shortLabel,
      },
    });
  }

  // 12) code_window — Code, libraries, CLI, APIs, bugs, terminals
  const codeHits = countKeywordHits(lower, [
    'rough.js', 'playwright', 'ffmpeg', 'whisper', 'express', 'javascript', 'node.js', 'api', 'json',
    'terminal', 'script', 'code', 'bug', 'error', 'endpoint', 'regex', 'npm', 'git', 'canvas',
    'localhost', 'kod', 'komut', 'hata', 'sunucu', 'kütüphane',
  ]);
  if (codeHits > 0) {
    candidates.push({
      template: 'code_window',
      score: 84 + Math.min(12, codeHits * 5) - humorPenalty,
      metricKeys: [],
      aiReason: isTr
        ? 'Kod / teknik araç anlatımı → Kod Penceresi (code_window) seçildi'
        : 'Code / dev tool beat → Code Window selected',
      props: buildGroundedCodeWindow(text),
    });
  }

  // 13) browser_card — Web pages, URLs, social platforms, profiles
  const webHits = countKeywordHits(lower, [
    'http', 'localhost', 'x.com', 'twitter', 'youtube', 'tiktok', 'instagram', 'website', 'web app',
    'landing page', 'profile', 'post', 'browser', 'page', 'dashboard', 'site', 'sayfa', 'profil', 'panel',
  ]);
  if (webHits > 0) {
    candidates.push({
      template: 'browser_card',
      score: 81 + Math.min(10, webHits * 5) - humorPenalty,
      metricKeys: metrics.map((m) => m.metricKey),
      aiReason: isTr
        ? 'Web / platform içeriği → Tarayıcı Kartı (browser_card) seçildi'
        : 'Web / platform moment → Browser Card selected',
      props: buildGroundedBrowserCard(text),
    });
  }

  // 14) social_toast — Notifications, messages, receipts, payouts, views/likes/alerts
  const toastHits = countKeywordHits(lower, [
    'notification', 'alert', 'message', 'email', 'inbox', 'stripe', 'payout', 'receipt', 'likes',
    'views', 'followers', 'subscribers', 'comment', 'dm', 'bildirim', 'mesaj', 'ödeme', 'fiş',
    'beğeni', 'izlenme', 'takipçi',
  ]);
  if (toastHits > 0) {
    candidates.push({
      template: 'social_toast',
      score: 82 + Math.min(10, toastHits * 5) - humorPenalty,
      metricKeys: metrics.map((m) => m.metricKey),
      aiReason: isTr
        ? 'Bildirim / sosyal sonuç fişi → Bildirim Yığını (social_toast) seçildi'
        : 'Notification / social receipt beat → Social Toast selected',
      props: buildGroundedSocialToast(text),
    });
  }

  // 15) kinetic_beat — Primary typographic breather for punchy commentary & transitions without heavy data
  if (text.length >= 14) {
    const isCleanNarrative = metrics.length === 0 && codeHits === 0 && webHits === 0 && toastHits === 0;
    candidates.push({
      template: 'kinetic_beat',
      score: (isCleanNarrative ? 74 : 60) - Math.round(humorPenalty * 0.4),
      metricKeys: [],
      aiReason: isTr
        ? 'Güçlü anlatı / geçiş cümlesi → Kinetik Tipografi (kinetic_beat) seçildi'
        : 'Punchy narrative beat → Kinetic Beat selected',
      props: buildGroundedKineticBeat(text),
    });
  }

  // 16) callout_zoom — Key quote / proof spotlight strictly from THIS sentence
  if (evidenceHits > 0 || text.length >= 24) {
    candidates.push({
      template: 'callout_zoom',
      score: (evidenceHits > 0 ? 73 + evidenceHits * 6 : 58) - humorPenalty,
      metricKeys: [],
      aiReason: isTr
        ? 'Kilit cümle odağı → Büyüteç Alıntı (callout_zoom) seçildi'
        : 'Key quote spotlight → Callout Zoom selected',
      props: buildCalloutZoomForSentence(text),
    });
  }

  // 17) headline_card — High-impact statement strictly from THIS sentence
  if (evidenceHits > 0 || text.length >= 20) {
    candidates.push({
      template: 'headline_card',
      score: (evidenceHits > 0 ? 68 + evidenceHits * 7 : 54) - humorPenalty,
      metricKeys: [],
      aiReason: isTr
        ? 'Vurucu başlık / bülten → Küpür Kartı seçildi'
        : 'High-impact statement → Headline Card selected',
      props: buildHeadlineCardForSentence(text, {
        date: years[0] ? String(years[0]) : pickContextualKicker(text),
      }),
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  return {
    best: candidates[0] || null,
    candidates,
    metrics,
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

// ============================================================================
// STRICT GROUNDING VALIDATORS (Blocks AI hallucinations & repeated hero metrics)
// ============================================================================

function collectPropsNumericValues(template, props = {}) {
  const vals = [];
  if (template === 'rolling_counter') {
    const v = Number(props.toValue ?? props.endValue);
    if (Number.isFinite(v)) vals.push({ val: v, key: `${props.prefix === '$' || props.prefix === '€' ? 'currency' : props.suffix === '%' ? 'percent' : 'num'}:${v}` });
  } else if (template === 'progress_meter') {
    const t = Number(props.target);
    if (Number.isFinite(t)) vals.push({ val: t, key: `${props.prefix === '$' || props.prefix === '€' ? 'currency' : 'num'}:${t}` });
  } else if (template === 'stat_grid' && Array.isArray(props.items)) {
    for (const it of props.items) {
      const v = Number(it?.value);
      if (Number.isFinite(v)) vals.push({ val: v, key: `${it.prefix === '$' || it.prefix === '€' ? 'currency' : it.suffix === '%' ? 'percent' : 'num'}:${v}` });
    }
  } else if (template === 'bar_chart') {
    const list =
      Array.isArray(props.items) && props.items.length > 0
        ? props.items
        : Array.isArray(props.bars)
          ? props.bars
          : [];
    for (const b of list) {
      const v = Number(b?.value);
      if (Number.isFinite(v)) vals.push({ val: v, key: `${(b.prefix ?? props.prefix ?? props.unit) === '$' ? 'currency' : (b.suffix ?? props.suffix ?? props.unit) === '%' ? 'percent' : 'num'}:${v}` });
    }
  } else if (template === 'line_chart' && Array.isArray(props.points)) {
    for (const pt of props.points) {
      const v = Number(pt?.value);
      if (Number.isFinite(v)) vals.push({ val: v, key: `num:${v}` });
    }
  }
  return vals;
}

function collectPropsTextWords(template, props = {}) {
  const bag = [];
  if (props.title) bag.push(props.title);
  if (props.headline) bag.push(props.headline);
  if (props.highlightQuote) bag.push(props.highlightQuote);
  if (template === 'process_flow' && Array.isArray(props.steps)) {
    props.steps.forEach((s) => bag.push(s?.label || '', s?.sublabel || ''));
  } else if (template === 'checklist_card' && Array.isArray(props.items)) {
    props.items.forEach((it) => bag.push(it?.text || ''));
  } else if (template === 'versus_split') {
    bag.push(props.left?.heading || '', ...(props.left?.points || []), props.right?.heading || '', ...(props.right?.points || []));
  }
  return extractContentWords(bag.join(' '));
}

function isSceneGroundedInContext(template, props, excerpt, prevExcerpt = '') {
  if (template === 'broll_placeholder') return { ok: true };
  const contextText = `${excerpt || ''} ${prevExcerpt || ''}`.trim();
  const selfMetrics = extractMetricsFromSentence(excerpt);
  const contextMetrics = extractMetricsFromSentence(contextText);
  const allowedNumbers = new Set(contextMetrics.map((m) => Number(m.toValue)));
  // Also allow any explicit digit occurring in contextText (e.g. "2", "13", "30")
  const rawDigits = contextText.match(/\d+(?:,\d{3})*(?:\.\d+)?/g) || [];
  for (const d of rawDigits) {
    const n = Number(d.replace(/,/g, ''));
    if (Number.isFinite(n)) allowedNumbers.add(n);
  }
  if (/\b(zero|sıfır)\b/i.test(contextText)) allowedNumbers.add(0);

  // Check numeric templates: every primary displayed metric MUST exist in scene or immediate prev scene
  if (['rolling_counter', 'progress_meter', 'stat_grid', 'bar_chart', 'line_chart'].includes(template)) {
    const shown = collectPropsNumericValues(template, props);
    if (shown.length === 0) return { ok: false, reason: 'Missing numeric data in scene context' };
    const matchedAny = shown.some((x) => allowedNumbers.has(x.val));
    const allAllowed = shown.every((x) => allowedNumbers.has(x.val));
    if (!matchedAny || ((template === 'rolling_counter' || template === 'bar_chart' || template === 'line_chart') && !allAllowed)) {
      return { ok: false, reason: 'Numeric metric not present in scene text (no fabricated numbers)' };
    }
    if (template === 'progress_meter' && selfMetrics.length === 0 && !/(goal|fund|target|budget|progress|zero|hedef|bütçe|fon|sıfır)/i.test(excerpt)) {
      return { ok: false, reason: 'Progress meter ungrounded in current sentence' };
    }
  }

  // Check text-list templates: must share content words with excerpt (or prevExcerpt) so dummy steps like "IDEA -> AI TOOLS" are rejected
  if (['process_flow', 'checklist_card', 'versus_split'].includes(template)) {
    const propWords = collectPropsTextWords(template, props);
    const ctxWords = new Set(extractContentWords(contextText));
    if (propWords.length > 0 && ctxWords.size > 0) {
      let overlap = 0;
      for (const w of propWords) {
        for (const cw of ctxWords) {
          if (w === cw || (w.length >= 4 && cw.length >= 4 && (w.startsWith(cw.slice(0, 4)) || cw.startsWith(w.slice(0, 4))))) {
            overlap++;
            break;
          }
        }
      }
      if (overlap === 0) {
        return { ok: false, reason: 'Template items not grounded in scene text' };
      }
    }
  }

  return { ok: true };
}

function splitOverlongGraphicScenes(
  scenes,
  maxGraphicSec = 6.0,
  targetGraphicSec = 5.0,
  { isAutomotive = false, lang = 'en', density = 'full' } = {}
) {
  // CRITICAL: In 'full' (100% visual) mode, NEVER inject dark broll_placeholder tails!
  if (normalizeDensity(density) === 'full') {
    return scenes.map((s, idx) => ({ ...s, id: `scene_${String(idx + 1).padStart(2, '0')}` }));
  }

  const isTr = lang === 'tr';
  const round3 = (n) => Number(n.toFixed(3));
  const out = [];
  const effectiveMax = density === 'high' ? Math.max(7.2, maxGraphicSec) : maxGraphicSec;

  for (const sc of scenes) {
    const dur = Number(sc.durationSec) || Number(sc.endSec) - Number(sc.startSec) || 0;
    if (sc.template !== 'broll_placeholder' && dur > effectiveMax && dur - targetGraphicSec >= 1.2) {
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
 * Sanitizes template-specific props for all 13 templates (unit safety, static-$0 fix, no stale 2024, minimal text).
 */
function sanitizeTemplateProps(tpl, rawProps, excerpt, { isAutomotive = false, fullScript = '', localEval = null } = {}) {
  let template = ALLOWED_TEMPLATES.has(tpl) ? tpl : 'broll_placeholder';
  let props = rawProps && typeof rawProps === 'object' ? { ...rawProps } : {};
  let overrideReason = '';

  if (template === 'bar_chart' && hasMixedUnitsInBarChart(props)) {
    const statAlt = (localEval?.candidates || []).find((c) => c.template === 'stat_grid');
    if (statAlt) {
      template = 'stat_grid';
      props = { ...statAlt.props };
      overrideReason = 'Mixed units moved from bar chart to Stat Grid';
    } else {
      template = 'callout_zoom';
      props = buildCalloutZoomForSentence(excerpt);
      overrideReason = 'Mixed units replaced with grounded Callout Zoom';
    }
  }

  if (template === 'rolling_counter') {
    const toVal = Number(props.toValue ?? props.endValue ?? 0) || 0;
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
    if (!props.headline) {
      Object.assign(props, buildHeadlineCardForSentence(excerpt));
    }
  } else if (template === 'bar_chart') {
    const rawList =
      Array.isArray(props.items) && props.items.length > 0
        ? props.items
        : Array.isArray(props.bars)
          ? props.bars
          : [];
    const normalizedBars = rawList.slice(0, 6).map((b, i) => ({
      label: shortenLabel(b?.label || `ITEM ${i + 1}`, 3, 22),
      value: Number(b?.value) || 0,
      highlight: Boolean(b?.highlight),
      ...(b?.prefix !== undefined ? { prefix: b.prefix } : {}),
      ...(b?.suffix !== undefined ? { suffix: b.suffix } : {}),
    }));
    props.kicker = shortenLabel(props.kicker || '', 3, 26);
    props.title = shortenLabel(props.title || extractShortTitleFromSentence(excerpt, 3), 4);
    props.unit = shortenLabel(props.unit || '', 1, 10);
    props.orientation = String(props.orientation || 'vertical').toLowerCase() === 'horizontal' ? 'horizontal' : 'vertical';
    props.prefix = props.prefix || '';
    props.suffix = props.suffix ?? '';
    props.bars = normalizedBars;
    props.items = normalizedBars;
    if (props.decimals === undefined || props.decimals === null || props.decimals === '') {
      const allInts = normalizedBars.every((b) => Number.isInteger(Number(b.value) || 0));
      props.decimals = allInts ? 0 : 1;
    }
  } else if (template === 'timeline_strip') {
    let ev = String(props.endVariant || '').toLowerCase();
    if (!ALLOWED_END_VARIANTS.has(ev)) {
      ev = isDangerTone(excerpt) ? 'danger' : isGoalTone(excerpt) ? 'goal' : 'neutral';
    }
    if (ev === 'danger' && !isDangerTone(excerpt) && isGoalTone(excerpt)) ev = 'goal';
    props.endVariant = ev;
    props.kicker = shortenLabel(props.kicker || '', 3, 26);
    if (Array.isArray(props.steps) && props.steps.length >= 2) {
      props.steps = props.steps.slice(0, 5).map((st, idx) => ({
        date: shortenLabel(st?.date || st?.year || `0${idx + 1}`, 2, 16),
        label: shortenLabel(st?.label || st?.value || `STEP ${idx + 1}`, 3, 22),
        detail: shortenLabel(st?.detail || '', 4, 28),
        active: Boolean(st?.active || st?.critical),
      }));
    } else if (Array.isArray(props.nodes) && props.nodes.length >= 2) {
      props.nodes = props.nodes.slice(0, 5).map((nd, idx) => ({
        year: shortenLabel(nd?.year || `0${idx + 1}`, 2, 16),
        value: shortenLabel(nd?.value || `STEP ${idx + 1}`, 3, 22),
        label: shortenLabel(nd?.label || '', 4, 28),
        critical: Boolean(nd?.critical),
      }));
    }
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
    props.title = shortenLabel(props.title || extractShortTitleFromSentence(excerpt, 3), 4);
    if (rawItems.length >= 2) {
      props.items = rawItems.map((it, idx) => ({
        label: shortenLabel(it.label || `STAT ${idx + 1}`, 3, 24),
        value: it.value ?? 0,
        prefix: it.prefix || '',
        suffix: it.suffix || '',
        decimals: it.decimals ?? (Number.isInteger(Number(it.value)) ? 0 : 1),
        highlight: Boolean(it.highlight),
      }));
    } else {
      template = 'callout_zoom';
      props = buildCalloutZoomForSentence(excerpt);
      overrideReason = 'Insufficient stats -> switched to grounded Callout Zoom';
    }
  } else if (template === 'progress_meter') {
    props.title = shortenLabel(props.title || extractShortTitleFromSentence(excerpt, 3), 4);
    props.current = Math.max(0, Number(props.current) || 0);
    props.target = Math.max(1, Number(props.target) || 100);
    props.prefix = props.prefix ?? '';
    props.suffix = props.suffix || '';
    props.subtitle = shortenLabel(props.subtitle || '', 5, 42);
  } else if (template === 'versus_split') {
    const fallbackVs = buildGroundedVersusSplit(excerpt);
    props.title = shortenLabel(props.title || fallbackVs.title, 5);
    for (const sideKey of ['left', 'right']) {
      const side = props[sideKey] && typeof props[sideKey] === 'object' ? props[sideKey] : {};
      const pts = Array.isArray(side.points)
        ? side.points.map((x) => shortenLabel(x, 4, 28)).filter(Boolean).slice(0, 3)
        : [];
      props[sideKey] = {
        heading: shortenLabel(side.heading || fallbackVs[sideKey].heading, 3, 22),
        points: pts.length > 0 ? pts : fallbackVs[sideKey].points,
        tone: ['negative', 'neutral', 'positive'].includes(String(side.tone || '').toLowerCase())
          ? String(side.tone).toLowerCase()
          : fallbackVs[sideKey].tone,
      };
    }
  } else if (template === 'checklist_card') {
    const fallbackCl = buildGroundedChecklist(excerpt);
    props.title = shortenLabel(props.title || fallbackCl.title, 4);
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
        : fallbackCl.items;
  } else if (template === 'process_flow') {
    const fallbackPf = buildGroundedProcessFlow(excerpt);
    props.title = shortenLabel(props.title || fallbackPf.title, 4);
    const steps = Array.isArray(props.steps) ? props.steps.slice(0, 4) : [];
    props.steps =
      steps.length >= 2
        ? steps.map((st, idx) => ({
            label: shortenLabel(st.label || `STEP ${idx + 1}`, 2, 18),
            sublabel: shortenLabel(st.sublabel || '', 3, 22),
            highlight: Boolean(st.highlight),
          }))
        : fallbackPf.steps;
  } else if (template === 'line_chart') {
    props.kicker = shortenLabel(props.kicker || '', 3, 26);
    props.title = shortenLabel(props.title || extractShortTitleFromSentence(excerpt, 3), 4);
    props.unit = shortenLabel(props.unit || '', 1, 10);
    props.prefix = props.prefix || '';
    props.suffix = props.suffix || '';
    const pts = Array.isArray(props.points) ? props.points.slice(0, 8) : [];
    if (pts.length >= 2) {
      props.points = pts.map((pt, i) => ({
        label: shortenLabel(pt.label || `P${i + 1}`, 2, 14),
        value: Number(pt.value) || 0,
      }));
    } else {
      template = 'kinetic_beat';
      props = buildGroundedKineticBeat(excerpt);
      overrideReason = 'Insufficient points -> switched to grounded Kinetic Beat';
    }
    if (template === 'line_chart') {
      const note = shortenLabel(props.annotation || props.highlightLabel || '', 3, 22);
      props.annotation = note;
      props.highlightLabel = note;
    }
  } else if (template === 'callout_zoom') {
    props.sourceLabel = sanitizeContextualDate(props.sourceLabel || extractShortTitleFromSentence(excerpt, 2), excerpt, fullScript);
    const words = String(props.highlightQuote || excerpt || '').trim().split(/\s+/).filter(Boolean);
    props.highlightQuote = words.length > 12 ? `${words.slice(0, 12).join(' ')}…` : words.join(' ');
    props.calloutNote = props.calloutNote ? sanitizeContextualDate(props.calloutNote, excerpt, fullScript) : '';
  } else if (template === 'spectrum_gauge') {
    const fallbackSg = buildGroundedSpectrumGauge(excerpt);
    props.title = shortenLabel(props.title || fallbackSg.title, 4);
    props.leftLabel = shortenLabel(props.leftLabel || fallbackSg.leftLabel, 2, 14);
    props.rightLabel = shortenLabel(props.rightLabel || fallbackSg.rightLabel, 2, 14);
    props.value = Math.max(0, Math.min(100, Number(props.value ?? fallbackSg.value)));
    props.valueDisplay = shortenLabel(props.valueDisplay || fallbackSg.valueDisplay, 3, 18);
    props.zone = ['low', 'mid', 'high'].includes(String(props.zone || '').toLowerCase())
      ? String(props.zone).toLowerCase()
      : props.value >= 67
        ? 'high'
        : props.value >= 34
          ? 'mid'
          : 'low';
  } else if (template === 'kinetic_beat') {
    const fb = buildGroundedKineticBeat(excerpt);
    props.kicker = sanitizeContextualDate(props.kicker || fb.kicker, excerpt, fullScript);
    if (Array.isArray(props.lines) && props.lines.length > 0) {
      props.lines = props.lines.map((l) => String(l || '').trim()).filter(Boolean).slice(0, 4);
    }
    const rawTxt = String(props.text || (Array.isArray(props.lines) ? props.lines.join(' ') : '') || fb.text).trim();
    const wArr = rawTxt.split(/\s+/).filter(Boolean);
    props.text = wArr.length > 16 ? `${wArr.slice(0, 16).join(' ')}…` : rawTxt;
    props.highlightWord = shortenLabel(props.highlightWord || fb.highlightWord, 4, 34);
    props.mood = ['neutral', 'accent', 'warning'].includes(String(props.mood || '').toLowerCase())
      ? String(props.mood).toLowerCase()
      : fb.mood;
    props.icon = props.icon ? sanitizeIconName(props.icon, 'sparkles') : '';
  } else if (template === 'code_window') {
    const fb = buildGroundedCodeWindow(excerpt);
    props.filename = shortenLabel(props.filename || fb.filename, 3, 36);
    props.language = ['js', 'bash', 'json', 'text'].includes(String(props.language || '').toLowerCase())
      ? String(props.language).toLowerCase()
      : fb.language;
    const rawCode = Array.isArray(props.codeLines) ? props.codeLines.map((l) => String(l ?? '').slice(0, 74)).filter((l) => l.trim().length > 0) : [];
    props.codeLines = rawCode.length >= 2 ? rawCode.slice(0, 8) : fb.codeLines;
    const hl = Number(props.highlightLine);
    props.highlightLine = Number.isInteger(hl) && hl >= 1 && hl <= props.codeLines.length ? hl : fb.highlightLine;
    props.callout = shortenLabel(props.callout || '', 5, 36);
  } else if (template === 'browser_card') {
    const fb = buildGroundedBrowserCard(excerpt);
    props.url = String(props.url || fb.url).trim().slice(0, 56);
    props.badge = shortenLabel(props.badge || fb.badge, 2, 16);
    props.title = shortenLabel(props.title || fb.title, 8, 64);
    props.body = shortenLabel(props.body || fb.body, 16, 110);
    props.metricPill = shortenLabel(props.metricPill || fb.metricPill, 6, 40);
    props.calloutStyle = ['circle', 'underline', 'none'].includes(String(props.calloutStyle || '').toLowerCase())
      ? String(props.calloutStyle).toLowerCase()
      : props.metricPill
        ? 'circle'
        : 'none';
    props.icon = sanitizeIconName(props.icon || fb.icon, 'globe');
  } else if (template === 'social_toast') {
    const fb = buildGroundedSocialToast(excerpt);
    props.kicker = shortenLabel(props.kicker || fb.kicker, 3, 26);
    const rawToasts = Array.isArray(props.toasts) && props.toasts.length > 0 ? props.toasts.slice(0, 3) : fb.toasts;
    props.toasts = rawToasts.map((t) => ({
      icon: sanitizeIconName(t?.icon || 'bell', 'bell'),
      app: shortenLabel(t?.app || 'ALERT', 2, 20),
      title: shortenLabel(t?.title || fb.toasts[0]?.title || 'Update', 7, 48),
      subtitle: shortenLabel(t?.subtitle || '', 7, 50),
      value: shortenLabel(t?.value || '', 3, 20),
      tone: ['neutral', 'positive', 'negative'].includes(String(t?.tone || '').toLowerCase())
        ? String(t.tone).toLowerCase()
        : 'neutral',
    }));
  }

  if (props.accentStyle && !ALLOWED_ACCENT_STYLES.has(props.accentStyle)) delete props.accentStyle;
  if (props.layout && !ALLOWED_LAYOUTS.has(props.layout)) props.layout = 'centered';
  if (props.cameraMove && !ALLOWED_CAMERA_MOVES.has(props.cameraMove)) delete props.cameraMove;
  const cleanMascot = sanitizeMascotProp(props.mascot);
  if (cleanMascot) props.mascot = cleanMascot;
  else delete props.mascot;

  return { template, props, overrideReason };
}

/**
 * Checks whether `tpl` violates TEMPLATE_COOLDOWN (3) at position `idx` within `list`:
 * Returns true if `tpl` is safe (NOT present in the last 3 scenes AND NOT in the last 3 graphic scenes).
 */
function isCooldownSafe(list, idx, tpl, cooldown = TEMPLATE_COOLDOWN) {
  if (tpl === 'broll_placeholder') return true;
  // 1) Check preceding `cooldown` scenes by index
  for (let back = 1; back <= cooldown; back++) {
    if (idx - back >= 0 && list[idx - back]?.template === tpl) return false;
  }
  // 2) Also check preceding `cooldown` graphic scenes so even across B-roll gaps variety stays high
  let gfxSeen = 0;
  for (let j = idx - 1; j >= 0 && gfxSeen < cooldown; j--) {
    const t = list[j]?.template;
    if (t && t !== 'broll_placeholder') {
      if (t === tpl) return false;
      gfxSeen++;
    }
  }
  return true;
}

/**
 * Picks the best strictly grounded, cooldown-safe template for scene `idx`, balancing usage across all 13 templates.
 */
function pickGroundedCooldownSafeGraphic(
  list,
  idx,
  localEval,
  { usageCounts, maxHeadlines, seenHeroMetrics, isAutomotive = false, lang = 'en' }
) {
  const isTr = lang === 'tr';
  const sc = list[idx];
  const excerpt = String(sc.scriptExcerpt || '').trim();
  const hlCountNow = usageCounts.get('headline_card') || 0;

  const isAllowedCandidate = (tpl, props) => {
    if (!tpl || tpl === 'broll_placeholder') return false;
    if (tpl === 'headline_card' && hlCountNow >= maxHeadlines) return false;
    if (!isCooldownSafe(list, idx, tpl)) return false;
    // Also check forward lookahead (up to cooldown) if later scenes already assigned
    for (let fwd = 1; fwd <= TEMPLATE_COOLDOWN; fwd++) {
      if (idx + fwd < list.length && list[idx + fwd]?.template === tpl) return false;
    }
    // Prevent repeating the exact same hero metric card if already shown
    if (['rolling_counter', 'progress_meter'].includes(tpl) && seenHeroMetrics) {
      const vals = collectPropsNumericValues(tpl, props);
      if (vals.length > 0 && vals.every((v) => seenHeroMetrics.has(v.key))) {
        return false;
      }
    }
    return true;
  };

  // 1) Prefer scored local candidates, adjusted for variety (-12 per prior use)
  const localCands = [...(localEval?.candidates || [])]
    .filter((c) => isAllowedCandidate(c.template, c.props))
    .sort((a, b) => (b.score - (usageCounts.get(b.template) || 0) * 12) - (a.score - (usageCounts.get(a.template) || 0) * 12));

  if (localCands.length > 0) {
    return {
      template: localCands[0].template,
      props: { ...localCands[0].props },
      aiReason: localCands[0].aiReason,
    };
  }

  // 2) Grounded universal editorial pool (strictly built from THIS scene's text!)
  // Includes kinetic_beat as the primary clean breather in Full Visual mode
  const narrativePool = [
    'kinetic_beat',
    'callout_zoom',
    'checklist_card',
    'versus_split',
    'process_flow',
    'spectrum_gauge',
    'timeline_strip',
    'browser_card',
    'social_toast',
    'headline_card',
  ].sort((a, b) => (usageCounts.get(a) || 0) - (usageCounts.get(b) || 0));

  for (const tpl of narrativePool) {
    if (tpl === 'headline_card' && hlCountNow >= maxHeadlines) continue;
    if (!isCooldownSafe(list, idx, tpl)) continue;
    let forwardConflict = false;
    for (let fwd = 1; fwd <= TEMPLATE_COOLDOWN; fwd++) {
      if (idx + fwd < list.length && list[idx + fwd]?.template === tpl) {
        forwardConflict = true;
        break;
      }
    }
    if (forwardConflict) continue;
    return {
      template: tpl,
      props: buildGroundedFallbackForTemplate(tpl, excerpt, { isAutomotive }),
      aiReason: isTr
        ? `Cümleye dayalı çeşitli görsel (${tpl}) seçildi`
        : `Grounded visual variety (${tpl}) selected from spoken line`,
    };
  }

  // 3) Relax forward lookahead (keep backward cooldown strictly enforced!)
  for (const tpl of narrativePool) {
    if (isCooldownSafe(list, idx, tpl)) {
      return {
        template: tpl,
        props: buildGroundedFallbackForTemplate(tpl, excerpt, { isAutomotive }),
        aiReason: isTr
          ? `Şablon soğuma dengesi → ${tpl} seçildi`
          : `Cooldown balance → ${tpl} selected`,
      };
    }
  }

  return {
    template: 'callout_zoom',
    props: buildCalloutZoomForSentence(excerpt),
    aiReason: isTr ? 'Büyüteç alıntı (callout_zoom) seçildi' : 'Callout Zoom selected',
  };
}

/**
 * Enforces all Phase 1 Infra Auto-Director Guardrails:
 * 1) Strict Grounding: every card's numbers & text MUST come from that scene (or immediate previous scene).
 * 2) Hero Metric De-duplication: never stamp the same hero metric (e.g. $10,000) repeatedly across unrelated scenes.
 * 3) Density Control: 'full' (100% graphics, 0 dark B-roll slots), 'high' (~75%), 'balanced' (~45%).
 * 4) Strict Template Cooldown = 3: NO template may repeat within 3 scenes (or 3 graphic scenes).
 * 5) Headline Quota (max 2 in balanced, up to ~25% in full/high so cooldown always stays diverse).
 * 6) Alternating dark_slate <-> newsprint & varied cameraMove across graphics.
 * 7) Mascot Default = "none" unless autoMascot === true!
 */
function enforceDirectorGuardrails(
  plannedScenes,
  evalsByIndex = [],
  { isAutomotive = false, fullScript = '', lang = 'en', density = 'full', autoMascot = false } = {}
) {
  const isTr = lang === 'tr';
  const safeDensity = normalizeDensity(density);
  const total = plannedScenes.length;
  if (total === 0) return [];

  const bounds = getDensityBounds(total, safeDensity);
  const maxHeadlines = safeDensity === 'full'
    ? Math.max(2, Math.floor(total * 0.22))
    : Math.min(2, Math.max(1, Math.floor(Math.max(3, bounds.target) * 0.34)));

  // Step 1: Sanitize all 13 templates & enforce STRICT GROUNDING against scene.scriptExcerpt + prevExcerpt
  const sanitized = plannedScenes.map((sc, idx) => {
    const excerpt = String(sc.scriptExcerpt || '');
    const prevExcerpt = idx > 0 ? String(plannedScenes[idx - 1]?.scriptExcerpt || '') : '';
    const localEval = evalsByIndex[idx] || null;

    let { template, props, overrideReason } = sanitizeTemplateProps(sc.template, sc.props, excerpt, {
      isAutomotive,
      fullScript,
      localEval,
    });

    // Strict Grounding Check: reject hallucinated numbers or unrelated dummy steps!
    const groundCheck = isSceneGroundedInContext(template, props, excerpt, prevExcerpt);
    if (!groundCheck.ok) {
      const groundedAlt = (localEval?.candidates || []).find((c) => {
        const chk = isSceneGroundedInContext(c.template, c.props, excerpt, prevExcerpt);
        return chk.ok;
      });
      if (groundedAlt) {
        template = groundedAlt.template;
        props = { ...groundedAlt.props };
        overrideReason = isTr
          ? `Sıkı bağlam kontrolü → ${groundedAlt.aiReason}`
          : `Strict grounding → ${groundedAlt.aiReason}`;
      } else if (excerpt) {
        template = 'callout_zoom';
        props = buildCalloutZoomForSentence(excerpt);
        overrideReason = isTr
          ? 'Sıkı bağlam kontrolü → Yalnızca bu cümleden büyüteç alıntı üretildi'
          : 'Strict grounding → Callout Zoom built directly from this line';
      } else {
        template = 'broll_placeholder';
        props = {};
      }
    }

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

  // Step 2: Prevent repeated hero metrics (e.g. $10,000 stamped 4 times across scenes that don't introduce it freshly)
  const seenHeroMetrics = new Set();
  for (let i = 0; i < sanitized.length; i++) {
    const sc = sanitized[i];
    if (sc.template === 'broll_placeholder') continue;
    if (['rolling_counter', 'progress_meter', 'stat_grid', 'bar_chart'].includes(sc.template)) {
      const shown = collectPropsNumericValues(sc.template, sc.props);
      const selfMetrics = new Set(extractMetricsFromSentence(sc.scriptExcerpt).map((m) => m.toValue));
      const allAlreadyShown = shown.length > 0 && shown.every((x) => seenHeroMetrics.has(x.key));
      const missingInSelf = shown.length > 0 && shown.every((x) => !selfMetrics.has(x.val));
      if (allAlreadyShown || (missingInSelf && seenHeroMetrics.size > 0)) {
        const nonNumAlt = (evalsByIndex[i]?.candidates || []).find(
          (c) => !['rolling_counter', 'progress_meter', 'stat_grid', 'bar_chart'].includes(c.template)
        );
        if (nonNumAlt) {
          sc.template = nonNumAlt.template;
          sc.props = { ...nonNumAlt.props };
          sc.aiReason = isTr
            ? `Tekrar eden metrik önlendi → ${nonNumAlt.aiReason}`
            : `Metric repeat avoided → ${nonNumAlt.aiReason}`;
        } else {
          sc.template = 'callout_zoom';
          sc.props = buildCalloutZoomForSentence(sc.scriptExcerpt);
          sc.aiReason = isTr
            ? 'Tekrar eden metrik önlendi → Büyüteç Alıntı seçildi'
            : 'Metric repeat avoided → Callout Zoom selected';
        }
      } else {
        shown.forEach((x) => seenHeroMetrics.add(x.key));
      }
    }
  }

  // Step 3: Opening hook (00:00) & closing punch (Final scene)
  if (sanitized[0] && sanitized[0].template === 'broll_placeholder' && sanitized[0].scriptExcerpt) {
    const firstEval = evalsByIndex[0];
    const pick = (firstEval?.candidates || []).find((c) => c.template !== 'headline_card') || firstEval?.best;
    if (pick) {
      sanitized[0].template = pick.template;
      sanitized[0].props = { ...pick.props };
      sanitized[0].aiReason = isTr
        ? `Açılış kancası (00:00) → ${pick.aiReason}`
        : `Opening hook (00:00) → ${pick.aiReason}`;
    } else {
      sanitized[0].template = 'headline_card';
      sanitized[0].props = buildHeadlineCardForSentence(sanitized[0].scriptExcerpt);
      sanitized[0].aiReason = isTr
        ? 'Açılış kancası (00:00) → Küpür Kartı seçildi'
        : 'Opening hook (00:00) → Headline Card selected';
    }
    sanitized[0].brollHint = '';
    sanitized[0]._priorityScore = 115;
  } else if (sanitized[0] && sanitized[0].template !== 'broll_placeholder') {
    sanitized[0]._priorityScore = Math.max(sanitized[0]._priorityScore, 115);
  }

  const lastIdx = sanitized.length - 1;
  if (lastIdx >= 2 && sanitized[lastIdx].scriptExcerpt) {
    if (sanitized[lastIdx].template === 'broll_placeholder') {
      const lastEval = evalsByIndex[lastIdx];
      const pmAlt = (lastEval?.candidates || []).find((c) => c.template === 'progress_meter');
      if (pmAlt) {
        sanitized[lastIdx].template = 'progress_meter';
        sanitized[lastIdx].props = { ...pmAlt.props };
        sanitized[lastIdx].aiReason = isTr
          ? 'Final kapanış → İlerleme Çubuğu seçildi'
          : 'Closing punch → Progress Meter selected';
      } else {
        sanitized[lastIdx].template = 'headline_card';
        sanitized[lastIdx].props = buildHeadlineCardForSentence(sanitized[lastIdx].scriptExcerpt, { badge: 'OUTRO' });
        sanitized[lastIdx].aiReason = isTr
          ? 'Sert kapanış özeti → Küpür Kartı seçildi'
          : 'Strong closing takeaway → Headline Card selected';
      }
      sanitized[lastIdx].brollHint = '';
    }
    sanitized[lastIdx]._priorityScore = Math.max(sanitized[lastIdx]._priorityScore, 108);
  }

  // Step 4: Match Density Target ('full' = 100%, 'high' = ~75%, 'balanced' = ~45%)
  const usageCounts = new Map();
  sanitized.forEach((s) => {
    if (s.template !== 'broll_placeholder') {
      usageCounts.set(s.template, (usageCounts.get(s.template) || 0) + 1);
    }
  });

  if (safeDensity === 'full') {
    // 100% Visual: convert EVERY broll_placeholder to a grounded, cooldown-safe graphic!
    for (let i = 0; i < sanitized.length; i++) {
      if (sanitized[i].template === 'broll_placeholder') {
        const pick = pickGroundedCooldownSafeGraphic(sanitized, i, evalsByIndex[i], {
          usageCounts,
          maxHeadlines,
          seenHeroMetrics,
          isAutomotive,
          lang,
        });
        sanitized[i].template = pick.template;
        sanitized[i].props = pick.props;
        sanitized[i].aiReason = pick.aiReason;
        sanitized[i].brollHint = '';
        usageCounts.set(pick.template, (usageCounts.get(pick.template) || 0) + 1);
      }
    }
  } else {
    // Trim if above bounds.max
    let graphicIndices = sanitized
      .map((s, idx) => ({ idx, score: s._priorityScore, tpl: s.template }))
      .filter((x) => x.tpl !== 'broll_placeholder');

    if (graphicIndices.length > bounds.max) {
      graphicIndices.sort((a, b) => b.score - a.score);
      const keepSet = new Set(graphicIndices.slice(0, bounds.target).map((x) => x.idx));
      sanitized.forEach((s, idx) => {
        if (s.template !== 'broll_placeholder' && !keepSet.has(idx)) {
          usageCounts.set(s.template, Math.max(0, (usageCounts.get(s.template) || 1) - 1));
          s.template = 'broll_placeholder';
          s.props = {};
          s.aiReason = isTr
            ? 'Ritim ve yoğunluk dengesi → CapCut B-Roll alanı bırakıldı'
            : 'Visual density balance → CapCut B-roll slot';
          s.brollHint = evalsByIndex[idx]?.brollHint || generateBrollHint(s.scriptExcerpt, { isAutomotive, lang });
        }
      });
    }

    // Top up if below bounds.min (especially for 'high' ~75%!)
    let currentGfxCount = sanitized.filter((s) => s.template !== 'broll_placeholder').length;
    if (currentGfxCount < bounds.min) {
      const brollRanked = sanitized
        .map((s, idx) => ({ idx, score: evalsByIndex[idx]?.best?.score ?? 50 }))
        .filter((x) => sanitized[x.idx].template === 'broll_placeholder')
        .sort((a, b) => b.score - a.score);

      for (const b of brollRanked) {
        if (currentGfxCount >= bounds.target) break;
        const pick = pickGroundedCooldownSafeGraphic(sanitized, b.idx, evalsByIndex[b.idx], {
          usageCounts,
          maxHeadlines,
          seenHeroMetrics,
          isAutomotive,
          lang,
        });
        sanitized[b.idx].template = pick.template;
        sanitized[b.idx].props = pick.props;
        sanitized[b.idx].aiReason = pick.aiReason;
        sanitized[b.idx].brollHint = '';
        usageCounts.set(pick.template, (usageCounts.get(pick.template) || 0) + 1);
        currentGfxCount++;
      }
    }

    // Long-gap prevention for balanced/high: NEVER leave > 16s of consecutive broll_placeholder silence
    const MAX_BROLL_GAP_SEC = 16.0;
    let curRunDur = 0;
    let runStart = -1;
    for (let i = 0; i < sanitized.length; i++) {
      if (sanitized[i].template === 'broll_placeholder') {
        if (runStart === -1) runStart = i;
        curRunDur += Number(sanitized[i].durationSec) || 0;
        if (curRunDur > MAX_BROLL_GAP_SEC) {
          const midIdx = Math.floor((runStart + i) / 2);
          const pick = pickGroundedCooldownSafeGraphic(sanitized, midIdx, evalsByIndex[midIdx], {
            usageCounts,
            maxHeadlines,
            seenHeroMetrics,
            isAutomotive,
            lang,
          });
          sanitized[midIdx].template = pick.template;
          sanitized[midIdx].props = pick.props;
          sanitized[midIdx].aiReason = isTr
            ? `Uzun B-Roll boşluğu kırıldı → ${pick.aiReason}`
            : `Long B-roll gap broken → ${pick.aiReason}`;
          sanitized[midIdx].brollHint = '';
          usageCounts.set(pick.template, (usageCounts.get(pick.template) || 0) + 1);
          runStart = midIdx + 1;
          curRunDur = 0;
          for (let r = runStart; r <= i; r++) {
            curRunDur += Number(sanitized[r].durationSec) || 0;
          }
        }
      } else {
        runStart = -1;
        curRunDur = 0;
      }
    }
  }

  // Step 5: Enforce headline_card quota (keep highest priority headlines, convert excess)
  const hlIndices = sanitized
    .map((s, idx) => ({ idx, priority: idx === lastIdx ? 120 : idx === 0 ? 110 : s._priorityScore }))
    .filter((x) => sanitized[x.idx].template === 'headline_card')
    .sort((a, b) => b.priority - a.priority);

  if (hlIndices.length > maxHeadlines) {
    const keepHl = new Set(hlIndices.slice(0, maxHeadlines).map((x) => x.idx));
    for (const h of hlIndices) {
      if (keepHl.has(h.idx)) continue;
      usageCounts.set('headline_card', Math.max(0, (usageCounts.get('headline_card') || 1) - 1));
      const pick = pickGroundedCooldownSafeGraphic(sanitized, h.idx, evalsByIndex[h.idx], {
        usageCounts,
        maxHeadlines: 0, // do not pick headline_card again
        seenHeroMetrics,
        isAutomotive,
        lang,
      });
      sanitized[h.idx].template = pick.template;
      sanitized[h.idx].props = pick.props;
      sanitized[h.idx].aiReason = pick.aiReason;
      usageCounts.set(pick.template, (usageCounts.get(pick.template) || 0) + 1);
    }
  }

  // Step 6: STRICT TEMPLATE COOLDOWN = 3 (Hard Code-Level Enforcement!)
  // Recompute clean usage counts as we sweep left-to-right; no template may repeat within last 3 scenes or 3 graphics.
  const sweepUsage = new Map();
  for (let i = 0; i < sanitized.length; i++) {
    const cur = sanitized[i];
    if (cur.template === 'broll_placeholder') continue;

    if (!isCooldownSafe(sanitized, i, cur.template, TEMPLATE_COOLDOWN)) {
      const pick = pickGroundedCooldownSafeGraphic(sanitized, i, evalsByIndex[i], {
        usageCounts: sweepUsage,
        maxHeadlines,
        seenHeroMetrics,
        isAutomotive,
        lang,
      });
      cur.template = pick.template;
      cur.props = pick.props;
      cur.aiReason = isTr
        ? `${pick.aiReason} (şablon soğuma=3)`
        : `${pick.aiReason} (cooldown=3 variety)`;
    }
    sweepUsage.set(cur.template, (sweepUsage.get(cur.template) || 0) + 1);
  }

  // Step 7: Split overlong (> 6.0s) graphic scenes ONLY when density !== 'full'
  const cleaned = sanitized.map(({ _priorityScore, ...rest }) => rest);
  const paced = splitOverlongGraphicScenes(cleaned, 6.0, 5.0, {
    isAutomotive,
    lang,
    density: safeDensity,
  });

  // Step 8: Alternate themes ("dark_slate" <-> "newsprint") AND vary cameraMove across sequential graphics
  let graphicCounter = 0;
  let lastGfxCam = null;
  for (const sc of paced) {
    if (sc.template === 'broll_placeholder') {
      if (!sc.brollHint) {
        sc.brollHint = generateBrollHint(sc.scriptExcerpt, { isAutomotive, lang });
      }
      continue;
    }
    const assignedTheme = graphicCounter % 2 === 0 ? 'dark_slate' : 'newsprint';
    const defaultCam = CAMERA_MOVES[graphicCounter % CAMERA_MOVES.length];
    let cam = sc.props?.cameraMove && ALLOWED_CAMERA_MOVES.has(sc.props.cameraMove) ? sc.props.cameraMove : defaultCam;
    if (cam === lastGfxCam) {
      cam = CAMERA_MOVES[(CAMERA_MOVES.indexOf(cam) + 1) % CAMERA_MOVES.length];
    }
    sc.props = {
      ...(sc.props || {}),
      theme: assignedTheme,
      cameraMove: cam,
    };
    lastGfxCam = cam;
    graphicCounter++;
  }

  // Step 9: Mascot Default = "none" (ONLY populate mascot when autoMascot === true!)
  if (autoMascot !== true) {
    for (const sc of paced) {
      if (sc.props && sc.props.mascot) {
        delete sc.props.mascot;
      }
    }
  } else {
    const gfxList = paced.filter((s) => s.template !== 'broll_placeholder');
    if (gfxList.length > 0) {
      const minMascots = Math.min(gfxList.length, Math.max(1, Math.floor(paced.length * 0.35)));
      const maxMascots = Math.min(gfxList.length, Math.max(minMascots, Math.round(paced.length * 0.45)));

      let withMascot = gfxList.filter((s) => s.props?.mascot?.pose && s.props.mascot.pose !== 'none');

      if (withMascot.length > maxMascots) {
        const keep = new Set(withMascot.slice(0, maxMascots));
        for (const s of withMascot) {
          if (!keep.has(s)) delete s.props.mascot;
        }
        withMascot = gfxList.filter((s) => s.props?.mascot?.pose && s.props.mascot.pose !== 'none');
      }

      if (withMascot.length < minMascots) {
        const targetCount = Math.min(maxMascots, Math.max(minMascots, Math.round(paced.length * 0.4)));
        const candidates = gfxList.filter((s) => !s.props?.mascot?.pose || s.props.mascot.pose === 'none');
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
  }

  return paced;
}

/**
 * Priority 2: Advanced Bilingual (EN default + TR) Local Scoring Auto-Director (All 13 Templates).
 */
function runLocalAutoDirector(scenes, availableLogos = [], { lang = 'en', density = 'full', autoMascot = false } = {}) {
  const safeDensity = normalizeDensity(density);
  const fullScript = scenes.map((s) => s.scriptExcerpt || '').join(' ');
  const isAutomotive = isAutomotiveContext(fullScript);
  const evals = scenes.map((sc, idx) =>
    evaluateSceneLocally(sc, availableLogos, {
      isAutomotive,
      prevExcerpt: idx > 0 ? scenes[idx - 1]?.scriptExcerpt || '' : '',
      lang,
    })
  );

  const total = scenes.length;
  const bounds = getDensityBounds(total, safeDensity);
  const maxHeadlines = safeDensity === 'full' ? Math.max(2, Math.floor(total * 0.22)) : 2;

  const ranked = evals
    .map((ev, idx) => ({ idx, ev, best: ev.best, score: ev.best ? ev.best.score : -1 }))
    .filter((r) => r.best && (safeDensity === 'full' || r.score >= 52))
    .sort((a, b) => b.score - a.score);

  const chosenMap = new Map();
  const usedCounts = new Map();

  for (const r of ranked) {
    if (chosenMap.size >= bounds.target) break;
    const isCooldownOk = (tpl) => {
      for (let d = 1; d <= TEMPLATE_COOLDOWN; d++) {
        if (chosenMap.get(r.idx - d)?.template === tpl) return false;
        if (chosenMap.get(r.idx + d)?.template === tpl) return false;
      }
      return true;
    };
    const sortedCands = [...(r.ev.candidates || [])].sort(
      (a, b) => (b.score - (usedCounts.get(b.template) || 0) * 12) - (a.score - (usedCounts.get(a.template) || 0) * 12)
    );
    const validPick = sortedCands.find(
      (c) =>
        (safeDensity === 'full' || c.score >= 52) &&
        isCooldownOk(c.template) &&
        (c.template !== 'headline_card' || (usedCounts.get('headline_card') || 0) < maxHeadlines)
    );
    if (validPick) {
      chosenMap.set(r.idx, validPick);
      usedCounts.set(validPick.template, (usedCounts.get(validPick.template) || 0) + 1);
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

  return enforceDirectorGuardrails(rawPlanned, evals, {
    isAutomotive,
    fullScript,
    lang,
    density: safeDensity,
    autoMascot,
  });
}

/**
 * Priority 1: Gemini Flash LLM Auto-Director V2 (Density + Cooldown=3 + Strict Grounding + Optional Mascot).
 */
async function runGeminiAutoDirector(
  scenes,
  availableLogos = [],
  apiKey,
  { lang = 'en', density = 'full', autoMascot = false } = {}
) {
  const isTr = lang === 'tr';
  const safeDensity = normalizeDensity(density);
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
    ? 'Her sahne için 1 kısa satırlık Türkçe "aiReason" ve varsa "broll_placeholder" için somut Türkçe "brollHint" yaz.'
    : 'Write a concise 1-line English "aiReason" for every scene and a concrete English "brollHint" for any "broll_placeholder" scene.';

  const densityInstruction =
    safeDensity === 'full'
      ? 'FULL VISUAL (100%): DO NOT use "broll_placeholder" on ANY scene! Every single scene MUST have a grounded editorial graphic from the 13 templates.'
      : safeDensity === 'high'
        ? 'HIGH DENSITY (~75%): Assign graphics to roughly 70%-80% of scenes; use "broll_placeholder" sparingly (~25%) for short breathing beats.'
        : 'BALANCED (~45%): Assign graphics to roughly 40%-50% of scenes and leave the remaining storytelling beats as "broll_placeholder" (never > 15s consecutive gap).';

  const mascotInstruction = autoMascot
    ? `2D SHEEP MASCOT (ENABLED — ~35%-45% OF SCENES): Attach optional "mascot" inside "props" ONLY on punchy reaction/data graphic moments (never on "broll_placeholder"):
      "mascot": { "pose": "skeptical"|"working"|"curious"|"panic"|"fleeced", "anchor": "bottom-right"|"bottom-left", "scale": 0.32, "note": "<dry 2-4 word editorial margin note in ${isTr ? 'Turkish' : 'English'}>", "enterDelaySec": 0.25 }`
    : '2D SHEEP MASCOT (DISABLED BY DEFAULT): DO NOT include "mascot" in any scene props. Leave mascot completely omitted.';

  const prompt = `You are a broadcast-grade YouTube documentary art director (Vox / Johnny Harris / MagnatesMedia level, "AI Director V2").
Analyze the timed voiceover scenes below and select the strongest visual storytelling beat for a CapCut Base Track from 17 editorial templates.

AVAILABLE 18 TEMPLATES (broll_placeholder + 17 Infographics):
0. "broll_placeholder": props: {} — Clean dark matte canvas for CapCut B-roll/meme overlays.
1. "kinetic_beat": Clean typographic breather for strong narrative / transition lines with NO numbers (prevents visual fatigue in Full Visual mode). props: { "kicker": "SHORT TAG", "text": "<punchy 6-14 words>", "highlightWord": "<1-3 words from text>", "mood": "neutral"|"accent"|"warning", "icon": "<allowed icon or empty>" }
2. "code_window": Editorial code / terminal window for code, libraries, CLI, APIs, bugs. props: { "filename": "auto-director.js", "language": "js"|"bash"|"json"|"text", "codeLines": ["line 1", "line 2", "line 3", "line 4"], "highlightLine": 2, "callout": "SHORT NOTE" }
3. "browser_card": Minimal web / platform card for social posts, URLs, dashboards, profile stats. props: { "url": "x.com/handle", "badge": "LIVE", "title": "SHORT TITLE", "body": "1-2 short lines", "metricPill": "10 Views • 0 Likes", "calloutStyle": "circle"|"underline"|"none", "icon": "globe" }
4. "social_toast": 1-3 stacked notification / receipt cards with local Lucide icons. props: { "kicker": "UPDATES", "toasts": [{ "icon": "bell", "app": "STRIPE", "title": "Payment", "subtitle": "Just now", "value": "+$250", "tone": "positive"|"negative"|"neutral" }] }
5. "rolling_counter": Single hero number. props: { "fromValue": 0, "toValue": <num>, "prefix": "$/€ or empty", "suffix": "+/%/K or empty", "decimals": 0, "topBadge": "<short label>", "accentColor": "#E5A93C"|"#D93829", "icon": "none"|"car"|"money"|"warning"|"target" }
   - CRITICAL: If toValue === 0, fromValue MUST be 0 (NEVER count down from a positive number!).
6. "stat_grid": 2-4 heterogeneous metrics in one clean board. props: { "title": "SHORT TITLE", "items": [{ "label": "LABEL", "value": 55, "prefix": "", "suffix": "", "decimals": 0, "highlight": false }, ...] }
7. "progress_meter": Current vs target budget/goal. props: { "title": "SHORT TITLE", "current": 0, "target": 10000, "prefix": "$", "suffix": "", "subtitle": "SHORT NOTE", "milestones": [] }
8. "versus_split": Topic-agnostic 2-column contrast. props: { "title": "SHORT TITLE", "left": { "heading": "LEFT", "points": ["Point A", "Point B"], "tone": "negative" }, "right": { "heading": "RIGHT", "points": ["Point C", "Point D"], "tone": "positive" } }
9. "checklist_card": Rules / steps card (2-5 short items). props: { "title": "SHORT TITLE", "subtitle": "", "items": [{ "text": "Item A", "status": "cross" }, { "text": "Item B", "status": "check" }] }
10. "process_flow": System / workflow diagram (3-4 steps). props: { "title": "SHORT TITLE", "steps": [{ "label": "STEP 1", "sublabel": "Note", "highlight": false }, ...] }
11. "callout_zoom": Document / quote / rule magnifier. props: { "sourceLabel": "KEY EXCERPT", "contextTop": "", "highlightQuote": "<max 10-12 words>", "contextBottom": "", "calloutNote": "SHORT NOTE" }
12. "line_chart": ONLY when text contains real numeric trend points (NEVER invent fake numbers!). props: { "kicker": "TREND", "title": "TITLE", "unit": "$", "points": [{ "label": "P1", "value": 10 }, ...], "highlightIndex": 2, "annotation": "PEAK" }
13. "spectrum_gauge": Risk / odds / difficulty / score needle (0-100). props: { "title": "SHORT TITLE", "leftLabel": "LOW", "rightLabel": "HIGH", "value": 75, "valueDisplay": "HIGH", "zone": "low"|"mid"|"high" }
14. "timeline_strip": Horizontal chronological timeline (3-5 steps). props: { "kicker": "TIMELINE", "title": "TITLE", "endVariant": "goal"|"danger"|"neutral", "steps": [{ "date": "DAY 1", "label": "START", "detail": "Setup", "active": false }, ...] }
15. "brand_vs": ONLY when comparing >= 2 distinct real brands. props: { "title": "A VS B", "left": { "logo": "", "brand": "A", "metricLabel": "", "metricValue": "", "barPercent": "", "color": "#D93829" }, "right": { ... } }
16. "bar_chart": ONLY when text contains >= 2 comparable same-unit numbers (NEVER invent fake numbers!). props: { "kicker": "DATA", "title": "COMPARISON", "unit": "$", "orientation": "vertical"|"horizontal", "items": [{ "label": "A", "value": 100, "highlight": true }, ...] }
17. "headline_card": Editorial clipping card (MAX 2 in balanced mode). props: { "source": "NOTE", "date": "DAY 01", "badge": "FOCUS", "headline": "<short headline>", "highlightText": "<2-4 words>" }

ALLOWED LOCAL LUCIDE ICON KEYS (strictly pick ONLY from this list for any "icon" field):
${JSON.stringify(ICON_NAMES)}

AVAILABLE LOCAL LOGOS: ${JSON.stringify(availableLogos)}

CRITICAL DIRECTOR RULES:
1. VISUAL DENSITY: ${densityInstruction}
2. STRICT TEMPLATE COOLDOWN = 3 (MANDATORY): NEVER repeat the same template within 3 scenes (if scene i uses template T, scenes i+1, i+2, and i+3 MUST NOT use T!). Spread selections evenly across all 17 templates.
3. STRICT GROUNDING (CRITICAL): Every card title, bullet, step, quote, code line, and metric MUST come strictly from THAT scene's own "text" (or immediate previous scene's direct context). NEVER invent numbers for "bar_chart"/"line_chart", NEVER invent unrelated steps, and NEVER repeat a hero metric in scenes that do NOT mention it!
4. TEMPLATE MATCHING: Use "kinetic_beat" for non-numeric commentary/transitions; "code_window" for code/CLI/bugs/APIs; "browser_card"/"social_toast" for social stats, URLs, notifications, receipts; "timeline_strip" for chronological phases; "bar_chart"/"line_chart" ONLY when real comparable numbers exist in the sentence.
5. NEVER HALLUCINATE "2024": Never invent years unless spoken; use contextual labels or current year ${curYear}.
6. UNIT SAFETY: Never mix different units in "bar_chart" — use "stat_grid".
7. ZERO COUNTER: If target is 0, set "fromValue": 0 and "toValue": 0.
8. MINIMAL TEXT: Max 2-4 words per bullet/label.
9. ALTERNATE STYLE: Alternate "theme" ("dark_slate"|"newsprint") and vary "cameraMove" ("zoom_in"|"zoom_out"|"pan_left"|"pan_right").
10. TOPIC-AGNOSTIC VISUALS: Never use "icon": "car" on non-automotive videos; use "endVariant": "goal" for goals/challenges.
11. ${mascotInstruction}
12. LANGUAGE: ${reasonLangInstruction}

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
            temperature: 0.3,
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

      const localEvals = scenes.map((sc, idx) =>
        evaluateSceneLocally(sc, availableLogos, {
          isAutomotive,
          prevExcerpt: idx > 0 ? scenes[idx - 1]?.scriptExcerpt || '' : '',
          lang,
        })
      );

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

      const guarded = enforceDirectorGuardrails(merged, localEvals, {
        isAutomotive,
        fullScript,
        lang,
        density: safeDensity,
        autoMascot,
      });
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
 * Main Auto-Director V2 entrypoint (EN default + TR, 13 Templates, Density, Cooldown=3, Strict Grounding, Opt-in Mascot):
 * - Priority 1: Gemini Flash API if GEMINI_API_KEY is configured in .env (skipped when forceLocal: true)
 * - Priority 2: Advanced Bilingual Local Multi-Signal Scoring Director (automatic fallback)
 */
export async function planBaseTrackWithDirector({
  scenes = [],
  availableLogos = ['bmw', 'ford', 'toyota'],
  lang = 'en',
  density = 'full',
  autoMascot = false,
  forceLocal = false,
  onLog = () => {},
} = {}) {
  const safeLang = lang === 'tr' ? 'tr' : 'en';
  const isTr = safeLang === 'tr';
  const safeDensity = normalizeDensity(density);
  const enableMascot = autoMascot === true;

  if (!Array.isArray(scenes) || scenes.length === 0) {
    return {
      scenes: [],
      directorMeta: {
        engine: 'local',
        engineLabel: isTr ? 'Yerel Akıllı Motor (TR/EN)' : 'Local Smart Engine (EN/TR)',
        graphicCount: 0,
        sceneCount: 0,
        graphicRatioPct: 0,
        density: safeDensity,
        autoMascot: enableMascot,
        cooldown: TEMPLATE_COOLDOWN,
        lang: safeLang,
        plannedAt: new Date().toISOString(),
      },
    };
  }

  const apiKey = forceLocal ? '' : String(process.env.GEMINI_API_KEY || '').trim();
  let plannedScenes = null;
  let engine = 'local';
  let engineLabel = isTr ? 'Yerel Akıllı Motor (TR/EN)' : 'Local Smart Engine (EN/TR)';
  let fallbackReason = null;

  if (apiKey) {
    try {
      onLog(
        isTr
          ? `[AI Yönetmen V2] Gemini Flash ile planlama yapılıyor (yoğunluk: ${safeDensity}, soğuma: ${TEMPLATE_COOLDOWN})...`
          : `[AI Director V2] Planning with Gemini Flash (density: ${safeDensity}, cooldown: ${TEMPLATE_COOLDOWN})...`
      );
      const res = await runGeminiAutoDirector(scenes, availableLogos, apiKey, {
        lang: safeLang,
        density: safeDensity,
        autoMascot: enableMascot,
      });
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
    plannedScenes = runLocalAutoDirector(scenes, availableLogos, {
      lang: safeLang,
      density: safeDensity,
      autoMascot: enableMascot,
    });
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
      density: safeDensity,
      autoMascot: enableMascot,
      cooldown: TEMPLATE_COOLDOWN,
      lang: safeLang,
      fallbackReason,
      plannedAt: new Date().toISOString(),
    },
  };
}
