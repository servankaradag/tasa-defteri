/**
 * Modular Custom Illustrative Scene Registry (V3.5)
 *
 * Plug in any hand-drawn story/metaphor animation without touching core templates:
 *   registerCustomScene({
 *     id: 'my_scene_id',
 *     label: 'English Label',
 *     labelTr: 'Türkçe Etiket',
 *     category: 'investigative' | 'story' | 'documentary',
 *     defaultCaption: '...',
 *     draw(ctx, rc, fx, props, t, dur, th, helpers) { ... }
 *   });
 *
 * All scenes MUST be 100% deterministic (function of t, dur, seed) — NEVER use Math.random().
 */

const SCENE_MAP = new Map();

export function registerCustomScene(def) {
  if (!def || !def.id || typeof def.draw !== 'function') {
    throw new Error('Custom scene definition requires { id, draw(ctx, rc, fx, props, t, dur, th, helpers) }');
  }
  SCENE_MAP.set(String(def.id).trim(), {
    id: String(def.id).trim(),
    label: String(def.label || def.id),
    labelTr: String(def.labelTr || def.label || def.id),
    category: String(def.category || 'story'),
    defaultCaption: String(def.defaultCaption || ''),
    defaultCaptionTr: String(def.defaultCaptionTr || def.defaultCaption || ''),
    draw: def.draw,
  });
}

export function getCustomScene(id) {
  return SCENE_MAP.get(String(id || '').trim()) || null;
}

export function listCustomScenes() {
  return Array.from(SCENE_MAP.values()).map(({ id, label, labelTr, category, defaultCaption, defaultCaptionTr }) => ({
    id,
    label,
    labelTr,
    category,
    defaultCaption,
    defaultCaptionTr,
  }));
}

