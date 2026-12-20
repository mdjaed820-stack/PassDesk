import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, Copy } from 'lucide-react';
import { useStore } from '../context/StoreContext';

/**
 * Smooth animated numeric stat counter (counts up once on first viewport entry).
 */
export function AnimatedCounter({
  value,
  prefix = '',
  suffix = '',
  durationMs = 680,
}: {
  value: number;
  prefix?: string;
  suffix?: string;
  durationMs?: number;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [display, setDisplay] = useState(value);
  const hasAnimatedRef = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq?.matches || typeof IntersectionObserver === 'undefined') {
      setDisplay(value);
      return;
    }

    const node = ref.current;
    if (!node) return;

    let rafId = 0;
    const runAnimation = () => {
      if (hasAnimatedRef.current) {
        setDisplay(value);
        return;
      }
      hasAnimatedRef.current = true;
      const start = performance.now();
      const target = value;

      const step = (now: number) => {
        const elapsed = now - start;
        const t = Math.min(1, elapsed / durationMs);
        // Ease-out cubic
        const eased = 1 - Math.pow(1 - t, 3);
        setDisplay(Math.round(target * eased));
        if (t < 1) {
          rafId = window.requestAnimationFrame(step);
        } else {
          setDisplay(target);
        }
      };
      rafId = window.requestAnimationFrame(step);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          runAnimation();
          observer.disconnect();
        }
      },
      { threshold: 0.2 }
    );
    observer.observe(node);

    return () => {
      observer.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [value, durationMs]);

  return (
    <span ref={ref} className="tabular-nums">
      {prefix}
      {display.toLocaleString('en-BD')}
      {suffix}
    </span>
  );
}

/**
 * Reusable 1-click copy button with inline checkmark state + global toast notice.
 */
export function CopyButton({
  text,
  label = 'Copied',
  buttonLabel = 'Copy',
  copiedLabel = 'Copied',
  compact = false,
  className = '',
}: {
  text: string;
  label?: string;
  buttonLabel?: string;
  copiedLabel?: string;
  compact?: boolean;
  className?: string;
}) {
  const { showNotice } = useStore();
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      showNotice(`${label} copied`, 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showNotice('Tap and hold to copy');
    }
  };

  return (
    <button
      type="button"
      onClick={(e) => void handleCopy(e)}
      className={`inline-flex items-center justify-center gap-1 rounded-lg border transition-all duration-150 active:scale-[0.97] cursor-pointer whitespace-nowrap shrink-0 ${
        copied
          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
          : 'border-white/12 bg-white/[0.05] text-zinc-200 hover:bg-white/[0.1] hover:border-white/20'
      } ${compact ? 'min-h-[30px] px-2 py-1 text-[11px] font-semibold' : 'min-h-[36px] px-2.5 py-1 text-xs font-semibold'} ${className}`}
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
          <span>{copiedLabel}</span>
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{buttonLabel}</span>
        </>
      )}
    </button>
  );
}

/**
 * Safely highlights matched search substrings using pure React nodes.
 */
export function HighlightText({ text, query }: { text: string; query: string }) {
  const clean = query.trim();
  if (!clean) return <>{text}</>;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return (
    <>
      {parts.map((part, idx) =>
        part.toLowerCase() === clean.toLowerCase() ? (
          <mark
            key={idx}
            className="rounded-sm bg-indigo-500/25 text-indigo-200 px-0.5 font-semibold"
          >
            {part}
          </mark>
        ) : (
          <React.Fragment key={idx}>{part}</React.Fragment>
        )
      )}
    </>
  );
}

/**
 * Subtle pulsing live indicator dot for verified instant delivery & live store availability.
 */
export function LiveStatusDot({
  label,
  tone = 'emerald',
}: {
  label: string;
  tone?: 'emerald' | 'indigo' | 'amber';
}) {
  const pingColor =
    tone === 'indigo' ? 'bg-indigo-400' : tone === 'amber' ? 'bg-amber-400' : 'bg-emerald-400';
  const dotColor =
    tone === 'indigo' ? 'bg-indigo-500' : tone === 'amber' ? 'bg-amber-500' : 'bg-emerald-500';

  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap">
      <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
        <span
          className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-70 ${pingColor}`}
        />
        <span className={`relative inline-flex rounded-full h-2 w-2 ${dotColor}`} />
      </span>
      <span>{label}</span>
    </span>
  );
}

/**
 * Floating Scroll-to-Top button with SVG scroll progress ring.
 * Uses GPU-only opacity + transform transitions; zero layout reflow on scroll.
 */
export function ScrollToTopButton() {
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let ticking = false;
    const update = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      const docHeight =
        (document.documentElement.scrollHeight || 1) - (window.innerHeight || 1);
      const pct = docHeight > 0 ? Math.min(1, Math.max(0, scrollTop / docHeight)) : 0;
      setProgress(pct);
      setVisible(scrollTop > 260);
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

  const radius = 18;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <button
      type="button"
      aria-label="Scroll back to top"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className={`fixed right-4 bottom-[72px] md:bottom-6 md:right-6 z-40 h-11 w-11 rounded-full bg-[#131622]/90 backdrop-blur-xl text-indigo-300 shadow-xl shadow-black/50 ring-1 ring-white/15 hover:bg-indigo-600/25 hover:ring-indigo-400/50 flex items-center justify-center cursor-pointer active:scale-95 transition-all duration-250 ${
        visible
          ? 'opacity-100 translate-y-0 pointer-events-auto'
          : 'opacity-0 translate-y-3 pointer-events-none'
      }`}
    >
      <svg
        className="absolute inset-0 h-full w-full -rotate-90 pointer-events-none"
        viewBox="0 0 44 44"
        aria-hidden="true"
      >
        <circle
          cx="22"
          cy="22"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          className="text-white/10"
        />
        <circle
          cx="22"
          cy="22"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="text-indigo-400 transition-[stroke-dashoffset] duration-75"
        />
      </svg>
      <ArrowUp className="h-4 w-4 relative z-10" aria-hidden="true" />
    </button>
  );
}
