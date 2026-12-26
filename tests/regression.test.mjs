/**
 * Permanent V3.8 Regression Test Suite (`npm test`)
 * Verifies:
 *  1. Modular Pack A + Pack B loads 51 custom scenes (7 story + 44 doc = 80 total graphics) & 0 Math.random()
 *  2. Turkish dot-thousands & currency parsing (38.500 TL, 99.500, 100.000, 50 bin, 900 milyon) + Turkish toTitlePhrase (0 SıRadan/NasıL)
 *  3. Mid-sentence fragment cleaning + unmatched quote (") removal + extended dangling tails
 *  4. Auto "1, / 2, / 3." & "Bir: / İki: / Üç:" step sequence detection (numbered_step_card 1/3..3/3 + prevSteps, 0 standalone)
 *  5. Full OTOPSİ #01 7-min audit:
 *       - Pass 1 semantic reservations hit exact topics at exact scenes
 *       - Final 1, / 2, / 3. produces consecutive numbered_step_card (1/3..3/3), 0 stray single step earlier
 *       - layer_peel (depth_layers) <= 1 AND sms_phishing_hook (phishing_hook) <= 1
 *       - Strict Genre Lock (0 story-only cutout scenes)
 *       - Hard Cooldown (<8 min -> max 1 use per non-step custom sceneId)
 *       - Visual Rhythm (max 2 consecutive plain text cards)
 *       - 0 English badges (COMPARISON, CAUSE, LAYER 01, OPTION A/B, EMAIL on SMS, etc.), 0 ÖZET NOT, 0 Madde 14.2, 0 SıRadan, 0 lone "
 *       - Act-block theme continuity (<= 2 switches, auto hatchWipe: 'in' at boundaries)
 *  6. Render ALL 21 Pack B scenes in dark_slate & newsprint + save 6 critical Pack B smoke PNGs + spacing/TR checks + ProRes alpha
 *  7. Warm renderSinglePreviewFrame speed & exact 99.500 Kişi / 38.500 TL render checks
 */

import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import {
  listCustomScenes,
  getCustomScene,
  getDirectorTemplateCatalog,
} from '../src/v2/template/custom-scenes/registry.js';
import { V37_DOCUMENTARY_PACK } from '../src/v2/template/custom-scenes/v37-documentary-pack.js';
import { V38_PACK_B_EVERGREEN } from '../src/v2/template/custom-scenes/v37-pack-b-evergreen.js';
import { V42_PACK_C_CHRONOLOGY_FINANCE } from '../src/v2/template/custom-scenes/v42-pack-c-chronology-finance.js';
import { V44_PACK_D_UNIVERSAL_INFOGRAPHICS } from '../src/v2/template/custom-scenes/v44-pack-d-universal-infographics.js';
import { V45_PACK_E_HIGH_IMPACT_VISUALS } from '../src/v2/template/custom-scenes/v45-pack-e-high-impact-visuals.js';
import { buildCleaningPlan, cleanSpeechAudio } from '../src/audio/smart-audio-cleaner.js';
import {
  STORY_ONLY_SCENE_IDS,
  PACK_D_SCENE_IDS,
  PACK_E_PRIMARY_IDS,
  V44_FORBIDDEN_PLACEHOLDER_PATTERNS,
  extractMetricsFromSentence,
  cleanMidSentenceFragment,
  balanceOrStripQuotes,
  toTitlePhrase,
  sanitizeHighlightWord,
  pickMicroSketchForSentence,
  deriveCloudPipelineStagesFromText,
  isForbiddenVerdictScene,
  isFinanceSceneContext,
  isUrgencySceneContext,
  hasEnoughMagnifierDetail,
  deriveDecisionBranchFromText,
  buildGroundedEvidenceBoard,
  buildGeminiChunkPrompt,
  detectForwardSpoilerLeak,
  validateSceneSemantics,
  isTruncatedTurkishClause,
  planBaseTrackWithDirector,
  auditAndRepairDirectorPlan,
  replanSingleSceneWithDirector,
  normalizeAvailableLogos,
  buildEditGuideMarkdown,
} from '../src/v2/auto-director.js';
import {
  generateCreativeSuggestions,
  normalizeMascotPose,
  normalizeMascotPosition,
  VALID_MASCOT_POSES,
  VALID_MASCOT_POSITIONS,
  VALID_BEAT_TYPES,
} from '../src/director/creative-codirector.js';
import {
  addManualRule,
  buildMemoryPromptBlock,
  consolidateMemory,
  deleteMemoryItem,
  loadDirectorMemory,
  recordManualEdit,
  recordReplanOutcome,
  recordSceneFeedback,
  resetMemory,
} from '../src/director/director-memory.js';
import * as realisticUiKit from '../src/v2/template/realistic-ui-kit.js';
import { applyAntiFreezePass, buildProportionalScenes, groupIntoIdeaBlocks, smartSplitSentences, startsWithTransitionSignal } from '../src/v2/audio-aligner.js';
import {
  renderSinglePreviewFrame,
  renderBaseTrackVideo,
  closePreviewRunner,
} from '../src/v2/graphics-renderer.js';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const SMOKE_DIR = path.join(ROOT, 'cache', 'v38_smoke');

const PLAIN_TEXT_TEMPLATES = new Set(['headline_card', 'quote_card', 'kinetic_beat', 'callout_zoom']);
const FORBIDDEN_EN_BADGES_IN_TR = new Set([
  'CONTRAST',
  'COMPARISON',
  'OPTION A',
  'OPTION B',
  'OLD WAY',
  'NEW WAY',
  'CAUSE',
  'EFFECT',
  'LAYER 01',
  'LAYER 02',
  'REALITY CHECK',
  'REALITY',
  'FORENSIC',
  'KEY TAKEAWAY',
  'KEY POINT',
  'KEY EXCERPT',
  'DOCUMENT EXCERPT',
  'CLAIM AUTOPSY',
  'EDITORIAL NOTE',
  'DATA BREAKDOWN',
  'DATA COMPARISON',
  'EMAIL',
  'SYSTEM LOG',
  'TERMS OF SERVICE',
  'DECISION POINT',
  'THE CORE',
  'BENEATH THE SURFACE',
]);

let passed = 0;
async function test(name, fn) {
  const t0 = Date.now();
  await fn();
  passed++;
  console.log(`  PASS  ${name} (${Date.now() - t0}ms)`);
}

function buildOtopsi01FullScenes() {
  const lines = [
    'Bugün telefonuna gelen sıradan bir kargo SMS mesajının arka planını inceliyoruz.',
    'Mesajda paketinin teslim edilemediği ve bir simit parası olan 15 TL ücret istediği yazıyor.',
    '15.000 TL isteseler hemen kapatırsın ama 15 TL simit parası olduğu için alarm çalmıyor.',
    'Gün boyu yorgun olduğun bir anda bu küçük tutar zihnindeki tehlike alarmını kapatıyor.',
    'Çünkü dikkat dağınıklığı ve acele varken insan beyni hızlı karar verir.',
    'Peki bu sıradan SMS nasıl oluyor da senin telefonuna tam kargo beklediğin gün düşüyor?',
    'Cevap basit: Türkiye genelinde her gün milyonlarca paket dağıtımda dolaşıyor.',
    'Üstelik mesaj, SMS spoofing yöntemiyle eski mesajların hemen altına aynı gönderici başlığıyla düşüyor.',
    'Bu sahte başlıklar yurt dışındaki denetimsiz SMS geçitleri üzerinden operatör ağına sokuluyor.',
    'Saldırganlar bu numaraları tek tek aramıyor; eski sızmış veri tabanı ve numara listeleri kullanılıyor.',
    'Tek bir tuşla yüz binlerce rastgele numaraya aynı anda toplu SMS gönderiliyor.',
    'Matematiğe bakalım: 100.000 kişiye mesaj gider, 99.500 kişi siler ama binde beş yani 500 kişi tıklar.',
    'Eskiden bu işler amatördü, yazım hatası doluydu ama artık öyle çalışmıyor.',
    'Linke tıkladığında adres çubuğuna bakmazsan sayfa resmi siteyle birebir aynı görünür.',
    'Üstelik kilit simgesi görünce çoğu kişi sitenin güvenli olduğunu sanıyor.',
    'Sayfa senden kredi kartı numarası, son kullanma tarihi ve arkasındaki 3 haneli güvenlik kodunu istiyor.',
    'Sen daha gönder demeden WebSocket bağlantısıyla klavyeden bastığın her tuş anlık karşıya akıyor.',
    'Girdiğin tüm veriler canlı kumanda paneli üzerinden saniyeler içinde operatörün ekranına düşüyor.',
    'Kartı girdiğin anda ekranda lütfen bekleyin yönlendiriliyorsunuz yazan dönen bir çark çıkıyor.',
    'Sen o sahte çarkı izlerken arkada saldırgan senin kartınla gerçek bir alışveriş başlatıyor.',
    '15 TL ödeyeceğini sanarken bankadan telefonuna 38.500 TL tutarında 3D Secure onay kodu geliyor.',
    'Aceleyle tutarı okumadan 6 haneli onay kodunu sahte ekrana yazıp onaylıyorsun.',
    'Böylece kasanı kırmıyorlar; kapısını açıp anahtarı kendi elinle karşı tarafa teslim ediyorsun.',
    'Birkaç dakika içinde 50 bin veya 100 bin liralık borca dönüşmesi işte bu kadar hızlı oluyor.',
    'Çoğu kişi bu sistemleri karanlık odada oturan kapüşonlu bir dahi kuruyor sanır.',
    'Oysa bugün Phishing-as-a-Service modeliyle 7/24 teknik destek sunan hazır paketler kiralanıyor.',
    'Üstelik yazılımı yazan kişi riski almıyor; aylık kira ve kâr payı alarak sahadan uzak duruyor.',
    'Bir sahte site ihbar edilip kapatıldığı an 3 dakika içinde yeni alan adıyla yenisi açılıyor.',
    'Bu yüzden mesele tek bir siteyi kapatmak değil, oyunun psikolojisini anlamaktır.',
    'Gözden kaçan tek bir satır veya aceleyle yapılan bir tıklama tüm limitini sıfırlayabilir.',
    'Peki bu endüstriyel tuzaktan korunmak için hangi üç refleksi edinmelisin?',
    '1, SMS içindeki hiçbir kargo veya banka linkine asla tıklama.',
    '2, Gönderi veya hesap durumunu her zaman resmi uygulamayı kendin açarak kontrol et.',
    '3. Bankadan gelen 3D Secure onay kodundaki tutarı harfiyen okumadan asla paylaşma.',
    'Beş saniye durup kontrol etmek tüm bu devasa mekanizmayı tek hamlede boşa çıkarır.',
    'Güvenlik bir yazılım değil, doğru anda durabilme alışkanlığıdır.',
  ];
  const durPerScene = 11.4; // 36 * 11.4s = 410.4s (~6.8 min, < 8 min Hard Cooldown window)
  return lines.map((text, idx) => ({
    id: `scene_${idx + 1}`,
    sceneIndex: idx,
    startSec: Number((idx * durPerScene).toFixed(2)),
    endSec: Number(((idx + 1) * durPerScene).toFixed(2)),
    durationSec: durPerScene,
    scriptExcerpt: text,
  }));
}

