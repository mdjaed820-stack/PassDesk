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
      <form
        onSubmit={handleBulkAdd}
        className="pd-card p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-slate-900">
            Bulk-add Stock Vault / Invite Slots
          </h2>
          {selectedPlan ? (
            <span className="text-xs text-slate-500">
              {deliveryLabel(selectedPlan.deliveryType)} · {selectedPlan.effectiveStock} available
            </span>
          ) : null}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6 space-y-1">
            <label htmlFor="vault-plan" className="block text-xs font-medium text-slate-600">
              Product variation
            </label>
            <select
              id="vault-plan"
              value={selectedPlan?.id || ''}
              onChange={(e) => {
                setPlanId(e.target.value);
                setError(null);
              }}
              className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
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
              <label htmlFor="quota-add" className="block text-xs font-medium text-slate-600">
                Invite slots to add
              </label>
              <input
                id="quota-add"
                type="number"
                min={1}
                required
                value={quotaAdd}
                onChange={(e) => setQuotaAdd(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 font-mono text-sm tabular-nums"
              />
            </div>
          ) : (
            <div className="md:col-span-4 space-y-1">
              <label htmlFor="vault-type" className="block text-xs font-medium text-slate-600">
                Entry type
              </label>
              <select
                id="vault-type"
                value={itemType}
                onChange={(e) => setItemType(e.target.value as 'credential' | 'license_key')}
                className="w-full min-h-[42px] px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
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
              className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white text-xs font-semibold cursor-pointer whitespace-nowrap transition-all"
            >
              {busy ? 'Saving...' : 'Add to vault'}
            </button>
          </div>
        </div>

        {selectedPlan?.deliveryType !== 'invite_slot' ? (
          <div className="space-y-1">
            <label htmlFor="vault-lines" className="block text-xs font-medium text-slate-600">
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
              className="w-full px-3 py-2 rounded-lg border border-slate-300 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        ) : null}

        {error ? <p className="text-xs font-medium text-rose-700">{error}</p> : null}
      </form>

      {/* Per-plan inventory summary */}
      <section className="pd-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200">
          <h3 className="font-display text-sm font-bold text-slate-900">Inventory by plan</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Product / Variation</th>
                <th className="px-4 py-2.5 font-semibold">Delivery</th>
                <th className="px-4 py-2.5 font-semibold text-right">Available</th>
                <th className="px-4 py-2.5 font-semibold text-right">Sold</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {planSummary.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 font-medium text-slate-900">
                    {p.productName} <span className="text-slate-500">· {p.label}</span>
                  </td>
                  <td className="px-4 py-2.5 text-slate-600">{deliveryLabel(p.deliveryType)}</td>
                  <td
                    className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums ${
                      p.effectiveStock <= 2 ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {p.effectiveStock}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono text-slate-600 tabular-nums">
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
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-4">
          <h3 className="font-display text-sm font-bold text-slate-900">Vault items</h3>
          <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-md">
            {(['all', 'available', 'sold'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-2.5 py-1 text-xs font-semibold rounded capitalize cursor-pointer ${
                  statusFilter === status ? 'bg-white text-indigo-700 shadow-sm' : 'text-slate-600'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Plan</th>
                <th className="px-4 py-2.5 font-semibold">Credential / Key</th>
                <th className="px-4 py-2.5 font-semibold">Status</th>
                <th className="px-4 py-2.5 font-semibold">Added</th>
                <th className="px-4 py-2.5 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleStock.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-4 py-2.5 text-slate-800 whitespace-nowrap">
                    {item.productName} <span className="text-slate-400">· {item.planLabel}</span>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-slate-700">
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
                  <td className="px-4 py-2.5 font-semibold capitalize text-slate-700">
                    {item.status}
                  </td>
                  <td className="px-4 py-2.5 text-slate-500 tabular-nums whitespace-nowrap">
                    {formatDateShort(item.createdAt)}
                  </td>
                  <td className="px-4 py-2.5 text-right">
                    {item.status !== 'sold' ? (
                      <button
                        type="button"
                        aria-label={`Delete stock item ${item.id}`}
                        onClick={() => void handleDelete(item.id)}
                        className="inline-flex items-center justify-center h-8 w-8 rounded-md text-slate-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : (
                      <span className="text-slate-400">Sold</span>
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
