/**
 * V3.8 Pack B — +21 Evergreen Documentary, Economy, Systems, Psychology & Evidence Scenes
 * Loaded cleanly via registerCustomScenePack() in registry.js — zero bloat inside graphics-engine.js.
 *
 * Rules:
 * - 100% deterministic (t, dur, seed) — NEVER use Math.random().
 * - Full Dark Slate (#121316) + Newsprint (#F2EFE9) + ProRes 4444 alpha [0,0,0,0] support.
 * - Uses local Newsreader / IBM Plex Sans / IBM Plex Mono + Rough.js + illustrative-fx.
 * - Explicit `genres: ['documentary']` metadata for strict Genre Lock.
 */

function fmt(text, h) {
  const clean = h.cleanDisplayText(text || '');
  if (!clean) return '';
  return typeof h.formatNumbersInText === 'function'
    ? h.formatNumbersInText(clean, h.isTr ? 'tr' : 'en')
    : clean;
}

function capFirst(text, isTr = false) {
  const s = String(text || '').trim();
  if (!s) return '';
  return s.replace(/^([^a-zA-ZçğıöşüÇĞİÖŞÜ]*)([a-zçğıöşü])/, (_, pre, ch) => {
    const loc = isTr || /[çğıöşüÇĞİÖŞÜ]/.test(s) ? 'tr-TR' : 'en-US';
    return `${pre}${ch.toLocaleUpperCase(loc)}`;
  });
}

function up(text, isTr = false) {
  const s = String(text || '');
  if (!s) return '';
  // Preserve English technical terms like PHISHING / WEBSOCKET / SMS without dotted İ corruption
  if (!/[çğıöşüÇĞİÖŞÜ]/.test(s) && /\b(phishing|websocket|saas|proxy|otp|cvv|sms|url|https|api)\b/i.test(s)) {
    return s.toUpperCase();
  }
  return s.toLocaleUpperCase(isTr ? 'tr-TR' : 'en-US');
}

function drawCap(ctx, caption, yPos, th, h, alpha = 1) {
  const clean = capFirst(fmt(caption, h), h.isTr);
  if (!clean || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const fs = h.fitFontSize(clean, 1480, 40, 24, 600, 'display');
  ctx.font = h.fontSpec('display', fs, 600);
  ctx.fillStyle = th.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(clean, 960, yPos);
  ctx.restore();
}

function drawBadge(ctx, text, x, y, th, h, color = null, alpha = 1) {
  const clean = fmt(text, h);
  if (!clean || alpha <= 0.01) return;
  const lbl = up(clean, h.isTr);
  const accent = color || th.accent;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = h.fontSpec('mono', 19, 600);
  const w = Math.min(580, Math.max(120, ctx.measureText(lbl).width + 44));
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - 20, w, 40, 999);
  ctx.fillStyle = th.isLight ? 'rgba(20,21,24,0.06)' : 'rgba(229,169,60,0.12)';
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(lbl, x, y + 1);
  ctx.restore();
}

function cardSurface(ctx, x, y, w, hCard, r, th, borderOverride = null) {
  ctx.save();
  ctx.shadowColor = th.isLight ? 'rgba(20,21,24,0.14)' : 'rgba(0,0,0,0.44)';
  ctx.shadowBlur = th.isLight ? 24 : 34;
  ctx.shadowOffsetY = 12;
  ctx.beginPath();
  ctx.roundRect(x, y, w, hCard, r);
  ctx.fillStyle = th.cardFill;
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(x, y, w, hCard, r);
  ctx.strokeStyle = borderOverride || th.cardBorder;
  ctx.lineWidth = borderOverride ? 2.6 : 2;
  ctx.stroke();
}

function wrapLines(ctx, text, maxW, maxLines = 3) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let cur = words[0];
  for (let i = 1; i < words.length; i++) {
    const test = `${cur} ${words[i]}`;
    if (ctx.measureText(test).width <= maxW) {
      cur = test;
    } else {
      lines.push(cur);
      cur = words[i];
      if (lines.length >= maxLines - 1) {
        lines.push(words.slice(i).join(' '));
        return lines.slice(0, maxLines);
      }
    }
  }
  lines.push(cur);
  return lines.slice(0, maxLines);
}

