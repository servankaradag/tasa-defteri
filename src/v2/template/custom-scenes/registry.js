/**
 * Modular Custom Illustrative Scene Registry (V3.6 — 12 Parametric Scenes)
 *   - 7 Story & Paper-Cutout scenes (category: 'story')
 *   - 5 Documentary / Economy / Systems scenes (category: 'documentary')
 *
 * Standard interface:
 *   { id, label, labelTr, category, defaultCaption, defaultCaptionTr, defaultBadge, defaultBadgeTr, draw(ctx, rc, fx, props, t, dur, th, helpers) }
 *
 * All scenes are 100% deterministic (t, dur, seed) — NEVER use Math.random().
 * All scenes support dark_slate & newsprint themes and ProRes 4444 transparent alpha [0,0,0,0].
 */

import { V37_DOCUMENTARY_PACK } from './v37-documentary-pack.js';
import { V38_PACK_B_EVERGREEN } from './v37-pack-b-evergreen.js';
import { V42_PACK_C_CHRONOLOGY_FINANCE } from './v42-pack-c-chronology-finance.js';
import { V44_PACK_D_UNIVERSAL_INFOGRAPHICS } from './v44-pack-d-universal-infographics.js';
import { V45_PACK_E_HIGH_IMPACT_VISUALS } from './v45-pack-e-high-impact-visuals.js';

const SCENE_MAP = new Map();

export function registerCustomScene(def) {
  if (!def || !def.id || typeof def.draw !== 'function') {
    throw new Error('Custom scene definition requires { id, draw(ctx, rc, fx, props, t, dur, th, helpers) }');
  }
  const cat = def.category === 'documentary' ? 'documentary' : 'story';
  const genres = Array.isArray(def.genres) && def.genres.length > 0
    ? def.genres.map((g) => String(g).toLowerCase())
    : [cat];
  SCENE_MAP.set(String(def.id).trim(), {
    id: String(def.id).trim(),
    label: String(def.label || def.id),
    labelTr: String(def.labelTr || def.label || def.id),
    category: cat,
    genres,
    defaultCaption: String(def.defaultCaption || ''),
    defaultCaptionTr: String(def.defaultCaptionTr || def.defaultCaption || ''),
    defaultBadge: String(def.defaultBadge || ''),
    defaultBadgeTr: String(def.defaultBadgeTr || def.defaultBadge || ''),
    meta: def.meta || null,
    draw: def.draw,
  });
}

export function registerCustomScenePack(packDefs = []) {
  if (!Array.isArray(packDefs)) return 0;
  let count = 0;
  for (const def of packDefs) {
    if (def && def.id && typeof def.draw === 'function') {
      registerCustomScene(def);
      count++;
    }
  }
  return count;
}

export function getCustomScene(id) {
  return SCENE_MAP.get(String(id || '').trim()) || null;
}

export function listCustomScenes() {
  return Array.from(SCENE_MAP.values()).map(
    ({ id, label, labelTr, category, genres, defaultCaption, defaultCaptionTr, defaultBadge, defaultBadgeTr }) => ({
      id,
      label,
      labelTr,
      category,
      genres,
      defaultCaption,
      defaultCaptionTr,
      defaultBadge,
      defaultBadgeTr,
    })
  );
}

// ============================================================================
// SHARED SCENE HELPERS (Caption, Top Badge Pill, Mini Cutout Figure)
// ============================================================================

