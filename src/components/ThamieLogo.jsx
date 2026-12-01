import React from 'react';

/**
 * Minimalist Thamie Ecosystem SVG Brand Mark:
 * A slender stylized letter "T" paired with a refined 4-point sparkle star.
 * Pure thin-stroke geometric aesthetic (Craft.do / Notion / Apple style).
 */
export default function ThamieLogo({ size = 28, className = '', showBadge = false }) {
  const svg = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={showBadge ? '' : className}
      aria-hidden="true"
    >
      {/* Slender stylized T crossbar with soft curved flourish */}
      <path
        d="M5.5 9.25C9.4 8.2 14.2 8.2 19.5 9.25"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      {/* Graceful vertical T stem tapering subtly */}
      <path
        d="M12.5 8.8V24.5C12.5 25.3 13.1 26 14 26"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      {/* Delicate 4-point sparkling star nestled top-right */}
      <path
        d="M23.6 5.2C23.75 9.1 24.4 9.75 28.3 9.9C24.4 10.05 23.75 10.7 23.6 14.6C23.45 10.7 22.8 10.05 18.9 9.9C22.8 9.75 23.45 9.1 23.6 5.2Z"
        fill="#E07A8B"
      />
    </svg>
  );

  if (!showBadge) return svg;

  return (
    <span
      className={`inline-flex items-center justify-center rounded-xl bg-slate-900/[0.06] dark:bg-white/10 text-slate-800 ${className}`}
      style={{ width: size + 10, height: size + 10 }}
    >
      {svg}
    </span>
  );
}
