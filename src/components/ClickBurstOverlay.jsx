import React, { useEffect, useRef } from 'react';
import { useTheme } from '../context/ThemeContext';
import { getAtmosphereAtHour } from '../utils/skyAtmosphere';
import { getNatureSprites, isSpriteReady } from '../utils/natureSprites';

function rand(min, max) {
  return min + Math.random() * (max - min);
}

/**
 * Draws our lush Studio Ghibli butterfly sprite (160x168 wings, 64x168 body)
 * with graceful 3D wing-flapping perspective compression.
 */
export function drawFairyButterfly(ctx, x, y, wingspan, heading, flapPhase, alpha, variant) {
  const flapX = 0.26 + 0.74 * Math.abs(Math.sin(flapPhase));
  const wingW = wingspan * 0.54;
  const wingH = wingW * (168 / 160);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.globalAlpha = alpha;

  if (variant && isSpriteReady(variant.wingRight) && isSpriteReady(variant.body)) {
    ctx.save();
    ctx.scale(flapX, 1);
    ctx.drawImage(variant.wingRight, -wingW * 0.06, -wingH * 0.49, wingW, wingH);
    ctx.restore();

    ctx.save();
    ctx.scale(-flapX, 1);
    ctx.drawImage(variant.wingRight, -wingW * 0.06, -wingH * 0.49, wingW, wingH);
    ctx.restore();

    const bodyW = wingW * (64 / 160);
    ctx.drawImage(variant.body, -bodyW / 2, -wingH * 0.49, bodyW, wingH);
  }
  ctx.restore();
}

/**
 * Draws a wide expanding translucent water-bubble / ripple ring that gently dissolves.
 */