function fmtText(text, helpers) {
  let raw = String(text || '');
  // V4.0.2: Strip lone unmatched double quotes so no custom scene displays a broken open quote ("Ya iyi)
  if ((raw.match(/"/g) || []).length % 2 === 1) raw = raw.replace(/"/g, '');
  if ((raw.match(/“/g) || []).length !== (raw.match(/”/g) || []).length) raw = raw.replace(/[“”]/g, '');
  const clean = helpers.cleanDisplayText(raw);
  if (!clean) return '';
  return typeof helpers.formatNumbersInText === 'function'
    ? helpers.formatNumbersInText(clean, helpers.isTr ? 'tr' : 'en')
    : clean;
}

function capitalizeCaptionStart(text, isTr = false) {
  const s = String(text || '').trim();
  if (!s) return '';
  return s.replace(/^([^a-zA-ZçğıöşüÇĞİÖŞÜ]*)([a-zçğıöşü])/, (_, pre, ch) => {
    const loc = isTr || /[çğıöşüÇĞİÖŞÜ]/.test(s) ? 'tr-TR' : 'en-US';
    return `${pre}${ch.toLocaleUpperCase(loc)}`;
  });
}

function drawSceneCaption(ctx, caption, yPos, th, helpers, alpha = 1) {
  // V4.1 Clean Canvas: Infographic bottom captions are OFF by default (showInfographicCaption: false)
  if (helpers?.showInfographicCaption !== true) return;
  const clean = capitalizeCaptionStart(fmtText(caption, helpers), helpers.isTr);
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

function drawTopBadgePill(ctx, text, yPos, th, helpers, color = null, alpha = 1) {
  // V4.1 Clean Canvas: Artificial top slide pills are OFF by default (showTopBadges: false)
  if (helpers?.showTopBadges !== true) return;
  const clean = fmtText(text, helpers);
  if (!clean || alpha <= 0.01) return;
  const upper = clean.toLocaleUpperCase(helpers.isTr ? 'tr-TR' : 'en-US');
  const accent = color || th.accent;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = helpers.fontSpec('mono', 20, 600);
  const pw = Math.min(540, Math.max(140, ctx.measureText(upper).width + 48));
  ctx.beginPath();
  ctx.roundRect(960 - pw / 2, yPos - 22, pw, 44, 999);
  ctx.fillStyle = th.badgeFill || (th.isLight ? 'rgba(20,21,24,0.06)' : 'rgba(229,169,60,0.12)');
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(upper, 960, yPos + 1);
  ctx.restore();
}

function drawCutoutFigure(ctx, rc, { cx, groundY, scale = 1, coatColor = '#C94F35', ink = '#1F2127', paperSkin = '#F8F4EA', facing = 1, seated = false, seed = 71, isLight = true }) {
  ctx.save();
  ctx.translate(cx, groundY);
  ctx.scale(scale, scale);

  const bodyBotY = seated ? -68 : -82;
  const bodyTopY = seated ? -210 : -246;
  const bodyPts = [
    [-36, bodyTopY],
    [38, bodyTopY],
    [68, bodyBotY],
    [-66, bodyBotY],
  ];

  if (rc) {
    if (!seated) {
      rc.draw(rc.generator.line(-22, bodyBotY - 2, -28, 0, { stroke: ink, strokeWidth: 4.4, roughness: 1.15, seed: seed + 1 }));
      rc.draw(rc.generator.line(22, bodyBotY - 2, 28, 0, { stroke: ink, strokeWidth: 4.4, roughness: 1.15, seed: seed + 3 }));
      rc.draw(rc.generator.line(-28, 0, -44, 0, { stroke: ink, strokeWidth: 4.4, roughness: 1.0, seed: seed + 5 }));
      rc.draw(rc.generator.line(28, 0, 44, 0, { stroke: ink, strokeWidth: 4.4, roughness: 1.0, seed: seed + 7 }));
    } else {
      rc.draw(rc.generator.line(facing * 18, bodyBotY, facing * 58, bodyBotY + 12, { stroke: ink, strokeWidth: 4.4, roughness: 1.1, seed: seed + 9 }));
      rc.draw(rc.generator.line(facing * 58, bodyBotY + 12, facing * 62, 0, { stroke: ink, strokeWidth: 4.4, roughness: 1.1, seed: seed + 11 }));
    }
  }

  // Cutout drop shadow
  ctx.save();
  ctx.shadowColor = isLight ? 'rgba(20,21,24,0.20)' : 'rgba(0,0,0,0.48)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetX = 4;
  ctx.shadowOffsetY = 8;
  ctx.beginPath();
  ctx.moveTo(bodyPts[0][0], bodyPts[0][1]);
  bodyPts.slice(1).forEach(([px, py]) => ctx.lineTo(px, py));
  ctx.closePath();
  ctx.fillStyle = isLight ? '#F2ECE0' : '#282422';
  ctx.fill();
  ctx.restore();

  if (rc) {
    rc.polygon(bodyPts, {
      fill: coatColor,
      fillStyle: 'cross-hatch',
      hachureAngle: facing > 0 ? -44 : 44,
      hachureGap: 7.5,
      fillWeight: 2.0,
      stroke: ink,
      strokeWidth: 3.0,
      roughness: 1.2,
      seed: seed + 15,
    });
  }

  // Oval head
  const headCy = bodyTopY - 50;
  ctx.save();
  ctx.shadowColor = isLight ? 'rgba(20,21,24,0.16)' : 'rgba(0,0,0,0.40)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 5;
  ctx.beginPath();
  ctx.ellipse(0, headCy, 40, 46, 0, 0, Math.PI * 2);
  ctx.fillStyle = paperSkin;
  ctx.fill();
  ctx.restore();

  if (rc) {
    rc.ellipse(0, headCy, 80, 92, {
      fill: isLight ? 'rgba(229,169,60,0.07)' : 'rgba(242,239,233,0.05)',
      fillStyle: 'hachure',
      hachureAngle: 35,
      hachureGap: 14,
      stroke: ink,
      strokeWidth: 2.7,
      roughness: 1.15,
      seed: seed + 21,
    });
  }

  // Eyes & gentle smile
  const faceInk = '#1F2127';
  const eyeShift = facing * 6;
  ctx.fillStyle = faceInk;
  ctx.beginPath();
  ctx.arc(eyeShift - 11, headCy - 6, 3.8, 0, Math.PI * 2);
  ctx.arc(eyeShift + 11, headCy - 6, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = faceInk;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(eyeShift, headCy + 7, 11, 0.18 * Math.PI, 0.82 * Math.PI);
  ctx.stroke();

  ctx.restore();
}

// ============================================================================
// A) STORY & PAPER-CUTOUT CATEGORY (7 SCENES)
// ============================================================================

// 1. cutout_lantern_roots (Upgraded with optional badgeText)
registerCustomScene({
  id: 'cutout_lantern_roots',
  label: 'Lantern & Roots',
  labelTr: 'Fener ve Kökler',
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
    const sway = Math.sin(t * 2.15) * 0.13;

    const shoulderX = figCx + 42;
    const shoulderY = groundY - 216;
    const handX = figCx + 158;
    const handY = groundY - 232 + Math.sin(t * 1.4) * 4;
    const lanternLen = 68;
    const lanternCx = handX + Math.sin(sway) * lanternLen;
    const lanternCy = handY + Math.cos(sway) * lanternLen + 26;

    if (props.badgeText) {
      drawTopBadgePill(ctx, props.badgeText, 126, th, helpers, warmAmber, figIn.alpha);
    }

    ctx.save();
    ctx.globalAlpha = figIn.alpha;

    fx.drawAmbientGlow(ctx, lanternCx, lanternCy, 360, warmAmber, isLight ? 0.56 : 0.78, t, {
      rays: 8,
      raySpread: 0.12,
    });

    fx.drawMicroLife(ctx, rc, 'particles', { x: 540, y: 120, w: 840, h: 460 }, t, seed + 55, {
      color: warmAmber,
      count: 10,
      shape: 'mixed',
      alpha: isLight ? 0.85 : 0.92,
    });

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

    const rootStart = Math.max(1.4, dur * 0.52);
    const rootDur = Math.max(0.95, dur * 0.38);
    const rootProgress = clamp01((t - rootStart) / rootDur);
    if (rootProgress > 0.01) {
      fx.drawMicroLife(ctx, rc, 'growing_roots', { x: figCx - 220, y: groundY + 3, w: 440, h: 175 }, t, seed + 301, {
        color: rootColor,
        secondaryColor: rootSubColor,
        progress: rootProgress,
        alpha: 0.95,
      });
    }

    drawCutoutFigure(ctx, rc, { cx: figCx, groundY, scale: 1.0, coatColor, ink, paperSkin, facing: 1, seated: false, seed: seed + 71, isLight });

    if (rc) {
      rc.draw(rc.generator.curve([[figCx - 38, shoulderY], [figCx - 76, shoulderY + 52], [figCx - 60, shoulderY + 102]], { stroke: ink, strokeWidth: 4.2, roughness: 1.2, seed: seed + 75 }));
      rc.draw(rc.generator.curve([[shoulderX, shoulderY], [figCx + 104, shoulderY + 4], [handX, handY]], { stroke: ink, strokeWidth: 4.2, roughness: 1.2, seed: seed + 77 }));
    }

    // Swaying lantern
    ctx.save();
    ctx.translate(handX, handY);
    ctx.rotate(sway);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 34);
    ctx.stroke();

    const lanW = 46;
    const lanH = 58;
    const lanY = 34;
    ctx.beginPath();
    ctx.roundRect(-lanW / 2, lanY + 8, lanW, lanH - 14, 8);
    ctx.fillStyle = 'rgba(255, 224, 118, 0.88)';
    ctx.fill();

    if (rc) {
      rc.polygon([[-lanW * 0.62, lanY + 10], [0, lanY - 4], [lanW * 0.62, lanY + 10]], { fill: ink, fillStyle: 'solid', stroke: ink, strokeWidth: 2.2, roughness: 1.1, seed: seed + 91 });
      rc.rectangle(-lanW / 2, lanY + 10, lanW, lanH - 14, { stroke: ink, strokeWidth: 2.6, roughness: 1.15, seed: boilSeed(seed + 95, t, 8) });
      rc.line(-lanW * 0.58, lanY + lanH - 2, lanW * 0.58, lanY + lanH - 2, { stroke: ink, strokeWidth: 3.4, roughness: 1.0, seed: seed + 99 });
    }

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

    ctx.restore();
    ctx.restore();

    const cap = props.caption !== undefined ? props.caption : (isTr ? 'Işık nerede durulursa, kökler orada büyür.' : 'Wherever the light steadies, roots begin to grow.');
    drawSceneCaption(ctx, cap, 956, th, helpers, enterBlock(t, 0.28, 0.46, 12).alpha);
  },
});

// 2. cutout_two_cups_table ("Same Table / Aynı Masada")
registerCustomScene({
  id: 'cutout_two_cups_table',
  label: 'Same Table (Two Cups)',
  labelTr: 'Aynı Masada',
  category: 'story',
  defaultCaption: 'Sitting back down at the same table.',
  defaultCaptionTr: 'Yorulunca da aynı masaya yeniden oturmak.',
  draw(ctx, rc, fx, props, t, dur, th, helpers) {
    const { enterBlock, drawStroke, drawOnDrawable, seed, isTr } = helpers;
    const isLight = Boolean(th.isLight);
    const warmAmber = props.accentColor || '#E5A93C';
    const ink = isLight ? '#1F2127' : '#F2EFE9';
    const paperSkin = isLight ? '#F8F4EA' : '#EAE4D8';
    const intro = enterBlock(t, 0.05, 0.45, 22);
    const groundY = 742;
    const tableY = 580;

    if (props.badgeText) {
      drawTopBadgePill(ctx, props.badgeText, 124, th, helpers, warmAmber, intro.alpha);
    }

    ctx.save();
    ctx.globalAlpha = intro.alpha;

    // Warm tabletop glow
    fx.drawAmbientGlow(ctx, 960, tableY - 30, 340, warmAmber, isLight ? 0.42 : 0.65, t, { rays: 6, raySpread: 0.15 });

    // Ground horizon
    const gp = drawStroke(t, 0.06, 0.45);
    if (rc && gp > 0.01) {
      const gl = rc.generator.line(420, groundY, 1500, groundY + 2, {
        stroke: isLight ? 'rgba(31,33,39,0.35)' : 'rgba(242,239,233,0.28)',
        strokeWidth: 2.6,
        roughness: 1.3,
        seed: seed + 13,
      });
      drawOnDrawable(ctx, rc, gl, gp, { stroke: isLight ? 'rgba(31,33,39,0.35)' : 'rgba(242,239,233,0.28)', strokeWidth: 2.6 });
    }

    // Two seated cutout figures facing each other across the table
    const leftX = 665;
    const rightX = 1255;
    drawCutoutFigure(ctx, rc, { cx: leftX, groundY, scale: 0.94, coatColor: '#C94F35', ink, paperSkin, facing: 1, seated: true, seed: seed + 41, isLight });
    drawCutoutFigure(ctx, rc, { cx: rightX, groundY, scale: 0.94, coatColor: '#3B6E8C', ink, paperSkin, facing: -1, seated: true, seed: seed + 83, isLight });

    // Minimal hand-drawn chairs behind them
    if (rc) {
      rc.line(leftX - 66, tableY - 40, leftX - 66, groundY, { stroke: ink, strokeWidth: 3.4, roughness: 1.15, seed: seed + 21 });
      rc.line(leftX - 66, groundY - 76, leftX + 24, groundY - 76, { stroke: ink, strokeWidth: 3.4, roughness: 1.15, seed: seed + 23 });
      rc.line(rightX + 66, tableY - 40, rightX + 66, groundY, { stroke: ink, strokeWidth: 3.4, roughness: 1.15, seed: seed + 25 });
      rc.line(rightX + 66, groundY - 76, rightX - 24, groundY - 76, { stroke: ink, strokeWidth: 3.4, roughness: 1.15, seed: seed + 27 });

      // Arms reaching warmly toward cups on the table
      rc.draw(rc.generator.curve([[leftX + 34, tableY - 38], [leftX + 106, tableY - 12], [848, tableY - 12]], { stroke: ink, strokeWidth: 4.0, roughness: 1.15, seed: seed + 31 }));
      rc.draw(rc.generator.curve([[rightX - 34, tableY - 38], [rightX - 106, tableY - 12], [1072, tableY - 12]], { stroke: ink, strokeWidth: 4.0, roughness: 1.15, seed: seed + 33 }));

      // Central wooden table (hachure top + legs)
      rc.rectangle(770, tableY, 380, 22, {
        fill: isLight ? '#9C6B3B' : '#8A633C',
        fillStyle: 'hachure',
        hachureAngle: -18,
        hachureGap: 6,
        stroke: ink,
        strokeWidth: 3.0,
        roughness: 1.2,
        seed: seed + 51,
      });
      rc.line(812, tableY + 22, 812, groundY, { stroke: ink, strokeWidth: 4.2, roughness: 1.1, seed: seed + 53 });
      rc.line(1108, tableY + 22, 1108, groundY, { stroke: ink, strokeWidth: 4.2, roughness: 1.1, seed: seed + 55 });
    }

    // Two ceramic cups on the table + rising steam!
    const drawCup = (cx, dir, cSeed) => {
      const cw = 44;
      const ch = 42;
      const cy = tableY - ch;
      ctx.beginPath();
      ctx.roundRect(cx - cw / 2, cy, cw, ch, [4, 4, 12, 12]);
      ctx.fillStyle = isLight ? '#FFFDF8' : '#E8E2D5';
      ctx.fill();
      if (rc) {
        rc.rectangle(cx - cw / 2, cy, cw, ch, { stroke: ink, strokeWidth: 2.6, roughness: 1.1, seed: cSeed });
        rc.arc(cx + dir * (cw / 2 + 4), cy + ch * 0.45, 18, 22, dir > 0 ? -Math.PI * 0.45 : Math.PI * 0.55, dir > 0 ? Math.PI * 0.45 : Math.PI * 1.45, false, { stroke: ink, strokeWidth: 2.6, roughness: 1.0, seed: cSeed + 3 });
      }
      fx.drawMicroLife(ctx, rc, 'steam', { x: cx - 32, y: cy - 110, w: 64, h: 104 }, t, cSeed + 19, {
        color: isLight ? 'rgba(90, 74, 58, 0.65)' : 'rgba(242, 239, 233, 0.72)',
        count: 3,
      });
    };

    drawCup(882, -1, seed + 101);
    drawCup(1038, 1, seed + 127);

    // Optional left/right subtle name tags
    if (props.tagLeft || props.tagRight) {
      ctx.font = helpers.fontSpec('mono', 18, 600);
      ctx.fillStyle = th.muted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (props.tagLeft) ctx.fillText(fmtText(props.tagLeft, helpers).toUpperCase(), leftX, groundY + 34);
      if (props.tagRight) ctx.fillText(fmtText(props.tagRight, helpers).toUpperCase(), rightX, groundY + 34);
    }

    ctx.restore();
    const cap = props.caption !== undefined ? props.caption : (isTr ? 'Yorulunca da aynı masaya yeniden oturmak.' : 'Sitting back down at the same table.');
    drawSceneCaption(ctx, cap, 932, th, helpers, enterBlock(t, 0.26, 0.45, 12).alpha);
  },
});

// 3. cutout_distance_bridge ("Distance Bridge / Mesafe Köprüsü")
registerCustomScene({
  id: 'cutout_distance_bridge',
  label: 'Distance Bridge',
  labelTr: 'Mesafe Köprüsü',
  category: 'story',
  defaultCaption: 'Miles apart, still on the same line.',
  defaultCaptionTr: 'Ekranların ucunda bile aynı çizgide.',
  draw(ctx, rc, fx, props, t, dur, th, helpers) {
    const { clamp01, enterBlock, drawStroke, drawOnDrawable, boilSeed, fontSpec, seed, isTr } = helpers;
    const isLight = Boolean(th.isLight);
    const accent = props.accentColor || '#D93829';
    const warmAmber = '#E5A93C';
    const ink = isLight ? '#1F2127' : '#F2EFE9';
    const intro = enterBlock(t, 0.04, 0.42, 20);

    if (props.badgeText) {
      drawTopBadgePill(ctx, props.badgeText, 126, th, helpers, warmAmber, intro.alpha);
    }

    const leftX = 360;
    const rightX = 1560;
    const winW = 240;
    const winH = 290;
    const winY = 390;

    ctx.save();
    ctx.globalAlpha = intro.alpha;

    // Warm window glow on both ends
    fx.drawAmbientGlow(ctx, leftX, winY + winH * 0.45, 220, warmAmber, isLight ? 0.36 : 0.56, t, { phase: 0 });
    fx.drawAmbientGlow(ctx, rightX, winY + winH * 0.45, 220, warmAmber, isLight ? 0.36 : 0.56, t, { phase: 1.8 });

    const drawWindowNode = (cx, label, s) => {
      const x = cx - winW / 2;
      ctx.save();
      ctx.shadowColor = isLight ? 'rgba(20,21,24,0.18)' : 'rgba(0,0,0,0.48)';
      ctx.shadowBlur = 28;
      ctx.shadowOffsetY = 12;
      ctx.beginPath();
      ctx.roundRect(x, winY, winW, winH, 18);
      ctx.fillStyle = isLight ? '#FAF6EE' : '#1E2129';
      ctx.fill();
      ctx.restore();

      // Inner lit glass panes
      ctx.beginPath();
      ctx.roundRect(x + 22, winY + 24, winW - 44, winH - 52, 10);
      ctx.fillStyle = isLight ? 'rgba(229,169,60,0.22)' : 'rgba(229,169,60,0.26)';
      ctx.fill();

      if (rc) {
        rc.rectangle(x, winY, winW, winH, { stroke: ink, strokeWidth: 3.0, roughness: 1.25, seed: s });
        rc.line(cx, winY + 24, cx, winY + winH - 28, { stroke: ink, strokeWidth: 2.2, roughness: 1.0, seed: s + 3 });
        rc.line(x + 22, winY + winH * 0.48, x + winW - 22, winY + winH * 0.48, { stroke: ink, strokeWidth: 2.2, roughness: 1.0, seed: s + 5 });
      }
      if (label) {
        ctx.font = fontSpec('mono', 20, 600);
        ctx.fillStyle = th.muted;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(fmtText(label, helpers).toUpperCase(), cx, winY + winH + 42);
      }
    };

    drawWindowNode(leftX, props.tagLeft || '', seed + 11);
    drawWindowNode(rightX, props.tagRight || '', seed + 31);

    // Connecting heart-signal arc drawn progressively across the distance
    const bridgeP = drawStroke(t, 0.25, 1.05);
    const arcY = winY + winH * 0.45;
    const midY = arcY - 125;
    if (rc && bridgeP > 0.01) {
      const arcD = rc.generator.curve(
        [
          [leftX + winW / 2 + 12, arcY],
          [660, midY + 12],
          [960, midY],
          [1260, midY + 12],
          [rightX - winW / 2 - 12, arcY],
        ],
        {
          stroke: accent,
          strokeWidth: 4.0,
          roughness: 1.2,
          strokeLineDash: [14, 10],
          seed: seed + 71,
        }
      );
      drawOnDrawable(ctx, rc, arcD, bridgeP, { stroke: accent, strokeWidth: 4.0 });
    }

    // Center heart beacon + ripple + floating particles once connected
    if (bridgeP > 0.45) {
      const hAlpha = clamp01((bridgeP - 0.45) / 0.45);
      const heartPulse = 1 + 0.08 * Math.sin(t * 4.2);
      fx.drawMicroLife(ctx, rc, 'ripple', { x: 960 - 110, y: midY - 110, w: 220, h: 220 }, t, seed + 109, {
        color: accent,
        count: 3,
        alpha: hAlpha * 0.85,
      });
      fx.drawMicroLife(ctx, rc, 'particles', { x: 640, y: 180, w: 640, h: 360 }, t, seed + 131, {
        color: warmAmber,
        count: 9,
        shape: 'mixed',
        alpha: hAlpha * 0.85,
      });

      ctx.save();
      ctx.globalAlpha = hAlpha;
      ctx.translate(960, midY);
      ctx.scale(heartPulse, heartPulse);
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(0, 18);
      ctx.bezierCurveTo(-28, 0, -26, -24, 0, -8);
      ctx.bezierCurveTo(26, -24, 28, 0, 0, 18);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
    const cap = props.caption !== undefined ? props.caption : (isTr ? 'Ekranların ucunda bile aynı çizgide.' : 'Miles apart, still on the same line.');
    drawSceneCaption(ctx, cap, 920, th, helpers, enterBlock(t, 0.28, 0.45, 12).alpha);
  },
});

// 4. cutout_heart_orbit ("Heart Orbit / Kalp Yörüngesi")
registerCustomScene({
  id: 'cutout_heart_orbit',
  label: 'Heart Orbit',
  labelTr: 'Kalp Yörüngesi',
  category: 'story',
  defaultCaption: 'Learning every new version of each other.',
  defaultCaptionTr: 'Birbirinin her yeni halini baştan tanımak.',
  draw(ctx, rc, fx, props, t, dur, th, helpers) {
    const { enterBlock, drawStroke, drawOnDrawable, boilSeed, seed, isTr } = helpers;
    const isLight = Boolean(th.isLight);
    const accent = props.accentColor || '#E5A93C';
    const heartCol = '#D93829';
    const ink = isLight ? '#1F2127' : '#F2EFE9';
    const intro = enterBlock(t, 0.04, 0.45, 18);
    const cx = 960;
    const cy = 485;

    if (props.badgeText) {
      drawTopBadgePill(ctx, props.badgeText, 118, th, helpers, accent, intro.alpha);
    }

    ctx.save();
    ctx.globalAlpha = intro.alpha;

    // Warm heart center glow + concentric ripples
    fx.drawAmbientGlow(ctx, cx, cy, 320, accent, isLight ? 0.42 : 0.68, t, { rays: 6, raySpread: 0.14 });
    fx.drawMicroLife(ctx, rc, 'ripple', { x: cx - 220, y: cy - 220, w: 440, h: 440 }, t, seed + 23, {
      color: accent,
      count: 3,
      alpha: 0.72,
    });

    // Outer & inner hand-drawn elliptical orbits
    const orbP = drawStroke(t, 0.08, 0.72);
    if (rc && orbP > 0.01) {
      const outerOrb = rc.generator.ellipse(cx, cy, 680, 310, {
        stroke: isLight ? 'rgba(31,33,39,0.34)' : 'rgba(242,239,233,0.28)',
        strokeWidth: 2.2,
        roughness: 1.2,
        seed: seed + 41,
      });
      drawOnDrawable(ctx, rc, outerOrb, orbP, { stroke: isLight ? 'rgba(31,33,39,0.34)' : 'rgba(242,239,233,0.28)', strokeWidth: 2.2 });
    }

    // Two interlocking minimal silhouettes/rings gently converging toward center
    const sep = 108 - Math.min(26, t * 8) + Math.sin(t * 1.4) * 5;
    const rMain = 128;
    if (rc) {
      rc.circle(cx - sep, cy, rMain * 2, {
        fill: isLight ? 'rgba(201,79,53,0.14)' : 'rgba(212,92,66,0.22)',
        fillStyle: 'hachure',
        hachureAngle: -40,
        hachureGap: 10,
        stroke: ink,
        strokeWidth: 3.0,
        roughness: 1.25,
        seed: seed + 61,
      });
      rc.circle(cx + sep, cy, rMain * 2, {
        fill: isLight ? 'rgba(229,169,60,0.16)' : 'rgba(229,169,60,0.22)',
        fillStyle: 'hachure',
        hachureAngle: 40,
        hachureGap: 10,
        stroke: ink,
        strokeWidth: 3.0,
        roughness: 1.25,
        seed: seed + 67,
      });
    }

    // Orbiting hand-drawn mini hearts & 4-point stars on the ellipse
    for (let i = 0; i < 6; i++) {
      const ang = t * 0.72 + (i * Math.PI * 2) / 6;
      const ox = cx + Math.cos(ang) * 340;
      const oy = cy + Math.sin(ang) * 155;
      ctx.save();
      ctx.translate(ox, oy);
      if (i % 2 === 0) {
        ctx.fillStyle = heartCol;
        ctx.beginPath();
        ctx.moveTo(0, 10);
        ctx.bezierCurveTo(-15, 0, -14, -13, 0, -4);
        ctx.bezierCurveTo(14, -13, 15, 0, 0, 10);
        ctx.fill();
      } else {
        ctx.strokeStyle = accent;
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(0, 11);
        ctx.moveTo(-10, 0);
        ctx.lineTo(10, 0);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Center pulse heart at intersection
    const beat = 1 + 0.09 * Math.sin(t * 4.5);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(beat, beat);
    ctx.fillStyle = heartCol;
    ctx.beginPath();
    ctx.moveTo(0, 22);
    ctx.bezierCurveTo(-34, 2, -30, -28, 0, -9);
    ctx.bezierCurveTo(30, -28, 34, 2, 0, 22);
    ctx.fill();
    ctx.restore();

    ctx.restore();
    const cap = props.caption !== undefined ? props.caption : (isTr ? 'Birbirinin her yeni halini baştan tanımak.' : 'Learning every new version of each other.');
    drawSceneCaption(ctx, cap, 926, th, helpers, enterBlock(t, 0.25, 0.45, 12).alpha);
  },
});

// 5. cutout_shared_umbrella ("Shared Umbrella / Tek Şemsiye")
registerCustomScene({
  id: 'cutout_shared_umbrella',
  label: 'Shared Umbrella',
  labelTr: 'Tek Şemsiye',
  category: 'story',
  defaultCaption: 'Standing side by side through every storm.',
  defaultCaptionTr: 'Her yağmurda aynı şemsiyenin altında.',
  draw(ctx, rc, fx, props, t, dur, th, helpers) {
    const { enterBlock, drawStroke, drawOnDrawable, seed, isTr } = helpers;
    const isLight = Boolean(th.isLight);
    const warmAmber = props.accentColor || '#E5A93C';
    const umbCol = isLight ? '#C94F35' : '#D95B43';
    const ink = isLight ? '#1F2127' : '#F2EFE9';
    const paperSkin = isLight ? '#F8F4EA' : '#EAE4D8';
    const rainCol = isLight ? 'rgba(55, 78, 104, 0.36)' : 'rgba(186, 210, 236, 0.34)';
    const intro = enterBlock(t, 0.04, 0.45, 18);
    const groundY = 748;

    if (props.badgeText) {
      drawTopBadgePill(ctx, props.badgeText, 114, th, helpers, warmAmber, intro.alpha);
    }

    ctx.save();
    ctx.globalAlpha = intro.alpha;

    // Warm shelter glow tucked cleanly under the umbrella canopy
    fx.drawAmbientGlow(ctx, 960, 480, 270, warmAmber, isLight ? 0.46 : 0.72, t, { rays: 6, raySpread: 0.16 });

    // Deterministic gentle slanted rain streaks outside the umbrella dry zone
    ctx.save();
    ctx.strokeStyle = rainCol;
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    for (let i = 0; i < 34; i++) {
      const rx = 220 + ((i * 53 + (seed % 37) * 11) % 1480);
      const phase = (t * 1.45 + (i * 0.173)) % 1;
      const ry = 90 + phase * 650;
      // Dry cone beneath umbrella canopy (cx=960, top=325, radius=245)
      if (ry > 340 && Math.abs(rx - 960) < 225) continue;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 14, ry + 34);
      ctx.stroke();
    }
    ctx.restore();

    // Ground horizon line
    const gp = drawStroke(t, 0.06, 0.45);
    if (rc && gp > 0.01) {
      const gl = rc.generator.line(440, groundY, 1480, groundY + 2, {
        stroke: isLight ? 'rgba(31,33,39,0.38)' : 'rgba(242,239,233,0.30)',
        strokeWidth: 2.8,
        roughness: 1.35,
        seed: seed + 17,
      });
      drawOnDrawable(ctx, rc, gl, gp, { stroke: isLight ? 'rgba(31,33,39,0.38)' : 'rgba(242,239,233,0.30)', strokeWidth: 2.8 });
    }

    // Two close cutout figures sharing shelter
    drawCutoutFigure(ctx, rc, { cx: 888, groundY, scale: 0.92, coatColor: '#C94F35', ink, paperSkin, facing: 1, seated: false, seed: seed + 41, isLight });
    drawCutoutFigure(ctx, rc, { cx: 1032, groundY, scale: 0.88, coatColor: '#3B6E8C', ink, paperSkin, facing: -1, seated: false, seed: seed + 61, isLight });

    // Shared umbrella handle + cross-hatched arched canopy
    const sway = Math.sin(t * 1.7) * 0.025;
    ctx.save();
    ctx.translate(960, 520);
    ctx.rotate(sway);
    ctx.translate(-960, -520);

    if (rc) {
      rc.line(960, 260, 960, 540, { stroke: ink, strokeWidth: 4.2, roughness: 1.1, seed: seed + 81 });
      rc.arc(972, 540, 24, 24, 0, Math.PI, false, { stroke: ink, strokeWidth: 4.2, roughness: 1.0, seed: seed + 83 });

      // Umbrella dome polygon approximated with smooth arc points
      const domePts = [];
      for (let k = 0; k <= 14; k++) {
        const a = Math.PI + (k / 14) * Math.PI;
        domePts.push([960 + Math.cos(a) * 245, 396 + Math.sin(a) * 138]);
      }
      rc.polygon(domePts, {
        fill: umbCol,
        fillStyle: 'cross-hatch',
        hachureAngle: -32,
        hachureGap: 8,
        fillWeight: 2.0,
        stroke: ink,
        strokeWidth: 3.2,
        roughness: 1.2,
        seed: seed + 91,
      });
    }
    ctx.restore();

    ctx.restore();
    const cap = props.caption !== undefined ? props.caption : (isTr ? 'Her yağmurda aynı şemsiyenin altında.' : 'Standing side by side through every storm.');
    drawSceneCaption(ctx, cap, 932, th, helpers, enterBlock(t, 0.25, 0.45, 12).alpha);
  },
});

// 6. cutout_calendar_wind ("Passing Days / Uçuşan Takvim")
registerCustomScene({
  id: 'cutout_calendar_wind',
  label: 'Passing Days (Calendar)',
  labelTr: 'Uçuşan Takvim',
  category: 'story',
  defaultCaption: 'Every single day still counted.',
  defaultCaptionTr: 'Her geçen gün yerini buldu.',
  defaultBadge: '5,500 DAYS',
  defaultBadgeTr: '5.500 GÜN',
  draw(ctx, rc, fx, props, t, dur, th, helpers) {
    const { clamp01, lerp, enterBlock, fontSpec, seed, isTr } = helpers;
    const isLight = Boolean(th.isLight);
    const accent = props.accentColor || '#E5A93C';
    const danger = '#D93829';
    const ink = isLight ? '#1F2127' : '#F2EFE9';
    const intro = enterBlock(t, 0.04, 0.45, 22);

    const calW = 410;
    const calH = 440;
    const calX = 560;
    const calY = 270;

    ctx.save();
    ctx.globalAlpha = intro.alpha;

    fx.drawAmbientGlow(ctx, calX + calW * 0.5, calY + calH * 0.5, 340, accent, isLight ? 0.34 : 0.54, t);

    // Calendar desk base shadow + card
    ctx.save();
    ctx.shadowColor = isLight ? 'rgba(20,21,24,0.22)' : 'rgba(0,0,0,0.52)';
    ctx.shadowBlur = 34;
    ctx.shadowOffsetY = 14;
    ctx.beginPath();
    ctx.roundRect(calX, calY, calW, calH, 20);
    ctx.fillStyle = '#F7F3EA';
    ctx.fill();
    ctx.restore();

    // Red top header band of desk calendar
    ctx.beginPath();
    ctx.roundRect(calX, calY, calW, 96, [20, 20, 0, 0]);
    ctx.fillStyle = danger;
    ctx.fill();

    if (rc) {
      rc.rectangle(calX, calY, calW, calH, { stroke: '#1F2127', strokeWidth: 3.2, roughness: 1.2, seed: seed + 11 });
      // Binding rings along top
      for (let r = 0; r < 5; r++) {
        const rx = calX + 56 + r * 74;
        rc.rectangle(rx - 8, calY - 22, 16, 44, {
          fill: isLight ? '#383C46' : '#D5D8E0',
          fillStyle: 'solid',
          stroke: '#1F2127',
          strokeWidth: 2.2,
          roughness: 1.0,
          seed: seed + 20 + r,
        });
      }
    }

    // Calendar front text (formatted badgeText in IBM Plex Mono, e.g. "5.500 GÜN")
    const badgeRaw = props.badgeText !== undefined && props.badgeText !== ''
      ? props.badgeText
      : (isTr ? '5.500 GÜN' : '5,500 DAYS');
    const badgeFormatted = fmtText(badgeRaw, helpers).toLocaleUpperCase(isTr ? 'tr-TR' : 'en-US');

    ctx.fillStyle = '#FFFFFF';
    ctx.font = fontSpec('mono', 20, 600);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fmtText(props.tagLeft || (isTr ? 'ZAMANIN İZİ' : 'DAYS PASSED'), helpers).toUpperCase(), calX + calW / 2, calY + 56);

    const bFs = helpers.fitFontSize(badgeFormatted, calW - 56, 62, 30, 600, 'mono');
    ctx.fillStyle = '#181A1F';
    ctx.font = fontSpec('mono', bFs, 600);
    ctx.fillText(badgeFormatted, calX + calW / 2, calY + 252);

    // Subtle date grid lines beneath
    ctx.strokeStyle = 'rgba(24,26,31,0.18)';
    ctx.lineWidth = 2;
    for (let row = 0; row < 2; row++) {
      ctx.beginPath();
      ctx.moveTo(calX + 54, calY + 334 + row * 38);
      ctx.lineTo(calX + calW - 54, calY + 334 + row * 38);
      ctx.stroke();
    }

    // 4 wind-blown paper sheets lifting off calendar and drifting smoothly rightward
    for (let i = 0; i < 4; i++) {
      const phase = ((t * 0.34 + i * 0.25) % 1);
      const px = lerp(calX + calW - 30, 1520, phase);
      const py = calY + 120 - Math.sin(phase * Math.PI) * (95 + i * 24) + Math.cos(t * 2.2 + i) * 14;
      const rot = lerp(-0.08, 0.42 + (i % 2 ? 0.18 : -0.22), phase);
      const alpha = Math.sin(phase * Math.PI) * 0.92;
      if (alpha <= 0.04) continue;
      const pw = lerp(128, 86, phase);
      const ph = lerp(146, 98, phase);

      ctx.save();
      ctx.globalAlpha = intro.alpha * alpha;
      ctx.translate(px, py);
      ctx.rotate(rot);
      ctx.fillStyle = '#F7F3EA';
      ctx.beginPath();
      ctx.roundRect(-pw / 2, -ph / 2, pw, ph, 8);
      ctx.fill();
      if (rc) {
        rc.rectangle(-pw / 2, -ph / 2, pw, ph, {
          fill: 'rgba(229,169,60,0.08)',
          fillStyle: 'hachure',
          hachureGap: 14,
          stroke: '#1F2127',
          strokeWidth: 2.0,
          roughness: 1.15,
          seed: seed + 140 + i * 9,
        });
      }
      ctx.fillStyle = danger;
      ctx.fillRect(-pw / 2 + 4, -ph / 2 + 4, pw - 8, 16);
      ctx.restore();
    }

    // Subtle wind breeze curves
    ctx.strokeStyle = isLight ? 'rgba(31,33,39,0.22)' : 'rgba(242,239,233,0.20)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (let w = 0; w < 2; w++) {
      const wy = 340 + w * 145 + Math.sin(t * 1.8 + w) * 8;
      ctx.beginPath();
      ctx.moveTo(1040, wy);
      ctx.bezierCurveTo(1180, wy - 28, 1320, wy + 24, 1490, wy - 8);
      ctx.stroke();
    }

    ctx.restore();
    const cap = props.caption !== undefined ? props.caption : (isTr ? 'Her geçen gün yerini buldu.' : 'Every single day still counted.');
    drawSceneCaption(ctx, cap, 916, th, helpers, enterBlock(t, 0.25, 0.45, 12).alpha);
  },
});

// 7. cutout_home_window ("Warm Window / Aynı Ev")
registerCustomScene({
  id: 'cutout_home_window',
  label: 'Warm Window (Home)',
  labelTr: 'Aynı Ev',
  category: 'story',
  defaultCaption: 'Two different kids, one warm home.',
  defaultCaptionTr: 'İki farklı çocuktan, aynı eve.',
  draw(ctx, rc, fx, props, t, dur, th, helpers) {
    const { enterBlock, drawStroke, drawOnDrawable, seed, isTr } = helpers;
    const isLight = Boolean(th.isLight);
    const warmAmber = props.accentColor || '#E5A93C';
    const roofCol = isLight ? '#B8442F' : '#C94F35';
    const ink = isLight ? '#1F2127' : '#F2EFE9';
    const intro = enterBlock(t, 0.04, 0.45, 22);
    const groundY = 735;
    const houseW = 360;
    const houseH = 260;
    const houseX = 960 - houseW / 2;
    const houseY = groundY - houseH;

    if (props.badgeText) {
      drawTopBadgePill(ctx, props.badgeText, 118, th, helpers, warmAmber, intro.alpha);
    }

    ctx.save();
    ctx.globalAlpha = intro.alpha;

    // Starry sky sparkles in upper backdrop
    fx.drawMicroLife(ctx, rc, 'particles', { x: 420, y: 110, w: 1080, h: 320 }, t, seed + 19, {
      color: warmAmber,
      count: 11,
      shape: 'star',
      alpha: isLight ? 0.65 : 0.90,
    });

    // Warm golden light beam radiating from the house window
    const winCx = 960 + 62;
    const winCy = houseY + 118;
    fx.drawAmbientGlow(ctx, winCx, winCy, 370, warmAmber, isLight ? 0.50 : 0.84, t, { rays: 8, raySpread: 0.14 });

    // Ground horizon
    const gp = drawStroke(t, 0.06, 0.45);
    if (rc && gp > 0.01) {
      const gl = rc.generator.line(420, groundY, 1500, groundY + 2, {
        stroke: isLight ? 'rgba(31,33,39,0.38)' : 'rgba(242,239,233,0.30)',
        strokeWidth: 2.8,
        roughness: 1.35,
        seed: seed + 11,
      });
      drawOnDrawable(ctx, rc, gl, gp, { stroke: isLight ? 'rgba(31,33,39,0.38)' : 'rgba(242,239,233,0.30)', strokeWidth: 2.8 });
    }

    // Chimney + gentle cozy smoke/steam
    const chimX = houseX + 262;
    const chimY = houseY - 128;
    fx.drawMicroLife(ctx, rc, 'steam', { x: chimX - 24, y: chimY - 120, w: 72, h: 115 }, t, seed + 37, {
      color: isLight ? 'rgba(60,64,72,0.45)' : 'rgba(242,239,233,0.48)',
      count: 3,
    });

    if (rc) {
      rc.rectangle(chimX, chimY, 44, 90, {
        fill: isLight ? '#575B66' : '#353944',
        fillStyle: 'hachure',
        hachureGap: 7,
        stroke: ink,
        strokeWidth: 2.6,
        roughness: 1.15,
        seed: seed + 41,
      });
    }

    // House body with soft drop shadow
    ctx.save();
    ctx.shadowColor = isLight ? 'rgba(20,21,24,0.20)' : 'rgba(0,0,0,0.50)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetY = 12;
    ctx.beginPath();
    ctx.rect(houseX, houseY, houseW, houseH);
    ctx.fillStyle = isLight ? '#F8F4EC' : '#1E2129';
    ctx.fill();
    ctx.restore();

    if (rc) {
      rc.rectangle(houseX, houseY, houseW, houseH, {
        fill: isLight ? 'rgba(31,33,39,0.05)' : 'rgba(242,239,233,0.05)',
        fillStyle: 'hachure',
        hachureAngle: -45,
        hachureGap: 12,
        stroke: ink,
        strokeWidth: 3.2,
        roughness: 1.25,
        seed: seed + 51,
      });
      // Pitched hachure roof
      rc.polygon(
        [
          [houseX - 38, houseY + 6],
          [960, houseY - 158],
          [houseX + houseW + 38, houseY + 6],
        ],
        {
          fill: roofCol,
          fillStyle: 'cross-hatch',
          hachureAngle: -35,
          hachureGap: 8,
          fillWeight: 2.1,
          stroke: ink,
          strokeWidth: 3.2,
          roughness: 1.2,
          seed: seed + 55,
        }
      );

      // Door on left side
      rc.rectangle(houseX + 54, groundY - 146, 78, 146, {
        fill: isLight ? '#8C6239' : '#6B4E33',
        fillStyle: 'hachure',
        hachureGap: 7,
        stroke: ink,
        strokeWidth: 2.8,
        roughness: 1.1,
        seed: seed + 61,
      });
    }

    // Glowing amber window on right side
    const ww = 114;
    const wh = 104;
    const wx = winCx - ww / 2;
    const wy = winCy - wh / 2;
    ctx.fillStyle = '#FFE48E';
    ctx.fillRect(wx, wy, ww, wh);
    if (rc) {
      rc.rectangle(wx, wy, ww, wh, { stroke: ink, strokeWidth: 3.0, roughness: 1.1, seed: seed + 71 });
      rc.line(winCx, wy, winCx, wy + wh, { stroke: ink, strokeWidth: 2.4, roughness: 1.0, seed: seed + 73 });
      rc.line(wx, winCy, wx + ww, winCy, { stroke: ink, strokeWidth: 2.4, roughness: 1.0, seed: seed + 75 });
    }

    ctx.restore();
    const cap = props.caption !== undefined ? props.caption : (isTr ? 'İki farklı çocuktan, aynı eve.' : 'Two different kids, one warm home.');
    drawSceneCaption(ctx, cap, 926, th, helpers, enterBlock(t, 0.25, 0.45, 12).alpha);
  },
});

// ============================================================================
// B) DOCUMENTARY, ECONOMY & SYSTEMS METAPHORS (5 SCENES)
// ============================================================================

// 8. sms_phishing_hook (V4.0 Realistic Titanium iPhone Shell + SMS Bubble + Exact Link-Snagging Hook)
registerCustomScene({
  id: 'sms_phishing_hook',
  label: 'SMS Phishing Hook',
  labelTr: 'SMS Oltası',
  category: 'documentary',
  defaultCaption: '',
  defaultCaptionTr: '',
  defaultBadge: '',
  defaultBadgeTr: '',
  draw(ctx, rc, fx, props, t, dur, th, helpers) {
    const { clamp01, lerp, enterBlock, popEmphasis, drawStroke, drawOnDrawable, boilSeed, fontSpec, seed, isTr, ui } = helpers;
    const pal = ui.getUiTheme(th);
    const danger = props.accentColor || pal.danger;
    const isLight = Boolean(th.isLight);
    const ink = pal.text;
    const subInk = pal.muted;

    // V4.0 / V4.0.2 Realistic Titanium Smartphone (500x840) on left + generous >= 110px horizontal gap before right editorial block
    const phoneIn = enterBlock(t, 0.04, 0.40, 28);
    const phoneW = 500;
    const phoneH = 840;
    const phoneX = 185;
    const phoneY = 120 + phoneIn.y * 0.5;

    const hookDropP = drawStroke(t, 0.36, 0.66);
    const snagged = hookDropP >= 0.95;
    const tugOffsetY = snagged ? Math.sin((t - 1.02) * 3.6) * 4.5 - 2.5 : 0;

    ctx.save();
    ctx.globalAlpha = phoneIn.alpha;

    const screen = ui.drawPhoneShell(ctx, phoneX, phoneY, phoneW, phoneH, {
      time: '21:42',
      batteryPct: 0.72,
      lightScreen: false,
    });

    // Inside iOS Messages header bar
    const hdrY = screen.contentTop + 14;
    const senderTag = fmtText(props.smsSender || props.tagLeft || (isTr ? 'MESAJLAR' : 'MESSAGES'), helpers)
      .toLocaleUpperCase(isTr ? 'tr-TR' : 'en-US');

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(screen.screenX, screen.screenY, screen.screenW, screen.screenH, screen.screenRadius);
    ctx.clip();

    // Messages top bar divider & contact avatar
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.fillRect(screen.screenX, screen.contentTop - 8, screen.screenW, 84);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(screen.screenX, screen.contentTop + 75, screen.screenW, 1);

    const avCx = screen.screenX + screen.screenW / 2;
    ctx.beginPath();
    ctx.arc(avCx, hdrY + 12, 20, 0, Math.PI * 2);
    ctx.fillStyle = '#2A3340';
    ctx.fill();
    ctx.font = fontSpec('mono', 16, 600);
    ctx.fillStyle = '#F3F4F6';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(senderTag.slice(0, 2), avCx, hdrY + 13);

    ctx.font = fontSpec('body', 16, 600);
    ctx.fillStyle = '#F3F4F6';
    ctx.fillText(senderTag, avCx, hdrY + 46);

    // Date separator
    ctx.font = fontSpec('body', 14, 500);
    ctx.fillStyle = '#7E8794';
    ctx.fillText(isTr ? 'Bugün 21:41' : 'Today 21:41', avCx, screen.contentTop + 102);

    // Older muted message bubble (only if explicitly provided or subtle neutral history)
    const msgX = screen.screenX + 20;
    const msgW = screen.screenW - 56;
    const prevMsgText = fmtText(props.prevMessage || '', helpers);
    const oldRes = prevMsgText
      ? ui.drawSMSBubble(ctx, msgX, screen.contentTop + 124, Math.round(msgW * 0.84), prevMsgText, {
          theme: false,
          fontSize: 17,
          time: '14:18',
        })
      : { height: 24 };

    // Phishing SMS bubble popping in below
    const smsPop = popEmphasis(t, 0.18, 0.38, 1.25);
    const bubY = screen.contentTop + 144 + oldRes.height + tugOffsetY;
    const smsHeadline = fmtText(props.title || props.badgeText || props.smsText || (isTr ? 'Yeni Mesaj' : 'New Message'), helpers);
    const smsBody = fmtText(props.smsBody || smsHeadline, helpers);
    const fakeLink = fmtText(props.smsLink || props.tagRight || '', helpers);

    let snagX = msgX + msgW - 36;
    let snagY = bubY + 178;

    if (smsPop.alpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = phoneIn.alpha * smsPop.alpha;
      ctx.translate(msgX + msgW / 2, bubY + 110);
      ctx.scale(0.90 + 0.10 * smsPop.p, 0.90 + 0.10 * smsPop.p);
      ctx.rotate(snagged ? Math.sin((t - 1.02) * 3.6) * 0.014 : 0);
      ctx.translate(-(msgX + msgW / 2), -(bubY + 110));

      const phishRes = ui.drawSMSBubble(ctx, msgX, bubY, msgW, smsBody, {
        theme: false,
        suspicious: true,
        senderTag: isTr ? 'ŞÜPHELİ BAĞLANTI' : 'SUSPICIOUS LINK',
        fontSize: 19,
        bold: false,
        maxLines: 3,
        link: fakeLink,
        time: '21:41',
      });
      if (phishRes.linkBounds) {
        // Place hook cleanly in the open margin right of the blue URL pill (ZERO overlap with SMS text!)
        snagX = Math.min(msgX + msgW - 18, phishRes.linkBounds.rightX + 34);
        snagY = phishRes.linkBounds.cy + 2;
      }
      ctx.restore();
    }

    // Subtle iOS message input bar at bottom of screen
    const inputY = screen.contentBottom - 44;
    ctx.beginPath();
    ctx.roundRect(screen.screenX + 20, inputY, screen.screenW - 40, 38, 19);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.10)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font = fontSpec('body', 15, 400);
    ctx.fillStyle = '#6B7280';
    ctx.textAlign = 'left';
    ctx.fillText(isTr ? 'Mesaj...' : 'Message...', screen.screenX + 38, inputY + 19);

    ctx.restore(); // end screen clip
    ctx.restore();

    // Subtle crimson glow at exact URL snag point
    if (hookDropP > 0.35) {
      const glowP = clamp01((hookDropP - 0.35) / 0.65);
      fx.drawAmbientGlow(ctx, snagX, snagY, 210, danger, 0.45 * glowP, t, { rays: 5, raySpread: 0.08 });
    }

    // Fishing line & hook routed cleanly along right edge of phone straight onto right edge of blue URL pill (ZERO text overlap!)
    if (hookDropP > 0.01) {
      const hookTipY = lerp(48, snagY, hookDropP);
      const lineAnchorX = phoneX + phoneW + 30;
      const lineSway = Math.sin(t * 2.2) * 7 * (1 - hookDropP * 0.5);
      const hookTopX = lerp(lineAnchorX, snagX + 28, hookDropP);
      if (rc) {
        const lineD = rc.generator.curve(
          [[lineAnchorX, 20], [lineAnchorX + lineSway, hookTipY * 0.55], [hookTopX, hookTipY - 40]],
          { stroke: danger, strokeWidth: 3.2, roughness: 0.85, seed: seed + 77 }
        );
        drawOnDrawable(ctx, rc, lineD, 1, { stroke: danger, strokeWidth: 3.2, alpha: 0.92 });
        const eyeD = rc.generator.circle(hookTopX, hookTipY - 40, 14, { stroke: danger, strokeWidth: 3.4, roughness: 0.95, seed: boilSeed(seed + 83, t, 8) });
        drawOnDrawable(ctx, rc, eyeD, 1, { stroke: danger, strokeWidth: 3.4 });
        const hookCurve = rc.generator.curve(
          [[hookTopX, hookTipY - 32], [hookTopX, hookTipY - 2], [hookTopX - 6, hookTipY + 22], [hookTopX - 28, hookTipY + 26], [hookTopX - 42, hookTipY + 8], [hookTopX - 34, hookTipY - 10]],
          { stroke: danger, strokeWidth: 5.2, roughness: 1.05, seed: boilSeed(seed + 91, t, 8) }
        );
        drawOnDrawable(ctx, rc, hookCurve, 1, { stroke: danger, strokeWidth: 5.2 });
        const barb = rc.generator.line(hookTopX - 34, hookTipY - 10, hookTopX - 21, hookTipY + 1, { stroke: danger, strokeWidth: 4.0, roughness: 0.95, seed: boilSeed(seed + 97, t, 8) });
        drawOnDrawable(ctx, rc, barb, 1, { stroke: danger, strokeWidth: 4.0 });
      }
    }

    if (hookDropP > 0.65) {
      const ripAlpha = clamp01((hookDropP - 0.65) / 0.35);
      fx.drawMicroLife(ctx, rc, 'ripple', { x: snagX - 84, y: snagY - 84, w: 168, h: 168 }, t, seed + 131, { color: danger, count: 2, alpha: ripAlpha * 0.72 });
    }

    // Right-side clean frameless editorial message block (guaranteed >= 110px clearance from phone/hook!)
    const rightIn = enterBlock(t, 0.16, 0.40, 22);
    const rx = 884;
    const maxRw = 856;
    const cap = props.caption !== undefined && props.caption !== ''
      ? props.caption
      : (isTr ? 'Küçük bir ücret. Görünmeyen bir kanca.' : 'One tiny fee. One hidden hook.');
    const cleanCap = capitalizeCaptionStart(fmtText(cap, helpers), isTr);

    ctx.save();
    ctx.globalAlpha = rightIn.alpha;
    ctx.fillStyle = danger;
    ctx.beginPath();
    ctx.roundRect(rx - 32, 326 + rightIn.y, 7, 360, 4);
    ctx.fill();

    const showPill = helpers.showTopBadges === true;
    if (showPill) {
      ui.drawStatusPill(ctx, rx, 354 + rightIn.y, isTr ? 'OLTALAMA MEKANİZMASI' : 'PHISHING MECHANISM', {
        theme: isLight,
        variant: 'danger',
        fontSize: 18,
        pulseT: t,
      });
    }

    const capWords = cleanCap.split(/\s+/).filter(Boolean);
    const capFs = cleanCap.length > 52 ? 68 : 80;
    ctx.font = fontSpec('display', capFs, 700);
    const capLines = [];
    let curLine = capWords[0] || '';
    for (let i = 1; i < capWords.length; i++) {
      const test = `${curLine} ${capWords[i]}`;
      if (ctx.measureText(test).width <= maxRw) curLine = test;
      else { capLines.push(curLine); curLine = capWords[i]; }
    }
    if (curLine) capLines.push(curLine);
    const headlineStartY = showPill ? 456 : 426;
    ctx.fillStyle = ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    capLines.slice(0, 3).forEach((ln, li) => {
      ctx.fillText(ln, rx, headlineStartY + li * Math.round(capFs * 1.24) + rightIn.y);
    });

    ctx.font = fontSpec('body', 34, 500);
    ctx.fillStyle = subInk;
    ctx.fillText(
      isTr ? 'Tek bir tıklama sahte ödeme ekranına götürür.' : 'One tap pulls you straight into a cloned checkout.',
      rx,
      headlineStartY + 32 + Math.min(3, capLines.length) * Math.round(capFs * 1.24) + rightIn.y
    );
    ctx.restore();
  },
});

// 9. leaking_pipe_money ("Leaking Pipe / Para Sızdıran Boru")
registerCustomScene({
  id: 'leaking_pipe_money',
  label: 'Leaking Money Pipe',
  labelTr: 'Para Sızdıran Boru',
  category: 'documentary',
  defaultCaption: 'Where the margin quietly leaks away.',
  defaultCaptionTr: 'Kazancın sessizce sızdığı çatlaklar.',
  draw(ctx, rc, fx, props, t, dur, th, helpers) {
    const { lerp, enterBlock, fontSpec, seed, isTr } = helpers;
    const isLight = Boolean(th.isLight);
    const danger = props.accentColor || '#D93829';
    const amber = '#E5A93C';
    const ink = isLight ? '#1F2127' : '#F2EFE9';
    const intro = enterBlock(t, 0.04, 0.45, 20);

    if (props.badgeText) {
      drawTopBadgePill(ctx, props.badgeText, 122, th, helpers, danger, intro.alpha);
    }

    const pipeX = 430;
    const pipeW = 1060;
    const pipeY = 390;
    const pipeH = 112;
    const cracks = [670, 960, 1240];

    ctx.save();
    ctx.globalAlpha = intro.alpha;

    // Subtle red leak glow under center crack
    fx.drawAmbientGlow(ctx, 960, 620, 260, danger, isLight ? 0.28 : 0.46, t);

    // Pipe body + flange collars
    ctx.fillStyle = isLight ? '#E7E2D8' : '#252932';
    ctx.fillRect(pipeX, pipeY, pipeW, pipeH);
    if (rc) {
      rc.rectangle(pipeX, pipeY, pipeW, pipeH, {
        fill: isLight ? 'rgba(31,33,39,0.08)' : 'rgba(242,239,233,0.07)',
        fillStyle: 'hachure',
        hachureAngle: -45,
        hachureGap: 11,
        stroke: ink,
        strokeWidth: 3.4,
        roughness: 1.25,
        seed: seed + 11,
      });
      // Left & right pipe flanges
      rc.rectangle(pipeX - 18, pipeY - 18, 28, pipeH + 36, { fill: isLight ? '#D4CFC3' : '#353A46', fillStyle: 'solid', stroke: ink, strokeWidth: 3.0, roughness: 1.1, seed: seed + 15 });
      rc.rectangle(pipeX + pipeW - 10, pipeY - 18, 28, pipeH + 36, { fill: isLight ? '#D4CFC3' : '#353A46', fillStyle: 'solid', stroke: ink, strokeWidth: 3.0, roughness: 1.1, seed: seed + 17 });
    }

    // Internal moving flow dots shrinking from left to right
    for (let i = 0; i < 8; i++) {
      const p = (t * 0.42 + i / 8) % 1;
      const fxX = lerp(pipeX + 26, pipeX + pipeW - 26, p);
      const r = lerp(13, 6.5, p);
      ctx.fillStyle = amber;
      ctx.globalAlpha = intro.alpha * 0.85;
      ctx.beginPath();
      ctx.arc(fxX, pipeY + pipeH / 2, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = intro.alpha;

    // 3 cracks + animated dripping red/amber leaks + splash ripples
    cracks.forEach((cx, idx) => {
      if (rc) {
        rc.path(`M ${cx - 8} ${pipeY + pipeH} L ${cx + 2} ${pipeY + pipeH - 28} L ${cx + 12} ${pipeY + pipeH - 12} L ${cx + 6} ${pipeY + pipeH}`, {
          stroke: danger,
          strokeWidth: 3.2,
          roughness: 1.0,
          seed: seed + 41 + idx * 7,
        });
      }
      for (let d = 0; d < 2; d++) {
        const dp = (t * 0.95 + idx * 0.31 + d * 0.5) % 1;
        const dy = lerp(pipeY + pipeH + 8, 748, dp * dp);
        const dropAlpha = dp < 0.88 ? 0.95 : (1 - dp) / 0.12;
        ctx.save();
        ctx.globalAlpha = intro.alpha * dropAlpha;
        ctx.fillStyle = d === 0 ? danger : amber;
        ctx.beginPath();
        ctx.moveTo(cx, dy - 16);
        ctx.quadraticCurveTo(cx + 12, dy + 4, cx, dy + 14);
        ctx.quadraticCurveTo(cx - 12, dy + 4, cx, dy - 16);
        ctx.fill();
        ctx.restore();
      }
      // Small puddle ellipse at bottom
      if (rc) {
        const puddleW = 68 + Math.sin(t * 3 + idx) * 8;
        rc.ellipse(cx, 762, puddleW, 14, {
          fill: 'rgba(217, 56, 41, 0.28)',
          fillStyle: 'solid',
          stroke: danger,
          strokeWidth: 1.8,
          roughness: 1.1,
          seed: seed + 81 + idx,
        });
      }
    });

    // Left Input Box (tagLeft) & Right Smaller Output Box (tagRight)
    const leftLabel = fmtText(props.tagLeft || (isTr ? '1.000 TL' : '$1,000'), helpers);
    const rightLabel = fmtText(props.tagRight || (isTr ? '620 TL' : '$620'), helpers);

    const drawFlowPill = (cx, cy, w, h, label, sub, col) => {
      ctx.beginPath();
      ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 16);
      ctx.fillStyle = th.cardFill;
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.font = fontSpec('mono', 15, 600);
      ctx.fillStyle = col;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sub, cx, cy - h * 0.24);
      const lFs = helpers.fitFontSize(label, w - 28, 34, 20, 600, 'mono');
      ctx.font = fontSpec('mono', lFs, 600);
      ctx.fillStyle = th.text;
      ctx.fillText(label, cx, cy + h * 0.16);
    };

    drawFlowPill(255, pipeY + pipeH / 2, 236, 128, leftLabel, isTr ? 'GİRİŞ' : 'INPUT', amber);
    drawFlowPill(1665, pipeY + pipeH / 2, 208, 106, rightLabel, isTr ? 'NET KALAN' : 'NET LEFT', danger);

    ctx.restore();
    const cap = props.caption !== undefined ? props.caption : (isTr ? 'Kazancın sessizce sızdığı çatlaklar.' : 'Where the margin quietly leaks away.');
    drawSceneCaption(ctx, cap, 926, th, helpers, enterBlock(t, 0.25, 0.45, 12).alpha);
  },
});

// 10. iceberg_hidden_layers (V4.5 Modern Dark Glass & Luminous Gradient Iceberg — 0 Generic Defaults!)
registerCustomScene({
  id: 'iceberg_hidden_layers',
  label: 'Hidden Iceberg',
  labelTr: 'Buzdağı',
  category: 'documentary',
  defaultCaption: '',
  defaultCaptionTr: '',
  meta: {
    pack: 'core_custom',
    useWhen: 'ONLY when sentence explicitly contrasts a tiny visible surface/bait against massive hidden danger/depth beneath.',
    requiredProps: ['surfaceLabel', 'surfaceValue', 'hiddenLayers: [string] (2-3 items)'],
    maxPerVideo: 1,
    minGapScenes: 99,
  },
  draw(ctx, rc, fx, props, t, dur, th, helpers) {
    const { enterBlock, fontSpec, fitFontSize, isTr, ui } = helpers;
    const pal = ui.getUiTheme(th);
    const isLight = Boolean(th.isLight);
    const isTransparent = Boolean(props.transparent || props.backgroundMode === 'capcut_overlay');

    const surfaceLabel = fmtText(props.surfaceLabel || props.tagLeft || '', helpers);
    const surfaceValue = fmtText(props.surfaceValue || '', helpers);
    const hiddenLayers = Array.isArray(props.hiddenLayers) && props.hiddenLayers.length >= 2
      ? props.hiddenLayers.slice(0, 3).map((x) => fmtText(typeof x === 'string' ? x : x?.label || x?.title || '', helpers)).filter(Boolean)
      : props.tagRight
        ? fmtText(props.tagRight, helpers).split(/[|,]/).map((s) => s.trim()).filter(Boolean).slice(0, 3)
        : [];
    if (!surfaceLabel && hiddenLayers.length === 0) return;

    const intro = enterBlock(t, 0.04, 0.38, 18);
    const waterY = 394;
    const bobY = Math.sin(t * 1.35) * 4;

    ctx.save();
    ctx.globalAlpha = intro.alpha;

    // Subtle deep underwater glass tint (bounded strictly inside safe area -> ProRes corners stay [0,0,0,0]!)
    if (!isTransparent) {
      const seaGrad = ctx.createLinearGradient(140, waterY, 140, 940);
      seaGrad.addColorStop(0, isLight ? 'rgba(56, 130, 184, 0.10)' : 'rgba(56, 189, 248, 0.09)');
      seaGrad.addColorStop(0.55, isLight ? 'rgba(30, 64, 108, 0.05)' : 'rgba(15, 23, 42, 0.14)');
      seaGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.beginPath();
      ctx.roundRect(140, waterY, 1640, 540, [0, 0, 28, 28]);
      ctx.fillStyle = seaGrad;
      ctx.fill();
    }

    // Modern faceted geometric iceberg (left-center at x=560 so right side holds clean glass cards!)
    const iceCx = 560;
    const tipPts = [
      [iceCx - 110, waterY + bobY],
      [iceCx - 24, 212 + bobY],
      [iceCx + 52, 276 + bobY],
      [iceCx + 114, waterY + bobY],
    ];
    const subPts = [
      [iceCx - 110, waterY + bobY],
      [iceCx - 256, 566 + bobY],
      [iceCx - 148, 792 + bobY],
      [iceCx + 18, 868 + bobY],
      [iceCx + 218, 748 + bobY],
      [iceCx + 266, 542 + bobY],
      [iceCx + 114, waterY + bobY],
    ];

    // Submerged mass with sleek deep-slate gradient + glowing facet edges
    ctx.save();
    ctx.beginPath();
    subPts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.closePath();
    const subGrad = ctx.createLinearGradient(iceCx, waterY, iceCx, 870);
    if (isLight) {
      subGrad.addColorStop(0, 'rgba(51, 88, 128, 0.34)');
      subGrad.addColorStop(1, 'rgba(20, 34, 56, 0.56)');
    } else {
      subGrad.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
      subGrad.addColorStop(0.5, 'rgba(30, 41, 59, 0.72)');
      subGrad.addColorStop(1, 'rgba(16, 20, 28, 0.90)');
    }
    ctx.fillStyle = subGrad;
    ctx.fill();
    ctx.strokeStyle = isLight ? 'rgba(30, 64, 108, 0.45)' : 'rgba(125, 211, 252, 0.36)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Subtle internal facet ridge line for crystalline depth
    ctx.beginPath();
    ctx.moveTo(iceCx - 24, waterY + bobY);
    ctx.lineTo(iceCx + 18, 868 + bobY);
    ctx.moveTo(iceCx - 256, 566 + bobY);
    ctx.lineTo(iceCx + 12, 624 + bobY);
    ctx.lineTo(iceCx + 266, 542 + bobY);
    ctx.strokeStyle = isLight ? 'rgba(255,255,255,0.22)' : 'rgba(186, 230, 253, 0.14)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.restore();

    // Above-water small bright amber-lit iceberg tip
    ctx.save();
    ctx.beginPath();
    tipPts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
    ctx.closePath();
    const tipGrad = ctx.createLinearGradient(iceCx, 212, iceCx, waterY);
    if (isLight) {
      tipGrad.addColorStop(0, '#FFFFFF');
      tipGrad.addColorStop(1, '#E2E8F0');
    } else {
      tipGrad.addColorStop(0, '#FFF7E0');
      tipGrad.addColorStop(0.55, '#FFD166');
      tipGrad.addColorStop(1, '#38BDF8');
    }
    if (!isLight) {
      ctx.shadowColor = 'rgba(255, 209, 102, 0.28)';
      ctx.shadowBlur = 18;
    }
    ctx.fillStyle = tipGrad;
    ctx.fill();
    ctx.strokeStyle = isLight ? 'rgba(217,119,6,0.65)' : '#FFD166';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();

    // Translucent luminous waterline across stage
    ctx.save();
    const wlGrad = ctx.createLinearGradient(160, waterY, 1760, waterY);
    wlGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    wlGrad.addColorStop(0.2, isLight ? 'rgba(37, 99, 235, 0.55)' : 'rgba(125, 211, 252, 0.72)');
    wlGrad.addColorStop(0.8, isLight ? 'rgba(37, 99, 235, 0.55)' : 'rgba(125, 211, 252, 0.72)');
    wlGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    if (!isLight) {
      ctx.shadowColor = 'rgba(56, 189, 248, 0.45)';
      ctx.shadowBlur = 12;
    }
    ctx.strokeStyle = wlGrad;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(160, waterY);
    ctx.lineTo(1760, waterY);
    ctx.stroke();
    ctx.restore();

    // Above-water luminous amber callout card (right side)
    const cardX = 950;
    const cardW = 810;
    if (surfaceLabel) {
      const sCardY = 188 + bobY * 0.6;
      const sCardH = 148;
      ctx.save();
      ctx.strokeStyle = isLight ? '#D97706' : '#FFD166';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(iceCx + 82, 266 + bobY);
      ctx.lineTo(cardX - 10, sCardY + sCardH / 2);
      ctx.stroke();

      ui.drawElevatedSurface(ctx, cardX, sCardY, cardW, sCardH, {
        theme: isLight,
        radius: 22,
        shadowStrength: 1.05,
        accentVariant: 'amber',
        borderWidth: 2.0,
      });

      const sMaxW = surfaceValue ? cardW - 260 : cardW - 76;
      const sFs = fitFontSize(surfaceLabel, sMaxW, 34, 22, 700, 'display');
      ctx.font = fontSpec('display', sFs, 700);
      ctx.fillStyle = pal.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(surfaceLabel, cardX + 38, sCardY + sCardH / 2);

      if (surfaceValue) {
        ctx.font = fontSpec('mono', 34, 700);
        ctx.fillStyle = isLight ? '#D97706' : '#FFD166';
        ctx.textAlign = 'right';
        ctx.fillText(surfaceValue, cardX + cardW - 38, sCardY + sCardH / 2);
      }
      ctx.restore();
    }

    // Below-water deepening 2-3 hidden danger glass cards
    const rowH = 124;
    const rowGap = 24;
    hiddenLayers.forEach((lbl, idx) => {
      const lIn = enterBlock(t, 0.22 + idx * 0.16, 0.34, 16);
      if (lIn.alpha <= 0.01) return;
      const ly = 456 + idx * (rowH + rowGap) + lIn.y;
      const isDeepest = idx === hiddenLayers.length - 1;
      const col = isDeepest ? (isLight ? '#DC2626' : '#FF6B6B') : (isLight ? '#D97706' : '#FFD166');

      ctx.save();
      ctx.globalAlpha = intro.alpha * lIn.alpha;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(iceCx + 215 - idx * 24, ly + rowH / 2);
      ctx.lineTo(cardX - 10, ly + rowH / 2);
      ctx.stroke();

      ui.drawElevatedSurface(ctx, cardX, ly, cardW, rowH, {
        theme: isLight,
        radius: 20,
        shadowStrength: 1.0,
        accentVariant: isDeepest ? 'danger' : idx === 1 ? 'amber' : 'none',
        borderWidth: isDeepest ? 2.0 : 1.5,
      });

      ctx.font = fontSpec('mono', 20, 700);
      ctx.fillStyle = col;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`0${idx + 1}`, cardX + 34, ly + rowH / 2);

      const lFs = fitFontSize(lbl, cardW - 126, 32, 22, 700, 'display');
      ctx.font = fontSpec('display', lFs, 700);
      ctx.fillStyle = isDeepest ? (isLight ? '#DC2626' : '#FFE4E6') : pal.text;
      ctx.fillText(lbl, cardX + 86, ly + rowH / 2);
      ctx.restore();
    });

    ctx.restore();
  },
});

