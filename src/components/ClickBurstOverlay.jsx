import React, { useEffect, useRef } from 'react';
import { useTheme } from '../context/ThemeContext';
import { getAtmosphereAtHour } from '../utils/skyAtmosphere';
import { getNatureSprites, isSpriteReady } from '../utils/natureSprites';

function rand(min, max) {
  return min + Math.random() * (max - min);
}

/**
 * Draws a pointed Swallowtail / Fairy butterfly using pre-rendered SVG wing & body sprites
 * with silky 3D wing-flapping perspective compression.
 * `wingspan` is the total horizontal tip-to-tip width in CSS pixels.
 */
export function drawFairyButterfly(ctx, x, y, wingspan, heading, flapPhase, alpha, variant) {
  const flapX = 0.22 + 0.78 * Math.abs(Math.sin(flapPhase));
  const wingW = wingspan * 0.56;
  const wingH = wingW * (168 / 140);

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.globalAlpha = alpha;

  if (variant && isSpriteReady(variant.wingRight) && isSpriteReady(variant.body)) {
    // Right pointed wing
    ctx.save();
    ctx.scale(flapX, 1);
    ctx.drawImage(variant.wingRight, -wingW * 0.07, -wingH * 0.49, wingW, wingH);
    ctx.restore();

    // Mirrored Left pointed wing
    ctx.save();
    ctx.scale(-flapX, 1);
    ctx.drawImage(variant.wingRight, -wingW * 0.07, -wingH * 0.49, wingW, wingH);
    ctx.restore();

    // Slender fairy butterfly body & curved antennae
    const bodyW = wingW * (64 / 140);
    ctx.drawImage(variant.body, -bodyW / 2, -wingH * 0.49, bodyW, wingH);
  } else {
    // Crisp pointed vector fallback during first ~10ms before SVG decode finishes (no ovals!)
    const s = wingspan * 0.5;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side * flapX, 1);
      ctx.fillStyle = 'rgba(255, 192, 218, 0.72)';
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.08);
      ctx.quadraticCurveTo(s * 0.45, -s * 0.65, s * 1.05, -s * 0.85);
      ctx.quadraticCurveTo(s * 0.92, -s * 0.15, 0, s * 0.06);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, s * 0.05);
      ctx.quadraticCurveTo(s * 0.72, s * 0.12, s * 0.56, s * 0.52);
      ctx.lineTo(s * 0.38, s * 0.88);
      ctx.quadraticCurveTo(s * 0.18, s * 0.52, 0, s * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
}

/**
 * Top-most Full-Screen Interactive Click-Burst Overlay (`fixed inset-0 pointer-events-none z-[9999]`).
 * Listens globally on `window` `pointerdown` so clicking ANY button, tab, exercise card,
 * answer box, modal, or empty background space triggers the burst right at the cursor!
 *
 * - Daytime: 2–3 large pointed Swallowtail/Fairy butterflies + 3–4 thin delicate sakura petals
 *            at soft gentle opacity (0.50 – 0.70), fanning softly outward and dissolving.
 * - Nighttime: 6–8 slender sparkling stars spreading lightly then falling slowly downward.
 */
