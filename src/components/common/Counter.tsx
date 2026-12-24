'use client';

import { useEffect, useRef, useState } from 'react';
import { intlLocale } from '@/i18n/config';
import { useLocale } from '@/i18n/LocaleProvider';
import { useStillness } from '@/lib/use-stillness';

interface CounterProps {
  value: number;
  suffix?: string;
  durationMs?: number;
  className?: string;
}

/*
  An integer of four digits or fewer is left ungrouped, which is what `min2`
  does: 2028 stays 2028 and 12345 still becomes 12,345. Chinese typesetting asks
  for exactly this (GB/T 15835), and in English it is what a year needs — the
  graduation year used to render as "2,028", which reads as a quantity.
*/
const GROUPING: Intl.NumberFormatOptions = { useGrouping: 'min2' };

/**
 * Counts up to `value` the first time it scrolls into view.
 *
 * Eases out rather than running linearly, so the number decelerates into its
 * final state instead of stopping dead. Renders the final value immediately for
 * reduced-motion visitors and for anything that reads the DOM without scrolling
 * (crawlers, "find in page").
 *
 * Reduced motion is read through {@link useStillness} rather than motion's hook
 * because it changes the rendered *text*: the server prints 0 and a reduced-motion
 * client would print the final number, which is a hydration mismatch.
 */
export function Counter({ value, suffix = '', durationMs = 1600, className }: CounterProps) {
  const locale = useLocale();
  const reduced = useStillness();
  const ref = useRef<HTMLSpanElement>(null);
  const [counted, setCounted] = useState(0);

  // Derived, not stored: reduced-motion visitors always see the final number, so
  // there is nothing to synchronise and no effect needed to keep it in step.
  const display = reduced ? value : counted;

  useEffect(() => {
    if (reduced) return;

    const node = ref.current;
    if (!node) return;

    let frame = 0;
    let started = false;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting || started) return;
        started = true;
        observer.disconnect();

        const startedAt = performance.now();
        const tick = (now: number) => {
          /*
            Clamped below as well as above. A frame's timestamp is when the
            frame began, which can be a moment before startedAt was read, and
            the slightly negative progress that gives rounds to -0, which
            Intl prints as "-0".
          */
          const progress = Math.min(1, Math.max(0, (now - startedAt) / durationMs));
          const eased = 1 - Math.pow(1 - progress, 3);
          setCounted(Math.round(value * eased));
          if (progress < 1) frame = requestAnimationFrame(tick);
        };
        frame = requestAnimationFrame(tick);
      },
      { threshold: 0.4 },
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [value, durationMs, reduced]);

  return (
    <span ref={ref} className={className}>
      {display.toLocaleString(intlLocale[locale], GROUPING)}
      {suffix}
    </span>
  );
}
