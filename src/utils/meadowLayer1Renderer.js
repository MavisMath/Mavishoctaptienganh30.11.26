/**
 * Layer 1 Multi-Layer Animated Meadow Renderer
 * Ported faithfully from `thamie_study_n_n_th_o_nguy_n_a_l_p.html` ("Thamie Study — Nền Thảo Nguyên Đa Lớp"):
 * - Camera 100% locked (`getCoverRect`, ZERO zoom / pan / parallax!)
 * - Uses the exact 5 artworks in `/backgrounds/{slot}.jpg` (zero 2MB base64 bundle bloat)
 * - Layer 1A: 14 drifting clouds clipped to upper sky (0..44%) + 55 stars (twilight/night) + 5 soft sun rays
 * - Layer 1B: 36 gently swaying distant treeline clusters + 36 shimmering river ripples
 * - Layer 1C: 340 crisp anchored anime grass blades (170 left + 170 right) + 42 bending wildflowers
 *             driven by the shared organic `getWindForce(nx, ny, t)` wave field + 14 drifting petals/leaves.
 */

export const MEADOW_PALETTES = {
  dawn: {
    grassDark: [45, 92, 58],
    grassMid: [88, 146, 76],
    grassTip: [164, 210, 120],
    cloudTint: 'rgba(255, 232, 224, 0.34)',
    cloudShadow: 'rgba(196, 165, 205, 0.16)',
    rayColor: 'rgba(255, 235, 205, 0.12)',
    waterHighlight: 'rgba(255, 230, 225, 0.38)',
    flowerLeft: ['#f9a8d4', '#f472b6', '#fbcfe8'],
    flowerRight: ['#fef9c3', '#fde047', '#ffffff'],
    starAlpha: 0.0,
    petalColor: 'rgba(251, 182, 206, 0.85)',
  },
  noon: {
    grassDark: [36, 98, 42],
    grassMid: [82, 162, 60],
    grassTip: [168, 226, 96],
    cloudTint: 'rgba(255, 255, 255, 0.38)',
    cloudShadow: 'rgba(147, 197, 253, 0.14)',
    rayColor: 'rgba(255, 252, 235, 0.11)',
    waterHighlight: 'rgba(224, 242, 254, 0.42)',
    flowerLeft: ['#fda4af', '#fb7185', '#ffe4e6'],
    flowerRight: ['#fef08a', '#facc15', '#ffffff'],
    starAlpha: 0.0,
    petalColor: 'rgba(254, 205, 211, 0.82)',
  },
  sunset: {
    grassDark: [56, 78, 38],
    grassMid: [112, 134, 54],
    grassTip: [212, 188, 92],
    cloudTint: 'rgba(255, 214, 165, 0.32)',
    cloudShadow: 'rgba(168, 108, 148, 0.18)',
    rayColor: 'rgba(255, 200, 120, 0.14)',
    waterHighlight: 'rgba(254, 215, 170, 0.42)',
    flowerLeft: ['#fca5a5', '#f472b6', '#fed7aa'],
    flowerRight: ['#fde68a', '#fbbf24', '#fef3c7'],
    starAlpha: 0.0,
    petalColor: 'rgba(253, 186, 116, 0.82)',
  },
  twilight: {
    grassDark: [26, 62, 58],
    grassMid: [54, 108, 92],
    grassTip: [116, 168, 140],
    cloudTint: 'rgba(186, 180, 235, 0.22)',
    cloudShadow: 'rgba(76, 72, 132, 0.18)',
    rayColor: 'rgba(196, 181, 253, 0.04)',
    waterHighlight: 'rgba(221, 214, 254, 0.32)',
    flowerLeft: ['#e879f9', '#f472b6', '#f5d0fe'],
    flowerRight: ['#fde68a', '#e2e8f0', '#cbd5e1'],
    starAlpha: 0.45,
    petalColor: 'rgba(232, 121, 249, 0.65)',
  },
  night: {
    grassDark: [14, 42, 46],
    grassMid: [32, 78, 76],
    grassTip: [78, 134, 122],
    cloudTint: 'rgba(120, 152, 204, 0.16)',
    cloudShadow: 'rgba(30, 41, 82, 0.22)',
    rayColor: 'rgba(147, 197, 253, 0.0)',
    waterHighlight: 'rgba(186, 230, 253, 0.28)',
    flowerLeft: ['#c084fc', '#f472b6', '#cbd5e1'],
    flowerRight: ['#cbd5e1', '#fde047', '#94a3b8'],
    starAlpha: 0.9,
    petalColor: 'rgba(196, 181, 253, 0.55)',
  },
};

