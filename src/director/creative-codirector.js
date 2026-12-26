import { callLlmJsonWithFallback } from '../v2/auto-director.js';
import { buildMemoryPromptBlock } from './director-memory.js';

export const VALID_MASCOT_POSES = ['skeptical', 'working', 'curious', 'panic', 'fleeced'];
export const VALID_MASCOT_POSITIONS = ['bottom-right', 'bottom-left'];
export const VALID_BEAT_TYPES = ['b_roll', 'sfx_hit', 'pattern_interrupt', 'meme_cut'];

const MASCOT_POSE_ALIAS_MAP = {
  skeptical: 'skeptical',
  supheci: 'skeptical',
  şüpheci: 'skeptical',
  doubt: 'skeptical',
  detective: 'skeptical',
  dedektif: 'skeptical',
  working: 'working',
  calisiyor: 'working',
  çalışıyor: 'working',
  testing: 'working',
  analysis: 'working',
  curious: 'curious',
  merakli: 'curious',
  meraklı: 'curious',
  saskin: 'curious',
  şaşkın: 'curious',
  pointing: 'curious',
  panic: 'panic',
  panik: 'panic',
  shock: 'panic',
  sok: 'panic',
  şok: 'panic',
  warning: 'panic',
  uyari: 'panic',
  uyarı: 'panic',
  alarm: 'panic',
  fleeced: 'fleeced',
  kirkilmis: 'fleeced',
  kırkılmış: 'fleeced',
  broke: 'fleeced',
  scammed: 'fleeced',
  defeated: 'fleeced',
};

export function normalizeMascotPose(raw, fallback = 'skeptical') {
  const key = String(raw || '')
    .trim()
    .toLocaleLowerCase('tr-TR')
    .replace(/[\s-]+/g, '_');
  if (VALID_MASCOT_POSES.includes(key)) return key;
  if (MASCOT_POSE_ALIAS_MAP[key]) return MASCOT_POSE_ALIAS_MAP[key];
  return VALID_MASCOT_POSES.includes(fallback) ? fallback : 'skeptical';
}

export function normalizeMascotPosition(raw, fallback = 'bottom-right') {
  const key = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/_/g, '-');
  if (key === 'bottom-left' || key === 'left' || key === 'top-left') return 'bottom-left';
  if (key === 'bottom-right' || key === 'right' || key === 'top-right') return 'bottom-right';
  return fallback === 'bottom-left' ? 'bottom-left' : 'bottom-right';
}

export function normalizeBeatType(raw) {
  const key = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');
  if (VALID_BEAT_TYPES.includes(key)) return key;
  if (key.includes('sfx') || key.includes('sound') || key.includes('audio')) return 'sfx_hit';
  if (key.includes('meme') || key.includes('humor') || key.includes('funny')) return 'meme_cut';
  if (key.includes('interrupt') || key.includes('pattern') || key.includes('rhythm') || key.includes('cut')) {
    return 'pattern_interrupt';
  }
  return 'b_roll';
}

export function formatTimecode(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const mins = Math.floor(s / 60);
  const rem = Math.floor(s % 60);
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function cleanStr(val, maxLen = 220) {
  const s = String(val || '').replace(/\s+/g, ' ').trim();
  if (s.length <= maxLen) return s;
  return `${s.slice(0, maxLen - 1).trim()}…`;
}

function clampSceneIndex(rawIdx, sceneCount) {
  if (sceneCount <= 0) return 0;
  const n = Number(rawIdx);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(sceneCount - 1, Math.round(n)));
}

/**
 * Deterministic sanitizer & structural validator for Creative Co-Director output.
 * Guarantees every sceneIndex is in [0, scenes.length - 1], mascotId/position strictly match UI selects,
 * and arrays stay compact and duplicate-free.
 */
