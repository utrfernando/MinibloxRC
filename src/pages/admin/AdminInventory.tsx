import React, { useEffect, useMemo, useState } from 'react';
import { Plus, ArrowUpFromLine, Package, Truck, Pencil } from 'lucide-react';
import { PurchaseEditorModal } from '../../components/admin/PurchaseEditorModal';
import { InvoiceControl } from '../../components/admin/InvoiceControl';
import { PARTNERS, IMPORT_CATEGORY, FUND_PAYER, NOT_LISTED, type PurchasePayment } from '../../lib/finance';
import { PaidFromSelect } from '../../components/admin/finance/PaidFromSelect';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAdminSub } from '../../lib/adminRoute';
import { EditPurchaseModal } from '../../components/admin/EditPurchaseModal';
import { PaymentBadge, PaymentModal, owedOn, type PurchasePay } from '../../components/admin/finance/SupplierPanel';
import { supabase, PRODUCT_COSTS_EMBED, withCosts, formatCurrency, formatDate, type Product, type InventoryTransaction, type Purchase, type Supplier } from '../../lib/supabase';
import { useSettings } from '../../contexts/SettingsContext';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { AdminHeader, Table, Td, StatCard, stockBadge } from '../../components/admin/ui';
import { Button } from '../../components/ui/Button';
import { Input, Select, Field, Textarea } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Badge } from '../../components/ui/Badge';
import { cn } from '../../lib/utils';
import { useConfirm } from '../../contexts/ConfirmContext';

type Tab = 'overview' | 'transactions' | 'purchases' | 'suppliers';

