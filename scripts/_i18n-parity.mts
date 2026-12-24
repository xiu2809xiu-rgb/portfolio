/**
 * Structural parity between English and every other language (Chinese, Malay,
 * Tamil) in every dictionary and content module.
 *
 * The type system already guarantees each language has the same keys. What it
 * cannot see:
 *
 *   · an array that is shorter in one language (`string[]` is `string[]`), which
 *     silently drops a bullet point or a step from one version of the site;
 *   · a translated value that is still the English sentence, copied across and
 *     never translated;
 *   · a field that should be identical in every language — a slug, a link, an
 *     image path — and has drifted.
 *
 *   npx tsx scripts/_i18n-parity.mts           exit code 1 on a structural mismatch
 *   npx tsx scripts/_i18n-parity.mts --strict  also exit 1 if Malay or Tamil has
 *                                              English prose left in it
 *
 * "Identical to English" is reported as a note, not a failure: product names,
 * technologies and people's names are meant to be the same everywhere. Under
 * --strict it fails for Malay and Tamil, whose translations are complete; a
 * value that really is the same in Malay (a list of tool names, say) can be
 * listed in SAME_ON_PURPOSE below.
 */
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const LANGUAGES = ['zh', 'ms', 'ta'] as const;
type Language = (typeof LANGUAGES)[number];
const NAMES: Record<Language, string> = { zh: 'Chinese', ms: 'Malay', ta: 'Tamil' };
const strict = process.argv.includes('--strict');

const HAN = /[㐀-鿿]/;
const TAMIL = /[\u0B80-\u0BFF]/;
/** A value written in the language's own script cannot be an untranslated copy. */
const OWN_SCRIPT: Record<Language, RegExp | null> = { zh: HAN, ms: null, ta: TAMIL };

/** Fields that must not differ between languages. */
const IDENTITY = /^(slug|href|src|url|id|icon|avatar|photo|image|email|resume|timezone|date|year|ms)$/;

/*
  Places where the languages are meant to differ in shape. A pitch line's
  segments are cut where each language's wording puts its link (their targets
  are checked by position elsewhere), and the hero headline is set in as many
  lines as each language's wording needs.
*/
const SHAPE_MAY_DIFFER = [/hardSellLines\[\d+\]$/, /hero\.headline$/];

/** `<path> = <value>` pairs that are the same as English in that language on purpose. */
const SAME_ON_PURPOSE: Record<Language, ReadonlySet<string>> = {
  zh: new Set(),
  ms: new Set(),
  ta: new Set(),
};

const errors: string[] = [];
const same: Record<Language, string[]> = { zh: [], ms: [], ta: [] };
/*
  Paths whose Chinese is the English string. Chinese is checked first, and a
  value it keeps in Latin letters — a product, a certificate's name, a file
  path, a code sample — is a name or a token, so Malay and Tamil keeping it
  too is not a miss.
*/
const keptInChinese = new Set<string>();

const isDictionary = (value: unknown): value is Record<'en' | Language, unknown> =>
  typeof value === 'object' &&
  value !== null &&
  'en' in value &&
  LANGUAGES.every((language) => language in value);

/** Looks like a sentence or phrase in English, rather than a name or a token. */
const isProse = (text: string) => (text.match(/[A-Za-z]{3,}/g) ?? []).length >= 3;

function walk(where: string, en: unknown, other: unknown, identity: boolean, language: Language): void {
  if (SHAPE_MAY_DIFFER.some((pattern) => pattern.test(where))) return;
  const name = NAMES[language];
  if (typeof en !== typeof other) {
    errors.push(`${where} [${language}]: type differs (${typeof en} vs ${typeof other})`);
    return;
  }
  if (typeof en === 'string' && typeof other === 'string') {
    const key = where.split('.').pop()?.replace(/\[\d+\]$/, '') ?? '';
    if (language === 'zh' && en === other) keptInChinese.add(where);
    if (identity && IDENTITY.test(key)) {
      if (en !== other) errors.push(`${where} [${language}]: should be identical in every language`);
    } else if (
      en === other &&
      isProse(en) &&
      !OWN_SCRIPT[language]?.test(en) &&
      !(language !== 'zh' && keptInChinese.has(where)) &&
      !SAME_ON_PURPOSE[language].has(`${where} = ${en}`)
    ) {
      same[language].push(`${where}: ${en.length > 90 ? `${en.slice(0, 90)}…` : en}`);
    }
    return;
  }
  if (Array.isArray(en) && Array.isArray(other)) {
    if (en.length !== other.length) {
      errors.push(`${where}: ${en.length} items in English, ${other.length} in ${name}`);
    }
    for (let i = 0; i < Math.min(en.length, other.length); i += 1) {
      walk(`${where}[${i}]`, en[i], other[i], identity, language);
    }
    return;
  }
  if (typeof en === 'object' && en !== null && typeof other === 'object' && other !== null) {
    const a = en as Record<string, unknown>;
    const b = other as Record<string, unknown>;
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!(key in a)) errors.push(`${where}.${key}: only in ${name}`);
      else if (!(key in b)) errors.push(`${where}.${key}: missing in ${name}`);
      else walk(`${where}.${key}`, a[key], b[key], identity, language);
    }
  }
  /* Functions and numbers: nothing to compare without calling them. */
}

/*
  `identity` is on for content only. A content field called `href` or `email` is
  data that must match; in a dictionary the same name is usually a label for
  that thing ("Email" / "邮箱"), which is meant to differ.
*/
async function checkFolder(dir: string, pattern: RegExp, identity: boolean): Promise<number> {
  let count = 0;
  for (const name of readdirSync(dir).filter((file) => pattern.test(file))) {
    const file = path.posix.join(dir, name);
    try {
      const loaded = (await import(pathToFileURL(path.resolve(file)).href)) as Record<string, unknown>;
      for (const [exportName, value] of Object.entries(loaded)) {
        if (!isDictionary(value)) continue;
        for (const language of LANGUAGES) {
          walk(`${file}:${exportName}`, value.en, value[language], identity, language);
        }
        count += 1;
      }
    } catch (error) {
      errors.push(`${file}: could not be loaded — ${(error as Error).message.split('\n')[0]}`);
    }
  }
  return count;
}

const dictionaries = await checkFolder('src/i18n/dictionaries', /\.tsx?$/, false);
const content = await checkFolder('src/content/localized', /\.ts$/, true);

console.log(`checked ${dictionaries} dictionaries and ${content} content modules`);

let untranslated = 0;
for (const language of LANGUAGES) {
  const lines = same[language];
  if (!lines.length) continue;
  console.log(
    `\n${lines.length} ${NAMES[language]} value(s) identical to English — check each is a name and not a miss:`,
  );
  for (const line of lines) console.log(`  ${line}`);
  if (language !== 'zh') untranslated += lines.length;
}
if (errors.length) {
  console.log(`\n${errors.length} structural problem(s):`);
  for (const line of errors) console.log(`  ${line}`);
  process.exit(1);
}
if (strict && untranslated) {
  console.log(`\n--strict: ${untranslated} Malay or Tamil value(s) still read as English`);
  process.exit(1);
}
console.log('\nstructure matches in every language');
