'use client';

import { ArrowLeft, RotateCcw } from 'lucide-react';
import { errorsDict } from '@/i18n/dictionaries/errors';
import { Link } from '@/i18n/Link';
import { useBarePathname, useT } from '@/i18n/LocaleProvider';

/**
 * What a visitor sees when a page fails while it renders: a 3D model that
 * cannot be fetched, a script that throws, a server error.
 *
 * Without this file the framework's own fallback took over — a white page with
 * an English sentence on it, no header, no way back into the site. This one is
 * caught inside the root layout, so the header, the footer and the language all
 * stay, and only the page's own content is replaced.
 *
 * "Try again" reloads the page rather than calling the framework's `retry()`.
 * Re-rendering in place is not enough for the failures this site actually has:
 * the 3D loaders keep a failed download in their own cache, so the same
 * component would fail again from memory without asking the network. A reload
 * starts from nothing.
 *
 * On the home page itself there is no "Back home" — it would be a link to the
 * page the visitor is already on, and would do nothing.
 */
export default function RouteError() {
  const t = useT(errorsDict);
  const atHome = useBarePathname() === '/';

  return (
    <div className="wrap flex min-h-[70svh] flex-col items-center justify-center pb-24 pt-32 text-center">
      <h1 className="font-heading text-2xl font-extrabold tracking-tight sm:text-3xl">
        {t.page.heading}
      </h1>

      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">{t.page.body}</p>

      <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="group inline-flex items-center gap-2 rounded-full bg-lime px-6 py-3.5 font-mono text-xs uppercase tracking-widest text-black transition-transform hover:scale-[1.03]"
        >
          <RotateCcw className="size-4 transition-transform group-hover:-rotate-45" />
          {t.retry}
        </button>

        {atHome ? null : (
          <Link
            href="/"
            className="group inline-flex items-center gap-2 rounded-full border border-hairline px-6 py-3.5 font-mono text-xs uppercase tracking-widest text-muted-foreground transition-colors hover:border-lime/40 hover:bg-lime/5 hover:text-foreground"
          >
            <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-0.5" />
            {t.backHome}
          </Link>
        )}
      </div>
    </div>
  );
}
