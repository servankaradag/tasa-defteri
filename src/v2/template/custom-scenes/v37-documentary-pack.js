/**
 * V3.7 Documentary & Systems Modular Scene Pack (+18 Editorial Scenes)
 * Loaded cleanly via registerCustomScenePack() in registry.js — zero bloat inside graphics-engine.js.
 *
 * Rules:
 * - 100% deterministic (t, dur, seed) — NEVER use Math.random().
 * - Full Dark Slate (#121316) + Newsprint (#F2EFE9) + ProRes 4444 alpha [0,0,0,0] support.
 * - Uses local Newsreader / IBM Plex Sans / IBM Plex Mono + Rough.js + illustrative-fx.
 * - Explicit `genres` metadata for strict Genre Lock (documentary vs story vs both).
 */

function fmt(text, helpers) {
  const clean = helpers.cleanDisplayText(text || '');
  if (!clean) return '';
  return typeof helpers.formatNumbersInText === 'function'
    ? helpers.formatNumbersInText(clean, helpers.isTr ? 'tr' : 'en')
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
  return String(text || '').toLocaleUpperCase(isTr ? 'tr-TR' : 'en-US');
}

function drawCap(ctx, caption, yPos, th, helpers, alpha = 1) {
  // V4.1 Clean Canvas: Infographic bottom captions are OFF by default (showInfographicCaption: false)
  if (helpers?.showInfographicCaption !== true) return;
  const clean = capFirst(fmt(caption, helpers), helpers.isTr);
  if (!clean || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const fs = helpers.fitFontSize(clean, 1460, 42, 24, 600, 'display');
  ctx.font = helpers.fontSpec('display', fs, 600);
  ctx.fillStyle = th.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(clean, 960, yPos);
  ctx.restore();
}

const SYNTHETIC_PILL_RX = /^(?:DİKKAT|UYARI|ALERT|WARNING|CAUTION|KRİTİK|ANALİZ|ÖZET|ACİLİYET|TEHLİKE|BUG REPORT|TEKNİK HATA)$/iu;

function drawBadge(ctx, text, x, y, th, helpers, color = null, alpha = 1) {
  // V4.1/V4.2 Clean Canvas: Artificial top slide pills (y <= 165) & stray DİKKAT/UYARI pills are OFF by default
  const clean = fmt(text, helpers);
  if (!clean || alpha <= 0.01) return;
  if (helpers?.showTopBadges !== true && (y <= 165 || SYNTHETIC_PILL_RX.test(clean.trim()))) return;
  const lbl = up(clean, helpers.isTr);
  const accent = color || th.accent;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = helpers.fontSpec('mono', 19, 600);
  const w = Math.min(540, Math.max(120, ctx.measureText(lbl).width + 42));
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

function wrapLines(ctx, text, maxW, maxLines = 3) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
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
        const rest = words.slice(i).join(' ');
        lines.push(rest);
        return lines.slice(0, maxLines);
      }
    }
  }
  lines.push(cur);
  return lines.slice(0, maxLines);
}

function cardSurface(ctx, x, y, w, h, r, th) {
  ctx.save();
  ctx.shadowColor = th.isLight ? 'rgba(20,21,24,0.14)' : 'rgba(0,0,0,0.44)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 14;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = th.cardFill;
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.strokeStyle = th.cardBorder;
  ctx.lineWidth = 2;
  ctx.stroke();
}