// 11. magnifying_glass_scan ("Forensic Scan / Adli Büyüteç")
registerCustomScene({
  id: 'magnifying_glass_scan',
  label: 'Forensic Magnifier Scan',
  labelTr: 'Adli Büyüteç',
  category: 'documentary',
  defaultCaption: 'Look closely at the fine print.',
  defaultCaptionTr: 'Küçük yazılara yakından bak.',
  draw(ctx, rc, fx, props, t, dur, th, helpers) {
    const { clamp01, lerp, enterBlock, drawStroke, drawOnDrawable, boilSeed, fontSpec, seed, isTr } = helpers;
    const isLight = Boolean(th.isLight);
    const danger = props.accentColor || '#D93829';
    const ink = '#1A1C22';
    const intro = enterBlock(t, 0.04, 0.42, 20);

    const docW = 860;
    const docH = 580;
    const docX = 960 - docW / 2;
    const docY = 205;

    ctx.save();
    ctx.globalAlpha = intro.alpha;

    // Paper sheet with soft shadow
    ctx.save();
    ctx.translate(960, docY + docH / 2);
    ctx.rotate(-0.022);
    ctx.translate(-960, -(docY + docH / 2));

    ctx.save();
    ctx.shadowColor = isLight ? 'rgba(20,21,24,0.22)' : 'rgba(0,0,0,0.52)';
    ctx.shadowBlur = 38;
    ctx.shadowOffsetY = 16;
    ctx.beginPath();
    ctx.roundRect(docX, docY, docW, docH, 14);
    ctx.fillStyle = '#F6F2E8';
    ctx.fill();
    ctx.restore();

    if (rc) {
      rc.rectangle(docX, docY, docW, docH, { stroke: ink, strokeWidth: 2.8, roughness: 1.2, seed: seed + 11 });
    }

    // Header + simulated document lines
    ctx.font = fontSpec('mono', 18, 600);
    ctx.fillStyle = danger;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(fmtText(props.tagLeft || (isTr ? 'BELGE İNCELEME' : 'FORENSIC RECORD'), helpers).toUpperCase(), docX + 52, docY + 56);
    ctx.fillStyle = 'rgba(26,28,34,0.18)';
    ctx.fillRect(docX + 52, docY + 84, docW - 104, 2);

    const targetRow = 3;
    const fallbackTarget = props.caption || (isTr ? 'Kritik kayıt satırı doğrulandı' : 'Critical record line flagged');
    const targetText = fmtText(props.tagRight || fallbackTarget, helpers);
    for (let r = 0; r < 7; r++) {
      const ry = docY + 136 + r * 58;
      if (r === targetRow) {
        const tFs = helpers.fitFontSize(targetText, docW - 120, 24, 16, 600, 'mono');
        ctx.font = fontSpec('mono', tFs, 600);
        ctx.fillStyle = ink;
        ctx.fillText(targetText, docX + 52, ry);
      } else {
        const barW = 460 + ((r * 137 + seed) % 240);
        ctx.fillStyle = 'rgba(26,28,34,0.16)';
        ctx.beginPath();
        ctx.roundRect(docX + 52, ry - 8, barW, 16, 6);
        ctx.fill();
      }
    }

    // Optional red stamp in bottom right of document
    if (props.badgeText) {
      const stTxt = fmtText(props.badgeText, helpers).toLocaleUpperCase(isTr ? 'tr-TR' : 'en-US');
      const stP = drawStroke(t, 1.15, 0.35);
      if (stP > 0.01) {
        ctx.save();
        ctx.globalAlpha = intro.alpha * stP;
        ctx.translate(docX + docW - 170, docY + docH - 86);
        ctx.rotate(-0.11);
        ctx.font = fontSpec('mono', 22, 600);
        const sw = Math.max(150, ctx.measureText(stTxt).width + 36);
        ctx.strokeStyle = danger;
        ctx.lineWidth = 3.5;
        ctx.strokeRect(-sw / 2, -24, sw, 48);
        ctx.fillStyle = danger;
        ctx.textAlign = 'center';
        ctx.fillText(stTxt, 0, 1);
        ctx.restore();
      }
    }

    ctx.restore(); // end tilted document

    // Magnifying glass scans horizontally across target line then locks on!
    const scanP = clamp01(t / Math.max(0.8, Math.min(1.4, dur * 0.42)));
    const easeScan = 1 - Math.pow(1 - scanP, 3);
    const targetY = docY + 136 + targetRow * 58;
    const lensX = lerp(docX + 140, 1020, easeScan) + (scanP >= 0.98 ? Math.sin(t * 2.2) * 6 : 0);
    const lensY = targetY + Math.sin(t * 2.6) * 4;
    const lensR = 96;

    // Red circle + ripple once lens locks on target
    if (scanP > 0.72) {
      const lockP = clamp01((scanP - 0.72) / 0.28);
      fx.drawAmbientGlow(ctx, lensX, lensY, 220, danger, 0.36 * lockP, t);
      fx.drawMicroLife(ctx, rc, 'ripple', { x: lensX - 125, y: lensY - 125, w: 250, h: 250 }, t, seed + 121, {
        color: danger,
        count: 3,
        alpha: lockP * 0.85,
      });
      if (rc) {
        const ring = rc.generator.ellipse(lensX, lensY, 210, 74, {
          stroke: danger,
          strokeWidth: 4.0,
          roughness: 1.35,
          seed: boilSeed(seed + 131, t, 8),
        });
        drawOnDrawable(ctx, rc, ring, lockP, { stroke: danger, strokeWidth: 4.0 });
      }
    }

    // Magnifying glass lens + wooden handle
    ctx.save();
    ctx.fillStyle = 'rgba(255, 248, 220, 0.20)';
    ctx.beginPath();
    ctx.arc(lensX, lensY, lensR, 0, Math.PI * 2);
    ctx.fill();
    if (rc) {
      rc.circle(lensX, lensY, lensR * 2, { stroke: isLight ? '#1F2127' : '#E5A93C', strokeWidth: 5.0, roughness: 1.05, seed: seed + 91 });
      rc.line(lensX + lensR * 0.72, lensY + lensR * 0.72, lensX + lensR * 1.65, lensY + lensR * 1.65, {
        stroke: isLight ? '#1F2127' : '#E5A93C',
        strokeWidth: 11,
        roughness: 1.0,
        seed: seed + 95,
      });
    }
    // Lens glint arc
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(lensX, lensY, lensR - 16, Math.PI * 1.15, Math.PI * 1.48);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
    const cap = props.caption !== undefined ? props.caption : (isTr ? 'Küçük yazılara yakından bak.' : 'Look closely at the fine print.');
    drawSceneCaption(ctx, cap, 926, th, helpers, enterBlock(t, 0.26, 0.45, 12).alpha);
  },
});

