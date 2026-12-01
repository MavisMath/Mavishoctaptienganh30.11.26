import React, { useEffect, useRef } from 'react';
import { useTheme } from '../context/ThemeContext';
import {
  getAtmosphereAtHour,
  computeCelestialScreenPos,
  rgbToCss,
} from '../utils/skyAtmosphere';
import { getNatureSprites, isSpriteReady } from '../utils/natureSprites';
import { drawFairyButterfly } from './ClickBurstOverlay';

function rand(min, max) {
  return min + Math.random() * (max - min);
}

// =========================================================================
// PARAMETRIC 4-LAYER LANDSCAPE GEOMETRY (Núi - Đồng cỏ - Suối - Hoa dại)
// =========================================================================

function getStreamPoint(t, w, h) {
  const yStart = h * 0.672;
  const yEnd = h * 1.03;
  const y = yStart + (yEnd - yStart) * Math.pow(t, 1.38);
  const cx =
    w * (0.5 + 0.092 * Math.sin(t * Math.PI * 1.85 + 0.35) - 0.042 * (1 - t));
  const halfWidth = w * (0.011 + 0.152 * Math.pow(t, 2.05));
  return { x: cx, y, halfWidth };
}

function getStreamAtY(y, w, h) {
  const yStart = h * 0.672;
  const yEnd = h * 1.03;
  const depth = Math.max(0, Math.min(1, (y - yStart) / Math.max(1, yEnd - yStart)));
  const t = Math.pow(depth, 1 / 1.38);
  return { t, depth, ...getStreamPoint(t, w, h) };
}

/**
 * Perspective-scaled multi-frequency sine-wave horizontal ripple distortion
 * (small & dense near the distant mountains, larger & gentler in the foreground).
 */
export function computeWaterWaveOffset(y, timeSec, depth) {
  const safeDepth = Math.max(0, Math.min(1, depth));
  const amplitude = 1.15 + Math.pow(safeDepth, 1.45) * 11.2;
  return (
    Math.sin(y * 0.08 + timeSec * 1.6) * amplitude +
    Math.cos(y * 0.03 - timeSec * 0.9) * (amplitude * 0.5)
  );
}

/**
 * Traces a silky smooth Bezier river polygon through left & right bank point arrays.
 */
function traceSmoothRiverPath(ctx, leftPts, rightPts, extraPadLeft = 0, extraPadRight = 0) {
  const n = leftPts.length;
  if (n < 2) return;

  ctx.beginPath();
  ctx.moveTo(leftPts[0].x - extraPadLeft, leftPts[0].y);
  for (let i = 1; i < n - 1; i++) {
    const p = leftPts[i];
    const next = leftPts[i + 1];
    const pad1 = extraPadLeft * (0.2 + 0.8 * (i / (n - 1)));
    const pad2 = extraPadLeft * (0.2 + 0.8 * ((i + 1) / (n - 1)));
    const midX = (p.x - pad1 + (next.x - pad2)) * 0.5;
    const midY = (p.y + next.y) * 0.5;
    ctx.quadraticCurveTo(p.x - pad1, p.y, midX, midY);
  }
  ctx.lineTo(leftPts[n - 1].x - extraPadLeft, leftPts[n - 1].y);

  // Connect across foreground bottom to right bank
  ctx.lineTo(rightPts[n - 1].x + extraPadRight, rightPts[n - 1].y);
  for (let i = n - 2; i >= 1; i--) {
    const p = rightPts[i];
    const prev = rightPts[i - 1];
    const pad1 = extraPadRight * (0.2 + 0.8 * (i / (n - 1)));
    const pad2 = extraPadRight * (0.2 + 0.8 * ((i - 1) / (n - 1)));
    const midX = (p.x + pad1 + (prev.x + pad2)) * 0.5;
    const midY = (p.y + prev.y) * 0.5;
    ctx.quadraticCurveTo(p.x + pad1, p.y, midX, midY);
  }
  ctx.lineTo(rightPts[0].x + extraPadRight, rightPts[0].y);
  ctx.closePath();
}

function getFarMountainY(xRatio, h) {
  const wave =
    Math.sin(xRatio * Math.PI * 2.1 + 0.4) * 0.042 +
    Math.sin(xRatio * Math.PI * 4.7 + 1.3) * 0.022 +
    Math.cos(xRatio * Math.PI * 8.5 + 0.2) * 0.009;
  return h * (0.585 - wave);
}

function getMidMountainY(xRatio, h) {
  const valleyDip = Math.exp(-Math.pow((xRatio - 0.5) / 0.22, 2)) * 0.048;
  const wave =
    Math.sin(xRatio * Math.PI * 2.6 + 2.1) * 0.036 +
    Math.cos(xRatio * Math.PI * 5.8 + 0.7) * 0.017;
  return h * (0.642 - wave + valleyDip);
}

function getBackHillY(xRatio, h) {
  const valleyDip = Math.exp(-Math.pow((xRatio - 0.5) / 0.26, 2)) * 0.042;
  const wave =
    Math.sin(xRatio * Math.PI * 1.8 + 0.9) * 0.028 +
    Math.cos(xRatio * Math.PI * 3.7 + 2.4) * 0.012;
  return h * (0.708 - wave + valleyDip);
}

function getFrontHillY(xRatio, h) {
  const valleyDip = Math.exp(-Math.pow((xRatio - 0.52) / 0.28, 2)) * 0.048;
  const wave =
    Math.sin(xRatio * Math.PI * 1.5 - 0.4) * 0.025 +
    Math.sin(xRatio * Math.PI * 3.2 + 1.8) * 0.01;
  return h * (0.768 - wave + valleyDip);
}

// =========================================================================
// ENTITY POOL INITIALIZATION (Airy & clean normal mode; lush in Zen Mode)
// =========================================================================