export default function ClickBurstOverlay() {
  const { effectiveDecimalHour } = useTheme();
  const canvasRef = useRef(null);
  const hourRef = useRef(effectiveDecimalHour ?? 10.0);

  useEffect(() => {
    hourRef.current = effectiveDecimalHour ?? 10.0;
  }, [effectiveDecimalHour]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return undefined;

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return undefined;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const sprites = getNatureSprites();
    const particles = [];
    let dirty = false;

    const spawnBurst = (x, y) => {
      const atmo = getAtmosphereAtHour(hourRef.current);

      if (atmo.isDay) {
        // 2–3 large pointed fairy butterflies (wingspan 44px–64px, gentle opacity 0.50–0.70)
        const butterflyCount = Math.random() < 0.55 ? 3 : 2;
        const baseStartAngle = rand(0, Math.PI * 2);
        for (let i = 0; i < butterflyCount; i++) {
          const angle = baseStartAngle + (Math.PI * 2 * i) / butterflyCount + rand(-0.35, 0.35);
          const speed = rand(48, 92);
          particles.push({
            kind: 'butterfly',
            x: x + rand(-6, 6),
            y: y + rand(-6, 6),
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - rand(24, 46),
            wingspan: rand(44, 64),
            flapPhase: rand(0, Math.PI * 2),
            flapSpeed: rand(10.5, 14.5),
            swayPhase: rand(0, Math.PI * 2),
            variantIdx: Math.floor(rand(0, sprites.butterflies.length)),
            age: 0,
            duration: rand(1.45, 2.05),
            baseAlpha: rand(0.52, 0.68),
          });
        }

        // 3–4 delicate thin sakura petals fanning gently outward
        const petalCount = Math.floor(rand(3, 5));
        for (let i = 0; i < petalCount; i++) {
          const angle = rand(0, Math.PI * 2);
          const speed = rand(38, 86);
          particles.push({
            kind: 'petal',
            x: x + rand(-4, 4),
            y: y + rand(-4, 4),
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - rand(10, 28),
            size: rand(15, 23),
            rot: rand(0, Math.PI * 2),
            rotSpeed: rand(-2.8, 2.8),
            tiltPhase: rand(0, Math.PI * 2),
            tiltSpeed: rand(2.4, 4.4),
            swayPhase: rand(0, Math.PI * 2),
            variantIdx: i % sprites.thinPetals.length,
            age: 0,
            duration: rand(1.3, 1.9),
            baseAlpha: rand(0.5, 0.7),
          });
        }
      } else {
        // Nighttime: 6–8 slender sparkling stars fanning softly then falling slowly downward
        const starCount = Math.floor(rand(6, 9));
        for (let i = 0; i < starCount; i++) {
          const angle = (Math.PI * 2 * i) / starCount + rand(-0.28, 0.28);
          const speed = rand(32, 76);
          particles.push({
            kind: 'star',
            x: x + rand(-4, 4),
            y: y + rand(-4, 4),
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed * 0.55 - rand(8, 20),
            fallSpeed: rand(18, 38), // Slow, peaceful downward stardust fall
            size: rand(14, 24),
            rot: rand(0, Math.PI * 2),
            rotSpeed: rand(-1.0, 1.0),
            twinklePhase: rand(0, Math.PI * 2),
            twinkleSpeed: rand(5.5, 10.5),
            swayPhase: rand(0, Math.PI * 2),
            age: 0,
            duration: rand(1.9, 2.7),
            baseAlpha: rand(0.75, 0.95),
          });
        }
      }

      // Cap total active burst particles to keep 60fps silky even on rapid tapping
      if (particles.length > 64) {
        particles.splice(0, particles.length - 64);
      }
    };

    const handlePointerDown = (e) => {
      spawnBurst(e.clientX, e.clientY);
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });

    let rafId = 0;
    let lastFrameMs = performance.now();

    const tick = (nowMs) => {
      if (document.hidden) {
        lastFrameMs = nowMs;
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;
      const timeSec = nowMs / 1000;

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
          const fadeOut = Math.max(0, 1 - Math.pow(progress, 1.5));
          const alpha = fadeIn * fadeOut * p.baseAlpha;

          if (p.kind === 'butterfly') {
            const drag = Math.pow(0.28, dt);
            p.vx *= drag;
            p.vy = p.vy * drag - 16 * dt;
            p.x += (p.vx + Math.sin(timeSec * 4.8 + p.swayPhase) * 22) * dt;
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
          } else if (p.kind === 'petal') {
            const drag = Math.pow(0.32, dt);
            p.vx *= drag;
            p.vy = p.vy * drag + 16 * dt;
            p.x += (p.vx + Math.sin(timeSec * 3.2 + p.swayPhase) * 18) * dt;
            p.y += p.vy * dt;
            p.rot += p.rotSpeed * dt;
            p.tiltPhase += p.tiltSpeed * dt;

            const sprite = sprites.thinPetals[p.variantIdx];
            const tiltX = 0.42 + 0.58 * Math.abs(Math.cos(p.tiltPhase));
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.scale(tiltX, 1);
            ctx.globalAlpha = alpha;
            if (isSpriteReady(sprite)) {
              ctx.drawImage(sprite, -p.size / 2, -p.size / 2, p.size, p.size);
            }
            ctx.restore();
          } else if (p.kind === 'star') {
            const drag = Math.pow(0.22, dt);
            p.vx *= drag;
            p.vy += (p.fallSpeed - p.vy) * Math.min(1, dt * 2.3);
            p.x += (p.vx + Math.sin(timeSec * 2.2 + p.swayPhase) * 13) * dt;
            p.y += p.vy * dt;
            p.rot += p.rotSpeed * dt;

            const twinkle = 0.52 + 0.48 * Math.sin(timeSec * p.twinkleSpeed + p.twinklePhase);
            const sz = p.size * (0.85 + 0.25 * twinkle);
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.globalAlpha = alpha * twinkle;
            if (isSpriteReady(sprites.goldStar)) {
              ctx.drawImage(sprites.goldStar, -sz / 2, -sz / 2, sz, sz);
            } else {
              ctx.fillStyle = '#FFF2AA';
              ctx.beginPath();
              ctx.arc(0, 0, sz * 0.25, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }
        }

        dirty = true;
      } else if (dirty) {
        ctx.clearRect(0, 0, width, height);
        dirty = false;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[9999] pointer-events-none overflow-hidden select-none"
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="block w-full h-full pointer-events-none" />
    </div>
  );
}