// 12. domino_chain_trigger ("Domino Chain / Domino Etkisi")
registerCustomScene({
  id: 'domino_chain_trigger',
  label: 'Domino Chain Trigger',
  labelTr: 'Domino Etkisi',
  category: 'documentary',
  defaultCaption: 'One tiny slip triggers the whole chain.',
  defaultCaptionTr: 'Tek bir çatlak tüm zinciri devirir.',
  draw(ctx, rc, fx, props, t, dur, th, helpers) {
    const { clamp01, enterBlock, drawStroke, drawOnDrawable, fontSpec, seed, isTr } = helpers;
    const isLight = Boolean(th.isLight);
    const danger = props.accentColor || '#D93829';
    const amber = '#E5A93C';
    const ink = isLight ? '#1F2127' : '#F2EFE9';
    const intro = enterBlock(t, 0.04, 0.42, 18);
    const groundY = 720;

    if (props.badgeText) {
      drawTopBadgePill(ctx, props.badgeText, 124, th, helpers, danger, intro.alpha);
    }

    ctx.save();
    ctx.globalAlpha = intro.alpha;

    // Ground plane
    const gp = drawStroke(t, 0.05, 0.40);
    if (rc && gp > 0.01) {
      const gl = rc.generator.line(340, groundY, 1580, groundY + 2, {
        stroke: isLight ? 'rgba(31,33,39,0.42)' : 'rgba(242,239,233,0.34)',
        strokeWidth: 3.0,
        roughness: 1.3,
        seed: seed + 11,
      });
      drawOnDrawable(ctx, rc, gl, gp, { stroke: isLight ? 'rgba(31,33,39,0.42)' : 'rgba(242,239,233,0.34)', strokeWidth: 3.0 });
    }

    const count = 5;
    const domW = 68;
    const domH = 258;
    const spacing = 198;
    const startX = 960 - ((count - 1) * spacing) / 2;

    const lastStart = 0.25 + (count - 1) * 0.28;
    const lastFallP = clamp01((t - lastStart) / 0.48);
    if (lastFallP > 0.55) {
      const hitP = clamp01((lastFallP - 0.55) / 0.45);
      const impactX = startX + (count - 1) * spacing + 165;
      fx.drawAmbientGlow(ctx, impactX, groundY - 40, 260, danger, 0.55 * hitP, t);
      fx.drawMicroLife(ctx, rc, 'ripple', { x: impactX - 115, y: groundY - 135, w: 230, h: 230 }, t, seed + 201, {
        color: danger,
        count: 3,
        alpha: hitP * 0.9,
      });
    }

    for (let i = 0; i < count; i++) {
      const pivotX = startX + i * spacing + domW / 2;
      const triggerAt = 0.25 + i * 0.28;
      const fallP = clamp01((t - triggerAt) / 0.48);
      const easedFall = fallP * fallP * (3 - 2 * fallP);
      const maxAngle = i === count - 1 ? 1.32 : 0.98;
      const angle = easedFall * maxAngle;

      const isFirst = i === 0;
      const isLast = i === count - 1;
      const fillCol = isFirst ? danger : isLast ? amber : isLight ? 'rgba(31,33,39,0.12)' : 'rgba(242,239,233,0.14)';

      ctx.save();
      ctx.translate(pivotX, groundY);
      ctx.rotate(angle);

      ctx.beginPath();
      ctx.roundRect(-domW, -domH, domW, domH, 10);
      ctx.fillStyle = isFirst
        ? 'rgba(217,56,41,0.18)'
        : isLast
          ? 'rgba(229,169,60,0.22)'
          : isLight
            ? '#F7F3EA'
            : '#222630';
      ctx.fill();

      if (rc) {
        rc.rectangle(-domW, -domH, domW, domH, {
          fill: fillCol,
          fillStyle: isFirst || isLast ? 'cross-hatch' : 'hachure',
          hachureAngle: -40,
          hachureGap: 10,
          fillWeight: isFirst || isLast ? 1.8 : 1.1,
          stroke: isFirst ? danger : isLast ? amber : ink,
          strokeWidth: 3.0,
          roughness: 1.2,
          seed: seed + 51 + i * 13,
        });
      }

      // Crisp step index on domino face
      ctx.font = fontSpec('mono', 20, 600);
      ctx.fillStyle = isFirst ? danger : isLast ? amber : ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`0${i + 1}`, -domW / 2, -domH + 38);

      ctx.restore();
    }

    // Optional left trigger label & right outcome label
    if (props.tagLeft || props.tagRight) {
      ctx.font = fontSpec('mono', 19, 600);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (props.tagLeft) {
        ctx.fillStyle = danger;
        ctx.fillText(fmtText(props.tagLeft, helpers).toUpperCase(), startX, groundY + 46);
      }
      if (props.tagRight) {
        ctx.fillStyle = amber;
        ctx.fillText(fmtText(props.tagRight, helpers).toUpperCase(), startX + (count - 1) * spacing + 110, groundY + 46);
      }
    }

    ctx.restore();
    const cap = props.caption !== undefined ? props.caption : (isTr ? 'Tek bir çatlak tüm zinciri devirir.' : 'One tiny slip triggers the whole chain.');
    drawSceneCaption(ctx, cap, 926, th, helpers, enterBlock(t, 0.25, 0.45, 12).alpha);
  },
});

