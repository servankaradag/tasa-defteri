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

import { drawElevatedSurface } from '../realistic-ui-kit.js';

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
  // V4.1 Clean Canvas: Infographic bottom captions are OFF by default (showInfographicCaption: false)
  if (h?.showInfographicCaption !== true) return;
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

const SYNTHETIC_PILL_RX = /^(?:DİKKAT|UYARI|ALERT|WARNING|CAUTION|KRİTİK|ANALİZ|ÖZET|ACİLİYET|TEHLİKE|BUG REPORT|TEKNİK HATA)$/iu;

function drawBadge(ctx, text, x, y, th, h, color = null, alpha = 1) {
  // V4.1/V4.2 Clean Canvas: Artificial top slide pills (y <= 165) & stray DİKKAT/UYARI pills are OFF by default
  const clean = fmt(text, h);
  if (!clean || alpha <= 0.01) return;
  if (h?.showTopBadges !== true && (y <= 165 || SYNTHETIC_PILL_RX.test(clean.trim()))) return;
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
  drawElevatedSurface(ctx, x, y, w, hCard, {
    theme: Boolean(th?.isLight),
    radius: r,
    shadowStrength: th?.isLight ? 0.85 : 1.0,
    borderColor: borderOverride || undefined,
    borderWidth: borderOverride ? 2.0 : 1.2,
  });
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
              { label: 'Görünen İlk Kalem', value: 'Taban', base: true },
              { label: 'Ek Katman 01', value: 'Katman 1' },
              { label: 'Ek Katman 02', value: 'Katman 2' },
              { label: 'Toplam Gerçek Yük', value: 'Toplam', danger: true },
            ]
          : [
              { label: 'Visible Base Item', value: 'Base', base: true },
              { label: 'Added Layer 01', value: 'Layer 1' },
              { label: 'Added Layer 02', value: 'Layer 2' },
              { label: 'Total Real Impact', value: 'Total', danger: true },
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
      const leftLabel = fmt(props.leftLabel || (isTr ? 'Görünen Taraf' : 'Visible Side'), h);
      const leftValue = fmt(props.leftValue || (isTr ? 'Küçük Etken' : 'Small Input'), h);
      const rightLabel = fmt(props.rightLabel || (isTr ? 'Gerçek Ağırlık' : 'Real Weight'), h);
      const rightValue = fmt(props.rightValue || (isTr ? 'Büyük Sonuç' : 'Large Impact'), h);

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

  // 10. middleman_proxy (V4.0 Realistic 3-Window Browser -> Live Relay Terminal -> Real Bank)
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
      const ui = h.ui;
      const pal = ui.getUiTheme(th);
      const intro = h.enterBlock(t, 0.04, 0.34, 16);
      const badge = props.badgeText || (isTr ? 'ORTADAKİ ARACI (PROXY)' : 'LIVE RELAY PROXY');
      const leftLbl = fmt(props.leftLabel || (isTr ? 'Kullanıcı' : 'Victim / User'), h);
      const midLbl = fmt(props.midLabel || (isTr ? 'Sahte Arayüz / Aracı' : 'Fake Relay Proxy'), h);
      const rightLbl = fmt(props.rightLabel || (isTr ? 'Gerçek Banka' : 'Real Bank'), h);

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      if (h.showTopBadges === true) {
        ui.drawStatusPill(ctx, 960, 118, badge, {
          theme: th.isLight,
          variant: 'danger',
          align: 'center',
          fontSize: 18,
          pulseT: t,
        });
      }

      const y = (h.showTopBadges === true ? 264 : 330) + intro.y;
      const bh = 380;
      const bw = 440;
      const lx = 136;
      const mx = 740;
      const rx = 1344;
      const midY = y + bh / 2;

      // Bidirectional live signal bridges behind windows
      const bridges = [
        { x1: lx + bw - 4, x2: mx + 4 },
        { x1: mx + bw - 4, x2: rx + 4 },
      ];
      bridges.forEach((b, bi) => {
        ctx.save();
        ctx.setLineDash([8, 8]);
        ctx.lineDashOffset = -t * 48;
        ctx.strokeStyle = pal.danger;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(b.x1, midY - 24);
        ctx.lineTo(b.x2, midY - 24);
        ctx.stroke();
        ctx.lineDashOffset = t * 48;
        ctx.strokeStyle = pal.amber;
        ctx.beginPath();
        ctx.moveTo(b.x2, midY + 24);
        ctx.lineTo(b.x1, midY + 24);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        for (let k = 0; k < 2; k++) {
          const ph = (t * 1.1 + k * 0.5 + bi * 0.2) % 1;
          ctx.fillStyle = pal.danger;
          ctx.beginPath();
          ctx.arc(h.lerp(b.x1 + 10, b.x2 - 10, ph), midY - 24, 7.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = pal.amber;
          ctx.beginPath();
          ctx.arc(h.lerp(b.x2 - 10, b.x1 + 10, ph), midY + 24, 7.5, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // Left: User Browser
      const lWin = ui.drawBrowserWindow(ctx, lx, y, bw, bh, {
        theme: th.isLight,
        mode: 'browser',
        url: 'https://kargo-odeme.co',
      });
      ui.drawStatusPill(ctx, lWin.contentX + 28, lWin.contentY + 42, isTr ? 'KAYNAK' : 'SOURCE', { theme: th.isLight, variant: 'amber', fontSize: 15 });
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = h.fontSpec('display', 38, 700);
      ctx.fillStyle = pal.text;
      ctx.fillText(leftLbl, lWin.contentX + 28, lWin.contentY + 132);
      ctx.font = h.fontSpec('body', 23, 400);
      ctx.fillStyle = pal.muted;
      ctx.fillText(isTr ? 'Kart & Onay Kodu Girer' : 'Enters Card & OTP', lWin.contentX + 28, lWin.contentY + 206);

      // Middle: Dark Operator Relay Terminal (elevated slightly larger!)
      fx.drawAmbientGlow(ctx, mx + bw / 2, midY, 260, pal.danger, th.isLight ? 0.14 : 0.34, t);
      const mWin = ui.drawBrowserWindow(ctx, mx, y - 24, bw, bh + 48, {
        mode: 'terminal',
        title: 'proxy@relay — live',
        borderColor: pal.danger,
        shadowStrength: 1.35,
      });
      ui.drawStatusPill(ctx, mWin.contentX + 28, mWin.contentY + 44, isTr ? 'CANLI KUMANDA' : 'LIVE INTERCEPT', {
        theme: false,
        variant: 'danger',
        fontSize: 15,
        pulseT: t,
      });
      ctx.font = h.fontSpec('display', h.fitFontSize(midLbl, bw - 64, 38, 25, 700, 'display'), 700);
      ctx.fillStyle = '#F3F4F6';
      ctx.fillText(midLbl, mWin.contentX + 28, mWin.contentY + 148);
      ctx.font = h.fontSpec('mono', 20, 600);
      ctx.fillStyle = '#F7A8A8';
      ctx.fillText(isTr ? '> ANLIK AKTARIM · 0.2s' : '> LIVE FORWARD · 0.2s', mWin.contentX + 28, mWin.contentY + 236);

      // Right: Real Bank Target (muted editorial sage, ZERO neon #22C55E!)
      const rWin = ui.drawBrowserWindow(ctx, rx, y, bw, bh, {
        theme: th.isLight,
        mode: 'browser',
        url: 'https://banka.com.tr',
        borderColor: pal.sageBorder,
      });
      ui.drawStatusPill(ctx, rWin.contentX + 28, rWin.contentY + 42, isTr ? 'HEDEF SİSTEM' : 'TARGET SYSTEM', { theme: th.isLight, variant: 'sage', fontSize: 15 });
      ctx.font = h.fontSpec('display', 38, 700);
      ctx.fillStyle = pal.text;
      ctx.fillText(rightLbl, rWin.contentX + 28, rWin.contentY + 132);
      ctx.font = h.fontSpec('body', 23, 400);
      ctx.fillStyle = pal.muted;
      ctx.fillText(isTr ? 'Gerçek İşlemi Onaylar' : 'Approves Real Charge', rWin.contentX + 28, rWin.contentY + 206);

      ctx.restore();
      const cap = props.caption !== undefined ? props.caption : (isTr ? 'Girdiğin her veri ortadaki sahte arayüzden anlık geçer.' : 'Every input passes silently through the fake relay in the middle.');
      drawCap(ctx, cap, 882, th, h, h.enterBlock(t, 0.32, 0.36, 12).alpha);
    },
  },

  // 11. cloud_pipeline (V4.0 Realistic 3-Window System Flow + Active Stage Camera Focus, ZERO frozen wireframe)
  {
    id: 'cloud_pipeline',
    label: 'Automated Cloud Pipeline',
    labelTr: 'Otomasyon Boru Hattı',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: 'Every step runs silently behind the screen.',
    defaultCaptionTr: 'Her aşama ekranın arkasında saniyeler içinde işler.',
    defaultBadge: 'SYSTEM FLOW',
    defaultBadgeTr: 'VERİ AKIŞI',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const ui = h.ui;
      const pal = ui.getUiTheme(th);
      const intro = h.enterBlock(t, 0.04, 0.34, 16);
      const rawCpBadge = props.badgeText || (isTr ? 'VERİ AKIŞI' : 'SYSTEM FLOW');
      const badge = isTr && /^data\s*flow$/i.test(String(rawCpBadge).trim()) ? 'VERİ AKIŞI' : rawCpBadge;
      const stages = Array.isArray(props.stages) && props.stages.length === 3
        ? props.stages
        : isTr
          ? [
              { code: '01', title: 'Aşama 01 · Giriş', sub: 'İlk adım burada başlar', mode: 'browser', url: 'app.local/giris' },
              { code: '02', title: 'Aşama 02 · İşlem', sub: 'Süreç arka planda işlenir', mode: 'terminal', url: 'core.local/islem' },
              { code: '03', title: 'Aşama 03 · Sonuç', sub: 'Nihai etki burada oluşur', mode: 'browser', url: 'app.local/sonuc', danger: true },
            ]
          : [
              { code: '01', title: 'Stage 01 · Input', sub: 'Initial trigger starts here', mode: 'browser', url: 'app.local/input' },
              { code: '02', title: 'Stage 02 · Process', sub: 'Background layer runs', mode: 'terminal', url: 'core.local/process' },
              { code: '03', title: 'Stage 03 · Output', sub: 'Final outcome triggers', mode: 'browser', url: 'app.local/output', danger: true },
            ];

      // Active Stage Focus across full duration (t=0..0.33 -> Stage 0, 0.33..0.66 -> Stage 1, 0.66..1.0 -> Stage 2)
      const normT = h.clamp01(t / Math.max(1.2, dur));
      const activeStage = normT < 0.34 ? 0 : normT < 0.67 ? 1 : 2;
      const stageWeights = [0, 1, 2].map((i) => {
        const center = i === 0 ? 0.17 : i === 1 ? 0.50 : 0.84;
        const dist = Math.abs(normT - center);
        return i === activeStage ? 1 : h.clamp01(1 - (dist - 0.16) / 0.14) * 0.45;
      });

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      if (h.showTopBadges === true) {
        ui.drawStatusPill(ctx, 960, 118, badge, {
          theme: th.isLight,
          variant: activeStage === 2 ? 'danger' : 'amber',
          align: 'center',
          fontSize: 18,
          pulseT: t,
        });
      }

      const cw = 480;
      const ch = 410;
      const gap = 84;
      const startX = (1920 - (cw * 3 + gap * 2)) / 2;
      const y = (h.showTopBadges === true ? 260 : 326) + intro.y;
      const midY = y + ch / 2;

      // Draw animated connector data pipes FIRST behind windows
      for (let c = 0; c < 2; c++) {
        const px1 = startX + c * (cw + gap) + cw - 4;
        const px2 = px1 + gap + 8;
        const pipeActive = activeStage >= c + 1 || (activeStage === c && normT > (c === 0 ? 0.18 : 0.52));
        ctx.save();
        ctx.strokeStyle = pipeActive ? (c === 1 ? pal.danger : pal.iosBlue) : pal.borderStrong;
        ctx.lineWidth = pipeActive ? 3.5 : 2;
        ctx.setLineDash([8, 8]);
        ctx.lineDashOffset = -t * 48;
        ctx.beginPath();
        ctx.moveTo(px1, midY);
        ctx.lineTo(px2, midY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Glowing live data packet gliding across connector
        const pktPhase = (t * 0.95 + c * 0.42) % 1;
        const pktX = h.lerp(px1 + 8, px2 - 8, pktPhase);
        ctx.fillStyle = c === 1 ? pal.danger : pal.iosBlue;
        ctx.globalAlpha = pipeActive ? 0.95 : 0.35;
        ctx.beginPath();
        ctx.arc(pktX, midY, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = pipeActive ? 0.28 : 0.10;
        ctx.beginPath();
        ctx.arc(pktX, midY, 17, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Draw 3 realistic elevated OS/App windows with smooth camera focus
      stages.forEach((stItem, idx) => {
        const st = h.enterBlock(t, 0.08 + idx * 0.12, 0.32, 16);
        const sx = startX + idx * (cw + gap);
        const isFocused = idx === activeStage;
        const wFactor = stageWeights[idx];
        const focusScale = h.lerp(0.95, 1.06, wFactor);
        const focusAlpha = h.lerp(0.36, 1.0, wFactor);
        const isLast = idx === 2 || Boolean(stItem.danger);
        const accentCol = isLast ? pal.danger : idx === 1 ? pal.amber : pal.iosBlue;
        const winMode = stItem.mode || (idx === 1 ? 'terminal' : 'browser');

        ctx.save();
        ctx.globalAlpha = st.alpha * focusAlpha;
        ctx.translate(sx + cw / 2, y + ch / 2 + st.y);
        ctx.scale(focusScale, focusScale);
        ctx.translate(-(sx + cw / 2), -(y + ch / 2 + st.y));

        const win = ui.drawBrowserWindow(ctx, sx, y + st.y, cw, ch, {
          theme: th.isLight,
          mode: winMode,
          title: winMode === 'terminal' ? `node-0${idx + 1} — relay` : undefined,
          url: stItem.url || (idx === 0 ? 'https://portal-link.co' : 'https://banka-onay.tr'),
          suspiciousUrl: isLast,
          borderColor: isFocused ? accentCol : undefined,
          shadowStrength: isFocused ? 1.25 : 0.65,
        });

        const cx = win.contentX + 28;
        const cwIn = win.contentW - 56;
        const isTerm = winMode === 'terminal';

        // Stage number + active live status pill
        ui.drawStatusPill(
          ctx,
          cx,
          win.contentY + 38,
          `${isTr ? 'AŞAMA' : 'STEP'} ${stItem.code || `0${idx + 1}`}${isFocused ? (isTr ? ' · AKTİF' : ' · LIVE') : ''}`,
          {
            theme: isTerm ? false : th.isLight,
            variant: isLast ? 'danger' : idx === 1 ? 'amber' : 'blue',
            fontSize: 15,
            pulseT: isFocused ? t : undefined,
            dot: isFocused,
          }
        );

        // Clean big stage headline
        const titleStr = fmt(stItem.title || '', h);
        const tFs = h.fitFontSize(titleStr, cwIn, 40, 26, 700, 'display');
        ctx.font = h.fontSpec('display', tFs, 700);
        ctx.fillStyle = isTerm ? '#F3F4F6' : pal.text;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const tLines = wrapLines(ctx, titleStr, cwIn, 2);
        tLines.forEach((ln, li) => {
          ctx.fillText(ln, cx, win.contentY + 114 + li * Math.round(tFs * 1.2));
        });

        // Clean subtitle
        const subStr = fmt(stItem.sub || '', h);
        ctx.font = h.fontSpec(isTerm ? 'mono' : 'body', isTerm ? 20 : 23, 400);
        ctx.fillStyle = isTerm ? '#9CA3AF' : pal.muted;
        const sLines = wrapLines(ctx, subStr, cwIn, 2);
        sLines.forEach((ln, li) => {
          ctx.fillText(ln, cx, win.contentY + 216 + li * 31);
        });

        // Subtle live activity progress bar at bottom of active window
        const barY = win.contentY + win.contentH - 36;
        ctx.fillStyle = isTerm ? 'rgba(255,255,255,0.08)' : pal.subtle;
        ctx.beginPath();
        ctx.roundRect(cx, barY, cwIn, 8, 4);
        ctx.fill();
        const localStageP = isFocused
          ? h.clamp01((normT - idx * 0.33) / 0.33)
          : idx < activeStage
            ? 1
            : 0.08;
        ctx.fillStyle = accentCol;
        ctx.beginPath();
        ctx.roundRect(cx, barY, Math.max(16, cwIn * localStageP), 8, 4);
        ctx.fill();

        ctx.restore();
      });

      ctx.restore();
      const cap = props.caption !== undefined ? props.caption : (isTr ? 'Her aşama ekranın arkasında saniyeler içinde işler.' : 'Every step runs silently behind the screen.');
      drawCap(ctx, cap, 886, th, h, h.enterBlock(t, 0.30, 0.36, 12).alpha);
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

  // 13. cognitive_fatigue_meter (V4.0 Modern Dark iOS Focus / Attention Card + Animated Security Toggle OFF, ZERO Excel Gauge!)
  {
    id: 'cognitive_fatigue_meter',
    label: 'Cognitive Fatigue & Alarm Card',
    labelTr: 'Zihinsel Yorgunluk & Odak Kartı',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: 'Mental fatigue quietly turns off your built-in alarm.',
    defaultCaptionTr: 'Zihinsel yorgunluk içindeki tehlike alarmını sessizce kapatır.',
    defaultBadge: 'FOCUS · FATIGUE',
    defaultBadgeTr: 'ODAK · YORGUNLUK',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const ui = h.ui;
      const pal = ui.getUiTheme(th);
      const intro = h.enterBlock(t, 0.04, 0.36, 18);
      const normT = h.clamp01(t / Math.max(1.2, dur));

      // 3-beat living sequence across entire scene:
      // 0.00..0.38 -> attention drains from 84% down to 18%
      // 0.42..0.64 -> "Güvenlik Alarmı" toggle smoothly slides from ON (1) -> OFF (0)
      // 0.64..1.00 -> soft coral warning accent settles & pulses
      const drainRaw = h.clamp01((normT - 0.08) / 0.52);
      const drainEased = 1 - Math.pow(1 - drainRaw, 2.2);
      const attentionLevel = h.lerp(0.84, 0.18, drainEased);
      const toggleSlide = h.clamp01((normT - 0.42) / 0.22);
      const toggleEased = toggleSlide * toggleSlide * (3 - 2 * toggleSlide);
      const toggleOnProgress = 1 - toggleEased; // 1 = ON -> 0 = OFF
      const isAlarmOff = toggleOnProgress < 0.35;

      const cardW = 1140;
      const cardH = 580;
      const cardX = (1920 - cardW) / 2;
      const cardY = (h.showInfographicCaption === true ? 175 : 242) + intro.y;

      ctx.save();
      ctx.globalAlpha = intro.alpha;

      // Modern elevated Focus / Attention card (zero neon green/yellow!)
      ui.drawElevatedSurface(ctx, cardX, cardY, cardW, cardH, {
        theme: th.isLight,
        radius: 28,
        shadowStrength: 1.2,
        borderColor: isAlarmOff ? pal.dangerBorder : pal.borderStrong,
        borderWidth: isAlarmOff ? 1.8 : 1.2,
        accentBarColor: isAlarmOff ? pal.danger : pal.amber,
        accentBarWidth: 6,
      });

      // Top bar: Time + Fatigue Mode label left, dynamic status pill right
      const padX = 56;
      ctx.font = h.fontSpec('mono', 22, 600);
      ctx.fillStyle = pal.muted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        isTr ? '19:45  ·  Yorgunluk Modu' : '19:45  ·  Fatigue Mode',
        cardX + padX,
        cardY + 58
      );

      const pillLabel = isAlarmOff
        ? (isTr ? 'ALARM KAPALI' : 'ALARM OFF')
        : attentionLevel < 0.5
          ? (isTr ? 'DİKKAT DÜŞTÜ' : 'LOW FOCUS')
          : (isTr ? 'ODAK AKTİF' : 'FOCUS ACTIVE');
      ui.drawStatusPill(ctx, cardX + cardW - padX, cardY + 58, pillLabel, {
        theme: th.isLight,
        variant: isAlarmOff ? 'danger' : attentionLevel < 0.5 ? 'amber' : 'sage',
        align: 'right',
        fontSize: 18,
        pulseT: isAlarmOff ? t : undefined,
      });

      // Divider
      ctx.fillStyle = pal.border;
      ctx.fillRect(cardX + padX, cardY + 104, cardW - padX * 2, 1.2);

      // Section 1: Mental Attention Segmented Bar
      ctx.font = h.fontSpec('body', 26, 600);
      ctx.fillStyle = pal.text;
      ctx.textAlign = 'left';
      ctx.fillText(
        isTr ? 'Zihinsel Dikkat & Sorgulama Kapasitesi' : 'Cognitive Attention & Verification Level',
        cardX + padX,
        cardY + 156
      );

      const pctInt = Math.round(attentionLevel * 100);
      ctx.font = h.fontSpec('mono', 34, 600);
      ctx.fillStyle = isAlarmOff ? pal.danger : attentionLevel < 0.5 ? pal.amber : pal.sage;
      ctx.textAlign = 'right';
      ctx.fillText(`%${pctInt}`, cardX + cardW - padX, cardY + 156);

      ui.drawSegmentedBar(ctx, cardX + padX, cardY + 196, cardW - padX * 2, 56, attentionLevel, {
        theme: th.isLight,
        segments: 12,
        gap: 12,
      });

      // Scale captions beneath segmented bar
      ctx.font = h.fontSpec('mono', 16, 500);
      ctx.fillStyle = pal.muted;
      ctx.textAlign = 'left';
      ctx.fillText(isTr ? 'KRİTİK YORGUNLUK' : 'CRITICAL FATIGUE', cardX + padX, cardY + 278);
      ctx.textAlign = 'right';
      ctx.fillText(isTr ? 'TAM TETİKTE' : 'FULL ALERT', cardX + cardW - padX, cardY + 278);

      // Section 2: Interactive OS Toggle Row — "Güvenlik Alarmı" switching AÇIK -> KAPALI
      const rowX = cardX + padX;
      const rowY = cardY + 332;
      const rowW = cardW - padX * 2;
      const rowH = 186;
      ui.drawElevatedSurface(ctx, rowX, rowY, rowW, rowH, {
        theme: th.isLight,
        radius: 22,
        elevated: false,
        surfaceTop: isAlarmOff
          ? th.isLight
            ? '#FFF5F5'
            : '#22171B'
          : th.isLight
            ? '#F6F4EE'
            : '#1C222B',
        surfaceBottom: isAlarmOff
          ? th.isLight
            ? '#FEECEC'
            : '#1C1418'
          : th.isLight
            ? '#F1EFE8'
            : '#171C23',
        borderColor: isAlarmOff ? pal.dangerBorder : pal.border,
      });

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = h.fontSpec('display', 42, 700);
      ctx.fillStyle = pal.text;
      ctx.fillText(
        isTr ? 'Güvenlik Alarmı' : 'Built-in Security Alarm',
        rowX + 38,
        rowY + 68
      );

      ctx.font = h.fontSpec('body', 24, 400);
      ctx.fillStyle = pal.muted;
      ctx.fillText(
        isTr ? 'Şüpheli link, gönderici ve tutar denetimi' : 'Suspicious link, sender & amount verification',
        rowX + 38,
        rowY + 124
      );

      // Big crisp iOS Toggle Switch on right + AÇIK / KAPALI state label
      const togW = 136;
      const togH = 74;
      const togX = rowX + rowW - togW - 40;
      const togY = rowY + (rowH - togH) / 2 - 10;
      ui.drawToggleSwitch(ctx, togX, togY, togW, togH, toggleOnProgress, {
        theme: th.isLight,
        offDanger: true,
      });

      ctx.font = h.fontSpec('mono', 20, 600);
      ctx.fillStyle = isAlarmOff ? pal.danger : pal.sage;
      ctx.textAlign = 'center';
      ctx.fillText(
        isAlarmOff ? (isTr ? 'KAPALI' : 'OFF') : (isTr ? 'AÇIK' : 'ON'),
        togX + togW / 2,
        togY + togH + 26
      );

      ctx.restore();
      const cap = props.caption !== undefined ? props.caption : (isTr ? 'Zihinsel yorgunluk içindeki tehlike alarmını sessizce kapatır.' : 'Mental fatigue quietly turns off your built-in alarm.');
      drawCap(ctx, cap, 888, th, h, h.enterBlock(t, 0.28, 0.36, 12).alpha);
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

  // 16. notification_flood (V4.0 Realistic Close-Up Lock Screen OS Notification Stack — ZERO wireframe red boxes!)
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
      const ui = h.ui;
      const pal = ui.getUiTheme(th);
      const intro = h.enterBlock(t, 0.04, 0.34, 16);
      const items = Array.isArray(props.items) && props.items.length >= 2
        ? props.items.slice(0, 4)
        : isTr
          ? [
              { app: 'MESAJLAR', icon: 'sms', time: '14 dk önce', title: 'Yeni Mesaj', text: 'Günlük rutin bildirim.' },
              { app: 'E-POSTA', icon: 'mail', time: '6 dk önce', title: 'Haftalık Özet', text: 'Özet raporunuz hazırlandı.' },
              { app: 'BİLDİRİM', icon: 'alert', time: 'şimdi', title: fmt(props.alertTitle || 'Kritik Uyarı', h), text: fmt(props.alertBody || props.caption || 'Detayları incelemek için açın.', h), link: props.alertLink || '', alert: true },
              { app: 'SİSTEM', icon: 'bank', time: '2 dk önce', title: 'Durum Güncellemesi', text: 'Hesap özetiniz güncellendi.' },
            ]
          : [
              { app: 'MESSAGES', icon: 'sms', time: '14m ago', title: 'New Message', text: 'Routine daily notification.' },
              { app: 'MAIL', icon: 'mail', time: '6m ago', title: 'Weekly Digest', text: 'Your weekly summary is ready.' },
              { app: 'ALERT', icon: 'alert', time: 'now', title: fmt(props.alertTitle || 'Critical Alert', h), text: fmt(props.alertBody || props.caption || 'Open to inspect details.', h), link: props.alertLink || '', alert: true },
              { app: 'SYSTEM', icon: 'bank', time: '2m ago', title: 'Status Update', text: 'Your account summary updated.' },
            ];
      const normT = h.clamp01(t / Math.max(1.2, dur));
      const focusP = h.clamp01((normT - 0.24) / 0.34);

      ctx.save();
      ctx.globalAlpha = intro.alpha;

      // Subtle authentic lock-screen clock header above the notification stack
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = h.fontSpec('body', 68, 700);
      ctx.fillStyle = pal.text;
      ctx.globalAlpha = intro.alpha * h.lerp(0.92, 0.42, focusP);
      ctx.fillText('21:42', 960, 108);
      ctx.font = h.fontSpec('body', 21, 500);
      ctx.fillStyle = pal.muted;
      ctx.fillText(isTr ? 'Kilit Ekranı · 4 Yeni Bildirim' : 'Lock Screen · 4 Notifications', 960, 162);
      ctx.globalAlpha = intro.alpha;

      const cw = 980;
      const cx = (1920 - cw) / 2;
      const startY = 202 + intro.y;

      // Draw benign notifications first, then alert notification on top so zoom/shadow sits above all
      const drawOne = (it, idx) => {
        const st = h.enterBlock(t, 0.06 + idx * 0.10, 0.36, -24);
        const cardH = it.alert ? 154 : 124;
        const y = startY + idx * 144 + (idx > 2 ? 26 : 0) + st.y;
        const isAlert = Boolean(it.alert);
        const dimAlpha = isAlert ? 1 : h.lerp(0.94, 0.24, focusP);
        const scale = isAlert ? h.lerp(1.0, 1.06, focusP) : h.lerp(1.0, 0.96, focusP);

        ctx.save();
        ctx.globalAlpha = st.alpha * dimAlpha;
        ctx.translate(960, y + cardH / 2);
        ctx.scale(scale, scale);
        ctx.translate(-960, -(y + cardH / 2));

        ui.drawOSNotificationBanner(ctx, cx, y, cw, cardH, {
          theme: th.isLight,
          appName: it.app,
          timeAgo: it.time,
          iconKind: it.icon,
          title: fmt(it.title, h),
          body: fmt(it.text, h),
          link: it.link || null,
          suspicious: isAlert,
          titleSize: isAlert ? 26 : 23,
          bodySize: isAlert ? 21 : 19,
          shadowStrength: isAlert ? 1.35 : 0.7,
        });

        ctx.restore();
      };

      items.forEach((it, idx) => {
        if (!it.alert) drawOne(it, idx);
      });
      items.forEach((it, idx) => {
        if (it.alert) drawOne(it, idx);
      });

      ctx.restore();
      const cap = props.caption !== undefined ? props.caption : (isTr ? 'Günlük bildirim gürültüsü içinde tek bir tuzak fark edilmez.' : 'Buried in daily noise, one alert slips past your guard.');
      drawCap(ctx, cap, 926, th, h, h.enterBlock(t, 0.30, 0.36, 12).alpha);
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
      const signals = Array.isArray(props.signals) && props.signals.length >= 2
        ? props.signals.slice(0, 3).map((s) => fmt(s, h))
        : isTr
          ? ['🔒 Güvenli Görünen Bağlantı Simgesi', '🏛️ Tanıdık Marka & Kurum Görünümü', '📱 Profesyonel Arayüz Tasarımı']
          : ['🔒 Familiar Security Iconography', '🏛️ Recognizable Brand Identity', '📱 Polished Interface Layout'];
      const displayUrl = fmt(props.url || (isTr ? 'https://ornek-sayfa.example' : 'https://example-page.example'), h);

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, badge, 960, 118, th, h, th.accent, 1);

      const cw = 1140;
      const ch = 490;
      const cx = 960 - cw / 2;
      const cy = (h.showTopBadges === true ? 215 : 288) + intro.y;
      const ui = h.ui;
      const pal = ui.getUiTheme(th);

      const win = ui.drawBrowserWindow(ctx, cx, cy, cw, ch, {
        theme: th.isLight,
        mode: 'browser',
        url: displayUrl,
        suspiciousUrl: false,
      });

      // 3 misleading trust rows positioned cleanly on left with generous right clearance for stamp
      signals.forEach((sig, idx) => {
        const st = h.enterBlock(t, 0.14 + idx * 0.14, 0.32, 12);
        ctx.save();
        ctx.globalAlpha = st.alpha;
        ctx.font = h.fontSpec('body', 29, 600);
        ctx.fillStyle = pal.text;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(sig, win.contentX + 54, win.contentY + 96 + idx * 106 + st.y);
        ctx.restore();
      });

      // Compact angled red stamp in upper-right clearance zone (-8deg) — ZERO overlap with all 3 trust rows!
      const stampP = h.popEmphasis(t, 0.48, 0.36);
      if (t >= 0.46) {
        ctx.save();
        ctx.translate(cx + cw - 215, win.contentY + 96);
        ctx.rotate(-0.14); // -8 deg
        const sc = h.lerp(1.32, 1.0, stampP);
        ctx.scale(sc, sc);
        ctx.globalAlpha = h.clamp01((t - 0.46) / 0.16);
        const sw = 336;
        const sh = 68;
        ctx.fillStyle = th.isLight ? 'rgba(246,243,237,0.95)' : 'rgba(18,21,26,0.94)';
        ctx.beginPath();
        ctx.roundRect(-sw / 2, -sh / 2, sw, sh, 12);
        ctx.fill();
        if (rc) {
          rc.rectangle(-sw / 2, -sh / 2, sw, sh, {
            stroke: pal.danger, strokeWidth: 3.6, roughness: 1.25, seed: h.seed + 1701,
          });
        }
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = h.fontSpec('mono', 24, 600);
        ctx.fillStyle = pal.danger;
        ctx.fillText(up(stampText, isTr), 0, 1);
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
      const rawLines = Array.isArray(props.lines) && props.lines.length >= 2
        ? props.lines.slice(0, 5)
        : props.caption || props.title
          ? [
              { text: fmt(props.title || props.caption, h), reveal: true, accent: 'amber' },
              ...(props.subtitle ? [{ text: fmt(props.subtitle, h), reveal: true, accent: 'danger' }] : []),
            ]
          : isTr
            ? [
                { text: 'Kayıt 01: Birinci gözlem verisi.' },
                { text: 'Kayıt 02: Temel bağlantı noktası.', reveal: true, accent: 'amber' },
                { text: 'Kayıt 03: Doğrulanan ana bulgu.', reveal: true, accent: 'danger' },
              ]
            : [
                { text: 'Entry 01: Primary observed record.' },
                { text: 'Entry 02: Core connecting detail.', reveal: true, accent: 'amber' },
                { text: 'Entry 03: Verified primary finding.', reveal: true, accent: 'danger' },
              ];
      const lines = rawLines;

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, badge, 960, 114, th, h, th.accent, 1);

      const dx = 310;
      const dw = 1300;
      // V4.3.1 Dynamic height for cream paper dossier card — zero 70% empty paper when 1-2 lines!
      const rowStep = lines.length <= 2 ? 96 : lines.length === 3 ? 98 : 94;
      const topHeaderSpace = 148;
      const bottomPad = 68;
      const dh = Math.max(320, Math.min(620, topHeaderSpace + lines.length * rowStep + bottomPad - 32));
      const dy = Math.round((1080 - dh) / 2) + intro.y;
      // Warm cream paper dossier card with soft layered shadow & crisp subtle warm gray border
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.34)';
      ctx.shadowBlur = 40;
      ctx.shadowOffsetY = 18;
      ctx.beginPath();
      ctx.roundRect(dx, dy, dw, dh, 16);
      const paperGrad = ctx.createLinearGradient(dx, dy, dx, dy + dh);
      paperGrad.addColorStop(0, '#F7F4EC');
      paperGrad.addColorStop(1, '#EFEAE0');
      ctx.fillStyle = paperGrad;
      ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.roundRect(dx + 0.5, dy + 0.5, dw - 1, dh - 1, 16);
      ctx.strokeStyle = 'rgba(20, 20, 20, 0.08)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#141518';
      ctx.fillRect(dx + 56, dy + 44, dw - 112, 5);
      ctx.font = h.fontSpec('mono', 18, 600);
      ctx.fillStyle = '#D93829';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(isTr ? 'DOSYA KESİTİ · DEŞİFRE KAYDI' : 'CASE EXCERPT · DECLASSIFIED', dx + 56, dy + 62);

      let revCount = 0;
      lines.forEach((ln, idx) => {
        const y = dy + topHeaderSpace + idx * rowStep;
        const txt = fmt(typeof ln === 'string' ? ln : ln.text, h);
        const isRev = Boolean(typeof ln === 'object' && ln.reveal);
        // V4.3.1 Documentary warm amber / coral brush (no neon fluorescent yellow!)
        const col = typeof ln === 'object' && ln.accent === 'danger' ? 'rgba(239, 68, 68, 0.18)' : 'rgba(245, 158, 11, 0.26)';
        // V3.9 Progressive Focus: lines reveal sequentially (active=1.0, past=0.42, upcoming=0.14)
        const pf = typeof h.computeProgressiveLineAlpha === 'function'
          ? h.computeProgressiveLineAlpha(idx, lines.length, t, dur, h.sceneWords)
          : { alpha: 1, state: 'active', isActive: true };

        ctx.save();
        ctx.globalAlpha = intro.alpha * pf.alpha;
        const lFs = h.fitFontSize(txt, dw - 130, 36, 24, isRev || pf.isActive ? 700 : 500, 'body');
        ctx.font = h.fontSpec('body', lFs, isRev || pf.isActive ? 700 : 500);
        const tw = Math.min(dw - 130, ctx.measureText(txt).width);

        if (isRev) {
          const delay = 0.20 + revCount * 0.35;
          revCount++;
          const liftP = pf.state === 'upcoming' ? 0 : h.clamp01((t - delay) / 0.42);
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.roundRect(dx + 50, y - 5, Math.max(8, tw * liftP + 18), lFs + 16, 7);
          ctx.fill();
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
      const focusLine = fmt(props.focusLine || props.caption || props.title || (isTr ? 'Kritik detay metni.' : 'Key detail excerpt.'), h);
      const bgLines = Array.isArray(props.bgLines) && props.bgLines.length > 0
        ? props.bgLines.slice(0, 4).map((l) => fmt(l, h))
        : [];

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, badge, 960, 118, th, h, th.danger, 1);

      // Dimmed background fine-print sheet (V4.3: neutral abstract document bars unless explicit bgLines provided!)
      const bx = 340;
      const by = 205 + intro.y;
      const bw = 1240;
      const bh = 540;
      cardSurface(ctx, bx, by, bw, bh, 20, th);

      ctx.save();
      if (bgLines.length > 0) {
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
      } else {
        const barFracs = [0.76, 0.88, 0.64, 0.82];
        ctx.fillStyle = th.isLight ? 'rgba(20,24,33,0.09)' : 'rgba(244,239,230,0.08)';
        barFracs.forEach((frac, idx) => {
          ctx.beginPath();
          ctx.roundRect(bx + 60, by + 76 + idx * 118, (bw - 120) * frac, 22, 6);
          ctx.fill();
        });
      }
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
      if (h.showTopBadges === true) {
        ctx.font = h.fontSpec('mono', 18, 600);
        ctx.fillStyle = th.danger;
        ctx.fillText(isTr ? 'KRİTİK SATIR' : 'KEY LINE', 960, zy + 48);
      }

      const fs = h.fitFontSize(focusLine, zw - 110, 46, 26, 700, 'display');
      ctx.font = h.fontSpec('display', fs, 700);
      ctx.fillStyle = th.text;
      ctx.fillText(focusLine, 960, h.showTopBadges === true ? zy + 124 : zy + zh / 2);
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

      if (h.showTopBadges === true) {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = h.fontSpec('mono', 20, 600);
        ctx.fillStyle = stampCol;
        ctx.fillText(up(fmt(badge, h), isTr), cx + 68, cy + 98);
      }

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
          ? ['İlk bakışta görünen taraf', 'Yüzeydeki temel vaat']
          : ['Visible surface layer', 'Stated initial promise'];
      const rightItems = Array.isArray(props.rightItems) && props.rightItems.length
        ? props.rightItems.slice(0, 3)
        : isTr
          ? ['Arka plandaki gerçek işleyiş', 'Doğrudan oluşan sonuç']
          : ['Underlying mechanism', 'Actual measured outcome'];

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
