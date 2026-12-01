import React from 'react';
import { Info } from 'lucide-react';

const POSITION_CLASSES = {
  top: 'bottom-full left-1/2 -translate-x-1/2 mb-2',
  bottom: 'top-full left-1/2 -translate-x-1/2 mt-2',
  left: 'right-full top-1/2 -translate-y-1/2 mr-2',
  right: 'left-full top-1/2 -translate-y-1/2 ml-2',
};

/**
 * Sleek frosted-glass hover tooltip (`Tooltip`) for replacing verbose inline descriptions.
 * Appears smoothly on hover or keyboard focus without cluttering the interface.
 */
export default function Tooltip({
  content,
  children,
  position = 'top',
  className = '',
  wide = false,
}) {
  if (!content) return children;
  const posClass = POSITION_CLASSES[position] || POSITION_CLASSES.top;

  return (
    <span className={`relative inline-flex items-center group/tip ${className}`}>
      {children}
      <span
        role="tooltip"
        className={`pointer-events-none select-none absolute z-[80] ${posClass} ${
          wide ? 'w-max max-w-[260px] whitespace-normal text-left' : 'whitespace-nowrap'
        } px-2.5 py-1.5 rounded-xl bg-slate-900/90 text-white border border-white/15 backdrop-blur-md shadow-lg text-[11px] font-bold leading-snug opacity-0 scale-95 group-hover/tip:opacity-100 group-hover/tip:scale-100 group-focus-within/tip:opacity-100 group-focus-within/tip:scale-100 transition-all duration-150`}
      >
        {content}
      </span>
    </span>
  );
}

/**
 * Compact `(i)` info icon button that reveals a 1-line frosted hover tooltip.
 */
export function InfoTooltip({ content, position = 'top', wide = true, className = '' }) {
  if (!content) return null;
  return (
    <Tooltip content={content} position={position} wide={wide} className={className}>
      <span
        tabIndex={0}
        aria-label={content}
        className="info-tip-btn inline-flex items-center justify-center w-5 h-5 rounded-full bg-slate-900/10 hover:bg-slate-900/20 text-slate-600 cursor-help transition-colors shrink-0"
      >
        <Info className="w-3.5 h-3.5" />
      </span>
    </Tooltip>
  );
}
