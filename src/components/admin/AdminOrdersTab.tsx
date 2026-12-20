import { useState } from 'react';
import { apiFetch } from '../../api';
import { useStore } from '../../context/StoreContext';
import type { OrderItem, WarrantyClaimItem } from '../../types';
import {
  formatBdt,
  formatDateShort,
  formatExpiryCountdown,
  fulfillmentStatusLabel,
  paymentMethodLabel,
  paymentStatusLabel,
} from '../../utils/format';
import { CopyButton } from '../MotionPrimitives';
import { ScrollReveal } from '../ScrollReveal';

interface AdminOrdersTabProps {
  orders: OrderItem[];
  warranties: WarrantyClaimItem[];
  onChanged: () => Promise<void>;
}

export function AdminOrdersTab({ orders, warranties, onChanged }: AdminOrdersTabProps) {
  const { adminToken, showNotice, refreshCatalog } = useStore();
  const [filter, setFilter] = useState<'all' | 'pending_trx' | 'pending_invite' | 'active' | 'expiring'>('all');
  const [error, setError] = useState<string | null>(null);
  const [replaceOrderId, setReplaceOrderId] = useState<string | null>(null);
  const [replaceEmail, setReplaceEmail] = useState('');
  const [replaceSecret, setReplaceSecret] = useState('');
  const [replaceNote, setReplaceNote] = useState('Replacement credential issued under warranty.');
  const [busyId, setBusyId] = useState<string | null>(null);

  const runAction = async (id: string, url: string, body?: Record<string, unknown>, message = 'Updated') => {
    if (!adminToken) return;
    setError(null);
    setBusyId(id);
    try {
      await apiFetch(url, {
        method: 'POST',
        token: adminToken,
        body: body ? JSON.stringify(body) : undefined,
      });
      showNotice(message);
      setReplaceOrderId(null);
      setReplaceEmail('');
      setReplaceSecret('');
      await Promise.all([onChanged(), refreshCatalog()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusyId(null);
    }
  };

  const filtered = orders.filter((order) => {
    if (filter === 'pending_trx') return order.paymentStatus === 'pending_verification';
    if (filter === 'pending_invite') return order.fulfillmentStatus === 'pending_invite';
    if (filter === 'active') return order.fulfillmentStatus === 'active';
    if (filter === 'expiring') {
      const exp = formatExpiryCountdown(order.expiresAt);
      return order.paymentStatus === 'paid' && exp.tone !== 'normal';
    }
    return true;
  });

  const openClaims = warranties.filter((w) => w.status === 'open');

  return (
    <div className="space-y-6">
      {/* Open Warranty Claims queue */}
      {openClaims.length > 0 ? (
        <section className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3">
          <h2 className="font-display text-sm font-bold text-amber-900">
            Open warranty claims ({openClaims.length})
          </h2>
          <div className="space-y-2">
            {openClaims.map((claim) => (
              <div
                key={claim.id}
                className="rounded-lg bg-white border border-amber-200 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="font-semibold text-slate-900">
                    {claim.orderNumber} · {claim.productName} ({claim.buyerEmail})
                  </p>
                  <p className="text-slate-600">{claim.reason}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void runAction(
                        claim.id,
                        `/api/admin/orders/${claim.orderId}/replace`,
                        { note: 'Auto-replaced from stock vault' },
                        'Replacement issued from vault'
                      )
                    }
                    className="min-h-[34px] px-3 rounded-md bg-indigo-600 text-white font-semibold cursor-pointer"
                  >
                    Auto-replace
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void runAction(
                        claim.id,
                        `/api/admin/warranties/${claim.id}/decline`,
                        { note: 'Outside coverage guidelines' },
                        'Claim declined'
                      )
                    }
                    className="min-h-[34px] px-3 rounded-md border border-slate-300 bg-white text-slate-700 font-medium cursor-pointer"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Filter Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
        {[
          { id: 'all', label: `All (${orders.length})` },
          {
            id: 'pending_trx',
            label: `Pending TrxID (${orders.filter((o) => o.paymentStatus === 'pending_verification').length})`,
          },
          {
            id: 'pending_invite',
            label: `Pending Invite (${orders.filter((o) => o.fulfillmentStatus === 'pending_invite').length})`,
          },
          {
            id: 'active',
            label: `Active (${orders.filter((o) => o.fulfillmentStatus === 'active').length})`,
          },
          { id: 'expiring', label: 'Expiry alerts' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id as typeof filter)}
            className={`min-h-[36px] px-3 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-all ${
              filter === tab.id ? 'bg-white text-indigo-700 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error ? (
        <p role="alert" className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">
          {error}
        </p>
      ) : null}

      {filtered.length === 0 ? (
        <div className="pd-card px-6 py-10 text-center text-sm text-slate-500">
          No orders in this queue.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((order, idx) => {
            const expiry = formatExpiryCountdown(order.expiresAt);
            const busy = busyId === order.id;

            return (
              <ScrollReveal key={order.id} delayMs={(idx % 6) * 35}>
                <article className="pd-card pd-card-hover p-4 sm:p-5 space-y-3">
                  <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-900">
                          {order.orderNumber}
                        </span>
                        <CopyButton text={order.orderNumber} label="Order #" compact />
                        <span aria-hidden="true">·</span>
                        <span>{paymentMethodLabel(order.paymentMethod)}</span>
                        {order.trxId ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-slate-700">{order.trxId}</span>
                            <CopyButton text={order.trxId} label="TrxID" compact />
                          </>
                        ) : null}
                        <span aria-hidden="true">·</span>
                        <span className="rounded-full bg-slate-100 text-slate-800 px-2 py-0.5 text-[11px] font-semibold">
                          {paymentStatusLabel(order.paymentStatus)}
                        </span>
                        <span className="rounded-full bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/70 px-2 py-0.5 text-[11px] font-semibold">
                          {fulfillmentStatusLabel(order.fulfillmentStatus)}
                        </span>
                        {order.couponCode ? (
                          <span className="rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/70 px-2 py-0.5 text-[11px] font-mono font-semibold">
                            {order.couponCode}
                          </span>
                        ) : null}
                      </div>
                      <h3 className="font-display text-sm sm:text-base font-bold text-slate-900">
                        {order.productName} — {order.planLabel}
                      </h3>
                      <p className="text-xs text-slate-600 tabular-nums">
                        {order.buyerName} · {order.buyerEmail} · {order.buyerPhone} ·{' '}
                        <span className="font-mono font-semibold text-slate-900">
                          {formatBdt(order.amountBdt)}
                        </span>
                      </p>
                      {order.inviteEmail ? (
                        <p className="text-xs text-indigo-700">
                          Invite target: <span className="font-mono">{order.inviteEmail}</span>
                        </p>
                      ) : null}
                    </div>

                  <div className="text-left lg:text-right text-xs tabular-nums shrink-0">
                    <p
                      className={`font-semibold ${
                        expiry.tone === 'warning'
                          ? 'text-amber-700'
                          : expiry.tone === 'expired'
                          ? 'text-rose-700'
                          : 'text-slate-700'
                      }`}
                    >
                      {expiry.label}
                    </p>
                    <p className="text-slate-500">Placed {formatDateShort(order.createdAt)}</p>
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  {order.paymentStatus === 'pending_verification' ? (
                    <>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(
                            order.id,
                            `/api/admin/orders/${order.id}/approve`,
                            undefined,
                            order.deliveryType === 'instant_stock'
                              ? 'Payment approved & stock auto-delivered'
                              : 'Payment approved & moved to Invite Queue'
                          )
                        }
                        className="min-h-[36px] px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white text-xs font-semibold cursor-pointer transition-all"
                      >
                        Approve TrxID
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(
                            order.id,
                            `/api/admin/orders/${order.id}/reject`,
                            undefined,
                            'Order rejected'
                          )
                        }
                        className="min-h-[36px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-rose-50 hover:text-rose-700 active:scale-[0.98] text-xs font-semibold text-slate-700 cursor-pointer transition-all"
                      >
                        Reject
                      </button>
                    </>
                  ) : null}

                  {order.fulfillmentStatus === 'pending_invite' ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runAction(
                          order.id,
                          `/api/admin/orders/${order.id}/complete-invite`,
                          { note: 'Family invitation sent and confirmed active.' },
                          'Marked invite as Active'
                        )
                      }
                      className="min-h-[36px] px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.98] text-white text-xs font-semibold cursor-pointer transition-all"
                    >
                      Confirm invite sent
                    </button>
                  ) : null}

                  {order.paymentStatus === 'paid' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setReplaceOrderId(replaceOrderId === order.id ? null : order.id);
                        setError(null);
                      }}
                      className="min-h-[36px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 active:scale-[0.98] text-xs font-semibold text-slate-700 cursor-pointer transition-all"
                    >
                      Assign replacement
                    </button>
                  ) : null}
                </div>

                {/* Manual / Vault replacement box */}
                {replaceOrderId === order.id ? (
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2.5">
                    <p className="text-xs font-semibold text-slate-800">
                      Leave fields blank to pull next available item from Stock Vault, or paste a
                      replacement below.
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={replaceEmail}
                        onChange={(e) => setReplaceEmail(e.target.value)}
                        placeholder="Replacement email (optional)"
                        className="min-h-[38px] px-3 py-1.5 rounded-md border border-slate-300 bg-white font-mono text-xs"
                      />
                      <input
                        type="text"
                        value={replaceSecret}
                        onChange={(e) => setReplaceSecret(e.target.value)}
                        placeholder="Replacement password / key (optional)"
                        className="min-h-[38px] px-3 py-1.5 rounded-md border border-slate-300 bg-white font-mono text-xs"
                      />
                    </div>
                    <input
                      type="text"
                      value={replaceNote}
                      onChange={(e) => setReplaceNote(e.target.value)}
                      className="w-full min-h-[38px] px-3 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void runAction(
                            order.id,
                            `/api/admin/orders/${order.id}/replace`,
                            {
                              email: replaceEmail.trim(),
                              secret: replaceSecret.trim(),
                              note: replaceNote.trim(),
                            },
                            'Replacement assigned'
                          )
                        }
                        className="min-h-[36px] px-3.5 rounded-md bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Issue replacement
                      </button>
                      <button
                        type="button"
                        onClick={() => setReplaceOrderId(null)}
                        className="min-h-[36px] px-3 rounded-md border border-slate-300 bg-white text-xs font-medium text-slate-700 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : null}
                </article>
              </ScrollReveal>
            );
          })}
        </div>
      )}
    </div>
  );
}
