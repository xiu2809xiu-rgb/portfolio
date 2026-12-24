import { defaultLocale, locales } from '@/i18n/config';

/**
 * The intro curtain's one question — "should it show?" — answered by an inline
 * script that runs before first paint, and the mark of a started visit that the
 * answer depends on.
 *
 * This file deliberately has no 'use client' directive, and the script must
 * stay here rather than beside the component that uses its answer.
 *
 * The root layout is a Server Component and inlines {@link introGuardScript}
 * into `<head>`. A value imported from a client module does not arrive there as
 * a string: the server sends a reference to the module, and the browser has to
 * load that module's chunk before it knows what the script says. Until then the
 * `<script>` is a placeholder, and `<head>` has to wait for it.
 *
 * React walks `<head>` with a cursor it saves on the way in and restores on the
 * way out. When the head waits and is then started a second time, the saved
 * position is overwritten with one inside the head; the body's first elements
 * are matched against the head's, nothing lines up, and React discards the
 * whole server-rendered document and builds it again in the browser (error
 * #418). It needs the chunk to land in the few milliseconds between the two
 * attempts, so it surfaces as an occasional full-page flash on a slow or busy
 * device and never on a fast one.
 *
 * Exported from a plain module, the string is part of the server's HTML and
 * nothing in `<head>` ever waits. (The import above is the same kind of plain
 * module: i18n/config imports nothing and is safe anywhere.)
 */

const SEEN_KEY = 'rk:intro-seen';

/**
 * Remembers, for this tab, that the visit has started. The script below does
 * the same before first paint; this is for the page it cannot run on.
 */
export function markIntroSeen(): void {
  try {
    sessionStorage.setItem(SEEN_KEY, '1');
  } catch {
    // Some private modes throw: nothing is remembered, and the home page greets every time.
  }
}

/**
 * The home page in every language: `/`, `/zh`, `/ms`, `/ta`. The curtain is
 * the front door's greeting; someone arriving at a case study from a link in a
 * message came for that page, and a curtain in front of it is only a delay.
 */
const HOME = new RegExp(
  `^/(?:${locales.filter((locale) => locale !== defaultLocale).join('|')})?/?$`,
);

/**
 * Runs before first paint, in the document head.
 *
 * Marks the document so the curtain is never drawn at all — not even for the
 * single frame it would take React to hydrate and remove it — unless this is
 * the first page of the visit, that page is the home page, and the visitor has
 * not asked for reduced motion. Same technique as a theme-flash guard.
 *
 * Any page counts as the start of the visit, so someone who arrives at a case
 * study and later loads the home page does not get the greeting halfway
 * through. sessionStorage is per tab, so a new tab is a new visit; where it is
 * unavailable (some private modes throw) the home page simply greets every
 * time, as it always did. The 404 is drawn by the browser from an empty shell
 * this script is not part of, so EntrySequence marks that visit instead, with
 * {@link markIntroSeen}.
 *
 * Where scripts do not run at all, the layout's <noscript> styles hide the
 * curtain instead.
 */
export const introGuardScript: string = `(function(){var d=document.documentElement;try{
var home=/${HOME.source}/.test(location.pathname);
var calm=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
var seen=false;
try{seen=sessionStorage.getItem('${SEEN_KEY}')==='1';sessionStorage.setItem('${SEEN_KEY}','1');}catch(e){}
if(!home||calm||seen){d.dataset.intro='skip';}
}catch(e){d.dataset.intro='skip';}})();`;
