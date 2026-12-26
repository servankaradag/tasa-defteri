import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import fetch from 'node-fetch';
import { createRenderQueue } from './services/queue.js';
import { cleanSpeechAudio } from './audio/smart-audio-cleaner.js';
import { getAudioDurationSec, resolveTrack } from './services/stitcher.js';
import {
  buildEditGuideMarkdown,
  buildEditGuideSrt,
  normalizeAvailableLogos,
  normalizeDensity,
  normalizeIllustrativeMix,
  normalizeThemePolicy,
  normalizeTone,
  planBaseTrackWithDirector,
  replanSingleSceneWithDirector,
} from './v2/auto-director.js';
import {
  generateCreativeSuggestions,
  normalizeMascotPose,
  normalizeMascotPosition,
} from './director/creative-codirector.js';
import {
  addManualRule,
  consolidateMemory,
  deleteMemoryItem,
  loadDirectorMemory,
  REASON_CODE_DEFS,
  recordManualEdit,
  recordReplanOutcome,
  recordSceneFeedback,
  resetMemory,
} from './director/director-memory.js';
import {
  alignScriptToAudio,
  buildProportionalScenes,
  getWhisperProviderConfig,
  smartSplitSentences,
} from './v2/audio-aligner.js';
import { getRenderConcurrency, renderSinglePreviewFrame } from './v2/graphics-renderer.js';
import { listCustomScenes } from './v2/template/custom-scenes/registry.js';
import {
  executePublishJob,
  getAllSocialStatuses,
  readScheduleQueue,
  startSocialScheduler,
  writeScheduleQueue,
} from './services/social/scheduler.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });

const PORT = Number(process.env.ADMIN_PORT) || 3001;
const ENGINE_REV = 'v5.2.0-creative-co-director';
const EPISODES_DIR = path.join(PROJECT_ROOT, 'data', 'episodes');
const BASE_TRACK_PROJECTS_DIR = path.join(PROJECT_ROOT, 'data', 'basetracks');
const LEGACY_SCRIPT_PATH = path.join(PROJECT_ROOT, 'data', 'script.json');
const TRACKS_PATH = path.join(PROJECT_ROOT, 'data', 'tracks.json');
const SCHEDULE_PATH = path.join(PROJECT_ROOT, 'data', 'schedule.json');
const OUTPUT_DIR = path.join(PROJECT_ROOT, 'output');
const VIDEOS_DIR = path.join(OUTPUT_DIR, 'videos');
const CAPCUT_CLIPS_DIR = path.join(OUTPUT_DIR, 'capcut_clips');
const BASE_TRACKS_OUT_DIR = path.join(OUTPUT_DIR, 'base_tracks');
const MERGED_AUDIO_DIR = path.join(OUTPUT_DIR, 'merged_audio');
const CLEANED_AUDIO_DIR = path.join(OUTPUT_DIR, 'cleaned_audio');
const DEFAULT_VIDEO_PATH = path.join(VIDEOS_DIR, 'episode_01.mp4');
const AUDIO_DIR = path.join(PROJECT_ROOT, 'assets', 'audio');
const VOICE_DIR = path.join(PROJECT_ROOT, 'assets', 'voice');
const BROLL_DIR = path.join(PROJECT_ROOT, 'assets', 'broll');
const MEMES_DIR = path.join(PROJECT_ROOT, 'assets', 'memes');
const LOGOS_DIR = path.join(PROJECT_ROOT, 'assets', 'logos');
const ADMIN_HTML_PATH = path.join(__dirname, 'admin', 'index.html');

fs.mkdirSync(EPISODES_DIR, { recursive: true });
fs.mkdirSync(BASE_TRACK_PROJECTS_DIR, { recursive: true });
fs.mkdirSync(VIDEOS_DIR, { recursive: true });
fs.mkdirSync(CAPCUT_CLIPS_DIR, { recursive: true });
fs.mkdirSync(BASE_TRACKS_OUT_DIR, { recursive: true });
fs.mkdirSync(MERGED_AUDIO_DIR, { recursive: true });
fs.mkdirSync(CLEANED_AUDIO_DIR, { recursive: true });
fs.mkdirSync(VOICE_DIR, { recursive: true });
fs.mkdirSync(BROLL_DIR, { recursive: true });
fs.mkdirSync(MEMES_DIR, { recursive: true });

const app = express();
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Static media routes with HTTP range support for MP4/MP3 playback
app.use('/output', express.static(OUTPUT_DIR));
app.use('/assets/audio', express.static(AUDIO_DIR));
app.use('/assets/voice', express.static(VOICE_DIR));
app.use('/assets/broll', express.static(BROLL_DIR));
app.use('/assets/memes', express.static(MEMES_DIR));
app.get('/assets/app-icon.svg', (_req, res) => {
  res.sendFile(path.join(PROJECT_ROOT, 'assets', 'app-icon.svg'));
});
app.get('/assets/app-icon.png', (_req, res) => {
  res.sendFile(path.join(PROJECT_ROOT, 'assets', 'app-icon.png'));
});

const sseClients = new Set();
const logHistory = [];
const MAX_LOG_HISTORY = 300;
const tempMediaTokens = new Map();

function broadcast(event) {
  if (event.type === 'log' || event.type === 'error' || event.type === 'stderr') {
    logHistory.push(event);
    if (logHistory.length > MAX_LOG_HISTORY) {
      logHistory.shift();
    }
  }
  const payload = `data: ${JSON.stringify(event)}\n\n`;
  for (const res of sseClients) {
    res.write(payload);
  }
}

function sanitizeEpisodeId(rawId) {
  const cleaned = String(rawId || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '_')
    .replace(/[^a-z0-9_-]/g, '');
  return cleaned;
}

function getEpisodeVideoStats(episodeId) {
  const videoPath = path.join(VIDEOS_DIR, `${episodeId}.mp4`);
  if (!fs.existsSync(videoPath)) {
    return {
      hasVideo: false,
      videoUrl: null,
      videoSize: 0,
      videoModifiedAt: null,
    };
  }
  const st = fs.statSync(videoPath);
  return {
    hasVideo: true,
    videoUrl: `/output/videos/${encodeURIComponent(episodeId)}.mp4`,
    videoSize: st.size,
    videoModifiedAt: st.mtime.toISOString(),
  };
}

/**
 * Issues a 30-minute signed temporary download URL for Meta Graph API video ingestion.
 */
function issueTempVideoUrl(filePath, customBaseUrl = null) {
  const now = Date.now();
  for (const [tok, info] of tempMediaTokens.entries()) {
    if (info.expiresAt <= now) {
      tempMediaTokens.delete(tok);
    }
  }

  const token = crypto.randomBytes(24).toString('hex');
  const ttlMs = 30 * 60 * 1000;
  tempMediaTokens.set(token, {
    filePath,
    expiresAt: now + ttlMs,
  });

  const base = (customBaseUrl || process.env.PUBLIC_BASE_URL || `http://127.0.0.1:${PORT}`).replace(
    /\/$/,
    ''
  );
  return {
    token,
    tempUrl: `${base}/api/media/temp-stream/${token}`,
    expiresAt: now + ttlMs,
  };
}

