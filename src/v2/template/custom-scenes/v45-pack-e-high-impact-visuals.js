/**
 * V4.5 Pack E — High-Impact Universal Documentary Infographics (v45-pack-e-high-impact-visuals.js)
 * ------------------------------------------------------------------------------------------------
 * 12 primary universal documentary scenes + 5 high-utility bonus scenes (17 total -> 110 total graphics).
 * Strict V4.3.1 Visual Polish + Clean Canvas + 0 Math.random() + ProRes 4444 alpha [0,0,0,0].
 * 100% dynamic props-driven: ZERO hardcoded topic text or generic placeholders.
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

function drawCircleGlyph(ctx, cx, cy, r, kind, isLight) {
  ctx.save();
  const isDanger = kind === 'x' || kind === 'alert';
  const isSuccess = kind === 'check' || kind === 'shield';
  const bg = isDanger
    ? isLight ? 'rgba(220,38,38,0.12)' : 'rgba(255,90,90,0.16)'
    : isSuccess
      ? isLight ? 'rgba(22,163,74,0.12)' : 'rgba(52,211,153,0.16)'
      : isLight ? 'rgba(217,119,6,0.14)' : 'rgba(255,190,66,0.16)';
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
  ctx.lineWidth = Math.max(2.4, r * 0.15);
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
    ctx.moveTo(cx - d, cy + d * 0.05);
    ctx.lineTo(cx - d * 0.2, cy + d * 0.85);
    ctx.lineTo(cx + d * 1.1, cy - d * 0.72);
  } else if (kind === 'shield') {
    ctx.moveTo(cx, cy - d * 1.15);
    ctx.lineTo(cx + d * 0.95, cy - d * 0.65);
    ctx.lineTo(cx + d * 0.85, cy + d * 0.35);
    ctx.quadraticCurveTo(cx, cy + d * 1.25, cx, cy + d * 1.25);
    ctx.quadraticCurveTo(cx, cy + d * 1.25, cx - d * 0.85, cy + d * 0.35);
    ctx.lineTo(cx - d * 0.95, cy - d * 0.65);
    ctx.closePath();
  } else {
    ctx.moveTo(cx, cy - d);
    ctx.lineTo(cx, cy + d * 0.28);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy + d * 0.85, Math.max(2, r * 0.09), 0, Math.PI * 2);
    ctx.fillStyle = stroke;
    ctx.fill();
    ctx.restore();
    return;
  }
  ctx.stroke();
  ctx.restore();
}

export const V45_PACK_E_HIGH_IMPACT_VISUALS = [
  // ==========================================================================
  // 1. timeline_horizontal_steps — Yatay Parlayan Süreç Çizgisi (3-4 Adım)
  // ==========================================================================
  {
    id: 'timeline_horizontal_steps',
    label: 'Horizontal Glowing Steps',
    labelTr: 'Yatay Parlayan Süreç Çizgisi',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    meta: {
      pack: 'pack_e',
      useWhen: 'Multi-stage chronological progression or 3-4 step process flowing left to right.',
      requiredProps: ['steps: [{ tag, title, note }] (3-4 items)'],
      maxPerVideo: 2,
      minGapScenes: 8,
    },
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const steps = (Array.isArray(props.steps) ? props.steps : [])
        .map((s, idx) => ({
          tag: fmt(s?.tag || `0${idx + 1}`, h),
          title: fmt(s?.title || s?.label || '', h),
          note: fmt(s?.note || s?.detail || '', h),
        }))
        .filter((s) => isMeaningfulSlotText(s.title))
        .slice(0, 4);
      if (steps.length < 2) return;

      const n = steps.length;
      const gap = 28;
      const totalCardW = 1640;
      const cardW = Math.floor((totalCardW - gap * (n - 1)) / n);

      // V5.0.1 Compact Dynamic Box Height: measure wrapped lines so cards NEVER leave 60%+ empty void!
      let maxCardInnerH = 0;
      const measuredSteps = steps.map((st) => {
        const tFs = h.fitFontSize(st.title, cardW - 52, 34, 23, 700, 'display');
        ctx.font = h.fontSpec('display', tFs, 700);
        const tLines = wrapLines(ctx, st.title, cardW - 52, 3);
        const tLineH = Math.round(tFs * 1.22);
        let nLines = [];
        let innerH = 34 + tLines.length * tLineH;
        if (st.note) {
          ctx.font = h.fontSpec('body', 23, 500);
          nLines = wrapLines(ctx, st.note, cardW - 52, 3);
          innerH += 34 + nLines.length * 32;
        }
        innerH += 34;
        if (innerH > maxCardInnerH) maxCardInnerH = innerH;
        return { ...st, tFs, tLines, tLineH, nLines };
      });
      const cardH = Math.max(172, Math.min(286, maxCardInnerH));
      const lineY = Math.round((1080 - (cardH + 92)) / 2 + 24);
      const leftX = 180;
      const rightX = 1740;
      // V5.0.1 Duration-Paced Stagger across 0% -> 62% of dur!
      const paceWin = Math.max(1.2, dur * 0.62);
      const lineP = h.clamp01((t - 0.03) / paceWin);

      // Glowing horizontal track rail
      ctx.save();
      ctx.strokeStyle = th.isLight ? 'rgba(20,20,20,0.12)' : 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(leftX, lineY);
      ctx.lineTo(rightX, lineY);
      ctx.stroke();

      const fillGrad = ctx.createLinearGradient(leftX, lineY, rightX, lineY);
      fillGrad.addColorStop(0, '#FFD166');
      fillGrad.addColorStop(0.6, '#FFBE42');
      fillGrad.addColorStop(1, '#FF6B6B');
      if (!th.isLight) {
        ctx.shadowColor = 'rgba(255, 190, 66, 0.35)';
        ctx.shadowBlur = 14;
      }
      ctx.strokeStyle = fillGrad;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(leftX, lineY);
      ctx.lineTo(leftX + (rightX - leftX) * lineP, lineY);
      ctx.stroke();

      // Continuous traveling energy pulse dot along rail after line finishes
      if (lineP > 0.3) {
        const pU = ((t * 0.38) % 1 + 1) % 1;
        const pxDot = leftX + (rightX - leftX) * Math.min(lineP, pU);
        ctx.beginPath();
        ctx.arc(pxDot, lineY, 6, 0, Math.PI * 2);
        ctx.fillStyle = th.isLight ? '#D97706' : '#FFF7E0';
        ctx.fill();
      }
      ctx.restore();

      const startX = Math.round((1920 - (cardW * n + gap * (n - 1))) / 2);

      measuredSteps.forEach((st, idx) => {
        const cx = Math.round(startX + idx * (cardW + gap) + cardW / 2);
        const delay = idx === 0 ? 0.02 : (idx / Math.max(1, n - 1)) * paceWin * 0.86;
        const enter = h.enterBlock(t, delay, 0.36, 20);
        if (enter.alpha <= 0.01) return;
        const isLast = idx === n - 1;
        const accentCol = isLast ? (th.isLight ? '#DC2626' : '#FF6B6B') : (th.isLight ? '#D97706' : '#FFD166');

        // Glowing node marker on rail
        ctx.save();
        ctx.globalAlpha = enter.alpha;
        if (!th.isLight) {
          ctx.shadowColor = isLast ? 'rgba(255,90,90,0.45)' : 'rgba(255,190,66,0.45)';
          ctx.shadowBlur = 18;
        }
        ctx.beginPath();
        ctx.arc(cx, lineY, 14, 0, Math.PI * 2);
        ctx.fillStyle = accentCol;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, lineY, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = th.isLight ? '#FFFFFF' : '#10151E';
        ctx.fill();
        ctx.restore();

        // Tag above rail
        ctx.save();
        ctx.globalAlpha = enter.alpha;
        ctx.font = h.fontSpec('mono', 22, 700);
        ctx.fillStyle = accentCol;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(st.tag, cx, lineY - 28);

        // Compact Elevated Glass Card below rail
        const bx = Math.round(cx - cardW / 2);
        const by = lineY + 42 + enter.y;
        drawElevatedSurface(ctx, bx, by, cardW, cardH, {
          theme: th.isLight,
          radius: 22,
          shadowStrength: 1.05,
          accentVariant: isLast ? 'danger' : idx === n - 2 ? 'amber' : 'none',
          borderWidth: isLast || idx === n - 2 ? 2.0 : 1.55,
        });

        ctx.font = h.fontSpec('display', st.tFs, 700);
        ctx.fillStyle = ui.text;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        st.tLines.forEach((ln, li) => ctx.fillText(ln, bx + 26, by + 34 + li * st.tLineH));

        if (st.nLines.length > 0) {
          const ny = by + 34 + st.tLines.length * st.tLineH + 14;
          ctx.fillStyle = th.isLight ? 'rgba(20,20,20,0.08)' : 'rgba(255,255,255,0.10)';
          ctx.fillRect(bx + 26, ny, cardW - 52, 1.5);
          ctx.font = h.fontSpec('body', 23, 500);
          ctx.fillStyle = ui.muted;
          st.nLines.forEach((ln, li) => ctx.fillText(ln, bx + 26, ny + 16 + li * 32));
        }
        ctx.restore();
      });
    },
  },

  // ==========================================================================
  // 2. checklist_shield_rules — Koruma Kalkanı & Net Kurallar Paneli
  // ==========================================================================
  {
    id: 'checklist_shield_rules',
    label: 'Shield Protection Rules',
    labelTr: 'Koruma Kalkanı & Kurallar',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    meta: {
      pack: 'pack_e',
      useWhen: 'Actionable safety rules, protection steps, or clear checklist takeaways (2-4 rules).',
      requiredProps: ['title', 'rules: [{ num, text }] (2-4 items)'],
      maxPerVideo: 2,
      minGapScenes: 8,
    },
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const title = fmt(props.title || '', h);
      const rules = (Array.isArray(props.rules) ? props.rules : [])
        .map((r, idx) =>
          typeof r === 'string'
            ? { num: `0${idx + 1}`, text: fmt(r, h) }
            : { num: fmt(r?.num || `0${idx + 1}`, h), text: fmt(r?.text || r?.title || '', h) }
        )
        .filter((r) => isMeaningfulSlotText(r.text))
        .slice(0, 4);
      if (rules.length < 2) return;

      const intro = h.enterBlock(t, 0.03, 0.34, 18);
      const lx = 136;
      const lw = 480;
      const lh = 460;
      const ly = Math.round((1080 - lh) / 2) + intro.y;

      // Left Shield Hero Panel
      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawElevatedSurface(ctx, lx, ly, lw, lh, {
        theme: th.isLight,
        radius: 28,
        shadowStrength: 1.15,
        accentVariant: 'amber',
        borderWidth: 2.0,
      });

      drawCircleGlyph(ctx, lx + lw / 2, ly + 132, 62, 'shield', th.isLight);

      const tFs = h.fitFontSize(title || (h.isTr ? 'Koruma Kuralları' : 'Safety Rules'), lw - 68, 38, 26, 700, 'display');
      ctx.font = h.fontSpec('display', tFs, 700);
      ctx.fillStyle = ui.text;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const tLines = wrapLines(ctx, title || (h.isTr ? 'Koruma Kuralları' : 'Safety Rules'), lw - 68, 3);
      tLines.forEach((ln, li) => ctx.fillText(ln, lx + lw / 2, ly + 236 + li * Math.round(tFs * 1.24)));
      ctx.restore();

      // Right Rule Cards
      const rx = 684;
      const rw = 1100;
      const gap = 22;
      const rowH = rules.length >= 4 ? 148 : 176;
      const totalH = rules.length * rowH + (rules.length - 1) * gap;
      const startY = Math.round((1080 - totalH) / 2);

      rules.forEach((rl, idx) => {
        const rIn = h.enterBlock(t, 0.14 + idx * 0.13, 0.32, 16);
        if (rIn.alpha <= 0.01) return;
        const ry = startY + idx * (rowH + gap) + rIn.y;
        ctx.save();
        ctx.globalAlpha = rIn.alpha;
        drawElevatedSurface(ctx, rx, ry, rw, rowH, {
          theme: th.isLight,
          radius: 20,
          shadowStrength: 0.95,
          borderColor: th.isLight ? 'rgba(21,128,61,0.28)' : 'rgba(52,211,153,0.34)',
          borderWidth: 1.5,
        });

        drawCircleGlyph(ctx, rx + 56, ry + rowH / 2, 24, 'check', th.isLight);

        ctx.font = h.fontSpec('mono', 20, 700);
        ctx.fillStyle = th.isLight ? '#D97706' : '#FFD166';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(rl.num, rx + 102, ry + rowH / 2);

        const maxTw = rw - 196;
        const rFs = h.fitFontSize(rl.text, maxTw, 32, 23, 600, 'body');
        ctx.font = h.fontSpec('body', rFs, 600);
        ctx.fillStyle = ui.text;
        const rLines = wrapLines(ctx, rl.text, maxTw, 2);
        const startLy = ry + rowH / 2 - ((rLines.length - 1) * Math.round(rFs * 1.25)) / 2;
        rLines.forEach((ln, li) => ctx.fillText(ln, rx + 160, startLy + li * Math.round(rFs * 1.25)));
        ctx.restore();
      });
    },
  },

  // ==========================================================================
  // 3. versus_balance_scale — Dengesiz Terazi / Risk-Ödül Tartısı
  // ==========================================================================
  {
    id: 'versus_balance_scale',
    label: 'Imbalanced Risk Scale',
    labelTr: 'Dengesiz Risk-Ödül Terazisi',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    meta: {
      pack: 'pack_e',
      useWhen: 'Tiny reward / bait outweighed by massive cost, risk, or legal penalty.',
      requiredProps: ['lightLabel', 'lightValue', 'heavyLabel', 'heavyValue'],
      maxPerVideo: 2,
      minGapScenes: 8,
    },
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const lightLabel = fmt(props.lightLabel || '', h);
      const lightValue = fmt(props.lightValue || '', h);
      const heavyLabel = fmt(props.heavyLabel || '', h);
      const heavyValue = fmt(props.heavyValue || '', h);
      if (!lightLabel && !heavyLabel && !lightValue && !heavyValue) return;

      // V5.0.1 Duration-Paced Scale: left card enters at 0s, right heavy card drops in at ~32% dur, beam tilts smoothly through 62% dur + live subtle breath!
      const intro = h.enterBlock(t, 0.02, 0.34, 18);
      const rightDelay = Math.max(0.45, dur * 0.28);
      const rIn = h.enterBlock(t, rightDelay, 0.38, 26);
      const tiltDur = Math.max(0.7, dur * 0.36);
      const tiltP = 1 - Math.pow(1 - h.clamp01((t - rightDelay) / tiltDur), 3);
      const liveBreath = tiltP > 0.9 ? Math.sin((t - rightDelay) * 2.1) * 0.008 : 0;
      const tiltRad = 0.165 * tiltP + liveBreath; // Tips heavily toward right side
      const pivotX = 960;
      const pivotY = 580;
      const armLen = 470;

      ctx.save();
      ctx.globalAlpha = intro.alpha;

      // Sleek metallic glass fulcrum pedestal
      ctx.beginPath();
      ctx.moveTo(pivotX - 74, 832);
      ctx.lineTo(pivotX + 74, 832);
      ctx.lineTo(pivotX + 18, pivotY + 22);
      ctx.lineTo(pivotX - 18, pivotY + 22);
      ctx.closePath();
      const pedGrad = ctx.createLinearGradient(pivotX, pivotY, pivotX, 832);
      pedGrad.addColorStop(0, th.isLight ? '#475569' : '#2C3545');
      pedGrad.addColorStop(1, th.isLight ? '#1E293B' : '#131822');
      ctx.fillStyle = pedGrad;
      ctx.fill();

      // Base bar
      ctx.beginPath();
      ctx.roundRect(pivotX - 160, 826, 320, 14, 7);
      ctx.fillStyle = th.isLight ? '#334155' : '#232B38';
      ctx.fill();

      // Tilting beam
      const lxEnd = pivotX - Math.cos(tiltRad) * armLen;
      const lyEnd = pivotY - Math.sin(tiltRad) * armLen;
      const rxEnd = pivotX + Math.cos(tiltRad) * armLen;
      const ryEnd = pivotY + Math.sin(tiltRad) * armLen;

      ctx.save();
      const beamGrad = ctx.createLinearGradient(lxEnd, lyEnd, rxEnd, ryEnd);
      beamGrad.addColorStop(0, '#FFD166');
      beamGrad.addColorStop(0.5, '#94A3B8');
      beamGrad.addColorStop(1, '#FF6B6B');
      ctx.strokeStyle = beamGrad;
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lxEnd, lyEnd);
      ctx.lineTo(rxEnd, ryEnd);
      ctx.stroke();

      // Pivot orb
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, 18, 0, Math.PI * 2);
      ctx.fillStyle = '#FFD166';
      ctx.fill();
      ctx.restore();

      // Left Light Card (raised high)
      const cardW = 540;
      const cardH = 248;
      const lCardX = Math.round(lxEnd - cardW / 2);
      const lCardY = Math.round(lyEnd - cardH - 36);
      drawElevatedSurface(ctx, lCardX, lCardY, cardW, cardH, {
        theme: th.isLight,
        radius: 24,
        shadowStrength: 1.0,
        accentVariant: 'amber',
        borderWidth: 1.9,
      });

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (lightValue) {
        const vFs = h.fitFontSize(lightValue, cardW - 60, 62, 34, 700, 'mono');
        ctx.font = h.fontSpec('mono', vFs, 700);
        ctx.fillStyle = th.isLight ? '#D97706' : '#FFD166';
        ctx.fillText(lightValue, lxEnd, lCardY + 96);
      }
      if (lightLabel) {
        const lFs = h.fitFontSize(lightLabel, cardW - 64, 30, 22, 600, 'body');
        ctx.font = h.fontSpec('body', lFs, 600);
        ctx.fillStyle = ui.text;
        const ls = wrapLines(ctx, lightLabel, cardW - 64, 2);
        ls.forEach((ln, li) => ctx.fillText(ln, lxEnd, lCardY + (lightValue ? 168 : 112) + li * 34));
      }

      // Right Heavy Card (weighed down, glowing red border, duration-paced entrance)
      const rCardW = 580;
      const rCardH = 286;
      const rCardX = Math.round(rxEnd - rCardW / 2);
      const rCardY = Math.round(ryEnd - rCardH - 36 + rIn.y);
      if (rIn.alpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = intro.alpha * rIn.alpha;
        drawElevatedSurface(ctx, rCardX, rCardY, rCardW, rCardH, {
          theme: th.isLight,
          radius: 26,
          shadowStrength: 1.25,
          accentVariant: 'danger',
          borderWidth: 2.2,
        });

        if (heavyValue) {
          const hvFs = h.fitFontSize(heavyValue, rCardW - 64, 68, 36, 700, 'mono');
          ctx.font = h.fontSpec('mono', hvFs, 700);
          ctx.fillStyle = th.isLight ? '#DC2626' : '#FF6B6B';
          ctx.fillText(heavyValue, rxEnd, rCardY + 106);
        }
        if (heavyLabel) {
          const hlFs = h.fitFontSize(heavyLabel, rCardW - 64, 32, 22, 700, 'display');
          ctx.font = h.fontSpec('display', hlFs, 700);
          ctx.fillStyle = ui.text;
          const hls = wrapLines(ctx, heavyLabel, rCardW - 64, 2);
          hls.forEach((ln, li) => ctx.fillText(ln, rxEnd, rCardY + (heavyValue ? 186 : 126) + li * 38));
        }
        ctx.restore();
      }

      ctx.restore();
    },
  },

  // ==========================================================================
  // 4. percentage_donut_gauge — Parlayan Halka Oran / Risk Göstergesi
  // ==========================================================================
  {
    id: 'percentage_donut_gauge',
    label: 'Glowing Donut Gauge',
    labelTr: 'Parlayan Halka Oran Göstergesi',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    meta: {
      pack: 'pack_e',
      useWhen: 'Percentage share, risk concentration, or probability ratio with 2-3 short breakdown lines.',
      requiredProps: ['percent', 'centerLabel', 'breakdown: [{ label, value }]'],
      maxPerVideo: 2,
      minGapScenes: 8,
    },
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const pctRaw = Number(String(props.percent ?? '').replace(/[^\d.]/g, ''));
      const pct = Number.isFinite(pctRaw) && pctRaw > 0 ? Math.min(100, Math.max(1, pctRaw)) : 0;
      const centerLabel = fmt(props.centerLabel || '', h);
      const breakdown = (Array.isArray(props.breakdown) ? props.breakdown : [])
        .map((b) =>
          typeof b === 'string'
            ? { label: fmt(b, h), value: '' }
            : { label: fmt(b?.label || b?.title || '', h), value: fmt(b?.value || '', h) }
        )
        .filter((b) => b.label)
        .slice(0, 3);
      if (pct <= 0 && !centerLabel) return;

      const intro = h.enterBlock(t, 0.04, 0.34, 18);
      const sweepP = 1 - Math.pow(1 - h.clamp01((t - 0.08) / 0.68), 3);
      const cx = breakdown.length > 0 ? 540 : 960;
      const cy = 540 + intro.y * 0.4;
      const rad = 230;

      ctx.save();
      ctx.globalAlpha = intro.alpha;

      // Track ring
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.strokeStyle = th.isLight ? 'rgba(20,20,20,0.09)' : 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 34;
      ctx.stroke();

      // Glowing progress arc
      const startAng = -Math.PI / 2;
      const endAng = startAng + (Math.PI * 2 * (pct / 100)) * sweepP;
      const arcGrad = ctx.createLinearGradient(cx - rad, cy - rad, cx + rad, cy + rad);
      if (pct >= 70) {
        arcGrad.addColorStop(0, '#FFD166');
        arcGrad.addColorStop(0.55, '#FF6B6B');
        arcGrad.addColorStop(1, '#DC2626');
      } else {
        arcGrad.addColorStop(0, '#FFD166');
        arcGrad.addColorStop(1, '#D97706');
      }
      ctx.save();
      if (!th.isLight) {
        ctx.shadowColor = pct >= 70 ? 'rgba(255,90,90,0.34)' : 'rgba(255,190,66,0.34)';
        ctx.shadowBlur = 22;
      }
      ctx.beginPath();
      ctx.arc(cx, cy, rad, startAng, endAng);
      ctx.strokeStyle = arcGrad;
      ctx.lineWidth = 34;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.restore();

      // Center readout
      const shownPct = Math.round(pct * sweepP);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = h.fontSpec('mono', 102, 700);
      ctx.fillStyle = th.isLight ? '#14171A' : '#FFF7E0';
      ctx.fillText(h.isTr ? `%${shownPct}` : `${shownPct}%`, cx, centerLabel ? cy - 22 : cy);

      if (centerLabel) {
        const cFs = h.fitFontSize(centerLabel, rad * 1.45, 28, 20, 600, 'body');
        ctx.font = h.fontSpec('body', cFs, 600);
        ctx.fillStyle = ui.muted;
        ctx.fillText(wrapLines(ctx, centerLabel, rad * 1.45, 1)[0] || centerLabel, cx, cy + 60);
      }

      // Right breakdown glass rows
      if (breakdown.length > 0) {
        const rx = 920;
        const rw = 860;
        const rowH = 148;
        const gap = 26;
        const totalH = breakdown.length * rowH + (breakdown.length - 1) * gap;
        const startY = Math.round((1080 - totalH) / 2);

        breakdown.forEach((b, idx) => {
          const bIn = h.enterBlock(t, 0.16 + idx * 0.13, 0.32, 16);
          if (bIn.alpha <= 0.01) return;
          const ry = startY + idx * (rowH + gap) + bIn.y;
          ctx.save();
          ctx.globalAlpha = intro.alpha * bIn.alpha;
          drawElevatedSurface(ctx, rx, ry, rw, rowH, {
            theme: th.isLight,
            radius: 20,
            shadowStrength: 0.95,
            accentVariant: idx === 0 ? 'danger' : idx === 1 ? 'amber' : 'none',
            borderWidth: idx < 2 ? 1.8 : 1.25,
          });
          const maxLblW = b.value ? rw - 240 : rw - 80;
          const lFs = h.fitFontSize(b.label, maxLblW, 32, 22, 700, 'display');
          ctx.font = h.fontSpec('display', lFs, 700);
          ctx.fillStyle = ui.text;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(wrapLines(ctx, b.label, maxLblW, 1)[0] || b.label, rx + 38, ry + rowH / 2);

          if (b.value) {
            ctx.font = h.fontSpec('mono', 34, 700);
            ctx.fillStyle = idx === 0 ? (th.isLight ? '#DC2626' : '#FF6B6B') : (th.isLight ? '#D97706' : '#FFD166');
            ctx.textAlign = 'right';
            ctx.fillText(b.value, rx + rw - 38, ry + rowH / 2);
          }
          ctx.restore();
        });
      }

      ctx.restore();
    },
  },

  // ==========================================================================
  // 5. bank_ledger_freeze — Finansal Hareket & Bloke / İnceleme Kaydı
  // ==========================================================================
  {
    id: 'bank_ledger_freeze',
    label: 'Account Ledger Freeze',
    labelTr: 'Hesap Hareketi & Bloke Kaydı',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    meta: {
      pack: 'pack_e',
      useWhen: 'Bank account freeze, suspicious transaction rows, MASAK audit, or blocked financial ledger.',
      requiredProps: ['rows: [{ label, amount, status }] (2-4 items)', 'stampLabel'],
      maxPerVideo: 2,
      minGapScenes: 8,
    },
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const rows = (Array.isArray(props.rows) ? props.rows : [])
        .map((r) => ({
          label: fmt(r?.label || r?.title || '', h),
          amount: fmt(r?.amount || r?.value || '', h),
          status: fmt(r?.status || '', h),
        }))
        .filter((r) => r.label)
        .slice(0, 4);
      const stampLabel = fmt(props.stampLabel || (h.isTr ? 'BLOKE EDİLDİ' : 'FROZEN'), h).toLocaleUpperCase(h.isTr ? 'tr-TR' : 'en-US');
      if (rows.length < 2) return;

      const intro = h.enterBlock(t, 0.03, 0.34, 18);
      const cw = 1360;
      const rowH = 114;
      const ch = Math.min(760, 212 + rows.length * (rowH + 18));
      const cx = Math.round((1920 - cw) / 2);
      const cy = Math.round((1080 - ch) / 2) + intro.y;

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawElevatedSurface(ctx, cx, cy, cw, ch, {
        theme: th.isLight,
        radius: 26,
        shadowStrength: 1.15,
        accentVariant: 'danger',
        borderWidth: 2.0,
      });

      const rowSpan = Math.max(0.9, dur * 0.44);
      rows.forEach((row, idx) => {
        const rDelay = 0.06 + (idx / Math.max(1, rows.length)) * rowSpan;
        const rIn = h.enterBlock(t, rDelay, 0.34, 16);
        if (rIn.alpha <= 0.01) return;
        const ry = cy + 68 + idx * (rowH + 18) + rIn.y;
        ctx.save();
        ctx.globalAlpha = intro.alpha * rIn.alpha;
        drawElevatedSurface(ctx, cx + 44, ry, cw - 88, rowH, {
          theme: th.isLight,
          radius: 16,
          shadowStrength: 0.55,
          accentVariant: idx === rows.length - 1 ? 'danger' : 'none',
          borderWidth: idx === rows.length - 1 ? 1.9 : 1.4,
        });

        const lFs = h.fitFontSize(row.label, cw - 420, 30, 22, 600, 'body');
        ctx.font = h.fontSpec('body', lFs, 600);
        ctx.fillStyle = ui.text;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(wrapLines(ctx, row.label, cw - 420, 1)[0] || row.label, cx + 76, ry + rowH / 2);

        if (row.amount) {
          ctx.font = h.fontSpec('mono', 30, 700);
          ctx.fillStyle = idx === rows.length - 1 ? (th.isLight ? '#DC2626' : '#FF6B6B') : (th.isLight ? '#D97706' : '#FFD166');
          ctx.textAlign = 'right';
          ctx.fillText(row.amount, cx + cw - 76, row.status ? ry + rowH * 0.36 : ry + rowH / 2);
        }
        if (row.status) {
          ctx.font = h.fontSpec('mono', 18, 600);
          ctx.fillStyle = ui.muted;
          ctx.textAlign = 'right';
          ctx.fillText(row.status, cx + cw - 76, ry + rowH * 0.70);
        }
        ctx.restore();
      });

      // Dynamic animated stamp landing cleanly in bottom-right clearance zone (duration-paced at ~54% dur!)
      const stampStart = Math.max(0.55, dur * 0.54);
      if (stampLabel && t >= stampStart) {
        const pop = h.popEmphasis(t, stampStart, 0.32);
        ctx.save();
        ctx.translate(cx + cw - 230, cy + ch - 62);
        ctx.rotate(-0.07);
        const sc = h.lerp(1.32, 1.0, pop);
        ctx.scale(sc, sc);
        ctx.font = h.fontSpec('mono', 30, 700);
        const sw = Math.max(240, ctx.measureText(stampLabel).width + 54);
        const sh = 68;
        ctx.fillStyle = th.isLight ? 'rgba(255,245,245,0.95)' : 'rgba(24,14,17,0.94)';
        ctx.beginPath();
        ctx.roundRect(-sw / 2, -sh / 2, sw, sh, 12);
        ctx.fill();
        drawAccentGradientBorder(ctx, -sw / 2, -sh / 2, sw, sh, 12, 'danger', {
          isLight: th.isLight,
          borderWidth: 2.6,
          glowBlur: 18,
        });
        ctx.fillStyle = th.isLight ? '#DC2626' : '#FF6B6B';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(stampLabel, 0, 1);
        ctx.restore();
      }

      ctx.restore();
    },
  },

  // ==========================================================================
  // 6. legal_article_card — Yasal Madde / Kural & Yaptırım Kartı
  // ==========================================================================
  {
    id: 'legal_article_card',
    label: 'Legal Article & Penalty',
    labelTr: 'Yasal Madde & Yaptırım Kartı',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    meta: {
      pack: 'pack_e',
      useWhen: 'Law article, regulation code, tax penalty, prison sentence range, or formal rule.',
      requiredProps: ['code', 'penalty', 'summary'],
      maxPerVideo: 2,
      minGapScenes: 8,
    },
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const rawCode = fmt(props.code || '', h);
      const penalty = fmt(props.penalty || '', h);
      const summary = fmt(props.summary || '', h);
      if (!rawCode && !penalty && !summary) return;
      const code = rawCode || (h.isTr ? 'HUKUKİ ÇERÇEVE' : 'LEGAL FRAMEWORK');

      const intro = h.enterBlock(t, 0.03, 0.36, 20);
      const cw = 1340;
      const ch = 500;
      const cx = Math.round((1920 - cw) / 2);
      const cy = Math.round((1080 - ch) / 2) + intro.y;

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawElevatedSurface(ctx, cx, cy, cw, ch, {
        theme: th.isLight,
        radius: 28,
        shadowStrength: 1.2,
        accentVariant: 'amber',
        borderWidth: 2.0,
        accentBarColor: '#FFBE42',
        accentBarWidth: 8,
      });

      let curY = cy + 68;
      if (code) {
        ctx.font = h.fontSpec('mono', 30, 700);
        ctx.fillStyle = th.isLight ? '#D97706' : '#FFD166';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(code.toLocaleUpperCase(h.isTr ? 'tr-TR' : 'en-US'), cx + 68, curY);
        curY += 64;
      }

      if (penalty) {
        const pFs = h.fitFontSize(penalty, cw - 136, 72, 42, 700, 'display');
        ctx.font = h.fontSpec('display', pFs, 700);
        ctx.fillStyle = th.isLight ? '#DC2626' : '#FF6B6B';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(wrapLines(ctx, penalty, cw - 136, 1)[0] || penalty, cx + 68, curY);
        curY += Math.round(pFs * 1.28) + 12;
      }

      // Subtle gradient divider
      const divGrad = ctx.createLinearGradient(cx + 68, curY, cx + cw - 68, curY);
      divGrad.addColorStop(0, th.isLight ? 'rgba(217,119,6,0.45)' : 'rgba(255,209,102,0.45)');
      divGrad.addColorStop(1, 'rgba(255,209,102,0)');
      ctx.fillStyle = divGrad;
      ctx.fillRect(cx + 68, curY, cw - 136, 2);
      curY += 32;

      if (summary) {
        const sFs = h.fitFontSize(summary, cw - 136, 36, 26, 500, 'body');
        ctx.font = h.fontSpec('body', sFs, 500);
        ctx.fillStyle = ui.text;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        const lines = wrapLines(ctx, summary, cw - 136, 3);
        lines.forEach((ln, li) => ctx.fillText(ln, cx + 68, curY + li * Math.round(sFs * 1.36)));
      }

      ctx.restore();
    },
  },

  // ==========================================================================
  // 7. psych_trigger_meter — Psikolojik Baskı / Manipülasyon Ölçeri
  // ==========================================================================
  {
    id: 'psych_trigger_meter',
    label: 'Psychological Trigger Meter',
    labelTr: 'Psikolojik Baskı Ölçeri',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    meta: {
      pack: 'pack_e',
      useWhen: 'Psychological levers like urgency, fear, easy money, social proof, or cognitive manipulation.',
      requiredProps: ['triggers: [{ label, level, tone }] (2-3 items)'],
      maxPerVideo: 2,
      minGapScenes: 8,
    },
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const triggers = (Array.isArray(props.triggers) ? props.triggers : [])
        .map((tr, idx) => ({
          label: fmt(tr?.label || tr?.title || '', h),
          level: Math.max(25, Math.min(100, Number(tr?.level) || (65 + idx * 14))),
          tone: String(tr?.tone || (idx === 2 ? 'danger' : 'amber')).toLowerCase(),
        }))
        .filter((tr) => tr.label)
        .slice(0, 3);
      if (triggers.length < 2) return;

      const intro = h.enterBlock(t, 0.03, 0.34, 18);
      const cw = 1380;
      const rowH = 148;
      const gap = 28;
      const totalH = triggers.length * rowH + (triggers.length - 1) * gap;
      const cx = Math.round((1920 - cw) / 2);
      const startY = Math.round((1080 - totalH) / 2) + intro.y;

      triggers.forEach((tr, idx) => {
        const rIn = h.enterBlock(t, 0.08 + idx * 0.14, 0.32, 16);
        if (rIn.alpha <= 0.01) return;
        const ry = startY + idx * (rowH + gap) + rIn.y;
        const isDanger = tr.tone === 'danger' || tr.level >= 85;
        const fillP = 1 - Math.pow(1 - h.clamp01((t - (0.14 + idx * 0.14)) / 0.56), 3);

        ctx.save();
        ctx.globalAlpha = rIn.alpha;
        drawElevatedSurface(ctx, cx, ry, cw, rowH, {
          theme: th.isLight,
          radius: 22,
          shadowStrength: 1.0,
          accentVariant: isDanger ? 'danger' : 'amber',
          borderWidth: 1.8,
        });

        const lFs = h.fitFontSize(tr.label, cw - 220, 34, 24, 700, 'display');
        ctx.font = h.fontSpec('display', lFs, 700);
        ctx.fillStyle = ui.text;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(tr.label, cx + 42, ry + 48);

        ctx.font = h.fontSpec('mono', 28, 700);
        ctx.fillStyle = isDanger ? (th.isLight ? '#DC2626' : '#FF6B6B') : (th.isLight ? '#D97706' : '#FFD166');
        ctx.textAlign = 'right';
        ctx.fillText(`${Math.round(tr.level * fillP)}%`, cx + cw - 42, ry + 48);

        // Sleek track + gradient fill bar
        const trackX = cx + 42;
        const trackY = ry + 94;
        const trackW = cw - 84;
        const trackH = 22;
        ctx.beginPath();
        ctx.roundRect(trackX, trackY, trackW, trackH, 11);
        ctx.fillStyle = th.isLight ? 'rgba(20,20,20,0.08)' : 'rgba(255,255,255,0.08)';
        ctx.fill();

        const barW = Math.max(24, trackW * (tr.level / 100) * fillP);
        const grad = ctx.createLinearGradient(trackX, trackY, trackX + barW, trackY);
        if (isDanger) {
          grad.addColorStop(0, '#FFBE42');
          grad.addColorStop(0.55, '#FF6B6B');
          grad.addColorStop(1, '#DC2626');
        } else {
          grad.addColorStop(0, '#FFD166');
          grad.addColorStop(1, '#D97706');
        }
        ctx.beginPath();
        ctx.roundRect(trackX, trackY, barW, trackH, 11);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();
      });
    },
  },

  // ==========================================================================
  // 8. before_after_state — Önce -> Sonra Durum Dönüşümü
  // ==========================================================================
  {
    id: 'before_after_state',
    label: 'Before → After Transformation',
    labelTr: 'Önce → Sonra Dönüşüm Kartı',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    meta: {
      pack: 'pack_e',
      useWhen: 'Clear shift from an initial state/assumption to a transformed new reality.',
      requiredProps: ['beforeTitle', 'beforeDetail', 'afterTitle', 'afterDetail'],
      maxPerVideo: 2,
      minGapScenes: 8,
    },
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const beforeTitle = fmt(props.beforeTitle || '', h);
      const beforeDetail = fmt(props.beforeDetail || '', h);
      const afterTitle = fmt(props.afterTitle || '', h);
      const afterDetail = fmt(props.afterDetail || '', h);
      if (!beforeTitle && !afterTitle) return;

      const cardW = 690;
      const cardH = 440;
      const gap = 160;
      const lx = Math.round(960 - gap / 2 - cardW);
      const rx = Math.round(960 + gap / 2);
      const baseY = Math.round((1080 - cardH) / 2);

      const lIn = h.enterBlock(t, 0.04, 0.34, 20);
      const rIn = h.enterBlock(t, 0.20, 0.36, 20);

      // Left Before Card
      ctx.save();
      ctx.globalAlpha = lIn.alpha;
      drawElevatedSurface(ctx, lx, baseY + lIn.y, cardW, cardH, {
        theme: th.isLight,
        radius: 26,
        shadowStrength: 1.0,
        borderWidth: 1.35,
      });
      ctx.font = h.fontSpec('mono', 20, 600);
      ctx.fillStyle = ui.muted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(h.isTr ? 'ÖNCE' : 'BEFORE', lx + 44, baseY + lIn.y + 42);

      const bfFs = h.fitFontSize(beforeTitle, cardW - 88, 44, 28, 700, 'display');
      ctx.font = h.fontSpec('display', bfFs, 700);
      ctx.fillStyle = ui.text;
      const bLines = wrapLines(ctx, beforeTitle, cardW - 88, 3);
      bLines.forEach((ln, li) => ctx.fillText(ln, lx + 44, baseY + lIn.y + 98 + li * Math.round(bfFs * 1.24)));

      if (beforeDetail) {
        ctx.font = h.fontSpec('body', 27, 500);
        ctx.fillStyle = ui.muted;
        const dLines = wrapLines(ctx, beforeDetail, cardW - 88, 3);
        dLines.forEach((ln, li) => ctx.fillText(ln, lx + 44, baseY + lIn.y + 244 + li * 38));
      }
      ctx.restore();

      // Center Glowing Arrow
      const arrP = h.clamp01((t - 0.14) / 0.30);
      if (arrP > 0.02) {
        const ax1 = lx + cardW + 24;
        const ax2 = rx - 24;
        const ay = 540;
        ctx.save();
        const grad = ctx.createLinearGradient(ax1, ay, ax2, ay);
        grad.addColorStop(0, '#FFD166');
        grad.addColorStop(1, '#FF6B6B');
        if (!th.isLight) {
          ctx.shadowColor = 'rgba(255,190,66,0.38)';
          ctx.shadowBlur = 14;
        }
        ctx.strokeStyle = grad;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ax1, ay);
        ctx.lineTo(ax1 + (ax2 - ax1) * arrP, ay);
        ctx.stroke();
        if (arrP > 0.8) {
          const ex = ax1 + (ax2 - ax1) * arrP;
          ctx.beginPath();
          ctx.moveTo(ex - 16, ay - 14);
          ctx.lineTo(ex + 2, ay);
          ctx.lineTo(ex - 16, ay + 14);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Right After Card
      ctx.save();
      ctx.globalAlpha = rIn.alpha;
      drawElevatedSurface(ctx, rx, baseY + rIn.y, cardW, cardH, {
        theme: th.isLight,
        radius: 26,
        shadowStrength: 1.2,
        accentVariant: 'danger',
        borderWidth: 2.1,
      });
      ctx.font = h.fontSpec('mono', 20, 700);
      ctx.fillStyle = th.isLight ? '#DC2626' : '#FF6B6B';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(h.isTr ? 'SONRA' : 'AFTER', rx + 44, baseY + rIn.y + 42);

      const afFs = h.fitFontSize(afterTitle, cardW - 88, 44, 28, 700, 'display');
      ctx.font = h.fontSpec('display', afFs, 700);
      ctx.fillStyle = th.isLight ? '#14171A' : '#FFF7E0';
      const aLines = wrapLines(ctx, afterTitle, cardW - 88, 3);
      aLines.forEach((ln, li) => ctx.fillText(ln, rx + 44, baseY + rIn.y + 98 + li * Math.round(afFs * 1.24)));

      if (afterDetail) {
        ctx.font = h.fontSpec('body', 27, 500);
        ctx.fillStyle = ui.text;
        const adLines = wrapLines(ctx, afterDetail, cardW - 88, 3);
        adLines.forEach((ln, li) => ctx.fillText(ln, rx + 44, baseY + rIn.y + 244 + li * 38));
      }
      ctx.restore();
    },
  },

  // ==========================================================================
  // 9. alert_radar_pulse — Odak Radarı / Tek Açık Hedef Taraması
  // ==========================================================================
  {
    id: 'alert_radar_pulse',
    label: 'Exposed Target Radar',
    labelTr: 'Odak Radarı / Tek Açık Hedef',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    meta: {
      pack: 'pack_e',
      useWhen: 'Hidden/anonymous actors vanish while one single exposed person or target remains locked in the spotlight.',
      requiredProps: ['exposedTarget', 'exposedSub', 'hiddenNodes: [string] (2-4 items)'],
      maxPerVideo: 2,
      minGapScenes: 8,
    },
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const exposedTarget = fmt(props.exposedTarget || '', h);
      const exposedSub = fmt(props.exposedSub || '', h);
      const hiddenNodes = (Array.isArray(props.hiddenNodes) ? props.hiddenNodes : [])
        .map((n) => fmt(typeof n === 'string' ? n : n?.label || '', h))
        .filter(Boolean)
        .slice(0, 4);
      if (!exposedTarget) return;

      const cx = 960;
      const cy = 540;
      const intro = h.enterBlock(t, 0.03, 0.36, 16);
      const pulsePhase = (t * 0.65) % 1;

      ctx.save();
      ctx.globalAlpha = intro.alpha;

      // Concentric subtle radar rings + deterministic expanding pulse wave (bounded inside safe area for ProRes!)
      [190, 290, 390].forEach((r) => {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = th.isLight ? 'rgba(220,38,38,0.14)' : 'rgba(255,90,90,0.14)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });
      const pulseR = 130 + pulsePhase * 270;
      ctx.beginPath();
      ctx.arc(cx, cy, pulseR, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 107, 107, ${(1 - pulsePhase) * 0.42})`;
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Muted shadowed outer nodes (hidden actors in fog)
      const angles = [-Math.PI * 0.78, -Math.PI * 0.22, Math.PI * 0.22, Math.PI * 0.78];
      hiddenNodes.forEach((lbl, idx) => {
        const ang = angles[idx] ?? idx * 1.5;
        const nx = Math.round(cx + Math.cos(ang) * 560);
        const ny = Math.round(cy + Math.sin(ang) * 290);
        const nw = 320;
        const nh = 96;
        ctx.save();
        ctx.globalAlpha = intro.alpha * 0.48;
        drawElevatedSurface(ctx, nx - nw / 2, ny - nh / 2, nw, nh, {
          theme: th.isLight,
          radius: 18,
          elevated: false,
        });
        ctx.font = h.fontSpec('body', 24, 600);
        ctx.fillStyle = ui.muted;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(wrapLines(ctx, lbl, nw - 36, 1)[0] || lbl, nx, ny);
        ctx.restore();
      });

      // Center Locked Target Card (glowing red gradient border)
      const tw = 480;
      const thCard = 230;
      drawElevatedSurface(ctx, cx - tw / 2, cy - thCard / 2, tw, thCard, {
        theme: th.isLight,
        radius: 26,
        shadowStrength: 1.3,
        accentVariant: 'danger',
        borderWidth: 2.4,
      });

      const tFs = h.fitFontSize(exposedTarget, tw - 64, 46, 28, 700, 'display');
      ctx.font = h.fontSpec('display', tFs, 700);
      ctx.fillStyle = th.isLight ? '#DC2626' : '#FFE4E6';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(wrapLines(ctx, exposedTarget, tw - 64, 1)[0] || exposedTarget, cx, exposedSub ? cy - 22 : cy);

      if (exposedSub) {
        ctx.font = h.fontSpec('body', 24, 600);
        ctx.fillStyle = th.isLight ? '#B91C1C' : '#FF8A8A';
        ctx.fillText(wrapLines(ctx, exposedSub, tw - 64, 1)[0] || exposedSub, cx, cy + 44);
      }
      ctx.restore();
    },
  },

  // ==========================================================================
  // 10. stat_trio_strip — Üçlü Cam Metrik Şeridi
  // ==========================================================================
  {
    id: 'stat_trio_strip',
    label: 'Glass Metric Trio Strip',
    labelTr: 'Üçlü Cam Metrik Şeridi',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    meta: {
      pack: 'pack_e',
      useWhen: 'Sentence contains 2-3 distinct numbers, durations, or monetary metrics side by side.',
      requiredProps: ['stats: [{ value, label, accent }] (2-3 items)'],
      maxPerVideo: 2,
      minGapScenes: 8,
    },
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const stats = (Array.isArray(props.stats) ? props.stats : [])
        .map((s, idx) => ({
          value: fmt(s?.value || '', h),
          label: fmt(s?.label || '', h),
          accent: String(s?.accent || (idx === 2 ? 'danger' : idx === 1 ? 'amber' : 'none')).toLowerCase(),
        }))
        .filter((s) => s.value || s.label)
        .slice(0, 3);
      if (stats.length < 2) return;

      const n = stats.length;
      const gap = 46;
      const cardW = n === 2 ? 680 : 510;
      const cardH = 380;
      const totalW = n * cardW + (n - 1) * gap;
      const startX = Math.round((1920 - totalW) / 2);
      const baseY = Math.round((1080 - cardH) / 2);

      const statSpan = Math.max(0.9, dur * 0.52);
      stats.forEach((st, idx) => {
        const delay = idx === 0 ? 0.02 : (idx / Math.max(1, n - 1)) * statSpan;
        const enter = h.enterBlock(t, delay, 0.36, 22);
        if (enter.alpha <= 0.01) return;
        const x = startX + idx * (cardW + gap);
        const y = baseY + enter.y;
        const isDanger = st.accent === 'danger' || st.accent === 'red';
        const isAmber = st.accent === 'amber';
        const valCol = isDanger
          ? th.isLight ? '#DC2626' : '#FF6B6B'
          : isAmber
            ? th.isLight ? '#D97706' : '#FFD166'
            : ui.text;

        ctx.save();
        ctx.globalAlpha = enter.alpha;
        drawElevatedSurface(ctx, x, y, cardW, cardH, {
          theme: th.isLight,
          radius: 26,
          shadowStrength: 1.1,
          accentVariant: isDanger ? 'danger' : isAmber ? 'amber' : 'none',
          borderWidth: isDanger || isAmber ? 2.0 : 1.55,
        });

        // Subtle luminous bottom accent bar even on neutral silver-ice cards
        const botBarW = Math.round(cardW * 0.42);
        const botBarGrad = ctx.createLinearGradient(x + (cardW - botBarW) / 2, y + cardH - 5, x + (cardW + botBarW) / 2, y + cardH - 5);
        botBarGrad.addColorStop(0, 'rgba(255,190,66,0)');
        botBarGrad.addColorStop(0.5, isDanger ? '#FF6B6B' : '#FFD166');
        botBarGrad.addColorStop(1, 'rgba(255,190,66,0)');
        ctx.fillStyle = botBarGrad;
        ctx.fillRect(x + (cardW - botBarW) / 2, y + cardH - 4, botBarW, 3);

        const vFs = h.fitFontSize(st.value, cardW - 64, 82, 42, 700, 'mono');
        ctx.font = h.fontSpec('mono', vFs, 700);
        ctx.fillStyle = valCol;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(st.value, x + cardW / 2, y + 150);

        const divGrad = ctx.createLinearGradient(x + 64, y + 232, x + cardW - 64, y + 232);
        divGrad.addColorStop(0, 'rgba(255,190,66,0)');
        divGrad.addColorStop(0.5, isDanger ? 'rgba(255,107,107,0.55)' : 'rgba(255,209,102,0.55)');
        divGrad.addColorStop(1, 'rgba(255,190,66,0)');
        ctx.fillStyle = divGrad;
        ctx.fillRect(x + 64, y + 232, cardW - 128, 2);

        if (st.label) {
          const lFs = h.fitFontSize(st.label, cardW - 68, 28, 21, 600, 'body');
          ctx.font = h.fontSpec('body', lFs, 600);
          ctx.fillStyle = ui.muted;
          const ls = wrapLines(ctx, st.label, cardW - 68, 2);
          ls.forEach((ln, li) => ctx.fillText(ln, x + cardW / 2, y + 286 + li * 34));
        }
        ctx.restore();
      });
    },
  },

  // ==========================================================================
  // 11. chain_weakest_link — Zayıf Halka Zinciri (3-4 Bağlı Halka)
  // ==========================================================================
  {
    id: 'chain_weakest_link',
    label: 'Weakest Link Chain',
    labelTr: 'Zayıf Halka Zinciri',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    meta: {
      pack: 'pack_e',
      useWhen: 'Chain of actors or steps where one specific link breaks or bears the entire vulnerability.',
      requiredProps: ['links: [string] (3-4 items)', 'weakIndex (0-based)'],
      maxPerVideo: 2,
      minGapScenes: 8,
    },
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const links = (Array.isArray(props.links) ? props.links : [])
        .map((l) => fmt(typeof l === 'string' ? l : l?.label || l?.title || '', h))
        .filter(Boolean)
        .slice(0, 4);
      if (links.length < 2) return;

      const n = links.length;
      const weakFromObj = Array.isArray(props.links) ? props.links.findIndex((l) => l && typeof l === 'object' && l.weak === true) : -1;
      const weakIdx = Math.max(
        0,
        Math.min(
          n - 1,
          Number.isInteger(Number(props.weakIndex))
            ? Number(props.weakIndex)
            : weakFromObj >= 0
              ? weakFromObj
              : n - 1
        )
      );
      const gap = 58;
      const cardW = Math.floor((1640 - gap * (n - 1)) / n);
      const cardH = 260;
      const startX = Math.round((1920 - (cardW * n + gap * (n - 1))) / 2);
      const baseY = Math.round((1080 - cardH) / 2);

      links.forEach((lbl, idx) => {
        const enter = h.enterBlock(t, 0.05 + idx * 0.12, 0.32, 18);
        if (enter.alpha <= 0.01) return;
        const isWeak = idx === weakIdx;
        const x = startX + idx * (cardW + gap);
        const y = baseY + enter.y + (isWeak ? -18 : 0);

        // Interlocking chain connector ring to next card
        if (idx < n - 1) {
          const rxMid = x + cardW + gap / 2;
          const ryMid = baseY + cardH / 2;
          ctx.save();
          ctx.globalAlpha = enter.alpha;
          ctx.strokeStyle = isWeak || idx + 1 === weakIdx ? '#FF6B6B' : '#94A3B8';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.roundRect(rxMid - 28, ryMid - 14, 56, 28, 14);
          ctx.stroke();
          ctx.restore();
        }

        ctx.save();
        ctx.globalAlpha = enter.alpha;
        drawElevatedSurface(ctx, x, y, cardW, cardH, {
          theme: th.isLight,
          radius: 24,
          shadowStrength: isWeak ? 1.3 : 0.95,
          accentVariant: isWeak ? 'danger' : 'none',
          borderWidth: isWeak ? 2.3 : 1.3,
        });

        ctx.font = h.fontSpec('mono', 20, 700);
        ctx.fillStyle = isWeak ? (th.isLight ? '#DC2626' : '#FF6B6B') : ui.muted;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(`0${idx + 1}`, x + cardW / 2, y + 32);

        const lFs = h.fitFontSize(lbl, cardW - 48, 34, 22, 700, 'display');
        ctx.font = h.fontSpec('display', lFs, 700);
        ctx.fillStyle = isWeak ? (th.isLight ? '#DC2626' : '#FFE4E6') : ui.text;
        ctx.textBaseline = 'middle';
        const ls = wrapLines(ctx, lbl, cardW - 48, 3);
        const sY = y + cardH / 2 + 12 - ((ls.length - 1) * Math.round(lFs * 1.2)) / 2;
        ls.forEach((ln, li) => ctx.fillText(ln, x + cardW / 2, sY + li * Math.round(lFs * 1.2)));
        ctx.restore();
      });
    },
  },

  // ==========================================================================
  // 12. quote_verdict_spotlight — Editoryal Alıntı & Gerçeklik Spotu
  // ==========================================================================
  {
    id: 'quote_verdict_spotlight',
    label: 'Quote & Reality Spotlight',
    labelTr: 'Alıntı & Gerçeklik Spotu',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    meta: {
      pack: 'pack_e',
      useWhen: 'Direct quote, scammer pitch, promise, or advertisement contrasted immediately with a crisp reality note.',
      requiredProps: ['quote', 'speaker', 'realityNote'],
      maxPerVideo: 2,
      minGapScenes: 8,
    },
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const quote = fmt(props.quote || '', h);
      const speaker = fmt(props.speaker || '', h);
      const realityNote = fmt(props.realityNote || '', h);
      if (!quote) return;

      const intro = h.enterBlock(t, 0.04, 0.36, 20);
      const cw = 1420;
      const ch = realityNote ? 490 : 380;
      const cx = Math.round((1920 - cw) / 2);
      const cy = Math.round((1080 - ch) / 2) + intro.y;

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawElevatedSurface(ctx, cx, cy, cw, ch, {
        theme: th.isLight,
        radius: 28,
        shadowStrength: 1.15,
        accentVariant: 'amber',
        borderWidth: 2.0,
      });

      // Decorative oversized quotation mark
      ctx.font = h.fontSpec('display', 140, 700);
      ctx.fillStyle = th.isLight ? 'rgba(217,119,6,0.16)' : 'rgba(255,209,102,0.16)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('“', cx + 48, cy + 20);

      const qFs = h.fitFontSize(quote, cw - 170, 52, 32, 700, 'display');
      ctx.font = h.fontSpec('display', qFs, 700, 'italic');
      ctx.fillStyle = th.isLight ? '#14171A' : '#FFF7E0';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const qLines = wrapLines(ctx, `“${quote}”`, cw - 170, 3);
      qLines.forEach((ln, li) => ctx.fillText(ln, cx + 110, cy + 86 + li * Math.round(qFs * 1.26)));

      if (speaker) {
        ctx.font = h.fontSpec('mono', 22, 600);
        ctx.fillStyle = ui.muted;
        ctx.fillText(`— ${speaker}`, cx + 110, cy + 86 + qLines.length * Math.round(qFs * 1.26) + 18);
      }

      if (realityNote) {
        const noteIn = h.enterBlock(t, 0.28, 0.34, 14);
        const divY = cy + ch - 134;
        const grad = ctx.createLinearGradient(cx + 68, divY, cx + cw - 68, divY);
        grad.addColorStop(0, 'rgba(255,107,107,0)');
        grad.addColorStop(0.25, '#FF6B6B');
        grad.addColorStop(0.75, '#FFBE42');
        grad.addColorStop(1, 'rgba(255,190,66,0)');
        ctx.fillStyle = grad;
        ctx.fillRect(cx + 68, divY, cw - 136, 2.5);

        ctx.save();
        ctx.globalAlpha = intro.alpha * noteIn.alpha;
        const rFs = h.fitFontSize(realityNote, cw - 160, 32, 23, 600, 'body');
        ctx.font = h.fontSpec('body', rFs, 600);
        ctx.fillStyle = th.isLight ? '#DC2626' : '#FF8A8A';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(wrapLines(ctx, realityNote, cw - 160, 1)[0] || realityNote, cx + 110, divY + 66 + noteIn.y * 0.5);
        ctx.restore();
      }

      ctx.restore();
    },
  },

  // ==========================================================================
  // +5 Universal Documentary Bonus Infographics (Reaches 81 Custom + 29 Core = 110 Total Graphics)
  // ==========================================================================

  // 13. evidence_timeline_grid — Zaman Damgalı Kanıt Izgarası (3 Kayıt)
  {
    id: 'evidence_timeline_grid',
    label: 'Evidence Timeline Grid',
    labelTr: 'Zaman Damgalı Kanıt Kartları',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    meta: {
      pack: 'pack_e',
      useWhen: 'Sequence of 2-3 timestamped logs, records, or chronological clues.',
      requiredProps: ['events: [{ time, title, note }] (2-3 items)'],
      maxPerVideo: 2,
      minGapScenes: 8,
    },
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const events = (Array.isArray(props.events) ? props.events : [])
        .map((e, idx) => ({
          time: fmt(e?.time || `0${idx + 1}`, h),
          title: fmt(e?.title || '', h),
          note: fmt(e?.note || '', h),
        }))
        .filter((e) => e.title)
        .slice(0, 3);
      if (events.length < 2) return;

      const cw = 1360;
      const rowH = 166;
      const gap = 26;
      const totalH = events.length * rowH + (events.length - 1) * gap;
      const cx = Math.round((1920 - cw) / 2);
      const startY = Math.round((1080 - totalH) / 2);

      events.forEach((ev, idx) => {
        const eIn = h.enterBlock(t, 0.06 + idx * 0.14, 0.32, 16);
        if (eIn.alpha <= 0.01) return;
        const ry = startY + idx * (rowH + gap) + eIn.y;
        const isLast = idx === events.length - 1;
        ctx.save();
        ctx.globalAlpha = eIn.alpha;
        drawElevatedSurface(ctx, cx, ry, cw, rowH, {
          theme: th.isLight,
          radius: 22,
          shadowStrength: 1.0,
          accentVariant: isLast ? 'danger' : idx === 1 ? 'amber' : 'none',
          borderWidth: isLast || idx === 1 ? 1.9 : 1.25,
        });
        ctx.font = h.fontSpec('mono', 26, 700);
        ctx.fillStyle = isLast ? (th.isLight ? '#DC2626' : '#FF6B6B') : (th.isLight ? '#D97706' : '#FFD166');
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(ev.time, cx + 44, ry + rowH / 2);

        const tx = cx + 260;
        const maxTw = cw - 304;
        const tFs = h.fitFontSize(ev.title, maxTw, 34, 24, 700, 'display');
        ctx.font = h.fontSpec('display', tFs, 700);
        ctx.fillStyle = ui.text;
        ctx.fillText(wrapLines(ctx, ev.title, maxTw, 1)[0] || ev.title, tx, ev.note ? ry + rowH * 0.36 : ry + rowH / 2);
        if (ev.note) {
          ctx.font = h.fontSpec('body', 23, 500);
          ctx.fillStyle = ui.muted;
          ctx.fillText(wrapLines(ctx, ev.note, maxTw, 1)[0] || ev.note, tx, ry + rowH * 0.70);
        }
        ctx.restore();
      });
    },
  },

  // 14. cost_vs_penalty_bars — Küçük Kazanç vs. Ağır Bedel Çubuğu
  {
    id: 'cost_vs_penalty_bars',
    label: 'Gain vs. Penalty Bars',
    labelTr: 'Kazanç vs. Ağır Bedel Çubuğu',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    meta: {
      pack: 'pack_e',
      useWhen: 'Contrasting a tiny short-term gain against an overwhelmingly larger loss or penalty.',
      requiredProps: ['gainLabel', 'gainValue', 'costLabel', 'costValue'],
      maxPerVideo: 2,
      minGapScenes: 8,
    },
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const gainLabel = fmt(props.gainLabel || '', h);
      const gainValue = fmt(props.gainValue || '', h);
      const costLabel = fmt(props.costLabel || '', h);
      const costValue = fmt(props.costValue || '', h);
      if (!gainLabel && !costLabel) return;

      const cw = 1420;
      const cx = Math.round((1920 - cw) / 2);
      const intro = h.enterBlock(t, 0.04, 0.34, 18);
      const p1 = 1 - Math.pow(1 - h.clamp01((t - 0.10) / 0.45), 3);
      const p2 = 1 - Math.pow(1 - h.clamp01((t - 0.24) / 0.56), 3);

      const drawRow = (y, lbl, val, ratio, p, isDanger) => {
        ctx.save();
        ctx.globalAlpha = intro.alpha;
        drawElevatedSurface(ctx, cx, y, cw, 200, {
          theme: th.isLight,
          radius: 24,
          shadowStrength: 1.05,
          accentVariant: isDanger ? 'danger' : 'amber',
          borderWidth: 1.9,
        });
        ctx.font = h.fontSpec('display', 34, 700);
        ctx.fillStyle = ui.text;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(wrapLines(ctx, lbl, cw - 360, 1)[0] || lbl, cx + 44, y + 62);

        ctx.font = h.fontSpec('mono', 38, 700);
        ctx.fillStyle = isDanger ? (th.isLight ? '#DC2626' : '#FF6B6B') : (th.isLight ? '#D97706' : '#FFD166');
        ctx.textAlign = 'right';
        ctx.fillText(val, cx + cw - 44, y + 62);

        const tx = cx + 44;
        const tw = cw - 88;
        ctx.beginPath();
        ctx.roundRect(tx, y + 122, tw, 34, 17);
        ctx.fillStyle = th.isLight ? 'rgba(20,20,20,0.08)' : 'rgba(255,255,255,0.07)';
        ctx.fill();

        const bw = Math.max(42, tw * ratio * p);
        const grad = ctx.createLinearGradient(tx, y + 122, tx + bw, y + 122);
        if (isDanger) {
          grad.addColorStop(0, '#FF6B6B');
          grad.addColorStop(1, '#DC2626');
        } else {
          grad.addColorStop(0, '#FFD166');
          grad.addColorStop(1, '#D97706');
        }
        ctx.beginPath();
        ctx.roundRect(tx, y + 122, bw, 34, 17);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.restore();
      };

      drawRow(305 + intro.y, gainLabel, gainValue, 0.22, p1, false);
      drawRow(555 + intro.y, costLabel, costValue, 0.96, p2, true);
    },
  },

  // 15. pressure_funnel_card — Baskı & Sıkıştırma Katmanları
  {
    id: 'pressure_funnel_card',
    label: 'Pressure Squeeze Stack',
    labelTr: 'Baskı & Sıkıştırma Katmanları',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    meta: {
      pack: 'pack_e',
      useWhen: 'Escalating pressures, steps, or constraints narrowing a target into a corner.',
      requiredProps: ['title', 'steps: [{ label, detail }] (2-3 items)'],
      maxPerVideo: 2,
      minGapScenes: 8,
    },
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const title = fmt(props.title || '', h);
      const steps = (Array.isArray(props.steps) ? props.steps : [])
        .map((s) => ({ label: fmt(s?.label || s?.title || '', h), detail: fmt(s?.detail || '', h) }))
        .filter((s) => s.label)
        .slice(0, 3);
      if (steps.length < 2) return;

      const intro = h.enterBlock(t, 0.04, 0.34, 18);
      if (title) {
        ctx.save();
        ctx.globalAlpha = intro.alpha;
        const tFs = h.fitFontSize(title, 1400, 46, 30, 700, 'display');
        ctx.font = h.fontSpec('display', tFs, 700);
        ctx.fillStyle = ui.text;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(title, 960, 192 + intro.y * 0.4);
        ctx.restore();
      }

      steps.forEach((st, idx) => {
        const sIn = h.enterBlock(t, 0.12 + idx * 0.15, 0.32, 16);
        if (sIn.alpha <= 0.01) return;
        const w = 1360 - idx * 210;
        const x = Math.round(960 - w / 2);
        const y = 286 + idx * 204 + sIn.y;
        const isLast = idx === steps.length - 1;
        ctx.save();
        ctx.globalAlpha = sIn.alpha;
        drawElevatedSurface(ctx, x, y, w, 168, {
          theme: th.isLight,
          radius: 22,
          shadowStrength: 1.05,
          accentVariant: isLast ? 'danger' : idx === 1 ? 'amber' : 'none',
          borderWidth: isLast || idx === 1 ? 2.0 : 1.3,
        });
        ctx.font = h.fontSpec('display', 34, 700);
        ctx.fillStyle = isLast ? (th.isLight ? '#DC2626' : '#FFE4E6') : ui.text;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(wrapLines(ctx, st.label, w - 80, 1)[0] || st.label, 960, st.detail ? y + 64 : y + 84);
        if (st.detail) {
          ctx.font = h.fontSpec('body', 23, 500);
          ctx.fillStyle = ui.muted;
          ctx.fillText(wrapLines(ctx, st.detail, w - 80, 1)[0] || st.detail, 960, y + 118);
        }
        ctx.restore();
      });
    },
  },

  // 16. shadow_actor_hierarchy — Gölge Aktör Hiyerarşisi (Üst -> Aracılar -> Hedef)
  {
    id: 'shadow_actor_hierarchy',
    label: 'Shadow Actor Hierarchy',
    labelTr: 'Gölge Aktör Hiyerarşisi',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    meta: {
      pack: 'pack_e',
      useWhen: 'Top hidden organizer operating through middlemen layers while leaving a visible target exposed at the bottom.',
      requiredProps: ['topActor', 'midActors: [string]', 'bottomTarget'],
      maxPerVideo: 2,
      minGapScenes: 8,
    },
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const topActor = fmt(props.topActor || '', h);
      const midActors = (Array.isArray(props.midActors) ? props.midActors : [])
        .map((m) => fmt(m, h))
        .filter(Boolean)
        .slice(0, 3);
      const bottomTarget = fmt(props.bottomTarget || '', h);
      if (!topActor && !bottomTarget) return;

      // V5.0.1 Duration-Paced 3-Tier Stagger (0% -> 54% of dur) + Live Flowing Signal Pulses
      const tIn = h.enterBlock(t, 0.02, 0.34, 16);
      const mIn = h.enterBlock(t, Math.max(0.38, dur * 0.24), 0.34, 16);
      const bIn = h.enterBlock(t, Math.max(0.72, dur * 0.48), 0.36, 18);

      // Top hidden organizer card
      ctx.save();
      ctx.globalAlpha = tIn.alpha;
      drawElevatedSurface(ctx, 640, 148 + tIn.y, 640, 152, {
        theme: th.isLight,
        radius: 24,
        shadowStrength: 1.0,
        accentVariant: 'amber',
        borderWidth: 1.9,
      });
      ctx.font = h.fontSpec('display', 36, 700);
      ctx.fillStyle = th.isLight ? '#D97706' : '#FFD166';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(wrapLines(ctx, topActor, 580, 1)[0] || topActor, 960, 224 + tIn.y);
      ctx.restore();

      // Middle layer cards
      const mids = midActors.length ? midActors : [];
      if (mids.length > 0) {
        const gap = 36;
        const mw = Math.min(440, Math.floor((1440 - gap * (mids.length - 1)) / mids.length));
        const sx = Math.round((1920 - (mw * mids.length + gap * (mids.length - 1))) / 2);
        mids.forEach((lbl, idx) => {
          const mx = sx + idx * (mw + gap);
          const my = 440 + mIn.y;
          ctx.save();
          ctx.globalAlpha = mIn.alpha;
          ctx.strokeStyle = th.isLight ? 'rgba(20,20,20,0.18)' : 'rgba(255,209,102,0.34)';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(960, 302);
          ctx.lineTo(mx + mw / 2, my - 6);
          ctx.moveTo(mx + mw / 2, my + 132);
          ctx.lineTo(960, 738);
          ctx.stroke();

          // Live traveling pulse dot down hierarchy branches
          const ph = ((t * 0.72 + idx * 0.26) % 1 + 1) % 1;
          const p1x = 960 + (mx + mw / 2 - 960) * ph;
          const p1y = 302 + (my - 6 - 302) * ph;
          ctx.beginPath();
          ctx.arc(p1x, p1y, 5, 0, Math.PI * 2);
          ctx.fillStyle = th.isLight ? '#D97706' : '#FFD166';
          ctx.fill();

          drawElevatedSurface(ctx, mx, my, mw, 130, {
            theme: th.isLight,
            radius: 20,
            shadowStrength: 0.95,
          });
          ctx.font = h.fontSpec('body', 26, 600);
          ctx.fillStyle = ui.text;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(wrapLines(ctx, lbl, mw - 40, 2)[0] || lbl, mx + mw / 2, my + 65);
          ctx.restore();
        });
      }

      // Bottom exposed target card
      ctx.save();
      ctx.globalAlpha = bIn.alpha;
      drawElevatedSurface(ctx, 560, 742 + bIn.y, 800, 168, {
        theme: th.isLight,
        radius: 26,
        shadowStrength: 1.25,
        accentVariant: 'danger',
        borderWidth: 2.2,
      });
      ctx.font = h.fontSpec('display', 40, 700);
      ctx.fillStyle = th.isLight ? '#DC2626' : '#FFE4E6';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(wrapLines(ctx, bottomTarget, 720, 1)[0] || bottomTarget, 960, 826 + bIn.y);
      ctx.restore();
    },
  },

  // 17. warning_rule_callout — Keskin Kural & Kritik Uyarı Kartı
  {
    id: 'warning_rule_callout',
    label: 'Critical Warning Rule',
    labelTr: 'Kritik Kural & Uyarı Kartı',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    meta: {
      pack: 'pack_e',
      useWhen: 'High-stakes warning rule or non-negotiable red-line takeaway.',
      requiredProps: ['ruleCode', 'headline', 'subNote'],
      maxPerVideo: 2,
      minGapScenes: 8,
    },
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const ui = getUiTheme(th);
      const ruleCode = fmt(props.ruleCode || '', h);
      const headline = fmt(props.headline || '', h);
      const subNote = fmt(props.subNote || '', h);
      if (!headline) return;

      const intro = h.enterBlock(t, 0.04, 0.34, 18);
      const cw = 1380;
      const ch = subNote ? 440 : 350;
      const cx = Math.round((1920 - cw) / 2);
      const cy = Math.round((1080 - ch) / 2) + intro.y;

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawElevatedSurface(ctx, cx, cy, cw, ch, {
        theme: th.isLight,
        radius: 28,
        shadowStrength: 1.2,
        accentVariant: 'danger',
        borderWidth: 2.2,
        accentBarColor: '#FF6B6B',
        accentBarWidth: 8,
      });

      drawCircleGlyph(ctx, cx + 82, cy + 88, 30, 'alert', th.isLight);

      if (ruleCode) {
        ctx.font = h.fontSpec('mono', 24, 700);
        ctx.fillStyle = th.isLight ? '#DC2626' : '#FF6B6B';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(ruleCode.toLocaleUpperCase(h.isTr ? 'tr-TR' : 'en-US'), cx + 132, cy + 88);
      }

      const hFs = h.fitFontSize(headline, cw - 160, 54, 32, 700, 'display');
      ctx.font = h.fontSpec('display', hFs, 700);
      ctx.fillStyle = ui.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const hLines = wrapLines(ctx, headline, cw - 160, 2);
      hLines.forEach((ln, li) => ctx.fillText(ln, cx + 76, cy + 150 + li * Math.round(hFs * 1.24)));

      if (subNote) {
        ctx.font = h.fontSpec('body', 28, 500);
        ctx.fillStyle = ui.muted;
        const sLines = wrapLines(ctx, subNote, cw - 160, 2);
        sLines.forEach((ln, li) => ctx.fillText(ln, cx + 76, cy + ch - 116 + li * 38));
      }

      ctx.restore();
    },
  },
];
