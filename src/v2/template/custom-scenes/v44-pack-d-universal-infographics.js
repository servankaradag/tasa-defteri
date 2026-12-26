/**
 * V4.4 Pack D — +8 Universal Documentary Infographics (v44-pack-d-universal-infographics.js)
 * -----------------------------------------------------------------------------------------
 * Topic-agnostic, 100% props-driven broadcast infographics designed for ANY documentary niche
 * (cybercrime, technology, economy, psychology, history, law) to drastically reduce kinetic_beat
 * monotony while adhering strictly to:
 * - V4.3.1 Visual Polish (luminous amber/red gradient frames, #1C232E -> #10141C glass depth, 1px top sheen)
 * - Clean Canvas (zero background grids, zero top slide badges, zero bottom captions by default)
 * - 100% deterministic rendering (ZERO Math.random())
 * - Full dark_slate, newsprint, and ProRes 4444 alpha [0,0,0,0] compatibility
 * - Zero hardcoded topic strings or generic placeholders
 */

import { drawElevatedSurface, drawAccentGradientBorder, getUiTheme } from '../realistic-ui-kit.js';

function isMeaningfulSlotText(val) {
  const s = String(val || '').trim();
  if (s.length < 2) return false;
  if (/^0?\d+[.)]?$/.test(s)) return false;
  return /[a-zA-ZçğıöşüÇĞİÖŞÜ]{2,}/.test(s);
}

function fmt(text, h) {
  const clean = h.cleanDisplayText(String(text || ''));
  if (!clean) return '';
  return typeof h.formatNumbersInText === 'function'
    ? h.formatNumbersInText(clean, h.isTr ? 'tr' : 'en')
    : clean;
}

function wrapLines(ctx, text, maxW, maxLines = 3) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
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
        let tail = words[i];
        for (let j = i + 1; j < words.length; j++) {
          const cand = `${tail} ${words[j]}`;
          if (ctx.measureText(cand).width <= maxW) tail = cand;
          else break;
        }
        lines.push(tail);
        return lines.slice(0, maxLines);
      }
    }
  }
  lines.push(cur);
  return lines.slice(0, maxLines);
}

function drawGlyphBadge(ctx, cx, cy, r, kind, isLight) {
  ctx.save();
  const isDanger = kind === 'x' || kind === 'alert';
  const isSuccess = kind === 'check';
  const bg = isDanger
    ? isLight ? 'rgba(220, 38, 38, 0.12)' : 'rgba(255, 90, 90, 0.16)'
    : isSuccess
      ? isLight ? 'rgba(22, 163, 74, 0.12)' : 'rgba(52, 211, 153, 0.16)'
      : isLight ? 'rgba(217, 119, 6, 0.14)' : 'rgba(255, 190, 66, 0.16)';
  const stroke = isDanger
    ? isLight ? '#DC2626' : '#FF6B6B'
    : isSuccess
      ? isLight ? '#15803D' : '#34D399'
      : isLight ? '#D97706' : '#FFD166';

  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.strokeStyle = stroke;
  ctx.lineWidth = Math.max(2.4, r * 0.16);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const d = r * 0.36;
  ctx.beginPath();
  if (kind === 'x') {
    ctx.moveTo(cx - d, cy - d);
    ctx.lineTo(cx + d, cy + d);
    ctx.moveTo(cx + d, cy - d);
    ctx.lineTo(cx - d, cy + d);
  } else if (kind === 'check') {
    ctx.moveTo(cx - d * 1.05, cy + d * 0.05);
    ctx.lineTo(cx - d * 0.2, cy + d * 0.85);
    ctx.lineTo(cx + d * 1.15, cy - d * 0.75);
  } else {
    // Exclamation / trigger mark
    ctx.moveTo(cx, cy - d * 1.05);
    ctx.lineTo(cx, cy + d * 0.28);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy + d * 0.88, Math.max(2, r * 0.09), 0, Math.PI * 2);
    ctx.fillStyle = stroke;
    ctx.fill();
    ctx.restore();
    return;
  }
  ctx.stroke();
  ctx.restore();
}

function parseNumericMagnitude(val) {
  const s = String(val || '').trim();
  if (!s) return null;
  const m = s.match(/(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)\s*(milyar|milyon|bin|k|m|b)?/i);
  if (!m) return null;
  const raw = m[1];
  const base = /\.\d{3}(?!\d)/.test(raw) ? Number(raw.replace(/\./g, '')) : Number(raw.replace(',', '.'));
  if (!Number.isFinite(base)) return null;
  const u = String(m[2] || '').toLowerCase();
  if (u === 'milyar' || u === 'b') return base * 1_000_000_000;
  if (u === 'milyon' || u === 'm') return base * 1_000_000;
  if (u === 'bin' || u === 'k') return base * 1_000;
  return base;
}

