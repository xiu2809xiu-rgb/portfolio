/**
 * Finds English that was left behind on the Chinese, Malay or Tamil site.
 *
 * Type-checking proves every dictionary key exists in every language. It cannot
 * see a string that never made it into a dictionary at all — a label still
 * hard-coded in a component renders in English on /zh and nothing complains.
 * This walks every page of one language in a real browser and lists the text a
 * reader would see that is not in that language:
 *
 *   zh, ta   text with no Chinese (or no Tamil) in it at all;
 *   ms       Malay is written in the same letters as English, so instead:
 *            text with an English function word (the, and, your…) and no Malay
 *            one, and single words that are English interface labels.
 *
 * Plenty of Latin text is correct on these pages: names, technologies, code,
 * key caps. Those are filtered by what they are (inside <code>/<pre>, a known
 * proper noun, no real words) and what is left is printed for a person to
 * judge. It reports; it does not fail the build.
 *
 *   node scripts/_i18n-leaks.mjs <base-url> <out.txt> [zh|ms|ta]
 */
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const [, , BASE = 'http://localhost:3100', OUT = 'leaks.txt', LANG = 'zh'] = process.argv;
if (!['zh', 'ms', 'ta'].includes(LANG)) throw new Error(`unknown language ${LANG}`);

const WORK = [
  'smartrecap',
  'certain',
  'singink-support',
  'table-tennis-cca-website',
  'swaplah',
  'abc-retail',
];
const POSTS = [
  'building-a-booking-system-that-cannot-double-book',
  'shrinking-a-17mb-avatar-to-1mb',
  'what-a-ticketing-system-taught-me-about-validation',
];
const PAGES = [
  '',
  '/work',
  ...WORK.map((slug) => `/work/${slug}`),
  '/blog',
  ...POSTS.map((slug) => `/blog/${slug}`),
  '/uses',
  '/book',
  '/pitch',
  '/drive',
  '/this-page-does-not-exist',
];

/** Runs in the page. Returns every piece of reader-facing text that is not in `language`. */
function collect(language) {
  const OWN = { zh: /[㐀-鿿]/, ta: /[\u0B80-\u0BFF]/, ms: null }[language];
  const WORDS = /[A-Za-z]{3,}/g;
  /* For Malay, which shares the alphabet: what gives English away. */
  const ENGLISH =
    /\b(?:the|and|of|your|you|with|this|that|is|are|for|from|what|how|was|were|has|have|will|can|it's|i'm|don't|not|my|our|into|about|than|then|when|which|while)\b/i;
  const MALAY =
    /\b(?:dan|yang|di|ke|dari|untuk|dengan|ini|itu|saya|anda|tidak|ada|akan|pada|dalam|atau|juga|kepada|oleh|sebagai|boleh|lebih|semua|setiap|tentang|kerana|supaya|jika|bila|sudah|belum|masih|sahaja|hanya)\b/i;
  const ENGLISH_LABEL =
    /^(?:close|open|menu|back|next|previous|skip|scroll|home|work|writing|blog|book|drive|contact|about|download|resume|résumé|read|view|more|less|play|pause|stop|start|reset|loading|search|share|copy|copied|done|send|submit|cancel|retry|sound|music|on|off|language)$/i;
  const SKIP = 'script,style,noscript,svg,canvas,code,pre,kbd,samp,[data-no-translate]';
  const found = new Map();
  const leaked = (clean) => {
    if ((clean.match(WORDS) ?? []).length === 0) return false;
    if (OWN) return !OWN.test(clean);
    const words = clean.split(/\s+/);
    if (words.length === 1) return ENGLISH_LABEL.test(clean.replace(/[.:!?…]+$/, ''));
    return ENGLISH.test(clean) && !MALAY.test(clean);
  };
  const note = (kind, text, element) => {
    const clean = text.replace(/\s+/g, ' ').trim();
    if (!clean || !leaked(clean)) return;
    const where = element?.closest('[id]')?.id ?? element?.tagName?.toLowerCase() ?? '';
    const key = `${kind}|${clean}`;
    if (!found.has(key)) found.set(key, { kind, text: clean, where });
  };

  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent || parent.closest(SKIP)) continue;
    note('text', node.textContent ?? '', parent);
  }
  for (const element of document.querySelectorAll('[aria-label]')) {
    note('aria-label', element.getAttribute('aria-label') ?? '', element);
  }
  for (const element of document.querySelectorAll('img[alt]')) {
    note('alt', element.getAttribute('alt') ?? '', element);
  }
  for (const element of document.querySelectorAll('[title]')) {
    note('title', element.getAttribute('title') ?? '', element);
  }
  for (const element of document.querySelectorAll('[placeholder]')) {
    note('placeholder', element.getAttribute('placeholder') ?? '', element);
  }
  return {
    lang: document.documentElement.lang,
    title: document.title,
    description: document.querySelector('meta[name="description"]')?.getAttribute('content') ?? '',
    items: [...found.values()],
  };
}

const browser = await chromium.launch();
const lines = [];
let total = 0;

async function scan(context, route, label) {
  const page = await context.newPage();
  await page.goto(`${BASE}/${LANG}${route}`, { waitUntil: 'networkidle', timeout: 120000 }).catch(() => {});
  /* Walk the page so anything that mounts on scroll has mounted. */
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.8;
    for (let y = 0; y < document.documentElement.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(1000);
  const result = await page.evaluate(collect, LANG);
  await page.close();

  lines.push(`== /${LANG}${route}${label}   lang=${result.lang}   (${result.items.length})`);
  lines.push(`   title: ${result.title}`);
  lines.push(`   description: ${result.description}`);
  for (const item of result.items) {
    lines.push(`   [${item.kind}${item.where ? ` @${item.where}` : ''}] ${item.text}`);
  }
  lines.push('');
  total += result.items.length;
  process.stdout.write('.');
}

const still = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
for (const route of PAGES) await scan(still, route, '');
await still.close();

/* /drive and /pitch behave differently with motion allowed. */
const moving = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await scan(moving, '/drive', ' (motion)');
await scan(moving, '/pitch', ' (motion)');
await moving.close();

await browser.close();
writeFileSync(OUT, lines.join('\n'), 'utf8');
console.log(`\n${total} text items not in ${LANG} across ${PAGES.length + 2} page views -> ${OUT}`);
