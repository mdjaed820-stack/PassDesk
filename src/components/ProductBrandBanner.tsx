import { KeyRound, Layers, MailCheck, PlayCircle, Sparkles, Tv, Zap } from 'lucide-react';
import type { ProductItem } from '../types';

interface ProductBrandBannerProps {
  product: Pick<ProductItem, 'id' | 'slug' | 'category' | 'name' | 'deliveryType'>;
  size?: 'card' | 'hero';
  stockCount?: number;
  microTag?: string;
}

interface BrandTheme {
  gradient: string;
  badgeLabel: string;
  iconBg: string;
  Icon: typeof Sparkles;
}

function getBrandTheme(
  product: Pick<ProductItem, 'id' | 'slug' | 'category' | 'name'>
): BrandTheme {
  const key = `${product.id} ${product.slug} ${product.name}`.toLowerCase();

  if (key.includes('youtube') || product.id === 'prod_yt_premium') {
    return {
      gradient: 'from-red-600 via-rose-600 to-pink-600',
      badgeLabel: 'YouTube Family',
      iconBg: 'bg-white/15 ring-1 ring-white/25',
      Icon: PlayCircle,
    };
  }
  if (key.includes('family') || product.id === 'prod_google_ai_family') {
    return {
      gradient: 'from-indigo-600 via-blue-600 to-indigo-500',
      badgeLabel: 'Google AI Pro',
      iconBg: 'bg-white/15 ring-1 ring-white/25',
      Icon: Sparkles,
    };
  }
  if (key.includes('3-month') || key.includes('3m') || product.id === 'prod_google_ai_3m') {
    return {
      gradient: 'from-violet-600 via-purple-600 to-fuchsia-600',
      badgeLabel: 'Personal AI',
      iconBg: 'bg-white/15 ring-1 ring-white/25',
      Icon: MailCheck,
    };
  }
  if (key.includes('gemini') || product.id === 'prod_gemini_plus') {
    return {
      gradient: 'from-cyan-500 via-sky-600 to-indigo-600',
      badgeLabel: 'Gemini Plus',
      iconBg: 'bg-white/15 ring-1 ring-white/25',
      Icon: Zap,
    };
  }
  if (product.category === 'ott') {
    return {
      gradient: 'from-rose-600 via-red-500 to-orange-500',
      badgeLabel: '4K Streaming',
      iconBg: 'bg-white/15 ring-1 ring-white/25',
      Icon: Tv,
    };
  }
  if (product.category === 'saas') {
    return {
      gradient: 'from-teal-600 via-emerald-600 to-cyan-700',
      badgeLabel: 'Workspace Pro',
      iconBg: 'bg-white/15 ring-1 ring-white/25',
      Icon: Layers,
    };
  }
  if (product.category === 'license') {
    return {
      gradient: 'from-slate-800 via-blue-800 to-indigo-800',
      badgeLabel: 'Retail Key',
      iconBg: 'bg-white/15 ring-1 ring-white/25',
      Icon: KeyRound,
    };
  }
  return {
    gradient: 'from-indigo-600 via-violet-600 to-purple-600',
    badgeLabel: 'AI Plan',
    iconBg: 'bg-white/15 ring-1 ring-white/25',
    Icon: Sparkles,
  };
}

export function ProductBrandBanner({
  product,
  size = 'card',
  stockCount,
  microTag,
}: ProductBrandBannerProps) {
  const { gradient, badgeLabel, iconBg, Icon } = getBrandTheme(product);
  const isHero = size === 'hero';

  return (
    <div
      className={`relative w-full overflow-hidden bg-gradient-to-br ${gradient} text-white select-none ${
        isHero ? 'p-6 sm:p-8 min-h-[200px] sm:min-h-[240px]' : 'p-3 sm:p-4 min-h-[96px] sm:min-h-[114px]'
      } flex flex-col justify-between`}
    >
      {/* Subtle geometric accent rings */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/12"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-4 -bottom-8 h-20 w-20 rounded-full bg-black/10"
      />

      <div className="relative z-10 flex items-center justify-between gap-2 pr-8 sm:pr-9">
        <div
          className={`inline-flex items-center justify-center rounded-xl ${iconBg} ${
            isHero ? 'h-12 w-12' : 'h-9 w-9 sm:h-10 sm:w-10'
          }`}
        >
          <Icon className={isHero ? 'h-6 w-6' : 'h-4 w-4 sm:h-5 sm:w-5'} aria-hidden="true" />
        </div>

        <div className="flex items-center gap-1.5">
          {microTag ? (
            <span className="hidden sm:inline-flex items-center rounded-full bg-white/22 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white ring-1 ring-white/30 whitespace-nowrap">
              {microTag}
            </span>
          ) : null}
          {typeof stockCount === 'number' ? (
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] sm:text-[11px] font-semibold tabular-nums backdrop-blur-xs whitespace-nowrap ${
                stockCount > 0
                  ? 'bg-white/20 text-white ring-1 ring-white/30'
                  : 'bg-slate-950/50 text-white/95 ring-1 ring-white/25'
              }`}
            >
              {stockCount > 0 ? `${stockCount} left` : 'Restocking'}
            </span>
          ) : (
            <span className="inline-flex items-center rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold text-white ring-1 ring-white/30 whitespace-nowrap">
              {badgeLabel}
            </span>
          )}
        </div>
      </div>

      <div className="relative z-10 mt-3 flex items-end justify-between gap-2">
        <span
          className={`font-display font-bold tracking-tight text-white/95 truncate ${
            isHero ? 'text-xl sm:text-2xl' : 'text-[11px] sm:text-xs uppercase tracking-wider text-white/90'
          }`}
        >
          {isHero ? product.name : badgeLabel}
        </span>
      </div>
    </div>
  );
}
