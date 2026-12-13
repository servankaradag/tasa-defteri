import fetch from 'node-fetch';

const ALLOWED_TEMPLATES = new Set([
  'broll_placeholder',
  'rolling_counter',
  'timeline_strip',
  'brand_vs',
  'bar_chart',
  'headline_card',
]);

const ALLOWED_ICONS = new Set(['none', 'car', 'money', 'warning', 'target']);
const ALLOWED_END_VARIANTS = new Set(['goal', 'danger', 'neutral']);
const ALLOWED_THEMES = new Set(['dark_slate', 'newsprint']);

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

function formatShortNumber(num, prefix = '', suffix = '') {
  const abs = Math.abs(num);
  let body;
  if (abs >= 1_000_000_000) body = `${Number((num / 1_000_000_000).toFixed(1))}B`;
  else if (abs >= 1_000_000) body = `${Number((num / 1_000_000).toFixed(1))}M`;
  else if (abs >= 10_000) body = `${Number((num / 1_000).toFixed(1)).toString().replace(/\.0$/, '')}K`;
  else body = num.toLocaleString('en-US');
  return `${prefix}${body}${suffix}`;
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

function extractMetricsFromSentence(sentence) {
  const s = String(sentence || '');
  const found = [];

  // 1) Currency digits: "$10,000", "$500", "€2,000", "$10K", "$1.5M"
  const currDigitRx = /([€£$])\s*(\d+(?:[.,]\d{3})*(?:[.,]\d+)?)\s*(k|m|b|milyar|billion|milyon|million|bin|thousand)?\b/gi;
  let m;
  while ((m = currDigitRx.exec(s)) !== null) {
    const prefix = m[1];
    const unit = (m[3] || '').toLowerCase();
    const rawNum = unit ? Number(m[2].replace(',', '.')) : Number(m[2].replace(/[.,](?=\d{3}\b)/g, '').replace(',', '.'));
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
    if (!found.some((f) => f.toValue === num)) {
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
  const unitLabel = rawUnit.startsWith('day') || rawUnit === 'gün'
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

/**
 * Checks whether a bar_chart mixes incompatible units (e.g., followers vs dollars) — CRITICAL Phase 0 guardrail.
 */
function hasMixedUnitsInBarChart(props) {
  const bars = Array.isArray(props?.bars) ? props.bars : [];
  if (bars.length < 2) return true;

  // Check explicit per-bar prefix/suffix mismatch
  const prefixes = new Set(bars.map((b) => String(b.prefix ?? props.prefix ?? '').trim()));
  const suffixes = new Set(bars.map((b) => String(b.suffix ?? props.suffix ?? '').trim()));
  if (prefixes.size > 1 || suffixes.size > 1) return true;

  // Check semantic label categories (currency vs audience vs time)
  const classifyLabel = (lbl) => {
    const l = String(lbl || '').toLowerCase();
    if (/\$|€|£|dollar|usd|euro|fund|cash|money|revenue|income|cost|price|lira|dolar|para|gelir/.test(l)) return 'currency';
    if (/follow|sub|user|member|client|customer|view|takip|abone|kullanıcı/.test(l)) return 'audience';
    if (/day|week|month|year|hour|gün|hafta|ay|yıl/.test(l)) return 'time';
    return 'generic';
  };
  const cats = new Set(bars.map((b) => classifyLabel(b.label)).filter((c) => c !== 'generic'));
  if (cats.size > 1) return true;

  return false;
}

function buildHeadlineCardForSentence(text, { badge = 'KEY POINT', source = 'NOTE · ARCHIVE', date = '2026' } = {}) {
  const clean = String(text || '').trim();
  const shortHeadline = clean.length > 92 ? `${clean.slice(0, 89).trim()}…` : clean;
  return {
    source,
    date,
    badge,
    headline: shortHeadline,
    highlightText: pickHighlightPhrase(shortHeadline),
    excerpt: '',
    roughEmphasis: { type: 'circle', color: '#D93829' },
  };
}

/**
 * Scores every candidate graphic template for a single sentence (Bilingual TR + EN, Unit-Safe & Topic-Agnostic).
 */
function evaluateSceneLocally(scene, availableLogos = [], { isAutomotive = false } = {}) {
  const text = String(scene.scriptExcerpt || '').trim();
  const lower = text.toLocaleLowerCase('tr-TR');
  if (!text) {
    return {
      best: null,
      candidates: [],
      isHumorOrStory: true,
      placeholderReason: 'Metinsiz aralık → CapCut B-Roll alanı bırakıldı',
    };
  }

  const years = extractYearsFromSentence(text);
  const durationChallenge = extractDurationChallenge(text);
  const metrics = extractMetricsFromSentence(text);
  const brands = detectBrandsInSentence(text, availableLogos);
  const sentenceDanger = isDangerTone(text);
  const sentenceGoal = isGoalTone(text);

  const humorHits = countKeywordHits(lower, [
    'şaka',
    'komik',
    'dayı',
    'mangal',
    'komşu',
    'bomba',
    'saçma',
    'pes',
    'ölümsüz',
    'şampiyon',
    'kupa',
    'hayal et',
    'düşünün',
    'peki ya',
    'ama dur',
    'işte asıl',
    'trajikomik',
    'delilik',
    'honestly',
    'they are right',
    'might fail',
    'that is fine',
    "that's fine",
    'beg brands',
    'no company cares',
    'funny',
    'crazy',
    'ridiculous',
    'just take a loan',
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
    'more than',
    'less than',
    'better than',
    'worse than',
    'outperformed',
    'rival',
    'leader',
    'difference',
  ]);

  const crisisOrTimelineHits = countKeywordHits(lower, [
    'kriz',
    'rekor',
    'zirve',
    'patlama',
    'dönüm',
    'yıllar',
    'süreç',
    'tarih',
    'yılında',
    'itibaren',
    'başladı',
    'yükseldi',
    'tırman',
    'crisis',
    'record',
    'peak',
    'surge',
    'crash',
    'next ',
    'timeline',
    'journey',
    'history',
    'started',
    'challenge',
    'roadmap',
    'milestone',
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
    'garaja sokmayın',
    'park et',
    'skandal',
    'nhtsa',
    'itiraf',
    'kural',
    'deney',
    'report',
    'official',
    'warning',
    'bulletin',
    'lawsuit',
    'investigation',
    'recall',
    'scandal',
    'public experiment',
    'experiment',
    'only one rule',
    'one rule',
    'approves or rejects',
    'video engine',
    'from scratch',
    'episode one',
    'stays public',
    'proof',
    'announcement',
    'document',
  ]);

  const chartHits = countKeywordHits(lower, [
    'oranı',
    'payı',
    'dağılım',
    'sıralama',
    'en çok',
    'en yüksek',
    'yüzde',
    'pazar',
    'piyasa',
    'liste',
    'lider',
    'bölümü',
    'share',
    'market',
    'ranking',
    'breakdown',
    'distribution',
    'percentage',
    'percent',
    'top ',
    'highest',
    'compare',
  ]);

  const humorPenalty = humorHits > 0 ? 28 * humorHits : 0;
  const candidates = [];

  // 1) timeline_strip candidate (Calendar years OR Challenge durations like "30 days")
  if (years.length > 0) {
    const score = 76 + (years.length >= 2 ? 22 : 0) + crisisOrTimelineHits * 9 + (metrics.length > 0 ? 8 : 0) - humorPenalty;
    const peakYear = years[years.length - 1];
    const primaryMetric = metrics[0];
    const endVariant = sentenceDanger ? 'danger' : sentenceGoal ? 'goal' : 'neutral';
    let nodes;
    if (years.length >= 2) {
      const picked = years.slice(0, 4);
      nodes = picked.map((yr, idx) => {
        const isLast = idx === picked.length - 1;
        return {
          year: String(yr),
          value: isLast && primaryMetric ? primaryMetric.shortLabel : idx === 0 ? 'START' : isLast ? 'PEAK' : 'SHIFT',
          label: isLast ? (endVariant === 'danger' ? 'CRISIS' : endVariant === 'goal' ? 'GOAL' : 'FOCUS') : '',
          critical: isLast,
        };
      });
    } else {
      nodes = [
        { year: String(peakYear - 4), value: 'PREV', label: '', critical: false },
        { year: String(peakYear - 2), value: 'RISE', label: '', critical: false },
        {
          year: String(peakYear),
          value: primaryMetric ? primaryMetric.shortLabel : String(peakYear),
          label: endVariant === 'danger' ? 'CRISIS PEAK' : endVariant === 'goal' ? 'TARGET' : 'MILESTONE',
          critical: true,
        },
      ];
    }
    const reasonTag =
      years.length >= 2
        ? `${years[0]}–${peakYear} yıl geçişi`
        : sentenceDanger
          ? `${peakYear} yılı ve kriz/uyarı vurgusu`
          : `${peakYear} yıl vurgusu`;
    candidates.push({
      template: 'timeline_strip',
      score,
      aiReason: `${reasonTag} → Zaman Çizelgesi seçildi`,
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
    const score = 78 + crisisOrTimelineHits * 8 - humorPenalty;
    candidates.push({
      template: 'timeline_strip',
      score,
      aiReason: `${raw} süreç / hedef planı → Zaman Çizelgesi (${endVariant}) seçildi`,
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

  // 2) rolling_counter candidate (Unit-clean single hero metric + dynamic topic-appropriate icon)
  if (metrics.length > 0) {
    const topM = metrics[0];
    const isStrongMetric =
      topM.kind === 'currency' || topM.kind === 'scaled' || topM.toValue >= 1000 || topM.kind === 'unit_stat';
    const score =
      (isStrongMetric ? 84 : 68) +
      (topM.kind === 'currency' ? 6 : 0) +
      crisisOrTimelineHits * 5 -
      humorPenalty;
    const iconChoice = pickRollingCounterIcon(topM, text, { isAutomotive });
    candidates.push({
      template: 'rolling_counter',
      score,
      aiReason: `Vurucu sayısal veri (${topM.shortLabel}) → Sayaç seçildi`,
      props: {
        fromValue: 0,
        toValue: topM.toValue,
        prefix: topM.prefix || '',
        suffix: topM.suffix || '',
        decimals: topM.decimals ?? 0,
        topBadge: topM.badge || (brands[0] ? brands[0].display : years[0] ? String(years[0]) : ''),
        accentColor: sentenceDanger ? '#D93829' : '#E5A93C',
        icon: iconChoice,
        roughEmphasis: { type: 'circle', color: sentenceDanger ? '#D93829' : '#E5A93C' },
      },
    });
  }

  // 3) brand_vs candidate (strictly >= 2 distinct brands!)
  if (brands.length >= 2) {
    const b1 = brands[0];
    const b2 = brands[1];
    const score = 74 + comparisonHits * 12 + (b1.hasLogo || b2.hasLogo ? 6 : 0) - humorPenalty;
    const m1 = metrics[0]?.shortLabel || '';
    const m2 = metrics[1]?.shortLabel || '';
    candidates.push({
      template: 'brand_vs',
      score,
      aiReason: `${b1.display} ve ${b2.display} kıyaslaması → Marka VS seçildi`,
      props: {
        title: `${b1.display} VS ${b2.display}`,
        left: {
          logo: b1.hasLogo ? b1.key : '',
          brand: b1.display,
          metricLabel: '',
          metricValue: m1,
          barPercent: m1 ? 78 : '',
          color: '#D93829',
        },
        right: {
          logo: b2.hasLogo ? b2.key : '',
          brand: b2.display,
          metricLabel: '',
          metricValue: m2,
          barPercent: m2 ? 46 : '',
          color: '#E5A93C',
        },
      },
    });
  }

  // 4) bar_chart candidate — STRICT UNIT COMPATIBILITY: only when >=2 comparable metrics share the SAME unit!
  const pctMetrics = metrics.filter((x) => x.unitType === 'percent');
  const sameUnitGroups = new Map();
  for (const mt of metrics) {
    const list = sameUnitGroups.get(mt.unitType) || [];
    list.push(mt);
    sameUnitGroups.set(mt.unitType, list);
  }
  const comparableGroup = Array.from(sameUnitGroups.values()).find((g) => g.length >= 2) || null;

  if (comparableGroup || (chartHits > 0 && brands.length >= 2 && pctMetrics.length >= 2)) {
    const useGroup = pctMetrics.length >= 2 ? pctMetrics : comparableGroup;
    const sharedPrefix = useGroup[0]?.prefix || '';
    const sharedSuffix = useGroup[0]?.suffix || '';
    const sharedDecimals = useGroup.every((x) => Number.isInteger(x.toValue)) ? 0 : 1;
    const score = 68 + chartHits * 10 + useGroup.length * 6 - humorPenalty;
    const bars = useGroup.slice(0, 4).map((mt, i) => ({
      label: brands[i]?.display || mt.badge || `ITEM ${i + 1}`,
      value: mt.toValue,
      highlight: i === 0,
    }));
    candidates.push({
      template: 'bar_chart',
      score,
      aiReason: 'Aynı birimde kıyaslanabilir veriler → Çubuk Grafik seçildi',
      props: {
        title: brands.length >= 2 ? 'BRAND COMPARISON' : 'DATA BREAKDOWN',
        prefix: sharedPrefix,
        suffix: sharedSuffix,
        decimals: sharedDecimals,
        bars,
        roughEmphasis: { type: 'circle', color: '#D93829' },
      },
    });
  }

  // 5) headline_card candidate (official report, warning, challenge rule, public experiment, key thesis)
  if (evidenceHits > 0) {
    const score = 58 + evidenceHits * 13 + (brands.length > 0 ? 4 : 0) - humorPenalty;
    let sourceLabel = 'NOTE · ARCHIVE';
    let badgeLabel = 'KEY POINT';
    if (lower.includes('nhtsa')) {
      sourceLabel = 'NHTSA · OFFICIAL BULLETIN';
      badgeLabel = 'URGENT';
    } else if (lower.includes('rule') || lower.includes('kural') || lower.includes('approves or rejects')) {
      sourceLabel = 'PROJECT · RULES';
      badgeLabel = 'RULE #1';
    } else if (lower.includes('experiment') || lower.includes('deney')) {
      sourceLabel = 'PUBLIC EXPERIMENT';
      badgeLabel = 'LIVE LOG';
    } else if (lower.includes('episode')) {
      sourceLabel = 'SERIES LOG';
      badgeLabel = 'EPISODE 01';
    } else if (lower.includes('video engine') || lower.includes('from scratch')) {
      sourceLabel = 'BUILD LOG';
      badgeLabel = 'CUSTOM ENGINE';
    } else if (brands[0]) {
      sourceLabel = `${brands[0].display} · NOTICE`;
      badgeLabel = 'REPORT';
    } else if (sentenceDanger) {
      sourceLabel = 'OFFICIAL NOTICE';
      badgeLabel = 'URGENT';
    }

    candidates.push({
      template: 'headline_card',
      score,
      aiReason: 'Kilit kural / rapor / tez vurgusu → Küpür Kartı seçildi',
      props: buildHeadlineCardForSentence(text, {
        source: sourceLabel,
        badge: badgeLabel,
        date: years[0] ? String(years[0]) : '2026',
      }),
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  const placeholderReason =
    humorHits > 0
      ? 'Esprili / samimi anlatım → CapCut Meme veya B-Roll alanı'
      : 'Anlatım sahnesi → CapCut B-Roll alanı bırakıldı';

  return {
    best: candidates[0] || null,
    candidates,
    isHumorOrStory: humorHits > 0 || candidates.length === 0,
    placeholderReason,
  };
}

/**
 * Splits any graphic scene longer than maxGraphicSec (default 5.5s, cap at 5.0s) into:
 * [Graphic (5.0s)] + [broll_placeholder (remaining)] so a graphic NEVER stays frozen on screen!
 */
function splitOverlongGraphicScenes(scenes, maxGraphicSec = 6.0, targetGraphicSec = 5.0) {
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
        aiReason: 'Grafik 5 sn sonra B-Roll alanına devredildi (ekran donmasını önler)',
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
 * Enforces all Phase 0 anti-slop director guardrails on any plan (Gemini LLM or Local Scorer):
 * 1) Unit safety on bar_chart (never mix different units like followers & dollars!).
 * 2) Topic-agnostic icon & endVariant sanitization (no car icon on non-car videos, no danger red on goals!).
 * 3) First scene (00:00) hook & final scene closing headline_card priority.
 * 4) Graphic density stays balanced (~35%-50% of scenes) + zero consecutive identical graphic templates.
 * 5) Splits graphic scenes > 6.0s so graphics never sit frozen on screen.
 * 6) Alternates theme ("dark_slate" <-> "newsprint") across sequential graphic scenes to prevent monotony.
 */
function enforceDirectorGuardrails(plannedScenes, evalsByIndex = [], { isAutomotive = false } = {}) {
  const total = plannedScenes.length;
  if (total === 0) return [];

  const maxGraphics = total <= 2 ? 1 : Math.max(1, Math.min(total - 1, Math.round(total * 0.48)));

  // Step 1: Sanitize props, enforce unit compatibility & topic-agnostic visuals
  const sanitized = plannedScenes.map((sc, idx) => {
    let tpl = ALLOWED_TEMPLATES.has(sc.template) ? sc.template : 'broll_placeholder';
    let props = sc.props && typeof sc.props === 'object' ? { ...sc.props } : {};
    let aiReason = String(sc.aiReason || '').trim();
    const excerpt = String(sc.scriptExcerpt || '');

    // CRITICAL: Block mixed-unit bar_chart (e.g. followers vs dollars)
    if (tpl === 'bar_chart' && hasMixedUnitsInBarChart(props)) {
      const localEval = evalsByIndex[idx];
      const safeAlt = (localEval?.candidates || []).find(
        (c) => c.template === 'rolling_counter' || c.template === 'headline_card'
      );
      if (safeAlt) {
        tpl = safeAlt.template;
        props = { ...safeAlt.props };
        aiReason = `Farklı birimler bar grafikte birleştirilmedi → ${safeAlt.template === 'rolling_counter' ? 'Sayaç' : 'Küpür Kartı'} seçildi`;
      } else {
        tpl = 'headline_card';
        props = buildHeadlineCardForSentence(excerpt, { source: 'KEY DATA', badge: 'STATUS' });
        aiReason = 'Farklı birimler bar grafikte birleştirilmedi → Küpür Kartı seçildi';
      }
    }

    // Topic-agnostic rolling_counter icon & decimals cleanup
    if (tpl === 'rolling_counter') {
      let iconVal = String(props.icon || 'none').toLowerCase();
      if (iconVal === 'car_alert') iconVal = 'car';
      if (!ALLOWED_ICONS.has(iconVal)) iconVal = 'none';
      if (iconVal === 'car' && !isAutomotive) iconVal = 'none';
      props.icon = iconVal;
      props.prefix = props.prefix || '';
      props.suffix = props.suffix || '';
      if (props.decimals === undefined || props.decimals === null || props.decimals === '') {
        const tv = Number(props.toValue ?? props.endValue ?? 0);
        props.decimals = Number.isInteger(tv) ? 0 : 1;
      }
    }

    // Clean bar_chart formatting fields (never force "%")
    if (tpl === 'bar_chart') {
      props.prefix = props.prefix || '';
      props.suffix = props.suffix ?? '';
      if (props.decimals === undefined || props.decimals === null || props.decimals === '') {
        const allInts = (props.bars || []).every((b) => Number.isInteger(Number(b.value) || 0));
        props.decimals = allInts ? 0 : 1;
      }
    }

    // Topic-agnostic timeline_strip endVariant ("goal" | "danger" | "neutral")
    if (tpl === 'timeline_strip') {
      let ev = String(props.endVariant || '').toLowerCase();
      if (!ALLOWED_END_VARIANTS.has(ev)) {
        ev = isDangerTone(excerpt) ? 'danger' : isGoalTone(excerpt) ? 'goal' : 'neutral';
      }
      if (ev === 'danger' && !isDangerTone(excerpt) && isGoalTone(excerpt)) {
        ev = 'goal';
      }
      props.endVariant = ev;
    }

    // Strip dummy #1 / AVG / FOCUS / BENCHMARK from brand_vs
    if (tpl === 'brand_vs') {
      for (const sideKey of ['left', 'right']) {
        if (props[sideKey] && typeof props[sideKey] === 'object') {
          const val = String(props[sideKey].metricValue || '').trim();
          const lbl = String(props[sideKey].metricLabel || '').trim();
          if (val === '#1' || val.toUpperCase() === 'AVG') props[sideKey].metricValue = '';
          if (lbl.toUpperCase() === 'FOCUS' || lbl.toUpperCase() === 'BENCHMARK') props[sideKey].metricLabel = '';
        }
      }
    }

    return {
      ...sc,
      template: tpl,
      props: tpl === 'broll_placeholder' ? {} : props,
      aiReason:
        aiReason ||
        (tpl === 'broll_placeholder'
          ? evalsByIndex[idx]?.placeholderReason || 'Anlatım sahnesi → CapCut B-Roll alanı bırakıldı'
          : 'AI Yönetmen seçimi'),
      _priorityScore: Number(sc._priorityScore ?? evalsByIndex[idx]?.best?.score ?? 70),
    };
  });

  // Step 2: Opening hook (Scene #1 at 00:00) — avoid starting on an empty dark screen if script exists
  if (sanitized[0] && sanitized[0].template === 'broll_placeholder' && sanitized[0].scriptExcerpt) {
    const firstEval = evalsByIndex[0];
    if (firstEval?.best && firstEval.best.score >= 52) {
      sanitized[0].template = firstEval.best.template;
      sanitized[0].props = { ...firstEval.best.props };
      sanitized[0].aiReason = `Açılış kancası (00:00) → ${firstEval.best.aiReason}`;
      sanitized[0]._priorityScore = 115;
    } else {
      sanitized[0].template = 'headline_card';
      sanitized[0].props = buildHeadlineCardForSentence(sanitized[0].scriptExcerpt, {
        source: 'OPENING HOOK',
        badge: 'START',
      });
      sanitized[0].aiReason = 'Açılış kancası (00:00) → İlk saniyede izleyiciyi tutmak için Küpür Kartı seçildi';
      sanitized[0]._priorityScore = 110;
    }
  } else if (sanitized[0] && sanitized[0].template !== 'broll_placeholder') {
    sanitized[0]._priorityScore = Math.max(sanitized[0]._priorityScore, 110);
  }

  // Step 3: Closing punch (Final scene) — prioritize crisp summarizing headline_card when >= 3 scenes
  const lastIdx = sanitized.length - 1;
  if (lastIdx >= 2 && sanitized[lastIdx].scriptExcerpt) {
    if (sanitized[lastIdx].template === 'broll_placeholder') {
      sanitized[lastIdx].template = 'headline_card';
      sanitized[lastIdx].props = buildHeadlineCardForSentence(sanitized[lastIdx].scriptExcerpt, {
        source: 'FINAL TAKEAWAY',
        badge: 'OUTRO',
      });
      sanitized[lastIdx].aiReason = 'Sert kapanış özeti → Küpür Kartı seçildi';
      sanitized[lastIdx]._priorityScore = 105;
    } else {
      sanitized[lastIdx]._priorityScore = Math.max(sanitized[lastIdx]._priorityScore, 105);
    }
  }

  // Step 4: Respect ~35%-50% graphic budget (keep opening hook & closing punch + highest scoring middle scenes)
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
        s.aiReason = 'Ritim ve görsel denge koruması → CapCut B-Roll alanı bırakıldı';
      }
    });
  }

  // Step 5: Eliminate consecutive identical graphic templates
  for (let i = 1; i < sanitized.length; i++) {
    const prev = sanitized[i - 1];
    const cur = sanitized[i];
    if (cur.template !== 'broll_placeholder' && cur.template === prev.template) {
      const alt = (evalsByIndex[i]?.candidates || []).find(
        (c) => c.template !== prev.template && c.score >= 52 && sanitized[i + 1]?.template !== c.template
      );
      if (alt) {
        cur.template = alt.template;
        cur.props = { ...alt.props };
        cur.aiReason = `${alt.aiReason} (çeşitlilik dengesi)`;
      } else {
        cur.template = 'broll_placeholder';
        cur.props = {};
        cur.aiReason = 'Ardışık aynı grafik önlendi → CapCut B-Roll alanı bırakıldı';
      }
    }
  }

  // Step 6: Split overlong (> 6.0s) graphic scenes so animations never freeze on screen
  const cleaned = sanitized.map(({ _priorityScore, ...rest }) => rest);
  const paced = splitOverlongGraphicScenes(cleaned, 6.0, 5.0);

  // Step 7: Alternate themes ("dark_slate" <-> "newsprint") across sequential graphic scenes
  let graphicCounter = 0;
  for (const sc of paced) {
    if (sc.template === 'broll_placeholder') continue;
    const assignedTheme = graphicCounter % 2 === 0 ? 'dark_slate' : 'newsprint';
    sc.props = { ...(sc.props || {}), theme: assignedTheme };
    graphicCounter++;
  }

  return paced;
}

/**
 * Priority 2: Advanced Bilingual (TR + EN) Local Scoring Auto-Director.
 */
function runLocalAutoDirector(scenes, availableLogos = []) {
  const fullScript = scenes.map((s) => s.scriptExcerpt || '').join(' ');
  const isAutomotive = isAutomotiveContext(fullScript);
  const evals = scenes.map((sc) => evaluateSceneLocally(sc, availableLogos, { isAutomotive }));
  const total = scenes.length;
  const minGraphics = total >= 3 ? Math.max(1, Math.floor(total * 0.35)) : total >= 1 ? 1 : 0;
  const maxGraphics = total <= 2 ? 1 : Math.max(minGraphics, Math.min(total - 1, Math.round(total * 0.48)));

  const ranked = evals
    .map((ev, idx) => ({ idx, ev, best: ev.best, score: ev.best ? ev.best.score : -1 }))
    .filter((r) => r.best && r.score >= 52)
    .sort((a, b) => b.score - a.score);

  const chosenMap = new Map();
  for (const r of ranked) {
    if (chosenMap.size >= maxGraphics) break;
    const prevTpl = chosenMap.get(r.idx - 1)?.template || null;
    const nextTpl = chosenMap.get(r.idx + 1)?.template || null;
    const validPick = (r.ev.candidates || []).find(
      (c) => c.score >= 52 && c.template !== prevTpl && c.template !== nextTpl
    );
    if (validPick) {
      chosenMap.set(r.idx, validPick);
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
        _priorityScore: pick.score,
      };
    }
    const ev = evals[idx];
    const reason =
      ev.best && ev.best.score >= 52
        ? 'Ritim ve görsel denge koruması → CapCut B-Roll alanı bırakıldı'
        : ev.placeholderReason;
    return {
      ...sc,
      template: 'broll_placeholder',
      props: {},
      aiReason: reason,
      _priorityScore: 0,
    };
  });

  return enforceDirectorGuardrails(rawPlanned, evals, { isAutomotive });
}

/**
 * Priority 1: Gemini Flash LLM Auto-Director (supports TR + EN + strict Phase 0 rules).
 */
async function runGeminiAutoDirector(scenes, availableLogos = [], apiKey) {
  const models = ['gemini-3-flash-preview', 'gemini-3.1-flash-lite', 'gemini-flash-latest'];
  const fullScript = scenes.map((s) => s.scriptExcerpt || '').join(' ');
  const isAutomotive = isAutomotiveContext(fullScript);
  const sceneSummary = scenes.map((s, idx) => ({
    index: idx,
    id: s.id,
    startSec: s.startSec,
    endSec: s.endSec,
    durationSec: s.durationSec,
    text: s.scriptExcerpt || '',
  }));

  const prompt = `Sen profesyonel bir YouTube belgesel kurgu yönetmenisin ("AI Yönetmen").
Aşağıdaki zamanlanmış konuşma sahnelerini (Türkçe, İngilizce veya herhangi bir dilde olabilir) bağlamına göre analiz et ve CapCut ana katmanı (Base Track) için en etkili grafik kararlarını ver.

KULLANILABİLİR ŞABLONLAR VE PROPS ŞEMALARI:
1. "broll_placeholder": props: {} (CapCut'ta üzerine B-Roll veya meme konulacak sade koyu doku)
2. "rolling_counter": props: { "fromValue": 0, "toValue": <sayı>, "prefix": "<$/€ veya boş>", "suffix": "<+/%/K veya boş>", "decimals": 0, "topBadge": "<kısa uluslararası etiket>", "accentColor": "#E5A93C" veya "#D93829", "icon": "none" | "car" | "money" | "warning" | "target", "theme": "dark_slate" | "newsprint", "roughEmphasis": { "type": "circle", "color": "#D93829" } }
3. "timeline_strip": props: { "title": "30-DAY CHALLENGE veya 2018 — 2026", "endVariant": "goal" | "danger" | "neutral", "theme": "dark_slate" | "newsprint", "nodes": [{ "year": "DAY 1", "value": "$0", "label": "START", "critical": false }, ... (2-4 düğüm)], "roughEmphasis": { "type": "circle", "color": "#E5A93C" } }
4. "brand_vs": props: { "title": "BMW VS TOYOTA", "theme": "dark_slate" | "newsprint", "left": { "logo": "<mevcut logo veya boş>", "brand": "BMW", "metricLabel": "", "metricValue": "", "barPercent": "", "color": "#D93829" }, "right": { "logo": "<mevcut logo veya boş>", "brand": "TOYOTA", "metricLabel": "", "metricValue": "", "barPercent": "", "color": "#E5A93C" } }
5. "bar_chart": props: { "title": "SHORT TITLE", "prefix": "<$/€ veya boş>", "suffix": "<% veya boş>", "decimals": 0, "theme": "dark_slate" | "newsprint", "bars": [{ "label": "ITEM A", "value": 45, "highlight": true }, ... (2-4 sütun)], "roughEmphasis": { "type": "circle", "color": "#D93829" } }
6. "headline_card": props: { "source": "PUBLIC EXPERIMENT", "date": "2026", "badge": "RULE #1", "headline": "<kısa manşet>", "highlightText": "<manşet içinden 2-4 kelimelik vurgu>", "excerpt": "", "theme": "dark_slate" | "newsprint", "roughEmphasis": { "type": "circle", "color": "#D93829" } }

MEVCUT YEREL LOGOLAR (sadece bunlar logo alanına yazılabilir): ${JSON.stringify(availableLogos)}

KRİTİK YÖNETMEN KURALLARI (FAZ 0):
- BİRİM UYUMLULUĞU (ÇOK ÖNEMLİ): Farklı birimlere sahip iki veriyi (örneğin takipçi sayısı ile dolar kazancı) ASLA aynı "bar_chart" içine koyma! "bar_chart" yalnızca AYNI BİRİMDE kıyaslanabilir veriler için seçilir. Tekil sayı varsa "rolling_counter", farklı birimler varsa "headline_card" veya "broll_placeholder" seç.
- KONU-BAĞIMSIZ GÖRSELLER: Otomotiv dışı videolarda ASLA "icon": "car" kullanma (para için "money", hedef için "target", uyarı için "warning", sade için "none"). Hedef/büyüme/challenge anlatılarında ASLA "endVariant": "danger" seçme; mutlaka "endVariant": "goal" kullan ("danger" sadece gerçek kriz/yangın/geri çağırma içindir).
- FORMAT DOĞRULUĞU: Her "bar_chart" ve "rolling_counter" için doğru "prefix" (ör. "$"), "suffix" (yüzde değilse "" bırak, asla zorla "%" koyma) ve "decimals" (tam sayılarda 0) yaz.
- AÇILIŞ & KAPANIŞ: İlk sahne (00:00) boş "broll_placeholder" ile başlamasın; ilk saniyede izleyiciyi yakalayan vurucu bir grafik seç. Son sahnede kapanış cümlesi varsa özetleyici bir "headline_card" ata.
- TEMA DÖNÜŞÜMÜ & DENGE: Grafik sahnelerinde "dark_slate" ve "newsprint" temalarını dönüşümlü kullan. Sahnelerin %35-%50'sine grafik ata, asla arka arkaya aynı grafik şablonunu tekrarlama.
- "brand_vs" yalnızca en az 2 farklı marka kıyaslanıyorsa seçilsin; gerçek sayı yoksa metricValue/metricLabel boş ("") kalsın.
- Her sahne için 1 kısa satırlık Türkçe "aiReason" yaz.

SAHNELER:
${JSON.stringify(sceneSummary, null, 2)}

Sadece şu JSON formatında yanıt ver:
{ "scenes": [{ "id": "scene_01", "template": "...", "props": {}, "aiReason": "..." }] }`;

  let lastErr = null;
  for (const model of models) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 35000);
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
        lastErr = new Error(`Gemini ${model} bos sahne listesi dondu.`);
        continue;
      }

      const localEvals = scenes.map((sc) => evaluateSceneLocally(sc, availableLogos, { isAutomotive }));
      const merged = scenes.map((sc, idx) => {
        const match = aiList.find((x) => x.id === sc.id) || aiList[idx] || {};
        const tpl = ALLOWED_TEMPLATES.has(match.template) ? match.template : 'broll_placeholder';
        return {
          ...sc,
          template: tpl,
          props: tpl === 'broll_placeholder' ? {} : match.props && typeof match.props === 'object' ? match.props : {},
          aiReason: String(match.aiReason || '').trim(),
          _priorityScore: localEvals[idx]?.best?.score || 75,
        };
      });

      const guarded = enforceDirectorGuardrails(merged, localEvals, { isAutomotive });
      return { scenes: guarded, model };
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
    }
  }

  throw lastErr || new Error('Gemini API erisilemedi.');
}

