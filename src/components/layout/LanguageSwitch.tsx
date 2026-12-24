'use client';

import { useEffect, useRef } from 'react';
import { Check, Languages } from 'lucide-react';
import { htmlLang, localeLabel, localeShortLabel, locales, type Locale } from '@/i18n/config';
import { commonDict } from '@/i18n/dictionaries/common';
import { Link } from '@/i18n/Link';
import { useBarePathname, useLocale, useT } from '@/i18n/LocaleProvider';
import { cn } from '@/lib/utils';

/**
 * The language menu: English, 中文, Bahasa Melayu, தமிழ், staying on the same page.
 *
 * A disclosure built on `<details>`, holding real links. `/work` and `/zh/work`
 * are two addresses for the same page, so changing language is navigation and
 * behaves like it: the menu opens and every link works before any JavaScript
 * has loaded, middle-click opens a language in a new tab, and a crawler can
 * follow each one. Script only adds what a menu is expected to do on top —
 * closing on Escape, on a click elsewhere, and once a language is chosen.
 *
 * Each language is named in itself. Someone who cannot read the page they
 * landed on has to be able to recognise the way out of it, which rules out
 * names written in the current language; `lang` on each link makes a screen
 * reader pronounce it correctly too. The button shows the current language
 * the same way, short (`EN`, `中文`, `BM`, `தமிழ்`), beside the usual icon.
 *
 * Scroll position is kept. The versions are the same page at much the same
 * length, and being thrown back to the top for changing language is exactly
 * the kind of small punishment that makes people stop trying things.
 */
export function LanguageSwitch({ className }: { className?: string }) {
  const locale = useLocale();
  const pathname = useBarePathname();
  const t = useT(commonDict).languageSwitch;
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const details = menu.current;
    if (!details) return;

    const close = (refocus: boolean) => {
      if (!details.open) return;
      details.open = false;
      if (refocus) details.querySelector('summary')?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!details.contains(event.target as Node)) close(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && details.open) {
        event.preventDefault();
        close(true);
      }
    };
    const onFocusOut = (event: FocusEvent) => {
      if (event.relatedTarget && !details.contains(event.relatedTarget as Node)) close(false);
    };

    document.addEventListener('pointerdown', onPointerDown);
    details.addEventListener('keydown', onKeyDown);
    details.addEventListener('focusout', onFocusOut);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      details.removeEventListener('keydown', onKeyDown);
      details.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  /* A language was chosen, or the reader moved on: either way the menu is done. */
  useEffect(() => {
    if (menu.current) menu.current.open = false;
  }, [locale, pathname]);

  return (
    <details ref={menu} className={cn('group/lang relative', className)}>
      <summary
        className={cn(
          'flex h-[2.125rem] cursor-pointer list-none items-center gap-1.5 rounded-full border border-hairline px-3 text-muted-foreground transition-colors hover:border-lime/40 hover:bg-lime/5 hover:text-foreground group-open/lang:border-lime/40 group-open/lang:text-foreground pointer-coarse:h-11 [&::-webkit-details-marker]:hidden',
          labelStyle(locale),
        )}
      >
        <Languages className="size-3.5" aria-hidden />
        <span lang={htmlLang[locale]}>{localeShortLabel[locale]}</span>
        <span className="sr-only">{t.change}</span>
      </summary>

      <ul
        className="absolute right-0 top-full z-50 mt-2 min-w-[11.5rem] overflow-hidden rounded-2xl border border-hairline bg-[#0a0d12]/95 p-1.5 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.9)] backdrop-blur-xl"
        aria-label={t.menu}
      >
        {locales.map((each) => {
          const current = each === locale;
          return (
            <li key={each}>
              <Link
                href={pathname}
                locale={each}
                scroll={false}
                /*
                  Not prefetched. Left on, every reader would download the other
                  languages' copy of every page they open, for links very few of
                  them press. And on a 404 the other versions do not exist either:
                  that prefetch goes through the rewrite into the catch-all route,
                  where it was observed to stay open and never complete.
                */
                prefetch={false}
                hrefLang={htmlLang[each]}
                lang={htmlLang[each]}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'flex min-h-11 items-center justify-between gap-4 rounded-xl px-3 py-2 text-sm transition-colors',
                  current
                    ? 'text-lime'
                    : 'text-muted-foreground hover:bg-white/[0.04] hover:text-foreground focus-visible:bg-white/[0.04] focus-visible:text-foreground',
                )}
              >
                {localeLabel[each]}
                {current ? <Check className="size-3.5 shrink-0" aria-hidden /> : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </details>
  );
}

/**
 * Latin initials take the site's mono label style. Chinese and Tamil are set in
 * the reader's own UI font, without the tracking meant for capitals — Chinese
 * keeps a little air between its two characters, Tamil none, since spacing
 * pulls a vowel sign away from its consonant.
 */
const LABEL_STYLE: Record<Locale, string> = {
  en: 'font-mono text-xs uppercase tracking-widest',
  ms: 'font-mono text-xs uppercase tracking-widest',
  zh: 'text-[0.8rem] font-medium tracking-[0.06em]',
  ta: 'text-[0.8rem] font-medium',
};

const labelStyle = (locale: Locale): string => LABEL_STYLE[locale];