// Register V3.7 Modular Documentary & Systems Pack (+18 scenes -> 30 total)
registerCustomScenePack(V37_DOCUMENTARY_PACK);
// Register V3.8 Modular Pack B Evergreen Documentary & Economy Pack (+21 scenes -> 51 total)
registerCustomScenePack(V38_PACK_B_EVERGREEN);
// Register V4.2 Modular Pack C Chronology & Financial Crime Pack (+5 scenes -> 56 total)
registerCustomScenePack(V42_PACK_C_CHRONOLOGY_FINANCE);
// Register V4.4 Modular Pack D Universal Documentary Infographics (+8 scenes -> 64 total)
registerCustomScenePack(V44_PACK_D_UNIVERSAL_INFOGRAPHICS);
// Register V4.5 Modular Pack E High-Impact Universal Visuals (+17 scenes -> 81 custom + 29 core = 110 total graphics)
registerCustomScenePack(V45_PACK_E_HIGH_IMPACT_VISUALS);

// ============================================================================
// V4.5 SINGLE SOURCE OF TRUTH — LIVE DIRECTOR TEMPLATE CATALOG (110+ Graphics)
// ============================================================================
const PACK_A_IDS = new Set(V37_DOCUMENTARY_PACK.map((s) => s.id));
const PACK_B_IDS = new Set(V38_PACK_B_EVERGREEN.map((s) => s.id));
const PACK_C_IDS = new Set(V42_PACK_C_CHRONOLOGY_FINANCE.map((s) => s.id));
const PACK_D_IDS = new Set(V44_PACK_D_UNIVERSAL_INFOGRAPHICS.map((s) => s.id));
const PACK_E_IDS = new Set(V45_PACK_E_HIGH_IMPACT_VISUALS.map((s) => s.id));

