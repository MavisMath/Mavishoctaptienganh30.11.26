import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { useTheme } from '../context/ThemeContext';
import {
  getAtmosphereAtHour,
  computeCelestialScreenPos,
  rgbToCss,
} from '../utils/skyAtmosphere';
import { getNatureSprites, isSpriteReady } from '../utils/natureSprites';
import { drawFairyButterfly } from './ClickBurstOverlay';
import {
  createMeadowLayer1Entities,
  drawMeadowLayer1Motion,
} from '../utils/meadowLayer1Renderer';

export const BACKGROUND_LAYERS = [
  { id: 'dawn', videoSrc: '/backgrounds/dawn.mp4', fallbackSrc: '/backgrounds/dawn.jpg' },
  { id: 'noon', videoSrc: '/backgrounds/noon.mp4', fallbackSrc: '/backgrounds/noon.jpg' },
  { id: 'sunset', videoSrc: '/backgrounds/sunset.mp4', fallbackSrc: '/backgrounds/sunset.jpg' },
  { id: 'twilight', videoSrc: '/backgrounds/twilight.mp4', fallbackSrc: '/backgrounds/twilight.jpg' },
  { id: 'night', videoSrc: '/backgrounds/night.mp4', fallbackSrc: '/backgrounds/night.jpg' },
];

export const SMART_BUTTERFLY_COUNT = 4;
export const STARTLE_RADIUS_PX = 80;

