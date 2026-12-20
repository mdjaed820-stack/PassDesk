import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardPaste,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
  Zap,
} from 'lucide-react';
import { apiFetch } from '../api';
import { CopyButton } from '../components/MotionPrimitives';
import { ScrollReveal } from '../components/ScrollReveal';
import { useStore } from '../context/StoreContext';
import { COPY } from '../i18n';
import type { AppliedCoupon, OrderItem, PaymentMethod } from '../types';
import { deliveryLabel, formatBdt, paymentMethodLabel } from '../utils/format';

interface PayPageProps {
  planId?: string;
  bundleId?: string;
  renewOrderId?: string;
}

export function PayPage({ planId, bundleId, renewOrderId }: PayPageProps) {
  const {
    products,
    bundles,
    settings,
    buyerUser,
    buyerToken,
    refreshBuyerProfile,
    refreshCatalog,
    recordSessionOrder,
    sessionOrders,
    navigate,
    showNotice,
    locale,
  } = useStore();

  const t = COPY[locale];

  const allPlans = useMemo(
    () =>
      products.flatMap((product) =>
        product.plans.map((plan) => ({
          ...plan,
          productName: product.name,
          productSlug: product.slug,
        }))
      ),
    [products]
  );

  const renewOrder = useMemo(
    () => sessionOrders.find((o) => o.id === renewOrderId),
    [sessionOrders, renewOrderId]
  );

  const [activeBundleId, setActiveBundleId] = useState<string | undefined>(bundleId);
  const selectedBundle = useMemo(
    () => (activeBundleId ? bundles.find((b) => b.id === activeBundleId) || null : null),
    [bundles, activeBundleId]
  );

  const [selectedPlanId, setSelectedPlanId] = useState(
    selectedBundle?.primaryPlanId || planId || renewOrder?.planId || ''
  );
  const [method, setMethod] = useState<PaymentMethod>('takapulse');
  const [trxId, setTrxId] = useState('');
  const [senderNumber, setSenderNumber] = useState(buyerUser?.phone || '');
  const [buyerName, setBuyerName] = useState(buyerUser?.fullName || '');
  const [buyerEmail, setBuyerEmail] = useState(buyerUser?.email || '');
  const [buyerPhone, setBuyerPhone] = useState(buyerUser?.phone || '');
  const [inviteEmail, setInviteEmail] = useState(renewOrder?.inviteEmail || buyerUser?.email || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdOrder, setCreatedOrder] = useState<OrderItem | null>(null);
  const [gatewayUrl, setGatewayUrl] = useState<string | null>(null);

  // Promo / Coupon state
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null);
  const [couponBusy, setCouponBusy] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);

  useEffect(() => {
    setActiveBundleId(bundleId);
  }, [bundleId]);

  useEffect(() => {
    if (selectedBundle) {
      setSelectedPlanId(selectedBundle.primaryPlanId);
      return;
    }
    if (!selectedPlanId && allPlans.length > 0) {
      setSelectedPlanId(planId || renewOrder?.planId || allPlans[0].id);
    }
  }, [allPlans, planId, renewOrder, selectedBundle, selectedPlanId]);

  useEffect(() => {
    if (buyerUser) {
      setBuyerName((v) => v || buyerUser.fullName);
      setBuyerEmail((v) => v || buyerUser.email);
      setBuyerPhone((v) => v || buyerUser.phone || '');
      setSenderNumber((v) => v || buyerUser.phone || '');
      setInviteEmail((v) => v || buyerUser.email);
    }
  }, [buyerUser]);

  const selectedPlan = allPlans.find((p) => p.id === selectedPlanId) || allPlans[0];
  const subtotalBdt = selectedBundle
    ? selectedBundle.bundlePriceBdt
    : selectedPlan?.priceBdt || 0;

  // Reset applied coupon if item changes so server-validated totals stay accurate
  useEffect(() => {
    setAppliedCoupon(null);
    setCouponError(null);
  }, [selectedPlanId, activeBundleId]);

  const discountBdt = appliedCoupon ? appliedCoupon.discountBdt : 0;
  const finalAmountBdt = Math.max(10, subtotalBdt - discountBdt);

  const receivingNumber =
    method === 'bkash'
      ? settings.bkashNumber
      : method === 'nagad'
      ? settings.nagadNumber
      : method === 'rocket'
      ? settings.rocketNumber
      : '';

  const handleApplyCoupon = async (overrideCode?: string) => {
    const code = (overrideCode ?? couponInput).trim().toUpperCase();
    if (!code || subtotalBdt <= 0) return;
    setCouponInput(code);
    setCouponError(null);
    setCouponBusy(true);
    try {
      const res = await apiFetch<{ coupon: AppliedCoupon }>('/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({ code, subtotalBdt }),
      });
      setAppliedCoupon(res.coupon);
      showNotice(`${res.coupon.code} applied (-${formatBdt(res.coupon.discountBdt)})`, 'success');
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'Invalid promo code.');
    } finally {
      setCouponBusy(false);
    }
  };

  const handlePasteTrx = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        setTrxId(clip.trim().toUpperCase().slice(0, 24));
        showNotice('TrxID pasted', 'success');
      }
    } catch {
      setError('Clipboard access blocked. Paste directly into the TrxID box.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan) return;
    setError(null);
    setSubmitting(true);
    try {
      if (method === 'takapulse') {
        const res = await apiFetch<{
          order: OrderItem;
          paymentUrl: string | null;
          gatewayReference?: string;
        }>('/api/payments/takapulse/create', {
          method: 'POST',
          token: buyerToken,
          body: JSON.stringify({
            planId: selectedPlan.id,
            bundleId: selectedBundle?.id,
            couponCode: appliedCoupon?.code,
            buyerName: buyerName.trim(),
            buyerEmail: buyerEmail.trim(),
            buyerPhone: buyerPhone.trim(),
            inviteEmail: selectedPlan.deliveryType === 'invite_slot' ? inviteEmail.trim() : undefined,
            renewedFromOrderId: renewOrderId,
          }),
        });
        recordSessionOrder(res.order);
        setCreatedOrder(res.order);
        setGatewayUrl(res.paymentUrl);
        showNotice(`TakaPulse payment session ready (${res.order.orderNumber})`, 'success');
        if (res.paymentUrl) {
          window.location.assign(res.paymentUrl);
        }
        return;
      }

      const res = await apiFetch<{ order: OrderItem; walletBalanceBdt: number | null }>(
        '/api/orders',
        {
          method: 'POST',
          token: buyerToken,
          body: JSON.stringify({
            planId: selectedPlan.id,
            bundleId: selectedBundle?.id,
            couponCode: appliedCoupon?.code,
            paymentMethod: method,
            trxId: method === 'wallet' ? undefined : trxId.trim().toUpperCase(),
            senderNumber: method === 'wallet' ? undefined : (senderNumber || buyerPhone).trim(),
            buyerName: buyerName.trim(),
            buyerEmail: buyerEmail.trim(),
            buyerPhone: buyerPhone.trim(),
            inviteEmail: selectedPlan.deliveryType === 'invite_slot' ? inviteEmail.trim() : undefined,
            renewedFromOrderId: renewOrderId,
          }),
        }
      );
      recordSessionOrder(res.order);
      setCreatedOrder(res.order);
      showNotice(`Order ${res.order.orderNumber} submitted`, 'success');
      void refreshCatalog();
      if (buyerToken || buyerUser) void refreshBuyerProfile();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete checkout.');
    } finally {
      setSubmitting(false);
    }
  };

  if (createdOrder) {
    return (
      <div className="max-w-lg mx-auto px-4 pt-6 sm:pt-10">
        <ScrollReveal className="pd-card p-5 sm:p-6 space-y-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 px-2.5 py-0.5 text-xs font-semibold">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{locale === 'bn' ? 'অর্ডার নিশ্চিত হয়েছে' : 'Order confirmed'}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <h1 className="font-display text-2xl font-bold text-slate-900 tabular-nums">
                {createdOrder.orderNumber}
              </h1>
              <CopyButton text={createdOrder.orderNumber} label="Order ID" compact />
            </div>
            <p className="text-sm text-slate-600">
              {createdOrder.fulfillmentStatus === 'active'
                ? 'Paid via wallet balance. Your credentials are ready in My Orders.'
                : createdOrder.paymentMethod === 'takapulse'
                ? 'Your TakaPulse payment session is ready. Complete payment to unlock instant access.'
                : createdOrder.paymentStatus === 'paid'
                ? 'Payment confirmed. Your personal invite is queued for activation.'
                : `Your ${paymentMethodLabel(createdOrder.paymentMethod)} TrxID (${createdOrder.trxId}) is queued for protected verification.`}
            </p>
          </div>

          <div className="border-t border-b border-slate-100 py-3 space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Plan</span>
              <span className="font-medium text-slate-900 text-right">
                {createdOrder.productName} ({createdOrder.planLabel})
              </span>
            </div>
            {createdOrder.discountBdt && createdOrder.discountBdt > 0 ? (
              <div className="flex justify-between gap-4 tabular-nums text-emerald-700">
                <span>Promo ({createdOrder.couponCode})</span>
                <span className="font-mono font-semibold">-{formatBdt(createdOrder.discountBdt)}</span>
              </div>
            ) : null}
            <div className="flex justify-between gap-4 tabular-nums">
              <span className="text-slate-500">Total paid</span>
              <span className="font-mono font-bold text-slate-900">
                {formatBdt(createdOrder.amountBdt)}
              </span>
            </div>
            {createdOrder.inviteEmail ? (
              <div className="flex justify-between gap-4">
                <span className="text-slate-500">Invite email</span>
                <span className="font-mono text-xs text-slate-900">{createdOrder.inviteEmail}</span>
              </div>
            ) : null}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            {gatewayUrl ? (
              <a
                href={gatewayUrl}
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white text-sm font-semibold transition-all"
              >
                Continue to TakaPulse
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
              </a>
            ) : null}
            <button
              type="button"
              onClick={() => navigate({ page: 'orders' })}
              className={`flex-1 min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-semibold cursor-pointer active:scale-[0.98] transition-all ${
                gatewayUrl
                  ? 'border border-slate-300 text-slate-700 hover:bg-slate-50'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white'
              }`}
            >
              {locale === 'bn' ? 'আমার অর্ডার দেখুন' : 'Open My Orders'}
            </button>
          </div>
        </ScrollReveal>
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto px-3 sm:px-4 pt-3 sm:pt-6">
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate({ page: 'home' })}
          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {t.nav.store}
        </button>
        {selectedPlan ? (
          <div className="flex items-center gap-1.5 tabular-nums">
            {discountBdt > 0 ? (
              <span className="font-mono text-xs text-slate-400 line-through">
                {formatBdt(subtotalBdt)}
              </span>
            ) : null}
            <span className="font-mono text-base font-bold text-indigo-700">
              {t.checkout.total} {formatBdt(finalAmountBdt)}
            </span>
          </div>
        ) : null}
      </div>

      {/* Compact Mobile-First /pay Checkout Card */}
      <form onSubmit={handleSubmit} className="pd-card p-4 sm:p-5 space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {settings.logoUrl ? (
                <img
                  src={settings.logoUrl}
                  alt={settings.storeName}
                  className="h-6 w-auto max-w-[112px] object-contain shrink-0"
                />
              ) : null}
              <h1 className="font-display text-lg font-bold text-slate-900 leading-tight truncate">
                {t.checkout.title}
              </h1>
            </div>
            {selectedBundle ? (
              <p className="text-xs font-medium text-indigo-700 truncate mt-0.5">
                {selectedBundle.name} · {t.bundles.save} {formatBdt(selectedBundle.savingsBdt)}
              </p>
            ) : selectedPlan ? (
              <p className="text-xs text-slate-500 truncate mt-0.5">
                {selectedPlan.productName} · {selectedPlan.durationLabel} ·{' '}
                {deliveryLabel(selectedPlan.deliveryType)}
              </p>
            ) : null}
          </div>

          {selectedBundle ? (
            <button
              type="button"
              onClick={() => setActiveBundleId(undefined)}
              className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Switch plan
            </button>
          ) : allPlans.length > 1 ? (
            <select
              aria-label="Change subscription plan"
              value={selectedPlanId}
              onChange={(e) => setSelectedPlanId(e.target.value)}
              className="max-w-[146px] min-h-[34px] px-2 py-1 text-xs border border-slate-200 rounded-lg bg-slate-50 text-slate-800"
            >
              {allPlans.map((plan) => (
                <option key={plan.id} value={plan.id}>
                  {plan.productName.split('—')[0].trim()} ({plan.durationLabel})
                </option>
              ))}
            </select>
          ) : null}
        </div>

        {/* Combo Bundle Summary Strip */}
        {selectedBundle ? (
          <div className="rounded-xl bg-gradient-to-r from-indigo-50 to-violet-50 border border-indigo-200/80 px-3.5 py-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-bold text-indigo-900">
                <Sparkles className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                {selectedBundle.badgeLabel}
              </span>
              <span className="rounded-full bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-bold tabular-nums">
                {t.bundles.save} {formatBdt(selectedBundle.savingsBdt)}
              </span>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-700">
              {selectedBundle.items.map((item) => (
                <span key={item} className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3 text-emerald-600 shrink-0" aria-hidden="true" />
                  {item}
                </span>
              ))}
            </div>
          </div>
        ) : null}

        {/* Scrollable Method Switcher: TakaPulse primary + bKash / Nagad / Rocket / Wallet */}
        <div
          role="radiogroup"
          aria-label="Payment method"
          className="flex flex-nowrap items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto no-scrollbar"
        >
          {(['takapulse', 'bkash', 'nagad', 'rocket', 'wallet'] as PaymentMethod[]).map((m) => {
            const active = method === m;
            return (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  setMethod(m);
                  setError(null);
                }}
                className={`flex-1 min-h-[36px] px-2.5 rounded-lg text-xs font-semibold transition-all active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-indigo-700 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {paymentMethodLabel(m)}
              </button>
            );
          })}
        </div>

        {/* TakaPulse Central Gateway Mode */}
        {method === 'takapulse' ? (
          <div className="rounded-xl bg-indigo-50/80 border border-indigo-200/80 px-3.5 py-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-900">
                <Zap className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                {t.checkout.takapulseHeading}
              </span>
              <span className="text-[11px] font-semibold text-indigo-700">
                bKash · Nagad · Rocket
              </span>
            </div>
            <p className="text-xs leading-relaxed text-indigo-900/80">
              {t.checkout.takapulseTip}
            </p>
          </div>
        ) : method !== 'wallet' ? (
          <>
            <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-slate-500">
                  {paymentMethodLabel(method)} Personal (Send Money)
                </p>
                <p className="font-mono text-base font-bold text-slate-900 tracking-wide tabular-nums">
                  {receivingNumber}
                </p>
              </div>
              <CopyButton
                text={receivingNumber.replace(/-/g, '')}
                label={`${paymentMethodLabel(method)} number`}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="trx-input" className="block text-xs font-semibold text-slate-700">
                Transaction ID (TrxID)
              </label>
              <div className="flex gap-2">
                <input
                  id="trx-input"
                  type="text"
                  required
                  value={trxId}
                  onChange={(e) => setTrxId(e.target.value.toUpperCase())}
                  placeholder="e.g. CBL8X92K1M"
                  autoComplete="off"
                  className="flex-1 min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => void handlePasteTrx()}
                  className="inline-flex items-center gap-1 min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 active:scale-[0.97] text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0 cursor-pointer transition-all"
                >
                  <ClipboardPaste className="h-4 w-4" aria-hidden="true" />
                  Paste
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-3.5 py-3 text-xs text-indigo-900 space-y-1">
            {buyerUser ? (
              <>
                <div className="flex items-center justify-between font-semibold tabular-nums">
                  <span>Available wallet balance</span>
                  <span className="font-mono">{formatBdt(buyerUser.walletBalanceBdt)}</span>
                </div>
                <p className="text-indigo-700">
                  {buyerUser.walletBalanceBdt >= finalAmountBdt
                    ? 'Instant delivery unlocks immediately upon payment.'
                    : 'Balance is below payable total. Top up from Account or pay via TakaPulse.'}
                </p>
              </>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <span>Sign in to pay using your PassDesk wallet.</span>
                <button
                  type="button"
                  onClick={() => navigate({ page: 'account' })}
                  className="underline font-semibold whitespace-nowrap cursor-pointer"
                >
                  Sign in
                </button>
              </div>
            )}
          </div>
        )}

        {/* Compact Promo / Coupon Box */}
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="promo-input"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700"
            >
              <Tag className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
              {t.checkout.promoLabel}
            </label>
            {!appliedCoupon ? (
              <div className="flex items-center gap-1">
                {['WELCOME10', 'AI50'].map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => void handleApplyCoupon(code)}
                    className="rounded-md bg-white border border-slate-200 hover:border-indigo-300 px-1.5 py-0.5 font-mono text-[10px] font-bold text-indigo-700 cursor-pointer transition-colors"
                  >
                    {code}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {appliedCoupon ? (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs">
              <div className="min-w-0">
                <span className="font-mono font-bold text-emerald-800">{appliedCoupon.code}</span>
                <span className="text-emerald-700 ml-1.5">
                  · {appliedCoupon.label} (-{formatBdt(appliedCoupon.discountBdt)})
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAppliedCoupon(null);
                  setCouponInput('');
                  setCouponError(null);
                }}
                aria-label="Remove promo code"
                className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-emerald-800 hover:text-rose-700 cursor-pointer shrink-0"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                {t.checkout.remove}
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <input
                id="promo-input"
                type="text"
                value={couponInput}
                onChange={(e) => {
                  setCouponInput(e.target.value.toUpperCase());
                  setCouponError(null);
                }}
                placeholder={t.checkout.promoPlaceholder}
                className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                disabled={couponBusy || !couponInput.trim()}
                onClick={() => void handleApplyCoupon()}
                className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-xs font-semibold active:scale-[0.97] transition-all cursor-pointer whitespace-nowrap shrink-0"
              >
                {couponBusy ? '...' : t.checkout.apply}
              </button>
            </div>
          )}

          {couponError ? (
            <p className="text-[11px] font-medium text-rose-700">{couponError}</p>
          ) : null}

          {discountBdt > 0 ? (
            <div className="pt-1.5 border-t border-slate-200/80 space-y-1 text-xs tabular-nums">
              <div className="flex justify-between text-slate-500">
                <span>{t.checkout.subtotal}</span>
                <span className="font-mono">{formatBdt(subtotalBdt)}</span>
              </div>
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>{t.checkout.discount}</span>
                <span className="font-mono">-{formatBdt(discountBdt)}</span>
              </div>
              <div className="flex justify-between text-slate-900 font-bold">
                <span>{t.checkout.total}</span>
                <span className="font-mono">{formatBdt(finalAmountBdt)}</span>
              </div>
            </div>
          ) : null}
        </div>

        {/* Essential Buyer & Invite Fields */}
        <div className="space-y-2.5">
          {selectedPlan?.deliveryType === 'invite_slot' ? (
            <div className="space-y-1">
              <label htmlFor="invite-email" className="block text-xs font-semibold text-slate-700">
                {locale === 'bn' ? 'ইনভাইটের জন্য ব্যক্তিগত জিমেইল' : 'Personal Gmail for invite'}
              </label>
              <input
                id="invite-email"
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="you@gmail.com"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label htmlFor="buyer-name" className="block text-xs font-medium text-slate-600">
                {locale === 'bn' ? 'পূর্ণ নাম' : 'Full name'}
              </label>
              <input
                id="buyer-name"
                type="text"
                required
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder="Your name"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="buyer-phone" className="block text-xs font-medium text-slate-600">
                {locale === 'bn' ? 'মোবাইল নম্বর' : 'Mobile number'}
              </label>
              <input
                id="buyer-phone"
                type="tel"
                required
                value={buyerPhone}
                onChange={(e) => setBuyerPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label htmlFor="buyer-email" className="block text-xs font-medium text-slate-600">
                {locale === 'bn' ? 'রিসিপ্ট ইমেইল' : 'Receipt email'}
              </label>
              <input
                id="buyer-email"
                type="email"
                required
                value={buyerEmail}
                onChange={(e) => setBuyerEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            {method !== 'wallet' && method !== 'takapulse' ? (
              <div className="space-y-1">
                <label htmlFor="sender-phone" className="block text-xs font-medium text-slate-600">
                  {locale === 'bn' ? 'সেন্ডার নম্বর (ঐচ্ছিক)' : 'Sender number (optional)'}
                </label>
                <input
                  id="sender-phone"
                  type="tel"
                  value={senderNumber}
                  onChange={(e) => setSenderNumber(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            ) : null}
          </div>
        </div>

        {error ? (
          <p
            role="alert"
            className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2"
          >
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={submitting || !selectedPlan}
          className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 active:scale-[0.98] text-white text-sm font-semibold shadow-sm shadow-indigo-600/20 transition-all cursor-pointer"
        >
          {submitting
            ? locale === 'bn'
              ? 'প্রসেস হচ্ছে...'
              : 'Processing...'
            : method === 'takapulse'
            ? `${t.checkout.payWithTakaPulse} — ${formatBdt(finalAmountBdt)}`
            : method === 'wallet'
            ? `${t.checkout.payWithWallet} — ${formatBdt(finalAmountBdt)}`
            : `${t.checkout.verifySubmit} ${formatBdt(finalAmountBdt)}`}
        </button>

        <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500 pt-0.5">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
          <span>{t.checkout.securityNotice}</span>
        </div>
      </form>
    </div>
  );
}
