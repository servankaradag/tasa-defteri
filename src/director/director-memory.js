import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
export const DEFAULT_DIRECTOR_MEMORY_PATH = path.join(PROJECT_ROOT, 'data', 'director-memory.json');

export const REASON_CODE_DEFS = {
  word_salad: {
    tr: 'Kelime salatası / kopuk kutu',
    en: 'Word salad / chopped box',
    ruleTr: 'Cümleyi kelimelere bölüp infografik kutularına yığma; tek kelimelik yankı yerine anlamlı kavramsal başlıklar kur.',
    ruleEn: 'Do not chop sentences word-by-word into card slots; synthesize concise conceptual headings instead.',
  },
  off_topic: {
    tr: 'Konuyla alakasız şablon',
    en: 'Off-topic template',
    ruleTr: 'Şablonu yalnızca konuşma metnindeki somut konuya tam uyuyorsa seç; alakasız görsel metafor dayatma.',
    ruleEn: 'Choose a template only when it directly matches the spoken topic; never force an unrelated visual metaphor.',
  },
  fabricated_data: {
    tr: 'Uydurma sayı / yüzde',
    en: 'Fabricated number / percent',
    ruleTr: 'Metinde açıkça geçmeyen hiçbir yüzde, sayı, oran veya istatistiği asla uydurma.',
    ruleEn: 'Never invent percentages, numbers, ratios, or statistics not explicitly spoken in the scene.',
  },
  truncated_text: {
    tr: 'Yarım kesik başlık',
    en: 'Truncated title / clause',
    ruleTr: 'Kart başlıklarında yarım kesilmiş cümle veya havada kalan ek kullanma; 2–5 kelimelik tam fikir yaz.',
    ruleEn: 'Never leave truncated half-clauses inside card titles; write complete 2-5 word conceptual headlines.',
  },
  repetitive: {
    tr: 'Aynı şablon tekrarı',
    en: 'Repetitive template',
    ruleTr: 'Yakın sahnelerde aynı şablonu veya benzer görsel düzeni arka arkaya tekrarlama; çeşitlilik sağla.',
    ruleEn: 'Avoid repeating the same template or visual layout across nearby scenes; keep strong visual variety.',
  },
  wrong_language: {
    tr: 'Yanlış dil / İngilizce sızıntı',
    en: 'Wrong language / EN leak',
    ruleTr: 'Türkçe sahnelerde başlık, alt başlık, rozet ve eksen etiketlerinin tamamını eksiksiz Türkçe yaz.',
    ruleEn: 'Keep every title, subtitle, badge, and axis label strictly in the target narration language.',
  },
  custom: {
    tr: 'Özel yönetmen kuralı',
    en: 'Custom director rule',
    ruleTr: '',
    ruleEn: '',
  },
};

function createEmptyMemory() {
  return {
    version: 1,
    updatedAt: null,
    hardRules: [],
    corrections: [],
    goodExamples: [],
    templateStats: {},
  };
}

export function resolveMemoryPath(memoryPath = null) {
  if (typeof memoryPath === 'string' && memoryPath.trim()) {
    return path.resolve(memoryPath.trim());
  }
  const envPath = String(process.env.DIRECTOR_MEMORY_PATH || '').trim();
  if (envPath) {
    return path.resolve(envPath);
  }
  return DEFAULT_DIRECTOR_MEMORY_PATH;
}

