import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import type { MetadataRoute } from 'next';
import { projects } from '@/content/projects';
import { defaultLocale, htmlLang, isLocale, locales, localizePath, type Locale } from '@/i18n/config';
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

  A page's date is the last commit that changed its words in its own language.
  Git is asked once, at build time, for every change to the content and the
  dictionaries, line by line, and each changed line is credited to the
  languages it is part of:

  - a post, and every file in a language's own folder, holds that language;
  - an English content module holds the English words and the facts every
    language takes from it (names, links, numbers), so it counts for all;
  - a dictionary that English and Chinese share declares each language as its
    own object (`const en = {`, `const zh: typeof en = {`), so a line counts
    for the language whose object it sits in. A line outside both, in a
    helper, counts for Chinese if it is written in Chinese, and for both
    otherwise.

  Lines that are not words count for nothing: blank lines, comments, imports,
  types, and lines at the margin with no text in them (the declarations, the
  export that gathers the languages, the closing braces). Wiring Malay and
  Tamil into every dictionary did not change an English or a Chinese page, and
  a correction to the Chinese copy is not news about the English one.

  This reads the layout of the files, not their meaning, so it is wrong at the
  edges: the body of a helper function counts as words, and a line of a long
  string that starts at the margin with no quote on it would be missed (none
  of these files has one). A wrong guess only moves a date.

  Where git cannot answer — no history in the build, or a shallow clone that
  stops before a file last changed — the page goes without a date rather than
  with a made-up one. In a shallow clone the oldest commit present appears to
  add every file, so its date says nothing about any of them and is skipped.
*/
const TRACKED = ['src/content', 'src/i18n/dictionaries'];

/** Whose words a file holds: one language's, every language's, or English and Chinese by object. */
type Owner = Locale | 'every' | 'shared';

function ownerOf(file: string): Owner {
  const folder = file.split('/').at(-2);
  if (isLocale(folder)) return folder;
  if (file.startsWith('src/i18n/dictionaries/')) return 'shared';
  if (file.startsWith('src/content/blog/')) return defaultLocale;
  return 'every';
}

/**
 * What the lines under a line at the margin belong to: one language's object,
 * an import or a type, or something else (a helper, a list of facts).
 */
type Region = 'en' | 'zh' | 'code' | null;

function regionAfter(line: string): Region {
  const object = /^(?:export\s+)?const\s+(en|zh)\b/.exec(line);
  if (object) return object[1] === 'en' ? 'en' : 'zh';
  return /^(?:export\s+)?(?:import|type|interface)\b/.test(line) ? 'code' : null;
}

/** Where a reader of one version of a source file is. */
interface Place {
  region: Region;
  inComment: boolean;
}

/**
 * Moves `place` past one line of a source file and says whether the line holds
 * words: not blank, not part of a comment, not an import or a type, and, at the
 * margin, not a declaration or a closing brace with no text of its own.
 */
function holdsWords(place: Place, text: string): boolean {
  const trimmed = text.trim();
  if (place.inComment) {
    place.inComment = !trimmed.includes('*/');
    return false;
  }
  // Blank, a line comment, or the middle of a block comment whose start came before the hunk.
  if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('*')) return false;
  if (trimmed.startsWith('/*')) {
    place.inComment = !trimmed.includes('*/');
    return false;
  }
  if (/^\S/.test(text)) {
    place.region = regionAfter(text);
    return (
      place.region !== 'code' &&
      /['"`]/.test(text) &&
      !/^(?:[\]})]|export\s+(?:\*|\{))/.test(text)
    );
  }
  return place.region !== 'code';
}

const CHINESE = /[\u3400-\u9fff\uf900-\ufaff]/;

function languagesOf(owner: Owner, region: Region, text: string): readonly Locale[] {
  if (owner === 'every') return locales;
  if (owner !== 'shared') return [owner];
  if (region === 'en' || region === 'zh') return [region];
  return CHINESE.test(text) ? ['zh'] : ['en', 'zh'];
}