function rand(min, max) {
  return min + Math.random() * (max - min);
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(t) {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Computes exact per-layer opacities for the 5 time-of-day background slots
 * (`/backgrounds/{slot}.mp4` with automatic fallback to `/backgrounds/{slot}.jpg`):
 * - Fixed preset mode (`dawn`, `noon`/`day`, `sunset`, `dusk`, `night`):
 *   activates 100% of the matching slot with a silky 1.2s opacity crossfade.
 * - Automatic 24-hour mode (`auto`):
 *   continuously crossfades smoothly between adjacent time-of-day slots.
 */
export function computeBackgroundLayerOpacities(themeMode = 'auto', decimalHour = 11.0) {
  const ops = { dawn: 0, noon: 0, sunset: 0, twilight: 0, night: 0 };

  if (themeMode && themeMode !== 'auto') {
    const modeMap = {
      dawn: 'dawn',
      noon: 'noon',
      day: 'noon',
      sunset: 'sunset',
      dusk: 'twilight',
      twilight: 'twilight',
      night: 'night',
    };
    const key = modeMap[themeMode] || 'noon';
    ops[key] = 1;
    return ops;
  }

  const h = (((Number(decimalHour) || 0) % 24) + 24) % 24;

  if (h >= 4.75 && h < 5.75) {
    const t = smoothstep((h - 4.75) / 1.0);
    ops.night = 1 - t;
    ops.dawn = t;
  } else if (h >= 5.75 && h < 8.0) {
    ops.dawn = 1;
  } else if (h >= 8.0 && h < 9.25) {
    const t = smoothstep((h - 8.0) / 1.25);
    ops.dawn = 1 - t;
    ops.noon = t;
  } else if (h >= 9.25 && h < 14.75) {
    ops.noon = 1;
  } else if (h >= 14.75 && h < 15.75) {
    const t = smoothstep((h - 14.75) / 1.0);
    ops.noon = 1 - t;
    ops.sunset = t;
  } else if (h >= 15.75 && h < 17.5) {
    ops.sunset = 1;
  } else if (h >= 17.5 && h < 18.35) {
    const t = smoothstep((h - 17.5) / 0.85);
    ops.sunset = 1 - t;
    ops.twilight = t;
  } else if (h >= 18.35 && h < 19.15) {
    ops.twilight = 1;
  } else if (h >= 19.15 && h < 20.15) {
    const t = smoothstep((h - 19.15) / 1.0);
    ops.twilight = 1 - t;
    ops.night = t;
  } else {
    ops.night = 1;
  }

  return ops;
}

/**
 * Unified ON/OFF contract for `effectsEnabled`:
 * - effectsEnabled === true  -> Active visible Layer 1 video/meadow plays AND Layer 2 effects run together!
 * - effectsEnabled === false -> EVERYTHING stops completely (Layer 1 video paused & Layer 2 cleared).
 */
export function shouldPlayLayer1Video(effectsEnabled, slotOpacity = 1) {
  return Boolean(effectsEnabled) && Number(slotOpacity) > 0.01;
}

function resolveWaterShimmerRgb(ops) {
  const wDawn = ops.dawn || 0;
  const wNoon = ops.noon || 0;
  const wSunset = ops.sunset || 0;
  const wTwilight = ops.twilight || 0;
  const wNight = ops.night || 0;
  const total = Math.max(0.001, wDawn + wNoon + wSunset + wTwilight + wNight);

  const r =
    (wDawn * 255 + wNoon * 206 + wSunset * 255 + wTwilight * 212 + wNight * 204) / total;
  const g =
    (wDawn * 222 + wNoon * 246 + wSunset * 204 + wTwilight * 224 + wNight * 230) / total;
  const b =
    (wDawn * 156 + wNoon * 255 + wSunset * 130 + wTwilight * 255 + wNight * 255) / total;

  return [Math.round(r), Math.round(g), Math.round(b)];
}

function scanPerchTargets(viewW, viewH) {
  if (typeof document === 'undefined') return [];
  const els = document.querySelectorAll('.card-pastel, .page-header-glass, header');
  const targets = [];
  for (const el of els) {
    const rect = el.getBoundingClientRect();
    if (rect.width < 120 || rect.height < 28) continue;
    const topY = rect.top;
    if (topY < 16 || topY > viewH - 90) continue;
    const xMin = Math.max(36, rect.left + 26);
    const xMax = Math.min(viewW - 36, rect.right - 26);
    if (xMax - xMin < 52) continue;
    targets.push({ xMin, xMax, y: topY - 4 });
  }
  return targets;
}

function createLayer2Entities(w, h) {
  // 1. Flowing Water Shimmer Ribbons (y: 52% -> 100%)
  const waterRibbons = Array.from({ length: 40 }, (_, idx) => ({
    depth: (idx + Math.random() * 0.85) / 40,
    flowSpeed: rand(0.016, 0.036),
    spread: rand(-0.76, 0.76),
    phase: rand(0, Math.PI * 2),
    pulseSpeed: rand(1.2, 2.6),
    widthFactor: rand(0.24, 0.52),
    baseAlpha: rand(0.26, 0.44),
  }));

  // 2. Soft Volumetric Sunbeams
  const sunRays = Array.from({ length: 5 }, (_, idx) => ({
    angleOffset: -0.34 + idx * 0.17 + rand(-0.03, 0.03),
    widthSpread: rand(0.055, 0.115),
    lengthFactor: rand(0.75, 1.15),
    pulsePhase: rand(0, Math.PI * 2),
    pulseSpeed: rand(0.35, 0.65),
    swayPhase: rand(0, Math.PI * 2),
    baseAlpha: rand(0.07, 0.14),
  }));

  // 3. Sunlit Pollen / Light Dust Motes
  const sunPollen = Array.from({ length: 18 }, () => ({
    x: rand(w * 0.04, w * 0.96),
    y: rand(h * 0.08, h * 0.88),
    r: rand(1.4, 2.8),
    glowR: rand(8, 16),
    vx: rand(5, 13),
    vy: rand(-5, 4),
    swayPhase: rand(0, Math.PI * 2),
    swayFreq: rand(0.45, 1.0),
    pulsePhase: rand(0, Math.PI * 2),
    pulseSpeed: rand(1.1, 2.3),
    baseAlpha: rand(0.3, 0.58),
  }));

  // 4. Crisp Twinkling 4-Point Stars (✦) in the upper half of sky
  const stars = Array.from({ length: 52 }, (_, idx) => ({
    xNorm: rand(0.03, 0.97),
    yNorm: rand(0.03, 0.46),
    size: idx < 14 ? rand(6.2, 10.5) : rand(3.4, 6.0),
    haloR: idx < 14 ? rand(14, 24) : rand(8, 14),
    phase: rand(0, Math.PI * 2),
    speed: rand(1.1, 2.8),
    tint: idx % 4 === 0 ? '#FFF2BF' : idx % 3 === 0 ? '#D8EEFF' : '#FFFFFF',
  }));

  // 5. Glowing Yellow-Green Fireflies over the lower meadow
  const fireflies = Array.from({ length: 26 }, (_, idx) => ({
    x: rand(w * 0.04, w * 0.96),
    y: idx < 21 ? rand(h * 0.54, h * 0.96) : rand(h * 0.34, h * 0.56),
    r: rand(1.7, 3.0),
    glowR: rand(12, 22),
    vx: rand(-10, 10),
    vy: rand(-7, 6),
    driftPhase: rand(0, Math.PI * 2),
    driftFreq: rand(0.5, 1.2),
    pulsePhase: rand(0, Math.PI * 2),
    pulseSpeed: rand(1.3, 2.6),
    meadowBound: idx < 21,
    hue: idx % 3 === 0 ? '#FFF6A8' : '#DCFF78',
  }));

  // 6. BIG Lush 3D Falling Sakura Petals & 5-Petal Blossoms (26–42px petals, 34–52px blossoms)
  const sakuraPetals = Array.from({ length: 16 }, (_, idx) => {
    const isBlossom = idx % 4 === 0;
    return {
      x: rand(-50, w + 50),
      y: rand(-50, h),
      isBlossom,
      size: isBlossom ? rand(34, 52) : rand(26, 42),
      vxBase: rand(14, 28),
      vyBase: rand(16, 30),
      swayAmp: rand(16, 32),
      swayFreq: rand(0.65, 1.25),
      swayPhase: rand(0, Math.PI * 2),
      rot: rand(0, Math.PI * 2),
      rotSpeed: rand(-1.05, 1.05),
      tiltXPhase: rand(0, Math.PI * 2),
      tiltXSpeed: rand(1.2, 2.3),
      tiltYPhase: rand(0, Math.PI * 2),
      tiltYSpeed: rand(0.9, 1.8),
      variantIdx: idx % 2,
      opacity: rand(0.68, 0.88),
    };
  });

  // 7. 4 Big Lush Ghibli Butterflies (68–88px, breezy graceful glide + lively flutter + perching!)
  const variantOrder = [0, 1, 2, 0];
  const butterflies = Array.from({ length: SMART_BUTTERFLY_COUNT }, (_, idx) => {
    const angle = rand(0, Math.PI * 2);
    const speed = rand(32, 48); // Breezy, lively Ghibli glide
    return {
      id: idx,
      state: 'flying',
      x: rand(w * 0.1, w * 0.9),
      y: rand(h * 0.16, h * 0.78),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed * 0.55,
      cruiseSpeed: speed,
      targetAngle: angle,
      turnTimer: rand(1.6, 3.6),
      wingspan: rand(68, 88),
      opacity: rand(0.82, 0.95),
      flapPhase: rand(0, Math.PI * 2),
      flapSpeed: rand(5.6, 7.6), // Lively natural wing beat
      bobPhase: rand(0, Math.PI * 2),
      variantIdx: variantOrder[idx % variantOrder.length],
      perchCooldown: rand(2.2 + idx * 1.8, 5.5 + idx * 2.0),
      perchTimer: 0,
      perchX: 0,
      perchY: 0,
      perchHeading: rand(-0.3, 0.3),
      startleTimer: 0,
    };
  });

  // 8. Dynamic Falling / Shooting Stars queue (spawned periodically at night)
  const shootingStars = [];

  return {
    waterRibbons,
    sunRays,
    sunPollen,
    stars,
    fireflies,
    sakuraPetals,
    butterflies,
    shootingStars,
  };
}

/**
 * Layer 2: Soft Luminous Sun positioned in unobstructed upper sky margin.
 */
function drawLuminousSun(ctx, x, y, dayWeight, warmRatio, timeSec) {
  if (dayWeight <= 0.04) return;
  const pulse = 0.94 + 0.06 * Math.sin(timeSec * 0.9);
  const outerR = 128 * pulse;
  const coreR = 26;

  ctx.save();
  const aura = ctx.createRadialGradient(x, y, 4, x, y, outerR);
  const r = 255;
  const g = Math.round(lerp(246, 212, warmRatio));
  const b = Math.round(lerp(214, 146, warmRatio));
  aura.addColorStop(0, `rgba(255, 254, 244, ${(0.82 * dayWeight).toFixed(3)})`);
  aura.addColorStop(0.24, `rgba(${r}, ${g}, ${b}, ${(0.48 * dayWeight).toFixed(3)})`);
  aura.addColorStop(0.6, `rgba(${r}, ${g}, ${b}, ${(0.14 * dayWeight).toFixed(3)})`);
  aura.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(x, y, outerR, 0, Math.PI * 2);
  ctx.fill();

  const core = ctx.createRadialGradient(x, y, 2, x, y, coreR);
  core.addColorStop(0, `rgba(255, 255, 250, ${(0.95 * dayWeight).toFixed(3)})`);
  core.addColorStop(0.7, `rgba(255, 246, 210, ${(0.72 * dayWeight).toFixed(3)})`);
  core.addColorStop(1, 'rgba(255, 232, 175, 0)');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(x, y, coreR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Layer 2: Luminous Silver-Gold Moon in unobstructed upper sky margin.
 */
function drawLuminousMoon(ctx, x, y, nightWeight, moonSprite, timeSec) {
  if (nightWeight <= 0.04) return;
  const pulse = 0.95 + 0.05 * Math.sin(timeSec * 0.7);
  const haloR = 96 * pulse;
  const discSize = 76;

  ctx.save();
  const halo = ctx.createRadialGradient(x, y, 10, x, y, haloR);
  halo.addColorStop(0, `rgba(255, 250, 224, ${(0.52 * nightWeight).toFixed(3)})`);
  halo.addColorStop(0.42, `rgba(196, 224, 255, ${(0.22 * nightWeight).toFixed(3)})`);
  halo.addColorStop(1, 'rgba(160, 200, 255, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, haloR, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.92 * nightWeight;
  if (isSpriteReady(moonSprite)) {
    ctx.drawImage(moonSprite, x - discSize / 2, y - discSize / 2, discSize, discSize);
  } else {
    ctx.fillStyle = '#FFF7DC';
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Layer 2: Falling / Shooting Stars streaking down across the night sky.
 */
function drawShootingStars(ctx, shootingStars, goldStarSprite, nightWeight) {
  if (!shootingStars.length || nightWeight <= 0.03) return;
  ctx.save();
  for (const s of shootingStars) {
    const progress = s.age / s.duration;
    const alpha = Math.sin(progress * Math.PI) * nightWeight;
    if (alpha <= 0.02) continue;

    const tailX = s.x - s.vx * 0.16;
    const tailY = s.y - s.vy * 0.16;

    const grad = ctx.createLinearGradient(s.x, s.y, tailX, tailY);
    grad.addColorStop(0, `rgba(255, 253, 232, ${(alpha * 0.95).toFixed(3)})`);
    grad.addColorStop(0.42, `rgba(216, 238, 255, ${(alpha * 0.52).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(170, 210, 255, 0)');

    ctx.strokeStyle = grad;
    ctx.lineWidth = 2.1;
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

function drawFourPointStar(ctx, x, y, size, haloR, tint, alpha) {
  if (alpha <= 0.03) return;
  ctx.save();

  const halo = ctx.createRadialGradient(x, y, 0.2, x, y, haloR);
  halo.addColorStop(0, `rgba(255, 252, 236, ${(alpha * 0.65).toFixed(3)})`);
  halo.addColorStop(0.45, `rgba(206, 230, 255, ${(alpha * 0.22).toFixed(3)})`);
  halo.addColorStop(1, 'rgba(180, 215, 255, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, haloR, 0, Math.PI * 2);
  ctx.fill();

  const arm = size;
  const inner = size * 0.16;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = tint;
  ctx.beginPath();
  ctx.moveTo(x, y - arm);
  ctx.quadraticCurveTo(x + inner * 0.4, y - inner * 0.4, x + arm * 0.86, y);
  ctx.quadraticCurveTo(x + inner * 0.4, y + inner * 0.4, x, y + arm);
  ctx.quadraticCurveTo(x - inner * 0.4, y + inner * 0.4, x - arm * 0.86, y);
  ctx.quadraticCurveTo(x - inner * 0.4, y - inner * 0.4, x, y - arm);
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = Math.min(1, alpha * 1.15);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(x, y, Math.max(1.0, size * 0.15), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWaterShimmer(ctx, ribbons, w, h, ops, timeSec, dt, maxCount = ribbons.length) {
  const shimmerRgb = resolveWaterShimmerRgb(ops);
  const count = Math.min(ribbons.length, Math.max(1, maxCount));

  ctx.save();
  for (let i = 0; i < count; i++) {
    const rb = ribbons[i];
    rb.depth += rb.flowSpeed * dt;
    if (rb.depth > 1) {
      rb.depth -= 1;
      rb.spread = rand(-0.78, 0.78);
    }

    const d = rb.depth;
    const y = h * (0.52 + d * 0.48);
    const streamCenterX = w * (0.505 + Math.sin(d * Math.PI * 1.42 + 0.45) * 0.075);
    const streamHalfW = w * (0.022 + Math.pow(d, 1.48) * 0.168);

    const waveX =
      Math.sin(y * 0.065 + timeSec * 1.75 + rb.phase) * (2.2 + d * 9.5) +
      Math.sin(y * 0.135 - timeSec * 1.15 + rb.phase * 0.7) * (1.0 + d * 3.8);

    const x = streamCenterX + rb.spread * streamHalfW + waveX;
    const halfLen = Math.max(8, streamHalfW * rb.widthFactor * (0.45 + d * 0.65));
    const thickness = 1.1 + d * 2.2;

    const edgeEnvelope = Math.sin(d * Math.PI);
    const pulse = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(timeSec * rb.pulseSpeed + rb.phase));
    const peakAlpha = rb.baseAlpha * pulse * (0.35 + 0.65 * edgeEnvelope);
    if (peakAlpha < 0.04) continue;

    const grad = ctx.createLinearGradient(x - halfLen, y, x + halfLen, y);
    grad.addColorStop(0, rgbToCss(shimmerRgb, 0));
    grad.addColorStop(0.28, rgbToCss(shimmerRgb, peakAlpha * 0.55));
    grad.addColorStop(0.5, rgbToCss(shimmerRgb, peakAlpha));
    grad.addColorStop(0.72, rgbToCss(shimmerRgb, peakAlpha * 0.55));
    grad.addColorStop(1, rgbToCss(shimmerRgb, 0));

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(x, y, halfLen, thickness * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawVolumetricSunRays(ctx, rays, w, h, sunX, sunY, dayWeight, warmRatio, timeSec) {
  if (dayWeight <= 0.03) return;
  const originX = sunX;
  const originY = Math.min(sunY, h * 0.22);

  const r = 255;
  const g = Math.round(lerp(249, 222, warmRatio));
  const b = Math.round(lerp(232, 164, warmRatio));

  const towardCenterAngle = Math.atan2(h * 0.72 - originY, w * 0.5 - originX);

  ctx.save();
  for (const ray of rays) {
    const breathe = 0.55 + 0.45 * Math.sin(timeSec * ray.pulseSpeed + ray.pulsePhase);
    const alpha = ray.baseAlpha * breathe * dayWeight;
    if (alpha <= 0.01) continue;

    const baseAngle =
      towardCenterAngle +
      ray.angleOffset +
      Math.sin(timeSec * 0.22 + ray.swayPhase) * 0.025;
    const len = Math.max(w, h) * ray.lengthFactor;
    const halfSpread = ray.widthSpread;

    const endX1 = originX + Math.cos(baseAngle - halfSpread) * len;
    const endY1 = originY + Math.sin(baseAngle - halfSpread) * len;
    const endX2 = originX + Math.cos(baseAngle + halfSpread) * len;
    const endY2 = originY + Math.sin(baseAngle + halfSpread) * len;
    const midEndX = (endX1 + endX2) * 0.5;
    const midEndY = (endY1 + endY2) * 0.5;

    const grad = ctx.createLinearGradient(originX, originY, midEndX, midEndY);
    grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${(alpha * 1.1).toFixed(3)})`);
    grad.addColorStop(0.45, `rgba(${r}, ${g}, ${b}, ${(alpha * 0.48).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(originX, originY);
    ctx.lineTo(endX1, endY1);
    ctx.lineTo(endX2, endY2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawSunPollenMote(ctx, m, timeSec, dayWeight, warmTint) {
  const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(timeSec * m.pulseSpeed + m.pulsePhase));
  const alpha = m.baseAlpha * pulse * dayWeight;
  if (alpha <= 0.02) return;
  const rgb = warmTint ? '255, 232, 180' : '255, 253, 240';

  ctx.save();
  const halo = ctx.createRadialGradient(m.x, m.y, 0.2, m.x, m.y, m.glowR);
  halo.addColorStop(0, `rgba(${rgb}, ${(alpha * 0.85).toFixed(3)})`);
  halo.addColorStop(0.5, `rgba(${rgb}, ${(alpha * 0.25).toFixed(3)})`);
  halo.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(m.x, m.y, m.glowR, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = Math.min(1, alpha);
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(m.x, m.y, m.r * 0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFirefly(ctx, f, timeSec, nightWeight) {
  const pulse = 0.22 + 0.78 * (0.5 + 0.5 * Math.sin(timeSec * f.pulseSpeed + f.pulsePhase));
  const glowRadius = f.glowR * (0.82 + 0.3 * pulse);
  const a = pulse * nightWeight;
  if (a <= 0.02) return;

  ctx.save();
  const halo = ctx.createRadialGradient(f.x, f.y, 0.4, f.x, f.y, glowRadius);
  halo.addColorStop(0, `rgba(244, 255, 148, ${(0.88 * a).toFixed(3)})`);
  halo.addColorStop(0.42, `rgba(196, 250, 114, ${(0.36 * a).toFixed(3)})`);
  halo.addColorStop(1, 'rgba(170, 242, 96, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(f.x, f.y, glowRadius, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = (0.45 + 0.55 * pulse) * nightWeight;
  ctx.fillStyle = f.hue;
  ctx.beginPath();
  ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSakuraPetal3D(ctx, p, sprite, dayWeight) {
  const alpha = p.opacity * dayWeight;
  if (alpha <= 0.03) return;
  const scaleX = 0.36 + 0.64 * Math.abs(Math.cos(p.tiltXPhase));
  const scaleY = 0.62 + 0.38 * Math.abs(Math.sin(p.tiltYPhase));

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.rot);
  ctx.scale(scaleX, scaleY);
  ctx.globalAlpha = alpha;
  if (isSpriteReady(sprite)) {
    ctx.drawImage(sprite, -p.size / 2, -p.size / 2, p.size, p.size);
  } else {
    ctx.fillStyle = '#FFD1DF';
    ctx.beginPath();
    ctx.ellipse(0, 0, p.size * 0.42, p.size * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

const MINIMAL_WATER_WAVES = [
  {
    baseYRatio: 0.18,
    thickness: 76,
    amp1: 18,
    amp2: 12,
    freq1: 0.0022,
    freq2: 0.0044,
    speed1: 0.0006,
    speed2: 0.0009,
    dayC1: 'rgba(242, 156, 163, 0.13)',
    dayC2: 'rgba(246, 196, 83, 0.10)',
    nightC1: 'rgba(242, 156, 163, 0.09)',
    nightC2: 'rgba(246, 196, 83, 0.07)',
  },
  {
    baseYRatio: 0.42,
    thickness: 90,
    amp1: 22,
    amp2: 14,
    freq1: 0.0018,
    freq2: 0.0036,
    speed1: -0.0007,
    speed2: 0.0008,
    dayC1: 'rgba(246, 196, 83, 0.11)',
    dayC2: 'rgba(242, 156, 163, 0.12)',
    nightC1: 'rgba(246, 196, 83, 0.075)',
    nightC2: 'rgba(242, 156, 163, 0.085)',
  },
  {
    baseYRatio: 0.66,
    thickness: 82,
    amp1: 20,
    amp2: 13,
    freq1: 0.0023,
    freq2: 0.0042,
    speed1: 0.0008,
    speed2: -0.0006,
    dayC1: 'rgba(242, 156, 163, 0.14)',
    dayC2: 'rgba(246, 196, 83, 0.11)',
    nightC1: 'rgba(242, 156, 163, 0.095)',
    nightC2: 'rgba(246, 196, 83, 0.075)',
  },
  {
    baseYRatio: 0.88,
    thickness: 96,
    amp1: 24,
    amp2: 15,
    freq1: 0.0016,
    freq2: 0.0034,
    speed1: -0.0006,
    speed2: 0.0007,
    dayC1: 'rgba(246, 196, 83, 0.12)',
    dayC2: 'rgba(242, 156, 163, 0.10)',
    nightC1: 'rgba(246, 196, 83, 0.08)',
    nightC2: 'rgba(242, 156, 163, 0.065)',
  },
];

/**
 * Mavis Portfolio-inspired flowing silk-water wave ribbons for Minimalist backdrop mode.
 */
function drawMinimalWaterWaves(ctx, width, height, timeMs, isNight, isMobile = false) {
  const step = isMobile ? 32 : 22;
  const waveCount = isMobile ? 2 : MINIMAL_WATER_WAVES.length;
  for (let i = 0; i < waveCount; i++) {
    const wave = MINIMAL_WATER_WAVES[isMobile ? i * 2 : i];
    const baseY = height * wave.baseYRatio;

    ctx.save();
    ctx.beginPath();
    for (let x = 0; x <= width + step; x += step) {
      const y =
        baseY +
        Math.sin(x * wave.freq1 + timeMs * wave.speed1) * wave.amp1 +
        Math.cos(x * wave.freq2 + timeMs * wave.speed2) * wave.amp2;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let x = width + step; x >= -step; x -= step) {
      const y =
        baseY +
        wave.thickness +
        Math.sin(x * wave.freq1 + timeMs * wave.speed1 + 0.35) * wave.amp1 +
        Math.cos(x * wave.freq2 + timeMs * wave.speed2 + 0.25) * wave.amp2;
      ctx.lineTo(x, y);
    }
    ctx.closePath();

    const c1 = isNight ? wave.nightC1 : wave.dayC1;
    const c2 = isNight ? wave.nightC2 : wave.dayC2;
    const grad = ctx.createLinearGradient(0, baseY - 20, width, baseY + wave.thickness + 20);
    grad.addColorStop(0, c1);
    grad.addColorStop(0.5, c2);
    grad.addColorStop(1, c1);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
  }
}

export default function AmbientSkyCanvas({ zenMode = false, effectsEnabled: effectsProp }) {
  const {
    themeMode,
    backgroundStyle,
    bgMotionEnabled,
    minimalWavesEnabled,
    effectiveTheme,
    effectiveDecimalHour,
    ambientEffectsEnabled: contextAmbientEnabled,
  } = useTheme();

  // Strictly separated layer controls:
  // - isBgMotionOn (Layer 1 Scenic): `.mp4` video playback & swaying meadow grass/flowers fallback
  // - isMinimalWavesOn (Layer 1 Minimal): flowing pastel silk-water wave ribbons (Mavis Portfolio style)
  // - effectsEnabled (Layer 2): top-layer butterflies, large sakura petals/blossoms, sun/moon, stars & fireflies
  const isMinimalBg = backgroundStyle === 'minimal';
  const isBgMotionOn = !isMinimalBg && Boolean(bgMotionEnabled);
  const isMinimalWavesOn = isMinimalBg && Boolean(minimalWavesEnabled);
  const effectsEnabled =
    typeof effectsProp === 'boolean' ? effectsProp : Boolean(contextAmbientEnabled);

  // Layer 1 video refs + Multi-Layer Meadow fallback canvas ref
  const videoRefs = useRef({});
  const videoRef = useRef(null);
  const meadowCanvasRef = useRef(null);
  const [failedVideos, setFailedVideos] = useState({});
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );

  useEffect(() => {
    const onResize = () => setIsMobileViewport(window.innerWidth < 768);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Layer 2 canvas refs (optical celestials/stars/fireflies + foreground smart butterflies/petals)
  const lightCanvasRef = useRef(null);
  const livingCanvasRef = useRef(null);

  const layerOpacities = useMemo(
    () => computeBackgroundLayerOpacities(themeMode, effectiveDecimalHour),
    [themeMode, effectiveDecimalHour]
  );

  // Instant matching backdrop behind media (cozy minimal ivory/espresso in minimal mode; sky gradient in scenic mode)
  const fallbackBackdrop = useMemo(() => {
    if (isMinimalBg) {
      return effectiveTheme === 'night'
        ? 'radial-gradient(ellipse at 50% -10%, rgba(242, 156, 163, 0.08) 0%, rgba(28, 21, 19, 0) 62%), #1C1513'
        : 'radial-gradient(ellipse at 50% -10%, rgba(250, 218, 221, 0.28) 0%, rgba(255, 251, 245, 0) 62%), #FFFBF5';
    }
    const a = getAtmosphereAtHour(effectiveDecimalHour ?? 11.0);
    return `linear-gradient(180deg, ${rgbToCss(a.skyTop)} 0%, ${rgbToCss(a.skyMid)} 55%, ${rgbToCss(a.skyHorizon)} 100%)`;
  }, [isMinimalBg, effectiveTheme, effectiveDecimalHour]);

  const handleVideoError = useCallback((slotId) => {
    setFailedVideos((prev) => (prev[slotId] ? prev : { ...prev, [slotId]: true }));
  }, []);

  const syncSingleVideoPlayback = useCallback((el, slotOpacity, shouldRunBgMotion) => {
    if (!el) return;
    const isReduced =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    const isHidden = typeof document !== 'undefined' && document.hidden;
    if (!isReduced && !isHidden && shouldPlayLayer1Video(shouldRunBgMotion, slotOpacity)) {
      const maybePromise = el.play?.();
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {});
      }
    } else {
      el.pause?.();
    }
  }, []);

  // =========================================================================
  // LAYER 1 VIDEO CONTROL (Independent from Layer 2 top effects!):
  // - Scenic + bgMotionEnabled === true  -> Layer 1 `.mp4` plays smoothly
  // - Minimal OR bgMotionEnabled === false -> Layer 1 `.mp4` pauses (static photo)
  // =========================================================================
  useEffect(() => {
    let dominantId = null;
    let maxOp = -1;
    for (const layer of BACKGROUND_LAYERS) {
      const op = layerOpacities[layer.id] ?? 0;
      if (!failedVideos[layer.id] && videoRefs.current[layer.id] && op > maxOp) {
        maxOp = op;
        dominantId = layer.id;
      }
    }
    videoRef.current = dominantId ? videoRefs.current[dominantId] : null;

    if (!isBgMotionOn) {
      videoRef.current?.pause?.();
      for (const layer of BACKGROUND_LAYERS) {
        videoRefs.current[layer.id]?.pause?.();
      }
    } else {
      const primaryPromise = videoRef.current?.play?.();
      if (primaryPromise && typeof primaryPromise.catch === 'function') {
        primaryPromise.catch(() => {});
      }
      for (const layer of BACKGROUND_LAYERS) {
        const el = videoRefs.current[layer.id];
        const op = layerOpacities[layer.id] ?? 0;
        syncSingleVideoPlayback(el, op, true);
      }
    }
  }, [isBgMotionOn, layerOpacities, failedVideos, syncSingleVideoPlayback]);

  // Keep latest reactive values in ref for the 60fps animation loop
  const stateRef = useRef({
    themeMode,
    isMinimalBg,
    isBgMotionOn,
    isMinimalWavesOn,
    isNightTheme: effectiveTheme === 'night',
    decimalHour: effectiveDecimalHour ?? 11.0,
    layerOpacities,
    failedVideos,
    zenMode: Boolean(zenMode),
    effectsEnabled,
  });

  useEffect(() => {
    stateRef.current = {
      themeMode,
      isMinimalBg,
      isBgMotionOn,
      isMinimalWavesOn,
      isNightTheme: effectiveTheme === 'night',
      decimalHour: effectiveDecimalHour ?? 11.0,
      layerOpacities,
      failedVideos,
      zenMode: Boolean(zenMode),
      effectsEnabled,
    };
  }, [
    themeMode,
    isMinimalBg,
    isBgMotionOn,
    isMinimalWavesOn,
    effectiveTheme,
    effectiveDecimalHour,
    layerOpacities,
    failedVideos,
    zenMode,
    effectsEnabled,
  ]);

  // =========================================================================
  // UNIFIED 60FPS ANIMATION LOOP:
  // - effectsEnabled === true  -> Layer 1 100% STATIC (video paused & meadowCanvas cleared)
  //                               + Layer 2 runs full Sun/Moon/Stars/Fireflies/Butterflies/Petals!
  // - effectsEnabled === false -> Layer 2 cleared + Layer 1 plays `.mp4` video OR runs
  //                               the Multi-Layer Meadow Animation from `meadowLayer1Renderer.js`!
  // =========================================================================
  useEffect(() => {
    const meadowCanvas = meadowCanvasRef.current;
    const lightCanvas = lightCanvasRef.current;
    const livingCanvas = livingCanvasRef.current;
    if (!meadowCanvas || !lightCanvas || !livingCanvas) return undefined;
    const meadowCtx = meadowCanvas.getContext('2d', { alpha: true });
    const lightCtx = lightCanvas.getContext('2d', { alpha: true });
    const livingCtx = livingCanvas.getContext('2d', { alpha: true });
    if (!meadowCtx || !lightCtx || !livingCtx) return undefined;

    const reducedMotionMq =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let reducedMotion = Boolean(reducedMotionMq?.matches);

    let width = window.innerWidth;
    let height = window.innerHeight;
    let isMobile = width < 768;
    // Cap canvas DPR: 1.0 on Mobile (<768px) for 2.25x lower GPU fill-rate & zero touch freeze; <= 1.5 on Tablet/Desktop
    let dpr = isMobile ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      isMobile = width < 768;
      dpr = isMobile ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      for (const [cvs, ctx] of [
        [meadowCanvas, meadowCtx],
        [lightCanvas, lightCtx],
        [livingCanvas, livingCtx],
      ]) {
        cvs.width = Math.floor(width * dpr);
        cvs.height = Math.floor(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    resize();

    const sprites = getNatureSprites();
    const meadowEntities = createMeadowLayer1Entities();
    const entities = createLayer2Entities(width, height);
    let nextShootingStarSec = rand(2.2, 5.2);

    // Cursor tracking strictly for Smart Butterfly startle (< 80px) — ZERO Layer 1 parallax!
    const pointer = { x: -9999, y: -9999 };

    const handlePointerMove = (e) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    };

    const handlePointerLeave = () => {
      pointer.x = -9999;
      pointer.y = -9999;
    };

    let perchTargets = scanPerchTargets(width, height);
    let lastPerchScanMs = performance.now();
    let lastScrollY = window.scrollY;

    const handleScroll = () => {
      const nextY = window.scrollY;
      const dy = nextY - lastScrollY;
      lastScrollY = nextY;
      for (const b of entities.butterflies) {
        if (b.state === 'perched') {
          b.y -= dy;
          b.perchY -= dy;
          if (b.y < 16 || b.y > height - 60) {
            b.state = 'flying';
            b.vy = -38;
            b.perchCooldown = rand(3.5, 7.0);
          }
        } else if (b.state === 'approaching') {
          b.perchY -= dy;
        }
      }
      lastPerchScanMs = 0;
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerleave', handlePointerLeave, { passive: true });
    window.addEventListener('scroll', handleScroll, { passive: true });

    let rafId = 0;
    let lastFrameMs = performance.now();
    let clearedMeadow = false;
    let clearedLayer2 = false;
    let isTabHidden = typeof document !== 'undefined' ? document.hidden : false;

    const pauseAllVideos = () => {
      for (const layer of BACKGROUND_LAYERS) {
        videoRefs.current[layer.id]?.pause?.();
      }
    };

    const resumeActiveVideos = () => {
      const { isBgMotionOn: curBgOn, layerOpacities: curOps } = stateRef.current;
      if (!curBgOn) return;
      for (const layer of BACKGROUND_LAYERS) {
        const el = videoRefs.current[layer.id];
        const op = curOps?.[layer.id] ?? 0;
        if (el && shouldPlayLayer1Video(true, op)) {
          const p = el.play?.();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        }
      }
    };

    const stopLoop = () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const startLoop = () => {
      if (rafId || isTabHidden || reducedMotion) return;
      lastFrameMs = performance.now();
      rafId = window.requestAnimationFrame(renderFrame);
    };

    const clearAllCanvases = () => {
      meadowCtx.clearRect(0, 0, width, height);
      lightCtx.clearRect(0, 0, width, height);
      livingCtx.clearRect(0, 0, width, height);
      clearedMeadow = true;
      clearedLayer2 = true;
    };

    const handleVisibilityChange = () => {
      isTabHidden = document.hidden;
      document.documentElement.setAttribute('data-tab-hidden', isTabHidden ? 'true' : 'false');
      if (isTabHidden) {
        stopLoop();
        pauseAllVideos();
      } else if (!reducedMotion) {
        resumeActiveVideos();
        startLoop();
      }
    };

    const handleReducedMotionChange = (e) => {
      reducedMotion = Boolean(e?.matches ?? reducedMotionMq?.matches);
      if (reducedMotion) {
        stopLoop();
        pauseAllVideos();
        clearAllCanvases();
      } else if (!isTabHidden) {
        resumeActiveVideos();
        startLoop();
      }
    };

    document.documentElement.setAttribute('data-tab-hidden', isTabHidden ? 'true' : 'false');
    document.addEventListener('visibilitychange', handleVisibilityChange);
    reducedMotionMq?.addEventListener?.('change', handleReducedMotionChange);
    if (reducedMotion) {
      pauseAllVideos();
      clearAllCanvases();
    }

    const triggerStartle = (b) => {
      b.state = 'startled';
      b.startleTimer = rand(0.85, 1.2);
      const dx = b.x - pointer.x;
      const dy = b.y - pointer.y;
      const awayAngle =
        Math.hypot(dx, dy) > 1 ? Math.atan2(dy, dx) + rand(-0.35, 0.35) : -Math.PI / 2;
      const burstSpeed = rand(82, 118);
      b.vx = Math.cos(awayAngle) * burstSpeed;
      b.vy = Math.min(-36, Math.sin(awayAngle) * burstSpeed - 22);
      b.targetAngle = awayAngle;
      b.perchCooldown = rand(5.5, 11.0);
    };

    const pickFreePerchTarget = (selfId) => {
      if (!perchTargets.length) return null;
      for (let attempt = 0; attempt < 6; attempt++) {
        const seg = perchTargets[Math.floor(Math.random() * perchTargets.length)];
        const px = rand(seg.xMin, seg.xMax);
        const py = seg.y;
        const tooCloseToMouse =
          Math.hypot(pointer.x - px, pointer.y - py) < STARTLE_RADIUS_PX + 35;
        if (tooCloseToMouse) continue;
        const crowded = entities.butterflies.some(
          (other) =>
            other.id !== selfId &&
            (other.state === 'perched' || other.state === 'approaching') &&
            Math.hypot(other.perchX - px, other.perchY - py) < 72
        );
        if (!crowded) return { x: px, y: py };
      }
      return null;
    };

    const renderFrame = (nowMs) => {
      if (isTabHidden || document.hidden || reducedMotion) {
        rafId = 0;
        return;
      }

      // On Mobile (< 768px), throttle ambient canvas loop to ~24fps so touch & scroll stay locked at silky 60fps
      if (isMobile && nowMs - lastFrameMs < 38) {
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }

      const dt = Math.min(0.06, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;
      const timeSec = nowMs / 1000;
      const mobileScale = isMobile ? 0.45 : 1;

      const {
        themeMode: curThemeMode,
        isMinimalBg: curMinimalBg,
        isBgMotionOn: curBgMotionOn,
        isMinimalWavesOn: curMinimalWavesOn,
        isNightTheme: curNightTheme,
        decimalHour,
        layerOpacities: ops,
        failedVideos: failedMap,
        zenMode: isZen,
        effectsEnabled: isLayer2On,
      } = stateRef.current;

      // Determine dominant active time slot
      let dominantSlot = 'noon';
      let dominantOp = -1;
      for (const layer of BACKGROUND_LAYERS) {
        const op = ops[layer.id] ?? 0;
        if (op > dominantOp) {
          dominantOp = op;
          dominantSlot = layer.id;
        }
      }

      // ===================================================================
      // LAYER 1 (INDEPENDENT):
      // - Scenic mode + curBgMotionOn: Multi-Layer Meadow grass/flowers/stream motion (Desktop/Tablet only —
      //   skip 340-blade grass path redraw on Mobile <768px so phones never stutter or drop touch events!)
      // - Minimal mode + curMinimalWavesOn: Flowing silk-water ribbons (Mavis Portfolio style)
      // ===================================================================
      const meadowActive = !isMobile && !reducedMotion && curBgMotionOn && Boolean(failedMap[dominantSlot]);
      const minimalWavesActive = !reducedMotion && curMinimalWavesOn;
      if (minimalWavesActive) {
        meadowCtx.clearRect(0, 0, width, height);
        drawMinimalWaterWaves(meadowCtx, width, height, nowMs, curNightTheme, isMobile);
        clearedMeadow = false;
      } else if (meadowActive) {
        meadowCtx.clearRect(0, 0, width, height);
        drawMeadowLayer1Motion(meadowCtx, meadowEntities, width, height, dominantSlot, timeSec, mobileScale);
        clearedMeadow = false;
      } else if (!clearedMeadow) {
        meadowCtx.clearRect(0, 0, width, height);
        clearedMeadow = true;
      }

      // ===================================================================
      // LAYER 2 (INDEPENDENT): Top-layer Butterflies, Petals, Stars & Fireflies
      // Driven STRICTLY by `isLayer2On` (from Effects ✨ menu)!
      // ===================================================================
      if (!isLayer2On || reducedMotion) {
        if (!clearedLayer2) {
          lightCtx.clearRect(0, 0, width, height);
          livingCtx.clearRect(0, 0, width, height);
          clearedLayer2 = true;
        }
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }
      clearedLayer2 = false;

      const atmo = getAtmosphereAtHour(decimalHour);
      const dayWeight = clamp01((ops.dawn || 0) + (ops.noon || 0) + (ops.sunset || 0));
      const nightWeight = clamp01((ops.twilight || 0) + (ops.night || 0));
      const totalDay = Math.max(0.001, (ops.dawn || 0) + (ops.noon || 0) + (ops.sunset || 0));
      const warmRatio = ((ops.dawn || 0) + (ops.sunset || 0)) / totalDay;
      const warmSunTint = warmRatio > 0.5;

      // Skip DOM layout reflow perch-scanning on Mobile to keep scroll/tap zero-jank
      if (!isMobile && !isZen && nowMs - lastPerchScanMs > 1200) {
        perchTargets = scanPerchTargets(width, height);
        lastPerchScanMs = nowMs;
      } else if ((isMobile || isZen) && perchTargets.length > 0) {
        perchTargets = [];
      }

      // ===================================================================
      // LAYER 2A: CELESTIALS (SUN & MOON), SHOOTING STARS, 4-POINT STARS ✦,
      // VOLUMETRIC SUN RAYS, STREAM SHIMMER, POLLEN & MEADOW FIREFLIES
      // ===================================================================
      lightCtx.clearRect(0, 0, width, height);

      // Stream shimmer (scenic mode only — 50% fewer ribbons on mobile)
      if (!curMinimalBg && !meadowActive) {
        drawWaterShimmer(
          lightCtx,
          entities.waterRibbons,
          width,
          height,
          ops,
          timeSec,
          dt,
          Math.max(1, Math.round(entities.waterRibbons.length * mobileScale))
        );
      }

      // Daytime: Luminous Sun + Volumetric Light Rays + Sun Pollen (scenic mode only)
      if (!curMinimalBg && dayWeight > 0.03) {
        const sunPos = computeCelestialScreenPos(width, height, {
          themeMode: curThemeMode,
          isDay: true,
          sunProgress: atmo.sunProgress,
          moonProgress: atmo.moonProgress,
        });
        drawVolumetricSunRays(
          lightCtx,
          isMobile ? entities.sunRays.slice(0, 3) : entities.sunRays,
          width,
          height,
          sunPos.x,
          sunPos.y,
          dayWeight,
          warmRatio,
          timeSec
        );
        drawLuminousSun(lightCtx, sunPos.x, sunPos.y, dayWeight, warmRatio, timeSec);

        const pollenLimit = Math.max(1, Math.round(entities.sunPollen.length * mobileScale));
        for (let i = 0; i < pollenLimit; i++) {
          const m = entities.sunPollen[i];
          m.x += (m.vx + Math.sin(timeSec * m.swayFreq + m.swayPhase) * 8) * dt;
          m.y += (m.vy + Math.cos(timeSec * m.swayFreq * 0.75 + m.swayPhase) * 5) * dt;
          if (m.x > width + 24) m.x = -20;
          if (m.x < -24) m.x = width + 20;
          if (m.y < -24) m.y = height + 20;
          if (m.y > height + 24) m.y = -20;
          drawSunPollenMote(lightCtx, m, timeSec, dayWeight, warmSunTint);
        }
      }

      // Twilight & Night: Luminous Moon (scenic) + Twinkling 4-Point Stars (✦) + Shooting Stars + Fireflies
      if (nightWeight > 0.03) {
        if (!curMinimalBg) {
          const moonPos = computeCelestialScreenPos(width, height, {
            themeMode: curThemeMode,
            isDay: false,
            sunProgress: atmo.sunProgress,
            moonProgress: atmo.moonProgress,
          });
          drawLuminousMoon(lightCtx, moonPos.x, moonPos.y, nightWeight, sprites.moon, timeSec);
        }

        const starScale = curMinimalBg ? 0.65 : 1.0;
        const starLimit = Math.max(1, Math.round(entities.stars.length * mobileScale));
        for (let i = 0; i < starLimit; i++) {
          const st = entities.stars[i];
          const twinkle = Math.pow(0.5 + 0.5 * Math.sin(timeSec * st.speed + st.phase), 2.2);
          const alpha = (0.14 + 0.86 * twinkle) * nightWeight * starScale;
          if (alpha < 0.06) continue;
          const sx = st.xNorm * width;
          const sy = st.yNorm * height;
          const sz = st.size * (0.76 + 0.34 * twinkle);
          drawFourPointStar(lightCtx, sx, sy, sz, st.haloR, st.tint, alpha);
        }

        // Spawn & animate graceful falling / shooting stars from upper sky
        nextShootingStarSec -= dt;
        if (nextShootingStarSec <= 0) {
          nextShootingStarSec = isZen ? rand(2.0, 4.5) : rand(3.5, 7.5);
          const fromLeft = Math.random() < 0.55;
          entities.shootingStars.push({
            x: fromLeft ? rand(width * 0.08, width * 0.52) : rand(width * 0.48, width * 0.92),
            y: rand(height * 0.04, height * 0.24),
            vx: (fromLeft ? 1 : -1) * rand(320, 540),
            vy: rand(140, 260),
            age: 0,
            duration: rand(0.7, 1.15),
          });
        }
        for (let i = entities.shootingStars.length - 1; i >= 0; i--) {
          const s = entities.shootingStars[i];
          s.age += dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          if (s.age >= s.duration) entities.shootingStars.splice(i, 1);
        }
        drawShootingStars(lightCtx, entities.shootingStars, sprites.goldStar, nightWeight);

        const fireflyLimit = Math.max(1, Math.round(entities.fireflies.length * mobileScale));
        for (let i = 0; i < fireflyLimit; i++) {
          const f = entities.fireflies[i];
          f.x += (f.vx + Math.sin(timeSec * f.driftFreq + f.driftPhase) * 12) * dt;
          f.y += (f.vy + Math.cos(timeSec * f.driftFreq * 0.75 + f.driftPhase) * 7) * dt;
          if (f.meadowBound) {
            if (f.y < height * 0.52) f.vy = Math.abs(f.vy);
            if (f.y > height * 0.96) f.vy = -Math.abs(f.vy);
          } else {
            if (f.y < -20) f.y = height + 16;
            if (f.y > height + 20) f.y = -16;
          }
          if (f.x < -22) f.x = width + 18;
          if (f.x > width + 22) f.x = -18;
          drawFirefly(lightCtx, f, timeSec, nightWeight * (curMinimalBg ? 0.72 : 1.0));
        }
      }

      // ===================================================================
      // LAYER 2B: DAYTIME ONLY — 3D FALLING SAKURA PETALS & SMART BUTTERFLIES
      // (Mobile < 768px renders 50% count: 8 petals & 2 butterflies for 60fps!)
      // ===================================================================
      livingCtx.clearRect(0, 0, width, height);

      if (dayWeight > 0.05) {
        const basePetalCount = isZen ? entities.sakuraPetals.length : curMinimalBg ? 12 : 16;
        const petalCount = Math.max(1, Math.round(basePetalCount * mobileScale));
        for (let i = 0; i < petalCount; i++) {
          const p = entities.sakuraPetals[i];
          p.x += (p.vxBase + Math.sin(timeSec * p.swayFreq + p.swayPhase) * p.swayAmp) * dt;
          p.y += p.vyBase * dt;
          p.rot += p.rotSpeed * dt;
          p.tiltXPhase += p.tiltXSpeed * dt;
          p.tiltYPhase += p.tiltYSpeed * dt;

          if (p.y > height + 40) {
            p.y = -36;
            p.x = rand(-60, width * 0.95);
          }
          if (p.x > width + 44) {
            p.x = -36;
            p.y = rand(-20, height * 0.7);
          }
          const sprite = p.isBlossom
            ? sprites.blossoms[p.variantIdx % sprites.blossoms.length]
            : sprites.thinPetals[p.variantIdx % sprites.thinPetals.length];
          drawSakuraPetal3D(livingCtx, p, sprite, dayWeight);
        }

        const butterflyLimit = Math.max(1, Math.round(entities.butterflies.length * mobileScale));
        for (let bi = 0; bi < butterflyLimit; bi++) {
          const b = entities.butterflies[bi];
          const distToMouse = Math.hypot(pointer.x - b.x, pointer.y - b.y);

          if (b.state === 'perched') {
            if (distToMouse < STARTLE_RADIUS_PX) {
              triggerStartle(b);
            } else {
              b.perchTimer -= dt;
              // Ultra-calm slow rhythmic resting wing breath while perched
              b.flapPhase += 1.85 * dt;
              if (b.perchTimer <= 0 || isZen) {
                b.state = 'flying';
                const takeOffAngle = -Math.PI * 0.5 + rand(-0.85, 0.85);
                b.targetAngle = takeOffAngle;
                b.vx = Math.cos(takeOffAngle) * (b.cruiseSpeed * 1.15);
                b.vy = Math.sin(takeOffAngle) * (b.cruiseSpeed * 1.15);
                b.perchCooldown = rand(6.5, 13.0);
              }
            }
          } else if (b.state === 'approaching') {
            if (distToMouse < STARTLE_RADIUS_PX) {
              triggerStartle(b);
            } else if (isZen) {
              b.state = 'flying';
              b.perchCooldown = rand(5.0, 9.5);
            } else {
              const dx = b.perchX - b.x;
              const dy = b.perchY - b.y;
              const dist = Math.hypot(dx, dy);
              if (dist < 8) {
                b.x = b.perchX;
                b.y = b.perchY;
                b.vx = 0;
                b.vy = 0;
                b.state = 'perched';
                b.perchTimer = rand(3.0, 5.0); // Rest serenely 3–5s on card/Navbar top rim
                b.perchHeading = rand(-0.28, 0.28);
              } else {
                const desiredSpeed = Math.min(b.cruiseSpeed * 1.15, Math.max(22, dist * 1.05));
                const dirX = dx / dist;
                const dirY = dy / dist;
                b.vx += (dirX * desiredSpeed - b.vx) * Math.min(1, dt * 3.2);
                b.vy += (dirY * desiredSpeed - b.vy) * Math.min(1, dt * 3.2);
                b.x += b.vx * dt;
                b.y += b.vy * dt;
                b.flapPhase += b.flapSpeed * (dist < 42 ? 1.08 : 0.95) * dt;
              }
            }
          } else if (b.state === 'startled') {
            b.startleTimer -= dt;
            const drag = Math.pow(0.42, dt);
            b.vx *= drag;
            b.vy *= drag;
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            b.flapPhase += 12.5 * dt;
            if (b.startleTimer <= 0) {
              b.state = 'flying';
              b.targetAngle = Math.atan2(b.vy, b.vx);
            }
          } else {
            b.turnTimer -= dt;
            if (b.turnTimer <= 0) {
              b.turnTimer = rand(1.6, 3.6);
              b.targetAngle += rand(-0.9, 0.9);
            }

            const margin = 80;
            if (b.x < margin) b.targetAngle = rand(-0.55, 0.55);
            else if (b.x > width - margin) b.targetAngle = Math.PI + rand(-0.55, 0.55);
            if (b.y < margin) b.targetAngle = Math.PI * 0.5 + rand(-0.6, 0.6);
            else if (b.y > height - margin) b.targetAngle = -Math.PI * 0.5 + rand(-0.6, 0.6);

            if (distToMouse < STARTLE_RADIUS_PX) {
              b.targetAngle = Math.atan2(b.y - pointer.y, b.x - pointer.x);
            }

            const desiredVx = Math.cos(b.targetAngle) * b.cruiseSpeed;
            const desiredVy = Math.sin(b.targetAngle) * b.cruiseSpeed * 0.66;
            b.vx += (desiredVx - b.vx) * Math.min(1, dt * 1.9);
            b.vy += (desiredVy - b.vy) * Math.min(1, dt * 1.9);
            b.x += b.vx * dt;
            b.y += (b.vy + Math.sin(timeSec * 2.1 + b.bobPhase) * 10.5) * dt;
            b.flapPhase += b.flapSpeed * dt;

            if (!isZen && perchTargets.length > 0) {
              b.perchCooldown -= dt;
              const currentlyPerchingCount = entities.butterflies.filter(
                (item) => item.state === 'perched' || item.state === 'approaching'
              ).length;
              if (b.perchCooldown <= 0 && currentlyPerchingCount < 2) {
                const spot = pickFreePerchTarget(b.id);
                if (spot) {
                  b.perchX = spot.x;
                  b.perchY = spot.y;
                  b.state = 'approaching';
                } else {
                  b.perchCooldown = rand(3.0, 6.0);
                }
              }
            }
          }

          const heading =
            b.state === 'perched'
              ? b.perchHeading
              : Math.atan2(b.vy, b.vx) + Math.PI / 2;

          if (b.state === 'perched') {
            livingCtx.save();
            livingCtx.fillStyle = 'rgba(15, 23, 42, 0.14)';
            livingCtx.beginPath();
            livingCtx.ellipse(b.x, b.y + 4, b.wingspan * 0.22, 2.6, 0, 0, Math.PI * 2);
            livingCtx.fill();
            livingCtx.restore();
          }

          drawFairyButterfly(
            livingCtx,
            b.x,
            b.y,
            b.wingspan,
            heading,
            b.flapPhase,
            b.opacity * dayWeight,
            sprites.butterflies[b.variantIdx]
          );
        }
      }

      if (!isTabHidden && !document.hidden && !reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      } else {
        rafId = 0;
      }
    };

    startLoop();

    return () => {
      stopLoop();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      reducedMotionMq?.removeEventListener?.('change', handleReducedMotionChange);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('scroll', handleScroll);
    };
  }, []);

  return (
    <>
      {/* =================================================================== */}
      {/* LAYER 1: Pure Video `.mp4` (with automatic 100% static `.jpg` fallback) */}
      {/* Zero zoom, zero pan, zero parallax, zero drawn mountains/grass/trees!  */}
      {/* =================================================================== */}
      <div
        className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none transition-colors duration-500"
        style={{ background: fallbackBackdrop }}
        aria-hidden="true"
      >
        {!isMinimalBg &&
          BACKGROUND_LAYERS.map((layer) => {
            const opacity = layerOpacities[layer.id] ?? 0;
            // On Mobile (<768px), render crisp static `.jpg` directly (never spawn 5 video decoders on phones!)
            const useStaticImage = isMobileViewport || Boolean(failedVideos[layer.id]);

            if (useStaticImage) {
              return (
                <img
                  key={layer.id}
                  src={layer.fallbackSrc}
                  alt=""
                  decoding="async"
                  loading={opacity > 0.01 ? 'eager' : 'lazy'}
                  draggable={false}
                  style={{
                    opacity,
                    transform: 'translate3d(0, 0, 0)',
                    transition: 'opacity 1200ms ease-in-out',
                  }}
                  className="fixed inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
                />
              );
            }

            return (
              <video
                key={layer.id}
                ref={(el) => {
                  if (el) videoRefs.current[layer.id] = el;
                  else delete videoRefs.current[layer.id];
                }}
                src={layer.videoSrc}
                poster={layer.fallbackSrc}
                loop
                muted
                playsInline
                preload={opacity > 0.01 ? 'metadata' : 'none'}
                onError={() => handleVideoError(layer.id)}
                onLoadedData={(e) =>
                  syncSingleVideoPlayback(e.currentTarget, opacity, isBgMotionOn)
                }
                onCanPlay={(e) =>
                  syncSingleVideoPlayback(e.currentTarget, opacity, isBgMotionOn)
                }
                style={{
                  opacity,
                  transform: 'translate3d(0, 0, 0)',
                  transition: 'opacity 1200ms ease-in-out',
                }}
                className="fixed inset-0 w-full h-full object-cover object-center pointer-events-none select-none"
              />
            );
          })}

        {/* LAYER 1 CANVAS: Scenic Multi-Layer Meadow OR Minimal Flowing Silk-Water Waves */}
        <canvas
          ref={meadowCanvasRef}
          style={{ transform: 'translate3d(0, 0, 0)' }}
          className={`fixed inset-0 z-[1] block w-full h-full pointer-events-none transition-opacity duration-500 ${
            isBgMotionOn || isMinimalWavesOn ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* LAYER 2A: Sun, Moon, Shooting Stars, 4-Point Stars ✦, Rays, Shimmer, Pollen & Fireflies (skip expensive mix-blend-screen on Mobile!) */}
        <canvas
          ref={lightCanvasRef}
          style={{ transform: 'translate3d(0, 0, 0)' }}
          className={`fixed inset-0 z-[2] block w-full h-full pointer-events-none md:mix-blend-screen transition-opacity duration-500 ${
            effectsEnabled ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </div>

      {/* LAYER 2B: 3D Falling Sakura Petals & Smart Perching Butterflies (z-[5] on Mobile so NEVER layered over Header/Bottom Nav!) */}
      <canvas
        ref={livingCanvasRef}
        style={{ transform: 'translate3d(0, 0, 0)' }}
        className={`fixed inset-0 z-[5] md:z-[35] block w-full h-full pointer-events-none select-none transition-opacity duration-500 ${
          effectsEnabled ? 'opacity-100' : 'opacity-0'
        }`}
        aria-hidden="true"
      />
    </>
  );
}