export function sanitizeCreativeSuggestions(raw, scenes = [], { lang = 'tr', provider = 'local', model = 'local' } = {}) {
  const isTr = lang === 'tr';
  const list = Array.isArray(scenes) ? scenes : [];
  const count = list.length;

  const sceneTimeAt = (idx) => {
    const sc = list[idx];
    return sc ? formatTimecode(sc.startSec) : '00:00';
  };
  const sceneExcerptAt = (idx) => {
    const sc = list[idx];
    return cleanStr(sc?.scriptExcerpt || '', 150);
  };

  // 1) mascotBeats (3-5 distinct scenes)
  const seenMascotIdx = new Set();
  const mascotBeats = [];
  const rawMascots = Array.isArray(raw?.mascotBeats) ? raw.mascotBeats : [];
  for (const item of rawMascots) {
    if (!item || typeof item !== 'object' || count === 0) continue;
    const idx = clampSceneIndex(item.sceneIndex, count);
    if (seenMascotIdx.has(idx)) continue;
    seenMascotIdx.add(idx);
    mascotBeats.push({
      sceneIndex: idx,
      timecode: cleanStr(item.timecode || sceneTimeAt(idx), 16) || sceneTimeAt(idx),
      sceneExcerpt: cleanStr(item.sceneExcerpt || sceneExcerptAt(idx), 150) || sceneExcerptAt(idx),
      mascotId: normalizeMascotPose(item.mascotId || item.pose, 'skeptical'),
      position: normalizeMascotPosition(item.position || item.anchor, idx % 2 === 0 ? 'bottom-right' : 'bottom-left'),
      marginNote: cleanStr(item.marginNote || item.note || (isTr ? 'Dikkat!' : 'Wait. What?'), 44),
      reason: cleanStr(
        item.reason || (isTr ? 'Bu sahnedeki kırılma anını maskot tepkisiyle güçlendirir.' : 'Reinforces the narrative turn with a visual reaction.'),
        180
      ),
    });
    if (mascotBeats.length >= 5) break;
  }

  // 2) customVisualIdeas (3-5 distinct scenes)
  const seenVisualIdx = new Set();
  const customVisualIdeas = [];
  const rawVisuals = Array.isArray(raw?.customVisualIdeas) ? raw.customVisualIdeas : [];
  for (const item of rawVisuals) {
    if (!item || typeof item !== 'object' || count === 0) continue;
    const idx = clampSceneIndex(item.sceneIndex, count);
    if (seenVisualIdx.has(idx)) continue;
    seenVisualIdx.add(idx);
    const conceptTitle = cleanStr(item.conceptTitle || item.title, 80);
    if (!conceptTitle) continue;
    customVisualIdeas.push({
      sceneIndex: idx,
      timecode: cleanStr(item.timecode || sceneTimeAt(idx), 16) || sceneTimeAt(idx),
      conceptTitle,
      whyBetter: cleanStr(
        item.whyBetter || (isTr ? 'Standart şablon yerine bölüme özgü akılda kalıcı görsel metafor kurar.' : 'Replaces a generic card with an episode-specific visual metaphor.'),
        200
      ),
      visualSpec: cleanStr(item.visualSpec || '', 260),
      imagePrompt: cleanStr(item.imagePrompt || '', 360),
    });
    if (customVisualIdeas.length >= 5) break;
  }

  // 3) capcutBeatSheet (4-7 beats)
  const seenBeatKey = new Set();
  const capcutBeatSheet = [];
  const rawBeats = Array.isArray(raw?.capcutBeatSheet) ? raw.capcutBeatSheet : [];
  for (const item of rawBeats) {
    if (!item || typeof item !== 'object' || count === 0) continue;
    const idx = clampSceneIndex(item.sceneIndex, count);
    const type = normalizeBeatType(item.type);
    const key = `${idx}:${type}`;
    if (seenBeatKey.has(key)) continue;
    seenBeatKey.add(key);
    const suggestion = cleanStr(item.suggestion, 220);
    if (!suggestion) continue;
    capcutBeatSheet.push({
      sceneIndex: idx,
      timecode: cleanStr(item.timecode || sceneTimeAt(idx), 16) || sceneTimeAt(idx),
      durationSec: cleanStr(item.durationSec || (type === 'sfx_hit' ? '0.5–1 sn' : '2–3 sn'), 20),
      type,
      suggestion,
      searchQuery: cleanStr(item.searchQuery || (type === 'sfx_hit' ? 'cinematic riser hit sfx' : 'dark moody office b-roll'), 90),
    });
    if (capcutBeatSheet.length >= 7) break;
  }

  return {
    generatedAt: new Date().toISOString(),
    provider: String(provider || 'local'),
    model: String(model || 'local'),
    mascotBeats,
    customVisualIdeas,
    capcutBeatSheet,
  };
}

/**
 * High-quality deterministic local Co-Director fallback when LLM keys are unavailable or unreachable.
 */
