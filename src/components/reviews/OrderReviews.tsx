import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase, type Order } from '../../lib/supabase';
import { useToast } from '../../contexts/ToastContext';
import { Button } from '../ui/Button';
import { Textarea } from '../ui/Input';
import { StarPicker } from './Stars';

type Mine = { product_id: string; rating: number; comment: string };

const ReviewForm: React.FC<{ productId: string; name: string; mine?: Mine }> = ({ productId, name, mine }) => {
  const { success, error } = useToast();
  const [rating, setRating] = useState(mine?.rating ?? 0);
  const [comment, setComment] = useState(mine?.comment ?? '');
  const [saved, setSaved] = useState(!!mine);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    if (!rating) { error('Tap a star to rate it first.'); return; }
    setSaving(true);
    const { error: e } = await supabase.rpc('submit_review', { p_product: productId, p_rating: rating, p_comment: comment });
    setSaving(false);
    if (e) { error(e.message); return; }
    setSaved(true);
    success('Thank you for your review!');
  };

  return (
    <div className="rounded-3xl border border-ink-100 p-4">
      <Link to={`/product/${productId}`} className="font-bold text-ink-900 hover:text-mint-600">{name}</Link>
      <StarPicker value={rating} onChange={n => { setRating(n); setSaved(false); }} />
      <Textarea value={comment} maxLength={1000} onChange={e => { setComment(e.target.value); setSaved(false); }} placeholder="What did you think? (optional)" aria-label={`Review of ${name}`} className="min-h-[70px]" />
      <Button size="sm" className="mt-3" onClick={submit} loading={saving} disabled={saved}>{saved ? 'Review saved' : mine ? 'Update review' : 'Post review'}</Button>
    </div>
  );
};

/** "Rate your items" on a delivered order. */
export const OrderReviews: React.FC<{ order: Order }> = ({ order }) => {
  const [mine, setMine] = useState<Mine[] | null>(null);

  useEffect(() => {
    if (order.status !== 'delivered') return;
    supabase.rpc('my_reviews').then(({ data, error }) => { if (!error) setMine((data || []) as Mine[]); });
  }, [order.id, order.status]);

  const items = [...new Map((order.items || []).filter(i => i.product_id).map(i => [i.product_id as string, i.product_name])).entries()];
  if (order.status !== 'delivered' || !mine || items.length === 0) return null;

  return (
    <section className="rounded-4xl border border-ink-100 bg-white p-6 shadow-soft">
      <h2 className="font-display text-lg font-extrabold text-ink-900 mb-1">Rate your items</h2>
      <p className="text-sm text-ink-500 mb-4">Your first name and initial are shown with the review.</p>
      <div className="space-y-4">
        {items.map(([id, name]) => <ReviewForm key={id} productId={id} name={name} mine={mine.find(m => m.product_id === id)} />)}
      </div>
    </section>
  );
};
