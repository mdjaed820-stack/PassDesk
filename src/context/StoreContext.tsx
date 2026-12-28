import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../api';
import type {
  AppRoute,
  AuthUser,
  BundleItem,
  Locale,
  OrderItem,
  ProductItem,
  StoreSettings,
} from '../types';

function parsePathToRoute(pathname: string, search: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search);
  if (clean === '/') return { page: 'home' };
  if (clean.startsWith('/product/')) {
    return { page: 'product', slug: decodeURIComponent(clean.slice('/product/'.length)) };
  }
  if (clean === '/pay') {
    return {
      page: 'pay',
      planId: params.get('plan') || undefined,
      bundleId: params.get('bundle') || undefined,
      renewOrderId: params.get('renew') || undefined,
    };
  }
  if (clean === '/orders') return { page: 'orders' };
  if (clean === '/account') return { page: 'account' };
  if (clean === '/terms') return { page: 'terms' };
  if (clean === '/v') return { page: 'releases' };
  if (clean.startsWith('/v/')) {
    return { page: 'releases', version: decodeURIComponent(clean.slice('/v/'.length)) };
  }
  if (clean === '/admin') return { page: 'admin' };
  return { page: 'home' };
}

function routeToUrl(route: AppRoute): string {
  switch (route.page) {
    case 'home':
      return '/';
    case 'product':
      return `/product/${encodeURIComponent(route.slug)}`;
    case 'pay': {
      const params = new URLSearchParams();
      if (route.bundleId) params.set('bundle', route.bundleId);
      else if (route.planId) params.set('plan', route.planId);
      if (route.renewOrderId) params.set('renew', route.renewOrderId);
      const qs = params.toString();
      return qs ? `/pay?${qs}` : '/pay';
    }
    case 'orders':
      return '/orders';
    case 'account':
      return '/account';
    case 'terms':
      return '/terms';
    case 'releases':
      return route.version ? `/v/${encodeURIComponent(route.version)}` : '/v';
    case 'admin':
      return '/admin';
  }
}

const LOCALE_STORAGE_KEY = 'passdesk_locale';
const WISHLIST_STORAGE_KEY = 'passdesk_wishlist';

export interface NoticeToast {
  id: number;
  message: string;
  tone: 'default' | 'success';
}

interface StoreContextValue {
  route: AppRoute;
  navigate: (next: AppRoute) => void;
  products: ProductItem[];
  bundles: BundleItem[];
  settings: StoreSettings;
  catalogLoading: boolean;
  catalogError: string | null;
  refreshCatalog: () => Promise<void>;
  // UI preferences (safe non-sensitive client preferences)
  locale: Locale;
  setLocale: (next: Locale) => void;
  wishlistIds: string[];
  toggleWishlist: (productId: string) => void;
  // Auth token stays strictly in JS memory (never localStorage/sessionStorage)
  buyerToken: string | null;
  buyerUser: AuthUser | null;
  setBuyerSession: (token: string | null, user: AuthUser | null) => void;
  refreshBuyerProfile: () => Promise<void>;
  logoutBuyer: () => Promise<void>;
  adminToken: string | null;
  adminUser: AuthUser | null;
  setAdminSession: (token: string | null, user: AuthUser | null) => void;
  // Orders created in this browser session (works seamlessly for guest checkout before login)
  sessionOrders: OrderItem[];
  recordSessionOrder: (order: OrderItem) => void;
  // Animated toast notice
  notice: NoticeToast | null;
  showNotice: (msg: string, tone?: 'default' | 'success') => void;
}

