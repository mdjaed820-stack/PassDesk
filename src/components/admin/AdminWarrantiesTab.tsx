import { useState } from 'react';
import { CheckCircle2, KeyRound, ShieldAlert, XCircle } from 'lucide-react';
import { apiFetch } from '../../api';
import { useStore } from '../../context/StoreContext';
import { warrantyIssueLabel } from '../../i18n';
import type { WarrantyClaimItem } from '../../types';
import { formatDateShort } from '../../utils/format';
import { CopyButton } from '../MotionPrimitives';
import { ScrollReveal } from '../ScrollReveal';

interface AdminWarrantiesTabProps {
  warranties: WarrantyClaimItem[];
  onChanged: () => Promise<void>;
}

export function AdminWarrantiesTab({ warranties, onChanged }: AdminWarrantiesTabProps) {
  const { adminToken, showNotice } = useStore();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [manualClaimId, setManualClaimId] = useState<string | null>(null);
  const [manualEmail, setManualEmail] = useState('');
  const [manualSecret, setManualSecret] = useState('');
  const [manualNote, setManualNote] = useState('Replacement issued via Warranty Portal.');

  const openClaims = warranties.filter((w) => w.status === 'open');
  const closedClaims = warranties.filter((w) => w.status !== 'open');

  const handleAutoReplace = async (claim: WarrantyClaimItem) => {
    if (!adminToken) return;
    setError(null);
    setBusyId(claim.id);
    try {
      await apiFetch(`/api/admin/orders/${claim.orderId}/replace`, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          note: `Auto-replaced from stock for ${warrantyIssueLabel(claim.issueType, 'en')}.`,
        }),
      });
      showNotice(`1-click replacement issued for ${claim.orderNumber}`, 'success');
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to replace from stock.');
    } finally {
      setBusyId(null);
    }
  };

  const handleManualReplace = async (claim: WarrantyClaimItem) => {
    if (!adminToken || !manualSecret.trim()) return;
    setError(null);
    setBusyId(claim.id);
    try {
      await apiFetch(`/api/admin/orders/${claim.orderId}/replace`, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          email: manualEmail.trim() || undefined,
          secret: manualSecret.trim(),
          note: manualNote.trim() || 'Manual replacement issued.',
        }),
      });
      setManualClaimId(null);
      setManualEmail('');
      setManualSecret('');
      showNotice(`Manual replacement sent for ${claim.orderNumber}`, 'success');
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send manual replacement.');
    } finally {
      setBusyId(null);
    }
  };

  const handleResolve = async (claim: WarrantyClaimItem) => {
    if (!adminToken) return;
    setError(null);
    setBusyId(claim.id);
    try {
      await apiFetch(`/api/admin/warranties/${claim.id}/resolve`, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ note: 'Resolved and confirmed active by support.' }),
      });
      showNotice(`Claim on ${claim.orderNumber} marked resolved`, 'success');
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to mark resolved.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDecline = async (claim: WarrantyClaimItem) => {
    if (!adminToken) return;
    setError(null);
    setBusyId(claim.id);
    try {
      await apiFetch(`/api/admin/warranties/${claim.id}/decline`, {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ note: 'Outside warranty terms or verified working.' }),
      });
      showNotice(`Claim on ${claim.orderNumber} declined`);
      await onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to decline claim.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/15 px-4 py-3 text-xs font-medium text-rose-300"
        >
          {error}
        </div>
      ) : null}

      {/* Open Claims Queue */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-white">
            Open Warranty Claims ({openClaims.length})
          </h2>
          <span className="text-xs text-zinc-400">
            Issue a 1-click replacement from vault stock or mark resolved
          </span>
        </div>

        {openClaims.length === 0 ? (
          <div className="pd-card px-6 py-10 text-center space-y-2">
            <div className="mx-auto h-11 w-11 rounded-2xl bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30 flex items-center justify-center">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold text-white">All warranty claims are cleared</p>
            <p className="text-xs text-zinc-400">
              New buyer replacement requests submitted from My Orders appear here instantly.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {openClaims.map((claim, idx) => {
              const hasStock = (claim.availableStock || 0) > 0;
              const isManualOpen = manualClaimId === claim.id;

              return (
                <ScrollReveal key={claim.id} delayMs={idx * 40}>
                  <article className="pd-card p-4 sm:p-5 space-y-3.5 border-amber-500/30">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="font-mono font-bold text-white">
                            {claim.orderNumber || claim.orderId}
                          </span>
                          {claim.orderNumber ? (
                            <CopyButton text={claim.orderNumber} label="Order #" compact />
                          ) : null}
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30 px-2.5 py-0.5 text-[11px] font-semibold">
                            <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                            {warrantyIssueLabel(claim.issueType, 'en')}
                          </span>
                          <span className="rounded-full bg-white/[0.08] text-zinc-300 px-2 py-0.5 text-[11px] font-medium tabular-nums">
                            Stock ready: {claim.availableStock ?? 0}
                          </span>
                        </div>
                        <h3 className="font-display text-sm sm:text-base font-bold text-white">
                          {claim.productName}{' '}
                          {claim.planLabel ? (
                            <span className="font-normal text-zinc-400">({claim.planLabel})</span>
                          ) : null}
                        </h3>
                        <p className="text-xs text-zinc-400">
                          Buyer: <span className="font-mono text-zinc-200">{claim.buyerEmail}</span> ·{' '}
                          {formatDateShort(claim.createdAt)}
                        </p>
                        <p className="text-xs sm:text-sm text-zinc-200 bg-white/[0.03] border border-white/10 rounded-xl px-3 py-2 mt-1">
                          “{claim.reason}”
                        </p>
                      </div>

                      <div className="flex flex-wrap sm:flex-col items-stretch gap-2 shrink-0 sm:w-52">
                        <button
                          type="button"
                          disabled={busyId === claim.id || !hasStock}
                          onClick={() => void handleAutoReplace(claim)}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:bg-white/[0.08] disabled:text-zinc-500 active:scale-[0.98] text-white text-xs font-semibold cursor-pointer disabled:cursor-not-allowed transition-all whitespace-nowrap"
                        >
                          <KeyRound className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          {hasStock ? '1-Click Replace Stock' : 'No Vault Stock'}
                        </button>
                        <button
                          type="button"
                          disabled={busyId === claim.id}
                          onClick={() => {
                            setManualClaimId(isManualOpen ? null : claim.id);
                            setManualEmail('');
                            setManualSecret('');
                          }}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl border border-white/15 bg-white/[0.04] hover:bg-white/[0.09] text-xs font-semibold text-zinc-200 cursor-pointer whitespace-nowrap transition-colors"
                        >
                          {isManualOpen ? 'Close Manual Key' : 'Paste Custom Key'}
                        </button>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === claim.id}
                            onClick={() => void handleResolve(claim)}
                            className="flex-1 inline-flex items-center justify-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-500/30 text-xs font-semibold cursor-pointer transition-colors"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Resolved
                          </button>
                          <button
                            type="button"
                            disabled={busyId === claim.id}
                            onClick={() => void handleDecline(claim)}
                            className="inline-flex items-center justify-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 ring-1 ring-rose-500/30 text-xs font-semibold cursor-pointer transition-colors"
                          >
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            Decline
                          </button>
                        </div>
                      </div>
                    </div>

                    {isManualOpen ? (
                      <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                        <div className="space-y-1">
                          <label className="block text-[11px] font-medium text-zinc-400">
                            Account email (optional)
                          </label>
                          <input
                            type="text"
                            value={manualEmail}
                            onChange={(e) => setManualEmail(e.target.value)}
                            placeholder="slot@passdesk.store"
                            className="pd-input min-h-[38px] px-3 py-1.5 font-mono text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[11px] font-medium text-zinc-400">
                            Replacement key / password
                          </label>
                          <input
                            type="text"
                            value={manualSecret}
                            onChange={(e) => setManualSecret(e.target.value)}
                            placeholder="NEW-KEY-OR-PASS"
                            className="pd-input min-h-[38px] px-3 py-1.5 font-mono text-xs"
                          />
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={manualNote}
                            onChange={(e) => setManualNote(e.target.value)}
                            placeholder="Note for buyer"
                            className="pd-input flex-1 min-h-[38px] px-3 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            disabled={busyId === claim.id || !manualSecret.trim()}
                            onClick={() => void handleManualReplace(claim)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:bg-white/[0.08] disabled:text-zinc-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
                          >
                            Send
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
      </section>

      {/* Resolved / History Table */}
      {closedClaims.length > 0 ? (
        <section className="pd-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-white/10">
            <h3 className="font-display text-sm font-bold text-white">
              Resolved &amp; Past Claims ({closedClaims.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-white/[0.03] text-zinc-400 border-b border-white/10">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Order</th>
                  <th className="px-4 py-2.5 font-semibold">Buyer</th>
                  <th className="px-4 py-2.5 font-semibold">Issue</th>
                  <th className="px-4 py-2.5 font-semibold">Resolution</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {closedClaims.map((claim) => (
                  <tr key={claim.id} className="hover:bg-white/[0.03] transition-colors">
                    <td className="px-4 py-2.5 font-mono font-semibold text-white whitespace-nowrap">
                      {claim.orderNumber}
                    </td>
                    <td className="px-4 py-2.5 text-zinc-300">{claim.buyerEmail}</td>
                    <td className="px-4 py-2.5 text-zinc-300 whitespace-nowrap">
                      {warrantyIssueLabel(claim.issueType, 'en')}
                    </td>
                    <td className="px-4 py-2.5 text-zinc-400 max-w-xs truncate">
                      {claim.resolutionNote || claim.reason}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                          claim.status === 'replaced' || claim.status === 'resolved'
                            ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                            : 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-500/30'
                        }`}
                      >
                        {claim.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
