import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom';
import { AttentionBell } from '../admin/AttentionBell';
import { QuickAdd } from '../admin/QuickAdd';
import {
  LayoutDashboard, Package, FolderTree, Boxes, ShoppingCart, Users,
  TicketPercent, Image as ImageIcon, Globe, Settings, MessageSquare,
  Blocks, ArrowLeft, Menu, Wallet, ShieldCheck, Truck, Star,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { useSettings } from '../../contexts/SettingsContext';

// Browser-tab titles, so several admin tabs can be told apart ("Orders · MinibloxRC Admin")
const SECTION_TITLES: Record<string, string> = {
  '': 'Overview', products: 'Products', categories: 'Categories', inventory: 'Inventory & Purchases', suppliers: 'Suppliers',
  orders: 'Orders', discounts: 'Discount Codes', promotions: 'Promotions', finance: 'Finance', users: 'Users & Access',
  customers: 'Customers', messages: 'Messages', reviews: 'Reviews', website: 'Website', settings: 'Store Settings',
};
const SUB_TITLES: Record<string, Record<string, string>> = {
  finance: { expenses: 'Expenses', partners: 'Partners & fund', suppliers: 'Supplier payments', shipments: 'Shipments', profit: 'Profit reports', records: 'Records & backup' },
  inventory: { history: 'Movement history', purchases: 'Purchases' },
  settings: { details: 'Store details', bank: 'Payments & bank', alerts: 'Order alerts' },
};
export const adminTitle = (pathname: string) => {
  const [section = '', sub = ''] = pathname.split('/').filter(Boolean).slice(1);
  const base = SECTION_TITLES[section] ?? 'Admin';
  const detail = SUB_TITLES[section]?.[sub] ?? (sub === 'new' ? 'Add new' : sub ? 'Details' : '');
  return detail ? `${detail} · ${base}` : base;
};

const NAV_GROUPS = [
  { title: 'Dashboard', items: [
    { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
  ] },
  { title: 'Products', items: [
    { to: '/admin/products', label: 'Products', icon: Package },
    { to: '/admin/categories', label: 'Categories', icon: FolderTree },
    { to: '/admin/inventory', label: 'Inventory & Purchases', icon: Boxes },
    { to: '/admin/suppliers', label: 'Suppliers', icon: Truck },
  ] },
  { title: 'Sales', items: [
    { to: '/admin/orders', label: 'Orders', icon: ShoppingCart },
    { to: '/admin/discounts', label: 'Discount Codes', icon: TicketPercent },
    { to: '/admin/promotions', label: 'Promotions', icon: ImageIcon },
  ] },
  { title: 'Finance', items: [
    { to: '/admin/finance', label: 'Finance', icon: Wallet },
  ] },
  { title: 'People', items: [
    { to: '/admin/users', label: 'Users & Access', icon: ShieldCheck },
    { to: '/admin/customers', label: 'Customers', icon: Users },
    { to: '/admin/messages', label: 'Messages', icon: MessageSquare },
    { to: '/admin/reviews', label: 'Reviews', icon: Star },
  ] },
  { title: 'Store', items: [
    { to: '/admin/website', label: 'Website', icon: Globe },
    { to: '/admin/settings', label: 'Store Settings', icon: Settings },
  ] },
];

const AdminLayout: React.FC = () => {
  const { storeName } = useSettings();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { document.title = `${adminTitle(pathname)} · ${storeName} Admin`; }, [pathname, storeName]);
  useEffect(() => { const original = document.title; return () => { document.title = original.includes(' Admin') ? `${storeName} — Small Things. Big Smiles.` : original; }; }, [storeName]);

  const sidebar = (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-2 px-5 h-16 border-b border-white/10">
        <Blocks className="w-7 h-7 text-mint-400" />
        <div>
          <p className="font-display font-extrabold text-cream-50 leading-none">{storeName}</p>
          <p className="text-[10px] font-bold text-mint-400 uppercase tracking-wider">Admin Panel</p>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        {NAV_GROUPS.map(g => (
          <div key={g.title} className="pb-2">
            <p className="px-4 pt-2 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-ink-500">{g.title}</p>
            {g.items.map(item => (
              <NavLink
                key={item.to}
                to={item.to}
                end={(item as any).end}
                onClick={() => setOpen(false)}
                className={({ isActive }) => cn(
                  'flex items-center gap-3 px-4 py-2.5 rounded-2xl text-sm font-bold transition',
                  isActive ? 'bg-mint-500 text-white shadow-soft' : 'text-ink-300 hover:bg-white/5 hover:text-white'
                )}
              >
                <item.icon size={18} />
                {item.label}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="p-3 border-t border-white/10">
        <Link to="/" className="flex items-center gap-3 px-4 py-2.5 rounded-2xl text-sm font-bold text-ink-300 hover:bg-white/5 hover:text-white transition">
          <ArrowLeft size={18} /> Back to Store
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-ink-50 flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-ink-900 fixed inset-y-0 left-0 z-40">{sidebar}</aside>

      {/* Mobile sidebar */}
      {open && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-ink-950/60" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-ink-900 animate-slide-up">{sidebar}</aside>
        </div>
      )}

      <div className="flex-1 lg:ml-64 min-w-0">
        <div className="lg:hidden sticky top-0 z-30 bg-ink-900 text-white flex items-center gap-3 px-4 h-14">
          <button onClick={() => setOpen(true)} className="p-2"><Menu size={22} /></button>
          <span className="font-display font-bold">{storeName} Admin</span>
          <span className="ml-auto flex items-center gap-2"><QuickAdd compact /><AttentionBell tone="dark" refreshKey={pathname} /></span>
        </div>
        <div className="hidden lg:flex justify-end items-center gap-2 px-8 pt-4 max-w-[1400px] mx-auto"><QuickAdd /><AttentionBell refreshKey={pathname} /></div>
        <main className="admin-touch p-4 sm:p-6 lg:p-8 max-w-[1400px] mx-auto">
          <React.Suspense fallback={<div className="py-20 text-center font-bold text-ink-400">Loading…</div>}><Outlet /></React.Suspense>
        </main>
      </div>
    </div>
  );
};

export default AdminLayout;
