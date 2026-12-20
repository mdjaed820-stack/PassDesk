import React, { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { apiFetch } from '../../api';
import { useStore } from '../../context/StoreContext';
import type { PlanItem, StockItem } from '../../types';
import { deliveryLabel, formatDateShort } from '../../utils/format';
import { CopyButton } from '../MotionPrimitives';

interface PlanSummary extends PlanItem {
  productName: string;
  soldCount: number;
}

interface AdminStockTabProps {
  stock: StockItem[];
  planSummary: PlanSummary[];
  onChanged: () => Promise<void>;
}

export function AdminStockTab({ stock, planSummary, onChanged }: AdminStockTabProps) {
  const { adminToken, showNotice, refreshCatalog } = useStore();
  const [planId, setPlanId] = useState(planSummary[0]?.id || '');
  const [itemType, setItemType] = useState<'credential' | 'license_key'>('credential');
  const [rawLines, setRawLines] = useState('');
  const [quotaAdd, setQuotaAdd] = useState('10');
  const [statusFilter, setStatusFilter] = useState<'all' | 'available' | 'sold'>('all');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const selectedPlan = planSummary.find((p) => p.id === planId) || planSummary[0];

  const handleBulkAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlan || !adminToken) return;
    setError(null);
    setBusy(true);
    try {
      const payload =
        selectedPlan.deliveryType === 'invite_slot'
          ? { planId: selectedPlan.id, itemType: 'invite_slot', quotaAdd: Number(quotaAdd) }
          : { planId: selectedPlan.id, itemType, rawLines };

      const res = await apiFetch<{ inserted: number }>('/api/admin/stock/bulk', {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify(payload),
      });
      setRawLines('');
      showNotice(
        selectedPlan.deliveryType === 'invite_slot'
          ? `Added ${res.inserted} invite slots`
          : `Added ${res.inserted} vault items`
      );
      await Promise.all([onChanged(), refreshCatalog()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update stock.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!adminToken) return;
    try {
      await apiFetch(`/api/admin/stock/${id}`, { method: 'DELETE', token: adminToken });
      showNotice('Removed stock item');
      await Promise.all([onChanged(), refreshCatalog()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete item.');
    }
  };

  const visibleStock = stock.filter((item) =>
    statusFilter === 'all' ? true : item.status === statusFilter
  );

  return (
    <div className="space-y-6">
      {/* Bulk Add Form */}
      <form onSubmit={handleBulkAdd} className="pd-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-white">
            Bulk-add Stock Vault / Invite Slots
          </h2>
          {selectedPlan ? (
            <span className="text-xs text-zinc-400">
              {deliveryLabel(selectedPlan.deliveryType)} · {selectedPlan.effectiveStock} available
            </span>
          ) : null}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 space-y-1">
            <label htmlFor="vault-plan" className="block text-xs font-medium text-zinc-400">
              Product variation
            </label>
            <select
              id="vault-plan"
              value={selectedPlan?.id || ''}
              onChange={(e) => {
                setPlanId(e.target.value);
                setError(null);
              }}
              className="pd-input min-h-[42px] px-3 py-2 text-sm"
            >
              {planSummary.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.productName} — {p.label} ({p.effectiveStock} left)
                </option>
              ))}
            </select>
          </div>

          {selectedPlan?.deliveryType === 'invite_slot' ? (
            <div className="md:col-span-4 space-y-1">
              <label htmlFor="quota-add" className="block text-xs font-medium text-zinc-400">
                Invite slots to add
              </label>
              <input
                id="quota-add"
                type="number"
                min={1}
                required
                value={quotaAdd}
                onChange={(e) => setQuotaAdd(e.target.value)}
                className="pd-input min-h-[42px] px-3 py-2 font-mono text-sm tabular-nums"
              />
            </div>
          ) : (
            <div className="md:col-span-4 space-y-1">
              <label htmlFor="vault-type" className="block text-xs font-medium text-zinc-400">
                Entry type
              </label>
              <select
                id="vault-type"
                value={itemType}
                onChange={(e) => setItemType(e.target.value as 'credential' | 'license_key')}
                className="pd-input min-h-[42px] px-3 py-2 text-sm"
              >
                <option value="credential">Account (email:password | note)</option>
                <option value="license_key">License key (one key per line)</option>
              </select>
            </div>
          )}

          <div className="md:col-span-2 flex items-end">
            <button
              type="submit"
              disabled={busy || !selectedPlan}
              className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:bg-white/[0.08] disabled:text-zinc-500 active:scale-[0.98] text-white text-xs font-semibold cursor-pointer whitespace-nowrap transition-all"
            >
              {busy ? 'Saving...' : 'Add to vault'}
            </button>
          </div>
        </div>

        {selectedPlan?.deliveryType !== 'invite_slot' ? (
          <div className="space-y-1">
            <label htmlFor="vault-lines" className="block text-xs font-medium text-zinc-400">
              Paste one item per line
            </label>
            <textarea
              id="vault-lines"
              rows={4}
              required
              value={rawLines}
              onChange={(e) => setRawLines(e.target.value)}
              placeholder={
                itemType === 'license_key'
                  ? 'W11PR-XXXXX-YYYYY-ZZZZZ-00001\nW11PR-XXXXX-YYYYY-ZZZZZ-00002'
                  : 'slot01@example.com:Pass#1234 | Profile 1\nslot02@example.com:Pass#5678 | Profile 2'
              }
              className="pd-input px-3 py-2 font-mono text-xs"
            />
          </div>
        ) : null}

        {error ? <p className="text-xs font-medium text-rose-400">{error}</p> : null}
      </form>

      {/* Per-plan inventory summary */}
      <section className="pd-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/10">
          <h3 className="font-display text-sm font-bold text-white">Inventory by plan</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/[0.03] text-zinc-400 border-b border-white/10">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Product / Variation</th>
                <th className="px-4 py-2.5 font-semibold">Delivery</th>
                <th className="px-4 py-2.5 font-semibold text-right">Available</th>
                <th className="px-4 py-2.5 font-semibold text-right">Sold</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {planSummary.map((p) => (
                <tr key={p.id} className="hover:bg-white/[0.03] transition-colors">
                  <td className="px-4 py-2.5 font-medium text-zinc-100">
                    {p.productName} <span className="text-zinc-400">· {p.label}</span>
                  </td>
                  <td className="px-4 py-2.5 text-zinc-400">{deliveryLabel(p.deliveryType)}</td>
                  <td
                    className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums ${
                      p.effectiveStock <= 2 ? 'text-amber-300' : 'text-emerald-300'
                    }`}
                  >
                    {p.effectiveStock}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-zinc-400 tabular-nums">
                    {p.soldCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Raw Stock Items Table */}
      <section className="pd-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-4">
          <h3 className="font-display text-sm font-bold text-white">Vault items</h3>
          <div className="flex items-center gap-1 p-0.5 bg-white/[0.05] border border-white/10 rounded-lg">
            {(['all', 'available', 'sold'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md capitalize cursor-pointer transition-colors ${
                  statusFilter === status
                    ? 'bg-indigo-600 text-white'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white/[0.03] text-zinc-400 border-b border-white/10">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Plan</th>
                <th className="px-4 py-2.5 font-semibold">Credential / Key</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
                <th className="px-4 py-2.5 font-semibold">Added</th>
                <th className="px-4 py-2.5 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {visibleStock.map((item) => (
                <tr key={item.id} className="hover:bg-white/[0.03] transition-colors">
                  <td className="px-4 py-2.5 text-zinc-200 whitespace-nowrap">
                    {item.productName} <span className="text-zinc-500">· {item.planLabel}</span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-zinc-300">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate max-w-[240px]">
                        {item.payloadEmail ? `${item.payloadEmail} : ` : ''}
                        {item.payloadSecret}
                      </span>
                      <CopyButton
                        text={item.payloadEmail ? `${item.payloadEmail}:${item.payloadSecret}` : item.payloadSecret}
                        label="Vault entry"
                        compact
                      />
                    </div>
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                        item.status === 'available'
                          ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                          : 'bg-white/[0.08] text-zinc-400 ring-1 ring-white/10'
                      }`}
                    >
                      {item.status}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-zinc-400 tabular-nums whitespace-nowrap">
                    {formatDateShort(item.createdAt)}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {item.status !== 'sold' ? (
                      <button
                        type="button"
                        aria-label={`Delete stock item ${item.id}`}
                        onClick={() => void handleDelete(item.id)}
                        className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-zinc-400 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : (
                      <span className="text-zinc-500">Sold</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