function buildLocalCreativeFallback(scenes = [], { lang = 'tr', title = '' } = {}) {
  const isTr = lang === 'tr';
  const list = Array.isArray(scenes) ? scenes : [];
  const n = list.length;
  if (n === 0) {
    return sanitizeCreativeSuggestions({}, [], { lang, provider: 'local', model: 'local-fallback' });
  }

  const pickSpreadIndices = (desiredCount, scorer) => {
    const scored = list.map((sc, idx) => ({ idx, sc, score: scorer(sc, idx) }));
    scored.sort((a, b) => b.score - a.score);
    const chosen = [];
    const minGap = Math.max(1, Math.floor(n / (desiredCount + 1)));
    for (const cand of scored) {
      if (chosen.length >= desiredCount) break;
      if (chosen.some((c) => Math.abs(c - cand.idx) < minGap) && scored.length > desiredCount * 2) continue;
      chosen.push(cand.idx);
    }
    if (chosen.length < Math.min(desiredCount, n)) {
      for (const cand of scored) {
        if (chosen.length >= Math.min(desiredCount, n)) break;
        if (!chosen.includes(cand.idx)) chosen.push(cand.idx);
      }
    }
    return chosen.sort((a, b) => a - b);
  };

  // 1) Mascot Beats (3-5 high-emotion/turn scenes)
  const mascotTarget = Math.min(n, n >= 12 ? 4 : Math.max(1, Math.min(3, n)));
  const mascotIndices = pickSpreadIndices(mascotTarget, (sc, idx) => {
    const txt = String(sc.scriptExcerpt || '').toLocaleLowerCase('tr-TR');
    let score = 10;
    if (idx === 0 || idx === 1) score += 20;
    if (/\?/.test(txt)) score += 28;
    if (/(?:tuzak|hapis|bloke|dava|ceza|panik|tehlike|sıfır|kayıp|dolandır|şok|trap|panic|scam|lawsuit|freeze)/iu.test(txt)) score += 35;
    if (/(?:aslında|oysa|fakat|ama|işte|gerçek|actually|however|twist)/iu.test(txt)) score += 22;
    if (/\d/.test(txt)) score += 14;
    return score;
  });

  const mascotBeats = mascotIndices.map((idx, order) => {
    const txt = String(list[idx]?.scriptExcerpt || '');
    const low = txt.toLocaleLowerCase('tr-TR');
    let mascotId = 'skeptical';
    let marginNote = isTr ? 'Dur bir dakika...' : 'Wait a second...';
    let reason = isTr
      ? 'Anlatıdaki kritik şüphe anında izleyiciyle göz teması kurar.'
      : 'Creates an emotional reaction beat right at a key narrative twist.';

    if (/(?:hapis|bloke|ceza|dava|mahkeme|polis|savcı|alarm|panic|frozen|jail|lawsuit)/iu.test(low)) {
      mascotId = 'panic';
      marginNote = isTr ? 'Tehlike çanları!' : 'Red alert!';
      reason = isTr
        ? 'Yaptırım ve kriz vurgusunda ekranın gerilimini maskot tepkisiyle büyütür.'
        : 'Amplifies the stakes when consequences hit.';
    } else if (/(?:sıfır|kaybet|battı|zarar|komisyon|kırkıl|broke|lost|zero)/iu.test(low)) {
      mascotId = 'fleeced';
      marginNote = isTr ? 'Hesap sıfırlandı...' : 'Completely fleeced...';
      reason = isTr
        ? 'Maddi kayıp / fatura anında ironik ve akılda kalıcı görsel vurgu yaratır.'
        : 'Adds memorable ironic contrast at the financial loss beat.';
    } else if (/\?|nasıl|neden|peki|how|why|what/iu.test(low)) {
      mascotId = 'curious';
      marginNote = isTr ? 'Peki nasıl?' : 'Wait. How?';
      reason = isTr
        ? 'Soru ve merak anında izleyicinin dikkatini sonraki açıklamaya çeker.'
        : 'Hooks curiosity right as the core question is posed.';
    } else if (/(?:sistem|analiz|veri|kod|test|araştır|system|data|code|build)/iu.test(low)) {
      mascotId = 'working';
      marginNote = isTr ? 'İzleri inceleyelim' : 'Checking the logs';
      reason = isTr
        ? 'Teknik inceleme / kanıt çözümlemesi anına dinamik eşlikçi katar.'
        : 'Signals investigative breakdown during technical explanation.';
    }

    return {
      sceneIndex: idx,
      timecode: formatTimecode(list[idx]?.startSec),
      sceneExcerpt: cleanStr(txt, 140),
      mascotId,
      position: order % 2 === 0 ? 'bottom-right' : 'bottom-left',
      marginNote,
      reason,
    };
  });

  // 2) Custom Visual Ideas (3-4 episode-specific concepts)
  const visualTarget = Math.min(n, n >= 10 ? 4 : Math.max(1, Math.min(3, n)));
  const visualIndices = pickSpreadIndices(visualTarget, (sc, idx) => {
    const txt = String(sc.scriptExcerpt || '');
    let score = 15 + Math.min(20, txt.split(/\s+/).length);
    if (sc.template === 'kinetic_beat' || sc.template === 'quote_card') score += 25;
    if (idx === 0) score += 18;
    return score;
  });

  const customVisualIdeas = visualIndices.map((idx) => {
    const sc = list[idx];
    const excerpt = cleanStr(sc?.scriptExcerpt || '', 110);
    const shortTopic = excerpt.split(/\s+/).slice(0, 5).join(' ') || title || (isTr ? 'Kilit Sahne' : 'Key Scene');
    return {
      sceneIndex: idx,
      timecode: formatTimecode(sc?.startSec),
      conceptTitle: isTr ? `Özel Sahne: ${shortTopic}` : `Custom Visual: ${shortTopic}`,
      whyBetter: isTr
        ? `Mevcut "${sc?.template || 'kart'}" yerine bu sahnenin somut hikâyesini tek karelik editoryal illüstrasyonla anlatır.`
        : `Upgrades "${sc?.template || 'card'}" into a bespoke editorial visual tailored specifically to this beat.`,
      visualSpec: isTr
        ? '16:9 koyu antrasit (#121316) arka plan, ortada tek odaklı el çizimi/izometrik diyagram, kehribar (#FFBE42) ana vurgu hattı ve soldan sağa yavaş kamera kaydırması.'
        : '16:9 dark slate (#121316) editorial composition, centered bespoke isometric focal graphic with amber (#FFBE42) highlight trace and slow subtle push-in.',
      imagePrompt: `Editorial Vox documentary 16:9 illustration, dark matte slate background #121316, warm amber #FFBE42 and crimson #E63946 accents, crisp paper grain texture, clean minimalist visual metaphor representing: "${excerpt}", high contrast, no gibberish text, broadcast quality`,
    };
  });

  // 3) CapCut Beat Sheet (4-6 pacing/B-roll/SFX points)
  const beatTarget = Math.min(n, n >= 14 ? 6 : Math.max(2, Math.min(4, n)));
  const beatIndices = pickSpreadIndices(beatTarget, (sc, idx) => {
    let score = 10;
    if (idx === 0) score += 30;
    if (Number(sc.durationSec) >= 5.0) score += 20;
    if (sc.template === 'custom_scene') score += 12;
    return score;
  });

  const beatTemplates = [
    {
      type: 'sfx_hit',
      dur: '0.5–1 sn',
      tr: 'Kanca cümlesinin vurgulu kelimesinde derin sub-bass darbesi + hafif whoosh ile girişi sertleştir.',
      en: 'Drop a subtle sub-bass impact + soft whoosh on the hook keyword to sharpen the opening.',
      query: 'cinematic sub bass impact whoosh sfx',
    },
    {
      type: 'b_roll',
      dur: '2.5–3.5 sn',
      tr: 'İnfografik yorgunluğunu kırmak için tam ekran karanlık atmosferik B-roll kesmesi ekle (%105 yavaş zoom).',
      en: 'Insert a 3s moody atmospheric B-roll cutaway with slow 105% zoom to break infographic fatigue.',
      query: 'dark moody person using smartphone night cinema',
    },
    {
      type: 'pattern_interrupt',
      dur: '1.5–2 sn',
      tr: 'Sahneler arası keskin tempo değişimi: kısa sessizlik boşluğu (0.2s) + yakın plan ekran/belge detayı.',
      en: 'Create a rhythmic pattern interrupt with a 0.2s audio breath + tight close-up cutaway.',
      query: 'close up typing laptop screen dark room',
    },
    {
      type: 'b_roll',
      dur: '2–3 sn',
      tr: 'Anlatılan mekanizmayı somutlaştıran gerçek dünya B-roll görüntüsünü %35 koyu vinyetle bindir.',
      en: 'Layer real-world documentary B-roll with a 35% dark vignette to ground the narration.',
      query: 'city night traffic timelapse moody documentary',
    },
    {
      type: 'sfx_hit',
      dur: '0.5–1 sn',
      tr: 'Kırılma anında kısa bildirim/kilit sesi (notification chime / lock click) ekleyerek işitsel dikkat çek.',
      en: 'Add a crisp notification chime or mechanical click at the reveal beat.',
      query: 'subtle notification chime digital click sfx',
    },
    {
      type: 'meme_cut',
      dur: '1.5–2 sn',
      tr: 'İronik veya abartılı cümlede kısa, çerçeveli (framed) tepki kesmesiyle tempoyu nefeslendir.',
      en: 'Add a brief framed reaction cutaway on the ironic beat to release tension.',
      query: 'surprised reaction documentary cutaway short',
    },
  ];

  const capcutBeatSheet = beatIndices.map((idx, i) => {
    const bt = beatTemplates[i % beatTemplates.length];
    return {
      sceneIndex: idx,
      timecode: formatTimecode(list[idx]?.startSec),
      durationSec: bt.dur,
      type: bt.type,
      suggestion: isTr ? bt.tr : bt.en,
      searchQuery: bt.query,
    };
  });

  return sanitizeCreativeSuggestions(
    { mascotBeats, customVisualIdeas, capcutBeatSheet },
    list,
    { lang, provider: 'local', model: 'local-fallback' }
  );
}