function drawArrowHead(ctx, x, y, angle, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-size, -size * 0.55);
  ctx.lineTo(-size, size * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export const V38_PACK_B_EVERGREEN = [
  // ==========================================================================
  // A) ECONOMY, MONEY FLOW & BREAKDOWN (6 scenes)
  // ==========================================================================

  // 1. revenue_split_chain
  {
    id: 'revenue_split_chain',
    label: 'Revenue & Risk Split Chain',
    labelTr: 'Gelir & Risk Paylaşım Zinciri',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: 'One side collects steady rent; the other takes the risk.',
    defaultCaptionTr: 'Biri sabit kira alır, diğeri tüm saha riskini üstlenir.',
    defaultBadge: 'REVENUE SPLIT',
    defaultBadgeTr: 'GELİR PAYLAŞIMI',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const intro = h.enterBlock(t, 0.04, 0.36, 18);
      const badge = props.badgeText || (isTr ? 'GELİR & RİSK PAYLAŞIMI' : 'REVENUE & RISK SPLIT');
      const leftTitle = fmt(props.leftTitle || (isTr ? 'Yazılımcı / Platform' : 'Kit Developer / Platform'), h);
      const leftDetail = fmt(props.leftDetail || (isTr ? 'Aylık Kira · Komisyon Payı' : 'Monthly Rent · Fee Share'), h);
      const leftTag = fmt(props.leftTag || (isTr ? 'DÜŞÜK RİSK' : 'LOW RISK'), h);
      const rightTitle = fmt(props.rightTitle || (isTr ? 'Saha / Operatör' : 'Field Operator'), h);
      const rightDetail = fmt(props.rightDetail || (isTr ? 'Canlı İşlem · Doğrudan Temas' : 'Live Execution · Direct Exposure'), h);
      const rightTag = fmt(props.rightTag || (isTr ? 'YÜKSEK RİSK' : 'HIGH RISK'), h);
      const flowLabel = fmt(props.flowLabel || (isTr ? 'KİRA & KÂR PAYI AKIŞI' : 'FEE & PROFIT STREAM'), h);

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, badge, 960, 128, th, h, th.accent, 1);

      const cw = 540;
      const ch = 410;
      const y = 260 + intro.y;
      const lx = 170;
      const rx = 1920 - 170 - cw;
      const midY = y + ch / 2;

      // Left low-risk steady card
      const lIn = h.enterBlock(t, 0.1, 0.38, 18);
      ctx.save();
      ctx.globalAlpha = lIn.alpha;
      cardSurface(ctx, lx, y + lIn.y, cw, ch, 24, th, th.accent);
      if (rc) {
        rc.rectangle(lx + 10, y + lIn.y + 10, cw - 20, ch - 20, {
          stroke: th.accent, strokeWidth: 2, roughness: 1.15, seed: h.seed + 101,
        });
      }
      drawBadge(ctx, leftTag, lx + 148, y + lIn.y + 62, th, h, '#22C55E', 1);
      ctx.font = h.fontSpec('display', h.fitFontSize(leftTitle, cw - 80, 42, 28, 700, 'display'), 700);
      ctx.fillStyle = th.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(leftTitle, lx + 44, y + lIn.y + 178);
      ctx.font = h.fontSpec('body', 24, 500);
      ctx.fillStyle = th.muted;
      ctx.fillText(leftDetail, lx + 44, y + lIn.y + 244);
      // Steady bar indicator
      ctx.fillStyle = th.isLight ? 'rgba(34,197,94,0.14)' : 'rgba(34,197,94,0.16)';
      ctx.beginPath();
      ctx.roundRect(lx + 44, y + lIn.y + 308, cw - 88, 52, 12);
      ctx.fill();
      ctx.font = h.fontSpec('mono', 20, 600);
      ctx.fillStyle = '#22C55E';
      ctx.fillText(isTr ? '● SABİT NAKİT AKIŞI' : '● STEADY CASHFLOW', lx + 64, y + lIn.y + 334);
      ctx.restore();

      // Right high-risk operator card
      const rIn = h.enterBlock(t, 0.24, 0.38, 18);
      ctx.save();
      ctx.globalAlpha = rIn.alpha;
      cardSurface(ctx, rx, y + rIn.y, cw, ch, 24, th, th.danger);
      if (rc) {
        rc.rectangle(rx + 10, y + rIn.y + 10, cw - 20, ch - 20, {
          stroke: th.danger, strokeWidth: 2.2, roughness: 1.25, seed: h.seed + 113,
        });
      }
      drawBadge(ctx, rightTag, rx + 148, y + rIn.y + 62, th, h, th.danger, 1);
      ctx.font = h.fontSpec('display', h.fitFontSize(rightTitle, cw - 80, 42, 28, 700, 'display'), 700);
      ctx.fillStyle = th.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(rightTitle, rx + 44, y + rIn.y + 178);
      ctx.font = h.fontSpec('body', 24, 500);
      ctx.fillStyle = th.muted;
      ctx.fillText(rightDetail, rx + 44, y + rIn.y + 244);
      ctx.fillStyle = th.isLight ? 'rgba(217,56,41,0.12)' : 'rgba(217,56,41,0.18)';
      ctx.beginPath();
      ctx.roundRect(rx + 44, y + rIn.y + 308, cw - 88, 52, 12);
      ctx.fill();
      ctx.font = h.fontSpec('mono', 20, 600);
      ctx.fillStyle = th.danger;
      ctx.fillText(isTr ? '▲ HUKUKİ & SAHA RİSKİ' : '▲ DIRECT LEGAL RISK', rx + 64, y + rIn.y + 334);
      ctx.restore();

      // Middle animated cash flow bridge (Right -> Left money flow + Left -> Right tool flow)
      const bridgeP = h.drawStroke(t, 0.32, 0.45);
      const x1 = lx + cw + 22;
      const x2 = rx - 22;
      if (rc && bridgeP > 0.02) {
        const topLine = rc.generator.line(x1, midY - 34, x2, midY - 34, { stroke: th.accent, strokeWidth: 3.2, roughness: 1.1, seed: h.seed + 121 });
        h.drawOnDrawable(ctx, rc, topLine, bridgeP, { stroke: th.accent, strokeWidth: 3.2 });
        const botLine = rc.generator.line(x2, midY + 34, x1, midY + 34, { stroke: '#22C55E', strokeWidth: 3.2, roughness: 1.1, seed: h.seed + 127 });
        h.drawOnDrawable(ctx, rc, botLine, bridgeP, { stroke: '#22C55E', strokeWidth: 3.2 });
      }
      if (bridgeP > 0.85) {
        drawArrowHead(ctx, x2 + 4, midY - 34, 0, 14, th.accent);
        drawArrowHead(ctx, x1 - 4, midY + 34, Math.PI, 14, '#22C55E');
      }
      // Flowing coins/dots
      for (let k = 0; k < 3; k++) {
        const ph = (t * 0.9 + k * 0.33) % 1;
        const dxTop = h.lerp(x1 + 16, x2 - 16, ph);
        const dxBot = h.lerp(x2 - 16, x1 + 16, ph);
        ctx.fillStyle = th.accent;
        ctx.beginPath();
        ctx.arc(dxTop, midY - 34, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#22C55E';
        ctx.beginPath();
        ctx.arc(dxBot, midY + 34, 7, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.font = h.fontSpec('mono', 17, 600);
      ctx.fillStyle = th.muted;
      ctx.textAlign = 'center';
      ctx.fillText(isTr ? 'HAZIR YAZILIM ⟶' : 'SOFTWARE KIT ⟶', 960, midY - 62);
      ctx.fillStyle = '#22C55E';
      ctx.fillText(`⟵ ${up(flowLabel, isTr)}`, 960, midY + 66);

      ctx.restore();
      const cap = props.caption !== undefined ? props.caption : (isTr ? 'Biri sabit kira alır, diğeri tüm saha riskini üstlenir.' : 'One side collects steady rent; the other takes the risk.');
      drawCap(ctx, cap, 875, th, h, h.enterBlock(t, 0.35, 0.36, 12).alpha);
    },
  },

  // 2. donut_breakdown
  {
    id: 'donut_breakdown',
    label: 'Editorial Donut Breakdown',
    labelTr: 'Halka Dağılım Grafiği',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: 'A tiny slice is enough to sustain the whole system.',
    defaultCaptionTr: 'Küçük bir dilim bile tüm sistemi ayakta tutmaya yeter.',
    defaultBadge: 'BREAKDOWN',
    defaultBadgeTr: 'DAĞILIM ANALİZİ',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const intro = h.enterBlock(t, 0.04, 0.36, 16);
      const badge = props.badgeText || (isTr ? 'DAĞILIM ANALİZİ' : 'SHARE BREAKDOWN');
      const slices = Array.isArray(props.slices) && props.slices.length >= 2
        ? props.slices.slice(0, 4)
        : isTr
          ? [
              { label: 'Silen / Görmeyen', value: 72, color: th.barMuted || '#4B5563' },
              { label: 'Şüphelenip Kapatan', value: 23, color: th.accent },
              { label: 'Tuzağa Düşen', value: 5, color: th.danger, highlight: true },
            ]
          : [
              { label: 'Ignored / Deleted', value: 72, color: th.barMuted || '#4B5563' },
              { label: 'Closed Early', value: 23, color: th.accent },
              { label: 'Compromised', value: 5, color: th.danger, highlight: true },
            ];
      const total = slices.reduce((a, b) => a + Math.max(0.1, Number(b.value) || 0), 0) || 100;
      const centerMetric = fmt(props.centerValue || (isTr ? '%100' : '100%'), h);
      const centerSub = fmt(props.centerLabel || (isTr ? 'TOPLAM HACİM' : 'TOTAL VOLUME'), h);

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, badge, 960, 118, th, h, th.accent, 1);

      const cx = 760;
      const cy = 505 + intro.y;
      const outerR = 248;
      const innerR = 148;
      const sweepP = h.clamp01((t - 0.1) / 0.85);
      const easedSweep = 1 - Math.pow(1 - sweepP, 3);

      let startAngle = -Math.PI / 2;
      const palette = [th.isLight ? '#64748B' : '#475569', th.accent, th.danger, '#3B82F6'];

      slices.forEach((sl, idx) => {
        const val = Math.max(0.1, Number(sl.value) || 0);
        const frac = val / total;
        const arcLen = frac * Math.PI * 2 * easedSweep;
        const endAngle = startAngle + arcLen;
        const col = sl.color || palette[idx % palette.length];
        const popOut = sl.highlight ? 12 * easedSweep : 0;
        const midAngle = startAngle + arcLen / 2;
        const ox = Math.cos(midAngle) * popOut;
        const oy = Math.sin(midAngle) * popOut;

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx + ox, cy + oy, outerR, startAngle, endAngle);
        ctx.arc(cx + ox, cy + oy, innerR, endAngle, startAngle, true);
        ctx.closePath();
        ctx.fillStyle = col;
        ctx.fill();
        ctx.strokeStyle = th.isLight ? '#F6F3ED' : '#121316';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.restore();

        startAngle = endAngle;
      });

      if (rc && sweepP > 0.5) {
        const ring = rc.generator.circle(cx, cy, outerR * 2 + 18, {
          stroke: th.isLight ? 'rgba(20,21,24,0.22)' : 'rgba(242,239,233,0.18)',
          strokeWidth: 2, roughness: 1.3, seed: h.seed + 201,
        });
        h.drawOnDrawable(ctx, rc, ring, h.clamp01((sweepP - 0.5) * 2), {
          stroke: th.isLight ? 'rgba(20,21,24,0.22)' : 'rgba(242,239,233,0.18)', strokeWidth: 2,
        });
      }

      // Center KPI inside donut
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = h.fontSpec('mono', h.fitFontSize(centerMetric, 220, 56, 30, 600, 'mono'), 600);
      ctx.fillStyle = th.text;
      ctx.fillText(centerMetric, cx, cy - 12);
      ctx.font = h.fontSpec('mono', 16, 600);
      ctx.fillStyle = th.muted;
      ctx.fillText(up(centerSub, isTr), cx, cy + 36);

      // Right-hand structured legend cards with percentage bars
      const legX = 1125;
      const legW = 610;
      const legStartY = 305 + intro.y;
      slices.forEach((sl, idx) => {
        const st = h.enterBlock(t, 0.22 + idx * 0.14, 0.34, 14);
        const ly = legStartY + idx * 124 + st.y;
        const pct = ((Math.max(0, Number(sl.value) || 0) / total) * 100);
        const pctTxt = isTr
          ? `%${Number.isInteger(pct) ? pct : pct.toFixed(1).replace('.', ',')}`
          : `${Number.isInteger(pct) ? pct : pct.toFixed(1)}%`;
        const col = sl.color || palette[idx % palette.length];

        ctx.save();
        ctx.globalAlpha = st.alpha;
        cardSurface(ctx, legX, ly, legW, 96, 16, th, sl.highlight ? th.danger : null);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.roundRect(legX + 20, ly + 22, 12, 52, 6);
        ctx.fill();

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = h.fontSpec('body', 24, 600);
        ctx.fillStyle = th.text;
        ctx.fillText(fmt(sl.label, h), legX + 52, ly + 48);

        ctx.textAlign = 'right';
        ctx.font = h.fontSpec('mono', 30, 600);
        ctx.fillStyle = sl.highlight ? th.danger : th.accent;
        ctx.fillText(pctTxt, legX + legW - 28, ly + 48);
        ctx.restore();
      });

      ctx.restore();
      const cap = props.caption !== undefined ? props.caption : (isTr ? 'Küçük bir dilim bile tüm sistemi ayakta tutmaya yeter.' : 'A tiny slice is enough to sustain the whole system.');
      drawCap(ctx, cap, 910, th, h, h.enterBlock(t, 0.34, 0.36, 12).alpha);
    },
  },

  // 3. multi_bar_rank
  {
    id: 'multi_bar_rank',
    label: 'Ranked Comparison Bars',
    labelTr: 'Sıralı Karşılaştırma Çubukları',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: 'Where the biggest impact concentrates.',
    defaultCaptionTr: 'En büyük etki tek bir kalemde yoğunlaşıyor.',
    defaultBadge: 'RANKING',
    defaultBadgeTr: 'SIRALAMA',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const intro = h.enterBlock(t, 0.04, 0.34, 16);
      const badge = props.badgeText || (isTr ? 'KARŞILAŞTIRMA SIRALAMASI' : 'IMPACT RANKING');
      const items = Array.isArray(props.items) && props.items.length >= 2
        ? props.items.slice(0, 5)
        : isTr
          ? [
              { label: 'Sahte Kargo & SMS Linkleri', value: 86, display: '%86', highlight: true },
              { label: 'Sahte Banka Çağrıları', value: 54, display: '%54' },
              { label: 'Sosyal Medya Hesap Ele Geçirme', value: 39, display: '%39' },
              { label: 'Sahte E-Ticaret İlanları', value: 24, display: '%24' },
            ]
          : [
              { label: 'Fake Parcel & SMS Links', value: 86, display: '86%', highlight: true },
              { label: 'Impersonation Calls', value: 54, display: '54%' },
              { label: 'Account Takeovers', value: 39, display: '39%' },
              { label: 'Fake Listings', value: 24, display: '24%' },
            ];
      const maxVal = Math.max(...items.map((x) => Math.max(1, Number(x.value) || 0)), 1);

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, badge, 960, 122, th, h, th.accent, 1);

      const panelX = 230;
      const panelW = 1460;
      const rowH = Math.min(132, Math.floor(580 / items.length));
      const startY = 225 + intro.y;

      items.forEach((it, idx) => {
        const st = h.enterBlock(t, 0.1 + idx * 0.12, 0.36, 16);
        const fillP = 1 - Math.pow(1 - h.clamp01((t - (0.16 + idx * 0.12)) / 0.55), 3);
        const ry = startY + idx * (rowH + 14) + st.y;
        const isHi = Boolean(it.highlight || idx === 0);
        const col = isHi ? th.danger : th.accent;
        const barMaxW = panelW - 120;
        const barW = Math.max(40, (Math.max(0, Number(it.value) || 0) / maxVal) * barMaxW * fillP);

        ctx.save();
        ctx.globalAlpha = st.alpha;
        // Row label + numeric badge
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = h.fontSpec('body', 26, isHi ? 700 : 500);
        ctx.fillStyle = th.text;
        ctx.fillText(`0${idx + 1}  ${fmt(it.label, h)}`, panelX, ry + 26);

        ctx.textAlign = 'right';
        ctx.font = h.fontSpec('mono', 28, 600);
        ctx.fillStyle = col;
        ctx.fillText(fmt(it.display || String(it.value), h), panelX + panelW, ry + 26);

        // Track
        ctx.beginPath();
        ctx.roundRect(panelX, ry + 54, panelW, 34, 10);
        ctx.fillStyle = th.barTrack;
        ctx.fill();

        // Filled bar
        ctx.beginPath();
        ctx.roundRect(panelX, ry + 54, barW, 34, 10);
        ctx.fillStyle = col;
        ctx.fill();

        if (rc && isHi && fillP > 0.75) {
          rc.rectangle(panelX - 4, ry + 50, barW + 8, 42, {
            stroke: th.danger, strokeWidth: 2.2, roughness: 1.2, seed: h.seed + 301 + idx,
          });
        }
        ctx.restore();
      });

      ctx.restore();
      const cap = props.caption !== undefined ? props.caption : (isTr ? 'En büyük etki tek bir kalemde yoğunlaşıyor.' : 'Where the biggest impact concentrates.');
      drawCap(ctx, cap, 916, th, h, h.enterBlock(t, 0.36, 0.36, 12).alpha);
    },
  },

  // 4. hidden_cost_stack
  {
    id: 'hidden_cost_stack',
    label: 'Hidden Cost Stack',
    labelTr: 'Gizli Maliyet Yığını',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: 'The small sticker price hides a towering real bill.',
    defaultCaptionTr: 'Küçük etiket fiyatının üstüne görünmeyen katmanlar biner.',
    defaultBadge: 'HIDDEN COST',
    defaultBadgeTr: 'GİZLİ MALİYET',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const intro = h.enterBlock(t, 0.04, 0.34, 16);
      const badge = props.badgeText || (isTr ? 'GİZLİ MALİYET YIĞINI' : 'HIDDEN COST STACK');
      const layers = Array.isArray(props.layers) && props.layers.length >= 2
        ? props.layers.slice(0, 4)
        : isTr
          ? [
              { label: 'Görünen Etiket Ücreti', value: '15 TL', base: true },
              { label: 'Kart Bilgisi Ele Geçirme', value: 'Anlık Veri' },
              { label: '3D Secure Yetkisiz Çekim', value: '38.500 TL' },
              { label: 'Gecikme & Borç Yükü', value: '50.000+ TL', danger: true },
            ]
          : [
              { label: 'Visible Bait Fee', value: '$2', base: true },
              { label: 'Card Credential Capture', value: 'Live Data' },
              { label: 'Unauthorized Charge', value: '$2,500' },
              { label: 'Debt & Recovery Cost', value: '$5,000+', danger: true },
            ];

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, badge, 960, 118, th, h, th.danger, 1);

      const stackW = 860;
      const stackX = 960 - stackW / 2;
      const baseBottomY = 790;
      const blockH = 122;
      const gap = 16;

      layers.forEach((ly, idx) => {
        const dropDelay = 0.08 + idx * 0.22;
        const st = h.enterBlock(t, dropDelay, 0.36, -34); // drops gently from above
        const bx = stackX;
        const by = baseBottomY - (idx + 1) * blockH - idx * gap + st.y;
        const isBase = Boolean(ly.base || idx === 0);
        const isTop = Boolean(ly.danger || idx === layers.length - 1);
        const strokeCol = isBase ? th.accent : isTop ? th.danger : th.isLight ? '#334155' : '#94A3B8';

        ctx.save();
        ctx.globalAlpha = st.alpha;
        cardSurface(ctx, bx, by, stackW, blockH, 18, th, strokeCol);
        if (rc) {
          rc.rectangle(bx + 6, by + 6, stackW - 12, blockH - 12, {
            fill: isTop ? 'rgba(217,56,41,0.10)' : isBase ? 'rgba(229,169,60,0.10)' : 'rgba(148,163,184,0.06)',
            fillStyle: 'hachure',
            hachureGap: 14,
            stroke: strokeCol,
            strokeWidth: isTop ? 2.8 : 2,
            roughness: 1.2,
            seed: h.seed + 401 + idx * 17,
          });
        }

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = h.fontSpec('mono', 16, 600);
        ctx.fillStyle = strokeCol;
        ctx.fillText(
          isBase ? (isTr ? 'TABAN · GÖRÜNEN' : 'BASE · VISIBLE') : isTr ? `KATMAN +${idx}` : `LAYER +${idx}`,
          bx + 36,
          by + 36
        );

        ctx.font = h.fontSpec('body', 28, 700);
        ctx.fillStyle = th.text;
        ctx.fillText(fmt(ly.label, h), bx + 36, by + 76);

        ctx.textAlign = 'right';
        ctx.font = h.fontSpec('mono', 34, 600);
        ctx.fillStyle = isTop ? th.danger : isBase ? th.accent : th.text;
        ctx.fillText(fmt(ly.value, h), bx + stackW - 36, by + 62);
        ctx.restore();
      });

      ctx.restore();
      const cap = props.caption !== undefined ? props.caption : (isTr ? 'Küçük etiket fiyatının üstüne görünmeyen katmanlar biner.' : 'The small sticker price hides a towering real bill.');
      drawCap(ctx, cap, 905, th, h, h.enterBlock(t, 0.36, 0.36, 12).alpha);
    },
  },

  // 5. subscription_cycle
  {
    id: 'subscription_cycle',
    label: 'Recurring Subscription Cycle',
    labelTr: 'Tekrarlayan Abonelik Döngüsü',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: 'A recurring loop that keeps billing on autopilot.',
    defaultCaptionTr: 'Otomatik pilotta dönen sürekli gelir ve abonelik döngüsü.',
    defaultBadge: 'RECURRING LOOP',
    defaultBadgeTr: 'ABONELİK DÖNGÜSÜ',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const intro = h.enterBlock(t, 0.04, 0.36, 16);
      const badge = props.badgeText || (isTr ? 'TEKRARLAYAN DÖNGÜ' : 'RECURRING CYCLE');
      const centerTitle = fmt(props.centerValue || (isTr ? 'AYLIK KİRA' : 'MONTHLY FEE'), h);
      const centerSub = fmt(props.centerLabel || (isTr ? 'OTOMATİK YENİLENİR' : 'AUTO-RENEWS'), h);
      const phases = Array.isArray(props.phases) && props.phases.length >= 3
        ? props.phases.slice(0, 4)
        : isTr
          ? ['1. Paket Kirala', '2. Kampanya Başlat', '3. Gelir Paylaş', '4. Yeniden Kirala']
          : ['1. Rent Kit', '2. Launch Wave', '3. Split Profit', '4. Renew Plan'];

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, badge, 960, 114, th, h, th.accent, 1);

      const cx = 960;
      const cy = 500 + intro.y;
      const orbitR = 235;

      // Dashed rotating orbit track
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.22);
      ctx.beginPath();
      ctx.setLineDash([14, 14]);
      ctx.arc(0, 0, orbitR, 0, Math.PI * 2);
      ctx.strokeStyle = th.accent;
      ctx.lineWidth = 3.2;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Orbiting pulse dot
      const dotA = -Math.PI / 2 + t * 1.15;
      ctx.fillStyle = th.danger;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(dotA) * orbitR, cy + Math.sin(dotA) * orbitR, 11, 0, Math.PI * 2);
      ctx.fill();

      // Center pill card
      if (rc) {
        rc.circle(cx, cy, 240, {
          fill: th.cardFill, fillStyle: 'solid', stroke: th.accent, strokeWidth: 3.2, roughness: 1.2, seed: h.seed + 501,
        });
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = h.fontSpec('mono', h.fitFontSize(centerTitle, 200, 32, 20, 600, 'mono'), 600);
      ctx.fillStyle = th.accent;
      ctx.fillText(up(centerTitle, isTr), cx, cy - 12);
      ctx.font = h.fontSpec('mono', 16, 500);
      ctx.fillStyle = th.muted;
      ctx.fillText(up(centerSub, isTr), cx, cy + 28);

      // Phase nodes placed cleanly around the orbit
      const angles = phases.length === 3
        ? [-Math.PI / 2, Math.PI / 6, (5 * Math.PI) / 6]
        : [-Math.PI / 2, 0, Math.PI / 2, Math.PI];

      phases.forEach((ph, idx) => {
        const st = h.enterBlock(t, 0.14 + idx * 0.14, 0.34, 14);
        const a = angles[idx];
        const nx = cx + Math.cos(a) * (orbitR + 125);
        const ny = cy + Math.sin(a) * (orbitR + 48);
        const nw = 300;
        const nh = 74;

        ctx.save();
        ctx.globalAlpha = st.alpha;
        cardSurface(ctx, nx - nw / 2, ny - nh / 2 + st.y, nw, nh, 16, th, idx === phases.length - 1 ? th.danger : th.accent);
        ctx.font = h.fontSpec('body', 22, 600);
        ctx.fillStyle = th.text;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(fmt(ph, h), nx, ny + st.y);
        ctx.restore();
      });

      ctx.restore();
      const cap = props.caption !== undefined ? props.caption : (isTr ? 'Otomatik pilotta dönen sürekli gelir ve abonelik döngüsü.' : 'A recurring loop that keeps billing on autopilot.');
      drawCap(ctx, cap, 922, th, h, h.enterBlock(t, 0.36, 0.36, 12).alpha);
    },
  },

  // 6. balance_ledger
  {
    id: 'balance_ledger',
    label: 'Editorial Balance Scale',
    labelTr: 'İki Kefeli Denge Terazisi',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: 'Tiny bait on one side, crushing exposure on the other.',
    defaultCaptionTr: 'Bir kefede küçük bir yem, diğer kefede ağır bir risk.',
    defaultBadge: 'RISK BALANCE',
    defaultBadgeTr: 'RİSK DENGESİ',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const intro = h.enterBlock(t, 0.04, 0.36, 16);
      const badge = props.badgeText || (isTr ? 'DENGE TERAZİSİ' : 'RISK BALANCE');
      const leftLabel = fmt(props.leftLabel || (isTr ? 'Görünen Yem' : 'Visible Bait'), h);
      const leftValue = fmt(props.leftValue || (isTr ? '15 TL' : '$2'), h);
      const rightLabel = fmt(props.rightLabel || (isTr ? 'Gerçek Risk / Kayıp' : 'Real Exposure'), h);
      const rightValue = fmt(props.rightValue || (isTr ? '38.500 TL' : '$2,500'), h);

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, badge, 960, 122, th, h, th.accent, 1);

      const pivotX = 960;
      const pivotY = 420 + intro.y;
      const tiltP = 1 - Math.pow(1 - h.clamp01((t - 0.16) / 0.72), 3);
      const tiltRad = (10.5 * Math.PI / 180) * tiltP + Math.sin(t * 2.2) * 0.008;
      const armLen = 370;

      // Pedestal stand
      if (rc) {
        rc.line(pivotX, pivotY, pivotX, pivotY + 290, { stroke: th.text, strokeWidth: 4, roughness: 1.1, seed: h.seed + 601 });
        rc.polygon([[pivotX - 110, pivotY + 290], [pivotX + 110, pivotY + 290], [pivotX + 70, pivotY + 258], [pivotX - 70, pivotY + 258]], {
          fill: th.isLight ? 'rgba(20,21,24,0.12)' : 'rgba(242,239,233,0.12)', fillStyle: 'hachure', stroke: th.text, strokeWidth: 3, seed: h.seed + 605,
        });
      }

      // Tilting beam
      const lx = pivotX - Math.cos(tiltRad) * armLen;
      const ly = pivotY - Math.sin(tiltRad) * armLen;
      const rx = pivotX + Math.cos(tiltRad) * armLen;
      const ry = pivotY + Math.sin(tiltRad) * armLen;

      if (rc) {
        rc.line(lx, ly, rx, ry, { stroke: th.accent, strokeWidth: 6, roughness: 1.0, seed: h.seed + 611 });
        rc.circle(pivotX, pivotY, 26, { fill: th.accent, fillStyle: 'solid', stroke: th.text, strokeWidth: 2.5, seed: h.seed + 613 });
        // Chains
        rc.line(lx, ly, lx - 60, ly + 150, { stroke: th.muted, strokeWidth: 2.2, seed: h.seed + 617 });
        rc.line(lx, ly, lx + 60, ly + 150, { stroke: th.muted, strokeWidth: 2.2, seed: h.seed + 619 });
        rc.line(rx, ry, rx - 75, ry + 150, { stroke: th.danger, strokeWidth: 2.6, seed: h.seed + 623 });
        rc.line(rx, ry, rx + 75, ry + 150, { stroke: th.danger, strokeWidth: 2.6, seed: h.seed + 629 });
      }

      // Left light pan card
      cardSurface(ctx, lx - 175, ly + 146, 350, 140, 18, th, th.accent);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = h.fontSpec('mono', 18, 600);
      ctx.fillStyle = th.muted;
      ctx.fillText(up(leftLabel, isTr), lx, ly + 188);
      ctx.font = h.fontSpec('mono', 44, 600);
      ctx.fillStyle = th.accent;
      ctx.fillText(leftValue, lx, ly + 242);

      // Right heavy pan card (red glow)
      fx.drawAmbientGlow(ctx, rx, ry + 216, 220, th.danger, th.isLight ? 0.16 : 0.34, t);
      cardSurface(ctx, rx - 205, ry + 146, 410, 156, 18, th, th.danger);
      ctx.font = h.fontSpec('mono', 18, 600);
      ctx.fillStyle = th.danger;
      ctx.fillText(up(rightLabel, isTr), rx, ry + 190);
      ctx.font = h.fontSpec('mono', h.fitFontSize(rightValue, 360, 52, 30, 600, 'mono'), 600);
      ctx.fillStyle = th.danger;
      ctx.fillText(rightValue, rx, ry + 248);

      ctx.restore();
      const cap = props.caption !== undefined ? props.caption : (isTr ? 'Bir kefede küçük bir yem, diğer kefede ağır bir risk.' : 'Tiny bait on one side, crushing exposure on the other.');
      drawCap(ctx, cap, 910, th, h, h.enterBlock(t, 0.34, 0.36, 12).alpha);
    },
  },

  // ==========================================================================
  // B) TIME, GEOGRAPHY & SYSTEM ARCHITECTURE (6 scenes)
  // ==========================================================================

  // 7. horizontal_timeline
  {
    id: 'horizontal_timeline',
    label: 'Horizontal Evolution Timeline',
    labelTr: 'Yatay Evrim Zaman Çizelgesi',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: 'From amateur attempts to industrial automation.',
    defaultCaptionTr: 'Amatör yöntemlerden endüstriyel otomasyona geçiş.',
    defaultBadge: 'EVOLUTION',
    defaultBadgeTr: 'SİSTEM EVRİMİ',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const intro = h.enterBlock(t, 0.04, 0.34, 16);
      const badge = props.badgeText || (isTr ? 'ZAMANSAL EVRİM' : 'EVOLUTION TIMELINE');
      const stops = Array.isArray(props.stops) && props.stops.length >= 2
        ? props.stops.slice(0, 4)
        : isTr
          ? [
              { tag: 'ESKİ YÖNTEM', title: 'Amatör & Tekil', detail: 'Elle yazılan hatalı mesajlar' },
              { tag: 'DÖNÜŞÜM', title: 'Hazır Şablonlar', detail: 'Kopya banka & kargo sayfaları' },
              { tag: 'BUGÜN', title: 'Otomatik Sistem', detail: 'Canlı panel + toplu SMS ağı', active: true },
            ]
          : [
              { tag: 'OLD ERA', title: 'Manual & Amateur', detail: 'Clumsy typo-filled messages' },
              { tag: 'SHIFT', title: 'Cloned Kits', detail: 'Pixel-perfect fake templates' },
              { tag: 'TODAY', title: 'Industrial Scale', detail: 'Live relays & automated panels', active: true },
            ];

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, badge, 960, 128, th, h, th.accent, 1);

      const lineY = 445 + intro.y;
      const startX = 280;
      const endX = 1640;
      const lineP = h.drawStroke(t, 0.1, 0.7);
      if (rc && lineP > 0.01) {
        const l = rc.generator.line(startX, lineY, endX, lineY, { stroke: th.accent, strokeWidth: 4.5, roughness: 1.1, seed: h.seed + 701 });
        h.drawOnDrawable(ctx, rc, l, lineP, { stroke: th.accent, strokeWidth: 4.5 });
      }

      const n = stops.length;
      stops.forEach((s, idx) => {
        const nx = n === 1 ? 960 : h.lerp(startX, endX, idx / (n - 1));
        const st = h.enterBlock(t, 0.14 + idx * 0.2, 0.36, 18);
        const isAct = Boolean(s.active || idx === n - 1);
        const col = isAct ? th.danger : th.accent;

        ctx.save();
        ctx.globalAlpha = st.alpha;
        // Node circle
        if (rc) {
          rc.circle(nx, lineY, isAct ? 46 : 34, {
            fill: col, fillStyle: 'solid', stroke: th.text, strokeWidth: 2.6, roughness: 1.1, seed: h.seed + 711 + idx * 7,
          });
        }
        // Tag pill above line
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = h.fontSpec('mono', 19, 600);
        ctx.fillStyle = col;
        ctx.fillText(up(fmt(s.tag, h), isTr), nx, lineY - 58);

        // Card below line
        const cw = Math.min(410, Math.floor(1420 / n) - 24);
        const ch = 178;
        cardSurface(ctx, nx - cw / 2, lineY + 52 + st.y, cw, ch, 18, th, isAct ? th.danger : null);
        ctx.font = h.fontSpec('display', h.fitFontSize(fmt(s.title, h), cw - 44, 34, 22, 700, 'display'), 700);
        ctx.fillStyle = th.text;
        ctx.fillText(fmt(s.title, h), nx, lineY + 112 + st.y);
        ctx.font = h.fontSpec('body', 21, 400);
        ctx.fillStyle = th.muted;
        const dLines = wrapLines(ctx, fmt(s.detail || '', h), cw - 44, 2);
        dLines.forEach((dl, di) => ctx.fillText(dl, nx, lineY + 158 + di * 28 + st.y));
        ctx.restore();
      });

      ctx.restore();
      const cap = props.caption !== undefined ? props.caption : (isTr ? 'Amatör yöntemlerden endüstriyel otomasyona geçiş.' : 'From amateur attempts to industrial automation.');
      drawCap(ctx, cap, 888, th, h, h.enterBlock(t, 0.36, 0.36, 12).alpha);
    },
  },

  // 8. cross_border_route
  {
    id: 'cross_border_route',
    label: 'Cross-Border Data Route',
    labelTr: 'Sınır Ötesi Rota Haritası',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: 'Routed through foreign gateways straight to your phone.',
    defaultCaptionTr: 'Yurt dışı geçitlerden dolaşıp doğrudan telefonuna iner.',
    defaultBadge: 'CROSS-BORDER ROUTE',
    defaultBadgeTr: 'SINIR ÖTESİ ROTA',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const intro = h.enterBlock(t, 0.04, 0.36, 16);
      const badge = props.badgeText || (isTr ? 'SINIR ÖTESİ ROTA' : 'CROSS-BORDER ROUTE');
      const nodes = Array.isArray(props.nodes) && props.nodes.length === 3
        ? props.nodes
        : isTr
          ? [
              { title: 'Yurt Dışı Geçit', sub: 'Denetimsiz SMS Gateway', x: 310, y: 520, color: th.danger },
              { title: 'Operatör Ağı', sub: 'Başlık Yönlendirme', x: 960, y: 370, color: th.accent },
              { title: 'Telefonun', sub: 'Resmi Mesaj Kutusu', x: 1610, y: 530, color: th.text },
            ]
          : [
              { title: 'Offshore Gateway', sub: 'Unregulated SMS Relay', x: 310, y: 520, color: th.danger },
              { title: 'Carrier Network', sub: 'Sender ID Routing', x: 960, y: 370, color: th.accent },
              { title: 'Your Phone', sub: 'Official SMS Thread', x: 1610, y: 530, color: th.text },
            ];

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, badge, 960, 114, th, h, th.danger, 1);

      // Stylized cartographic map panel
      const mx = 150;
      const my = 185 + intro.y;
      const mw = 1620;
      const mh = 610;
      cardSurface(ctx, mx, my, mw, mh, 26, th);

      // Subtle latitude / longitude editorial map grid
      ctx.save();
      ctx.strokeStyle = th.isLight ? 'rgba(20,21,24,0.08)' : 'rgba(242,239,233,0.06)';
      ctx.lineWidth = 1.5;
      for (let gx = mx + 120; gx < mx + mw; gx += 150) {
        ctx.beginPath();
        ctx.moveTo(gx, my + 24);
        ctx.lineTo(gx, my + mh - 24);
        ctx.stroke();
      }
      for (let gy = my + 90; gy < my + mh; gy += 110) {
        ctx.beginPath();
        ctx.moveTo(mx + 24, gy);
        ctx.lineTo(mx + mw - 24, gy);
        ctx.stroke();
      }
      // Vertical border dashed divider line ("SINIR")
      ctx.setLineDash([10, 10]);
      ctx.strokeStyle = th.danger;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.moveTo(640, my + 30);
      ctx.lineTo(640, my + mh - 30);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = h.fontSpec('mono', 15, 600);
      ctx.fillStyle = th.danger;
      ctx.textAlign = 'center';
      ctx.fillText(isTr ? 'SINIR ÖTESİ GEÇİŞ' : 'BORDER CROSSING', 640, my + 58);
      ctx.restore();

      const pts = nodes.map((n, i) => ({
        ...n,
        x: n.x || [340, 960, 1580][i],
        y: (n.y || [530, 390, 530][i]) + intro.y,
      }));

      // Draw curved arcs between nodes 0->1 and 1->2
      const p1 = h.drawStroke(t, 0.14, 0.55);
      const p2 = h.drawStroke(t, 0.42, 0.55);
      const drawArc = (a, b, prog, col, seedOff) => {
        const ctrlX = (a.x + b.x) / 2;
        const ctrlY = Math.min(a.y, b.y) - 110;
        if (rc && prog > 0.02) {
          const curve = rc.generator.curve([[a.x, a.y], [ctrlX, ctrlY], [b.x, b.y]], {
            stroke: col, strokeWidth: 4, roughness: 1.0, seed: h.seed + seedOff,
          });
          h.drawOnDrawable(ctx, rc, curve, prog, { stroke: col, strokeWidth: 4 });
        }
        // Moving packet bead along quadratic Bezier
        const u = (t * 0.85 + seedOff * 0.07) % 1;
        const px = (1 - u) * (1 - u) * a.x + 2 * (1 - u) * u * ctrlX + u * u * b.x;
        const py = (1 - u) * (1 - u) * a.y + 2 * (1 - u) * u * ctrlY + u * u * b.y;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(px, py, 10, 0, Math.PI * 2);
        ctx.fill();
      };
      drawArc(pts[0], pts[1], p1, th.danger, 801);
      drawArc(pts[1], pts[2], p2, th.accent, 811);

      // Draw 3 route nodes
      pts.forEach((pt, idx) => {
        const st = h.enterBlock(t, 0.08 + idx * 0.18, 0.34, 14);
        const col = pt.color || (idx === 0 ? th.danger : idx === 1 ? th.accent : th.text);
        ctx.save();
        ctx.globalAlpha = st.alpha;
        if (idx === 0) {
          fx.drawMicroLife(ctx, rc, 'ripple', { x: pt.x - 56, y: pt.y - 56, w: 112, h: 112 }, t, h.seed + 830, { color: th.danger, count: 2, alpha: 0.7 });
        }
        if (rc) {
          rc.circle(pt.x, pt.y, 44, { fill: col, fillStyle: 'solid', stroke: th.cardFill, strokeWidth: 4, seed: h.seed + 840 + idx });
        }
        // Label pill below node
        const lw = 310;
        const lh = 94;
        cardSurface(ctx, pt.x - lw / 2, pt.y + 42, lw, lh, 14, th, idx === 0 ? th.danger : th.accent);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = h.fontSpec('body', 23, 700);
        ctx.fillStyle = th.text;
        ctx.fillText(fmt(pt.title, h), pt.x, pt.y + 72);
        ctx.font = h.fontSpec('mono', 16, 500);
        ctx.fillStyle = th.muted;
        ctx.fillText(fmt(pt.sub || '', h), pt.x, pt.y + 108);
        ctx.restore();
      });

      ctx.restore();
      const cap = props.caption !== undefined ? props.caption : (isTr ? 'Yurt dışı geçitlerden dolaşıp doğrudan telefonuna iner.' : 'Routed through foreign gateways straight to your phone.');
      drawCap(ctx, cap, 902, th, h, h.enterBlock(t, 0.36, 0.36, 12).alpha);
    },
  },

  // 9. decision_branch
  {
    id: 'decision_branch',
    label: 'Binary Decision Branch',
    labelTr: 'İkili Karar Ağacı',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: 'One pause decides which path you end up on.',
    defaultCaptionTr: 'Tek bir duraksama hangi yola gireceğini belirler.',
    defaultBadge: 'DECISION POINT',
    defaultBadgeTr: 'KARAR ANI',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const intro = h.enterBlock(t, 0.04, 0.34, 16);
      const badge = props.badgeText || (isTr ? 'KARAR AĞACI' : 'DECISION TREE');
      const rootText = fmt(props.rootText || (isTr ? 'Şüpheli Mesaj Geldiğinde' : 'When an Urgent Alert Arrives'), h);
      const safeTitle = fmt(props.leftTitle || (isTr ? 'Güvenli Yol' : 'Safe Path'), h);
      const safeDetail = fmt(props.leftDetail || (isTr ? 'Linke tıklama · Resmi uygulamadan bak' : 'Ignore link · Check official app'), h);
      const riskTitle = fmt(props.rightTitle || (isTr ? 'Tuzak / Risk' : 'Trap / Exposure'), h);
      const riskDetail = fmt(props.rightDetail || (isTr ? 'Aceleyle tıkla · Kart ve onay kodu ver' : 'Click in panic · Hand over OTP'), h);

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, badge, 960, 108, th, h, th.accent, 1);

      // Top root trigger card
      const rw = 640;
      const rh = 112;
      const ry = 176 + intro.y;
      cardSurface(ctx, 960 - rw / 2, ry, rw, rh, 20, th, th.accent);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = h.fontSpec('display', h.fitFontSize(rootText, rw - 64, 38, 24, 700, 'display'), 700);
      ctx.fillStyle = th.text;
      ctx.fillText(rootText, 960, ry + rh / 2);

      // Split paths
      const pBranch = h.drawStroke(t, 0.16, 0.55);
      const leftCx = 520;
      const rightCx = 1400;
      const branchY = ry + rh + 168;
      if (rc && pBranch > 0.02) {
        const lCurve = rc.generator.curve([[960, ry + rh + 8], [760, ry + rh + 66], [leftCx, branchY - 12]], {
          stroke: '#22C55E', strokeWidth: 4.2, roughness: 1.0, seed: h.seed + 901,
        });
        const rCurve = rc.generator.curve([[960, ry + rh + 8], [1160, ry + rh + 66], [rightCx, branchY - 12]], {
          stroke: th.danger, strokeWidth: 4.2, roughness: 1.0, seed: h.seed + 911,
        });
        h.drawOnDrawable(ctx, rc, lCurve, pBranch, { stroke: '#22C55E', strokeWidth: 4.2 });
        h.drawOnDrawable(ctx, rc, rCurve, pBranch, { stroke: th.danger, strokeWidth: 4.2 });
      }

      // Left Safe outcome card
      const lIn = h.enterBlock(t, 0.28, 0.36, 18);
      ctx.save();
      ctx.globalAlpha = lIn.alpha;
      cardSurface(ctx, leftCx - 300, branchY + lIn.y, 600, 260, 22, th, '#22C55E');
      ctx.font = h.fontSpec('mono', 22, 600);
      ctx.fillStyle = '#22C55E';
      ctx.fillText(`✓  ${up(safeTitle, isTr)}`, leftCx, branchY + 64 + lIn.y);
      ctx.font = h.fontSpec('body', 26, 500);
      ctx.fillStyle = th.text;
      const sls = wrapLines(ctx, safeDetail, 520, 3);
      sls.forEach((ln, i) => ctx.fillText(ln, leftCx, branchY + 132 + i * 36 + lIn.y));
      ctx.restore();

      // Right Risk outcome card
      const rIn = h.enterBlock(t, 0.36, 0.36, 18);
      ctx.save();
      ctx.globalAlpha = rIn.alpha;
      cardSurface(ctx, rightCx - 300, branchY + rIn.y, 600, 260, 22, th, th.danger);
      ctx.font = h.fontSpec('mono', 22, 600);
      ctx.fillStyle = th.danger;
      ctx.fillText(`✕  ${up(riskTitle, isTr)}`, rightCx, branchY + 64 + rIn.y);
      ctx.font = h.fontSpec('body', 26, 500);
      ctx.fillStyle = th.text;
      const rls = wrapLines(ctx, riskDetail, 520, 3);
      rls.forEach((ln, i) => ctx.fillText(ln, rightCx, branchY + 132 + i * 36 + rIn.y));
      ctx.restore();

      ctx.restore();
      const cap = props.caption !== undefined ? props.caption : (isTr ? 'Tek bir duraksama hangi yola gireceğini belirler.' : 'One pause decides which path you end up on.');
      drawCap(ctx, cap, 905, th, h, h.enterBlock(t, 0.4, 0.36, 12).alpha);
    },
  },

  // 10. middleman_proxy
  {
    id: 'middleman_proxy',
    label: 'Middleman / Proxy Relay',
    labelTr: 'Ortadaki Adam / Aracı Diyagramı',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: 'Every input passes silently through the fake relay in the middle.',
    defaultCaptionTr: 'Girdiğin her veri ortadaki sahte arayüzden anlık geçer.',
    defaultBadge: 'LIVE PROXY',
    defaultBadgeTr: 'CANLI ARACI SİSTEM',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const intro = h.enterBlock(t, 0.04, 0.34, 16);
      const badge = props.badgeText || (isTr ? 'ORTADAKİ ARACI (PROXY)' : 'LIVE RELAY PROXY');
      const leftLbl = fmt(props.leftLabel || (isTr ? 'Kullanıcı' : 'Victim / User'), h);
      const midLbl = fmt(props.midLabel || (isTr ? 'Sahte Arayüz / Aracı' : 'Fake Relay Proxy'), h);
      const rightLbl = fmt(props.rightLabel || (isTr ? 'Gerçek Banka' : 'Real Bank'), h);

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, badge, 960, 122, th, h, th.danger, 1);

      const y = 310 + intro.y;
      const bh = 310;
      const bw = 390;
      const lx = 150;
      const mx = 765;
      const rx = 1380;
      const midY = y + bh / 2;

      // Left user box
      cardSurface(ctx, lx, y, bw, bh, 22, th, th.accent);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = h.fontSpec('mono', 17, 600);
      ctx.fillStyle = th.accent;
      ctx.fillText(isTr ? 'KAYNAK' : 'SOURCE', lx + bw / 2, y + 54);
      ctx.font = h.fontSpec('display', 36, 700);
      ctx.fillStyle = th.text;
      ctx.fillText(leftLbl, lx + bw / 2, y + 145);
      ctx.font = h.fontSpec('body', 21, 500);
      ctx.fillStyle = th.muted;
      ctx.fillText(isTr ? 'Kart & Onay Kodu Girer' : 'Enters Card & OTP', lx + bw / 2, y + 220);

      // Middle glowing danger proxy box
      fx.drawAmbientGlow(ctx, mx + bw / 2, midY, 260, th.danger, th.isLight ? 0.16 : 0.38, t);
      cardSurface(ctx, mx, y - 22, bw, bh + 44, 24, th, th.danger);
      if (rc) {
        rc.rectangle(mx + 8, y - 14, bw - 16, bh + 28, {
          stroke: th.danger, strokeWidth: 3.2, roughness: 1.3, seed: h.boilSeed(h.seed + 1001, t, 8),
        });
      }
      ctx.font = h.fontSpec('mono', 17, 600);
      ctx.fillStyle = th.danger;
      ctx.fillText(isTr ? '● CANLI KUMANDA PANELİ' : '● LIVE INTERCEPT', mx + bw / 2, y + 36);
      ctx.font = h.fontSpec('display', h.fitFontSize(midLbl, bw - 50, 36, 24, 700, 'display'), 700);
      ctx.fillStyle = th.text;
      ctx.fillText(midLbl, mx + bw / 2, y + 145);
      ctx.font = h.fontSpec('mono', 19, 600);
      ctx.fillStyle = th.danger;
      ctx.fillText(isTr ? 'ANLIK AKTARIM · 0.2s' : 'LIVE FORWARD · 0.2s', mx + bw / 2, y + 238);

      // Right real bank box
      cardSurface(ctx, rx, y, bw, bh, 22, th, '#22C55E');
      ctx.font = h.fontSpec('mono', 17, 600);
      ctx.fillStyle = '#22C55E';
      ctx.fillText(isTr ? 'HEDEF SİSTEM' : 'TARGET SYSTEM', rx + bw / 2, y + 54);
      ctx.font = h.fontSpec('display', 36, 700);
      ctx.fillStyle = th.text;
      ctx.fillText(rightLbl, rx + bw / 2, y + 145);
      ctx.font = h.fontSpec('body', 21, 500);
      ctx.fillStyle = th.muted;
      ctx.fillText(isTr ? 'Gerçek İşlemi Onaylar' : 'Approves Real Charge', rx + bw / 2, y + 220);

      // Bidirectional live signal bridges
      const bridges = [
        { x1: lx + bw + 14, x2: mx - 14 },
        { x1: mx + bw + 14, x2: rx - 14 },
      ];
      bridges.forEach((b, bi) => {
        ctx.save();
        ctx.setLineDash([9, 9]);
        ctx.strokeStyle = th.danger;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(b.x1, midY - 26);
        ctx.lineTo(b.x2, midY - 26);
        ctx.stroke();
        ctx.strokeStyle = th.accent;
        ctx.beginPath();
        ctx.moveTo(b.x2, midY + 26);
        ctx.lineTo(b.x1, midY + 26);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        for (let k = 0; k < 2; k++) {
          const ph = (t * 1.15 + k * 0.5 + bi * 0.2) % 1;
          ctx.fillStyle = th.danger;
          ctx.beginPath();
          ctx.arc(h.lerp(b.x1 + 10, b.x2 - 10, ph), midY - 26, 7.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = th.accent;
          ctx.beginPath();
          ctx.arc(h.lerp(b.x2 - 10, b.x1 + 10, ph), midY + 26, 7.5, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      ctx.restore();
      const cap = props.caption !== undefined ? props.caption : (isTr ? 'Girdiğin her veri ortadaki sahte arayüzden anlık geçer.' : 'Every input passes silently through the fake relay in the middle.');
      drawCap(ctx, cap, 882, th, h, h.enterBlock(t, 0.34, 0.36, 12).alpha);
    },
  },

  // 11. cloud_pipeline
  {
    id: 'cloud_pipeline',
    label: 'Automated Cloud Pipeline',
    labelTr: 'Otomasyon Boru Hattı',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: 'Fully automated from intake to execution.',
    defaultCaptionTr: 'Girişten dağıtıma kadar tamamen otomatik işleyen hat.',
    defaultBadge: 'AUTOMATION',
    defaultBadgeTr: 'OTOMASYON HATTI',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const intro = h.enterBlock(t, 0.04, 0.34, 16);
      const rawCpBadge = props.badgeText || (isTr ? 'VERİ AKIŞI' : 'AUTOMATION PIPELINE');
      const badge = isTr && /^data\s*flow$/i.test(String(rawCpBadge).trim()) ? 'VERİ AKIŞI' : rawCpBadge;
      const stages = Array.isArray(props.stages) && props.stages.length === 3
        ? props.stages
        : isTr
          ? [
              { code: '01', title: 'Veri Girişi', sub: 'Numara & Liste Havuzu' },
              { code: '02', title: 'Otomatik İşleme', sub: 'Kopya Sayfa + Bot Akışı' },
              { code: '03', title: 'Çıktı / Dağıtım', sub: 'Anlık Toplu Gönderim' },
            ]
          : [
              { code: '01', title: 'Data Intake', sub: 'Target Lists & Triggers' },
              { code: '02', title: 'Auto Processing', sub: 'Templates + Bot Scripts' },
              { code: '03', title: 'Mass Delivery', sub: 'Instant Distribution' },
            ];

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, badge, 960, 128, th, h, th.accent, 1);

      const cw = 430;
      const ch = 310;
      const gap = 110;
      const startX = (1920 - (cw * 3 + gap * 2)) / 2;
      const y = 320 + intro.y;
      const midY = y + ch / 2;

      stages.forEach((stItem, idx) => {
        const st = h.enterBlock(t, 0.1 + idx * 0.16, 0.34, 18);
        const sx = startX + idx * (cw + gap);
        const isLast = idx === 2;
        const col = isLast ? th.danger : th.accent;

        ctx.save();
        ctx.globalAlpha = st.alpha;
        cardSurface(ctx, sx, y + st.y, cw, ch, 22, th, col);
        if (rc) {
          rc.rectangle(sx + 8, y + st.y + 8, cw - 16, ch - 16, {
            stroke: col, strokeWidth: 2, roughness: 1.15, seed: h.seed + 1101 + idx * 13,
          });
        }
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = h.fontSpec('mono', 20, 600);
        ctx.fillStyle = col;
        ctx.fillText(`AŞAMA ${stItem.code || `0${idx + 1}`}`.replace('AŞAMA', isTr ? 'AŞAMA' : 'STAGE'), sx + 38, y + st.y + 56);

        ctx.font = h.fontSpec('display', h.fitFontSize(fmt(stItem.title, h), cw - 76, 38, 24, 700, 'display'), 700);
        ctx.fillStyle = th.text;
        ctx.fillText(fmt(stItem.title, h), sx + 38, y + st.y + 148);

        ctx.font = h.fontSpec('body', 22, 400);
        ctx.fillStyle = th.muted;
        ctx.fillText(fmt(stItem.sub || '', h), sx + 38, y + st.y + 216);

        // Animated active LED dot bottom-left
        const pulse = 0.55 + 0.45 * Math.sin(t * 4 - idx * 1.1);
        ctx.fillStyle = col;
        ctx.globalAlpha = st.alpha * pulse;
        ctx.beginPath();
        ctx.arc(sx + 48, y + st.y + 266, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Connector pipe to next stage
        if (idx < 2) {
          const px1 = sx + cw + 12;
          const px2 = sx + cw + gap - 12;
          ctx.strokeStyle = th.accent;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(px1, midY);
          ctx.lineTo(px2, midY);
          ctx.stroke();
          drawArrowHead(ctx, px2 + 4, midY, 0, 13, th.accent);
          const ph = (t * 1.25 + idx * 0.35) % 1;
          ctx.fillStyle = th.danger;
          ctx.beginPath();
          ctx.arc(h.lerp(px1 + 8, px2 - 12, ph), midY, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      ctx.restore();
      const cap = props.caption !== undefined ? props.caption : (isTr ? 'Girişten dağıtıma kadar tamamen otomatik işleyen hat.' : 'Fully automated from intake to execution.');
      drawCap(ctx, cap, 875, th, h, h.enterBlock(t, 0.36, 0.36, 12).alpha);
    },
  },

  // 12. logistics_volume
  {
    id: 'logistics_volume',
    label: 'Logistics Volume Matrix',
    labelTr: 'Büyük Ölçek Hacim Matrisi',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: 'Millions of daily packages make one fake alert blend right in.',
    defaultCaptionTr: 'Milyonlarca günlük kargo arasında tek bir sahte mesaj kolayca gizlenir.',
    defaultBadge: 'DAILY VOLUME',
    defaultBadgeTr: 'GÜNLÜK HACİM',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const intro = h.enterBlock(t, 0.04, 0.34, 16);
      const badge = props.badgeText || (isTr ? 'GÜNLÜK KARGO HACMİ' : 'DAILY PARCEL VOLUME');
      const heroStat = fmt(props.heroStat || (isTr ? 'BİNDE BEŞ' : '0.5% HIT RATE'), h);
      const heroNote = fmt(props.heroNote || (isTr ? 'MİLYONLARCA PAKET İÇİNDE HEDEF KÜME' : 'TARGET CLUSTER INSIDE MILLIONS'), h);

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, badge, 960, 114, th, h, th.accent, 1);

      const cols = 14;
      const rows = 7;
      const cell = 64;
      const gap = 16;
      const gridW = cols * cell + (cols - 1) * gap;
      const gridH = rows * cell + (rows - 1) * gap;
      const gx0 = (1920 - gridW) / 2;
      const gy0 = 196 + intro.y;
      const revealP = h.clamp01((t - 0.35) / 0.55);

      // Highlight cluster of 4 cells near center-right
      const hotCells = new Set(['9,3', '10,3', '9,4', '10,4']);

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = gx0 + c * (cell + gap);
          const y = gy0 + r * (cell + gap);
          const isHot = hotCells.has(`${c},${r}`);
          const wave = h.clamp01((t - (c * 0.015 + r * 0.02)) / 0.25);

          ctx.save();
          ctx.globalAlpha = wave * (isHot ? 1 : 0.34);
          const scale = isHot ? 1 + 0.12 * revealP : 1;
          ctx.translate(x + cell / 2, y + cell / 2);
          ctx.scale(scale, scale);
          ctx.beginPath();
          ctx.roundRect(-cell / 2, -cell / 2, cell, cell, 10);
          ctx.fillStyle = isHot ? th.danger : th.isLight ? '#CBD5E1' : '#2D3340';
          ctx.fill();
          // Tiny tape stripe to evoke shipping parcel
          ctx.fillStyle = isHot ? 'rgba(255,255,255,0.35)' : th.isLight ? 'rgba(20,21,24,0.12)' : 'rgba(242,239,233,0.12)';
          ctx.fillRect(-14, -cell / 2, 28, 12);
          ctx.restore();
        }
      }

      // Rough.js animated circle around hot cluster
      if (rc && revealP > 0.05) {
        const cx = gx0 + 9.5 * (cell + gap) + cell / 2;
        const cy = gy0 + 3.5 * (cell + gap) + cell / 2;
        const ring = rc.generator.ellipse(cx, cy, cell * 2.9, cell * 2.9, {
          stroke: th.danger, strokeWidth: 4, roughness: 1.4, seed: h.boilSeed(h.seed + 1201, t, 8),
        });
        h.drawOnDrawable(ctx, rc, ring, revealP, { stroke: th.danger, strokeWidth: 4 });
      }

      // Bottom KPI strip
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = h.fontSpec('mono', 34, 600);
      ctx.fillStyle = th.danger;
      ctx.fillText(`${up(heroStat, isTr)}  ·  ${up(heroNote, isTr)}`, 960, gy0 + gridH + 54);

      ctx.restore();
      const cap = props.caption !== undefined ? props.caption : (isTr ? 'Milyonlarca günlük kargo arasında tek bir sahte mesaj kolayca gizlenir.' : 'Millions of daily packages make one fake alert blend right in.');
      drawCap(ctx, cap, 932, th, h, h.enterBlock(t, 0.36, 0.36, 12).alpha);
    },
  },

  // ==========================================================================
  // C) PSYCHOLOGY, ATTENTION & SECURITY METAPHORS (5 scenes)
  // ==========================================================================

  // 13. cognitive_fatigue_meter
  {
    id: 'cognitive_fatigue_meter',
    label: 'Cognitive Fatigue & Alarm Meter',
    labelTr: 'Zihinsel Yorgunluk & Dikkat Kadranı',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: 'Mental fatigue quietly turns off your built-in alarm.',
    defaultCaptionTr: 'Zihinsel yorgunluk içindeki tehlike alarmını sessizce kapatır.',
    defaultBadge: 'PSYCHOLOGY',
    defaultBadgeTr: 'PSİKOLOJİ · DİKKAT',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const intro = h.enterBlock(t, 0.04, 0.36, 16);
      const badge = props.badgeText || (isTr ? 'DİKKAT & YORGUNLUK KADRANI' : 'ATTENTION & FATIGUE METER');
      const statusText = fmt(props.statusText || (isTr ? 'ALARM KAPALI · YORGUN' : 'ALARM OFF · FATIGUED'), h);

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, badge, 960, 118, th, h, th.danger, 1);

      const cx = 960;
      const cy = 620 + intro.y;
      const R = 310;
      const thickness = 56;

      // 3 colored semicircle zones: Green (Alert) -> Amber (Distracted) -> Red (Fatigued / Alarm Off)
      const zones = [
        { a0: Math.PI, a1: Math.PI * 1.33, col: '#22C55E', lbl: isTr ? 'TETİKTE' : 'ALERT', align: 'right', rPad: 58 },
        { a0: Math.PI * 1.34, a1: Math.PI * 1.66, col: th.accent, lbl: isTr ? 'DAĞINIK' : 'DISTRACTED', align: 'center', rPad: 68 },
        { a0: Math.PI * 1.67, a1: Math.PI * 2, col: th.danger, lbl: isTr ? 'ALARM KAPALI' : 'ALARM OFF', align: 'left', rPad: 58 },
      ];
      zones.forEach((z) => {
        ctx.beginPath();
        ctx.arc(cx, cy, R, z.a0, z.a1);
        ctx.strokeStyle = z.col;
        ctx.lineWidth = thickness;
        ctx.lineCap = 'butt';
        ctx.stroke();

        const ma = (z.a0 + z.a1) / 2;
        const tx = cx + Math.cos(ma) * (R + z.rPad);
        const ty = cy + Math.sin(ma) * (R + z.rPad);
        ctx.font = h.fontSpec('mono', 20, 600);
        ctx.fillStyle = z.col;
        ctx.textAlign = z.align;
        ctx.textBaseline = 'middle';
        ctx.fillText(z.lbl, tx, ty);
      });

      // Rough outer frame arc
      if (rc) {
        rc.arc(cx, cy, (R + 36) * 2, (R + 36) * 2, Math.PI, Math.PI * 2, false, {
          stroke: th.isLight ? 'rgba(20,21,24,0.24)' : 'rgba(242,239,233,0.2)',
          strokeWidth: 2, roughness: 1.2, seed: h.seed + 1301,
        });
      }

      // Sweeping spring needle from green -> deep red danger zone
      const rawP = h.clamp01((t - 0.14) / 0.9);
      const eased = 1 - Math.pow(1 - rawP, 3);
      const targetVal = Number.isFinite(Number(props.level)) ? h.clamp01(Number(props.level) / 100) : 0.88;
      const angle = Math.PI + Math.PI * (0.14 + (targetVal - 0.14) * eased) + Math.sin(t * 3.8) * 0.015;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.fillStyle = th.text;
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(R - 22, 0);
      ctx.lineTo(0, 11);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.fillStyle = th.danger;
      ctx.fill();
      ctx.strokeStyle = th.text;
      ctx.lineWidth = 4;
      ctx.stroke();

      // Status pill below pivot
      drawBadge(ctx, statusText, cx, cy + 88, th, h, th.danger, h.enterBlock(t, 0.35, 0.34, 10).alpha);

      ctx.restore();
      const cap = props.caption !== undefined ? props.caption : (isTr ? 'Zihinsel yorgunluk içindeki tehlike alarmını sessizce kapatır.' : 'Mental fatigue quietly turns off your built-in alarm.');
      drawCap(ctx, cap, 888, th, h, h.enterBlock(t, 0.36, 0.36, 12).alpha);
    },
  },

  // 14. urgency_countdown
  {
    id: 'urgency_countdown',
    label: 'Artificial Urgency Stopwatch',
    labelTr: 'Yapay Aciliyet Kronometresi',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: 'Artificial urgency rushes you before logic catches up.',
    defaultCaptionTr: 'Yapay aciliyet mantığın devreye girmeden karar vermeni ister.',
    defaultBadge: 'URGENCY PRESSURE',
    defaultBadgeTr: 'ACİLİYET BASKISI',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const intro = h.enterBlock(t, 0.04, 0.34, 16);
      const badge = props.badgeText || (isTr ? 'SÜRE DOLUYOR · İADE EDİLECEK' : 'TIME RUNNING OUT · FINAL NOTICE');

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      const cx = 960;
      const cy = 445 + intro.y;
      const r = 185;

      fx.drawMicroLife(ctx, rc, 'ripple', { x: cx - 230, y: cy - 230, w: 460, h: 460 }, t, h.seed + 1401, { color: th.danger, count: 3, alpha: 0.72 });

      // Hand-drawn stopwatch body
      if (rc) {
        rc.rectangle(cx - 32, cy - r - 48, 64, 34, { fill: th.accent, fillStyle: 'solid', stroke: th.text, strokeWidth: 3, seed: h.seed + 1405 });
        rc.circle(cx, cy, r * 2, { fill: th.cardFill, fillStyle: 'solid', stroke: th.danger, strokeWidth: 4.5, roughness: 1.25, seed: h.seed + 1411 });
      }
      // Tick marks
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.strokeStyle = i % 3 === 0 ? th.danger : th.muted;
        ctx.lineWidth = i % 3 === 0 ? 4 : 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * (r - 24), cy + Math.sin(a) * (r - 24));
        ctx.lineTo(cx + Math.cos(a) * (r - 8), cy + Math.sin(a) * (r - 8));
        ctx.stroke();
      }
      // Red danger wedge filling up
      const frac = h.clamp01(0.25 + (t / Math.max(1, dur)) * 0.65);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r - 28, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = 'rgba(217,56,41,0.22)';
      ctx.fill();

      // Rapid ticking hand
      const handA = -Math.PI / 2 + t * 2.4;
      ctx.strokeStyle = th.danger;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(handA) * (r - 44), cy + Math.sin(handA) * (r - 44));
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 12, 0, Math.PI * 2);
      ctx.fillStyle = th.text;
      ctx.fill();

      // Pulsing urgency badge below clock
      const pulseScale = 1 + 0.03 * Math.sin(t * 7);
      ctx.save();
      ctx.translate(cx, cy + r + 88);
      ctx.scale(pulseScale, pulseScale);
      drawBadge(ctx, badge, 0, 0, th, h, th.danger, 1);
      ctx.restore();

      ctx.restore();
      const cap = props.caption !== undefined ? props.caption : (isTr ? 'Yapay aciliyet mantığın devreye girmeden karar vermeni ister.' : 'Artificial urgency rushes you before logic catches up.');
      drawCap(ctx, cap, 888, th, h, h.enterBlock(t, 0.34, 0.36, 12).alpha);
    },
  },

  // 15. key_handover
  {
    id: 'key_handover',
    label: 'Key Handover Metaphor',
    labelTr: 'Anahtar Teslimi Metaforu',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: 'They never broke the vault—you handed over the key.',
    defaultCaptionTr: 'Kasayı kırmadılar; kapıyı açıp anahtarı kendi elinle verdin.',
    defaultBadge: 'ACCESS HANDOVER',
    defaultBadgeTr: 'ANAHTAR TESLİMİ',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const intro = h.enterBlock(t, 0.04, 0.36, 16);
      const badge = props.badgeText || (isTr ? 'KENDİ ELİNLE ANAHTAR TESLİMİ' : 'VOLUNTARY KEY HANDOVER');
      const slideP = 1 - Math.pow(1 - h.clamp01((t - 0.18) / 0.85), 3);

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, badge, 960, 122, th, h, th.danger, 1);

      // Left Bank Vault Card (unlocking)
      const vx = 230;
      const vy = 270 + intro.y;
      const vw = 430;
      const vh = 400;
      cardSurface(ctx, vx, vy, vw, vh, 24, th, th.accent);
      if (rc) {
        // Vault door + unlocked shackle (shifted down so lifted shackle never touches top header)
        rc.rectangle(vx + 135, vy + 174, 160, 122, { fill: 'rgba(229,169,60,0.14)', fillStyle: 'hachure', stroke: th.accent, strokeWidth: 3.4, seed: h.seed + 1501 });
        const shackleLift = 18 * slideP;
        rc.arc(vx + 215, vy + 174 - shackleLift, 92, 102, Math.PI, Math.PI * 2, false, { stroke: th.accent, strokeWidth: 4.5, seed: h.seed + 1507 });
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = h.fontSpec('mono', 20, 600);
      ctx.fillStyle = th.accent;
      ctx.fillText(isTr ? 'BANKA HESABIN' : 'YOUR ACCOUNT', vx + vw / 2, vy + 48);
      ctx.font = h.fontSpec('mono', 19, 600);
      ctx.fillStyle = slideP > 0.5 ? th.danger : '#22C55E';
      ctx.fillText(slideP > 0.5 ? (isTr ? '🔓 KİLİT AÇILDI' : '🔓 UNLOCKED') : (isTr ? '🔒 KİLİTLİ' : '🔒 LOCKED'), vx + vw / 2, vy + 346);

      // Right Attacker Receiver Card
      const ax = 1260;
      cardSurface(ctx, ax, vy, vw, vh, 24, th, th.danger);
      fx.drawAmbientGlow(ctx, ax + vw / 2, vy + vh / 2, 210, th.danger, th.isLight ? 0.14 : 0.34, t);
      ctx.font = h.fontSpec('mono', 20, 600);
      ctx.fillStyle = th.danger;
      ctx.fillText(isTr ? 'KARŞI TARAF · PANEL' : 'ATTACKER PANEL', ax + vw / 2, vy + 48);
      ctx.font = h.fontSpec('display', 34, 700);
      ctx.fillStyle = th.text;
      ctx.fillText(isTr ? 'Tam Yetki Alındı' : 'Full Access Granted', ax + vw / 2, vy + 205);
      ctx.font = h.fontSpec('mono', 20, 600);
      ctx.fillStyle = th.danger;
      ctx.fillText(isTr ? '3D SECURE ONAYI TAMAM' : 'OTP AUTHORIZED', ax + vw / 2, vy + 346);

      // Sliding golden/red Rough.js Key moving across center gap (clamped safely inside center span)
      const keyX = h.lerp(740, 1055, slideP);
      const keyY = vy + 204 + Math.sin(t * 3) * 4;
      if (rc) {
        // Dashed trail behind key
        const trail = rc.generator.line(685, vy + 204, keyX - 45, vy + 204, { stroke: th.danger, strokeWidth: 3.2, roughness: 1.0, seed: h.seed + 1521 });
        h.drawOnDrawable(ctx, rc, trail, slideP, { stroke: th.danger, strokeWidth: 3.2 });
        // Key bow (head)
        rc.circle(keyX - 38, keyY, 64, { fill: th.accent, fillStyle: 'hachure', stroke: th.accent, strokeWidth: 4.5, roughness: 1.1, seed: h.seed + 1531 });
        // Key shaft + teeth
        rc.line(keyX - 6, keyY, keyX + 92, keyY, { stroke: th.accent, strokeWidth: 6, seed: h.seed + 1537 });
        rc.line(keyX + 58, keyY, keyX + 58, keyY + 28, { stroke: th.accent, strokeWidth: 5, seed: h.seed + 1541 });
        rc.line(keyX + 82, keyY, keyX + 82, keyY + 22, { stroke: th.accent, strokeWidth: 5, seed: h.seed + 1543 });
      }
      ctx.font = h.fontSpec('mono', 18, 600);
      ctx.fillStyle = th.accent;
      ctx.fillText(isTr ? '6 HANELİ ONAY KODU' : '6-DIGIT OTP KEY', 960, keyY - 68);

      ctx.restore();
      const cap = props.caption !== undefined ? props.caption : (isTr ? 'Kasayı kırmadılar; kapıyı açıp anahtarı kendi elinle verdin.' : 'They never broke the vault—you handed over the key.');
      drawCap(ctx, cap, 875, th, h, h.enterBlock(t, 0.34, 0.36, 12).alpha);
    },
  },

  // 16. notification_flood
  {
    id: 'notification_flood',
    label: 'Notification Flood Focus',
    labelTr: 'Bildirim Yağmuru & Odak',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: 'Buried in daily noise, one alert slips past your guard.',
    defaultCaptionTr: 'Günlük bildirim gürültüsü içinde tek bir tuzak fark edilmez.',
    defaultBadge: 'SIGNAL VS NOISE',
    defaultBadgeTr: 'BİLDİRİM GÜRÜLTÜSÜ',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const intro = h.enterBlock(t, 0.04, 0.34, 16);
      const badge = props.badgeText || (isTr ? 'BİLDİRİM YAĞMURU' : 'NOTIFICATION FLOOD');
      const items = isTr
        ? [
            { app: 'MESAJLAR', text: 'Akşam 8 gibi buluşalım mı?' },
            { app: 'E-POSTA', text: 'Haftalık bülteniniz hazırlandı.' },
            { app: 'KARGO-BİLGİ', text: 'Teslimat başarısız: 15 TL adres ücreti için tıkla', alert: true },
            { app: 'SOSYAL', text: '3 yeni beğeni ve 1 yorum.' },
          ]
        : [
            { app: 'MESSAGES', text: 'Are we still on for 8 PM?' },
            { app: 'MAIL', text: 'Your weekly digest is ready.' },
            { app: 'PARCEL-ALERT', text: 'Delivery failed: Pay $2 fee to reschedule', alert: true },
            { app: 'SOCIAL', text: '3 new likes and 1 comment.' },
          ];
      const focusP = h.clamp01((t - 0.35) / 0.45);

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, badge, 960, 114, th, h, th.danger, 1);

      const cw = 960;
      const cx = 960 - cw / 2;
      const startY = 205 + intro.y;

      items.forEach((it, idx) => {
        const st = h.enterBlock(t, 0.08 + idx * 0.1, 0.32, 16);
        const y = startY + idx * 144 + st.y;
        const isAlert = Boolean(it.alert);
        const dimAlpha = isAlert ? 1 : h.lerp(0.92, 0.28, focusP);
        const scale = isAlert ? 1 + 0.045 * focusP : 1;

        ctx.save();
        ctx.globalAlpha = st.alpha * dimAlpha;
        ctx.translate(960, y + 58);
        ctx.scale(scale, scale);
        ctx.translate(-960, -(y + 58));

        cardSurface(ctx, cx, y, cw, 116, 20, th, isAlert ? th.danger : null);
        if (rc && isAlert && focusP > 0.1) {
          const box = rc.generator.rectangle(cx - 6, y - 6, cw + 12, 128, {
            stroke: th.danger, strokeWidth: 3.4, roughness: 1.3, seed: h.boilSeed(h.seed + 1601, t, 8),
          });
          h.drawOnDrawable(ctx, rc, box, focusP, { stroke: th.danger, strokeWidth: 3.4 });
        }

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = h.fontSpec('mono', 17, 600);
        ctx.fillStyle = isAlert ? th.danger : th.muted;
        ctx.fillText(isAlert ? `⚠  ${it.app}` : it.app, cx + 36, y + 36);

        ctx.font = h.fontSpec('body', 26, isAlert ? 700 : 400);
        ctx.fillStyle = th.text;
        ctx.fillText(fmt(it.text, h), cx + 36, y + 78);
        ctx.restore();
      });

      ctx.restore();
      const cap = props.caption !== undefined ? props.caption : (isTr ? 'Günlük bildirim gürültüsü içinde tek bir tuzak fark edilmez.' : 'Buried in daily noise, one alert slips past your guard.');
      drawCap(ctx, cap, 888, th, h, h.enterBlock(t, 0.36, 0.36, 12).alpha);
    },
  },

  // 17. trust_badge_illusion
  {
    id: 'trust_badge_illusion',
    label: 'Trust Badge Illusion',
    labelTr: 'Sahte Güven Sinyali Analizi',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: 'Familiar logos and a padlock icon do not prove honesty.',
    defaultCaptionTr: 'Tanıdık logo ve kilit ikonu sitenin dürüst olduğunu kanıtlamaz.',
    defaultBadge: 'TRUST ILLUSION',
    defaultBadgeTr: 'GÜVEN İLLÜZYONU',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const intro = h.enterBlock(t, 0.04, 0.34, 16);
      const badge = props.badgeText || (isTr ? 'SAHTE GÜVEN SİNYALLERİ' : 'FAKE TRUST SIGNALS');
      const stampText = fmt(props.stamp || (isTr ? 'YANILTICI · TAKLİT' : 'DECEPTIVE · CLONE'), h);
      const signals = isTr
        ? ['🔒 HTTPS Kilit İkonu (Ücretsiz Sertifika)', '🏛️ Resmi Kurum Logosu & Renkleri', '📱 Tanıdık Ödeme & Form Tasarımı']
        : ['🔒 HTTPS Padlock (Free Certificate)', '🏛️ Cloned Official Logo & Palette', '📱 Familiar Checkout & Form UI'];

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, badge, 960, 118, th, h, th.accent, 1);

      const cw = 940;
      const ch = 480;
      const cx = 960 - cw / 2;
      const cy = 220 + intro.y;
      cardSurface(ctx, cx, cy, cw, ch, 24, th);

      // Fake safe browser header bar
      ctx.beginPath();
      ctx.roundRect(cx + 34, cy + 32, cw - 68, 56, 12);
      ctx.fillStyle = th.isLight ? '#E7E2D8' : 'rgba(255,255,255,0.06)';
      ctx.fill();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = h.fontSpec('mono', 22, 600);
      ctx.fillStyle = '#22C55E';
      ctx.fillText('🔒 https://', cx + 56, cy + 60);
      ctx.fillStyle = th.text;
      ctx.fillText(isTr ? 'resmi-kargo-odeme.xyz' : 'official-parcel-pay.xyz', cx + 210, cy + 60);

      // 3 misleading trust rows
      signals.forEach((sig, idx) => {
        const st = h.enterBlock(t, 0.14 + idx * 0.14, 0.32, 12);
        ctx.save();
        ctx.globalAlpha = st.alpha;
        ctx.font = h.fontSpec('body', 28, 600);
        ctx.fillStyle = th.text;
        ctx.fillText(sig, cx + 56, cy + 165 + idx * 86 + st.y);
        ctx.restore();
      });

      // Red angled hand-drawn stamp slamming down over the trust signals
      const stampP = h.popEmphasis(t, 0.48, 0.36);
      if (t >= 0.46) {
        ctx.save();
        ctx.translate(960, cy + 280);
        ctx.rotate(-0.14);
        const sc = h.lerp(1.45, 1.0, stampP);
        ctx.scale(sc, sc);
        ctx.globalAlpha = h.clamp01((t - 0.46) / 0.16);
        const sw = 520;
        const sh = 104;
        ctx.fillStyle = th.isLight ? 'rgba(246,243,237,0.92)' : 'rgba(18,19,22,0.92)';
        ctx.beginPath();
        ctx.roundRect(-sw / 2, -sh / 2, sw, sh, 14);
        ctx.fill();
        if (rc) {
          rc.rectangle(-sw / 2, -sh / 2, sw, sh, {
            stroke: th.danger, strokeWidth: 5, roughness: 1.4, seed: h.seed + 1701,
          });
        }
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = h.fontSpec('mono', 38, 600);
        ctx.fillStyle = th.danger;
        ctx.fillText(up(stampText, isTr), 0, 2);
        ctx.restore();
      }

      ctx.restore();
      const cap = props.caption !== undefined ? props.caption : (isTr ? 'Tanıdık logo ve kilit ikonu sitenin dürüst olduğunu kanıtlamaz.' : 'Familiar logos and a padlock icon do not prove honesty.');
      drawCap(ctx, cap, 888, th, h, h.enterBlock(t, 0.34, 0.36, 12).alpha);
    },
  },

  // ==========================================================================
  // D) DOCUMENTS, EVIDENCE & DECISION FRAMEWORKS (4 scenes)
  // ==========================================================================

  // 18. redacted_dossier
  {
    id: 'redacted_dossier',
    label: 'Redacted Dossier Reveal',
    labelTr: 'Sansürlü Araştırma Dosyası',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: 'Once the black bars lift, the real pattern stands out.',
    defaultCaptionTr: 'Sansür bantları kalktığında asıl mekanizma ortaya çıkar.',
    defaultBadge: 'INVESTIGATION FILE',
    defaultBadgeTr: 'ARAŞTIRMA DOSYASI',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const intro = h.enterBlock(t, 0.04, 0.34, 16);
      const badge = props.badgeText || (isTr ? 'ARAŞTIRMA DOSYASI' : 'CASE DOSSIER');
      const lines = Array.isArray(props.lines) && props.lines.length >= 3
        ? props.lines.slice(0, 5)
        : isTr
          ? [
              { text: 'Kayıt 01: Gönderici kimliği maskelenmiş yurt dışı hat.' },
              { text: 'Kritik Bulgu: Tüm tuş vuruşları anlık panele aktarılır.', reveal: true, accent: 'amber' },
              { text: 'Kayıt 03: Alan adı kapandıktan dakikalar sonra yenilenir.' },
              { text: 'Asıl Hedef: 15 TL değil kartın tamamı ve 3D Secure onayı.', reveal: true, accent: 'danger' },
            ]
          : [
              { text: 'Entry 01: Masked sender routed via offshore relay.' },
              { text: 'Key Finding: Every keystroke streams live to operator.', reveal: true, accent: 'amber' },
              { text: 'Entry 03: Domain respawns minutes after takedown.' },
              { text: 'True Target: Full credit limit & 3D Secure authorization.', reveal: true, accent: 'danger' },
            ];

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, badge, 960, 114, th, h, th.accent, 1);

      const dx = 310;
      const dy = 188 + intro.y;
      const dw = 1300;
      const dh = 595;
      // Paper dossier card
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.34)';
      ctx.shadowBlur = 30;
      ctx.shadowOffsetY = 12;
      ctx.beginPath();
      ctx.roundRect(dx, dy, dw, dh, 14);
      ctx.fillStyle = '#F5F2EA';
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#141518';
      ctx.fillRect(dx + 56, dy + 46, dw - 112, 5);
      ctx.font = h.fontSpec('mono', 18, 600);
      ctx.fillStyle = '#D93829';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(isTr ? 'DOSYA KESİTİ · DEŞİFRE KAYDI' : 'CASE EXCERPT · DECLASSIFIED', dx + 56, dy + 64);

      let revCount = 0;
      lines.forEach((ln, idx) => {
        const y = dy + 150 + idx * 104;
        const txt = fmt(typeof ln === 'string' ? ln : ln.text, h);
        const isRev = Boolean(typeof ln === 'object' && ln.reveal);
        const col = typeof ln === 'object' && ln.accent === 'danger' ? 'rgba(217,56,41,0.22)' : 'rgba(229,169,60,0.44)';
        // V3.9 Progressive Focus: lines reveal sequentially (active=1.0, past=0.42, upcoming=0.14)
        const pf = typeof h.computeProgressiveLineAlpha === 'function'
          ? h.computeProgressiveLineAlpha(idx, lines.length, t, dur, h.sceneWords)
          : { alpha: 1, state: 'active', isActive: true };

        ctx.save();
        ctx.globalAlpha = intro.alpha * pf.alpha;
        const lFs = h.fitFontSize(txt, dw - 130, 34, 24, isRev || pf.isActive ? 700 : 500, 'body');
        ctx.font = h.fontSpec('body', lFs, isRev || pf.isActive ? 700 : 500);
        const tw = Math.min(dw - 130, ctx.measureText(txt).width);

        if (isRev) {
          const delay = 0.20 + revCount * 0.35;
          revCount++;
          const liftP = pf.state === 'upcoming' ? 0 : h.clamp01((t - delay) / 0.42);
          ctx.fillStyle = col;
          ctx.fillRect(dx + 52, y - 6, tw * liftP + 16, lFs + 18);
          ctx.fillStyle = '#141518';
          ctx.fillText(txt, dx + 58, y + 4);
          if (liftP < 0.99) {
            const remW = (tw + 24) * (1 - liftP);
            ctx.fillStyle = '#141518';
            ctx.fillRect(dx + 50 + (tw + 24) * liftP, y - 8, remW, lFs + 22);
          }
        } else {
          ctx.fillStyle = pf.isActive ? '#141518' : '#52525B';
          ctx.fillText(txt, dx + 58, y + 4);
        }
        ctx.restore();
      });

      ctx.restore();
      const cap = props.caption !== undefined ? props.caption : (isTr ? 'Sansür bantları kalktığında asıl mekanizma ortaya çıkar.' : 'Once the black bars lift, the real pattern stands out.');
      drawCap(ctx, cap, 892, th, h, h.enterBlock(t, 0.34, 0.36, 12).alpha);
    },
  },

  // 19. contract_clause_zoom
  {
    id: 'contract_clause_zoom',
    label: 'Fine-Print Clause Zoom',
    labelTr: 'Kritik Satır Büyüteç Odağı',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: 'One overlooked line changes the entire meaning.',
    defaultCaptionTr: 'Gözden kaçan tek bir satır tüm tablonun anlamını değiştirir.',
    defaultBadge: 'CLAUSE ZOOM',
    defaultBadgeTr: 'KRİTİK SATIR',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const intro = h.enterBlock(t, 0.04, 0.34, 16);
      const badge = props.badgeText || (isTr ? 'KRİTİK SATIR ODAĞI' : 'CRITICAL LINE ZOOM');
      const focusLine = fmt(props.focusLine || props.caption || (isTr ? 'İşlem Tutarı: 38.500 TL — Onay kodu tek kullanımlıktır.' : 'Transaction Amount: $2,500 — One-time approval code.'), h);
      const bgLines = isTr
        ? [
            'Bildirim referans no: 88421-TR · Standart güvenlik bilgilendirmesi.',
            'Bu mesaj yalnızca kart sahibinin telefon numarasına otomatik iletilir.',
            'İşlemi siz başlatmadıysanız bankanızın çağrı merkeziyle iletişime geçiniz.',
            'Kart güvenliğiniz için doğrulama kodunu üçüncü kişilerle paylaşmayınız.',
          ]
        : [
            'Reference ID: 88421-EN · Automated security verification notice.',
            'This code is issued strictly for the registered cardholder.',
            'If you did not initiate this request, contact your issuer immediately.',
            'Never share your verification code with third parties.',
          ];

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, badge, 960, 118, th, h, th.danger, 1);

      // Dimmed background fine-print sheet
      const bx = 340;
      const by = 205 + intro.y;
      const bw = 1240;
      const bh = 540;
      cardSurface(ctx, bx, by, bw, bh, 20, th);

      ctx.save();
      ctx.font = h.fontSpec('mono', 26, 400);
      ctx.fillStyle = th.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      bgLines.forEach((bl, idx) => {
        const pf = typeof h.computeProgressiveLineAlpha === 'function'
          ? h.computeProgressiveLineAlpha(idx, bgLines.length, t, dur, h.sceneWords)
          : { alpha: 0.28 };
        ctx.globalAlpha = Math.min(0.32, pf.alpha * 0.38);
        ctx.fillText(bl, bx + 54, by + 90 + idx * 118);
      });
      ctx.restore();

      // Zoomed pop-out lens card in center (mobile-legible 48-56px display)
      const zoomP = h.popEmphasis(t, 0.22, 0.44);
      const zw = 1520;
      const zh = 224;
      const zx = 960 - zw / 2;
      const zy = 420 + intro.y;

      ctx.save();
      ctx.translate(960, zy + zh / 2);
      const sc = h.lerp(0.86, 1.0, zoomP);
      ctx.scale(sc, sc);
      ctx.translate(-960, -(zy + zh / 2));
      cardSurface(ctx, zx, zy, zw, zh, 22, th, th.danger);
      if (rc) {
        rc.rectangle(zx + 8, zy + 8, zw - 16, zh - 16, {
          stroke: th.danger, strokeWidth: 3.2, roughness: 1.25, seed: h.boilSeed(h.seed + 1901, t, 8),
        });
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = h.fontSpec('mono', 18, 600);
      ctx.fillStyle = th.danger;
      ctx.fillText(isTr ? '🔍 GÖZDEN KAÇAN KRİTİK SATIR' : '🔍 OVERLOOKED CRITICAL LINE', 960, zy + 48);

      const fs = h.fitFontSize(focusLine, zw - 100, 44, 24, 700, 'display');
      ctx.font = h.fontSpec('display', fs, 700);
      ctx.fillStyle = th.text;
      ctx.fillText(focusLine, 960, zy + 118);
      ctx.restore();

      ctx.restore();
      drawCap(ctx, isTr ? 'Gözden kaçan tek bir satır tüm tablonun anlamını değiştirir.' : 'One overlooked line changes the entire meaning.', 892, th, h, h.enterBlock(t, 0.36, 0.36, 12).alpha);
    },
  },

  // 20. verdict_stamp_card
  {
    id: 'verdict_stamp_card',
    label: 'Investigation Verdict Stamp',
    labelTr: 'Araştırma Sonuç Damgası',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: 'VERDICT',
    defaultBadgeTr: 'BULGU SONUCU',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const intro = h.enterBlock(t, 0.04, 0.34, 18);
      const badge = props.badgeText || (isTr ? 'OTOPSİ BULGUSU' : 'FINDING SUMMARY');
      const headline = capFirst(fmt(props.title || props.caption || (isTr ? 'Bu sistem teknik açıkla değil, insan refleksiyle çalışır.' : 'This system runs on human reflex, not software flaws.'), h), isTr);
      const stampWord = up(fmt(props.stamp || (isTr ? 'KANITLANDI' : 'CONFIRMED'), h), isTr);
      const isDangerStamp = /TUZAK|RİSK|YANLIŞ|TRAP|RISK|FALSE/i.test(stampWord);
      const stampCol = isDangerStamp ? th.danger : th.accent;

      ctx.save();
      ctx.globalAlpha = intro.alpha;

      const cw = 1340;
      const ch = 540;
      const cx = 960 - cw / 2;
      const cy = 248 + intro.y;
      cardSurface(ctx, cx, cy, cw, ch, 26, th, stampCol);
      // Top editorial rule
      ctx.fillStyle = stampCol;
      ctx.fillRect(cx + 68, cy + 54, cw - 136, 5);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = h.fontSpec('mono', 20, 600);
      ctx.fillStyle = stampCol;
      ctx.fillText(up(fmt(badge, h), isTr), cx + 68, cy + 98);

      // Bold display verdict statement
      let fs = headline.length > 70 ? 48 : 58;
      ctx.font = h.fontSpec('display', fs, 700);
      const lines = wrapLines(ctx, headline, cw - 160, 3);
      ctx.fillStyle = th.text;
      lines.forEach((ln, idx) => {
        ctx.fillText(ln, cx + 68, cy + 210 + idx * (fs * 1.28));
      });

      // Hand-drawn angled verdict stamp bottom-right
      if (t >= 0.34) {
        const pop = h.popEmphasis(t, 0.34, 0.34);
        ctx.save();
        ctx.translate(cx + cw - 235, cy + ch - 110);
        ctx.rotate(-0.11);
        const sc = h.lerp(1.38, 1.0, pop);
        ctx.scale(sc, sc);
        ctx.globalAlpha = h.clamp01((t - 0.34) / 0.14);
        const sw = 320;
        const sh = 82;
        if (rc) {
          rc.rectangle(-sw / 2, -sh / 2, sw, sh, {
            stroke: stampCol, strokeWidth: 4.5, roughness: 1.35, seed: h.seed + 2001,
          });
        }
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = h.fontSpec('mono', 34, 600);
        ctx.fillStyle = stampCol;
        ctx.fillText(stampWord, 0, 2);
        ctx.restore();
      }

      ctx.restore();
    },
  },

  // 21. pros_cons_matrix
  {
    id: 'pros_cons_matrix',
    label: 'Two-Column Summary Matrix',
    labelTr: 'İki Kolonlu Özet Tablosu',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: 'SUMMARY MATRIX',
    defaultBadgeTr: 'ÖZET TABLO',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const intro = h.enterBlock(t, 0.04, 0.34, 16);
      const badge = props.badgeText || (isTr ? 'GÖRÜNEN VS GERÇEK' : 'SURFACE VS REALITY');
      const leftHead = up(fmt(props.leftHeading || (isTr ? 'GÖRÜNEN' : 'SURFACE'), h), isTr);
      const rightHead = up(fmt(props.rightHeading || (isTr ? 'GERÇEK' : 'REALITY'), h), isTr);
      const leftItems = Array.isArray(props.leftItems) && props.leftItems.length
        ? props.leftItems.slice(0, 3)
        : isTr
          ? ['Resmi kargo veya banka başlığı', 'Sadece 15 TL sembolik ücret', 'Acil işlem gerektiren kısa süre']
          : ['Official-looking sender ID', 'Tiny symbolic fee request', 'Urgent countdown deadline'];
      const rightItems = Array.isArray(props.rightItems) && props.rightItems.length
        ? props.rightItems.slice(0, 3)
        : isTr
          ? ['Yurt dışı sahte SMS geçidi', 'Canlı tuş kaydı & yüksek çekim', 'Kendi elinle onay kodu teslimi']
          : ['Spoofed offshore SMS relay', 'Live keystroke & high charge', 'Voluntary 3D Secure handover'];

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, badge, 960, 120, th, h, th.accent, 1);

      const cw = 690;
      const ch = 560;
      const y = 206 + intro.y;
      const lx = 215;
      const rx = 1920 - 215 - cw;

      const drawCol = (x, heading, items, col, iconChar, baseDelay) => {
        cardSurface(ctx, x, y, cw, ch, 24, th, col);
        ctx.fillStyle = col;
        ctx.fillRect(x + 42, y + 48, cw - 84, 5);
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = h.fontSpec('mono', 24, 600);
        ctx.fillStyle = col;
        ctx.fillText(heading, x + 42, y + 92);

        items.forEach((txt, idx) => {
          const st = h.enterBlock(t, baseDelay + idx * 0.14, 0.34, 14);
          const iy = y + 188 + idx * 124 + st.y;
          ctx.save();
          ctx.globalAlpha = st.alpha;
          ctx.font = h.fontSpec('mono', 26, 600);
          ctx.fillStyle = col;
          ctx.fillText(iconChar, x + 42, iy);
          ctx.font = h.fontSpec('body', 27, 600);
          ctx.fillStyle = th.text;
          const ls = wrapLines(ctx, fmt(txt, h), cw - 120, 2);
          ls.forEach((ln, li) => ctx.fillText(ln, x + 84, iy + li * 34));
          ctx.restore();
        });
      };

      drawCol(lx, leftHead, leftItems, th.accent, '○', 0.12);
      drawCol(rx, rightHead, rightItems, th.danger, '▸', 0.24);

      if (rc) {
        rc.line(960, y + 36, 960, y + ch - 36, {
          stroke: th.cardBorder, strokeWidth: 2.5, roughness: 1.2, seed: h.seed + 2101,
        });
      }

      ctx.restore();
      if (props.caption) {
        drawCap(ctx, props.caption, 892, th, h, h.enterBlock(t, 0.36, 0.36, 12).alpha);
      }
    },
  },
];
