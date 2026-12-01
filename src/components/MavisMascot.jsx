import React from 'react';
import ThamieLogo from './ThamieLogo';

/**
 * Shared emblem wrapper for Trợ lý Mavis AI across modals, empty states & loading overlays.
 */
export default function MavisMascot({ size = 44, className = '' }) {
  return <ThamieLogo size={size} className={className} />;
}
