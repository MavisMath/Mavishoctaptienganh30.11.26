import React from 'react';
import { useTheme } from '../context/ThemeContext';

/**
 * Adaptive Transparent Thamie Crystal Winged-T Emblem:
 * - Day / Light mode: Rich rose-quartz & rose-gold transparent cutout (no dark box!)
 * - Night / Dark mode: Luminous diamond & champagne-rose transparent cutout with subtle starlight glow
 */
export default function ThamieLogo({ size = 32, className = '' }) {
  const { effectiveTheme } = useTheme();
  const isNight = effectiveTheme === 'night';
  const src = isNight ? '/thamie-logo-night.png' : '/thamie-logo-day.png';

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
    >
      <img
        src={src}
        alt="Thamie"
        width={size}
        height={size}
        draggable={false}
        style={{
          filter: isNight
            ? 'drop-shadow(0 0 6px rgba(244, 182, 194, 0.42))'
            : 'drop-shadow(0 1px 2px rgba(140, 74, 88, 0.2))',
        }}
        className="w-full h-full object-contain pointer-events-none select-none transition-all duration-300"
      />
    </span>
  );
}
