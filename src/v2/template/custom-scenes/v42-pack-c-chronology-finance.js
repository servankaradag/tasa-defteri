/**
 * V4.2 Pack C — +5 Chronology, Financial Crime & Systemic Flow Scenes (51 -> 56 custom scenes, 85 total graphics)
 * Loaded cleanly via registerCustomScenePack() in registry.js — zero bloat inside graphics-engine.js.
 *
 * Rules:
 * - 100% deterministic (t, dur, seed) — NEVER use Math.random().
 * - V4.1 Clean Canvas compliant: 0 background grid, 0 top slide pills, 0 bottom subtitle strips.
 * - Full Dark Slate (#0E1115) + Newsprint (#F4EFE6) + ProRes 4444 alpha [0,0,0,0] support.
 * - Zero double currency ("₺50.000 TL" -> "50.000 TL") and zero "$" leakage on Turkish scenes.
 */

function normalizeCurrency(str) {
  let s = String(str || '');
  // Eliminate double Turkish currency markers ("₺50.000 TL" or "₺ 50.000 TL" -> "50.000 TL")
  s = s.replace(/₺\s*([\d.,]+(?:\s*(?:bin|milyon|milyar|K|M|B))?)\s*(?:TL|₺)\b/giu, '$1 TL');
  s = s.replace(/₺\s*₺/g, '₺');
  s = s.replace(/\bTL\s+TL\b/giu, 'TL');
  return s;
}

function fmt(text, h) {
  const clean = normalizeCurrency(h.cleanDisplayText(text || ''));
  if (!clean) return '';
  return typeof h.formatNumbersInText === 'function'
    ? normalizeCurrency(h.formatNumbersInText(clean, h.isTr ? 'tr' : 'en'))
    : clean;
}

function up(text, isTr = false) {
  const s = String(text || '');
  if (!s) return '';
  if (!/[çğıöşüÇĞİÖŞÜ]/.test(s) && /\b(usdt|trc20|iban|p2p|tck|sms|dm)\b/i.test(s)) {
    return s.toUpperCase();
  }
  return s.toLocaleUpperCase(isTr ? 'tr-TR' : 'en-US');
}

function cubicPoint(p0, p1, p2, p3, u) {
  const m = 1 - u;
  return {
    x: m * m * m * p0.x + 3 * m * m * u * p1.x + 3 * m * u * u * p2.x + u * u * u * p3.x,
    y: m * m * m * p0.y + 3 * m * m * u * p1.y + 3 * m * u * u * p2.y + u * u * u * p3.y,
  };
}

