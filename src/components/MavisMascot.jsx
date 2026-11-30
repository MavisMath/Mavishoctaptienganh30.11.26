import React from 'react';

export default function MavisMascot({ size = 44, mood = 'happy', className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Trợ lý Mavis"
    >
      {/* Soft Pastel Halo */}
      <circle cx="40" cy="41" r="34" fill="#FADADD" opacity="0.65" />

      {/* Sparkling mini stars */}
      <path
        d="M14 17l1.8 3.6L19.5 22l-3.7 1.4L14 27l-1.8-3.6L8.5 22l3.7-1.4L14 17z"
        fill="#FFE28A"
        stroke="#5C4033"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M66 15l1.4 2.8 2.8 1.2-2.8 1.2L66 23l-1.4-2.8-2.8-1.2 2.8-1.2L66 15z"
        fill="#A8E6CF"
        stroke="#5C4033"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />

      {/* Main Chibi Star Body */}
      <path
        d="M40 11L47.9 27.4L66 29.9L52.8 42.5L56.1 60.4L40 51.8L23.9 60.4L27.2 42.5L14 29.9L32.1 27.4L40 11Z"
        fill="#FFE28A"
        stroke="#5C4033"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />

      {/* Blush Cheeks */}
      <ellipse cx="29.5" cy="42.5" rx="3.8" ry="2.3" fill="#FF8B94" opacity="0.7" />
      <ellipse cx="50.5" cy="42.5" rx="3.8" ry="2.3" fill="#FF8B94" opacity="0.7" />

      {/* Eyes based on mood */}
      {mood === 'celebrate' ? (
        <>
          <path
            d="M30 37.5c1.5-2.5 4.5-2.5 6 0"
            stroke="#5C4033"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M44 37.5c1.5-2.5 4.5-2.5 6 0"
            stroke="#5C4033"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
        </>
      ) : mood === 'thinking' ? (
        <>
          <circle cx="33" cy="36.5" r="2.7" fill="#5C4033" />
          <circle cx="47" cy="36.5" r="2.7" fill="#5C4033" />
          <circle cx="34" cy="35.5" r="0.9" fill="#FFFDF5" />
          <circle cx="48" cy="35.5" r="0.9" fill="#FFFDF5" />
        </>
      ) : (
        <>
          <circle cx="33" cy="37" r="2.9" fill="#5C4033" />
          <circle cx="47" cy="37" r="2.9" fill="#5C4033" />
          <circle cx="32.2" cy="36" r="1" fill="#FFFDF5" />
          <circle cx="46.2" cy="36" r="1" fill="#FFFDF5" />
        </>
      )}

      {/* Mouth based on mood */}
      {mood === 'celebrate' ? (
        <path
          d="M35.5 43.5c1.5 3.6 7.5 3.6 9 0z"
          fill="#FF8B94"
          stroke="#5C4033"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      ) : mood === 'thinking' ? (
        <path
          d="M37 44.5c1.5-0.8 4.5-0.8 6 0"
          stroke="#5C4033"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      ) : (
        <path
          d="M35.5 43c2.2 2.6 6.8 2.6 9 0"
          stroke="#5C4033"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}
