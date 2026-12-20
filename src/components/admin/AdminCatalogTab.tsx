import React, { useState } from 'react';
import { apiFetch } from '../../api';
import { useStore } from '../../context/StoreContext';
import type { DeliveryType, ProductCategory, ProductItem } from '../../types';
import { categoryLabel, deliveryLabel, formatBdt } from '../../utils/format';
import { ScrollReveal } from '../ScrollReveal';

interface AdminCatalogTabProps {
  products: ProductItem[];
  onChanged: () => Promise<void>;
}

export function AdminCatalogTab({ products, onChanged }: AdminCatalogTabProps) {
  const { adminToken, showNotice, refreshCatalog } = useStore();
  const [name, setName] = useState('');
  const [tagline, setTagline] = useState('');
  const [category, setCategory] = useState<ProductCategory>('ai');
  const [deliveryType, setDeliveryType] = useState<DeliveryType>('instant_stock');
  const [durationMonths, setDurationMonths] = useState('1');
  const [priceBdt, setPriceBdt] = useState('490');
  const [warrantyDays, setWarrantyDays] = useState('30');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState('');
  const [editDuration, setEditDuration] = useState('');
  const [editWarranty, setEditWarranty] = useState('');

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setError(null);
    setBusy(true);
    try {
      await apiFetch('/api/admin/products', {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({
          name: name.trim(),
          tagline: tagline.trim(),
          category,
          deliveryType,
          durationMonths: Number(durationMonths),
          priceBdt: Number(priceBdt),
          warrantyDays: Number(warrantyDays),
          warrantyLabel: `${warrantyDays}-day warranty`,
        }),
      });
      setName('');
      setTagline('');
      showNotice('Product added to catalog');
      await Promise.all([onChanged(), refreshCatalog()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create product.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (product: ProductItem) => {
    if (!adminToken) return;
    await apiFetch(`/api/admin/products/${product.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: JSON.stringify({ active: !product.active }),
    });
    showNotice(product.active ? 'Product hidden from store' : 'Product published');
    await Promise.all([onChanged(), refreshCatalog()]);
  };

  const handleSavePlan = async (planId: string) => {
    if (!adminToken) return;
    await apiFetch(`/api/admin/plans/${planId}`, {
      method: 'PATCH',
      token: adminToken,
      body: JSON.stringify({
        priceBdt: Number(editPrice),
        durationMonths: Number(editDuration),
        warrantyDays: Number(editWarranty),
      }),
    });
    setEditingPlanId(null);
    showNotice('Plan pricing updated');
    await Promise.all([onChanged(), refreshCatalog()]);
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreateProduct}
        className="pd-card p-5 space-y-4"
      >
        <h2 className="font-display text-base font-bold text-slate-900">
          Create new subscription product
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label htmlFor="cat-name" className="block text-xs font-medium text-slate-600">
              Product name
            </label>
            <input
              id="cat-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Claude Pro — Shared Seat"
              className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div className="space-y-1 sm:col-span-2">
            <label htmlFor="cat-tag" className="block text-xs font-medium text-slate-600">
              Short description
            </label>
            <input
              id="cat-tag"
              type="text"
              required
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="Fast verified access with full replacement warranty"
              className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="cat-group" className="block text-xs font-medium text-slate-600">
              Category
            </label>
            <select
              id="cat-group"
              value={category}
              onChange={(e) => setCategory(e.target.value as ProductCategory)}
              className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="ai">AI Plans</option>
              <option value="ott">OTT &amp; Streaming</option>
              <option value="saas">SaaS Tools</option>
              <option value="license">License Keys</option>
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="cat-del" className="block text-xs font-medium text-slate-600">
              Delivery type
            </label>
            <select
              id="cat-del"
              value={deliveryType}
              onChange={(e) => setDeliveryType(e.target.value as DeliveryType)}
              className="w-full min-h-[40px] px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white"
            >
              <option value="instant_stock">Instant Delivery (Stock Vault)</option>
              <option value="invite_slot">Gmail Invite (Buyer email)</option>
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1">
              <label htmlFor="cat-price" className="block text-xs font-medium text-slate-600">
                Price ৳
              </label>
              <input
                id="cat-price"
                type="number"
                min={10}
                required
                value={priceBdt}
                onChange={(e) => setPriceBdt(e.target.value)}
                className="w-full min-h-[40px] px-2.5 py-2 rounded-lg border border-slate-300 font-mono text-xs tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="cat-dur" className="block text-xs font-medium text-slate-600">
                Months
              </label>
              <input
                id="cat-dur"
                type="number"
                min={1}
                required
                value={durationMonths}
                onChange={(e) => setDurationMonths(e.target.value)}
                className="w-full min-h-[40px] px-2.5 py-2 rounded-lg border border-slate-300 font-mono text-xs tabular-nums"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="cat-war" className="block text-xs font-medium text-slate-600">
                Warranty d
              </label>
              <input
                id="cat-war"
                type="number"
                min={1}
                required
                value={warrantyDays}
                onChange={(e) => setWarrantyDays(e.target.value)}
                className="w-full min-h-[40px] px-2.5 py-2 rounded-lg border border-slate-300 font-mono text-xs tabular-nums"
              />
            </div>
          </div>
        </div>
        {error ? <p className="text-xs text-rose-700 font-medium">{error}</p> : null}
        <button
          type="submit"
          disabled={busy}
          className="min-h-[42px] px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white text-xs font-semibold cursor-pointer transition-all"
        >
          {busy ? 'Creating...' : 'Publish product'}
        </button>
      </form>

      {/* Existing Catalog Table */}
      <div className="space-y-3">
        {products.map((product, idx) => (
          <ScrollReveal key={product.id} delayMs={(idx % 6) * 35}>
            <div className="pd-card pd-card-hover p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-xs text-slate-500">
                  {categoryLabel(product.category)} · {deliveryLabel(product.deliveryType)} ·{' '}
                  {product.warrantyLabel}
                </p>
                <h3 className="font-display text-sm font-bold text-slate-900">{product.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => void handleToggleActive(product)}
                className={`min-h-[34px] px-3 rounded-md border text-xs font-semibold cursor-pointer self-start sm:self-auto ${
                  product.active
                    ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    : 'border-indigo-300 bg-indigo-50 text-indigo-700'
                }`}
              >
                {product.active ? 'Hide' : 'Publish'}
              </button>
            </div>

            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {product.plans.map((plan) => {
                const isEditing = editingPlanId === plan.id;
                return (
                  <div
                    key={plan.id}
                    className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 text-slate-700">
                      <span className="font-semibold text-slate-900">{plan.label}</span>
                      <span aria-hidden="true">·</span>
                      <span>{plan.durationLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{plan.warrantyDays}d warranty</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{plan.effectiveStock} available</span>
                    </div>

                    {isEditing ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          aria-label="Edit price BDT"
                          value={editPrice}
                          onChange={(e) => setEditPrice(e.target.value)}
                          className="w-20 min-h-[32px] px-2 rounded border border-slate-300 font-mono text-xs"
                        />
                        <input
                          type="number"
                          aria-label="Edit duration months"
                          value={editDuration}
                          onChange={(e) => setEditDuration(e.target.value)}
                          className="w-14 min-h-[32px] px-2 rounded border border-slate-300 font-mono text-xs"
                        />
                        <input
                          type="number"
                          aria-label="Edit warranty days"
                          value={editWarranty}
                          onChange={(e) => setEditWarranty(e.target.value)}
                          className="w-16 min-h-[32px] px-2 rounded border border-slate-300 font-mono text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => void handleSavePlan(plan.id)}
                          className="min-h-[32px] px-2.5 rounded bg-indigo-600 text-white font-semibold cursor-pointer"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingPlanId(null)}
                          className="min-h-[32px] px-2 rounded border border-slate-300 bg-white text-slate-600 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-3 tabular-nums">
                        <span className="font-mono font-bold text-slate-900">
                          {formatBdt(plan.priceBdt)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPlanId(plan.id);
                            setEditPrice(String(plan.priceBdt));
                            setEditDuration(String(plan.durationMonths));
                            setEditWarranty(String(plan.warrantyDays));
                          }}
                          className="font-semibold text-indigo-700 hover:underline cursor-pointer"
                        >
                          Edit pricing
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            </div>
          </ScrollReveal>
        ))}
      </div>
    </div>
  );
}
