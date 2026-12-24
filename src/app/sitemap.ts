import type { MetadataRoute } from 'next';
import { projects } from '@/content/projects';
import { defaultLocale, htmlLang, locales, localizePath, type Locale } from '@/i18n/config';
import { getPostLocales, getPosts } from '@/lib/blog';
import { absoluteUrl } from '@/lib/site';

type Entry = Omit<MetadataRoute.Sitemap[number], 'url' | 'alternates'>;

/**
 * One sitemap entry per language for a page, each naming every version of it.
 *
 * Search engines treat hreflang as a claim that has to be confirmed from both
 * sides: the English page must point at the Chinese one and the Chinese one
 * back (and so on for every pair), and each must also list itself. So every
 * entry carries the full set rather than only "the others". `x-default` is
 * English — what a reader with no matching preference should be sent to.
 */
function localized(
  path: string,
  entry: Entry,
  available: readonly Locale[] = locales,
): MetadataRoute.Sitemap {
  const languages = {
    ...Object.fromEntries(
      available.map((locale) => [htmlLang[locale], absoluteUrl(localizePath(locale, path))]),
    ),
    'x-default': absoluteUrl(localizePath(defaultLocale, path)),
  };

  return available.map((locale) => ({
    url: absoluteUrl(localizePath(locale, path)),
    ...entry,
    alternates: { languages },
  }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();

  /*
    Slugs and dates are the same in every language, so the English lists are
    enough to enumerate every URL. The owner-only booking approval pages are
    deliberately absent, and so are the two detours (/drive and /pitch).
  */
  const posts = await getPosts();

  return [
    ...localized('/', { lastModified: now, changeFrequency: 'monthly', priority: 1 }),
    ...localized('/work', { lastModified: now, changeFrequency: 'monthly', priority: 0.9 }),
    ...localized('/blog', { lastModified: now, changeFrequency: 'weekly', priority: 0.8 }),
    ...localized('/book', { lastModified: now, changeFrequency: 'monthly', priority: 0.9 }),
    ...localized('/uses', { lastModified: now, changeFrequency: 'monthly', priority: 0.5 }),
    ...projects.flatMap((project) =>
      localized(`/work/${project.slug}`, {
        lastModified: now,
        changeFrequency: 'yearly',
        priority: 0.7,
      }),
    ),
    ...(
      await Promise.all(
        posts.map(async (post) =>
          localized(
            `/blog/${post.slug}`,
            { lastModified: new Date(post.date), changeFrequency: 'yearly', priority: 0.6 },
            /* Only the languages the post is written in; see getPostLocales. */
            await getPostLocales(post.slug),
          ),
        ),
      )
    ).flat(),
  ];
}
