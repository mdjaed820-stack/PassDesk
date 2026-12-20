import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ArrowUpCircle,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { apiFetch } from '../../api';
import { useStore } from '../../context/StoreContext';
import type { AdminUpdateStatus } from '../../types';

function formatVersion(version: string): string {
  const clean = version.trim();
  if (!clean) return 'v1.0.0';
  return clean.startsWith('v') || clean.startsWith('V') ? clean : `v${clean}`;
}

export function AdminUpdateBanner() {
  const { adminToken, showNotice } = useStore();
  const [status, setStatus] = useState<AdminUpdateStatus | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [updated, setUpdated] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!adminToken) return;
    let cancelled = false;

    apiFetch<AdminUpdateStatus>('/api/admin/check-update', { token: adminToken })
      .then((res) => {
        if (!cancelled) {
          setStatus(res);
          setDismissed(false);
        }
      })
      .catch(() => {
        // Stay silent when release check is unavailable
      });

    return () => {
      cancelled = true;
    };
  }, [adminToken]);

  if (!status || !status.update_available || dismissed) {
    return null;
  }

  const handleTriggerUpdate = async () => {
    if (!adminToken || updating || updated) return;
    setError(null);
    setUpdating(true);
    try {
      await apiFetch('/api/admin/trigger-update', {
        method: 'POST',
        token: adminToken,
        body: JSON.stringify({ target_version: status.latest_version }),
      });
      setUpdated(true);
      showNotice('Update started — your data stays completely safe.', 'success');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not start the update right now. Please try again shortly.'
      );
    } finally {
      setUpdating(false);
    }
  };

  return (
    <section
      role="status"
      aria-live="polite"
      className={`pd-card relative overflow-hidden p-4 sm:p-5 animate-fade-in transition-all ${
        updated
          ? 'border-emerald-200 bg-gradient-to-r from-emerald-50/90 via-white to-teal-50/60'
          : 'border-indigo-200 bg-gradient-to-r from-indigo-50/90 via-white to-violet-50/70'
      }`}
    >
      <div
        className={`absolute inset-y-0 left-0 w-1 ${
          updated ? 'bg-emerald-500' : 'bg-gradient-to-b from-indigo-500 to-violet-600'
        }`}
        aria-hidden="true"
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pl-2">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ring-1 ${
              updated
                ? 'bg-emerald-100 text-emerald-700 ring-emerald-200'
                : 'bg-indigo-100 text-indigo-700 ring-indigo-200'
            }`}
          >
            {updated ? (
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            ) : updating ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              <ArrowUpCircle className="h-5 w-5" aria-hidden="true" />
            )}
          </div>

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${
                  updated
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-indigo-600 text-white'
                }`}
              >
                {updated ? 'Update Started' : 'Update Available'}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/90 text-slate-800 ring-1 ring-slate-200 px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums">
                <span>{formatVersion(status.current_version)}</span>
                <ArrowRight className="h-3 w-3 text-indigo-600" aria-hidden="true" />
                <span className="text-indigo-700">{formatVersion(status.latest_version)}</span>
              </span>
            </div>

            {updating ? (
              <p className="text-xs sm:text-sm font-medium text-indigo-900">
                Updating your site... Your data stays completely safe
              </p>
            ) : updated ? (
              <p className="text-xs sm:text-sm font-medium text-emerald-900">
                Updating your site... Your data stays completely safe. This page will reflect the latest version shortly.
              </p>
            ) : (
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                {status.release_notes ||
                  'A new version with improvements and polish is ready to install with one click.'}
              </p>
            )}

            {error ? (
              <p role="alert" className="text-xs font-medium text-rose-700 pt-0.5">
                {error}
              </p>
            ) : (
              <p className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
                <span>Your orders, customers, and settings remain completely safe during updates.</span>
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 sm:self-center">
          {!updated ? (
            <button
              type="button"
              disabled={updating}
              onClick={() => void handleTriggerUpdate()}
              className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-400 active:scale-[0.98] text-white text-xs font-semibold shadow-sm shadow-indigo-600/20 cursor-pointer disabled:cursor-wait transition-all whitespace-nowrap"
            >
              {updating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                  <span>Updating...</span>
                </>
              ) : (
                <span>Update Now</span>
              )}
            </button>
          ) : null}

          {!updating ? (
            <button
              type="button"
              aria-label="Dismiss update banner"
              onClick={() => setDismissed(true)}
              className="inline-flex items-center justify-center h-9 w-9 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer transition-colors"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