/** Each file's last change in each language it holds. */
function readHistory(): ReadonlyMap<string, ReadonlyMap<Locale, Date>> {
  const latest = new Map<string, Map<Locale, Date>>();
  try {
    const git = (...args: string[]) =>
      execFileSync('git', args, {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        maxBuffer: 64 * 1024 * 1024,
      });

    const boundary = new Set<string>();
    if (git('rev-parse', '--is-shallow-repository').trim() === 'true') {
      const shallow = git('rev-parse', '--git-path', 'shallow').trim();
      for (const line of readFileSync(shallow, 'utf8').split('\n')) {
        if (line.trim()) boundary.add(line.trim());
      }
    }

    /*
      Newest first, so the first change found for a file and a language is its
      latest. Each change comes with the whole declaration it sits in as
      context (--function-context), so the reader below starts every hunk at
      the margin and can tell which object, and whether a comment, each
      changed line is in: a removed line in the file as it was before the
      commit, an added one in the file as it was after. The prefixes and the
      rest are spelled out so that nobody's git settings change the output.
    */
    const log = git(
      'log',
      '--format=%H %cI',
      '--patch',
      '--function-context',
      '--no-renames',
      '--no-color',
      '--no-ext-diff',
      '--src-prefix=a/',
      '--dst-prefix=b/',
      '--',
      ...TRACKED,
    );

    let date: Date | null = null;
    let file: string | null = null;
    let owner: Owner = 'every';
    let inHeader = false;
    let before: Place = { region: null, inComment: false };
    let after: Place = { region: null, inComment: false };

    for (const raw of log.split('\n')) {
      const line = raw.replace(/\r$/, '');
      const commit = /^([0-9a-f]{40}) (\S+)$/.exec(line);
      if (commit) {
        date = boundary.has(commit[1]) ? null : new Date(commit[2]);
        file = null;
        continue;
      }
      if (line.startsWith('diff --git ')) {
        inHeader = true;
        file = null;
        continue;
      }
      const hunk = /^@@ -\S+ \+\S+ @@ ?(.*)$/.exec(line);
      if (hunk) {
        inHeader = false;
        before = { region: regionAfter(hunk[1]), inComment: false };
        after = { region: regionAfter(hunk[1]), inComment: false };
        continue;
      }
      if (inHeader) {
        if (line.startsWith('+++ ')) {
          file = line.startsWith('+++ b/') ? line.slice('+++ b/'.length) : null;
          if (file) owner = ownerOf(file);
        }
        continue;
      }
      if (!date || !file) continue;

      const sign = line[0];
      const text = line.slice(1);
      let credited: readonly Locale[] = [];
      if (file.endsWith('.mdx')) {
        // A post is words from its first line to its last.
        if (sign !== ' ' && text.trim()) credited = languagesOf(owner, null, text);
      } else if (sign === ' ') {
        holdsWords(before, text);
        holdsWords(after, text);
      } else if (sign === '-' || sign === '+') {
        const place = sign === '-' ? before : after;
        if (holdsWords(place, text)) credited = languagesOf(owner, place.region, text);
      }

      if (!credited.length) continue;
      let dates = latest.get(file);
      if (!dates) latest.set(file, (dates = new Map()));
      for (const language of credited) if (!dates.has(language)) dates.set(language, date);
    }
  } catch {
    // No git, or not a repository: every page goes without a date.
  }
  return latest;
}

const history = readHistory();

/** The newest of these files' last changes in this language, among the files that still exist. */
function lastChanged(locale: Locale, files: readonly string[]): Date | undefined {
  let newest: Date | undefined;
  for (const file of files) {
    const date = existsSync(file) ? history.get(file)?.get(locale) : undefined;
    if (date && (!newest || date > newest)) newest = date;
  }
  return newest;
}

/*
  Where a language's words live. English and Chinese share each dictionary
  file; Malay and Tamil have their own beside it. Content is an English module
  with a module of the same name per language laid over it. A path that does
  not exist for a language is simply never found in the history, and neither
  is a file's change in a language it does not hold, so every language can be
  asked about the same list.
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
    lastChanged(locale, [
      ...contentFiles(locale, content),
      ...dictionaryFiles(locale, dictionaries),
    ]);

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
        lastChanged(locale, [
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
            (locale) => later(lastChanged(locale, [postFile(locale, post.slug)]), new Date(post.date)),
            /* Only the languages the post is written in; see getPostLocales. */
            await getPostLocales(post.slug),
          ),
        ),
      )
    ).flat(),
  ];
}
