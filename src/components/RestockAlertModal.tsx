import React, { useState } from 'react';
import { Bell, CheckCircle2, X } from 'lucide-react';
import { apiFetch } from '../api';
import { useStore } from '../context/StoreContext';
import { COPY } from '../i18n';

interface RestockAlertModalProps {
  productId: string;
  planId?: string;
  productName: string;
  onClose: () => void;
  onSubscribed: (productId: string) => void;
}

export function RestockAlertModal({
  productId,
  planId,
  productName,
  onClose,
  onSubscribed,
}: RestockAlertModalProps) {
  const { buyerUser, locale, showNotice } = useStore();
  const t = COPY[locale];
  const [email, setEmail] = useState(buyerUser?.email || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await apiFetch('/api/stock-alerts', {
        method: 'POST',
        body: JSON.stringify({
          productId,
          planId: planId || null,
          email: email.trim(),
        }),
      });
      setDone(true);
      onSubscribed(productId);
      showNotice(t.restock.success, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save alert.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="restock-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-white/12 bg-[#0f111a] p-5 sm:p-6 shadow-2xl shadow-black/70 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-400/30 flex items-center justify-center shrink-0">
              <Bell className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="restock-modal-title"
                className="font-display text-base font-bold text-white"
              >
                {t.restock.title}
              </h2>
              <p className="text-xs text-zinc-400 line-clamp-1">{productName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close restock alert dialog"
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-zinc-400 hover:bg-white/[0.08] hover:text-white cursor-pointer transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {done ? (
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-4 space-y-3">
            <div className="flex items-start gap-2.5 text-emerald-200">
              <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
              <p className="text-xs sm:text-sm font-medium leading-relaxed">{t.restock.success}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer active:scale-[0.98] transition-all"
            >
              {locale === 'bn' ? 'ঠিক আছে' : 'Done'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">{t.restock.subtitle}</p>
            <div className="space-y-1">
              <label htmlFor="restock-email" className="block text-xs font-semibold text-zinc-300">
                {locale === 'bn' ? 'আপনার ইমেইল' : 'Your email address'}
              </label>
              <input
                id="restock-email"
                type="email"
                required
                autoFocus
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t.restock.placeholder}
                className="pd-input min-h-[42px] px-3 py-2 text-sm"
              />
            </div>
            {error ? (
              <p role="alert" className="text-xs font-medium text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg px-3 py-2">
                {error}
              </p>
            ) : null}
            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={busy}
                className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-600/40 text-white text-xs font-semibold cursor-pointer active:scale-[0.98] transition-all"
              >
                {busy ? '...' : t.restock.submit}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] text-xs font-semibold text-zinc-200 cursor-pointer"
              >
                {locale === 'bn' ? 'বাতিল' : 'Cancel'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