function drawPacketGlow(ctx, x, y, color, radius = 7) {
  ctx.save();
  const g = ctx.createRadialGradient(x, y, 0, x, y, radius * 3.1);
  g.addColorStop(0, color);
  g.addColorStop(0.45, color + '55');
  g.addColorStop(1, color + '00');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius * 3.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.58, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export const V42_PACK_C_CHRONOLOGY_FINANCE = [
  // 1. timeline_chapter_stamp — Cinematic Chronological Time-Jump Stamp
  {
    id: 'timeline_chapter_stamp',
    label: 'Chronological Time Stamp',
    labelTr: 'Kronolojik Zaman Damgası',
    category: 'documentary',
    genres: ['documentary', 'story'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const ui = h.ui;
      const pal = ui.getUiTheme(th);
      const intro = h.enterBlock(t, 0.0, 0.34, 24);
      const stampText = up(fmt(props.timeStamp || props.title || (isTr ? '00:00' : '00:00'), h), isTr);
      const eventLabel = up(fmt(props.eventLabel || props.subtitle || (isTr ? 'PARA HESAPLARA DAĞILIYOR' : 'FUNDS DISPERSE ACROSS ACCOUNTS'), h), isTr);
      const accentHex = props.tone === 'danger' || /04|05|AY|YIL|BUGÜN|TODAY|MONTH|YEAR/iu.test(stampText)
        ? pal.danger
        : pal.amber;

      const rollP = h.clamp01(t / 0.42);
      const easeRoll = 1 - Math.pow(1 - rollP, 3);
      const lineP = h.clamp01((t - 0.14) / 0.52);
      const easeLine = 1 - Math.pow(1 - lineP, 3);
      const labelIn = h.enterBlock(t, 0.22, 0.36, 14);

      ctx.save();
      ctx.globalAlpha = intro.alpha;

      // Subtle warm atmospheric halo behind giant timecode
      const halo = ctx.createRadialGradient(960, 490, 20, 960, 490, 440);
      halo.addColorStop(0, accentHex === pal.danger ? 'rgba(224,79,68,0.13)' : 'rgba(217,155,38,0.12)');
      halo.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(460, 120, 1000, 740);

      // Clipped rolling digital stamp slot
      const stampFs = h.fitFontSize(stampText, 1480, 196, 104, 700, 'mono');
      const stampCenterY = 472;
      ctx.save();
      ctx.beginPath();
      ctx.rect(120, stampCenterY - stampFs * 0.72, 1680, stampFs * 1.44);
      ctx.clip();

      const slideOffset = (1 - easeRoll) * (stampFs * 0.88);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = h.fontSpec('mono', stampFs, 700);
      ctx.fillStyle = pal.text;
      ctx.fillText(stampText, 960, stampCenterY + slideOffset);
      ctx.restore();

      // Thin editorial progress hairline below stamp
      const barW = 760;
      const barX = 960 - barW / 2;
      const barY = stampCenterY + stampFs * 0.66 + 26;
      ctx.fillStyle = th.isLight ? 'rgba(20,24,33,0.12)' : 'rgba(244,239,230,0.12)';
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW, 5, 3);
      ctx.fill();

      const fillFrac = h.clamp01(Number(props.progressFrac) || 0.72) * easeLine;
      ctx.fillStyle = accentHex;
      ctx.beginPath();
      ctx.roundRect(barX, barY, Math.max(12, barW * fillFrac), 5, 3);
      ctx.fill();

      // Moving dot at leading tip of progress bar
      if (easeLine > 0.05) {
        const dotX = barX + Math.max(12, barW * fillFrac);
        ctx.beginPath();
        ctx.arc(dotX, barY + 2.5, 7, 0, Math.PI * 2);
        ctx.fillStyle = accentHex;
        ctx.fill();
      }

      // Single crisp tracked event label underneath
      if (eventLabel && labelIn.alpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = intro.alpha * labelIn.alpha;
        const lblFs = h.fitFontSize(eventLabel, 1400, 34, 22, 600, 'mono');
        ctx.font = h.fontSpec('mono', lblFs, 600);
        ctx.fillStyle = pal.muted;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(eventLabel, 960, barY + 58 + labelIn.y);
        ctx.restore();
      }

      ctx.restore();
    },
  },

  // 2. telegram_job_scam — Realistic Telegram / DM "Easy Commission" Job Ad Card
  {
    id: 'telegram_job_scam',
    label: 'Telegram Job Scam Card',
    labelTr: 'Telegram Kolay Kazanç İlanı',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const ui = h.ui;
      const pal = ui.getUiTheme(th);
      const intro = h.enterBlock(t, 0.02, 0.36, 22);
      const msgIn = h.enterBlock(t, 0.16, 0.38, 18);
      const hlP = h.clamp01((t - 0.56) / 0.48);
      const easeHl = 1 - Math.pow(1 - hlP, 3);

      const channelName = fmt(props.channelName || (isTr ? 'Mesaj Kanalı' : 'Message Channel'), h);
      const memberMeta = fmt(props.memberCount || (isTr ? 'Grup · Aktif' : 'Group · Active'), h);
      const offerTitle = fmt(
        props.offerTitle || props.title || (isTr ? 'Öne Çıkan İlan Başlığı' : 'Featured Listing Offer'),
        h
      );
      const defaultLines = isTr
        ? [
            'Paylaşılan ilan veya duyuru metni burada görünür.',
            'Temel koşullar ve vaat edilen detaylar sıralanır.',
          ]
        : [
            'Shared announcement or listing body appears here.',
            'Key terms and promised details are outlined below.',
          ];
      const offerLines = (Array.isArray(props.offerLines) && props.offerLines.length > 0 ? props.offerLines : defaultLines)
        .slice(0, 3)
        .map((l) => fmt(l, h));
      const timeTag = fmt(props.timeTag || (isTr ? '21:44 · 1.8B görüntüleme' : '21:44 · 1.8K views'), h);

      const winW = 1180;
      const winH = 680;
      const winX = (1920 - winW) / 2;
      const winY = (1080 - winH) / 2 + intro.y;

      ctx.save();
      ctx.globalAlpha = intro.alpha;

      // Realistic messaging app container
      ui.drawElevatedSurface(ctx, winX, winY, winW, winH, {
        theme: th.isLight,
        radius: 26,
        shadowStrength: 1.35,
        fillOverride: th.isLight ? '#F8F7F4' : '#131922',
        borderColor: th.isLight ? 'rgba(20,24,33,0.12)' : 'rgba(255,255,255,0.09)',
      });

      // Authentic Telegram top channel bar
      const headerH = 98;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(winX, winY, winW, headerH, [26, 26, 0, 0]);
      ctx.fillStyle = th.isLight ? '#EFECE4' : '#1A2330';
      ctx.fill();
      ctx.fillStyle = th.isLight ? 'rgba(20,24,33,0.08)' : 'rgba(255,255,255,0.06)';
      ctx.fillRect(winX, winY + headerH - 1, winW, 1);

      // Channel avatar circle with paper-plane icon
      const avX = winX + 64;
      const avY = winY + headerH / 2;
      const avGrad = ctx.createLinearGradient(avX - 28, avY - 28, avX + 28, avY + 28);
      avGrad.addColorStop(0, '#38A3E8');
      avGrad.addColorStop(1, '#1E73BE');
      ctx.beginPath();
      ctx.arc(avX, avY, 28, 0, Math.PI * 2);
      ctx.fillStyle = avGrad;
      ctx.fill();
      // Paper plane glyph
      ctx.beginPath();
      ctx.moveTo(avX - 12, avY + 1);
      ctx.lineTo(avX + 13, avY - 10);
      ctx.lineTo(avX + 6, avY + 12);
      ctx.lineTo(avX - 2, avY + 5);
      ctx.closePath();
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = h.fontSpec('body', 27, 700);
      ctx.fillStyle = pal.text;
      ctx.fillText(channelName, avX + 46, avY - 13);

      ctx.font = h.fontSpec('body', 19, 500);
      ctx.fillStyle = pal.muted;
      ctx.fillText(memberMeta, avX + 46, avY + 17);

      // Subtle right three-dot menu icon
      for (let d = 0; d < 3; d++) {
        ctx.beginPath();
        ctx.arc(winX + winW - 44, avY - 10 + d * 10, 3, 0, Math.PI * 2);
        ctx.fillStyle = pal.muted;
        ctx.fill();
      }
      ctx.restore();

      // Message bubble inside chat area
      const bubX = winX + 56;
      const bubY = winY + headerH + 46 + msgIn.y;
      const bubW = winW - 112;
      const bubH = winH - headerH - 96;

      ctx.save();
      ctx.globalAlpha = intro.alpha * msgIn.alpha;
      ui.drawElevatedSurface(ctx, bubX, bubY, bubW, bubH, {
        theme: th.isLight,
        radius: 22,
        shadowStrength: 0.7,
        fillOverride: th.isLight ? '#FFFFFF' : '#1E2A3A',
        borderColor: th.isLight ? 'rgba(20,24,33,0.10)' : 'rgba(255,255,255,0.08)',
        accentBarColor: pal.danger,
        accentBarWidth: 6,
      });

      // Sender label inside bubble
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = h.fontSpec('body', 21, 700);
      ctx.fillStyle = '#4CB3F5';
      ctx.fillText(channelName, bubX + 42, bubY + 46);

      // Suspicious offer headline with animated crimson highlighter behind it
      const titleFs = h.fitFontSize(offerTitle, bubW - 96, 40, 26, 700, 'display');
      ctx.font = h.fontSpec('display', titleFs, 700);
      const titleW = Math.min(bubW - 92, ctx.measureText(offerTitle).width);
      const titleY = bubY + 106;

      if (easeHl > 0.01) {
        ctx.save();
        ctx.fillStyle = th.isLight ? 'rgba(217, 56, 41, 0.16)' : 'rgba(224, 79, 68, 0.24)';
        ctx.beginPath();
        ctx.roundRect(bubX + 34, titleY - titleFs * 0.56, (titleW + 20) * easeHl, titleFs * 1.12, 8);
        ctx.fill();
        ctx.restore();
      }

      ctx.fillStyle = pal.text;
      ctx.fillText(offerTitle, bubX + 42, titleY);

      // Animated red underline below suspicious promise
      if (easeHl > 0.05) {
        const ux2 = bubX + 42 + titleW * easeHl;
        if (rc) {
          rc.line(bubX + 40, titleY + titleFs * 0.62, ux2, titleY + titleFs * 0.60, {
            stroke: pal.danger,
            strokeWidth: 4,
            roughness: 1.3,
            seed: h.seed + 4201,
          });
        } else {
          ctx.strokeStyle = pal.danger;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(bubX + 40, titleY + titleFs * 0.62);
          ctx.lineTo(ux2, titleY + titleFs * 0.60);
          ctx.stroke();
        }
      }

      // Offer bullet lines with clean wrapping
      let curY = bubY + 178;
      offerLines.forEach((line, idx) => {
        const lIn = h.enterBlock(t, 0.28 + idx * 0.14, 0.30, 10);
        if (lIn.alpha <= 0.01) return;
        ctx.save();
        ctx.globalAlpha = intro.alpha * msgIn.alpha * lIn.alpha;
        ctx.font = h.fontSpec('body', 26, 500);
        const maxW = bubW - 116;
        const words = line.split(/\s+/).filter(Boolean);
        const wrapped = [];
        let row = words[0] || '';
        for (let i = 1; i < words.length; i++) {
          const test = `${row} ${words[i]}`;
          if (ctx.measureText(test).width <= maxW) row = test;
          else {
            wrapped.push(row);
            row = words[i];
          }
        }
        if (row) wrapped.push(row);

        // Small amber/red dot
        ctx.beginPath();
        ctx.arc(bubX + 52, curY + lIn.y, 5, 0, Math.PI * 2);
        ctx.fillStyle = idx === offerLines.length - 1 ? pal.danger : pal.amber;
        ctx.fill();

        ctx.fillStyle = idx === offerLines.length - 1 ? pal.text : pal.muted;
        wrapped.slice(0, 2).forEach((wLine, wi) => {
          ctx.fillText(wLine, bubX + 74, curY + wi * 34 + lIn.y);
        });
        curY += Math.max(1, Math.min(2, wrapped.length)) * 34 + 26;
        ctx.restore();
      });

      // Bottom-right authentic timestamp & views
      ctx.font = h.fontSpec('mono', 18, 500);
      ctx.fillStyle = pal.muted;
      ctx.textAlign = 'right';
      ctx.fillText(timeTag, bubX + bubW - 34, bubY + bubH - 30);

      ctx.restore();
      ctx.restore();
    },
  },

  // 3. money_layering_web — 4-Minute Money Layering / Launder Web (1 IBAN -> 3 Splits -> USDT/Cold Wallet)
  {
    id: 'money_layering_web',
    label: 'Money Layering Web',
    labelTr: 'Para Katmanlama Ağı',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const ui = h.ui;
      const pal = ui.getUiTheme(th);
      const intro = h.enterBlock(t, 0.0, 0.34, 16);

      const sourceLabel = fmt(props.sourceLabel || (isTr ? 'Giriş Düğümü' : 'Entry Node'), h);
      const sourceAmount = fmt(props.sourceAmount || (isTr ? 'Toplam Akış' : 'Total Flow'), h);
      const defaultMids = isTr
        ? [
            { label: 'Ara Düğüm 01', amount: 'Bölüm 1' },
            { label: 'Ara Düğüm 02', amount: 'Bölüm 2' },
            { label: 'Ara Düğüm 03', amount: 'Bölüm 3' },
          ]
        : [
            { label: 'Node 01', amount: 'Split 1' },
            { label: 'Node 02', amount: 'Split 2' },
            { label: 'Node 03', amount: 'Split 3' },
          ];
      const midNodes = (Array.isArray(props.midNodes) && props.midNodes.length >= 2 ? props.midNodes : defaultMids)
        .slice(0, 3)
        .map((n) => ({ label: fmt(n.label, h), amount: fmt(n.amount, h) }));

      const cryptoTitle = fmt(props.cryptoTitle || (isTr ? 'Çıkış Noktası' : 'Exit Node'), h);
      const cryptoSub = fmt(props.cryptoSub || (isTr ? 'Son Aşama' : 'Final Stage'), h);

      // Node geometry (cleanly centered inside 1920x1080)
      const leftBox = { x: 118, y: 422, w: 360, h: 236 };
      const midW = 410;
      const midH = 148;
      const midX = 755;
      const midYs = midNodes.length === 2 ? [350, 582] : [232, 466, 700];
      const rightBox = { x: 1420, y: 396, w: 382, h: 288 };

      const line1P = h.clamp01((t - 0.16) / 0.45);
      const line2P = h.clamp01((t - 0.42) / 0.45);
      const pulse = 0.5 + 0.5 * Math.sin(t * 4.2);

      ctx.save();
      ctx.globalAlpha = intro.alpha;

      // 1) Draw flowing Bezier edges first (behind cards)
      const lAnchor = { x: leftBox.x + leftBox.w, y: leftBox.y + leftBox.h / 2 };
      const rAnchor = { x: rightBox.x, y: rightBox.y + rightBox.h / 2 };

      midNodes.forEach((_, idx) => {
        const mLeft = { x: midX, y: midYs[idx] + midH / 2 };
        const mRight = { x: midX + midW, y: midYs[idx] + midH / 2 };

        // Left -> Mid curve
        const cp1 = { x: lAnchor.x + 125, y: lAnchor.y };
        const cp2 = { x: mLeft.x - 125, y: mLeft.y };
        ctx.save();
        ctx.strokeStyle = th.isLight ? 'rgba(217,155,38,0.45)' : 'rgba(217,155,38,0.42)';
        ctx.lineWidth = 4;
        ctx.setLineDash([12, 8]);
        ctx.lineDashOffset = -t * 42;
        ctx.beginPath();
        ctx.moveTo(lAnchor.x, lAnchor.y);
        ctx.bezierCurveTo(cp1.x, cp1.y, cp2.x, cp2.y, mLeft.x, mLeft.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        if (line1P > 0.1) {
          const u = (t * 0.62 + idx * 0.27) % 1;
          const pt = cubicPoint(lAnchor, cp1, cp2, mLeft, u);
          drawPacketGlow(ctx, pt.x, pt.y, pal.amber, 7);
        }

        // Mid -> Right curve
        const rcp1 = { x: mRight.x + 115, y: mRight.y };
        const rcp2 = { x: rAnchor.x - 115, y: rAnchor.y };
        ctx.save();
        ctx.strokeStyle = th.isLight ? 'rgba(217,56,41,0.45)' : 'rgba(224,79,68,0.48)';
        ctx.lineWidth = 4;
        ctx.setLineDash([12, 8]);
        ctx.lineDashOffset = -t * 50;
        ctx.beginPath();
        ctx.moveTo(mRight.x, mRight.y);
        ctx.bezierCurveTo(rcp1.x, rcp1.y, rcp2.x, rcp2.y, rAnchor.x, rAnchor.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        if (line2P > 0.1) {
          const u2 = (t * 0.68 + idx * 0.31) % 1;
          const pt2 = cubicPoint(mRight, rcp1, rcp2, rAnchor, u2);
          drawPacketGlow(ctx, pt2.x, pt2.y, pal.danger, 7);
        }
      });

      // 2) Left Source Node Card
      ui.drawElevatedSurface(ctx, leftBox.x, leftBox.y, leftBox.w, leftBox.h, {
        theme: th.isLight,
        radius: 24,
        shadowStrength: 1.25,
        borderColor: pal.amberBorder,
        borderWidth: 2,
        accentBarColor: pal.amber,
        accentBarWidth: 7,
      });
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = h.fontSpec('mono', 21, 600);
      ctx.fillStyle = pal.amber;
      ctx.fillText(up(sourceLabel, isTr), leftBox.x + 36, leftBox.y + 62);

      const srcAmtFs = h.fitFontSize(sourceAmount, leftBox.w - 64, 54, 34, 700, 'mono');
      ctx.font = h.fontSpec('mono', srcAmtFs, 700);
      ctx.fillStyle = pal.text;
      ctx.fillText(sourceAmount, leftBox.x + 36, leftBox.y + 136);

      ctx.font = h.fontSpec('body', 20, 500);
      ctx.fillStyle = pal.muted;
      ctx.fillText(isTr ? '00:00 · İlk Giriş Noktası' : '00:00 · Entry Account', leftBox.x + 36, leftBox.y + 194);

      // 3) Middle Split Layer Cards
      midNodes.forEach((node, idx) => {
        const mIn = h.enterBlock(t, 0.18 + idx * 0.12, 0.32, 16);
        if (mIn.alpha <= 0.01) return;
        const my = midYs[idx] + mIn.y;
        ctx.save();
        ctx.globalAlpha = intro.alpha * mIn.alpha;
        ui.drawElevatedSurface(ctx, midX, my, midW, midH, {
          theme: th.isLight,
          radius: 20,
          shadowStrength: 1.0,
          borderColor: th.isLight ? 'rgba(20,24,33,0.12)' : 'rgba(255,255,255,0.10)',
          accentBarColor: pal.amber,
          accentBarWidth: 5,
        });
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = h.fontSpec('body', 24, 600);
        ctx.fillStyle = pal.muted;
        ctx.fillText(node.label, midX + 34, my + 48);

        const mAmtFs = h.fitFontSize(node.amount, midW - 64, 40, 26, 700, 'mono');
        ctx.font = h.fontSpec('mono', mAmtFs, 700);
        ctx.fillStyle = pal.text;
        ctx.fillText(node.amount, midX + 34, my + 102);
        ctx.restore();
      });

      // 4) Right Cold Wallet Exit Node with pulsing vanishing mist
      const rIn = h.enterBlock(t, 0.44, 0.36, 18);
      if (rIn.alpha > 0.01) {
        const ry = rightBox.y + rIn.y;
        ctx.save();
        ctx.globalAlpha = intro.alpha * rIn.alpha;

        // Pulsing mist halo behind exit wallet
        const mist = ctx.createRadialGradient(
          rightBox.x + rightBox.w / 2,
          ry + rightBox.h / 2,
          30,
          rightBox.x + rightBox.w / 2,
          ry + rightBox.h / 2,
          260
        );
        mist.addColorStop(0, `rgba(224,79,68,${(0.16 + 0.10 * pulse).toFixed(3)})`);
        mist.addColorStop(1, 'rgba(224,79,68,0)');
        ctx.fillStyle = mist;
        ctx.beginPath();
        ctx.arc(rightBox.x + rightBox.w / 2, ry + rightBox.h / 2, 260, 0, Math.PI * 2);
        ctx.fill();

        ui.drawElevatedSurface(ctx, rightBox.x, ry, rightBox.w, rightBox.h, {
          theme: th.isLight,
          radius: 26,
          shadowStrength: 1.35,
          borderColor: pal.dangerBorder,
          borderWidth: 2.2,
          accentBarColor: pal.danger,
          accentBarWidth: 7,
        });

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = h.fontSpec('mono', 20, 600);
        ctx.fillStyle = pal.danger;
        ctx.fillText(isTr ? '04:00 · İZ KAYBOLUYOR' : '04:00 · TRAIL VANISHES', rightBox.x + 36, ry + 56);

        const cFs = h.fitFontSize(cryptoTitle, rightBox.w - 64, 46, 30, 700, 'mono');
        ctx.font = h.fontSpec('mono', cFs, 700);
        ctx.fillStyle = pal.text;
        ctx.fillText(cryptoTitle, rightBox.x + 36, ry + 132);

        ctx.font = h.fontSpec('body', 24, 600);
        ctx.fillStyle = pal.muted;
        ctx.fillText(cryptoSub, rightBox.x + 36, ry + 190);

        // Animated vanishing bar at bottom of exit card
        ctx.fillStyle = pal.dangerSoft;
        ctx.beginPath();
        ctx.roundRect(rightBox.x + 36, ry + 236, rightBox.w - 72, 10, 5);
        ctx.fill();
        ctx.fillStyle = pal.danger;
        ctx.beginPath();
        ctx.roundRect(rightBox.x + 36, ry + 236, (rightBox.w - 72) * (0.45 + 0.5 * pulse), 10, 5);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
    },
  },

  // 4. case_file_explosion — 1 Rented IBAN -> N Separate Criminal Court Dossiers Multiplier
  {
    id: 'case_file_explosion',
    label: 'Case File Explosion',
    labelTr: 'Ağır Ceza Dosya Çarpanı',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const ui = h.ui;
      const pal = ui.getUiTheme(th);
      const intro = h.enterBlock(t, 0.0, 0.34, 18);

      const fileCount = Math.max(4, Math.min(12, Math.round(Number(props.fileCount) || 6)));
      const lawCode = fmt(props.lawCode || (isTr ? 'DOSYA KAYDI' : 'CASE RECORD'), h);
      const penaltyTag = fmt(props.penaltyTag || (isTr ? `${fileCount} AYRI KAYIT` : `${fileCount} RECORDS`), h);
      const originTitle = fmt(props.originTitle || (isTr ? '1 KAYNAK' : '1 SOURCE'), h);
      const originSub = fmt(
        props.originSub || (isTr ? `${fileCount} Ayrı Dosya` : `${fileCount} Separate Files`),
        h
      );

      // Left origin card
      const lx = 116;
      const ly = 344 + intro.y;
      const lw = 380;
      const lh = 392;

      ctx.save();
      ctx.globalAlpha = intro.alpha;

      ui.drawElevatedSurface(ctx, lx, ly, lw, lh, {
        theme: th.isLight,
        radius: 26,
        shadowStrength: 1.3,
        borderColor: pal.amberBorder,
        borderWidth: 2,
        accentBarColor: pal.amber,
        accentBarWidth: 7,
      });

      // Clean stylized bank card graphic inside left origin card
      const bcX = lx + 42;
      const bcY = ly + 46;
      const bcW = lw - 84;
      const bcH = 160;
      ctx.save();
      const bcGrad = ctx.createLinearGradient(bcX, bcY, bcX + bcW, bcY + bcH);
      bcGrad.addColorStop(0, th.isLight ? '#232936' : '#202836');
      bcGrad.addColorStop(1, th.isLight ? '#141821' : '#10141C');
      ctx.beginPath();
      ctx.roundRect(bcX, bcY, bcW, bcH, 16);
      ctx.fillStyle = bcGrad;
      ctx.fill();
      const bcBorderGrad = ctx.createLinearGradient(bcX, bcY, bcX + bcW, bcY + bcH);
      bcBorderGrad.addColorStop(0, '#FFD166');
      bcBorderGrad.addColorStop(0.5, '#FFBE42');
      bcBorderGrad.addColorStop(1, 'rgba(217, 119, 6, 0.55)');
      ctx.strokeStyle = bcBorderGrad;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // Chip
      const chipGrad = ctx.createLinearGradient(bcX + 24, bcY + 34, bcX + 66, bcY + 64);
      chipGrad.addColorStop(0, '#FFD166');
      chipGrad.addColorStop(1, '#D97706');
      ctx.fillStyle = chipGrad;
      ctx.beginPath();
      ctx.roundRect(bcX + 24, bcY + 34, 42, 30, 6);
      ctx.fill();
      // IBAN masked line
      ctx.font = h.fontSpec('mono', 19, 600);
      ctx.fillStyle = 'rgba(244,239,230,0.85)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('TR•• •••• •••• 4812', bcX + 24, bcY + 112);
      ctx.restore();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = h.fontSpec('display', 36, 700);
      ctx.fillStyle = pal.text;
      ctx.fillText(originTitle, lx + 42, ly + 266);

      ctx.font = h.fontSpec('mono', 22, 600);
      ctx.fillStyle = pal.amber;
      ctx.fillText(originSub, lx + 42, ly + 324);

      // Connecting multiplier arrow to right grid
      const arrP = h.clamp01((t - 0.14) / 0.34);
      const ax1 = lx + lw + 22;
      const ax2 = ax1 + 114 * arrP;
      const ay = ly + lh / 2;
      if (arrP > 0.05) {
        ctx.strokeStyle = pal.danger;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ax1, ay);
        ctx.lineTo(ax2, ay);
        ctx.stroke();
        if (arrP > 0.8) {
          ctx.beginPath();
          ctx.moveTo(ax2 - 14, ay - 12);
          ctx.lineTo(ax2 + 2, ay);
          ctx.lineTo(ax2 - 14, ay + 12);
          ctx.stroke();
        }
      }

      // Top-right escalating summary readout (replaces any artificial pill badge!)
      const visibleCount = Math.min(
        fileCount,
        Math.max(1, Math.floor(h.clamp01((t - 0.22) / Math.min(1.6, dur * 0.48)) * fileCount) + 1)
      );
      const gridX = 668;
      const gridY = 266;
      const cols = fileCount <= 6 ? 3 : 4;
      const rows = Math.ceil(fileCount / cols);
      const gapX = 24;
      const gapY = 24;
      const gridW = 1132;
      const gridH = 610;
      const cellW = (gridW - gapX * (cols - 1)) / cols;
      const cellH = Math.min(182, (gridH - gapY * (rows - 1)) / rows);

      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = h.fontSpec('mono', 44, 700);
      ctx.fillStyle = pal.danger;
      const countText = isTr
        ? `${visibleCount} AYRI AĞIR CEZA DOSYASI`
        : `${visibleCount} SEPARATE CRIMINAL CASES`;
      ctx.fillText(countText, gridX, 188);

      ctx.textAlign = 'right';
      ctx.font = h.fontSpec('mono', 26, 600);
      ctx.fillStyle = pal.muted;
      ctx.fillText(penaltyTag, gridX + gridW, 188);

      // Fan/Grid of criminal dossier cards popping in sequentially
      const stepDelay = Math.min(0.11, (dur * 0.42) / fileCount);
      for (let i = 0; i < fileCount; i++) {
        const cIn = h.enterBlock(t, 0.22 + i * stepDelay, 0.26, 18);
        if (cIn.alpha <= 0.01) continue;
        const col = i % cols;
        const row = Math.floor(i / cols);
        const cx = gridX + col * (cellW + gapX);
        const cy = gridY + row * (cellH + gapY) + cIn.y;
        const tiltDeg = (((h.seed + i * 17) % 7) - 3) * 0.45; // deterministic ±1.35°

        ctx.save();
        ctx.globalAlpha = intro.alpha * cIn.alpha;
        ctx.translate(cx + cellW / 2, cy + cellH / 2);
        ctx.rotate((tiltDeg * Math.PI) / 180);
        ctx.translate(-(cx + cellW / 2), -(cy + cellH / 2));

        // Folder tab
        ctx.beginPath();
        ctx.roundRect(cx + 16, cy - 12, 86, 18, [8, 8, 0, 0]);
        ctx.fillStyle = pal.danger;
        ctx.fill();

        ui.drawElevatedSurface(ctx, cx, cy, cellW, cellH, {
          theme: th.isLight,
          radius: 16,
          shadowStrength: 0.9,
          borderColor: i === fileCount - 1 ? pal.dangerBorder : pal.border,
          borderWidth: i === fileCount - 1 ? 2 : 1.2,
        });

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = h.fontSpec('mono', 22, 700);
        ctx.fillStyle = pal.text;
        ctx.fillText(
          isTr ? `DOSYA #${String(i + 1).padStart(2, '0')}` : `CASE #${String(i + 1).padStart(2, '0')}`,
          cx + 22,
          cy + 44
        );

        ctx.font = h.fontSpec('mono', 18, 600);
        ctx.fillStyle = pal.danger;
        ctx.fillText(lawCode, cx + 22, cy + 84);

        // Faux legal lines inside dossier
        ctx.fillStyle = th.isLight ? 'rgba(20,24,33,0.14)' : 'rgba(244,239,230,0.13)';
        ctx.beginPath();
        ctx.roundRect(cx + 22, cy + 114, cellW - 58, 7, 4);
        ctx.roundRect(cx + 22, cy + 132, (cellW - 58) * 0.72, 7, 4);
        ctx.fill();

        ctx.restore();
      }

      ctx.restore();
    },
  },

  // 5. triangle_scam_diagram — Triangle Scam & Safe Bank-Return Flow
  {
    id: 'triangle_scam_diagram',
    label: 'Triangle Scam Diagram',
    labelTr: 'Üçgen Dolandırıcılık Şeması',
    category: 'documentary',
    genres: ['documentary'],
    defaultCaption: '',
    defaultCaptionTr: '',
    defaultBadge: '',
    defaultBadgeTr: '',
    draw(ctx, rc, fx, props, t, dur, th, h) {
      const isTr = h.isTr;
      const ui = h.ui;
      const pal = ui.getUiTheme(th);
      const intro = h.enterBlock(t, 0.0, 0.34, 16);

      const topLabel = fmt(props.topLabel || (isTr ? 'Dolandırıcı' : 'Scammer'), h);
      const topSub = fmt(props.topSub || (isTr ? 'Sahte İlan & Yönlendirme' : 'Fake Listing & Script'), h);
      const leftLabel = fmt(props.leftLabel || (isTr ? 'Mağdur' : 'Victim'), h);
      const leftSub = fmt(props.leftSub || (isTr ? 'Parayı Gönderen Kişi' : 'Original Sender'), h);
      const rightLabel = fmt(props.rightLabel || (isTr ? 'Senin Hesabın' : 'Your Account'), h);
      const rightSub = fmt(props.rightSub || (isTr ? 'Ortadaki IBAN' : 'Middle IBAN'), h);

      const badRule = fmt(props.badRule || (isTr ? "✕ BAŞKA IBAN'A ATMA" : '✕ NEVER FORWARD'), h);
      const goodRule = fmt(props.goodRule || (isTr ? '✓ BANKADAN GÖNDERENE İADE' : '✓ RETURN VIA BANK'), h);

      const nW = 390;
      const nH = 172;
      const topNode = { x: 960 - nW / 2, y: 128, w: nW, h: nH };
      const leftNode = { x: 186, y: 616, w: nW, h: nH };
      const rightNode = { x: 1920 - 186 - nW, y: 616, w: nW, h: nH };

      const flow1P = h.clamp01((t - 0.14) / 0.45);
      const flow2P = h.clamp01((t - 0.44) / 0.45);
      const flow3P = h.clamp01((t - 0.76) / 0.45);

      ctx.save();
      ctx.globalAlpha = intro.alpha;

      // 1) Left Edge: Scammer -> Victim (deception link, dashed muted)
      ctx.save();
      ctx.strokeStyle = th.isLight ? 'rgba(20,24,33,0.22)' : 'rgba(244,239,230,0.22)';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 10]);
      ctx.beginPath();
      ctx.moveTo(topNode.x + 36, topNode.y + topNode.h);
      ctx.lineTo(leftNode.x + leftNode.w * 0.55, leftNode.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // 2) Bottom Edge: Victim -> Your Account (Money arrives in your account)
      const bY = leftNode.y + leftNode.h * 0.40;
      const bx1 = leftNode.x + leftNode.w + 14;
      const bx2 = rightNode.x - 14;
      const bxCur = bx1 + (bx2 - bx1) * flow1P;
      if (flow1P > 0.02) {
        ctx.save();
        ctx.strokeStyle = pal.amber;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(bx1, bY);
        ctx.lineTo(bxCur, bY);
        ctx.stroke();
        if (flow1P > 0.85) {
          ctx.beginPath();
          ctx.moveTo(bx2 - 16, bY - 12);
          ctx.lineTo(bx2, bY);
          ctx.lineTo(bx2 - 16, bY + 12);
          ctx.stroke();
        }
        const pu = (t * 0.65) % 1;
        drawPacketGlow(ctx, bx1 + (bx2 - bx1) * pu, bY, pal.amber, 6.5);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = h.fontSpec('mono', 21, 600);
        ctx.fillStyle = pal.amber;
        ctx.fillText(isTr ? '“YANLIŞLIKLA” GELEN PARA →' : 'INCOMING TRANSFER →', 960, bY - 28);
        ctx.restore();
      }

      // 3) Right Edge: Your Account -> Scammer (FORBIDDEN TRAP!)
      const rx1 = rightNode.x + rightNode.w * 0.44;
      const ry1 = rightNode.y;
      const rx2 = topNode.x + topNode.w - 36;
      const ry2 = topNode.y + topNode.h;
      if (flow2P > 0.02) {
        ctx.save();
        ctx.strokeStyle = pal.danger;
        ctx.lineWidth = 5;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        ctx.moveTo(rx1, ry1);
        ctx.lineTo(rx1 + (rx2 - rx1) * flow2P, ry1 + (ry2 - ry1) * flow2P);
        ctx.stroke();
        ctx.setLineDash([]);

        // Midpoint crimson X warning callout (opaque card fill + shifted cleanly right of dashed arrow)
        const mx = (rx1 + rx2) / 2 + 195;
        const my = (ry1 + ry2) / 2 - 4;
        ctx.font = h.fontSpec('mono', 21, 700);
        const bw = Math.max(264, ctx.measureText(badRule).width + 40);
        ctx.beginPath();
        ctx.roundRect(mx - bw / 2, my - 25, bw, 50, 12);
        ctx.fillStyle = th.isLight ? '#FBF2F1' : '#241417';
        ctx.fill();
        ctx.strokeStyle = pal.danger;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = pal.danger;
        ctx.fillText(badRule, mx, my + 1);
        ctx.restore();
      }

      // 4) Safe Return Arc: Your Account -> Victim (Via Bank!)
      if (flow3P > 0.02) {
        const retStart = { x: rightNode.x + rightNode.w * 0.35, y: rightNode.y + rightNode.h + 14 };
        const retEnd = { x: leftNode.x + leftNode.w * 0.65, y: leftNode.y + leftNode.h + 14 };
        const retCp1 = { x: retStart.x - 160, y: retStart.y + 136 };
        const retCp2 = { x: retEnd.x + 160, y: retEnd.y + 136 };

        ctx.save();
        ctx.strokeStyle = pal.sage;
        ctx.lineWidth = 5.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(retStart.x, retStart.y);
        const steps = Math.max(4, Math.round(36 * flow3P));
        for (let s = 1; s <= steps; s++) {
          const u = (s / 36) * flow3P;
          const pt = cubicPoint(retStart, retCp1, retCp2, retEnd, u);
          ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();

        if (flow3P > 0.85) {
          ctx.beginPath();
          ctx.moveTo(retEnd.x + 18, retEnd.y + 4);
          ctx.lineTo(retEnd.x, retEnd.y);
          ctx.lineTo(retEnd.x + 10, retEnd.y + 20);
          ctx.stroke();
        }

        // Clean safe-return label positioned cleanly BELOW the return curve with opaque backing
        ctx.font = h.fontSpec('mono', 22, 700);
        const gw = Math.max(320, ctx.measureText(goodRule).width + 46);
        ctx.beginPath();
        ctx.roundRect(960 - gw / 2, 926, gw, 50, 12);
        ctx.fillStyle = th.isLight ? '#EDF7F2' : '#12241D';
        ctx.fill();
        ctx.strokeStyle = pal.sage;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = pal.sage;
        ctx.fillText(goodRule, 960, 952);
        ctx.restore();
      }

      // Draw the 3 Triangle Nodes on top of edges
      const drawTriNode = (box, label, sub, accent, delaySec) => {
        const nIn = h.enterBlock(t, delaySec, 0.32, 14);
        if (nIn.alpha <= 0.01) return;
        const ny = box.y + nIn.y;
        ctx.save();
        ctx.globalAlpha = intro.alpha * nIn.alpha;
        ui.drawElevatedSurface(ctx, box.x, ny, box.w, box.h, {
          theme: th.isLight,
          radius: 22,
          shadowStrength: 1.25,
          borderColor: accent,
          borderWidth: 2,
          accentBarColor: accent,
          accentBarWidth: 7,
        });
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const lFs = h.fitFontSize(label, box.w - 64, 38, 26, 700, 'display');
        ctx.font = h.fontSpec('display', lFs, 700);
        ctx.fillStyle = pal.text;
        ctx.fillText(label, box.x + 36, ny + 66);

        ctx.font = h.fontSpec('body', 22, 500);
        ctx.fillStyle = pal.muted;
        ctx.fillText(sub, box.x + 36, ny + 118);
        ctx.restore();
      };

      drawTriNode(topNode, topLabel, topSub, pal.danger, 0.04);
      drawTriNode(leftNode, leftLabel, leftSub, pal.amber, 0.10);
      drawTriNode(rightNode, rightLabel, rightSub, pal.sage, 0.16);

      ctx.restore();
    },
  },
];