async function readJsonSafe(filePath, fallback) {
  try {
    const raw = await fsp.readFile(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function isV2EpisodeData(data) {
  return Boolean(
    data &&
      (data.format === '16x9' ||
        data.engineVersion === 'v2-hybrid' ||
        Array.isArray(data.timeline))
  );
}

function checkLocalAsset(relPath) {
  if (!relPath || typeof relPath !== 'string') {
    return { path: '', exists: false, size: 0 };
  }
  const normalized = relPath.replace(/\\/g, '/').trim();
  if (/^https?:\/\//i.test(normalized)) {
    return { path: normalized, exists: true, remote: true, size: 0 };
  }
  const abs = path.resolve(PROJECT_ROOT, normalized);
  if (!abs.startsWith(PROJECT_ROOT)) {
    return { path: normalized, exists: false, size: 0 };
  }
  if (!fs.existsSync(abs)) {
    return { path: normalized, exists: false, size: 0 };
  }
  const st = fs.statSync(abs);
  return { path: normalized, exists: true, size: st.size, modifiedAt: st.mtime.toISOString() };
}

function checkBrandLogo(brandId) {
  const id = String(brandId || '').trim().toLowerCase();
  if (!id) return { id: '', exists: false, file: null };
  for (const ext of ['.svg', '.png', '.webp']) {
    const candidate = path.join(LOGOS_DIR, `${id}${ext}`);
    if (fs.existsSync(candidate)) {
      return { id, exists: true, file: `assets/logos/${id}${ext}` };
    }
  }
  return { id, exists: false, file: `assets/logos/${id}.png` };
}

function getMediaApiStatus() {
  return {
    giphyConfigured: Boolean(String(process.env.GIPHY_API_KEY || '').trim()),
    pixabayConfigured: Boolean(String(process.env.PIXABAY_API_KEY || '').trim()),
  };
}

const TR_EN_MEDIA_RULES = [
  // Brands
  { re: /\bbmw\b/i, query: 'BMW car', kind: 'broll' },
  { re: /\btoyota\b/i, query: 'Toyota car', kind: 'broll' },
  { re: /\bford\b/i, query: 'Ford car', kind: 'broll' },
  { re: /\bmercedes\b/i, query: 'Mercedes car', kind: 'broll' },
  { re: /\btesla\b/i, query: 'Tesla electric car', kind: 'broll' },
  { re: /\b(volkswagen|vw)\b/i, query: 'Volkswagen car', kind: 'broll' },
  { re: /\b(byd|çin|cin|china)\b/i, query: 'electric car factory', kind: 'broll' },
  { re: /\baudi\b/i, query: 'Audi car', kind: 'broll' },
  { re: /\brenault\b/i, query: 'Renault car', kind: 'broll' },

  // Fire / Garage / Bomb / Explosion
  { re: /(garaj|yanma|yangın|yangin|yanıyor|yaniyor|alev|bomba|patla|duman|ateş|ates|fire)/i, query: 'car fire', kind: 'broll' },
  { re: /(bomba|patla|yanma|yangın|yangin|alev|garaj)/i, query: 'explosion meme', kind: 'meme' },
  { re: /(yanma|yangın|yangin|yanıyor|yaniyor|alev|garaj|sorun yok|yolunda|fire)/i, query: 'this is fine', kind: 'meme' },
  { re: /(garaj|park|dışarı|disari|sokmayın|sokmayin|garage)/i, query: 'car garage', kind: 'broll' },

  // Engine / Mechanical / Breakdown / Recall
  { re: /(motor|engine|piston|yağ|yag|kaput)/i, query: 'car engine', kind: 'broll' },
  { re: /(arıza|ariza|bozul|bozuk|tamir|servis|yolda kal|kusur|hata|geri çağırma|geri cagirma|recall)/i, query: 'broken car', kind: 'broll' },
  { re: /(tamir|servis|sanayi|usta|mechanic|workshop)/i, query: 'car mechanic repair', kind: 'broll' },

  // Trophy / Champion / Record / Leader (Ford etc.)
  { re: /(kupa|şampiyon|sampiyon|birinci|lider|rekor|taç|tac|ödül|odul|trophy|champion)/i, query: 'trophy meme', kind: 'meme' },
  { re: /(kupa|şampiyon|sampiyon|rekor|lider|birinci)/i, query: 'winner celebration', kind: 'both' },

  // Messages / Warnings / Customers
  { re: /(mesaj|bildirim|telefon|uyarı|uyari|müşteri|musteri|mail|sms)/i, query: 'phone notification', kind: 'broll' },
  { re: /(uyarı|uyari|tehlike|alarm|dikkat|kırmızı|kirmizi)/i, query: 'warning alert', kind: 'both' },

  // Traffic / Factory / Finance / Crash / EV
  { re: /(kaza|çarpışma|carpisma|fren|crash|brake)/i, query: 'car crash', kind: 'broll' },
  { re: /(batarya|pil|şarj|sarj|elektrik|battery)/i, query: 'electric car charging', kind: 'broll' },
  { re: /(fabrika|üretim|uretim|bant|robot|factory)/i, query: 'car factory', kind: 'broll' },
  { re: /(trafik|otoban|otoyol|yol|gece|highway|traffic)/i, query: 'highway traffic', kind: 'broll' },
  { re: /(galeri|bayi|satış|satis|showroom|dealership)/i, query: 'car showroom', kind: 'broll' },
  { re: /(fiyat|maliyet|para|euro|dolar|zam|vergi|kriz|çöküş|cokus|ekonomi)/i, query: 'money finance', kind: 'broll' },

  // Meme / Emotion terms
  { re: /(plan|kendi kendine|gizli|şüphe|suphe|tuhaf|garip)/i, query: 'suspicious thinking', kind: 'meme' },
  { re: /(şok|sok|inanılmaz|inanilmaz|felaket|korkunç|korkunc|kriz)/i, query: 'shocked reaction', kind: 'meme' },
  { re: /(para|pahalı|pahali|zam|vergi|maliyet|fiyat|cüzdan|cuzdan)/i, query: 'empty wallet crying', kind: 'meme' },
  { re: /(bekle|sıra|sira|servis|uzun)/i, query: 'waiting skeleton', kind: 'meme' },
  { re: /(hesap|matematik|rakam|milyon|sayı|sayi)/i, query: 'confused math', kind: 'meme' },
  { re: /(kaç|kac|panik|acil)/i, query: 'panic run away', kind: 'meme' },
  { re: /(gül|gul|komik|espri|şaka|saka)/i, query: 'laughing meme', kind: 'meme' },
];

function buildSmartMediaSuggestions(seg) {
  const isMeme = seg.type === 'meme';
  const excerpt = String(seg.scriptExcerpt || '').trim();
  // Strictly scan ONLY scriptExcerpt when available so generic draft searchHints never pollute results!
  const textPool = excerpt || [seg.label || '', seg.searchHint || ''].join(' ').trim();

  const matches = [];
  const pushUnique = (q) => {
    const clean = String(q || '').trim();
    if (!clean) return;
    if (!matches.some((m) => m.toLowerCase() === clean.toLowerCase())) {
      matches.push(clean);
    }
  };

  // Pass 1: exact kind matches (meme rules for meme scenes, broll rules for broll scenes)
  for (const rule of TR_EN_MEDIA_RULES) {
    if (rule.kind === 'both' || (isMeme ? rule.kind === 'meme' : rule.kind === 'broll')) {
      if (rule.re.test(textPool)) {
        pushUnique(rule.query);
      }
    }
  }
  // Pass 2: cross-kind matches from the same excerpt (e.g. 'explosion meme' or 'Ford car')
  if (matches.length < 4) {
    for (const rule of TR_EN_MEDIA_RULES) {
      if (rule.re.test(textPool)) {
        pushUnique(rule.query);
      }
    }
  }

  // Only pad with generic fallbacks if we have fewer than 2 real excerpt-based matches
  if (matches.length < 2) {
    const fallbacks = isMeme
      ? ['this is fine', 'shocked reaction', 'confused math', 'explosion meme']
      : ['car driving', 'car engine', 'car fire', 'car factory'];
    for (const fb of fallbacks) {
      if (matches.length >= 4) break;
      pushUnique(fb);
    }
  }

  return matches.slice(0, 5);
}

const MEME_HUMOR_TRIGGER_RE =
  /(bomba|yattı|yatti|ölümsüz|olumsuz|şaka|saka|şampiyon|sampiyon|kupa|yanma|yanıyor|yaniyor|yandı|yandi|\bpes\b|saçma|sacma|dayı|dayi|mangal|komşu|komsu|kendi kendine|planlar|komik|espri|patla|alev|şok|sok|çıldır|cildir|rezalet|skandal|gül|gul|ağla|agla|cüzdan|cuzdan|tövbe|tovbe|eyvah|vay be|korkunç|korkunc|garaja sokmayın|sokmayin|this is fine|rekor)/i;

function classifySceneMediaType(scriptExcerpt, fallbackType = 'broll') {
  const text = String(scriptExcerpt || '').trim();
  if (!text) {
    const rec = fallbackType === 'meme' ? 'meme' : 'broll';
    return {
      recommendedType: rec,
      recommendationText:
        rec === 'meme'
          ? '💬 Öneri: Buraya Meme koy (Giphy)'
          : '💬 Öneri: Buraya B-Roll bul (Pixabay)',
    };
  }

  if (MEME_HUMOR_TRIGGER_RE.test(text)) {
    return {
      recommendedType: 'meme',
      recommendationText: '💬 Sözlere göre öneri: Buraya Meme koy (Giphy)',
    };
  }
  return {
    recommendedType: 'broll',
    recommendationText: '💬 Sözlere göre öneri: Buraya B-Roll bul (Pixabay)',
  };
}

const MAX_MEME_DURATION_SEC = 3.0;
const TARGET_MEME_DURATION_SEC = 2.6;

function extractNumberFromExcerpt(text) {
  const s = String(text || '');
  const mil = s.match(/(\d+(?:[.,]\d+)?)\s*(?:milyon|million)\b/i);
  if (mil) return Math.round(Number(mil[1].replace(',', '.')) * 1_000_000);
  const bin = s.match(/(\d+(?:[.,]\d+)?)\s*(?:bin|thousand)\b/i);
  if (bin) return Math.round(Number(bin[1].replace(',', '.')) * 1_000);
  const plain = s.match(/\b(\d{2,3}(?:[.,]\d{3})+|\d{4,})\b/);
  if (plain) return Number(plain[1].replace(/[.,]/g, ''));
  return 1000000;
}

function buildOptionalGraphicProps(template, excerpt, durationSec) {
  const durMs = Math.max(1500, Math.round((Number(durationSec) || 4) * 1000));
  const text = String(excerpt || '');

  if (template === 'brand_alert_cards') {
    const knownBrands = [
      { re: /\bbmw\b/i, brand: 'bmw', icon: 'flame', severity: 'danger' },
      { re: /\btoyota\b/i, brand: 'toyota', icon: 'check_engine', severity: 'warning' },
      { re: /\bford\b/i, brand: 'ford', icon: 'warning_exclamation', severity: 'danger' },
      { re: /\bmercedes\b/i, brand: 'mercedes', icon: 'warning_exclamation', severity: 'warning' },
      { re: /\btesla\b/i, brand: 'tesla', icon: 'flame', severity: 'danger' },
      { re: /\baudi\b/i, brand: 'audi', icon: 'check_engine', severity: 'warning' },
    ];
    let picked = knownBrands.filter((b) => b.re.test(text));
    if (picked.length === 0) {
      picked = knownBrands.slice(0, 3);
    }
    return {
      subtleZoomTo: 1.07,
      items: picked.slice(0, 3).map((b, i) => ({
        brand: b.brand,
        logo: b.brand,
        icon: b.icon,
        severity: b.severity,
        delayMs: i * 550,
      })),
    };
  }

  if (template === 'headline_card') {
    // Strictly international / zero Turkish text!
    const numMatch = text.match(/(\d+(?:[.,]\d+)?\s*(?:milyon|million|bin|k|m)?)/i);
    const numVal = extractNumberFromExcerpt(text);
    const formattedNum = numMatch ? numVal.toLocaleString('en-US') : '2026';
    return {
      source: 'OFFICIAL REPORT',
      date: '2026',
      badge: 'ALERT',
      headline: numMatch ? `${formattedNum} — CRITICAL DATA ALERT` : '2026 OFFICIAL SAFETY NOTICE',
      highlightText: numMatch ? formattedNum : 'SAFETY NOTICE',
      excerpt: '',
      roughEmphasis: { type: 'circle', color: '#EF4444', delayMs: 900 },
    };
  }

  // Default: zero-text international rolling_counter
  const toVal = extractNumberFromExcerpt(text);
  return {
    yearBadge: '2026',
    fromValue: 0,
    toValue: toVal,
    countDurationMs: Math.min(2800, Math.round(durMs * 0.72)),
    format: 'comma',
    suffix: '',
    accentColor: '#FFAA00',
    icon: 'car_alert',
    zeroText: true,
    roughEmphasis: { type: 'circle', color: '#EF4444', delayMs: Math.round(durMs * 0.6) },
  };
}

function applySegmentMediaType(seg, nextType, template = null) {
  if (!seg) return;

  if (nextType === 'motion_graphic') {
    const chosenTpl = template || 'rolling_counter';
    seg.type = 'motion_graphic';
    seg.template = chosenTpl;
    delete seg.source;
    delete seg.visual;
    delete seg.background;
    seg.props = buildOptionalGraphicProps(chosenTpl, seg.scriptExcerpt, seg.durationSec);
    const tplLabels = {
      rolling_counter: 'Sayaç Grafiği',
      brand_alert_cards: 'Marka Uyarı Kartları',
      headline_card: 'Kanıt / Küpür Kartı',
    };
    seg.label = tplLabels[chosenTpl] || 'Grafik Sahnesi';
    seg.transitionOut = { type: 'cut', durationSec: 0 };
    return;
  }

  // Converting from graphic or switching between broll <-> meme
  delete seg.template;
  delete seg.props;
  delete seg.background;

  const isMeme = nextType === 'meme';
  seg.type = isMeme ? 'meme' : 'broll';
  if (typeof seg.source !== 'string') seg.source = '';
  seg.transitionOut = { type: 'cut', durationSec: 0 };

  if (isMeme) {
    seg.visual = {
      style: 'framed_card',
      blurSigma: 28,
      dimOverlay: 0.58,
      cardRadius: 28,
    };
  } else {
    seg.visual = {
      scaleMode: 'cover',
      dimOverlay: 0.12,
    };
  }

  seg.label = isMeme ? 'Tepki / Meme Sahnesi' : 'Görüntü Sahnesi (B-Roll)';
}

/**
 * Ensures no Meme segment exceeds MAX_MEME_DURATION_SEC (3.0s) so GIFs/memes never loop 4x.
 * Splits long (>3.0s) meme segments into [B-Roll (dur - 2.6s)] + [Meme (2.6s)] with exact total duration preserved.
 */
function enforceMemeDurationCap(timeline, segIndex) {
  const seg = timeline[segIndex];
  if (!seg || seg.type !== 'meme') return segIndex;

  const dur = Number(seg.durationSec) || 0;
  if (dur <= MAX_MEME_DURATION_SEC) return segIndex;

  const round3 = (n) => Number(n.toFixed(3));
  const memeDur = TARGET_MEME_DURATION_SEC;
  const brollDur = round3(Math.max(1.0, dur - memeDur));
  const actualMemeDur = round3(dur - brollDur);

  const words = String(seg.scriptExcerpt || '').trim().split(/\s+/).filter(Boolean);
  const splitAt = Math.max(1, Math.round(words.length * (brollDur / dur)));
  const brollExcerpt = words.length > 2 ? words.slice(0, splitAt).join(' ') : seg.scriptExcerpt || '';
  const memeExcerpt = words.length > 2 ? words.slice(splitAt).join(' ') : seg.scriptExcerpt || '';

  const brollSeg = {
    id: `${seg.id}_broll`,
    label: 'Görüntü Sahnesi (B-Roll)',
    type: 'broll',
    startSec: round3(Number(seg.startSec) || 0),
    durationSec: brollDur,
    source: '',
    scriptExcerpt: brollExcerpt,
    visual: { scaleMode: 'cover', dimOverlay: 0.12 },
    transitionOut: { type: 'cut', durationSec: 0 },
  };
  const brollSug = buildSmartMediaSuggestions(brollSeg);
  brollSeg.searchHint = brollSug[0] || 'car driving';

  seg.startSec = round3(brollSeg.startSec + brollDur);
  seg.durationSec = actualMemeDur;
  seg.scriptExcerpt = memeExcerpt;
  seg.visual = {
    style: 'framed_card',
    blurSigma: 28,
    dimOverlay: 0.58,
    cardRadius: 28,
  };
  seg.label = 'Tepki / Meme Sahnesi';
  const memeSug = buildSmartMediaSuggestions(seg);
  seg.searchHint = memeSug[0] || 'this is fine';

  timeline.splice(segIndex, 0, brollSeg);
  return segIndex + 1;
}

/**
 * Splits a user's REAL script into sentences (. ! ?) and generates clean dynamic B-Roll / Meme scenes
 * strictly proportional to each sentence's word count — zero hardcoded graphics, zero fake text,
 * and strict <= 3.0s meme cap!
 */
function buildSentenceDrivenTimeline(scriptText, totalDurationSec) {
  const clean = String(scriptText || '').replace(/\s+/g, ' ').trim();
  const total = Math.max(2, Number(Number(totalDurationSec).toFixed(3)));
  if (!clean) {
    return buildCleanNeutralTimeline(total);
  }

  const rawSentences = (clean.match(/[^.!?]+[.!?]+["'”’]?|[^.!?]+$/g) || [clean])
    .map((s) => s.trim())
    .filter(Boolean);

  // Merge tiny 1-2 word fragments into previous sentence so no sub-second micro-clips appear
  const sentences = [];
  for (const s of rawSentences) {
    const wc = s.split(/\s+/).filter(Boolean).length;
    if (wc <= 2 && sentences.length > 0) {
      sentences[sentences.length - 1] = `${sentences[sentences.length - 1]} ${s}`.trim();
    } else {
      sentences.push(s);
    }
  }

  const wordCounts = sentences.map((s) => Math.max(1, s.split(/\s+/).filter(Boolean).length));
  const totalWords = wordCounts.reduce((a, b) => a + b, 0) || 1;
  const round3 = (n) => Number(n.toFixed(3));

  const timeline = [];
  let cursor = 0;

  for (let i = 0; i < sentences.length; i++) {
    const isLast = i === sentences.length - 1;
    const sentence = sentences[i];
    const remaining = round3(Math.max(1.0, total - cursor));
    const dur = isLast ? remaining : round3(Math.max(1.2, (wordCounts[i] / totalWords) * total));
    const safeDur = isLast ? remaining : round3(Math.min(dur, Math.max(1.2, total - cursor - (sentences.length - 1 - i) * 1.0)));

    const { recommendedType } = classifySceneMediaType(sentence, 'broll');
    const segIdxNum = timeline.length + 1;
    const seg = {
      id: `seg_${String(segIdxNum).padStart(2, '0')}_${recommendedType}`,
      label: recommendedType === 'meme' ? 'Tepki / Meme Sahnesi' : 'Görüntü Sahnesi (B-Roll)',
      type: recommendedType,
      startSec: cursor,
      durationSec: safeDur,
      source: '',
      scriptExcerpt: sentence,
      visual:
        recommendedType === 'meme'
          ? { style: 'framed_card', blurSigma: 28, dimOverlay: 0.58, cardRadius: 28 }
          : { scaleMode: 'cover', dimOverlay: 0.12 },
      transitionOut: { type: 'cut', durationSec: 0 },
    };
    const sug = buildSmartMediaSuggestions(seg);
    seg.searchHint = sug[0] || (recommendedType === 'meme' ? 'this is fine' : 'car driving');

    timeline.push(seg);
    // Enforce <= 3.0s meme duration cap automatically by splitting long meme sentences into B-Roll + 2.6s Meme!
    if (recommendedType === 'meme' && safeDur > MAX_MEME_DURATION_SEC) {
      enforceMemeDurationCap(timeline, timeline.length - 1);
    }

    cursor = round3(cursor + safeDur);
  }

  // Re-number sequential IDs cleanly & guarantee exact totalDurationSec
  let running = 0;
  for (let i = 0; i < timeline.length; i++) {
    const s = timeline[i];
    s.id = `seg_${String(i + 1).padStart(2, '0')}_${s.type}`;
    s.startSec = round3(running);
    if (i === timeline.length - 1) {
      s.durationSec = round3(Math.max(0.8, total - running));
    }
    running = round3(running + s.durationSec);
  }

  return timeline;
}

function getFriendlySceneLabel(seg, idx) {
  if (seg.label && String(seg.label).trim()) return String(seg.label).trim();
  if (seg.type === 'motion_graphic') {
    const map = {
      rolling_counter: 'Açılış Sayaç Grafiği',
      brand_alert_cards: 'Marka Uyarı Kartları',
      brand_alert_trio: 'Marka Uyarı Kartları',
      headline_card: 'Kanıt / Küpür Kartı',
      evidence_card: 'Kanıt / Küpür Kartı',
      bar_chart: 'Veri Çubuk Grafiği',
      brand_comparison: 'Marka Karşılaştırma Kartı',
      park_outside_hazard: 'Uyarı Animasyonu',
    };
    return map[seg.template] || `Grafik Sahnesi ${idx + 1}`;
  }
  if (seg.type === 'meme') {
    return seg.style === 'framed_card' || seg.visual?.style === 'framed_card'
      ? 'Tepki / Meme Kartı'
      : 'Tepki / Meme Klibi';
  }
  return `B-Roll Görüntüsü ${idx + 1}`;
}

function inspectV2Episode(fileSlug, data) {
  const episodeId = data.id || fileSlug;
  const timeline = Array.isArray(data.timeline) ? data.timeline : [];
  let totalRequired = 0;
  let readyCount = 0;

  const inspectedTimeline = timeline.map((seg, idx) => {
    const checks = [];
    let ok = true;
    const hasBgSlot = seg.type === 'motion_graphic' && seg.background !== undefined && seg.background !== null;
    const canPickMedia = seg.type === 'broll' || seg.type === 'meme' || hasBgSlot;
    const preferredProvider = seg.type === 'meme' ? 'giphy' : 'pixabay';

    if (seg.type === 'motion_graphic') {
      checks.push({
        kind: 'template',
        label: `Şablon: ${seg.template || 'bilinmiyor'}`,
        path: seg.template || '',
        exists: true,
        required: false,
      });

      if (hasBgSlot && seg.background?.source) {
        const bgCheck = checkLocalAsset(seg.background.source);
        totalRequired++;
        if (bgCheck.exists) readyCount++;
        else ok = false;
        checks.push({
          kind: 'background',
          label: 'Arka Plan B-Roll',
          path: bgCheck.path,
          exists: bgCheck.exists,
          required: true,
        });
      } else if (hasBgSlot && !seg.background?.source) {
        totalRequired++;
        ok = false;
        checks.push({
          kind: 'background',
          label: 'Arka Plan B-Roll',
          path: '',
          exists: false,
          required: true,
        });
      }

      if (seg.props?.image) {
        const imgCheck = checkLocalAsset(seg.props.image);
        totalRequired++;
        if (imgCheck.exists) readyCount++;
        else ok = false;
        checks.push({
          kind: 'image',
          label: 'Kanıt Görseli',
          path: imgCheck.path,
          exists: imgCheck.exists,
          required: true,
        });
      }

      if (Array.isArray(seg.props?.items)) {
        for (const it of seg.props.items) {
          const brand = it.logo || it.brand;
          if (!brand) continue;
          const logoCheck = checkBrandLogo(brand);
          checks.push({
            kind: 'logo',
            label: `Logo (${String(brand).toUpperCase()})`,
            path: logoCheck.file,
            exists: logoCheck.exists,
            required: false,
            fallbackNote: logoCheck.exists ? null : 'Vektör yer tutucu kullanılacak',
          });
        }
      }
    } else {
      const srcCheck = checkLocalAsset(seg.source || '');
      totalRequired++;
      if (srcCheck.exists) readyCount++;
      else ok = false;
      checks.push({
        kind: seg.type || 'media',
        label: seg.type === 'meme' ? 'Meme Dosyası' : 'B-Roll Dosyası',
        path: srcCheck.path || '',
        exists: srcCheck.exists,
        required: true,
      });
    }

    const startSec = Number(seg.startSec) || 0;
    const durationSec = Number(seg.durationSec) || 0;
    const isGraphic = seg.type === 'motion_graphic';
    const classification = isGraphic
      ? {
          recommendedType: 'motion_graphic',
          recommendationText: '✨ Otomatik animasyonlu grafik sahnesi',
        }
      : classifySceneMediaType(seg.scriptExcerpt, seg.type);

    return {
      index: idx,
      id: seg.id || `seg_${idx + 1}`,
      label: getFriendlySceneLabel(seg, idx),
      scriptExcerpt: seg.scriptExcerpt || '',
      searchHint: seg.searchHint || (seg.type === 'meme' ? 'this is fine' : 'car driving'),
      suggestedQueries: buildSmartMediaSuggestions(seg),
      recommendedType: classification.recommendedType,
      recommendationText: classification.recommendationText,
      canSwitchType: true,
      type: seg.type || 'broll',
      template: seg.template || null,
      style: seg.style || seg.visual?.style || null,
      startSec,
      endSec: Number((startSec + durationSec).toFixed(3)),
      durationSec,
      source: seg.source || seg.background?.source || null,
      canPickMedia,
      preferredProvider,
      ok,
      checks,
    };
  });

  const voicesObj = data.audio?.voices || {};
  const inspectedVoices = Object.entries(voicesObj).map(([lang, cfg]) => {
    const mode = cfg?.mode || 'local_file';
    const fileCheck = checkLocalAsset(cfg?.file || '');
    const isElevenLabsAuto = mode === 'elevenlabs' && Boolean(cfg?.script?.trim());
    const hasElKey = Boolean(String(process.env.ELEVENLABS_API_KEY || '').trim());
    const isDefaultLang = lang === (data.defaultLanguage || 'tr');

    const ok = fileCheck.exists || (isElevenLabsAuto && hasElKey);
    if (isDefaultLang) {
      totalRequired++;
      if (ok) readyCount++;
    }

    const normalizedRel = String(cfg?.file || '').replace(/\\/g, '/');
    const publicVoiceUrl =
      fileCheck.exists && normalizedRel.startsWith('assets/voice/')
        ? `/${normalizedRel}`
        : null;

    return {
      lang,
      mode,
      file: cfg?.file || '',
      publicUrl: publicVoiceUrl,
      exists: fileCheck.exists,
      autoGenerateReady: !fileCheck.exists && isElevenLabsAuto && hasElKey,
      ok,
      isDefaultLang,
      note: fileCheck.exists
        ? 'Diskte mevcut'
        : isElevenLabsAuto
          ? hasElKey
            ? 'ElevenLabs ile üretilecek'
            : 'ELEVENLABS_API_KEY eksik'
          : 'Yerel ses dosyası eksik',
    };
  });

  const musicCfg = data.audio?.music || null;
  let inspectedMusic = null;
  if (musicCfg && (musicCfg.trackId !== undefined || musicCfg.file)) {
    const resolved = musicCfg.file
      ? {
          id: 'custom',
          name: path.basename(musicCfg.file),
          relPath: musicCfg.file,
          filePath: path.resolve(PROJECT_ROOT, musicCfg.file),
        }
      : (() => {
          const t = resolveTrack({ trackId: musicCfg.trackId || '' });
          return t
            ? {
                id: t.id,
                name: t.name,
                relPath: `assets/audio/${t.filename}`,
                filePath: t.filePath,
              }
            : null;
        })();

    const exists = Boolean(resolved && fs.existsSync(resolved.filePath));
    totalRequired++;
    if (exists) readyCount++;
    inspectedMusic = {
      trackId: musicCfg.trackId || 'custom',
      name: resolved?.name || musicCfg.trackId || 'Bilinmeyen parça',
      file: resolved?.relPath || musicCfg.file || '',
      exists,
      ok: exists,
    };
  }

  const sfxList = Array.isArray(data.audio?.sfx) ? data.audio.sfx : [];
  const inspectedSfx = sfxList.map((sfx, idx) => {
    const c = checkLocalAsset(sfx.file || '');
    return {
      id: sfx.id || `sfx_${idx + 1}`,
      file: c.path,
      atSec: Number(sfx.atSec) || 0,
      volumeDb: sfx.volumeDb ?? -10,
      exists: c.exists,
      ok: c.exists,
    };
  });

  const totalDurationSec = inspectedTimeline.reduce((acc, s) => Math.max(acc, s.endSec), 0);

  // Check generated V2 outputs
  const masterSilentPath = path.join(OUTPUT_DIR, 'v2', episodeId, 'master_video_silent.mp4');
  const masterSilentExists = fs.existsSync(masterSilentPath);
  const masterStat = masterSilentExists ? fs.statSync(masterSilentPath) : null;

  const langs = Array.from(new Set(['tr', 'en', ...Object.keys(voicesObj)]));
  const videos = {};
  for (const l of langs) {
    const fileName = `${episodeId}_${l}.mp4`;
    const vPath = path.join(VIDEOS_DIR, fileName);
    if (fs.existsSync(vPath)) {
      const st = fs.statSync(vPath);
      videos[l] = {
        exists: true,
        fileName,
        url: `/output/videos/${encodeURIComponent(fileName)}`,
        size: st.size,
        modifiedAt: st.mtime.toISOString(),
      };
    } else {
      videos[l] = {
        exists: false,
        fileName,
        url: null,
        size: 0,
        modifiedAt: null,
      };
    }
  }

  const missingCount = Math.max(0, totalRequired - readyCount);

  return {
    fileSlug,
    fileName: `${fileSlug}.json`,
    id: episodeId,
    title: data.title || episodeId,
    category: data.category || '16:9 V2',
    script: data.script || data.audio?.voices?.[data.defaultLanguage || 'tr']?.script || '',
    defaultLanguage: data.defaultLanguage || 'tr',
    resolution: data.resolution || { width: 1920, height: 1080 },
    fps: data.fps || 30,
    totalDurationSec: Number(totalDurationSec.toFixed(2)),
    assets: {
      timeline: inspectedTimeline,
      voices: inspectedVoices,
      music: inspectedMusic,
      sfx: inspectedSfx,
    },
    summary: {
      totalRequired,
      readyCount,
      missingCount,
      allReady: missingCount === 0,
    },
    outputs: {
      masterSilent: {
        exists: masterSilentExists,
        size: masterStat ? masterStat.size : 0,
        modifiedAt: masterStat ? masterStat.mtime.toISOString() : null,
      },
      videos,
    },
  };
}

async function listV2Episodes() {
  await fsp.mkdir(EPISODES_DIR, { recursive: true });
  const files = (await fsp.readdir(EPISODES_DIR)).filter((f) => f.endsWith('.json')).sort();
  const v2List = [];
  for (const file of files) {
    const slug = file.replace(/\.json$/i, '');
    const data = await readJsonSafe(path.join(EPISODES_DIR, file), null);
    if (!isV2EpisodeData(data)) continue;
    v2List.push(inspectV2Episode(slug, data));
  }
  return v2List;
}

async function listEpisodes() {
  await fsp.mkdir(EPISODES_DIR, { recursive: true });
  const files = (await fsp.readdir(EPISODES_DIR)).filter((f) => f.endsWith('.json')).sort();

  // Seed episode_01.json from legacy data/script.json if directory has no V1 episodes
  if (files.length === 0 && fs.existsSync(LEGACY_SCRIPT_PATH)) {
    const legacy = await readJsonSafe(LEGACY_SCRIPT_PATH, {});
    const seeded = { ...legacy, id: 'episode_01' };
    await fsp.writeFile(
      path.join(EPISODES_DIR, 'episode_01.json'),
      JSON.stringify(seeded, null, 2),
      'utf-8'
    );
    files.push('episode_01.json');
  }

  const episodes = [];
  for (const file of files) {
    const epId = file.replace(/\.json$/i, '');
    const data = await readJsonSafe(path.join(EPISODES_DIR, file), null);
    if (!data || isV2EpisodeData(data)) continue;
    episodes.push({
      ...data,
      id: epId,
      ...getEpisodeVideoStats(epId),
    });
  }
  return episodes;
}

async function saveEpisode(episodeId, incoming) {
  const safeId = sanitizeEpisodeId(episodeId);
  if (!safeId) {
    throw new Error('Gecersiz bolum kimligi.');
  }

  const epPath = path.join(EPISODES_DIR, `${safeId}.json`);
  const existing = await readJsonSafe(epPath, {});

  const updated = {
    id: safeId,
    category: String(incoming?.category ?? existing.category ?? 'ZİHİN · FELSEFE').trim(),
    trackId: String(incoming?.trackId ?? existing.trackId ?? '').trim(),
    title: String(incoming?.title ?? existing.title ?? '').trim(),
    script: String(incoming?.script ?? existing.script ?? '').trim(),
    callToAction: {
      text: String(
        incoming?.callToAction?.text ?? existing.callToAction?.text ?? 'Bunu bugün ihtiyacı olan birine gönder.'
      ).trim(),
      subtext: String(
        incoming?.callToAction?.subtext ??
          existing.callToAction?.subtext ??
          "Bugünlük bu sayfayı kapat. Yarın akşam 20.00'de yeni bir sayfada buluşuruz."
      ).trim(),
    },
  };

  await fsp.writeFile(epPath, JSON.stringify(updated, null, 2), 'utf-8');
  return {
    ...updated,
    ...getEpisodeVideoStats(safeId),
  };
}

function getNextEpisodeId(existingEpisodes) {
  let maxNum = 0;
  for (const ep of existingEpisodes) {
    const m = ep.id.match(/^episode_(\d+)$/);
    if (m) {
      maxNum = Math.max(maxNum, Number(m[1]));
    }
  }
  const next = String(maxNum + 1).padStart(2, '0');
  return `episode_${next}`;
}

function getDefaultScheduleForm() {
  const today = new Date().toISOString().slice(0, 10);
  return { date: today, time: '20:00' };
}

const renderQueue = createRenderQueue({
  projectRoot: PROJECT_ROOT,
  videosDir: VIDEOS_DIR,
  onEvent: (ev) => broadcast(ev),
});

app.get('/', (req, res) => {
  res.sendFile(ADMIN_HTML_PATH);
});

app.get('/api/state', async (req, res) => {
  try {
    const [episodes, tracks, socialQueue] = await Promise.all([
      listEpisodes(),
      readJsonSafe(TRACKS_PATH, []),
      readScheduleQueue(SCHEDULE_PATH),
    ]);

    const requestedId = sanitizeEpisodeId(req.query.episode);
    const activeEpisode =
      episodes.find((ep) => ep.id === requestedId) || episodes[0] || null;
    const queueState = renderQueue.getState();

    res.json({
      episodes,
      activeEpisode,
      script: activeEpisode || {},
      tracks,
      schedule: getDefaultScheduleForm(),
      socialStatuses: getAllSocialStatuses(),
      socialQueue,
      queueState,
      isBuilding: queueState.isProcessing,
      ...(activeEpisode
        ? getEpisodeVideoStats(activeEpisode.id)
        : { hasVideo: false, videoUrl: null, videoSize: 0, videoModifiedAt: null }),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/episodes', async (req, res) => {
  try {
    const episodes = await listEpisodes();
    res.json({ episodes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/episodes', async (req, res) => {
  try {
    const existing = await listEpisodes();
    const rawId = req.body?.id ? sanitizeEpisodeId(req.body.id) : getNextEpisodeId(existing);
    if (!rawId) {
      return res.status(400).json({ error: 'Gecerli bir bolum kimligi girin.' });
    }
    if (existing.some((ep) => ep.id === rawId)) {
      return res.status(409).json({ error: `"${rawId}" bolumu zaten mevcut.` });
    }

    const created = await saveEpisode(rawId, {
      category: req.body?.category || 'ZİHİN · FELSEFE',
      trackId: req.body?.trackId || '',
      title: req.body?.title || `Yeni Bölüm (${rawId})`,
      script: req.body?.script || '',
      callToAction: req.body?.callToAction,
    });

    const episodes = await listEpisodes();
    res.status(201).json({ ok: true, episode: created, episodes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/script', async (req, res) => {
  try {
    const episodeId = sanitizeEpisodeId(req.body?.episodeId || req.body?.scriptData?.id || 'episode_01');
    const saved = await saveEpisode(episodeId, req.body?.scriptData);
    const episodes = await listEpisodes();
    res.json({ ok: true, episode: saved, script: saved, episodes });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/queue', (req, res) => {
  res.json(renderQueue.getState());
});

app.get('/api/logs', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  sseClients.add(res);
  res.write(
    `data: ${JSON.stringify({ type: 'queue_update', ...renderQueue.getState() })}\n\n`
  );
  for (const item of logHistory) {
    res.write(`data: ${JSON.stringify(item)}\n\n`);
  }

  req.on('close', () => {
    sseClients.delete(res);
  });
});

app.post('/api/generate', async (req, res) => {
  try {
    const episodeId = sanitizeEpisodeId(
      req.body?.episodeId || req.body?.scriptData?.id || 'episode_01'
    );

    const saved = req.body?.scriptData
      ? await saveEpisode(episodeId, req.body.scriptData)
      : (await listEpisodes()).find((ep) => ep.id === episodeId);

    if (!saved) {
      return res.status(404).json({ error: `Bolum bulunamadi: ${episodeId}` });
    }
    if (!saved.script?.trim()) {
      return res.status(400).json({ error: 'Senaryo metni bos olamaz.' });
    }

    const job = renderQueue.enqueue({
      episodeId: saved.id,
      title: saved.title || saved.id,
      skipAudio: req.body?.skipAudio === true,
    });

    res.status(202).json({
      queued: true,
      job,
      queueState: renderQueue.getState(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// --- V2 (16:9) Studio & Media Downloader API Routes ---

function sanitizeMediaFilename(rawName, fallbackPrefix = 'clip') {
  const base = String(rawName || '')
    .trim()
    .toLowerCase()
    .replace(/\.mp4$/i, '')
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return `${base || `${fallbackPrefix}_${Date.now()}`}.mp4`;
}

function isAllowedRemoteMediaUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    const allowedSuffixes = [
      'giphy.com',
      'pixabay.com',
      'vimeo.com',
      'vimeocdn.com',
      'akamaized.net',
      'cloudfront.net',
    ];
    return allowedSuffixes.some((s) => host === s || host.endsWith(`.${s}`));
  } catch {
    return false;
  }
}

async function downloadRemoteMp4({ url, target = 'memes', filename = '' }) {
  if (!url || !isAllowedRemoteMediaUrl(url)) {
    throw new Error('Gecersiz veya izin verilmeyen medya indirme URL adresi.');
  }

  const isBroll = target === 'broll';
  const destDir = isBroll ? BROLL_DIR : MEMES_DIR;
  const safeName = sanitizeMediaFilename(filename, isBroll ? 'broll' : 'meme');
  const destPath = path.join(destDir, safeName);
  const relativePath = `assets/${isBroll ? 'broll' : 'memes'}/${safeName}`;

  await fsp.mkdir(destDir, { recursive: true });

  broadcast({
    type: 'log',
    text: `[Medya Indirici] Indiriliyor -> ${relativePath}`,
  });

  const dlRes = await fetch(url);
  if (!dlRes.ok || !dlRes.body) {
    throw new Error(`Medya indirilemedi (HTTP ${dlRes.status})`);
  }

  const tmpPath = `${destPath}.tmp`;
  await pipeline(dlRes.body, fs.createWriteStream(tmpPath));
  await fsp.rename(tmpPath, destPath);

  const st = await fsp.stat(destPath);
  broadcast({
    type: 'log',
    text: `[Medya Indirici] Hazir: ${relativePath} (${(st.size / (1024 * 1024)).toFixed(2)} MB)`,
  });

  return {
    relativePath,
    fileName: safeName,
    size: st.size,
    publicUrl: `/${relativePath}`,
  };
}

/**
 * Builds a completely clean, template-free neutral B-Roll timeline matching the exact audio duration.
 * Zero fake text, zero hardcoded graphics — user's real script or manual graphic choice drives everything.
 */
function buildCleanNeutralTimeline(totalDurationSec) {
  const total = Math.max(2, Number(Number(totalDurationSec).toFixed(3)));
  const round3 = (n) => Number(n.toFixed(3));
  const count = Math.max(1, Math.min(12, Math.round(total / 5.5)));
  const sliceDur = round3(total / count);

  const timeline = [];
  let cursor = 0;
  for (let i = 0; i < count; i++) {
    const isLast = i === count - 1;
    const dur = isLast ? round3(Math.max(1.0, total - cursor)) : sliceDur;
    timeline.push({
      id: `seg_${String(i + 1).padStart(2, '0')}_broll`,
      label: `Sahne ${i + 1} (B-Roll)`,
      searchHint: '',
      scriptExcerpt: '',
      type: 'broll',
      startSec: cursor,
      durationSec: dur,
      source: '',
      visual: { scaleMode: 'cover', dimOverlay: 0.12 },
      transitionOut: { type: 'cut', durationSec: 0 },
    });
    cursor = round3(cursor + dur);
  }
  return timeline;
}

async function getNextV2EpisodeSlug() {
  await fsp.mkdir(EPISODES_DIR, { recursive: true });
  const files = await fsp.readdir(EPISODES_DIR);
  let maxNum = 0;
  for (const f of files) {
    const m = f.match(/^episode_v2_(\d+)\.json$/i);
    if (m) maxNum = Math.max(maxNum, Number(m[1]));
  }
  return `episode_v2_${String(maxNum + 1).padStart(2, '0')}`;
}

app.post(
  '/api/v2/upload-voice',
  express.raw({
    type: ['audio/*', 'application/octet-stream', 'video/mp4'],
    limit: '150mb',
  }),
  async (req, res) => {
    try {
      if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
        return res.status(400).json({ ok: false, error: 'Ses dosyasi verisi bos geldi.' });
      }

      const rawHeaderName = decodeURIComponent(String(req.headers['x-file-name'] || 'kayit.m4a'));
      const customTitle = decodeURIComponent(String(req.headers['x-episode-title'] || '')).trim();
      const ext = (path.extname(rawHeaderName).toLowerCase() || '.m4a').replace(/[^.a-z0-9]/g, '');
      const allowedExts = new Set(['.m4a', '.mp3', '.wav', '.aac', '.ogg', '.flac']);
      if (!allowedExts.has(ext)) {
        return res.status(400).json({
          ok: false,
          error: `Desteklenmeyen ses formati (${ext}). Lutfen .m4a, .mp3 veya .wav yukleyin.`,
        });
      }

      await fsp.mkdir(VOICE_DIR, { recursive: true });
      const baseSlug = sanitizeEpisodeId(path.basename(rawHeaderName, path.extname(rawHeaderName))) || 'ses';
      const epSlug = await getNextV2EpisodeSlug();
      const savedVoiceName = `${epSlug}_${baseSlug}_${Date.now().toString().slice(-5)}${ext}`;
      const voiceAbsPath = path.join(VOICE_DIR, savedVoiceName);
      const voiceRelPath = `assets/voice/${savedVoiceName}`;

      await fsp.writeFile(voiceAbsPath, req.body);

      const durationSec = await getAudioDurationSec(voiceAbsPath);
      if (!durationSec || durationSec <= 0.5) {
        await fsp.unlink(voiceAbsPath).catch(() => {});
        return res.status(400).json({
          ok: false,
          error: 'Yuklenen ses dosyasinin suresi ffprobe ile okunamadi. Gecerli bir ses dosyasi secin.',
        });
      }

      const timeline = buildCleanNeutralTimeline(durationSec);
      const friendlyTitle =
        customTitle ||
        `Yeni 16:9 Bölüm (${path.basename(rawHeaderName, path.extname(rawHeaderName))})`;

      const draftEpisode = {
        id: epSlug,
        engineVersion: 'v2-hybrid',
        format: '16x9',
        resolution: { width: 1920, height: 1080 },
        fps: 30,
        category: '16:9 V2',
        title: friendlyTitle,
        script: '',
        defaultLanguage: 'tr',
        audio: {
          voices: {
            tr: {
              mode: 'local_file',
              file: voiceRelPath,
              alignmentStrategy: 'manual',
            },
          },
          music: {
            trackId: 'dark_beach',
            volumeDb: -26,
            duckingUnderVoiceDb: -6,
            fadeInSec: 1.0,
            fadeOutSec: 2.0,
          },
          sfx: [],
        },
        timeline,
      };

      const epPath = path.join(EPISODES_DIR, `${epSlug}.json`);
      await fsp.writeFile(epPath, JSON.stringify(draftEpisode, null, 2), 'utf-8');

      broadcast({
        type: 'log',
        text: `[V2 Stüdyo] Temiz proje olusturuldu (${durationSec.toFixed(2)}s, ${timeline.length} bos sahne) -> ${epSlug}.json`,
      });

      const inspected = inspectV2Episode(epSlug, draftEpisode);
      res.status(201).json({
        ok: true,
        episode: inspected,
        durationSec: Number(durationSec.toFixed(2)),
        voiceUrl: `/${voiceRelPath}`,
        voiceFile: voiceRelPath,
      });
    } catch (err) {
      broadcast({ type: 'error', text: `[V2 Ses Yukleme Hatasi] ${err.message}` });
      res.status(500).json({ ok: false, error: err.message });
    }
  }
);

app.post('/api/v2/episodes/:id/assign-media', async (req, res) => {
  try {
    const slugParam = sanitizeEpisodeId(req.params.id);
    const { segmentId, relativePath: incomingRelPath, url, target, provider, filename } = req.body || {};

    if (!segmentId) {
      return res.status(400).json({ ok: false, error: 'segmentId zorunludur.' });
    }

    const found = await findV2EpisodeByParam(slugParam);
    if (!found) {
      return res.status(404).json({ ok: false, error: `16:9 bolum bulunamadi: ${slugParam}` });
    }
    const matchedSlug = found.fileSlug;
    const matchedData = found.data;

    let segIndex = (matchedData.timeline || []).findIndex((s) => s.id === segmentId);
    if (segIndex === -1) {
      return res.status(404).json({ ok: false, error: `Sahne bulunamadi: ${segmentId}` });
    }
    let seg = matchedData.timeline[segIndex];

    const chosenKind =
      provider === 'giphy' || target === 'memes'
        ? 'meme'
        : provider === 'pixabay' || target === 'broll'
          ? 'broll'
          : null;

    let finalRelPath = incomingRelPath ? String(incomingRelPath).replace(/\\/g, '/').trim() : '';
    let downloadInfo = null;

    if (!finalRelPath && url) {
      const resolvedTarget =
        chosenKind === 'meme' ? 'memes' : chosenKind === 'broll' ? 'broll' : seg.type === 'meme' ? 'memes' : 'broll';
      downloadInfo = await downloadRemoteMp4({
        url,
        target: resolvedTarget,
        filename: filename || `${matchedSlug}_${segmentId}.mp4`,
      });
      finalRelPath = downloadInfo.relativePath;
    }

    if (!finalRelPath) {
      return res.status(400).json({ ok: false, error: 'Baglanacak medya URL veya dosya yolu eksik.' });
    }

    if (seg.type === 'motion_graphic') {
      seg.background = {
        ...(seg.background || { dimOverlay: 0.65, blurSigma: 8 }),
        source: finalRelPath,
      };
      seg.props = { ...(seg.props || {}), transparent: true };
    } else {
      if (chosenKind) {
        applySegmentMediaType(seg, chosenKind);
        seg.userLockedType = true;
      }
      // Enforce <= 3.0s meme cap when assigning a Giphy meme to a long (>3.0s) scene!
      if (seg.type === 'meme' && Number(seg.durationSec) > MAX_MEME_DURATION_SEC) {
        segIndex = enforceMemeDurationCap(matchedData.timeline, segIndex);
        seg = matchedData.timeline[segIndex];
      }
      seg.source = finalRelPath;
    }

    await fsp.writeFile(found.filePath, JSON.stringify(matchedData, null, 2), 'utf-8');

    broadcast({
      type: 'log',
      text: `[V2 Stüdyo] Klip sahneye baglandi (${seg.type}, ${seg.durationSec}s): ${matchedSlug} / ${seg.id} -> ${finalRelPath}`,
    });

    res.json({
      ok: true,
      relativePath: finalRelPath,
      download: downloadInfo,
      episode: inspectV2Episode(matchedSlug, matchedData),
    });
  } catch (err) {
    broadcast({ type: 'error', text: `[V2 Klip Baglama Hatasi] ${err.message}` });
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/v2/episodes/:id/segment-type', async (req, res) => {
  try {
    const found = await findV2EpisodeByParam(req.params.id);
    if (!found) {
      return res.status(404).json({ ok: false, error: `16:9 bolum bulunamadi: ${req.params.id}` });
    }

    const { segmentId, type, template = null } = req.body || {};
    const validTypes = new Set(['broll', 'meme', 'motion_graphic']);
    if (!segmentId || !validTypes.has(type)) {
      return res.status(400).json({
        ok: false,
        error: 'Gecerli segmentId ve type (broll | meme | motion_graphic) zorunludur.',
      });
    }

    let segIndex = (found.data.timeline || []).findIndex((s) => s.id === segmentId);
    if (segIndex === -1) {
      return res.status(404).json({ ok: false, error: `Sahne bulunamadi: ${segmentId}` });
    }
    let seg = found.data.timeline[segIndex];

    applySegmentMediaType(seg, type, template);
    seg.userLockedType = true;

    // Enforce <= 3.0s meme cap automatically when user flips a long scene to Meme!
    if (type === 'meme' && Number(seg.durationSec) > MAX_MEME_DURATION_SEC) {
      segIndex = enforceMemeDurationCap(found.data.timeline, segIndex);
      seg = found.data.timeline[segIndex];
    }

    if (seg.type !== 'motion_graphic') {
      const suggestions = buildSmartMediaSuggestions(seg);
      if (suggestions.length > 0) {
        seg.searchHint = suggestions[0];
      }
    }

    await fsp.writeFile(found.filePath, JSON.stringify(found.data, null, 2), 'utf-8');
    broadcast({
      type: 'log',
      text: `[V2 Stüdyo] Sahne turu guncellendi: ${found.fileSlug} / ${seg.id} -> ${type}${template ? ` (${template})` : ''}`,
    });

    res.json({
      ok: true,
      episode: inspectV2Episode(found.fileSlug, found.data),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

async function findV2EpisodeByParam(rawParam) {
  const slugParam = sanitizeEpisodeId(rawParam);
  await fsp.mkdir(EPISODES_DIR, { recursive: true });
  const files = (await fsp.readdir(EPISODES_DIR)).filter((f) => f.endsWith('.json'));
  for (const f of files) {
    const s = f.replace(/\.json$/i, '');
    const d = await readJsonSafe(path.join(EPISODES_DIR, f), null);
    if (!isV2EpisodeData(d)) continue;
    if (s === slugParam || sanitizeEpisodeId(d.id) === slugParam) {
      return { fileSlug: s, filePath: path.join(EPISODES_DIR, f), data: d };
    }
  }
  return null;
}

app.post('/api/v2/episodes/:id/script', async (req, res) => {
  try {
    const found = await findV2EpisodeByParam(req.params.id);
    if (!found) {
      return res.status(404).json({ ok: false, error: `16:9 bolum bulunamadi: ${req.params.id}` });
    }

    const scriptText = String(req.body?.script || '').trim();
    const defaultLang = found.data.defaultLanguage || 'tr';
    found.data.script = scriptText;
    if (found.data.audio?.voices?.[defaultLang]) {
      found.data.audio.voices[defaultLang].script = scriptText;
    }

    // Measure exact audio file duration if present, else fall back to current timeline sum
    let totalDur = 0;
    const voiceRel = found.data.audio?.voices?.[defaultLang]?.file;
    if (voiceRel) {
      const voiceAbs = path.resolve(PROJECT_ROOT, voiceRel);
      if (fs.existsSync(voiceAbs)) {
        totalDur = (await getAudioDurationSec(voiceAbs)) || 0;
      }
    }
    if (!totalDur) {
      totalDur = (found.data.timeline || []).reduce(
        (acc, s) => Math.max(acc, (Number(s.startSec) || 0) + (Number(s.durationSec) || 0)),
        0
      );
    }

    // Rebuild timeline cleanly from the user's real sentences (zero fake templates, <=3.0s meme cap!)
    found.data.timeline = buildSentenceDrivenTimeline(scriptText, totalDur || 10);

    await fsp.writeFile(found.filePath, JSON.stringify(found.data, null, 2), 'utf-8');
    broadcast({
      type: 'log',
      text: `[V2 Stüdyo] Gercek metin cumlelere bolundu ve ${found.data.timeline.length} dinamik sahne olusturuldu (${found.fileSlug}).`,
    });

    res.json({
      ok: true,
      episode: inspectV2Episode(found.fileSlug, found.data),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.delete('/api/v2/episodes/:id', async (req, res) => {
  try {
    const found = await findV2EpisodeByParam(req.params.id);
    if (!found) {
      return res.status(404).json({ ok: false, error: `Silinecek 16:9 bolum bulunamadi: ${req.params.id}` });
    }

    // Delete JSON file
    await fsp.unlink(found.filePath);

    // Clean up auto-uploaded voice file only if scoped strictly to this episode slug
    const voices = Object.values(found.data.audio?.voices || {});
    for (const v of voices) {
      const rel = String(v?.file || '').replace(/\\/g, '/');
      const base = path.basename(rel);
      if (rel.startsWith('assets/voice/') && base.startsWith(`${found.fileSlug}_`)) {
        const absVoice = path.resolve(PROJECT_ROOT, rel);
        if (absVoice.startsWith(VOICE_DIR)) {
          await fsp.unlink(absVoice).catch(() => {});
        }
      }
    }

    // Clean up V2 work cache directory (output/v2/<episodeId>)
    const workDir = path.join(OUTPUT_DIR, 'v2', found.data.id || found.fileSlug);
    if (workDir.startsWith(path.join(OUTPUT_DIR, 'v2'))) {
      await fsp.rm(workDir, { recursive: true, force: true }).catch(() => {});
    }

    broadcast({
      type: 'log',
      text: `[V2 Stüdyo] Bolum silindi: ${found.fileSlug}.json`,
    });

    const episodes = await listV2Episodes();
    res.json({ ok: true, deletedSlug: found.fileSlug, episodes });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/v2/episodes', async (req, res) => {
  try {
    const episodes = await listV2Episodes();
    res.json({
      episodes,
      mediaApiStatus: getMediaApiStatus(),
      queueState: renderQueue.getState(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/v2/episodes/:slug', async (req, res) => {
  try {
    const slug = sanitizeEpisodeId(req.params.slug);
    const episodes = await listV2Episodes();
    const ep = episodes.find((item) => item.fileSlug === slug || item.id === slug);
    if (!ep) {
      return res.status(404).json({ error: `V2 bolumu bulunamadi: ${slug}` });
    }
    res.json({ episode: ep, mediaApiStatus: getMediaApiStatus() });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/v2/render', async (req, res) => {
  try {
    const {
      episodeId,
      lang = 'tr',
      skipVideo = false,
      forceGraphics = false,
      forceVideo = false,
      forceAudio = false,
    } = req.body || {};

    const cleanSlug = sanitizeEpisodeId(episodeId);
    const cleanLang = sanitizeEpisodeId(lang) || 'tr';
    const episodes = await listV2Episodes();
    const ep = episodes.find((item) => item.fileSlug === cleanSlug || item.id === cleanSlug);

    if (!ep) {
      return res.status(404).json({ error: `16:9 V2 bolumu bulunamadi: ${episodeId}` });
    }

    if (skipVideo && !ep.outputs.masterSilent.exists) {
      return res.status(400).json({
        error: `Sessiz master video henuz uretilmemis (output/v2/${ep.id}/master_video_silent.mp4). Once tam TR/Video render alin.`,
      });
    }

    const job = renderQueue.enqueue({
      mode: 'v2',
      episodeId: ep.fileSlug,
      episodeFile: ep.fileSlug,
      outputId: ep.id,
      title: ep.title || ep.id,
      lang: cleanLang,
      skipVideo: Boolean(skipVideo),
      forceGraphics: Boolean(forceGraphics),
      forceVideo: Boolean(forceVideo),
      forceAudio: Boolean(forceAudio),
    });

    res.status(202).json({
      queued: true,
      job,
      queueState: renderQueue.getState(),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/v2/media/status', (req, res) => {
  res.json(getMediaApiStatus());
});

app.get('/api/v2/media/search', async (req, res) => {
  try {
    const provider = String(req.query.provider || 'giphy').toLowerCase();
    const query = String(req.query.q || '').trim();
    const limit = Math.min(20, Math.max(1, Number(req.query.limit) || 12));

    if (!query) {
      return res.status(400).json({ ok: false, error: 'Arama kelimesi bos olamaz.', items: [] });
    }

    if (provider === 'giphy') {
      const apiKey = String(process.env.GIPHY_API_KEY || '').trim();
      if (!apiKey) {
        return res.json({
          ok: false,
          configured: false,
          provider: 'giphy',
          warning:
            'GIPHY_API_KEY .env dosyasinda tanimli degil. Giphy meme aramasi icin ucretsiz API anahtari ekleyebilirsiniz.',
          items: [],
        });
      }

      const url = new URL('https://api.giphy.com/v1/gifs/search');
      url.searchParams.set('api_key', apiKey);
      url.searchParams.set('q', query);
      url.searchParams.set('limit', String(limit));
      url.searchParams.set('rating', 'pg-13');
      url.searchParams.set('lang', 'en');

      const apiRes = await fetch(url.toString());
      if (!apiRes.ok) {
        return res.status(502).json({
          ok: false,
          configured: true,
          error: `Giphy API hatasi (HTTP ${apiRes.status})`,
          items: [],
        });
      }
      const payload = await apiRes.json();
      const items = (payload.data || [])
        .map((g) => {
          const mp4Url =
            g.images?.original?.mp4 ||
            g.images?.downsized_medium?.mp4 ||
            g.images?.fixed_height?.mp4 ||
            '';
          if (!mp4Url) return null;
          const slugBase = sanitizeMediaFilename(g.title || g.slug || g.id, 'meme').replace(
            /\.mp4$/i,
            ''
          );
          return {
            id: g.id,
            provider: 'giphy',
            title: g.title || 'Giphy Meme',
            thumbUrl: g.images?.fixed_width_still?.url || g.images?.fixed_width?.url || '',
            previewUrl: g.images?.fixed_width?.mp4 || mp4Url,
            downloadUrl: mp4Url,
            width: Number(g.images?.original?.width) || 480,
            height: Number(g.images?.original?.height) || 270,
            target: 'memes',
            suggestedFilename: `${slugBase}.mp4`,
          };
        })
        .filter(Boolean);

      return res.json({ ok: true, configured: true, provider: 'giphy', items });
    }

    if (provider === 'pixabay') {
      const apiKey = String(process.env.PIXABAY_API_KEY || '').trim();
      if (!apiKey) {
        return res.json({
          ok: false,
          configured: false,
          provider: 'pixabay',
          warning:
            'PIXABAY_API_KEY .env dosyasinda tanimli degil. Pixabay B-roll aramasi icin ucretsiz API anahtari ekleyebilirsiniz.',
          items: [],
        });
      }

      const url = new URL('https://pixabay.com/api/videos/');
      url.searchParams.set('key', apiKey);
      url.searchParams.set('q', query);
      url.searchParams.set('per_page', String(Math.max(3, limit)));
      url.searchParams.set('safesearch', 'true');

      const apiRes = await fetch(url.toString());
      if (!apiRes.ok) {
        return res.status(502).json({
          ok: false,
          configured: true,
          error: `Pixabay API hatasi (HTTP ${apiRes.status})`,
          items: [],
        });
      }

      const payload = await apiRes.json();
      const items = (payload.hits || [])
        .map((v) => {
          const vids = v.videos || {};
          // Prefer 1080p large/medium MP4
          const best =
            (vids.large?.url && vids.large) ||
            (vids.medium?.url && vids.medium) ||
            (vids.small?.url && vids.small) ||
            (vids.tiny?.url && vids.tiny) ||
            null;
          if (!best || !best.url) return null;

          const preview =
            (vids.tiny?.url && vids.tiny) ||
            (vids.small?.url && vids.small) ||
            best;
          const thumbUrl =
            preview.thumbnail ||
            vids.medium?.thumbnail ||
            vids.large?.thumbnail ||
            '';
          const tagLabel = String(v.tags || query).split(',')[0].trim();
          const slugBase = sanitizeMediaFilename(`${tagLabel}_${v.id}`, 'broll').replace(
            /\.mp4$/i,
            ''
          );

          return {
            id: String(v.id),
            provider: 'pixabay',
            title: `${v.tags || `Pixabay #${v.id}`} (${v.duration || 0}s)`,
            duration: v.duration || 0,
            thumbUrl,
            previewUrl: preview.url,
            downloadUrl: best.url,
            width: Number(best.width) || 1920,
            height: Number(best.height) || 1080,
            target: 'broll',
            suggestedFilename: `${slugBase}.mp4`,
          };
        })
        .filter(Boolean);

      return res.json({ ok: true, configured: true, provider: 'pixabay', items });
    }

    return res.status(400).json({ ok: false, error: `Desteklenmeyen saglayici: ${provider}`, items: [] });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message, items: [] });
  }
});

app.post('/api/v2/media/download', async (req, res) => {
  try {
    const { url, target = 'memes', filename = '' } = req.body || {};
    const info = await downloadRemoteMp4({ url, target, filename });
    res.status(201).json({ ok: true, ...info });
  } catch (err) {
    broadcast({ type: 'error', text: `[Medya Indirici Hatasi] ${err.message}` });
    res.status(500).json({ ok: false, error: err.message });
  }
});

// --- CapCut Infographic Clip Factory API Routes ---

async function listCapcutClips() {
  await fsp.mkdir(CAPCUT_CLIPS_DIR, { recursive: true });
  const files = await fsp.readdir(CAPCUT_CLIPS_DIR);
  const mediaFiles = files.filter(
    (f) => /\.(mp4|mov)$/i.test(f) && !f.includes('.silent.') && !f.startsWith('_')
  );

  const clips = [];
  for (const fileName of mediaFiles) {
    const abs = path.join(CAPCUT_CLIPS_DIR, fileName);
    const st = await fsp.stat(abs).catch(() => null);
    if (!st) continue;

    const baseName = fileName.replace(/\.(mp4|mov)$/i, '');
    const metaPath = path.join(CAPCUT_CLIPS_DIR, `${baseName}.meta.json`);
    const meta = await readJsonSafe(metaPath, null);
    const previewFile = `${baseName}.preview.png`;
    const hasPreview = fs.existsSync(path.join(CAPCUT_CLIPS_DIR, previewFile));

    clips.push({
      fileName,
      baseName,
      template: meta?.template || 'graphic',
      format: meta?.format || (fileName.endsWith('.mov') ? 'capcut_overlay' : 'mp4_full'),
      durationSec: meta?.durationSec || 4.5,
      fps: meta?.fps || 30,
      enableSfx: Boolean(meta?.enableSfx ?? meta?.includeSfx),
      includeSfx: Boolean(meta?.enableSfx ?? meta?.includeSfx),
      sfxCount: meta?.sfxCount || 0,
      size: st.size,
      fileUrl: `/output/capcut_clips/${encodeURIComponent(fileName)}`,
      previewUrl: hasPreview ? `/output/capcut_clips/${encodeURIComponent(previewFile)}` : null,
      createdAt: meta?.createdAt || st.mtime.toISOString(),
    });
  }

  clips.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return clips;
}

async function listAvailableLogos() {
  await fsp.mkdir(LOGOS_DIR, { recursive: true });
  const files = await fsp.readdir(LOGOS_DIR);
  const ids = new Set(['bmw', 'toyota', 'ford']);
  for (const f of files) {
    if (/\.(svg|png|webp)$/i.test(f)) {
      ids.add(f.replace(/\.(svg|png|webp)$/i, '').toLowerCase());
    }
  }
  return Array.from(ids).sort();
}

app.get('/api/v2/clips', async (req, res) => {
  try {
    const [clips, logos] = await Promise.all([listCapcutClips(), listAvailableLogos()]);
    res.json({
      ok: true,
      clips,
      logos,
      folderPath: CAPCUT_CLIPS_DIR,
      mediaApiStatus: getMediaApiStatus(),
      queueState: renderQueue.getState(),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/v2/clips/render', async (req, res) => {
  try {
    const {
      template = 'rolling_counter',
      props = {},
      durationSec = 4.5,
      fps = 30,
      format = 'mp4_full',
      includeSfx = true,
      clipName = '',
    } = req.body || {};

    const allowedTemplates = new Set([
      'rolling_counter',
      'brand_vs',
      'brand_comparison',
      'brand_alert_cards',
      'headline_card',
      'bar_chart',
      'timeline_strip',
      'stat_grid',
      'progress_meter',
      'versus_split',
      'checklist_card',
      'line_chart',
      'callout_zoom',
      'process_flow',
      'spectrum_gauge',
      'kinetic_beat',
      'quote_card',
      'code_window',
      'browser_card',
      'social_toast',
      'claim_autopsy',
      'document_forensics',
      'chat_thread',
      'causal_chain',
      'fork_path',
      'evidence_board',
      'system_map',
      'layer_peel',
      'loop_cycle',
      'before_after_wipe',
      'custom_scene',
    ]);
    if (!allowedTemplates.has(template)) {
      return res.status(400).json({ ok: false, error: `Desteklenmeyen sablon: ${template}` });
    }

    const allowedFormats = new Set(['mp4_full', 'capcut_overlay', 'chroma_green']);
    const safeFormat = allowedFormats.has(format) ? format : 'mp4_full';
    const safeDur = Math.max(2.0, Math.min(12.0, Number(durationSec) || 4.5));
    const safeFps = Number(fps) === 60 ? 60 : 30;

    await fsp.mkdir(CAPCUT_CLIPS_DIR, { recursive: true });
    const token = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const specPath = path.join(CAPCUT_CLIPS_DIR, `_spec_${token}.json`);
    const resultPath = path.join(CAPCUT_CLIPS_DIR, `_res_${token}.json`);

    const specPayload = {
      template,
      props,
      durationSec: safeDur,
      fps: safeFps,
      format: safeFormat,
      includeSfx: includeSfx !== false,
      clipName: String(clipName || '').trim(),
      resultPath,
    };
    await fsp.writeFile(specPath, JSON.stringify(specPayload, null, 2), 'utf-8');

    const job = renderQueue.enqueue({
      mode: 'clip',
      episodeId: template,
      title: `${template} (${safeFormat}, ${safeDur}s)`,
      specPath,
      resultPath,
    });

    res.status(202).json({
      ok: true,
      queued: true,
      job,
      queueState: renderQueue.getState(),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.delete('/api/v2/clips/:fileName', async (req, res) => {
  try {
    const raw = path.basename(String(req.params.fileName || ''));
    if (!raw || !/\.(mp4|mov)$/i.test(raw)) {
      return res.status(400).json({ ok: false, error: 'Gecersiz klip dosya adi.' });
    }
    const target = path.resolve(CAPCUT_CLIPS_DIR, raw);
    if (!target.startsWith(CAPCUT_CLIPS_DIR) || !fs.existsSync(target)) {
      return res.status(404).json({ ok: false, error: 'Klip dosyasi bulunamadi.' });
    }

    const base = raw.replace(/\.(mp4|mov)$/i, '');
    await fsp.unlink(target);
    await fsp.unlink(path.join(CAPCUT_CLIPS_DIR, `${base}.preview.png`)).catch(() => {});
    await fsp.unlink(path.join(CAPCUT_CLIPS_DIR, `${base}.meta.json`)).catch(() => {});

    const clips = await listCapcutClips();
    res.json({ ok: true, deleted: raw, clips });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// --- Voice-Synced Base Track Studio API Routes ---

const ALLOWED_BASETRACK_TEMPLATES = new Set([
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
  'quote_card',
  'code_window',
  'browser_card',
  'social_toast',
  'claim_autopsy',
  'document_forensics',
  'chat_thread',
  'causal_chain',
  'fork_path',
  'evidence_board',
  'system_map',
  'layer_peel',
  'loop_cycle',
  'before_after_wipe',
  'custom_scene',
]);

app.get('/api/v2/custom-scenes', (_req, res) => {
  res.json({ ok: true, scenes: listCustomScenes() });
});

// V3.7 One-Click Live Frame Preview (~150-350ms on warm Playwright page)
app.post('/api/v2/preview-frame', async (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const template = String(body.template || 'kinetic_beat').trim();
    if (!ALLOWED_BASETRACK_TEMPLATES.has(template)) {
      return res.status(400).json({ ok: false, error: `Desteklenmeyen şablon: ${template}` });
    }
    const rawProps = body.props && typeof body.props === 'object' ? { ...body.props } : {};
    if (body.theme && !rawProps.theme) rawProps.theme = String(body.theme);
    if (body.lang && !rawProps.lang) rawProps.lang = String(body.lang);
    const format = String(body.format || req.query.format || 'jpeg').toLowerCase() === 'png' ? 'png' : 'jpeg';
    const result = await renderSinglePreviewFrame({
      template,
      props: rawProps,
      durationSec: Number(body.durationSec) || 4.5,
      timeRatio: body.timeRatio !== undefined ? Number(body.timeRatio) : 0.65,
      format,
      sceneIndex: Number(body.sceneIndex) || 0,
      lang: String(body.lang || rawProps.lang || ''),
      tone: String(body.tone || rawProps.tone || ''),
      words: Array.isArray(body.words) ? body.words : [],
    });

    if (String(req.query.raw || '') === '1') {
      res.setHeader('Content-Type', result.mimeType);
      res.setHeader('Cache-Control', 'no-store');
      return res.send(result.buffer);
    }

    const dataUrl = `data:${result.mimeType};base64,${result.buffer.toString('base64')}`;
    return res.json({
      ok: true,
      dataUrl,
      mimeType: result.mimeType,
      elapsedMs: result.elapsedMs,
      width: result.width,
      height: result.height,
    });
  } catch (err) {
    console.error('[Preview Frame Hatasi]', err);
    return res.status(500).json({ ok: false, error: err?.message || 'Önizleme karesi üretilemedi.' });
  }
});

async function writeBaseTrackEditGuides(project, lang = null) {
  if (!project || !project.id) return null;
  const safeLang = (lang || project.uiLang) === 'tr' ? 'tr' : 'en';
  await fsp.mkdir(BASE_TRACKS_OUT_DIR, { recursive: true });
  const slug = sanitizeBaseTrackId(project.id) || 'basetrack';
  const mdName = `${slug}_edit-guide.md`;
  const srtName = `${slug}_edit-guide.srt`;
  const mdPath = path.join(BASE_TRACKS_OUT_DIR, mdName);
  const srtPath = path.join(BASE_TRACKS_OUT_DIR, srtName);
  await Promise.all([
    fsp.writeFile(mdPath, buildEditGuideMarkdown(project, safeLang), 'utf-8'),
    fsp.writeFile(srtPath, buildEditGuideSrt(project, safeLang), 'utf-8'),
  ]);
  return {
    mdPath,
    srtPath,
    mdUrl: `/api/v2/basetracks/${encodeURIComponent(project.id)}/edit-guide.md?lang=${safeLang}`,
    srtUrl: `/api/v2/basetracks/${encodeURIComponent(project.id)}/edit-guide.srt?lang=${safeLang}`,
  };
}

const KNOWN_BRAND_CATALOG = [
  { key: 'bmw', display: 'BMW', hasLogo: true },
  { key: 'toyota', display: 'TOYOTA', hasLogo: true },
  { key: 'ford', display: 'FORD', hasLogo: true },
  { key: 'nvidia', display: 'NVIDIA', hasLogo: false },
  { key: 'mercedes', display: 'MERCEDES', hasLogo: false },
  { key: 'audi', display: 'AUDI', hasLogo: false },
  { key: 'volkswagen', display: 'VW', hasLogo: false },
  { key: 'tesla', display: 'TESLA', hasLogo: false },
  { key: 'porsche', display: 'PORSCHE', hasLogo: false },
  { key: 'honda', display: 'HONDA', hasLogo: false },
  { key: 'hyundai', display: 'HYUNDAI', hasLogo: false },
  { key: 'kia', display: 'KIA', hasLogo: false },
  { key: 'volvo', display: 'VOLVO', hasLogo: false },
  { key: 'fiat', display: 'FIAT', hasLogo: false },
  { key: 'renault', display: 'RENAULT', hasLogo: false },
  { key: 'peugeot', display: 'PEUGEOT', hasLogo: false },
  { key: 'byd', display: 'BYD', hasLogo: false },
  { key: 'nissan', display: 'NISSAN', hasLogo: false },
  { key: 'chery', display: 'CHERY', hasLogo: false },
  { key: 'togg', display: 'TOGG', hasLogo: false },
  { key: 'apple', display: 'APPLE', hasLogo: false },
  { key: 'amd', display: 'AMD', hasLogo: false },
  { key: 'intel', display: 'INTEL', hasLogo: false },
  { key: 'samsung', display: 'SAMSUNG', hasLogo: false },
  { key: 'google', display: 'GOOGLE', hasLogo: false },
  { key: 'openai', display: 'OPENAI', hasLogo: false },
  { key: 'ferrari', display: 'FERRARI', hasLogo: false },
  { key: 'mazda', display: 'MAZDA', hasLogo: false },
  { key: 'subaru', display: 'SUBARU', hasLogo: false },
  { key: 'lexus', display: 'LEXUS', hasLogo: false },
];

function extractMetricFromSentence(sentence) {
  const s = String(sentence || '');

  // 1) Scaled numbers: "32 milyon", "1.5 milyar", "500 bin", "450k"
  const scaledMatch = s.match(
    /(\d+(?:[.,]\d+)?)\s*(milyar|billion|milyon|million|bin|thousand)(?=$|[^a-zA-ZçğıöşüÇĞİÖŞÜ])/i
  );
  if (scaledMatch) {
    const base = Number(scaledMatch[1].replace(',', '.'));
    const unit = scaledMatch[2].toLowerCase();
    if (Number.isFinite(base) && base > 0) {
      if (unit === 'milyar' || unit === 'billion') {
        return { toValue: Math.round(base * 1_000_000_000), suffix: '', shortLabel: `${base}B` };
      }
      if (unit === 'milyon' || unit === 'million') {
        return { toValue: Math.round(base * 1_000_000), suffix: '', shortLabel: `${base}M` };
      }
      if (unit === 'bin' || unit === 'thousand') {
        return { toValue: Math.round(base * 1_000), suffix: '', shortLabel: `${base}K` };
      }
    }
  }

  // 2) Percentages: "%85" or "85%"
  const pctMatch = s.match(/%\s*(\d+(?:[.,]\d+)?)|(\d+(?:[.,]\d+)?)\s*%/);
  if (pctMatch) {
    const val = Number((pctMatch[1] || pctMatch[2]).replace(',', '.'));
    if (Number.isFinite(val) && val > 0) {
      return { toValue: Math.round(val), suffix: '%', shortLabel: `${val}%` };
    }
  }

  // 3) Large formatted or plain numbers (>= 100, excluding 4-digit years 1950..2039)
  const plainMatches = s.match(/(?<!\d)(\d{1,3}(?:[.,]\d{3})+|\d{3,})(?!\d)/g) || [];
  for (const raw of plainMatches) {
    const digitsOnly = raw.replace(/[.,]/g, '');
    const num = Number(digitsOnly);
    if (!Number.isFinite(num) || num < 100) continue;
    if (raw.length === 4 && !raw.includes('.') && !raw.includes(',') && num >= 1950 && num <= 2039) {
      continue; // skip plain years
    }
    const shortLabel =
      num >= 1_000_000
        ? `${Number((num / 1_000_000).toFixed(1))}M`
        : num >= 1_000
          ? `${Number((num / 1_000).toFixed(1))}K`
          : String(num);
    return { toValue: Math.round(num), suffix: '', shortLabel };
  }

  return null;
}

function detectBrandsInSentence(sentence) {
  const s = String(sentence || '');
  const found = [];
  for (const b of KNOWN_BRAND_CATALOG) {
    const rx = new RegExp(
      `(?:^|[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ])${b.key}(?=$|[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ']|'[a-zçğıöşü]+)`,
      'i'
    );
    const m = rx.exec(s);
    if (m) {
      found.push({ ...b, pos: m.index });
    }
  }
  found.sort((a, b) => a.pos - b.pos);
  return found;
}

/**
 * Infers a smart default graphic template strictly from the user's REAL sentence text:
 * - Year (e.g. 2026) -> timeline_strip
 * - Large number / percentage -> rolling_counter
 * - At least 2 distinct brands (and never back-to-back brand_vs) -> brand_vs (clean logo + brand + icon)
 * - Otherwise -> broll_placeholder (clean dark matte backdrop for CapCut B-roll/meme)
 */
function inferSmartBaseTrackScene(sentence, prevTemplate = null) {
  const text = String(sentence || '').trim();
  if (!text) return { template: 'broll_placeholder', props: {} };

  const yearMatches = Array.from(
    new Set((text.match(/(?<!\d)(19[5-9]\d|20[0-3]\d)(?!\d)/g) || []).map((y) => Number(y)))
  ).sort((a, b) => a - b);

  const metric = extractMetricFromSentence(text);
  const brands = detectBrandsInSentence(text);

  // 1) Year mentioned -> timeline_strip
  if (yearMatches.length > 0) {
    const peakYear = yearMatches[yearMatches.length - 1];
    let nodes;
    if (yearMatches.length >= 2) {
      const picked = yearMatches.slice(0, 4);
      nodes = picked.map((yr, idx) => {
        const isLast = idx === picked.length - 1;
        return {
          year: String(yr),
          value: isLast && metric ? metric.shortLabel : idx === 0 ? 'START' : isLast ? 'PEAK' : 'SHIFT',
          label: isLast ? 'FOCUS' : '',
          critical: isLast,
        };
      });
    } else {
      nodes = [
        { year: String(peakYear - 4), value: 'PREV', label: '', critical: false },
        { year: String(peakYear - 2), value: 'RISE', label: '', critical: false },
        {
          year: String(peakYear),
          value: metric ? metric.shortLabel : String(peakYear),
          label: 'CRITICAL',
          critical: true,
        },
      ];
    }
    return {
      template: 'timeline_strip',
      props: {
        title: `${nodes[0].year} — ${nodes[nodes.length - 1].year}`,
        nodes,
        roughEmphasis: { type: 'circle', color: '#D93829' },
      },
    };
  }

  // 2) Large number / metric mentioned -> rolling_counter
  if (metric) {
    return {
      template: 'rolling_counter',
      props: {
        fromValue: 0,
        toValue: metric.toValue,
        prefix: '',
        suffix: metric.suffix || '',
        topBadge: brands[0] ? brands[0].display : '',
        accentColor: '#E5A93C',
        icon: 'none',
        roughEmphasis: { type: 'circle', color: '#D93829' },
      },
    };
  }

  // 3) At least 2 distinct brands compared (and never back-to-back brand_vs) -> clean brand_vs
  if (brands.length >= 2 && prevTemplate !== 'brand_vs') {
    const b1 = brands[0];
    const b2 = brands[1];
    return {
      template: 'brand_vs',
      props: {
        title: `${b1.display} VS ${b2.display}`,
        left: {
          logo: b1.hasLogo ? b1.key : '',
          brand: b1.display,
          metricLabel: '',
          metricValue: '',
          barPercent: '',
          color: '#D93829',
        },
        right: {
          logo: b2.hasLogo ? b2.key : '',
          brand: b2.display,
          metricLabel: '',
          metricValue: '',
          barPercent: '',
          color: '#E5A93C',
        },
      },
    };
  }

  return { template: 'broll_placeholder', props: {} };
}

/**
 * Splits a user's REAL pasted script using smartSplitSentences (preserving Rough.js, 55.0%, v2.5, etc.)
 * and maps them proportionally across duration as a fast synchronous baseline.
 */
function splitRealScriptToBaseTrackScenes(scriptText, totalDurationSec) {
  const sentences = smartSplitSentences(scriptText);
  return buildProportionalScenes(sentences, totalDurationSec);
}

async function listBaseTrackProjects() {
  await fsp.mkdir(BASE_TRACK_PROJECTS_DIR, { recursive: true });
  const files = await fsp.readdir(BASE_TRACK_PROJECTS_DIR);
  const projects = [];
  for (const f of files) {
    if (!f.endsWith('.json')) continue;
    try {
      const data = JSON.parse(await fsp.readFile(path.join(BASE_TRACK_PROJECTS_DIR, f), 'utf-8'));
      const absVoice = data.voicePath ? path.resolve(PROJECT_ROOT, data.voicePath) : '';
      data.voiceExists = Boolean(absVoice && fs.existsSync(absVoice));
      projects.push(data);
    } catch {
      // ignore corrupted json
    }
  }
  projects.sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0));
  return projects;
}

async function listBaseTrackOutputs() {
  await fsp.mkdir(BASE_TRACKS_OUT_DIR, { recursive: true });
  const files = await fsp.readdir(BASE_TRACKS_OUT_DIR);
  const outputs = [];
  for (const fileName of files) {
    if (!/\.mp4$/i.test(fileName) || fileName.includes('.silent.')) continue;
    const absPath = path.join(BASE_TRACKS_OUT_DIR, fileName);
    const st = await fsp.stat(absPath).catch(() => null);
    if (!st || !st.isFile()) continue;

    const base = fileName.replace(/\.mp4$/i, '');
    const metaPath = path.join(BASE_TRACKS_OUT_DIR, `${base}.meta.json`);
    const previewFile = `${base}.preview.png`;
    const hasPreview = fs.existsSync(path.join(BASE_TRACKS_OUT_DIR, previewFile));
    let meta = null;
    if (fs.existsSync(metaPath)) {
      try {
        meta = JSON.parse(await fsp.readFile(metaPath, 'utf-8'));
      } catch {
        meta = null;
      }
    }

    outputs.push({
      fileName,
      baseName: base,
      projectId: meta?.projectId || null,
      title: meta?.title || base,
      durationSec: meta?.durationSec || null,
      fps: meta?.fps || 30,
      sceneCount: meta?.sceneCount || 0,
      graphicCount: meta?.graphicCount || 0,
      enableSfx: Boolean(meta?.enableSfx ?? meta?.includeSfx),
      includeSfx: Boolean(meta?.enableSfx ?? meta?.includeSfx),
      sfxCount: meta?.sfxCount || 0,
      size: st.size,
      fileUrl: `/output/base_tracks/${encodeURIComponent(fileName)}`,
      previewUrl: hasPreview ? `/output/base_tracks/${encodeURIComponent(previewFile)}` : null,
      createdAt: meta?.createdAt || st.mtime.toISOString(),
    });
  }
  outputs.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return outputs;
}

function sanitizeBaseTrackId(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 120);
}

app.get('/api/v2/basetracks', async (req, res) => {
  try {
    const [projects, outputs, logos] = await Promise.all([
      listBaseTrackProjects(),
      listBaseTrackOutputs(),
      listAvailableLogos(),
    ]);
    res.json({
      ok: true,
      projects,
      outputs,
      logos,
      folderPath: BASE_TRACKS_OUT_DIR,
      directorStatus: {
        geminiConfigured: Boolean(String(process.env.GEMINI_API_KEY || '').trim()),
        whisperConfigured: Boolean(getWhisperProviderConfig()),
        whisperProvider: getWhisperProviderConfig()?.provider || null,
        renderConcurrency: getRenderConcurrency(),
      },
      queueState: renderQueue.getState(),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post(
  '/api/v2/basetracks/upload-voice',
  express.raw({ type: '*/*', limit: '200mb' }),
  async (req, res) => {
    try {
      const buf = req.body;
      if (!Buffer.isBuffer(buf) || buf.length < 256) {
        return res.status(400).json({ ok: false, error: 'Gecerli bir ses dosyasi gonderilmedi.' });
      }

      const rawName = decodeURIComponent(String(req.headers['x-file-name'] || 'voice.mp3'));
      const rawTitle = decodeURIComponent(String(req.headers['x-project-title'] || '')).trim();
      const ext = path.extname(rawName).toLowerCase();
      const allowedExts = new Set(['.m4a', '.mp3', '.wav', '.aac', '.ogg', '.flac']);
      if (!allowedExts.has(ext)) {
        return res
          .status(400)
          .json({ ok: false, error: 'Desteklenen ses formatlari: .m4a, .mp3, .wav' });
      }

      const baseSlug = (sanitizeBaseTrackId(rawTitle || path.basename(rawName, ext)) || 'basetrack')
        .slice(0, 48)
        .replace(/_+$/, '') || 'basetrack';
      const token = Date.now().toString().slice(-5);
      const projectId = `${baseSlug}_${token}`;
      const voiceFileName = `${projectId}${ext}`;
      const absVoicePath = path.join(VOICE_DIR, voiceFileName);

      await fsp.mkdir(VOICE_DIR, { recursive: true });
      await fsp.writeFile(absVoicePath, buf);

      const durationSec = Number((await getAudioDurationSec(absVoicePath)).toFixed(3));
      if (!Number.isFinite(durationSec) || durationSec < 0.5) {
        await fsp.unlink(absVoicePath).catch(() => {});
        return res.status(400).json({ ok: false, error: 'Ses suresi ffprobe ile olculemedi.' });
      }

      const project = {
        id: projectId,
        title: rawTitle || path.basename(rawName, ext),
        voiceFileName,
        voicePath: `assets/voice/${voiceFileName}`,
        voiceUrl: `/assets/voice/${encodeURIComponent(voiceFileName)}`,
        durationSec,
        script: '',
        scenes: splitRealScriptToBaseTrackScenes('', durationSec),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      await fsp.mkdir(BASE_TRACK_PROJECTS_DIR, { recursive: true });
      await fsp.writeFile(
        path.join(BASE_TRACK_PROJECTS_DIR, `${projectId}.json`),
        JSON.stringify(project, null, 2),
        'utf-8'
      );

      broadcast({
        type: 'log',
        text: `[Ana Video] Ses yuklendi: ${voiceFileName} (${durationSec.toFixed(2)}s)`,
      });

      res.status(201).json({ ok: true, project, durationSec, voiceUrl: project.voiceUrl });
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message });
    }
  }
);

app.post('/api/v2/basetracks/:id/script', async (req, res) => {
  try {
    const id = sanitizeBaseTrackId(req.params.id);
    const projPath = path.join(BASE_TRACK_PROJECTS_DIR, `${id}.json`);
    if (!id || !fs.existsSync(projPath)) {
      return res.status(404).json({ ok: false, error: 'Ana video projesi bulunamadi.' });
    }

    const project = JSON.parse(await fsp.readFile(projPath, 'utf-8'));
    const script = String(req.body?.script || '').trim();
    const lang = req.body?.lang === 'tr' ? 'tr' : 'en';
    const density = normalizeDensity(req.body?.density ?? project.density ?? 'full');
    const tone = normalizeTone(req.body?.tone ?? project.tone ?? 'auto');
    const rawMix = req.body?.illustrativeMix !== undefined ? String(req.body.illustrativeMix || '').trim() : String(project.illustrativeMix || '').trim();
    const illustrativeMix = rawMix ? normalizeIllustrativeMix(rawMix, tone) : '';
    const themePolicy = normalizeThemePolicy(req.body?.themePolicy ?? project.themePolicy ?? 'act_blocks');
    const autoMascot = req.body?.autoMascot === true;
    project.uiLang = lang;
    project.density = density;
    project.tone = tone;
    project.illustrativeMix = illustrativeMix;
    project.themePolicy = themePolicy;
    project.autoMascot = autoMascot;
    if (req.body?.title && String(req.body.title).trim()) {
      project.title = String(req.body.title).trim();
    }

    project.script = script;
    const absVoicePath = project.voicePath ? path.resolve(PROJECT_ROOT, project.voicePath) : '';
    const aligned = await alignScriptToAudio({
      scriptText: script,
      audioPath: absVoicePath,
      durationSec: project.durationSec,
      lang,
      onLog: (text) => broadcast({ type: 'log', text }),
    });
    project.syncMeta = aligned.syncMeta;
    project.alignedScenes = aligned.scenes;

    if (script) {
      const logos = await listAvailableLogos();
      const directed = await planBaseTrackWithDirector({
        scenes: aligned.scenes,
        availableLogos: logos,
        lang,
        density,
        tone,
        illustrativeMix,
        themePolicy,
        autoMascot,
        onLog: (text) => broadcast({ type: 'log', text }),
      });
      project.scenes = directed.scenes;
      project.directorMeta = directed.directorMeta;
      project.illustrativeMix = directed.directorMeta?.illustrativeMix || illustrativeMix;
    } else {
      project.scenes = aligned.scenes;
      project.directorMeta = null;
    }
    project.updatedAt = new Date().toISOString();

    await fsp.writeFile(projPath, JSON.stringify(project, null, 2), 'utf-8');
    const guides = await writeBaseTrackEditGuides(project, lang).catch(() => null);
    res.json({ ok: true, project, directorMeta: project.directorMeta, syncMeta: project.syncMeta, guides });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/v2/basetracks/:id/auto-direct', async (req, res) => {
  try {
    const id = sanitizeBaseTrackId(req.params.id);
    const projPath = path.join(BASE_TRACK_PROJECTS_DIR, `${id}.json`);
    if (!id || !fs.existsSync(projPath)) {
      return res.status(404).json({ ok: false, error: 'Ana video projesi bulunamadi.' });
    }

    const project = JSON.parse(await fsp.readFile(projPath, 'utf-8'));
    const incomingScript = typeof req.body?.script === 'string' ? req.body.script.trim() : null;
    const lang = req.body?.lang === 'tr' ? 'tr' : 'en';
    const density = normalizeDensity(req.body?.density ?? project.density ?? 'full');
    const tone = normalizeTone(req.body?.tone ?? project.tone ?? 'auto');
    const rawMix = req.body?.illustrativeMix !== undefined ? String(req.body.illustrativeMix || '').trim() : String(project.illustrativeMix || '').trim();
    const illustrativeMix = rawMix ? normalizeIllustrativeMix(rawMix, tone) : '';
    const themePolicy = normalizeThemePolicy(req.body?.themePolicy ?? project.themePolicy ?? 'act_blocks');
    const autoMascot = req.body?.autoMascot === true;
    project.uiLang = lang;
    project.density = density;
    project.tone = tone;
    project.illustrativeMix = illustrativeMix;
    project.themePolicy = themePolicy;
    project.autoMascot = autoMascot;

    const absVoicePath = project.voicePath ? path.resolve(PROJECT_ROOT, project.voicePath) : '';
    const scriptChanged = incomingScript !== null && incomingScript !== String(project.script || '').trim();
    let baseScenes = Array.isArray(project.alignedScenes) && project.alignedScenes.length > 0
      ? project.alignedScenes
      : Array.isArray(project.scenes)
        ? project.scenes
        : [];

    // Re-align with Smart Splitter + Whisper whenever script changed, scenes are empty, or alignedScenes missing
    if (scriptChanged || baseScenes.length === 0 || !project.syncMeta || !Array.isArray(project.alignedScenes)) {
      if (incomingScript !== null) project.script = incomingScript;
      const aligned = await alignScriptToAudio({
        scriptText: project.script || '',
        audioPath: absVoicePath,
        durationSec: project.durationSec,
        lang,
        onLog: (text) => broadcast({ type: 'log', text }),
      });
      baseScenes = aligned.scenes;
      project.alignedScenes = aligned.scenes;
      project.syncMeta = aligned.syncMeta;
    }

    const logos = await listAvailableLogos();
    const directed = await planBaseTrackWithDirector({
      scenes: baseScenes,
      availableLogos: logos,
      lang,
      density,
      tone,
      illustrativeMix,
      themePolicy,
      autoMascot,
      onLog: (text) => broadcast({ type: 'log', text }),
    });

    project.scenes = directed.scenes;
    project.directorMeta = directed.directorMeta;
    project.illustrativeMix = directed.directorMeta?.illustrativeMix || illustrativeMix;
    project.updatedAt = new Date().toISOString();

    await fsp.writeFile(projPath, JSON.stringify(project, null, 2), 'utf-8');
    const guides = await writeBaseTrackEditGuides(project, lang).catch(() => null);
    res.json({ ok: true, project, directorMeta: directed.directorMeta, syncMeta: project.syncMeta, guides });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.put('/api/v2/basetracks/:id/scenes', async (req, res) => {
  try {
    const id = sanitizeBaseTrackId(req.params.id);
    const projPath = path.join(BASE_TRACK_PROJECTS_DIR, `${id}.json`);
    if (!id || !fs.existsSync(projPath)) {
      return res.status(404).json({ ok: false, error: 'Ana video projesi bulunamadi.' });
    }

    const project = JSON.parse(await fsp.readFile(projPath, 'utf-8'));
    const incoming = Array.isArray(req.body?.scenes) ? req.body.scenes : null;
    if (!incoming || incoming.length === 0) {
      return res.status(400).json({ ok: false, error: 'Gecerli sahne listesi gerekli.' });
    }

    project.scenes = incoming.map((sc, idx) => {
      const existing = project.scenes?.[idx] || {};
      const tpl = ALLOWED_BASETRACK_TEMPLATES.has(sc.template) ? sc.template : 'broll_placeholder';
      return {
        id: sc.id || existing.id || `scene_${String(idx + 1).padStart(2, '0')}`,
        startSec: Number.isFinite(Number(sc.startSec)) ? Number(sc.startSec) : existing.startSec || 0,
        endSec: Number.isFinite(Number(sc.endSec)) ? Number(sc.endSec) : existing.endSec || 0,
        durationSec: Number.isFinite(Number(sc.durationSec))
          ? Number(sc.durationSec)
          : existing.durationSec || 1,
        scriptExcerpt: typeof sc.scriptExcerpt === 'string' ? sc.scriptExcerpt : existing.scriptExcerpt || '',
        words: Array.isArray(sc.words) ? sc.words : Array.isArray(existing.words) ? existing.words : [],
        template: tpl,
        props: sc.props && typeof sc.props === 'object' ? sc.props : {},
        aiReason: typeof sc.aiReason === 'string' ? sc.aiReason : existing.aiReason || '',
        brollHint: typeof sc.brollHint === 'string' ? sc.brollHint : existing.brollHint || '',
      };
    });
    if (req.body?.title && String(req.body.title).trim()) {
      project.title = String(req.body.title).trim();
    }
    project.updatedAt = new Date().toISOString();

    await fsp.writeFile(projPath, JSON.stringify(project, null, 2), 'utf-8');
    const guides = await writeBaseTrackEditGuides(project).catch(() => null);
    res.json({ ok: true, project, guides });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// V4.3 Fast Single-Scene Props Editor Endpoint (saves 1 scene without re-running AI Director!)
app.put('/api/v2/basetracks/:id/scenes/:index', async (req, res) => {
  try {
    const id = sanitizeBaseTrackId(req.params.id);
    const projPath = path.join(BASE_TRACK_PROJECTS_DIR, `${id}.json`);
    if (!id || !fs.existsSync(projPath)) {
      return res.status(404).json({ ok: false, error: 'Ana video projesi bulunamadi.' });
    }
    const project = JSON.parse(await fsp.readFile(projPath, 'utf-8'));
    const idx = Number(req.params.index);
    if (!Number.isInteger(idx) || !Array.isArray(project.scenes) || idx < 0 || idx >= project.scenes.length) {
      return res.status(400).json({ ok: false, error: 'Gecersiz sahne indeksi.' });
    }

    const cur = project.scenes[idx] || {};
    const prevTemplate = cur.template || 'broll_placeholder';
    const prevProps = cur.props && typeof cur.props === 'object' ? JSON.parse(JSON.stringify(cur.props)) : {};
    const incomingProps = req.body?.props && typeof req.body.props === 'object' ? req.body.props : null;
    if (req.body?.template && ALLOWED_BASETRACK_TEMPLATES.has(req.body.template)) {
      cur.template = req.body.template;
    }
    if (incomingProps) {
      cur.props = { ...(cur.props || {}), ...incomingProps };
    }
    if (Number.isFinite(Number(req.body?.startSec))) cur.startSec = Number(req.body.startSec);
    if (Number.isFinite(Number(req.body?.endSec))) cur.endSec = Number(req.body.endSec);
    if (Number.isFinite(Number(req.body?.durationSec))) cur.durationSec = Number(req.body.durationSec);
    if (typeof req.body?.scriptExcerpt === 'string') cur.scriptExcerpt = req.body.scriptExcerpt;
    cur.aiReason = 'Elle düzenlendi (Panel)';

    project.scenes[idx] = cur;
    project.updatedAt = new Date().toISOString();
    await fsp.writeFile(projPath, JSON.stringify(project, null, 2), 'utf-8');

    // V5.1 Implicit Learning: silently teach Director Memory when user manually fixes template or props
    let learnedFromEdit = false;
    try {
      const memRes = recordManualEdit({
        sceneText: cur.scriptExcerpt || '',
        oldTemplate: prevTemplate,
        oldProps: prevProps,
        newTemplate: cur.template || 'broll_placeholder',
        newProps: cur.props || {},
        projectId: id,
        sceneIndex: idx,
      });
      learnedFromEdit = Boolean(memRes?.recorded);
    } catch {
      // Never block scene save on memory write error
    }

    const guides = await writeBaseTrackEditGuides(project).catch(() => null);
    res.json({ ok: true, index: idx, scene: cur, project, guides, learnedFromEdit });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// V5.1 Targeted Single-Scene Replan Endpoint (replans ONLY scenes[index] with live memory & instruction!)
app.post('/api/v2/basetracks/:id/scenes/:index/replan', async (req, res) => {
  try {
    const id = sanitizeBaseTrackId(req.params.id);
    const projPath = path.join(BASE_TRACK_PROJECTS_DIR, `${id}.json`);
    if (!id || !fs.existsSync(projPath)) {
      return res.status(404).json({ ok: false, error: 'Ana video projesi bulunamadi.' });
    }
    const project = JSON.parse(await fsp.readFile(projPath, 'utf-8'));
    const idx = Number(req.params.index);
    if (!Number.isInteger(idx) || !Array.isArray(project.scenes) || idx < 0 || idx >= project.scenes.length) {
      return res.status(400).json({ ok: false, error: 'Gecersiz sahne indeksi.' });
    }

    const prevScene = project.scenes[idx] || {};
    const prevTemplate = prevScene.template || 'broll_placeholder';
    const prevProps = prevScene.props && typeof prevScene.props === 'object' ? JSON.parse(JSON.stringify(prevScene.props)) : {};
    const reasonCode = String(req.body?.reasonCode || 'custom').trim();
    const userInstruction = String(req.body?.userNote || req.body?.userInstruction || '').trim();
    const saveFeedback = req.body?.saveFeedback !== false;
    const lang = req.body?.lang === 'en' ? 'en' : req.body?.lang === 'tr' ? 'tr' : project.uiLang === 'en' ? 'en' : 'tr';

    // Record dislike + rule first so the replan prompt immediately sees the newly taught rule!
    if (saveFeedback) {
      recordSceneFeedback({
        type: 'dislike',
        sceneText: prevScene.scriptExcerpt || '',
        template: prevTemplate,
        sceneId: prevProps.sceneId || '',
        props: prevProps,
        reasonCode,
        userNote: userInstruction,
        projectId: id,
        sceneIndex: idx,
        lang,
      });
    }

    const logos = normalizeAvailableLogos(await listAvailableLogos());
    const meta = project.directorMeta || {};
    const replanRes = await replanSingleSceneWithDirector({
      scenes: project.scenes,
      sceneIndex: idx,
      availableLogos: logos,
      lang,
      density: meta.density || 'full',
      tone: meta.resolvedTone || meta.tone || 'documentary',
      illustrativeMix: meta.illustrativeMix || 'balanced',
      themePolicy: meta.themePolicy || 'act_blocks',
      autoMascot: Boolean(meta.autoMascot),
      userInstruction,
      reasonCode,
      onLog: (msg) => console.log(msg),
    });

    project.scenes[idx] = replanRes.scene;
    project.updatedAt = new Date().toISOString();
    await fsp.writeFile(projPath, JSON.stringify(project, null, 2), 'utf-8');

    // Update the feedback correction with the newly generated goodTemplate -> goodProps pair!
    let memory = null;
    try {
      memory = recordReplanOutcome({
        projectId: id,
        sceneIndex: idx,
        sceneText: replanRes.scene.scriptExcerpt || prevScene.scriptExcerpt || '',
        badTemplate: prevTemplate,
        badProps: prevProps,
        goodTemplate: replanRes.scene.template,
        goodProps: replanRes.scene.props || {},
        reasonCode,
        userNote: userInstruction,
      });
    } catch {
      memory = loadDirectorMemory();
    }

    const guides = await writeBaseTrackEditGuides(project).catch(() => null);
    res.json({
      ok: true,
      index: idx,
      engine: replanRes.engine,
      scene: replanRes.scene,
      project,
      guides,
      memory,
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ============================================================================
// V5.1 EPISODIC LEARNING DIRECTOR MEMORY REST API
// ============================================================================

app.get('/api/v2/director-memory', (_req, res) => {
  try {
    const memory = loadDirectorMemory();
    res.json({ ok: true, memory, reasonCodes: REASON_CODE_DEFS });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/v2/director-memory/feedback', async (req, res) => {
  try {
    const type = req.body?.type === 'like' ? 'like' : 'dislike';
    const reasonCode = String(req.body?.reasonCode || 'custom').trim();
    const userNote = String(req.body?.userNote || '').trim();
    const lang = req.body?.lang === 'en' ? 'en' : 'tr';
    const baseTrackId = sanitizeBaseTrackId(req.body?.baseTrackId || '');
    const sceneIndex = Number.isInteger(Number(req.body?.sceneIndex)) ? Number(req.body.sceneIndex) : null;

    let sceneText = String(req.body?.sceneText || '');
    let template = String(req.body?.template || '');
    let sceneId = String(req.body?.sceneId || '');
    let props = req.body?.props && typeof req.body.props === 'object' ? req.body.props : {};

    // Hydrate from saved project if caller passed baseTrackId + sceneIndex
    if (baseTrackId && sceneIndex !== null) {
      const projPath = path.join(BASE_TRACK_PROJECTS_DIR, `${baseTrackId}.json`);
      if (fs.existsSync(projPath)) {
        const project = JSON.parse(await fsp.readFile(projPath, 'utf-8'));
        const sc = Array.isArray(project.scenes) ? project.scenes[sceneIndex] : null;
        if (sc) {
          if (!sceneText) sceneText = sc.scriptExcerpt || '';
          if (!template) template = sc.template || 'broll_placeholder';
          if (!sceneId && sc.props?.sceneId) sceneId = sc.props.sceneId;
          if (!Object.keys(props).length && sc.props && typeof sc.props === 'object') props = sc.props;
        }
      }
    }

    const result = recordSceneFeedback({
      type,
      sceneText,
      template,
      sceneId,
      props,
      reasonCode,
      userNote,
      projectId: baseTrackId,
      sceneIndex,
      lang,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/v2/director-memory/rules', (req, res) => {
  try {
    const text = String(req.body?.text || '').trim();
    const reasonCode = String(req.body?.reasonCode || 'custom').trim();
    if (text.length < 6) {
      return res.status(400).json({ ok: false, error: 'Kural metni en az 6 karakter olmalıdır.' });
    }
    const result = addManualRule({ text, reasonCode });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.delete('/api/v2/director-memory/:collection/:id', (req, res) => {
  try {
    const collection = String(req.params.collection || '').trim();
    const itemId = String(req.params.id || '').trim();
    if (!['hardRules', 'corrections', 'goodExamples'].includes(collection)) {
      return res.status(400).json({ ok: false, error: 'Gecersiz hafiza koleksiyonu.' });
    }
    const result = deleteMemoryItem({ collection, id: itemId });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/v2/director-memory/consolidate', (_req, res) => {
  try {
    const result = consolidateMemory();
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/v2/director-memory/reset', (_req, res) => {
  try {
    const memory = resetMemory();
    res.json({ ok: true, memory });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// ============================================================================
// V5.2 CREATIVE CO-DIRECTOR REST API (Mascot Beats, Custom Visuals & CapCut Sheet)
// ============================================================================

app.get('/api/v2/basetracks/:id/creative-suggestions', async (req, res) => {
  try {
    const id = sanitizeBaseTrackId(req.params.id);
    const projPath = path.join(BASE_TRACK_PROJECTS_DIR, `${id}.json`);
    if (!id || !fs.existsSync(projPath)) {
      return res.status(404).json({ ok: false, error: 'Ana video projesi bulunamadi.' });
    }
    const project = JSON.parse(await fsp.readFile(projPath, 'utf-8'));
    res.json({ ok: true, creativeSuggestions: project.creativeSuggestions || null });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/v2/basetracks/:id/creative-suggestions', async (req, res) => {
  try {
    const id = sanitizeBaseTrackId(req.params.id);
    const projPath = path.join(BASE_TRACK_PROJECTS_DIR, `${id}.json`);
    if (!id || !fs.existsSync(projPath)) {
      return res.status(404).json({ ok: false, error: 'Ana video projesi bulunamadi.' });
    }
    const project = JSON.parse(await fsp.readFile(projPath, 'utf-8'));
    const lang = req.body?.lang === 'en' ? 'en' : req.body?.lang === 'tr' ? 'tr' : project.uiLang === 'en' ? 'en' : 'tr';
    const forceLocal = Boolean(req.body?.forceLocal);

    const creativeSuggestions = await generateCreativeSuggestions({
      project,
      scenes: Array.isArray(project.scenes) ? project.scenes : [],
      transcript: project.scriptText || '',
      lang,
      forceLocal,
    });

    project.creativeSuggestions = creativeSuggestions;
    project.updatedAt = new Date().toISOString();
    await fsp.writeFile(projPath, JSON.stringify(project, null, 2), 'utf-8');
    const guides = await writeBaseTrackEditGuides(project).catch(() => null);
    res.json({ ok: true, creativeSuggestions, project, guides });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/v2/basetracks/:id/creative-suggestions/apply-mascot', async (req, res) => {
  try {
    const id = sanitizeBaseTrackId(req.params.id);
    const projPath = path.join(BASE_TRACK_PROJECTS_DIR, `${id}.json`);
    if (!id || !fs.existsSync(projPath)) {
      return res.status(404).json({ ok: false, error: 'Ana video projesi bulunamadi.' });
    }
    const project = JSON.parse(await fsp.readFile(projPath, 'utf-8'));
    const scenes = Array.isArray(project.scenes) ? project.scenes : [];
    const beats = Array.isArray(project.creativeSuggestions?.mascotBeats)
      ? project.creativeSuggestions.mascotBeats
      : [];

    const applyAll = Boolean(req.body?.applyAll);
    const targetIdx = Number.isInteger(Number(req.body?.sceneIndex)) ? Number(req.body.sceneIndex) : null;

    const toApply = applyAll
      ? beats
      : targetIdx !== null
        ? beats.filter((b) => Number(b.sceneIndex) === targetIdx)
        : [];

    // Also allow direct override payload when applying a single beat even if not yet cached
    if (toApply.length === 0 && targetIdx !== null && req.body?.mascotId) {
      toApply.push({
        sceneIndex: targetIdx,
        mascotId: req.body.mascotId,
        position: req.body.position || 'bottom-right',
        marginNote: req.body.marginNote || '',
      });
    }

    if (toApply.length === 0) {
      return res.status(400).json({ ok: false, error: 'Uygulanacak maskot önerisi bulunamadi.' });
    }

    const appliedIndices = [];
    for (const beat of toApply) {
      const idx = Number(beat.sceneIndex);
      if (!Number.isInteger(idx) || idx < 0 || idx >= scenes.length) continue;
      const sc = scenes[idx];
      if (!sc) continue;
      sc.props = sc.props && typeof sc.props === 'object' ? sc.props : {};
      sc.props.mascot = {
        pose: normalizeMascotPose(beat.mascotId, 'skeptical'),
        anchor: normalizeMascotPosition(beat.position, 'bottom-right'),
        scale: Number(sc.props.mascot?.scale) || 0.32,
        note: String(beat.marginNote || '').trim().slice(0, 44),
        enterDelaySec: Number.isFinite(Number(sc.props.mascot?.enterDelaySec))
          ? Number(sc.props.mascot.enterDelaySec)
          : 0.25,
      };
      appliedIndices.push(idx);
    }

    project.scenes = scenes;
    project.updatedAt = new Date().toISOString();
    await fsp.writeFile(projPath, JSON.stringify(project, null, 2), 'utf-8');
    const guides = await writeBaseTrackEditGuides(project).catch(() => null);
    res.json({ ok: true, appliedIndices, scenes: project.scenes, project, guides });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.post('/api/v2/basetracks/:id/render', async (req, res) => {
  try {
    const id = sanitizeBaseTrackId(req.params.id);
    const projPath = path.join(BASE_TRACK_PROJECTS_DIR, `${id}.json`);
    if (!id || !fs.existsSync(projPath)) {
      return res.status(404).json({ ok: false, error: 'Ana video projesi bulunamadi.' });
    }

    const project = JSON.parse(await fsp.readFile(projPath, 'utf-8'));

    // Persist latest inline scene edits sent with render trigger so nothing is ever lost
    if (Array.isArray(req.body?.scenes) && req.body.scenes.length > 0) {
      project.scenes = req.body.scenes.map((sc, idx) => {
        const existing = project.scenes?.[idx] || {};
        const tpl = ALLOWED_BASETRACK_TEMPLATES.has(sc.template) ? sc.template : 'broll_placeholder';
        return {
          id: sc.id || existing.id || `scene_${String(idx + 1).padStart(2, '0')}`,
          startSec: Number.isFinite(Number(sc.startSec)) ? Number(sc.startSec) : existing.startSec || 0,
          endSec: Number.isFinite(Number(sc.endSec)) ? Number(sc.endSec) : existing.endSec || 0,
          durationSec: Number.isFinite(Number(sc.durationSec))
            ? Number(sc.durationSec)
            : existing.durationSec || 1,
          scriptExcerpt: typeof sc.scriptExcerpt === 'string' ? sc.scriptExcerpt : existing.scriptExcerpt || '',
          template: tpl,
          props: sc.props && typeof sc.props === 'object' ? sc.props : {},
          aiReason: typeof sc.aiReason === 'string' ? sc.aiReason : existing.aiReason || '',
          brollHint: typeof sc.brollHint === 'string' ? sc.brollHint : existing.brollHint || '',
        };
      });
      project.updatedAt = new Date().toISOString();
      await fsp.writeFile(projPath, JSON.stringify(project, null, 2), 'utf-8');
    }

    await writeBaseTrackEditGuides(project).catch(() => null);

    const safeFps = Number(req.body?.fps) === 60 ? 60 : 30;
    const enableSfx = req.body?.enableSfx === true || (req.body?.enableSfx === undefined && req.body?.includeSfx === true);
    const showProgressStrip = req.body?.showProgressStrip === true;
    const rawMaxDur = Number(req.body?.maxDurationSec);
    const maxDurationSec = Number.isFinite(rawMaxDur) && rawMaxDur >= 2 ? rawMaxDur : null;
    const outputName = String(req.body?.outputName || project.id).trim();

    await fsp.mkdir(BASE_TRACKS_OUT_DIR, { recursive: true });
    const token = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const specPath = path.join(BASE_TRACKS_OUT_DIR, `_bt_spec_${token}.json`);
    const resultPath = path.join(BASE_TRACKS_OUT_DIR, `_bt_res_${token}.json`);

    await fsp.writeFile(
      specPath,
      JSON.stringify({ project, fps: safeFps, enableSfx, includeSfx: enableSfx, showProgressStrip, maxDurationSec, outputName, resultPath }, null, 2),
      'utf-8'
    );

    const testTag = maxDurationSec ? ` · Test ${Math.round(maxDurationSec)}s` : '';
    const job = renderQueue.enqueue({
      mode: 'basetrack',
      episodeId: project.id,
      title: `${project.title || project.id} (${maxDurationSec ? Math.min(project.durationSec, maxDurationSec) : project.durationSec}s${testTag}, ${project.scenes.length} sahne)`,
      specPath,
      resultPath,
    });

    res.status(202).json({
      ok: true,
      queued: true,
      job,
      queueState: renderQueue.getState(),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/v2/basetracks/:id/edit-guide.md', async (req, res) => {
  try {
    const id = sanitizeBaseTrackId(req.params.id);
    const projPath = path.join(BASE_TRACK_PROJECTS_DIR, `${id}.json`);
    if (!id || !fs.existsSync(projPath)) {
      return res.status(404).send('Base Track project not found.');
    }
    const project = JSON.parse(await fsp.readFile(projPath, 'utf-8'));
    const lang = req.query.lang === 'tr' ? 'tr' : req.query.lang === 'en' ? 'en' : project.uiLang || 'en';
    const md = buildEditGuideMarkdown(project, lang);
    await writeBaseTrackEditGuides(project, lang).catch(() => null);
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${id}_edit-guide.md"`);
    res.send(md);
  } catch (err) {
    res.status(500).send(err.message);
  }
});

app.get('/api/v2/basetracks/:id/edit-guide.srt', async (req, res) => {
  try {
    const id = sanitizeBaseTrackId(req.params.id);
    const projPath = path.join(BASE_TRACK_PROJECTS_DIR, `${id}.json`);
    if (!id || !fs.existsSync(projPath)) {
      return res.status(404).send('Base Track project not found.');
    }
    const project = JSON.parse(await fsp.readFile(projPath, 'utf-8'));
    const lang = req.query.lang === 'tr' ? 'tr' : req.query.lang === 'en' ? 'en' : project.uiLang || 'en';
    const srt = buildEditGuideSrt(project, lang);
    await writeBaseTrackEditGuides(project, lang).catch(() => null);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${id}_edit-guide.srt"`);
    res.send(srt);
  } catch (err) {
    res.status(500).send(err.message);
  }
});

app.delete('/api/v2/basetracks/:id', async (req, res) => {
  try {
    const id = sanitizeBaseTrackId(req.params.id);
    const projPath = path.join(BASE_TRACK_PROJECTS_DIR, `${id}.json`);
    if (!id || !fs.existsSync(projPath)) {
      return res.status(404).json({ ok: false, error: 'Proje bulunamadi.' });
    }
    await fsp.unlink(projPath);
    const projects = await listBaseTrackProjects();
    res.json({ ok: true, deleted: id, projects });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.delete('/api/v2/basetracks/outputs/:fileName', async (req, res) => {
  try {
    const raw = path.basename(String(req.params.fileName || ''));
    if (!raw || !/\.mp4$/i.test(raw)) {
      return res.status(400).json({ ok: false, error: 'Gecersiz dosya adi.' });
    }
    const target = path.resolve(BASE_TRACKS_OUT_DIR, raw);
    if (!target.startsWith(BASE_TRACKS_OUT_DIR) || !fs.existsSync(target)) {
      return res.status(404).json({ ok: false, error: 'Ana video dosyasi bulunamadi.' });
    }
    const base = raw.replace(/\.mp4$/i, '');
    await fsp.unlink(target);
    await fsp.unlink(path.join(BASE_TRACKS_OUT_DIR, `${base}.preview.png`)).catch(() => {});
    await fsp.unlink(path.join(BASE_TRACKS_OUT_DIR, `${base}.meta.json`)).catch(() => {});
    const outputs = await listBaseTrackOutputs();
    res.json({ ok: true, deleted: raw, outputs });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

// --- Social Media Distribution & Automation API Routes ---

app.get('/api/social/status', (req, res) => {
  res.json(getAllSocialStatuses());
});

app.get('/api/social/schedule', async (req, res) => {
  try {
    const items = await readScheduleQueue(SCHEDULE_PATH);
    res.json({ items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/social/schedule', async (req, res) => {
  try {
    const {
      episodeId = 'episode_01',
      date,
      time = '20:00',
      title,
      caption,
      hashtags = '',
      platforms = [],
    } = req.body || {};

    if (!Array.isArray(platforms) || platforms.length === 0) {
      return res.status(400).json({ error: 'En az bir platform secmelisiniz.' });
    }

    const safeEpId = sanitizeEpisodeId(episodeId) || 'episode_01';
    const dateStr = date || getDefaultScheduleForm().date;
    const localDate = new Date(`${dateStr}T${time}:00`);
    const scheduledIso = Number.isNaN(localDate.getTime())
      ? new Date().toISOString()
      : localDate.toISOString();

    const entry = {
      id: `sch_${Date.now()}`,
      episodeId: safeEpId,
      scheduledAt: scheduledIso,
      displayTime: `${dateStr} ${time}`,
      title: String(title || safeEpId).trim(),
      caption: String(caption || '').trim(),
      hashtags: String(hashtags || '').trim(),
      platforms,
      isScheduled: true,
      status: 'BEKLİYOR',
      results: {},
      error: null,
      createdAt: new Date().toISOString(),
    };

    const items = await readScheduleQueue(SCHEDULE_PATH);
    items.unshift(entry);
    await writeScheduleQueue(SCHEDULE_PATH, items);

    broadcast({ type: 'schedule_update', items });
    broadcast({
      type: 'log',
      text: `[Takvim] Planlandi (${safeEpId}): "${entry.title}" -> ${entry.displayTime} [${platforms.join(', ')}]`,
    });

    res.status(201).json({ ok: true, entry, items });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/social/publish', async (req, res) => {
  try {
    const {
      episodeId = 'episode_01',
      title,
      caption,
      hashtags = '',
      platforms = [],
    } = req.body || {};

    if (!Array.isArray(platforms) || platforms.length === 0) {
      return res.status(400).json({ error: 'En az bir platform secmelisiniz.' });
    }

    const safeEpId = sanitizeEpisodeId(episodeId) || 'episode_01';
    const videoPath = path.join(VIDEOS_DIR, `${safeEpId}.mp4`);

    if (!fs.existsSync(videoPath)) {
      return res.status(400).json({
        error: `output/videos/${safeEpId}.mp4 bulunamadi. Once bu bolum icin video uretin.`,
      });
    }

    const now = new Date();
    const displayTime = `${now.toISOString().slice(0, 10)} ${now.toTimeString().slice(0, 5)}`;

    const entry = {
      id: `pub_${Date.now()}`,
      episodeId: safeEpId,
      scheduledAt: now.toISOString(),
      displayTime,
      title: String(title || safeEpId).trim(),
      caption: String(caption || '').trim(),
      hashtags: String(hashtags || '').trim(),
      platforms,
      isScheduled: false,
      status: 'YÜKLENİYOR',
      results: {},
      error: null,
      createdAt: now.toISOString(),
    };

    const items = await readScheduleQueue(SCHEDULE_PATH);
    items.unshift(entry);
    await writeScheduleQueue(SCHEDULE_PATH, items);
    broadcast({ type: 'schedule_update', items });

    res.status(202).json({ started: true, entry });

    executePublishJob({
      entry,
      schedulePath: SCHEDULE_PATH,
      videoPath,
      videosDir: VIDEOS_DIR,
      issueTempVideoUrl,
      onLog: (text) => broadcast({ type: 'log', text }),
      onScheduleUpdate: (updatedItems) =>
        broadcast({ type: 'schedule_update', items: updatedItems }),
    }).catch((err) => {
      broadcast({ type: 'error', text: `[Dağıtım Hatası] ${err.message}` });
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ============================================================================
// STANDALONE AUDIO MERGER API (V3.6.4 — Zero-dependency binary multipart + FFmpeg)
// ============================================================================

const execFileAsync = promisify(execFile);
const ALLOWED_MERGE_AUDIO_EXTS = new Set(['.mp3', '.m4a', '.wav', '.ogg', '.aac', '.flac']);

function parseMultipartFormData(rawBuf, contentType = '') {
  const bMatch = String(contentType || '').match(/boundary=(?:"([^"]+)"|([^;\s]+))/i);
  if (!bMatch) {
    throw new Error('Gecersiz multipart/form-data basligi (boundary bulunamadi).');
  }
  const boundary = (bMatch[1] || bMatch[2] || '').trim();
  const delim = Buffer.from(`--${boundary}`);
  const headerSep = Buffer.from('\r\n\r\n');
  const fields = {};
  const files = [];

  let pos = rawBuf.indexOf(delim);
  while (pos !== -1) {
    pos += delim.length;
    // Check final boundary "--"
    if (rawBuf[pos] === 0x2d && rawBuf[pos + 1] === 0x2d) break;
    if (rawBuf[pos] === 0x0d && rawBuf[pos + 1] === 0x0a) pos += 2;

    const nextPos = rawBuf.indexOf(delim, pos);
    if (nextPos === -1) break;

    let partEnd = nextPos;
    if (rawBuf[partEnd - 2] === 0x0d && rawBuf[partEnd - 1] === 0x0a) {
      partEnd -= 2;
    }

    const sepIdx = rawBuf.indexOf(headerSep, pos);
    if (sepIdx !== -1 && sepIdx < partEnd) {
      const headerStr = rawBuf.subarray(pos, sepIdx).toString('utf8');
      const bodyBuf = rawBuf.subarray(sepIdx + 4, partEnd);
      const dispLine = headerStr
        .split(/\r\n/)
        .find((l) => /^content-disposition:/i.test(l));
      if (dispLine) {
        const nameMatch = dispLine.match(/\bname="([^"]+)"/i);
        const fieldName = nameMatch ? nameMatch[1] : '';
        const fnStarMatch = dispLine.match(/\bfilename\*=UTF-8''([^;\r\n]+)/i);
        const fnMatch = dispLine.match(/\bfilename="([^"]*)"/i);
        if (fnStarMatch || fnMatch) {
          let originalName = fnMatch ? fnMatch[1] : '';
          if (fnStarMatch) {
            try {
              originalName = decodeURIComponent(fnStarMatch[1].trim());
            } catch {
              originalName = fnStarMatch[1].trim();
            }
          }
          files.push({
            fieldName,
            originalName: originalName || `track_${files.length + 1}.mp3`,
            buffer: bodyBuf,
          });
        } else if (fieldName) {
          fields[fieldName] = bodyBuf.toString('utf8');
        }
      }
    }
    pos = nextPos;
  }

  return { fields, files };
}

function sanitizeMergedAudioFilename(rawName) {
  const raw = String(rawName || '')
    .trim()
    .replace(/\.mp3$/i, '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'i')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 72);
  const slug = raw || `birlesik_ses_${Date.now()}`;
  return `${slug}.mp3`;
}

async function listMergedAudioFiles() {
  await fsp.mkdir(MERGED_AUDIO_DIR, { recursive: true });
  const entries = await fsp.readdir(MERGED_AUDIO_DIR);
  const items = [];
  for (const name of entries) {
    if (!/\.mp3$/i.test(name)) continue;
    const absPath = path.join(MERGED_AUDIO_DIR, name);
    const st = await fsp.stat(absPath).catch(() => null);
    if (!st || !st.isFile()) continue;

    const base = name.replace(/\.mp3$/i, '');
    const metaPath = path.join(MERGED_AUDIO_DIR, `${base}.meta.json`);
    let meta = null;
    if (fs.existsSync(metaPath)) {
      try {
        meta = JSON.parse(await fsp.readFile(metaPath, 'utf-8'));
      } catch {
        meta = null;
      }
    }

    let durationSec = Number(meta?.durationSec);
    if (!Number.isFinite(durationSec) || durationSec <= 0) {
      durationSec = Number((await getAudioDurationSec(absPath).catch(() => 0)).toFixed(3));
    }

    const encoded = encodeURIComponent(name);
    items.push({
      filename: name,
      sizeBytes: st.size,
      durationSec: Number(durationSec.toFixed(3)),
      trackCount: Number(meta?.trackCount) || null,
      gapSeconds: meta?.gapSeconds !== undefined ? Number(meta.gapSeconds) : null,
      normalizeLufs: meta?.normalizeLufs !== undefined ? Boolean(meta.normalizeLufs) : true,
      createdAt: meta?.createdAt || st.mtime.toISOString(),
      url: `/api/audio/merged/${encoded}`,
      downloadUrl: `/api/audio/merged/${encoded}?download=1`,
    });
  }
  items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return items;
}

app.post(
  '/api/audio/merge',
  express.raw({ type: 'multipart/form-data', limit: '300mb' }),
  async (req, res) => {
    let tmpDir = '';
    try {
      const rawBuf = req.body;
      if (!Buffer.isBuffer(rawBuf) || rawBuf.length < 64) {
        return res.status(400).json({ ok: false, error: 'Birlestirilecek ses dosyalari gonderilmedi.' });
      }

      const { fields, files } = parseMultipartFormData(rawBuf, req.headers['content-type'] || '');
      if (!Array.isArray(files) || files.length < 2) {
        return res.status(400).json({ ok: false, error: 'En az 2 ses dosyasi secmelisiniz.' });
      }

      const parsedGap = Number(fields.gapSeconds);
      const gapSeconds = Number.isFinite(parsedGap) ? Math.max(0, Math.min(3.0, Number(parsedGap.toFixed(3)))) : 0.35;
      const rawNorm = String(fields.normalizeLufs ?? 'true').trim().toLowerCase();
      const normalizeLufs = !(rawNorm === 'false' || rawNorm === '0' || rawNorm === 'no');

      let filename = sanitizeMergedAudioFilename(fields.outputName || '');
      await fsp.mkdir(MERGED_AUDIO_DIR, { recursive: true });
      if (fs.existsSync(path.join(MERGED_AUDIO_DIR, filename))) {
        const stem = filename.replace(/\.mp3$/i, '');
        filename = `${stem}_${Date.now().toString().slice(-4)}.mp3`;
      }

      tmpDir = path.join(os.tmpdir(), `td_audio_merge_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`);
      await fsp.mkdir(tmpDir, { recursive: true });

      const inputPaths = [];
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const ext = path.extname(f.originalName || '').toLowerCase() || '.mp3';
        if (!ALLOWED_MERGE_AUDIO_EXTS.has(ext)) {
          return res.status(400).json({
            ok: false,
            error: `Desteklenmeyen ses uzantisi (${f.originalName}). Desteklenenler: .mp3, .m4a, .wav, .ogg, .aac, .flac`,
          });
        }
        if (!Buffer.isBuffer(f.buffer) || f.buffer.length < 64) {
          return res.status(400).json({ ok: false, error: `Bos veya bozuk ses dosyasi: ${f.originalName}` });
        }
        const tmpFile = path.join(tmpDir, `part_${String(i + 1).padStart(3, '0')}${ext}`);
        await fsp.writeFile(tmpFile, f.buffer);
        inputPaths.push(tmpFile);
      }

      const filterParts = [];
      const concatInputs = [];
      for (let i = 0; i < inputPaths.length; i++) {
        filterParts.push(
          `[${i}:a]aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo,asetpts=PTS-STARTPTS[a${i}]`
        );
        concatInputs.push(`[a${i}]`);
        if (gapSeconds > 0 && i < inputPaths.length - 1) {
          filterParts.push(
            `anullsrc=r=48000:cl=stereo,atrim=0:${gapSeconds},asetpts=PTS-STARTPTS[g${i}]`
          );
          concatInputs.push(`[g${i}]`);
        }
      }

      filterParts.push(`${concatInputs.join('')}concat=n=${concatInputs.length}:v=0:a=1[merged]`);
      let finalMapLabel = '[merged]';
      if (normalizeLufs) {
        filterParts.push('[merged]loudnorm=I=-14:TP=-1.5:LRA=11[out]');
        finalMapLabel = '[out]';
      }

      const outputPath = path.join(MERGED_AUDIO_DIR, filename);
      const ffmpegArgs = ['-y'];
      for (const p of inputPaths) {
        ffmpegArgs.push('-i', p);
      }
      ffmpegArgs.push(
        '-filter_complex',
        filterParts.join(';'),
        '-map',
        finalMapLabel,
        '-c:a',
        'libmp3lame',
        '-b:a',
        '192k',
        '-ar',
        '48000',
        '-ac',
        '2',
        outputPath
      );

      await execFileAsync('ffmpeg', ffmpegArgs, { maxBuffer: 20 * 1024 * 1024 });

      const st = await fsp.stat(outputPath);
      const durationSec = Number((await getAudioDurationSec(outputPath)).toFixed(3));
      const encoded = encodeURIComponent(filename);
      const meta = {
        filename,
        trackCount: inputPaths.length,
        gapSeconds,
        normalizeLufs,
        durationSec,
        sizeBytes: st.size,
        createdAt: new Date().toISOString(),
      };
      await fsp.writeFile(
        path.join(MERGED_AUDIO_DIR, `${filename.replace(/\.mp3$/i, '')}.meta.json`),
        JSON.stringify(meta, null, 2),
        'utf-8'
      );

      broadcast({
        type: 'log',
        text: `[Ses Birlestirici] ${inputPaths.length} parca birlestirildi -> ${filename} (${durationSec.toFixed(2)}s, ${(st.size / 1024).toFixed(0)} KB)`,
      });

      res.status(201).json({
        ok: true,
        filename,
        url: `/api/audio/merged/${encoded}`,
        downloadUrl: `/api/audio/merged/${encoded}?download=1`,
        durationSec,
        sizeBytes: st.size,
        trackCount: inputPaths.length,
        gapSeconds,
        normalizeLufs,
      });
    } catch (err) {
      res.status(500).json({ ok: false, error: err?.stderr ? String(err.stderr).slice(-280) : err.message });
    } finally {
      if (tmpDir) {
        await fsp.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
      }
    }
  }
);

app.post('/api/audio/clean-speech', async (req, res) => {
  try {
    const projectId = req.body?.projectId ? sanitizeBaseTrackId(req.body.projectId) : '';
    const deBreath = req.body?.deBreath !== false;
    const trimLongSilences = req.body?.trimLongSilences !== false;
    const breathAttenuationDb = Number.isFinite(Number(req.body?.breathAttenuationDb))
      ? Number(req.body.breathAttenuationDb)
      : -20;
    const maxSilenceSec = Number.isFinite(Number(req.body?.maxSilenceSec))
      ? Number(req.body.maxSilenceSec)
      : 0.75;
    const targetSilenceSec = Number.isFinite(Number(req.body?.targetSilenceSec))
      ? Number(req.body.targetSilenceSec)
      : 0.30;
    const normalizeLufs = req.body?.normalizeLufs !== false;

    if (!deBreath && !trimLongSilences) {
      return res.status(400).json({ ok: false, error: 'En az bir temizleme seçeneği (Nefes veya Boşluk) açık olmalıdır.' });
    }

    if (projectId) {
      const projPath = path.join(BASE_TRACK_PROJECTS_DIR, `${projectId}.json`);
      if (!fs.existsSync(projPath)) {
        return res.status(404).json({ ok: false, error: 'Ana video projesi bulunamadi.' });
      }
      const project = JSON.parse(await fsp.readFile(projPath, 'utf-8'));
      // Always preserve the untouched raw original voice metadata
      if (!project.originalVoicePath) {
        project.originalVoicePath = project.voicePath;
        project.originalVoiceUrl = project.voiceUrl;
        project.originalDurationSec = project.durationSec;
      }
      const rawAbsPath = path.resolve(PROJECT_ROOT, project.originalVoicePath || project.voicePath || '');
      if (!rawAbsPath || !fs.existsSync(rawAbsPath)) {
        return res.status(404).json({ ok: false, error: 'Orijinal ham ses dosyası diskte bulunamadı.' });
      }

      broadcast({
        type: 'log',
        text: `[Akıllı Ses] "${project.title || project.id}" temizleniyor (nefes=${deBreath ? breathAttenuationDb + 'dB' : 'kapalı'}, boşluk=${trimLongSilences ? '>' + maxSilenceSec + 's->' + targetSilenceSec + 's' : 'kapalı'})...`,
      });

      const result = await cleanSpeechAudio({
        inputPath: rawAbsPath,
        outputDir: CLEANED_AUDIO_DIR,
        outputName: project.id,
        deBreath,
        trimLongSilences,
        breathAttenuationDb,
        maxSilenceSec,
        targetSilenceSec,
        normalizeLufs,
      });

      const relCleaned = path.relative(PROJECT_ROOT, result.cleanedAudioPath).replace(/\\/g, '/');
      project.cleanedVoicePath = relCleaned;
      project.cleanedVoiceUrl = result.cleanedUrl;
      project.cleanedDurationSec = result.cleanedDurationSec;
      project.cleanAudioMeta = {
        cleanedFileName: result.cleanedFileName,
        originalDurationSec: result.originalDurationSec,
        cleanedDurationSec: result.cleanedDurationSec,
        savedSec: result.savedSec,
        breathsAttenuatedCount: result.breathsAttenuatedCount,
        silencesTrimmedCount: result.silencesTrimmedCount,
        deBreath,
        trimLongSilences,
        breathAttenuationDb,
        maxSilenceSec,
        targetSilenceSec,
        whisperProvider: result.whisperProvider,
        cleanedAt: new Date().toISOString(),
      };
      // Activate cleaned audio automatically so AI Director & Render use it seamlessly
      project.activeAudioMode = 'cleaned';
      project.voicePath = relCleaned;
      project.voiceUrl = result.cleanedUrl;
      project.durationSec = result.cleanedDurationSec;
      project.alignedScenes = null;
      project.updatedAt = new Date().toISOString();

      await fsp.writeFile(projPath, JSON.stringify(project, null, 2), 'utf-8');
      broadcast({
        type: 'log',
        text: `[Akıllı Ses] Hazır: ${result.breathsAttenuatedCount} nefes bastırıldı · ${result.savedSec.toFixed(1)} sn ölü boşluk kısaltıldı (${result.originalDurationSec.toFixed(1)}s → ${result.cleanedDurationSec.toFixed(1)}s).`,
      });

      return res.json({ ok: true, project, result });
    }

    // Standalone audioPath cleaning (e.g. API / CLI calls)
    const rawRel = String(req.body?.audioPath || '').trim();
    if (!rawRel) {
      return res.status(400).json({ ok: false, error: 'projectId veya audioPath belirtilmelidir.' });
    }
    const resolvedInput = path.resolve(PROJECT_ROOT, rawRel);
    if (!resolvedInput.startsWith(PROJECT_ROOT) || !fs.existsSync(resolvedInput)) {
      return res.status(404).json({ ok: false, error: 'Ses dosyası bulunamadı.' });
    }
    const result = await cleanSpeechAudio({
      inputPath: resolvedInput,
      outputDir: CLEANED_AUDIO_DIR,
      outputName: req.body?.outputName || path.basename(resolvedInput, path.extname(resolvedInput)),
      deBreath,
      trimLongSilences,
      breathAttenuationDb,
      maxSilenceSec,
      targetSilenceSec,
      normalizeLufs,
    });
    return res.json({ ok: true, result });
  } catch (err) {
    res.status(500).json({ ok: false, error: err?.stderr ? String(err.stderr).slice(-280) : err.message });
  }
});

app.post('/api/v2/basetracks/:id/audio-mode', async (req, res) => {
  try {
    const id = sanitizeBaseTrackId(req.params.id);
    const projPath = path.join(BASE_TRACK_PROJECTS_DIR, `${id}.json`);
    if (!id || !fs.existsSync(projPath)) {
      return res.status(404).json({ ok: false, error: 'Ana video projesi bulunamadi.' });
    }
    const project = JSON.parse(await fsp.readFile(projPath, 'utf-8'));
    const mode = req.body?.mode === 'cleaned' ? 'cleaned' : 'raw';
    if (mode === 'cleaned') {
      if (!project.cleanedVoicePath || !fs.existsSync(path.resolve(PROJECT_ROOT, project.cleanedVoicePath))) {
        return res.status(400).json({ ok: false, error: 'Bu proje için henüz temizlenmiş ses üretilmedi.' });
      }
      if (!project.originalVoicePath) {
        project.originalVoicePath = project.voicePath;
        project.originalVoiceUrl = project.voiceUrl;
        project.originalDurationSec = project.durationSec;
      }
      project.activeAudioMode = 'cleaned';
      project.voicePath = project.cleanedVoicePath;
      project.voiceUrl = project.cleanedVoiceUrl;
      project.durationSec = project.cleanedDurationSec || project.durationSec;
    } else {
      project.activeAudioMode = 'raw';
      if (project.originalVoicePath) {
        project.voicePath = project.originalVoicePath;
        project.voiceUrl = project.originalVoiceUrl;
        project.durationSec = project.originalDurationSec || project.durationSec;
      }
    }
    project.alignedScenes = null;
    project.updatedAt = new Date().toISOString();
    await fsp.writeFile(projPath, JSON.stringify(project, null, 2), 'utf-8');
    res.json({ ok: true, project });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/audio/merged', async (_req, res) => {
  try {
    const files = await listMergedAudioFiles();
    res.json({ ok: true, files, folderPath: MERGED_AUDIO_DIR });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/audio/merged/:filename', (req, res) => {
  try {
    const safeName = path.basename(String(req.params.filename || ''));
    if (!safeName || !/\.mp3$/i.test(safeName)) {
      return res.status(400).json({ ok: false, error: 'Gecersiz ses dosya adi.' });
    }
    const target = path.resolve(MERGED_AUDIO_DIR, safeName);
    if (!target.startsWith(MERGED_AUDIO_DIR) || !fs.existsSync(target)) {
      return res.status(404).json({ ok: false, error: 'Birlesik ses dosyasi bulunamadi.' });
    }
    res.setHeader('Content-Type', 'audio/mpeg');
    if (String(req.query.download || '') === '1') {
      res.setHeader('Content-Disposition', `attachment; filename="${safeName.replace(/"/g, '')}"`);
    }
    res.sendFile(target);
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.delete('/api/audio/merged/:filename', async (req, res) => {
  try {
    const safeName = path.basename(String(req.params.filename || ''));
    if (!safeName || !/\.mp3$/i.test(safeName)) {
      return res.status(400).json({ ok: false, error: 'Gecersiz ses dosya adi.' });
    }
    const target = path.resolve(MERGED_AUDIO_DIR, safeName);
    if (!target.startsWith(MERGED_AUDIO_DIR) || !fs.existsSync(target)) {
      return res.status(404).json({ ok: false, error: 'Birlesik ses dosyasi bulunamadi.' });
    }
    await fsp.unlink(target);
    await fsp.unlink(path.join(MERGED_AUDIO_DIR, `${safeName.replace(/\.mp3$/i, '')}.meta.json`)).catch(() => {});
    const files = await listMergedAudioFiles();
    res.json({ ok: true, deleted: safeName, files });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

app.get('/api/media/temp-stream/:token', (req, res) => {
  const { token } = req.params;
  const info = tempMediaTokens.get(token);
  if (!info) {
    return res.status(404).json({ error: 'Gecici medya tokeni gecersiz.' });
  }
  if (Date.now() > info.expiresAt) {
    tempMediaTokens.delete(token);
    return res.status(410).json({ error: 'Gecici medya baglantisinin suresi dolmus.' });
  }
  if (!fs.existsSync(info.filePath)) {
    return res.status(404).json({ error: 'Video dosyasi bulunamadi.' });
  }

  res.setHeader('Content-Type', 'video/mp4');
  res.sendFile(info.filePath);
});

let httpServer = null;

app.get('/api/health', (_req, res) => {
  const qState = renderQueue.getState();
  res.json({
    ok: true,
    rev: ENGINE_REV,
    port: PORT,
    uptimeSec: Math.round(process.uptime()),
    busy: Boolean(qState?.isProcessing),
  });
});

app.post('/api/system/shutdown', (req, res) => {
  const remote = String(req.socket?.remoteAddress || req.ip || '');
  const isLocal =
    remote === '127.0.0.1' ||
    remote === '::1' ||
    remote === '::ffff:127.0.0.1' ||
    remote === 'localhost';
  if (!isLocal) {
    return res.status(403).json({ ok: false, error: 'Shutdown only allowed from localhost.' });
  }
  const qState = renderQueue.getState();
  if (qState?.isProcessing && req.body?.force !== true) {
    return res.status(409).json({
      ok: false,
      busy: true,
      error: 'Aktif bir render devam ediyor. Kapatmak için işlemin bitmesini bekleyin.',
    });
  }
  res.json({ ok: true, shuttingDown: true });
  broadcast({ type: 'log', text: '[Sistem] Masaüstü Stüdyo kapatma isteği alındı, sunucu durduruluyor...' });
  setTimeout(() => {
    try {
      if (httpServer) httpServer.close();
    } catch {
      // ignore close errors
    }
    process.exit(0);
  }, 300);
});

startSocialScheduler({
  schedulePath: SCHEDULE_PATH,
  videoPath: DEFAULT_VIDEO_PATH,
  videosDir: VIDEOS_DIR,
  issueTempVideoUrl,
  onLog: (text) => broadcast({ type: 'log', text }),
  onScheduleUpdate: (items) => broadcast({ type: 'schedule_update', items }),
});

httpServer = app.listen(PORT, '127.0.0.1', () => {
  console.log(`\n[Tasa Defteri Admin] VPS Coklu Bolum Paneli hazir -> http://localhost:${PORT} (${ENGINE_REV})`);
  console.log('[Kuyruk] Sirali FIFO render iscisi aktif (concurrency: 1).');
  console.log('[Zamanlayici] Dakikalik sosyal medya yayin dongusu aktif.');
});
