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
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
        >
          {error}
        </div>
      ) : null}

      {/* Open Claims Queue */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-slate-900">
            Open Warranty Claims ({openClaims.length})
          </h2>
          <span className="text-xs text-slate-500">
            Issue a 1-click replacement from vault stock or mark resolved
          </span>
        </div>

        {openClaims.length === 0 ? (
          <div className="pd-card px-6 py-10 text-center space-y-2">
            <div className="mx-auto h-11 w-11 rounded-2xl bg-emerald-50 text-emerald-600 ring-8 ring-emerald-50/50 flex items-center justify-center">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            </div>
            <p className="text-sm font-semibold text-slate-900">All warranty claims are cleared</p>
            <p className="text-xs text-slate-500">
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
                  <article className="pd-card p-4 sm:p-5 space-y-3.5 border-amber-200/80">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="font-mono font-bold text-slate-900">
                            {claim.orderNumber || claim.orderId}
                          </span>
                          {claim.orderNumber ? (
                            <CopyButton text={claim.orderNumber} label="Order #" compact />
                          ) : null}
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-800 ring-1 ring-amber-200 px-2.5 py-0.5 text-[11px] font-semibold">
                            <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                            {warrantyIssueLabel(claim.issueType, 'en')}
                          </span>
                          <span className="rounded-full bg-slate-100 text-slate-700 px-2 py-0.5 text-[11px] font-medium tabular-nums">
                            Stock ready: {claim.availableStock ?? 0}
                          </span>
                        </div>
                        <h3 className="font-display text-sm sm:text-base font-bold text-slate-900">
                          {claim.productName}{' '}
                          {claim.planLabel ? (
                            <span className="font-normal text-slate-500">({claim.planLabel})</span>
                          ) : null}
                        </h3>
                        <p className="text-xs text-slate-600">
                          Buyer: <span className="font-mono text-slate-800">{claim.buyerEmail}</span> ·{' '}
                          {formatDateShort(claim.createdAt)}
                        </p>
                        <p className="text-xs sm:text-sm text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2 mt-1">
                          “{claim.reason}”
                        </p>
                      </div>

                      <div className="flex flex-wrap sm:flex-col items-stretch gap-2 shrink-0 sm:w-52">
                        <button
                          type="button"
                          disabled={busyId === claim.id || !hasStock}
                          onClick={() => void handleAutoReplace(claim)}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-500 active:scale-[0.98] text-white text-xs font-semibold cursor-pointer disabled:cursor-not-allowed transition-all whitespace-nowrap"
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
                          className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                        >
                          {isManualOpen ? 'Close Manual Key' : 'Paste Custom Key'}
                        </button>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === claim.id}
                            onClick={() => void handleResolve(claim)}
                            className="flex-1 inline-flex items-center justify-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 ring-1 ring-emerald-200 text-xs font-semibold cursor-pointer transition-colors"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Resolved
                          </button>
                          <button
                            type="button"
                            disabled={busyId === claim.id}
                            onClick={() => void handleDecline(claim)}
                            className="inline-flex items-center justify-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 ring-1 ring-rose-200 text-xs font-semibold cursor-pointer transition-colors"
                          >
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            Decline
                          </button>
                        </div>
                      </div>
                    </div>

                    {isManualOpen ? (
                      <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                        <div className="space-y-1">
                          <label className="block text-[11px] font-medium text-slate-600">
                            Account email (optional)
                          </label>
                          <input
                            type="text"
                            value={manualEmail}
                            onChange={(e) => setManualEmail(e.target.value)}
                            placeholder="slot@passdesk.store"
                            className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="block text-[11px] font-medium text-slate-600">
                            Replacement key / password
                          </label>
                          <input
                            type="text"
                            value={manualSecret}
                            onChange={(e) => setManualSecret(e.target.value)}
                            placeholder="NEW-KEY-OR-PASS"
                            className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                          />
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={manualNote}
                            onChange={(e) => setManualNote(e.target.value)}
                            placeholder="Note for buyer"
                            className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
                          />
                          <button
                            type="button"
                            disabled={busyId === claim.id || !manualSecret.trim()}
                            onClick={() => void handleManualReplace(claim)}
                            className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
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
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Resolved &amp; Past Claims ({closedClaims.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Order</th>
                  <th className="px-4 py-2.5 font-semibold">Buyer</th>
                  <th className="px-4 py-2.5 font-semibold">Issue</th>
                  <th className="px-4 py-2.5 font-semibold">Resolution</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {closedClaims.map((claim) => (
                  <tr key={claim.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-800 whitespace-nowrap">
                      {claim.orderNumber}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{claim.buyerEmail}</td>
                    <td className="px-4 py-2.5 text-slate-700 whitespace-nowrap">
                      {warrantyIssueLabel(claim.issueType, 'en')}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 max-w-xs truncate">
                      {claim.resolutionNote || claim.reason}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold capitalize ${
                          claim.status === 'replaced' || claim.status === 'resolved'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-rose-50 text-rose-700'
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
