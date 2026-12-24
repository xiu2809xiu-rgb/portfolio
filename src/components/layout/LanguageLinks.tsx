'use client';

import { htmlLang, localeLabel, locales } from '@/i18n/config';
import { Link } from '@/i18n/Link';
import { useBarePathname, useLocale } from '@/i18n/LocaleProvider';
import { cn } from '@/lib/utils';

/**
 * Every language the site is written in, each named in itself, as plain links
 * to the page being read. The footer's copy of the header's language menu, for
 * a reader who has scrolled to the end looking for it.
 *
 * A client component only because the footer, rendered by the root layout,
 * does not know which page it is under; the path comes from the router here.
 */
export function LanguageLinks({ className }: { className?: string }) {
  const locale = useLocale();
  const pathname = useBarePathname();

  return (
    /* Spaced like the footer's other lists: a fingertip tall each on a touch screen. */
    <ul className={cn('space-y-2.5 pointer-coarse:space-y-0', className)}>
      {locales.map((each) => (
        <li key={each}>
          <Link
            href={pathname}
            locale={each}
            scroll={false}
            /* Not prefetched, for the reasons given in LanguageSwitch. */
            prefetch={false}
            hrefLang={htmlLang[each]}
            lang={htmlLang[each]}
            aria-current={each === locale ? 'page' : undefined}
            className={cn(
              'inline-flex items-center text-sm transition-colors pointer-coarse:min-h-11',
              each === locale ? 'text-lime' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <span className="link-underline">{localeLabel[each]}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
