import { useState } from 'react';
import { KeyRound, Layers, Sparkles, Tv } from 'lucide-react';
import type { ProductCategory } from '../types';
import { sanitizeImageUrl } from '../utils/format';

interface ProductVisualProps {
  src: string;
  alt: string;
  category: ProductCategory;
  className?: string;
}

export function ProductVisual({ src, alt, category, className = '' }: ProductVisualProps) {
  const [failed, setFailed] = useState(false);
  const safeSrc = sanitizeImageUrl(src);

  if (!safeSrc || failed) {
    const Icon =
      category === 'ai'
        ? Sparkles
        : category === 'ott'
        ? Tv
        : category === 'license'
        ? KeyRound
        : Layers;
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-indigo-50 via-slate-100 to-violet-50 text-indigo-700 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Icon className="h-8 w-8 stroke-[1.5]" aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
      loading="lazy"
    />
  );
}
