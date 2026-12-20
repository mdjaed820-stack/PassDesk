import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CreditCard,
  KeyRound,
  LayoutGrid,
  LogOut,
  Menu,
  PackageCheck,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  ShieldAlert,
  Tag,
  X,
} from 'lucide-react';
import { apiFetch } from '../api';
import { AdminAuthGate } from '../components/admin/AdminAuthGate';
import { AdminCatalogTab } from '../components/admin/AdminCatalogTab';
import { AdminOrdersTab } from '../components/admin/AdminOrdersTab';
import { AdminStockTab } from '../components/admin/AdminStockTab';
import { AdminUpdateBanner } from '../components/admin/AdminUpdateBanner';
import { AdminWarrantiesTab } from '../components/admin/AdminWarrantiesTab';
import { AdminWhiteLabelSettings } from '../components/admin/AdminWhiteLabelSettings';
import { AnimatedCounter, CopyButton, LiveStatusDot } from '../components/MotionPrimitives';
import { useStore } from '../context/StoreContext';
import type {
  AdminOverview,
  CouponItem,
  OrderItem,
  PlanItem,
  ProductItem,
  StockAlertItem,
  StockItem,
  StoreSettings,
  TransactionItem,
  WarrantyClaimItem,
} from '../types';
import { formatBdt, formatDateShort, paymentMethodLabel } from '../utils/format';

type AdminTab = 'orders' | 'warranties' | 'stock' | 'catalog' | 'settings';

