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
        <div className="h-80 rounded-2xl bg-slate-200 animate-pulse" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-12 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-slate-900">Plan not found</h1>
        <p className="text-sm text-slate-600">This subscription may have moved or been archived.</p>
        <button
          type="button"
          onClick={() => navigate({ page: 'home' })}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold cursor-pointer active:scale-[0.98]"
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
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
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
              ? 'border-rose-200 bg-rose-50 text-rose-700'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Heart className={`h-3.5 w-3.5 ${isSaved ? 'fill-rose-500 text-rose-500' : ''}`} aria-hidden="true" />
          <span>{isSaved ? (locale === 'bn' ? 'সেভ করা' : 'Saved') : (locale === 'bn' ? 'সেভ করুন' : 'Save')}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left column: Vibrant brand header + bilingual instructions */}
        <ScrollReveal className="lg:col-span-6 space-y-5">
          <div className="pd-card overflow-hidden">
            <ProductBrandBanner product={product} size="hero" />
          </div>

          <div className="pd-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <h2 className="font-display text-sm font-bold text-slate-900">
                {locale === 'bn' ? 'অ্যাক্টিভেশন নির্দেশিকা' : 'Activation instructions'}
              </h2>
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                    lang === 'en' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLang('bn')}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md font-bn cursor-pointer ${
                    lang === 'bn' ? 'bg-white text-indigo-700 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  বাংলা
                </button>
              </div>
            </div>
            <p className={`text-sm leading-relaxed text-slate-600 ${lang === 'bn' ? 'font-bn' : ''}`}>
              {lang === 'bn' ? product.instructionsBn : product.instructionsEn}
            </p>
          </div>
        </ScrollReveal>

        {/* Right column: Contiguous purchase module */}
        <ScrollReveal delayMs={60} className="lg:col-span-6 pd-card p-5 sm:p-6 space-y-5">
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center rounded-full bg-slate-100 text-slate-700 px-2.5 py-0.5 text-xs font-semibold">
                {categoryLabel(product.category)}
              </span>
              <span className="inline-flex items-center rounded-full bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200/80 px-2.5 py-0.5 text-xs font-semibold">
                {deliveryLabel(selectedPlan?.deliveryType || product.deliveryType)}
              </span>
              <span className="inline-flex items-center rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200/80 px-2.5 py-0.5 text-xs font-semibold">
                {product.warrantyLabel}
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              {product.name}
            </h1>
            <p className="text-sm leading-relaxed text-slate-600">{product.description}</p>
          </div>

          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-slate-700">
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
                        ? 'border-indigo-600 bg-indigo-50/75 ring-1 ring-indigo-600/20 shadow-2xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">{plan.durationLabel}</span>
                      <span className="font-mono text-sm font-bold text-indigo-700 tabular-nums">
                        {formatBdt(plan.priceBdt)}
                      </span>
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                      <span className="truncate">{plan.label}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`shrink-0 ${plan.effectiveStock <= 0 ? 'text-amber-700 font-semibold' : ''}`}>
                        {plan.effectiveStock > 0 ? `${plan.effectiveStock} left` : 'Restocking'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedPlan ? (
            <div className="pt-4 border-t border-slate-100 space-y-4">
              <div className="flex items-baseline justify-between gap-4">
                <div className="space-y-0.5">
                  <div className="flex items-baseline gap-2 tabular-nums">
                    <span className="font-mono text-3xl font-bold text-slate-900">
                      {formatBdt(selectedPlan.priceBdt)}
                    </span>
                    {selectedPlan.comparePriceBdt ? (
                      <span className="font-mono text-sm text-slate-400 line-through">
                        {formatBdt(selectedPlan.comparePriceBdt)}
                      </span>
                    ) : null}
                  </div>
                  {savings > 0 ? (
                    <p className="text-xs font-medium text-emerald-700 tabular-nums">
                      {locale === 'bn'
                        ? `এই প্ল্যানে ${formatBdt(savings)} সাশ্রয়`
                        : `Save ${formatBdt(savings)} on this plan`}
                    </p>
                  ) : null}
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                  <ShieldCheck className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                  {selectedPlan.warrantyDays}d {locale === 'bn' ? 'ওয়ারেন্টি' : 'warranty'}
                </span>
              </div>

              {selectedPlan.effectiveStock > 0 ? (
                <button
                  type="button"
                  onClick={() => navigate({ page: 'pay', planId: selectedPlan.id })}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 active:scale-[0.98] text-white text-sm font-semibold shadow-sm shadow-indigo-600/20 transition-all cursor-pointer"
                >
                  {t.product.buyNow} — {formatBdt(selectedPlan.priceBdt)}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setRestockOpen(true)}
                  className={`w-full inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 rounded-xl text-sm font-semibold transition-all active:scale-[0.98] cursor-pointer ${
                    alertSet
                      ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                      : 'bg-amber-50 hover:bg-amber-100 text-amber-900 ring-1 ring-amber-300'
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

              <p className="text-xs text-slate-500">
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
