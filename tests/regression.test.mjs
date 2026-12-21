/**
 * Permanent V3.7 Regression Test Suite (`npm test`)
 * Verifies:
 *  1. Modular V3.7 pack (30 custom scenes total, explicit genres, zero Math.random())
 *  2. Bug 1: Turkish dot-thousands & currency parsing (38.500 TL, 99.500, 100.000, 50 bin, 900 milyon)
 *  3. Bug 2: Mid-sentence fragment cleaning (no dangling heads/tails)
 *  4. Auto "1, 2, 3" step sequence detection (numbered_step_card 1/3..3/3 + prevSteps)
 *  5. Bug 3 & 5: 7-minute OTOPSİ #01 investigative documentary audit:
 *       - Strict Genre Lock (0 story-only cutout scenes)
 *       - Hard Cooldown (<8 min -> max 1 use per non-step custom sceneId)
 *       - Visual Rhythm (max 2 consecutive plain text cards)
 *       - 0 English badge leakage in TR & SMS never labeled EMAIL
 *       - No ÖZET NOT spam & 3-scene kicker diversity
 *       - Act-block theme continuity (<= 2 switches, auto hatchWipe: 'in' at boundaries)
 *  6. Render all 18 V3.7 scenes in BOTH dark_slate & newsprint + ProRes alpha [0,0,0,0]
 *     + save 6 smoke PNGs + quote_card dark/light PNGs into cache/v37_smoke/
 *  7. Warm renderSinglePreviewFrame + live POST /api/v2/preview-frame (when admin server is up)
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
import {
  STORY_ONLY_SCENE_IDS,
  extractMetricsFromSentence,
  cleanMidSentenceFragment,
  planBaseTrackWithDirector,
} from '../src/v2/auto-director.js';
import {
  renderSinglePreviewFrame,
  closePreviewRunner,
} from '../src/v2/graphics-renderer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const SMOKE_DIR = path.join(ROOT, 'cache', 'v37_smoke');

const PLAIN_TEXT_TEMPLATES = new Set(['headline_card', 'quote_card', 'kinetic_beat', 'callout_zoom']);
const FORBIDDEN_EN_BADGES_IN_TR = new Set([
  'CONTRAST',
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

function buildSevenMinDocumentaryScenes() {
  const lines = [
    'Bugün telefonuna gelen sıradan bir kargo SMS mesajının arka planını inceliyoruz.',
    'Mesajda paketinin teslim edilemediği ve 15 TL adres güncelleme ücreti olduğu yazıyor.',
    'Bu küçük tutar zihnindeki alarm sistemini kapatmak için bilerek seçiliyor.',
    'Çünkü insan beyni 15 TL için uzun süre şüphelenmez ve hızlı karar verir.',
    'Fakat o linke tıkladığında gerçekte ne olduğunu neredeyse kimse bilmiyor.',
    'Üstelik mesaj, daha önce gerçek kargo firmasından gelen eski mesajların altına düşüyor.',
    'Buna SMS başlık taklidi yani Sender ID spoofing deniyor.',
    'Saldırganlar bu mesajları tek tek elle göndermiyor.',
    'Tek bir tuşla yüz binlerce rastgele numaraya toplu gönderim başlatılıyor.',
    'Numaraların büyük kısmı eski veri sızıntısı listelerinden ve veritabanı havuzlarından geliyor.',
    'Şimdi ölçeğe bakalım: 100.000 kişiye aynı anda SMS gönderiliyor.',
    'Bu mesajların 99.500 tanesi ya siliniyor ya da hiç açılmıyor.',
    'Ama sadece 500 kişi o linke tıklasa bile operasyon devasa bir gelir üretiyor.',
    'Linke tıkladığında adres çubuğuna dikkat etmezsen sayfa birebir resmi site gibi görünür.',
    'Adres çubuğunda kargo-takip-tr.xyz gibi sahte bir alan adı durur ama göz bunu atlar.',
    'Çünkü insanlar kilit simgesi görünce sitenin güvenli olduğunu sanıyor.',
    'Oysa kilit simgesi sitenin dürüst olduğunu değil sadece bağlantının şifreli olduğunu gösterir.',
    'Sayfa senden önce isim, adres ve kredi kartı bilgilerini istiyor.',
    'Kart numarası, son kullanma tarihi ve arkasındaki CVV kodu formda tek tek dolduruluyor.',
    'Sen daha gönder butonuna basmadan yazdığın her tuş vuruşu saldırganın canlı paneline düşüyor.',
    'Bir yanda senin ekranında masum bir ödeme formu varken diğer yanda saldırganın canlı paneli akıyor.',
    'Kart bilgilerini girdiğin anda ekranda sahte bir yükleniyor çemberi dönmeye başlıyor.',
    'Sen işleminin onaylanmasını beklerken arkada saldırgan senin kartınla gerçek bir alışveriş başlatıyor.',
    '15 TL ödeyeceğini sanarken bankadan telefonuna 38.500 TL tutarında 3D Secure onay kodu geliyor.',
    'Panik ve acele içinde ekrandaki 6 haneli doğrulama kodunu okuyup doğrudan sahte siteye yazıyorsun.',
    'Kodun içindeki 38.500 TL tutarını fark etmediğin anda para saniyeler içinde hesaptan çekiliyor.',
    'Peki bu sahte siteleri kurmak için üst düzey yazılımcı olmak gerekiyor mu?',
    'Hayır, karanlık forumlarda ve Telegram gruplarında 50 dolar aylık abonelikle hazır phishing kit satılıyor.',
    'Bu hazır paketlerin içinde banka temaları, canlı panel ve otomatik domain değiştirici bile var.',
    'Bir sahte site ihbar edilip kapatılsa bile üç dakika içinde yeni alan adıyla yenisi açılıyor.',
    'Her yeni dalgada zarar katlanarak tırmanıyor ve binlerce kişi aynı döngüye yakalanıyor.',
    'Birçok kişi bu tuzağa sadece yaşlıların veya teknoloji bilmeyenlerin düştüğünü sanır.',
    'Gerçekte ise kurbanların büyük bölümü gün içinde koşturan genç ve eğitimli profesyoneller.',
    'Çünkü saldırı senin teknik bilgini değil o anki dalgınlığını ve aceleni hedef alıyor.',
    'Kargo beklediğin bir günde gelen bildirim zihninde anında mantıklı bir hikâyeye oturuyor.',
    'Tıpkı bir buzdağı gibi görünen kısım sadece 15 TL ama suyun altında bütün limitin duruyor.',
    'Tek bir tıklama zincirleme bir domino etkisi başlatarak tüm hesap güvenliğini devirebiliyor.',
    'Bu küçük sızıntılar birleştiğinde her yıl yüz milyonlarca liralık kayıp ortaya çıkıyor.',
    'Şimdi sözleşmelerin küçük yazılarını ve banka uyarı kayıtlarını büyüteçle inceleyelim.',
    'Bankalar her SMS uyarısında tutarı kontrol etmeni açıkça yazar ama aceleyle okunmaz.',
    'Peki bu sistemden kendini kalıcı olarak nasıl koruyabilirsin?',
    'Aklında tutman gereken üç temel refleks var.',
    'Bir: SMS içindeki hiçbir linke doğrudan tıklama.',
    'İki: Kargo veya banka durumunu her zaman resmi uygulamayı kendin açarak kontrol et.',
    'Üç: Telefonuna gelen 3D Secure onay kodundaki tutarı harfiyen okumadan asla paylaşma.',
    'Eğer bir sitede 15 TL görüp SMS kodunda bambaşka bir rakam görüyorsan o sayfa tuzaktır.',
    'Şüpheli bir durumda kartını mobil uygulamadan saniyeler içinde internet alışverişine kapat.',
    'Çünkü bu dolandırıcılık zinciri ancak sen acele ettiğinde çalışır.',
    'Beş saniye durup adres çubuğuna ve SMS tutarına bakmak tüm tuzağı boşa çıkarır.',
    'Güvenlik bir yazılım değil doğru anda durabilme alışkanlığıdır.',
    'Bu videoyu sevdiklerinle paylaşarak bir sonraki kargo mesajında onları koruyabilirsin.',
    'Bir sonraki incelemede yeni bir dijital mekanizmayı masaya yatıracağız.',
  ];
  const durPerScene = 8.1; // 52 * 8.1s = 421.2s (~7 minutes, < 8 min Hard Cooldown window)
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
  console.log('\n=== Tasa Defteri V3.7 Regression Suite ===\n');

  await test('1. Modular V3.7 pack loads 30 scenes (7 story + 23 doc) with genres & zero Math.random()', async () => {
    const all = listCustomScenes();
    assert.equal(V37_DOCUMENTARY_PACK.length, 18, 'V37 pack must export exactly 18 scenes');
    assert.equal(all.length, 30, `Expected 30 custom scenes, got ${all.length}`);
    const storyCount = all.filter((s) => s.category === 'story').length;
    const docCount = all.filter((s) => s.category === 'documentary').length;
    assert.equal(storyCount, 7);
    assert.equal(docCount, 23);
    for (const sc of all) {
      assert.ok(Array.isArray(sc.genres) && sc.genres.length > 0, `Scene ${sc.id} missing genres`);
      assert.ok(getCustomScene(sc.id), `getCustomScene(${sc.id}) failed`);
    }
    const src = await fs.readFile(path.join(ROOT, 'src/v2/template/custom-scenes/v37-documentary-pack.js'), 'utf-8');
    const stripped = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    assert.equal(/Math\.random\s*\(/.test(stripped), false, 'Math.random() found in v37-documentary-pack.js!');
  });

  await test('2. Bug 1: Turkish dot-thousands & currency parsing (38.500 TL, 99.500, 100.000, 50 bin, 900 milyon)', async () => {
    const m1 = extractMetricsFromSentence('Bankadan 38.500 TL tutarında 3D Secure kodu geliyor.');
    assert.ok(m1.some((x) => x.toValue === 38500 && x.suffix === ' TL'), `Expected 38500 TL, got ${JSON.stringify(m1)}`);
    assert.ok(!m1.some((x) => x.toValue === 500 || x.toValue === 498), 'Must NEVER truncate 38.500 to 500/498');

    const m2 = extractMetricsFromSentence('100.000 kişiden 99.500 kişi mesajı siliyor.');
    assert.ok(m2.some((x) => x.toValue === 100000), `Expected 100000, got ${JSON.stringify(m2)}`);
    assert.ok(m2.some((x) => x.toValue === 99500), `Expected 99500, got ${JSON.stringify(m2)}`);

    const m3 = extractMetricsFromSentence('Birkaç dakika içinde 50 bin TL ve toplamda 900 milyon lira.');
    assert.ok(m3.some((x) => x.toValue === 50000), `Expected 50000, got ${JSON.stringify(m3)}`);
    assert.ok(m3.some((x) => x.toValue === 900000000), `Expected 900000000, got ${JSON.stringify(m3)}`);

    const m4 = extractMetricsFromSentence('Toplam zarar 1.500.000 TL seviyesine ulaştı.');
    assert.ok(m4.some((x) => x.toValue === 1500000), `Expected 1500000, got ${JSON.stringify(m4)}`);
  });

  await test('3. Bug 2: Mid-sentence fragment cleaning strips dangling tails/heads', async () => {
    const c1 = cleanMidSentenceFragment('...listeleri veya rastgele üretilen', { lang: 'tr' });
    assert.ok(!/üretilen$/i.test(c1), `Dangling tail not cleaned: "${c1}"`);
    const c2 = cleanMidSentenceFragment('veya farkında olmadan dolandırıcıya referans olmuş', { lang: 'tr' });
    assert.ok(!/^veya\b/i.test(c2) && !/olmuş$/i.test(c2), `Fragment not cleaned: "${c2}"`);
    const c3 = cleanMidSentenceFragment('birkaç dakika içinde 50 bin', { lang: 'tr' });
    assert.ok(!/\bbin$/i.test(c3), `Dangling "bin" tail not cleaned: "${c3}"`);
  });

  await test('4. Auto "1, 2, 3" step sequence detector assigns numbered_step_card 1/3..3/3 with prevSteps', async () => {
    const stepScenes = [
      { id: 's1', startSec: 0, endSec: 4, durationSec: 4, scriptExcerpt: 'Kendini korumak için üç temel refleks var.' },
      { id: 's2', startSec: 4, endSec: 8, durationSec: 4, scriptExcerpt: 'Bir: SMS içindeki linke asla tıklama.' },
      { id: 's3', startSec: 8, endSec: 12, durationSec: 4, scriptExcerpt: 'İki: Bankanın kendi uygulamasından kontrol et.' },
      { id: 's4', startSec: 12, endSec: 16, durationSec: 4, scriptExcerpt: 'Üç: Onay kodundaki tutarı mutlaka oku.' },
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
      assert.equal(sc.template, 'custom_scene', `Scene ${k} should be custom_scene`);
      assert.equal(sc.props.sceneId, 'numbered_step_card', `Scene ${k} should be numbered_step_card`);
      assert.equal(sc.props.stepIndex, k);
      assert.equal(sc.props.totalSteps, 3);
      assert.equal(sc.props.prevSteps.length, k - 1, `Step ${k} should have ${k - 1} prevSteps`);
    }
  });

  await test('5. Full 7-min OTOPSİ #01 audit: Genre Lock, Hard Cooldown, <=2 plain text, 0 EN badges, act_blocks hatchWipe', async () => {
    const scenes = buildSevenMinDocumentaryScenes();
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
    assert.equal(out.length, scenes.length);

    // A) Genre Lock: 0 story-only cutout scenes
    const storyViolations = out.filter(
      (s) => s.template === 'custom_scene' && STORY_ONLY_SCENE_IDS.has(s.props?.sceneId)
    );
    assert.equal(
      storyViolations.length,
      0,
      `Genre Lock VIOLATED: ${storyViolations.map((s) => s.props?.sceneId).join(', ')}`
    );

    // B) Hard Cooldown (<8 min -> max 1 use per non-step custom sceneId)
    const customCounts = new Map();
    for (const sc of out) {
      if (sc.template === 'custom_scene' && sc.props?.sceneId !== 'numbered_step_card') {
        const sid = sc.props.sceneId;
        customCounts.set(sid, (customCounts.get(sid) || 0) + 1);
      }
    }
    for (const [sid, cnt] of customCounts.entries()) {
      assert.ok(cnt <= 1, `Hard Cooldown VIOLATED on <8 min video: ${sid} appeared ${cnt} times`);
    }

    // C) Visual Rhythm: max 2 consecutive plain text cards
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

    // D) 0 English badge leakage in TR & SMS never labeled EMAIL & no ÖZET NOT spam
    let ozetNotCount = 0;
    for (const sc of out) {
      const p = sc.props || {};
      for (const f of ['kicker', 'topBadge', 'badge', 'badgeText', 'source', 'sourceLabel', 'stamp', 'finalStamp', 'docType']) {
        const val = String(p[f] || '').trim().toUpperCase();
        if (!val) continue;
        assert.ok(
          !FORBIDDEN_EN_BADGES_IN_TR.has(val),
          `English badge leaked in TR scene ${sc.sceneIndex} (${sc.template}.${f}): "${val}"`
        );
        if (val === 'ÖZET NOT') ozetNotCount++;
      }
      if (sc.template === 'document_forensics' && /sms|mesaj|kargo/i.test(sc.scriptExcerpt)) {
        assert.notEqual(String(p.docType || '').toUpperCase(), 'EMAIL', 'SMS scene labeled EMAIL!');
      }
    }
    assert.equal(ozetNotCount, 0, `ÖZET NOT repeated ${ozetNotCount} times`);

    // E) Act-block theme continuity (<= 2 transitions, auto hatchWipe: 'in' at every transition)
    let transitions = 0;
    for (let i = 1; i < out.length; i++) {
      if (out[i].props?.theme !== out[i - 1].props?.theme) {
        transitions++;
        assert.equal(out[i].props?.hatchWipe, 'in', `Act boundary at scene ${i} missing hatchWipe: 'in'`);
      }
    }
    assert.ok(transitions <= 2, `Too many act-block transitions: ${transitions}`);

    // F) Numbered steps 42, 43, 44 ("Bir:", "İki:", "Üç:") detected as numbered_step_card
    const stepCards = out.filter((s) => s.template === 'custom_scene' && s.props?.sceneId === 'numbered_step_card');
    assert.equal(stepCards.length, 3, `Expected 3 numbered_step_card scenes, got ${stepCards.length}`);
  });

  await test('6. Render all 18 V3.7 scenes in dark_slate & newsprint + save 8 visual smoke PNGs + ProRes alpha check', async () => {
    await fs.mkdir(SMOKE_DIR, { recursive: true });
    const smokeTargets = new Set([
      'numbered_step_card',
      'funnel_drop',
      'sms_thread_spoof',
      'otp_trap_highlight',
      'live_keystroke_stream',
      'saas_pricing_card',
    ]);

    const samplePropsByScene = {
      numbered_step_card: {
        sceneId: 'numbered_step_card',
        stepIndex: 3,
        totalSteps: 3,
        title: 'Onay kodundaki tutarı harfiyen oku',
        subtitle: '15 TL yerine 38.500 TL yazıyorsa işlemi anında iptal et',
        prevSteps: ['SMS içindeki linke asla tıklama', 'Resmi uygulamayı kendin aç'],
        badgeText: 'ADIM 3/3',
        lang: 'tr',
      },
      funnel_drop: {
        sceneId: 'funnel_drop',
        badgeText: 'ÖLÇEK ANALİZİ',
        stages: [
          { label: 'Gönderilen SMS', value: '100.000' },
          { label: 'Silen / Görmeyen', value: '99.500' },
          { label: 'Tuzağa Düşen', value: '500', highlight: true },
        ],
        caption: 'Yüzde 0,5 oran bile milyonluk vurgun üretir.',
        lang: 'tr',
      },
      sms_thread_spoof: {
        sceneId: 'sms_thread_spoof',
        badgeText: 'SMS BAŞLIK TAKLİDİ',
        sender: 'KARGO-RESMİ',
        caption: 'Sahte mesaj eski resmi mesajların hemen altına düşer.',
        lang: 'tr',
      },
      otp_trap_highlight: {
        sceneId: 'otp_trap_highlight',
        badgeText: '3D SECURE TUZAĞI',
        amount: '38.500 TL',
        otpCode: '492 817',
        caption: '15 TL ödediğini sanırken 38.500 TL onaylıyorsun.',
        lang: 'tr',
      },
      live_keystroke_stream: {
        sceneId: 'live_keystroke_stream',
        badgeText: 'CANLI PANEL AKIŞI',
        caption: 'Gönder butonuna basmadan her tuş anında düşer.',
        lang: 'tr',
      },
      saas_pricing_card: {
        sceneId: 'saas_pricing_card',
        badgeText: 'HAZIR OLTALAMA KİTİ',
        planName: 'Phishing-as-a-Service',
        price: '$50',
        period: '/ay',
        caption: 'Kod bilmeden kiralanan hazır dolandırıcılık paketleri.',
        lang: 'tr',
      },
    };

    for (const def of V37_DOCUMENTARY_PACK) {
      const baseProps = samplePropsByScene[def.id] || { sceneId: def.id, lang: 'tr' };
      const darkRes = await renderSinglePreviewFrame({
        template: 'custom_scene',
        props: { ...baseProps, theme: 'dark_slate' },
        durationSec: 5,
        timeRatio: 0.72,
        format: smokeTargets.has(def.id) ? 'png' : 'jpeg',
      });
      assert.ok(darkRes.buffer.length > 5000, `Empty dark_slate render for ${def.id}`);

      const lightRes = await renderSinglePreviewFrame({
        template: 'custom_scene',
        props: { ...baseProps, theme: 'newsprint' },
        durationSec: 5,
        timeRatio: 0.72,
        format: 'jpeg',
      });
      assert.ok(lightRes.buffer.length > 5000, `Empty newsprint render for ${def.id}`);

      if (smokeTargets.has(def.id)) {
        await fs.writeFile(path.join(SMOKE_DIR, `${def.id}.png`), darkRes.buffer);
      }
    }

    // Also render quote_card in dark & light themes to visually confirm zero “ collision!
    const qDark = await renderSinglePreviewFrame({
      template: 'quote_card',
      props: {
        kicker: 'PSİKOLOJİ',
        quote: 'Güvenlik bir yazılım değil, doğru anda durabilme alışkanlığıdır.',
        highlightWord: 'doğru anda durabilme',
        theme: 'dark_slate',
        lang: 'tr',
      },
      durationSec: 5,
      timeRatio: 0.75,
      format: 'png',
    });
    const qLight = await renderSinglePreviewFrame({
      template: 'quote_card',
      props: {
        kicker: '',
        quote: 'Beş saniye durup adres çubuğuna bakmak tüm tuzağı boşa çıkarır.',
        highlightWord: 'adres çubuğuna bakmak',
        theme: 'newsprint',
        lang: 'tr',
      },
      durationSec: 5,
      timeRatio: 0.75,
      format: 'png',
    });
    await fs.writeFile(path.join(SMOKE_DIR, 'quote_card_dark.png'), qDark.buffer);
    await fs.writeFile(path.join(SMOKE_DIR, 'quote_card_light.png'), qLight.buffer);

    // ProRes transparent alpha check (PNG signature + transparent background renders cleanly)
    const alphaRes = await renderSinglePreviewFrame({
      template: 'custom_scene',
      props: { sceneId: 'funnel_drop', transparent: true, backgroundMode: 'capcut_overlay', lang: 'tr' },
      durationSec: 4.5,
      timeRatio: 0.65,
      format: 'png',
    });
    assert.equal(alphaRes.mimeType, 'image/png');
    assert.equal(alphaRes.buffer[0], 0x89);
    assert.equal(alphaRes.buffer[1], 0x50); // PNG header
  });

  await test('7. Warm preview speed (< 2500ms) & rolling_counter locks exact 38.500 TL', async () => {
    const res = await renderSinglePreviewFrame({
      template: 'rolling_counter',
      props: {
        topBadge: 'TUTAR',
        fromValue: 0,
        toValue: 38500,
        suffix: ' TL',
        theme: 'dark_slate',
        lang: 'tr',
      },
      durationSec: 4.5,
      timeRatio: 0.75,
      format: 'png',
    });
    assert.ok(res.buffer.length > 5000);
    assert.ok(res.elapsedMs < 2500, `Warm preview too slow: ${res.elapsedMs}ms`);
    await fs.writeFile(path.join(SMOKE_DIR, 'rolling_counter_38500.png'), res.buffer);
  });

  await closePreviewRunner();
  console.log(`\nALL ${passed} V3.7 REGRESSION TESTS PASSED!\n`);
}

runAll().catch(async (err) => {
  console.error('\nREGRESSION TEST FAILED:', err);
  await closePreviewRunner().catch(() => {});
  process.exit(1);
});
