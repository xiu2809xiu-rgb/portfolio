/**
 * Locales, and the one rule about URLs.
 *
 * English is the default and lives at the URLs it has always had: `/work`,
 * `/blog/…`. Every other language lives under its own prefix — `/zh`, `/ms`,
 * `/ta`. Nothing that was ever linked, printed on a résumé or cached by a search
 * engine moves, and a language is something a reader chooses rather than
 * something the site decides for them.
 *
 * These are four of Singapore's languages: English, Chinese, Malay and Tamil.
 * Chinese came first (2026-11); Malay and Tamil followed (2026-12).
 *
 * Internally every page sits under `app/[lang]`. `next.config.ts` rewrites an
 * unprefixed path to `/en/…`, so the English tree is reached without the prefix
 * ever appearing in the address bar.
 *
 * This file is safe to import from anywhere — server, client or config — and
 * deliberately imports nothing itself.
 */

export const locales = ['en', 'zh', 'ms', 'ta'] as const;
export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = 'en';

export const isLocale = (value: unknown): value is Locale =>
  typeof value === 'string' && (locales as readonly string[]).includes(value);

/**
 * BCP 47 tags, for `<html lang>` and `hreflang`.
 *
 * `zh-Hans`, not bare `zh`: the script subtag is what tells a browser to pick
 * Simplified glyph shapes. Without it, a machine whose first CJK font is
 * Japanese will render shared Han characters with Japanese forms, which reads
 * as subtly wrong to anyone who knows the difference. Malay and Tamil each have
 * one script, so the bare language is the whole answer.
 */
export const htmlLang: Record<Locale, string> = { en: 'en', zh: 'zh-Hans', ms: 'ms', ta: 'ta' };

/**
 * Open Graph wants language_TERRITORY, and its list has no Singapore entry for
 * Chinese, Malay or Tamil. Each takes the territory the list does have.
 */
export const ogLocale: Record<Locale, string> = {
  en: 'en_SG',
  zh: 'zh_CN',
  ms: 'ms_MY',
  ta: 'ta_IN',
};

/** For `Intl` and `toLocaleDateString`. Singapore conventions in every language. */
export const intlLocale: Record<Locale, string> = {
  en: 'en-SG',
  zh: 'zh-SG',
  ms: 'ms-SG',
  ta: 'ta-SG',
};

/**
 * A Chinese calendar date as this site writes it: `2026 年 11 月 20 日`.
 *
 * Written out by hand instead of asking `Intl`, for two reasons. `Intl` sets the
 * date solid — 2026年11月20日 — while every sentence on the Chinese site puts a
 * thin gap between Han characters and digits, so a formatted date would be the
 * one piece of text breaking the page's own rule. And `Intl` output belongs to
 * whichever engine runs it: a date rendered on the server and again in a browser
 * with different locale data is a hydration mismatch waiting for the right
 * visitor. Three numbers and three characters cannot disagree with themselves.
 *
 * A part left out is skipped: `{ year, month }` gives `2026 年 11 月`.
 */
export function chineseDate(parts: { year?: number; month: number; day?: number }): string {
  return [
    parts.year === undefined ? '' : `${parts.year} 年`,
    `${parts.month} 月`,
    parts.day === undefined ? '' : `${parts.day} 日`,
  ]
    .filter(Boolean)
    .join(' ');
}

/**
 * Month names, January first, for the languages that write a date as
 * day, month, year: `20 November 2026`, `20 Disember 2026`, `20 டிசம்பர் 2026`.
 *
 * Hand-written for the same reason as `chineseDate`: what `Intl` prints for
 * `ms-SG` or `ta-SG` depends on the locale data of whichever engine runs it, and
 * a server and a browser that disagree are a hydration mismatch. The Malay
 * names are the standard ones (Mac, Ogos); the Tamil ones are the Gregorian
 * months as the Singapore Tamil press writes them.
 */
const MONTHS: Record<Exclude<Locale, 'zh'>, readonly string[]> = {
  en: [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ],
  ms: [
    'Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun',
    'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember',
  ],
  ta: [
    'ஜனவரி', 'பிப்ரவரி', 'மார்ச்', 'ஏப்ரல்', 'மே', 'ஜூன்',
    'ஜூலை', 'ஆகஸ்ட்', 'செப்டம்பர்', 'அக்டோபர்', 'நவம்பர்', 'டிசம்பர்',
  ],
};

/**
 * A calendar date in the given language, the way this site writes it.
 *
 * `{ year, month, day }` with `month` counted from 1. Leave out the day for a
 * month and year (`November 2026`), or the year for a day and month.
 */
export function calendarDate(
  locale: Locale,
  parts: { year?: number; month: number; day?: number },
): string {
  if (locale === 'zh') return chineseDate(parts);
  return [parts.day, MONTHS[locale][parts.month - 1], parts.year]
    .filter((part) => part !== undefined)
    .join(' ');
}

/** Each language named in itself — the only honest label for a switcher. */
export const localeLabel: Record<Locale, string> = {
  en: 'English',
  zh: '中文',
  ms: 'Bahasa Melayu',
  ta: 'தமிழ்',
};

/**
 * The same, short enough for a button in the header. `BM` is how Malay is
 * abbreviated in Singapore and Malaysia; Chinese and Tamil are already short
 * written in their own script, and an abbreviation in Latin letters would be
 * one more thing a reader of that language has to decode.
 */
export const localeShortLabel: Record<Locale, string> = {
  en: 'EN',
  zh: '中文',
  ms: 'BM',
  ta: 'தமிழ்',
};

/** Picks one language's side of a `{ en, zh, ms, ta }` dictionary. */
export const pick = <T>(dictionary: Record<Locale, T>, locale: Locale): T => dictionary[locale];

/*
  Everything under these is a file in /public or an API route. It has no
  language, so it is never prefixed — `/zh/docs/Resume.pdf` does not exist.
*/
const UNLOCALISED = /^\/(?:api|audio|docs|img|models|video|_next|_vercel)(?:\/|$)/;
const UNLOCALISED_FILES = new Set([
  '/icon.svg',
  '/favicon.ico',
  '/apple-icon.png',
  '/robots.txt',
  '/sitemap.xml',
]);

const LOCALE_PREFIX = new RegExp(`^/(?:${locales.join('|')})(?=/|$|[?#])`);

/** `/zh/work` → `/work`, `/en` → `/`, `/zhang` → `/zhang`. */
export function stripLocale(pathname: string): string {
  const bare = pathname.replace(LOCALE_PREFIX, '');
  if (bare === '') return '/';
  return bare.startsWith('/') ? bare : `/${bare}`;
}

/**
 * The same destination, in the given language.
 *
 * Takes the canonical unprefixed path — which is how every href in the content
 * files is written — and returns what should go in the address bar. Anything
 * that is not an internal page (an external URL, a mailto, a bare `#hash`, a
 * file) comes back untouched, so this is safe to call on any href at all.
 */
export function localizePath(locale: Locale, href: string): string {
  if (!href.startsWith('/') || href.startsWith('//')) return href;

  const bare = stripLocale(href);
  const pathOnly = bare.split(/[?#]/)[0];
  if (UNLOCALISED.test(pathOnly) || UNLOCALISED_FILES.has(pathOnly)) return bare;
  if (locale === defaultLocale) return bare;

  /* `/#about` becomes `/zh#about`, not `/zh/#about`. */
  return bare === '/' || /^\/[?#]/.test(bare) ? `/${locale}${bare.slice(1)}` : `/${locale}${bare}`;
}