function drawFlowingArrow(ctx, x1, y1, x2, y2, progress, t, colorA, colorB, isLight) {
  if (progress <= 0.02) return;
  const curX = x1 + (x2 - x1) * progress;
  const curY = y1 + (y2 - y1) * progress;
  ctx.save();
  const grad = ctx.createLinearGradient(x1, y1, x2, y2);
  grad.addColorStop(0, colorA);
  grad.addColorStop(1, colorB);
  if (!isLight) {
    ctx.shadowColor = colorB;
    ctx.shadowBlur = 12;
  }
  ctx.strokeStyle = grad;
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(curX, curY);
  ctx.stroke();

  if (progress > 0.78) {
    const ang = Math.atan2(y2 - y1, x2 - x1);
    const hl = 13;
    ctx.beginPath();
    ctx.moveTo(curX - hl * Math.cos(ang - 0.55), curY - hl * Math.sin(ang - 0.55));
    ctx.lineTo(curX + 2 * Math.cos(ang), curY + 2 * Math.sin(ang));
    ctx.lineTo(curX - hl * Math.cos(ang + 0.55), curY - hl * Math.sin(ang + 0.55));
    ctx.stroke();
  }

  // Deterministic traveling light packet along completed arrow
  if (progress > 0.92) {
    const ph = (t * 0.95) % 1;
    const px = x1 + (x2 - x1) * ph;
    const py = y1 + (y2 - y1) * ph;
    ctx.beginPath();
    ctx.arc(px, py, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = isLight ? colorB : '#FFF7E0';
    ctx.fill();
  }
  ctx.restore();
}

export const V44_PACK_D_UNIVERSAL_INFOGRAPHICS = [
  // ==========================================================================
  // 1. cause_effect_chain — Neden -> Mekanizma -> Sonuç (3 Luminous Glass Cards)
  // ==========================================================================
  {
    id: 'cause_effect_chain',
    label: 'Cause → Mechanism → Effect',
    labelTr: 'Neden → Mekanizma → Sonuç',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const rawSteps = Array.isArray(props.steps) && props.steps.length >= 2
        ? props.steps.slice(0, 3)
        : [props.step1, props.step2, props.step3].filter(Boolean);
      const steps = rawSteps
        .map((s) =>
          typeof s === 'string'
            ? { title: fmt(s, h), detail: '' }
            : { title: fmt(s?.title || s?.label || '', h), detail: fmt(s?.detail || s?.sub || s?.desc || '', h) }
        )
        .filter((s) => isMeaningfulSlotText(s.title) || isMeaningfulSlotText(s.detail));
      if (steps.length < 2) return;

      const count = steps.length;
      const gap = count === 2 ? 130 : 88;
      const cardW = count === 2 ? 680 : 482;
      const cardH = 420;
      const totalW = count * cardW + (count - 1) * gap;
      const startX = Math.round((1920 - totalW) / 2);
      const baseY = Math.round((1080 - cardH) / 2);

      // V5.0.1 Duration-Paced Stagger (0% -> 58% of dur) + Compact Dynamic Card Height
      const paceWin = Math.max(1.2, dur * 0.58);
      let maxContentH = 0;
      steps.forEach((st) => {
        const tFs = h.fitFontSize(st.title, cardW - 72, 38, 26, 700, 'display');
        ctx.font = h.fontSpec('display', tFs, 700);
        const tLs = wrapLines(ctx, st.title, cardW - 72, 3);
        let hEst = 112 + tLs.length * Math.round(tFs * 1.24);
        if (st.detail) {
          ctx.font = h.fontSpec('body', 25, 500);
          const dLs = wrapLines(ctx, st.detail, cardW - 72, 3);
          hEst += 42 + dLs.length * 36;
        }
        if (hEst > maxContentH) maxContentH = hEst;
      });
      const dynCardH = Math.max(248, Math.min(410, maxContentH + 44));
      const dynBaseY = Math.round((1080 - dynCardH) / 2);

      steps.forEach((st, idx) => {
        const delay = idx === 0 ? 0.02 : (idx / Math.max(1, count - 1)) * paceWin * 0.82;
        const enter = h.enterBlock(t, delay, 0.36, 22);
        if (enter.alpha <= 0.01) return;
        const x = startX + idx * (cardW + gap);
        const y = dynBaseY + enter.y;
        const isLast = idx === count - 1;
        const isMid = idx === 1 && count === 3;
        const accentVariant = isLast ? 'danger' : isMid ? 'amber' : 'none';
        const accentCol = isLast
          ? th.isLight ? '#DC2626' : '#FF6B6B'
          : th.isLight ? '#D97706' : '#FFD166';

        ctx.save();
        ctx.globalAlpha = enter.alpha;

        drawElevatedSurface(ctx, x, y, cardW, dynCardH, {
          theme: th.isLight,
          radius: 24,
          shadowStrength: 1.05,
          accentVariant,
          borderWidth: accentVariant === 'none' ? 1.25 : 2.0,
        });

        // Subtle top accent bar + step index
        ctx.fillStyle = accentCol;
        ctx.beginPath();
        ctx.roundRect(x + 36, y + 36, 56, 5, 3);
        ctx.fill();

        ctx.font = h.fontSpec('mono', 20, 600);
        ctx.fillStyle = accentCol;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(`0${idx + 1}`, x + cardW - 36, y + 39);

        // Title
        const tFs = h.fitFontSize(st.title, cardW - 72, 38, 26, 700, 'display');
        ctx.font = h.fontSpec('display', tFs, 700);
        ctx.fillStyle = ui.text;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        const tLines = wrapLines(ctx, st.title, cardW - 72, 3);
        const tLineH = Math.round(tFs * 1.24);
        const titleTopY = st.detail ? y + 92 : y + Math.round((cardH - tLines.length * tLineH) / 2) + 8;
        tLines.forEach((ln, li) => ctx.fillText(ln, x + 36, titleTopY + li * tLineH));

        if (st.detail) {
          const divY = titleTopY + tLines.length * tLineH + 22;
          ctx.fillStyle = th.isLight ? 'rgba(20,20,20,0.09)' : 'rgba(255,255,255,0.08)';
          ctx.fillRect(x + 36, divY, cardW - 72, 1.5);

          ctx.font = h.fontSpec('body', 25, 500);
          ctx.fillStyle = ui.muted;
          const dLines = wrapLines(ctx, st.detail, cardW - 72, 3);
          dLines.forEach((ln, li) => ctx.fillText(ln, x + 36, divY + 24 + li * 36));
        }

        ctx.restore();

        // Connecting arrow to next card (duration-paced)
        if (idx < count - 1) {
          const arrDelay = ((idx + 0.45) / Math.max(1, count - 1)) * paceWin * 0.82;
          const arrP = h.clamp01((t - arrDelay) / 0.34);
          const ax1 = x + cardW + 14;
          const ax2 = x + cardW + gap - 14;
          const ay = dynBaseY + dynCardH / 2;
          drawFlowingArrow(
            ctx,
            ax1,
            ay,
            ax2,
            ay,
            arrP,
            t + idx * 0.35,
            idx === 0 ? '#FFD166' : '#FFBE42',
            idx === count - 2 ? '#FF6B6B' : '#D97706',
            th.isLight
          );
        }
      });
    },
  },

  // ==========================================================================
  // 2. myth_vs_fact_split — İddia / Yalan vs. Gerçek (Dual Luminous Glass Panels)
  // ==========================================================================
  {
    id: 'myth_vs_fact_split',
    label: 'Myth vs. Fact Split',
    labelTr: 'İddia vs. Gerçek Karşılaştırması',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const mythTitle = fmt(props.mythTitle || '', h);
      const factTitle = fmt(props.factTitle || '', h);
      const mythPoints = (Array.isArray(props.mythPoints) ? props.mythPoints : [])
        .map((p) => fmt(p, h))
        .filter(Boolean)
        .slice(0, 4);
      const factPoints = (Array.isArray(props.factPoints) ? props.factPoints : [])
        .map((p) => fmt(p, h))
        .filter(Boolean)
        .slice(0, 4);
      if (!mythTitle && !factTitle && mythPoints.length === 0 && factPoints.length === 0) return;

      const cardW = 768;
      const gap = 84;
      const maxPts = Math.max(mythPoints.length, factPoints.length, 1);
      const cardH = Math.max(430, Math.min(640, 210 + maxPts * 108));
      const lx = Math.round(960 - gap / 2 - cardW);
      const rx = Math.round(960 + gap / 2);
      const baseY = Math.round((1080 - cardH) / 2);

      const drawPanel = (x, title, points, variant, glyphKind, delay) => {
        const enter = h.enterBlock(t, delay, 0.38, 22);
        if (enter.alpha <= 0.01) return;
        const y = baseY + enter.y;
        const isDanger = variant === 'danger';
        const accentCol = isDanger
          ? th.isLight ? '#DC2626' : '#FF6B6B'
          : th.isLight ? '#D97706' : '#FFD166';

        ctx.save();
        ctx.globalAlpha = enter.alpha;
        drawElevatedSurface(ctx, x, y, cardW, cardH, {
          theme: th.isLight,
          radius: 26,
          shadowStrength: 1.1,
          accentVariant: variant,
          borderWidth: 2.0,
        });

        drawGlyphBadge(ctx, x + 68, y + 74, 28, glyphKind, th.isLight);

        const tFs = h.fitFontSize(title || (isDanger ? 'İDDİA' : 'GERÇEK'), cardW - 148, 38, 26, 700, 'display');
        ctx.font = h.fontSpec('display', tFs, 700);
        ctx.fillStyle = accentCol;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(title || (isDanger ? (h.isTr ? 'Görünen İddia' : 'Surface Claim') : (h.isTr ? 'Gerçek Tablo' : 'Verified Fact')), x + 116, y + 75);

        ctx.fillStyle = th.isLight ? 'rgba(20,20,20,0.09)' : 'rgba(255,255,255,0.08)';
        ctx.fillRect(x + 42, y + 128, cardW - 84, 1.5);

        const rowH = Math.min(112, (cardH - 172) / Math.max(1, points.length));
        points.forEach((pt, pi) => {
          const pIn = h.enterBlock(t, delay + 0.14 + pi * 0.12, 0.30, 14);
          if (pIn.alpha <= 0.01) return;
          const py = y + 178 + pi * rowH + pIn.y;
          ctx.save();
          ctx.globalAlpha = enter.alpha * pIn.alpha;
          drawGlyphBadge(ctx, x + 58, py + 4, 14, glyphKind, th.isLight);
          ctx.font = h.fontSpec('body', 28, 600);
          ctx.fillStyle = ui.text;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          const lines = wrapLines(ctx, pt, cardW - 134, 2);
          const startLy = py + 4 - ((lines.length - 1) * 34) / 2;
          lines.forEach((ln, li) => ctx.fillText(ln, x + 90, startLy + li * 34));
          ctx.restore();
        });

        ctx.restore();
      };

      drawPanel(lx, mythTitle, mythPoints, 'danger', 'x', 0.04);
      drawPanel(rx, factTitle, factPoints, 'amber', 'check', 0.18);

      // Center subtle vertical fading divider
      const divP = h.clamp01((t - 0.10) / 0.35);
      if (divP > 0.02) {
        ctx.save();
        const midGrad = ctx.createLinearGradient(960, baseY + 20, 960, baseY + cardH - 20);
        midGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        midGrad.addColorStop(0.5, th.isLight ? 'rgba(20, 20, 20, 0.16)' : 'rgba(255, 255, 255, 0.16)');
        midGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.strokeStyle = midGrad;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(960, baseY + 20);
        ctx.lineTo(960, baseY + 20 + (cardH - 40) * divP);
        ctx.stroke();
        ctx.restore();
      }
    },
  },

  // ==========================================================================
  // 3. consequence_cascade — Zincirleme Yıkım / Domino Etkisi (1 Trigger -> 3-4 Cascading Effects)
  // ==========================================================================
  {
    id: 'consequence_cascade',
    label: 'Consequence Cascade',
    labelTr: 'Zincirleme Yıkım Etkisi',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const triggerObj = typeof props.trigger === 'string'
        ? { title: fmt(props.trigger, h), detail: '' }
        : {
            title: fmt(props.trigger?.title || props.triggerTitle || '', h),
            detail: fmt(props.trigger?.detail || props.triggerDetail || '', h),
          };
      const effects = (Array.isArray(props.effects) ? props.effects : [])
        .map((e) =>
          typeof e === 'string'
            ? { title: fmt(e, h), detail: '' }
            : { title: fmt(e?.title || e?.label || '', h), detail: fmt(e?.detail || e?.sub || '', h) }
        )
        .filter((e) => isMeaningfulSlotText(e.title) || isMeaningfulSlotText(e.detail))
        .slice(0, 4);
      if (!isMeaningfulSlotText(triggerObj.title) || effects.length < 2) return;

      // V5.0.1 Dynamic Compact Card Height (ZERO 60%+ empty box!) + Duration-Paced Stagger (0% -> 62% of dur)
      const trigIn = h.enterBlock(t, 0.02, 0.34, 20);
      const lx = 122;
      const lw = 480;
      const tFs = h.fitFontSize(triggerObj.title, lw - 84, 40, 26, 700, 'display');
      ctx.font = h.fontSpec('display', tFs, 700);
      const tLines = wrapLines(ctx, triggerObj.title, lw - 84, 3);
      let dLines = [];
      if (triggerObj.detail) {
        ctx.font = h.fontSpec('body', 24, 500);
        dLines = wrapLines(ctx, triggerObj.detail, lw - 84, 3);
      }
      const trigContentH = 132 + tLines.length * Math.round(tFs * 1.24) + (dLines.length ? 22 + dLines.length * 34 : 0) + 42;
      const lh = Math.max(246, Math.min(396, trigContentH));
      const ly = Math.round((1080 - lh) / 2) + trigIn.y;

      // Left Trigger Card
      ctx.save();
      ctx.globalAlpha = trigIn.alpha;
      drawElevatedSurface(ctx, lx, ly, lw, lh, {
        theme: th.isLight,
        radius: 26,
        shadowStrength: 1.15,
        accentVariant: 'amber',
        borderWidth: 2.1,
        accentBarColor: '#FFBE42',
        accentBarWidth: 6,
      });

      drawGlyphBadge(ctx, lx + 68, ly + 68, 28, 'alert', th.isLight);

      ctx.font = h.fontSpec('display', tFs, 700);
      ctx.fillStyle = ui.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      tLines.forEach((ln, li) => ctx.fillText(ln, lx + 44, ly + 124 + li * Math.round(tFs * 1.24)));

      if (dLines.length > 0) {
        ctx.font = h.fontSpec('body', 24, 500);
        ctx.fillStyle = ui.muted;
        const dyStart = ly + 124 + tLines.length * Math.round(tFs * 1.24) + 20;
        dLines.forEach((ln, li) => ctx.fillText(ln, lx + 44, dyStart + li * 34));
      }
      ctx.restore();

      // Right Cascading Effect Cards (compact height sized to actual content!)
      const n = Math.max(1, effects.length);
      const rx = 748;
      const rw = 1050;
      const hasAnyDetail = effects.some((e) => Boolean(e.detail));
      const rowGap = 22;
      const rowH = hasAnyDetail ? (n >= 4 ? 140 : 156) : (n >= 4 ? 112 : 128);
      const totalH = n * rowH + (n - 1) * rowGap;
      const startY = Math.round((1080 - totalH) / 2);
      const cascadeWin = Math.max(1.1, dur * 0.60);

      effects.forEach((ef, idx) => {
        const delay = 0.14 + (idx / Math.max(1, n)) * cascadeWin;
        const cIn = h.enterBlock(t, delay, 0.34, 18);
        if (cIn.alpha <= 0.01) return;
        const ry = startY + idx * (rowH + rowGap) + cIn.y;
        const isEscalated = idx >= n - 2;
        const variant = isEscalated ? 'danger' : 'amber';
        const col = isEscalated ? (th.isLight ? '#DC2626' : '#FF6B6B') : (th.isLight ? '#D97706' : '#FFD166');

        // Smooth curved connector from trigger right center to row left center
        const connP = h.clamp01((t - (delay - 0.04)) / 0.28);
        if (connP > 0.02) {
          const sx = lx + lw + 6;
          const sy = ly + lh / 2;
          const ex = rx - 10;
          const ey = ry + rowH / 2;
          const cpx1 = sx + 74;
          const cpx2 = ex - 74;
          ctx.save();
          ctx.globalAlpha = cIn.alpha * 0.9;
          if (!th.isLight) {
            ctx.shadowColor = isEscalated ? 'rgba(255, 90, 90, 0.30)' : 'rgba(255, 190, 66, 0.28)';
            ctx.shadowBlur = 12;
          }
          ctx.strokeStyle = col;
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.bezierCurveTo(cpx1, sy, cpx2, ey, ex, ey);
          ctx.stroke();

          // Traveling pulse dot along bezier
          const ph = (t * 0.85 + idx * 0.22) % 1;
          const inv = 1 - ph;
          const bx = inv * inv * inv * sx + 3 * inv * inv * ph * cpx1 + 3 * inv * ph * ph * cpx2 + ph * ph * ph * ex;
          const by = inv * inv * inv * sy + 3 * inv * inv * ph * sy + 3 * inv * ph * ph * ey + ph * ph * ph * ey;
          ctx.beginPath();
          ctx.arc(bx, by, 5, 0, Math.PI * 2);
          ctx.fillStyle = th.isLight ? col : '#FFF7E0';
          ctx.fill();
          ctx.restore();
        }

        ctx.save();
        ctx.globalAlpha = cIn.alpha;
        drawElevatedSurface(ctx, rx, ry, rw, rowH, {
          theme: th.isLight,
          radius: 20,
          shadowStrength: 0.95,
          accentVariant: idx === n - 1 ? 'danger' : idx === 0 ? 'none' : variant,
          borderWidth: idx === n - 1 ? 2.0 : 1.4,
        });

        // Step number pill
        ctx.font = h.fontSpec('mono', 22, 700);
        ctx.fillStyle = col;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.beginPath();
        ctx.roundRect(rx + 28, ry + rowH / 2 - 24, 54, 48, 12);
        ctx.fillStyle = isEscalated ? 'rgba(255, 90, 90, 0.14)' : 'rgba(255, 190, 66, 0.14)';
        ctx.fill();
        ctx.fillStyle = col;
        ctx.fillText(`0${idx + 1}`, rx + 55, ry + rowH / 2 + 1);

        // Title + optional detail
        const tx = rx + 108;
        const maxTw = rw - 142;
        const efFs = h.fitFontSize(ef.title, maxTw, 34, 24, 700, 'display');
        ctx.font = h.fontSpec('display', efFs, 700);
        ctx.fillStyle = ui.text;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        if (ef.detail) {
          ctx.fillText(ef.title, tx, ry + rowH * 0.36);
          ctx.font = h.fontSpec('body', 23, 500);
          ctx.fillStyle = ui.muted;
          const dLine = wrapLines(ctx, ef.detail, maxTw, 1)[0] || ef.detail;
          ctx.fillText(dLine, tx, ry + rowH * 0.69);
        } else {
          const tLs = wrapLines(ctx, ef.title, maxTw, 2);
          const sY = ry + rowH / 2 - ((tLs.length - 1) * Math.round(efFs * 1.18)) / 2;
          tLs.forEach((ln, li) => ctx.fillText(ln, tx, sY + li * Math.round(efFs * 1.18)));
        }
        ctx.restore();
      });
    },
  },

  // ==========================================================================
  // 4. spotlight_dossier_profile — Merkez Hedef & 4 Kanıt Odağı
  // ==========================================================================
  {
    id: 'spotlight_dossier_profile',
    label: 'Spotlight Dossier Profile',
    labelTr: 'Merkez Hedef & 4 Kanıt Odağı',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const centerTitle = fmt(props.centerTitle || props.title || '', h);
      const centerSub = fmt(props.centerSub || props.subtitle || '', h);
      const signals = (Array.isArray(props.signals) ? props.signals : [])
        .map((s) =>
          typeof s === 'string'
            ? { title: fmt(s, h), detail: '' }
            : { title: fmt(s?.title || s?.label || '', h), detail: fmt(s?.detail || s?.sub || '', h) }
        )
        .filter((s) => s.title || s.detail)
        .slice(0, 4);
      if (!centerTitle && signals.length === 0) return;

      const cx = 960;
      const cy = 540;
      const intro = h.enterBlock(t, 0.03, 0.36, 18);
      const isTransparent = Boolean(props.transparent || props.backgroundMode === 'capcut_overlay');

      // Bounded soft golden radial spotlight behind hub (strictly inside center -> ProRes corners stay [0,0,0,0]!)
      if (!isTransparent) {
        ctx.save();
        ctx.globalAlpha = intro.alpha;
        const halo = ctx.createRadialGradient(cx, cy, 24, cx, cy, 380);
        halo.addColorStop(0, th.isLight ? 'rgba(245, 158, 11, 0.12)' : 'rgba(255, 190, 66, 0.16)');
        halo.addColorStop(0.6, th.isLight ? 'rgba(245, 158, 11, 0.03)' : 'rgba(255, 190, 66, 0.04)');
        halo.addColorStop(1, 'rgba(255, 190, 66, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(cx, cy, 380, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Subtle concentric target rings around hub
      ctx.save();
      ctx.globalAlpha = intro.alpha * 0.45;
      ctx.strokeStyle = th.isLight ? 'rgba(217, 119, 6, 0.20)' : 'rgba(255, 209, 102, 0.14)';
      ctx.lineWidth = 1.5;
      [250, 330].forEach((rad) => {
        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.restore();

      // 4 Corner Signal Cards locked onto center hub
      const boxW = 456;
      const boxH = 170;
      const corners = [
        { x: 130, y: 170, anchorX: 130 + boxW, anchorY: 170 + boxH / 2, hubX: cx - 236, hubY: cy - 64 },
        { x: 1920 - 130 - boxW, y: 170, anchorX: 1920 - 130 - boxW, anchorY: 170 + boxH / 2, hubX: cx + 236, hubY: cy - 64 },
        { x: 130, y: 1080 - 170 - boxH, anchorX: 130 + boxW, anchorY: 1080 - 170 - boxH / 2, hubX: cx - 236, hubY: cy + 64 },
        { x: 1920 - 130 - boxW, y: 1080 - 170 - boxH, anchorX: 1920 - 130 - boxW, anchorY: 1080 - 170 - boxH / 2, hubX: cx + 236, hubY: cy + 64 },
      ];

      signals.forEach((sig, idx) => {
        const pos = corners[idx];
        const delay = 0.14 + idx * 0.11;
        const sIn = h.enterBlock(t, delay, 0.32, 16);
        if (sIn.alpha <= 0.01) return;
        const lineP = h.clamp01((t - delay) / 0.30);
        const col = idx === signals.length - 1 ? (th.isLight ? '#DC2626' : '#FF6B6B') : (th.isLight ? '#D97706' : '#FFD166');

        // Angled circuit lock-in connector
        if (lineP > 0.02) {
          const kneeX = (pos.anchorX + pos.hubX) / 2;
          ctx.save();
          ctx.globalAlpha = sIn.alpha * 0.85;
          ctx.strokeStyle = col;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(pos.anchorX, pos.anchorY);
          ctx.lineTo(kneeX, pos.anchorY);
          ctx.lineTo(pos.hubX, pos.hubY);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(pos.hubX, pos.hubY, 5.5, 0, Math.PI * 2);
          ctx.fillStyle = col;
          ctx.fill();
          ctx.restore();
        }

        const sy = pos.y + sIn.y;
        ctx.save();
        ctx.globalAlpha = sIn.alpha;
        drawElevatedSurface(ctx, pos.x, sy, boxW, boxH, {
          theme: th.isLight,
          radius: 20,
          shadowStrength: 0.95,
          accentVariant: idx === signals.length - 1 ? 'danger' : 'none',
          borderWidth: idx === signals.length - 1 ? 1.8 : 1.25,
        });

        ctx.font = h.fontSpec('mono', 16, 600);
        ctx.fillStyle = col;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(`0${idx + 1}`, pos.x + 28, sy + 24);

        const sFs = h.fitFontSize(sig.title, boxW - 56, 30, 22, 700, 'display');
        ctx.font = h.fontSpec('display', sFs, 700);
        ctx.fillStyle = ui.text;
        const sLines = wrapLines(ctx, sig.title, boxW - 56, 2);
        sLines.forEach((ln, li) => ctx.fillText(ln, pos.x + 28, sy + 56 + li * Math.round(sFs * 1.2)));

        if (sig.detail) {
          ctx.font = h.fontSpec('body', 20, 500);
          ctx.fillStyle = ui.muted;
          const dLn = wrapLines(ctx, sig.detail, boxW - 56, 1)[0] || sig.detail;
          ctx.fillText(dLn, pos.x + 28, sy + boxH - 42);
        }
        ctx.restore();
      });

      // Center Hub Card
      const hubW = 472;
      const hubH = 264;
      const hx = Math.round(cx - hubW / 2);
      const hy = Math.round(cy - hubH / 2) + intro.y;
      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawElevatedSurface(ctx, hx, hy, hubW, hubH, {
        theme: th.isLight,
        radius: 28,
        shadowStrength: 1.25,
        accentVariant: 'amber',
        borderWidth: 2.2,
      });

      const hFs = h.fitFontSize(centerTitle, hubW - 64, 44, 28, 700, 'display');
      ctx.font = h.fontSpec('display', hFs, 700);
      ctx.fillStyle = th.isLight ? '#14171A' : '#FFF7E0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const hLines = wrapLines(ctx, centerTitle, hubW - 64, 2);
      const hStartY = (centerSub ? cy - 26 : cy) + intro.y - ((hLines.length - 1) * Math.round(hFs * 1.18)) / 2;
      hLines.forEach((ln, li) => ctx.fillText(ln, cx, hStartY + li * Math.round(hFs * 1.18)));

      if (centerSub) {
        ctx.font = h.fontSpec('body', 23, 600);
        ctx.fillStyle = th.isLight ? '#D97706' : '#FFD166';
        const subLn = wrapLines(ctx, centerSub, hubW - 64, 1)[0] || centerSub;
        ctx.fillText(subLn, cx, hy + hubH - 54);
      }
      ctx.restore();
    },
  },

  // ==========================================================================
  // 5. funnel_breakdown — Aşamalı Huni / Eleme Akışı (3-4 Tapering Glass Tiers)
  // ==========================================================================
  {
    id: 'funnel_breakdown',
    label: 'Funnel Breakdown',
    labelTr: 'Aşamalı Huni / Eleme Akışı',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const stages = (Array.isArray(props.stages) ? props.stages : [])
        .map((st) => ({
          label: fmt(st?.label || st?.title || '', h),
          value: fmt(st?.value || '', h),
          note: fmt(st?.note || st?.sub || '', h),
        }))
        .filter((st) => st.label || st.value)
        .slice(0, 4);
      if (stages.length < 2) return;

      const n = stages.length;
      const tierH = n >= 4 ? 146 : 172;
      const gap = 36;
      const totalH = n * tierH + (n - 1) * gap;
      const startY = Math.round((1080 - totalH) / 2);
      const maxW = 1420;
      const minW = 720;

      stages.forEach((st, idx) => {
        const enter = h.enterBlock(t, 0.05 + idx * 0.14, 0.34, 18);
        if (enter.alpha <= 0.01) return;
        const frac = n === 1 ? 0 : idx / (n - 1);
        const w = Math.round(maxW - (maxW - minW) * frac);
        const x = Math.round(960 - w / 2);
        const y = startY + idx * (tierH + gap) + enter.y;
        const isBottom = idx === n - 1;
        const isAmber = idx === n - 2;
        const accentVariant = isBottom ? 'danger' : isAmber ? 'amber' : 'none';
        const valCol = isBottom
          ? th.isLight ? '#DC2626' : '#FF6B6B'
          : isAmber
            ? th.isLight ? '#D97706' : '#FFD166'
            : ui.text;

        ctx.save();
        ctx.globalAlpha = enter.alpha;
        drawElevatedSurface(ctx, x, y, w, tierH, {
          theme: th.isLight,
          radius: 22,
          shadowStrength: 1.0,
          accentVariant,
          borderWidth: accentVariant === 'none' ? 1.3 : 2.0,
        });

        // Left: index + stage label + optional note
        ctx.font = h.fontSpec('mono', 19, 600);
        ctx.fillStyle = isBottom ? valCol : ui.muted;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`0${idx + 1}`, x + 36, y + tierH / 2);

        const rightReserved = st.value ? Math.min(340, Math.round(w * 0.36)) : 40;
        const labelMaxW = w - 108 - rightReserved;
        const lFs = h.fitFontSize(st.label, labelMaxW, 34, 23, 700, 'display');
        ctx.font = h.fontSpec('display', lFs, 700);
        ctx.fillStyle = ui.text;
        ctx.fillText(wrapLines(ctx, st.label, labelMaxW, 1)[0] || st.label, x + 84, st.note ? y + tierH * 0.38 : y + tierH / 2);

        if (st.note) {
          ctx.font = h.fontSpec('body', 21, 500);
          ctx.fillStyle = ui.muted;
          ctx.fillText(wrapLines(ctx, st.note, labelMaxW, 1)[0] || st.note, x + 84, y + tierH * 0.70);
        }

        // Right: bold tabular metric value
        if (st.value) {
          const vFs = h.fitFontSize(st.value, rightReserved - 24, 42, 24, 700, 'mono');
          ctx.font = h.fontSpec('mono', vFs, 700);
          ctx.fillStyle = valCol;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillText(st.value, x + w - 38, y + tierH / 2 + 1);
        }

        // Downward chevron connector to next tier
        if (idx < n - 1) {
          const cyArrow = y + tierH + gap / 2;
          ctx.strokeStyle = isAmber ? '#FF6B6B' : '#FFD166';
          ctx.lineWidth = 3;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(960 - 12, cyArrow - 5);
          ctx.lineTo(960, cyArrow + 6);
          ctx.lineTo(960 + 12, cyArrow - 5);
          ctx.stroke();
        }

        ctx.restore();
      });
    },
  },

  // ==========================================================================
  // 6. risk_multiplier_bars — Katlanarak Artan Risk / Sütun Grafiği (3-4 Luminous Columns)
  // ==========================================================================
  {
    id: 'risk_multiplier_bars',
    label: 'Risk Multiplier Bars',
    labelTr: 'Katlanan Risk Sütun Grafiği',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const rawBars = (Array.isArray(props.bars) ? props.bars : [])
        .map((b) => ({
          label: fmt(b?.label || b?.title || '', h),
          value: fmt(b?.value || '', h),
          numericValue: Number.isFinite(Number(b?.numericValue)) ? Number(b.numericValue) : parseNumericMagnitude(b?.value),
          highlight: Boolean(b?.highlight),
        }))
        .filter((b) => b.label || b.value)
        .slice(0, 4);
      if (rawBars.length < 2) return;

      const n = rawBars.length;
      const hasAnyHighlight = rawBars.some((b) => b.highlight);
      const nums = rawBars.map((b) => b.numericValue);
      const allNumeric = nums.every((v) => Number.isFinite(v) && v > 0);
      const maxNum = allNumeric ? Math.max(...nums) : 1;

      const chartLeft = 220;
      const chartRight = 1700;
      const chartW = chartRight - chartLeft;
      const baseY = 810;
      const maxBarH = 480;
      const title = fmt(props.title || '', h);

      const intro = h.enterBlock(t, 0.03, 0.34, 16);
      ctx.save();
      ctx.globalAlpha = intro.alpha;

      if (title) {
        const tFs = h.fitFontSize(title, 1460, 46, 30, 700, 'display');
        ctx.font = h.fontSpec('display', tFs, 700);
        ctx.fillStyle = ui.text;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(title, 960, 162 + intro.y * 0.4);
      }

      // Clean horizontal guide hairlines (minimalist editorial chart, NOT a notebook grid!)
      ctx.strokeStyle = th.isLight ? 'rgba(20,20,20,0.08)' : 'rgba(255,255,255,0.07)';
      ctx.lineWidth = 1.2;
      [0.33, 0.66, 1.0].forEach((frac) => {
        const gy = baseY - maxBarH * frac;
        ctx.beginPath();
        ctx.moveTo(chartLeft, gy);
        ctx.lineTo(chartRight, gy);
        ctx.stroke();
      });

      // Baseline rule
      ctx.strokeStyle = th.isLight ? 'rgba(20,20,20,0.20)' : 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(chartLeft, baseY);
      ctx.lineTo(chartRight, baseY);
      ctx.stroke();

      const slotW = chartW / n;
      const barW = Math.min(220, Math.round(slotW * 0.56));

      rawBars.forEach((bar, idx) => {
        const isHl = bar.highlight || (!hasAnyHighlight && idx === n - 1);
        const ratio = allNumeric
          ? Math.max(0.18, Math.pow(bar.numericValue / maxNum, 0.62))
          : 0.28 + (idx / Math.max(1, n - 1)) * 0.72;
        const growP = h.clamp01((t - (0.10 + idx * 0.14)) / 0.46);
        const easeP = 1 - Math.pow(1 - growP, 3);
        const curH = Math.max(18, Math.round(maxBarH * ratio * easeP));
        const cx = Math.round(chartLeft + slotW * (idx + 0.5));
        const bx = Math.round(cx - barW / 2);
        const by = baseY - curH;

        ctx.save();
        if (isHl && !th.isLight) {
          ctx.shadowColor = 'rgba(255, 90, 90, 0.28)';
          ctx.shadowBlur = 22;
        }
        const grad = ctx.createLinearGradient(bx, by, bx, baseY);
        if (isHl) {
          grad.addColorStop(0, '#FF6B6B');
          grad.addColorStop(0.55, '#EF4444');
          grad.addColorStop(1, '#B91C1C');
        } else if (idx === n - 2) {
          grad.addColorStop(0, '#FFD166');
          grad.addColorStop(0.6, '#FFBE42');
          grad.addColorStop(1, '#B45309');
        } else {
          grad.addColorStop(0, th.isLight ? '#475569' : '#334155');
          grad.addColorStop(1, th.isLight ? '#1E293B' : '#18202C');
        }
        ctx.beginPath();
        ctx.roundRect(bx, by, barW, curH, [16, 16, 4, 4]);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();

        // Crisp 1px top highlight edge on column
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(bx, by, barW, curH, [16, 16, 4, 4]);
        ctx.clip();
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(bx, by, barW, 2);
        ctx.restore();

        // Luminous gradient border on highlighted column
        if (isHl) {
          drawAccentGradientBorder(ctx, bx, by, barW, curH, 16, 'danger', {
            isLight: th.isLight,
            borderWidth: 1.8,
            glow: false,
          });
        }

        // Value readout above bar
        if (bar.value && growP > 0.25) {
          ctx.save();
          ctx.globalAlpha = intro.alpha * h.clamp01((growP - 0.25) / 0.4);
          const vFs = h.fitFontSize(bar.value, slotW - 24, 38, 22, 700, 'mono');
          ctx.font = h.fontSpec('mono', vFs, 700);
          ctx.fillStyle = isHl
            ? th.isLight ? '#DC2626' : '#FF7B7B'
            : idx === n - 2
              ? th.isLight ? '#D97706' : '#FFD166'
              : ui.text;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          ctx.fillText(bar.value, cx, by - 16);
          ctx.restore();
        }

        // Clean label beneath baseline
        if (bar.label) {
          ctx.font = h.fontSpec('body', 24, isHl ? 700 : 600);
          ctx.fillStyle = isHl ? ui.text : ui.muted;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          const lblLines = wrapLines(ctx, bar.label, slotW - 24, 2);
          lblLines.forEach((ln, li) => ctx.fillText(ln, cx, baseY + 24 + li * 32));
        }
      });

      ctx.restore();
    },
  },

  // ==========================================================================
  // 7. decision_fork — Yol Ayrımı: Tuzak Hamle vs. Doğru Refleks
  // ==========================================================================
  {
    id: 'decision_fork',
    label: 'Decision Fork',
    labelTr: 'Yol Ayrımı: Yanlış vs. Doğru Hamle',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const situation = fmt(props.situation || props.title || '', h);
      const wrongTitle = fmt(props.wrongTitle || '', h);
      const wrongDetail = fmt(props.wrongDetail || '', h);
      const rightTitle = fmt(props.rightTitle || '', h);
      const rightDetail = fmt(props.rightDetail || '', h);
      if (!situation && !wrongTitle && !rightTitle) return;

      const topIn = h.enterBlock(t, 0.03, 0.34, 18);
      const topW = 1120;
      const topH = 166;
      const topX = Math.round(960 - topW / 2);
      const topY = 148 + topIn.y;

      // Top Situation Card
      ctx.save();
      ctx.globalAlpha = topIn.alpha;
      drawElevatedSurface(ctx, topX, topY, topW, topH, {
        theme: th.isLight,
        radius: 24,
        shadowStrength: 1.1,
        accentVariant: 'amber',
        borderWidth: 2.0,
      });

      const sFs = h.fitFontSize(situation, topW - 88, 42, 26, 700, 'display');
      ctx.font = h.fontSpec('display', sFs, 700);
      ctx.fillStyle = ui.text;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const sLines = wrapLines(ctx, situation, topW - 88, 2);
      const sStartY = topY + topH / 2 - ((sLines.length - 1) * Math.round(sFs * 1.22)) / 2;
      sLines.forEach((ln, li) => ctx.fillText(ln, 960, sStartY + li * Math.round(sFs * 1.22)));
      ctx.restore();

      // Symmetric Y-Fork glowing paths
      const forkP = h.clamp01((t - 0.14) / 0.34);
      const cardW = 736;
      const cardH = 376;
      const lx = 160;
      const rx = 1920 - 160 - cardW;
      const botY = 516;
      const midY = 412;

      if (forkP > 0.02) {
        const drawBranchPath = (targetCx, col) => {
          ctx.save();
          if (!th.isLight) {
            ctx.shadowColor = col;
            ctx.shadowBlur = 12;
          }
          ctx.strokeStyle = col;
          ctx.lineWidth = 3.4;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(960, topY + topH + 4);
          ctx.lineTo(960, midY);
          ctx.lineTo(targetCx, midY);
          ctx.lineTo(targetCx, botY - 8);
          ctx.stroke();

          // Traveling dot along fork
          const ph = (t * 0.9) % 1;
          let px = 960;
          let py = topY + topH + 4;
          if (ph < 0.25) {
            py = topY + topH + 4 + (midY - (topY + topH + 4)) * (ph / 0.25);
          } else if (ph < 0.75) {
            px = 960 + (targetCx - 960) * ((ph - 0.25) / 0.5);
            py = midY;
          } else {
            px = targetCx;
            py = midY + (botY - 8 - midY) * ((ph - 0.75) / 0.25);
          }
          ctx.beginPath();
          ctx.arc(px, py, 5.5, 0, Math.PI * 2);
          ctx.fillStyle = th.isLight ? col : '#FFF7E0';
          ctx.fill();
          ctx.restore();
        };
        drawBranchPath(lx + cardW / 2, th.isLight ? '#DC2626' : '#FF6B6B');
        drawBranchPath(rx + cardW / 2, th.isLight ? '#15803D' : '#34D399');
      }

      const drawChoiceCard = (x, title, detail, isWrong, delay) => {
        const cIn = h.enterBlock(t, delay, 0.36, 20);
        if (cIn.alpha <= 0.01) return;
        const y = botY + cIn.y;
        const col = isWrong
          ? th.isLight ? '#DC2626' : '#FF6B6B'
          : th.isLight ? '#15803D' : '#34D399';

        ctx.save();
        ctx.globalAlpha = cIn.alpha;
        drawElevatedSurface(ctx, x, y, cardW, cardH, {
          theme: th.isLight,
          radius: 26,
          shadowStrength: 1.1,
          accentVariant: isWrong ? 'danger' : 'none',
          borderColor: isWrong ? undefined : col,
          borderWidth: 2.0,
        });

        drawGlyphBadge(ctx, x + 68, y + 74, 28, isWrong ? 'x' : 'check', th.isLight);

        const tFs = h.fitFontSize(title, cardW - 148, 38, 26, 700, 'display');
        ctx.font = h.fontSpec('display', tFs, 700);
        ctx.fillStyle = col;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(wrapLines(ctx, title, cardW - 148, 1)[0] || title, x + 114, y + 75);

        ctx.fillStyle = th.isLight ? 'rgba(20,20,20,0.09)' : 'rgba(255,255,255,0.08)';
        ctx.fillRect(x + 42, y + 128, cardW - 84, 1.5);

        if (detail) {
          ctx.font = h.fontSpec('body', 29, 500);
          ctx.fillStyle = ui.text;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          const dLines = wrapLines(ctx, detail, cardW - 84, 4);
          dLines.forEach((ln, li) => ctx.fillText(ln, x + 42, y + 162 + li * 42));
        }
        ctx.restore();
      };

      drawChoiceCard(lx, wrongTitle, wrongDetail, true, 0.22);
      drawChoiceCard(rx, rightTitle, rightDetail, false, 0.30);
    },
  },

  // ==========================================================================
  // 8. entity_network_radar — Merkez & Bağlantılı Ağ Haritası (1 Hub + 4-5 Orbital Nodes)
  // ==========================================================================
  {
    id: 'entity_network_radar',
    label: 'Entity Network Radar',
    labelTr: 'Merkez & Bağlantılı Ağ Haritası',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const hubObj = typeof props.hub === 'string'
        ? { title: fmt(props.hub, h), sub: '' }
        : { title: fmt(props.hub?.title || props.hubTitle || '', h), sub: fmt(props.hub?.sub || props.hubSub || '', h) };
      const nodes = (Array.isArray(props.nodes) ? props.nodes : [])
        .map((n) =>
          typeof n === 'string'
            ? { label: fmt(n, h), sub: '', danger: false }
            : { label: fmt(n?.label || n?.title || '', h), sub: fmt(n?.sub || n?.detail || '', h), danger: Boolean(n?.danger) }
        )
        .filter((n) => n.label)
        .slice(0, 5);
      if (!hubObj.title && nodes.length === 0) return;

      const cx = 960;
      const cy = 540;
      const intro = h.enterBlock(t, 0.03, 0.36, 16);

      // Subtle concentric radar orbit rings
      ctx.save();
      ctx.globalAlpha = intro.alpha * 0.42;
      ctx.strokeStyle = th.isLight ? 'rgba(20, 20, 20, 0.12)' : 'rgba(255, 255, 255, 0.09)';
      ctx.lineWidth = 1.4;
      [210, 340].forEach((r) => {
        ctx.beginPath();
        ctx.ellipse(cx, cy, r * 1.45, r * 0.92, 0, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.restore();

      // Deterministic orbital node layout (zero overlap for 4 or 5 nodes!)
      const n = Math.max(1, nodes.length);
      const rxOrbit = 610;
      const ryOrbit = 328;
      const angleOffsets = n === 4
        ? [-Math.PI * 0.78, -Math.PI * 0.22, Math.PI * 0.22, Math.PI * 0.78]
        : [-Math.PI / 2, -Math.PI * 0.12, Math.PI * 0.28, Math.PI * 0.72, Math.PI * 1.12];

      const nodePositions = nodes.map((nd, idx) => {
        const ang = angleOffsets[idx] ?? (-Math.PI / 2 + (idx * Math.PI * 2) / n);
        return {
          nd,
          idx,
          nx: Math.round(cx + Math.cos(ang) * rxOrbit),
          ny: Math.round(cy + Math.sin(ang) * ryOrbit),
        };
      });

      // Pass 1: Glowing radial beams + flowing light packets from center hub to each node
      nodePositions.forEach(({ nd, idx, nx, ny }) => {
        const lineP = h.clamp01((t - (0.12 + idx * 0.08)) / 0.30);
        if (lineP <= 0.02) return;
        const col = nd.danger ? (th.isLight ? '#DC2626' : '#FF6B6B') : (th.isLight ? '#D97706' : '#FFD166');
        const curX = cx + (nx - cx) * lineP;
        const curY = cy + (ny - cy) * lineP;

        ctx.save();
        ctx.globalAlpha = intro.alpha * 0.85;
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(curX, curY);
        ctx.stroke();

        if (lineP > 0.9) {
          const ph = (t * 0.75 + idx * 0.19) % 1;
          const px = cx + (nx - cx) * ph;
          const py = cy + (ny - cy) * ph;
          ctx.beginPath();
          ctx.arc(px, py, 5.5, 0, Math.PI * 2);
          ctx.fillStyle = th.isLight ? col : '#FFF7E0';
          ctx.fill();
        }
        ctx.restore();
      });

      // Pass 2: Outer Satellite Node Cards
      const nodeW = 368;
      const nodeH = 128;
      nodePositions.forEach(({ nd, idx, nx, ny }) => {
        const nIn = h.enterBlock(t, 0.14 + idx * 0.09, 0.30, 14);
        if (nIn.alpha <= 0.01) return;
        const bx = Math.max(84, Math.min(1920 - 84 - nodeW, Math.round(nx - nodeW / 2)));
        const by = Math.max(84, Math.min(1080 - 84 - nodeH, Math.round(ny - nodeH / 2) + nIn.y));

        ctx.save();
        ctx.globalAlpha = nIn.alpha;
        drawElevatedSurface(ctx, bx, by, nodeW, nodeH, {
          theme: th.isLight,
          radius: 20,
          shadowStrength: 0.95,
          accentVariant: nd.danger ? 'danger' : 'none',
          borderWidth: nd.danger ? 1.9 : 1.25,
        });

        const lFs = h.fitFontSize(nd.label, nodeW - 44, 28, 20, 700, 'display');
        ctx.font = h.fontSpec('display', lFs, 700);
        ctx.fillStyle = nd.danger ? (th.isLight ? '#DC2626' : '#FF7B7B') : ui.text;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(wrapLines(ctx, nd.label, nodeW - 44, 1)[0] || nd.label, bx + nodeW / 2, nd.sub ? by + 48 : by + nodeH / 2);

        if (nd.sub) {
          ctx.font = h.fontSpec('body', 20, 500);
          ctx.fillStyle = ui.muted;
          ctx.fillText(wrapLines(ctx, nd.sub, nodeW - 44, 1)[0] || nd.sub, bx + nodeW / 2, by + 88);
        }
        ctx.restore();
      });

      // Pass 3: Center Hub Card on top
      const hubW = 396;
      const hubH = 176;
      const hx = Math.round(cx - hubW / 2);
      const hy = Math.round(cy - hubH / 2) + intro.y;
      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawElevatedSurface(ctx, hx, hy, hubW, hubH, {
        theme: th.isLight,
        radius: 26,
        shadowStrength: 1.25,
        accentVariant: 'amber',
        borderWidth: 2.2,
      });

      const hFs = h.fitFontSize(hubObj.title, hubW - 52, 38, 24, 700, 'display');
      ctx.font = h.fontSpec('display', hFs, 700);
      ctx.fillStyle = th.isLight ? '#14171A' : '#FFF7E0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const hLines = wrapLines(ctx, hubObj.title, hubW - 52, 2);
      const hStartY = (hubObj.sub ? cy - 20 : cy) + intro.y - ((hLines.length - 1) * Math.round(hFs * 1.15)) / 2;
      hLines.forEach((ln, li) => ctx.fillText(ln, cx, hStartY + li * Math.round(hFs * 1.15)));

      if (hubObj.sub) {
        ctx.font = h.fontSpec('mono', 20, 600);
        ctx.fillStyle = th.isLight ? '#D97706' : '#FFD166';
        ctx.fillText(wrapLines(ctx, hubObj.sub, hubW - 52, 1)[0] || hubObj.sub, cx, hy + hubH - 38);
      }
      ctx.restore();
    },
  },
];