const PACK_D_CATALOG_META = {
  cause_effect_chain: { useWhen: '3-step cause -> mechanism -> effect chain.', requiredProps: ['step1:{title,detail}', 'step2:{title,detail}', 'step3:{title,detail}'] },
  myth_vs_fact_split: { useWhen: 'Claim/myth vs. verified fact side-by-side.', requiredProps: ['mythTitle', 'mythPoints[]', 'factTitle', 'factPoints[]'] },
  consequence_cascade: { useWhen: 'Single trigger cascading into 3-4 severe consequences.', requiredProps: ['trigger:{title,detail}', 'effects:[{title,detail}]'] },
  spotlight_dossier_profile: { useWhen: 'Single exposed target surrounded by 3-4 evidence signals.', requiredProps: ['centerTitle', 'centerSub', 'signals:[{title,detail}]'] },
  funnel_breakdown: { useWhen: '3-4 tapering funnel/filtering stages with counts or labels.', requiredProps: ['stages:[{label,value,note}]'] },
  risk_multiplier_bars: { useWhen: '3-4 escalating vertical columns (cost, penalty, growth).', requiredProps: ['title', 'bars:[{label,value,highlight}]'] },
  decision_fork: { useWhen: 'Situation splitting into wrong trap move vs. safe reflex.', requiredProps: ['situation', 'wrongTitle', 'wrongDetail', 'rightTitle', 'rightDetail'] },
  entity_network_radar: { useWhen: 'Central hub connected to 4-5 orbital actors/entities.', requiredProps: ['hub:{title,sub}', 'nodes:[{label,sub,danger}]'] },
};

