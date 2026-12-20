import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileText,
  Mail,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Wallet,
  X,
} from 'lucide-react';
import { apiFetch } from '../api';
import { CopyButton, LiveStatusDot } from '../components/MotionPrimitives';
import { ScrollReveal } from '../components/ScrollReveal';
import { useStore } from '../context/StoreContext';
import { COPY, WARRANTY_ISSUES, warrantyIssueLabel } from '../i18n';
import type { OrderItem, WarrantyClaimItem, WarrantyIssueType } from '../types';
import {
  formatBdt,
  formatDateShort,
  formatExpiryCountdown,
  fulfillmentStatusLabel,
  maskSecret,
  paymentMethodLabel,
  paymentStatusLabel,
} from '../utils/format';

type OrderSection = 'all' | 'active' | 'pending_invite' | 'expiring' | 'track';

export function OrdersPage() {
  const {
    settings,
    buyerToken,
    buyerUser,
    sessionOrders,
    recordSessionOrder,
    navigate,
    showNotice,
    locale,
  } = useStore();
  const t = COPY[locale];

  const [section, setSection] = useState<OrderSection>('all');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [claims, setClaims] = useState<WarrantyClaimItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [lookupNumber, setLookupNumber] = useState('');
  const [lookupEmail, setLookupEmail] = useState('');
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);

  // Self-service Warranty Claim state
  const [claimOrderId, setClaimOrderId] = useState<string | null>(null);
  const [claimIssueType, setClaimIssueType] = useState<WarrantyIssueType>('login_issue');
  const [claimReason, setClaimReason] = useState('');
  const [claimError, setClaimError] = useState<string | null>(null);
  const [claimBusy, setClaimBusy] = useState(false);

  const loadOrders = useCallback(async () => {
    if (!buyerToken && !buyerUser) {
      setOrders(sessionOrders);
      return;
    }
    setLoading(true);
    try {
      const data = await apiFetch<{ orders: OrderItem[]; claims: WarrantyClaimItem[] }>(
        '/api/user/orders',
        { token: buyerToken }
      );
      const map = new Map<string, OrderItem>();
      for (const o of data.orders || []) map.set(o.id, o);
      for (const o of sessionOrders) if (!map.has(o.id)) map.set(o.id, o);
      setOrders(Array.from(map.values()).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)));
      setClaims(data.claims || []);
    } catch {
      setOrders(sessionOrders);
    } finally {
      setLoading(false);
    }
  }, [buyerToken, buyerUser, sessionOrders]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    setLookupLoading(true);
    try {
      const data = await apiFetch<{ order: OrderItem; claims: WarrantyClaimItem[] }>(
        `/api/orders/lookup?orderNumber=${encodeURIComponent(lookupNumber.trim())}&email=${encodeURIComponent(lookupEmail.trim())}`
      );
      recordSessionOrder(data.order);
      setOrders((prev) => [data.order, ...prev.filter((o) => o.id !== data.order.id)]);
      setClaims((prev) => [
        ...data.claims,
        ...prev.filter((c) => !data.claims.some((n) => n.id === c.id)),
      ]);
      setSection('all');
      showNotice(`Loaded order ${data.order.orderNumber}`, 'success');
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Order not found.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSubmitClaim = async (order: OrderItem) => {
    setClaimError(null);
    setClaimBusy(true);
    try {
      const data = await apiFetch<{ claim: WarrantyClaimItem }>('/api/warranties', {
        method: 'POST',
        token: buyerToken,
        body: JSON.stringify({
          orderId: order.id,
          buyerEmail: buyerUser?.email || order.buyerEmail,
          issueType: claimIssueType,
          reason: claimReason.trim(),
        }),
      });
      setClaims((prev) => [data.claim, ...prev]);
      setClaimOrderId(null);
      setClaimReason('');
      showNotice(
        locale === 'bn' ? 'ওয়ারেন্টি ক্লেইম জমা হয়েছে' : 'Warranty claim submitted',
        'success'
      );
    } catch (err) {
      setClaimError(err instanceof Error ? err.message : 'Unable to submit request.');
    } finally {
      setClaimBusy(false);
    }
  };

  const activeCount = orders.filter((o) => o.fulfillmentStatus === 'active').length;
  const inviteCount = orders.filter((o) => o.fulfillmentStatus === 'pending_invite').length;
  const expiringCount = orders.filter(
    (o) => o.paymentStatus === 'paid' && formatExpiryCountdown(o.expiresAt).tone !== 'normal'
  ).length;

  const filteredOrders = orders.filter((o) => {
    if (section === 'active') return o.fulfillmentStatus === 'active';
    if (section === 'pending_invite') return o.fulfillmentStatus === 'pending_invite';
    if (section === 'expiring') {
      return o.paymentStatus === 'paid' && formatExpiryCountdown(o.expiresAt).tone !== 'normal';
    }
    return true;
  });

  const navItems: Array<{
    id: OrderSection;
    label: string;
    count?: number;
    Icon: typeof Package;
  }> = [
    { id: 'all', label: locale === 'bn' ? 'সব অর্ডার' : 'All Orders', count: orders.length, Icon: Package },
    { id: 'active', label: locale === 'bn' ? 'সক্রিয় প্ল্যান' : 'Active Plans', count: activeCount, Icon: CheckCircle2 },
    { id: 'pending_invite', label: locale === 'bn' ? 'পেন্ডিং ইনভাইট' : 'Pending Invites', count: inviteCount, Icon: Mail },
    { id: 'expiring', label: locale === 'bn' ? 'মেয়াদ শেষ হচ্ছে' : 'Expiring Soon', count: expiringCount, Icon: Clock },
    { id: 'track', label: locale === 'bn' ? 'অর্ডার ট্র্যাক' : 'Track Order', Icon: Search },
  ];

  const renderSidebarLinks = (compact: boolean) => (
    <div className="flex flex-col h-full">
      <nav aria-label="Orders workspace menu" className="space-y-1 flex-1">
        {navItems.map(({ id, label, count, Icon }) => {
          const active = section === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSection(id);
                setDrawerOpen(false);
              }}
              title={compact ? label : undefined}
              className={`w-full min-h-[42px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs font-semibold transition-all active:scale-[0.98] cursor-pointer ${
                active
                  ? 'bg-indigo-500/18 text-indigo-200 ring-1 ring-indigo-500/30'
                  : 'text-zinc-400 hover:bg-white/[0.06] hover:text-white'
              } ${compact ? 'justify-center px-2' : 'justify-between'}`}
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                {!compact ? <span className="truncate">{label}</span> : null}
              </span>
              {!compact && typeof count === 'number' ? (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                    active ? 'bg-indigo-500 text-white' : 'bg-white/10 text-zinc-300'
                  }`}
                >
                  {count}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      <div className="pt-3 mt-3 border-t border-white/[0.08] space-y-1">
        <button
          type="button"
          onClick={() => {
            setDrawerOpen(false);
            navigate({ page: 'account' });
          }}
          title={compact ? 'Wallet & Account' : undefined}
          className={`w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs font-medium text-zinc-400 hover:bg-white/[0.06] hover:text-white cursor-pointer ${
            compact ? 'justify-center px-2' : ''
          }`}
        >
          <Wallet className="h-4 w-4 shrink-0" aria-hidden="true" />
          {!compact ? (
            <span className="truncate">
              {buyerUser ? `${t.nav.wallet} (${formatBdt(buyerUser.walletBalanceBdt)})` : 'Account & Wallet'}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          onClick={() => {
            setDrawerOpen(false);
            navigate({ page: 'terms' });
          }}
          title={compact ? 'Warranty Policy' : undefined}
          className={`w-full min-h-[40px] px-3 py-2 rounded-xl flex items-center gap-2.5 text-xs font-medium text-zinc-400 hover:bg-white/[0.06] hover:text-white cursor-pointer ${
            compact ? 'justify-center px-2' : ''
          }`}
        >
          <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
          {!compact ? <span className="truncate">{t.nav.terms}</span> : null}
        </button>
      </div>
    </div>
  );

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-4 sm:pt-6">
      {/* Mobile Slide-Over Drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 md:hidden animate-fade-in">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside
            aria-label="Buyer dashboard navigation"
            className="fixed inset-y-0 left-0 w-72 max-w-[82vw] bg-[#0f111a] border-r border-white/10 p-4 flex flex-col shadow-2xl animate-drawer-in"
          >
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/[0.08]">
              {settings.logoUrl ? (
                <img
                  src={settings.logoUrl}
                  alt={settings.storeName}
                  referrerPolicy="no-referrer"
                  className="h-6 w-auto max-w-[132px] object-contain"
                />
              ) : (
                <span className="font-display text-sm font-bold text-white">Buyer Menu</span>
              )}
              <button
                type="button"
                aria-label="Close buyer menu"
                onClick={() => setDrawerOpen(false)}
                className="inline-flex items-center justify-center h-9 w-9 rounded-lg text-zinc-400 hover:bg-white/[0.08] hover:text-white cursor-pointer"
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
          aria-label="Orders sidebar"
          className={`hidden md:flex flex-col shrink-0 pd-card p-3 sticky top-20 transition-all duration-150 ${
            sidebarCollapsed ? 'w-16' : 'w-60'
          }`}
        >
          <div
            className={`flex items-center pb-2.5 mb-2 border-b border-white/[0.08] ${
              sidebarCollapsed ? 'justify-center' : 'justify-between px-1'
            }`}
          >
            {!sidebarCollapsed ? (
              settings.logoUrl ? (
                <img
                  src={settings.logoUrl}
                  alt={settings.storeName}
                  referrerPolicy="no-referrer"
                  className="h-6 w-auto max-w-[132px] object-contain"
                />
              ) : (
                <span className="font-display text-xs font-bold text-white">Buyer Portal</span>
              )
            ) : null}
            <button
              type="button"
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              onClick={() => setSidebarCollapsed((c) => !c)}
              className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-zinc-400 hover:bg-white/[0.08] hover:text-white cursor-pointer"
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

        {/* Main Orders Content */}
        <div className="flex-1 min-w-0 w-full space-y-5">
          <div className="flex items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                aria-label="Open orders menu"
                onClick={() => setDrawerOpen(true)}
                className="md:hidden inline-flex items-center justify-center h-10 w-10 rounded-xl border border-white/12 bg-white/[0.04] text-zinc-200 hover:bg-white/[0.08] shrink-0 cursor-pointer"
              >
                <Menu className="h-4 w-4" aria-hidden="true" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2.5">
                  <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white truncate">
                    {t.orders.title}
                  </h1>
                  <span className="hidden sm:inline-flex items-center rounded-full bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30 px-2.5 py-0.5">
                    <LiveStatusDot label={locale === 'bn' ? 'লাইভ সাপোর্ট' : 'Warranty Active'} />
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-zinc-400 truncate">{t.orders.subtitle}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void loadOrders()}
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl border border-white/12 bg-white/[0.04] hover:bg-white/[0.09] active:scale-[0.98] text-xs font-semibold text-zinc-200 whitespace-nowrap shrink-0 cursor-pointer transition-all"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              {locale === 'bn' ? 'রিফ্রেশ' : 'Refresh'}
            </button>
          </div>

          {/* Guest / Order # Lookup bar */}
          {section === 'track' || section === 'all' ? (
            <form
              onSubmit={handleLookup}
              className="pd-card p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
            >
              <div className="sm:col-span-4 space-y-1">
                <label htmlFor="lookup-num" className="block text-xs font-medium text-zinc-400">
                  Order number
                </label>
                <input
                  id="lookup-num"
                  type="text"
                  required
                  value={lookupNumber}
                  onChange={(e) => setLookupNumber(e.target.value.toUpperCase())}
                  placeholder="PD-481920"
                  className="pd-input min-h-[40px] px-3 py-2 font-mono text-sm"
                />
              </div>
              <div className="sm:col-span-5 space-y-1">
                <label htmlFor="lookup-email" className="block text-xs font-medium text-zinc-400">
                  Receipt email
                </label>
                <input
                  id="lookup-email"
                  type="email"
                  required
                  value={lookupEmail}
                  onChange={(e) => setLookupEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="pd-input min-h-[40px] px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={lookupLoading}
                className="sm:col-span-3 min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white text-xs font-semibold cursor-pointer whitespace-nowrap transition-all"
              >
                {lookupLoading ? 'Checking...' : 'Track order'}
              </button>
              {lookupError ? (
                <p className="sm:col-span-12 text-xs text-rose-300 font-medium">{lookupError}</p>
              ) : (
                <p className="sm:col-span-12 text-xs text-zinc-500">
                  Sample lookup: <span className="font-mono text-zinc-300">PD-481920</span> with{' '}
                  <span className="font-mono text-zinc-300">tanvir.h@example.com</span> or{' '}
                  <span className="font-mono text-zinc-300">PD-482805</span> with{' '}
                  <span className="font-mono text-zinc-300">nusrat.jahan@example.com</span>.
                </p>
              )}
            </form>
          ) : null}

          {/* Orders List */}
          {section === 'track' ? null : loading ? (
            <div className="space-y-4">
              {[1, 2].map((n) => (
                <div key={n} className="h-36 rounded-2xl pd-skeleton border border-white/10" />
              ))}
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="pd-card px-6 py-12 text-center space-y-3">
              <div className="mx-auto h-12 w-12 rounded-2xl bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/25 flex items-center justify-center">
                <Package className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="font-display text-base font-bold text-white">No matching orders</h2>
              <p className="text-sm text-zinc-400 max-w-md mx-auto">
                {buyerUser
                  ? 'Orders matching this view will appear here automatically.'
                  : 'Place an order, sign in from Account, or use Track Order above to view credentials and renewal dates.'}
              </p>
              <div className="flex justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => navigate({ page: 'home' })}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white text-xs font-semibold cursor-pointer transition-all"
                >
                  Browse catalog
                </button>
                {!buyerUser ? (
                  <button
                    type="button"
                    onClick={() => navigate({ page: 'account' })}
                    className="min-h-[42px] px-4 py-2 rounded-xl border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] text-zinc-200 text-xs font-semibold cursor-pointer"
                  >
                    Sign in
                  </button>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOrders.map((order, idx) => {
                const expiry = formatExpiryCountdown(order.expiresAt);
                const isRevealed = Boolean(revealedIds[order.id]);
                const openClaim = claims.find((c) => c.orderId === order.id && c.status === 'open');
                const latestClaim = claims.find((c) => c.orderId === order.id);

                return (
                  <ScrollReveal key={order.id} delayMs={(idx % 5) * 35}>
                    <article className="pd-card p-4 sm:p-5 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="font-mono font-bold text-white tabular-nums">
                              {order.orderNumber}
                            </span>
                            <CopyButton text={order.orderNumber} label="Order ID" compact />
                            <span className="rounded-full bg-white/[0.06] text-zinc-300 ring-1 ring-white/10 px-2 py-0.5 text-[11px] font-semibold">
                              {paymentMethodLabel(order.paymentMethod)}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${
                                order.fulfillmentStatus === 'active'
                                  ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30'
                                  : order.fulfillmentStatus === 'pending_invite' ||
                                    order.fulfillmentStatus === 'awaiting_payment'
                                  ? 'bg-amber-500/15 text-amber-300 ring-amber-500/30'
                                  : 'bg-indigo-500/15 text-indigo-300 ring-indigo-500/30'
                              }`}
                            >
                              {fulfillmentStatusLabel(order.fulfillmentStatus)}
                            </span>
                            <span className="text-zinc-400">
                              {paymentStatusLabel(order.paymentStatus)}
                            </span>
                          </div>
                          <h2 className="font-display text-base sm:text-lg font-bold text-white">
                            {order.productName}
                          </h2>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400 tabular-nums">
                            <span>
                              {order.planLabel} ·{' '}
                              <strong className="text-white">{formatBdt(order.amountBdt)}</strong>
                            </span>
                            {order.couponCode && order.discountBdt ? (
                              <span className="rounded-full bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/25 px-2 py-0.5 text-[10px] font-semibold">
                                {order.couponCode} (-{formatBdt(order.discountBdt)})
                              </span>
                            ) : null}
                            {order.trxId ? (
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-zinc-500">
                                Ref {order.trxId}
                              </span>
                            ) : null}
                          </div>
                        </div>

                        <div className="text-left sm:text-right space-y-0.5 tabular-nums shrink-0">
                          <p
                            className={`text-xs font-semibold ${
                              expiry.tone === 'expired'
                                ? 'text-rose-400'
                                : expiry.tone === 'warning'
                                ? 'text-amber-400'
                                : 'text-emerald-400'
                            }`}
                          >
                            {expiry.label}
                          </p>
                          <p className="text-xs text-zinc-500">
                            Renews {formatDateShort(order.expiresAt)}
                          </p>
                        </div>
                      </div>

                      {/* Delivery payload */}
                      {order.deliveryType === 'instant_stock' && order.deliveredSecret ? (
                        <div className="rounded-xl bg-[#0f111a] border border-white/10 p-3.5 space-y-2.5">
                          {order.deliveredEmail ? (
                            <div className="flex items-center justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-[11px] font-medium text-zinc-500">Account email</p>
                                <p className="font-mono text-xs text-zinc-100 truncate">
                                  {order.deliveredEmail}
                                </p>
                              </div>
                              <CopyButton text={order.deliveredEmail} label="Account email" compact />
                            </div>
                          ) : null}

                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-[11px] font-medium text-zinc-500">
                                {order.deliveredEmail ? 'Password / PIN' : 'License key'}
                              </p>
                              <p className="font-mono text-xs text-zinc-100 break-all">
                                {isRevealed ? order.deliveredSecret : maskSecret(order.deliveredSecret)}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                aria-label={isRevealed ? 'Hide credential' : 'Reveal credential'}
                                onClick={() =>
                                  setRevealedIds((prev) => ({
                                    ...prev,
                                    [order.id]: !prev[order.id],
                                  }))
                                }
                                className="inline-flex items-center justify-center min-h-[30px] min-w-[32px] rounded-lg border border-white/12 bg-white/[0.05] text-zinc-300 hover:bg-white/[0.1] hover:text-white cursor-pointer"
                              >
                                {isRevealed ? (
                                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                                ) : (
                                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                )}
                              </button>
                              <CopyButton text={order.deliveredSecret} label="Credential" compact />
                            </div>
                          </div>

                          {order.deliveredNotes ? (
                            <p className="text-xs text-zinc-400">{order.deliveredNotes}</p>
                          ) : null}
                        </div>
                      ) : order.deliveryType === 'invite_slot' ? (
                        <div className="rounded-xl bg-[#0f111a] border border-white/10 px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                          <div>
                            <span className="text-zinc-400">Invite email: </span>
                            <span className="font-mono text-zinc-100">
                              {order.inviteEmail || order.buyerEmail}
                            </span>
                          </div>
                          <span className="font-semibold text-indigo-300">
                            {order.fulfillmentStatus === 'active'
                              ? 'Invite confirmed · Active'
                              : order.paymentStatus === 'paid'
                              ? 'Pending Invite'
                              : 'Awaiting payment verification'}
                          </span>
                        </div>
                      ) : null}

                      {/* Warranty Claim Status Banner */}
                      {latestClaim ? (
                        <div
                          className={`rounded-xl border px-3.5 py-2.5 text-xs space-y-1 ${
                            latestClaim.status === 'replaced' || latestClaim.status === 'resolved'
                              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                              : latestClaim.status === 'declined'
                              ? 'bg-rose-500/10 border-rose-500/25 text-rose-200'
                              : 'bg-amber-500/10 border-amber-500/25 text-amber-200'
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            <span className="font-bold capitalize">Warranty {latestClaim.status}</span>
                            <span className="rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-semibold">
                              {warrantyIssueLabel(latestClaim.issueType, locale)}
                            </span>
                          </div>
                          <p className="opacity-90">
                            {latestClaim.reason}
                            {latestClaim.resolutionNote ? ` — ${latestClaim.resolutionNote}` : ''}
                          </p>
                        </div>
                      ) : null}

                      {/* Claim Warranty Form */}
                      {claimOrderId === order.id ? (
                        <div className="rounded-xl border border-indigo-400/25 bg-indigo-500/10 p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-white">
                              {t.orders.pickIssue}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setClaimOrderId(null);
                                setClaimError(null);
                              }}
                              className="text-zinc-400 hover:text-white cursor-pointer"
                              aria-label="Close warranty claim form"
                            >
                              <X className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>

                          <div className="flex flex-wrap gap-1.5">
                            {WARRANTY_ISSUES.map((issue) => {
                              const active = claimIssueType === issue.id;
                              return (
                                <button
                                  key={issue.id}
                                  type="button"
                                  onClick={() => setClaimIssueType(issue.id)}
                                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all active:scale-[0.97] cursor-pointer ${
                                    active
                                      ? 'bg-indigo-600 text-white shadow-sm'
                                      : 'bg-[#0f111a] border border-white/12 text-zinc-300 hover:border-indigo-400/40'
                                  }`}
                                >
                                  {locale === 'bn' ? issue.bn : issue.en}
                                </button>
                              );
                            })}
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor={`claim-${order.id}`}
                              className="block text-[11px] font-medium text-zinc-300"
                            >
                              {t.orders.shortNote}
                            </label>
                            <input
                              id={`claim-${order.id}`}
                              type="text"
                              value={claimReason}
                              onChange={(e) => setClaimReason(e.target.value)}
                              placeholder={
                                locale === 'bn'
                                  ? 'যেমন: ইনবক্স ও স্প্যাম চেক করেছি, ইনভাইট পাইনি'
                                  : 'e.g. Checked inbox & spam, invite not received yet'
                              }
                              className="pd-input min-h-[40px] px-3 py-2 text-sm"
                            />
                          </div>

                          {claimError ? (
                            <p className="text-xs font-medium text-rose-300">{claimError}</p>
                          ) : null}

                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={
                                claimBusy ||
                                (claimIssueType === 'other' && claimReason.trim().length < 4)
                              }
                              onClick={() => void handleSubmitClaim(order)}
                              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-600/40 active:scale-[0.98] text-white text-xs font-semibold cursor-pointer transition-all"
                            >
                              {claimBusy ? '...' : t.orders.submitClaim}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setClaimOrderId(null);
                                setClaimError(null);
                              }}
                              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-white/12 bg-white/[0.04] text-xs font-medium text-zinc-300 hover:bg-white/[0.08] cursor-pointer"
                            >
                              {locale === 'bn' ? 'বাতিল' : 'Cancel'}
                            </button>
                          </div>
                        </div>
                      ) : null}

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/[0.08]">
                        <span className="text-xs text-zinc-500 tabular-nums">
                          Warranty until {formatDateShort(order.warrantyUntil)}
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={Boolean(openClaim) || order.paymentStatus !== 'paid'}
                            onClick={() => {
                              setClaimOrderId(order.id);
                              setClaimIssueType(
                                order.deliveryType === 'invite_slot'
                                  ? 'invite_not_received'
                                  : 'login_issue'
                              );
                              setClaimReason('');
                              setClaimError(null);
                            }}
                            className="inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded-xl border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] disabled:opacity-45 active:scale-[0.98] text-xs font-semibold text-zinc-200 cursor-pointer disabled:cursor-not-allowed transition-all"
                          >
                            <ShieldAlert className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                            {openClaim ? t.orders.claimOpen : t.orders.claimWarranty}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              navigate({ page: 'pay', planId: order.planId, renewOrderId: order.id })
                            }
                            className="min-h-[38px] px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white text-xs font-semibold shadow-md shadow-indigo-600/20 cursor-pointer whitespace-nowrap transition-all"
                          >
                            {t.orders.renewAgain}
                          </button>
                        </div>
                      </div>
                    </article>
                  </ScrollReveal>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
