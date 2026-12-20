import { useEffect, useState } from 'react';
import { ArrowLeft, Bell, BellRing, Heart, ShieldCheck } from 'lucide-react';
import { ProductBrandBanner } from '../components/ProductBrandBanner';
import { RestockAlertModal } from '../components/RestockAlertModal';
import { ScrollReveal } from '../components/ScrollReveal';
import { useStore } from '../context/StoreContext';
import { COPY } from '../i18n';
import { categoryLabel, deliveryLabel, formatBdt } from '../utils/format';

export function ProductDetailPage({ slug }: { slug: string }) {
  const { products, navigate, catalogLoading, locale, wishlistIds, toggleWishlist } = useStore();
  const t = COPY[locale];
  const product = products.find((p) => p.slug === slug);
  const [selectedPlanId, setSelectedPlanId] = useState<string>('');
  const [lang, setLang] = useState<'en' | 'bn'>(locale);
  const [restockOpen, setRestockOpen] = useState(false);
  const [alertSet, setAlertSet] = useState(false);

  useEffect(() => {
    setLang(locale);
  }, [locale]);

  useEffect(() => {
    if (product && product.plans.length > 0) {
      setSelectedPlanId((prev) =>
        product.plans.some((p) => p.id === prev) ? prev : product.plans[0].id
      );
    }
  }, [product]);

  if (catalogLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-8">
        <div className="h-80 rounded-2xl pd-skeleton border border-white/10" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-12 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-white">Plan not found</h1>
        <p className="text-sm text-zinc-400">This subscription may have moved or been archived.</p>
        <button
          type="button"
          onClick={() => navigate({ page: 'home' })}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold cursor-pointer active:scale-[0.98]"
        >
          Back to catalog
        </button>
      </div>
    );
  }

  const selectedPlan = product.plans.find((p) => p.id === selectedPlanId) || product.plans[0];
  const isSaved = wishlistIds.includes(product.id);
  const savings =
    selectedPlan?.comparePriceBdt && selectedPlan.comparePriceBdt > selectedPlan.priceBdt
      ? selectedPlan.comparePriceBdt - selectedPlan.priceBdt
      : 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate({ page: 'home' })}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-400 hover:text-white cursor-pointer transition-colors"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t.categories.all}
        </button>

        <button
          type="button"
          aria-pressed={isSaved}
          onClick={() => toggleWishlist(product.id)}
          className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all active:scale-[0.97] cursor-pointer ${
            isSaved
              ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
              : 'border-white/12 bg-white/[0.04] text-zinc-300 hover:bg-white/[0.08]'
          }`}
        >
          <Heart className={`h-3.5 w-3.5 ${isSaved ? 'fill-rose-400 text-rose-400' : ''}`} aria-hidden="true" />
          <span>{isSaved ? (locale === 'bn' ? 'সেভ করা' : 'Saved') : (locale === 'bn' ? 'সেভ করুন' : 'Save')}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left column */}
        <ScrollReveal className="lg:col-span-6 space-y-5">
          <div className="pd-card overflow-hidden">
            <ProductBrandBanner product={product} size="hero" />
          </div>

          <div className="pd-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-sm font-bold text-white">
                {locale === 'bn' ? 'অ্যাক্টিভেশন নির্দেশিকা' : 'Activation instructions'}
              </h2>
              <div className="flex items-center gap-1 p-0.5 bg-white/[0.05] border border-white/10 rounded-lg">
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                    lang === 'en' ? 'bg-indigo-600 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLang('bn')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md font-bn cursor-pointer transition-colors ${
                    lang === 'bn' ? 'bg-indigo-600 text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  বাংলা
                </button>
              </div>
            </div>
            <p className={`text-sm leading-relaxed text-zinc-400 ${lang === 'bn' ? 'font-bn' : ''}`}>
              {lang === 'bn' ? product.instructionsBn : product.instructionsEn}
            </p>
          </div>
        </ScrollReveal>

        {/* Right column */}
        <ScrollReveal delayMs={60} className="lg:col-span-6 pd-card p-5 sm:p-6 space-y-5">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center rounded-full bg-white/[0.06] text-zinc-300 ring-1 ring-white/10 px-2.5 py-0.5 text-xs font-semibold">
                {categoryLabel(product.category)}
              </span>
              <span className="inline-flex items-center rounded-full bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-500/30 px-2.5 py-0.5 text-xs font-semibold">
                {deliveryLabel(selectedPlan?.deliveryType || product.deliveryType)}
              </span>
              <span className="inline-flex items-center rounded-full bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30 px-2.5 py-0.5 text-xs font-semibold">
                {product.warrantyLabel}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {product.name}
            </h1>
            <p className="text-sm leading-relaxed text-zinc-400">{product.description}</p>
          </div>

          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-zinc-300">
              {locale === 'bn' ? 'মেয়াদ নির্বাচন করুন' : 'Select duration'}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {product.plans.map((plan) => {
                const selected = plan.id === selectedPlan?.id;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => setSelectedPlanId(plan.id)}
                    className={`min-h-[62px] p-3 rounded-xl border text-left transition-all active:scale-[0.98] cursor-pointer ${
                      selected
                        ? 'border-indigo-500 bg-indigo-500/15 ring-1 ring-indigo-500/40'
                        : 'border-white/10 bg-[#0f111a] hover:border-white/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white">{plan.durationLabel}</span>
                      <span className="font-mono text-sm font-bold text-indigo-300 tabular-nums">
                        {formatBdt(plan.priceBdt)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-zinc-400 tabular-nums">
                      <span className="truncate">{plan.label}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`shrink-0 ${plan.effectiveStock <= 0 ? 'text-amber-300 font-semibold' : ''}`}>
                        {plan.effectiveStock > 0 ? `${plan.effectiveStock} left` : 'Restocking'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedPlan ? (
            <div className="pt-4 border-t border-white/[0.08] space-y-4">
              <div className="flex items-baseline justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="flex items-baseline gap-2 tabular-nums">
                    <span className="font-mono text-3xl font-bold text-white">
                      {formatBdt(selectedPlan.priceBdt)}
                    </span>
                    {selectedPlan.comparePriceBdt ? (
                      <span className="font-mono text-sm text-zinc-500 line-through">
                        {formatBdt(selectedPlan.comparePriceBdt)}
                      </span>
                    ) : null}
                  </div>
                  {savings > 0 ? (
                    <p className="text-xs font-medium text-emerald-400 tabular-nums">
                      {locale === 'bn'
                        ? `এই প্ল্যানে ${formatBdt(savings)} সাশ্রয়`
                        : `Save ${formatBdt(savings)} on this plan`}
                    </p>
                  ) : null}
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-300">
                  <ShieldCheck className="h-4 w-4 text-indigo-400" aria-hidden="true" />
                  {selectedPlan.warrantyDays}d {locale === 'bn' ? 'ওয়ারেন্টি' : 'warranty'}
                </span>
              </div>

              {selectedPlan.effectiveStock > 0 ? (
                <button
                  type="button"
                  onClick={() => navigate({ page: 'pay', planId: selectedPlan.id })}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] text-white text-sm font-semibold shadow-lg shadow-indigo-600/25 transition-all cursor-pointer"
                >
                  {t.product.buyNow} — {formatBdt(selectedPlan.priceBdt)}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setRestockOpen(true)}
                  className={`w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-xl text-sm font-semibold transition-all active:scale-[0.98] cursor-pointer ${
                    alertSet
                      ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30'
                      : 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 ring-1 ring-amber-500/30'
                  }`}
                >
                  {alertSet ? (
                    <>
                      <BellRing className="h-4 w-4" aria-hidden="true" />
                      <span>{locale === 'bn' ? 'রিস্টক অ্যালার্ট সক্রিয় আছে' : 'Restock Alert Active'}</span>
                    </>
                  ) : (
                    <>
                      <Bell className="h-4 w-4" aria-hidden="true" />
                      <span>{t.product.notifyRestock}</span>
                    </>
                  )}
                </button>
              )}

              <p className="text-xs text-zinc-400">
                {selectedPlan.deliveryType === 'invite_slot'
                  ? locale === 'bn'
                    ? 'পরবর্তী ধাপে আপনার ব্যক্তিগত জিমেইল দিন ফ্যামিলি ইনভাইট পাওয়ার জন্য।'
                    : 'Submit your personal Gmail on the next step to receive your private family invitation.'
                  : locale === 'bn'
                  ? 'পেমেন্ট যাচাইয়ের সাথে সাথেই My Orders পেজে ডেলিভারি হয়ে যাবে।'
                  : 'Delivered directly to My Orders right after payment confirmation.'}
              </p>
            </div>
          ) : null}
        </ScrollReveal>
      </div>

      {restockOpen && selectedPlan ? (
        <RestockAlertModal
          productId={product.id}
          planId={selectedPlan.id}
          productName={`${product.name} (${selectedPlan.label})`}
          onClose={() => setRestockOpen(false)}
          onSubscribed={() => setAlertSet(true)}
        />
      ) : null}
    </div>
  );
}