export const V37_DOCUMENTARY_PACK = [
  // ==========================================================================
  // 1. numbered_step_card — Automatic 1, 2, 3 Step Sequence Card
  // ==========================================================================
  {
    id: 'numbered_step_card',
    label: 'Numbered Step (1-2-3)',
    labelTr: 'Numaralı Madde (1-2-3)',
    category: 'documentary',
    genres: ['both'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: 'STEP 01 / 03',
    defaultBadgeTr: 'ADIM 01 / 03',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const stepIdx = Math.max(1, Math.min(9, Number(props.stepIndex) || 1));
      const totalSteps = Math.max(stepIdx, Math.min(9, Number(props.totalSteps) || 3));
      const numStr = String(stepIdx).padStart(2, '0');
      const totalStr = String(totalSteps).padStart(2, '0');
      const kicker = fmt(props.kicker || (isTr ? `ADIM ${numStr} / ${totalStr}` : `STEP ${numStr} / ${totalStr}`), h);
      const title = capFirst(fmt(props.title || props.caption || (isTr ? 'Birinci Kural' : 'First Rule'), h), isTr);
      const subtitle = capFirst(
        fmt(props.subtitle || props.detail || (props.title && props.caption ? props.caption : ''), h),
        isTr
      );
      const prevSteps = Array.isArray(props.prevSteps) ? props.prevSteps.filter(Boolean).slice(-4) : [];

      const intro = h.enterBlock(t, 0.04, 0.36, 22);
      const circleP = h.drawStroke(t, 0.14, 0.52);
      const pop = h.popEmphasis(t, 0.10, 0.42);
      const accent = stepIdx === totalSteps ? th.danger : th.accent;

      // V3.9 Frameless Wide Editorial Step Layout (mobile-first 72-88px display, zero heavy center card box!)
      const barW = 1600;
      const barX = 160;
      const barY = 136;
      ctx.save();
      ctx.globalAlpha = intro.alpha;
      ctx.fillStyle = th.barTrack;
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, 8, 999);
      ctx.fill();
      const fillRatio = h.lerp((stepIdx - 1) / totalSteps, stepIdx / totalSteps, h.clamp01(t / 0.55));
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(barX, barY, Math.max(24, barW * fillRatio), 8, 999);
      ctx.fill();

      // Top single progress kicker
      ctx.font = h.fontSpec('mono', 24, 600);
      ctx.fillStyle = accent;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(up(kicker, isTr), barX, barY - 30);
      ctx.textAlign = 'right';
      ctx.fillStyle = th.muted;
      ctx.fillText(`${numStr} / ${totalStr}`, barX + barW, barY - 30);

      const cardW = 1600;
      const cardH = prevSteps.length > 0 ? 480 : 540;
      const cardX = 160;
      const cardY = 205 + intro.y;

      // Clean thin left accent spine only (frameless!)
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(cardX, cardY + 34, 9, cardH - 68, 5);
      ctx.fill();

      // Left big hand-drawn circle with step number
      const cx = cardX + 205;
      const cy = cardY + cardH / 2;
      if (rc && circleP > 0.01) {
        const ring = rc.generator.circle(cx, cy, 240, {
          stroke: accent,
          strokeWidth: 4.8,
          roughness: 1.5,
          seed: h.boilSeed(h.seed + stepIdx * 19, t, 8),
        });
        h.drawOnDrawable(ctx, rc, ring, circleP, { stroke: accent, strokeWidth: 4.8 });
      }
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(0.84 + 0.16 * pop, 0.84 + 0.16 * pop);
      ctx.font = h.fontSpec('mono', 112, 600);
      ctx.fillStyle = accent;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(numStr, 0, 4);
      ctx.restore();

      // Right giant mobile-first title + subtitle
      const tx = cardX + 410;
      const maxTw = cardW - 430;
      const titleFs = h.fitFontSize(title, maxTw, 84, 58, 700, 'display');
      ctx.font = h.fontSpec('display', titleFs, 700);
      const tLines = wrapLines(ctx, title, maxTw, 3);
      const lineH = Math.round(titleFs * 1.22);
      const textBlockH = tLines.length * lineH + (subtitle ? 68 : 0);
      let curY = cy - textBlockH / 2 + titleFs * 0.5;
      ctx.fillStyle = th.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      for (const ln of tLines) {
        ctx.fillText(ln, tx, curY);
        curY += lineH;
      }

      if (subtitle) {
        const subFs = h.fitFontSize(subtitle, maxTw, 34, 24, 500, 'body');
        ctx.font = h.fontSpec('body', subFs, 500);
        ctx.fillStyle = th.muted;
        const sLines = wrapLines(ctx, subtitle, maxTw, 2);
        curY += 16;
        for (const sl of sLines) {
          ctx.fillText(sl, tx, curY);
          curY += Math.round(subFs * 1.35);
        }
      }

      // Accumulated previous steps below (dimmed with green checkmarks)
      if (prevSteps.length > 0) {
        const rowY = cardY + cardH + 46;
        const pillGap = 18;
        const pillW = Math.min(560, (cardW - pillGap * (prevSteps.length - 1)) / prevSteps.length);
        prevSteps.forEach((ps, pi) => {
          const px = cardX + pi * (pillW + pillGap);
          ctx.save();
          ctx.globalAlpha = intro.alpha * 0.78;
          ctx.beginPath();
          ctx.roundRect(px, rowY, pillW, 68, 14);
          ctx.fillStyle = th.isLight ? 'rgba(20,21,24,0.05)' : 'rgba(242,239,233,0.06)';
          ctx.fill();
          ctx.strokeStyle = th.cardBorder;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          const rawStepText =
            typeof ps === 'string'
              ? ps
              : ps && typeof ps === 'object'
                ? ps.title || ps.label || ps.text || ''
                : String(ps || '');
          const stepNum = ps && typeof ps === 'object' && Number.isFinite(Number(ps.index)) ? Number(ps.index) : pi + 1;
          ctx.font = h.fontSpec('mono', 22, 600);
          ctx.fillStyle = '#2EAD6B';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(`✓ 0${stepNum}`, px + 20, rowY + 35);

          const pTxt = capFirst(fmt(rawStepText, h), isTr);
          const pFs = h.fitFontSize(pTxt, pillW - 114, 24, 18, 500, 'body');
          ctx.font = h.fontSpec('body', pFs, 500);
          ctx.fillStyle = th.muted;
          ctx.fillText(pTxt.slice(0, 44), px + 92, rowY + 35);
          ctx.restore();
        });
      }
      ctx.restore();
    },
  },

  // ==========================================================================
  // 2. progressive_checklist — Animated Sequential Checkmark Card
  // ==========================================================================
  {
    id: 'progressive_checklist',
    label: 'Progressive Checklist',
    labelTr: 'Sıralı Kontrol Listesi',
    category: 'documentary',
    genres: ['both'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: 'CHECKLIST',
    defaultBadgeTr: 'KONTROL LİSTESİ',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const kicker = fmt(props.kicker || (isTr ? 'KORUNMA KURALLARI' : 'CHECKLIST'), h);
      const title = capFirst(fmt(props.title || (isTr ? 'Üç Altın Kural' : 'Three Golden Rules'), h), isTr);
      const items = Array.isArray(props.items) && props.items.length > 0
        ? props.items.slice(0, 5)
        : isTr
          ? ['Gelen linke tıklama, resmi uygulamayı aç', '3D Secure tutarını harfiyen oku', 'Kart limitini işlem öncesi kontrol et']
          : ['Never tap unknown links', 'Read the 3D Secure amount', 'Verify the domain directly'];

      const intro = h.enterBlock(t, 0.04, 0.34, 18);
      const cardW = 1320;
      const rowH = items.length >= 4 ? 92 : 110;
      const cardH = Math.min(720, 210 + items.length * (rowH + 14));
      const cardX = 960 - cardW / 2;
      const cardY = (1080 - cardH) / 2 - 14 + intro.y;

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      cardSurface(ctx, cardX, cardY, cardW, cardH, 24, th);

      ctx.font = h.fontSpec('mono', 19, 600);
      ctx.fillStyle = th.accent;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(up(kicker, isTr), cardX + 76, cardY + 60);

      const tFs = h.fitFontSize(title, cardW - 152, 46, 30, 700, 'display');
      ctx.font = h.fontSpec('display', tFs, 700);
      ctx.fillStyle = th.text;
      ctx.fillText(title, cardX + 76, cardY + 114);

      const startY = cardY + 168;
      const stepDur = Math.max(0.32, (dur * 0.68) / items.length);

      items.forEach((rawItem, idx) => {
        const text = capFirst(fmt(typeof rawItem === 'string' ? rawItem : rawItem?.text || '', h), isTr);
        const ry = startY + idx * (rowH + 14);
        const pf = typeof h.computeProgressiveLineAlpha === 'function'
          ? h.computeProgressiveLineAlpha(idx, items.length, t, dur, h.sceneWords)
          : { alpha: 1, state: 'active', isActive: true };
        const rowIn = h.enterBlock(t, 0.08 + idx * 0.10, 0.28, 12);
        const tickP = pf.state === 'upcoming' ? 0 : h.drawStroke(t, 0.18 + idx * stepDur, 0.34);

        ctx.save();
        ctx.globalAlpha = rowIn.alpha * pf.alpha;
        ctx.beginPath();
        ctx.roundRect(cardX + 72, ry + rowIn.y, cardW - 144, rowH, 16);
        ctx.fillStyle = pf.isActive
          ? th.isLight ? 'rgba(229, 169, 60, 0.14)' : 'rgba(229, 169, 60, 0.14)'
          : tickP > 0.4
            ? th.isLight ? 'rgba(46, 173, 107, 0.08)' : 'rgba(46, 173, 107, 0.10)'
            : th.isLight ? 'rgba(20, 21, 24, 0.035)' : 'rgba(255, 255, 255, 0.03)';
        ctx.fill();
        ctx.strokeStyle = pf.isActive ? th.accent : tickP > 0.4 ? 'rgba(46, 173, 107, 0.45)' : th.cardBorder;
        ctx.lineWidth = pf.isActive ? 2.6 : 1.6;
        ctx.stroke();

        // Checkbox square
        const bx = cardX + 104;
        const by = ry + rowIn.y + rowH / 2 - 20;
        if (rc) {
          rc.rectangle(bx, by, 40, 40, {
            stroke: tickP > 0.4 ? '#2EAD6B' : pf.isActive ? th.accent : th.muted,
            strokeWidth: 2.6,
            roughness: 1.15,
            seed: h.seed + 100 + idx * 7,
          });
        }
        // Animated hand-drawn checkmark
        if (rc && tickP > 0.02) {
          const ck = rc.generator.linearPath(
            [[bx + 8, by + 22], [bx + 17, by + 31], [bx + 35, by + 8]],
            { stroke: '#2EAD6B', strokeWidth: 4.2, roughness: 1.1, seed: h.seed + 200 + idx * 11 }
          );
          h.drawOnDrawable(ctx, rc, ck, tickP, { stroke: '#2EAD6B', strokeWidth: 4.2 });
        }

        const iFs = h.fitFontSize(text, cardW - 310, 38, 28, 600, 'body');
        ctx.font = h.fontSpec('body', iFs, 600);
        ctx.fillStyle = th.text;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, bx + 64, ry + rowIn.y + rowH / 2 + 1);
        ctx.restore();
      });

      ctx.restore();
      if (props.caption) drawCap(ctx, props.caption, 978, th, h, intro.alpha);
    },
  },

  // ==========================================================================
  // 3. split_screen_compare — V4.0 Realistic Browser Checkout vs Dark macOS Operator Terminal
  // ==========================================================================
  {
    id: 'split_screen_compare',
    label: 'Split Screen Compare',
    labelTr: 'İkiye Bölünmüş Karşılaştırma',
    category: 'documentary',
    genres: ['both'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: 'LIVE SPLIT',
    defaultBadgeTr: 'CANLI AKIŞ',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const ui = h.ui;
      const pal = ui.getUiTheme(th);
      const leftTitle = fmt(props.leftTitle || (isTr ? 'GÖRÜNEN EKRAN' : 'VISIBLE SCREEN'), h);
      const rightTitle = fmt(props.rightTitle || (isTr ? 'ARKA PLAN PANELİ' : 'OPERATOR PANEL'), h);
      const leftLines = Array.isArray(props.leftLines) && props.leftLines.length
        ? props.leftLines.slice(0, 4)
        : isTr ? ['15 TL Kargo Onayı', 'Kart Bilgileri Girildi', 'Lütfen Bekleyin...'] : ['Small Fee Prompt', 'Card Info Entered', 'Please Wait...'];
      const rightLines = Array.isArray(props.rightLines) && props.rightLines.length
        ? props.rightLines.slice(0, 4)
        : isTr ? ['> CANLI OTURUM AÇILDI', '> KART + CVV YAKALANDI', '> 38.500 TL ÇEKİM BAŞLATILDI'] : ['> LIVE SESSION OPEN', '> CARD + CVV CAPTURED', '> HIGH CHARGE INITIATED'];
      const flowLabel = fmt(props.flowLabel || (isTr ? 'ANLIK VERİ' : 'LIVE DATA'), h);

      const intro = h.enterBlock(t, 0.04, 0.36, 18);
      const panelW = 680;
      const panelH = 590;
      const py = 186 + intro.y;
      const lx = 960 - panelW - 72;
      const rx = 960 + 72;

      ctx.save();
      ctx.globalAlpha = intro.alpha;

      // Left: Realistic mobile/desktop checkout browser window
      const leftWin = ui.drawBrowserWindow(ctx, lx, py, panelW, panelH, {
        theme: th.isLight,
        mode: 'browser',
        url: isTr ? 'https://kargo-odeme.co/onay' : 'https://parcel-pay.co/verify',
        suspiciousUrl: false,
      });

      ui.drawStatusPill(ctx, leftWin.contentX + 34, leftWin.contentY + 42, up(leftTitle, isTr), {
        theme: th.isLight,
        variant: 'amber',
        fontSize: 16,
      });

      leftLines.forEach((ln, i) => {
        const st = h.enterBlock(t, 0.16 + i * 0.16, 0.30, 12);
        const y = leftWin.contentY + 90 + i * 116 + st.y;
        ctx.save();
        ctx.globalAlpha = st.alpha;
        ui.drawElevatedSurface(ctx, leftWin.contentX + 34, y, panelW - 68, 90, {
          theme: th.isLight,
          radius: 16,
          elevated: false,
          borderColor: pal.borderStrong,
        });
        const txt = capFirst(fmt(ln, h), isTr);
        const fs = h.fitFontSize(txt, panelW - 120, 28, 19, 600, 'body');
        ctx.font = h.fontSpec('body', fs, 600);
        ctx.fillStyle = pal.text;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(txt, leftWin.contentX + 58, y + 46);
        ctx.restore();
      });

      // Right: Realistic dark macOS operator terminal
      const rightWin = ui.drawBrowserWindow(ctx, rx, py, panelW, panelH, {
        mode: 'terminal',
        title: isTr ? 'operatör@panel — canlı-oturum' : 'operator@panel — live-session',
        borderColor: pal.dangerBorder,
      });

      ui.drawStatusPill(ctx, rightWin.contentX + 34, rightWin.contentY + 42, up(rightTitle, isTr), {
        theme: false,
        variant: 'danger',
        fontSize: 16,
        pulseT: t,
      });

      rightLines.forEach((ln, i) => {
        const st = h.enterBlock(t, 0.28 + i * 0.22, 0.30, 12);
        const y = rightWin.contentY + 90 + i * 116 + st.y;
        ctx.save();
        ctx.globalAlpha = st.alpha;
        ui.drawElevatedSurface(ctx, rightWin.contentX + 34, y, panelW - 68, 90, {
          theme: false,
          radius: 14,
          elevated: false,
          surfaceTop: '#211519',
          surfaceBottom: '#191114',
          borderColor: pal.dangerBorder,
          accentBarColor: pal.danger,
          accentBarWidth: 4,
        });
        const txt = fmt(ln, h);
        const fs = h.fitFontSize(txt, panelW - 120, 23, 16, 600, 'mono');
        ctx.font = h.fontSpec('mono', fs, 600);
        ctx.fillStyle = '#F7A8A8';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(txt, rightWin.contentX + 56, y + 46);
        ctx.restore();
      });

      // Center vertical dashed divider + animated data bridge arrow
      ctx.save();
      ctx.setLineDash([10, 10]);
      ctx.strokeStyle = pal.borderStrong;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(960, py - 18);
      ctx.lineTo(960, py + panelH + 24);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      const midY = py + panelH / 2;
      const arrP = h.drawStroke(t, 0.28, 0.50);
      if (rc && arrP > 0.02) {
        const line = rc.generator.line(lx + panelW + 8, midY, rx - 12, midY, {
          stroke: th.danger,
          strokeWidth: 4,
          roughness: 1.1,
          seed: h.seed + 311,
        });
        h.drawOnDrawable(ctx, rc, line, arrP, { stroke: th.danger, strokeWidth: 4 });
      }
      // Flowing packet dot across gap
      const dotPh = (t * 1.15) % 1;
      const dotX = h.lerp(lx + panelW + 10, rx - 14, dotPh);
      ctx.fillStyle = th.danger;
      ctx.beginPath();
      ctx.arc(dotX, midY, 8, 0, Math.PI * 2);
      ctx.fill();
      drawBadge(ctx, flowLabel, 960, midY - 48, th, h, th.danger, intro.alpha);

      ctx.restore();
      drawCap(ctx, props.caption || '', 936, th, h, intro.alpha);
    },
  },

  // ==========================================================================
  // 4. myth_vs_reality — Struck-through Myth vs Stamped Reality
  // ==========================================================================
  {
    id: 'myth_vs_reality',
    label: 'Myth vs Reality',
    labelTr: 'Sanılan vs Gerçek',
    category: 'documentary',
    genres: ['both'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: 'REALITY',
    defaultBadgeTr: 'GERÇEK TABLO',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const mythStamp = isTr ? 'SANILAN' : 'MYTH';
      const realStamp = isTr ? 'GERÇEK' : 'REALITY';
      const mythText = capFirst(fmt(props.mythText || (isTr ? 'Karanlık odada tek başına çalışan kapüşonlu bir hacker' : 'A lone hooded genius hacking from a dark room'), h), isTr);
      const realText = capFirst(fmt(props.realityText || (isTr ? 'Abonelikle satılan hazır panel ve 7/24 teknik destekli endüstri' : 'Subscription software kits sold with 24/7 support desks'), h), isTr);

      const intro = h.enterBlock(t, 0.04, 0.36, 18);
      const strikeP = h.drawStroke(t, 0.38, 0.48);
      const realIn = h.enterBlock(t, 0.34, 0.38, 20);
      const w = 640;
      const hBox = 470;
      const y = 240 + intro.y;
      const lx = 960 - w - 42;
      const rx = 960 + 42;

      ctx.save();
      ctx.globalAlpha = intro.alpha;

      // Left Myth card
      cardSurface(ctx, lx, y, w, hBox, 22, th);
      drawBadge(ctx, mythStamp, lx + 128, y + 66, th, h, th.danger, 0.9);
      ctx.font = h.fontSpec('display', 42, 600);
      const mLines = wrapLines(ctx, mythText, w - 104, 4);
      ctx.fillStyle = th.muted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      mLines.forEach((ln, i) => {
        ctx.fillText(ln, lx + 52, y + 178 + i * 58);
      });

      // Red diagonal strike-through across Myth card
      if (rc && strikeP > 0.02) {
        const s1 = rc.generator.line(lx + 46, y + 140, lx + w - 46, y + hBox - 60, {
          stroke: th.danger,
          strokeWidth: 7,
          roughness: 1.5,
          seed: h.seed + 411,
        });
        const s2 = rc.generator.line(lx + w - 46, y + 140, lx + 46, y + hBox - 60, {
          stroke: th.danger,
          strokeWidth: 7,
          roughness: 1.5,
          seed: h.seed + 419,
        });
        h.drawOnDrawable(ctx, rc, s1, h.clamp01(strikeP * 2), { stroke: th.danger, strokeWidth: 7 });
        h.drawOnDrawable(ctx, rc, s2, h.clamp01(strikeP * 2 - 1), { stroke: th.danger, strokeWidth: 7 });
      }

      // Right Reality card
      ctx.save();
      ctx.globalAlpha = realIn.alpha;
      cardSurface(ctx, rx, y + realIn.y, w, hBox, 22, th);
      ctx.beginPath();
      ctx.roundRect(rx, y + realIn.y, w, hBox, 22);
      ctx.strokeStyle = '#2EAD6B';
      ctx.lineWidth = 3;
      ctx.stroke();

      drawBadge(ctx, realStamp, rx + 128, y + realIn.y + 66, th, h, '#2EAD6B', 1);
      ctx.font = h.fontSpec('display', 42, 700);
      const rLines = wrapLines(ctx, realText, w - 104, 4);
      ctx.fillStyle = th.text;
      rLines.forEach((ln, i) => {
        ctx.fillText(ln, rx + 52, y + realIn.y + 178 + i * 58);
      });
      ctx.restore();

      ctx.restore();
      drawCap(ctx, props.caption || '', 930, th, h, intro.alpha);
    },
  },

  // ==========================================================================
  // 5. funnel_drop — Layered Conversion Funnel (100.000 -> 99.500 -> 500)
  // ==========================================================================
  {
    id: 'funnel_drop',
    label: 'Conversion Funnel Drop',
    labelTr: 'Dönüşüm Hunisi',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: 'CONVERSION',
    defaultBadgeTr: 'DÖNÜŞÜM ÖLÇEĞİ',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const rawStages = Array.isArray(props.stages) && props.stages.length >= 2
        ? props.stages.slice(0, 4).map((s) => ({ ...s }))
        : isTr
          ? [
              { label: 'GÖNDERİLEN SMS', value: '100.000', pct: '%100', highlight: false },
              { label: 'SİLİP GEÇEN', value: '99.500', pct: '%99,5', highlight: false },
              { label: 'LİNKE TIKLAYAN', value: '500', pct: '%0,5', highlight: true },
            ]
          : [
              { label: 'MESSAGES SENT', value: '100,000', pct: '100%', highlight: false },
              { label: 'IGNORED / DELETED', value: '99,500', pct: '99.5%', highlight: false },
              { label: 'CLICKED LINK', value: '500', pct: '0.5%', highlight: true },
            ];
      // V3.8.1 Guard: Bottom trapped stage must NEVER duplicate the middle eliminated stage!
      if (rawStages.length === 3 && String(rawStages[1].value).trim() === String(rawStages[2].value).trim()) {
        const n0 = Number(String(rawStages[0].value || '').replace(/[^\d]/g, ''));
        const n1 = Number(String(rawStages[1].value || '').replace(/[^\d]/g, ''));
        if (Number.isFinite(n0) && Number.isFinite(n1) && n0 > n1) {
          const diff = n0 - n1;
          rawStages[2].value = isTr ? diff.toLocaleString('tr-TR') : diff.toLocaleString('en-US');
        }
      }
      const stages = rawStages;

      const intro = h.enterBlock(t, 0.04, 0.34, 18);
      drawBadge(ctx, props.badgeText || (isTr ? 'ÖLÇEK ANALİZİ' : 'FUNNEL SCALE'), 960, 128, th, h, th.accent, intro.alpha);

      const topW = 1040;
      const minW = 360;
      const stageH = 148;
      const gapY = 26;
      const startY = 196;

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      stages.forEach((st, idx) => {
        const stAnim = h.enterBlock(t, 0.14 + idx * 0.22, 0.36, 18);
        const ratioTop = 1 - idx / stages.length;
        const ratioBot = 1 - (idx + 0.86) / stages.length;
        const wTop = h.lerp(minW, topW, ratioTop);
        const wBot = h.lerp(minW * 0.85, topW, Math.max(0, ratioBot));
        const y0 = startY + idx * (stageH + gapY) + stAnim.y;
        const y1 = y0 + stageH;
        const isHl = Boolean(st.highlight) || idx === stages.length - 1;
        const strokeCol = isHl ? th.danger : th.isLight ? '#1C1E24' : '#E2DFD9';
        const fillCol = isHl
          ? 'rgba(217, 56, 41, 0.22)'
          : th.isLight ? 'rgba(20, 21, 24, 0.07)' : 'rgba(242, 239, 233, 0.08)';

        const poly = [
          [960 - wTop / 2, y0],
          [960 + wTop / 2, y0],
          [960 + wBot / 2, y1],
          [960 - wBot / 2, y1],
        ];

        ctx.save();
        ctx.globalAlpha = stAnim.alpha;
        if (rc) {
          rc.polygon(poly, {
            fill: fillCol,
            fillStyle: 'hachure',
            hachureGap: isHl ? 8 : 13,
            hachureAngle: -42,
            stroke: strokeCol,
            strokeWidth: isHl ? 3.2 : 2.2,
            roughness: 1.25,
            seed: h.seed + 501 + idx * 17,
          });
        }

        const valStr = fmt(st.value || '', h);
        const lblStr = up(fmt(st.label || '', h), isTr);
        const pctStr = fmt(st.pct || '', h);

        ctx.font = h.fontSpec('mono', 20, 600);
        ctx.fillStyle = isHl ? th.danger : th.muted;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lblStr, 960, y0 + 44);

        ctx.font = h.fontSpec('mono', isHl ? 52 : 44, 600);
        ctx.fillStyle = isHl ? th.danger : th.text;
        ctx.fillText(valStr, 960, y0 + 98);

        if (pctStr) {
          const pillX = 960 + wTop / 2 + 78;
          ctx.font = h.fontSpec('mono', 24, 600);
          ctx.fillStyle = isHl ? th.danger : th.accent;
          ctx.textAlign = 'left';
          ctx.fillText(pctStr, pillX - 36, y0 + stageH / 2);
        }

        if (isHl && rc) {
          const ringP = h.drawStroke(t, 0.65, 0.45);
          if (ringP > 0.02) {
            const el = rc.generator.ellipse(960, y0 + 96, 250, 82, {
              stroke: th.danger,
              strokeWidth: 3.4,
              roughness: 1.6,
              seed: h.boilSeed(h.seed + 599, t, 8),
            });
            h.drawOnDrawable(ctx, rc, el, ringP, { stroke: th.danger, strokeWidth: 3.4 });
          }
        }
        ctx.restore();
      });

      // Flowing dots through funnel centerline
      for (let d = 0; d < 4; d++) {
        const ph = (t * 0.7 + d * 0.25) % 1;
        const dy = h.lerp(startY + stageH - 12, startY + (stages.length - 1) * (stageH + gapY) + 12, ph);
        ctx.fillStyle = th.accent;
        ctx.globalAlpha = intro.alpha * 0.7;
        ctx.beginPath();
        ctx.arc(960, dy, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      drawCap(ctx, props.caption || '', 954, th, h, intro.alpha);
    },
  },

  // ==========================================================================
  // 6. threshold_scale — Psychological Bait Threshold (15 TL vs 15.000 TL)
  // ==========================================================================
  {
    id: 'threshold_scale',
    label: 'Psychological Threshold',
    labelTr: 'Psikolojik Eşik Ölçeği',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: 'PSYCHOLOGY',
    defaultBadgeTr: 'PSİKOLOJİK EŞİK',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const smallVal = fmt(props.smallValue || (isTr ? '15 TL' : '$2'), h);
      const largeVal = fmt(props.largeValue || (isTr ? '15.000 TL' : '$2,000'), h);
      const smallLbl = up(fmt(props.smallLabel || (isTr ? 'KÜÇÜK YEM' : 'TINY BAIT'), h), isTr);
      const largeLbl = up(fmt(props.largeLabel || (isTr ? 'ALARM TETİKLER' : 'TRIGGERS ALARM'), h), isTr);
      const threshLbl = up(fmt(props.thresholdLabel || (isTr ? 'ŞÜPHE EŞİĞİ' : 'SUSPICION THRESHOLD'), h), isTr);

      const intro = h.enterBlock(t, 0.04, 0.34, 16);
      const growP = h.clamp01((t - 0.16) / 0.65);
      const baseLineY = 760;
      const threshY = 540;

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, props.badgeText || (isTr ? 'PSİKOLOJİ' : 'PSYCHOLOGY'), 960, 126, th, h, th.accent, 1);

      // Baseline
      ctx.strokeStyle = th.axisLine;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(320, baseLineY);
      ctx.lineTo(1600, baseLineY);
      ctx.stroke();

      // Horizontal suspicion threshold dashed line
      ctx.save();
      ctx.setLineDash([12, 10]);
      ctx.strokeStyle = th.danger;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(320, threshY);
      ctx.lineTo(1600, threshY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.font = h.fontSpec('mono', 19, 600);
      ctx.fillStyle = th.danger;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      ctx.fillText(`▲ ${threshLbl}`, 1590, threshY - 10);

      // Small bar (stays safely below suspicion threshold!)
      const smH = 68 * growP;
      const smX = 560;
      if (rc && smH > 4) {
        rc.rectangle(smX - 95, baseLineY - smH, 190, smH, {
          fill: 'rgba(229, 169, 60, 0.34)',
          fillStyle: 'hachure',
          hachureGap: 8,
          stroke: th.accent,
          strokeWidth: 3,
          roughness: 1.2,
          seed: h.seed + 601,
        });
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.font = h.fontSpec('mono', 46, 600);
      ctx.fillStyle = th.accent;
      ctx.fillText(smallVal, smX, baseLineY - smH - 22);
      ctx.font = h.fontSpec('mono', 20, 600);
      ctx.fillStyle = th.muted;
      ctx.textBaseline = 'top';
      ctx.fillText(smallLbl, smX, baseLineY + 22);

      // Tall alarm bar (pierces threshold)
      const lgH = 490 * growP;
      const lgX = 1280;
      if (rc && lgH > 4) {
        rc.rectangle(lgX - 115, baseLineY - lgH, 230, lgH, {
          fill: 'rgba(217, 56, 41, 0.28)',
          fillStyle: 'cross-hatch',
          hachureGap: 10,
          stroke: th.danger,
          strokeWidth: 3.4,
          roughness: 1.25,
          seed: h.seed + 617,
        });
      }
      ctx.textBaseline = 'bottom';
      ctx.font = h.fontSpec('mono', 50, 600);
      ctx.fillStyle = th.danger;
      ctx.fillText(largeVal, lgX, baseLineY - lgH - 22);
      ctx.font = h.fontSpec('mono', 20, 600);
      ctx.fillStyle = th.danger;
      ctx.textBaseline = 'top';
      ctx.fillText(largeLbl, lgX, baseLineY + 22);

      ctx.restore();
      drawCap(ctx, props.caption || '', 938, th, h, intro.alpha);
    },
  },

  // ==========================================================================
  // 7. saas_pricing_card — V4.0 Realistic Elevated SaaS Pricing Card
  // ==========================================================================
  {
    id: 'saas_pricing_card',
    label: 'SaaS Subscription Card',
    labelTr: 'Abonelik / Paket Kartı',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '24/7 SUPPORT',
    defaultBadgeTr: '7/24 DESTEK',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const ui = h.ui;
      const pal = ui.getUiTheme(th);
      const rawPlanName = fmt(props.planName || (isTr ? 'OLTALAMA KİTİ · SAAS' : 'PHISHING-AS-A-SERVICE'), h);
      const planName = /phishing/i.test(rawPlanName) ? rawPlanName.toUpperCase() : up(rawPlanName, isTr);
      const combinedPrice = props.price ? `${props.price}${props.period ? ` ${props.period}` : ''}` : '';
      const priceTag = fmt(props.priceTag || combinedPrice || (isTr ? 'ABONELİK PAKETİ' : '$200 / MO'), h);
      const badgeText = fmt(props.badgeText || (isTr ? '7/24 TEKNİK DESTEK' : '24/7 LIVE SUPPORT'), h);
      const features = Array.isArray(props.features) && props.features.length
        ? props.features.slice(0, 4)
        : isTr
          ? ['Hazır operatör kontrol paneli', 'Kopya banka & kargo şablonları', 'Anlık 3D Secure yönlendirme']
          : ['Turnkey operator dashboard', 'Cloned bank & parcel templates', 'Live 3D Secure relay'];

      const intro = h.enterBlock(t, 0.04, 0.36, 22);
      const w = 900;
      const hCard = 650;
      const x = 960 - w / 2;
      const y = 160 + intro.y;

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      ui.drawElevatedSurface(ctx, x, y, w, hCard, {
        theme: th.isLight,
        radius: 28,
        shadowStrength: 1.25,
        borderColor: pal.amberBorder,
        borderWidth: 1.6,
        accentBarColor: pal.amber,
        accentBarWidth: 6,
      });

      // Top row: Plan title left + 7/24 support pill right
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = h.fontSpec('mono', 22, 600);
      ctx.fillStyle = pal.amber;
      ctx.fillText(planName, x + 64, y + 72);

      if (h.showTopBadges === true || /\d/.test(badgeText)) {
        ui.drawStatusPill(ctx, x + w - 58, y + 72, up(badgeText, isTr), {
          theme: th.isLight,
          variant: 'danger',
          align: 'right',
          fontSize: 17,
          pulseT: t,
        });
      }

      const pFs = h.fitFontSize(priceTag, w - 140, 66, 36, 700, 'display');
      ctx.font = h.fontSpec('display', pFs, 700);
      ctx.fillStyle = pal.text;
      ctx.fillText(priceTag, x + 64, y + 154);

      ctx.fillStyle = pal.border;
      ctx.fillRect(x + 64, y + 216, w - 128, 1.5);

      // Feature checklist with muted sage check circles
      features.forEach((feat, i) => {
        const st = h.enterBlock(t, 0.20 + i * 0.16, 0.32, 14);
        const fy = y + 280 + i * 80 + st.y;
        ctx.save();
        ctx.globalAlpha = st.alpha;
        ctx.beginPath();
        ctx.arc(x + 80, fy, 15, 0, Math.PI * 2);
        ctx.fillStyle = pal.sageSoft;
        ctx.fill();
        ctx.font = h.fontSpec('mono', 18, 600);
        ctx.fillStyle = pal.sage;
        ctx.textAlign = 'center';
        ctx.fillText('✓', x + 80, fy + 1);

        const fTxt = capFirst(fmt(feat, h), isTr);
        const fFs = h.fitFontSize(fTxt, w - 190, 30, 22, 500, 'body');
        ctx.font = h.fontSpec('body', fFs, 500);
        ctx.fillStyle = pal.text;
        ctx.textAlign = 'left';
        ctx.fillText(fTxt, x + 114, fy);
        ctx.restore();
      });

      // Elevated modern CTA button at bottom
      ctx.beginPath();
      ctx.roundRect(x + 64, y + hCard - 104, w - 128, 64, 16);
      ctx.fillStyle = th.isLight ? '#14171A' : pal.amber;
      ctx.fill();
      ctx.font = h.fontSpec('mono', 21, 600);
      ctx.fillStyle = th.isLight ? '#F4EFE6' : '#0E1115';
      ctx.textAlign = 'center';
      ctx.fillText(isTr ? 'PANELİ KİRALA · ANINDA AKTİF' : 'RENT DASHBOARD · INSTANT ACCESS', 960, y + hCard - 71);

      ctx.restore();
      drawCap(ctx, props.caption || '', 938, th, h, intro.alpha);
    },
  },

  // ==========================================================================
  // 8. countdown_respawn — Shut Down -> 03:00 Timer -> New Domain Active
  // ==========================================================================
  {
    id: 'countdown_respawn',
    label: 'Shutdown & Rapid Respawn',
    labelTr: 'Kapanma & Hızlı Yenilenme',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '03:00',
    defaultBadgeTr: '03:00',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const oldLbl = up(fmt(props.oldLabel || (isTr ? 'KAPATILDI' : 'TAKEN DOWN'), h), isTr);
      const timerTxt = fmt(props.timerText || '03:00', h);
      const newLbl = up(fmt(props.newLabel || (isTr ? 'YENİ ALAN ADI AKTİF' : 'NEW DOMAIN LIVE'), h), isTr);

      const intro = h.enterBlock(t, 0.04, 0.34, 16);
      const arrowP = h.drawStroke(t, 0.34, 0.48);
      const newIn = h.enterBlock(t, 0.52, 0.36, 18);
      const cy = 480;

      ctx.save();
      ctx.globalAlpha = intro.alpha;

      // Left node: Shut down
      const lx = 370;
      cardSurface(ctx, lx - 170, cy - 110, 340, 220, 20, th);
      ctx.font = h.fontSpec('mono', 20, 500);
      ctx.fillStyle = th.muted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('kargo-01.xyz', lx, cy - 36);
      ctx.save();
      ctx.translate(lx, cy + 28);
      ctx.rotate(-0.08);
      ctx.strokeStyle = th.danger;
      ctx.lineWidth = 3.5;
      ctx.strokeRect(-118, -26, 236, 52);
      ctx.font = h.fontSpec('mono', 24, 600);
      ctx.fillStyle = th.danger;
      ctx.fillText(oldLbl, 0, 1);
      ctx.restore();

      // Center stopwatch
      const mx = 960;
      if (rc) {
        rc.circle(mx, cy, 220, {
          stroke: th.accent,
          strokeWidth: 3.4,
          roughness: 1.25,
          seed: h.seed + 801,
        });
      }
      const sweep = -Math.PI / 2 + h.clamp01(t / Math.max(1.5, dur * 0.7)) * Math.PI * 2;
      ctx.strokeStyle = th.accent;
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(mx, cy, 94, -Math.PI / 2, sweep);
      ctx.stroke();
      ctx.font = h.fontSpec('mono', 44, 600);
      ctx.fillStyle = th.text;
      ctx.fillText(timerTxt, mx, cy + 2);

      // Connecting arrows
      if (rc && arrowP > 0.02) {
        const a1 = rc.generator.line(lx + 184, cy, mx - 124, cy, { stroke: th.muted, strokeWidth: 3, roughness: 1.1, seed: h.seed + 811 });
        const a2 = rc.generator.line(mx + 124, cy, 1550 - 184, cy, { stroke: '#2EAD6B', strokeWidth: 3.5, roughness: 1.1, seed: h.seed + 819 });
        h.drawOnDrawable(ctx, rc, a1, h.clamp01(arrowP * 2), { stroke: th.muted, strokeWidth: 3 });
        h.drawOnDrawable(ctx, rc, a2, h.clamp01(arrowP * 2 - 0.6), { stroke: '#2EAD6B', strokeWidth: 3.5 });
      }

      // Right node: New active domain
      const rx = 1550;
      ctx.save();
      ctx.globalAlpha = newIn.alpha;
      fx.drawMicroLife(ctx, rc, 'ripple', { cx: rx, cy, radius: 130, color: '#2EAD6B' }, t, h.seed + 829);
      cardSurface(ctx, rx - 180, cy - 110 + newIn.y, 360, 220, 20, th);
      ctx.beginPath();
      ctx.roundRect(rx - 180, cy - 110 + newIn.y, 360, 220, 20);
      ctx.strokeStyle = '#2EAD6B';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.font = h.fontSpec('mono', 20, 600);
      ctx.fillStyle = th.text;
      ctx.fillText('kargo-02.xyz', rx, cy - 34 + newIn.y);
      drawBadge(ctx, newLbl, rx, cy + 34 + newIn.y, th, h, '#2EAD6B', 1);
      ctx.restore();

      ctx.restore();
      drawCap(ctx, props.caption || '', 930, th, h, intro.alpha);
    },
  },

  // ==========================================================================
  // 9. escalation_curve — Exponential Escalation (15 TL -> 38.500 TL -> 100.000 TL)
  // ==========================================================================
  {
    id: 'escalation_curve',
    label: 'Escalation Curve',
    labelTr: 'Tırmanış Eğrisi',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: 'ESCALATION',
    defaultBadgeTr: 'KATLANAN KAYIP',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const pts = Array.isArray(props.points) && props.points.length >= 2
        ? props.points.slice(0, 4)
        : isTr
          ? [
              { label: '00:00 · YEM', value: '15 TL' },
              { label: '02:00 · İLK ÇEKİM', value: '38.500 TL' },
              { label: '05:00 · LİMİT SONU', value: '100.000 TL' },
            ]
          : [
              { label: '00:00 · BAIT', value: '$2' },
              { label: '02:00 · FIRST HIT', value: '$3,850' },
              { label: '05:00 · MAXED OUT', value: '$10,000' },
            ];

      const intro = h.enterBlock(t, 0.04, 0.34, 16);
      const curveP = h.drawStroke(t, 0.18, 0.72);
      const x0 = 320;
      const x1 = 1580;
      const yBot = 760;
      const yTop = 250;

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, props.badgeText || (isTr ? 'KATLANAN KAYIP' : 'ESCALATION'), 960, 126, th, h, th.danger, 1);

      // Axes
      ctx.strokeStyle = th.axisLine;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(x0, yTop - 20);
      ctx.lineTo(x0, yBot);
      ctx.lineTo(x1 + 20, yBot);
      ctx.stroke();

      // Exponential curve control coordinates
      const coords = pts.map((pt, i) => {
        const frac = pts.length === 1 ? 1 : i / (pts.length - 1);
        const px = h.lerp(x0 + 80, x1 - 70, frac);
        const py = h.lerp(yBot - 44, yTop + 36, Math.pow(frac, 2.05));
        return { ...pt, x: px, y: py };
      });

      if (rc && curveP > 0.02) {
        const pathPts = [];
        for (let s = 0; s <= 18; s++) {
          const u = s / 18;
          pathPts.push([h.lerp(x0 + 80, x1 - 70, u), h.lerp(yBot - 44, yTop + 36, Math.pow(u, 2.05))]);
        }
        const curve = rc.generator.curve(pathPts, {
          stroke: th.danger,
          strokeWidth: 5.2,
          roughness: 1.2,
          seed: h.seed + 901,
        });
        h.drawOnDrawable(ctx, rc, curve, curveP, { stroke: th.danger, strokeWidth: 5.2 });
      }

      coords.forEach((pt, idx) => {
        const appearAt = 0.20 + (idx / Math.max(1, coords.length - 1)) * 0.55;
        const pAlpha = h.clamp01((t - appearAt) / 0.25);
        if (pAlpha <= 0.01) return;
        const isLast = idx === coords.length - 1;
        ctx.save();
        ctx.globalAlpha = pAlpha;
        ctx.fillStyle = isLast ? th.danger : th.accent;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, isLast ? 13 : 9, 0, Math.PI * 2);
        ctx.fill();

        const valStr = fmt(pt.value, h);
        const lblStr = up(fmt(pt.label, h), isTr);
        ctx.font = h.fontSpec('mono', isLast ? 42 : 30, 600);
        ctx.fillStyle = isLast ? th.danger : th.text;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(valStr, pt.x, pt.y - 24);

        ctx.font = h.fontSpec('mono', 18, 500);
        ctx.fillStyle = th.muted;
        ctx.textBaseline = 'top';
        ctx.fillText(lblStr, pt.x, yBot + 20);

        if (isLast && rc) {
          const ring = rc.generator.ellipse(pt.x, pt.y - 44, 290, 74, {
            stroke: th.danger,
            strokeWidth: 3.2,
            roughness: 1.5,
            seed: h.boilSeed(h.seed + 955, t, 8),
          });
          h.drawOnDrawable(ctx, rc, ring, h.clamp01((t - 0.85) / 0.4), { stroke: th.danger, strokeWidth: 3.2 });
        }
        ctx.restore();
      });

      ctx.restore();
      drawCap(ctx, props.caption || '', 942, th, h, intro.alpha);
    },
  },

  // ==========================================================================
  // 10. sms_thread_spoof — V4.0 Realistic iOS Messages Thread + Spoofed Injection
  // ==========================================================================
  {
    id: 'sms_thread_spoof',
    label: 'SMS Thread Spoofing',
    labelTr: 'SMS Zincirine Sızma (Spoofing)',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: 'SMS SPOOFING',
    defaultBadgeTr: 'SMS SPOOFING',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const ui = h.ui;
      const pal = ui.getUiTheme(th);
      const sender = fmt(props.senderName || (isTr ? 'KARGO BİLGİ' : 'DELIVERY ALERT'), h);
      const legit1 = fmt(props.legitMsg1 || (isTr ? 'Gönderiniz dağıtıma çıktı.' : 'Your parcel is out for delivery.'), h);
      const legit2 = fmt(props.legitMsg2 || (isTr ? 'Teslimat başarıyla tamamlandı.' : 'Package delivered at front door.'), h);
      const spoofMsg = fmt(props.spoofMsg || (isTr ? 'Eksik adres nedeniyle teslimat durduruldu. 15 TL işlem ücretini ödeyin.' : 'Address error: delivery paused. Pay $2 fee to release.'), h);

      const intro = h.enterBlock(t, 0.04, 0.34, 20);
      const spoofIn = h.enterBlock(t, 0.38, 0.38, 26);
      const normT = h.clamp01(t / Math.max(1.2, dur));
      const focusP = h.clamp01((normT - 0.36) / 0.28);

      const pw = 510;
      const ph = 840;
      const px = 225;
      const py = 120 + intro.y * 0.5;

      ctx.save();
      ctx.globalAlpha = intro.alpha;

      const screen = ui.drawPhoneShell(ctx, px, py, pw, ph, { time: '21:41', batteryPct: 0.64 });

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(screen.screenX, screen.screenY, screen.screenW, screen.screenH, screen.screenRadius);
      ctx.clip();

      // Messages header
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.fillRect(screen.screenX, screen.contentTop - 8, screen.screenW, 78);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(screen.screenX, screen.contentTop + 69, screen.screenW, 1);

      const avCx = screen.screenX + screen.screenW / 2;
      ctx.beginPath();
      ctx.arc(avCx, screen.contentTop + 16, 18, 0, Math.PI * 2);
      ctx.fillStyle = '#2B3544';
      ctx.fill();
      ctx.font = h.fontSpec('mono', 14, 600);
      ctx.fillStyle = '#F3F4F6';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(up(sender, isTr).slice(0, 2), avCx, screen.contentTop + 17);
      ctx.font = h.fontSpec('body', 16, 600);
      ctx.fillText(up(sender, isTr), avCx, screen.contentTop + 48);

      const bx = screen.screenX + 20;
      const bw = screen.screenW - 56;
      let curY = screen.contentTop + 94;

      // Legit past bubbles dim softly as spoofed SMS drops into the same thread
      ctx.save();
      ctx.globalAlpha = h.lerp(1.0, 0.44, focusP);
      const b1 = ui.drawSMSBubble(ctx, bx, curY, Math.round(bw * 0.86), legit1, { theme: false, fontSize: 17, time: '12 Eki' });
      curY += b1.height + 14;
      const b2 = ui.drawSMSBubble(ctx, bx, curY, Math.round(bw * 0.86), legit2, { theme: false, fontSize: 17, time: '04 Kas' });
      curY += b2.height + 24;
      ctx.restore();

      // Divider "BUGÜN"
      ctx.font = h.fontSpec('mono', 13, 500);
      ctx.fillStyle = '#7E8794';
      ctx.textAlign = 'center';
      ctx.fillText(isTr ? 'BUGÜN · AYNI ZİNCİR' : 'TODAY · SAME THREAD', avCx, curY);
      curY += 20;

      // Infiltrating spoofed bubble
      if (spoofIn.alpha > 0.02) {
        ctx.save();
        ctx.globalAlpha = spoofIn.alpha;
        ui.drawSMSBubble(ctx, bx, curY + spoofIn.y * 0.6, bw, spoofMsg, {
          theme: false,
          suspicious: true,
          senderTag: isTr ? 'SAHTE BAŞLIKLA SIZDI' : 'SPOOFED INJECTION',
          fontSize: 18,
          link: isTr ? 'kargo-onay.xyz' : 'parcel-fix.xyz',
          time: 'şimdi',
        });
        ctx.restore();
      }

      ctx.restore(); // end screen clip

      // Right-side frameless editorial explanation
      const rx = 860;
      const maxRw = 880;
      const rightIn = h.enterBlock(t, 0.16, 0.38, 20);
      ctx.save();
      ctx.globalAlpha = rightIn.alpha;
      ctx.fillStyle = pal.danger;
      ctx.beginPath();
      ctx.roundRect(rx - 32, 300 + rightIn.y, 7, 390, 4);
      ctx.fill();

      if (h.showTopBadges === true) {
        ui.drawStatusPill(ctx, rx, 330 + rightIn.y, props.badgeText || (isTr ? 'SMS BAŞLIK TAKLİDİ' : 'SMS SENDER SPOOFING'), {
          theme: th.isLight,
          variant: 'danger',
          fontSize: 18,
          pulseT: t,
        });
      }

      const headline = capFirst(
        fmt(props.caption || (isTr ? 'Sahte mesaj gerçek geçmişin altına düşer.' : 'The spoofed SMS lands inside the real thread.'), h),
        isTr
      );
      const hFs = h.fitFontSize(headline, maxRw, 74, 54, 700, 'display');
      ctx.font = h.fontSpec('display', hFs, 700);
      ctx.fillStyle = pal.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const hLines = wrapLines(ctx, headline, maxRw, 3);
      hLines.forEach((ln, li) => ctx.fillText(ln, rx, 428 + li * Math.round(hFs * 1.22) + rightIn.y));

      ctx.font = h.fontSpec('body', 32, 400);
      ctx.fillStyle = pal.muted;
      ctx.fillText(
        isTr ? 'Telefon iki mesajı aynı göndericiden sanır.' : 'Your phone merges the attacker into trusted history.',
        rx,
        466 + hLines.length * Math.round(hFs * 1.22) + rightIn.y
      );
      ctx.restore();

      ctx.restore();
    },
  },

  // ==========================================================================
  // 11. fake_loading_spinner — Polite Spinner Above + Secret Data Packets Below
  // ==========================================================================
  {
    id: 'fake_loading_spinner',
    label: 'Fake Loading & Background Stream',
    labelTr: 'Sahte Yükleme & Arka Plan Akışı',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: 'IN BACKGROUND',
    defaultBadgeTr: 'ARKA PLANDA',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const ui = h.ui;
      const pal = ui.getUiTheme(th);
      const topText = fmt(props.topText || (isTr ? 'Lütfen bekleyin...' : 'Please wait...'), h);
      const subText = fmt(props.subText || (isTr ? 'Güvenli ödeme sayfasına yönlendiriliyorsunuz' : 'Redirecting to secure verification'), h);
      const behindLbl = up(fmt(props.behindLabel || (isTr ? 'ARKA PLANDA GERÇEKTE OLAN' : 'HAPPENING IN THE BACKGROUND'), h), isTr);

      const intro = h.enterBlock(t, 0.04, 0.34, 18);
      const cardW = 1260;
      const cardX = 960 - cardW / 2;

      ctx.save();
      ctx.globalAlpha = intro.alpha;

      // Top: Realistic browser checkout spinner window
      const topWin = ui.drawBrowserWindow(ctx, cardX, 128 + intro.y, cardW, 330, {
        theme: th.isLight,
        mode: 'browser',
        url: isTr ? 'https://kargo-odeme-onay.xyz/3d-bekle' : 'https://parcel-pay.xyz/verifying',
        suspiciousUrl: true,
      });

      const spCx = 960;
      const spCy = topWin.contentY + 94;
      ctx.strokeStyle = pal.subtle;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(spCx, spCy, 38, 0, Math.PI * 2);
      ctx.stroke();

      const rot = t * 4.4;
      ctx.strokeStyle = pal.iosBlue;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(spCx, spCy, 38, rot, rot + Math.PI * 1.25);
      ctx.stroke();

      ctx.font = h.fontSpec('display', 42, 700);
      ctx.fillStyle = pal.text;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(topText, 960, topWin.contentY + 186);

      ctx.font = h.fontSpec('body', 24, 400);
      ctx.fillStyle = pal.muted;
      ctx.fillText(subText, 960, topWin.contentY + 234);

      // Divider pill
      const divY = 510;
      ctx.save();
      ctx.setLineDash([10, 10]);
      ctx.strokeStyle = pal.dangerBorder;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cardX, divY);
      ctx.lineTo(cardX + cardW, divY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
      ui.drawStatusPill(ctx, 960, divY, behindLbl, {
        theme: th.isLight,
        variant: 'danger',
        align: 'center',
        fontSize: 17,
        pulseT: t,
      });

      // Bottom: Dark macOS background network relay terminal
      const botWin = ui.drawBrowserWindow(ctx, cardX, 558, cardW, 290, {
        mode: 'terminal',
        title: isTr ? 'arka-plan-akisi — websocket-relay' : 'background-stream — websocket-relay',
        borderColor: pal.dangerBorder,
      });

      const midY = botWin.contentY + botWin.contentH / 2;
      ui.drawStatusPill(ctx, cardX + 54, midY, isTr ? 'TARAYICI' : 'BROWSER', { theme: false, variant: 'amber', fontSize: 17 });
      ui.drawStatusPill(ctx, cardX + cardW - 54, midY, isTr ? 'OPERATÖR' : 'OPERATOR', { theme: false, variant: 'danger', align: 'right', fontSize: 17, pulseT: t });

      // Flowing live packets
      const pktLabels = isTr ? ['KART NO', 'SKT / CVV', '3D KODU'] : ['CARD #', 'EXP / CVV', 'OTP CODE'];
      for (let i = 0; i < pktLabels.length; i++) {
        const ph = (t * 0.45 + i / pktLabels.length) % 1;
        const px = h.lerp(cardX + 260, cardX + cardW - 260, ph);
        const py = midY + Math.sin(ph * Math.PI * 2) * 16;
        ctx.save();
        ctx.globalAlpha = Math.sin(ph * Math.PI) * intro.alpha;
        ctx.beginPath();
        ctx.roundRect(px - 68, py - 24, 136, 48, 12);
        ctx.fillStyle = pal.dangerSoft;
        ctx.fill();
        ctx.strokeStyle = pal.dangerBorder;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.font = h.fontSpec('mono', 17, 600);
        ctx.fillStyle = '#F8B4B4';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pktLabels[i], px, py + 1);
        ctx.restore();
      }

      ctx.restore();
      drawCap(ctx, props.caption || '', 938, th, h, intro.alpha);
    },
  },

  // ==========================================================================
  // 12. card_cvv_anatomy — V4.0 Realistic Metallic Bank Card Front & Back Anatomy
  // ==========================================================================
  {
    id: 'card_cvv_anatomy',
    label: 'Card & CVV Anatomy',
    labelTr: 'Banka Kartı & CVV Anatomisi',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: 'CARD DATA',
    defaultBadgeTr: 'KART VERİLERİ',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const ui = h.ui;
      const pal = ui.getUiTheme(th);
      const cardNo = h.cleanDisplayText(props.cardNumber || '4532  8810  2941  7730');
      const exp = h.cleanDisplayText(props.expiry || '09/28');
      const cvv = h.cleanDisplayText(props.cvv || '742');

      const intro = h.enterBlock(t, 0.04, 0.36, 18);
      const cw = 640;
      const ch = 400;
      const fxX = 290;
      const fy = 250 + intro.y;
      const bxX = 990;
      const by = 286 + intro.y;

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      if (h.showTopBadges === true) {
        ui.drawStatusPill(ctx, 960, 130, props.badgeText || (isTr ? 'ELE GEÇİRİLEN KART ALANLARI' : 'CAPTURED CARD FIELDS'), {
          theme: th.isLight,
          variant: 'danger',
          align: 'center',
          fontSize: 18,
          pulseT: t,
        });
      }

      // Front of metallic dark debit/credit card
      ui.drawElevatedSurface(ctx, fxX, fy, cw, ch, {
        theme: false,
        radius: 26,
        shadowStrength: 1.3,
        surfaceTop: '#242B35',
        surfaceBottom: '#13171E',
        borderColor: 'rgba(255,255,255,0.16)',
      });
      // Gold metallic EMV chip
      const chipGrad = ctx.createLinearGradient(fxX + 48, fy + 58, fxX + 124, fy + 114);
      chipGrad.addColorStop(0, '#E8C06A');
      chipGrad.addColorStop(1, '#B3842D');
      ctx.fillStyle = chipGrad;
      ctx.beginPath();
      ctx.roundRect(fxX + 48, fy + 58, 76, 56, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(fxX + 68, fy + 58, 36, 56);

      ctx.font = h.fontSpec('mono', 16, 600);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText('BANK CARD', fxX + cw - 44, fy + 76);

      // 16-digit card number
      ctx.font = h.fontSpec('mono', 34, 600);
      ctx.fillStyle = '#F3F4F6';
      ctx.textAlign = 'left';
      ctx.fillText(cardNo, fxX + 48, fy + 212);

      // Expiry
      ctx.font = h.fontSpec('mono', 15, 500);
      ctx.fillStyle = '#8E97A4';
      ctx.fillText(isTr ? 'SON KULLANMA (SKT)' : 'EXPIRY DATE', fxX + 48, fy + 296);
      ctx.font = h.fontSpec('mono', 30, 600);
      ctx.fillStyle = '#F3F4F6';
      ctx.fillText(exp, fxX + 48, fy + 334);

      // Back of metallic card
      ui.drawElevatedSurface(ctx, bxX, by, cw, ch, {
        theme: false,
        radius: 26,
        shadowStrength: 1.3,
        surfaceTop: '#212730',
        surfaceBottom: '#11151B',
        borderColor: 'rgba(255,255,255,0.14)',
      });
      ctx.fillStyle = '#080A0E';
      ctx.fillRect(bxX + 1, by + 48, cw - 2, 74);
      ctx.fillStyle = '#333A46';
      ctx.fillRect(bxX + 42, by + 174, cw - 204, 60);
      ctx.fillStyle = '#F4F4F6';
      ctx.beginPath();
      ctx.roundRect(bxX + cw - 150, by + 174, 108, 60, 8);
      ctx.fill();
      ctx.font = h.fontSpec('mono', 15, 600);
      ctx.fillStyle = '#8E97A4';
      ctx.textAlign = 'left';
      ctx.fillText('CVV / CVC', bxX + cw - 150, by + 154);
      ctx.font = h.fontSpec('mono', 32, 600);
      ctx.fillStyle = '#14171A';
      ctx.textAlign = 'center';
      ctx.fillText(cvv, bxX + cw - 96, by + 205);

      // Sequential crisp highlight callouts (1: Card # -> 2: Expiry -> 3: CVV)
      const normT = h.clamp01(t / Math.max(1.2, dur));
      const p1 = h.clamp01((normT - 0.12) / 0.18);
      const p2 = h.clamp01((normT - 0.34) / 0.18);
      const p3 = h.clamp01((normT - 0.56) / 0.20);
      if (p1 > 0.02) {
        ctx.save();
        ctx.globalAlpha = p1;
        ctx.strokeStyle = pal.danger;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(fxX + 34, fy + 180, 540, 64, 12);
        ctx.stroke();
        ctx.restore();
      }
      if (p2 > 0.02) {
        ctx.save();
        ctx.globalAlpha = p2;
        ctx.strokeStyle = pal.amber;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(fxX + 36, fy + 306, 134, 54, 10);
        ctx.stroke();
        ctx.restore();
      }
      if (p3 > 0.02) {
        ctx.save();
        ctx.globalAlpha = p3;
        ctx.strokeStyle = pal.danger;
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.roundRect(bxX + cw - 158, by + 166, 124, 76, 12);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
      drawCap(ctx, props.caption || '', 932, th, h, intro.alpha);
    },
  },

  // ==========================================================================
  // 13. otp_trap_highlight — V4.0 Realistic 3D Secure Phone SMS + Magnified Amount Loupe
  // ==========================================================================
  {
    id: 'otp_trap_highlight',
    label: '3D Secure OTP Trap',
    labelTr: '3D Secure Tutar Tuzağı',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '3D SECURE',
    defaultBadgeTr: '3D SECURE TUZAĞI',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const ui = h.ui;
      const pal = ui.getUiTheme(th);
      const otp = fmt(props.code || '849 201', h);
      const amount = fmt(props.amount || (isTr ? '38.500 TL' : '$3,850'), h);
      const merchant = fmt(props.merchant || (isTr ? 'DİJİTAL MAĞAZA' : 'DIGITAL STORE'), h);

      const intro = h.enterBlock(t, 0.04, 0.36, 18);
      const normT = h.clamp01(t / Math.max(1.2, dur));
      const zoomP = h.clamp01((normT - 0.24) / 0.30);
      const zoomEased = zoomP * zoomP * (3 - 2 * zoomP);

      const phoneW = 500;
      const phoneH = 820;
      const phoneX = 185;
      const phoneY = 128 + intro.y * 0.5;

      ctx.save();
      ctx.globalAlpha = intro.alpha;

      const screen = ui.drawPhoneShell(ctx, phoneX, phoneY, phoneW, phoneH, { time: '21:43', batteryPct: 0.62 });

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(screen.screenX, screen.screenY, screen.screenW, screen.screenH, screen.screenRadius);
      ctx.clip();

      // Bank SMS header
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.fillRect(screen.screenX, screen.contentTop - 8, screen.screenW, 74);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(screen.screenX, screen.contentTop + 65, screen.screenW, 1);
      ctx.font = h.fontSpec('mono', 17, 600);
      ctx.fillStyle = '#F3F4F6';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isTr ? 'BANKA · 3D SECURE' : 'BANK · 3D SECURE', screen.screenX + screen.screenW / 2, screen.contentTop + 30);

      // Fading OTP Code pill inside phone
      const bx = screen.screenX + 20;
      const bw = screen.screenW - 40;
      const otpY = screen.contentTop + 98;
      ctx.save();
      ctx.globalAlpha = h.lerp(0.95, 0.32, zoomEased);
      ui.drawElevatedSurface(ctx, bx, otpY, bw, 114, {
        theme: false,
        radius: 18,
        elevated: false,
        surfaceTop: '#1D2430',
        surfaceBottom: '#161B24',
      });
      ctx.font = h.fontSpec('mono', 14, 600);
      ctx.fillStyle = '#8E97A4';
      ctx.textAlign = 'left';
      ctx.fillText(isTr ? '6 HANELİ ONAY ŞİFRESİ' : '6-DIGIT ONE-TIME CODE', bx + 22, otpY + 34);
      ctx.font = h.fontSpec('mono', 38, 600);
      ctx.fillStyle = '#F3F4F6';
      ctx.fillText(otp, bx + 22, otpY + 78);
      ctx.restore();

      // Full bank SMS bubble highlighting the real amount line
      const smsY = otpY + 138;
      const smsText = isTr
        ? `${merchant} işyerinde ${amount} tutarındaki işlem için tek kullanımlık şifreniz: ${otp}`
        : `Your one-time code for ${amount} at ${merchant} is: ${otp}`;
      ui.drawSMSBubble(ctx, bx, smsY, bw, smsText, {
        theme: false,
        suspicious: true,
        senderTag: isTr ? 'GERÇEK İŞLEM TUTARI' : 'REAL TRANSACTION AMOUNT',
        fontSize: 19,
        maxLines: 5,
        time: '21:43',
      });

      ctx.restore(); // end phone clip

      // Right-side elevated magnified callout card popping out of the SMS!
      const lx = 780;
      const ly = 215 + intro.y * 0.4;
      const lw = 955;
      const lh = 560;
      const popScale = h.lerp(0.92, 1.0, zoomEased);

      // Subtle dashed connector beam from SMS bubble to magnified callout
      ctx.save();
      ctx.strokeStyle = pal.danger;
      ctx.globalAlpha = 0.55 * zoomEased;
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.moveTo(phoneX + phoneW - 14, smsY + 90);
      ctx.lineTo(lx, ly + lh / 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = intro.alpha * h.lerp(0.35, 1.0, zoomEased);
      ctx.translate(lx + lw / 2, ly + lh / 2);
      ctx.scale(popScale, popScale);
      ctx.translate(-(lx + lw / 2), -(ly + lh / 2));

      ui.drawElevatedSurface(ctx, lx, ly, lw, lh, {
        theme: th.isLight,
        radius: 28,
        shadowStrength: 1.25,
        borderColor: pal.dangerBorder,
        borderWidth: 2,
        accentBarColor: pal.danger,
        accentBarWidth: 7,
      });

      ui.drawStatusPill(ctx, lx + 48, ly + 64, props.badgeText || (isTr ? '3D SECURE TUTAR TUZAĞI' : '3D SECURE AMOUNT TRAP'), {
        theme: th.isLight,
        variant: 'danger',
        fontSize: 18,
        pulseT: t,
      });

      ctx.font = h.fontSpec('body', 30, 500);
      ctx.fillStyle = pal.muted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        isTr ? `${merchant} · Çekilecek Gerçek Tutar:` : `${merchant} · Actual Charge Amount:`,
        lx + 48,
        ly + 148
      );

      // Giant high-contrast red amount with smooth red highlight pill
      const amtX = lx + 48;
      const amtY = ly + 286;
      const amtFs = h.fitFontSize(amount, lw - 120, 128, 72, 600, 'mono');
      ctx.font = h.fontSpec('mono', amtFs, 600);
      const amtW = ctx.measureText(amount).width;

      ctx.fillStyle = pal.dangerSoft;
      ctx.beginPath();
      ctx.roundRect(amtX - 18, amtY - amtFs * 0.62, (amtW + 36) * Math.max(0.15, zoomEased), amtFs * 1.24, 18);
      ctx.fill();

      ctx.fillStyle = pal.danger;
      ctx.fillText(amount, amtX, amtY);

      // Bottom warning strip
      ctx.font = h.fontSpec('mono', 22, 600);
      ctx.fillStyle = pal.text;
      ctx.fillText(
        isTr ? 'Kod değil, mesajdaki tutar gerçek işlemi belirler.' : 'The amount in the SMS — not the 15 TL bait — is charged.',
        lx + 48,
        ly + lh - 72
      );
      ctx.restore();

      ctx.restore();
      drawCap(ctx, props.caption || '', 968, th, h, intro.alpha);
    },
  },

  // ==========================================================================
  // 14. live_keystroke_stream — V4.0 Realistic Browser Input -> Dark macOS Terminal
  // ==========================================================================
  {
    id: 'live_keystroke_stream',
    label: 'Live Keystroke Stream',
    labelTr: 'Canlı Tuş Akışı (WebSocket)',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: 'WEBSOCKET · LIVE',
    defaultBadgeTr: 'WEBSOCKET · CANLI',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const ui = h.ui;
      const pal = ui.getUiTheme(th);
      const sample = h.cleanDisplayText(props.typedText || '4532 8810 2941 7730');
      const proto = fmt(props.protocol || (isTr ? 'WEBSOCKET · CANLI BAĞLANTI' : 'WEBSOCKET · LIVE STREAM'), h);

      const intro = h.enterBlock(t, 0.04, 0.34, 16);
      const typedCount = Math.min(sample.length, Math.max(1, Math.floor(h.clamp01((t - 0.12) / Math.max(1.2, dur * 0.68)) * sample.length)));
      const visible = sample.slice(0, typedCount);
      const caretOn = Math.floor(t * 2.6) % 2 === 0;

      const boxW = 660;
      const boxH = 440;
      const y = 240 + intro.y;
      const lx = 140;
      const rx = 1920 - 140 - boxW;

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      if (h.showTopBadges === true) {
        ui.drawStatusPill(ctx, 960, 134, proto, {
          theme: th.isLight,
          variant: 'danger',
          align: 'center',
          fontSize: 18,
          pulseT: t,
        });
      }

      // Left: Realistic browser checkout form window
      const leftWin = ui.drawBrowserWindow(ctx, lx, y, boxW, boxH, {
        theme: th.isLight,
        mode: 'browser',
        url: isTr ? 'https://kargo-odeme.xyz/kart' : 'https://parcel-pay.xyz/card',
        suspiciousUrl: true,
      });

      ctx.font = h.fontSpec('body', 22, 600);
      ctx.fillStyle = pal.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(isTr ? 'Kart Numarası' : 'Card Number', leftWin.contentX + 42, leftWin.contentY + 62);

      // Focused input field with crisp blue focus ring
      const inpY = leftWin.contentY + 94;
      ctx.beginPath();
      ctx.roundRect(leftWin.contentX + 42, inpY, boxW - 84, 84, 14);
      ctx.fillStyle = th.isLight ? '#FFFFFF' : '#0B0E13';
      ctx.fill();
      ctx.strokeStyle = pal.iosBlue;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.font = h.fontSpec('mono', 31, 600);
      ctx.fillStyle = pal.text;
      ctx.fillText(visible + (caretOn ? '|' : ''), leftWin.contentX + 64, inpY + 44);

      ctx.font = h.fontSpec('body', 20, 400);
      ctx.fillStyle = pal.muted;
      ctx.fillText(
        isTr ? 'Kullanıcı daha "Gönder" tuşuna bile basmadı...' : 'User has not even clicked Submit yet...',
        leftWin.contentX + 42,
        inpY + 132
      );

      // Middle live WebSocket dashed bridge with glowing data packets
      const midY = y + boxH / 2 + 12;
      ctx.save();
      ctx.setLineDash([9, 9]);
      ctx.lineDashOffset = -t * 52;
      ctx.strokeStyle = pal.danger;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(lx + boxW + 10, midY);
      ctx.lineTo(rx - 10, midY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      for (let k = 0; k < 4; k++) {
        const ph = (t * 1.2 + k * 0.25) % 1;
        const kx = h.lerp(lx + boxW + 16, rx - 16, ph);
        ctx.fillStyle = pal.danger;
        ctx.beginPath();
        ctx.arc(kx, midY, 7.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Right: Dark macOS operator terminal mirroring keystrokes live
      const rightWin = ui.drawBrowserWindow(ctx, rx, y, boxW, boxH, {
        mode: 'terminal',
        title: isTr ? 'operatör@panel — websocket-dinleyici' : 'operator@panel — ws-listener',
        borderColor: pal.dangerBorder,
      });

      ui.drawStatusPill(ctx, rightWin.contentX + 38, rightWin.contentY + 46, isTr ? 'CANLI YAKALAMA' : 'LIVE CAPTURE', {
        theme: false,
        variant: 'danger',
        fontSize: 15,
        pulseT: t,
      });

      ctx.font = h.fontSpec('mono', 20, 500);
      ctx.fillStyle = '#8E97A4';
      ctx.textAlign = 'left';
      ctx.fillText('ws://panel/stream [CONNECTED]', rightWin.contentX + 38, rightWin.contentY + 106);

      ctx.font = h.fontSpec('mono', 30, 600);
      ctx.fillStyle = '#52B788'; // editorial muted sage-mint, zero harsh neon!
      ctx.fillText(`> ${visible}`, rightWin.contentX + 38, rightWin.contentY + 180);

      ctx.font = h.fontSpec('mono', 19, 500);
      ctx.fillStyle = '#F7A8A8';
      ctx.fillText(
        isTr ? `> ${typedCount} karakter anlık aynalandı` : `> ${typedCount} keystrokes mirrored live`,
        rightWin.contentX + 38,
        rightWin.contentY + 258
      );

      ctx.restore();
      drawCap(ctx, props.caption || '', 932, th, h, intro.alpha);
    },
  },

  // ==========================================================================
  // 15. database_leak_grid — V4.0 Realistic Elevated Database Inspector Window
  // ==========================================================================
  {
    id: 'database_leak_grid',
    label: 'Database Leak Grid',
    labelTr: 'Sızan Veri Tabanı Tablosu',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: 'LEAKED DATABASE',
    defaultBadgeTr: 'SIZAN VERİ TABANI',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const ui = h.ui;
      const pal = ui.getUiTheme(th);
      const stamp = up(fmt(props.stamp || (isTr ? 'SIZAN VERİ TABANI' : 'LEAKED DATABASE'), h), isTr);
      const rows = Array.isArray(props.rows) && props.rows.length
        ? props.rows.slice(0, 6)
        : [
            ['#00142', '0532 *** ** 41', 'İSTANBUL', 'AKTİF'],
            ['#00143', '0544 *** ** 19', 'ANKARA', 'AKTİF'],
            ['#00144', '0505 *** ** 88', 'İZMİR', 'AKTİF'],
            ['#00145', '0553 *** ** 04', 'BURSA', 'AKTİF'],
            ['#00146', '0530 *** ** 67', 'ANTALYA', 'AKTİF'],
          ];

      const intro = h.enterBlock(t, 0.04, 0.34, 18);
      const stampPop = h.popEmphasis(t, 0.55, 0.38);
      const w = 1360;
      const hTbl = 620;
      const x = 960 - w / 2;
      const y = 154 + intro.y;

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      const win = ui.drawBrowserWindow(ctx, x, y, w, hTbl, {
        theme: th.isLight,
        mode: 'browser',
        url: isTr ? 'db://sizan_kayitlar_2026.sql · 142.800 satır' : 'db://leaked_records_2026.sql · 142,800 rows',
        suspiciousUrl: true,
      });

      // Column headers
      ctx.fillStyle = pal.subtle;
      ctx.fillRect(win.contentX, win.contentY, win.contentW, 56);
      const cols = isTr ? ['ID', 'TELEFON', 'ŞEHİR', 'DURUM'] : ['ID', 'PHONE', 'CITY', 'STATUS'];
      const colX = [x + 54, x + 280, x + 780, x + 1110];
      ctx.font = h.fontSpec('mono', 19, 600);
      ctx.fillStyle = pal.amber;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      cols.forEach((c, ci) => ctx.fillText(c, colX[ci], win.contentY + 29));

      const rowH = 92;
      rows.forEach((r, ri) => {
        const ry = win.contentY + 62 + ri * rowH;
        const rIn = h.enterBlock(t, 0.10 + ri * 0.09, 0.25, 8);
        ctx.save();
        ctx.globalAlpha = rIn.alpha;
        if (ri % 2 === 1) {
          ctx.fillStyle = pal.subtle;
          ctx.fillRect(x + 12, ry, w - 24, rowH);
        }
        ctx.font = h.fontSpec('mono', 25, 500);
        r.forEach((cell, ci) => {
          ctx.fillStyle = ci === 1 ? pal.text : ci === 3 ? pal.danger : pal.muted;
          ctx.fillText(String(cell), colX[ci], ry + rowH / 2);
        });
        ctx.restore();
      });

      // Scanning amber beam sweeping down rows
      const scanPh = (t * 0.52) % 1;
      const scanY = h.lerp(win.contentY + 66, win.contentY + win.contentH - 28, scanPh);
      ctx.fillStyle = pal.amberSoft;
      ctx.fillRect(x + 12, scanY - 18, w - 24, 36);
      ctx.fillStyle = pal.amber;
      ctx.fillRect(x + 12, scanY, w - 24, 2.5);

      // Angled editorial red stamp
      if (stampPop > 0.02) {
        ctx.save();
        ctx.translate(x + w - 260, y + hTbl - 110);
        ctx.rotate(-0.10);
        const sc = h.lerp(1.32, 1.0, stampPop);
        ctx.scale(sc, sc);
        ui.drawElevatedSurface(ctx, -205, -36, 410, 72, {
          theme: th.isLight,
          radius: 14,
          borderColor: pal.danger,
          borderWidth: 3.4,
        });
        ctx.font = h.fontSpec('mono', 25, 600);
        ctx.fillStyle = pal.danger;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(stamp, 0, 2);
        ctx.restore();
      }

      ctx.restore();
      drawCap(ctx, props.caption || '', 938, th, h, intro.alpha);
    },
  },

  // ==========================================================================
  // 16. network_broadcast_blast — Single SEND Button -> Radial Blast to Phones
  // ==========================================================================
  {
    id: 'network_broadcast_blast',
    label: 'Mass Broadcast Blast',
    labelTr: 'Toplu Mesaj Ağı Yayılımı',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '100.000+ SMS',
    defaultBadgeTr: '100.000+ SMS',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const centerLbl = up(fmt(props.centerLabel || (isTr ? 'GÖNDER' : 'SEND'), h), isTr);
      const scaleBadge = fmt(props.scaleBadge || '100.000+ SMS', h);

      const intro = h.enterBlock(t, 0.04, 0.34, 16);
      const cx = 960;
      const cy = 486;
      const ringRx = 460;
      const ringRy = 270;
      const nodeCount = 12;

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, scaleBadge, 960, 118, th, h, th.danger, 1);

      // Concentric radar ripples from center
      fx.drawMicroLife(ctx, rc, 'ripple', { cx, cy, radius: 320, color: th.danger }, t, h.seed + 1601);

      // Radial lines + 12 outer phone nodes
      for (let i = 0; i < nodeCount; i++) {
        const ang = (i / nodeCount) * Math.PI * 2 - Math.PI / 2;
        const nx = cx + Math.cos(ang) * ringRx;
        const ny = cy + Math.sin(ang) * ringRy;
        const waveP = h.clamp01((t - 0.22 - (i % 4) * 0.08) / 0.35);

        ctx.save();
        ctx.setLineDash([7, 7]);
        ctx.strokeStyle = waveP > 0.5 ? 'rgba(217, 56, 41, 0.55)' : th.cardBorder;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * 96, cy + Math.sin(ang) * 96);
        ctx.lineTo(nx - Math.cos(ang) * 32, ny - Math.sin(ang) * 32);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Traveling signal dot
        const sigPh = (t * 0.9 + (i % 3) * 0.33) % 1;
        const sx = h.lerp(cx + Math.cos(ang) * 96, nx, sigPh);
        const sy = h.lerp(cy + Math.sin(ang) * 96, ny, sigPh);
        ctx.fillStyle = th.accent;
        ctx.beginPath();
        ctx.arc(sx, sy, 4.5, 0, Math.PI * 2);
        ctx.fill();

        // Mini phone icon box
        ctx.save();
        ctx.translate(nx, ny);
        ctx.beginPath();
        ctx.roundRect(-22, -32, 44, 64, 9);
        ctx.fillStyle = waveP > 0.5 ? 'rgba(217, 56, 41, 0.18)' : th.cardFill;
        ctx.fill();
        ctx.strokeStyle = waveP > 0.5 ? th.danger : th.muted;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        // Notification ping dot
        if (waveP > 0.5) {
          ctx.fillStyle = th.danger;
          ctx.beginPath();
          ctx.arc(16, -24, 7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Central SEND button
      const pulse = 1 + 0.035 * Math.sin(t * 5);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(pulse, pulse);
      ctx.beginPath();
      ctx.arc(0, 0, 88, 0, Math.PI * 2);
      ctx.fillStyle = th.danger;
      ctx.fill();
      if (rc) {
        rc.circle(0, 0, 184, { stroke: th.accent, strokeWidth: 3, roughness: 1.3, seed: h.seed + 1621 });
      }
      ctx.font = h.fontSpec('mono', 26, 600);
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(centerLbl, 0, 2);
      ctx.restore();

      ctx.restore();
      drawCap(ctx, props.caption || '', 938, th, h, intro.alpha);
    },
  },

  // ==========================================================================
  // 17. browser_address_bar — V4.0 Realistic macOS Browser Bar Inspection
  // ==========================================================================
  {
    id: 'browser_address_bar',
    label: 'Browser Address Bar Inspection',
    labelTr: 'Tarayıcı Adres Çubuğu İnceleme',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: 'DOMAIN CHECK',
    defaultBadgeTr: 'ALAN ADI KONTROLÜ',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const ui = h.ui;
      const pal = ui.getUiTheme(th);
      const fakeUrl = fmt(props.fakeUrl || (isTr ? 'https://kargo-takip-odeme.xyz/onay' : 'https://parcel-verify-fee.xyz/pay'), h);
      const realUrl = fmt(props.realUrl || (isTr ? 'Resmi Mobil Uygulama · kurumsal.com.tr' : 'Official App · verified-brand.com'), h);

      const intro = h.enterBlock(t, 0.04, 0.34, 18);
      const ulP = h.drawStroke(t, 0.28, 0.44);
      const safeIn = h.enterBlock(t, 0.44, 0.36, 18);
      const barW = 1380;
      const bx = 960 - barW / 2;

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      if (h.showTopBadges === true) {
        ui.drawStatusPill(ctx, 960, 128, props.badgeText || (isTr ? 'ALAN ADI DENETİMİ' : 'URL INSPECTION'), {
          theme: th.isLight,
          variant: 'danger',
          align: 'center',
          fontSize: 18,
          pulseT: t,
        });
      }

      // Top: Realistic suspicious macOS browser window zoomed on URL
      const ty = 220 + intro.y;
      const badWin = ui.drawBrowserWindow(ctx, bx, ty, barW, 240, {
        theme: th.isLight,
        mode: 'browser',
        url: fakeUrl,
        suspiciousUrl: true,
        borderColor: pal.dangerBorder,
      });

      ui.drawStatusPill(ctx, badWin.contentX + 42, badWin.contentY + 46, isTr ? 'DOĞRULANMADI · SAHTE ALAN ADI' : 'UNVERIFIED · SPOOFED DOMAIN', {
        theme: th.isLight,
        variant: 'danger',
        fontSize: 16,
        pulseT: t,
      });

      const uFs = h.fitFontSize(fakeUrl, barW - 140, 42, 24, 600, 'mono');
      ctx.font = h.fontSpec('mono', uFs, 600);
      ctx.fillStyle = pal.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(fakeUrl, badWin.contentX + 42, badWin.contentY + 116);

      if (rc && ulP > 0.02) {
        const uw = Math.min(barW - 140, ctx.measureText(fakeUrl).width);
        const ul = rc.generator.line(badWin.contentX + 42, badWin.contentY + 146, badWin.contentX + 42 + uw, badWin.contentY + 148, {
          stroke: pal.danger,
          strokeWidth: 4.2,
          roughness: 1.5,
          seed: h.boilSeed(h.seed + 1701, t, 8),
        });
        h.drawOnDrawable(ctx, rc, ul, ulP, { stroke: pal.danger, strokeWidth: 4.2 });
      }

      // Bottom: Verified official path card (editorial muted sage — zero neon green!)
      const by = 532 + safeIn.y;
      ctx.save();
      ctx.globalAlpha = safeIn.alpha;
      ui.drawElevatedSurface(ctx, bx, by, barW, 210, {
        theme: th.isLight,
        radius: 24,
        borderColor: pal.sageBorder,
        borderWidth: 1.8,
        accentBarColor: pal.sage,
        accentBarWidth: 6,
      });

      ui.drawStatusPill(ctx, bx + 46, by + 58, isTr ? 'GÜVENLİ DOĞRULAMA YOLU' : 'SAFE VERIFICATION PATH', {
        theme: th.isLight,
        variant: 'sage',
        fontSize: 17,
      });

      const rFs = h.fitFontSize(realUrl, barW - 120, 40, 24, 600, 'mono');
      ctx.font = h.fontSpec('mono', rFs, 600);
      ctx.fillStyle = pal.text;
      ctx.fillText(realUrl, bx + 46, by + 136);
      ctx.restore();

      ctx.restore();
      drawCap(ctx, props.caption || '', 932, th, h, intro.alpha);
    },
  },

  // ==========================================================================
  // 18. shield_lock_rules — Protection Shield Deflecting Malicious Arrows
  // ==========================================================================
  {
    id: 'shield_lock_rules',
    label: 'Protection Shield & Rules',
    labelTr: 'Korunma Kalkanı & Refleksler',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: 'PROTECTION',
    defaultBadgeTr: 'KORUNMA',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const rules = Array.isArray(props.rules) && props.rules.length
        ? props.rules.slice(0, 3)
        : isTr
          ? ['SMS linkine tıklama', 'Resmi uygulamadan kontrol et', 'Tutar & işyeri adını oku']
          : ['Never click SMS links', 'Open official app directly', 'Verify real charge amount'];

      const intro = h.enterBlock(t, 0.04, 0.34, 18);
      const sx = 640;
      const sy = 490;

      ctx.save();
      ctx.globalAlpha = intro.alpha;
      drawBadge(ctx, props.badgeText || (isTr ? 'KORUNMA KALKANI' : 'PROTECTION SHIELD'), 960, 126, th, h, '#2EAD6B', 1);

      // Incoming red phishing arrows bouncing off left side of shield
      for (let i = 0; i < 3; i++) {
        const ay = sy - 95 + i * 95;
        const ph = (t * 0.75 + i * 0.33) % 1;
        const tipX = ph < 0.65 ? h.lerp(240, sx - 132, ph / 0.65) : h.lerp(sx - 132, sx - 195, (ph - 0.65) / 0.35);
        const tipY = ph < 0.65 ? ay : ay + (i === 1 ? -46 : (i - 1) * 58) * ((ph - 0.65) / 0.35);
        ctx.save();
        ctx.globalAlpha = (1 - Math.max(0, ph - 0.7) / 0.3) * intro.alpha;
        ctx.strokeStyle = th.danger;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(tipX - 86, ay);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();
        ctx.fillStyle = th.danger;
        ctx.beginPath();
        ctx.arc(tipX, tipY, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Hand-drawn Rough.js protection shield
      const shieldPoly = [
        [sx, sy - 160],
        [sx + 130, sy - 115],
        [sx + 115, sy + 55],
        [sx, sy + 170],
        [sx - 115, sy + 55],
        [sx - 130, sy - 115],
      ];
      if (rc) {
        rc.polygon(shieldPoly, {
          fill: 'rgba(46, 173, 107, 0.22)',
          fillStyle: 'hachure',
          hachureGap: 10,
          stroke: '#2EAD6B',
          strokeWidth: 4,
          roughness: 1.2,
          seed: h.seed + 1801,
        });
      }
      // Padlock inside shield
      ctx.strokeStyle = th.text;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(sx, sy - 22, 26, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = '#2EAD6B';
      ctx.beginPath();
      ctx.roundRect(sx - 38, sy - 20, 76, 62, 12);
      ctx.fill();

      // Right 3 rule pills
      const rx = 920;
      const rw = 740;
      rules.forEach((rule, idx) => {
        const st = h.enterBlock(t, 0.22 + idx * 0.18, 0.34, 16);
        const ry = 312 + idx * 124 + st.y;
        ctx.save();
        ctx.globalAlpha = st.alpha;
        cardSurface(ctx, rx, ry, rw, 94, 18, th);
        ctx.font = h.fontSpec('mono', 22, 600);
        ctx.fillStyle = '#2EAD6B';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`0${idx + 1}`, rx + 30, ry + 48);
        const txt = capFirst(fmt(rule, h), isTr);
        const rFs = h.fitFontSize(txt, rw - 120, 28, 19, 600, 'body');
        ctx.font = h.fontSpec('body', rFs, 600);
        ctx.fillStyle = th.text;
        ctx.fillText(txt, rx + 88, ry + 48);
        ctx.restore();
      });

      ctx.restore();
      drawCap(ctx, props.caption || '', 938, th, h, intro.alpha);
    },
  },
];
