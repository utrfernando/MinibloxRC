import React, { useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured, formatDate } from '../../lib/supabase';
import { Stars } from './Stars';

type Review = { id: string; rating: number; comment: string; display_name: string; created_at: string };

/** Reviews on the product page. Shows nothing if they can't be loaded. */
export const ProductReviews: React.FC<{ productId: string }> = ({ productId }) => {
  const [reviews, setReviews] = useState<Review[] | null>(null);

  useEffect(() => {
    setReviews(null);
    if (!isSupabaseConfigured) return;
    let live = true;
    supabase.from('product_reviews').select('id,rating,comment,display_name,created_at')
      .eq('product_id', productId).eq('hidden', false).order('created_at', { ascending: false }).limit(50)
      .then(({ data, error }) => { if (live && !error) setReviews(data as Review[]); });
    return () => { live = false; };
  }, [productId]);

  if (!reviews) return null;
  const average = reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0;

  return (
    <section className="mt-10 sm:mt-16">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mb-4">
        <h2 className="font-display text-2xl font-extrabold text-ink-900">Customer Reviews</h2>
        {reviews.length > 0 && <span className="flex items-center gap-2 text-sm font-bold text-ink-500"><Stars value={average} /> {average.toFixed(1)} · {reviews.length} review{reviews.length > 1 ? 's' : ''}</span>}
      </div>
      {reviews.length === 0 ? (
        <p className="text-sm text-ink-500">No reviews yet. Bought this? Once it's delivered you can rate it from My Orders.</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {reviews.map(r => (
            <div key={r.id} className="rounded-3xl border border-ink-100 bg-white p-5">
              <Stars value={r.rating} size={15} />
              {r.comment && <p className="mt-2 text-sm text-ink-700 whitespace-pre-line break-words">{r.comment}</p>}
              <p className="mt-2 text-xs font-bold text-ink-500">{r.display_name} · Verified buyer · {formatDate(r.created_at)}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
