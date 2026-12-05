import React from 'react';
import { Link } from 'react-router-dom';

// Seasonal decorations, shown only while Admin > Settings > "Christmas theme" is on.
// CSS-only animation and few elements so it stays smooth on budget phones.

const FLAKES = Array.from({ length: 24 }, (_, i) => ({
  left: (i * 41 + 7) % 100,
  size: 10 + ((i * 7) % 12),
  duration: 9 + ((i * 5) % 10),
  delay: -((i * 13) % 18),
  opacity: 0.45 + ((i * 3) % 5) / 10,
}));

export const Snowfall: React.FC = () => (
  <div className="snow-layer pointer-events-none fixed inset-0 z-[55] overflow-hidden" aria-hidden="true">
    {FLAKES.map((f, i) => (
      <span key={i} className="snowflake" style={{ left: `${f.left}%`, fontSize: f.size, opacity: f.opacity, animationDuration: `${f.duration}s`, animationDelay: `${f.delay}s` }}>❄</span>
    ))}
  </div>
);

const BULBS = ['#ef4444', '#22c55e', '#fbbf24', '#3b82f6'];

/** A string of bulbs hanging under the header. */
export const FairyLights: React.FC = () => (
  <div className="pointer-events-none absolute inset-x-0 top-full flex h-4 justify-between overflow-hidden" aria-hidden="true">
    <span className="absolute inset-x-0 top-0 h-px bg-ink-700/40" />
    {Array.from({ length: 48 }, (_, i) => (
      <span key={i} className="fairy-bulb mt-0.5 h-3 w-2 shrink-0 rounded-full max-sm:[&:nth-child(odd)]:hidden" style={{ background: BULBS[i % BULBS.length], boxShadow: `0 0 6px ${BULBS[i % BULBS.length]}`, animationDelay: `${(i % 4) * 0.4}s` }} />
    ))}
  </div>
);

export const SantaHat: React.FC = () => (
  <svg viewBox="0 0 40 32" className="pointer-events-none absolute -left-2.5 -top-3 z-10 h-6 w-7 -rotate-[20deg]" aria-hidden="true">
    <path d="M6 24C8 10 17 3 27 5c5 1 8 5 9 11l-5-3c0 5 0 8 1 11Z" fill="#dc2626" />
    <circle cx="35" cy="17" r="4.5" fill="#fff" stroke="#e5e7eb" />
    <rect x="3" y="22" width="32" height="8" rx="4" fill="#fff" stroke="#e5e7eb" />
  </svg>
);

export const ChristmasBanner: React.FC = () => (
  <div className="bg-gradient-to-r from-red-700 via-red-600 to-green-800 text-white">
    <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-2 px-4 py-3 text-center">
      <p className="font-display text-lg font-extrabold">🎄 Merry Christmas! Find the perfect little gift 🎁</p>
      <Link to="/shop" className="rounded-full bg-white px-4 py-1.5 text-sm font-extrabold text-red-700 transition hover:bg-cream-100">Shop gifts</Link>
    </div>
  </div>
);