/**
 * Main Auto-Director entrypoint (supports TR + EN seamlessly):
 * - Priority 1: Gemini Flash API if GEMINI_API_KEY is configured in .env
 * - Priority 2: Advanced Bilingual Local Multi-Signal Scoring Director (automatic fallback)
 */
export async function planBaseTrackWithDirector({
  scenes = [],
  availableLogos = ['bmw', 'ford', 'toyota'],
  onLog = () => {},
} = {}) {
  if (!Array.isArray(scenes) || scenes.length === 0) {
    return {
      scenes: [],
      directorMeta: {
        engine: 'local',
        engineLabel: 'Yerel Akıllı Motor (TR/EN)',
        graphicCount: 0,
        sceneCount: 0,
        graphicRatioPct: 0,
        plannedAt: new Date().toISOString(),
      },
    };
  }

  const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
  let plannedScenes = null;
  let engine = 'local';
  let engineLabel = 'Yerel Akıllı Motor (TR/EN)';
  let fallbackReason = null;

  if (apiKey) {
    try {
      onLog('[AI Yönetmen] Gemini Flash ile bağlamsal sahne planlaması yapılıyor...');
      const res = await runGeminiAutoDirector(scenes, availableLogos, apiKey);
      plannedScenes = res.scenes;
      engine = 'gemini';
      engineLabel = `Gemini Flash (${res.model})`;
      onLog(`[AI Yönetmen] ${engineLabel} planı başarıyla üretti.`);
    } catch (err) {
      fallbackReason = err.message;
      onLog(`[AI Yönetmen] Gemini erişilemedi (${err.message}) → Yerel Akıllı Motor devreye alındı.`);
    }
  }

  if (!plannedScenes) {
    plannedScenes = runLocalAutoDirector(scenes, availableLogos);
    engine = 'local';
    engineLabel = fallbackReason ? 'Yerel Akıllı Motor (TR/EN Fallback)' : 'Yerel Akıllı Motor (TR/EN)';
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
      fallbackReason,
      plannedAt: new Date().toISOString(),
    },
  };
}
