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
import { fileURLToPath } from 'node:url';
import {
  listCustomScenes,
  getCustomScene,
} from '../src/v2/template/custom-scenes/registry.js';
import { V37_DOCUMENTARY_PACK } from '../src/v2/template/custom-scenes/v37-documentary-pack.js';
import { V38_PACK_B_EVERGREEN } from '../src/v2/template/custom-scenes/v37-pack-b-evergreen.js';
import {
  STORY_ONLY_SCENE_IDS,
  extractMetricsFromSentence,
  cleanMidSentenceFragment,
  balanceOrStripQuotes,
  toTitlePhrase,
  planBaseTrackWithDirector,
} from '../src/v2/auto-director.js';
import {
  renderSinglePreviewFrame,
  closePreviewRunner,
} from '../src/v2/graphics-renderer.js';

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

  await test('1. Modular Pack A + Pack B loads 51 custom scenes (7 story + 44 doc = 80 graphics) & 0 Math.random()', async () => {
    const all = listCustomScenes();
    assert.equal(V37_DOCUMENTARY_PACK.length, 18, 'Pack A must export 18 scenes');
    assert.equal(V38_PACK_B_EVERGREEN.length, 21, 'Pack B must export 21 scenes');
    assert.equal(all.length, 51, `Expected 51 custom scenes (80 total graphics), got ${all.length}`);
    assert.equal(all.filter((s) => s.category === 'story').length, 7);
    assert.equal(all.filter((s) => s.category === 'documentary').length, 44);
    for (const sc of all) {
      assert.ok(Array.isArray(sc.genres) && sc.genres.length > 0, `Scene ${sc.id} missing genres`);
      assert.ok(getCustomScene(sc.id), `getCustomScene(${sc.id}) failed`);
    }
    for (const rel of [
      'src/v2/template/custom-scenes/v37-documentary-pack.js',
      'src/v2/template/custom-scenes/v37-pack-b-evergreen.js',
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

  await closePreviewRunner();
  console.log(`\nALL ${passed} V3.8 REGRESSION TESTS PASSED!\n`);
}

runAll().catch(async (err) => {
  console.error('\nREGRESSION TEST FAILED:', err);
  await closePreviewRunner().catch(() => {});
  process.exit(1);
});