const CORE_DIRECTOR_CATALOG = [
  { id: 'rolling_counter', template: 'rolling_counter', pack: 'core', category: 'numeric', useWhen: 'Single exact spoken metric with clear subtitle/label.', requiredProps: ['toValue', 'prefix', 'suffix', 'subtitle'], maxPerVideo: 3, minGapScenes: 6 },
  { id: 'stat_grid', template: 'stat_grid', pack: 'core', category: 'numeric', useWhen: '2-4 distinct spoken numbers compared side-by-side.', requiredProps: ['items:[{label,value,prefix,suffix,highlight}]'], maxPerVideo: 3, minGapScenes: 6 },
  { id: 'bar_chart', template: 'bar_chart', pack: 'core', category: 'numeric', useWhen: '2-5 comparable spoken numeric quantities.', requiredProps: ['title', 'items:[{label,value,highlight}]'], maxPerVideo: 2, minGapScenes: 8 },
  { id: 'line_chart', template: 'line_chart', pack: 'core', category: 'numeric', useWhen: 'Explicit time-series trend with >=3 numeric points.', requiredProps: ['title', 'points:[{label,value}]'], maxPerVideo: 2, minGapScenes: 8 },
  { id: 'progress_meter', template: 'progress_meter', pack: 'core', category: 'numeric', useWhen: 'Current progress toward an explicit numeric goal.', requiredProps: ['title', 'current', 'target', 'subtitle'], maxPerVideo: 2, minGapScenes: 8 },
  { id: 'spectrum_gauge', template: 'spectrum_gauge', pack: 'core', category: 'numeric', useWhen: 'Degree/risk position between two named poles.', requiredProps: ['title', 'leftLabel', 'rightLabel', 'position'], maxPerVideo: 2, minGapScenes: 8 },
  { id: 'timeline_strip', template: 'timeline_strip', pack: 'core', category: 'process', useWhen: 'Explicit chronological dates/years/milestones.', requiredProps: ['nodes:[{year,label}]'], maxPerVideo: 2, minGapScenes: 8 },
  { id: 'process_flow', template: 'process_flow', pack: 'core', category: 'process', useWhen: '3-4 sequential workflow steps.', requiredProps: ['title', 'steps:[{label,sublabel}]'], maxPerVideo: 2, minGapScenes: 8 },
  { id: 'checklist_card', template: 'checklist_card', pack: 'core', category: 'process', useWhen: 'Short checklist of verified/rejected points.', requiredProps: ['title', 'items:[{text,status}]'], maxPerVideo: 2, minGapScenes: 8 },
  { id: 'causal_chain', template: 'causal_chain', pack: 'core', category: 'process', useWhen: 'Cause-effect sequence of 3-4 events.', requiredProps: ['title', 'events:[{label,note}]'], maxPerVideo: 2, minGapScenes: 8 },
  { id: 'fork_path', template: 'fork_path', pack: 'core', category: 'process', useWhen: 'Decision split with 2-3 branches.', requiredProps: ['prompt', 'branches:[{label,outcome}]'], maxPerVideo: 2, minGapScenes: 8 },
  { id: 'versus_split', template: 'versus_split', pack: 'core', category: 'contrast', useWhen: 'Static X vs. Y two-column comparison.', requiredProps: ['left:{heading,points[]}', 'right:{heading,points[]}'], maxPerVideo: 2, minGapScenes: 8 },
  { id: 'before_after_wipe', template: 'before_after_wipe', pack: 'core', category: 'contrast', useWhen: 'Temporal before-vs-after transformation.', requiredProps: ['before:{label,detail}', 'after:{label,detail}'], maxPerVideo: 2, minGapScenes: 8 },
  { id: 'claim_autopsy', template: 'claim_autopsy', pack: 'core', category: 'evidence', useWhen: 'Dissecting a hype claim or myth with verdicts.', requiredProps: ['claim', 'parts:[{text,verdict,note}]'], maxPerVideo: 2, minGapScenes: 8 },
  { id: 'evidence_board', template: 'evidence_board', pack: 'core', category: 'evidence', useWhen: 'Connecting >=2 explicit distinct clues/entities (NEVER generic placeholders).', requiredProps: ['title', 'nodes:[{id,label,note}]', 'links:[{from,to}]'], maxPerVideo: 2, minGapScenes: 8 },
  { id: 'document_forensics', template: 'document_forensics', pack: 'core', category: 'evidence', useWhen: 'Document/log/clause excerpt (>=5 words, real document context ONLY).', requiredProps: ['title', 'lines[]', 'marks[]'], maxPerVideo: 2, minGapScenes: 8 },
  { id: 'system_map', template: 'system_map', pack: 'core', category: 'systems', useWhen: 'Technical/data architecture components and flows.', requiredProps: ['title', 'nodes[]', 'flows[]'], maxPerVideo: 2, minGapScenes: 8 },
  { id: 'layer_peel', template: 'layer_peel', pack: 'core', category: 'systems', useWhen: 'Peeling outer surface layers to reveal core truth (max 1).', requiredProps: ['layers:[{label,note}]', 'core:{label,note}'], maxPerVideo: 1, minGapScenes: 99 },
  { id: 'loop_cycle', template: 'loop_cycle', pack: 'core', category: 'systems', useWhen: 'Self-reinforcing cycle or repeating loop.', requiredProps: ['title', 'nodes:[{label}]'], maxPerVideo: 2, minGapScenes: 8 },
  { id: 'browser_card', template: 'browser_card', pack: 'core', category: 'ui', useWhen: 'ONLY when scene explicitly mentions a URL, domain, or web page.', requiredProps: ['url', 'title'], maxPerVideo: 2, minGapScenes: 8 },
  { id: 'social_toast', template: 'social_toast', pack: 'core', category: 'ui', useWhen: 'ONLY when scene explicitly mentions SMS, phone alert, DM, or notification.', requiredProps: ['toasts:[{app,title,subtitle}]'], maxPerVideo: 2, minGapScenes: 8 },
  { id: 'chat_thread', template: 'chat_thread', pack: 'core', category: 'ui', useWhen: 'ONLY when scene describes a chat/DM/AI prompt exchange.', requiredProps: ['header', 'messages:[{role,text}]'], maxPerVideo: 2, minGapScenes: 8 },
  { id: 'code_window', template: 'code_window', pack: 'core', category: 'ui', useWhen: 'ONLY when scene explicitly discusses code, scripts, or CLI.', requiredProps: ['filename', 'codeLines[]'], maxPerVideo: 2, minGapScenes: 8 },
  { id: 'brand_vs', template: 'brand_vs', pack: 'core', category: 'contrast', useWhen: 'ONLY when >=2 real brands are compared.', requiredProps: ['left:{brand}', 'right:{brand}'], maxPerVideo: 2, minGapScenes: 8 },
  { id: 'brand_alert_cards', template: 'brand_alert_cards', pack: 'core', category: 'contrast', useWhen: 'ONLY when 3 named brands are flagged together.', requiredProps: ['brands[]'], maxPerVideo: 1, minGapScenes: 99 },
  { id: 'headline_card', template: 'headline_card', pack: 'core', category: 'editorial', useWhen: 'Short punchy editorial thesis headline.', requiredProps: ['headline', 'highlightText'], maxPerVideo: 4, minGapScenes: 4 },
  { id: 'callout_zoom', template: 'callout_zoom', pack: 'core', category: 'editorial', useWhen: 'Zooming into one critical quoted sentence.', requiredProps: ['highlightQuote', 'highlightWord'], maxPerVideo: 3, minGapScenes: 5 },
  { id: 'quote_card', template: 'quote_card', pack: 'core', category: 'editorial', useWhen: 'Breathing editorial pull-quote (keep plain text <= 20% total).', requiredProps: ['quote', 'highlightWord'], maxPerVideo: 4, minGapScenes: 4 },
  { id: 'kinetic_beat', template: 'kinetic_beat', pack: 'core', category: 'editorial', useWhen: 'Short punchy 2-3s hook/transition ONLY (target 15-20% total, max 1 consecutive!).', requiredProps: ['text', 'highlightWord'], maxPerVideo: 12, minGapScenes: 2 },
];