const AdminInventory: React.FC = () => {
  const { currency } = useSettings();
  const { authUserId } = useAuth();
  const navigate = useNavigate();
  const sub = useAdminSub();
  const [sp, setSp] = useSearchParams();
  // "+ New → Record purchase" arrives as ?new=purchase
  useEffect(() => { if (sp.get('new') === 'purchase') { setPurchaseModal(true); sp.delete('new'); setSp(sp, { replace: true }); } }, [sp, setSp]);
  // /admin/inventory  ·  /admin/inventory/history  ·  /admin/inventory/purchases   (suppliers have their own page)
  const tab: Tab = sub === 'history' ? 'transactions' : sub === 'purchases' ? 'purchases' : 'overview';
  const setTab = (t: Tab) => navigate(t === 'suppliers' ? '/admin/suppliers' : t === 'transactions' ? '/admin/inventory/history' : t === 'purchases' ? '/admin/inventory/purchases' : '/admin/inventory');
  useEffect(() => { if (sub === 'suppliers') navigate('/admin/suppliers', { replace: true }); }, [sub, navigate]);
  const [products, setProducts] = useState<Product[]>([]);
  const [txns, setTxns] = useState<InventoryTransaction[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [payments, setPayments] = useState<PurchasePayment[]>([]);
  const [adjustFor, setAdjustFor] = useState<Product | null>(null);
  const [purchaseModal, setPurchaseModal] = useState(false);
  const [payFor, setPayFor] = useState<PurchasePay | null>(null);
  const [editPurchase, setEditPurchase] = useState<PurchasePay | null>(null);
  const [editFull, setEditFull] = useState<Purchase | null>(null);
  const ask = useConfirm();
  const toast = useToast();
  const load = async () => {
    const [p, t, pu, s, pp] = await Promise.all([
      supabase.from('products').select('*, category:categories(*), variants:product_variants(*), ' + PRODUCT_COSTS_EMBED),
      supabase.from('inventory_transactions').select('*, product:products(id,name,sku)').order('created_at', { ascending: false }).limit(200),
      supabase.from('purchases').select('*, supplier:suppliers(*), items:purchase_items(*)').order('purchase_date', { ascending: false }),
      supabase.from('suppliers').select('*').order('name'),
      supabase.from('purchase_payments').select('*').order('pay_date', { ascending: false }),
    ]);
    setPayments((pp.data || []) as PurchasePayment[]);
    setProducts(withCosts(p.data) as Product[]);
    setTxns((t.data || []) as InventoryTransaction[]);
    setPurchases((pu.data || []) as Purchase[]);
    setSuppliers((s.data || []) as Supplier[]);
  };
  useEffect(() => { load(); }, []);

  /** Delete a whole purchase: takes its stock back out, removes its payments and receipts. */
  const removePurchase = async (pu: Purchase) => {
    const items = (pu.items || []) as any[];
    const pays = payments.filter(x => x.purchase_id === pu.id);
    const msg = `Delete purchase ${pu.reference || ''}? This takes its ${items.reduce((s, i) => s + i.quantity, 0)} item(s) back out of stock` + (pays.length ? ` and deletes its ${pays.length} payment(s)` : '') + '. Any freight expense you added separately stays. This cannot be undone.';
    if (!(await ask({ message: msg, danger: true, confirmLabel: 'Delete purchase' }))) return;
    // stock check first: group lines by product + colour
    const totals = new Map<string, { pid: string; vid: string; qty: number }>();
    for (const it of items) { if (!it.product_id) continue; /* not listed yet: no stock */ if (!it.variant_id && (products.find(p => p.id === it.product_id)?.variants?.length || 0) > 0) continue; /* no colour picked: it never added stock */ const k = `${it.product_id}|${it.variant_id || ''}`; const t = totals.get(k) || { pid: it.product_id, vid: it.variant_id || '', qty: 0 }; t.qty += it.quantity; totals.set(k, t); }
    const plan: { pid: string; vid: string; qty: number; cur: number }[] = [];
    for (const t of totals.values()) {
      const q = t.vid ? await supabase.from('product_variants').select('stock_quantity').eq('id', t.vid).maybeSingle() : await supabase.from('products').select('stock_quantity').eq('id', t.pid).maybeSingle();
      const cur = (q.data as any)?.stock_quantity ?? 0;
      if (cur < t.qty) return toast.error(`Cannot delete: ${products.find(p => p.id === t.pid)?.name || 'a product'} from this purchase has already been sold or adjusted. Edit the quantities instead.`);
      plan.push({ ...t, cur });
    }
    for (const p of plan) {
      if (p.vid) await supabase.from('product_variants').update({ stock_quantity: p.cur - p.qty }).eq('id', p.vid);
      else await supabase.from('products').update({ stock_quantity: p.cur - p.qty }).eq('id', p.pid);
      await supabase.from('inventory_transactions').insert({ product_id: p.pid, quantity_change: -p.qty, reason: 'correction', reference_type: 'purchase', reference_id: pu.id, notes: `Purchase ${pu.reference || ''} deleted`.trim(), created_by: authUserId });
    }
    const files = [pu.invoice_path, ...pays.map(x => x.receipt_path)].filter(Boolean) as string[];
    const { error: e } = await supabase.from('purchases').delete().eq('id', pu.id);
    if (e) return toast.error(e.message);
    if (files.length) await supabase.storage.from('invoices').remove(files);
    toast.success('Purchase deleted'); load();
  };

  const stats = useMemo(() => {
    const totalStock = products.reduce((s, p) => s + p.stock_quantity, 0);
    const available = products.filter(p => p.stock_quantity > 0).length;
    const sold = txns.filter(t => t.reason === 'sale').reduce((s, t) => s + Math.abs(t.quantity_change), 0);
    const low = products.filter(p => p.stock_quantity > 0 && p.stock_quantity <= p.low_stock_threshold);
    const out = products.filter(p => p.stock_quantity <= 0);
    const stockValue = products.reduce((s, p) => s + (p.landed_cost || 0) * p.stock_quantity, 0);
    return { totalStock, available, sold, low, out, stockValue };
  }, [products, txns]);

  const TABS: { key: Tab; label: string }[] = [
    { key: 'overview', label: 'Stock Overview' },
    { key: 'transactions', label: 'Movement History' },
    { key: 'purchases', label: 'Purchases' },
    { key: 'suppliers', label: 'Suppliers' },
  ];

  return (
    <div>
      <AdminHeader title="Inventory" subtitle="Stock, purchases & suppliers" />
      <div className="flex gap-2 mb-6 overflow-x-auto pb-1">
        {TABS.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)} className={cn('px-4 py-2 rounded-full text-sm font-bold whitespace-nowrap transition', tab === t.key ? 'bg-mint-500 text-white' : 'bg-white border border-ink-100 text-ink-600 hover:border-mint-300')}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Total Units" value={String(stats.totalStock)} icon={<Package size={20} />} tone="mint" />
            <StatCard label="Available Products" value={String(stats.available)} icon={<Package size={20} />} tone="sunshine" />
            <StatCard label="Units Sold" value={String(stats.sold)} icon={<ArrowUpFromLine size={20} />} tone="lavender" />
            <StatCard label="Stock Value (landed)" value={formatCurrency(stats.stockValue, currency)} icon={<Truck size={20} />} tone="ink" />
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <StockList title={`Low Stock (${stats.low.length})`} products={stats.low} onAdjust={setAdjustFor} warn />
            <StockList title={`Out of Stock (${stats.out.length})`} products={stats.out} onAdjust={setAdjustFor} />
          </div>
          <div>
            <h3 className="font-display font-bold text-lg text-ink-900 mb-3">All Products — Stock Levels</h3>
            <Table head={['Product', 'Supplier', 'In Stock', 'Threshold', 'Unit Cost', 'Value', '']}>
              {products.map(p => (
                <tr key={p.id} className="hover:bg-ink-50/50">
                  <Td><p className="font-bold text-ink-900">{p.name}</p><p className="text-xs text-ink-400">{p.sku}</p>{(p.variants?.length || 0) > 0 && <p className="mt-1 flex flex-wrap gap-1">{[...p.variants!].sort((a, b) => a.sort_order - b.sort_order).map(v => <span key={v.id} className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold', v.stock_quantity <= 0 ? 'bg-red-50 text-red-600' : 'bg-mint-50 text-mint-700')}>{v.name} {v.stock_quantity}</span>)}</p>}</Td>
                  <Td className="text-ink-600">{suppliers.find(s => s.id === p.supplier_id)?.name || '—'}</Td>
                  <Td><span className={cn('inline-flex rounded-full px-2.5 py-1 text-xs font-extrabold', stockBadge(p.stock_quantity, p.low_stock_threshold))}>{p.stock_quantity}</span></Td>
                  <Td className="text-ink-500">{p.low_stock_threshold}</Td>
                  <Td className="text-ink-600">{formatCurrency(p.landed_cost || p.supplier_cost, currency)}</Td>
                  <Td className="font-bold text-ink-900">{formatCurrency((p.landed_cost || 0) * p.stock_quantity, currency)}</Td>
                  <Td><Button variant="secondary" size="sm" onClick={() => setAdjustFor(p)}>Adjust</Button></Td>
                </tr>
              ))}
            </Table>
          </div>
        </div>
      )}

      {tab === 'transactions' && (
        <Table head={['Date', 'Product', 'Change', 'Reason', 'Reference', 'Notes']}>
          {txns.map(t => (
            <tr key={t.id} className="hover:bg-ink-50/50">
              <Td className="text-ink-500 whitespace-nowrap">{formatDate(t.created_at)}</Td>
              <Td className="font-bold text-ink-900">{t.product?.name || '—'}<span className="block text-xs text-ink-400 font-normal">{t.product?.sku}</span></Td>
              <Td><span className={cn('font-extrabold', t.quantity_change < 0 ? 'text-red-500' : 'text-mint-600')}>{t.quantity_change > 0 ? '+' : ''}{t.quantity_change}</span></Td>
              <Td><Badge color={t.reason === 'sale' ? 'sunshine' : t.reason === 'purchase' ? 'mint' : 'ink'}>{t.reason}</Badge></Td>
              <Td className="text-ink-500 text-xs">{t.reference_type || '—'}</Td>
              <Td className="text-ink-500 text-xs max-w-[220px] truncate">{t.notes || '—'}</Td>
            </tr>
          ))}
        </Table>
      )}

      {tab === 'purchases' && (
        <div className="space-y-4">
          <div className="flex justify-end"><Button onClick={() => setPurchaseModal(true)}><Plus size={16} /> Record Purchase</Button></div>
          {purchases.map(pu => (
            <div key={pu.id} className="rounded-4xl border border-ink-100 bg-white p-5 shadow-soft">
              <div className="flex flex-wrap justify-between gap-2 mb-3">
                <div>
                  <p className="font-display font-bold text-ink-900">{pu.reference || <span className="text-red-500">No invoice no.</span>} · {formatDate(pu.purchase_date)}</p>
                  <p className="text-xs text-ink-400">{pu.supplier?.name || 'No supplier'} · {pu.items?.length || 0} item(s)</p>
                </div>
                <div className="text-right space-y-1">
                  <p className="font-extrabold text-ink-900">{formatCurrency(Number(pu.total_cost), currency)}</p>
                  <div className="flex items-center justify-end gap-2">
                    <PaymentBadge p={pu as PurchasePay} />
                    {owedOn(pu as PurchasePay) > 0 && <button onClick={() => setPayFor(pu as PurchasePay)} className="text-xs font-extrabold text-mint-700 hover:underline">Pay {formatCurrency(owedOn(pu as PurchasePay), currency)}</button>}
                  </div>
                  <InvoiceControl table="purchases" id={pu.id} path={pu.invoice_path} name={pu.invoice_name} onChanged={load} />
                  <div className="flex flex-wrap items-center justify-end gap-x-3 gap-y-1">
                    <button onClick={() => setEditFull(pu)} className="inline-flex items-center gap-1 rounded-full border-2 border-mint-300 px-3 py-1 text-xs font-extrabold text-mint-700 hover:bg-mint-50"><Pencil size={13} /> Edit</button>
                    <button onClick={() => removePurchase(pu)} className="text-xs font-extrabold text-red-500 hover:underline">Delete</button>
                  </div>
                </div>
              </div>
              {/* every payment for this shipment, each with its own receipt */}
              <div className="mb-3 rounded-3xl bg-ink-50 px-4 py-3">
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-ink-400 mb-1">Payments &amp; receipts</p>
                {payments.filter(x => x.purchase_id === pu.id).length === 0
                  ? <p className="text-xs text-ink-400">No payment recorded yet.</p>
                  : payments.filter(x => x.purchase_id === pu.id).map(x => (
                    <div key={x.id} className="flex flex-wrap items-center justify-between gap-2 py-1 text-xs">
                      <span className="font-semibold text-ink-700">{formatCurrency(Number(x.amount), currency)} · {x.paid_by || 'payer not set'} · {formatDate(x.pay_date)}{x.paid_from === 'fund' ? ' · from fund' : ''}</span>
                      <span className="flex items-center gap-1"><span className="font-bold text-ink-400">Receipt:</span><InvoiceControl table="purchase_payments" id={x.id} path={x.receipt_path} name={x.receipt_name} onChanged={load} /></span>
                    </div>
                  ))}
              </div>
              <div className="text-sm text-ink-600 space-y-1">
                {pu.items?.map((it, i) => {
                  if (!it.product_id) return (
                    <p key={i} className="flex flex-wrap items-center gap-2">• {it.item_name}{it.item_colour ? ` (${it.item_colour})` : ''} — {it.quantity} × {formatCurrency(it.unit_cost, currency)}
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-extrabold text-amber-800">Not listed yet</span>
                      <button type="button" onClick={() => navigate(`/admin/products/new?from=${it.id}`)} className="rounded-full bg-mint-500 px-3 py-0.5 text-[11px] font-extrabold text-white hover:bg-mint-600">List as product</button>
                    </p>
                  );
                  const prod = products.find(p => p.id === it.product_id);
                  const vn = (it as any).variant_id ? prod?.variants?.find(v => v.id === (it as any).variant_id)?.name : null;
                  return <p key={i}>• {prod?.name || 'Product'}{vn ? ` (${vn})` : ''} — {it.quantity} × {formatCurrency(it.unit_cost, currency)}</p>;
                })}
              </div>
            </div>
          ))}
          {purchases.length === 0 && <p className="text-ink-400 font-bold text-center py-10">No purchases recorded yet.</p>}
        </div>
      )}


      <AdjustModal product={adjustFor} onClose={() => setAdjustFor(null)} onSaved={() => { setAdjustFor(null); load(); }} />
      <PurchaseEditorModal purchase={editFull} payments={payments} products={products} suppliers={suppliers} currency={currency} userId={authUserId} onClose={() => setEditFull(null)} onSaved={() => { setEditFull(null); load(); }} />
      <EditPurchaseModal purchase={editPurchase} suppliers={suppliers} onClose={() => setEditPurchase(null)} onSaved={() => { setEditPurchase(null); load(); }} />
      <PaymentModal purchase={payFor} money={n => formatCurrency(n, currency)} onClose={() => setPayFor(null)} onSaved={() => { setPayFor(null); load(); }} />
      <PurchaseModal open={purchaseModal} onClose={() => setPurchaseModal(false)} products={products} suppliers={suppliers} existingRefs={purchases.map(p => (p.reference || '').trim().toLowerCase()).filter(Boolean)} userId={authUserId} onSaved={() => { setPurchaseModal(false); load(); }} />
    </div>
  );
};

// ------------------------------------------------------------------
const StockList: React.FC<{ title: string; products: Product[]; onAdjust: (p: Product) => void; warn?: boolean }> = ({ title, products, onAdjust, warn }) => (
  <div className="rounded-4xl border border-ink-100 bg-white p-5 shadow-soft">
    <h3 className={cn('font-display font-bold mb-3', warn ? 'text-sunshine-600' : 'text-red-500')}>{title}</h3>
    <div className="space-y-2 max-h-72 overflow-y-auto">
      {products.map(p => (
        <div key={p.id} className="flex items-center justify-between gap-3 py-2 border-b border-ink-50 last:border-0">
          <div className="min-w-0"><p className="font-bold text-ink-900 text-sm truncate">{p.name}</p><p className="text-xs text-ink-400">{p.sku}</p>{(p.variants?.length || 0) > 0 && <p className="mt-1 flex flex-wrap gap-1">{[...p.variants!].sort((a, b) => a.sort_order - b.sort_order).map(v => <span key={v.id} className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold', v.stock_quantity <= 0 ? 'bg-red-50 text-red-600' : 'bg-mint-50 text-mint-700')}>{v.name} {v.stock_quantity}</span>)}</p>}</div>
          <div className="flex items-center gap-2 shrink-0">
            <span className={cn('rounded-full px-2.5 py-1 text-xs font-extrabold', stockBadge(p.stock_quantity, p.low_stock_threshold))}>{p.stock_quantity}</span>
            <Button variant="ghost" size="sm" onClick={() => onAdjust(p)}>Adjust</Button>
          </div>
        </div>
      ))}
      {products.length === 0 && <p className="text-sm text-ink-400 py-4 text-center">All good!</p>}
    </div>
  </div>
);

// ------------------------------------------------------------------
const AdjustModal: React.FC<{ product: Product | null; onClose: () => void; onSaved: () => void }> = ({ product, onClose, onSaved }) => {
  const { success, error } = useToast();
  const { authUserId } = useAuth();
  const [qty, setQty] = useState('');
  const [reason, setReason] = useState<'adjustment' | 'correction' | 'damage'>('adjustment');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const variants = [...(product?.variants || [])].sort((a, b) => a.sort_order - b.sort_order);
  const [variantId, setVariantId] = useState('');
  const variant = variants.find(v => v.id === variantId) || null;
  const current = variant ? variant.stock_quantity : (product?.stock_quantity ?? 0);

  useEffect(() => { if (product) { setQty(''); setNotes(''); setVariantId(product.variants?.[0]?.id || ''); } }, [product]);

  const save = async () => {
    const delta = Number(qty);
    if (!product || !delta) { error('Enter a quantity (+ to add, − to remove)'); return; }
    if (variants.length && !variant) { error('Choose which colour to adjust.'); return; }
    const newStock = current + delta;
    if (newStock < 0) { error('Stock cannot go below zero'); return; }
    setSaving(true);
    const { error: e } = variant
      ? await supabase.from('product_variants').update({ stock_quantity: newStock }).eq('id', variant.id)
      : await supabase.from('products').update({ stock_quantity: newStock }).eq('id', product.id);
    if (e) { error(e.message); setSaving(false); return; }
    await supabase.from('inventory_transactions').insert({
      product_id: product.id, quantity_change: delta, reason, notes: (notes || `Manual ${reason}`) + (variant ? ` (${variant.name})` : ''), created_by: authUserId,
    });
    setSaving(false); success(`Stock updated to ${newStock}`); onSaved();
  };

  return (
    <Modal open={!!product} onClose={onClose} title={`Adjust Stock — ${product?.name}`}>
      <div className="space-y-4">
        {variants.length > 0 && (
          <Field label="Colour"><Select value={variantId} onChange={e => setVariantId(e.target.value)}>{variants.map(v => <option key={v.id} value={v.id}>{v.name} ({v.stock_quantity} in stock)</option>)}</Select></Field>
        )}
        <p className="text-sm text-ink-500">Current stock{variant ? ` (${variant.name})` : ''}: <strong className="text-ink-900">{current}</strong></p>
        <Field label="Quantity Change (+ add / − remove)"><Input type="number" value={qty} onChange={e => setQty(e.target.value)} placeholder="e.g. 10 or -3" /></Field>
        <Field label="Reason">
          <Select value={reason} onChange={e => setReason(e.target.value as any)}>
            <option value="adjustment">Stock Adjustment</option>
            <option value="correction">Correction</option>
            <option value="damage">Damage / Loss</option>
          </Select>
        </Field>
        <Field label="Notes"><Input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Optional" /></Field>
        <div className="flex justify-end gap-3"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} loading={saving}>Update Stock</Button></div>
      </div>
    </Modal>
  );
};

// ------------------------------------------------------------------
const PurchaseModal: React.FC<{ open: boolean; onClose: () => void; products: Product[]; suppliers: Supplier[]; existingRefs: string[]; userId: string | null; onSaved: () => void }> = ({ open, onClose, products, suppliers, existingRefs, userId, onSaved }) => {
  const { success, error } = useToast();
  const ask = useConfirm();
  const [reference, setReference] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [paidNow, setPaidNow] = useState('');
  const [paidBy, setPaidBy] = useState('');
  const [payFrom, setPayFrom] = useState('fund');
  const [payMethod, setPayMethod] = useState('bank');
  const [importCost, setImportCost] = useState('');
  const [importPaidBy, setImportPaidBy] = useState('');
  const [rows, setRows] = useState<{ product_id: string; variant_id?: string; item_name?: string; item_colour?: string; quantity: number; unit_cost: number }[]>([{ product_id: '', quantity: 1, unit_cost: 0 }]);
  const [saving, setSaving] = useState(false);

  const total = rows.reduce((s, r) => s + r.quantity * r.unit_cost, 0);

  const extra = Math.max(0, Number(importCost) || 0);

  const save = async () => {
    if (rows.some(r => r.product_id === NOT_LISTED && !(r.item_name || '').trim())) { error('Type the name of each item that is not listed yet.'); return; }
    const valid = rows.filter(r => r.product_id && r.quantity > 0);
    if (!valid.length) { error('Add at least one item'); return; }
    if (!reference.trim()) { error('Enter the supplier invoice / order number — it links this shipment to its payments and products.'); return; }
    if (existingRefs.includes(reference.trim().toLowerCase()) && !(await ask({ message: `A purchase with invoice no. "${reference.trim()}" already exists. Record this one anyway?`, danger: false, confirmLabel: 'Record anyway' }))) return;
    const paid = Math.min(Math.max(0, Number(paidNow) || 0), total);
    if (paid > 0 && !paidBy) { error('Choose which partner paid the supplier.'); return; }
    if (extra > 0 && !importPaidBy) { error('Choose which partner paid the freight / customs.'); return; }
    setSaving(true);
    const { data: purchase, error: e } = await supabase.from('purchases').insert({
      supplier_id: supplierId || null, reference: reference.trim(), purchase_date: date,
      total_cost: total, notes: notes || null, created_by: userId,
      ...(extra > 0 ? { extra_costs: extra } : {}),
    }).select('id').single();
    if (e) { error(e.message); setSaving(false); return; }
    await supabase.from('purchase_items').insert(valid.map(r => r.product_id === NOT_LISTED
      ? { purchase_id: purchase.id, product_id: null, item_name: (r.item_name || '').trim(), item_colour: (r.item_colour || '').trim() || null, quantity: r.quantity, unit_cost: r.unit_cost }
      : { purchase_id: purchase.id, product_id: r.product_id, quantity: r.quantity, unit_cost: r.unit_cost, ...(r.variant_id ? { variant_id: r.variant_id } : {}) }));

    // Supplier payment (who paid is kept, so the Partners tab credits them)
    if (paid > 0) {
      const { error: pe } = await supabase.from('purchase_payments').insert({ purchase_id: purchase.id, pay_date: date, amount: paid, paid_by: paidBy, paid_from: payFrom, method: payMethod, reference: reference.trim(), created_by: userId });
      if (pe) error('Purchase saved, but the payment was not recorded: ' + pe.message);
    }
    // Freight / customs: money out (credited to the partner) AND added into each product's landed cost.
    if (extra > 0) {
      const { error: xe } = await supabase.from('expenses').insert({
        expense_date: date, category: IMPORT_CATEGORY, description: `Freight/customs for ${reference || 'purchase'}`, amount: extra,
        paid_by: importPaidBy, paid_from: importPaidBy === FUND_PAYER ? 'fund' : payFrom, payment_method: payMethod, reference: reference || null, created_by: userId,
      });
      if (xe) error('Purchase saved, but the freight expense was not recorded: ' + xe.message);
    }

    // Stock + landed cost. Landed cost = supplier cost + a fair share of freight/customs (by value),
    // averaged with the stock already on the shelf.
    const lineValue = (r: { quantity: number; unit_cost: number }) => r.quantity * r.unit_cost;
    const goods = valid.reduce((sum, r) => sum + lineValue(r), 0);
    const units = valid.reduce((sum, r) => sum + r.quantity, 0);
    const live = new Map<string, { stock: number; landed: number; supplier: number }>();
    for (const r of valid) {
      const prod = products.find(p => p.id === r.product_id);
      if (!prod) continue;   // an item that is not listed yet adds no stock; it is attached when you list it
      const cur = live.get(r.product_id) || { stock: prod.stock_quantity, landed: Number(prod.landed_cost || prod.supplier_cost || 0), supplier: Number(prod.supplier_cost || 0) };
      const share = extra > 0 ? (goods > 0 ? extra * (lineValue(r) / goods) : extra * (r.quantity / units)) : 0;
      const unitLanded = r.unit_cost + share / r.quantity;
      const newStock = cur.stock + r.quantity;
      const newLanded = cur.stock > 0 && cur.landed > 0 ? (cur.stock * cur.landed + r.quantity * unitLanded) / newStock : unitLanded || cur.landed;
      live.set(r.product_id, { stock: newStock, landed: Math.round(newLanded * 100) / 100, supplier: cur.supplier || r.unit_cost });
      const vname = r.variant_id ? prod.variants?.find(v => v.id === r.variant_id)?.name : null;
      if (r.variant_id) {
        const { data: fresh } = await supabase.from('product_variants').select('stock_quantity').eq('id', r.variant_id).single();
        await supabase.from('product_variants').update({ stock_quantity: (fresh?.stock_quantity ?? 0) + r.quantity }).eq('id', r.variant_id);
      } else if (!(prod.variants?.length)) {
        await supabase.from('products').update({ stock_quantity: newStock }).eq('id', r.product_id);
      }   // a product with colours but no colour picked: its stock is the sum of its colours, so nothing is added
      await supabase.from('product_costs').upsert({
        product_id: r.product_id,
        supplier_id: supplierId || prod.supplier_id || null,
        supplier_cost: live.get(r.product_id)!.supplier,
        landed_cost: live.get(r.product_id)!.landed,
      });
      await supabase.from('inventory_transactions').insert({ product_id: r.product_id, quantity_change: r.quantity, reason: 'purchase', reference_type: 'purchase', reference_id: purchase.id, notes: `Purchase ${reference || ''}${vname ? ' (' + vname + ')' : ''}`.trim(), created_by: userId });
    }
    setSaving(false); success('Purchase recorded & stock updated'); onSaved();
  };

  return (
    <Modal open={open} onClose={onClose} title="Record Purchase" wide>
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <Field label="Invoice / order no. *" hint="From the supplier invoice or Alibaba order"><Input value={reference} onChange={e => setReference(e.target.value)} placeholder="e.g. 29909937501030126" /></Field>
          <Field label="Supplier">
            <Select value={supplierId} onChange={e => setSupplierId(e.target.value)}><option value="">—</option>{suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</Select>
          </Field>
          <Field label="Date"><Input type="date" value={date} onChange={e => setDate(e.target.value)} /></Field>
        </div>
        <div className="space-y-2 sm:overflow-x-auto"><div className="sm:min-w-[440px] space-y-3 sm:space-y-2">
          <div className="hidden sm:grid grid-cols-[1fr_9rem_90px_110px_36px] gap-2 text-xs font-extrabold uppercase text-ink-400 px-1">
            <span>Product</span><span>Colour (optional)</span><span>Qty</span><span>Unit Cost</span><span />
          </div>
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-2 sm:grid-cols-[1fr_9rem_90px_110px_36px] gap-2 rounded-2xl bg-ink-50/60 p-2 sm:bg-transparent sm:p-0">
              <div className="col-span-2 sm:col-span-1 space-y-1.5">
                <Select aria-label="Product" value={r.product_id} onChange={e => setRows(rows.map((x, j) => j === i ? { ...x, product_id: e.target.value, variant_id: '' } : x))}>
                  <option value="">Select…</option>
                  <option value={NOT_LISTED}>➕ Not listed yet (type its name)</option>
                  {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
                {r.product_id === NOT_LISTED && <Input aria-label="Item name" placeholder="What did you buy? e.g. Sunglasses (Linhai)" value={r.item_name || ''} onChange={e => setRows(rows.map((x, j) => j === i ? { ...x, item_name: e.target.value } : x))} />}
              </div>
              {r.product_id === NOT_LISTED ? (
                <Input className="col-span-2 sm:col-span-1" aria-label="Colour (optional)" placeholder="Colour (optional)" value={r.item_colour || ''} onChange={e => setRows(rows.map((x, j) => j === i ? { ...x, item_colour: e.target.value } : x))} />
              ) : (() => { const vs = products.find(p => p.id === r.product_id)?.variants || []; return (
                <div className="col-span-2 sm:col-span-1">
                  <Select aria-label="Colour (optional)" disabled={!vs.length} value={r.variant_id || ''} onChange={e => setRows(rows.map((x, j) => j === i ? { ...x, variant_id: e.target.value } : x))}>
                    <option value="">{vs.length ? 'No colour' : r.product_id ? 'No colours set up' : 'Colour (optional)'}</option>
                    {vs.map(v => <option key={v.id} value={v.id}>{v.name}</option>)}
                  </Select>
                  {vs.length > 0 && !r.variant_id && <p className="mt-1 text-[11px] font-bold text-amber-700">No colour picked: no stock will be added.</p>}
                </div>
              ); })()}
              <Input type="number" min={1} placeholder="Qty" aria-label="Quantity" value={r.quantity} onChange={e => setRows(rows.map((x, j) => j === i ? { ...x, quantity: Number(e.target.value) } : x))} />
              <Input type="number" step="0.01" placeholder="Unit cost" aria-label="Unit cost" value={r.unit_cost} onChange={e => setRows(rows.map((x, j) => j === i ? { ...x, unit_cost: Number(e.target.value) } : x))} />
              <button onClick={() => setRows(rows.filter((_, j) => j !== i))} aria-label="Remove row" className="col-span-2 sm:col-span-1 justify-self-end p-2 text-red-400 hover:text-red-600"><TrashIcon /></button>
            </div>
          ))}
          <Button variant="secondary" size="sm" onClick={() => setRows([...rows, { product_id: '', quantity: 1, unit_cost: 0 }])}><Plus size={14} /> Add Row</Button>
        </div></div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-3xl bg-cream-100 p-4">
          <Field label="Paid to supplier now" hint="Leave empty if unpaid"><Input type="number" min="0" step="0.01" value={paidNow} onChange={e => setPaidNow(e.target.value)} placeholder="0.00" /></Field>
          <Field label="Done by (who paid)"><Select value={paidBy} onChange={e => setPaidBy(e.target.value)}><option value="">Select…</option>{PARTNERS.map(p => <option key={p}>{p}</option>)}</Select></Field>
          <PaidFromSelect value={payFrom} onChange={setPayFrom} label="Paid from (supplier + freight)" />
          <Field label="Method"><Select value={payMethod} onChange={e => setPayMethod(e.target.value)}><option value="bank">Bank transfer</option><option value="cash">Cash</option><option value="card">Card</option><option value="other">Other</option></Select></Field>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-3xl bg-cream-100 p-4">
          <Field label="Freight + customs for this shipment" hint="Spread into each product's cost price"><Input type="number" min="0" step="0.01" value={importCost} onChange={e => setImportCost(e.target.value)} placeholder="0.00" /></Field>
          <Field label="Freight done by"><Select value={importPaidBy} onChange={e => setImportPaidBy(e.target.value)}><option value="">Select…</option>{PARTNERS.map(p => <option key={p}>{p}</option>)}<option value={FUND_PAYER}>Business fund</option></Select></Field>
          <p className="text-xs font-semibold text-ink-500 self-end pb-2">Choose <b>Business fund</b> to pay it out of the fund. Saved as an "{IMPORT_CATEGORY}" expense for the partner, and added to landed cost — so it is not counted twice in profit.</p>
        </div>
        <Field label="Notes"><Textarea value={notes} onChange={e => setNotes(e.target.value)} className="min-h-[60px]" /></Field>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-extrabold text-ink-900">Goods: {formatCurrency(total, 'LKR')}{extra > 0 && <span className="ml-2 text-xs font-bold text-ink-500">+ {formatCurrency(extra, 'LKR')} freight = {formatCurrency(total + extra, 'LKR')} landed</span>}</p>
          <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={save} loading={saving}>Save Purchase</Button></div>
        </div>
      </div>
    </Modal>
  );
};

const TrashIcon = () => <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>;

export default AdminInventory;