function mulberry32(seed) {
  let a = seed;
  return function nextRand() {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpRgb(c1, c2, t) {
  return `rgb(${Math.round(lerp(c1[0], c2[0], t))}, ${Math.round(
    lerp(c1[1], c2[1], t)
  )}, ${Math.round(lerp(c1[2], c2[2], t))})`;
}

/**
 * Organic traveling wind wave field moving left -> right across the meadow.
 */
export function getWindForce(nx, ny, t) {
  const wave1 = Math.sin(nx * 5.2 - t * 1.45 + ny * 1.5);
  const wave2 = Math.sin(nx * 11.0 - t * 2.6 + ny * 2.8) * 0.42;
  const gust = 0.55 + 0.45 * Math.sin(t * 0.45 + nx * 1.8);
  return (0.28 + (wave1 + wave2) * 0.45) * gust;
}

/**
 * Computes exact `object-fit: cover` draw rect preserving original 1376x768 artwork aspect ratio
 * with 100% locked camera (zero zoom, zero pan, zero parallax).
 */
export function getCoverRect(imgW, imgH, viewW, viewH) {
  const imgRatio = imgW / imgH;
  const viewRatio = viewW / viewH;
  let drawW;
  let drawH;
  let offsetX;
  let offsetY;
  if (viewRatio > imgRatio) {
    drawW = viewW;
    drawH = viewW / imgRatio;
    offsetX = 0;
    offsetY = (viewH - drawH) * 0.5;
  } else {
    drawH = viewH;
    drawW = viewH * imgRatio;
    offsetX = (viewW - drawW) * 0.5;
    offsetY = 0;
  }
  return { x: offsetX, y: offsetY, w: drawW, h: drawH };
}

/**
 * Deterministically initializes all Layer 1 Multi-Layer Meadow geometry using the exact seed
 * (`mulberry32(20261201)`) so grass blades, flowers, clouds, and ripples never jump on resize.
 */
export function createMeadowLayer1Entities() {
  const rng = mulberry32(20261201);

  const clouds = Array.from({ length: 14 }, (_, i) => ({
    x: rng(),
    y: 0.05 + rng() * 0.24,
    w: 0.14 + rng() * 0.22,
    h: 0.035 + rng() * 0.045,
    speed: 0.0025 + rng() * 0.0045,
    puffs: 3 + Math.floor(rng() * 3),
    alpha: 0.45 + rng() * 0.4,
    seed: i * 1.7,
  }));

  const stars = Array.from({ length: 55 }, () => ({
    x: rng(),
    y: 0.02 + rng() * 0.34,
    r: 0.7 + rng() * 1.5,
    phase: rng() * Math.PI * 2,
    speed: 1.1 + rng() * 2.2,
  }));

  const rays = Array.from({ length: 5 }, (_, i) => ({
    offset: -0.25 + i * 0.14,
    width: 0.05 + rng() * 0.06,
    phase: rng() * Math.PI * 2,
  }));

  const ripples = Array.from({ length: 36 }, (_, i) => {
    const depth = i / 36;
    const centerX = 0.45 + Math.sin(depth * Math.PI * 1.2) * 0.04 + depth * 0.08;
    const halfWidth = 0.025 + depth * 0.15;
    return {
      nx: centerX + (rng() * 2 - 1) * halfWidth * 0.72,
      ny: 0.54 + depth * 0.44,
      len: 0.014 + depth * 0.042,
      phase: rng() * Math.PI * 2,
      speed: 1.2 + rng() * 1.6,
      depth,
    };
  });

  const treeClusters = [];
  for (let i = 0; i < 18; i++) {
    const t = i / 17;
    treeClusters.push({
      nx: 0.01 + t * 0.25,
      ny: 0.39 + t * 0.045 + (rng() - 0.5) * 0.015,
      r: 0.018 + rng() * 0.014,
      phase: rng() * Math.PI * 2,
    });
  }
  for (let i = 0; i < 18; i++) {
    const t = i / 17;
    treeClusters.push({
      nx: 0.74 + t * 0.25,
      ny: 0.43 - t * 0.05 + (rng() - 0.5) * 0.015,
      r: 0.018 + rng() * 0.014,
      phase: rng() * Math.PI * 2,
    });
  }

  const grassBlades = [];
  function addMeadowPatch(xMin, xMax, yTopFn, yBottom, count, side) {
    for (let i = 0; i < count; i++) {
      const nx = xMin + rng() * (xMax - xMin);
      const minY = yTopFn(nx);
      const ny = minY + Math.pow(rng(), 0.75) * (yBottom - minY);
      const depth = Math.min(1, Math.max(0, (ny - 0.54) / 0.46));
      grassBlades.push({
        nx,
        ny,
        height: (0.032 + rng() * 0.048) * (0.55 + depth * 0.85),
        width: (1.6 + rng() * 2.2) * (0.65 + depth * 0.75),
        lean: (rng() - 0.35) * 0.35,
        curve: (rng() - 0.5) * 0.4,
        phase: rng() * Math.PI * 2,
        stiffness: 0.75 + rng() * 0.5,
        shade: rng(),
        side,
      });
    }
  }
  addMeadowPatch(0.0, 0.36, (x) => 0.57 + x * 0.52, 1.01, 170, 'left');
  addMeadowPatch(0.64, 1.0, (x) => 0.77 - (x - 0.64) * 0.48, 0.99, 170, 'right');
  grassBlades.sort((a, b) => a.ny - b.ny);

  const flowers = [];
  for (let i = 0; i < 42; i++) {
    const isLeft = i < 22;
    const nx = isLeft ? 0.02 + rng() * 0.28 : 0.68 + rng() * 0.3;
    const minY = isLeft ? 0.63 + nx * 0.45 : 0.76 - (nx - 0.58) * 0.35;
    const ny = minY + rng() * (0.98 - minY);
    const depth = Math.min(1, Math.max(0, (ny - 0.58) / 0.42));
    flowers.push({
      nx,
      ny,
      stemH: (0.03 + rng() * 0.032) * (0.6 + depth * 0.7),
      petalR: (3.2 + rng() * 3.8) * (0.65 + depth * 0.75),
      petals: isLeft ? 5 : 6,
      colorIdx: Math.floor(rng() * 3),
      phase: rng() * Math.PI * 2,
      side: isLeft ? 'left' : 'right',
    });
  }
  flowers.sort((a, b) => a.ny - b.ny);

  const driftingLeaves = Array.from({ length: 14 }, () => ({
    x: rng(),
    y: 0.35 + rng() * 0.6,
    size: 4 + rng() * 5,
    vx: 0.018 + rng() * 0.024,
    vy: 0.005 + rng() * 0.012,
    rot: rng() * Math.PI * 2,
    vRot: (rng() - 0.5) * 1.8,
    swayPhase: rng() * Math.PI * 2,
  }));

  return {
    clouds,
    stars,
    rays,
    ripples,
    treeClusters,
    grassBlades,
    flowers,
    driftingLeaves,
  };
}

/**
 * Renders the Multi-Layer Animated Meadow overlays (clouds, gentle stars, sun rays,
 * swaying distant treeline, shimmering river ripples, 340 anchored grass blades,
 * 42 wind-bent wildflowers, and 14 drifting petals) aligned 1:1 to the locked `object-cover` artwork rect.
 */
export function drawMeadowLayer1Motion(
  ctx,
  entities,
  viewW,
  viewH,
  dominantSlot,
  timeSec,
  densityScale = 1
) {
  const pal = MEADOW_PALETTES[dominantSlot] || MEADOW_PALETTES.noon;
  const rect = getCoverRect(1376, 768, viewW, viewH);
  const toX = (nx) => rect.x + nx * rect.w;
  const toY = (ny) => rect.y + ny * rect.h;
  const stride = densityScale < 0.75 ? 2 : 1;

  ctx.save();

  // --- LỚP 1A: SAO LẤP LÁNH (CHẠNG VẠNG & ĐÊM) ---
  if (pal.starAlpha > 0.02) {
    ctx.save();
    for (let i = 0; i < entities.stars.length; i += stride) {
      const s = entities.stars[i];
      const twinkle = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(timeSec * s.speed + s.phase));
      ctx.globalAlpha = pal.starAlpha * twinkle * 0.85;
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(toX(s.x), toY(s.y), s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // --- LỚP 1B: MÂY MỀM TRÔI NGANG + TIA NẮNG DỊU ---
  ctx.save();
  ctx.beginPath();
  ctx.rect(rect.x, rect.y, rect.w, rect.h * 0.44);
  ctx.clip();

  for (const c of entities.clouds) {
    const cx = ((c.x + timeSec * c.speed) % 1.35) - 0.18;
    const px = toX(cx);
    const py = toY(c.y);
    const cw = c.w * rect.w;
    const ch = c.h * rect.h;

    ctx.globalAlpha = c.alpha;
    for (let p = 0; p < c.puffs; p++) {
      const offset = (p / Math.max(1, c.puffs - 1) - 0.5) * cw * 0.65;
      const puffR = ch * (0.85 + 0.35 * Math.sin(c.seed + p * 2.1));
      const grad = ctx.createRadialGradient(
        px + offset,
        py,
        puffR * 0.1,
        px + offset,
        py,
        puffR * 1.9
      );
      grad.addColorStop(0, pal.cloudTint);
      grad.addColorStop(0.55, pal.cloudShadow);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(px + offset, py, puffR * 1.9, puffR * 0.95, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (dominantSlot === 'dawn' || dominantSlot === 'noon' || dominantSlot === 'sunset') {
    const sunX = dominantSlot === 'noon' ? toX(0.53) : toX(0.5);
    const sunY = dominantSlot === 'noon' ? toY(0.11) : toY(0.36);
    for (const r of entities.rays) {
      const sway = Math.sin(timeSec * 0.35 + r.phase) * 0.03;
      const angle = Math.PI * 0.5 + r.offset + sway;
      const len = rect.h * 0.85;
      ctx.save();
      ctx.translate(sunX, sunY);
      ctx.rotate(angle - Math.PI * 0.5);
      const grad = ctx.createLinearGradient(0, 0, 0, len);
      grad.addColorStop(0, pal.rayColor);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(12, 0);
      ctx.lineTo(r.width * rect.w, len);
      ctx.lineTo(-r.width * rect.w, len);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();

  // --- LỚP 1C: RẶNG CÂY ĐỒI XA LAY NHẸ & SÔNG LẤP LÁNH ---
  ctx.save();
  for (const tc of entities.treeClusters) {
    const wind = getWindForce(tc.nx, tc.ny, timeSec);
    const dx = wind * 2.6 * Math.sin(timeSec * 1.05 + tc.phase);
    const tx = toX(tc.nx) + dx;
    const ty = toY(tc.ny + 0.03);
    const rad = tc.r * rect.w * 0.9;
    const grad = ctx.createRadialGradient(tx, ty, rad * 0.1, tx, ty, rad);
    grad.addColorStop(0, lerpRgb(pal.grassDark, pal.grassMid, 0.25));
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.globalAlpha = 0.14;
    ctx.beginPath();
    ctx.arc(tx, ty, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = pal.waterHighlight;
  ctx.lineCap = 'round';
  for (let i = 0; i < entities.ripples.length; i += stride) {
    const rp = entities.ripples[i];
    const pulse = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(timeSec * rp.speed + rp.phase));
    const drift = Math.sin(timeSec * 0.9 + rp.phase) * 4 * rp.depth;
    const x = toX(rp.nx) + drift;
    const y = toY(rp.ny);
    const halfL = rp.len * rect.w * 0.5 * (0.7 + 0.3 * pulse);
    ctx.globalAlpha = 0.16 + 0.28 * pulse;
    ctx.lineWidth = 1.1 + rp.depth * 1.8;
    ctx.beginPath();
    ctx.moveTo(x - halfL, y);
    ctx.quadraticCurveTo(x, y - 1.2 * rp.depth, x + halfL, y);
    ctx.stroke();
  }
  ctx.restore();

  // --- LỚP 1D: 340 SỢI CỎ ANIME NEO GỐC ĐUNG ĐƯA THEO TRƯỜNG GIÓ ---
  ctx.save();
  for (let i = 0; i < entities.grassBlades.length; i += stride) {
    const b = entities.grassBlades[i];
    const bx = toX(b.nx);
    const by = toY(b.ny);
    const hPx = b.height * rect.h;
    const wind = getWindForce(b.nx, b.ny, timeSec) * b.stiffness;
    const tipOffsetX = (b.lean + wind * 0.95) * hPx;
    const tipOffsetY = -hPx * (1 - Math.min(0.28, Math.abs(wind) * 0.14));
    const ctrlX = bx + tipOffsetX * 0.38 + b.curve * hPx * 0.2;
    const ctrlY = by + tipOffsetY * 0.55;

    const baseColor = lerpRgb(pal.grassDark, pal.grassMid, b.shade * 0.85);
    const tipColor = lerpRgb(pal.grassMid, pal.grassTip, 0.35 + b.shade * 0.65);
    const grad = ctx.createLinearGradient(bx, by, bx + tipOffsetX, by + tipOffsetY);
    grad.addColorStop(0, baseColor);
    grad.addColorStop(1, tipColor);

    ctx.fillStyle = grad;
    ctx.globalAlpha = 0.86;
    ctx.beginPath();
    ctx.moveTo(bx - b.width * 0.5, by);
    ctx.quadraticCurveTo(ctrlX - b.width * 0.2, ctrlY, bx + tipOffsetX, by + tipOffsetY);
    ctx.quadraticCurveTo(ctrlX + b.width * 0.25, ctrlY, bx + b.width * 0.5, by);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // --- LỚP 1E: 42 BÔNG HOA DẠI TRÊN CUỐNG CONG ĐUNG ĐƯA ---
  ctx.save();
  for (let i = 0; i < entities.flowers.length; i += stride) {
    const f = entities.flowers[i];
    const fx = toX(f.nx);
    const fy = toY(f.ny);
    const stemPx = f.stemH * rect.h;
    const wind = getWindForce(f.nx, f.ny, timeSec);
    const headX = fx + wind * stemPx * 0.85;
    const headY = fy - stemPx * (1 - Math.min(0.22, Math.abs(wind) * 0.12));

    ctx.strokeStyle = lerpRgb(pal.grassDark, pal.grassMid, 0.6);
    ctx.lineWidth = Math.max(1.2, f.petalR * 0.28);
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.quadraticCurveTo(fx + (headX - fx) * 0.4, fy - stemPx * 0.55, headX, headY);
    ctx.stroke();

    const colorArr = f.side === 'left' ? pal.flowerLeft : pal.flowerRight;
    const petalColor = colorArr[f.colorIdx % colorArr.length];
    ctx.save();
    ctx.translate(headX, headY);
    ctx.rotate(wind * 0.35 + Math.sin(timeSec * 1.5 + f.phase) * 0.08);
    ctx.fillStyle = petalColor;
    ctx.globalAlpha = 0.92;
    for (let p = 0; p < f.petals; p++) {
      const ang = (p / f.petals) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(
        Math.cos(ang) * f.petalR * 0.65,
        Math.sin(ang) * f.petalR * 0.65,
        f.petalR * 0.55,
        f.petalR * 0.34,
        ang,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.fillStyle = f.side === 'left' ? '#fde047' : '#f59e0b';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1.4, f.petalR * 0.26), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // --- LỚP 1F: 14 CÁNH HOA & LÁ BAY NHẸ TRONG GIÓ ---
  ctx.save();
  ctx.fillStyle = pal.petalColor;
  for (let i = 0; i < entities.driftingLeaves.length; i += stride) {
    const lf = entities.driftingLeaves[i];
    const lx = ((lf.x + timeSec * lf.vx) % 1.15) - 0.07;
    const ly = (lf.y + timeSec * lf.vy + Math.sin(timeSec * 1.6 + lf.swayPhase) * 0.03) % 1.05;
    const px = toX(lx);
    const py = toY(ly);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(lf.rot + timeSec * lf.vRot);
    ctx.globalAlpha = 0.78;
    ctx.beginPath();
    ctx.ellipse(0, 0, lf.size, lf.size * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  ctx.restore();
}