export function AdminPage() {
  const { settings, adminToken, setAdminSession, refreshCatalog, showNotice } = useStore();
  const [tab, setTab] = useState<AdminTab>('orders');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [stock, setStock] = useState<StockItem[]>([]);
  const [planSummary, setPlanSummary] = useState<
    Array<PlanItem & { productName: string; soldCount: number }>
  >([]);
  const [catalog, setCatalog] = useState<ProductItem[]>([]);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [warranties, setWarranties] = useState<WarrantyClaimItem[]>([]);
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [stockAlerts, setStockAlerts] = useState<StockAlertItem[]>([]);
  const [settingsForm, setSettingsForm] = useState<StoreSettings | null>(null);
  const [loading, setLoading] = useState(false);

  // New coupon form
  const [newCode, setNewCode] = useState('');
  const [newDiscountType, setNewDiscountType] = useState<'percent' | 'flat'>('percent');
  const [newDiscountValue, setNewDiscountValue] = useState('10');
  const [newMinOrder, setNewMinOrder] = useState('200');
  const [newExpires, setNewExpires] = useState('');
  const [couponError, setCouponError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    if (!adminToken) return;
    setLoading(true);
    try {
      const [ov, ord, stk, cat, txn, war, cpn, alt, setRes] = await Promise.all([
        apiFetch<AdminOverview>('/api/admin/overview', { token: adminToken }),
        apiFetch<{ orders: OrderItem[] }>('/api/admin/orders', { token: adminToken }),
        apiFetch<{
          stock: StockItem[];
          planSummary: Array<PlanItem & { productName: string; soldCount: number }>;
        }>('/api/admin/stock', { token: adminToken }),
        apiFetch<{ products: ProductItem[] }>('/api/admin/catalog', { token: adminToken }),
        apiFetch<{ transactions: TransactionItem[] }>('/api/admin/transactions', {
          token: adminToken,
        }),
        apiFetch<{ warranties: WarrantyClaimItem[] }>('/api/admin/warranties', {
          token: adminToken,
        }),
        apiFetch<{ coupons: CouponItem[] }>('/api/admin/coupons', { token: adminToken }),
        apiFetch<{ stockAlerts: StockAlertItem[] }>('/api/admin/stock-alerts', {
          token: adminToken,
        }),
        apiFetch<{ settings: StoreSettings }>('/api/admin/settings', { token: adminToken }),
      ]);
      setOverview(ov);
      setOrders(ord.orders || []);
      setStock(stk.stock || []);
      setPlanSummary(stk.planSummary || []);
      setCatalog(cat.products || []);
      setTransactions(txn.transactions || []);
      setWarranties(war.warranties || []);
      setCoupons(cpn.coupons || []);
      setStockAlerts(alt.stockAlerts || []);
      setSettingsForm(setRes.settings);
    } catch {
      setAdminSession(null, null);
    } finally {
      setLoading(false);
    }
  }, [adminToken, setAdminSession]);

  useEffect(() => {
    if (adminToken) {
      void loadAll();
    }
  }, [adminToken, loadAll]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !settingsForm) return;
    await apiFetch('/api/admin/settings', {
      method: 'PATCH',
      token: adminToken,
      body: JSON.stringify(settingsForm),
    });
    showNotice('Payment settings saved', 'success');
    await refreshCatalog();
  };

  const handleApproveTopup = async (id: string) => {
    if (!adminToken) return;
    await apiFetch(`/api/admin/transactions/${id}/approve`, {
      method: 'POST',
      token: adminToken,
    });
    showNotice('Wallet top-up credited', 'success');
    await loadAll();
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setCouponError(null);
    try {
      await apiFetch('/api/admin/coupons', {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          code: newCode.trim().toUpperCase(),
          discountType: newDiscountType,
          discountValue: Number(newDiscountValue),
          minOrderBdt: Number(newMinOrder || 0),
          expiresAt: newExpires ? new Date(newExpires).toISOString() : null,
        }),
      });
      setNewCode('');
      setNewExpires('');
      showNotice('Promo coupon created', 'success');
      await loadAll();
    } catch (err) {
      setCouponError(err instanceof Error ? err.message : 'Unable to create coupon.');
    }
  };

  const handleToggleCoupon = async (coupon: CouponItem) => {
    if (!adminToken) return;
    await apiFetch(`/api/admin/coupons/${coupon.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: JSON.stringify({ active: !coupon.active }),
    });
    showNotice(`${coupon.code} ${coupon.active ? 'paused' : 'activated'}`, 'success');
    await loadAll();
  };

  const handleMarkAlertNotified = async (id: string) => {
    if (!adminToken) return;
    await apiFetch(`/api/admin/stock-alerts/${id}/notify`, {
      method: 'PATCH',
      token: adminToken,
    });
    showNotice('Marked buyer notified', 'success');
    await loadAll();
  };

  if (!adminToken) {
    return <AdminAuthGate onAuthenticated={() => void loadAll()} />;
  }

  const navItems: Array<{
    id: AdminTab;
    label: string;
    badge?: number;
    alert?: boolean;
    Icon: typeof PackageCheck;
  }> = [
    {
      id: 'orders',
      label: 'Orders & Invites',
      badge: (overview?.pendingPaymentsCount || 0) + (overview?.pendingInvitesCount || 0),
      Icon: PackageCheck,
    },
    {
      id: 'warranties',
      label: 'Warranty Claims',
      badge: overview?.openWarrantiesCount || 0,
      alert: (overview?.openWarrantiesCount || 0) > 0,
      Icon: ShieldAlert,
    },
    {
      id: 'stock',
      label: 'Stock Vault',
      badge: overview?.availableStockCount,
      Icon: KeyRound,
    },
    {
      id: 'catalog',
      label: 'Catalog Manager',
      badge: catalog.length,
      Icon: LayoutGrid,
    },
    {
      id: 'settings',
      label: 'Branding & Settings',
      badge: overview?.waitingStockAlertsCount || undefined,
      Icon: CreditCard,
    },
  ];

  const txnStatusTone = (status: string) => {
    if (status === 'paid' || status === 'approved' || status === 'completed') {
      return 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30';
    }
    if (status === 'pending') {
      return 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30';
    }
    if (status === 'failed' || status === 'rejected') {
      return 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30';
    }
    return 'bg-white/10 text-zinc-300 ring-1 ring-white/10';
  };

  const renderSidebarLinks = (compact: boolean) => (
    <div className="flex flex-col h-full">
      <nav aria-label="Admin workspace navigation" className="space-y-1 flex-1">
        {navItems.map(({ id, label, badge, alert, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setDrawerOpen(false);
              }}
              title={compact ? label : undefined}
              className={`w-full min-h-[42px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs font-semibold transition-all active:scale-[0.98] cursor-pointer ${
                active
                  ? 'bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/30'
                  : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100'
              } ${compact ? 'justify-center px-2' : 'justify-between'}`}
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!compact ? <span className="truncate">{label}</span> : null}
              </span>
              {!compact && typeof badge === 'number' ? (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                    active
                      ? 'bg-indigo-500 text-white'
                      : alert
                      ? 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/30'
                      : 'bg-white/[0.08] text-zinc-300'
                  }`}
                >
                  {badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      <div className="pt-3 mt-3 border-t border-white/10 space-y-1">
        <button
          type="button"
          onClick={() => {
            setDrawerOpen(false);
            setAdminSession(null, null);
            showNotice('Admin session locked');
          }}
          title={compact ? 'Lock Admin' : undefined}
          className={`w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs font-semibold text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 transition-colors cursor-pointer ${
            compact ? 'justify-center px-2' : ''
          }`}
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          {!compact ? <span className="truncate">Lock Workspace</span> : null}
        </button>
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6 pb-10">
      {/* Mobile Slide-Over Drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 md:hidden animate-fade-in">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside
            aria-label="Admin drawer navigation"
            className="fixed inset-y-0 left-0 w-72 max-w-[82vw] bg-[#0f111a] border-r border-white/10 p-4 flex flex-col shadow-2xl animate-drawer-in"
          >
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/10">
              {settings.logoUrl ? (
                <img
                  src={settings.logoUrl}
                  alt={settings.storeName}
                  className="h-6 w-auto max-w-[132px] object-contain"
                />
              ) : (
                <span className="font-display text-sm font-bold text-zinc-100">Admin Console</span>
              )}
              <button
                type="button"
                aria-label="Close admin menu"
                onClick={() => setDrawerOpen(false)}
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-zinc-400 hover:bg-white/10 hover:text-zinc-100 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {renderSidebarLinks(false)}
          </aside>
        </div>
      ) : null}

      <div className="flex flex-col md:flex-row gap-5 items-start">
        {/* Desktop Collapsible Sidebar */}
        <aside
          aria-label="Admin sidebar"
          className={`hidden md:flex flex-col shrink-0 pd-card p-3 sticky top-20 transition-all duration-150 ${
            sidebarCollapsed ? 'w-16' : 'w-64'
          }`}
        >
          <div
            className={`flex items-center pb-2.5 mb-2 border-b border-white/10 ${
              sidebarCollapsed ? 'justify-center' : 'justify-between px-1'
            }`}
          >
            {!sidebarCollapsed ? (
              settings.logoUrl ? (
                <img
                  src={settings.logoUrl}
                  alt={settings.storeName}
                  className="h-6 w-auto max-w-[132px] object-contain"
                />
              ) : (
                <span className="font-display text-xs font-bold text-zinc-100">Admin Console</span>
              )
            ) : null}
            <button
              type="button"
              aria-label={sidebarCollapsed ? 'Expand admin sidebar' : 'Collapse admin sidebar'}
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-zinc-400 hover:bg-white/10 hover:text-zinc-100 cursor-pointer"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {renderSidebarLinks(sidebarCollapsed)}
        </aside>

        {/* Main Admin Viewport */}
        <div className="flex-1 min-w-0 w-full space-y-5">
          <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                aria-label="Open admin menu"
                onClick={() => setDrawerOpen(true)}
                className="md:hidden inline-flex items-center justify-center h-10 w-10 rounded-xl border border-white/10 bg-white/[0.04] text-zinc-200 hover:bg-white/[0.08] shrink-0 cursor-pointer"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white truncate">
                    Admin Control Workspace
                  </h1>
                  <span className="hidden sm:inline-flex items-center rounded-full bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30 px-2.5 py-0.5">
                    <LiveStatusDot label="Live" />
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-zinc-400 truncate">
                  Manage orders, warranty claims, stock vault, promos, and TakaPulse payments.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void loadAll()}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl border border-white/15 bg-white/[0.04] hover:bg-white/[0.09] active:scale-[0.98] text-xs font-semibold text-zinc-200 whitespace-nowrap shrink-0 cursor-pointer transition-all"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh
            </button>
          </div>

          {/* Admin-Only Release Update Banner */}
          <AdminUpdateBanner />

          {/* Animated Stat Counter Strip */}
          {overview ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {[
                {
                  label: 'Verified revenue',
                  value: overview.totalRevenueBdt,
                  prefix: '৳',
                  tone: 'text-white',
                  onClick: () => setTab('orders'),
                },
                {
                  label: 'Pending payments',
                  value: overview.pendingPaymentsCount,
                  prefix: '',
                  tone: overview.pendingPaymentsCount > 0 ? 'text-amber-300' : 'text-white',
                  onClick: () => setTab('orders'),
                },
                {
                  label: 'Pending invites',
                  value: overview.pendingInvitesCount,
                  prefix: '',
                  tone: overview.pendingInvitesCount > 0 ? 'text-indigo-300' : 'text-white',
                  onClick: () => setTab('orders'),
                },
                {
                  label: 'Active plans',
                  value: overview.activeOrdersCount,
                  prefix: '',
                  tone: 'text-emerald-300',
                  onClick: () => setTab('orders'),
                },
                {
                  label: 'Vault stock',
                  value: overview.availableStockCount,
                  prefix: '',
                  tone: 'text-white',
                  onClick: () => setTab('stock'),
                },
                {
                  label: 'Open warranties',
                  value: overview.openWarrantiesCount,
                  prefix: '',
                  tone: overview.openWarrantiesCount > 0 ? 'text-rose-300' : 'text-white',
                  onClick: () => setTab('warranties'),
                },
              ].map((stat) => (
                <button
                  key={stat.label}
                  type="button"
                  onClick={stat.onClick}
                  className="pd-card pd-card-hover px-3.5 py-3 text-left space-y-1 cursor-pointer"
                >
                  <p className="text-[11px] font-medium text-zinc-400 truncate">{stat.label}</p>
                  <p className={`font-mono text-lg sm:text-xl font-bold tabular-nums ${stat.tone}`}>
                    <AnimatedCounter value={stat.value} prefix={stat.prefix} />
                  </p>
                </button>
              ))}
            </div>
          ) : loading && !overview ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="pd-skeleton rounded-2xl h-[74px] border border-white/5" />
              ))}
            </div>
          ) : null}

          {tab === 'orders' ? (
            <AdminOrdersTab orders={orders} warranties={warranties} onChanged={loadAll} />
          ) : null}

          {tab === 'warranties' ? (
            <AdminWarrantiesTab warranties={warranties} onChanged={loadAll} />
          ) : null}

          {tab === 'stock' ? (
            <AdminStockTab stock={stock} planSummary={planSummary} onChanged={loadAll} />
          ) : null}

          {tab === 'catalog' ? (
            <AdminCatalogTab products={catalog} onChanged={loadAll} />
          ) : null}

          {tab === 'settings' ? (
            <div className="space-y-6">
              {settingsForm ? (
                <AdminWhiteLabelSettings
                  settingsForm={settingsForm}
                  onSettingsUpdated={(next) => {
                    setSettingsForm(next);
                    void refreshCatalog();
                  }}
                />
              ) : null}

              {/* Admin-only TakaPulse Gateway Diagnostic Box */}
              <div className="pd-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <h2 className="font-display text-sm font-bold text-white">
                    Central TakaPulse Payment Gateway
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Checkout posts directly to{' '}
                    <span className="font-mono text-zinc-200">POST /api/v1/payment/create</span>{' '}
                    using server-side{' '}
                    <span className="font-mono text-indigo-300">PAYMENT_GATEWAY_URL</span> and{' '}
                    <span className="font-mono text-indigo-300">PAYMENT_GATEWAY_API_KEY</span>.
                  </p>
                </div>
                <span
                  className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap self-start sm:self-center ${
                    settingsForm?.takapulseConfigured
                      ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30'
                  }`}
                >
                  {settingsForm?.takapulseConfigured ? 'Connected' : 'Env secrets pending'}
                </span>
              </div>

              {/* Promo Coupons Manager */}
              <section className="pd-card p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Tag className="h-4 w-4 text-indigo-400" aria-hidden="true" />
                    <h2 className="font-display text-base font-bold text-white">
                      Promo Codes &amp; Coupons
                    </h2>
                  </div>
                  <span className="text-xs text-zinc-400">{coupons.length} codes</span>
                </div>

                <form
                  onSubmit={handleCreateCoupon}
                  className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end bg-white/[0.02] border border-white/10 rounded-xl p-3.5"
                >
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-zinc-400">Code</label>
                    <input
                      type="text"
                      required
                      value={newCode}
                      onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                      placeholder="EID20"
                      className="pd-input min-h-[38px] px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-zinc-400">Type</label>
                    <select
                      value={newDiscountType}
                      onChange={(e) => setNewDiscountType(e.target.value as 'percent' | 'flat')}
                      className="pd-input min-h-[38px] px-2 py-1.5 text-xs"
                    >
                      <option value="percent">% Percent</option>
                      <option value="flat">৳ Flat BDT</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-zinc-400">Value</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={newDiscountValue}
                      onChange={(e) => setNewDiscountValue(e.target.value)}
                      className="pd-input min-h-[38px] px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-zinc-400">Min (৳)</label>
                    <input
                      type="number"
                      min={0}
                      value={newMinOrder}
                      onChange={(e) => setNewMinOrder(e.target.value)}
                      className="pd-input min-h-[38px] px-2.5 py-1.5 font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[11px] font-medium text-zinc-400">Expires</label>
                    <input
                      type="date"
                      value={newExpires}
                      onChange={(e) => setNewExpires(e.target.value)}
                      className="pd-input min-h-[38px] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white text-xs font-semibold cursor-pointer whitespace-nowrap transition-all"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add Code
                  </button>
                  {couponError ? (
                    <p className="col-span-full text-xs text-rose-400 font-medium">{couponError}</p>
                  ) : null}
                </form>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {coupons.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-white/10 bg-white/[0.03] p-3 flex flex-col justify-between gap-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-bold text-indigo-300">{c.code}</span>
                        <CopyButton text={c.code} label="Promo code" compact />
                      </div>
                      <p className="text-xs text-zinc-400">
                        {c.discountType === 'percent'
                          ? `${c.discountValue}% off`
                          : `${formatBdt(c.discountValue)} off`}{' '}
                        · Min {formatBdt(c.minOrderBdt)} · Used {c.usedCount}
                      </p>
                      <div className="flex items-center justify-between text-[11px] pt-1.5 border-t border-white/10">
                        <span className="text-zinc-500">
                          {c.expiresAt ? `Exp ${formatDateShort(c.expiresAt)}` : 'No expiry'}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleToggleCoupon(c)}
                          className={`font-semibold cursor-pointer rounded-full px-2 py-0.5 ${
                            c.active
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-white/10 text-zinc-400'
                          }`}
                        >
                          {c.active ? 'Active' : 'Paused'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Restock Alerts Waitlist */}
              <section className="pd-card overflow-hidden">
                <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Bell className="h-4 w-4 text-amber-400" aria-hidden="true" />
                    <h3 className="font-display text-sm font-bold text-white">
                      Restock Alert Subscribers ({stockAlerts.length})
                    </h3>
                  </div>
                </div>
                {stockAlerts.length === 0 ? (
                  <p className="px-5 py-6 text-xs text-zinc-500 text-center">
                    No buyers waiting for restock alerts right now.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-white/[0.03] text-zinc-400 border-b border-white/10">
                        <tr>
                          <th className="px-4 py-2.5 font-semibold">Email</th>
                          <th className="px-4 py-2.5 font-semibold">Plan</th>
                          <th className="px-4 py-2.5 font-semibold">Requested</th>
                          <th className="px-4 py-2.5 font-semibold text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/[0.06]">
                        {stockAlerts.map((alt) => (
                          <tr key={alt.id} className="hover:bg-white/[0.03] transition-colors">
                            <td className="px-4 py-2.5 font-mono text-zinc-200">{alt.email}</td>
                            <td className="px-4 py-2.5 text-zinc-300">
                              {alt.productName}
                              {alt.planLabel ? ` (${alt.planLabel})` : ''}
                            </td>
                            <td className="px-4 py-2.5 text-zinc-400 tabular-nums">
                              {formatDateShort(alt.createdAt)}
                            </td>
                            <td className="px-4 py-2.5 text-right">
                              {alt.status === 'waiting' ? (
                                <button
                                  type="button"
                                  onClick={() => void handleMarkAlertNotified(alt.id)}
                                  className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold cursor-pointer transition-colors"
                                >
                                  Mark Notified
                                </button>
                              ) : (
                                <span className="inline-flex items-center rounded-full bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30 px-2.5 py-0.5 text-[11px] font-semibold">
                                  Notified
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {settingsForm ? (
                <form onSubmit={handleSaveSettings} className="pd-card p-5 space-y-4">
                  <h2 className="font-display text-base font-bold text-white">
                    Fallback Personal Send Money numbers
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label htmlFor="set-bkash" className="block text-xs font-medium text-zinc-400">
                        bKash Personal
                      </label>
                      <input
                        id="set-bkash"
                        type="text"
                        value={settingsForm.bkashNumber}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, bkashNumber: e.target.value })
                        }
                        className="pd-input min-h-[40px] px-3 py-2 font-mono text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="set-nagad" className="block text-xs font-medium text-zinc-400">
                        Nagad Personal
                      </label>
                      <input
                        id="set-nagad"
                        type="text"
                        value={settingsForm.nagadNumber}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, nagadNumber: e.target.value })
                        }
                        className="pd-input min-h-[40px] px-3 py-2 font-mono text-sm"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="set-rocket" className="block text-xs font-medium text-zinc-400">
                        Rocket Personal
                      </label>
                      <input
                        id="set-rocket"
                        type="text"
                        value={settingsForm.rocketNumber}
                        onChange={(e) =>
                          setSettingsForm({ ...settingsForm, rocketNumber: e.target.value })
                        }
                        className="pd-input min-h-[40px] px-3 py-2 font-mono text-sm"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="min-h-[42px] px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white text-xs font-semibold cursor-pointer transition-all"
                  >
                    Save payment settings
                  </button>
                </form>
              ) : null}

              <section className="pd-card overflow-hidden">
                <div className="px-5 py-3.5 border-b border-white/10">
                  <h3 className="font-display text-sm font-bold text-white">
                    Wallet top-ups &amp; transactions
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-white/[0.03] text-zinc-400 border-b border-white/10">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Date</th>
                        <th className="px-4 py-2.5 font-semibold">Buyer</th>
                        <th className="px-4 py-2.5 font-semibold">Type</th>
                        <th className="px-4 py-2.5 font-semibold">Method / Ref</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Amount</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {transactions.map((txn) => (
                        <tr key={txn.id} className="hover:bg-white/[0.03] transition-colors">
                          <td className="px-4 py-2.5 text-zinc-400 tabular-nums whitespace-nowrap">
                            {formatDateShort(txn.createdAt)}
                          </td>
                          <td className="px-4 py-2.5 text-zinc-200">{txn.buyerEmail || '—'}</td>
                          <td className="px-4 py-2.5 text-zinc-300">
                            {txn.type === 'wallet_topup' ? 'Wallet top-up' : 'Order payment'}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-zinc-300">
                            {paymentMethodLabel(txn.method)} · {txn.trxId || '—'}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-semibold text-white tabular-nums">
                            {formatBdt(txn.amountBdt)}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            {txn.type === 'wallet_topup' && txn.status === 'pending' ? (
                              <button
                                type="button"
                                onClick={() => void handleApproveTopup(txn.id)}
                                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold cursor-pointer transition-colors"
                              >
                                Credit wallet
                              </button>
                            ) : (
                              <span
                                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${txnStatusTone(
                                  txn.status
                                )}`}
                              >
                                {txn.status}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