export function getDirectorTemplateCatalog({ tone = 'documentary' } = {}) {
  const isAll = tone === 'all';
  const isStory = tone === 'story';
  const customEntries = Array.from(SCENE_MAP.values())
    .filter((sc) => (isAll ? true : isStory ? sc.category === 'story' : sc.category === 'documentary'))
    .map((sc) => {
      const pack = PACK_E_IDS.has(sc.id)
        ? 'pack_e'
        : PACK_D_IDS.has(sc.id)
          ? 'pack_d'
          : PACK_C_IDS.has(sc.id)
            ? 'pack_c'
            : PACK_B_IDS.has(sc.id)
              ? 'pack_b'
              : PACK_A_IDS.has(sc.id)
                ? 'pack_a'
                : 'core_custom';
      const dMeta = PACK_D_CATALOG_META[sc.id] || sc.meta || {};
      const maxPerVideo =
        dMeta.maxPerVideo ??
        (sc.id === 'timeline_chapter_stamp' || sc.id === 'numbered_step_card'
          ? 12
          : sc.id === 'iceberg_hidden_layers' || sc.id === 'triangle_scam_diagram' || sc.id === 'sms_phishing_hook'
            ? 1
            : 2);
      const minGapScenes =
        dMeta.minGapScenes ??
        (sc.id === 'timeline_chapter_stamp' || sc.id === 'numbered_step_card' ? 1 : 8);
      return {
        id: sc.id,
        template: 'custom_scene',
        pack,
        category: sc.category,
        useWhen: dMeta.useWhen || `${sc.label} (${sc.labelTr}) — populate strictly from scene text.`,
        requiredProps: Array.isArray(dMeta.requiredProps) ? dMeta.requiredProps : ['grounded scene props'],
        maxPerVideo,
        minGapScenes,
      };
    });

  return [...CORE_DIRECTOR_CATALOG, ...customEntries];
}
