import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, EyeOff, Trash2 } from 'lucide-react';
import { supabase, formatDate } from '../../lib/supabase';
import { useToast } from '../../contexts/ToastContext';
import { AdminHeader } from '../../components/admin/ui';
import { Badge } from '../../components/ui/Badge';
import { Stars } from '../../components/reviews/Stars';

type Row = { id: string; product_id: string; rating: number; comment: string; display_name: string; hidden: boolean; created_at: string; product: { name: string } | null };

const AdminReviews: React.FC = () => {
  const { success, error } = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState('');

  const load = useCallback(async () => {
    const { data, error: e } = await supabase.from('product_reviews')
      .select('id,product_id,rating,comment,display_name,hidden,created_at,product:products(name)')
      .order('created_at', { ascending: false }).limit(200);
    if (e) setFailed(e.message); else setRows(data as unknown as Row[]);
  }, []);
  useEffect(() => { load(); }, [load]);

  const toggle = async (r: Row) => {
    const { error: e } = await supabase.from('product_reviews').update({ hidden: !r.hidden }).eq('id', r.id);
    if (e) error(e.message); else { success(r.hidden ? 'Review is visible again' : 'Review hidden'); load(); }
  };

  const remove = async (r: Row) => {
    if (!window.confirm(`Delete ${r.display_name}'s review? This cannot be undone.`)) return;
    const { error: e } = await supabase.from('product_reviews').delete().eq('id', r.id);
    if (e) error(e.message); else { success('Review deleted'); load(); }
  };

  return (
    <div className="space-y-6">
      <AdminHeader title="Reviews" subtitle="Written by customers after delivery. Hide or delete anything unsuitable." />
      {failed && <p className="rounded-3xl bg-red-50 p-4 text-sm font-bold text-red-600">Could not load reviews: {failed}</p>}
      {rows?.length === 0 && <p className="text-sm font-bold text-ink-500">No reviews yet. Customers can write one once their order is marked Delivered.</p>}
      <div className="space-y-3">
        {rows?.map(r => (
          <div key={r.id} className="flex items-start gap-3 rounded-3xl border border-ink-100 bg-white p-4 shadow-soft">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2"><Stars value={r.rating} size={15} />{r.hidden && <Badge color="ink">Hidden</Badge>}</div>
              <Link to={`/product/${r.product_id}`} className="block font-bold text-ink-900 hover:text-mint-600">{r.product?.name || 'Product'}</Link>
              {r.comment && <p className="mt-1 text-sm text-ink-700 whitespace-pre-line break-words">{r.comment}</p>}
              <p className="mt-1 text-xs font-bold text-ink-500">{r.display_name} · {formatDate(r.created_at)}</p>
            </div>
            <button onClick={() => toggle(r)} className="p-2.5 rounded-2xl hover:bg-ink-100 text-ink-500" aria-label={r.hidden ? 'Show review' : 'Hide review'}>{r.hidden ? <EyeOff size={18} /> : <Eye size={18} />}</button>
            <button onClick={() => remove(r)} className="p-2.5 rounded-2xl hover:bg-red-50 text-red-500" aria-label="Delete review"><Trash2 size={18} /></button>
          </div>
        ))}
      </div>
    </div>
  );
};

export default AdminReviews;
