import React, { useCallback, useEffect, useState } from 'react';
import { LogOut, Wallet } from 'lucide-react';
import { apiFetch } from '../api';
import { AnimatedCounter, CopyButton } from '../components/MotionPrimitives';
import { ScrollReveal } from '../components/ScrollReveal';
import { useStore } from '../context/StoreContext';
import type { AuthUser, PaymentMethod, TransactionItem } from '../types';
import { formatBdt, formatDateShort, paymentMethodLabel } from '../utils/format';

export function AccountPage() {
  const {
    settings,
    buyerUser,
    buyerToken,
    setBuyerSession,
    refreshBuyerProfile,
    logoutBuyer,
    navigate,
    showNotice,
    locale,
  } = useStore();

  const [mode, setMode] = useState<'login' | 'register'>('register');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);

  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [topupMethod, setTopupMethod] = useState<PaymentMethod>('bkash');
  const [topupAmount, setTopupAmount] = useState('500');
  const [topupSender, setTopupSender] = useState('');
  const [topupTrx, setTopupTrx] = useState('');
  const [topupError, setTopupError] = useState<string | null>(null);
  const [topupBusy, setTopupBusy] = useState(false);

  const loadTransactions = useCallback(async () => {
    if (!buyerToken && !buyerUser) return;
    try {
      const data = await apiFetch<{ transactions: TransactionItem[] }>('/api/user/transactions', {
        token: buyerToken,
      });
      setTransactions(data.transactions || []);
    } catch {
      setTransactions([]);
    }
  }, [buyerToken, buyerUser]);

  useEffect(() => {
    if (buyerToken || buyerUser) {
      void loadTransactions();
      void refreshBuyerProfile();
    }
  }, [buyerToken, buyerUser, loadTransactions, refreshBuyerProfile]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthState = params.get('oauth');
    const oauthMsg = params.get('message');
    if (oauthState === 'success') {
      void refreshBuyerProfile();
      showNotice(locale === 'bn' ? 'Google দিয়ে সাইন ইন হয়েছে' : 'Signed in with Google', 'success');
      window.history.replaceState(null, '', window.location.pathname);
    } else if (oauthState === 'error') {
      setAuthError(oauthMsg || 'Google sign-in could not be completed.');
      window.history.replaceState(null, '', window.location.pathname);
    }

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        setGoogleBusy(false);
        setAuthError(null);
        void refreshBuyerProfile();
        showNotice(
          locale === 'bn' ? 'Google দিয়ে সাইন ইন হয়েছে' : 'Signed in with Google',
          'success'
        );
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        setGoogleBusy(false);
        setAuthError(
          typeof event.data?.error === 'string' && event.data.error
            ? event.data.error
            : 'Google sign-in could not be completed.'
        );
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [locale, refreshBuyerProfile, showNotice]);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setGoogleBusy(true);
    try {
      const data = await apiFetch<{ url: string }>('/api/auth/google/url');
      if (!data.url) {
        throw new Error('Unable to start Google sign-in.');
      }
      const popup = window.open(data.url, 'google_oauth', 'width=560,height=680');
      if (!popup) {
        window.location.assign(data.url);
        return;
      }
      const poll = window.setInterval(() => {
        if (popup.closed) {
          window.clearInterval(poll);
          setGoogleBusy(false);
        }
      }, 500);
    } catch (err) {
      setGoogleBusy(false);
      setAuthError(err instanceof Error ? err.message : 'Unable to start Google sign-in.');
    }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const path = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const data = await apiFetch<{ token: string; user: AuthUser }>(path, {
        method: 'POST',
        body: JSON.stringify(
          mode === 'login'
            ? { email: email.trim(), password }
            : { fullName: fullName.trim(), email: email.trim(), phone: phone.trim(), password }
        ),
      });
      setBuyerSession(data.token, data.user);
      setPassword('');
      showNotice(mode === 'login' ? 'Signed in' : 'Account created', 'success');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to authenticate.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleTopup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!buyerToken && !buyerUser) return;
    setTopupError(null);
    setTopupBusy(true);
    try {
      const data = await apiFetch<{ transaction: TransactionItem }>('/api/wallet/topup', {
        method: 'POST',
        token: buyerToken,
        body: JSON.stringify({
          method: topupMethod,
          amountBdt: Number(topupAmount),
          senderNumber: topupSender.trim(),
          trxId: topupTrx.trim().toUpperCase(),
        }),
      });
      setTransactions((prev) => [data.transaction, ...prev]);
      setTopupTrx('');
      showNotice('Wallet top-up submitted for verification', 'success');
    } catch (err) {
      setTopupError(err instanceof Error ? err.message : 'Unable to submit top-up.');
    } finally {
      setTopupBusy(false);
    }
  };

  if (!buyerUser) {
    return (
      <div className="max-w-md mx-auto px-4 pt-8 sm:pt-12 space-y-5">
        <div className="space-y-1 text-center">
          <h1 className="font-display text-2xl font-bold text-white">
            {locale === 'bn' ? 'ক্রেতা অ্যাকাউন্ট' : 'Buyer Account'}
          </h1>
          <p className="text-sm text-zinc-400">
            {locale === 'bn'
              ? 'অর্ডার সংরক্ষণ করুন, ওয়ালেট ব্যালেন্স পরিচালনা করুন এবং ১ ক্লিকে রিনিউ করুন।'
              : 'Save your orders, manage wallet balance, and renew subscriptions in one tap.'}
          </p>
        </div>

        <ScrollReveal className="pd-card p-5 space-y-4">
          <div className="grid grid-cols-2 gap-1 p-1 bg-white/[0.04] border border-white/10 rounded-xl">
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setAuthError(null);
              }}
              className={`min-h-[38px] text-xs font-semibold rounded-lg cursor-pointer transition-all ${
                mode === 'register' ? 'bg-indigo-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Create account
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setAuthError(null);
              }}
              className={`min-h-[38px] text-xs font-semibold rounded-lg cursor-pointer transition-all ${
                mode === 'login' ? 'bg-indigo-600 text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              Sign in
            </button>
          </div>

          <form onSubmit={handleAuth} className="space-y-3">
            {mode === 'register' ? (
              <>
                <div className="space-y-1">
                  <label htmlFor="acc-name" className="block text-xs font-medium text-zinc-300">
                    Full name
                  </label>
                  <input
                    id="acc-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Rakib Hasan"
                    className="pd-input min-h-[42px] px-3 py-2 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="acc-phone" className="block text-xs font-medium text-zinc-300">
                    Mobile number
                  </label>
                  <input
                    id="acc-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="pd-input min-h-[42px] px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </>
            ) : null}

            <div className="space-y-1">
              <label htmlFor="acc-email" className="block text-xs font-medium text-zinc-300">
                Email address
              </label>
              <input
                id="acc-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="pd-input min-h-[42px] px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="acc-pass" className="block text-xs font-medium text-zinc-300">
                Password
              </label>
              <input
                id="acc-pass"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="8+ characters"
                className="pd-input min-h-[42px] px-3 py-2 text-sm"
              />
            </div>

            {authError ? (
              <p
                role="alert"
                className="text-xs font-medium text-rose-300 bg-rose-500/10 border border-rose-500/25 rounded-lg px-3 py-2"
              >
                {authError}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={authBusy}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white text-sm font-semibold shadow-lg shadow-indigo-600/25 cursor-pointer transition-all"
            >
              {authBusy ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create buyer account'}
            </button>
          </form>

          {settings.googleLoginEnabled ? (
            <div className="space-y-3 pt-1">
              <div className="relative flex items-center">
                <div className="flex-1 border-t border-white/10" />
                <span className="px-2.5 text-[11px] font-medium text-zinc-500">
                  {locale === 'bn' ? 'অথবা' : 'OR'}
                </span>
                <div className="flex-1 border-t border-white/10" />
              </div>
              <button
                type="button"
                disabled={googleBusy}
                onClick={() => void handleGoogleSignIn()}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-white/15 bg-white/[0.05] hover:bg-white/[0.1] active:scale-[0.98] text-zinc-100 text-sm font-semibold inline-flex items-center justify-center gap-2.5 cursor-pointer transition-all"
              >
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
                <span>
                  {googleBusy
                    ? locale === 'bn'
                      ? 'Google সংযোগ হচ্ছে...'
                      : 'Connecting to Google...'
                    : locale === 'bn'
                    ? 'Google দিয়ে চালিয়ে যান'
                    : 'Continue with Google'}
                </span>
              </button>
            </div>
          ) : null}
        </ScrollReveal>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.08] pb-4">
        <div className="flex items-center gap-3 min-w-0">
          {buyerUser.avatarUrl ? (
            <img
              src={buyerUser.avatarUrl}
              alt={buyerUser.fullName}
              referrerPolicy="no-referrer"
              className="h-11 w-11 rounded-full object-cover ring-2 ring-indigo-500/40 shrink-0"
            />
          ) : null}
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold text-white truncate">
              {buyerUser.fullName}
            </h1>
            <p className="text-xs text-zinc-400 truncate">
              {buyerUser.email}
              {buyerUser.phone ? ` · ${buyerUser.phone}` : ''}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate({ page: 'orders' })}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-white/12 bg-white/[0.04] hover:bg-white/[0.08] active:scale-[0.98] text-xs font-semibold text-zinc-200 cursor-pointer transition-all"
          >
            View Orders
          </button>
          <button
            type="button"
            onClick={() => {
              void logoutBuyer().then(() => showNotice('Signed out'));
            }}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-white/12 bg-white/[0.04] hover:bg-rose-500/15 hover:border-rose-500/30 hover:text-rose-200 active:scale-[0.98] text-xs font-semibold text-zinc-200 cursor-pointer transition-all"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>

      {/* Wallet Summary + Top-Up */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        <ScrollReveal className="md:col-span-5 pd-card p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-300">
            <Wallet className="h-4 w-4" aria-hidden="true" />
            PassDesk Wallet
          </div>
          <p className="font-mono text-3xl font-bold text-white tabular-nums">
            <AnimatedCounter value={buyerUser.walletBalanceBdt} prefix="৳" />
          </p>
          <p className="text-xs leading-relaxed text-zinc-400">
            Use wallet balance at checkout for immediate credential delivery without waiting for
            manual TrxID checks.
          </p>
        </ScrollReveal>

        <ScrollReveal delayMs={60} className="md:col-span-7 pd-card p-5 space-y-3.5">
          <form onSubmit={handleTopup} className="space-y-3.5">
            <h2 className="font-display text-base font-bold text-white">Request wallet top-up</h2>
            <div className="grid grid-cols-3 gap-1 p-1 bg-white/[0.04] border border-white/10 rounded-xl">
              {(['bkash', 'nagad', 'rocket'] as PaymentMethod[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTopupMethod(m)}
                  className={`min-h-[36px] text-xs font-semibold rounded-lg cursor-pointer transition-all ${
                    topupMethod === m ? 'bg-indigo-600 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {paymentMethodLabel(m)}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label htmlFor="tu-amt" className="block text-xs font-medium text-zinc-400">
                  Amount (৳)
                </label>
                <input
                  id="tu-amt"
                  type="number"
                  min={100}
                  required
                  value={topupAmount}
                  onChange={(e) => setTopupAmount(e.target.value)}
                  className="pd-input min-h-[40px] px-3 py-2 font-mono text-sm tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="tu-sender" className="block text-xs font-medium text-zinc-400">
                  Sender phone
                </label>
                <input
                  id="tu-sender"
                  type="tel"
                  required
                  value={topupSender}
                  onChange={(e) => setTopupSender(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="pd-input min-h-[40px] px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="tu-trx" className="block text-xs font-medium text-zinc-400">
                  TrxID
                </label>
                <input
                  id="tu-trx"
                  type="text"
                  required
                  value={topupTrx}
                  onChange={(e) => setTopupTrx(e.target.value.toUpperCase())}
                  placeholder="TRX123456"
                  className="pd-input min-h-[40px] px-3 py-2 font-mono text-sm"
                />
              </div>
            </div>

            {topupError ? <p className="text-xs text-rose-300 font-medium">{topupError}</p> : null}

            <button
              type="submit"
              disabled={topupBusy}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white text-xs font-semibold cursor-pointer transition-all"
            >
              {topupBusy ? 'Submitting...' : 'Submit top-up TrxID'}
            </button>
          </form>
        </ScrollReveal>
      </div>

      {/* Transaction History */}
      <ScrollReveal as="section" className="pd-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-white/[0.08]">
          <h2 className="font-display text-sm font-bold text-white">Transaction history</h2>
        </div>
        {transactions.length === 0 ? (
          <p className="px-5 py-8 text-xs text-zinc-500 text-center">No transactions yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-white/[0.03] text-zinc-400 border-b border-white/[0.08]">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Date</th>
                  <th className="px-4 py-2.5 font-semibold">Type</th>
                  <th className="px-4 py-2.5 font-semibold">Method</th>
                  <th className="px-4 py-2.5 font-semibold">TrxID</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06]">
                {transactions.map((txn) => (
                  <tr key={txn.id} className="hover:bg-white/[0.03] transition-colors">
                    <td className="px-4 py-2.5 text-zinc-400 tabular-nums whitespace-nowrap">
                      {formatDateShort(txn.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 text-zinc-200 whitespace-nowrap">
                      {txn.type === 'wallet_topup' ? 'Wallet top-up' : 'Order payment'}
                    </td>
                    <td className="px-4 py-2.5 text-zinc-300">
                      {paymentMethodLabel(txn.method)}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-zinc-300">
                      <div className="inline-flex items-center gap-1.5">
                        <span>{txn.trxId || '—'}</span>
                        {txn.trxId ? <CopyButton text={txn.trxId} label="TrxID" compact /> : null}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 font-medium capitalize">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${
                          txn.status === 'verified'
                            ? 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30'
                            : txn.status === 'rejected'
                            ? 'bg-rose-500/15 text-rose-300 ring-rose-500/30'
                            : 'bg-amber-500/15 text-amber-300 ring-amber-500/30'
                        }`}
                      >
                        {txn.status}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-white tabular-nums">
                      {formatBdt(txn.amountBdt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ScrollReveal>
    </div>
  );
}
