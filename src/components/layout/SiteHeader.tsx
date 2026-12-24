'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Car, Menu, X } from 'lucide-react';
import { navigationContent } from '@/content/localized/navigation';
import { profileContent } from '@/content/localized/profile';
import type { Locale } from '@/i18n/config';
import { commonDict } from '@/i18n/dictionaries/common';
import { Link } from '@/i18n/Link';
import { useBarePathname, useLocale, useT } from '@/i18n/LocaleProvider';
import { SoundControls } from './AudioControl';
import { useAudio } from './AudioProvider';
import { LanguageSwitch } from './LanguageSwitch';
import { RebootSequence } from './RebootSequence';
import { cn } from '@/lib/utils';

/*
  Where the full row of links takes over from the menu button, per language.

  The row fits from 1024px in English and Chinese. Malay and Tamil page names
  run two to three times longer (Tentang saya, என்னைப் பற்றி), and at 1024px
  they wrapped onto two lines and pushed the booking link past the edge of the
  screen; they switch at 1280px, and below that the menu has room for a name
  of any length. Even at 1280px the header is only as wide as the page's
  1184px column, which is full in those two languages, so there the palette
  button drops its key hint and shows only its icon. Written out in full so
  Tailwind sees every class.
*/
const NAV_ROW = {
  lg: { row: 'hidden lg:flex', compact: 'lg:hidden', palette: 'contents', query: '(min-width: 64rem)' },
  xl: { row: 'hidden xl:flex', compact: 'xl:hidden', palette: 'contents xl:[&_kbd]:hidden', query: '(min-width: 80rem)' },
} as const;

const NAV_FROM: Record<Locale, keyof typeof NAV_ROW> = { en: 'lg', zh: 'lg', ms: 'xl', ta: 'xl' };