const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'PassDesk',
  tagline: 'Digital Subscriptions Store',
  logoUrl: '',
  faviconUrl: '',
  siteUrl: '',
  currencySymbol: '৳',
  bkashNumber: '01711-000111',
  nagadNumber: '01812-000222',
  rocketNumber: '01913-0003338',
  supportWhatsapp: '+8801711000111',
  supportEmail: 'support@passdesk.store',
  googleLoginEnabled: false,
  googleClientId: '',
  googleSecretConfigured: false,
  googleConfigured: false,
};

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<AppRoute>(() =>
    parsePathToRoute(window.location.pathname, window.location.search)
  );
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [bundles, setBundles] = useState<BundleItem[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [locale, setLocaleState] = useState<Locale>(() => {
    try {
      const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY);
      return saved === 'bn' ? 'bn' : 'en';
    } catch {
      return 'en';
    }
  });

  const [wishlistIds, setWishlistIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(WISHLIST_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
    } catch {
      return [];
    }
  });

  const [buyerToken, setBuyerToken] = useState<string | null>(null);
  const [buyerUser, setBuyerUser] = useState<AuthUser | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<AuthUser | null>(null);
  const [sessionOrders, setSessionOrders] = useState<OrderItem[]>([]);
  const [notice, setNotice] = useState<NoticeToast | null>(null);

  const showNotice = useCallback((message: string, tone: 'default' | 'success' = 'default') => {
    setNotice({ id: Date.now() + Math.random(), message, tone });
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const setLocale = useCallback(
    (next: Locale) => {
      setLocaleState(next);
      try {
        window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
      } catch {
        // Ignore storage restrictions
      }
      if (buyerToken || buyerUser) {
        void apiFetch('/api/user/locale', {
          method: 'PATCH',
          token: buyerToken,
          body: JSON.stringify({ locale: next }),
        }).catch(() => undefined);
      }
    },
    [buyerToken, buyerUser]
  );

  const toggleWishlist = useCallback(
    (productId: string) => {
      setWishlistIds((prev) => {
        const exists = prev.includes(productId);
        const next = exists ? prev.filter((id) => id !== productId) : [productId, ...prev];
        try {
          window.localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage restrictions
        }
        showNotice(
          exists
            ? locale === 'bn'
              ? 'সেভড তালিকা থেকে সরানো হয়েছে'
              : 'Removed from saved plans'
            : locale === 'bn'
            ? 'সেভড তালিকায় যোগ হয়েছে'
            : 'Saved to your wishlist',
          exists ? 'default' : 'success'
        );
        return next;
      });
    },
    [locale, showNotice]
  );

  const navigate = useCallback((next: AppRoute) => {
    const url = routeToUrl(next);
    if (window.location.pathname + window.location.search !== url) {
      window.history.pushState(null, '', url);
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const onPop = () => {
      setRoute(parsePathToRoute(window.location.pathname, window.location.search));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const refreshCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError(null);
    try {
      const data = await apiFetch<{
        products: ProductItem[];
        bundles?: BundleItem[];
        settings: StoreSettings;
      }>('/api/catalog');
      setProducts(data.products || []);
      setBundles(data.bundles || []);
      if (data.settings) setSettings(data.settings);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Unable to load catalog.');
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  // Dynamically inject favicon & sync page title from Admin Site Branding
  useEffect(() => {
    const storeTitle = settings.storeName?.trim() || 'PassDesk';
    const subTitle = settings.tagline?.trim();
    document.title = subTitle ? `${storeTitle} — ${subTitle}` : storeTitle;

    const rawIcon = (settings.faviconUrl || '').trim();
    const isSafeIcon =
      !rawIcon ||
      rawIcon.startsWith('data:image/') ||
      rawIcon.startsWith('https://') ||
      rawIcon.startsWith('http://') ||
      rawIcon.startsWith('/');
    if (!isSafeIcon) return;

    let link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (rawIcon) {
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      if (link.getAttribute('href') !== rawIcon) {
        link.setAttribute('href', rawIcon);
      }
    } else if (link && link.dataset.dynamicFavicon === 'true') {
      link.remove();
    }
    if (link && rawIcon) {
      link.dataset.dynamicFavicon = 'true';
    }
  }, [settings.storeName, settings.tagline, settings.faviconUrl]);

  const setBuyerSession = useCallback((token: string | null, user: AuthUser | null) => {
    setBuyerToken(token);
    setBuyerUser(user);
  }, []);

  const setAdminSession = useCallback((token: string | null, user: AuthUser | null) => {
    setAdminToken(token);
    setAdminUser(user);
  }, []);

  const refreshBuyerProfile = useCallback(async () => {
    try {
      const data = await apiFetch<{ user: AuthUser }>('/api/auth/me', { token: buyerToken });
      setBuyerUser(data.user);
    } catch {
      if (!buyerToken) {
        setBuyerUser(null);
      } else {
        setBuyerToken(null);
        setBuyerUser(null);
      }
    }
  }, [buyerToken]);

  // Restore cookie-backed session (e.g., after Google Sign-In) on initial load
  useEffect(() => {
    let active = true;
    void apiFetch<{ user: AuthUser }>('/api/auth/me')
      .then((data) => {
        if (active && data?.user) {
          setBuyerUser(data.user);
        }
      })
      .catch(() => {
        // Not signed in via cookie — leave guest state intact
      });
    return () => {
      active = false;
    };
  }, []);

  const logoutBuyer = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', {
        method: 'POST',
        token: buyerToken,
      });
    } catch {
      // Clear local state even if network request fails
    } finally {
      setBuyerToken(null);
      setBuyerUser(null);
    }
  }, [buyerToken]);

  const recordSessionOrder = useCallback((order: OrderItem) => {
    setSessionOrders((prev) => {
      const filtered = prev.filter((o) => o.id !== order.id);
      return [order, ...filtered];
    });
  }, []);

  const value = useMemo<StoreContextValue>(
    () => ({
      route,
      navigate,
      products,
      bundles,
      settings,
      catalogLoading,
      catalogError,
      refreshCatalog,
      locale,
      setLocale,
      wishlistIds,
      toggleWishlist,
      buyerToken,
      buyerUser,
      setBuyerSession,
      refreshBuyerProfile,
      logoutBuyer,
      adminToken,
      adminUser,
      setAdminSession,
      sessionOrders,
      recordSessionOrder,
      notice,
      showNotice,
    }),
    [
      route,
      navigate,
      products,
      bundles,
      settings,
      catalogLoading,
      catalogError,
      refreshCatalog,
      locale,
      setLocale,
      wishlistIds,
      toggleWishlist,
      buyerToken,
      buyerUser,
      setBuyerSession,
      refreshBuyerProfile,
      logoutBuyer,
      adminToken,
      adminUser,
      setAdminSession,
      sessionOrders,
      recordSessionOrder,
      notice,
      showNotice,
    ]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
