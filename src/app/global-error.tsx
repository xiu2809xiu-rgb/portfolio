'use client';

import './globals.css';
import { useSyncExternalStore, type CSSProperties } from 'react';
import { defaultLocale, htmlLang, isLocale, localizePath } from '@/i18n/config';
import { errorsDict } from '@/i18n/dictionaries/errors';

/** Nothing to subscribe to: the address does not change while this page is up. */
const noSubscription = () => () => {};

/*
  The webfonts are wired up by the root layout, which is the thing that failed.
  The font stacks in globals.css name them through variables, and a variable
  that is not defined voids the whole stack, so this page points the variables
  at the system's own fonts instead of falling back to the browser's default
  serif.
*/
const SYSTEM_FONTS = {
  '--font-outfit': 'system-ui',
  '--font-space-mono': 'ui-monospace',
  '--font-crimson': 'Georgia',
} as CSSProperties;

/**
 * The last resort: what a visitor sees when the root layout itself fails — the
 * header, the footer, the providers around every page. Anything that fails
 * inside a page is caught by `[lang]/error.tsx` instead, within the site's own
 * frame; this replaces the whole document, so it brings its own <html>.
 *
 * It sits outside the `[lang]` segment and is told no language, so it reads it
 * from the address, the same way the URLs are built: a first segment that names
 * a language, or English. The address is always there to read, because this
 * page is only ever drawn by the browser: when the layout fails on the server,
 * Next answers with an empty error shell and the browser draws this page from
 * it; when the layout fails in the browser, the browser draws this page in its
 * place. Nothing renders it ahead of time (the `_global-error` page in the
 * build output is Next's generic one), so the server's answer below, English,
 * is there only because the hook asks for one.
 *
 * Both buttons leave this page with a full page load: a client-side navigation
 * would go through the same layout that has just failed.
 */
export default function GlobalError() {
  const pathname = useSyncExternalStore(
    noSubscription,
    () => window.location.pathname,
    () => '/',
  );
  const first = pathname.split('/')[1];
  const locale = isLocale(first) ? first : defaultLocale;
  const t = errorsDict[locale];
  const home = localizePath(locale, '/');

  return (
    <html lang={htmlLang[locale]} className="dark" style={SYSTEM_FONTS}>
      <body className="grain min-h-dvh bg-background text-foreground antialiased">
        <title>{t.site.title}</title>
        <main className="wrap flex min-h-dvh flex-col items-center justify-center py-24 text-center">
          <p className="font-heading text-lg font-extrabold tracking-tight" aria-hidden="true">
            RICHIE<span className="text-lime">.</span>KOH
          </p>

          <h1 className="mt-10 font-heading text-2xl font-extrabold tracking-tight sm:text-3xl">
            {t.site.heading}
          </h1>

          <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">{t.site.body}</p>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 rounded-full bg-lime px-6 py-3.5 font-mono text-xs uppercase tracking-widest text-black transition-transform hover:scale-[1.03]"
            >
              {t.retry}
            </button>

            {pathname === home ? null : (
              <a
                href={home}
                className="inline-flex items-center gap-2 rounded-full border border-hairline px-6 py-3.5 font-mono text-xs uppercase tracking-widest text-muted-foreground transition-colors hover:border-lime/40 hover:bg-lime/5 hover:text-foreground"
              >
                {t.backHome}
              </a>
            )}
          </div>
        </main>
      </body>
    </html>
  );
}
