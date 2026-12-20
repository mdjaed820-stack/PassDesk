import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BellRing,
  CheckCircle2,
  Heart,
  PackageSearch,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
  Zap,
} from 'lucide-react';
import {
  AnimatedCounter,
  HighlightText,
  LiveStatusDot,
} from '../components/MotionPrimitives';
import { ProductBrandBanner } from '../components/ProductBrandBanner';
import { RestockAlertModal } from '../components/RestockAlertModal';
import { ScrollReveal } from '../components/ScrollReveal';
import { useStore } from '../context/StoreContext';
import { COPY } from '../i18n';
import type { ProductCategory, ProductItem } from '../types';
import { deliveryLabel, formatBdt } from '../utils/format';

type FilterTab = 'all' | ProductCategory | 'saved';

export function StorefrontPage() {
  const {
    products,
    bundles,
    catalogLoading,
    catalogError,
    refreshCatalog,
    navigate,
    locale,
    wishlistIds,
    toggleWishlist,
  } = useStore();

  const t = COPY[locale];
  const [activeCategory, setActiveCategory] = useState<FilterTab>('all');
  const [query, setQuery] = useState('');
  const [alertTarget, setAlertTarget] = useState<{
    productId: string;
    planId?: string;
    productName: string;
  } | null>(null);
  const [alertedProductIds, setAlertedProductIds] = useState<string[]>([]);

  const categories: Array<{ id: FilterTab; label: string; count?: number }> = [
    { id: 'all', label: t.categories.all },
    { id: 'ai', label: t.categories.ai },
    { id: 'ott', label: t.categories.ott },
    { id: 'saas', label: t.categories.saas },
    { id: 'license', label: t.categories.license },
    { id: 'saved', label: t.categories.saved, count: wishlistIds.length },
  ];

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((product) => {
      if (activeCategory === 'saved' && !wishlistIds.includes(product.id)) return false;
      if (
        activeCategory !== 'all' &&
        activeCategory !== 'saved' &&
        product.category !== activeCategory
      ) {
        return false;
      }
      if (!q) return true;
      return (
        product.name.toLowerCase().includes(q) ||
        product.tagline.toLowerCase().includes(q) ||
        product.category.toLowerCase().includes(q) ||
        product.plans.some((pl) => pl.label.toLowerCase().includes(q))
      );
    });
  }, [products, activeCategory, query, wishlistIds]);

  const lowestPlan = (product: ProductItem) => {
    if (product.plans.length === 0) return null;
    return product.plans.slice().sort((a, b) => a.priceBdt - b.priceBdt)[0];
  };

  const totalStock = (product: ProductItem) =>
    product.plans.reduce((sum, p) => sum + p.effectiveStock, 0);

  const totalAvailableSlots = useMemo(
    () => products.reduce((sum, prod) => sum + totalStock(prod), 0),
    [products]
  );

  const quickSearchChips = ['Google AI', 'Gemini', 'Netflix', 'Notion', 'YouTube'];

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-4 sm:pt-7 space-y-8 sm:space-y-10">
      {/* Dark Obsidian & Indigo Hero Showcase */}
      <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0f111a]/90 p-5 sm:p-8 shadow-2xl shadow-black/50">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-indigo-600/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-10 -bottom-20 h-52 w-52 rounded-full bg-violet-600/15 blur-3xl"
        />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/12 px-3 py-1 ring-1 ring-emerald-500/30 text-emerald-300">
              <LiveStatusDot
                label={
                  locale === 'bn'
                    ? 'লাইভ · ইনস্ট্যান্ট ডেলিভারি চালু'
                    : 'Live · Instant Activation Ready'
                }
              />
            </div>

            <h1 className="font-display text-2xl sm:text-4xl lg:text-[2.6rem] font-bold tracking-tight text-white leading-[1.12] [text-wrap:balance]">
              {t.hero.headline}
            </h1>
            <p className="text-sm sm:text-[15px] leading-relaxed text-zinc-400 max-w-xl">
              {t.hero.subtitle}
            </p>
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('catalog-grid');
                  el?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 sm:px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white text-xs sm:text-sm font-semibold shadow-lg shadow-indigo-600/30 ring-1 ring-indigo-400/30 transition-all cursor-pointer whitespace-nowrap"
              >
                {t.hero.explore}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              {bundles.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('combo-bundles');
                    el?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl bg-violet-500/15 hover:bg-violet-500/25 active:scale-[0.98] text-violet-200 ring-1 ring-violet-400/30 text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
                  {t.bundles.title}
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => navigate({ page: 'terms' })}
                className="inline-flex items-center justify-center min-h-[42px] px-4 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] active:scale-[0.98] text-zinc-200 ring-1 ring-white/12 text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap"
              >
                {t.hero.warrantyBtn}
              </button>
            </div>
          </div>

          {/* Glassmorphic Stat Counters Strip */}
          <div className="grid grid-cols-3 lg:grid-cols-1 gap-2.5 lg:w-64 shrink-0 text-xs">
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-0.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-200">
                  <Zap className="h-3.5 w-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                  <span className="truncate">{t.hero.instant}</span>
                </span>
                <span className="font-mono text-sm font-bold text-amber-300">
                  <AnimatedCounter value={totalAvailableSlots || 48} suffix="+" />
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 hidden sm:block">
                {locale === 'bn' ? 'রেডি স্টক ও স্লট এখনই উপলব্ধ' : 'Ready slots available right now'}
              </p>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-0.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-200">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                  <span className="truncate">{t.hero.warranty}</span>
                </span>
                <span className="font-mono text-sm font-bold text-emerald-300">
                  <AnimatedCounter value={100} suffix="%" />
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 hidden sm:block">
                {locale === 'bn' ? 'সেলফ-সার্ভিস ফ্রি রিপ্লেসমেন্ট' : 'Self-service replacement guarantee'}
              </p>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-0.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-200">
                  <CheckCircle2 className="h-3.5 w-3.5 text-indigo-400 shrink-0" aria-hidden="true" />
                  <span className="truncate">{t.hero.takapulse}</span>
                </span>
                <span className="font-mono text-sm font-bold text-indigo-300">
                  <AnimatedCounter value={products.length || 6} suffix="+" />
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 hidden sm:block">
                {locale === 'bn' ? 'ভেরিফায়েড প্ল্যান ও কম্বো প্যাক' : 'Verified AI, OTT & SaaS plans'}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Combo Bundles Section */}
      {bundles.length > 0 ? (
        <section id="combo-bundles" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-indigo-400">
                <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{locale === 'bn' ? 'সেরা সাশ্রয়ী অফার' : 'Instant BDT Savings'}</span>
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-white">
                {t.bundles.title}
              </h2>
              <p className="text-xs sm:text-sm text-zinc-400">{t.bundles.subtitle}</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/30 px-3 py-1 text-[11px] font-semibold self-start sm:self-auto whitespace-nowrap">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {locale === 'bn' ? 'প্রোমো কোড: WELCOME10' : 'Extra 10% off with WELCOME10'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {bundles.map((bundle, idx) => {
              const isViolet = bundle.accent === 'violet';
              return (
                <ScrollReveal key={bundle.id} delayMs={idx * 70}>
                  <article className="pd-card pd-card-hover overflow-hidden flex flex-col h-full">
                    <div
                      className={`px-4 sm:px-5 py-3.5 bg-gradient-to-r text-white flex items-center justify-between gap-3 ${
                        isViolet
                          ? 'from-violet-600/90 via-purple-600/90 to-fuchsia-600/80'
                          : 'from-indigo-600/90 via-blue-600/90 to-cyan-600/80'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span className="inline-flex items-center rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white ring-1 ring-white/25">
                            {bundle.badgeLabel || 'Popular'}
                          </span>
                          <span className="inline-flex items-center rounded-full bg-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-50 ring-1 ring-emerald-300/35 tabular-nums">
                            {t.bundles.save} {formatBdt(bundle.savingsBdt)}
                          </span>
                        </div>
                        <h3 className="font-display text-sm sm:text-base font-bold leading-snug truncate">
                          {bundle.name}
                        </h3>
                      </div>
                      <Sparkles className="h-5 w-5 text-white/85 shrink-0" aria-hidden="true" />
                    </div>

                    <div className="p-4 sm:p-5 flex-1 flex flex-col gap-3.5">
                      <p className="text-xs text-zinc-400 leading-relaxed">{bundle.tagline}</p>

                      <ul className="space-y-1.5">
                        {bundle.items.map((item) => (
                          <li
                            key={item}
                            className="flex items-center gap-2 text-xs font-medium text-zinc-200"
                          >
                            <CheckCircle2
                              className="h-3.5 w-3.5 text-emerald-400 shrink-0"
                              aria-hidden="true"
                            />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>

                      <div className="mt-auto pt-3 border-t border-white/[0.08] flex items-center justify-between gap-3">
                        <div className="flex items-baseline gap-2 tabular-nums">
                          <span className="font-mono text-xl font-bold text-white">
                            {formatBdt(bundle.bundlePriceBdt)}
                          </span>
                          <span className="font-mono text-xs text-zinc-500 line-through">
                            {formatBdt(bundle.originalPriceBdt)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => navigate({ page: 'pay', bundleId: bundle.id })}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white text-xs font-semibold shadow-md shadow-indigo-600/25 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {t.bundles.cta}
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </article>
                </ScrollReveal>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Smooth Scrollable Category Tabs + Search */}
      <section id="catalog-grid" className="space-y-4 sm:space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Subscription categories"
            className="flex flex-nowrap items-center gap-1.5 p-1 bg-white/[0.04] border border-white/10 rounded-xl overflow-x-auto no-scrollbar max-w-full"
          >
            {categories.map((cat) => {
              const active = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveCategory(cat.id)}
                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98] ${
                    active
                      ? 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {cat.id === 'saved' ? (
                    <Heart
                      className={`h-3.5 w-3.5 ${
                        active ? 'fill-rose-300 text-rose-200' : 'text-rose-400'
                      }`}
                      aria-hidden="true"
                    />
                  ) : null}
                  <span>{cat.label}</span>
                  {typeof cat.count === 'number' && cat.count > 0 ? (
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold tabular-nums ${
                        active ? 'bg-white/20 text-white' : 'bg-white/10 text-zinc-300'
                      }`}
                    >
                      {cat.count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-72 shrink-0">
            <Search
              className="h-4 w-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              aria-label="Search digital subscription plans"
              className="pd-input min-h-[40px] pl-9 pr-8 py-2 text-sm"
            />
            {query ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 h-6 w-6 rounded-md inline-flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        {/* Quick Filter Jump Chips */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-zinc-500 font-medium mr-1">
            {locale === 'bn' ? 'দ্রুত খুঁজুন:' : 'Quick jump:'}
          </span>
          {quickSearchChips.map((chip) => {
            const isSelected = query.toLowerCase() === chip.toLowerCase();
            return (
              <button
                key={chip}
                type="button"
                onClick={() => {
                  setActiveCategory('all');
                  setQuery(isSelected ? '' : chip);
                }}
                className={`px-2.5 py-1 rounded-full font-semibold transition-all cursor-pointer active:scale-[0.97] whitespace-nowrap ${
                  isSelected
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-white/[0.04] border border-white/10 text-zinc-300 hover:border-indigo-400/40 hover:text-indigo-200'
                }`}
              >
                {chip}
              </button>
            );
          })}
        </div>

        {/* Error state */}
        {catalogError ? (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-5 text-sm text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>{catalogError}</span>
            <button
              type="button"
              onClick={() => void refreshCatalog()}
              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer active:scale-[0.98]"
            >
              Retry
            </button>
          </div>
        ) : null}

        {/* Sleek Shimmer Skeleton Loader */}
        {catalogLoading ? (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="pd-card overflow-hidden">
                <div className="h-24 sm:h-28 pd-skeleton" />
                <div className="p-3 sm:p-4 space-y-2.5">
                  <div className="h-4 w-3/4 rounded pd-skeleton" />
                  <div className="h-3 w-full rounded pd-skeleton" />
                  <div className="h-8 w-full rounded-xl pd-skeleton" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="pd-card px-6 py-12 text-center space-y-3.5">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-indigo-500/15 ring-1 ring-indigo-400/25 flex items-center justify-center text-indigo-300">
              {activeCategory === 'saved' ? (
                <Heart className="h-6 w-6 text-rose-400" aria-hidden="true" />
              ) : (
                <PackageSearch className="h-6 w-6" aria-hidden="true" />
              )}
            </div>
            <div className="space-y-1">
              <p className="font-display text-base font-bold text-white">
                {activeCategory === 'saved'
                  ? locale === 'bn'
                    ? 'এখনো কোনো প্ল্যান সেভ করা হয়নি'
                    : 'No saved plans yet'
                  : locale === 'bn'
                  ? 'আপনার খোঁজের সাথে কোনো প্ল্যান মেলেনি'
                  : 'No plans match your search'}
              </p>
              <p className="text-xs sm:text-sm text-zinc-400 max-w-sm mx-auto">
                {activeCategory === 'saved'
                  ? locale === 'bn'
                    ? 'পছন্দের যেকোনো প্ল্যানের হার্ট আইকনে ট্যাপ করে এখানে সংরক্ষণ করুন।'
                    : 'Tap the heart icon on any subscription card to save it for quick access.'
                  : locale === 'bn'
                  ? 'অন্য কোনো কীওয়ার্ড দিয়ে খুঁজুন অথবা সব প্ল্যান দেখতে ফিল্টার রিসেট করুন।'
                  : 'Try another keyword or reset filters to browse all verified digital plans.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveCategory('all');
                setQuery('');
              }}
              className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white active:scale-[0.98] transition-all cursor-pointer"
            >
              {locale === 'bn' ? 'সব প্ল্যান দেখুন' : 'Show all plans'}
            </button>
          </div>
        ) : (
          /* High-Density 2-Column Grid on Mobile, 3-Column on Desktop */
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5">
            {filteredProducts.map((product, idx) => {
              const startPlan = lowestPlan(product);
              const stockCount = totalStock(product);
              const durations = product.plans.map((p) => p.durationLabel).join(' · ');
              const isSaved = wishlistIds.includes(product.id);
              const isAlerted = alertedProductIds.includes(product.id);
              const microTag =
                product.id === 'prod_google_ai_family'
                  ? 'Popular'
                  : product.deliveryType === 'instant_stock' && stockCount > 0
                  ? 'Instant'
                  : stockCount > 0
                  ? 'Verified'
                  : undefined;

              return (
                <ScrollReveal key={product.id} delayMs={(idx % 6) * 35} className="h-full">
                  <article className="group relative pd-card pd-card-hover flex flex-col h-full overflow-hidden">
                    {/* Wishlist Heart Toggle */}
                    <button
                      type="button"
                      aria-label={isSaved ? `Remove ${product.name} from saved` : `Save ${product.name}`}
                      aria-pressed={isSaved}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleWishlist(product.id);
                      }}
                      className={`absolute top-2.5 right-2.5 z-20 h-7 w-7 sm:h-8 sm:w-8 rounded-full flex items-center justify-center backdrop-blur-md transition-all active:scale-90 cursor-pointer ${
                        isSaved
                          ? 'bg-rose-500/90 text-white shadow-sm ring-1 ring-rose-300/40'
                          : 'bg-black/40 text-white hover:bg-black/70 ring-1 ring-white/25'
                      }`}
                    >
                      <Heart
                        className={`h-3.5 w-3.5 sm:h-4 sm:w-4 ${isSaved ? 'fill-white' : ''}`}
                        aria-hidden="true"
                      />
                    </button>

                    <button
                      type="button"
                      onClick={() => navigate({ page: 'product', slug: product.slug })}
                      className="block w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-indigo-500"
                      aria-label={`View details for ${product.name}`}
                    >
                      <ProductBrandBanner
                        product={product}
                        size="card"
                        stockCount={stockCount}
                        microTag={microTag}
                      />
                    </button>

                    <div className="flex-1 flex flex-col p-3 sm:p-4 gap-2.5">
                      <div className="space-y-1.5">
                        <h2 className="font-display text-xs sm:text-[15px] font-bold text-zinc-50 leading-snug line-clamp-2">
                          <button
                            type="button"
                            onClick={() => navigate({ page: 'product', slug: product.slug })}
                            className="text-left hover:text-indigo-300 transition-colors cursor-pointer"
                          >
                            <HighlightText text={product.name} query={query} />
                          </button>
                        </h2>

                        {/* Pill Status Tags */}
                        <div className="flex flex-wrap items-center gap-1">
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] sm:text-[11px] font-semibold whitespace-nowrap ${
                              product.deliveryType === 'instant_stock'
                                ? 'bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/30'
                                : 'bg-violet-500/15 text-violet-300 ring-1 ring-violet-500/30'
                            }`}
                          >
                            {deliveryLabel(product.deliveryType)}
                          </span>
                          <span className="inline-flex items-center rounded-full bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30 px-2 py-0.5 text-[10px] sm:text-[11px] font-semibold whitespace-nowrap">
                            {locale === 'bn' ? 'ওয়ারেন্টি' : 'Warranty'}
                          </span>
                        </div>

                        <p className="hidden sm:block text-xs leading-relaxed text-zinc-400 line-clamp-2">
                          <HighlightText text={product.tagline} query={query} />
                        </p>
                        <p className="text-[11px] text-zinc-500 truncate">{durations}</p>
                      </div>

                      {/* Price & CTA */}
                      <div className="mt-auto pt-2.5 border-t border-white/[0.08] flex items-center justify-between gap-1.5 sm:gap-2">
                        <div className="min-w-0 tabular-nums">
                          <span className="block text-[10px] text-zinc-500 leading-none">
                            {t.product.starts}
                          </span>
                          <span className="font-mono text-sm sm:text-base font-bold text-white">
                            {startPlan ? formatBdt(startPlan.priceBdt) : '—'}
                          </span>
                        </div>

                        {stockCount > 0 && startPlan ? (
                          <button
                            type="button"
                            onClick={() => navigate({ page: 'pay', planId: startPlan.id })}
                            className="min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-[0.97] text-white text-[11px] sm:text-xs font-semibold shadow-md shadow-indigo-600/20 transition-all whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {t.product.buyNow}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setAlertTarget({
                                productId: product.id,
                                planId: startPlan?.id,
                                productName: product.name,
                              })
                            }
                            className={`inline-flex items-center gap-1 min-h-[36px] sm:min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl text-[11px] sm:text-xs font-semibold transition-all active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer ${
                              isAlerted
                                ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                                : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 ring-1 ring-amber-500/30'
                            }`}
                          >
                            {isAlerted ? (
                              <>
                                <BellRing className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span>{locale === 'bn' ? 'অ্যালার্ট চালু' : 'Alert Set'}</span>
                              </>
                            ) : (
                              <>
                                <Bell className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span className="sm:hidden">
                                  {locale === 'bn' ? 'জানান' : 'Notify'}
                                </span>
                                <span className="hidden sm:inline">{t.product.notifyRestock}</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                </ScrollReveal>
              );
            })}
          </div>
        )}
      </section>

      {/* Store Guarantees */}
      <ScrollReveal as="section" className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 border-t border-white/[0.08] pt-6">
        <div className="pd-card p-4 sm:p-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-white">
              {locale === 'bn' ? '০১. ইনস্ট্যান্ট বা জিমেইল ইনভাইট' : '01. Instant or Gmail Invite'}
            </h3>
            <span className="rounded-full bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/30 px-2 py-0.5 text-[10px] font-bold">
              Instant
            </span>
          </div>
          <p className="text-xs leading-relaxed text-zinc-400">
            {locale === 'bn'
              ? 'রেডিমেড অ্যাকাউন্ট ও লাইসেন্স কী পেমেন্ট নিশ্চিত হওয়ার সাথে সাথেই ডেলিভারি হয়। ফ্যামিলি প্ল্যান সরাসরি আপনার নিজস্ব জিমেইলে অ্যাক্টিভেট হয়।'
              : 'Ready-made accounts and retail keys deliver immediately after confirmation. Family plans activate right on your own personal Gmail.'}
          </p>
        </div>
        <div className="pd-card p-4 sm:p-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-white">
              {locale === 'bn' ? '০২. নিরাপদ TakaPulse চেকআউট' : '02. Secure TakaPulse Checkout'}
            </h3>
            <span className="rounded-full bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30 px-2 py-0.5 text-[10px] font-bold">
              Verified
            </span>
          </div>
          <p className="text-xs leading-relaxed text-zinc-400">
            {locale === 'bn'
              ? 'বিকাশ, নগদ, রকেট এবং PassDesk ওয়ালেটে দ্রুত ও সুরক্ষিত সিঙ্গেল-ইউজ পেমেন্ট যাচাইকরণ।'
              : 'Fast BDT checkout with protected single-use verification across bKash, Nagad, Rocket, and PassDesk Wallet balance.'}
          </p>
        </div>
        <div className="pd-card p-4 sm:p-5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-white">
              {locale === 'bn' ? '০৩. সেলফ-সার্ভিস ওয়ারেন্টি পোর্টাল' : '03. Self-Service Warranty Portal'}
            </h3>
            <span className="rounded-full bg-violet-500/15 text-violet-300 ring-1 ring-violet-500/30 px-2 py-0.5 text-[10px] font-bold">
              Live
            </span>
          </div>
          <p className="text-xs leading-relaxed text-zinc-400">
            {locale === 'bn'
              ? '১ ক্লিকে লগইন তথ্য কপি করুন, মেয়াদ দেখুন এবং My Orders থেকে সরাসরি ফ্রি রিপ্লেসমেন্ট ক্লেইম জমা দিন।'
              : 'Copy credentials in 1 click, monitor renewal countdowns, and submit free warranty replacements directly inside My Orders.'}
          </p>
        </div>
      </ScrollReveal>

      {/* Restock Notification Modal */}
      {alertTarget ? (
        <RestockAlertModal
          productId={alertTarget.productId}
          planId={alertTarget.planId}
          productName={alertTarget.productName}
          onClose={() => setAlertTarget(null)}
          onSubscribed={(pid) =>
            setAlertedProductIds((prev) => (prev.includes(pid) ? prev : [...prev, pid]))
          }
        />
      ) : null}
    </div>
  );
}
