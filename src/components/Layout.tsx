import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  FileText,
  PackageCheck,
  ShieldCheck,
  Store,
  User,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { COPY } from '../i18n';
import { formatBdt } from '../utils/format';
import { LiveStatusDot, ScrollToTopButton } from './MotionPrimitives';

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { route, navigate, settings, buyerUser, notice, locale, setLocale } = useStore();
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    let ticking = false;
    const update = () => {
      setScrolled((window.scrollY || 0) > 16);
      ticking = false;
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const t = COPY[locale];
  const isActive = (page: string) => route.page === page;

  return (
    <div
      className={`min-h-screen flex flex-col bg-[#09090b] text-zinc-100 ${
        locale === 'bn' ? 'font-bn' : ''
      }`}
    >
      {/* Smart Sticky Dark Obsidian Header */}
      <header
        className={`sticky top-0 z-30 border-b transition-all duration-200 ${
          scrolled
            ? 'h-[54px] bg-[#0b0c12]/88 backdrop-blur-xl border-white/10 shadow-lg shadow-black/40'
            : 'h-15 bg-[#09090b]/75 backdrop-blur-md border-white/[0.08]'
        }`}
      >
        <div className="max-w-6xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Clean Brand Logo / Wordmark */}
          <button
            type="button"
            onClick={() => navigate({ page: 'home' })}
            className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-white hover:text-indigo-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-md"
          >
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={settings.storeName}
                referrerPolicy="no-referrer"
                className="h-7 w-auto max-w-[144px] object-contain"
              />
            ) : (
              settings.storeName
            )}
          </button>

          {/* Zone 2: Clean single-line navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400"
          >
            <button
              type="button"
              onClick={() => navigate({ page: 'home' })}
              className={`whitespace-nowrap shrink-0 cursor-pointer pb-0.5 transition-colors hover:text-white ${
                isActive('home') || isActive('product')
                  ? 'text-white border-b-2 border-indigo-500 font-semibold'
                  : 'border-b-2 border-transparent'
              }`}
            >
              {t.nav.catalog}
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: 'orders' })}
              className={`whitespace-nowrap shrink-0 cursor-pointer pb-0.5 transition-colors hover:text-white ${
                isActive('orders')
                  ? 'text-white border-b-2 border-indigo-500 font-semibold'
                  : 'border-b-2 border-transparent'
              }`}
            >
              {t.nav.orders}
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: 'terms' })}
              className={`whitespace-nowrap shrink-0 cursor-pointer pb-0.5 transition-colors hover:text-white ${
                isActive('terms')
                  ? 'text-white border-b-2 border-indigo-500 font-semibold'
                  : 'border-b-2 border-transparent'
              }`}
            >
              {t.nav.terms}
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: 'admin' })}
              className={`whitespace-nowrap shrink-0 cursor-pointer pb-0.5 transition-colors hover:text-white ${
                isActive('admin')
                  ? 'text-white border-b-2 border-indigo-500 font-semibold'
                  : 'border-b-2 border-transparent'
              }`}
            >
              {t.nav.admin}
            </button>
          </nav>

          {/* Zone 3: Subtle EN/বাংলা toggle + Primary Account/Wallet Action */}
          <div className="flex items-center gap-2 shrink-0">
            <div
              role="group"
              aria-label="Language switcher"
              className="inline-flex items-center p-0.5 rounded-lg bg-white/[0.04] border border-white/10 shrink-0"
            >
              <button
                type="button"
                onClick={() => setLocale('en')}
                aria-pressed={locale === 'en'}
                className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-all cursor-pointer whitespace-nowrap ${
                  locale === 'en'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLocale('bn')}
                aria-pressed={locale === 'bn'}
                className={`px-2 py-1 text-[11px] font-semibold font-bn rounded-md transition-all cursor-pointer whitespace-nowrap ${
                  locale === 'bn'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                বাংলা
              </button>
            </div>

            <button
              type="button"
              onClick={() => navigate({ page: 'account' })}
              className="inline-flex items-center justify-center min-h-[36px] px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] rounded-xl shadow-md shadow-indigo-600/25 ring-1 ring-indigo-400/30 transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-[#09090b] tabular-nums"
            >
              {buyerUser
                ? `${t.nav.wallet} ${formatBdt(buyerUser.walletBalanceBdt)}`
                : t.nav.account}
            </button>
          </div>
        </div>
      </header>

      {/* Animated Toast Notification */}
      {notice ? (
        <div
          key={notice.id}
          role="status"
          aria-live="polite"
          className="fixed top-16 left-1/2 z-50 animate-toast-in inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#131622]/95 backdrop-blur-xl text-white text-xs font-semibold shadow-2xl shadow-black/60 ring-1 ring-white/15 whitespace-nowrap"
        >
          {notice.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
          ) : null}
          <span>{notice.message}</span>
        </div>
      ) : null}

      {/* Main Content */}
      <main className="flex-1 w-full pb-20 md:pb-12">{children}</main>

      {/* Scroll-to-Top Floating Button with Progress Ring */}
      <ScrollToTopButton />

      {/* Clean Desktop Footer */}
      <footer className="hidden md:block border-t border-white/[0.08] bg-[#0b0c12]/80">
        <div className="max-w-6xl mx-auto px-6 py-6 flex items-center justify-between gap-6 text-xs text-zinc-400">
          <div className="flex items-center gap-3">
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={settings.storeName}
                referrerPolicy="no-referrer"
                className="h-5 w-auto max-w-[110px] object-contain"
              />
            ) : (
              <span className="font-semibold text-zinc-100">{settings.storeName}</span>
            )}
            <span aria-hidden="true" className="text-zinc-600">
              ·
            </span>
            <span>{settings.tagline || 'Digital Subscriptions Store'}</span>
            <span aria-hidden="true" className="text-zinc-600">
              ·
            </span>
            <span className="text-emerald-400">
              <LiveStatusDot
                label={locale === 'bn' ? 'লাইভ ইনস্ট্যান্ট ডেলিভারি' : 'Live Instant Delivery'}
              />
            </span>
          </div>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => navigate({ page: 'terms' })}
              className="hover:text-white cursor-pointer whitespace-nowrap transition-colors"
            >
              {locale === 'bn' ? 'শর্তাবলী ও ওয়ারেন্টি (EN / বাংলা)' : 'Terms & Warranty (EN / বাংলা)'}
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: 'orders' })}
              className="hover:text-white cursor-pointer whitespace-nowrap transition-colors"
            >
              {locale === 'bn' ? 'অর্ডার ট্র্যাক' : 'Track Order'}
            </button>
            <button
              type="button"
              onClick={() => navigate({ page: 'releases' })}
              className="hover:text-white cursor-pointer whitespace-nowrap transition-colors"
            >
              {locale === 'bn' ? 'রিলিজ নোট' : 'Changelog'}
            </button>
            <span className="tabular-nums text-zinc-400">{settings.supportEmail}</span>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-[#0b0c12]/92 border-t border-white/10 backdrop-blur-xl grid grid-cols-5"
      >
        <button
          type="button"
          onClick={() => navigate({ page: 'home' })}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-semibold cursor-pointer active:scale-95 transition-transform ${
            isActive('home') || isActive('product') ? 'text-indigo-400' : 'text-zinc-400'
          }`}
        >
          <Store className="h-[18px] w-[18px] mb-0.5" aria-hidden="true" />
          <span className="whitespace-nowrap">{t.nav.store}</span>
        </button>
        <button
          type="button"
          onClick={() => navigate({ page: 'pay' })}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-semibold cursor-pointer active:scale-95 transition-transform ${
            isActive('pay') ? 'text-indigo-400' : 'text-zinc-400'
          }`}
        >
          <CreditCard className="h-[18px] w-[18px] mb-0.5" aria-hidden="true" />
          <span className="whitespace-nowrap">{t.nav.pay}</span>
        </button>
        <button
          type="button"
          onClick={() => navigate({ page: 'orders' })}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-semibold cursor-pointer active:scale-95 transition-transform ${
            isActive('orders') ? 'text-indigo-400' : 'text-zinc-400'
          }`}
        >
          <PackageCheck className="h-[18px] w-[18px] mb-0.5" aria-hidden="true" />
          <span className="whitespace-nowrap">{t.nav.orders}</span>
        </button>
        <button
          type="button"
          onClick={() => navigate({ page: 'terms' })}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-semibold cursor-pointer active:scale-95 transition-transform ${
            isActive('terms') ? 'text-indigo-400' : 'text-zinc-400'
          }`}
        >
          <FileText className="h-[18px] w-[18px] mb-0.5" aria-hidden="true" />
          <span className="whitespace-nowrap">{t.nav.terms}</span>
        </button>
        <button
          type="button"
          onClick={() => navigate({ page: 'admin' })}
          className={`flex flex-col items-center justify-center min-h-[44px] text-[10px] font-semibold cursor-pointer active:scale-95 transition-transform ${
            isActive('admin') ? 'text-indigo-400' : 'text-zinc-400'
          }`}
        >
          {route.page === 'account' ? (
            <User className="h-[18px] w-[18px] mb-0.5" aria-hidden="true" />
          ) : (
            <ShieldCheck className="h-[18px] w-[18px] mb-0.5" aria-hidden="true" />
          )}
          <span className="whitespace-nowrap">{t.nav.admin}</span>
        </button>
      </nav>
    </div>
  );
}