/**
 * V5.2 Creative Co-Director:
 * Analyzes the full episode script + planned scenes + learned Director Memory to generate:
 *  1. mascotBeats (3-5 selective reaction moments compatible with UI mascot select options)
 *  2. customVisualIdeas (3-5 bespoke episode-specific graphic concepts + copyable image prompts)
 *  3. capcutBeatSheet (4-7 CapCut B-roll / SFX / pattern interrupt / meme cut pacing points)
 */
export async function generateCreativeSuggestions({
  project = {},
  scenes = null,
  transcript = '',
  lang = 'tr',
  memoryPromptBlock = null,
  memoryPath = null,
  forceLocal = false,
  _mockCaller = null,
} = {}) {
  const safeLang = lang === 'en' ? 'en' : 'tr';
  const isTr = safeLang === 'tr';
  const sceneList = Array.isArray(scenes)
    ? scenes
    : Array.isArray(project?.scenes)
      ? project.scenes
      : [];

  if (sceneList.length === 0) {
    return sanitizeCreativeSuggestions({}, [], { lang: safeLang, provider: 'local', model: 'empty' });
  }

  const fullTranscript = String(
    transcript || project?.scriptText || sceneList.map((s) => s.scriptExcerpt || '').join(' ')
  ).trim();
  const title = String(project?.title || project?.id || 'Episode').trim();
  const memBlock =
    typeof memoryPromptBlock === 'string'
      ? memoryPromptBlock.trim()
      : buildMemoryPromptBlock({
          sceneTexts: sceneList.slice(0, 30).map((s) => s.scriptExcerpt || ''),
          lang: safeLang,
          maxRules: 8,
          maxCorrections: 4,
          maxGoodExamples: 2,
          memoryPath,
        });

  const compactScenes = sceneList.map((s, idx) => ({
    sceneIndex: idx,
    timecode: formatTimecode(s.startSec),
    durationSec: Number(s.durationSec || 0).toFixed(1),
    template: s.template === 'custom_scene' ? `custom_scene:${s.props?.sceneId || ''}` : s.template || 'broll_placeholder',
    text: cleanStr(s.scriptExcerpt || '', 150),
  }));

  const geminiApiKey = forceLocal ? '' : String(process.env.GEMINI_API_KEY || '').trim();
  const groqApiKey = forceLocal ? '' : String(process.env.GROQ_API_KEY || '').trim();
  const hasCaller = Boolean(_mockCaller || geminiApiKey || groqApiKey);

  if (!hasCaller) {
    return buildLocalCreativeFallback(sceneList, { lang: safeLang, title });
  }

  const prompt = `You are a V5.2 Creative Co-Director for a Vox / Johnny Harris style documentary YouTube channel.
Go BEYOND existing templates and produce 3 concrete creative elevation layers for this episode.
Episode Title: "${title}"
Output language for all human-facing fields (marginNote, reason, conceptTitle, whyBetter, visualSpec, suggestion): ${isTr ? 'TURKISH (Türkçe — natural, sharp editorial Turkish)' : 'ENGLISH'}.
Keep "imagePrompt" and "searchQuery" in clean concise English for best stock/image-model results.

STRICT RULES:
1. Every "sceneIndex" MUST be an integer in [0, ${sceneList.length - 1}] matching the exact SCENES list below.
2. "mascotBeats": Pick ONLY the 3 to 5 sharpest emotional/twist moments (NOT every scene!).
   - "mascotId" MUST be strictly one of: ${JSON.stringify(VALID_MASCOT_POSES)}
     (skeptical = arms crossed doubt, working = analyzing/testing, curious = wide-eyed pointing, panic = hands on head shock/danger, fleeced = sheared sheep financial loss/defeat).
   - "position" MUST be strictly one of: ${JSON.stringify(VALID_MASCOT_POSITIONS)}.
   - "marginNote": punchy 2-5 word note (max 44 chars, e.g. ${isTr ? '"12 ayrı dava?!", "İşte tek açık iz"' : '"12 lawsuits?!", "Wait. What?"'}).
3. "customVisualIdeas": Pick 3 to 5 scenes where a bespoke episode-specific graphic would beat standard templates.
   - Include "conceptTitle", "whyBetter", "visualSpec" (composition, colors, motion), and a copy-ready "imagePrompt".
4. "capcutBeatSheet": Pick 4 to 7 CapCut post-production moments to break infographic fatigue.
   - "type" MUST be strictly one of: ${JSON.stringify(VALID_BEAT_TYPES)}.
   - Include "durationSec" (e.g. "2-3 sn"), concrete "suggestion", and stock/SFX "searchQuery".
${memBlock ? `\n${memBlock}\n` : ''}
EPISODE SCRIPT EXCERPT:
${fullTranscript.slice(0, 3200)}

SCENES (${sceneList.length} total):
${JSON.stringify(compactScenes, null, 2)}

Reply strictly in valid JSON matching this exact schema:
{
  "mascotBeats": [
    { "sceneIndex": 0, "timecode": "00:00", "sceneExcerpt": "...", "mascotId": "skeptical", "position": "bottom-right", "marginNote": "...", "reason": "..." }
  ],
  "customVisualIdeas": [
    { "sceneIndex": 0, "timecode": "00:00", "conceptTitle": "...", "whyBetter": "...", "visualSpec": "...", "imagePrompt": "..." }
  ],
  "capcutBeatSheet": [
    { "sceneIndex": 0, "timecode": "00:00", "durationSec": "2-3 sn", "type": "b_roll", "suggestion": "...", "searchQuery": "..." }
  ]
}`;

  try {
    const res = _mockCaller
      ? await _mockCaller(prompt)
      : await callLlmJsonWithFallback(prompt, {
          geminiApiKey,
          groqApiKey,
          systemPrompt: 'You are a broadcast documentary Creative Co-Director. Reply strictly in valid JSON.',
          temperature: 0.4,
          maxTokens: 6144,
        });

    const payload = res?.data && typeof res.data === 'object' ? res.data : res;
    const sanitized = sanitizeCreativeSuggestions(payload, sceneList, {
      lang: safeLang,
      provider: res?.provider || 'gemini',
      model: res?.model || 'llm',
    });

    // Ensure non-empty layers by backfilling any empty section from local fallback
    if (
      sanitized.mascotBeats.length === 0 ||
      sanitized.customVisualIdeas.length === 0 ||
      sanitized.capcutBeatSheet.length === 0
    ) {
      const fb = buildLocalCreativeFallback(sceneList, { lang: safeLang, title });
      if (sanitized.mascotBeats.length === 0) sanitized.mascotBeats = fb.mascotBeats;
      if (sanitized.customVisualIdeas.length === 0) sanitized.customVisualIdeas = fb.customVisualIdeas;
      if (sanitized.capcutBeatSheet.length === 0) sanitized.capcutBeatSheet = fb.capcutBeatSheet;
    }

    return sanitized;
  } catch {
    return buildLocalCreativeFallback(sceneList, { lang: safeLang, title });
  }
}
