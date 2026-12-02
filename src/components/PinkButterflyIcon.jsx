import React, { useId } from 'react';

/**
 * Anime-inspired Pastel Pink Butterfly SVG ("Bé Bướm Hồng") for Thamie Study Assistant.
 * - Pastel pink wings (#f9a8d4 / #f472b6) with pale-pink glowing spots (#fff1f7 / #fce7f3)
 * - Delicate plum-brown wing veins & slender body/antennae (#4a2033)
 * - Separate left/right wing groups (.butterfly-wing-left / .butterfly-wing-right)
 *   for silky GPU transform wing-flapping on hover (freezes when motion is disabled).
 */
export default function PinkButterflyIcon({ size = 36, className = '' }) {
  const uid = useId().replace(/:/g, '');
  const upperGradId = `bfUpper_${uid}`;
  const lowerGradId = `bfLower_${uid}`;
  const glowGradId = `bfGlow_${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`overflow-visible ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={upperGradId} x1="10" y1="10" x2="32" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fbcfe8" />
          <stop offset="52%" stopColor="#f9a8d4" />
          <stop offset="100%" stopColor="#f472b6" />
        </linearGradient>
        <linearGradient id={lowerGradId} x1="14" y1="34" x2="32" y2="55" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fce7f3" />
          <stop offset="48%" stopColor="#f9a8d4" />
          <stop offset="100%" stopColor="#f472b6" />
        </linearGradient>
        <radialGradient id={glowGradId} cx="50%" cy="45%" r="55%">
          <stop offset="0%" stopColor="#fff5fa" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#fbcfe8" stopOpacity="0.2" />
        </radialGradient>
      </defs>

      {/* LEFT WINGS (Upper + Lower) */}
      <g className="butterfly-wing-left">
        {/* Left Lower Wing */}
        <path
          d="M31 35C24.5 35.5 13 38.2 11.8 45.8C11 50.8 16.5 54.4 21.8 52.8C26.4 51.4 29.5 45.4 31 39.2Z"
          fill={`url(#${lowerGradId})`}
          stroke="#4a2033"
          strokeWidth="1.45"
          strokeLinejoin="round"
        />
        {/* Left Lower Wing Veins */}
        <path
          d="M30.2 37.2C25.2 39.6 19.6 43 15.6 46.8M29.6 38.8C26.6 43 23.6 47.4 20.6 50.2"
          stroke="#4a2033"
          strokeWidth="1.05"
          strokeOpacity="0.58"
          strokeLinecap="round"
        />
        {/* Left Lower Pale-Pink Spots */}
        <ellipse cx="17.8" cy="45.8" rx="3.1" ry="2.2" transform="rotate(-18 17.8 45.8)" fill="#fff1f7" fillOpacity="0.86" />
        <circle cx="22.8" cy="48.8" r="1.45" fill="#fce7f3" fillOpacity="0.9" />

        {/* Left Upper Wing */}
        <path
          d="M31.2 32.5C27.2 21.5 17.5 11.4 9.8 13.4C4.2 14.9 4.5 23.4 8.6 29.8C12.2 35.2 22.8 36.6 31.2 34.4Z"
          fill={`url(#${upperGradId})`}
          stroke="#4a2033"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Inner anime pastel sheen */}
        <path
          d="M27.6 31.4C24 23.5 16.8 16.8 11.8 17.8C8.6 18.5 9.2 24.1 12.6 28.4C15.8 32.2 22.2 33.4 27.6 31.4Z"
          fill={`url(#${glowGradId})`}
        />
        {/* Left Upper Wing Veins */}
        <path
          d="M30.4 32.6C24.2 26.2 17.4 20.6 10.6 17.6M29.8 33.4C22.4 30.2 15.4 27.8 9.8 25.4M29.4 34C23.4 33.4 17.8 33.1 13.6 32"
          stroke="#4a2033"
          strokeWidth="1.1"
          strokeOpacity="0.62"
          strokeLinecap="round"
        />
        {/* Left Upper Pale-Pink Spots */}
        <ellipse cx="12.5" cy="19.6" rx="3.5" ry="2.4" transform="rotate(-28 12.5 19.6)" fill="#fff1f7" fillOpacity="0.9" />
        <circle cx="17.8" cy="24.2" r="2.0" fill="#fce7f3" fillOpacity="0.88" />
        <circle cx="10.2" cy="26.2" r="1.5" fill="#fff1f7" fillOpacity="0.85" />
      </g>

      {/* RIGHT WINGS (Mirrored Upper + Lower) */}
      <g className="butterfly-wing-right">
        {/* Right Lower Wing */}
        <path
          d="M33 35C39.5 35.5 51 38.2 52.2 45.8C53 50.8 47.5 54.4 42.2 52.8C37.6 51.4 34.5 45.4 33 39.2Z"
          fill={`url(#${lowerGradId})`}
          stroke="#4a2033"
          strokeWidth="1.45"
          strokeLinejoin="round"
        />
        {/* Right Lower Wing Veins */}
        <path
          d="M33.8 37.2C38.8 39.6 44.4 43 48.4 46.8M34.4 38.8C37.4 43 40.4 47.4 43.4 50.2"
          stroke="#4a2033"
          strokeWidth="1.05"
          strokeOpacity="0.58"
          strokeLinecap="round"
        />
        {/* Right Lower Pale-Pink Spots */}
        <ellipse cx="46.2" cy="45.8" rx="3.1" ry="2.2" transform="rotate(18 46.2 45.8)" fill="#fff1f7" fillOpacity="0.86" />
        <circle cx="41.2" cy="48.8" r="1.45" fill="#fce7f3" fillOpacity="0.9" />

        {/* Right Upper Wing */}
        <path
          d="M32.8 32.5C36.8 21.5 46.5 11.4 54.2 13.4C59.8 14.9 59.5 23.4 55.4 29.8C51.8 35.2 41.2 36.6 32.8 34.4Z"
          fill={`url(#${upperGradId})`}
          stroke="#4a2033"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Inner anime pastel sheen */}
        <path
          d="M36.4 31.4C40 23.5 47.2 16.8 52.2 17.8C55.4 18.5 54.8 24.1 51.4 28.4C48.2 32.2 41.8 33.4 36.4 31.4Z"
          fill={`url(#${glowGradId})`}
        />
        {/* Right Upper Wing Veins */}
        <path
          d="M33.6 32.6C39.8 26.2 46.6 20.6 53.4 17.6M34.2 33.4C41.6 30.2 48.6 27.8 54.2 25.4M34.6 34C40.6 33.4 46.2 33.1 50.4 32"
          stroke="#4a2033"
          strokeWidth="1.1"
          strokeOpacity="0.62"
          strokeLinecap="round"
        />
        {/* Right Upper Pale-Pink Spots */}
        <ellipse cx="51.5" cy="19.6" rx="3.5" ry="2.4" transform="rotate(28 51.5 19.6)" fill="#fff1f7" fillOpacity="0.9" />
        <circle cx="46.2" cy="24.2" r="2.0" fill="#fce7f3" fillOpacity="0.88" />
        <circle cx="53.8" cy="26.2" r="1.5" fill="#fff1f7" fillOpacity="0.85" />
      </g>

      {/* SLENDER PLUM-BROWN BODY, HEAD & ANTENNAE (#4a2033) */}
      <g>
        {/* Curled Antennae */}
        <path
          d="M30.8 22.8C29.4 18.2 26.8 14.5 23.5 12.8"
          stroke="#4a2033"
          strokeWidth="1.45"
          strokeLinecap="round"
        />
        <circle cx="23.2" cy="12.6" r="1.4" fill="#4a2033" />
        <path
          d="M33.2 22.8C34.6 18.2 37.2 14.5 40.5 12.8"
          stroke="#4a2033"
          strokeWidth="1.45"
          strokeLinecap="round"
        />
        <circle cx="40.8" cy="12.6" r="1.4" fill="#4a2033" />

        {/* Head */}
        <circle cx="32" cy="24.5" r="2.7" fill="#4a2033" />
        <circle cx="31.2" cy="23.6" r="0.7" fill="#fbcfe8" fillOpacity="0.7" />

        {/* Thorax */}
        <ellipse cx="32" cy="31.2" rx="2.35" ry="4.8" fill="#4a2033" />
        <ellipse cx="31.4" cy="30.2" rx="0.65" ry="1.8" fill="#f9a8d4" fillOpacity="0.45" />

        {/* Slender Tapered Abdomen */}
        <path
          d="M30.1 35.4C30.2 40.5 30.9 45.2 32 47.4C33.1 45.2 33.8 40.5 33.9 35.4H30.1Z"
          fill="#4a2033"
        />
      </g>
    </svg>
  );
}