function createEntities(w, h) {
  // 1. Crisp Night Stars (92 normal / 150 Zen)
  const stars = Array.from({ length: 150 }, () => ({
    xNorm: Math.random(),
    yNorm: rand(0.02, 0.57),
    r: rand(0.85, 2.35),
    sparkle: Math.random() < 0.3,
    phase: rand(0, Math.PI * 2),
    speed: rand(0.9, 2.5),
    tint:
      Math.random() < 0.24
        ? '#FFEBA8'
        : Math.random() < 0.16
          ? '#FFDDF0'
          : '#F7FAFF',
  }));

  // 2. Creamy Bright Layered Cumulus Clouds (6 normal / 10 Zen)
  const clouds = Array.from({ length: 10 }, (_, idx) => ({
    x: (w / 6) * (idx % 6) + rand(-60, 80),
    yNorm: rand(0.11, 0.42),
    scale: rand(0.74, 1.42),
    speed: rand(5.2, 13.5),
    puffs: [
      { dx: -44, dy: 10, r: rand(22, 28) },
      { dx: -16, dy: -6, r: rand(28, 36) },
      { dx: 18, dy: -14, r: rand(34, 43) },
      { dx: 52, dy: -4, r: rand(28, 35) },
      { dx: 82, dy: 10, r: rand(21, 27) },
      { dx: 12, dy: 6, r: rand(26, 32) },
    ],
  }));

  // 3. Distant Soaring Birds (5 normal / 9 Zen)
  const birds = Array.from({ length: 9 }, (_, idx) => ({
    x: rand(0, w),
    yNorm: rand(0.15, 0.44),
    speed: rand(22, 40),
    dir: idx % 3 === 0 ? -1 : 1,
    size: rand(5.5, 10),
    wingPhase: rand(0, Math.PI * 2),
    wingSpeed: rand(4.4, 7.0),
  }));

  // 4. Graceful Large Pointed Fairy Butterflies
  //    Normal mode: 5 butterflies (4–6), Zen Mode: 9 butterflies
  //    Wingspan: 48px–72px, dreamy soft opacity: 0.45–0.65 (never obscures text!)
  const butterflies = Array.from({ length: 9 }, (_, idx) => {
    const angle = rand(0, Math.PI * 2);
    const speed = rand(24, 44);
    return {
      x: rand(w * 0.06, w * 0.94),
      y: rand(h * 0.24, h * 0.88),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * 0.48,
      targetAngle: angle,
      turnTimer: rand(1.4, 3.8),
      wingspan: rand(48, 72), // Large 48px–72px pointed fairy silhouette!
      opacity: rand(0.45, 0.65), // Soft ethereal translucency
      flapPhase: rand(0, Math.PI * 2),
      flapSpeed: rand(6.8, 10.6),
      bobPhase: rand(0, Math.PI * 2),
      variantIdx: idx % 3,
    };
  });

  // 5. Large 5-Petal Peach/Sakura Blossoms (16 airy normal / 34 lush Zen)
  const blossoms = Array.from({ length: 34 }, (_, idx) => ({
    x: rand(0, w),
    y: rand(-40, h),
    size: rand(20, 32),
    vy: rand(16, 32),
    vxBase: rand(-10, 14),
    swayAmp: rand(15, 32),
    swayFreq: rand(0.65, 1.35),
    swayPhase: rand(0, Math.PI * 2),
    rot: rand(0, Math.PI * 2),
    rotSpeed: rand(-1.1, 1.1),
    tiltPhase: rand(0, Math.PI * 2),
    tiltSpeed: rand(1.0, 2.0),
    variantIdx: idx % 2,
    opacity: rand(0.48, 0.72),
  }));

  // 6. Nighttime Glowing Fireflies (32 normal / 56 Zen)
  const fireflies = Array.from({ length: 56 }, (_, idx) => ({
    x: rand(0, w),
    y: idx < 36 ? rand(h * 0.56, h * 0.98) : rand(h * 0.22, h * 0.65),
    r: rand(2.3, 4.2),
    glowR: rand(14, 26),
    vx: rand(-15, 15),
    vy: rand(-12, 11),
    driftPhase: rand(0, Math.PI * 2),
    driftFreq: rand(0.55, 1.4),
    pulsePhase: rand(0, Math.PI * 2),
    pulseSpeed: rand(1.5, 3.2),
    nearStream: idx < 22,
    hue: Math.random() < 0.65 ? '#E8FF7C' : '#C4FA7E',
  }));

  // 7. Foreground Meadow Wildflowers
  const flowerColors = [
    { petal: '#FFE76E', center: '#E89B22' },
    { petal: '#FFFDF8', center: '#F2C14E' },
    { petal: '#FFBCD2', center: '#FFF3B0' },
    { petal: '#FFD8E8', center: '#E57496' },
  ];
  const wildflowers = Array.from({ length: 74 }, (_, idx) => {
    const side = idx % 2 === 0 ? 'left' : 'right';
    const yNorm = rand(0.75, 0.985);
    const xNorm = side === 'left' ? rand(0.01, 0.44) : rand(0.56, 0.99);
    return {
      xNorm,
      yNorm,
      size: rand(3.0, 6.0),
      stemH: rand(10, 23),
      swayPhase: rand(0, Math.PI * 2),
      color: flowerColors[idx % flowerColors.length],
    };
  });

  // 8. Swaying Grass Tufts
  const grassTufts = Array.from({ length: 60 }, (_, idx) => ({
    xNorm: idx / 60 + rand(-0.01, 0.01),
    yNorm: rand(0.77, 0.995),
    height: rand(12, 27),
    blades: Math.floor(rand(3, 6)),
    phase: rand(0, Math.PI * 2),
  }));

  // 9. Horizon Treeline Canopy Silhouettes
  const treelineDomes = Array.from({ length: 42 }, (_, idx) => ({
    xNorm: idx / 41,
    radius: rand(14, 29),
    yOffset: rand(-5, 6),
  }));

  const shootingStars = [];

  return {
    stars,
    clouds,
    birds,
    butterflies,
    blossoms,
    fireflies,
    wildflowers,
    grassTufts,
    treelineDomes,
    shootingStars,
  };
}

// =========================================================================
// LAYER RENDERERS
// =========================================================================