// Helper: clean bottom Newsreader editorial caption inside 1920x1080 safe bounds
function drawSceneCaption(ctx, caption, yPos, th, helpers, alpha = 1) {
  const clean = helpers.cleanDisplayText(caption);
  if (!clean || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  const fs = helpers.fitFontSize(clean, 1420, 44, 26, 600, 'display');
  ctx.font = helpers.fontSpec('display', fs, 600);
  ctx.fillStyle = th.text;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(clean, 960, yPos);
  ctx.restore();
}

// ============================================================================
// STARTER SCENE 1: sms_phishing_hook (Investigation / Documentary)
// Rough.js hachure smartphone + "15 TL Kargo" SMS bubble + descending crimson
// fishing hook snagging the message + red ambient glow + concentric alert ripples.
// ============================================================================
registerCustomScene({
  id: 'sms_phishing_hook',
  label: 'SMS Phishing Hook',
  labelTr: 'SMS Oltası',
  category: 'investigative',
  defaultCaption: 'One tiny fee. One hidden hook.',
  defaultCaptionTr: 'Küçük bir ücret. Görünmeyen bir kanca.',
  draw(ctx, rc, fx, props, t, dur, th, helpers) {
    const { clamp01, lerp, enterBlock, popEmphasis, drawStroke, drawOnDrawable, boilSeed, fontSpec, seed, isTr } = helpers;
    const danger = props.accentColor || '#D93829';
    const isLight = Boolean(th.isLight);
    const ink = isLight ? '#181A1F' : '#F2EFE9';
    const subInk = isLight ? '#5A5E68' : '#9A9DA6';

    const phoneIn = enterBlock(t, 0.05, 0.45, 36);
    const phoneW = 360;
    const phoneH = 620;
    const phoneX = 960 - phoneW / 2;
    const phoneY = 215 + phoneIn.y * 0.6;

    // Hook descends from top edge down onto the SMS bubble snag point
    const hookDropP = drawStroke(t, 0.42, 0.72);
    const snagged = hookDropP >= 0.96;
    const tugOffsetY = snagged ? Math.sin((t - 1.14) * 3.8) * 5 - 4 : 0;

    // 1) Red alert ambient glow behind the hook snag zone once the hook lands
    const snagX = 960 + 28;
    const snagY = phoneY + 236 + tugOffsetY;
    if (hookDropP > 0.35) {
      const glowP = clamp01((hookDropP - 0.35) / 0.65);
      fx.drawAmbientGlow(ctx, snagX, snagY, 310, danger, 0.62 * glowP, t, { rays: 6, raySpread: 0.10 });
    }

    // 2) Hand-drawn Rough.js smartphone body with hachure shading
    ctx.save();
    ctx.globalAlpha = phoneIn.alpha;

    // Grounded soft shadow
    ctx.save();
    ctx.shadowColor = isLight ? 'rgba(20, 21, 24, 0.20)' : 'rgba(0, 0, 0, 0.50)';
    ctx.shadowBlur = 42;
    ctx.shadowOffsetY = 18;
    ctx.beginPath();
    ctx.roundRect(phoneX, phoneY, phoneW, phoneH, 42);
    ctx.fillStyle = isLight ? '#F8F5EE' : '#1B1E25';
    ctx.fill();
    ctx.restore();

    // Rough hachure bezel shading + outline
    if (rc) {
      rc.rectangle(phoneX + 4, phoneY + 4, phoneW - 8, phoneH - 8, {
        fill: isLight ? 'rgba(24, 26, 31, 0.07)' : 'rgba(242, 239, 233, 0.06)',
        fillStyle: 'hachure',
        hachureAngle: -42,
        hachureGap: 11,
        fillWeight: 1.3,
        stroke: ink,
        strokeWidth: 3.2,
        roughness: 1.35,
        seed: seed + 11,
      });
    }

    // Inner phone screen plate
    const scrX = phoneX + 24;
    const scrY = phoneY + 56;
    const scrW = phoneW - 48;
    const scrH = phoneH - 114;
    ctx.beginPath();
    ctx.roundRect(scrX, scrY, scrW, scrH, 16);
    ctx.fillStyle = isLight ? '#EFECE4' : '#12141A';
    ctx.fill();
    ctx.strokeStyle = isLight ? 'rgba(24,26,31,0.22)' : 'rgba(242,239,233,0.18)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Top speaker pill + status bar time
    ctx.beginPath();
    ctx.roundRect(960 - 44, phoneY + 24, 88, 10, 5);
    ctx.fillStyle = subInk;
    ctx.globalAlpha = phoneIn.alpha * 0.55;
    ctx.fill();
    ctx.globalAlpha = phoneIn.alpha;

    ctx.font = fontSpec('mono', 16, 600);
    ctx.fillStyle = subInk;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('09:41', scrX + 18, scrY + 24);
    ctx.textAlign = 'right';
    ctx.fillText('SMS · 1', scrX + scrW - 18, scrY + 24);

    // Subtle divider line inside phone
    ctx.fillStyle = isLight ? 'rgba(24,26,31,0.12)' : 'rgba(242,239,233,0.12)';
    ctx.fillRect(scrX + 16, scrY + 46, scrW - 32, 1.5);

    // Placeholder neutral earlier chat line
    ctx.beginPath();
    ctx.roundRect(scrX + 20, scrY + 68, 165, 36, 12);
    ctx.fillStyle = isLight ? 'rgba(24,26,31,0.08)' : 'rgba(242,239,233,0.08)';
    ctx.fill();

    // 3) Incoming phishing SMS bubble ("15 TL Kargo") — reacts to the hook tug!
    const smsPop = popEmphasis(t, 0.22, 0.42, 1.35);
    const bubW = scrW - 36;
    const bubH = 158;
    const bubX = scrX + 18;
    const bubY = scrY + 132 + tugOffsetY;

    if (smsPop.alpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = phoneIn.alpha * smsPop.alpha;
      ctx.translate(bubX + bubW / 2, bubY + bubH / 2);
      ctx.scale(0.86 + 0.14 * smsPop.p, 0.86 + 0.14 * smsPop.p);
      ctx.rotate(snagged ? Math.sin((t - 1.14) * 3.8) * 0.022 : 0);
      ctx.translate(-(bubX + bubW / 2), -(bubY + bubH / 2));

      ctx.beginPath();
      ctx.roundRect(bubX, bubY, bubW, bubH, 16);
      ctx.fillStyle = isLight ? '#FFFFFF' : '#232630';
      ctx.fill();

      if (rc) {
        rc.rectangle(bubX, bubY, bubW, bubH, {
          fill: 'rgba(217, 56, 41, 0.08)',
          fillStyle: 'hachure',
          hachureAngle: 50,
          hachureGap: 16,
          fillWeight: 1.0,
          stroke: danger,
          strokeWidth: 2.6,
          roughness: 1.15,
          seed: seed + 41,
        });
      }

      // Sender tag
      ctx.font = fontSpec('mono', 14, 600);
      ctx.fillStyle = danger;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(isTr ? 'KARGO BİLDİRİMİ' : 'DELIVERY ALERT', bubX + 18, bubY + 28);

      // Main SMS headline ("15 TL Kargo")
      const smsHeadline = helpers.cleanDisplayText(props.smsText || '15 TL Kargo');
      ctx.font = fontSpec('body', 32, 700);
      ctx.fillStyle = ink;
      ctx.fillText(smsHeadline, bubX + 18, bubY + 74);

      // Fake phishing link
      ctx.font = fontSpec('mono', 15, 500);
      ctx.fillStyle = isLight ? '#B91C1C' : '#FCA5A5';
      ctx.fillText(isTr ? 'kargo-onay.co/odeme' : 'parcel-verify.co/pay', bubX + 18, bubY + 122);

      // Underline on fake link
      ctx.strokeStyle = danger;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(bubX + 18, bubY + 134);
      ctx.lineTo(bubX + 205, bubY + 134);
      ctx.stroke();

      ctx.restore();
    }

    // Bottom home indicator bar
    ctx.beginPath();
    ctx.roundRect(960 - 52, phoneY + phoneH - 28, 104, 6, 3);
    ctx.fillStyle = subInk;
    ctx.globalAlpha = phoneIn.alpha * 0.45;
    ctx.fill();
    ctx.restore();

    // 4) Hand-drawn red fishing line + sharp fishhook descending from top to snag the SMS
    if (hookDropP > 0.01) {
      const hookTipY = lerp(55, snagY, hookDropP);
      const lineSway = Math.sin(t * 2.2) * 8 * (1 - hookDropP * 0.45);
      const hookTopX = snagX + lineSway * 0.4;

      if (rc) {
        // Fishing line (misina)
        const lineD = rc.generator.curve(
          [
            [960 + 28, 36],
            [960 + 28 + lineSway, hookTipY * 0.45],
            [hookTopX, hookTipY - 62],
          ],
          {
            stroke: danger,
            strokeWidth: 3.2,
            roughness: 0.9,
            seed: seed + 77,
          }
        );
        drawOnDrawable(ctx, rc, lineD, 1, { stroke: danger, strokeWidth: 3.2, alpha: 0.92 });

        // Fishhook eyelet + shank + curved J-hook + barb
        const eyeD = rc.generator.circle(hookTopX, hookTipY - 62, 14, {
          stroke: danger,
          strokeWidth: 3.6,
          roughness: 1.0,
          seed: boilSeed(seed + 83, t, 8),
        });
        drawOnDrawable(ctx, rc, eyeD, 1, { stroke: danger, strokeWidth: 3.6 });

        const hookCurve = rc.generator.curve(
          [
            [hookTopX, hookTipY - 54],
            [hookTopX, hookTipY - 12],
            [hookTopX + 2, hookTipY + 24],
            [hookTopX - 24, hookTipY + 34],
            [hookTopX - 44, hookTipY + 14],
            [hookTopX - 38, hookTipY - 16],
          ],
          {
            stroke: danger,
            strokeWidth: 5.5,
            roughness: 1.15,
            seed: boilSeed(seed + 91, t, 8),
          }
        );
        drawOnDrawable(ctx, rc, hookCurve, 1, { stroke: danger, strokeWidth: 5.5 });

        // Sharp barb flick
        const barb = rc.generator.line(hookTopX - 38, hookTipY - 16, hookTopX - 24, hookTipY - 4, {
          stroke: danger,
          strokeWidth: 4.5,
          roughness: 1.0,
          seed: boilSeed(seed + 97, t, 8),
        });
        drawOnDrawable(ctx, rc, barb, 1, { stroke: danger, strokeWidth: 4.5 });
      }
    }

    // 5) Concentric red hand-drawn alert ripples radiating around the snag point
    if (hookDropP > 0.65) {
      const ripAlpha = clamp01((hookDropP - 0.65) / 0.35);
      fx.drawMicroLife(
        ctx,
        rc,
        'ripple',
        { x: snagX - 115, y: snagY - 115, w: 230, h: 230 },
        t,
        seed + 131,
        { color: danger, count: 3, alpha: ripAlpha * 0.9 }
      );
    }

    // 6) Optional Newsreader caption below the phone
    const cap = props.caption !== undefined ? props.caption : (isTr ? 'Küçük bir ücret. Görünmeyen bir kanca.' : 'One tiny fee. One hidden hook.');
    drawSceneCaption(ctx, cap, 930, th, helpers, enterBlock(t, 0.32, 0.42, 14).alpha);
  },
});

// ============================================================================
// STARTER SCENE 2: cutout_lantern_roots (Paper-Cutout Story / Metaphor)
// Rough.js hachure-filled geometric cutout figure + swaying lantern & warm
// ambient glow + floating sparkles/hearts + growing roots beneath feet in
// final third of the scene.
// ============================================================================
registerCustomScene({
  id: 'cutout_lantern_roots',
  label: 'Lantern & Roots (Cutout)',
  labelTr: 'Fener ve Kökler (Kesme Kâğıt)',
  category: 'story',
  defaultCaption: 'Wherever the light steadies, roots begin to grow.',
  defaultCaptionTr: 'Işık nerede durulursa, kökler orada büyür.',
  draw(ctx, rc, fx, props, t, dur, th, helpers) {
    const { clamp01, enterBlock, drawStroke, drawOnDrawable, boilSeed, seed, isTr } = helpers;
    const isLight = Boolean(th.isLight);
    const warmAmber = props.accentColor || '#E5A93C';
    const coatColor = isLight ? '#C94F35' : '#D45C42';
    const paperSkin = isLight ? '#F8F4EA' : '#EAE4D8';
    const ink = isLight ? '#1F2127' : '#F2EFE9';
    const rootColor = isLight ? '#5E4B3B' : '#B99872';
    const rootSubColor = isLight ? '#8C6E52' : '#E5A93C';

    const figIn = enterBlock(t, 0.04, 0.45, 22);
    const groundY = 678;
    const figCx = 910;
    const sway = Math.sin(t * 2.15) * 0.13; // gentle pendulum sway for lantern

    // Compute lantern tip position so glow renders cleanly behind lantern & figure arm
    const shoulderX = figCx + 42;
    const shoulderY = groundY - 216;
    const handX = figCx + 158;
    const handY = groundY - 232 + Math.sin(t * 1.4) * 4;
    const lanternLen = 68;
    const lanternCx = handX + Math.sin(sway) * lanternLen;
    const lanternCy = handY + Math.cos(sway) * lanternLen + 26;

    ctx.save();
    ctx.globalAlpha = figIn.alpha;

    // 1) Warm breathing lantern ambient glow + subtle volumetric rays
    fx.drawAmbientGlow(ctx, lanternCx, lanternCy, 360, warmAmber, isLight ? 0.56 : 0.78, t, {
      rays: 8,
      raySpread: 0.12,
    });

    // 2) Floating micro-life sparkles / ember dots / heart doodles in upper space
    fx.drawMicroLife(
      ctx,
      rc,
      'particles',
      { x: 540, y: 120, w: 840, h: 460 },
      t,
      seed + 55,
      { color: warmAmber, count: 10, shape: 'mixed', alpha: isLight ? 0.85 : 0.92 }
    );

    // 3) Hand-drawn horizon / ground line beneath figure's feet
    const groundP = drawStroke(t, 0.06, 0.50);
    if (rc && groundP > 0.01) {
      const groundLine = rc.generator.line(480, groundY, 1440, groundY + 2, {
        stroke: isLight ? 'rgba(31, 33, 39, 0.42)' : 'rgba(242, 239, 233, 0.34)',
        strokeWidth: 2.8,
        roughness: 1.45,
        bowing: 1.1,
        seed: seed + 17,
      });
      drawOnDrawable(ctx, rc, groundLine, groundP, {
        stroke: isLight ? 'rgba(31, 33, 39, 0.42)' : 'rgba(242, 239, 233, 0.34)',
        strokeWidth: 2.8,
      });
    }

    // 4) Growing roots extending beneath the figure's feet in the final third of the scene
    const rootStart = Math.max(1.4, dur * 0.52);
    const rootDur = Math.max(0.95, dur * 0.38);
    const rootProgress = clamp01((t - rootStart) / rootDur);
    if (rootProgress > 0.01) {
      fx.drawMicroLife(
        ctx,
        rc,
        'growing_roots',
        { x: figCx - 220, y: groundY + 3, w: 440, h: 175 },
        t,
        seed + 301,
        { color: rootColor, secondaryColor: rootSubColor, progress: rootProgress, alpha: 0.95 }
      );
    }

    // 5) Geometric Paper-Cutout Figure (trapezoid coat + oval head + stick limbs)
    const bodyTopY = groundY - 246;
    const bodyBotY = groundY - 82;
    const bodyPts = [
      [figCx - 38, bodyTopY],
      [figCx + 40, bodyTopY],
      [figCx + 76, bodyBotY],
      [figCx - 74, bodyBotY],
    ];

    // Stick legs planted cleanly on groundY
    if (rc) {
      const legL = rc.generator.line(figCx - 24, bodyBotY - 2, figCx - 30, groundY, {
        stroke: ink,
        strokeWidth: 4.5,
        roughness: 1.2,
        seed: seed + 61,
      });
      const legR = rc.generator.line(figCx + 24, bodyBotY - 2, figCx + 30, groundY, {
        stroke: ink,
        strokeWidth: 4.5,
        roughness: 1.2,
        seed: seed + 63,
      });
      const footL = rc.generator.line(figCx - 30, groundY, figCx - 48, groundY, {
        stroke: ink,
        strokeWidth: 4.5,
        roughness: 1.0,
        seed: seed + 65,
      });
      const footR = rc.generator.line(figCx + 30, groundY, figCx + 50, groundY, {
        stroke: ink,
        strokeWidth: 4.5,
        roughness: 1.0,
        seed: seed + 67,
      });
      rc.draw(legL);
      rc.draw(legR);
      rc.draw(footL);
      rc.draw(footR);
    }

    // Subtle paper-cutout drop shadow behind coat
    ctx.save();
    ctx.shadowColor = isLight ? 'rgba(20, 21, 24, 0.22)' : 'rgba(0, 0, 0, 0.52)';
    ctx.shadowBlur = 24;
    ctx.shadowOffsetX = 6;
    ctx.shadowOffsetY = 10;
    ctx.beginPath();
    ctx.moveTo(bodyPts[0][0], bodyPts[0][1]);
    bodyPts.slice(1).forEach(([px, py]) => ctx.lineTo(px, py));
    ctx.closePath();
    ctx.fillStyle = isLight ? '#F2ECE0' : '#282422';
    ctx.fill();
    ctx.restore();

    // Rough.js cross-hatch / parallel hachure cutout coat
    if (rc) {
      rc.polygon(bodyPts, {
        fill: coatColor,
        fillStyle: 'cross-hatch',
        hachureAngle: -44,
        hachureGap: 7.5,
        fillWeight: 2.1,
        stroke: ink,
        strokeWidth: 3.0,
        roughness: 1.25,
        seed: seed + 71,
      });
    }

    // Left resting arm + Right extended lantern arm
    if (rc) {
      const armL = rc.generator.curve(
        [
          [figCx - 38, shoulderY],
          [figCx - 76, shoulderY + 52],
          [figCx - 60, shoulderY + 102],
        ],
        { stroke: ink, strokeWidth: 4.2, roughness: 1.2, seed: seed + 75 }
      );
      const armR = rc.generator.curve(
        [
          [shoulderX, shoulderY],
          [figCx + 104, shoulderY + 4],
          [handX, handY],
        ],
        { stroke: ink, strokeWidth: 4.2, roughness: 1.2, seed: seed + 77 }
      );
      rc.draw(armL);
      rc.draw(armR);
    }

    // Cutout Oval Head (warm paper card + minimal eyes & gentle smile)
    const headCx = figCx + 2;
    const headCy = bodyTopY - 54;
    ctx.save();
    ctx.shadowColor = isLight ? 'rgba(20, 21, 24, 0.18)' : 'rgba(0, 0, 0, 0.42)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 6;
    ctx.beginPath();
    ctx.ellipse(headCx, headCy, 44, 50, 0, 0, Math.PI * 2);
    ctx.fillStyle = paperSkin;
    ctx.fill();
    ctx.restore();

    if (rc) {
      rc.ellipse(headCx, headCy, 88, 100, {
        fill: isLight ? 'rgba(229, 169, 60, 0.08)' : 'rgba(242, 239, 233, 0.06)',
        fillStyle: 'hachure',
        hachureAngle: 35,
        hachureGap: 14,
        stroke: ink,
        strokeWidth: 2.8,
        roughness: 1.2,
        seed: seed + 81,
      });
    }

    // Minimalist eyes + calm smile (looking softly toward the lantern)
    const faceInk = '#1F2127';
    ctx.fillStyle = faceInk;
    ctx.beginPath();
    ctx.arc(headCx - 10, headCy - 6, 4.2, 0, Math.PI * 2);
    ctx.arc(headCx + 16, headCy - 6, 4.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = faceInk;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(headCx + 4, headCy + 8, 13, 0.18 * Math.PI, 0.82 * Math.PI);
    ctx.stroke();

    // 6) Swaying Hand-Drawn Lantern dangling from handX, handY
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(sway);

    // Handle string
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 34);
    ctx.stroke();

    // Lantern cap + warm glass body + base
    const lanW = 46;
    const lanH = 58;
    const lanY = 34;

    ctx.beginPath();
    ctx.roundRect(-lanW / 2, lanY + 8, lanW, lanH - 14, 8);
    ctx.fillStyle = 'rgba(255, 224, 118, 0.88)';
    ctx.fill();

    if (rc) {
      rc.polygon(
        [
          [-lanW * 0.62, lanY + 10],
          [0, lanY - 4],
          [lanW * 0.62, lanY + 10],
        ],
        {
          fill: ink,
          fillStyle: 'solid',
          stroke: ink,
          strokeWidth: 2.2,
          roughness: 1.1,
          seed: seed + 91,
        }
      );
      rc.rectangle(-lanW / 2, lanY + 10, lanW, lanH - 14, {
        stroke: ink,
        strokeWidth: 2.6,
        roughness: 1.15,
        seed: boilSeed(seed + 95, t, 8),
      });
      rc.line(-lanW * 0.58, lanY + lanH - 2, lanW * 0.58, lanY + lanH - 2, {
        stroke: ink,
        strokeWidth: 3.4,
        roughness: 1.0,
        seed: seed + 99,
      });
    }

    // Flickering warm inner candle teardrop
    const flameScale = 0.92 + 0.12 * Math.sin(t * 7.2);
    ctx.save();
    ctx.translate(0, lanY + lanH * 0.54);
    ctx.scale(flameScale, flameScale);
    ctx.fillStyle = '#FFF7D6';
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.quadraticCurveTo(9, 2, 0, 10);
    ctx.quadraticCurveTo(-9, 2, 0, -14);
    ctx.fill();
    ctx.restore();

    ctx.restore(); // end lantern sway
    ctx.restore(); // end fig alpha

    // 7) Optional Newsreader poetic caption safely below roots
    const cap = props.caption !== undefined ? props.caption : (isTr ? 'Işık nerede durulursa, kökler orada büyür.' : 'Wherever the light steadies, roots begin to grow.');
    drawSceneCaption(ctx, cap, 956, th, helpers, enterBlock(t, 0.28, 0.46, 12).alpha);
  },
});
