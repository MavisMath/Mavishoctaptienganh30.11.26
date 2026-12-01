import React from 'react';
import ThamieLogo from './ThamieLogo';

/**
 * Legacy export wrapper kept for backward compatibility across secondary views.
 * Replaces the old cartoon smiling-star mascot everywhere with the minimalist
 * Thamie SVG monogram inside a subtle glass emblem (Craft.do / Notion / Apple aesthetic).
 */
export default function MavisMascot({ size = 44, className = '' }) {
  const logoSize = Math.max(18, Math.round(size * 0.62));
  return (
    <span
      className={`inline-flex items-center justify-center rounded-2xl bg-black/[0.04] text-[#5C4033] shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
      aria-label="Thamie Study"
    >
      <ThamieLogo size={logoSize} />
    </span>
  );
}
