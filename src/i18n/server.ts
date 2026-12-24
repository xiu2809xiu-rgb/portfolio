import { notFound } from 'next/navigation';
import { lang } from 'next/root-params';
import type { Metadata } from 'next';
import { getSiteConfig } from '@/lib/site';
import { defaultLocale, htmlLang, isLocale, locales, localizePath, ogLocale, type Locale } from './config';
import { commonDict } from './dictionaries/common';

/**
 * The current language, for Server Components.
 *
 * `next/root-params` exposes the `[lang]` segment to any Server Component
 * without it being passed down as a prop, which is what lets a section five
 * levels deep ask what language it is in. It does not work in Route Handlers,
 * image routes or Server Actions — those receive `params` and should use that.
 *
 * An unknown value 404s here rather than in the layout. Thrown from a page, the
 * error is caught by `[lang]/not-found.tsx` and rendered inside the site's own
 * chrome; thrown from the root layout there would be nothing above it to catch.
 */
export async function getLocale(): Promise<Locale> {
  const value = await lang();
  if (!isLocale(value)) notFound();
  return value;
}

/**
 * The current language, falling back to English instead of 404ing.
 *
 * For the not-found page itself, which is what an unknown language ends up
 * rendering — throwing `notFound()` from inside it would have nowhere to go.
 */
export async function getLocaleOrDefault(): Promise<Locale> {
  const value = await lang();
  return isLocale(value) ? value : defaultLocale;
}

/** The current language's side of a `{ en, zh, ms, ta }` dictionary. */
export async function getT<T>(dictionary: Record<Locale, T>): Promise<T> {
  return dictionary[await getLocale()];
}

/**
 * Head tags for a page that turned out not to exist.
 *
 * Used by `not-found.tsx`, and also by any page that can call `notFound()`.
 * The second part is not redundant: the server answers a 404 with the
 * not-found page's own head, but the body is then drawn by the client from the
 * *page's* data — and the page's metadata replaces what the server sent. A page
 * that returns nothing here ends up titled as if it were the home page.
 */
export function notFoundMetadata(locale: Locale): Metadata {
  const t = commonDict[locale].notFound;
  return {
    title: t.metaTitle,
    description: t.metaDescription,
    robots: { index: false, follow: true },
  };
}

/**
 * Canonical URL and hreflang alternates for a page.
 *
 * `path` is the unprefixed path (`/work/smartrecap`). Each language's page is
 * canonical for itself and names every language, itself included, as an
 * alternate; `x-default` points at English, which is what a reader with no
 * matching preference should get.
 *
 * `available` narrows that to the languages the page is really written in —
 * a blog post without a Malay translation has no Malay version to announce.
 */
export function localizedAlternates(
  locale: Locale,
  path: string,
  available: readonly Locale[] = locales,
): NonNullable<Metadata['alternates']> {
  return {
    canonical: localizePath(locale, path),
    languages: {
      ...Object.fromEntries(available.map((each) => [htmlLang[each], localizePath(each, path)])),
      'x-default': localizePath(defaultLocale, path),
    },
  };
}

/**
 * The head of a top-level page: its title and description, its address in
 * every language, and a share card that says the same.
 *
 * The share card is the part that is easy to forget. A page that sets no
 * `openGraph` inherits the layout's whole object, so /work shared on a chat
 * app arrived as the home page: the home page's title, description and URL.
 * The image is named here as well, because the generated card is a file in the
 * `[lang]` segment and a file only applies to its own segment. Twitter's tags
 * are left to Next, which fills each from this card (see the layout).
 */
export function pageMetadata(
  locale: Locale,
  path: string,
  { title, description }: { title: string; description: string },
): Metadata {
  const site = getSiteConfig(locale);
  return {
    title,
    description,
    alternates: localizedAlternates(locale, path),
    openGraph: {
      type: 'website',
      title,
      description,
      url: localizePath(locale, path),
      siteName: site.shortName,
      locale: ogLocale[locale],
      images: [
        {
          url: localizePath(locale, '/opengraph-image'),
          width: 1200,
          height: 630,
          alt: site.name,
        },
      ],
    },
  };
}