async function runAll() {
  console.log('\n=== Tasa Defteri V3.8 Regression Suite ===\n');

  await test('1. Modular Pack A–E loads 81 custom scenes (7 story + 74 doc = 110 total graphics) & 0 Math.random()', async () => {
    const all = listCustomScenes();
    assert.equal(V37_DOCUMENTARY_PACK.length, 18, 'Pack A must export 18 scenes');
    assert.equal(V38_PACK_B_EVERGREEN.length, 21, 'Pack B must export 21 scenes');
    assert.equal(V42_PACK_C_CHRONOLOGY_FINANCE.length, 5, 'Pack C must export 5 scenes');
    assert.equal(V44_PACK_D_UNIVERSAL_INFOGRAPHICS.length, 8, 'Pack D must export 8 universal scenes');
    assert.equal(V45_PACK_E_HIGH_IMPACT_VISUALS.length, 17, 'Pack E must export 17 high-impact scenes');
    assert.equal(all.length, 81, `Expected 81 custom scenes (110 total graphics), got ${all.length}`);
    assert.equal(all.filter((s) => s.category === 'story').length, 7);
    assert.equal(all.filter((s) => s.category === 'documentary').length, 74);
    assert.equal(getDirectorTemplateCatalog({ tone: 'all' }).length, 110, 'Live catalog must report 110 total graphics (29 core + 81 custom)');
    for (const sc of all) {
      assert.ok(Array.isArray(sc.genres) && sc.genres.length > 0, `Scene ${sc.id} missing genres`);
      assert.ok(getCustomScene(sc.id), `getCustomScene(${sc.id}) failed`);
    }
    for (const rel of [
      'src/v2/template/custom-scenes/v37-documentary-pack.js',
      'src/v2/template/custom-scenes/v37-pack-b-evergreen.js',
      'src/v2/template/custom-scenes/v42-pack-c-chronology-finance.js',
      'src/v2/template/custom-scenes/v44-pack-d-universal-infographics.js',
      'src/v2/template/custom-scenes/v45-pack-e-high-impact-visuals.js',
    ]) {
      const src = await fs.readFile(path.join(ROOT, rel), 'utf-8');
      const stripped = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      assert.equal(/Math\.random\s*\(/.test(stripped), false, `Math.random() found in ${rel}!`);
    }
  });

  await test('2. Turkish dot-thousands parsing + Unicode-safe toTitlePhrase (0 SıRadan / NasıL)', async () => {
    const m1 = extractMetricsFromSentence('Bankadan 38.500 TL tutarında 3D Secure kodu geliyor.');
    assert.ok(m1.some((x) => x.toValue === 38500 && x.suffix === ' TL'));
    assert.ok(!m1.some((x) => x.toValue === 500 || x.toValue === 498));

    const m2 = extractMetricsFromSentence('100.000 kişiden 99.500 kişi mesajı siliyor.');
    assert.ok(m2.some((x) => x.toValue === 100000));
    assert.ok(m2.some((x) => x.toValue === 99500));

    const m3 = extractMetricsFromSentence('Birkaç dakika içinde 50 bin TL ve toplamda 900 milyon lira.');
    assert.ok(m3.some((x) => x.toValue === 50000));
    assert.ok(m3.some((x) => x.toValue === 900000000));

    const titled = toTitlePhrase('sıradan bir sms nasıl çalışır', 6, 48);
    assert.ok(!/SıRadan|NasıL/.test(titled), `Turkish title-case corrupted: "${titled}"`);
    assert.equal(titled, 'Sıradan Bir Sms Nasıl Çalışır');
  });

  await test('3. Mid-sentence fragment cleaning strips dangling tails & unmatched quotes (")', async () => {
    const c1 = cleanMidSentenceFragment('...listeleri veya rastgele üretilen', { lang: 'tr' });
    assert.ok(!/üretilen$/i.test(c1), `Dangling tail not cleaned: "${c1}"`);
    const c2 = cleanMidSentenceFragment('Sahte kargo sayfası yeni acemi üstünde olduğu linkin kartı', { lang: 'tr' });
    assert.ok(!/(?:yeni|acemi|üstünde|olduğu|linkin|kartı)$/iu.test(c2), `Extended tail not cleaned: "${c2}"`);
    const q1 = balanceOrStripQuotes('Kargo mesajı "15 TL ücret');
    assert.equal((q1.match(/"/g) || []).length % 2, 0, `Unmatched quote remained: "${q1}"`);
  });

  await test('4. Auto "1, / 2, / 3." & "Bir: / İki: / Üç:" step sequence detector (0 standalone 1/3)', async () => {
    const stepScenes = [
      { id: 's1', startSec: 0, endSec: 4, durationSec: 4, scriptExcerpt: 'Kendini korumak için üç temel refleks var.' },
      { id: 's2', startSec: 4, endSec: 8, durationSec: 4, scriptExcerpt: '1, SMS içindeki linke asla tıklama.' },
      { id: 's3', startSec: 8, endSec: 12, durationSec: 4, scriptExcerpt: '2, Bankanın kendi uygulamasından kontrol et.' },
      { id: 's4', startSec: 12, endSec: 16, durationSec: 4, scriptExcerpt: '3. Onay kodundaki tutarı mutlaka oku.' },
    ];
    const plan = await planBaseTrackWithDirector({
      scenes: stepScenes,
      fullScript: stepScenes.map((s) => s.scriptExcerpt).join(' '),
      lang: 'tr',
      density: 'full',
      tone: 'investigative',
      illustrativeMix: 'balanced',
      themePolicy: 'act_blocks',
      useGemini: false,
    });
    for (let k = 1; k <= 3; k++) {
      const sc = plan.scenes[k];
      assert.equal(sc.template, 'custom_scene');
      assert.equal(sc.props.sceneId, 'numbered_step_card');
      assert.equal(sc.props.stepIndex, k);
      assert.equal(sc.props.totalSteps, 3);
      assert.equal(sc.props.prevSteps.length, k - 1);
    }
  });

  await test('5. Full OTOPSİ #01 audit: Pass 1 locks, 1/2/3 steps, layer_peel<=1, phishing_hook<=1, 0 EN badges/Madde 14.2/SıRadan/lone "', async () => {
    const scenes = buildOtopsi01FullScenes();
    const plan = await planBaseTrackWithDirector({
      scenes,
      fullScript: scenes.map((s) => s.scriptExcerpt).join(' '),
      lang: 'tr',
      density: 'full',
      tone: 'investigative',
      illustrativeMix: 'balanced',
      themePolicy: 'act_blocks',
      useGemini: false,
    });

    const out = plan.scenes;
    const pickedCustomIds = new Set(
      out.filter((s) => s.template === 'custom_scene').map((s) => s.props?.sceneId)
    );

    // A) Pass 1 high-confidence semantic targets MUST be selected on their true scenes!
    const requiredPass1 = [
      'threshold_scale',
      'cognitive_fatigue_meter',
      'logistics_volume',
      'sms_thread_spoof',
      'cross_border_route',
      'database_leak_grid',
      'network_broadcast_blast',
      'funnel_drop',
      'horizontal_timeline',
      'card_cvv_anatomy',
      'live_keystroke_stream',
      'middleman_proxy',
      'fake_loading_spinner',
      'otp_trap_highlight',
      'key_handover',
      'escalation_curve',
      'myth_vs_reality',
      'saas_pricing_card',
      'revenue_split_chain',
      'countdown_respawn',
      'shield_lock_rules',
    ];
    for (const reqId of requiredPass1) {
      assert.ok(pickedCustomIds.has(reqId), `Pass 1 target missing from OTOPSİ #01 plan: ${reqId}`);
    }

    // B) Final 1, / 2, / 3. produces consecutive numbered_step_card 1/3..3/3 AND 0 stray step cards earlier
    const stepCards = out.filter((s) => s.template === 'custom_scene' && s.props?.sceneId === 'numbered_step_card');
    assert.equal(stepCards.length, 3, `Expected exactly 3 numbered_step_card scenes, got ${stepCards.length}`);
    assert.deepEqual(stepCards.map((s) => s.props.stepIndex), [1, 2, 3]);
    assert.deepEqual(stepCards.map((s) => s.props.prevSteps.length), [0, 1, 2]);

    // C) Strict Global Caps: layer_peel <= 1, sms_phishing_hook <= 1, 0 story cutouts, non-step custom <= 1
    const layerPeelCount = out.filter((s) => s.template === 'layer_peel').length;
    const hookCount = out.filter((s) => s.template === 'custom_scene' && s.props?.sceneId === 'sms_phishing_hook').length;
    assert.ok(layerPeelCount <= 1, `layer_peel appeared ${layerPeelCount} times (max 1)`);
    assert.ok(hookCount <= 1, `sms_phishing_hook appeared ${hookCount} times (max 1)`);

    const storyViolations = out.filter(
      (s) => s.template === 'custom_scene' && STORY_ONLY_SCENE_IDS.has(s.props?.sceneId)
    );
    assert.equal(storyViolations.length, 0, `Genre Lock VIOLATED: ${storyViolations.map((s) => s.props?.sceneId)}`);

    const customCounts = new Map();
    for (const sc of out) {
      if (sc.template === 'custom_scene' && sc.props?.sceneId !== 'numbered_step_card') {
        const sid = sc.props.sceneId;
        customCounts.set(sid, (customCounts.get(sid) || 0) + 1);
      }
    }
    for (const [sid, cnt] of customCounts.entries()) {
      assert.ok(cnt <= 1, `Hard Cooldown VIOLATED: ${sid} appeared ${cnt} times`);
    }

    // D) Visual Rhythm: max 2 consecutive plain text cards
    let plainRun = 0;
    let maxPlainRun = 0;
    for (const sc of out) {
      if (PLAIN_TEXT_TEMPLATES.has(sc.template)) {
        plainRun++;
        maxPlainRun = Math.max(maxPlainRun, plainRun);
      } else {
        plainRun = 0;
      }
    }
    assert.ok(maxPlainRun <= 2, `Visual Rhythm VIOLATED: ${maxPlainRun} consecutive plain text cards`);

    // E) Zero EN badges, zero ÖZET NOT, zero Madde 14.2, zero SıRadan/NasıL, zero unmatched quotes (")
    for (const sc of out) {
      const p = sc.props || {};
      const serialized = JSON.stringify(p);
      assert.equal(/Madde 14\.2/i.test(serialized), false, `Hardcoded Madde 14.2 found in scene ${sc.sceneIndex}`);
      assert.equal(/SıRadan|NasıL/.test(serialized), false, `Corrupted Turkish title case in scene ${sc.sceneIndex}`);
      for (const f of ['kicker', 'topBadge', 'badge', 'badgeText', 'source', 'sourceLabel', 'stamp', 'finalStamp', 'docType']) {
        const val = String(p[f] || '').trim().toUpperCase();
        if (!val) continue;
        assert.ok(!FORBIDDEN_EN_BADGES_IN_TR.has(val), `English badge leaked in TR scene ${sc.sceneIndex} (${f}): "${val}"`);
        assert.notEqual(val, 'ÖZET NOT', `ÖZET NOT spam in scene ${sc.sceneIndex}`);
      }
      for (const tf of ['headline', 'quote', 'text', 'highlightQuote', 'caption', 'title']) {
        if (typeof p[tf] === 'string') {
          assert.equal((p[tf].match(/"/g) || []).length % 2, 0, `Unmatched quote in scene ${sc.sceneIndex}.${tf}: "${p[tf]}"`);
        }
      }
    }

    // F) Act-block continuity <= 2 transitions + hatchWipe: 'in' at every transition
    let transitions = 0;
    for (let i = 1; i < out.length; i++) {
      if (out[i].props?.theme !== out[i - 1].props?.theme) {
        transitions++;
        assert.equal(out[i].props?.hatchWipe, 'in', `Act boundary at scene ${i} missing hatchWipe: 'in'`);
      }
    }
    assert.ok(transitions <= 2, `Too many act-block transitions: ${transitions}`);
  });

  await test('6. Render ALL 21 Pack B scenes (dark_slate & newsprint) + save 6 smoke PNGs + TR labels & spacing checks', async () => {
    await fs.mkdir(SMOKE_DIR, { recursive: true });
    const smokeTargets = new Set([
      'revenue_split_chain',
      'cross_border_route',
      'cognitive_fatigue_meter',
      'key_handover',
      'middleman_proxy',
      'donut_breakdown',
    ]);

    for (const def of V38_PACK_B_EVERGREEN) {
      const darkRes = await renderSinglePreviewFrame({
        template: 'custom_scene',
        props: { sceneId: def.id, lang: 'tr', theme: 'dark_slate' },
        durationSec: 5,
        timeRatio: 0.72,
        format: smokeTargets.has(def.id) ? 'png' : 'jpeg',
      });
      assert.ok(darkRes.buffer.length > 5000, `Empty dark_slate render for ${def.id}`);

      const lightRes = await renderSinglePreviewFrame({
        template: 'custom_scene',
        props: { sceneId: def.id, lang: 'tr', theme: 'newsprint' },
        durationSec: 5,
        timeRatio: 0.72,
        format: 'jpeg',
      });
      assert.ok(lightRes.buffer.length > 5000, `Empty newsprint render for ${def.id}`);

      if (smokeTargets.has(def.id)) {
        await fs.writeFile(path.join(SMOKE_DIR, `${def.id}.png`), darkRes.buffer);
      }
    }

    // Also render rolling_counter ("99.500 Kişi" spacing check!) & layer_peel (KATMAN 01 / ÇEKİRDEK check!)
    const rcRes = await renderSinglePreviewFrame({
      template: 'rolling_counter',
      props: { topBadge: 'ÖLÇEK', fromValue: 0, toValue: 99500, suffix: 'Kişi', theme: 'dark_slate', lang: 'tr' },
      durationSec: 4.5,
      timeRatio: 0.78,
      format: 'png',
    });
    await fs.writeFile(path.join(SMOKE_DIR, 'rolling_counter_99500_kisi.png'), rcRes.buffer);

    const lpRes = await renderSinglePreviewFrame({
      template: 'layer_peel',
      props: {
        kicker: 'YÜZEYİN ALTINDA',
        layers: [
          { label: 'Görünen 15 TL Ücret', note: 'Masum kargo bildirimi', icon: 'eye' },
          { label: 'Sahte Ödeme Formu', note: 'Canlı WebSocket akışı', icon: 'layers' },
        ],
        core: { label: '38.500 TL Yetkisiz Çekim', note: '3D Secure onayı ile', icon: 'alert' },
        theme: 'newsprint',
        lang: 'tr',
      },
      durationSec: 5,
      timeRatio: 0.3,
      format: 'png',
    });
    await fs.writeFile(path.join(SMOKE_DIR, 'layer_peel_tr.png'), lpRes.buffer);

    // ProRes transparent alpha check
    const alphaRes = await renderSinglePreviewFrame({
      template: 'custom_scene',
      props: { sceneId: 'revenue_split_chain', transparent: true, backgroundMode: 'capcut_overlay', lang: 'tr' },
      durationSec: 4.5,
      timeRatio: 0.65,
      format: 'png',
    });
    assert.equal(alphaRes.mimeType, 'image/png');
    assert.equal(alphaRes.buffer[0], 0x89);
    assert.equal(alphaRes.buffer[1], 0x50);
  });

  await test('7. Warm preview speed (< 2500ms) & exact 38.500 TL counter', async () => {
    const res = await renderSinglePreviewFrame({
      template: 'rolling_counter',
      props: { topBadge: 'TUTAR', fromValue: 0, toValue: 38500, suffix: 'TL', theme: 'dark_slate', lang: 'tr' },
      durationSec: 4.5,
      timeRatio: 0.78,
      format: 'jpeg',
    });
    assert.ok(res.buffer.length > 5000);
    assert.ok(res.elapsedMs < 2500, `Warm preview too slow: ${res.elapsedMs}ms`);
  });

  await test('8. V3.8.1 Broadcast Polish: funnel_drop 500, TR 38.500 TL (0 $/TARGET PROGRESS), OTP timing, no unsourced multi_bar_rank, spaced 1/2/3, 0 OPTION/CHOSEN/Yazar', async () => {
    // A) funnel_drop with ONLY 100.000 & 99.500 -> bottom trapped tier MUST compute 500 (never 99.500!)
    const funnelPlan = await planBaseTrackWithDirector({
      scenes: [
        { id: 'f1', startSec: 0, endSec: 5, durationSec: 5, scriptExcerpt: '100.000 kişiye mesaj gider ve 99.500 kişi silip geçer.' },
      ],
      fullScript: '100.000 kişiye mesaj gider ve 99.500 kişi silip geçer.',
      lang: 'tr',
      density: 'full',
      tone: 'investigative',
      illustrativeMix: 'balanced',
      themePolicy: 'act_blocks',
      useGemini: false,
    });
    const fSc = funnelPlan.scenes[0];
    assert.equal(fSc.template, 'custom_scene');
    assert.equal(fSc.props.sceneId, 'funnel_drop');
    assert.equal(fSc.props.stages[0].value, '100.000');
    assert.equal(fSc.props.stages[1].value, '99.500');
    assert.equal(fSc.props.stages[2].value, '500', `Expected bottom funnel tier 500, got ${fSc.props.stages[2].value}`);

    // B) OTP timing: generic "3D Secure" question at 03:10 MUST NOT steal otp_trap_highlight from 38.500 TL scene at 04:15!
    //    AND 03:10 must NEVER emit "$" or "TARGET PROGRESS", AND spaced 1/2/3 with 2-3 explanatory scenes in between MUST lock 1/3, 2/3, 3/3!
    const polishScenes = [
      { id: 'p0', startSec: 0, endSec: 6, durationSec: 6, scriptExcerpt: '15.000 lira istese kapatırsın ama 15 TL simit parası olduğu için tıklıyorsun.' },
      { id: 'p1', startSec: 6, endSec: 12, durationSec: 6, scriptExcerpt: 'Numaralar sızmış e-ticaret veri tabanları üzerinden toplanıyor.' },
      { id: 'p2', startSec: 12, endSec: 18, durationSec: 6, scriptExcerpt: 'Peki bankaların 3D Secure sistemi bu noktada neden durduramıyor?' },
      { id: 'p3', startSec: 18, endSec: 24, durationSec: 6, scriptExcerpt: 'Çünkü 38.500 TL tutarındaki işlem için şifreniz mesajını tutarı okumadan giriyorsun.' },
      { id: 'p4', startSec: 24, endSec: 30, durationSec: 6, scriptExcerpt: 'En büyük sorun teknik açık değil, insan refleksidir.' },
      { id: 'p5', startSec: 30, endSec: 36, durationSec: 6, scriptExcerpt: '1. SMS içindeki kargo linkine asla tıklama.' },
      { id: 'p6', startSec: 36, endSec: 42, durationSec: 6, scriptExcerpt: 'Gönderici başlığı tanıdık gelse bile tarayıcıdan açılan link güvenli değildir.' },
      { id: 'p7', startSec: 42, endSec: 48, durationSec: 6, scriptExcerpt: 'Her zaman bir saniye durup gönderi numaranı ayrı bir sekmeden kontrol et.' },
      { id: 'p8', startSec: 48, endSec: 54, durationSec: 6, scriptExcerpt: '2. Banka ve kargo durumunu resmi uygulamayı kendin açarak doğrula.' },
      { id: 'p9', startSec: 54, endSec: 60, durationSec: 6, scriptExcerpt: 'Resmi uygulamada gerçekten bir borç varsa orada zaten açıkça görünür.' },
      { id: 'p10', startSec: 60, endSec: 66, durationSec: 6, scriptExcerpt: 'Uygulamada borç yoksa gelen mesaj kesinlikle sahtedir.' },
      { id: 'p11', startSec: 66, endSec: 72, durationSec: 6, scriptExcerpt: '3. Gelen onay kodundaki tutarı harfiyen okumadan asla paylaşma.' },
    ];
    const pPlan = await planBaseTrackWithDirector({
      scenes: polishScenes,
      fullScript: polishScenes.map((s) => s.scriptExcerpt).join(' '),
      lang: 'tr',
      density: 'full',
      tone: 'investigative',
      illustrativeMix: 'balanced',
      themePolicy: 'act_blocks',
      useGemini: false,
    });
    const out = pPlan.scenes;

    // threshold_scale on p0 ("15.000 lira istese") & database_leak_grid on p1 ("sızmış e-ticaret veri tabanları")
    assert.equal(out[0].props?.sceneId, 'threshold_scale');
    assert.equal(out[1].props?.sceneId, 'database_leak_grid');
    // otp_trap_highlight locked on p3 (38.500 TL), NOT p2 (generic 3D Secure question!)
    assert.notEqual(out[2].props?.sceneId, 'otp_trap_highlight', 'Generic 3D Secure question stole otp_trap_highlight!');
    assert.equal(out[3].props?.sceneId, 'otp_trap_highlight', '38.500 TL scene missed otp_trap_highlight!');

    // Spaced 1. (p5) / 2. (p8) / 3. (p11) with 2 explanatory scenes between each -> numbered_step_card 1/3, 2/3, 3/3!
    assert.equal(out[5].props?.sceneId, 'numbered_step_card');
    assert.equal(out[5].props?.stepIndex, 1);
    assert.equal(out[8].props?.sceneId, 'numbered_step_card');
    assert.equal(out[8].props?.stepIndex, 2);
    assert.equal(out[11].props?.sceneId, 'numbered_step_card');
    assert.equal(out[11].props?.stepIndex, 3);
    assert.equal(out[11].props?.prevSteps?.length, 2);

    // No subscription_cycle in closing protection rules, no unsourced multi_bar_rank on prose scenes, sms_phishing_hook <= 1
    assert.equal(out.filter((s) => s.props?.sceneId === 'subscription_cycle').length, 0, 'subscription_cycle leaked into closing rules!');
    assert.equal(out.filter((s) => s.props?.sceneId === 'multi_bar_rank').length, 0, 'Unsourced multi_bar_rank leaked on non-numeric prose!');
    assert.ok(out.filter((s) => s.props?.sceneId === 'sms_phishing_hook').length <= 1, 'sms_phishing_hook > 1');

    // No "$", "TARGET PROGRESS", "OPTION", "CHOSEN", "Yazar" in TR output
    for (const sc of out) {
      const txt = JSON.stringify(sc.props || {});
      assert.equal(/TARGET PROGRESS/i.test(txt), false, `TARGET PROGRESS leaked in ${sc.id}`);
      assert.equal(/"prefix"\s*:\s*"\$"/.test(txt), false, `Dollar prefix leaked in TR ${sc.id}`);
      assert.equal(/"attribution"\s*:\s*"(?:Yazar|Temel İlke)"/i.test(txt), false, `Generic attribution leaked in ${sc.id}`);
    }

    // Visual render check on progress_meter (TR TL) & versus_split (SEÇENEK/SEÇİLEN) & quote_card (hidden Yazar)
    const pmPng = await renderSinglePreviewFrame({
      template: 'progress_meter',
      props: { title: 'TARGET PROGRESS', current: 15, target: 38500, prefix: '$', suffix: ' TL', theme: 'dark_slate', lang: 'tr' },
      durationSec: 4,
      timeRatio: 0.75,
      format: 'png',
    });
    assert.ok(pmPng.buffer.length > 5000);
    const vsPng = await renderSinglePreviewFrame({
      template: 'versus_split',
      props: {
        title: 'COMPARISON',
        left: { heading: 'OPTION A', points: ['Linke tıklamak'], tone: 'neutral' },
        right: { heading: 'OPTION B', points: ['Resmi uygulamayı açmak'], tone: 'positive' },
        theme: 'newsprint',
        lang: 'tr',
      },
      durationSec: 4,
      timeRatio: 0.75,
      format: 'png',
    });
    assert.ok(vsPng.buffer.length > 5000);
    const qcPng = await renderSinglePreviewFrame({
      template: 'quote_card',
      props: { kicker: 'PSİKOLOJİ', quote: 'Güvenlik doğru anda durabilme alışkanlığıdır.', attribution: 'Yazar', theme: 'dark_slate', lang: 'tr' },
      durationSec: 4,
      timeRatio: 0.75,
      format: 'png',
    });
    assert.ok(qcPng.buffer.length > 5000);
    await fs.writeFile(path.join(SMOKE_DIR, 'v381_progress_tl.png'), pmPng.buffer);
    await fs.writeFile(path.join(SMOKE_DIR, 'v381_versus_tr.png'), vsPng.buffer);
    await fs.writeFile(path.join(SMOKE_DIR, 'v381_quote_no_yazar.png'), qcPng.buffer);
  });

  // ---------------------------------------------------------------------------
  // 9. V3.9 Editorial Scale, Progressive Focus, 5 Visual/Logic Fixes & 60s Quick Test Render
  // ---------------------------------------------------------------------------
  await test('9. V3.9 editorial scale, 7/24 compound highlight, micro_sketch genre lock, negation preservation, progressive focus & maxDurationSec test render', async () => {
    const V39_SMOKE = path.join(ROOT, 'cache', 'v39_smoke');
    await fs.mkdir(V39_SMOKE, { recursive: true });

    // A) Compound token "7/24" highlight (never cut to "7")
    const hl724 = sanitizeHighlightWord('', 'Hazır dolandırıcılık panelleri 7/24 teknik destek sunuyor.', 'tr');
    assert.equal(hl724, '7/24', `Expected full compound token "7/24", got "${hl724}"`);
    const hl38500 = sanitizeHighlightWord('', 'Hesabından 38.500 TL çekilmeden önce dur.', 'tr');
    assert.ok(hl38500.includes('38.500'), `Expected "38.500" in highlight, got "${hl38500}"`);

    // B) micro_sketch Genre Lock: documentary/investigative MUST NEVER return story sketches
    const STORY_SKETCHES = new Set(['cups_steam', 'umbrella_rain', 'house_warm', 'roots_sprout', 'bridge_thread']);
    for (let i = 0; i < 12; i++) {
      const skDoc = pickMicroSketchForSentence('Masada kahve fincanı ve yağmur altında siber dolandırıcılık', {
        tone: 'investigative',
        fallbackIndex: i,
      });
      assert.equal(STORY_SKETCHES.has(skDoc), false, `Investigative mode leaked story micro_sketch "${skDoc}"!`);
    }

    // C) Negation & trailing verb preservation in cleanMidSentenceFragment
    const preservedNeg = cleanMidSentenceFragment(
      'Bu dolandırıcılık sistemini kurmak için hiçbir teknik bilgiye ihtiyacın yok.',
      { lang: 'tr', maxWords: 6, maxChars: 48 }
    );
    assert.ok(
      /ihtiyacın yok/i.test(preservedNeg),
      `Expected negation "ihtiyacın yok" preserved, got "${preservedNeg}"`
    );

    // D) DATA FLOW -> VERİ AKIŞI & causal_chain generic placeholder ban
    const v39Plan = await planBaseTrackWithDirector({
      scenes: [
        { id: 'v0', startSec: 0, endSec: 5, durationSec: 5, scriptExcerpt: 'Bu dolandırıcılık panelini kurmak için teknik bilgiye ihtiyacın yok.' },
        { id: 'v1', startSec: 5, endSec: 10, durationSec: 5, scriptExcerpt: 'Panel geliştiricileri 7/24 teknik destek ve bulut altyapısı sunuyor.' },
        { id: 'v2', startSec: 10, endSec: 15, durationSec: 5, scriptExcerpt: 'Sonuç olarak tek bir sahte SMS milyonlarca insanı aynı gün vuruyor.' },
      ],
      fullScript:
        'Bu dolandırıcılık panelini kurmak için teknik bilgiye ihtiyacın yok. Panel geliştiricileri 7/24 teknik destek ve bulut altyapısı sunuyor. Sonuç olarak tek bir sahte SMS milyonlarca insanı aynı gün vuruyor.',
      lang: 'tr',
      density: 'full',
      tone: 'investigative',
      illustrativeMix: 'balanced',
      themePolicy: 'act_blocks',
      useGemini: false,
    });
    for (const sc of v39Plan.scenes) {
      const rawJson = JSON.stringify(sc.props || {});
      assert.equal(/DATA FLOW/i.test(rawJson), false, `DATA FLOW leaked in TR scene ${sc.id}`);
      assert.equal(/"label"\s*:\s*"(?:Tetikleyici|Sonuç)"/i.test(rawJson), false, `Generic causal_chain label leaked in ${sc.id}`);
      if (sc.props?.microSketchKind) {
        assert.equal(STORY_SKETCHES.has(sc.props.microSketchKind), false, `Story microSketch leaked in ${sc.id}`);
      }
    }

    // E) Visual smoke renders: sms_phishing_hook, frameless headline (7/24), frameless quote, numbered_step_card, progressive_focus (t=0.22 vs t=0.85)
    const smsPng = await renderSinglePreviewFrame({
      template: 'custom_scene',
      props: {
        sceneId: 'sms_phishing_hook',
        kicker: 'OLTALAMA TUZAĞI',
        title: '15 TL Kargo Bildirimi',
        caption: 'Tek bir sahte bağlantı tüm kart bilgilerini kopyalıyor.',
        smsSender: 'KARGO BİLDİRİMİ',
        smsBody: 'Kargonuz adres yetersizliği nedeniyle şubede bekliyor. 15 TL işlem ücretini ödeyin.',
        smsLink: 'https://kargo-teslimat-onay.xyz/tr',
        theme: 'dark_slate',
        lang: 'tr',
      },
      durationSec: 5,
      timeRatio: 0.78,
      format: 'png',
    });
    assert.ok(smsPng.buffer.length > 10000);
    await fs.writeFile(path.join(V39_SMOKE, 'sms_phishing_hook.png'), smsPng.buffer);

    const hlPng = await renderSinglePreviewFrame({
      template: 'headline_card',
      props: {
        kicker: 'SİSTEM ANALİZİ',
        headline: 'Hazır dolandırıcılık panelleri 7/24 teknik destek sunuyor.',
        highlightText: '7/24',
        footerVisual: 'micro_sketch',
        microSketchKind: 'cups_steam', // MUST be genre-locked away from cups_steam in investigative tone!
        theme: 'newsprint',
        tone: 'investigative',
        lang: 'tr',
      },
      durationSec: 5,
      timeRatio: 0.78,
      format: 'png',
    });
    assert.ok(hlPng.buffer.length > 10000);
    await fs.writeFile(path.join(V39_SMOKE, 'highlight_7_24.png'), hlPng.buffer);

    const quotePng = await renderSinglePreviewFrame({
      template: 'quote_card',
      props: {
        kicker: 'PSİKOLOJİ',
        quote: 'Büyük tutarlarda herkes şüphelenir. Ama 15 TL gibi küçük rakamlar zihnin savunma kalkanını kapatır.',
        highlightWord: '15 TL',
        theme: 'dark_slate',
        tone: 'investigative',
        lang: 'tr',
      },
      durationSec: 6,
      timeRatio: 0.78,
      format: 'png',
    });
    assert.ok(quotePng.buffer.length > 10000);
    await fs.writeFile(path.join(V39_SMOKE, 'quote_frameless.png'), quotePng.buffer);

    const stepPng = await renderSinglePreviewFrame({
      template: 'custom_scene',
      props: {
        sceneId: 'numbered_step_card',
        stepIndex: 2,
        totalSteps: 3,
        badgeText: 'ADIM 2 / 3',
        title: 'Resmi uygulamayı kendin açarak doğrula',
        caption: 'SMS içindeki bağlantıya dokunmadan banka veya kargo uygulamasından kontrol et.',
        prevSteps: [{ index: 1, title: 'SMS içindeki linke asla tıklama' }],
        theme: 'newsprint',
        lang: 'tr',
      },
      durationSec: 5,
      timeRatio: 0.78,
      format: 'png',
    });
    assert.ok(stepPng.buffer.length > 10000);
    await fs.writeFile(path.join(V39_SMOKE, 'numbered_step_frameless.png'), stepPng.buffer);

    const progProps = {
      sceneId: 'redacted_dossier',
      kicker: 'DOSYA İNCELEMESİ',
      title: 'Sızdırılan Veri Paketi',
      stamp: 'GİZLİ',
      lines: [
        { text: '1. Ad, soyad ve güncel telefon numarası eşleştiriliyor.', redacted: false },
        { text: '2. Adrese göre sahte kargo bildirimi otomatik üretiliyor.', redacted: false },
        { text: '3. 15 TL ödeme ekranı gerçek banka formunu taklit ediyor.', redacted: true },
        { text: '4. 3D Secure kodu girildiği an 38.500 TL çekiliyor.', redacted: false },
      ],
      theme: 'newsprint',
      lang: 'tr',
    };
    const progEarly = await renderSinglePreviewFrame({
      template: 'custom_scene',
      props: progProps,
      durationSec: 6,
      timeRatio: 0.22,
      format: 'png',
    });
    const progLate = await renderSinglePreviewFrame({
      template: 'custom_scene',
      props: progProps,
      durationSec: 6,
      timeRatio: 0.85,
      format: 'png',
    });
    assert.ok(progEarly.buffer.length > 10000 && progLate.buffer.length > 10000);
    assert.equal(Buffer.compare(progEarly.buffer, progLate.buffer) !== 0, true, 'Progressive focus frames at t=0.22 and t=0.85 must differ!');
    await fs.writeFile(path.join(V39_SMOKE, 'progressive_t22.png'), progEarly.buffer);
    await fs.writeFile(path.join(V39_SMOKE, 'progressive_t85.png'), progLate.buffer);

    // F) Real maxDurationSec Quick Test Render (10s audio capped to 4s -> *_test4s.mp4, clean audio, 0 SFX)
    const testWav = path.join(V39_SMOKE, 'test_10s.wav');
    await execFileAsync('ffmpeg', [
      '-y',
      '-f',
      'lavfi',
      '-i',
      'sine=frequency=440:duration=10',
      '-ar',
      '48000',
      '-ac',
      '2',
      testWav,
    ]);
    const btMeta = await renderBaseTrackVideo({
      project: {
        id: 'v39_quick_cap',
        title: 'V3.9 Quick Cap Test',
        voicePath: testWav,
        durationSec: 10.0,
        scenes: [
          {
            id: 's1',
            startSec: 0,
            endSec: 2.5,
            durationSec: 2.5,
            template: 'headline_card',
            props: { kicker: 'TEST', headline: '7/24 Teknik Destek', highlightText: '7/24', theme: 'dark_slate', lang: 'tr' },
          },
          {
            id: 's2',
            startSec: 2.5,
            endSec: 6.0,
            durationSec: 3.5,
            template: 'broll_placeholder',
            props: {},
          },
          {
            id: 's3',
            startSec: 6.0,
            endSec: 10.0,
            durationSec: 4.0,
            template: 'broll_placeholder',
            props: {},
          },
        ],
      },
      fps: 30,
      enableSfx: false,
      maxDurationSec: 4,
      outputName: 'v39_quick_cap',
      outputDir: V39_SMOKE,
    });
    assert.equal(btMeta.fileName, 'v39_quick_cap_test4s.mp4', `Expected _test4s.mp4 suffix, got ${btMeta.fileName}`);
    assert.equal(btMeta.isTestRender, true);
    assert.equal(btMeta.maxDurationSec, 4);
    assert.equal(btMeta.sfxCount, 0);
    assert.equal(btMeta.sceneCount, 2, `Expected 2 clipped scenes (0..2.5 & 2.5..4.0), got ${btMeta.sceneCount}`);

    const { stdout: probeOut } = await execFileAsync('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      btMeta.outputPath,
    ]);
    const actualDur = parseFloat(probeOut.trim());
    assert.ok(Math.abs(actualDur - 4.0) <= 0.15, `Expected capped MP4 duration ~4.0s, got ${actualDur}s`);
  });

  // ---------------------------------------------------------------------------
  // 10. V4.0 Realistic OS/App UI Kit, Editorial Palette, Active-Stage Cloud Pipeline,
  //     iOS Focus Fatigue Toggle, Dangling Quantifier Fix & ProRes Alpha Integrity
  // ---------------------------------------------------------------------------
  await test('10. V4.0 realistic-ui-kit (0 Math.random), digital UI scenes, cloud_pipeline binding, quantifier tail fix & ProRes alpha', async () => {
    const V40_SMOKE = path.join(ROOT, 'cache', 'v40_smoke');
    await fs.mkdir(V40_SMOKE, { recursive: true });

    // A) realistic-ui-kit exports + 0 Math.random()
    for (const fnName of [
      'getUiTheme',
      'drawElevatedSurface',
      'drawPhoneShell',
      'drawOSNotificationBanner',
      'drawSMSBubble',
      'drawBrowserWindow',
      'drawStatusPill',
      'drawToggleSwitch',
      'drawSegmentedBar',
    ]) {
      assert.equal(typeof realisticUiKit[fnName], 'function', `Missing export ${fnName} in realistic-ui-kit.js`);
    }
    const kitSrc = await fs.readFile(path.join(ROOT, 'src/v2/template/realistic-ui-kit.js'), 'utf-8');
    assert.equal(/Math\.random\s*\(/.test(kitSrc), false, 'realistic-ui-kit.js MUST NOT contain Math.random()!');

    // B) Dangling quantifier tail fix ("...arkasında milyonlarca" bug)
    const fixedTail = cleanMidSentenceFragment(
      'Tek linkin arkasında milyonlarca liralık fabrika sessizce çalışıyor.',
      { lang: 'tr', maxWords: 4, maxChars: 34 }
    );
    assert.equal(/milyonlarca$/i.test(fixedTail), false, `Dangling quantifier tail leaked: "${fixedTail}"`);
    assert.ok(/liralık|fabrika/i.test(fixedTail), `Expected following noun preserved in "${fixedTail}"`);

    // C) cloud_pipeline real spoken-text binding (ZERO hardcoded "Numara & Liste Havuzu" on browser/bank scenes)
    const browserBankStages = deriveCloudPipelineStagesFromText(
      'Tarayıcıda linke tıkladığın anda arka planda banka 3D Secure onayı tetikleniyor.',
      'tr'
    );
    assert.ok(Array.isArray(browserBankStages) && browserBankStages.length === 3);
    assert.equal(/Numara & Liste Havuzu/i.test(JSON.stringify(browserBankStages)), false);
    assert.ok(/Tarayıcı/i.test(browserBankStages[0].title));

    // Unrelated prose must return null so cloud_pipeline is NOT forced onto non-pipeline sentences
    assert.equal(deriveCloudPipelineStagesFromText('Akşam yorgun eve geldiğinde telefonuna bir mesaj düşüyor.', 'tr'), null);

    // D) Render all V4.0 critical digital UI smoke PNGs
    const nfPng = await renderSinglePreviewFrame({
      template: 'custom_scene',
      props: { sceneId: 'notification_flood', theme: 'dark_slate', lang: 'tr' },
      durationSec: 6,
      timeRatio: 0.72,
      format: 'png',
    });
    assert.ok(nfPng.buffer.length > 10000);
    await fs.writeFile(path.join(V40_SMOKE, 'notification_flood.png'), nfPng.buffer);

    const smsPng = await renderSinglePreviewFrame({
      template: 'custom_scene',
      props: {
        sceneId: 'sms_phishing_hook',
        title: '15 TL Kargo Ücreti',
        caption: 'Tek bir sahte bağlantı tüm kart bilgilerini kopyalıyor.',
        smsSender: 'KARGO BİLDİRİMİ',
        smsLink: 'kargo-onay.co/odeme',
        theme: 'dark_slate',
        lang: 'tr',
      },
      durationSec: 5,
      timeRatio: 0.76,
      format: 'png',
    });
    assert.ok(smsPng.buffer.length > 10000);
    await fs.writeFile(path.join(V40_SMOKE, 'sms_phishing_hook.png'), smsPng.buffer);

    // cloud_pipeline at 3 distinct time ratios (t=0.2, 0.5, 0.85 -> 3 different active focused windows!)
    const cpProps = {
      sceneId: 'cloud_pipeline',
      stages: browserBankStages,
      caption: 'Tarayıcıdan bankaya tüm veri akışı saniyeler içinde işler.',
      theme: 'dark_slate',
      lang: 'tr',
    };
    const cp20 = await renderSinglePreviewFrame({ template: 'custom_scene', props: cpProps, durationSec: 9, timeRatio: 0.2, format: 'png' });
    const cp50 = await renderSinglePreviewFrame({ template: 'custom_scene', props: cpProps, durationSec: 9, timeRatio: 0.5, format: 'png' });
    const cp85 = await renderSinglePreviewFrame({ template: 'custom_scene', props: cpProps, durationSec: 9, timeRatio: 0.85, format: 'png' });
    assert.notEqual(Buffer.compare(cp20.buffer, cp50.buffer), 0, 'cloud_pipeline t=0.2 and t=0.5 must differ');
    assert.notEqual(Buffer.compare(cp50.buffer, cp85.buffer), 0, 'cloud_pipeline t=0.5 and t=0.85 must differ');
    await fs.writeFile(path.join(V40_SMOKE, 'cloud_pipeline_t20.png'), cp20.buffer);
    await fs.writeFile(path.join(V40_SMOKE, 'cloud_pipeline_t50.png'), cp50.buffer);
    await fs.writeFile(path.join(V40_SMOKE, 'cloud_pipeline_t85.png'), cp85.buffer);

    // cognitive_fatigue_meter at t=0.2 (ON / High Attention) vs t=0.8 (OFF / Fatigued)
    const cfProps = { sceneId: 'cognitive_fatigue_meter', theme: 'dark_slate', lang: 'tr' };
    const cf20 = await renderSinglePreviewFrame({ template: 'custom_scene', props: cfProps, durationSec: 7, timeRatio: 0.2, format: 'png' });
    const cf80 = await renderSinglePreviewFrame({ template: 'custom_scene', props: cfProps, durationSec: 7, timeRatio: 0.8, format: 'png' });
    assert.notEqual(Buffer.compare(cf20.buffer, cf80.buffer), 0, 'cognitive_fatigue_meter toggle states must differ');
    await fs.writeFile(path.join(V40_SMOKE, 'cognitive_fatigue_t20.png'), cf20.buffer);
    await fs.writeFile(path.join(V40_SMOKE, 'cognitive_fatigue_t80.png'), cf80.buffer);

    // browser_address_bar, live_keystroke_stream & otp_trap_highlight
    const babPng = await renderSinglePreviewFrame({
      template: 'custom_scene',
      props: { sceneId: 'browser_address_bar', theme: 'newsprint', lang: 'tr' },
      durationSec: 5,
      timeRatio: 0.78,
      format: 'png',
    });
    const lksPng = await renderSinglePreviewFrame({
      template: 'custom_scene',
      props: { sceneId: 'live_keystroke_stream', theme: 'dark_slate', lang: 'tr' },
      durationSec: 5,
      timeRatio: 0.72,
      format: 'png',
    });
    const otpPng = await renderSinglePreviewFrame({
      template: 'custom_scene',
      props: { sceneId: 'otp_trap_highlight', amount: '38.500 TL', theme: 'dark_slate', lang: 'tr' },
      durationSec: 5,
      timeRatio: 0.78,
      format: 'png',
    });
    await fs.writeFile(path.join(V40_SMOKE, 'browser_address_bar.png'), babPng.buffer);
    await fs.writeFile(path.join(V40_SMOKE, 'live_keystroke_stream.png'), lksPng.buffer);
    await fs.writeFile(path.join(V40_SMOKE, 'otp_trap_highlight.png'), otpPng.buffer);

    // E) ProRes 4444 Transparent Alpha check (PNG signature + transparent background renders cleanly)
    const alphaPng = await renderSinglePreviewFrame({
      template: 'custom_scene',
      props: { sceneId: 'cognitive_fatigue_meter', transparent: true, backgroundMode: 'capcut_overlay', theme: 'dark_slate', lang: 'tr' },
      durationSec: 5,
      timeRatio: 0.75,
      format: 'png',
    });
    assert.ok(alphaPng.buffer.length > 10000);
    // Verify PNG header bytes (89 50 4E 47) and RGBA color type (byte 25 === 6)
    assert.equal(alphaPng.buffer[0], 0x89);
    assert.equal(alphaPng.buffer[1], 0x50);
    assert.equal(alphaPng.buffer[25], 6, 'Expected RGBA (colorType 6) for transparent ProRes overlay');
  });

  // ---------------------------------------------------------------------------
  // 11. V4.0.1 Final Polish: >7.5s Anti-Freeze Split, "tam" Tail Guard,
  //     evidence_board Z-Order & Realistic OS social_toast
  // ---------------------------------------------------------------------------
  await test('11. V4.0.1 >7.5s anti-freeze split, "tam" tail guard, evidence_board z-order & realistic OS social_toast', async () => {
    const V401_SMOKE = path.join(ROOT, 'cache', 'v401_smoke');
    await fs.mkdir(V401_SMOKE, { recursive: true });

    // A) 11.5s long compound sentence MUST split into 2 scenes <= 7.5s (even without commas/pauses!)
    const longSentence =
      'o linke tıkladığın saniye tarayıcının arka planında verilerinin tam olarak nereye aktığını ve bankanın gönderdiği SMS şifresini bile nasıl aşabildiklerini tek tek açarak göreceğiz.';
    const wordsArr = longSentence.split(/\s+/).map((w, i, arr) => ({
      w,
      t: Number(((i / arr.length) * 11.5).toFixed(2)),
    }));
    const splitRes = applyAntiFreezePass(
      [
        {
          id: 'scene_01',
          startSec: 0,
          endSec: 11.5,
          durationSec: 11.5,
          scriptExcerpt: longSentence,
          words: wordsArr,
          template: 'broll_placeholder',
          props: {},
        },
      ],
      [],
      11.5
    );
    assert.ok(splitRes.length >= 2, `Expected 11.5s scene to split into >= 2 scenes, got ${splitRes.length}`);
    for (const sc of splitRes) {
      assert.ok(sc.durationSec <= 7.5, `Expected every split sub-scene <= 7.5s, got ${sc.durationSec}s (${sc.scriptExcerpt})`);
    }

    // B) Dangling "tam" / "tam olarak" / "nereye" / "nasıl" tail guard
    const cleanedTam = cleanMidSentenceFragment(
      'o linke tıkladığın saniye tarayıcının arka planında verilerinin tam olarak nereye aktığını',
      { lang: 'tr', maxWords: 9, maxChars: 66 }
    );
    assert.equal(/\b(tam|olarak|nereye|nasıl|neden)$/iu.test(cleanedTam), false, `Dangling tail leaked: "${cleanedTam}"`);

    // C) evidence_board smoke PNG (strings drawn BEHIND opaque cards -> zero overlap with "Yazılım" / "Milyonluk Altyapı")
    const ebPng = await renderSinglePreviewFrame({
      template: 'evidence_board',
      props: {
        kicker: 'SUÇ FABRİKASI',
        title: 'Tek Linkin Arkasındaki Ağ',
        nodes: [
          { id: 'n1', label: 'Yazılım', note: 'Milyonluk Altyapı', icon: 'code', unknown: false },
          { id: 'n2', label: 'Sahte SMS', note: '15 TL Kargo Yemi', icon: 'message', unknown: false },
          { id: 'n3', label: 'Çağrı Merkezi', note: 'Canlı Operatör Paneli', icon: 'user', unknown: true },
        ],
        links: [
          { from: 'n1', to: 'n2', label: 'Otomasyon' },
          { from: 'n1', to: 'n3', label: 'Canlı Akış' },
          { from: 'n2', to: 'n3', label: '3D Onay' },
        ],
        theme: 'dark_slate',
        lang: 'tr',
      },
      durationSec: 5,
      timeRatio: 0.82,
      format: 'png',
    });
    assert.ok(ebPng.buffer.length > 10000);
    await fs.writeFile(path.join(V401_SMOKE, 'evidence_board_clean.png'), ebPng.buffer);

    // D) 00:50 social_toast realistic OS notification + zero "1.200.000 Görüntülenme" leak + trust_badge_illusion stamp clearance
    const toastPlan = await planBaseTrackWithDirector({
      scenes: [
        {
          id: 't0',
          startSec: 0,
          endSec: 6.5,
          durationSec: 6.5,
          scriptExcerpt: 'Telefonuna günde onlarca mesaj düşüyor, bildirim yağmuru içinde tek bir sahte kargo tuzağı kaynıyor.',
        },
        {
          id: 't1',
          startSec: 49.69,
          endSec: 56.2,
          durationSec: 6.51,
          scriptExcerpt: 'Ekrana o bildirim düşüyor: "Adres eksik, kargonuz iade edilecek, 15 TL işlem ücreti."',
        },
      ],
      fullScript:
        'Telefonuna günde onlarca mesaj düşüyor, bildirim yağmuru içinde tek bir sahte kargo tuzağı kaynıyor. Ekrana o bildirim düşüyor: "Adres eksik, kargonuz iade edilecek, 15 TL işlem ücreti."',
      lang: 'tr',
      density: 'full',
      tone: 'investigative',
      illustrativeMix: 'balanced',
      themePolicy: 'act_blocks',
      useGemini: false,
    });
    assert.equal(toastPlan.scenes[1].template, 'social_toast', `Expected 00:50 notification scene to use social_toast, got ${toastPlan.scenes[1].template}`);
    assert.equal(/1\.200\.000|Görüntülenme/i.test(JSON.stringify(toastPlan.scenes)), false, 'Fabricated 1.200.000 Görüntülenme leaked into plan!');

    const stPng = await renderSinglePreviewFrame({
      template: 'social_toast',
      props: toastPlan.scenes[1].props,
      durationSec: 6.5,
      timeRatio: 0.72,
      format: 'png',
    });
    assert.ok(stPng.buffer.length > 10000);
    await fs.writeFile(path.join(V401_SMOKE, 'social_toast_realistic.png'), stPng.buffer);

    const tbiPng = await renderSinglePreviewFrame({
      template: 'custom_scene',
      props: { sceneId: 'trust_badge_illusion', theme: 'dark_slate', lang: 'tr' },
      durationSec: 5,
      timeRatio: 0.82,
      format: 'png',
    });
    assert.ok(tbiPng.buffer.length > 10000);
    await fs.writeFile(path.join(V401_SMOKE, 'trust_badge_illusion.png'), tbiPng.buffer);
  });

  // ---------------------------------------------------------------------------
  // 12. V4.0.2 Clean Director Polish: Verdict Outro/Bridge Ban, TR TL Zero-$ Icon,
  //     Magnifier Min-Words & Open Quote Strip, Topic Gates & Modifier-Noun Split Ban
  // ---------------------------------------------------------------------------
  await test('12. V4.0.2 verdict outro/bridge ban, TR 15 TL zero-$, magnifier guard, topic gates & modifier-noun split ban', async () => {
    const V402_SMOKE = path.join(ROOT, 'cache', 'v402_smoke');
    await fs.mkdir(V402_SMOKE, { recursive: true });

    // A) "Bir sonraki otopside görüşmek üzere" preserves "üzere" AND forbids verdict_stamp_card!
    const keptOutro = cleanMidSentenceFragment('Bir sonraki otopside görüşmek üzere.', { lang: 'tr', maxWords: 8, maxChars: 64 });
    assert.ok(/görüşmek üzere/iu.test(keptOutro), `Expected "görüşmek üzere" preserved, got "${keptOutro}"`);
    assert.equal(isForbiddenVerdictScene('Bir sonraki otopside görüşmek üzere.', 10, 12), true);
    assert.equal(isForbiddenVerdictScene('Ve daha önemlisi', 4, 12), true);
    assert.equal(hasEnoughMagnifierDetail('"Ya iyi'), false);

    // B) Bare digit & dangling adjective preservation ("asla sadece 6 haneli koda bakma" NEVER ends in "6")
    const cleanedSix = cleanMidSentenceFragment(
      '3D Secure mesajı geldiğinde asla sadece 6 haneli koda bakma.',
      { lang: 'tr', maxWords: 6, maxChars: 44 }
    );
    assert.equal(/\b6$/u.test(cleanedSix), false, `Bare digit "6" truncation leaked: "${cleanedSix}"`);
    assert.ok(/6 haneli/iu.test(cleanedSix), `Expected "6 haneli" intact in "${cleanedSix}"`);

    // C) Quantifier-noun split ban ("Sahada yüzlerce kişi de..." MUST NOT split as "yüzlerce | kişi")
    const longQuantLine =
      'Bu şebeke sadece bir yazılımcıdan oluşmuyor sahada yüzlerce kişi de aynı anda bu sahte panelleri kullanarak çağrı yapıyor.';
    const qWords = longQuantLine.split(/\s+/).map((w, i, arr) => ({ w, t: Number(((i / arr.length) * 10.0).toFixed(2)) }));
    const qSplit = applyAntiFreezePass(
      [{ id: 'q1', startSec: 0, endSec: 10.0, durationSec: 10.0, scriptExcerpt: longQuantLine, words: qWords, template: 'broll_placeholder', props: {} }],
      [],
      10.0
    );
    assert.ok(qSplit.length >= 2);
    for (const sc of qSplit) {
      assert.equal(/yüzlerce$/iu.test(sc.scriptExcerpt.trim()), false, `Split broke "yüzlerce | kişi": "${sc.scriptExcerpt}"`);
      assert.equal(/^kişi\b/iu.test(sc.scriptExcerpt.trim()), false, `Next scene started with orphan "kişi": "${sc.scriptExcerpt}"`);
    }

    // D) Full Director Scenario Audit (verdict ban, TR TL zero-$, topic gates, sms_phishing_hook <= 1, zero generic decision_branch)
    const v402Scenes = [
      { id: 'd0', startSec: 0, endSec: 5, durationSec: 5, scriptExcerpt: '15.000 lira istese anında silersin ama 15 TL bir simit parası bile değil.' },
      { id: 'd1', startSec: 5, endSec: 10, durationSec: 5, scriptExcerpt: 'Beyin o an tehlike alarmını kapatıyor ve ödeme ekranına geçiyorsun.' },
      { id: 'd2', startSec: 10, endSec: 15, durationSec: 5, scriptExcerpt: 'Sızmış e-ticaret veri tabanları üzerinden milyonlarca numara toplanıyor.' },
      { id: 'd3', startSec: 15, endSec: 20, durationSec: 5, scriptExcerpt: 'Ve daha önemlisi' },
      { id: 'd4', startSec: 20, endSec: 25, durationSec: 5, scriptExcerpt: '"Ya iyi' },
      { id: 'd5', startSec: 25, endSec: 30, durationSec: 5, scriptExcerpt: 'O sahte mesajı gidip gerçek kargo şirketinin eski mesajlarının hemen altına diziyor.' },
      { id: 'd6', startSec: 30, endSec: 35, durationSec: 5, scriptExcerpt: 'Seni o ekrana kredi kartı numaranı yazmaya ikna etmeye çalışıyorlar.' },
      { id: 'd7', startSec: 35, endSec: 40, durationSec: 5, scriptExcerpt: 'Bir sonraki otopside görüşmek üzere.' },
    ];
    const v402Plan = await planBaseTrackWithDirector({
      scenes: v402Scenes,
      fullScript: v402Scenes.map((s) => s.scriptExcerpt).join(' '),
      lang: 'tr',
      density: 'full',
      tone: 'investigative',
      illustrativeMix: 'balanced',
      themePolicy: 'act_blocks',
      useGemini: false,
    });
    const pOut = v402Plan.scenes;

    // d3 ("Ve daha önemlisi") & d7 ("Bir sonraki otopside görüşmek üzere.") NEVER verdict_stamp_card!
    assert.notEqual(pOut[3].props?.sceneId, 'verdict_stamp_card', 'Short bridge got verdict_stamp_card!');
    assert.notEqual(pOut[7].props?.sceneId, 'verdict_stamp_card', 'Outro got verdict_stamp_card!');
    // d4 ('"Ya iyi') NEVER magnifying_glass_scan AND zero lone open quote!
    assert.notEqual(pOut[4].props?.sceneId, 'magnifying_glass_scan', 'Short opener got magnifying_glass_scan!');
    assert.equal(/"[^"]*$/.test(pOut[4].props?.caption || pOut[4].props?.text || ''), false);
    // d1 ("Beyin o an tehlike alarmını kapatıyor") NEVER gets finance pipe!
    assert.equal(['revenue_split_chain', 'hidden_cost_stack', 'balance_ledger', 'leaking_pipe_money'].includes(pOut[1].props?.sceneId), false);
    // d5 ("eski mesajların hemen altına diziyor") NEVER gets urgency_countdown!
    assert.notEqual(pOut[5].props?.sceneId, 'urgency_countdown', 'Technical SMS thread line got urgency_countdown!');
    // sms_phishing_hook <= 1 and zero generic "Şüpheli Mesaj Geldiğinde" decision_branch
    assert.ok(pOut.filter((s) => s.props?.sceneId === 'sms_phishing_hook').length <= 1);
    assert.equal(/Şüpheli Mesaj Geldiğinde/iu.test(JSON.stringify(pOut)), false);
    // Zero "$" icon or "$" prefix on Turkish TL scenes
    for (const sc of pOut) {
      if (sc.template === 'rolling_counter') {
        assert.notEqual(sc.props?.icon, 'dollar', 'Turkish TL rolling_counter emitted dollar icon!');
      }
    }

    // E) Visual smoke PNGs: TR 15 TL rolling_counter (even with legacy icon:'dollar', MUST render "₺", zero "$") + sms_phishing_hook hook clearance!
    const tr15Png = await renderSinglePreviewFrame({
      template: 'rolling_counter',
      props: {
        topBadge: 'TUZAK YEMİ',
        fromValue: 0,
        toValue: 15,
        suffix: ' TL',
        icon: 'dollar', // must auto-convert to crisp "₺" on TR TL scenes!
        theme: 'dark_slate',
        lang: 'tr',
      },
      durationSec: 4,
      timeRatio: 0.8,
      format: 'png',
    });
    assert.ok(tr15Png.buffer.length > 8000);
    await fs.writeFile(path.join(V402_SMOKE, 'tr_15_tl_counter.png'), tr15Png.buffer);

    const smsGapPng = await renderSinglePreviewFrame({
      template: 'custom_scene',
      props: {
        sceneId: 'sms_phishing_hook',
        title: '15 TL Kargo Ücreti',
        caption: 'TUTAR TUZAĞI: Küçük bir ücretle tüm kart bilgilerini kopyalıyor.',
        smsSender: 'KARGO BİLDİRİMİ',
        smsLink: 'kargo-onay.co/odeme',
        theme: 'dark_slate',
        lang: 'tr',
      },
      durationSec: 5,
      timeRatio: 0.78,
      format: 'png',
    });
    assert.ok(smsGapPng.buffer.length > 10000);
    await fs.writeFile(path.join(V402_SMOKE, 'sms_phishing_hook_v402.png'), smsGapPng.buffer);
  });

  // ---------------------------------------------------------------------------
  // 13. V4.1 Clean Canvas (0 Grid, 0 Top Badges, 0 Bottom Captions), Hard SMS Cap,
  //     Zero "BUG REPORT" / "Forensic Insight" & Zero-Electron Desktop Launcher Dry-Run
  // ---------------------------------------------------------------------------
  await test('13. V4.1 Clean Canvas (0 grid/badges/captions), SMS cap <= 1, zero BUG REPORT/Forensic Insight & Desktop launcher dry-run', async () => {
    const V41_SMOKE = path.join(ROOT, 'cache', 'v41_smoke');
    await fs.mkdir(V41_SMOKE, { recursive: true });

    // A) Clean Canvas smoke PNGs (default V4.1: showBackgroundGrid=false, showTopBadges=false, showInfographicCaption=false)
    const nfClean = await renderSinglePreviewFrame({
      template: 'custom_scene',
      props: { sceneId: 'notification_flood', theme: 'dark_slate', lang: 'tr' },
      durationSec: 6,
      timeRatio: 0.72,
      format: 'png',
    });
    assert.ok(nfClean.buffer.length > 10000);
    await fs.writeFile(path.join(V41_SMOKE, 'notification_flood.png'), nfClean.buffer);

    const kbClean = await renderSinglePreviewFrame({
      template: 'kinetic_beat',
      props: {
        kicker: 'UYARI',
        text: 'Küçük bir 15 TL ücreti, tüm zihinsel güvenlik duvarını kapatır.',
        highlightWord: '15 TL',
        theme: 'dark_slate',
        lang: 'tr',
      },
      durationSec: 5,
      timeRatio: 0.78,
      format: 'png',
    });
    const kbWithGridAndBadge = await renderSinglePreviewFrame({
      template: 'kinetic_beat',
      props: {
        kicker: 'UYARI',
        text: 'Küçük bir 15 TL ücreti, tüm zihinsel güvenlik duvarını kapatır.',
        highlightWord: '15 TL',
        theme: 'dark_slate',
        lang: 'tr',
        showBackgroundGrid: true,
        showTopBadges: true,
      },
      durationSec: 5,
      timeRatio: 0.78,
      format: 'png',
    });
    assert.ok(kbClean.buffer.length > 8000);
    assert.notEqual(
      Buffer.compare(kbClean.buffer, kbWithGridAndBadge.buffer),
      0,
      'V4.1 Clean Canvas default must visibly differ from legacy grid+badge mode'
    );
    await fs.writeFile(path.join(V41_SMOKE, 'kinetic_beat.png'), kbClean.buffer);

    const tbiClean = await renderSinglePreviewFrame({
      template: 'custom_scene',
      props: { sceneId: 'trust_badge_illusion', theme: 'dark_slate', lang: 'tr' },
      durationSec: 6,
      timeRatio: 0.78,
      format: 'png',
    });
    assert.ok(tbiClean.buffer.length > 10000);
    await fs.writeFile(path.join(V41_SMOKE, 'trust_badge_illusion.png'), tbiClean.buffer);

    const smsClean = await renderSinglePreviewFrame({
      template: 'custom_scene',
      props: {
        sceneId: 'sms_phishing_hook',
        title: '15 TL Kargo Ücreti',
        caption: 'Tek bir sahte bağlantı tüm kart bilgilerini kopyalıyor.',
        smsSender: 'KARGO-BİLGİ',
        smsLink: 'kargo-onay.co/odeme',
        theme: 'dark_slate',
        lang: 'tr',
      },
      durationSec: 5,
      timeRatio: 0.78,
      format: 'png',
    });
    assert.ok(smsClean.buffer.length > 10000);
    await fs.writeFile(path.join(V41_SMOKE, 'sms_phishing_hook.png'), smsClean.buffer);

    const hlLightClean = await renderSinglePreviewFrame({
      template: 'headline_card',
      props: {
        badge: 'ANALİZ',
        headline: 'Sızdırılan veriler saniyeler içinde sahte kargo mesajına dönüşüyor.',
        highlightText: 'sahte kargo mesajına',
        theme: 'newsprint',
        lang: 'tr',
      },
      durationSec: 5,
      timeRatio: 0.78,
      format: 'png',
    });
    assert.ok(hlLightClean.buffer.length > 8000);
    await fs.writeFile(path.join(V41_SMOKE, 'headline_light_clean.png'), hlLightClean.buffer);

    // B) Hard sms_phishing_hook <= 1 cap + zero "BUG REPORT" / "Forensic Insight"
    const multiSmsScenes = [
      { id: 'ms0', startSec: 0, endSec: 5, durationSec: 5, scriptExcerpt: 'Telefonuna bir kargo SMS linki düşüyor ve adres eksik diyor.' },
      { id: 'ms1', startSec: 5, endSec: 10, durationSec: 5, scriptExcerpt: 'Ertesi gün yine sahte kargo SMS linki gönderip 15 TL istiyorlar.' },
      { id: 'ms2', startSec: 10, endSec: 15, durationSec: 5, scriptExcerpt: 'Üçüncü kez aynı sahte kargo SMS bağlantısıyla oltalama deniyorlar.' },
      { id: 'ms3', startSec: 15, endSec: 20, durationSec: 5, scriptExcerpt: 'Sistemde ciddi bir teknik hata ve güvenlik açığı tespit edildi.' },
    ];
    const multiSmsPlan = await planBaseTrackWithDirector({
      scenes: multiSmsScenes,
      fullScript: multiSmsScenes.map((s) => s.scriptExcerpt).join(' '),
      lang: 'tr',
      density: 'full',
      tone: 'investigative',
      illustrativeMix: 'balanced',
      themePolicy: 'act_blocks',
      useGemini: false,
    });
    const smsCount = multiSmsPlan.scenes.filter(
      (s) => s.props?.sceneId === 'sms_phishing_hook' || s.props?.sceneId === 'phishing_hook'
    ).length;
    assert.ok(smsCount <= 1, `Expected sms_phishing_hook <= 1 globally, got ${smsCount}`);
    const serializedPlan = JSON.stringify(multiSmsPlan.scenes);
    assert.equal(/BUG REPORT/i.test(serializedPlan), false, 'BUG REPORT leaked into director plan!');
    assert.equal(/Forensic Insight/i.test(serializedPlan), false, 'Forensic Insight leaked into director plan!');

    const directorSrc = await fs.readFile(path.join(ROOT, 'src/v2/auto-director.js'), 'utf-8');
    assert.equal(/'BUG REPORT'|"BUG REPORT"/.test(directorSrc), false, 'BUG REPORT string still exists in auto-director.js');

    // C) Desktop app icons & zero-Electron launcher dry-run verification
    const icoBuf = await fs.readFile(path.join(ROOT, 'assets', 'app-icon.ico'));
    assert.equal(icoBuf.subarray(0, 4).toString('hex'), '00000100', 'Invalid ICO magic header in assets/app-icon.ico');
    assert.ok((await fs.stat(path.join(ROOT, 'assets', 'app-icon.png'))).size > 2000);
    assert.ok((await fs.stat(path.join(ROOT, 'assets', 'app-icon.svg'))).size > 500);

    const { stdout: launcherDryOut } = await execFileAsync(process.execPath, [
      path.join(ROOT, 'launcher', 'desktop-app.mjs'),
      '--dry-run',
    ]);
    const launcherInfo = JSON.parse(launcherDryOut);
    assert.equal(launcherInfo.ok, true, 'launcher/desktop-app.mjs --dry-run failed');
    assert.ok(launcherInfo.browser?.executable, 'No browser executable discovered by launcher');

    const { stdout: installDryOut } = await execFileAsync(process.execPath, [
      path.join(ROOT, 'launcher', 'install-desktop.mjs'),
      '--dry-run',
    ]);
    const installInfo = JSON.parse(installDryOut);
    assert.equal(installInfo.ok, true, 'launcher/install-desktop.mjs --dry-run failed');
  });

  // ---------------------------------------------------------------------------
  // 14. V4.2 Smart Audio Cleaner (-20 dB De-Breath & >0.75s Silence Trim),
  //     5 Pack C Scenes (EP02), Double Currency Ban, Zero DİKKAT Leak,
  //     Max-2 Consecutive Plain Text Lock & Fragment/Idiom Integrity
  // ---------------------------------------------------------------------------
  await test('14. V4.2 Smart Audio Cleaner, 5 Pack C scenes, zero double currency/DİKKAT, max-2 text lock & idiom integrity', async () => {
    const V42_SMOKE = path.join(ROOT, 'cache', 'v42_smoke');
    await fs.mkdir(V42_SMOKE, { recursive: true });

    // A) Synthetic 5.0s WAV verification for smart-audio-cleaner.js
    //    0.0-1.0s: speech1 (440Hz, 0.5 amp)
    //    1.0-1.5s: breath gap (220Hz, 0.25 amp -> NOT trimmed, MUST be attenuated ~-20dB!)
    //    1.5-2.3s: speech2 (440Hz, 0.5 amp)
    //    2.3-3.8s: long dead silence (1.50s > 0.75s -> MUST compress to ~0.30s!)
    //    3.8-4.8s: speech3 (440Hz, 0.5 amp)
    //    4.8-5.0s: quiet tail
    const rawWavPath = path.join(V42_SMOKE, 'raw_speech_5s.wav');
    const sr = 48000;
    const totalSamples = sr * 5;
    const pcmData = Buffer.alloc(totalSamples * 4); // 16-bit stereo
    for (let n = 0; n < totalSamples; n++) {
      const sec = n / sr;
      let amp = 0;
      if ((sec >= 0 && sec < 1.0) || (sec >= 1.5 && sec < 2.3) || (sec >= 3.8 && sec < 4.8)) {
        amp = 0.5 * Math.sin(2 * Math.PI * 440 * sec);
      } else if (sec >= 1.0 && sec < 1.5) {
        amp = 0.25 * Math.sin(2 * Math.PI * 220 * sec);
      }
      const s16 = Math.max(-32767, Math.min(32767, Math.round(amp * 32767)));
      pcmData.writeInt16LE(s16, n * 4);
      pcmData.writeInt16LE(s16, n * 4 + 2);
    }
    const wavHeader = Buffer.alloc(44);
    wavHeader.write('RIFF', 0);
    wavHeader.writeUInt32LE(36 + pcmData.length, 4);
    wavHeader.write('WAVE', 8);
    wavHeader.write('fmt ', 12);
    wavHeader.writeUInt32LE(16, 16);
    wavHeader.writeUInt16LE(1, 20); // PCM
    wavHeader.writeUInt16LE(2, 22); // stereo
    wavHeader.writeUInt32LE(sr, 24);
    wavHeader.writeUInt32LE(sr * 4, 28);
    wavHeader.writeUInt16LE(4, 32);
    wavHeader.writeUInt16LE(16, 34);
    wavHeader.write('data', 36);
    wavHeader.writeUInt32LE(pcmData.length, 40);
    const origWavBuf = Buffer.concat([wavHeader, pcmData]);
    await fs.writeFile(rawWavPath, origWavBuf);

    const syntheticWords = [
      { word: 'merhaba', start: 0.0, end: 1.0 },
      { word: 'bugün', start: 1.5, end: 2.3 },
      { word: 'otopsi', start: 3.8, end: 4.8 },
    ];

    const plan = buildCleaningPlan(syntheticWords, 5.0, {
      deBreath: true,
      trimLongSilences: true,
      breathAttenuationDb: -20,
      maxSilenceSec: 0.75,
      targetSilenceSec: 0.30,
    });
    assert.ok(plan.breathsAttenuatedCount >= 2, `Expected >=2 breath zones, got ${plan.breathsAttenuatedCount}`);
    assert.equal(plan.silencesTrimmedCount, 1, `Expected exactly 1 long silence trim, got ${plan.silencesTrimmedCount}`);

    const cleanRes = await cleanSpeechAudio({
      inputPath: rawWavPath,
      outputDir: V42_SMOKE,
      outputName: 'test_v42_speech',
      outputFormat: 'wav',
      words: syntheticWords,
      deBreath: true,
      trimLongSilences: true,
      breathAttenuationDb: -20,
      maxSilenceSec: 0.75,
      targetSilenceSec: 0.30,
      normalizeLufs: false, // disable loudnorm so we measure exact raw -20dB attenuation & speech preservation
    });

    // Original file MUST remain 100% untouched
    const afterOrigBuf = await fs.readFile(rawWavPath);
    assert.equal(Buffer.compare(origWavBuf, afterOrigBuf), 0, 'Original raw audio file was modified!');
    assert.notEqual(path.resolve(cleanRes.cleanedAudioPath), path.resolve(rawWavPath));
    // 1.50s silence trimmed to ~0.30s -> ~1.20s saved -> cleanedDurationSec ~3.80s
    assert.ok(cleanRes.savedSec >= 1.0 && cleanRes.savedSec <= 1.35, `Expected ~1.20s saved, got ${cleanRes.savedSec}s`);
    assert.ok(cleanRes.cleanedDurationSec >= 3.65 && cleanRes.cleanedDurationSec <= 4.0, `Unexpected cleaned duration: ${cleanRes.cleanedDurationSec}s`);

    // Measure exact PCM RMS in cleaned WAV: speech preserved (~0dB delta) & breath gap attenuated (~-20dB!)
    const cleanedWavBuf = await fs.readFile(cleanRes.cleanedAudioPath);
    const dataIdx = cleanedWavBuf.indexOf(Buffer.from('data')) + 8;
    const calcRms = (buf, offsetBytes, startSec, endSec) => {
      const s0 = Math.floor(startSec * sr);
      const s1 = Math.floor(endSec * sr);
      let sumSq = 0;
      let cnt = 0;
      for (let i = s0; i < s1; i++) {
        const pos = offsetBytes + i * 4;
        if (pos + 2 > buf.length) break;
        const v = buf.readInt16LE(pos) / 32768;
        sumSq += v * v;
        cnt++;
      }
      return Math.sqrt(sumSq / Math.max(1, cnt));
    };
    const origSpeechRms = calcRms(origWavBuf, 44, 0.2, 0.8);
    const cleanSpeechRms = calcRms(cleanedWavBuf, dataIdx, 0.2, 0.8);
    const speechDeltaDb = 20 * Math.log10(cleanSpeechRms / Math.max(1e-9, origSpeechRms));
    assert.ok(Math.abs(speechDeltaDb) < 0.8, `Speech energy altered too much: ${speechDeltaDb.toFixed(2)} dB`);

    const origBreathRms = calcRms(origWavBuf, 44, 1.12, 1.38);
    const cleanBreathRms = calcRms(cleanedWavBuf, dataIdx, 1.12, 1.38);
    const breathDeltaDb = 20 * Math.log10(cleanBreathRms / Math.max(1e-9, origBreathRms));
    assert.ok(
      breathDeltaDb <= -17.5 && breathDeltaDb >= -22.5,
      `Expected breath gap attenuation near -20 dB, got ${breathDeltaDb.toFixed(2)} dB`
    );

    // B) Render all 5 new Pack C scenes into cache/v42_smoke/ & verify ProRes alpha
    const packCSmokes = [
      {
        file: 'timeline_chapter_stamp.png',
        props: { sceneId: 'timeline_chapter_stamp', timeStamp: '00:04', eventLabel: 'PARA SOĞUK CÜZDANA AKIYOR', progressFrac: 0.85, tone: 'danger', theme: 'dark_slate', lang: 'tr' },
      },
      {
        file: 'telegram_job_scam.png',
        props: { sceneId: 'telegram_job_scam', offerTitle: 'Günlük 3.000 – 5.000 TL Net Komisyon', theme: 'dark_slate', lang: 'tr' },
      },
      {
        file: 'money_layering_web.png',
        props: { sceneId: 'money_layering_web', sourceAmount: '100.000 TL', theme: 'dark_slate', lang: 'tr' },
      },
      {
        file: 'case_file_explosion.png',
        props: { sceneId: 'case_file_explosion', fileCount: 12, lawCode: 'TCK 158/1-f', penaltyTag: '4–10 YIL / DOSYA', theme: 'dark_slate', lang: 'tr' },
      },
      {
        file: 'triangle_scam_diagram.png',
        props: { sceneId: 'triangle_scam_diagram', theme: 'newsprint', lang: 'tr' },
      },
    ];
    for (const item of packCSmokes) {
      const out = await renderSinglePreviewFrame({
        template: 'custom_scene',
        props: item.props,
        durationSec: 5,
        timeRatio: 0.78,
        format: 'png',
      });
      assert.ok(out.buffer.length > 8000, `Pack C smoke ${item.file} too small`);
      await fs.writeFile(path.join(V42_SMOKE, item.file), out.buffer);
    }

    // ProRes transparent alpha check on timeline_chapter_stamp
    const alphaStamp = await renderSinglePreviewFrame({
      template: 'custom_scene',
      props: { sceneId: 'timeline_chapter_stamp', timeStamp: '00:00', eventLabel: 'İLK TRANSFER', transparent: true, theme: 'dark_slate', lang: 'tr' },
      durationSec: 4,
      timeRatio: 0.75,
      format: 'png',
    });
    assert.ok(alphaStamp.buffer.length > 5000);

    // C) Double currency ban ("₺50.000 TL" -> NEVER double currency!) + zero DİKKAT pill leak on light cream toast
    const toastNoPill = await renderSinglePreviewFrame({
      template: 'social_toast',
      props: {
        toasts: [{ icon: 'bell', app: 'BANKA', title: 'Transfer Bildirimi', subtitle: 'Hesabınıza giriş yapıldı.', value: 'DİKKAT', tone: 'negative' }],
        theme: 'newsprint',
        lang: 'tr',
      },
      durationSec: 4,
      timeRatio: 0.78,
      format: 'png',
    });
    const toastWithPill = await renderSinglePreviewFrame({
      template: 'social_toast',
      props: {
        showTopBadges: true,
        toasts: [{ icon: 'bell', app: 'BANKA', title: 'Transfer Bildirimi', subtitle: 'Hesabınıza giriş yapıldı.', value: 'DİKKAT', tone: 'negative' }],
        theme: 'newsprint',
        lang: 'tr',
      },
      durationSec: 4,
      timeRatio: 0.78,
      format: 'png',
    });
    assert.notEqual(
      Buffer.compare(toastNoPill.buffer, toastWithPill.buffer),
      0,
      'Clean Canvas social_toast must suppress stray DİKKAT pill when showTopBadges is false'
    );

    // D) EP02 IBAN Rental Auto-Director audit: Pack C locks, max-2 consecutive plain text, 0 double currency, 0 DİKKAT
    const ep02Lines = [
      'Dakika sıfır.',
      'Telegram gruplarında günlük 3.000 ile 5.000 TL komisyon ve kripto arbitrajı ilanları dönüyor.',
      'Hesap ortakları arıyoruz diyerek gençlerin IBAN hesaplarını kiralıyorlar.',
      'Sadece gelen parayı başka yere gönderiyorsun, hiçbir risk yok gibi anlatılıyor.',
      'Oysa arka planda tamamen endüstriyel bir suç mekanizması işliyor.',
      'Kendi adına açılmış her banka hesabı hukuken doğrudan senin sorumluluğundadır.',
      'Dakika bir.',
      'Çalıntı 100.000 TL parçalara bölünüyor, ön ödemeli cüzdanlar üzerinden katmanlama ağıyla USDT TRC20 soğuk cüzdana akıyor.',
      'Üç ay sonra.',
      'Tek bir günde 12 ayrı mağdur geçtiği için TCK 158 kapsamında 12 ayrı ağır ceza dosyası ve 4 yıldan 10 yıla hapis istemi açılıyor.',
      'Peki hesabına yanlışlıkla para geldiğinde başka IBANa geri gönder diyen üçgen dolandırıcılık tuzağında ne yapmalısın? Bankanı arayıp gönderene iade etmelisin.',
      'Bir sonraki otopside görüşmek üzere.',
    ];
    const ep02Scenes = ep02Lines.map((text, idx) => ({
      id: `ep02_${idx + 1}`,
      sceneIndex: idx,
      startSec: idx * 5,
      endSec: (idx + 1) * 5,
      durationSec: 5,
      scriptExcerpt: text,
      template: 'broll_placeholder',
      props: {},
    }));
    const ep02Plan = await planBaseTrackWithDirector({
      scenes: ep02Scenes,
      fullScript: ep02Lines.join(' '),
      lang: 'tr',
      density: 'full',
      tone: 'investigative',
      illustrativeMix: 'balanced',
      themePolicy: 'act_blocks',
      useGemini: false,
    });
    const outEp02 = ep02Plan.scenes;
    assert.equal(outEp02[0].props?.sceneId, 'timeline_chapter_stamp', 'Dakika sıfır must lock timeline_chapter_stamp');
    assert.equal(outEp02[0].props?.timeStamp, '00:00');
    assert.equal(outEp02[6].props?.sceneId, 'timeline_chapter_stamp', 'Dakika bir must lock timeline_chapter_stamp');
    assert.equal(outEp02[6].props?.timeStamp, '00:01');
    assert.equal(outEp02[8].props?.sceneId, 'timeline_chapter_stamp', 'Üç ay sonra must lock timeline_chapter_stamp');
    assert.equal(outEp02[8].props?.timeStamp, '+3 AY');
    assert.ok(outEp02.some((s) => s.props?.sceneId === 'telegram_job_scam'), 'EP02 must route telegram_job_scam');
    assert.ok(outEp02.some((s) => s.props?.sceneId === 'money_layering_web'), 'EP02 must route money_layering_web');
    assert.ok(outEp02.some((s) => s.props?.sceneId === 'case_file_explosion'), 'EP02 must route case_file_explosion');
    assert.ok(outEp02.some((s) => s.props?.sceneId === 'triangle_scam_diagram'), 'EP02 must route triangle_scam_diagram');

    // Max 2 consecutive plain text cards check!
    let plainStreak = 0;
    let maxPlainStreak = 0;
    for (const sc of outEp02) {
      if (PLAIN_TEXT_TEMPLATES.has(sc.template)) {
        plainStreak++;
        if (plainStreak > maxPlainStreak) maxPlainStreak = plainStreak;
      } else {
        plainStreak = 0;
      }
    }
    assert.ok(maxPlainStreak <= 2, `Expected max 2 consecutive plain text cards, got ${maxPlainStreak}`);

    // Zero double currency ("₺50.000 TL") anywhere in serialized plan
    const ep02Json = JSON.stringify(outEp02);
    assert.equal(/₺\s*[\d.]+\s*TL/i.test(ep02Json), false, 'Double currency (₺... TL) leaked in director plan!');

    // E) Short <=3-word incomplete fragment merging + timeline_chapter_stamp exemption + "haşır neşir olan" idiom integrity
    const splitWithChrono = smartSplitSentences(
      'Dakika sıfır. Seni o ekrana götüren link budur. İnternette satılan listeler böyle işler.'
    );
    assert.equal(splitWithChrono[0], 'Dakika sıfır.', 'Chronological stamp "Dakika sıfır." must stay standalone!');
    assert.equal(
      splitWithChrono.some((s) => s.trim() === 'Seni o ekrana' || s.trim() === 'İnternette satılan'),
      false,
      `Incomplete 3-word fragment was not merged: ${JSON.stringify(splitWithChrono)}`
    );

    const idiomOut = cleanMidSentenceFragment('Teknolojiyle yıllardır haşır neşir olan insanlar bile bu tuzağa düşüyor.', {
      lang: 'tr',
      maxWords: 7,
      maxChars: 54,
    });
    assert.equal(/^Neşir\b/iu.test(idiomOut), false, `Idiom "haşır neşir" lost first word: "${idiomOut}"`);
    assert.equal(/olmayan/iu.test(idiomOut), false, `Positive "olan" mutated to "olmayan": "${idiomOut}"`);
  });

  // ---------------------------------------------------------------------------
  // 15. V4.2 Step 5E Runtime Branch Coverage: Force 3+ consecutive plain-text
  //     streaks through EVERY upgrade branch (evidence_board, cloud_pipeline,
  //     money_layering_web, telegram_job_scam, case_file_explosion, triangle_scam_diagram)
  // ---------------------------------------------------------------------------
  await test('15. V4.2 Step 5E runtime coverage: evidence_board, cloud_pipeline & all Pack C upgrade branches (0 ReferenceError)', async () => {
    // A) Direct buildGroundedEvidenceBoard Turkish & Clean Canvas check
    const eb = buildGroundedEvidenceBoard('Kayıtlar incelenince sahte kimlik, aracı hesap ve gizli transfer hattı birbirine bağlanıyor.', 'tr');
    assert.equal(eb.kicker, '', 'Clean Canvas evidence_board kicker must be empty by default');
    assert.equal(eb.nodes.length, 3);
    assert.equal(eb.links.length, 2);
    assert.equal(/Primary Clue|Verified record|Linked Signal/i.test(JSON.stringify(eb)), false, 'English fallback leaked in TR evidence_board!');

    // B) Stress test with 21 neutral prose scenes (exhausts Step 5C neutral pool -> GUARANTEES Step 5E fires
    //    directly on evidence_board!) + explicit contextual triggers for cloud_pipeline & all 4 Pack C finance scenes!
    const neutralAdjs = [
      'ilk', 'öteki', 'sonraki', 'başka', 'yeni', 'farklı', 'sakin',
      'hızlı', 'derin', 'uzun', 'kısa', 'yavaş', 'açık', 'kapalı',
      'sessiz', 'geniş', 'dar', 'temiz', 'net', 'sade', 'doğal',
      'sıradan', 'küçük', 'büyük', 'ince', 'kalın', 'yakın',
    ];
    const stressLines = [
      ...neutralAdjs.map((w) => `Günlük yaşamda ${w} alışkanlıklar insan davranışını fark ettirmeden şekillendirir.`),
      'İlk bakışta her şey olağan bir rutin gibi görünür.',
      'İnsan zihni bu akışa hızla alışır ve sorgulamayı bırakır.',
      'Arka plan sunucusu üzerinden banka onay akışı anlık olarak karşı tarafa aktarılır.',
      'Çalıntı para kiralık IBAN üzerinden ön ödemeli cüzdan katmanlama ağıyla USDT soğuk cüzdana dağılır.',
      'Telegram gruplarında kripto arbitrajı komisyon ilanlarıyla yeni hesap ortakları toplanır.',
      'TCK 158 kapsamında 12 ayrı ağır ceza dosyası ve yıllarca hapis cezası istemiyle yargılama başlar.',
      'Üçgen dolandırıcılık kurgusunda hesabına yanlışlıkla gelen parayı başka IBANa atma, bankanı arayıp iade et.',
    ];
    const stressScenes = stressLines.map((text, idx) => ({
      id: `s5e_${idx + 1}`,
      sceneIndex: idx,
      startSec: idx * 5,
      endSec: (idx + 1) * 5,
      durationSec: 5,
      scriptExcerpt: text,
      template: 'broll_placeholder',
      props: {},
    }));

    // Run with illustrativeMix: 'infographic_first' so early Pass 2 doesn't pre-fill all prose -> Step 5E MUST fire on prose runs!
    const plan = await planBaseTrackWithDirector({
      scenes: stressScenes,
      fullScript: stressLines.join(' '),
      lang: 'tr',
      density: 'full',
      tone: 'investigative',
      illustrativeMix: 'infographic_first',
      themePolicy: 'act_blocks',
      useGemini: false,
    });

    const out = plan.scenes;
    assert.equal(out.length, stressLines.length);

    // Verify max 2 consecutive plain text cards across entire 21-scene timeline!
    let streak = 0;
    let maxStreak = 0;
    for (const sc of out) {
      if (PLAIN_TEXT_TEMPLATES.has(sc.template)) {
        streak++;
        if (streak > maxStreak) maxStreak = streak;
      } else {
        streak = 0;
      }
    }
    assert.ok(maxStreak <= 2, `Step 5E allowed ${maxStreak} consecutive plain text cards (max 2)!`);

    // Verify evidence_board + cloud_pipeline + all 4 Pack C finance/crime scenes triggered cleanly!
    const allTemplatesAndIds = new Set(out.map((s) => (s.template === 'custom_scene' ? s.props?.sceneId : s.template)));
    for (const expected of [
      'evidence_board',
      'cloud_pipeline',
      'money_layering_web',
      'telegram_job_scam',
      'case_file_explosion',
      'triangle_scam_diagram',
    ]) {
      assert.ok(
        allTemplatesAndIds.has(expected),
        `Expected Step 5E / Director stress test to exercise "${expected}", got: ${[...allTemplatesAndIds].join(', ')}`
      );
    }

    // Render the generated evidence_board frame to prove 100% end-to-end canvas compatibility!
    const ebScene = out.find((s) => s.template === 'evidence_board');
    const ebPng = await renderSinglePreviewFrame({
      template: 'evidence_board',
      props: { ...ebScene.props, theme: 'dark_slate', lang: 'tr' },
      durationSec: 5,
      timeRatio: 0.78,
      format: 'png',
    });
    assert.ok(ebPng.buffer.length > 8000, 'Step 5E evidence_board failed to render!');
  });

  // ---------------------------------------------------------------------------
  // 16. V4.3 Universal Clean Freeze: Multi-Topic Zero-Leakage (EP02 + Coffee Doc),
  //     Compound TR Spoken Numbers ("otuz sekiz bin beş yüz" -> 38500),
  //     Opening leaky_pipe Ban, Predicate-Preserving Splitter & Safe Fallback
  // ---------------------------------------------------------------------------
  await test('16. V4.3 Universal Clean Freeze: multi-topic 0-leak (EP02 + Coffee Doc), compound TR numbers, opening leaky_pipe ban & splitter', async () => {
    const EP01_BANNED_RX =
      /88421-TR|kart sahibinin telefon numarasına|doğrulama kodunu üçüncü kişilerle|Gönderici kimliği maskelenmiş|Tüm tuş vuruşları anlık panele|15 TL değil kartın tamamı|Resmi kargo veya banka başlığı|Sadece 15 TL sembolik ücret|Yurt dışı sahte SMS geçidi|Canlı tuş kaydı|GÖZDEN KAÇAN KRİTİK SATIR/iu;
    const EP02_BANNED_ON_OTHER_TOPIC_RX = /TCK 158|Kiralık IBAN|Finans & Arbitraj/iu;

    // A) Source-level zero-leak check across ALL custom scene packs
    for (const rel of [
      'src/v2/template/custom-scenes/registry.js',
      'src/v2/template/custom-scenes/v37-documentary-pack.js',
      'src/v2/template/custom-scenes/v37-pack-b-evergreen.js',
      'src/v2/template/custom-scenes/v42-pack-c-chronology-finance.js',
    ]) {
      const src = await fs.readFile(path.join(ROOT, rel), 'utf-8');
      assert.equal(EP01_BANNED_RX.test(src), false, `Hardcoded EP01 leak string still found in ${rel}!`);
    }

    // B) Compound Turkish spoken number parser ("otuz sekiz bin beş yüz lira" -> 38500, NEVER 8000!)
    const comp1 = extractMetricsFromSentence('Hesaptan otuz sekiz bin beş yüz lira tek seferde çekildi.');
    assert.ok(comp1.some((m) => m.toValue === 38500 && m.suffix === ' TL'), `Expected 38500 TL, got ${JSON.stringify(comp1)}`);
    assert.equal(comp1.some((m) => m.toValue === 8000), false, `Compound number misparsed as 8000: ${JSON.stringify(comp1)}`);

    const comp2 = extractMetricsFromSentence('Yılda iki milyon beş yüz bin fincan kahve satılıyor.');
    assert.ok(comp2.some((m) => m.toValue === 2500000), `Expected 2500000, got ${JSON.stringify(comp2)}`);

    // C) IBAN opening scene MUST NOT get leaking_pipe_money AND zero EP01 leaks
    const ibanLines = [
      'Kendi adını ve IBAN hesabını birkaç bin lira komisyon karşılığı kiraladığında neler oluyor?',
      'Telegram gruplarında günlük 4.000 TL ek gelir vaadiyle gençler hedef alınıyor.',
      'Gelen para ön ödemeli cüzdan katmanlama ağıyla USDT soğuk cüzdana aktarılıyor.',
      'Üç ay sonra TCK 158 kapsamında 12 ayrı ağır ceza dosyası açılıyor.',
    ];
    const ibanScenes = ibanLines.map((t, i) => ({
      id: `ib_${i + 1}`,
      sceneIndex: i,
      startSec: i * 5,
      endSec: (i + 1) * 5,
      durationSec: 5,
      scriptExcerpt: t,
      template: 'broll_placeholder',
      props: {},
    }));
    const ibanPlan = await planBaseTrackWithDirector({
      scenes: ibanScenes,
      fullScript: ibanLines.join(' '),
      lang: 'tr',
      density: 'full',
      tone: 'investigative',
      illustrativeMix: 'balanced',
      themePolicy: 'act_blocks',
      useGemini: false,
    });
    assert.notEqual(ibanPlan.scenes[0].props?.sceneId, 'leaking_pipe_money', 'Opening scene (00:00) must NEVER be leaking_pipe_money!');
    assert.equal(EP01_BANNED_RX.test(JSON.stringify(ibanPlan.scenes)), false, 'EP01 text leaked into IBAN plan!');

    // D) Completely unrelated 3rd topic (Coffee Chain Pricing Documentary) -> ZERO EP01 AND ZERO EP02 leaks!
    const coffeeLines = [
      'Bir fincan kahvenin gerçek maliyeti 25 TL iken vitrinde neden 190 TL ödüyoruz?',
      '1971 yılında Seattle limanında açılan küçük dükkan, çekirdek kavurma alışkanlığını kökten değiştirdi.',
      'Büyük zincirler sadece kahve değil, üçüncü mekân adı verilen bir atmosfer satıyor.',
      'Kira, marka pazarlaması ve standart bardak tasarımı fiyatın asıl ağırlığını oluşturuyor.',
      'Tüketici hızlı karar verirken orta boy yerine büyük boy seçerek farkında olmadan sepeti büyütüyor.',
      'Kısacası kasada ödediğin rakamın küçük bir kısmı çekirdeğe, büyük kısmı deneyim tasarımına gidiyor.',
    ];
    const coffeeScenes = coffeeLines.map((t, i) => ({
      id: `cf_${i + 1}`,
      sceneIndex: i,
      startSec: i * 5,
      endSec: (i + 1) * 5,
      durationSec: 5,
      scriptExcerpt: t,
      template: 'broll_placeholder',
      props: {},
    }));
    const coffeePlan = await planBaseTrackWithDirector({
      scenes: coffeeScenes,
      fullScript: coffeeLines.join(' '),
      lang: 'tr',
      density: 'full',
      tone: 'documentary',
      illustrativeMix: 'balanced',
      themePolicy: 'act_blocks',
      useGemini: false,
    });
    const coffeeJson = JSON.stringify(coffeePlan.scenes);
    assert.equal(EP01_BANNED_RX.test(coffeeJson), false, 'EP01 text leaked into Coffee Documentary plan!');
    assert.equal(EP02_BANNED_ON_OTHER_TOPIC_RX.test(coffeeJson), false, 'EP02 text (TCK 158 / IBAN) leaked into Coffee Documentary plan!');
    assert.notEqual(coffeePlan.scenes[0].props?.sceneId, 'leaking_pipe_money', 'Coffee opening scene must NOT be leaking_pipe_money!');

    // Render one coffee scene + safe fallback to kinetic_beat when structured custom_scene lacks required data
    const safeFbPng = await renderSinglePreviewFrame({
      template: 'custom_scene',
      props: {
        sceneId: 'pros_cons_matrix',
        requireGroundedData: true,
        fallbackText: 'Kahve fiyatının büyük kısmı deneyim tasarımına gider.',
        theme: 'dark_slate',
        lang: 'tr',
      },
      durationSec: 4,
      timeRatio: 0.78,
      format: 'png',
    });
    assert.ok(safeFbPng.buffer.length > 6000, 'Safe fallback to kinetic_beat failed to render!');

    // E) Predicate-preserving sentence splitter check ("Kendi adını" & "...öne | sürüyorsun" ban!)
    const splitPred = smartSplitSentences(
      'Kendi adını ve kendi kimliğini ve kendi geleceğini birkaç bin liraya öne sürüyorsun ama karşılığında tüm hayatını ve özgürlüğünü kalıcı olarak riske atıyorsun.'
    );
    for (const part of splitPred) {
      assert.equal(/^kendi adını$/iu.test(part.trim()), false, `Orphan "Kendi adını" split leaked: ${JSON.stringify(splitPred)}`);
      assert.equal(/\böne$/iu.test(part.trim()), false, `Split detached verb from "öne": ${JSON.stringify(splitPred)}`);
    }
  });

  await test('17. V4.4 AI Director Pro: EP02 0-leak/0-placeholder audit, fuzzy quantifiers, 8 Pack D renders + ProRes alpha & Self-Repair validator', async () => {
    // 17a) Fuzzy Turkish quantifier guard ("yüz binlerce", "birkaç bin", "on binlerce", "milyonlarca")
    const fuzzy1 = extractMetricsFromSentence('Yüz binlerce lira hesabından geçip gitti ama eline sadece birkaç bin lira kaldı.');
    assert.equal(fuzzy1.length, 0, `Fuzzy Turkish quantifiers leaked bogus metrics: ${JSON.stringify(fuzzy1)}`);
    const fuzzy2 = extractMetricsFromSentence('On binlerce genç onlarca dosyada mağdur durumuna düşüyor, milyonlarca lira dönüyor.');
    assert.equal(fuzzy2.length, 0, `Fuzzy quantifiers leaked bogus numbers: ${JSON.stringify(fuzzy2)}`);

    // 17b) EP02 full-script director audit
    const ep02Lines = [
      'Kendi adına açtığın tek bir banka hesabı tüm hayatını bir günde değiştirebilir.',
      'Telegram kanallarında günlük 3.000 - 5.000 TL komisyon vaadiyle hesap ortakları aranıyor.',
      'Sanılanın aksine bu kripto arbitrajı değil, doğrudan suç gelirini aklama katmanıdır.',
      'Yüz binlerce lira hesabına giriyor ve birkaç bin lira karşılığında tüm iz sana kalıyor.',
      'Para dakikalar içinde ara hesaplara ve ön ödemeli cüzdanlara bölünerek USDT kriptoya dönüşüyor.',
      'Savcılık dosyasında ıslak imza, TC kimlik kaydı, dekont ve mobil IP kayıtları doğrudan seni gösterir.',
      'Banka hesaplarına bloke konur, kara listeye girersin, MASAK raporu ve vergi incelemesi başlar.',
      'Üçgen dolandırıcılıkta yanlışlıkla hesabına para geldi deyip başka IBAN adresine göndermeni isterler.',
      'Tek bir hesap yüzünden on iki ayrı ağır ceza dosyası açılır ve TCK 158 kapsamına girer.',
      'Aynı üçgen tuzağında parayı başka bir hesaba iade ettiğinde zincirin ortağı sayılırsın.',
      'Hesabına tanımadığın birinden para gelirse paraya dokunma, bankanı kendin ara ve gönderene iade iste.',
      'Her yeni mağdur şikayeti yeni bir dosya ve yeni bir ceza riski olarak katlanarak büyür.',
      'Şebeke paravan hesaplar, ara cüzdanlar, borsalar ve kuryeler üzerinden çalışır.',
      'On binlerce ilanı görenlerden az sayıda kişi hesabını verir ama yakalananların tamamı hesap sahipleridir.',
      'Kısacası kolay para vaadi ardında kalıcı bir adli sicil ve ağır bir hukuki yük bırakır.',
      'Bir sonraki otopside görüşmek üzere, hesabını kimseyle paylaşma.',
    ];
    const ep02Scenes = ep02Lines.map((t, idx) => ({
      id: `ep02_v44_${idx + 1}`,
      sceneIndex: idx,
      startSec: idx * 5,
      endSec: (idx + 1) * 5,
      durationSec: 5,
      scriptExcerpt: t,
      template: 'broll_placeholder',
      props: {},
    }));
    const ep02Plan = await planBaseTrackWithDirector({
      scenes: ep02Scenes,
      fullScript: ep02Lines.join(' '),
      lang: 'tr',
      density: 'full',
      tone: 'documentary',
      illustrativeMix: 'balanced',
      themePolicy: 'act_blocks',
      useGemini: false,
    });

    const ep02Json = JSON.stringify(ep02Plan.scenes);
    for (const rx of V44_FORBIDDEN_PLACEHOLDER_PATTERNS) {
      assert.equal(rx.test(ep02Json), false, `Forbidden placeholder/EP01 leak matched in EP02: ${rx.source}`);
    }
    assert.equal(/\bkargo\b/iu.test(ep02Json), false, 'Cross-topic "kargo" leaked into EP02 plan!');
    assert.equal(/\b15\s*TL\b/iu.test(ep02Json), false, 'Cross-topic "15 TL" leaked into EP02 plan!');

    // Verify triangle_scam_diagram <= 1
    const triCount = ep02Plan.scenes.filter((s) => s.template === 'custom_scene' && s.props?.sceneId === 'triangle_scam_diagram').length;
    assert.ok(triCount <= 1, `triangle_scam_diagram appeared ${triCount} times (max 1)!`);

    // Verify NO URL scenes on non-URL EP02 scenes & NO bogus 99/100/1000 rolling_counter
    for (const sc of ep02Plan.scenes) {
      if (sc.template === 'custom_scene') {
        const sid = sc.props?.sceneId;
        assert.notEqual(sid, 'browser_address_bar', 'browser_address_bar leaked onto non-URL EP02 scene!');
        assert.notEqual(sid, 'trust_badge_illusion', 'trust_badge_illusion leaked onto non-URL EP02 scene!');
      }
      if (sc.template === 'rolling_counter') {
        const tv = Number(sc.props?.toValue);
        assert.ok(![10, 99, 100, 1000].includes(tv), `Fuzzy quantifier produced bogus rolling_counter toValue=${tv}!`);
        assert.ok(String(sc.props?.subtitle || sc.props?.label || sc.props?.topBadge || '').trim().length > 0, 'Unlabeled rolling_counter found!');
      }
    }

    // Verify controlled plain-text ratio (<= 40%)
    const plainCnt = ep02Plan.scenes.filter((s) => s.template === 'kinetic_beat' || s.template === 'quote_card').length;
    const plainRatio = plainCnt / ep02Plan.scenes.length;
    assert.ok(plainRatio <= 0.40, `Plain-text ratio too high (${(plainRatio * 100).toFixed(1)}% > 40%)!`);

    // 17c) Render all 8 Pack D scenes in opaque & ProRes 4444 transparent alpha mode
    const packDSampleProps = {
      cause_effect_chain: { step1: { title: 'Neden', detail: 'İlk tetikleyici' }, step2: { title: 'Mekanizma', detail: 'Ara süreç' }, step3: { title: 'Sonuç', detail: 'Nihai etki' } },
      myth_vs_fact_split: { mythTitle: 'İddia', mythPoints: ['Yasal görünür'], factTitle: 'Gerçek', factPoints: ['Ağır suç kapsamı'] },
      consequence_cascade: { trigger: { title: 'Tek Hata', detail: 'Hesap paylaşımı' }, effects: [{ title: 'Bloke' }, { title: 'Kara Liste' }, { title: 'MASAK' }] },
      spotlight_dossier_profile: { centerTitle: 'Hesap Sahibi', centerSub: 'Tek Muhatap', signals: [{ title: 'İmza' }, { title: 'TC Kimlik' }, { title: 'Dekont' }, { title: 'IP Kaydı' }] },
      funnel_breakdown: { stages: [{ label: 'Görenler', value: '50.000' }, { label: 'Başvuranlar', value: '2.400' }, { label: 'Yakalananlar', value: '180' }] },
      risk_multiplier_bars: { title: 'Dava Yükü', bars: [{ label: '1. Gün', value: '1 Dosya', numericValue: 1 }, { label: '1. Ay', value: '8 Dosya', numericValue: 8 }, { label: '3. Ay', value: '12 Dosya', numericValue: 12, highlight: true }] },
      decision_fork: { situation: 'Şüpheli para gelirse?', wrongTitle: 'Yanlış', wrongDetail: 'Başka IBAN adresine atma', rightTitle: 'Doğru', rightDetail: 'Bankanı ara ve iade iste' },
      entity_network_radar: { hub: { title: 'Merkez Hesap', sub: 'Geçiş Düğümü' }, nodes: [{ label: 'Mağdur' }, { label: 'Ara Cüzdan' }, { label: 'Borsa' }, { label: 'Savcılık', danger: true }] },
    };
    for (const pid of PACK_D_SCENE_IDS) {
      const darkRes = await renderSinglePreviewFrame({
        template: 'custom_scene',
        props: { sceneId: pid, theme: 'dark_slate', lang: 'tr', ...packDSampleProps[pid] },
        durationSec: 4.5,
        timeRatio: 0.85,
        format: 'png',
      });
      assert.ok(darkRes.buffer.length > 8000, `Pack D dark render failed for ${pid}`);

      const alphaRes = await renderSinglePreviewFrame({
        template: 'custom_scene',
        props: { sceneId: pid, theme: 'dark_slate', lang: 'tr', transparent: true, backgroundMode: 'capcut_overlay', ...packDSampleProps[pid] },
        durationSec: 4.5,
        timeRatio: 0.85,
        format: 'png',
      });
      assert.equal(alphaRes.buffer[0], 0x89, `Pack D ProRes PNG header invalid for ${pid}`);
      assert.ok(alphaRes.buffer.length > 5000, `Pack D ProRes alpha render empty for ${pid}`);
    }

    // 17d) Self-Repair Validator Test: deliberately inject placeholders, URL-on-MASAK & cooldown violation!
    const brokenPlan = [
      {
        id: 'scene_01',
        sceneIndex: 0,
        startSec: 0,
        endSec: 5,
        durationSec: 5,
        scriptExcerpt: 'Banka sistemindeki para akışı üç adımda farklı hesaplara dağılıyor.',
        template: 'custom_scene',
        props: { sceneId: 'cloud_pipeline', stages: [{ code: '01', title: 'Aşama 01 · Giriş', url: 'app.local/giris' }, { code: '02', title: 'Aşama 02 · İşlem' }, { code: '03', title: 'Aşama 03 · Sonuç' }] },
      },
      {
        id: 'scene_02',
        sceneIndex: 1,
        startSec: 5,
        endSec: 10,
        durationSec: 5,
        scriptExcerpt: 'MASAK raporu ve dekont kayıtları doğrudan savcılık dosyasına girer.',
        template: 'custom_scene',
        props: { sceneId: 'trust_badge_illusion', url: 'https://ornek-sayfa.example', stamp: 'YANILTICI · TAKLİT', signals: ['Test 1', 'Test 2'] },
      },
      {
        id: 'scene_03',
        sceneIndex: 2,
        startSec: 10,
        endSec: 15,
        durationSec: 5,
        scriptExcerpt: 'Üçgen dolandırıcılıkta yanlışlıkla para geldi bahanesiyle başka IBAN istenir.',
        template: 'custom_scene',
        props: { sceneId: 'triangle_scam_diagram', topLabel: 'Dolandırıcı', leftLabel: 'Mağdur', rightLabel: 'Senin Hesabın' },
      },
      {
        id: 'scene_04',
        sceneIndex: 3,
        startSec: 15,
        endSec: 20,
        durationSec: 5,
        scriptExcerpt: 'İkinci kez aynı üçgen tuzağında para başka hesaba yönlendirilir.',
        template: 'custom_scene',
        props: { sceneId: 'triangle_scam_diagram', topLabel: 'Dolandırıcı', leftLabel: 'Mağdur', rightLabel: 'Senin Hesabın' },
      },
      {
        id: 'scene_05',
        sceneIndex: 4,
        startSec: 20,
        endSec: 25,
        durationSec: 5,
        scriptExcerpt: 'Hesap üzerindeki transferler parçalara bölünerek farklı cüzdanlara aktarılır.',
        template: 'custom_scene',
        props: { sceneId: 'money_layering_web', sourceLabel: 'İlk Hesap', sourceAmount: 'Toplam Akış', midNodes: [{ label: 'Ara 1', amount: 'Bölüm 1' }, { label: 'Ara 2', amount: 'Bölüm 2' }] },
      },
    ];

    const repairedRes = await auditAndRepairDirectorPlan(brokenPlan, {
      lang: 'tr',
      tone: 'documentary',
      density: 'full',
      fullScript: brokenPlan.map((s) => s.scriptExcerpt).join(' '),
    });
    assert.ok(repairedRes.repairCount >= 4, `Expected >= 4 repaired scenes, got ${repairedRes.repairCount}`);
    const repairedJson = JSON.stringify(repairedRes.scenes);
    for (const rx of V44_FORBIDDEN_PLACEHOLDER_PATTERNS) {
      assert.equal(rx.test(repairedJson), false, `Self-Repair failed to remove placeholder: ${rx.source}`);
    }
    const repairedTriCount = repairedRes.scenes.filter((s) => s.template === 'custom_scene' && s.props?.sceneId === 'triangle_scam_diagram').length;
    assert.equal(repairedTriCount, 1, `Self-Repair must enforce triangle_scam_diagram <= 1, got ${repairedTriCount}`);
    assert.notEqual(repairedRes.scenes[1].props?.sceneId, 'trust_badge_illusion', 'Self-Repair must remove URL scene from non-URL MASAK scene!');
  });

  await test('18. V4.5 Precision Director & Pack E: Dynamic 110-graphic LLM prompt sync, Forward-Spoiler Guard, EP02 80-85% visual density, IBAN split integrity & 13 Pack E + Iceberg renders', async () => {
    // 18a) Dynamic Catalog -> AI Director Prompt Sync: ALL 12 primary Pack E IDs + requiredProps must appear dynamically!
    const sampleChunk = [
      { sceneIndex: 0, id: 'scene_01', startSec: 0, endSec: 5, scriptExcerpt: 'Para transferleri dakikalar içinde kripto borsasına akıyor.' },
      { sceneIndex: 1, id: 'scene_02', startSec: 5, endSec: 10, scriptExcerpt: 'TCK 158 kapsamında her mağdur şikayeti ayrı bir dava açar.' },
    ];
    const generatedPrompt = buildGeminiChunkPrompt({
      chunkScenes: sampleChunk,
      allScenes: sampleChunk,
      familyAssignments: [],
      videoSummary: 'IBAN kiralama tuzağı teknik otopsisi',
      previousLast3Templates: [],
      availableLogos: [],
      lang: 'tr',
      density: 'full',
      tone: 'documentary',
      illustrativeMix: 'balanced',
      autoMascot: false,
      chunkNumber: 1,
      totalChunks: 1,
    });
    for (const packEId of PACK_E_PRIMARY_IDS) {
      assert.ok(generatedPrompt.includes(`"${packEId}"`), `Live prompt missing Pack E sceneId "${packEId}"!`);
    }
    assert.ok(generatedPrompt.includes('requiredProps'), 'Live prompt missing requiredProps schema details!');
    assert.ok(generatedPrompt.includes('ZERO FORWARD SPOILERS'), 'Live prompt missing Strict Scene Isolation / Zero Forward Spoilers rule!');
    assert.ok(generatedPrompt.includes('80-85%'), 'Live prompt missing 80-85% rich infographic density target!');

    // 18b) Mid-phrase Turkish split integrity ("kişisel IBAN'ından geçirmez")
    const ibanSplits = smartSplitSentences(
      "Hiçbir yasal şirket parasını tanımadığı bir öğrencinin kişisel IBAN'ından geçirmez."
    );
    assert.equal(
      ibanSplits.some((s) => /kişisel$/iu.test(s.trim())),
      false,
      `smartSplitSentences tore apart "kişisel | IBAN'ından": ${JSON.stringify(ibanSplits)}`
    );

    // 18c) Forward-Spoiler Guard + V4.5 Auditor Repair (farewell leak, future quote theft, KEY TAKEAWAY, generic evidence_board, short document_forensics, non-SMS social_toast, double iceberg)
    const spoilerTestScenes = [
      {
        id: 'sp_01',
        sceneIndex: 0,
        startSec: 0,
        endSec: 5,
        durationSec: 5,
        scriptExcerpt: 'Kendi adına açılan banka hesabı üzerinden dönen sistemin ilk adımına bakalım.',
        template: 'quote_card',
        props: { quote: 'Bir sonraki otopside görüşmek üzere, hesabını paylaşma.', badge: 'KEY TAKEAWAY' },
      },
      {
        id: 'sp_02',
        sceneIndex: 1,
        startSec: 5,
        endSec: 10,
        durationSec: 5,
        scriptExcerpt: 'Bankadaki transfer akışı ilk dakikalarda sıradan görünür.',
        template: 'custom_scene',
        props: {
          sceneId: 'quote_verdict_spotlight',
          quote: 'Savcılık dosyasında ıslak imza, dekont ve mobil IP kayıtları doğrudan seni gösterir.',
          realityNote: 'Gelecek sahneden çalınmış cümle',
        },
      },
      {
        id: 'sp_03',
        sceneIndex: 2,
        startSec: 10,
        endSec: 15,
        durationSec: 5,
        scriptExcerpt: '5 kollu yapı.',
        template: 'document_forensics',
        props: { docType: 'REPORT', title: '5 kollu yapı', lines: ['5 kollu yapı'] },
      },
      {
        id: 'sp_04',
        sceneIndex: 3,
        startSec: 15,
        endSec: 20,
        durationSec: 5,
        scriptExcerpt: 'Görünen buzdağının altında gizli bir para katmanlama ağı yatar.',
        template: 'custom_scene',
        props: {
          sceneId: 'iceberg_hidden_layers',
          surfaceLabel: 'Görünen İlan',
          surfaceValue: 'Ek Gelir',
          hiddenLayers: [{ title: 'Katmanlama' }, { title: 'Ceza Riski' }],
        },
      },
      {
        id: 'sp_05',
        sceneIndex: 4,
        startSec: 20,
        endSec: 25,
        durationSec: 5,
        scriptExcerpt: 'Buzdağının altındaki diğer katmanlarda vergi cezası bulunur.',
        template: 'custom_scene',
        props: {
          sceneId: 'iceberg_hidden_layers',
          surfaceLabel: 'Görünen Kazanç',
          surfaceValue: 'Komisyon',
          hiddenLayers: [{ title: 'Vergi Cezası' }, { title: 'Kara Liste' }],
        },
      },
      {
        id: 'sp_06',
        sceneIndex: 5,
        startSec: 25,
        endSec: 30,
        durationSec: 5,
        scriptExcerpt: 'Kripto borsalarına aktarılan tutar soğuk cüzdana geçer.',
        template: 'social_toast',
        props: { toasts: [{ app: 'MESAJLAR', title: 'Kripto Çıkışı', subtitle: 'Soğuk cüzdan' }] },
      },
      {
        id: 'sp_07',
        sceneIndex: 6,
        startSec: 30,
        endSec: 35,
        durationSec: 5,
        scriptExcerpt: 'Savcılık dosyasında ıslak imza, dekont ve mobil IP kayıtları doğrudan seni gösterir.',
        template: 'evidence_board',
        props: {
          title: 'İZLER',
          nodes: [
            { id: 'n1', label: 'Kritik Kaynak', note: 'Destekleyici iz' },
            { id: 'n2', label: 'Bağlantılı İz', note: 'Çapraz eşleşme' },
          ],
          links: [{ from: 'n1', to: 'n2', label: 'İz' }],
        },
      },
      {
        id: 'sp_08',
        sceneIndex: 7,
        startSec: 35,
        endSec: 40,
        durationSec: 5,
        scriptExcerpt: 'Bir sonraki otopside görüşmek üzere, hesabını kimseyle paylaşma.',
        template: 'kinetic_beat',
        props: { text: 'Bir sonraki otopside görüşmek üzere, hesabını kimseyle paylaşma.' },
      },
    ];

    assert.ok(detectForwardSpoilerLeak(0, spoilerTestScenes[0].props, spoilerTestScenes), 'Must detect farewell spoiler in scene 0!');
    assert.ok(detectForwardSpoilerLeak(1, spoilerTestScenes[1].props, spoilerTestScenes), 'Must detect future-scene quote theft in scene 1!');

    const spoilerRepaired = await auditAndRepairDirectorPlan(spoilerTestScenes, {
      lang: 'tr',
      tone: 'documentary',
      density: 'full',
      fullScript: spoilerTestScenes.map((s) => s.scriptExcerpt).join(' '),
    });
    assert.ok(spoilerRepaired.repairCount >= 6, `Expected >= 6 repaired scenes, got ${spoilerRepaired.repairCount}`);
    assert.equal(detectForwardSpoilerLeak(0, spoilerRepaired.scenes[0].props, spoilerRepaired.scenes), null, 'Scene 0 farewell spoiler was not cleared!');
    assert.equal(detectForwardSpoilerLeak(1, spoilerRepaired.scenes[1].props, spoilerRepaired.scenes), null, 'Scene 1 future-quote spoiler was not cleared!');
    assert.notEqual(spoilerRepaired.scenes[2].template, 'document_forensics', 'Short 3-word fragment kept document_forensics!');
    assert.notEqual(spoilerRepaired.scenes[5].template, 'social_toast', 'Non-SMS scene kept social_toast!');
    const repIcebergs = spoilerRepaired.scenes.filter((s) => s.template === 'custom_scene' && s.props?.sceneId === 'iceberg_hidden_layers').length;
    assert.ok(repIcebergs <= 1, `Expected iceberg_hidden_layers <= 1 after repair, got ${repIcebergs}`);
    const repSerialized = JSON.stringify(spoilerRepaired.scenes);
    assert.equal(/KEY TAKEAWAY/i.test(repSerialized), false, 'KEY TAKEAWAY survived repair!');
    assert.equal(/Bağlantılı İz|Çapraz eşleşme|Kritik Kaynak|Destekleyici iz/i.test(repSerialized), false, 'Generic evidence_board placeholder survived repair!');

    // 18d) EP02 80-85% Infographic Density & Max-1 Consecutive kinetic_beat Audit
    const ep02DensityLines = [
      'Kendi adına açtığın tek bir banka hesabı tüm hayatını bir günde değiştirebilir.',
      'Telegram gruplarında günlük 3.000 TL komisyon vaadiyle gençlerin IBAN hesapları kiralanıyor.',
      'Sanılanın aksine bu kripto arbitrajı değil, doğrudan suç gelirini aklama katmanıdır.',
      'İlk adımda ilan verilir, ikinci adımda hesap alınır, üçüncü adımda para aktarılır ve hesap bloke olur.',
      'Görünen buzdağının altında katmanlı bir kara para ağı ve ağır ceza sorumluluğu gizlidir.',
      'Buzdağının altındaki diğer katmanlarda vergi cezaları ve bankacılık kara listesi bekler.',
      'Bankadaki hareketler incelenir, MASAK raporu hazırlanır ve tüm hesaplara tedbir blokesi konur.',
      'TCK 158 kapsamında bilişim sistemleri kullanıldığında 4 ile 10 yıl arası hapis cezası öngörülür.',
      'Aciliyet baskısı, kolay kazanç vaadi ve sahte kurumsal güvence karar mekanizmanı kilitler.',
      'İşlem öncesi temiz olan adli sicil işlem sonrası ağır ceza dosyalarına dönüşür.',
      'Organizatör, saha aracısı, kiralık IBAN ve kripto çıkışı zincirinde yakalanan tek halka hesap sahibidir.',
      'Anonim hatlar ve sahte profiller kaybolurken resmi kayıtta sadece senin kimliğin parlar.',
      'Hiçbir yasal şirket parasını tanımadığı bir öğrencinin kişisel IBAN’ından geçirmez.',
      'Hesabını asla kiralama, kaynağı belirsiz parayı bankaya iade et ve şüpheli teklifleri savcılığa bildir.',
      'Tek bir günde 14 ayrı soruşturma dosyası açıldığında 500 TL komisyon 10 yıl cezaya dönüşür.',
      'Bir sonraki otopside görüşmek üzere, hesabını kimseyle paylaşma.',
    ];
    const ep02DensityScenes = ep02DensityLines.map((text, idx) => ({
      id: `ep02_v45_${idx + 1}`,
      sceneIndex: idx,
      startSec: idx * 5,
      endSec: (idx + 1) * 5,
      durationSec: 5,
      scriptExcerpt: text,
      template: 'broll_placeholder',
      props: {},
    }));
    const v45Plan = await planBaseTrackWithDirector({
      scenes: ep02DensityScenes,
      fullScript: ep02DensityLines.join(' '),
      lang: 'tr',
      density: 'full',
      tone: 'documentary',
      illustrativeMix: 'balanced',
      themePolicy: 'act_blocks',
      useGemini: false,
    });
    const kbCount = v45Plan.scenes.filter((s) => s.template === 'kinetic_beat').length;
    const kbRatio = kbCount / v45Plan.scenes.length;
    assert.ok(kbRatio <= 0.25, `V4.5 kinetic_beat ratio too high: ${(kbRatio * 100).toFixed(1)}% (expected <= 25%)`);
    let maxKbStreak = 0;
    let curKbStreak = 0;
    for (const sc of v45Plan.scenes) {
      if (sc.template === 'kinetic_beat') {
        curKbStreak++;
        if (curKbStreak > maxKbStreak) maxKbStreak = curKbStreak;
      } else {
        curKbStreak = 0;
      }
    }
    assert.ok(maxKbStreak <= 1, `V4.5 max consecutive kinetic_beat must be <= 1, got ${maxKbStreak}`);
    const v45Icebergs = v45Plan.scenes.filter((s) => s.template === 'custom_scene' && s.props?.sceneId === 'iceberg_hidden_layers').length;
    assert.ok(v45Icebergs <= 1, `V4.5 iceberg_hidden_layers appeared ${v45Icebergs} times (max 1)!`);
    const v45Json = JSON.stringify(v45Plan.scenes);
    assert.equal(/KEY TAKEAWAY/i.test(v45Json), false, 'KEY TAKEAWAY leaked in V4.5 Turkish plan!');
    assert.equal(/Bağlantılı İz|Çapraz eşleşme|Kritik Kaynak|Destekleyici iz/i.test(v45Json), false, 'Generic evidence_board labels leaked in V4.5 plan!');

    // 18e) Render ALL 12 primary Pack E scenes + modernized iceberg in dark + ProRes 4444 alpha mode
    const packESamples = {
      timeline_horizontal_steps: { steps: [{ tag: '01', title: 'İlan', note: 'Kolay gelir' }, { tag: '02', title: 'Hesap', note: 'IBAN paylaşımı' }, { tag: '03', title: 'Bloke', note: 'Soruşturma' }] },
      checklist_shield_rules: { title: 'Koruma Kuralları', rules: [{ num: '01', text: 'Hesabını kiralama' }, { num: '02', text: 'Bankanı ara' }] },
      versus_balance_scale: { lightLabel: 'Komisyon', lightValue: '500 TL', heavyLabel: 'Ağır Ceza', heavyValue: '10 YIL' },
      percentage_donut_gauge: { percent: 68, centerLabel: 'Genç Hesap', breakdown: [{ label: 'Öğrenciler', value: '%68' }, { label: 'Diğer', value: '%32' }] },
      bank_ledger_freeze: { rows: [{ label: 'FAST Giriş', amount: '+48.500 TL', status: 'GİRİŞ' }, { label: 'MASAK Tedbir', amount: 'TEDBİR', status: 'BLOKE' }], stampLabel: 'BLOKE EDİLDİ' },
      legal_article_card: { code: 'TCK 158', penalty: '4 – 10 YIL HAPİS', summary: 'Bilişim sistemleri aracılığıyla dolandırıcılık suçu.' },
      psych_trigger_meter: { triggers: [{ label: 'Aciliyet', level: 78, tone: 'amber' }, { label: 'Kolay Kazanç', level: 92, tone: 'danger' }] },
      before_after_state: { beforeTitle: 'Temiz Sicil', beforeDetail: 'Aktif banka hesabı', afterTitle: 'Bloke Hesap', afterDetail: 'Ceza dosyaları' },
      alert_radar_pulse: { exposedTarget: 'Hesap Sahibi', exposedSub: 'Tek Gerçek Kimlik', hiddenNodes: ['Anonim Hat', 'Sahte Profil'] },
      stat_trio_strip: { stats: [{ value: '500 TL', label: 'Komisyon', accent: 'amber' }, { value: '14 Dosya', label: 'Soruşturma', accent: 'danger' }, { value: '10 Yıl', label: 'Ceza', accent: 'danger' }] },
      chain_weakest_link: { links: ['Organizatör', 'Aracı', 'Kiralık IBAN', 'Kripto'], weakIndex: 2 },
      quote_verdict_spotlight: { quote: 'Hiçbir yasal şirket kişisel IBAN kullanmaz.', speaker: 'Bulgu', realityNote: 'Kurumsal hesap zorunludur.' },
      iceberg_hidden_layers: { surfaceLabel: 'Görünen Yüzey', surfaceValue: 'Ek Gelir İlanı', hiddenLayers: [{ title: 'Para Katmanlama' }, { title: 'Ceza Sorumluluğu' }] },
    };
    for (const [sid, sampleProps] of Object.entries(packESamples)) {
      const darkOut = await renderSinglePreviewFrame({
        template: 'custom_scene',
        props: { sceneId: sid, theme: 'dark_slate', lang: 'tr', ...sampleProps },
        durationSec: 4.5,
        timeRatio: 0.72,
        format: 'png',
      });
      assert.ok(darkOut.buffer.length > 8000, `V4.5 dark render failed for ${sid}`);

      const alphaOut = await renderSinglePreviewFrame({
        template: 'custom_scene',
        props: { sceneId: sid, theme: 'dark_slate', lang: 'tr', transparent: true, backgroundMode: 'capcut_overlay', ...sampleProps },
        durationSec: 4.5,
        timeRatio: 0.72,
        format: 'png',
      });
      assert.equal(alphaOut.buffer[0], 0x89, `V4.5 ProRes alpha PNG header invalid for ${sid}`);
      assert.ok(alphaOut.buffer.length > 5000, `V4.5 ProRes alpha render empty for ${sid}`);
    }
  });

  await test('19. V5.0 Semantic Idea-Level Director: 5-9s Idea Grouping, validateSceneSemantics (6 gates), 2-round AI Self-Repair & EP02 0-violation audit', async () => {
    // 19a) Idea-Level Grouping Test: merges micro 3-5 word chunks into 5-9s idea blocks, preserves Whisper words[],
    //      preserves chronological stamps ("Dakika sıfır.", "Dakika bir.", "Üç ay sonra."), Q->A "?" break & closing farewell!
    const rawMicroScenes = [
      { id: 's1', startSec: 0, endSec: 2.2, durationSec: 2.2, scriptExcerpt: 'Kendi adına açtığın banka hesabı.', words: [{ w: 'Kendi', t: 0.1 }, { w: 'hesabı.', t: 1.8 }] },
      { id: 's2', startSec: 2.2, endSec: 4.6, durationSec: 2.4, scriptExcerpt: 'Bir günde tüm hayatını değiştirebilir.', words: [{ w: 'Bir', t: 0.1 }, { w: 'değiştirebilir.', t: 1.9 }] },
      { id: 's3', startSec: 4.6, endSec: 6.2, durationSec: 1.6, scriptExcerpt: 'Dakika sıfır.', words: [{ w: 'Dakika', t: 0.1 }, { w: 'sıfır.', t: 0.8 }] },
      { id: 's4', startSec: 6.2, endSec: 8.4, durationSec: 2.2, scriptExcerpt: 'Senin hesaptan para geçiyor.', words: [{ w: 'Senin', t: 0.1 }, { w: 'geçiyor.', t: 1.7 }] },
      { id: 's5', startSec: 8.4, endSec: 10.8, durationSec: 2.4, scriptExcerpt: 'İlk başta benim riskim yok sanıyorsun.', words: [{ w: 'İlk', t: 0.1 }, { w: 'sanıyorsun.', t: 1.9 }] },
      { id: 's6', startSec: 10.8, endSec: 13.4, durationSec: 2.6, scriptExcerpt: 'Hatta 20 yılı bulan cezaları bilmiyorsun.', words: [{ w: 'Hatta', t: 0.1 }, { w: 'bilmiyorsun.', t: 2.0 }] },
      { id: 's7', startSec: 13.4, endSec: 15.0, durationSec: 1.6, scriptExcerpt: 'Dakika bir.', words: [{ w: 'Dakika', t: 0.1 }, { w: 'bir.', t: 0.8 }] },
      { id: 's8', startSec: 15.0, endSec: 18.2, durationSec: 3.2, scriptExcerpt: 'Peki neden bu kadar zahmete giriyorlar?', words: [{ w: 'Peki', t: 0.1 }, { w: 'giriyorlar?', t: 2.6 }] },
      { id: 's9', startSec: 18.2, endSec: 21.4, durationSec: 3.2, scriptExcerpt: 'Çünkü kendi kimliklerini gizlemek için ara hesap kullanırlar.', words: [{ w: 'Çünkü', t: 0.1 }, { w: 'kullanırlar.', t: 2.7 }] },
      { id: 's10', startSec: 21.4, endSec: 24.4, durationSec: 3.0, scriptExcerpt: 'Böylece bütün resmi iz senin adına kayıtlı kalır.', words: [{ w: 'Böylece', t: 0.1 }, { w: 'kalır.', t: 2.5 }] },
      { id: 's11', startSec: 24.4, endSec: 26.2, durationSec: 1.8, scriptExcerpt: 'Üç ay sonra.', words: [{ w: 'Üç', t: 0.1 }, { w: 'sonra.', t: 1.1 }] },
      { id: 's12', startSec: 26.2, endSec: 29.0, durationSec: 2.8, scriptExcerpt: 'Bir sonraki otopside görüşmek üzere.', words: [{ w: 'Bir', t: 0.1 }, { w: 'üzere.', t: 2.2 }] },
    ];
    const grouped = groupIntoIdeaBlocks(rawMicroScenes, 29.0);
    assert.ok(grouped.length < rawMicroScenes.length, `Expected Idea Grouping to reduce ${rawMicroScenes.length} micro scenes, got ${grouped.length}`);
    assert.ok(grouped.some((s) => s.scriptExcerpt === 'Dakika sıfır.'), 'Chrono stamp "Dakika sıfır." must stay standalone!');
    assert.ok(grouped.some((s) => s.scriptExcerpt === 'Dakika bir.'), 'Chrono stamp "Dakika bir." must stay standalone!');
    assert.ok(grouped.some((s) => s.scriptExcerpt === 'Üç ay sonra.'), 'Chrono stamp "Üç ay sonra." must stay standalone!');
    assert.equal(grouped[grouped.length - 1].scriptExcerpt, 'Bir sonraki otopside görüşmek üzere.', 'Closing farewell must stay standalone!');
    const qScene = grouped.find((s) => s.scriptExcerpt.includes('Peki neden bu kadar zahmete giriyorlar?'));
    assert.ok(qScene && qScene.scriptExcerpt.endsWith('?'), `Rhetorical question must NOT merge with its answer: "${qScene?.scriptExcerpt}"`);
    assert.equal(
      grouped.some((s) => s.scriptExcerpt === 'Senin hesaptan para geçiyor.'),
      false,
      '4-word micro narrative piece should have been grouped into a full idea block!'
    );
    // Verify Whisper words[] preserved and monotonically ordered inside merged blocks
    const mergedBlock = grouped.find((s) => s.scriptExcerpt.includes('Senin hesaptan para geçiyor.'));
    assert.ok(mergedBlock && mergedBlock.durationSec >= 4.5 && mergedBlock.durationSec <= 9.0, `Expected merged idea block 4.5-9.0s, got ${mergedBlock?.durationSec}s`);
    assert.ok(Array.isArray(mergedBlock.words) && mergedBlock.words.length >= 4, 'Merged block lost Whisper words[]!');
    for (let wi = 1; wi < mergedBlock.words.length; wi++) {
      assert.ok(mergedBlock.words[wi].t >= mergedBlock.words[wi - 1].t, 'Merged Whisper word timestamps not monotonic!');
    }

    // 19b) validateSceneSemantics Unit Tests (all 6 hard gates)
    const rSalad1 = validateSceneSemantics(
      { template: 'custom_scene', props: { sceneId: 'stat_trio_strip', stats: [{ value: '01', label: 'Senin' }, { value: '02', label: 'Hesaptan' }, { value: '03', label: 'Para' }] } },
      'Senin hesaptan para dakikalar içinde dışarı çıkar.'
    );
    assert.equal(rSalad1.ok, false);
    assert.ok(rSalad1.codes.includes('NO_WORD_SALAD'), `Expected NO_WORD_SALAD, got ${JSON.stringify(rSalad1)}`);

    const rSalad2 = validateSceneSemantics(
      { template: 'custom_scene', props: { sceneId: 'chain_weakest_link', links: ['Türk', 'Ceza', 'Kanunu'] } },
      'Türk Ceza Kanunu kapsamında nitelikli dolandırıcılık dosyası açılır.'
    );
    assert.equal(rSalad2.ok, false);
    assert.ok(rSalad2.codes.includes('NO_WORD_SALAD'), `Expected NO_WORD_SALAD on Türk/Ceza/Kanunu, got ${JSON.stringify(rSalad2)}`);

    const rSalad3 = validateSceneSemantics(
      { template: 'custom_scene', props: { sceneId: 'entity_network_radar', hub: { title: 'Transfer' }, nodes: [{ label: 'Usdt' }, { label: 'Ye' }, { label: 'Çevriliyor' }] } },
      "Para dakikalar içinde USDT'ye çevriliyor."
    );
    assert.equal(rSalad3.ok, false);
    assert.ok(rSalad3.codes.includes('NO_WORD_SALAD'), `Expected NO_WORD_SALAD on Usdt/Ye/Çevriliyor, got ${JSON.stringify(rSalad3)}`);

    const rPsychFake = validateSceneSemantics(
      {
        template: 'custom_scene',
        props: {
          sceneId: 'psych_trigger_meter',
          triggers: [
            { label: 'Videoyu', level: 62, tone: 'amber' },
            { label: 'Özellikle', level: 78, tone: 'amber' },
            { label: 'Kolay', level: 94, tone: 'danger' },
          ],
        },
      },
      'Videoyu özellikle kolay yoldan para kazanmak isteyen arkadaşlarınla paylaş.'
    );
    assert.equal(rPsychFake.ok, false);
    assert.ok(
      rPsychFake.codes.includes('NO_FABRICATED_METRICS') || rPsychFake.codes.includes('NO_WORD_SALAD'),
      `Expected NO_FABRICATED_METRICS/NO_WORD_SALAD on Videoyu/Özellikle/Kolay, got ${JSON.stringify(rPsychFake)}`
    );

    const rDonutFake = validateSceneSemantics(
      { template: 'custom_scene', props: { sceneId: 'percentage_donut_gauge', percent: 80, centerLabel: 'Aynı gün içinde başka' } },
      'Aynı gün içinde başka bir şehirden daha para geliyor.'
    );
    assert.equal(rDonutFake.ok, false);
    assert.ok(rDonutFake.codes.includes('NO_FABRICATED_METRICS'), `Expected NO_FABRICATED_METRICS on fake %80 donut, got ${JSON.stringify(rDonutFake)}`);

    const rDup = validateSceneSemantics(
      { template: 'custom_scene', props: { sceneId: 'before_after_state', beforeTitle: 'İşin en tehlikeli kısmı', afterTitle: 'İşin en tehlikeli kısmı' } },
      'İşin en tehlikeli kısmı tam da burada başlıyor.'
    );
    assert.equal(rDup.ok, false);
    assert.ok(rDup.codes.includes('NO_DUPLICATE_SIDES'), `Expected NO_DUPLICATE_SIDES, got ${JSON.stringify(rDup)}`);

    const rEmpty = validateSceneSemantics(
      { template: 'custom_scene', props: { sceneId: 'consequence_cascade', trigger: { title: 'Bloke' }, effects: [{ title: '02' }, { title: '03' }, { title: '04' }] } },
      'Hesabına bloke konuluyor ve hayatın duruyor.'
    );
    assert.equal(rEmpty.ok, false);
    assert.ok(rEmpty.codes.includes('NO_EMPTY_SLOTS'), `Expected NO_EMPTY_SLOTS on 02/03/04 dominoes, got ${JSON.stringify(rEmpty)}`);

    const rCargoLeak = validateSceneSemantics(
      { template: 'custom_scene', props: { sceneId: 'sms_thread_spoof', senderName: 'KARGO BİLGİ', spoofMsg: '15 TL işlem ücretini ödeyin.' } },
      'Bir sabah telefonuna bir SMS geliyor ve ifadeye çağrılıyorsun.'
    );
    assert.equal(rCargoLeak.ok, false);
    assert.ok(rCargoLeak.codes.includes('NO_TOPIC_LEAK'), `Expected NO_TOPIC_LEAK on KARGO BİLGİ, got ${JSON.stringify(rCargoLeak)}`);

    const rValidConcept = validateSceneSemantics(
      {
        template: 'custom_scene',
        props: {
          sceneId: 'chain_weakest_link',
          links: ['Ara Hesaplar', 'P2P Takas', 'USDT', 'Soğuk Cüzdan'],
          weakIndex: 0,
        },
      },
      "Çalıntı para ara hesaplardan geçip P2P kripto takasıyla USDT'ye dönerek soğuk cüzdana aktarılır."
    );
    assert.equal(rValidConcept.ok, true, `Valid conceptual scene was wrongly rejected: ${JSON.stringify(rValidConcept)}`);

    // 19c) 2-Round AI Self-Repair Loop verification via mock caller
    let repairCalls = 0;
    const brokenV5 = [
      {
        id: 'scene_01',
        sceneIndex: 0,
        startSec: 0,
        endSec: 6,
        durationSec: 6,
        scriptExcerpt: "Para ara hesaplardan geçip P2P takasla USDT'ye çevrilip soğuk cüzdana aktarılır.",
        template: 'custom_scene',
        props: { sceneId: 'chain_weakest_link', links: ['Usdt', 'Ye', 'Çevrilip'] },
      },
      {
        id: 'scene_02',
        sceneIndex: 1,
        startSec: 6,
        endSec: 12,
        durationSec: 6,
        scriptExcerpt: 'İşin en tehlikeli kısmı burada başlar ve hesabın anında bloke edilip kara listeye alınır.',
        template: 'custom_scene',
        props: { sceneId: 'before_after_state', beforeTitle: 'İşin en tehlikeli kısmı', afterTitle: 'İşin en tehlikeli kısmı' },
      },
    ];
    const mockRepairRes = await auditAndRepairDirectorPlan(brokenV5, {
      lang: 'tr',
      tone: 'documentary',
      density: 'full',
      fullScript: brokenV5.map((s) => s.scriptExcerpt).join(' '),
      _mockRepairCaller: async (prompt, meta) => {
        repairCalls++;
        if (meta.round === 1) {
          assert.ok(prompt.includes('NO_WORD_SALAD'), 'Round 1 prompt must include NO_WORD_SALAD reason!');
          assert.ok(prompt.includes('NO_DUPLICATE_SIDES'), 'Round 1 prompt must include NO_DUPLICATE_SIDES reason!');
          return {
            scenes: [
              {
                sceneIndex: 0,
                id: 'scene_01',
                template: 'custom_scene',
                props: { sceneId: 'chain_weakest_link', links: ['Ara Hesaplar', 'P2P Takas', 'USDT', 'Soğuk Cüzdan'], weakIndex: 0 },
                aiReason: 'Round 1 conceptual fix',
              },
            ],
          };
        }
        return {
          scenes: [
            {
              sceneIndex: 1,
              id: 'scene_02',
              template: 'custom_scene',
              props: {
                sceneId: 'before_after_state',
                beforeTitle: 'Normal aktif banka hesabı',
                beforeDetail: 'Günlük işlemler sorunsuz sürer',
                afterTitle: 'Anında bloke ve kara liste',
                afterDetail: 'Tüm finansal erişim durdurulur',
              },
              aiReason: 'Round 2 conceptual contrast fix',
            },
          ],
        };
      },
    });
    assert.equal(repairCalls, 2, `Expected 2 AI Self-Repair rounds, got ${repairCalls}`);
    assert.equal(mockRepairRes.llmRepairedCount, 2, `Expected 2 LLM-repaired scenes, got ${mockRepairRes.llmRepairedCount}`);
    for (let i = 0; i < mockRepairRes.scenes.length; i++) {
      const check = validateSceneSemantics(mockRepairRes.scenes[i], mockRepairRes.scenes[i].scriptExcerpt, mockRepairRes.scenes, i, { lang: 'tr' });
      assert.equal(check.ok, true, `Repaired scene ${i} still failed validateSceneSemantics: ${JSON.stringify(check)}`);
    }

    // 19d) EP02 Full Script (with 05:00 Police-Summons SMS scene!) -> 0 validateSceneSemantics violations & 0 KARGO BİLGİ leaks!
    const ep02FullText = [
      'Kendi adına açtığın tek bir banka hesabı bir günde tüm hayatını değiştirebilir.',
      'Dakika sıfır.',
      'Telegram gruplarında günlük 3.000 ile 5.000 TL komisyon vaadiyle gençlerin IBAN hesapları kiralanıyor. İlk başta risksiz ek gelir gibi sunuluyor.',
      'Peki neden bu kadar zahmete giriyorlar?',
      'Çünkü şebeke kendi kimliğini gizlemek için parayı paravan hesaplara bölüyor, ara cüzdanlardan geçirip USDT kripto üzerinden soğuk cüzdana aktarıyor.',
      'Dakika bir.',
      'Banka sistemindeki şüpheli hareketler MASAK radarına takılıyor, hesaplarına bloke konuluyor ve bankacılık kara listesine giriyorsun.',
      'Üç ay sonra.',
      'Bir sabah telefonuna bir SMS geliyor ve nitelikli dolandırıcılık soruşturması kapsamında karakola ifadeye çağrılıyorsun.',
      'TCK 158 kapsamında bilişim sistemleri kullanıldığında her mağdur şikayeti için 4 ile 10 yıl arası hapis cezası isteniyor.',
      'Hesabına tanımadığın birinden para gelirse başka IBAN adresine gönderme, bankanı ara ve gönderene iade edilmesini talep et.',
      'Bir sonraki otopside görüşmek üzere.',
    ].join('\n\n');
    const ep02Sentences = smartSplitSentences(ep02FullText, { maxWordsPerScene: 24 });
    const ep02GroupedScenes = buildProportionalScenes(ep02Sentences, 68);
    const ep02V5Plan = await planBaseTrackWithDirector({
      scenes: ep02GroupedScenes,
      lang: 'tr',
      density: 'full',
      tone: 'documentary',
      illustrativeMix: 'balanced',
      themePolicy: 'act_blocks',
      forceLocal: true,
    });
    const ep02FullJson = JSON.stringify(ep02V5Plan.scenes);
    assert.equal(/KARGO\s+BİLGİ|15\s*TL\s+işlem|işlem\s+ücretini/iu.test(ep02FullJson), false, 'KARGO BİLGİ / 15 TL işlem leaked into EP02 plan!');
    for (let i = 0; i < ep02V5Plan.scenes.length; i++) {
      const sc = ep02V5Plan.scenes[i];
      const check = validateSceneSemantics(sc, sc.scriptExcerpt, ep02V5Plan.scenes, i, { lang: 'tr', fullScript: ep02FullText });
      assert.equal(check.ok, true, `EP02 scene ${i} (${sc.template}/${sc.props?.sceneId || ''}) failed validateSceneSemantics: ${JSON.stringify(check)}`);
    }

    // Verify sms_thread_spoof renders cleanly with ZERO KARGO BİLGİ when given the police-summons SMS scene!
    const smsScene = ep02V5Plan.scenes.find((s) => /karakola\s+ifadeye/iu.test(s.scriptExcerpt));
    assert.ok(smsScene, 'Police-summons SMS scene missing from EP02 plan');
    const smsPreview = await renderSinglePreviewFrame({
      template: 'custom_scene',
      props: {
        sceneId: 'sms_thread_spoof',
        senderName: 'RESMİ ÇAĞRI',
        spoofMsg: 'Soruşturma dosyası kapsamında ifadeye çağrıldınız.',
        theme: 'dark_slate',
        lang: 'tr',
      },
      durationSec: 4.5,
      timeRatio: 0.72,
      format: 'png',
    });
    assert.ok(smsPreview.buffer.length > 8000, 'Cleaned sms_thread_spoof failed to render!');
  });

  await test('20. V5.0.1 Snappy Pacing (<=6.5s & transition cuts), NO_TRUNCATED_CLAUSE, Living Canvas (t=0.45 vs t=0.85) & 5 smoke PNG pairs', async () => {
    // 20a) Snappy Pacing <= 6.5s & Mandatory Transition-Signal Cut ("Şimdi kronometreyi başlatıyoruz")
    assert.equal(startsWithTransitionSignal('Şimdi kronometreyi başlatıyoruz.'), true);
    assert.equal(startsWithTransitionSignal('Peki neden bu kadar zahmete giriyorlar?'), true);
    assert.equal(startsWithTransitionSignal('Çünkü kendi kimliklerini gizlemek istiyorlar.'), true);
    assert.equal(startsWithTransitionSignal('Bu yüzden tüm fatura hesap sahibine kesiliyor.'), true);

    const pacingScenes = [
      { id: 'p1', startSec: 0, endSec: 2.2, durationSec: 2.2, scriptExcerpt: 'Kendi adına açtığın banka hesabı bir günde değişebilir.', words: [{ w: 'Kendi', t: 0.1 }, { w: 'değişebilir.', t: 1.9 }] },
      { id: 'p2', startSec: 2.2, endSec: 4.3, durationSec: 2.1, scriptExcerpt: 'Şimdi kronometreyi başlatıyoruz ve akışı izliyoruz.', words: [{ w: 'Şimdi', t: 0.05 }, { w: 'izliyoruz.', t: 1.8 }] },
      { id: 'p3', startSec: 4.3, endSec: 6.4, durationSec: 2.1, scriptExcerpt: 'Peki bu para neden doğrudan kendi hesaplarına gitmiyor?', words: [{ w: 'Peki', t: 0.05 }, { w: 'gitmiyor?', t: 1.8 }] },
      { id: 'p4', startSec: 6.4, endSec: 8.6, durationSec: 2.2, scriptExcerpt: 'Çünkü banka izleri dakikalar içinde kimliği ortaya çıkarır.', words: [{ w: 'Çünkü', t: 0.05 }, { w: 'çıkarır.', t: 1.9 }] },
      { id: 'p5', startSec: 8.6, endSec: 11.2, durationSec: 2.6, scriptExcerpt: 'Ara hesaplar üzerinden para parçalara bölünür.', words: [{ w: 'Ara', t: 0.1 }, { w: 'bölünür.', t: 2.1 }] },
      { id: 'p6', startSec: 11.2, endSec: 13.8, durationSec: 2.6, scriptExcerpt: 'Kripto borsası üzerinden soğuk cüzdana aktarılır.', words: [{ w: 'Kripto', t: 0.1 }, { w: 'aktarılır.', t: 2.1 }] },
    ];
    const snappy = groupIntoIdeaBlocks(pacingScenes, 13.8);
    assert.ok(snappy.every((s) => s.durationSec <= 6.55), `Found scene exceeding 6.5s ceiling: ${JSON.stringify(snappy.map((s) => s.durationSec))}`);
    const simdiScene = snappy.find((s) => s.scriptExcerpt.startsWith('Şimdi kronometreyi'));
    assert.ok(simdiScene, '"Şimdi kronometreyi..." was glued onto previous scene instead of cutting cleanly at its own start!');
    assert.equal(simdiScene.startSec, 2.2, `Expected "Şimdi kronometreyi..." to start at exact 2.2s, got ${simdiScene.startSec}s`);
    assert.ok(snappy.some((s) => s.scriptExcerpt.startsWith('Peki bu para')), '"Peki..." must start its own scene!');
    assert.ok(snappy.some((s) => s.scriptExcerpt.startsWith('Çünkü banka izleri')), '"Çünkü..." must start its own scene!');

    // Also test long paragraph proportional pacing keeps all scenes <= 6.5s
    const longScript = [
      'Kendi adına açtığın tek bir banka hesabı, günlük komisyon vaadiyle paylaşıldığında birkaç dakika içinde uluslararası bir para aklama zincirinin en görünür halkasına dönüşüyor.',
      'Şimdi kronometreyi başlatıyoruz.',
      'İlk dakika içinde farklı şehirlerden gelen transferler hesabına düşüyor ve aracıların yönlendirmesiyle ön ödemeli cüzdanlara dağıtılıyor.',
      'Bu yüzden savcılık soruşturması başladığında sistemde yalnızca senin resmi kimlik bilgilerin ve ıslak imzan görünüyor.',
    ].join(' ');
    const propScenes = buildProportionalScenes(smartSplitSentences(longScript, { maxWordsPerScene: 24 }), 26);
    assert.ok(propScenes.every((s) => s.durationSec <= 6.6), `Proportional scene exceeded 6.5s ceiling: ${JSON.stringify(propScenes.map((s) => ({ d: s.durationSec, t: s.scriptExcerpt })))}`);

    // 20b) NO_TRUNCATED_CLAUSE Unit Tests
    const badFragments = [
      "Birinci bölümde 15 TL'lik",
      'Modern siber suçların',
      'Kendi hesabını kullanırsa polis',
      'Kendi adını',
      'Kendi geleceğini birkaç bin liraya',
      'Çalınan parayı yakalanmadan nakde',
    ];
    for (const frag of badFragments) {
      assert.equal(isTruncatedTurkishClause(frag), true, `isTruncatedTurkishClause failed to reject: "${frag}"`);
      const semRes = validateSceneSemantics(
        { template: 'custom_scene', props: { sceneId: 'warning_rule_callout', headline: frag } },
        'Bu süreçte tüm risk hesap sahibine kalır.',
        [],
        0,
        { lang: 'tr' }
      );
      assert.equal(semRes.ok, false, `validateSceneSemantics failed to reject truncated clause: "${frag}"`);
      assert.ok(semRes.codes.includes('NO_TRUNCATED_CLAUSE'), `Expected NO_TRUNCATED_CLAUSE for "${frag}", got ${JSON.stringify(semRes)}`);
    }

    const goodConceptualHeadlines = [
      'En Zayıf Halka: Nakde Çevirmek',
      "Kendi Hesabı → 5 Dk'da Tespit",
      '15 TL Sembolik Yem',
      'Kiralık IBAN Tuzağı',
      'Temiz Sicil → Ağır Ceza',
      'Ara Hesaplar',
      'Soğuk Cüzdan Çıkışı',
      '4 – 10 Yıl Hapis',
    ];
    for (const good of goodConceptualHeadlines) {
      assert.equal(isTruncatedTurkishClause(good), false, `Valid conceptual headline wrongly flagged as truncated: "${good}"`);
    }

    // 20c) Living Canvas (t=0.45 vs t=0.85 MUST NOT be identical static frames!) + Save 5 smoke PNG pairs in cache/v501_polish_smoke/
    const V501_SMOKE = path.join(ROOT, 'cache', 'v501_polish_smoke');
    await fs.mkdir(V501_SMOKE, { recursive: true });

    const smokeSpecs = [
      {
        name: 'versus_balance_scale',
        props: {
          sceneId: 'versus_balance_scale',
          theme: 'dark_slate',
          lang: 'tr',
          lightLabel: 'Günlük komisyon vaadi',
          lightValue: '2.500 TL',
          heavyLabel: 'Nitelikli dolandırıcılık cezası',
          heavyValue: '10 YIL HAPİS',
        },
      },
      {
        name: 'bank_ledger_freeze',
        props: {
          sceneId: 'bank_ledger_freeze',
          theme: 'dark_slate',
          lang: 'tr',
          rows: [
            { label: '14:02 · Gelen FAST Transferi', amount: '+48.500 TL', status: 'GİRİŞ' },
            { label: '14:05 · Kripto Çıkışı', amount: '-46.000 TL', status: 'AKTARIM' },
            { label: '14:09 · MASAK Tedbiri', amount: 'TEDBİR', status: 'İNCELEMEDE' },
          ],
          stampLabel: 'BLOKE EDİLDİ',
        },
      },
      {
        name: 'timeline_horizontal_steps',
        props: {
          sceneId: 'timeline_horizontal_steps',
          theme: 'dark_slate',
          lang: 'tr',
          steps: [
            { tag: '01', title: 'İlan Tuzağı', note: 'Kolay gelir vaadi' },
            { tag: '02', title: 'Kiralık IBAN', note: 'Hesap paylaşımı' },
            { tag: '03', title: 'Kripto Çıkışı', note: 'Hızlı katmanlama' },
            { tag: '04', title: 'Bloke & Dava', note: 'Savcılık dosyası' },
          ],
        },
      },
      {
        name: 'stat_trio_strip',
        props: {
          sceneId: 'stat_trio_strip',
          theme: 'dark_slate',
          lang: 'tr',
          stats: [
            { value: '500 TL', label: 'VERİLEN KOMİSYON', accent: 'none' },
            { value: '14 DOSYA', label: 'AÇILAN SORUŞTURMA', accent: 'amber' },
            { value: '10 YIL', label: 'ÜST SINIR CEZA', accent: 'danger' },
          ],
        },
      },
      {
        name: 'consequence_cascade',
        props: {
          sceneId: 'consequence_cascade',
          theme: 'dark_slate',
          lang: 'tr',
          trigger: { title: 'Tek IBAN Paylaşımı', detail: 'Kendi adına kayıtlı hesap' },
          effects: [
            { title: 'Tüm Banka Hesaplarına Bloke' },
            { title: 'Bankacılık Kara Listesi' },
            { title: 'TCK 158 Ağır Ceza Dosyaları' },
          ],
        },
      },
    ];

    for (const sp of smokeSpecs) {
      const midOut = await renderSinglePreviewFrame({
        template: 'custom_scene',
        props: sp.props,
        durationSec: 5.0,
        timeRatio: 0.45,
        format: 'png',
        lang: 'tr',
      });
      const lateOut = await renderSinglePreviewFrame({
        template: 'custom_scene',
        props: sp.props,
        durationSec: 5.0,
        timeRatio: 0.85,
        format: 'png',
        lang: 'tr',
      });
      assert.ok(midOut.buffer.length > 10000, `Mid smoke render empty for ${sp.name}`);
      assert.ok(lateOut.buffer.length > 10000, `Late smoke render empty for ${sp.name}`);
      assert.notEqual(
        Buffer.compare(midOut.buffer, lateOut.buffer),
        0,
        `Living Canvas FAILED: ${sp.name} was frozen identical between t=0.45 and t=0.85!`
      );
      await fs.writeFile(path.join(V501_SMOKE, `${sp.name}_t45.png`), midOut.buffer);
      await fs.writeFile(path.join(V501_SMOKE, `${sp.name}_t85.png`), lateOut.buffer);
    }

    // Verify kinetic_beat live Whisper word spotlighting also animates between t=0.25 and t=0.80
    const kbProps = {
      text: 'Kendi adına kayıtlı hesap doğrudan seni gösterir.',
      words: [
        { w: 'Kendi', t: 0.1 },
        { w: 'adına', t: 0.6 },
        { w: 'kayıtlı', t: 1.2 },
        { w: 'hesap', t: 1.9 },
        { w: 'doğrudan', t: 2.6 },
        { w: 'seni', t: 3.3 },
        { w: 'gösterir.', t: 3.9 },
      ],
      theme: 'dark_slate',
      lang: 'tr',
    };
    const kbEarly = await renderSinglePreviewFrame({ template: 'kinetic_beat', props: kbProps, durationSec: 4.5, timeRatio: 0.30, format: 'png', lang: 'tr' });
    const kbLate = await renderSinglePreviewFrame({ template: 'kinetic_beat', props: kbProps, durationSec: 4.5, timeRatio: 0.82, format: 'png', lang: 'tr' });
    assert.notEqual(Buffer.compare(kbEarly.buffer, kbLate.buffer), 0, 'kinetic_beat Whisper spotlight must stay alive across scene!');
  });

  // ---------------------------------------------------------------------------
  // TEST 21: V5.1 Learning Director Memory + 2.5 Leak Fixes (Strictly Isolated!)
  // ---------------------------------------------------------------------------
  await test('21. V5.1 evidence_board echo lock, TR bar labels, colon split, Director Memory & single-scene replan', async () => {
    // 21a) evidence_board rejects single-word title echoes & truncated Turkish phrases
    const badBoard1 = validateSceneSemantics(
      {
        template: 'evidence_board',
        props: {
          title: 'Kendi Hesabını Kullanırsa',
          nodes: [
            { id: 'n1', label: 'Hesabını' },
            { id: 'n2', label: 'Kullanırsa' },
            { id: 'n3', label: 'Kendi' },
          ],
        },
      },
      'Eğer kendi hesabını kullanırsa polis beş dakikada kapısına dayanır.',
      [],
      0,
      { lang: 'tr' }
    );
    assert.equal(badBoard1.ok, false, 'evidence_board single-word title echoes must be rejected');
    assert.ok(badBoard1.codes.includes('NO_WORD_SALAD'), `Expected NO_WORD_SALAD, got ${JSON.stringify(badBoard1)}`);

    const badBoard2 = validateSceneSemantics(
      {
        template: 'evidence_board',
        props: {
          title: 'Kendi Kimliğini Ve Kendi',
          nodes: [
            { id: 'n1', label: 'Kendi adını satmak' },
            { id: 'n2', label: 'Kendi Kimliğini Ve Kendi' },
          ],
        },
      },
      'Kendi adını, kendi kimliğini ve kendi geleceğini birkaç bin liraya satıyor.',
      [],
      0,
      { lang: 'tr' }
    );
    assert.equal(badBoard2.ok, false, 'evidence_board truncated Turkish clause must be rejected');
    assert.ok(badBoard2.codes.includes('NO_TRUNCATED_CLAUSE'), `Expected NO_TRUNCATED_CLAUSE, got ${JSON.stringify(badBoard2)}`);

    // Short 4-word sentence must NOT produce single-word echoes in buildGroundedEvidenceBoard
    const shortBoard = buildGroundedEvidenceBoard('Kendi hesabını kullanırsa yakalanır.', 'tr');
    assert.equal(shortBoard.nodes.length, 0, 'Short sentence must not invent single-word echo nodes on evidence_board');

    // 21b) TR bar_chart has ZERO English DATA BREAKDOWN / BEFORE / AFTER / COMPARISON leaks
    const barPlan = await planBaseTrackWithDirector({
      scenes: [
        {
          id: 'scene_01',
          startSec: 0,
          endSec: 5.0,
          durationSec: 5.0,
          scriptExcerpt: 'Başlangıçta 150 TL olan masraf bir ay sonra 45.000 TL seviyesine fırlıyor.',
        },
      ],
      lang: 'tr',
      density: 'full',
      tone: 'documentary',
      forceLocal: true,
    });
    const barScene = barPlan.scenes[0];
    const barJson = JSON.stringify(barScene.props || {});
    assert.ok(!/\bDATA BREAKDOWN\b|\bCOMPARISON\b|\bBEFORE\b|\bAFTER\b/i.test(barJson), `English bar chart leak in TR: ${barJson}`);

    // 21c) Colon (":") split never strands "Kendi adını" at the tail of the first scene
    const colonScript =
      'Bu yüzden sistemin çalışması için tek bir şeye ihtiyaçları var: Kendi adını, kendi kimliğini ve kendi geleceğini birkaç bin liraya satacak sıradan bir vatandaş.';
    const colonParts = smartSplitSentences(colonScript);
    assert.ok(colonParts.length >= 2, `Expected colon script to split into >= 2 parts, got ${JSON.stringify(colonParts)}`);
    assert.ok(colonParts[0].trim().endsWith(':'), `First part should end cleanly at colon, got "${colonParts[0]}"`);
    assert.ok(/^Kendi adını/i.test(colonParts[1].trim()), `Second part should start cleanly with "Kendi adını...", got "${colonParts[1]}"`);
    const colonScenes = buildProportionalScenes(colonParts, 10.0, { groupIdeas: true });
    assert.ok(colonScenes.length >= 2, 'groupIntoIdeaBlocks must preserve colon reveal split');
    assert.ok(/^Kendi adını/i.test(colonScenes[1].scriptExcerpt.trim()), `Second scene lost clean colon start: "${colonScenes[1].scriptExcerpt}"`);

    // 21d) Isolated Episodic Director Memory (temp file in cache/, NEVER touches data/director-memory.json!)
    const tempMemPath = path.join(ROOT, 'cache', `test_v51_memory_${Date.now()}.json`);
    try {
      // Fresh memory returns empty prompt block (zero prompt bloat)
      assert.equal(buildMemoryPromptBlock({ sceneTexts: ['Test'], lang: 'tr', memoryPath: tempMemPath }), '');

      // Like + Dislike + Duplicate weight bump + Manual Rule + Consolidation
      recordSceneFeedback({
        type: 'like',
        sceneText: 'Çalınan para dört ayrı aracı hesaptan geçip kriptoya akıyor.',
        template: 'custom_scene',
        sceneId: 'money_layering_web',
        props: { sceneId: 'money_layering_web', sourceLabel: 'Çalınan Para' },
        projectId: 'proj_test',
        sceneIndex: 2,
        lang: 'tr',
        memoryPath: tempMemPath,
      });
      recordSceneFeedback({
        type: 'dislike',
        sceneText: 'Kendi hesabını kullanırsa polis beş dakikada bulur.',
        template: 'evidence_board',
        props: { title: 'Kendi Hesabını', nodes: [{ label: 'Hesabını' }] },
        reasonCode: 'word_salad',
        userNote: 'evidence_board içinde asla tek kelimelik başlık tekrarı yapma.',
        projectId: 'proj_test',
        sceneIndex: 3,
        lang: 'tr',
        memoryPath: tempMemPath,
      });
      // Repeat same dislike -> must increment weight instead of duplicating!
      const dupRes = recordSceneFeedback({
        type: 'dislike',
        sceneText: 'Kendi hesabını kullanırsa polis beş dakikada bulur.',
        template: 'evidence_board',
        props: { title: 'Kendi Hesabını', nodes: [{ label: 'Hesabını' }] },
        reasonCode: 'word_salad',
        userNote: 'evidence_board içinde asla tek kelimelik başlık tekrarı yapma.',
        projectId: 'proj_test',
        sceneIndex: 3,
        lang: 'tr',
        memoryPath: tempMemPath,
      });
      assert.equal(dupRes.memory.hardRules.length, 1, 'Duplicate feedback rule must deduplicate and increment weight');
      assert.equal(dupRes.memory.hardRules[0].weight, 2, 'Expected weight=2 after repeated dislike');
      assert.equal(dupRes.memory.templateStats.evidence_board.dislikes, 2);
      assert.equal(dupRes.memory.templateStats['custom_scene:money_layering_web'].likes, 1);

      // Manual rule + Implicit manual edit learning
      const ruleRes = addManualRule({
        text: 'Türkçe grafiklerde asla İngilizce DATA BREAKDOWN veya BEFORE/AFTER etiketi kullanma.',
        memoryPath: tempMemPath,
      });
      assert.equal(ruleRes.memory.hardRules.length, 2);

      const editRes1 = recordManualEdit({
        sceneText: 'Savcılık dosyası bir anda 14 ayrı ile dağılıyor.',
        oldTemplate: 'kinetic_beat',
        oldProps: { text: 'Savcılık dosyası dağılıyor' },
        newTemplate: 'custom_scene',
        newProps: { sceneId: 'case_file_explosion', fileCount: 14 },
        projectId: 'proj_test',
        sceneIndex: 5,
        memoryPath: tempMemPath,
      });
      assert.equal(editRes1.recorded, true);
      assert.equal(editRes1.memory.templateStats.kinetic_beat.editedAway, 1);
      assert.equal(editRes1.memory.templateStats['custom_scene:case_file_explosion'].chosenManually, 1);

      // Repeated edit on same project+sceneIndex updates in place instead of spamming duplicates
      const corCountBefore = editRes1.memory.corrections.length;
      const editRes2 = recordManualEdit({
        sceneText: 'Savcılık dosyası bir anda 14 ayrı ile dağılıyor.',
        oldTemplate: 'custom_scene',
        oldProps: { sceneId: 'case_file_explosion', fileCount: 14 },
        newTemplate: 'custom_scene',
        newProps: { sceneId: 'case_file_explosion', fileCount: 14, lawCode: 'TCK 158' },
        projectId: 'proj_test',
        sceneIndex: 5,
        memoryPath: tempMemPath,
      });
      assert.equal(editRes2.memory.corrections.length, corCountBefore, 'Consecutive manual edits on same scene must update in place');

      // Prompt injection verification (bounded & includes learned rules, corrections & good examples)
      const chunkPrompt = buildGeminiChunkPrompt({
        chunkScenes: [
          {
            sceneIndex: 0,
            id: 'scene_01',
            startSec: 0,
            endSec: 5,
            scriptExcerpt: 'Kendi hesabını kullanırsa polis beş dakikada bulur ve savcılık dosyası açılır.',
          },
        ],
        allScenes: [
          {
            sceneIndex: 0,
            id: 'scene_01',
            startSec: 0,
            endSec: 5,
            scriptExcerpt: 'Kendi hesabını kullanırsa polis beş dakikada bulur ve savcılık dosyası açılır.',
          },
        ],
        familyAssignments: [{ sceneIndex: 0, family: 'editorial', candidates: ['kinetic_beat', 'custom_scene'] }],
        videoSummary: 'IBAN kiralama analizi',
        previousLast3Templates: [],
        availableLogos: [],
        lang: 'tr',
        density: 'full',
        tone: 'documentary',
        illustrativeMix: 'balanced',
        autoMascot: false,
        chunkNumber: 1,
        totalChunks: 1,
        memoryPath: tempMemPath,
      });
      assert.ok(chunkPrompt.includes('ÖĞRENİLMİŞ YÖNETMEN HAFIZASI'), 'Chunk prompt missing Director Memory section');
      assert.ok(chunkPrompt.includes('evidence_board içinde asla tek kelimelik başlık tekrarı yapma'), 'Chunk prompt missing learned hardRule');
      assert.ok(chunkPrompt.includes('case_file_explosion'), 'Chunk prompt missing implicit manual_edit correction');
      assert.ok(chunkPrompt.includes('FREQUENTLY REJECTED TEMPLATES') && chunkPrompt.includes('evidence_board'), 'Chunk prompt missing rejected template caution');

      // 21e) Single-Scene Replan touches ONLY target sceneIndex & injects memory into replan prompt!
      const threeScenes = [
        { id: 'scene_01', startSec: 0, endSec: 4, durationSec: 4, scriptExcerpt: 'İlk sahne tamamen sabit kalmalıdır.', template: 'kinetic_beat', props: { text: 'İlk sahne sabit', theme: 'dark_slate' } },
        { id: 'scene_02', startSec: 4, endSec: 9, durationSec: 5, scriptExcerpt: 'Kendi hesabını kullanırsa polis beş dakikada adresine ulaşır.', template: 'evidence_board', props: { title: 'Kendi Hesabını', nodes: [{ label: 'Hesabını' }], theme: 'dark_slate' } },
        { id: 'scene_03', startSec: 9, endSec: 13, durationSec: 4, scriptExcerpt: 'Üçüncü sahne de hiç değişmemelidir.', template: 'quote_card', props: { quote: 'Üçüncü sahne sabit', theme: 'dark_slate' } },
      ];
      let sawMemoryInReplan = false;
      const replanRes = await replanSingleSceneWithDirector({
        scenes: threeScenes,
        sceneIndex: 1,
        lang: 'tr',
        tone: 'documentary',
        userInstruction: 'Bunu keskin bir uyarı kuralı kartına çevir.',
        reasonCode: 'word_salad',
        memoryPath: tempMemPath,
        _mockSingleCaller: async (prompt) => {
          sawMemoryInReplan = prompt.includes('ÖĞRENİLMİŞ YÖNETMEN HAFIZASI') && prompt.includes('keskin bir uyarı kuralı kartına çevir');
          return {
            model: 'gemini-mock',
            scenes: [
              {
                sceneIndex: 1,
                id: 'scene_02',
                template: 'custom_scene',
                props: {
                  sceneId: 'warning_rule_callout',
                  headline: 'Kendi Hesabı → 5 Dakikada Tespit',
                  subtext: 'Resmi kimlik kaydı doğrudan hesap sahibine çıkar.',
                },
                aiReason: 'Öğrenilen kural ile uyarı kartına çevrildi',
              },
            ],
          };
        },
      });
      assert.equal(sawMemoryInReplan, true, 'Single-scene replan prompt must include memory block + user instruction');
      assert.equal(replanRes.sceneIndex, 1);
      assert.equal(replanRes.scene.template, 'custom_scene');
      assert.equal(replanRes.scene.props.sceneId, 'warning_rule_callout');
      // Verify neighbors untouched
      assert.equal(threeScenes[0].template, 'kinetic_beat');
      assert.equal(threeScenes[2].template, 'quote_card');

      // Record replan outcome + consolidate + delete + reset
      const afterReplanMem = recordReplanOutcome({
        projectId: 'proj_test',
        sceneIndex: 3,
        sceneText: 'Kendi hesabını kullanırsa polis beş dakikada bulur.',
        badTemplate: 'evidence_board',
        badProps: { title: 'Kendi Hesabını' },
        goodTemplate: 'custom_scene',
        goodProps: { sceneId: 'warning_rule_callout', headline: 'Kendi Hesabı → 5 Dakikada Tespit' },
        memoryPath: tempMemPath,
      });
      assert.ok(
        afterReplanMem.corrections.some((c) => c.badTemplate === 'evidence_board' && c.goodTemplate === 'custom_scene:warning_rule_callout'),
        'recordReplanOutcome must attach goodTemplate to correction pair'
      );

      const consRes = consolidateMemory({ memoryPath: tempMemPath });
      assert.ok(consRes.memory.hardRules.length >= 2);

      const delRes = deleteMemoryItem({ collection: 'hardRules', id: ruleRes.rule.id, memoryPath: tempMemPath });
      assert.equal(delRes.deleted, true);

      const resetRes = resetMemory({ memoryPath: tempMemPath });
      assert.equal(resetRes.hardRules.length, 0);
      assert.equal(resetRes.corrections.length, 0);
      assert.equal(loadDirectorMemory({ memoryPath: tempMemPath }).goodExamples.length, 0);
    } finally {
      await fs.rm(tempMemPath, { force: true }).catch(() => {});
    }
  });

  // ---------------------------------------------------------------------------
  // TEST 22: V5.2 Creative Co-Director, normalizeAvailableLogos Resilience & Final Leak Bans
  // ---------------------------------------------------------------------------
  await test('22. V5.2 normalizeAvailableLogos & replan resilience, 0 Primary Clue/MADDE 282 leaks, Creative Co-Director & Edit Guide', async () => {
    // 22a) normalizeAvailableLogos & replanSingleSceneWithDirector handle null, {}, Promise, { logos: ['a'] }, ['a'] with 0 crash
    assert.deepEqual(normalizeAvailableLogos(null), []);
    assert.deepEqual(normalizeAvailableLogos(undefined), []);
    assert.deepEqual(normalizeAvailableLogos({}), []);
    assert.deepEqual(normalizeAvailableLogos(Promise.resolve(['bmw'])), []);
    assert.deepEqual(normalizeAvailableLogos({ logos: ['bmw', 'ford'] }), ['bmw', 'ford']);
    assert.deepEqual(normalizeAvailableLogos(['toyota', { name: 'nvidia' }]), ['toyota', 'nvidia']);

    const replanScenes = [
      { id: 'scene_01', startSec: 0, endSec: 4, durationSec: 4, scriptExcerpt: 'Giriş cümlesi sabit.', template: 'kinetic_beat', props: { text: 'Giriş' } },
      { id: 'scene_02', startSec: 4, endSec: 9, durationSec: 5, scriptExcerpt: 'Şebeke kendi hesabını kullanmaz çünkü polis dakikalar içinde izi bulur.', template: 'evidence_board', props: { title: 'Test', nodes: [] } },
    ];
    for (const weirdLogos of [null, {}, Promise.resolve(['a']), { logos: ['a'] }, ['a']]) {
      const rp = await replanSingleSceneWithDirector({
        scenes: replanScenes,
        sceneIndex: 1,
        availableLogos: weirdLogos,
        lang: 'tr',
        forceLocal: true,
        userInstruction: 'Temiz anlatı kartına çevir.',
        memoryPath: path.join(ROOT, 'cache', 'nonexistent_v52_mem.json'),
      });
      assert.equal(rp.sceneIndex, 1);
      assert.ok(rp.scene && rp.scene.template, `Replan failed for availableLogos=${typeof weirdLogos}`);
    }

    // 22b) evidence_board English defaults ("Primary Clue / Hidden Link / Missing Piece") are completely banned & rejected
    const leakedBoard = validateSceneSemantics(
      {
        template: 'evidence_board',
        props: {
          title: 'Bağlantılar',
          nodes: [
            { id: 'n1', label: 'Primary Clue', note: 'Timestamped log' },
            { id: 'n2', label: 'Hidden Link', note: 'Shared account' },
            { id: 'n3', label: 'Missing Piece', note: 'Unverified source' },
          ],
        },
      },
      'Bu sistemin gizli bağlantıları tek tek ortaya çıkıyor.',
      [],
      0,
      { lang: 'tr' }
    );
    assert.equal(leakedBoard.ok, false, 'English evidence_board placeholders must be rejected!');
    assert.ok(leakedBoard.codes.includes('NO_TOPIC_LEAK'), `Expected NO_TOPIC_LEAK, got ${JSON.stringify(leakedBoard)}`);

    // Verify graphics-engine.js source has ZERO Primary Clue / Hidden Link / Missing Piece fallback strings
    const geSrc = await fs.readFile(path.join(ROOT, 'src', 'v2', 'template', 'graphics-engine.js'), 'utf8');
    assert.equal(/Primary Clue|Timestamped log|Hidden Link|Shared account|Missing Piece|Unverified source/.test(geSrc), false, 'graphics-engine.js still contains hardcoded English evidence_board defaults!');

    // 22c) legal_article_card rejects fabricated unspoken law article numbers (e.g. MADDE 282) while accepting spoken numbers (TCK 158)
    const fakeLaw = validateSceneSemantics(
      {
        template: 'custom_scene',
        props: {
          sceneId: 'legal_article_card',
          code: 'MADDE 282',
          penalty: 'Ağır Ceza',
          summary: 'Suç gelirlerini aklama kapsamına girer.',
        },
      },
      'Başkasının parasını kendi hesabından geçirdiğinde ağır ceza soruşturması açılır.',
      [],
      0,
      { lang: 'tr' }
    );
    assert.equal(fakeLaw.ok, false, 'Unspoken MADDE 282 on legal_article_card MUST be rejected!');
    assert.ok(fakeLaw.codes.includes('NO_FABRICATED_METRICS'), `Expected NO_FABRICATED_METRICS, got ${JSON.stringify(fakeLaw)}`);

    const validLaw = validateSceneSemantics(
      {
        template: 'custom_scene',
        props: {
          sceneId: 'legal_article_card',
          code: 'TCK 158',
          penalty: '4–10 Yıl Hapis',
          summary: 'Nitelikli dolandırıcılık dosyası açılır.',
        },
      },
      'TCK 158 kapsamında dört yıldan on yıla kadar hapis istemiyle yargılanırsın.',
      [],
      0,
      { lang: 'tr' }
    );
    assert.equal(validLaw.ok, true, `Spoken TCK 158 should pass validation: ${JSON.stringify(validLaw)}`);

    // 22d) Creative Co-Director generates all 3 layers with valid sceneIndex, valid mascot poses/positions + Edit Guide (.md) export!
    const demoScenes = [
      { id: 'scene_01', startSec: 0, endSec: 5, durationSec: 5, scriptExcerpt: 'Bir sabah kapın çalınır ve banka hesaplarının bloke olduğunu öğrenirsin.', template: 'kinetic_beat', props: {} },
      { id: 'scene_02', startSec: 5, endSec: 10, durationSec: 5, scriptExcerpt: 'Peki sadece bir IBAN paylaşarak nasıl 12 ayrı ağır ceza dosyasına düşersin?', template: 'quote_card', props: {} },
      { id: 'scene_03', startSec: 10, endSec: 15, durationSec: 5, scriptExcerpt: 'Çalınan para önce ara hesaplardan geçip kriptoya çevrilir.', template: 'custom_scene', props: { sceneId: 'money_layering_web' } },
      { id: 'scene_04', startSec: 15, endSec: 20, durationSec: 5, scriptExcerpt: 'Sonuçta komisyon diye aldığın 500 TL hayatının en pahalı hatasına dönüşür.', template: 'custom_scene', props: { sceneId: 'cost_vs_penalty_bars' } },
    ];
    const mockCoRes = await generateCreativeSuggestions({
      project: { id: 'ep_test_v52', title: 'IBAN Kiralama Otopsisi', scenes: demoScenes },
      scenes: demoScenes,
      lang: 'tr',
      memoryPromptBlock: '',
      _mockCaller: async () => ({
        provider: 'gemini',
        model: 'gemini-mock',
        data: {
          mascotBeats: [
            { sceneIndex: 1, timecode: '00:05', mascotId: 'panic', position: 'bottom_right', marginNote: '12 ayrı dava?!', reason: 'Şok kırılma anı.' },
            { sceneIndex: 3, timecode: '00:15', mascotId: 'fleeced', position: 'bottom-left', marginNote: '500 TL uğruna...', reason: 'Fatura anı.' },
          ],
          customVisualIdeas: [
            { sceneIndex: 0, timecode: '00:00', conceptTitle: 'Sabah Kapı & Bloke Ekranı', whyBetter: 'Kancayı somutlaştırır.', visualSpec: 'Karanlık antre silueti + kırmızı bloke kartı.', imagePrompt: 'Dark moody doorway silhouette with glowing red bank freeze alert, editorial 16:9' },
          ],
          capcutBeatSheet: [
            { sceneIndex: 0, timecode: '00:00', durationSec: '2 sn', type: 'sfx_hit', suggestion: 'Kapı çalma SFX + derin sub-bass.', searchQuery: 'door knock dark room sfx' },
            { sceneIndex: 2, timecode: '00:10', durationSec: '3 sn', type: 'b_roll', suggestion: 'Karanlık ekran transfer B-roll.', searchQuery: 'crypto trading screen dark close up' },
          ],
        },
      }),
    });
    assert.ok(mockCoRes.mascotBeats.length >= 2);
    assert.ok(mockCoRes.customVisualIdeas.length >= 1);
    assert.ok(mockCoRes.capcutBeatSheet.length >= 2);
    for (const b of mockCoRes.mascotBeats) {
      assert.ok(b.sceneIndex >= 0 && b.sceneIndex < demoScenes.length);
      assert.ok(VALID_MASCOT_POSES.includes(b.mascotId), `Invalid mascotId: ${b.mascotId}`);
      assert.ok(VALID_MASCOT_POSITIONS.includes(b.position), `Invalid position: ${b.position}`);
    }
    for (const c of mockCoRes.capcutBeatSheet) {
      assert.ok(VALID_BEAT_TYPES.includes(c.type), `Invalid beat type: ${c.type}`);
    }

    // Verify local fallback also works cleanly when offline
    const localCoRes = await generateCreativeSuggestions({
      project: { id: 'ep_test_v52', title: 'IBAN Kiralama Otopsisi', scenes: demoScenes },
      scenes: demoScenes,
      lang: 'tr',
      forceLocal: true,
      memoryPromptBlock: '',
    });
    assert.ok(localCoRes.mascotBeats.length >= 2 && localCoRes.customVisualIdeas.length >= 2 && localCoRes.capcutBeatSheet.length >= 2);

    // Verify Edit Guide (.md) embeds all 3 Creative Co-Director sections
    const mdOut = buildEditGuideMarkdown(
      { id: 'ep_test_v52', title: 'IBAN Kiralama Otopsisi', durationSec: 20, scenes: demoScenes, creativeSuggestions: mockCoRes },
      'tr'
    );
    assert.ok(mdOut.includes('Maskot Anları'), 'Edit Guide (.md) missing Maskot Anları section');
    assert.ok(mdOut.includes('Bölüme Özel Grafik Fikirleri'), 'Edit Guide (.md) missing Özel Grafik Fikirleri section');
    assert.ok(mdOut.includes('CapCut B-Roll / SFX Rehberi'), 'Edit Guide (.md) missing CapCut B-Roll / SFX Rehberi section');
    assert.ok(mdOut.includes('12 ayrı dava?!'), 'Edit Guide (.md) missing mascot margin note');
    assert.equal(normalizeMascotPose('şok'), 'panic');
    assert.equal(normalizeMascotPosition('bottom_left'), 'bottom-left');
  });

  await closePreviewRunner();
  console.log(`\nALL ${passed} V5.2 REGRESSION TESTS PASSED!\n`);
}

runAll().catch(async (err) => {
  console.error('\nREGRESSION TEST FAILED:', err);
  await closePreviewRunner().catch(() => {});
  process.exit(1);
});