/** What Tab can land on inside the header and the open menu. */
const FOCUSABLE = 'a[href], button:not([disabled]), summary, input, select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * Sticky site header.
 *
 * Goes opaque once the page scrolls so the hero reads cleanly at the top but
 * navigation stays legible over content further down.
 *
 * The menu on narrower screens is a plain overlay rather than a Radix Dialog,
 * which would lock scrolling with a layout shift. While it is open it behaves
 * as a modal all the same: the rest of the page is inert (out of the tab order,
 * beyond a screen reader's swipe, unclickable), Tab cycles through the header
 * and the menu, Escape closes it and puts focus back on the button, and
 * following any link in it closes it, including a link to a section of the
 * page you are on, which changes no route.
 */
export function SiteHeader({ commandPalette }: { commandPalette?: ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string | null>(null);
  const [rebooting, setRebooting] = useState(false);
  // Bumped per run so RebootSequence remounts with fresh state.
  const [rebootRun, setRebootRun] = useState(0);
  const headerRef = useRef<HTMLElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  /*
    The path without its language prefix. English pages are served through a
    rewrite, so the raw pathname is `/en/work` while prerendering and `/work` in
    the browser — comparing against the bare one keeps the active link the same
    in both, and lets every check below be written once for both languages.
  */
  const pathname = useBarePathname();
  const locale = useLocale();
  const nav = NAV_ROW[NAV_FROM[locale]];
  const { sfxEnabled } = useAudio();
  const t = useT(commonDict).header;
  const { primaryNav } = useT(navigationContent);
  const { profile } = useT(profileContent);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);

    // Deferred by a frame rather than called inline: the page can load already
    // scrolled (a shared /#about link, or a restored position), so the initial
    // value still has to be read — just not during the effect's own render pass.
    const initial = requestAnimationFrame(onScroll);

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(initial);
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  // Close the menu whenever the route changes.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setOpen(false));
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  /* While the menu is open, it is the page. */
  useEffect(() => {
    const header = headerRef.current;
    const sheet = sheetRef.current;
    if (!open || !header || !sheet) return;

    document.body.style.overflow = 'hidden';

    // Only what this effect made inert is released again, in case anything
    // else on the page had a reason of its own to be inert.
    const silenced: HTMLElement[] = [];
    for (const child of document.body.children) {
      if (!(child instanceof HTMLElement) || child === header || child === sheet) continue;
      if (child.inert || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(child.tagName)) continue;
      child.inert = true;
      silenced.push(child);
    }

    const onKeyDown = (event: KeyboardEvent) => {
      // The language menu closes itself on Escape first, and says so.
      if (event.defaultPrevented) return;

      if (event.key === 'Escape') {
        setOpen(false);
        toggleRef.current?.focus();
        return;
      }
      if (event.key !== 'Tab') return;

      // Round from the last stop in the menu back to the first in the header.
      const stops = [header, sheet].flatMap((root) =>
        [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
          (el) => el.getClientRects().length > 0,
        ),
      );
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    // Widening the window past the full row of links leaves no menu to show.
    const wide = window.matchMedia(nav.query);
    const onWide = () => {
      if (wide.matches) setOpen(false);
    };

    document.addEventListener('keydown', onKeyDown);
    wide.addEventListener('change', onWide);
    return () => {
      document.body.style.overflow = '';
      for (const child of silenced) child.inert = false;
      document.removeEventListener('keydown', onKeyDown);
      wide.removeEventListener('change', onWide);
    };
  }, [open, nav.query]);

  /**
   * Highlights whichever section is currently in view on the home page.
   *
   * The original site did this by comparing scrollY against every section's
   * offsetTop on each scroll event, which forces a layout read per frame. An
   * IntersectionObserver gets the same answer for free, and the tight rootMargin
   * band means the active link changes when a section reaches the upper third of
   * the viewport rather than the moment its first pixel appears.
   */
  useEffect(() => {
    if (pathname !== '/') return;

    const sections = [...document.querySelectorAll('section[id]')];
    if (!sections.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) setActiveSection(`#${visible.target.id}`);
      },
      { rootMargin: '-25% 0px -60% 0px', threshold: [0, 0.25, 0.5] },
    );

    for (const section of sections) observer.observe(section);
    return () => observer.disconnect();
  }, [pathname]);

  // Derived rather than reset in an effect: a stale section id from a previous
  // visit to `/` simply does not apply anywhere else.
  const currentSection = pathname === '/' ? activeSection : null;

  const isActive = (href: string) => {
    if (href.startsWith('/#')) return currentSection === href.slice(1);
    // The hero is the top of the home page, which is what Home points at.
    if (href === '/') return pathname === '/' && (!currentSection || currentSection === '#hero');
    return pathname.startsWith(href);
  };

  return (
    <>
      <RebootSequence
        key={rebootRun}
        open={rebooting}
        onClose={() => setRebooting(false)}
        soundEnabled={sfxEnabled}
      />

      <header
        ref={headerRef}
        data-site-chrome
        className={cn(
          'fixed inset-x-0 top-0 z-50 transition-all duration-500',
          /* Solid over the open menu, whose links scroll up underneath it. */
          open
            ? 'border-b border-hairline bg-[#05070a]'
            : scrolled
              ? 'border-b border-hairline bg-[#05070a]/80 backdrop-blur-xl'
              : 'border-b border-transparent',
        )}
      >
        <nav aria-label={t.navAria} className="wrap flex h-16 items-center justify-between gap-4 md:h-20">
          {/*
            On the home page the wordmark has nowhere to navigate, so it runs the
            reboot sequence instead of being a link to the page you are on.
            Everywhere else it stays an ordinary link home — hijacking navigation
            for an animation would be worse than not having one.
          */}
          {pathname === '/' ? (
            <button
              type="button"
              onClick={() => {
                setRebootRun((run) => run + 1);
                setRebooting(true);
              }}
              className="group font-heading text-sm font-extrabold tracking-tight text-foreground transition-opacity hover:opacity-80 md:text-base pointer-coarse:min-h-11"
              title={t.rebuild}
            >
              RICHIE<span className="text-lime group-hover:animate-pulse">.</span>KOH
            </button>
          ) : (
            <Link
              href="/"
              className="font-heading text-sm font-extrabold tracking-tight text-foreground md:text-base pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center"
              aria-label={t.homeAria(profile.fullName)}
            >
              RICHIE<span className="text-lime">.</span>KOH
            </Link>
          )}

          <ul className={cn('items-center gap-5', nav.row)}>
            {primaryNav.map((item) => {
              const active = isActive(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? (item.href.startsWith('/#') ? 'location' : 'page') : undefined}
                    className={cn(
                      'link-underline font-mono text-xs uppercase tracking-widest transition-colors',
                      active ? 'text-lime' : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="flex items-center gap-2">
            <div className={nav.palette}>{commandPalette}</div>

            <LanguageSwitch />

            <div className={nav.row}>
              <SoundControls placement="header" />
            </div>

            {/*
              The driving world's main entrance.

              In the actions cluster, not the content nav: Work/Blog/Uses are
              claims about the person, and putting a driving game among them
              changes what the site says it is. Here it reads as a thing you can
              do — which is what it is — and it is on every page rather than
              buried at the bottom of one.
            */}
            <Link
              href="/drive"
              className={cn(
                'group hidden items-center gap-2 rounded-full border px-4 py-2 font-mono text-xs uppercase tracking-widest transition-all md:inline-flex pointer-coarse:min-h-11',
                pathname === '/drive'
                  ? 'border-aqua/50 bg-aqua/10 text-aqua'
                  : 'border-hairline text-muted-foreground hover:border-aqua/40 hover:bg-aqua/5 hover:text-foreground',
              )}
            >
              <Car className="size-3.5 transition-transform group-hover:-translate-y-px" />
              {t.drive}
            </Link>

            <Link
              href="/book"
              className={cn(
                'group hidden items-center gap-2 rounded-full border px-4 py-2 font-mono text-xs uppercase tracking-widest transition-all sm:inline-flex pointer-coarse:min-h-11',
                pathname === '/book'
                  ? 'border-lime/50 bg-lime/10 text-lime'
                  : 'border-hairline text-foreground hover:border-lime/40 hover:bg-lime/5',
              )}
            >
              <span className="relative flex size-1.5">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-lime opacity-70" />
                <span className="relative inline-flex size-1.5 rounded-full bg-lime" />
              </span>
              {t.book}
            </Link>

            <button
              ref={toggleRef}
              type="button"
              onClick={() => setOpen((value) => !value)}
              className={cn(
                'inline-flex size-11 items-center justify-center rounded-full border border-hairline text-foreground transition-colors hover:border-lime/40',
                nav.compact,
              )}
              aria-label={open ? t.closeMenu : t.openMenu}
              aria-expanded={open}
              aria-controls="mobile-nav"
            >
              {open ? <X className="size-4" /> : <Menu className="size-4" />}
            </button>
          </div>
        </nav>
      </header>

      {/*
        Scrolls on its own when it is taller than the screen, as it is on a
        phone held sideways, and its rows tighten on shorter screens so more of
        it fits without scrolling. Any link followed from it closes it.

        The sound toggles come first, top right, under the close button. At
        the foot they were below the fold on most phones once the browser's own
        bars were counted, and they are the only way to silence click sounds
        that are on until someone turns them off. The side padding is the
        header's own (.wrap), so they line up with the button above them and
        the list with the wordmark.
      */}
      <div
        ref={sheetRef}
        id="mobile-nav"
        data-site-chrome
        hidden={!open}
        onClick={(event) => {
          if ((event.target as Element).closest('a')) setOpen(false);
        }}
        className={cn(
          'fixed inset-0 z-40 flex flex-col overflow-y-auto overscroll-contain bg-[#05070a]/97 px-5 pb-10 pt-[4.75rem] backdrop-blur-2xl md:px-8 md:pt-[5.75rem] [@media(max-height:500px)]:pb-6',
          nav.compact,
          open ? 'animate-in fade-in duration-300' : '',
        )}
      >
        <div className="flex justify-end">
          <SoundControls placement="menu" />
        </div>

        <ul className="mt-3 flex flex-col gap-1">
          {primaryNav.map((item, index) => (
            <li key={item.href}>
              <Link
                href={item.href}
                /*
                  Two steps down, as ranges so the two never overlap: Tailwind
                  orders arbitrary media variants by name, not by size.
                */
                className="flex items-baseline gap-4 border-b border-hairline py-4 font-heading text-3xl font-semibold tracking-tight transition-colors hover:text-lime [@media(min-height:501px)_and_(max-height:860px)]:py-3 [@media(max-height:500px)]:py-2 [@media(max-height:500px)]:text-2xl"
              >
                <span className="font-mono text-xs text-muted-foreground">
                  {String(index + 1).padStart(2, '0')}
                </span>
                {item.label}
              </Link>
            </li>
          ))}
        </ul>

        <Link
          href="/drive"
          className="mt-6 flex items-center justify-between gap-4 rounded-2xl border border-aqua/25 bg-aqua/5 px-5 py-4 transition-colors hover:border-aqua/50"
        >
          <span>
            <span className="block font-heading text-lg font-semibold tracking-tight">
              {t.driveCardTitle}
            </span>
            <span className="mt-0.5 block font-mono text-label uppercase tracking-[0.18em] text-muted-foreground">
              {t.driveCardMeta}
            </span>
          </span>
          <Car className="size-5 shrink-0 text-aqua" />
        </Link>

        <Link
          href="/book"
          className="mt-3 flex items-center justify-center gap-2 rounded-full bg-lime px-6 py-4 font-mono text-sm uppercase tracking-widest text-black"
        >
          {t.bookSession}
        </Link>

        <p className="mt-auto pt-8 font-mono text-xs text-muted-foreground">
          {profile.location} · {profile.email}
        </p>
      </div>
    </>
  );
}
