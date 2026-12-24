import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import type { MetadataRoute } from 'next';
import { projects } from '@/content/projects';
import { defaultLocale, htmlLang, locales, localizePath, type Locale } from '@/i18n/config';
import { getPostLocales, getPosts } from '@/lib/blog';
import { absoluteUrl } from '@/lib/site';

type Entry = Omit<MetadataRoute.Sitemap[number], 'url' | 'alternates' | 'lastModified'>;

/** When a page in a given language last changed, if that is known. */
type Dated = (locale: Locale) => Date | undefined;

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
  dated: Dated,
  available: readonly Locale[] = locales,
): MetadataRoute.Sitemap {
  const languages = {
    ...Object.fromEntries(
      available.map((locale) => [htmlLang[locale], absoluteUrl(localizePath(locale, path))]),
    ),
    'x-default': absoluteUrl(localizePath(defaultLocale, path)),
  };

  return available.map((locale) => {
    const lastModified = dated(locale);
    return {
      url: absoluteUrl(localizePath(locale, path)),
      ...(lastModified ? { lastModified } : {}),
      ...entry,
      alternates: { languages },
    };
  });
}

/*
  `lastmod` is only worth sending if it is true. It used to be the time of the
  build for every page but the posts, so each deploy told search engines that
  twenty-odd pages had just changed when none had, and a crawler that catches
  a sitemap doing that learns to ignore the field altogether.

  A page's date is now the last commit to the files its words come from: its
  content module and its dictionary, in the language of that address — a
  change to the Tamil copy re-dates the Tamil page and leaves the English one
  alone. Code is deliberately not counted; a restyle is not new content.

  Git is asked once, at build time. Where it cannot answer — no history in the
  build, or a shallow clone that stops before a file last changed — the page
  goes without a date rather than with a made-up one. In a shallow clone the
  oldest commit present appears to add every file, so its date says nothing
  about any of them and is skipped.
*/
const TRACKED = ['src/content', 'src/i18n/dictionaries'];

function readHistory(): ReadonlyMap<string, Date> {
  const latest = new Map<string, Date>();
  try {
    const git = (...args: string[]) =>
      execFileSync('git', args, {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        maxBuffer: 16 * 1024 * 1024,
      });

    const boundary = new Set<string>();
    if (git('rev-parse', '--is-shallow-repository').trim() === 'true') {
      const shallow = git('rev-parse', '--git-path', 'shallow').trim();
      for (const line of readFileSync(shallow, 'utf8').split('\n')) {
        if (line.trim()) boundary.add(line.trim());
      }
    }

    // Newest first, so the first time a file is named is its latest change.
    let date: Date | null = null;
    for (const raw of git('log', '--format=%H %cI', '--name-only', '--', ...TRACKED).split('\n')) {
      const line = raw.trim();
      const commit = /^([0-9a-f]{40}) (\S+)$/.exec(line);
      if (commit) {
        date = boundary.has(commit[1]) ? null : new Date(commit[2]);
        continue;
      }
      if (line && date && !latest.has(line)) latest.set(line, date);
    }
  } catch {
    // No git, or not a repository: every page goes without a date.
  }
  return latest;
}

const history = readHistory();

/** The newest of these files' last commits, among those that still exist. */
function lastChanged(files: readonly string[]): Date | undefined {
  let newest: Date | undefined;
  for (const file of files) {
    const date = existsSync(file) ? history.get(file) : undefined;
    if (date && (!newest || date > newest)) newest = date;
  }
  return newest;
}

/*
  Where a language's words live. English and Chinese share each dictionary
  file; Malay and Tamil have their own beside it. Content is an English module
  with a module of the same name per language laid over it. A path that does
  not exist for a language is simply never found in the history.
*/
const contentFiles = (locale: Locale, modules: readonly string[]) =>
  modules.flatMap((name) => [
    `src/content/${name}.ts`,
    ...(locale === defaultLocale ? [] : [`src/content/${locale}/${name}.ts`]),
  ]);

const dictionaryFiles = (locale: Locale, files: readonly string[]) =>
  files.flatMap((file) => [
    `src/i18n/dictionaries/${file}`,
    ...(locale === defaultLocale ? [] : [`src/i18n/dictionaries/${locale}/${file}`]),
  ]);

const fromSources =
  (content: readonly string[], dictionaries: readonly string[]): Dated =>
  (locale) =>
    lastChanged([...contentFiles(locale, content), ...dictionaryFiles(locale, dictionaries)]);

const postFile = (locale: Locale, slug: string) =>
  locale === defaultLocale
    ? `src/content/blog/${slug}.mdx`
    : `src/content/blog/${locale}/${slug}.mdx`;

const later = (a: Date | undefined, b: Date | undefined) => (a && b ? (a > b ? a : b) : (a ?? b));

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  /*
    Slugs and dates are the same in every language, so the English lists are
    enough to enumerate every URL. The owner-only booking approval pages are
    deliberately absent, and so are the two detours (/drive and /pitch).
  */
  const posts = await getPosts();
  const newestPost = posts.length ? new Date(posts[0].date) : undefined;

  return [
    ...localized(
      '/',
      { changeFrequency: 'monthly', priority: 1 },
      fromSources(['profile', 'projects', 'resume', 'navigation'], ['home.tsx', 'sections.tsx', 'common.ts']),
    ),
    ...localized(
      '/work',
      { changeFrequency: 'monthly', priority: 0.9 },
      fromSources(['projects'], ['work.tsx']),
    ),
    ...localized('/blog', { changeFrequency: 'weekly', priority: 0.8 }, (locale) =>
      later(
        lastChanged([
          ...dictionaryFiles(locale, ['blog.tsx']),
          ...posts.map((post) => postFile(locale, post.slug)),
        ]),
        // Without history, the newest post is still a true date for the list of posts.
        newestPost,
      ),
    ),
    ...localized(
      '/book',
      { changeFrequency: 'monthly', priority: 0.9 },
      fromSources(['profile'], ['booking.tsx']),
    ),
    ...localized(
      '/uses',
      { changeFrequency: 'monthly', priority: 0.5 },
      fromSources(['uses'], ['uses.tsx']),
    ),
    ...projects.flatMap((project) =>
      localized(
        `/work/${project.slug}`,
        { changeFrequency: 'yearly', priority: 0.7 },
        fromSources(['projects'], ['work.tsx']),
      ),
    ),
    ...(
      await Promise.all(
        posts.map(async (post) =>
          localized(
            `/blog/${post.slug}`,
            { changeFrequency: 'yearly', priority: 0.6 },
            // Published on its date; edited, if ever, when the file last changed.
            (locale) => later(lastChanged([postFile(locale, post.slug)]), new Date(post.date)),
            /* Only the languages the post is written in; see getPostLocales. */
            await getPostLocales(post.slug),
          ),
        ),
      )
    ).flat(),
  ];
}
