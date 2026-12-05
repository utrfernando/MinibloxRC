import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Save } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAdminSub } from '../../lib/adminRoute';
import { useSettings } from '../../contexts/SettingsContext';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { AdminHeader } from '../../components/admin/ui';
import { OrderAlertsCard } from '../../components/admin/OrderAlertsCard';
import { Button } from '../../components/ui/Button';
import { Input, Textarea, Field } from '../../components/ui/Input';
import { cn } from '../../lib/utils';

const TABS = [
  { key: 'checkout', label: 'Checkout, chat & theme' },
  { key: 'details', label: 'Store details' },
  { key: 'bank', label: 'Payments & bank' },
  { key: 'alerts', label: 'Order alerts' },
] as const;
type TabKey = typeof TABS[number]['key'];

/** Store settings, one topic per tab: /admin/settings, /details, /bank, /alerts */
const AdminSettings: React.FC = () => {
  const { settings, refresh } = useSettings();
  const { authUserId } = useAuth();
  const { success, error } = useToast();
  const navigate = useNavigate();
  const sub = useAdminSub();
  const tab: TabKey = TABS.some(t => t.key === sub) ? (sub as TabKey) : 'checkout';
  const [store, setStore] = useState<any>({});
  const [bank, setBank] = useState<any>({});
  const [saving, setSaving] = useState<'store' | 'bank' | null>(null);

  useEffect(() => {
    setStore(settings.store || {});
    setBank(settings.bank || {});
  }, [settings]);

  const save = async (key: 'store' | 'bank', value: any) => {
    setSaving(key);
    const { error: e } = await supabase.from('website_settings').upsert({
      setting_key: key, setting_value: value, updated_by: authUserId,
    }, { onConflict: 'setting_key' });
    setSaving(null);
    if (e) error(e.message); else { success('Settings saved'); refresh(); }
  };

  const saveStore = (
    <div className="mt-5"><Button onClick={() => save('store', store)} loading={saving === 'store'}><Save size={16} /> Save settings</Button></div>
  );

  return (
    <div className="space-y-6">
      <AdminHeader title="Store Settings" subtitle="Checkout, contact info, payments and alerts" />
      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist">
        {TABS.map(t => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => navigate(t.key === 'checkout' ? '/admin/settings' : `/admin/settings/${t.key}`)}
            className={cn('whitespace-nowrap rounded-full px-4 py-2 text-sm font-extrabold border transition', tab === t.key ? 'bg-mint-500 border-mint-500 text-white shadow-soft' : 'bg-white border-ink-200 text-ink-600 hover:border-mint-400')}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'checkout' && (
        <section className="rounded-4xl border border-ink-100 bg-white p-6 shadow-soft space-y-5">
          <div className={`rounded-3xl border-2 p-4 ${store.checkout_enabled === false ? 'border-red-200 bg-red-50' : 'border-mint-200 bg-mint-50'}`}>
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <span>
                <span className="block font-extrabold text-ink-900">{store.checkout_enabled === false ? 'Checkout is STOPPED' : 'Checkout is open'}</span>
                <span className="block text-xs font-semibold text-ink-500">Turn off to stop customers placing new orders. Browsing still works. Remember to press Save.</span>
              </span>
              <input type="checkbox" className="h-6 w-6 accent-teal-500" checked={store.checkout_enabled !== false} onChange={e => setStore({ ...store, checkout_enabled: e.target.checked })} />
            </label>
            {store.checkout_enabled === false && (
              <div className="mt-3"><Field label="Message shown to customers"><Input value={store.checkout_message || ''} onChange={e => setStore({ ...store, checkout_message: e.target.value })} placeholder="We're restocking – orders reopen soon." /></Field></div>
            )}
          </div>
          <div className="rounded-3xl border-2 border-ink-100 p-4">
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <span>
                <span className="block font-extrabold text-ink-900">Support chat helper</span>
                <span className="block text-xs font-semibold text-ink-500">The chat bubble on the shop that answers delivery, payment and order questions. Messages it collects arrive in Admin &gt; Messages.</span>
              </span>
              <input type="checkbox" className="h-6 w-6 accent-teal-500" checked={store.support_bot_enabled !== false} onChange={e => setStore({ ...store, support_bot_enabled: e.target.checked })} />
            </label>
          </div>
          <div className={`rounded-3xl border-2 p-4 ${store.christmas_theme ? 'border-red-200 bg-red-50' : 'border-ink-100'}`}>
            <label className="flex items-center justify-between gap-4 cursor-pointer">
              <span>
                <span className="block font-extrabold text-ink-900">🎄 Christmas theme</span>
                <span className="block text-xs font-semibold text-ink-500">Snow, fairy lights, a Santa hat on the logo and Christmas colours on the shop. Turn off to go back to the normal look. Remember to press Save. Visitors may take up to 5 minutes to see the change.</span>
              </span>
              <input type="checkbox" className="h-6 w-6 shrink-0 accent-teal-500" checked={store.christmas_theme === true} onChange={e => setStore({ ...store, christmas_theme: e.target.checked })} />
            </label>
          </div>
          {saveStore}
        </section>
      )}

      {tab === 'details' && (
        <section className="rounded-4xl border border-ink-100 bg-white p-6 shadow-soft">
          <h2 className="font-display text-lg font-extrabold text-ink-900 mb-1">Store details</h2>
          <p className="text-sm text-ink-500 mb-4">Shown on the shop, invoices and the chat helper.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Store Name"><Input value={store.store_name || ''} onChange={e => setStore({ ...store, store_name: e.target.value })} /></Field>
            <Field label="Tagline"><Input value={store.tagline || ''} onChange={e => setStore({ ...store, tagline: e.target.value })} /></Field>
            <Field label="Currency Code"><Input value={store.currency || 'LKR'} onChange={e => setStore({ ...store, currency: e.target.value })} className="!w-32" /></Field>
            <Field label="Currency Symbol"><Input value={store.currency_symbol || 'Rs.'} onChange={e => setStore({ ...store, currency_symbol: e.target.value })} className="!w-32" /></Field>
            <Field label="Contact Email"><Input value={store.contact_email || ''} onChange={e => setStore({ ...store, contact_email: e.target.value })} /></Field>
            <Field label="Contact Phone"><Input value={store.contact_phone || ''} onChange={e => setStore({ ...store, contact_phone: e.target.value })} /></Field>
            <Field label="WhatsApp"><Input value={store.whatsapp || ''} onChange={e => setStore({ ...store, whatsapp: e.target.value })} placeholder="+94 7X XXX XXXX" /></Field>
            <Field label="Address"><Input value={store.address || ''} onChange={e => setStore({ ...store, address: e.target.value })} /></Field>
            <Field label="Delivery Fee (LKR)"><Input type="number" value={store.delivery_fee ?? 250} onChange={e => setStore({ ...store, delivery_fee: Number(e.target.value) })} /></Field>
            <Field label="Free Delivery Above (LKR)"><Input type="number" value={store.free_delivery_threshold ?? 1500} onChange={e => setStore({ ...store, free_delivery_threshold: Number(e.target.value) })} /></Field>
            <Field label="Instagram URL" className="sm:col-span-2"><Input value={store.social?.instagram || ''} onChange={e => setStore({ ...store, social: { ...store.social, instagram: e.target.value } })} placeholder="https://instagram.com/…" /></Field>
            <Field label="TikTok URL" className="sm:col-span-2"><Input value={store.social?.tiktok || ''} onChange={e => setStore({ ...store, social: { ...store.social, tiktok: e.target.value } })} placeholder="https://tiktok.com/@…" /></Field>
            <Field label="Facebook URL" className="sm:col-span-2"><Input value={store.social?.facebook || ''} onChange={e => setStore({ ...store, social: { ...store.social, facebook: e.target.value } })} /></Field>
          </div>
          {saveStore}
        </section>
      )}

      {tab === 'bank' && (
        <section className="rounded-4xl border border-ink-100 bg-white p-6 shadow-soft">
          <h2 className="font-display text-lg font-extrabold text-ink-900 mb-1">Bank transfer details</h2>
          <p className="text-sm text-ink-500 mb-4">Shown to customers who choose bank transfer at checkout.</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Bank Name"><Input value={bank.bank_name || ''} onChange={e => setBank({ ...bank, bank_name: e.target.value })} /></Field>
            <Field label="Account Name"><Input value={bank.account_name || ''} onChange={e => setBank({ ...bank, account_name: e.target.value })} /></Field>
            <Field label="Account Number"><Input value={bank.account_number || ''} onChange={e => setBank({ ...bank, account_number: e.target.value })} /></Field>
            <Field label="Branch"><Input value={bank.branch || ''} onChange={e => setBank({ ...bank, branch: e.target.value })} /></Field>
            <Field label="Instructions" className="sm:col-span-2"><Textarea value={bank.instructions || ''} onChange={e => setBank({ ...bank, instructions: e.target.value })} className="min-h-[70px]" placeholder="e.g. Use your order number as the transfer reference…" /></Field>
          </div>
          <div className="mt-5"><Button onClick={() => save('bank', bank)} loading={saving === 'bank'}><Save size={16} /> Save bank details</Button></div>
        </section>
      )}

      {tab === 'alerts' && <OrderAlertsCard />}
    </div>
  );
};

export default AdminSettings;
