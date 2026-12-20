import React, { useEffect, useRef, useState } from 'react';

interface ScrollRevealProps {
  children: React.ReactNode;
  delayMs?: number;
  className?: string;
  as?: 'div' | 'section' | 'article';
}

export function ScrollReveal({
  children,
  delayMs = 0,
  className = '',
  as: Tag = 'div',
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  });
  const [direction, setDirection] = useState<'down' | 'up'>('down');

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === 'undefined') return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
          } else {
            // Track whether element exited above or below viewport so scrolling up re-settles smoothly
            setDirection(entry.boundingClientRect.top < 0 ? 'up' : 'down');
            setVisible(false);
          }
        }
      },
      {
        rootMargin: '0px 0px -24px 0px',
        threshold: 0.04,
      }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const cappedDelay = Math.min(Math.max(0, delayMs), 180);
  const hiddenTranslate = direction === 'up' ? '-translate-y-3' : 'translate-y-3';

  return (
    <Tag
      ref={ref as React.Ref<HTMLDivElement>}
      style={{
        transitionDelay: visible ? `${cappedDelay}ms` : '0ms',
      }}
      className={`transform-gpu transition-[transform,opacity] duration-500 ease-out will-change-transform ${
        visible ? 'opacity-100 translate-y-0' : `opacity-0 ${hiddenTranslate}`
      } ${className}`}
    >
      {children}
    </Tag>
  );
}