function drawCelestialSun(ctx, x, y, atmo, timeSec) {
  const warmth = atmo.sunWarmth;
  const pulse = 1 + Math.sin(timeSec * 1.1) * 0.032;
  const discR = 34 + warmth * 9;
  const outerR = (132 + warmth * 58) * pulse;

  ctx.save();

  const halo = ctx.createRadialGradient(x, y, discR * 0.25, x, y, outerR);
  halo.addColorStop(0, warmth > 0.5 ? 'rgba(255, 230, 165, 0.62)' : 'rgba(255, 253, 230, 0.58)');
  halo.addColorStop(0.45, warmth > 0.5 ? 'rgba(255, 178, 112, 0.26)' : 'rgba(255, 244, 188, 0.22)');
  halo.addColorStop(1, 'rgba(255, 236, 185, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, outerR, 0, Math.PI * 2);
  ctx.fill();

  // Gentle rotating sun rays
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(timeSec * 0.04);
  const rayCount = 12;
  for (let i = 0; i < rayCount; i++) {
    ctx.rotate((Math.PI * 2) / rayCount);
    const rayGrad = ctx.createLinearGradient(0, discR * 0.85, 0, outerR * 0.82);
    rayGrad.addColorStop(0, warmth > 0.5 ? 'rgba(255, 228, 166, 0.24)' : 'rgba(255, 253, 228, 0.22)');
    rayGrad.addColorStop(1, 'rgba(255, 248, 214, 0)');
    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.moveTo(-5, discR * 0.85);
    ctx.lineTo(5, discR * 0.85);
    ctx.lineTo(2, outerR * 0.82);
    ctx.lineTo(-2, outerR * 0.82);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const discGrad = ctx.createRadialGradient(x - 6, y - 6, 3, x, y, discR);
  discGrad.addColorStop(0, '#FFFFF6');
  discGrad.addColorStop(0.65, warmth > 0.55 ? '#FFDC88' : '#FFF6BF');
  discGrad.addColorStop(1, warmth > 0.55 ? '#FFA858' : '#FFE488');
  ctx.fillStyle = discGrad;
  ctx.beginPath();
  ctx.arc(x, y, discR, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawCelestialMoon(ctx, x, y, moonSprite, timeSec) {
  const pulse = 1 + Math.sin(timeSec * 0.75) * 0.04;
  ctx.save();

  const aura = ctx.createRadialGradient(x, y, 16, x, y, 138 * pulse);
  aura.addColorStop(0, 'rgba(255, 250, 218, 0.44)');
  aura.addColorStop(0.36, 'rgba(210, 232, 255, 0.2)');
  aura.addColorStop(0.72, 'rgba(135, 175, 250, 0.08)');
  aura.addColorStop(1, 'rgba(110, 155, 240, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(x, y, 138 * pulse, 0, Math.PI * 2);
  ctx.fill();

  if (isSpriteReady(moonSprite)) {
    const drawSize = 136;
    ctx.drawImage(moonSprite, x - drawSize / 2, y - drawSize / 2, drawSize, drawSize);
  } else {
    const fallbackGrad = ctx.createRadialGradient(x - 9, y - 9, 4, x, y, 33);
    fallbackGrad.addColorStop(0, '#FFFFF6');
    fallbackGrad.addColorStop(0.75, '#FFF4CA');
    fallbackGrad.addColorStop(1, '#EBD28E');
    ctx.fillStyle = fallbackGrad;
    ctx.beginPath();
    ctx.arc(x, y, 33, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawTwinklingStars(ctx, stars, count, w, h, starOpacity, timeSec) {
  if (starOpacity <= 0.01) return;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const st = stars[i];
    const x = st.xNorm * w;
    const y = st.yNorm * h;
    const twinkle = 0.28 + 0.72 * (0.5 + 0.5 * Math.sin(timeSec * st.speed + st.phase));
    ctx.globalAlpha = twinkle * starOpacity;
    ctx.fillStyle = st.tint;

    if (st.sparkle) {
      const s = st.r * 2.8;
      ctx.beginPath();
      ctx.moveTo(x, y - s);
      ctx.quadraticCurveTo(x, y, x + s, y);
      ctx.quadraticCurveTo(x, y, x, y + s);
      ctx.quadraticCurveTo(x, y, x - s, y);
      ctx.quadraticCurveTo(x, y, x, y - s);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(x, y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawShootingStars(ctx, shootingStars, goldStarSprite) {
  if (!shootingStars.length) return;
  ctx.save();
  for (const s of shootingStars) {
    const progress = s.age / s.duration;
    const alpha = Math.sin(progress * Math.PI);
    const tailX = s.x - s.vx * 0.14;
    const tailY = s.y - s.vy * 0.14;

    const grad = ctx.createLinearGradient(s.x, s.y, tailX, tailY);
    grad.addColorStop(0, `rgba(255, 253, 232, ${(alpha * 0.96).toFixed(3)})`);
    grad.addColorStop(0.4, `rgba(216, 238, 255, ${(alpha * 0.52).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(170, 210, 255, 0)');

    ctx.strokeStyle = grad;
    ctx.lineWidth = 2.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(tailX, tailY);
    ctx.stroke();

    if (isSpriteReady(goldStarSprite)) {
      ctx.globalAlpha = alpha;
      const sz = 18;
      ctx.drawImage(goldStarSprite, s.x - sz / 2, s.y - sz / 2, sz, sz);
    }
  }
  ctx.restore();
}

function drawCumulusCloud(ctx, cl, y, atmo) {
  if (atmo.cloudAlpha <= 0.03) return;
  ctx.save();
  ctx.translate(cl.x, y);
  ctx.scale(cl.scale, cl.scale);
  ctx.globalAlpha = atmo.cloudAlpha;

  // Clean pastel underside (zero muddy gray!)
  ctx.fillStyle = rgbToCss(atmo.cloudShadow, 0.92);
  ctx.beginPath();
  for (const pf of cl.puffs) {
    ctx.moveTo(pf.dx + pf.r, pf.dy + 7);
    ctx.arc(pf.dx, pf.dy + 7, pf.r * 0.96, 0, Math.PI * 2);
  }
  ctx.roundRect?.(-58, 4, 152, 24, 14);
  ctx.fill();

  // Creamy luminous sunlit top domes
  const topGrad = ctx.createLinearGradient(0, -52, 0, 24);
  topGrad.addColorStop(0, rgbToCss(atmo.cloudTop, 1));
  topGrad.addColorStop(0.78, rgbToCss(atmo.cloudTop, 0.96));
  topGrad.addColorStop(1, rgbToCss(atmo.cloudShadow, 0.85));
  ctx.fillStyle = topGrad;
  ctx.beginPath();
  for (const pf of cl.puffs) {
    ctx.moveTo(pf.dx + pf.r, pf.dy);
    ctx.arc(pf.dx, pf.dy, pf.r, 0, Math.PI * 2);
  }
  ctx.fill();

  if (atmo.isDay) {
    ctx.fillStyle =
      atmo.sunWarmth > 0.45 ? 'rgba(255, 246, 214, 0.5)' : 'rgba(255, 255, 255, 0.62)';
    ctx.beginPath();
    ctx.arc(18, -22, 22, Math.PI * 1.05, Math.PI * 1.95);
    ctx.arc(-16, -13, 18, Math.PI * 1.05, Math.PI * 1.9);
    ctx.fill();
  }

  ctx.restore();
}

function drawDistantBirds(ctx, birds, count, h, atmo, timeSec) {
  if (!atmo.isDay) return;
  ctx.save();
  ctx.strokeStyle =
    atmo.sunWarmth > 0.5 ? 'rgba(116, 78, 118, 0.48)' : 'rgba(38, 92, 146, 0.46)';
  ctx.lineWidth = 1.45;
  ctx.lineCap = 'round';

  for (let i = 0; i < count; i++) {
    const bd = birds[i];
    const y = bd.yNorm * h + Math.sin(timeSec * 1.4 + bd.wingPhase) * 5;
    const flap = Math.sin(timeSec * bd.wingSpeed + bd.wingPhase) * bd.size * 0.48;
    const s = bd.size;

    ctx.beginPath();
    ctx.moveTo(bd.x - s, y - flap);
    ctx.quadraticCurveTo(bd.x - s * 0.45, y - s * 0.45, bd.x, y);
    ctx.quadraticCurveTo(bd.x + s * 0.45, y - s * 0.45, bd.x + s, y - flap);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Captures the live rendered sky, cumulus clouds, stars, far mountains & treeline
 * flipped vertically into a lightweight offscreen reflection buffer (~15% deeper
 * and subtly shifted toward cool cerulean/aqua for realistic Anime water depth).
 */
function captureSkyReflection(srcCanvas, reflectCanvas, reflectCtx, w, h, dpr, atmo) {
  if (!srcCanvas || !reflectCanvas || !reflectCtx) return false;
  const rw = reflectCanvas.width;
  const rh = reflectCanvas.height;
  if (rw <= 0 || rh <= 0) return false;

  const sy = Math.floor(h * 0.09 * dpr);
  const sh = Math.max(1, Math.min(srcCanvas.height - sy, Math.floor(h * 0.59 * dpr)));
  const sw = srcCanvas.width;

  reflectCtx.save();
  reflectCtx.clearRect(0, 0, rw, rh);

  // Vertically flip the real-time sky + clouds + mountains into the reflection buffer
  reflectCtx.translate(0, rh);
  reflectCtx.scale(1, -1);
  reflectCtx.drawImage(srcCanvas, 0, sy, sw, sh, 0, 0, rw, rh);
  reflectCtx.restore();

  // Darken ~15% and shift softly toward cool aqua/cerulean depth (Makoto Shinkai water tint)
  const depthTint = reflectCtx.createLinearGradient(0, 0, 0, rh);
  if (atmo.isDay) {
    depthTint.addColorStop(0, rgbToCss(atmo.streamMid, 0.16));
    depthTint.addColorStop(0.55, rgbToCss(atmo.streamMid, 0.24));
    depthTint.addColorStop(1, rgbToCss(atmo.streamDeep, 0.36));
  } else {
    depthTint.addColorStop(0, 'rgba(8, 22, 52, 0.2)');
    depthTint.addColorStop(0.55, rgbToCss(atmo.streamMid, 0.26));
    depthTint.addColorStop(1, rgbToCss(atmo.streamDeep, 0.4));
  }
  reflectCtx.fillStyle = depthTint;
  reflectCtx.fillRect(0, 0, rw, rh);

  // Subtle overall 15% darkening veil so reflected sky stays gently deeper than real sky
  reflectCtx.fillStyle = atmo.isDay ? 'rgba(10, 32, 56, 0.14)' : 'rgba(4, 12, 34, 0.18)';
  reflectCtx.fillRect(0, 0, rw, rh);

  return true;
}

/**
 * Renders a realistic Anime (Makoto Shinkai / Ghibli) reflective flowing river:
 * - Smooth Bezier clipped riverbed
 * - Flipped real-time sky/cloud/mountain reflection distorted via perspective horizontal
 *   multi-frequency sine-wave slices (zero stiff white dashes!)
 * - Soft overhanging grass/bank shadows & organic lapping shore wavelets
 * - Directional luminous water shimmer & wave-crest glints using `screen` / `lighter` blending
 */
function drawShinkaiRiver(ctx, w, h, atmo, timeSec, celX, reflectCanvas, hasReflection, reducedMotion) {
  const yStart = h * 0.672;
  const yEnd = h * 1.03;
  const waterH = Math.max(1, yEnd - yStart);
  const segs = 32;
  const leftEdge = [];
  const rightEdge = [];

  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const pt = getStreamPoint(t, w, h);
    leftEdge.push({ x: pt.x - pt.halfWidth, y: pt.y });
    rightEdge.push({ x: pt.x + pt.halfWidth, y: pt.y });
  }

  // 1. Soft Feathered Outer Wet-Meadow Bank Shadow (blends meadow smoothly into riverbank)
  ctx.save();
  traceSmoothRiverPath(ctx, leftEdge, rightEdge, 14, 14);
  const outerBankGrad = ctx.createLinearGradient(0, yStart, 0, h);
  outerBankGrad.addColorStop(0, rgbToCss(atmo.treeline, atmo.isDay ? 0.16 : 0.25));
  outerBankGrad.addColorStop(1, rgbToCss(atmo.treeline, atmo.isDay ? 0.32 : 0.44));
  ctx.fillStyle = outerBankGrad;
  ctx.fill();

  traceSmoothRiverPath(ctx, leftEdge, rightEdge, 5, 5);
  ctx.fillStyle = rgbToCss(atmo.treeline, atmo.isDay ? 0.34 : 0.48);
  ctx.fill();

  // 2. Clip strictly inside the smooth organic river silhouette
  traceSmoothRiverPath(ctx, leftEdge, rightEdge, 0, 0);
  ctx.clip();

  // 2A. Seamless base reflection fill (guarantees zero edge gaps during sine displacement)
  if (hasReflection && reflectCanvas) {
    ctx.drawImage(reflectCanvas, 0, yStart, w, waterH);
  } else {
    const fallbackGrad = ctx.createLinearGradient(0, yStart, 0, h);
    fallbackGrad.addColorStop(0, rgbToCss(atmo.skyHorizon, 0.85));
    fallbackGrad.addColorStop(0.42, rgbToCss(atmo.streamMid, 0.94));
    fallbackGrad.addColorStop(1, rgbToCss(atmo.streamDeep, 0.98));
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(0, yStart, w, waterH);
  }

  // 2B. Perspective Horizontal-Slice Sine-Wave Ripple Distortion (Makoto Shinkai Liquid Mirror!)
  const animTime = reducedMotion ? 0 : timeSec;
  if (hasReflection && reflectCanvas) {
    const rw = reflectCanvas.width;
    const rh = reflectCanvas.height;
    const scaleX = rw / Math.max(1, w);

    let y = yStart;
    while (y < h + 2) {
      const info = getStreamAtY(y, w, h);
      const depth = info.depth;
      // Tight dense slices far away near foothills (~1.8px) -> gentle wider ripples in foreground (~6.4px)
      const sliceH = 1.7 + Math.pow(depth, 1.35) * 4.8;
      const offsetX = computeWaterWaveOffset(y, animTime, depth);

      // Subtle vertical wave wobble in reflection sampling
      const vWobble = Math.sin(y * 0.065 - animTime * 1.15) * (0.004 + depth * 0.011);
      const srcDepth = Math.max(0, Math.min(0.985, depth + vWobble));
      const srcY = srcDepth * rh;
      const srcH = Math.max(1, Math.min(rh - srcY, (sliceH / waterH) * rh + 0.75));

      // Copy ONLY the bounded river span for this slice -> ultra-fast 60fps!
      const margin = Math.ceil(Math.abs(offsetX)) + 10;
      const drawLeft = Math.max(0, info.x - info.halfWidth - margin);
      const drawRight = Math.min(w, info.x + info.halfWidth + margin);
      const drawW = Math.max(2, drawRight - drawLeft);

      const srcX = Math.max(0, Math.min(rw - 2, drawLeft * scaleX));
      const srcW = Math.max(1, Math.min(rw - srcX, drawW * scaleX));

      ctx.drawImage(
        reflectCanvas,
        srcX,
        srcY,
        srcW,
        srcH,
        drawLeft + offsetX,
        y,
        drawW,
        sliceH + 0.85
      );

      // Subtle painterly water-facet shading along sine wave crests & troughs (no hard dashes!)
      const waveSlope =
        Math.cos(y * 0.08 + animTime * 1.6) * 0.65 +
        Math.sin(y * 0.03 - animTime * 0.9) * 0.35;
      if (waveSlope > 0.35) {
        const crestAlpha = (waveSlope - 0.35) * (0.06 + depth * 0.09);
        ctx.fillStyle = rgbToCss(atmo.streamShimmer, crestAlpha);
        ctx.fillRect(drawLeft, y, drawW, Math.max(1, sliceH * 0.45));
      } else if (waveSlope < -0.42) {
        const troughAlpha = (-waveSlope - 0.42) * (0.05 + depth * 0.09);
        ctx.fillStyle = rgbToCss(atmo.streamDeep, troughAlpha);
        ctx.fillRect(drawLeft, y, drawW, Math.max(1, sliceH * 0.48));
      }

      y += sliceH;
    }
  }

  // 2C. Soft Overhanging Bank Shadows & Reflected Shoreline Foliage inside Water Edges
  //     (Gradually widens with perspective so riverbanks merge naturally into grass!)
  const bankLayers = [
    { widthScale: 1.0, alpha: atmo.isDay ? 0.14 : 0.22 },
    { widthScale: 0.52, alpha: atmo.isDay ? 0.24 : 0.34 },
    { widthScale: 0.22, alpha: atmo.isDay ? 0.34 : 0.46 },
  ];
  for (const bl of bankLayers) {
    ctx.strokeStyle = rgbToCss(atmo.treeline, bl.alpha);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // Paint left & right bank shadow strips segmented by perspective depth
    for (let i = 0; i < segs; i += 2) {
      const tMid = (i + 1) / segs;
      const shadowW = (3.5 + Math.pow(tMid, 1.55) * 32) * bl.widthScale;
      ctx.lineWidth = shadowW;

      ctx.beginPath();
      ctx.moveTo(leftEdge[i].x, leftEdge[i].y);
      ctx.lineTo(leftEdge[Math.min(segs, i + 2)].x, leftEdge[Math.min(segs, i + 2)].y);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(rightEdge[i].x, rightEdge[i].y);
      ctx.lineTo(rightEdge[Math.min(segs, i + 2)].x, rightEdge[Math.min(segs, i + 2)].y);
      ctx.stroke();
    }
  }

  // 2D. Delicate Organic Shoreline Lapping Wavelets softly hugging both grassy banks
  ctx.lineCap = 'round';
  for (let i = 3; i < segs - 1; i++) {
    const t = i / segs;
    const breath = 0.5 + 0.5 * Math.sin(t * 14 - animTime * 1.9 + i * 0.7);
    const lapAlpha = (0.09 + 0.14 * breath) * Math.sin(t * Math.PI);
    const inset = 1.5 + t * 5 + breath * (1.2 + t * 2.5);
    const segLen = 5 + t * 18;

    ctx.strokeStyle = rgbToCss(atmo.streamShimmer, lapAlpha);
    ctx.lineWidth = 0.8 + t * 1.1;

    // Left bank gentle lap
    const lp = leftEdge[i];
    ctx.beginPath();
    ctx.moveTo(lp.x + inset, lp.y - segLen * 0.35);
    ctx.quadraticCurveTo(lp.x + inset + 2.5 * breath, lp.y, lp.x + inset * 0.8, lp.y + segLen * 0.45);
    ctx.stroke();

    // Right bank gentle lap
    const rp = rightEdge[i];
    const breathR = 0.5 + 0.5 * Math.sin(t * 13 - animTime * 1.7 + i * 1.3 + 2.1);
    const insetR = 1.5 + t * 5 + breathR * (1.2 + t * 2.5);
    ctx.beginPath();
    ctx.moveTo(rp.x - insetR, rp.y - segLen * 0.35);
    ctx.quadraticCurveTo(rp.x - insetR - 2.5 * breathR, rp.y, rp.x - insetR * 0.8, rp.y + segLen * 0.45);
    ctx.stroke();
  }

  // 3. Directional Luminous Water Shimmer & Wave-Crest Glints (`screen` / `lighter` blending!)
  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  // Pick crisp time-of-day shimmer colors: warm gold at sunset, bright cyan-white at midday, soft silver at night
  let shimmerRgb;
  let accentRgb;
  if (!atmo.isDay) {
    shimmerRgb = [214, 234, 255]; // Soft silvery-blue moonlight
    accentRgb = [248, 244, 212]; // Delicate warm ivory moon glint
  } else if (atmo.sunWarmth > 0.42) {
    shimmerRgb = [255, 222, 138]; // Warm honey sunset gold
    accentRgb = [255, 190, 132]; // Rosy-amber glow
  } else {
    shimmerRgb = [226, 252, 255]; // Luminous bright cyan-white midday water
    accentRgb = [255, 255, 248]; // Sunlit sparkle white
  }

  // 3A. Soft atmospheric specular reflection column aligned toward Sun/Moon
  const colCenterX = celX * 0.38 + w * 0.31;
  const colGrad = ctx.createRadialGradient(
    colCenterX,
    yStart + waterH * 0.32,
    8,
    colCenterX,
    yStart + waterH * 0.55,
    w * 0.24
  );
  colGrad.addColorStop(0, rgbToCss(shimmerRgb, atmo.isDay ? 0.34 : 0.26));
  colGrad.addColorStop(0.55, rgbToCss(accentRgb, atmo.isDay ? 0.14 : 0.11));
  colGrad.addColorStop(1, rgbToCss(shimmerRgb, 0));
  ctx.fillStyle = colGrad;
  ctx.fillRect(0, yStart, w, waterH);

  // 3B. Tapered horizontal undulating shimmer bands fading softly at both ends (opacity: 0.25–0.46)
  const shimmerBands = 26;
  for (let i = 0; i < shimmerBands; i++) {
    const t = ((i + 0.5) / shimmerBands);
    const yBase = yStart + waterH * Math.pow(t, 1.32);
    const bobY = Math.sin(animTime * 1.15 + i * 1.4) * (0.6 + t * 2.2);
    const y = yBase + bobY;
    const pt = getStreamAtY(y, w, h);

    // Lean reflection softly toward celestial body X while staying inside river banks
    const leanTarget = pt.x + (celX - pt.x) * (0.26 * (1 - t * 0.35));
    const waveDrift = computeWaterWaveOffset(y, animTime, pt.depth) * 0.72;
    const bandHalfW = pt.halfWidth * (0.26 + 0.34 * (0.5 + 0.5 * Math.sin(i * 2.3 + animTime * 1.1)));
    const clampedCx = Math.max(
      pt.x - pt.halfWidth + bandHalfW * 0.65,
      Math.min(pt.x + pt.halfWidth - bandHalfW * 0.65, leanTarget + waveDrift)
    );

    const pulse = 0.5 + 0.5 * Math.sin(animTime * 1.7 + i * 1.85);
    const bandAlpha = (0.22 + 0.24 * pulse) * Math.sin(t * Math.PI);
    if (bandAlpha < 0.04) continue;

    const bandH = 1.1 + Math.pow(t, 1.35) * 3.8;
    const hGrad = ctx.createLinearGradient(
      clampedCx - bandHalfW,
      y,
      clampedCx + bandHalfW,
      y
    );
    hGrad.addColorStop(0, rgbToCss(shimmerRgb, 0));
    hGrad.addColorStop(0.28, rgbToCss(accentRgb, bandAlpha * 0.58));
    hGrad.addColorStop(0.5, rgbToCss(shimmerRgb, bandAlpha));
    hGrad.addColorStop(0.72, rgbToCss(accentRgb, bandAlpha * 0.58));
    hGrad.addColorStop(1, rgbToCss(shimmerRgb, 0));

    ctx.fillStyle = hGrad;
    ctx.fillRect(clampedCx - bandHalfW, y - bandH * 0.5, bandHalfW * 2, bandH);
  }

  // 3C. Gentle peak liquid sparkle glints (`lighter` blend, low soft opacity 0.25–0.45)
  ctx.globalCompositeOperation = 'lighter';
  const glintCount = 14;
  for (let i = 0; i < glintCount; i++) {
    const gt = ((i * 0.173 + animTime * 0.018) % 0.88) + 0.06;
    const y = yStart + waterH * Math.pow(gt, 1.35);
    const pt = getStreamAtY(y, w, h);
    const leanCx = pt.x + (celX - pt.x) * 0.22;
    const gx = leanCx + Math.sin(i * 3.9 + animTime * 1.25) * pt.halfWidth * 0.45;
    const glintPulse = Math.pow(0.5 + 0.5 * Math.sin(animTime * 2.5 + i * 2.1), 2.4);
    if (glintPulse < 0.22) continue;

    const alpha = 0.22 + glintPulse * 0.26; // Softly stays in ~0.25–0.48 range
    const rx = 4 + gt * 15;
    const ry = 0.7 + gt * 1.4;

    const gGrad = ctx.createLinearGradient(gx - rx, y, gx + rx, y);
    const glintColor = !atmo.isDay && i % 4 === 0 ? [216, 255, 134] : accentRgb;
    gGrad.addColorStop(0, rgbToCss(glintColor, 0));
    gGrad.addColorStop(0.5, rgbToCss(glintColor, alpha));
    gGrad.addColorStop(1, rgbToCss(glintColor, 0));

    ctx.fillStyle = gGrad;
    ctx.fillRect(gx - rx, y - ry * 0.5, rx * 2, ry);
  }

  ctx.restore(); // End shimmer blend mode
  ctx.restore(); // End river clip
}

function drawLandscapeLayers(
  ctx,
  srcCanvas,
  reflectCanvas,
  reflectCtx,
  w,
  h,
  dpr,
  atmo,
  entities,
  timeSec,
  celX,
  reducedMotion
) {
  const step = Math.max(16, Math.round(w / 70));

  // LAYER 1A: Far Misty Mountains
  const farGrad = ctx.createLinearGradient(0, h * 0.52, 0, h * 0.72);
  farGrad.addColorStop(0, rgbToCss(atmo.farMountain, 0.9));
  farGrad.addColorStop(1, rgbToCss(atmo.skyHorizon, 0.56));
  ctx.fillStyle = farGrad;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + step; x += step) {
    const cx = Math.min(w, x);
    ctx.lineTo(cx, getFarMountainY(cx / w, h));
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // LAYER 1B: Mid Mountain Ridge
  const midGrad = ctx.createLinearGradient(0, h * 0.58, 0, h * 0.76);
  midGrad.addColorStop(0, rgbToCss(atmo.midMountain, 0.95));
  midGrad.addColorStop(1, rgbToCss(atmo.treeline, 0.92));
  ctx.fillStyle = midGrad;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + step; x += step) {
    const cx = Math.min(w, x);
    ctx.lineTo(cx, getMidMountainY(cx / w, h));
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Soft horizon mist
  const mistGrad = ctx.createLinearGradient(0, h * 0.62, 0, h * 0.73);
  mistGrad.addColorStop(0, rgbToCss(atmo.skyHorizon, 0));
  mistGrad.addColorStop(0.5, rgbToCss(atmo.skyHorizon, atmo.isDay ? 0.25 : 0.14));
  mistGrad.addColorStop(1, rgbToCss(atmo.skyHorizon, 0));
  ctx.fillStyle = mistGrad;
  ctx.fillRect(0, h * 0.62, w, h * 0.11);

  // LAYER 1C: Scalloped Horizon Treeline
  ctx.fillStyle = rgbToCss(atmo.treeline, 0.94);
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (const dome of entities.treelineDomes) {
    const dx = dome.xNorm * w;
    if (Math.abs(dome.xNorm - 0.5) < 0.035) continue;
    const baseY = getBackHillY(dome.xNorm, h) + dome.yOffset;
    ctx.moveTo(dx + dome.radius, baseY);
    ctx.arc(dx, baseY, dome.radius, Math.PI, Math.PI * 2);
  }
  ctx.fill();

  // CAPTURE LIVE SKY + CLOUDS + MOUNTAINS + TREELINE INTO FLIPPED WATER REFLECTION BUFFER!
  const hasReflection = captureSkyReflection(srcCanvas, reflectCanvas, reflectCtx, w, h, dpr, atmo);

  // LAYER 2A: Back Rolling Meadow Hills
  const backHillGrad = ctx.createLinearGradient(0, h * 0.66, 0, h * 0.9);
  backHillGrad.addColorStop(0, rgbToCss(atmo.meadowHighlight, 0.95));
  backHillGrad.addColorStop(0.38, rgbToCss(atmo.hillBack, 1));
  backHillGrad.addColorStop(1, rgbToCss(atmo.treeline, 1));
  ctx.fillStyle = backHillGrad;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + step; x += step) {
    const cx = Math.min(w, x);
    ctx.lineTo(cx, getBackHillY(cx / w, h));
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // LAYER 2B: Fresh Foreground Meadow
  const frontHillGrad = ctx.createLinearGradient(0, h * 0.72, 0, h);
  frontHillGrad.addColorStop(0, rgbToCss(atmo.meadowHighlight, 0.94));
  frontHillGrad.addColorStop(0.32, rgbToCss(atmo.hillFront, 1));
  frontHillGrad.addColorStop(1, rgbToCss(atmo.hillBack, 1));
  ctx.fillStyle = frontHillGrad;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + step; x += step) {
    const cx = Math.min(w, x);
    ctx.lineTo(cx, getFrontHillY(cx / w, h));
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();

  // Directional Golden Sunset / Moonlight Sheen on Hills
  if (atmo.sunWarmth > 0.25) {
    const warmWash = ctx.createRadialGradient(celX, h * 0.72, 20, celX, h * 0.85, w * 0.62);
    warmWash.addColorStop(0, `rgba(255, 224, 146, ${(atmo.sunWarmth * 0.24).toFixed(3)})`);
    warmWash.addColorStop(1, 'rgba(255, 210, 128, 0)');
    ctx.fillStyle = warmWash;
    ctx.fillRect(0, h * 0.65, w, h * 0.35);
  } else if (!atmo.isDay) {
    const moonWash = ctx.createRadialGradient(celX, h * 0.72, 20, celX, h * 0.85, w * 0.55);
    moonWash.addColorStop(0, 'rgba(176, 212, 255, 0.12)');
    moonWash.addColorStop(1, 'rgba(130, 178, 242, 0)');
    ctx.fillStyle = moonWash;
    ctx.fillRect(0, h * 0.65, w, h * 0.35);
  }

  // LAYER 3: Realistic Makoto Shinkai / Ghibli Reflective Flowing River
  drawShinkaiRiver(ctx, w, h, atmo, timeSec, celX, reflectCanvas, hasReflection, reducedMotion);

  // LAYER 4A: Swaying Grass Tufts & Delicate Riverbank Reeds
  ctx.save();
  ctx.lineWidth = 1.55;
  ctx.lineCap = 'round';
  ctx.strokeStyle = rgbToCss(atmo.treeline, atmo.isDay ? 0.52 : 0.62);
  for (const tuft of entities.grassTufts) {
    const gx = tuft.xNorm * w;
    const gy = tuft.yNorm * h;
    const sp = getStreamAtY(gy, w, h);
    if (Math.abs(gx - sp.x) < sp.halfWidth + 4) continue;

    const wind = Math.sin(timeSec * 1.9 + tuft.phase + gx * 0.008) * 6;
    for (let b = 0; b < tuft.blades; b++) {
      const spread = (b - (tuft.blades - 1) / 2) * 4.2;
      ctx.beginPath();
      ctx.moveTo(gx + spread * 0.35, gy);
      ctx.quadraticCurveTo(
        gx + spread * 0.6 + wind * 0.5,
        gy - tuft.height * 0.55,
        gx + spread + wind,
        gy - tuft.height
      );
      ctx.stroke();
    }
  }
  ctx.restore();

  // LAYER 4B: Swaying Foreground Wildflowers
  ctx.save();
  for (const fl of entities.wildflowers) {
    const fx = fl.xNorm * w;
    const fy = fl.yNorm * h;
    const sp = getStreamAtY(fy, w, h);
    if (Math.abs(fx - sp.x) < sp.halfWidth + 12) continue;

    const sway = Math.sin(timeSec * 1.65 + fl.swayPhase + fx * 0.012) * 4.5;
    const headX = fx + sway;
    const headY = fy - fl.stemH;

    ctx.strokeStyle = rgbToCss(atmo.treeline, atmo.isDay ? 0.68 : 0.56);
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.quadraticCurveTo(fx + sway * 0.4, fy - fl.stemH * 0.5, headX, headY);
    ctx.stroke();

    ctx.globalAlpha = 0.36 + atmo.flowerTint * 0.6;
    ctx.fillStyle = fl.color.petal;
    const r = fl.size;
    for (let p = 0; p < 5; p++) {
      const ang = (p * Math.PI * 2) / 5 + sway * 0.04;
      ctx.beginPath();
      ctx.arc(headX + Math.cos(ang) * r * 0.55, headY + Math.sin(ang) * r * 0.55, r * 0.46, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = fl.color.center;
    ctx.beginPath();
    ctx.arc(headX, headY, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBlossomSprite(ctx, x, y, size, rot, tiltPhase, alpha, sprite) {
  const tiltX = 0.52 + 0.48 * Math.abs(Math.cos(tiltPhase));
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(tiltX, 1);
  ctx.globalAlpha = alpha;

  if (isSpriteReady(sprite)) {
    ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
  }
  ctx.restore();
}

function drawFirefly(ctx, f, timeSec, fireflyOpacity) {
  if (fireflyOpacity <= 0.02) return;
  const pulse = 0.22 + 0.78 * (0.5 + 0.5 * Math.sin(timeSec * f.pulseSpeed + f.pulsePhase));
  const glowRadius = f.glowR * (0.8 + 0.32 * pulse);
  const effectiveAlpha = pulse * fireflyOpacity;

  ctx.save();
  const halo = ctx.createRadialGradient(f.x, f.y, 0.5, f.x, f.y, glowRadius);
  halo.addColorStop(0, `rgba(240, 255, 140, ${(0.88 * effectiveAlpha).toFixed(3)})`);
  halo.addColorStop(0.38, `rgba(192, 248, 110, ${(0.36 * effectiveAlpha).toFixed(3)})`);
  halo.addColorStop(1, 'rgba(170, 240, 96, 0)');

  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(f.x, f.y, glowRadius, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = (0.45 + 0.55 * pulse) * fireflyOpacity;
  ctx.fillStyle = f.hue;
  ctx.beginPath();
  ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWaterRipples(ctx, ripples, atmo) {
  if (!ripples.length) return;
  ctx.save();
  for (const rp of ripples) {
    const progress = rp.age / rp.duration;
    const eased = 1 - Math.pow(1 - progress, 2.5);
    const radius = rp.startR + (rp.maxR - rp.startR) * eased;
    const alpha = Math.max(0, (1 - progress) * rp.baseAlpha);

    ctx.beginPath();
    ctx.arc(rp.x, rp.y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = rgbToCss(atmo.ripplePrimary, alpha * 0.82);
    ctx.lineWidth = Math.max(1, 2.2 * (1 - progress * 0.55));
    ctx.stroke();

    if (radius > 8) {
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, radius * 0.8, 0, Math.PI * 2);
      ctx.strokeStyle = rgbToCss(atmo.rippleHighlight, alpha * 0.56);
      ctx.lineWidth = 1.05;
      ctx.stroke();
    }
  }
  ctx.restore();
}

export default function AmbientSkyCanvas({ zenMode = false }) {
  const { themeMode, effectiveDecimalHour } = useTheme();
  const canvasRef = useRef(null);

  const stateRef = useRef({
    themeMode: themeMode || 'auto',
    decimalHour: effectiveDecimalHour ?? 10.0,
    zenMode: Boolean(zenMode),
  });

  useEffect(() => {
    stateRef.current = {
      themeMode: themeMode || 'auto',
      decimalHour: effectiveDecimalHour ?? 10.0,
      zenMode: Boolean(zenMode),
    };
  }, [themeMode, effectiveDecimalHour, zenMode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return undefined;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    // Lightweight half-res offscreen reflection buffer for real-time Makoto Shinkai water mirror
    const reflectCanvas = document.createElement('canvas');
    const reflectCtx = reflectCanvas.getContext('2d', { alpha: false });

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      reflectCanvas.width = Math.max(160, Math.min(720, Math.round(width * 0.5)));
      reflectCanvas.height = Math.max(100, Math.min(340, Math.round(height * 0.35)));
    };
    resize();

    const sprites = getNatureSprites();
    const entities = createEntities(width, height);
    const ripples = [];
    let nextShootingStarSec = rand(2.5, 6.5);

    let lastPointerX = -999;
    let lastPointerY = -999;
    let lastSpawnMs = 0;

    const spawnRipple = (x, y, isClick = false) => {
      if (reducedMotion) return;
      if (isClick) {
        ripples.push(
          { x, y, startR: 6, maxR: 112, age: 0, duration: 1.0, baseAlpha: 0.52 },
          { x, y, startR: 2, maxR: 72, age: 0, duration: 0.78, baseAlpha: 0.42 }
        );
      } else {
        ripples.push({
          x,
          y,
          startR: 4,
          maxR: rand(50, 78),
          age: 0,
          duration: rand(0.75, 1.0),
          baseAlpha: 0.38,
        });
      }
      if (ripples.length > 30) {
        ripples.splice(0, ripples.length - 30);
      }
    };

    const handlePointerMove = (e) => {
      const nowMs = performance.now();
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      if (dx * dx + dy * dy >= 28 * 28 && nowMs - lastSpawnMs >= 58) {
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;
        lastSpawnMs = nowMs;
        spawnRipple(e.clientX, e.clientY, false);
      }
    };

    const handlePointerDown = (e) => {
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      lastSpawnMs = performance.now();
      spawnRipple(e.clientX, e.clientY, true);
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });

    let rafId = 0;
    let lastFrameMs = performance.now();

    const renderFrame = (nowMs) => {
      if (document.hidden) {
        lastFrameMs = nowMs;
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;
      const timeSec = nowMs / 1000;

      const { themeMode: curMode, decimalHour, zenMode: isZen } = stateRef.current;
      const atmo = getAtmosphereAtHour(decimalHour);

      // 1. Crystal-Clear 24h Sky Gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, height * 0.72);
      skyGrad.addColorStop(0, rgbToCss(atmo.skyTop));
      skyGrad.addColorStop(0.52, rgbToCss(atmo.skyMid));
      skyGrad.addColorStop(1, rgbToCss(atmo.skyHorizon));
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, height);

      // Unobstructed Sun/Moon position strictly in open top-left or top-right margins
      // (Manual Day/Night locked at x: 88%, y: 16%)
      const { x: celX, y: celY } = computeCelestialScreenPos(width, height, {
        themeMode: curMode,
        isDay: atmo.isDay,
        sunProgress: atmo.sunProgress,
        moonProgress: atmo.moonProgress,
      });

      // Soft horizon atmospheric glow anchored beneath sun/moon side
      if (atmo.horizonGlowAlpha > 0.01) {
        const hGlow = ctx.createRadialGradient(
          celX,
          height * 0.65,
          10,
          celX,
          height * 0.65,
          width * 0.54
        );
        hGlow.addColorStop(0, rgbToCss(atmo.horizonGlow, atmo.horizonGlowAlpha));
        hGlow.addColorStop(1, rgbToCss(atmo.horizonGlow, 0));
        ctx.fillStyle = hGlow;
        ctx.fillRect(0, 0, width, height * 0.75);
      }

      // 2. Crisp Night Stars & Shooting Stars
      const starCount = isZen ? entities.stars.length : 92;
      drawTwinklingStars(ctx, entities.stars, starCount, width, height, atmo.starOpacity, timeSec);

      if (!reducedMotion && atmo.starOpacity > 0.45) {
        nextShootingStarSec -= dt;
        if (nextShootingStarSec <= 0) {
          nextShootingStarSec = isZen ? rand(2.2, 4.8) : rand(4.8, 9.2);
          const fromLeft = Math.random() < 0.55;
          entities.shootingStars.push({
            x: fromLeft ? rand(width * 0.08, width * 0.52) : rand(width * 0.48, width * 0.92),
            y: rand(height * 0.06, height * 0.28),
            vx: (fromLeft ? 1 : -1) * rand(380, 620),
            vy: rand(140, 260),
            age: 0,
            duration: rand(0.65, 1.05),
          });
        }
      }
      for (let i = entities.shootingStars.length - 1; i >= 0; i--) {
        const s = entities.shootingStars[i];
        s.age += dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        if (s.age >= s.duration) entities.shootingStars.splice(i, 1);
      }
      drawShootingStars(ctx, entities.shootingStars, sprites.goldStar);

      // 3. Unobstructed Celestial Sun or Moon in open upper side margin
      if (atmo.isDay) {
        drawCelestialSun(ctx, celX, celY, atmo, timeSec);
      } else {
        drawCelestialMoon(ctx, celX, celY, sprites.moon, timeSec);
      }

      // 4. Creamy Bright Cumulus Clouds & Distant Birds
      const cloudCount = isZen ? entities.clouds.length : 6;
      for (let i = 0; i < cloudCount; i++) {
        const cl = entities.clouds[i];
        if (!reducedMotion) {
          cl.x += cl.speed * dt;
          if (cl.x - 160 > width) {
            cl.x = -180;
            cl.yNorm = rand(0.11, 0.42);
          }
        }
        drawCumulusCloud(ctx, cl, cl.yNorm * height, atmo);
      }

      const birdCount = isZen ? entities.birds.length : 5;
      if (atmo.isDay && !reducedMotion) {
        for (let i = 0; i < birdCount; i++) {
          const bd = entities.birds[i];
          bd.x += bd.speed * bd.dir * dt;
          if (bd.dir > 0 && bd.x > width + 40) {
            bd.x = -35;
            bd.yNorm = rand(0.15, 0.42);
          } else if (bd.dir < 0 && bd.x < -40) {
            bd.x = width + 35;
            bd.yNorm = rand(0.15, 0.42);
          }
        }
      }
      drawDistantBirds(ctx, entities.birds, birdCount, height, atmo, timeSec);

      // 5. Four-Layer Depth Landscape + Makoto Shinkai / Ghibli Reflective Rippling River
      drawLandscapeLayers(
        ctx,
        canvas,
        reflectCanvas,
        reflectCtx,
        width,
        height,
        dpr,
        atmo,
        entities,
        timeSec,
        celX,
        reducedMotion
      );

      // 6. Daytime Blossoms & Graceful Low-Count Large Pointed Fairy Butterflies (5 normal / 9 Zen)
      if (atmo.isDay && !reducedMotion) {
        const blossomCount = isZen ? entities.blossoms.length : 16;
        for (let i = 0; i < blossomCount; i++) {
          const p = entities.blossoms[i];
          p.y += p.vy * dt;
          p.x += (p.vxBase + Math.sin(timeSec * p.swayFreq + p.swayPhase) * p.swayAmp) * dt;
          p.rot += p.rotSpeed * dt;
          p.tiltPhase += p.tiltSpeed * dt;

          if (p.y > height + 36) {
            p.y = -32;
            p.x = rand(0, width);
          }
          if (p.x < -40) p.x = width + 36;
          if (p.x > width + 40) p.x = -36;

          drawBlossomSprite(
            ctx,
            p.x,
            p.y,
            p.size,
            p.rot,
            p.tiltPhase,
            p.opacity,
            sprites.blossoms[p.variantIdx]
          );
        }

        const butterflyCount = isZen ? entities.butterflies.length : 5;
        for (let i = 0; i < butterflyCount; i++) {
          const b = entities.butterflies[i];
          b.turnTimer -= dt;
          if (b.turnTimer <= 0) {
            b.turnTimer = rand(1.4, 3.8);
            b.targetAngle += rand(-1.15, 1.15);
          }

          const margin = 72;
          if (b.x < margin) b.targetAngle = rand(-0.6, 0.6);
          else if (b.x > width - margin) b.targetAngle = Math.PI + rand(-0.6, 0.6);
          if (b.y < height * 0.22) b.targetAngle = Math.PI * 0.5 + rand(-0.7, 0.7);
          else if (b.y > height - margin) b.targetAngle = -Math.PI * 0.5 + rand(-0.7, 0.7);

          const speed = Math.hypot(b.vx, b.vy) || 34;
          const desiredVx = Math.cos(b.targetAngle) * speed;
          const desiredVy = Math.sin(b.targetAngle) * speed * 0.7;
          b.vx += (desiredVx - b.vx) * Math.min(1, dt * 1.8);
          b.vy += (desiredVy - b.vy) * Math.min(1, dt * 1.8);

          b.x += b.vx * dt;
          b.y += (b.vy + Math.sin(timeSec * 2.8 + b.bobPhase) * 13) * dt;
          b.flapPhase += b.flapSpeed * dt;

          const heading = Math.atan2(b.vy, b.vx) + Math.PI / 2;
          drawFairyButterfly(
            ctx,
            b.x,
            b.y,
            b.wingspan,
            heading,
            b.flapPhase,
            b.opacity,
            sprites.butterflies[b.variantIdx]
          );
        }
      }

      // 7. Nighttime Fireflies along Stream & Meadow
      if (atmo.fireflyOpacity > 0.02 && !reducedMotion) {
        const fireflyCount = isZen ? entities.fireflies.length : 32;
        for (let i = 0; i < fireflyCount; i++) {
          const f = entities.fireflies[i];
          f.x += (f.vx + Math.sin(timeSec * f.driftFreq + f.driftPhase) * 17) * dt;
          f.y += (f.vy + Math.cos(timeSec * f.driftFreq * 0.8 + f.driftPhase) * 10) * dt;

          if (f.nearStream) {
            if (f.y < height * 0.58) f.vy = Math.abs(f.vy);
            if (f.y > height * 0.97) f.vy = -Math.abs(f.vy);
          } else {
            if (f.y < -24) f.y = height + 20;
            if (f.y > height + 24) f.y = -20;
          }
          if (f.x < -28) f.x = width + 24;
          if (f.x > width + 28) f.x = -24;

          drawFirefly(ctx, f, timeSec, atmo.fireflyOpacity);
        }
      }

      // 8. Translucent Interactive Water Ripples
      for (let i = ripples.length - 1; i >= 0; i--) {
        ripples[i].age += dt;
        if (ripples[i].age >= ripples[i].duration) {
          ripples.splice(i, 1);
        }
      }
      drawWaterRipples(ctx, ripples, atmo);

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="block w-full h-full pointer-events-none" />
    </div>
  );
}