function drawWaterBubbleRing(ctx, p, progress, alpha) {
  const eased = 1 - Math.pow(1 - progress, 2.3);
  const r = p.startR + (p.maxR - p.startR) * eased;
  const lineW = Math.max(0.8, p.lineWidth * (1 - progress * 0.6));

  ctx.save();
  // Soft inner bubble sheen halo
  const grad = ctx.createRadialGradient(p.x, p.y, Math.max(1, r * 0.72), p.x, p.y, r + 4);
  grad.addColorStop(0, `rgba(${p.color}, 0)`);
  grad.addColorStop(0.75, `rgba(${p.color}, ${(alpha * 0.24).toFixed(3)})`);
  grad.addColorStop(0.95, `rgba(${p.highlight}, ${(alpha * 0.65).toFixed(3)})`);
  grad.addColorStop(1, `rgba(${p.color}, 0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r + 4, 0, Math.PI * 2);
  ctx.fill();

  // Crisp translucent water-bubble outer contour
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.strokeStyle = `rgba(${p.highlight}, ${(alpha * 0.85).toFixed(3)})`;
  ctx.lineWidth = lineW;
  ctx.stroke();

  // Subtle curved bubble highlight glint (top-left arc)
  if (r > 18 && alpha > 0.08) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, r * 0.91, -Math.PI * 0.82, -Math.PI * 0.42);
    ctx.strokeStyle = `rgba(255, 255, 255, ${(alpha * 0.62).toFixed(3)})`;
    ctx.lineWidth = Math.max(1, lineW * 0.85);
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws a large soft glowing round star orb ("sao tròn") or glowing firefly ("đom đóm").
 */
function drawGlowingOrb(ctx, p, timeSec, alpha) {
  const pulse = 0.68 + 0.32 * Math.sin(timeSec * p.twinkleSpeed + p.twinklePhase);
  const a = alpha * pulse;
  if (a <= 0.015) return;

  const glowR = p.glowR * (0.9 + 0.22 * pulse);
  ctx.save();
  const halo = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, glowR);
  halo.addColorStop(0, `rgba(${p.coreRgb}, ${(a * 0.95).toFixed(3)})`);
  halo.addColorStop(0.32, `rgba(${p.midRgb}, ${(a * 0.58).toFixed(3)})`);
  halo.addColorStop(0.68, `rgba(${p.outerRgb}, ${(a * 0.2).toFixed(3)})`);
  halo.addColorStop(1, `rgba(${p.outerRgb}, 0)`);
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(p.x, p.y, glowR, 0, Math.PI * 2);
  ctx.fill();

  // Smooth luminous round core
  ctx.globalAlpha = Math.min(1, a * 0.96);
  ctx.fillStyle = p.coreHex;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.coreR * (0.92 + 0.14 * pulse), 0, Math.PI * 2);
  ctx.fill();

  // Subtle pearlescent bubble glint on big round stars
  if (p.coreR >= 5) {
    ctx.globalAlpha = a * 0.65;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(p.x - p.coreR * 0.28, p.y - p.coreR * 0.28, p.coreR * 0.32, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Full-Screen Interactive Click-Burst Overlay (`fixed inset-0 pointer-events-none z-[9999]`).
 * - Respects `effectsEnabled`: when user turns OFF effects, click bursts stop too!
 * - Expands outward in wide water-bubble rings (145px–215px radius):
 *   - Daytime: 2–3 BIG lush Ghibli butterflies (58–84px) + 4–5 BIG 5-petal sakura blossoms (28–46px) + petals.
 *   - Nighttime: wide moonlit bubble rings + BIG soft round stars ("sao tròn") + BIG glowing fireflies ("đom đóm")
 *                expanding wide and slowly dissolving cleanly.
 */
export default function ClickBurstOverlay() {
  const { effectiveDecimalHour, clickEffectsEnabled } = useTheme();
  const canvasRef = useRef(null);
  const stateRef = useRef({
    decimalHour: effectiveDecimalHour ?? 10.0,
    clickEffectsEnabled: Boolean(clickEffectsEnabled),
  });

  useEffect(() => {
    stateRef.current = {
      decimalHour: effectiveDecimalHour ?? 10.0,
      clickEffectsEnabled: Boolean(clickEffectsEnabled),
    };
  }, [effectiveDecimalHour, clickEffectsEnabled]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return undefined;

    const reducedMotionMq =
      typeof window !== 'undefined' && window.matchMedia
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let reducedMotion = Boolean(reducedMotionMq?.matches);

    let width = window.innerWidth;
    let height = window.innerHeight;
    let isMobile = width < 768;
    // Cap canvas DPR: 1.0 on Mobile (<768px) for ultra-fast touch compositing; <= 1.5 on Tablet/Desktop
    let dpr = isMobile ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      isMobile = width < 768;
      dpr = isMobile ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    canvas.style.visibility = 'hidden';

    const sprites = getNatureSprites();
    const particles = [];
    let dirty = false;
    let rafId = 0;
    let lastFrameMs = performance.now();

    const ensureLoopRunning = () => {
      if (rafId || document.hidden || reducedMotion || particles.length === 0) return;
      canvas.style.visibility = 'visible';
      lastFrameMs = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    const spawnBurst = (x, y) => {
      if (!stateRef.current.clickEffectsEnabled || document.hidden || reducedMotion) return;
      const atmo = getAtmosphereAtHour(stateRef.current.decimalHour);

      // Wide concentric water-bubble ripples (50% fewer on Mobile < 768px)
      particles.push({
        kind: 'bubbleRing',
        x,
        y,
        startR: 12,
        maxR: atmo.isDay ? rand(155, 200) : rand(165, 215),
        lineWidth: 2.2,
        color: atmo.isDay ? '255, 198, 220' : '176, 224, 255',
        highlight: atmo.isDay ? '255, 245, 250' : '236, 248, 255',
        age: 0,
        duration: rand(1.1, 1.45),
        baseAlpha: 0.52,
      });
      if (!isMobile) {
        particles.push({
          kind: 'bubbleRing',
          x,
          y,
          startR: 6,
          maxR: atmo.isDay ? rand(95, 130) : rand(105, 140),
          lineWidth: 1.6,
          color: atmo.isDay ? '186, 228, 255' : '255, 244, 184',
          highlight: atmo.isDay ? '255, 252, 244' : '255, 250, 220',
          age: 0,
          duration: rand(0.85, 1.15),
          baseAlpha: 0.44,
        });
      }

      if (atmo.isDay) {
        // 1. Ghibli Butterflies (50% fewer on Mobile: 1 vs 2-3)
        const butterflyCount = isMobile ? 1 : Math.random() < 0.5 ? 3 : 2;
        const baseAngle = rand(0, Math.PI * 2);
        for (let i = 0; i < butterflyCount; i++) {
          const angle = baseAngle + (Math.PI * 2 * i) / butterflyCount + rand(-0.35, 0.35);
          const speed = rand(100, 168);
          particles.push({
            kind: 'butterfly',
            x: x + Math.cos(angle) * 10,
            y: y + Math.sin(angle) * 10,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - rand(22, 44),
            wingspan: rand(58, 84),
            flapPhase: rand(0, Math.PI * 2),
            flapSpeed: rand(6.2, 8.8),
            swayPhase: rand(0, Math.PI * 2),
            variantIdx: i % sprites.butterflies.length,
            age: 0,
            duration: rand(1.85, 2.55),
            baseAlpha: rand(0.76, 0.94),
          });
        }

        // 2. 5-Petal Sakura Blossoms (50% fewer on Mobile: 2 vs 4-5)
        const blossomCount = isMobile ? 2 : Math.random() < 0.5 ? 5 : 4;
        const blossomBase = rand(0, Math.PI * 2);
        for (let i = 0; i < blossomCount; i++) {
          const angle = blossomBase + (Math.PI * 2 * i) / blossomCount + rand(-0.28, 0.28);
          const speed = rand(115, 195);
          particles.push({
            kind: 'blossom',
            x: x + Math.cos(angle) * 8,
            y: y + Math.sin(angle) * 8,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - rand(12, 30),
            size: rand(32, 52),
            rot: rand(0, Math.PI * 2),
            rotSpeed: rand(-2.0, 2.0),
            tiltPhase: rand(0, Math.PI * 2),
            tiltSpeed: rand(1.6, 3.0),
            swayPhase: rand(0, Math.PI * 2),
            variantIdx: i % sprites.blossoms.length,
            age: 0,
            duration: rand(1.65, 2.3),
            baseAlpha: rand(0.78, 0.94),
          });
        }

        // 3. Airy Sakura Petals (50% fewer on Mobile: 2 vs 4)
        const petalCount = isMobile ? 2 : 4;
        for (let i = 0; i < petalCount; i++) {
          const angle = rand(0, Math.PI * 2);
          const speed = rand(90, 175);
          particles.push({
            kind: 'petal',
            x: x + rand(-6, 6),
            y: y + rand(-6, 6),
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - rand(10, 24),
            size: rand(28, 42),
            rot: rand(0, Math.PI * 2),
            rotSpeed: rand(-2.4, 2.4),
            tiltPhase: rand(0, Math.PI * 2),
            tiltSpeed: rand(2.0, 3.6),
            swayPhase: rand(0, Math.PI * 2),
            variantIdx: i % sprites.thinPetals.length,
            age: 0,
            duration: rand(1.55, 2.15),
            baseAlpha: rand(0.68, 0.88),
          });
        }
      } else {
        // NIGHTTIME: Soft Round Stars + Glowing Fireflies (50% fewer on Mobile)
        const roundStarCount = isMobile ? 3 : 6;
        const startAng = rand(0, Math.PI * 2);
        for (let i = 0; i < roundStarCount; i++) {
          const angle = startAng + (Math.PI * 2 * i) / roundStarCount + rand(-0.24, 0.24);
          const speed = rand(110, 195);
          const isWarmGold = i % 2 === 0;
          particles.push({
            kind: 'roundStar',
            x: x + Math.cos(angle) * 8,
            y: y + Math.sin(angle) * 8,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed * 0.85 - rand(8, 22),
            driftY: rand(10, 24),
            coreR: rand(6.5, 12.5),
            glowR: rand(30, 54),
            coreHex: isWarmGold ? '#FFF9D6' : '#EFF7FF',
            coreRgb: isWarmGold ? '255, 250, 214' : '238, 248, 255',
            midRgb: isWarmGold ? '255, 230, 148' : '180, 224, 255',
            outerRgb: isWarmGold ? '255, 206, 98' : '136, 196, 255',
            twinklePhase: rand(0, Math.PI * 2),
            twinkleSpeed: rand(3.2, 6.2),
            swayPhase: rand(0, Math.PI * 2),
            age: 0,
            duration: rand(2.0, 2.85),
            baseAlpha: rand(0.75, 0.94),
          });
        }

        const fireflyCount = isMobile ? 2 : 5;
        const ffStart = startAng + Math.PI / roundStarCount;
        for (let i = 0; i < fireflyCount; i++) {
          const angle = ffStart + (Math.PI * 2 * i) / fireflyCount + rand(-0.28, 0.28);
          const speed = rand(90, 175);
          particles.push({
            kind: 'firefly',
            x: x + Math.cos(angle) * 8,
            y: y + Math.sin(angle) * 8,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed * 0.9 - rand(12, 28),
            driftY: rand(-14, 10),
            coreR: rand(5.0, 8.5),
            glowR: rand(28, 50),
            coreHex: '#F3FFA8',
            coreRgb: '245, 255, 170',
            midRgb: '204, 252, 118',
            outerRgb: '158, 238, 92',
            twinklePhase: rand(0, Math.PI * 2),
            twinkleSpeed: rand(4.0, 7.2),
            swayPhase: rand(0, Math.PI * 2),
            age: 0,
            duration: rand(2.1, 3.0),
            baseAlpha: rand(0.74, 0.94),
          });
        }

        const starAccentCount = isMobile ? 1 : 3;
        for (let i = 0; i < starAccentCount; i++) {
          const angle = rand(0, Math.PI * 2);
          const speed = rand(75, 145);
          particles.push({
            kind: 'star',
            x: x + rand(-6, 6),
            y: y + rand(-6, 6),
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed * 0.7 - rand(10, 22),
            fallSpeed: rand(14, 28),
            size: rand(22, 34),
            rot: rand(0, Math.PI * 2),
            rotSpeed: rand(-0.9, 0.9),
            twinklePhase: rand(0, Math.PI * 2),
            twinkleSpeed: rand(4.5, 8.0),
            swayPhase: rand(0, Math.PI * 2),
            age: 0,
            duration: rand(1.9, 2.6),
            baseAlpha: rand(0.76, 0.95),
          });
        }
      }

      const maxCap = isMobile ? 42 : 90;
      if (particles.length > maxCap) {
        particles.splice(0, particles.length - maxCap);
      }
      ensureLoopRunning();
    };

    const handlePointerDown = (e) => {
      spawnBurst(e.clientX, e.clientY);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      } else if (particles.length > 0) {
        ensureLoopRunning();
      }
    };

    const handleReducedMotionChange = (e) => {
      reducedMotion = Boolean(e?.matches ?? reducedMotionMq?.matches);
      if (reducedMotion) {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        particles.length = 0;
        ctx.clearRect(0, 0, width, height);
        dirty = false;
      }
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);
    reducedMotionMq?.addEventListener?.('change', handleReducedMotionChange);

    function tick(nowMs) {
      if (document.hidden || reducedMotion) {
        rafId = 0;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;
      const timeSec = nowMs / 1000;

      // Clear immediately if user toggled click effects OFF
      if (!stateRef.current.clickEffectsEnabled) {
        if (particles.length > 0 || dirty) {
          particles.length = 0;
          ctx.clearRect(0, 0, width, height);
          dirty = false;
        }
        rafId = 0;
        return;
      }

      if (particles.length > 0) {
        ctx.clearRect(0, 0, width, height);

        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.age += dt;
          if (p.age >= p.duration) {
            particles.splice(i, 1);
            continue;
          }

          const progress = p.age / p.duration;
          const fadeIn = Math.min(1, p.age / 0.12);
          const fadeOut = Math.max(0, 1 - Math.pow(progress, 1.35));
          const alpha = fadeIn * fadeOut * p.baseAlpha;

          if (p.kind === 'bubbleRing') {
            drawWaterBubbleRing(ctx, p, progress, alpha);
          } else if (p.kind === 'butterfly') {
            const drag = Math.pow(0.24, dt);
            p.vx *= drag;
            p.vy = p.vy * drag - 12 * dt;
            p.x += (p.vx + Math.sin(timeSec * 3.4 + p.swayPhase) * 16) * dt;
            p.y += p.vy * dt;
            p.flapPhase += p.flapSpeed * dt;

            const heading = Math.atan2(p.vy, p.vx) + Math.PI / 2;
            drawFairyButterfly(
              ctx,
              p.x,
              p.y,
              p.wingspan,
              heading,
              p.flapPhase,
              alpha,
              sprites.butterflies[p.variantIdx]
            );
          } else if (p.kind === 'blossom' || p.kind === 'petal') {
            const drag = Math.pow(0.26, dt);
            p.vx *= drag;
            p.vy = p.vy * drag + 16 * dt;
            p.x += (p.vx + Math.sin(timeSec * 2.6 + p.swayPhase) * 16) * dt;
            p.y += p.vy * dt;
            p.rot += p.rotSpeed * dt;
            p.tiltPhase += p.tiltSpeed * dt;

            const sprite =
              p.kind === 'blossom'
                ? sprites.blossoms[p.variantIdx]
                : sprites.thinPetals[p.variantIdx];
            const tiltX = 0.45 + 0.55 * Math.abs(Math.cos(p.tiltPhase));
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.scale(tiltX, 1);
            ctx.globalAlpha = alpha;
            if (isSpriteReady(sprite)) {
              ctx.drawImage(sprite, -p.size / 2, -p.size / 2, p.size, p.size);
            }
            ctx.restore();
          } else if (p.kind === 'roundStar' || p.kind === 'firefly') {
            const drag = Math.pow(0.22, dt);
            p.vx *= drag;
            p.vy += (p.driftY - p.vy) * Math.min(1, dt * 1.9);
            p.x += (p.vx + Math.sin(timeSec * 2.1 + p.swayPhase) * 14) * dt;
            p.y += p.vy * dt;
            drawGlowingOrb(ctx, p, timeSec, alpha);
          } else if (p.kind === 'star') {
            const drag = Math.pow(0.22, dt);
            p.vx *= drag;
            p.vy += (p.fallSpeed - p.vy) * Math.min(1, dt * 2.0);
            p.x += (p.vx + Math.sin(timeSec * 2.0 + p.swayPhase) * 12) * dt;
            p.y += p.vy * dt;
            p.rot += p.rotSpeed * dt;

            const twinkle = 0.55 + 0.45 * Math.sin(timeSec * p.twinkleSpeed + p.twinklePhase);
            const sz = p.size * (0.86 + 0.24 * twinkle);
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.globalAlpha = alpha * twinkle;
            if (isSpriteReady(sprites.goldStar)) {
              ctx.drawImage(sprites.goldStar, -sz / 2, -sz / 2, sz, sz);
            }
            ctx.restore();
          }
        }

        dirty = true;
      } else if (dirty) {
        ctx.clearRect(0, 0, width, height);
        dirty = false;
      }

      if (particles.length > 0 && !document.hidden && !reducedMotion) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        rafId = 0;
        canvas.style.visibility = 'hidden';
      }
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      reducedMotionMq?.removeEventListener?.('change', handleReducedMotionChange);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[9000] pointer-events-none overflow-hidden select-none"
      style={{ transform: 'translate3d(0, 0, 0)' }}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="block w-full h-full pointer-events-none" />
    </div>
  );
}