function makeId(prefix = 'mem') {
  const rand = crypto.randomBytes(4).toString('hex');
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function cleanShortText(str, maxLen = 180) {
  const s = String(str || '').replace(/\s+/g, ' ').trim();
  if (s.length <= maxLen) return s;
  return `${s.slice(0, maxLen - 1).trim()}…`;
}

function normalizeCompareKey(str) {
  return String(str || '')
    .toLocaleLowerCase('tr-TR')
    .replace(/[^a-zçğıöşü0-9]+/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeKeywords(str) {
  const STOP = new Set([
    've', 'veya', 'ama', 'fakat', 'ancak', 'ile', 'için', 'bir', 'bu', 'şu', 'o', 'da', 'de', 'ki',
    'mi', 'mı', 'mu', 'mü', 'ne', 'daha', 'çok', 'en', 'olarak', 'olan', 'gibi', 'kadar', 'her',
    'the', 'and', 'for', 'that', 'this', 'with', 'from', 'your', 'into', 'are', 'was', 'not', 'but',
  ]);
  return new Set(
    normalizeCompareKey(str)
      .split(' ')
      .filter((w) => w.length >= 3 && !STOP.has(w))
  );
}

function jaccardSimilarity(setA, setB) {
  if (!setA.size || !setB.size) return 0;
  let inter = 0;
  for (const w of setA) {
    if (setB.has(w)) inter++;
  }
  const union = setA.size + setB.size - inter;
  return union > 0 ? inter / union : 0;
}

export function getCanonicalTemplateKey(template, props = null, sceneId = '') {
  const tpl = String(template || '').trim();
  if (!tpl) return 'broll_placeholder';
  if (tpl === 'custom_scene') {
    const sid = String(sceneId || props?.sceneId || '').trim();
    return sid ? `custom_scene:${sid}` : 'custom_scene';
  }
  return tpl;
}

export function summarizeSceneProps(template, props = {}) {
  const p = props && typeof props === 'object' ? props : {};
  const parts = [];
  const push = (label, val) => {
    if (val === undefined || val === null) return;
    const txt = String(val).replace(/\s+/g, ' ').trim();
    if (!txt) return;
    parts.push(label ? `${label}: ${txt.slice(0, 48)}` : txt.slice(0, 60));
  };

  if (template === 'custom_scene' && p.sceneId) push('sceneId', p.sceneId);
  if (p.title) push('title', p.title);
  if (p.headline) push('headline', p.headline);
  if (p.quote) push('quote', p.quote);
  if (p.text) push('text', p.text);
  if (p.targetValue !== undefined && p.targetValue !== '') push('value', `${p.prefix || ''}${p.targetValue}${p.suffix || ''}`);
  if (p.subtitle) push('sub', p.subtitle);
  if (p.beforeTitle || p.afterTitle) push('pair', `${p.beforeTitle || ''} -> ${p.afterTitle || ''}`);
  if (p.lightLabel || p.heavyLabel) push('scale', `${p.lightLabel || ''} vs ${p.heavyLabel || ''}`);
  if (p.gainLabel || p.costLabel) push('bars', `${p.gainLabel || ''} vs ${p.costLabel || ''}`);

  const listCandidates = [
    ['nodes', p.nodes],
    ['steps', p.steps],
    ['items', p.items],
    ['bars', p.bars],
    ['cards', p.cards],
    ['stages', p.stages],
    ['rules', p.rules],
    ['signals', p.signals],
    ['triggers', p.triggers],
    ['effects', p.effects],
    ['events', p.events],
    ['links', p.links],
    ['stats', p.stats],
    ['rows', p.rows],
    ['layers', p.layers],
  ];
  for (const [k, arr] of listCandidates) {
    if (!Array.isArray(arr) || arr.length === 0) continue;
    const lbls = arr
      .slice(0, 4)
      .map((it) => {
        if (typeof it === 'string') return it.trim();
        if (it && typeof it === 'object') {
          return String(it.label || it.title || it.text || it.name || it.value || it.headline || '').trim();
        }
        return '';
      })
      .filter(Boolean);
    if (lbls.length > 0) {
      parts.push(`${k}=[${lbls.join(' | ').slice(0, 72)}]`);
      break;
    }
  }

  return cleanShortText(parts.join(' · '), 150) || '(varsayılan props)';
}

function normalizeMemoryStructure(raw) {
  const base = createEmptyMemory();
  if (!raw || typeof raw !== 'object') return base;
  base.version = Number(raw.version) || 1;
  base.updatedAt = raw.updatedAt || null;
  base.hardRules = Array.isArray(raw.hardRules)
    ? raw.hardRules
        .filter((r) => r && typeof r.text === 'string' && r.text.trim())
        .map((r) => ({
          id: String(r.id || makeId('rule')),
          text: cleanShortText(r.text, 220),
          reasonCode: String(r.reasonCode || 'custom'),
          source: String(r.source || 'feedback'),
          weight: Math.max(1, Number(r.weight) || 1),
          createdAt: r.createdAt || new Date().toISOString(),
        }))
    : [];
  base.corrections = Array.isArray(raw.corrections)
    ? raw.corrections
        .filter((c) => c && (c.sceneText || c.badTemplate || c.goodTemplate))
        .map((c) => ({
          id: String(c.id || makeId('cor')),
          sceneText: cleanShortText(c.sceneText, 180),
          badTemplate: String(c.badTemplate || ''),
          badPropsSummary: cleanShortText(c.badPropsSummary, 160),
          goodTemplate: String(c.goodTemplate || ''),
          goodPropsSummary: cleanShortText(c.goodPropsSummary, 160),
          reasonCode: String(c.reasonCode || 'custom'),
          userNote: cleanShortText(c.userNote, 200),
          source: String(c.source || 'feedback'),
          projectId: c.projectId ? String(c.projectId) : '',
          sceneIndex: Number.isInteger(c.sceneIndex) ? c.sceneIndex : null,
          createdAt: c.createdAt || new Date().toISOString(),
        }))
    : [];
  base.goodExamples = Array.isArray(raw.goodExamples)
    ? raw.goodExamples
        .filter((g) => g && g.template)
        .map((g) => ({
          id: String(g.id || makeId('good')),
          sceneText: cleanShortText(g.sceneText, 180),
          template: String(g.template || ''),
          propsSummary: cleanShortText(g.propsSummary, 160),
          userNote: cleanShortText(g.userNote, 160),
          projectId: g.projectId ? String(g.projectId) : '',
          sceneIndex: Number.isInteger(g.sceneIndex) ? g.sceneIndex : null,
          createdAt: g.createdAt || new Date().toISOString(),
        }))
    : [];
  base.templateStats = {};
  if (raw.templateStats && typeof raw.templateStats === 'object') {
    for (const [k, v] of Object.entries(raw.templateStats)) {
      if (!k || !v || typeof v !== 'object') continue;
      base.templateStats[k] = {
        likes: Math.max(0, Number(v.likes) || 0),
        dislikes: Math.max(0, Number(v.dislikes) || 0),
        editedAway: Math.max(0, Number(v.editedAway) || 0),
        chosenManually: Math.max(0, Number(v.chosenManually) || 0),
      };
    }
  }
  return base;
}

function ensureStatEntry(mem, tplKey) {
  if (!tplKey) return null;
  if (!mem.templateStats[tplKey]) {
    mem.templateStats[tplKey] = { likes: 0, dislikes: 0, editedAway: 0, chosenManually: 0 };
  }
  return mem.templateStats[tplKey];
}

export function loadDirectorMemory({ memoryPath = null } = {}) {
  const filePath = resolveMemoryPath(memoryPath);
  try {
    if (!fs.existsSync(filePath)) {
      return createEmptyMemory();
    }
    const raw = fs.readFileSync(filePath, 'utf8');
    if (!raw.trim()) return createEmptyMemory();
    return normalizeMemoryStructure(JSON.parse(raw));
  } catch {
    return createEmptyMemory();
  }
}

export function saveDirectorMemory(memory, { memoryPath = null } = {}) {
  const filePath = resolveMemoryPath(memoryPath);
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const normalized = normalizeMemoryStructure(memory);
  normalized.updatedAt = new Date().toISOString();
  const tmpPath = `${filePath}.tmp.${process.pid}.${Date.now()}`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(normalized, null, 2)}\n`, 'utf8');
  fs.renameSync(tmpPath, filePath);
  return normalized;
}

function upsertHardRule(mem, { text, reasonCode = 'custom', source = 'feedback', weightDelta = 1 } = {}) {
  const cleaned = cleanShortText(text, 220);
  if (!cleaned || cleaned.length < 6) return null;
  const normNew = normalizeCompareKey(cleaned);
  const newTokens = tokenizeKeywords(cleaned);

  const existing = mem.hardRules.find((r) => {
    const normOld = normalizeCompareKey(r.text);
    if (normOld === normNew) return true;
    if (r.reasonCode === reasonCode && reasonCode !== 'custom') {
      const sim = jaccardSimilarity(tokenizeKeywords(r.text), newTokens);
      if (sim >= 0.7) return true;
    }
    return jaccardSimilarity(tokenizeKeywords(r.text), newTokens) >= 0.85;
  });

  if (existing) {
    existing.weight = Math.min(99, (Number(existing.weight) || 1) + Math.max(1, weightDelta));
    existing.createdAt = new Date().toISOString();
    // If user typed a richer custom rule over a generic default, keep the richer wording
    if (source === 'manual' && cleaned.length > existing.text.length) {
      existing.text = cleaned;
    }
    return existing;
  }

  const rule = {
    id: makeId('rule'),
    text: cleaned,
    reasonCode: String(reasonCode || 'custom'),
    source: String(source || 'feedback'),
    weight: Math.max(1, weightDelta),
    createdAt: new Date().toISOString(),
  };
  mem.hardRules.unshift(rule);
  if (mem.hardRules.length > 60) {
    mem.hardRules = mem.hardRules
      .sort((a, b) => (b.weight || 1) - (a.weight || 1) || String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, 60);
  }
  return rule;
}

export function addManualRule({ text, reasonCode = 'custom', memoryPath = null } = {}) {
  const mem = loadDirectorMemory({ memoryPath });
  const rule = upsertHardRule(mem, { text, reasonCode, source: 'manual', weightDelta: 2 });
  if (!rule) {
    throw new Error('Rule text must be at least 6 characters.');
  }
  const saved = saveDirectorMemory(mem, { memoryPath });
  return { rule, memory: saved };
}

export function recordSceneFeedback({
  type = 'dislike',
  sceneText = '',
  template = '',
  sceneId = '',
  props = {},
  reasonCode = 'custom',
  userNote = '',
  projectId = '',
  sceneIndex = null,
  lang = 'tr',
  memoryPath = null,
} = {}) {
  const mem = loadDirectorMemory({ memoryPath });
  const tplKey = getCanonicalTemplateKey(template, props, sceneId);
  const propsSummary = summarizeSceneProps(template, props);
  const cleanExcerpt = cleanShortText(sceneText, 180);
  const cleanNote = cleanShortText(userNote, 200);
  const safeReason = REASON_CODE_DEFS[reasonCode] ? reasonCode : 'custom';
  const stat = ensureStatEntry(mem, tplKey);
  const nowIso = new Date().toISOString();

  if (type === 'like') {
    if (stat) stat.likes += 1;
    const dupIdx = mem.goodExamples.findIndex(
      (g) =>
        (projectId && g.projectId === projectId && Number.isInteger(sceneIndex) && g.sceneIndex === sceneIndex) ||
        (normalizeCompareKey(g.sceneText) === normalizeCompareKey(cleanExcerpt) && g.template === tplKey)
    );
    const entry = {
      id: dupIdx >= 0 ? mem.goodExamples[dupIdx].id : makeId('good'),
      sceneText: cleanExcerpt,
      template: tplKey,
      propsSummary,
      userNote: cleanNote,
      projectId: String(projectId || ''),
      sceneIndex: Number.isInteger(sceneIndex) ? sceneIndex : null,
      createdAt: nowIso,
    };
    if (dupIdx >= 0) {
      mem.goodExamples.splice(dupIdx, 1);
    }
    mem.goodExamples.unshift(entry);
    if (mem.goodExamples.length > 60) mem.goodExamples = mem.goodExamples.slice(0, 60);
    const saved = saveDirectorMemory(mem, { memoryPath });
    return { entry, rule: null, memory: saved };
  }

  // Dislike / Teach flow
  if (stat) stat.dislikes += 1;

  // Derive a durable rule from userNote (priority) or reasonCode preset
  const def = REASON_CODE_DEFS[safeReason] || REASON_CODE_DEFS.custom;
  let ruleText = cleanNote;
  if (!ruleText && safeReason !== 'custom') {
    const baseRule = lang === 'en' ? def.ruleEn : def.ruleTr;
    ruleText =
      tplKey && tplKey !== 'broll_placeholder'
        ? `[${tplKey}] ${baseRule}`
        : baseRule;
  } else if (ruleText && tplKey && !ruleText.toLowerCase().includes(tplKey.toLowerCase()) && safeReason !== 'custom') {
    ruleText = `[${tplKey}] ${ruleText}`;
  }

  const rule = ruleText ? upsertHardRule(mem, { text: ruleText, reasonCode: safeReason, source: 'feedback', weightDelta: 1 }) : null;

  // Upsert correction record (prevent spam duplicates on the same scene)
  const existingIdx = mem.corrections.findIndex(
    (c) =>
      c.source === 'feedback' &&
      ((projectId && c.projectId === projectId && Number.isInteger(sceneIndex) && c.sceneIndex === sceneIndex) ||
        (normalizeCompareKey(c.sceneText) === normalizeCompareKey(cleanExcerpt) &&
          c.badTemplate === tplKey &&
          c.reasonCode === safeReason))
  );
  const correction = {
    id: existingIdx >= 0 ? mem.corrections[existingIdx].id : makeId('cor'),
    sceneText: cleanExcerpt,
    badTemplate: tplKey,
    badPropsSummary: propsSummary,
    goodTemplate: existingIdx >= 0 ? mem.corrections[existingIdx].goodTemplate : '',
    goodPropsSummary: existingIdx >= 0 ? mem.corrections[existingIdx].goodPropsSummary : '',
    reasonCode: safeReason,
    userNote: cleanNote || (lang === 'en' ? def.en : def.tr),
    source: 'feedback',
    projectId: String(projectId || ''),
    sceneIndex: Number.isInteger(sceneIndex) ? sceneIndex : null,
    createdAt: nowIso,
  };
  if (existingIdx >= 0) {
    mem.corrections.splice(existingIdx, 1);
  }
  mem.corrections.unshift(correction);
  if (mem.corrections.length > 80) mem.corrections = mem.corrections.slice(0, 80);

  const saved = saveDirectorMemory(mem, { memoryPath });
  return { entry: correction, rule, memory: saved };
}

export function recordReplanOutcome({
  projectId = '',
  sceneIndex = null,
  sceneText = '',
  badTemplate = '',
  badProps = {},
  goodTemplate = '',
  goodProps = {},
  reasonCode = 'custom',
  userNote = '',
  memoryPath = null,
} = {}) {
  const mem = loadDirectorMemory({ memoryPath });
  const badKey = getCanonicalTemplateKey(badTemplate, badProps);
  const goodKey = getCanonicalTemplateKey(goodTemplate, goodProps);
  const badSummary = summarizeSceneProps(badTemplate, badProps);
  const goodSummary = summarizeSceneProps(goodTemplate, goodProps);
  const cleanExcerpt = cleanShortText(sceneText, 180);
  const nowIso = new Date().toISOString();

  const existingIdx = mem.corrections.findIndex(
    (c) =>
      c.source === 'feedback' &&
      ((projectId && c.projectId === projectId && Number.isInteger(sceneIndex) && c.sceneIndex === sceneIndex) ||
        (normalizeCompareKey(c.sceneText) === normalizeCompareKey(cleanExcerpt) && c.badTemplate === badKey))
  );

  if (existingIdx >= 0) {
    mem.corrections[existingIdx].goodTemplate = goodKey;
    mem.corrections[existingIdx].goodPropsSummary = goodSummary;
    mem.corrections[existingIdx].createdAt = nowIso;
    if (userNote) mem.corrections[existingIdx].userNote = cleanShortText(userNote, 200);
  } else {
    mem.corrections.unshift({
      id: makeId('cor'),
      sceneText: cleanExcerpt,
      badTemplate: badKey,
      badPropsSummary: badSummary,
      goodTemplate: goodKey,
      goodPropsSummary: goodSummary,
      reasonCode: REASON_CODE_DEFS[reasonCode] ? reasonCode : 'custom',
      userNote: cleanShortText(userNote, 200),
      source: 'feedback',
      projectId: String(projectId || ''),
      sceneIndex: Number.isInteger(sceneIndex) ? sceneIndex : null,
      createdAt: nowIso,
    });
  }

  if (mem.corrections.length > 80) mem.corrections = mem.corrections.slice(0, 80);
  return saveDirectorMemory(mem, { memoryPath });
}

export function recordManualEdit({
  sceneText = '',
  oldTemplate = '',
  oldProps = {},
  newTemplate = '',
  newProps = {},
  projectId = '',
  sceneIndex = null,
  memoryPath = null,
} = {}) {
  const oldKey = getCanonicalTemplateKey(oldTemplate, oldProps);
  const newKey = getCanonicalTemplateKey(newTemplate, newProps);
  const oldSummary = summarizeSceneProps(oldTemplate, oldProps);
  const newSummary = summarizeSceneProps(newTemplate, newProps);

  // Ignore no-op saves where neither template nor meaningful props changed
  if (oldKey === newKey && normalizeCompareKey(oldSummary) === normalizeCompareKey(newSummary)) {
    return { recorded: false, memory: loadDirectorMemory({ memoryPath }) };
  }

  const mem = loadDirectorMemory({ memoryPath });
  const nowIso = new Date().toISOString();
  const cleanExcerpt = cleanShortText(sceneText, 180);

  if (oldKey !== newKey) {
    const oldStat = ensureStatEntry(mem, oldKey);
    const newStat = ensureStatEntry(mem, newKey);
    if (oldStat) oldStat.editedAway += 1;
    if (newStat) newStat.chosenManually += 1;
  }

  // Update recent manual_edit entry for the same project + sceneIndex (within 15 min) instead of duplicating
  const fifteenMinMs = 15 * 60 * 1000;
  const nowMs = Date.now();
  const existingIdx = mem.corrections.findIndex((c) => {
    if (c.source !== 'manual_edit') return false;
    if (projectId && c.projectId === projectId && Number.isInteger(sceneIndex) && c.sceneIndex === sceneIndex) {
      const age = Math.abs(nowMs - Date.parse(c.createdAt || 0));
      return Number.isFinite(age) ? age <= fifteenMinMs : true;
    }
    return false;
  });

  if (existingIdx >= 0) {
    mem.corrections[existingIdx].goodTemplate = newKey;
    mem.corrections[existingIdx].goodPropsSummary = newSummary;
    mem.corrections[existingIdx].createdAt = nowIso;
  } else {
    mem.corrections.unshift({
      id: makeId('cor'),
      sceneText: cleanExcerpt,
      badTemplate: oldKey,
      badPropsSummary: oldSummary,
      goodTemplate: newKey,
      goodPropsSummary: newSummary,
      reasonCode: oldKey !== newKey ? 'off_topic' : 'custom',
      userNote: oldKey !== newKey ? `Manuel şablon değişimi: ${oldKey} → ${newKey}` : `Manuel metin/prop düzenlemesi (${newKey})`,
      source: 'manual_edit',
      projectId: String(projectId || ''),
      sceneIndex: Number.isInteger(sceneIndex) ? sceneIndex : null,
      createdAt: nowIso,
    });
  }

  if (mem.corrections.length > 80) mem.corrections = mem.corrections.slice(0, 80);
  const saved = saveDirectorMemory(mem, { memoryPath });
  return { recorded: true, memory: saved };
}

export function deleteMemoryItem({ collection, id, memoryPath = null } = {}) {
  const allowed = new Set(['hardRules', 'corrections', 'goodExamples']);
  if (!allowed.has(collection)) {
    throw new Error(`Invalid memory collection: ${collection}`);
  }
  const mem = loadDirectorMemory({ memoryPath });
  const before = mem[collection].length;
  mem[collection] = mem[collection].filter((item) => item.id !== id);
  const deleted = mem[collection].length < before;
  const saved = saveDirectorMemory(mem, { memoryPath });
  return { deleted, memory: saved };
}

export function consolidateMemory({ memoryPath = null } = {}) {
  const mem = loadDirectorMemory({ memoryPath });
  const rulesBefore = mem.hardRules.length;
  const correctionsBefore = mem.corrections.length;
  const goodBefore = mem.goodExamples.length;

  // 1) Merge similar hardRules (Jaccard >= 0.72 or exact normalized match), summing weights
  const mergedRules = [];
  const sortedRules = [...mem.hardRules].sort(
    (a, b) => (b.weight || 1) - (a.weight || 1) || String(b.createdAt).localeCompare(String(a.createdAt))
  );
  for (const r of sortedRules) {
    const rKey = normalizeCompareKey(r.text);
    const rToks = tokenizeKeywords(r.text);
    const match = mergedRules.find((m) => {
      if (normalizeCompareKey(m.text) === rKey) return true;
      const sim = jaccardSimilarity(tokenizeKeywords(m.text), rToks);
      return sim >= 0.72 && (m.reasonCode === r.reasonCode || sim >= 0.85);
    });
    if (match) {
      match.weight = Math.min(99, (match.weight || 1) + (r.weight || 1));
      if (String(r.createdAt) > String(match.createdAt)) match.createdAt = r.createdAt;
    } else {
      mergedRules.push({ ...r });
    }
  }
  mem.hardRules = mergedRules.slice(0, 40);

  // 2) Deduplicate corrections by (normalized sceneText + badTemplate + goodTemplate)
  const seenCor = new Map();
  for (const c of mem.corrections) {
    const key = `${normalizeCompareKey(c.sceneText)}||${c.badTemplate}||${c.goodTemplate}`;
    const prev = seenCor.get(key);
    if (!prev) {
      seenCor.set(key, { ...c });
    } else if (String(c.createdAt) > String(prev.createdAt)) {
      seenCor.set(key, { ...c, userNote: c.userNote || prev.userNote });
    }
  }
  mem.corrections = Array.from(seenCor.values())
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 60);

  // 3) Deduplicate goodExamples by (normalized sceneText + template)
  const seenGood = new Map();
  for (const g of mem.goodExamples) {
    const key = `${normalizeCompareKey(g.sceneText)}||${g.template}`;
    if (!seenGood.has(key)) seenGood.set(key, { ...g });
  }
  mem.goodExamples = Array.from(seenGood.values())
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, 45);

  const saved = saveDirectorMemory(mem, { memoryPath });
  return {
    memory: saved,
    stats: {
      rulesBefore,
      rulesAfter: saved.hardRules.length,
      correctionsBefore,
      correctionsAfter: saved.corrections.length,
      goodBefore,
      goodAfter: saved.goodExamples.length,
    },
  };
}

export function resetMemory({ memoryPath = null } = {}) {
  return saveDirectorMemory(createEmptyMemory(), { memoryPath });
}

/**
 * Prompt-bloat-protected injection block for Gemini/Groq Director, Self-Repair & Single-Scene Replan.
 * Hard limits: max 12 hardRules, max 6 relevant/recent corrections, max 4 goodExamples, max 5 cautioned templates.
 */
export function buildMemoryPromptBlock({
  sceneTexts = [],
  lang = 'tr',
  maxRules = 12,
  maxCorrections = 6,
  maxGoodExamples = 4,
  memoryPath = null,
} = {}) {
  const mem = loadDirectorMemory({ memoryPath });
  const ctxTokens = tokenizeKeywords(Array.isArray(sceneTexts) ? sceneTexts.join(' ') : String(sceneTexts || ''));

  const topRules = [...mem.hardRules]
    .sort((a, b) => (b.weight || 1) - (a.weight || 1) || String(b.createdAt).localeCompare(String(a.createdAt)))
    .slice(0, Math.max(0, maxRules));

  const scoredCorrections = [...mem.corrections]
    .map((c, idx) => {
      const overlap = ctxTokens.size > 0 ? jaccardSimilarity(ctxTokens, tokenizeKeywords(`${c.sceneText} ${c.userNote}`)) : 0;
      const hasPairBonus = c.goodTemplate ? 0.35 : 0;
      const recencyBonus = Math.max(0, 0.25 - idx * 0.01);
      return { item: c, score: overlap * 2.0 + hasPairBonus + recencyBonus };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(0, maxCorrections))
    .map((x) => x.item);

  const scoredGood = [...mem.goodExamples]
    .map((g, idx) => {
      const overlap = ctxTokens.size > 0 ? jaccardSimilarity(ctxTokens, tokenizeKeywords(`${g.sceneText} ${g.userNote}`)) : 0;
      const recencyBonus = Math.max(0, 0.25 - idx * 0.01);
      return { item: g, score: overlap * 2.0 + recencyBonus };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(0, maxGoodExamples))
    .map((x) => x.item);

  const cautionedTemplates = Object.entries(mem.templateStats || {})
    .map(([tpl, st]) => {
      const neg = (Number(st?.dislikes) || 0) + (Number(st?.editedAway) || 0);
      const pos = (Number(st?.likes) || 0) + (Number(st?.chosenManually) || 0);
      return { tpl, neg, pos };
    })
    .filter((x) => x.neg >= 2 && x.neg > x.pos)
    .sort((a, b) => b.neg - a.neg)
    .slice(0, 5);

  if (
    topRules.length === 0 &&
    scoredCorrections.length === 0 &&
    scoredGood.length === 0 &&
    cautionedTemplates.length === 0
  ) {
    return '';
  }

  const lines = [
    lang === 'tr'
      ? 'ÖĞRENİLMİŞ YÖNETMEN HAFIZASI (KULLANICI GERİ BİLDİRİMLERİ — KESİNLİKLE UY):'
      : 'LEARNED DIRECTOR MEMORY (USER FEEDBACK — STRICTLY OBEY):',
  ];

  if (topRules.length > 0) {
    lines.push('HARD RULES (highest priority):');
    topRules.forEach((r, idx) => {
      const wTag = r.weight > 1 ? ` [x${r.weight}]` : '';
      lines.push(`${idx + 1}. ${r.text}${wTag}`);
    });
  }

  if (scoredCorrections.length > 0) {
    lines.push('PAST CORRECTIONS (DO NOT REPEAT BAD PATTERNS — FOLLOW GOOD PATTERNS):');
    scoredCorrections.forEach((c) => {
      const quote = c.sceneText ? `"${c.sceneText.slice(0, 85)}"` : '';
      const badPart = `BAD=${c.badTemplate}(${c.badPropsSummary.slice(0, 65)})`;
      const goodPart = c.goodTemplate ? ` -> GOOD=${c.goodTemplate}(${c.goodPropsSummary.slice(0, 65)})` : '';
      const notePart = c.userNote ? ` | Note: ${c.userNote.slice(0, 80)}` : '';
      lines.push(`- ${quote} | ${badPart}${goodPart}${notePart}`);
    });
  }

  if (scoredGood.length > 0) {
    lines.push('USER-LIKED GOOD EXAMPLES (REFERENCE STYLE):');
    scoredGood.forEach((g) => {
      lines.push(`- "${g.sceneText.slice(0, 80)}" => ${g.template} (${g.propsSummary.slice(0, 65)})`);
    });
  }

  if (cautionedTemplates.length > 0) {
    const warnStr = cautionedTemplates.map((x) => `${x.tpl} (rejected ${x.neg}x)`).join(', ');
    lines.push(`FREQUENTLY REJECTED TEMPLATES (use ONLY with crystal-clear fit): ${warnStr}`);
  }

  return lines.join('\n');
}
