import React, { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { apiFetch } from '../../api';
import { useStore } from '../../context/StoreContext';
import type { AuthUser } from '../../types';

export function AdminAuthGate({ onAuthenticated }: { onAuthenticated: () => void }) {
  const { setAdminSession, showNotice } = useStore();
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [envLocked, setEnvLocked] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiFetch<{ configured: boolean; envLocked: boolean }>('/api/admin/status')
      .then((res) => {
        setConfigured(res.configured);
        setEnvLocked(res.envLocked);
      })
      .catch(() => setConfigured(true));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!configured && passcode !== confirmPasscode) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const path = configured ? '/api/admin/login' : '/api/admin/claim';
      const data = await apiFetch<{ token: string; user: AuthUser }>(path, {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      setAdminSession(data.token, data.user);
      setPasscode('');
      setConfirmPasscode('');
      showNotice(configured ? 'Admin session unlocked' : 'Admin password saved');
      onAuthenticated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to unlock admin workspace.');
    } finally {
      setBusy(false);
    }
  };

  if (configured === null) {
    return (
      <div className="max-w-md mx-auto px-4 pt-14">
        <div className="h-56 rounded-2xl pd-skeleton border border-white/10" />
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto px-4 pt-10 sm:pt-14 space-y-5">
      <div className="text-center space-y-2">
        <div className="inline-flex items-center justify-center h-12 w-12 rounded-2xl bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/30 mx-auto">
          <Lock className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-white">
          {configured ? 'Admin Sign In' : 'First-Run Admin Setup'}
        </h1>
        <p className="text-sm text-zinc-400">
          {configured
            ? 'Enter your admin passcode to manage stock, verify TrxID orders, and edit pricing.'
            : 'No admin passcode is set yet. Create an 8+ character password to claim this store admin workspace.'}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="pd-card p-5 sm:p-6 space-y-4">
        <div className="space-y-1">
          <label htmlFor="admin-pass" className="block text-xs font-semibold text-zinc-300">
            {configured ? 'Admin password' : 'New admin password'}
          </label>
          <input
            id="admin-pass"
            type="password"
            required
            minLength={configured ? 1 : 8}
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            placeholder={configured ? 'Enter passcode' : 'Minimum 8 characters'}
            className="pd-input min-h-[42px] px-3 py-2 text-sm"
          />
        </div>

        {!configured ? (
          <div className="space-y-1">
            <label htmlFor="admin-pass-confirm" className="block text-xs font-semibold text-zinc-300">
              Confirm password
            </label>
            <input
              id="admin-pass-confirm"
              type="password"
              required
              minLength={8}
              value={confirmPasscode}
              onChange={(e) => setConfirmPasscode(e.target.value)}
              placeholder="Re-enter password"
              className="pd-input min-h-[42px] px-3 py-2 text-sm"
            />
          </div>
        ) : null}

        {error ? (
          <p
            role="alert"
            className="text-xs font-medium text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-xl px-3 py-2"
          >
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={busy}
          className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white text-sm font-semibold shadow-lg shadow-indigo-600/25 cursor-pointer transition-all"
        >
          {busy ? 'Verifying...' : configured ? 'Unlock Admin Panel' : 'Claim Admin Workspace'}
        </button>

        {!envLocked && !configured ? (
          <p className="text-xs text-zinc-500">
            For production deployment, set <span className="font-mono text-zinc-300">ADMIN_PASSCODE</span> in
            your environment secrets to lock admin access.
          </p>
        ) : null}
      </form>
    </div>
  );
}
