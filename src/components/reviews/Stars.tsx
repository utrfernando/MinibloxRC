import React from 'react';
import { Star } from 'lucide-react';
import { cn } from '../../lib/utils';

export const Stars: React.FC<{ value: number; size?: number }> = ({ value, size = 16 }) => (
  <span className="inline-flex gap-0.5" role="img" aria-label={`${value.toFixed(1)} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map(n => (
      <Star key={n} size={size} className={n <= Math.round(value) ? 'text-sunshine-400' : 'text-ink-200'} fill="currentColor" />
    ))}
  </span>
);

export const StarPicker: React.FC<{ value: number; onChange: (n: number) => void }> = ({ value, onChange }) => (
  <div className="flex" role="radiogroup" aria-label="Your rating">
    {[1, 2, 3, 4, 5].map(n => (
      <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} onClick={() => onChange(n)} className="p-1">
        <Star size={26} className={cn('transition', n <= value ? 'text-sunshine-400' : 'text-ink-200')} fill="currentColor" />
      </button>
    ))}
  </div>
);
