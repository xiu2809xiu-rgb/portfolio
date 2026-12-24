'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import { Terminal } from 'lucide-react';
import { chromeDict } from '@/i18n/dictionaries/chrome';
import { useT } from '@/i18n/LocaleProvider';
import type { PaletteEntry } from './CommandPaletteDialog';

interface CommandPaletteProps {
  projects: PaletteEntry[];
  posts: PaletteEntry[];
}

/*
  The dialog and everything in it (cmdk, the dialog primitives, every entry)
  is its own chunk, fetched the first time anyone reaches for the palette.
  Pointing at or focusing the button starts the fetch early, so by the time it
  is pressed the code is usually there already.
*/
const loadDialog = () => import('./CommandPaletteDialog');
const CommandPaletteDialog = dynamic(() => loadDialog().then((mod) => mod.CommandPaletteDialog), {
  ssr: false,
});

/*
  The shortcut is shown the way the reader's keyboard writes it. The server
  cannot know which that is, so it renders Ctrl K, the more common of the two,
  and an Apple device swaps in ⌘K once the page is running, without React
  treating the difference as a hydration error.
*/
const noSubscription = () => () => {};
const onApple = () => {
  const platform =
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
    navigator.platform;
  return /mac|iphone|ipad|ipod/i.test(platform);
};

/**
 * ⌘K / Ctrl+K command palette.
 *
 * Data is passed in from a server component rather than fetched, so opening the
 * palette never waits on a request for content and searching never hits the
 * network — the whole corpus is a handful of case studies and posts.
 *
 * Focus goes back where it was when the palette closes. The button is a plain
 * button rather than a Radix trigger (the palette also opens from the
 * keyboard), so Radix has nothing of its own to return focus to, and it used
 * to drop to the top of the document.
 */
export function CommandPalette({ projects, posts }: CommandPaletteProps) {
  const [open, setOpen] = useState(false);
  // Whether the dialog has been asked for yet; it is not mounted until then.
  const [wanted, setWanted] = useState(false);
  const returnTo = useRef<HTMLElement | null>(null);
  const t = useT(chromeDict).palette;
  const apple = useSyncExternalStore(noSubscription, onApple, () => false);

  const show = useCallback((from: Element | null) => {
    returnTo.current = from instanceof HTMLElement && from !== document.body ? from : null;
    setWanted(true);
    setOpen(true);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        if (open) setOpen(false);
        else show(document.activeElement);
      }
      // `/` is the other convention people try, but not while they are typing.
      if (event.key === '/' && !open) {
        const target = event.target as HTMLElement | null;
        const typing =
          target?.tagName === 'INPUT' ||
          target?.tagName === 'TEXTAREA' ||
          target?.isContentEditable;
        if (!typing) {
          event.preventDefault();
          show(document.activeElement);
        }
      }
    };

    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, show]);

  const onCloseAutoFocus = useCallback((event: Event) => {
    const target = returnTo.current;
    returnTo.current = null;
    if (!target?.isConnected) return;
    event.preventDefault();
    target.focus();
  }, []);

  const warmUp = () => void loadDialog();

  return (
    <>
      {/* Discoverability: a palette nobody knows about is a palette nobody uses. */}
      <button
        type="button"
        onClick={(event) => show(event.currentTarget)}
        onPointerEnter={warmUp}
        onFocus={warmUp}
        aria-label={t.open}
        aria-keyshortcuts={apple ? 'Meta+K' : 'Control+K'}
        className="hidden h-[2.125rem] items-center gap-2 rounded-full border border-hairline px-3 font-mono text-[0.65rem] uppercase tracking-widest text-muted-foreground transition-colors hover:border-lime/40 hover:text-foreground md:inline-flex pointer-coarse:h-11"
      >
        <Terminal className="size-3.5" />
        <kbd className="rounded border border-hairline px-1.5 py-0.5 font-mono text-[0.6rem] tracking-normal">
          {apple ? '⌘K' : 'Ctrl K'}
        </kbd>
      </button>

      {wanted ? (
        <CommandPaletteDialog
          open={open}
          onOpenChange={setOpen}
          onCloseAutoFocus={onCloseAutoFocus}
          projects={projects}
          posts={posts}
        />
      ) : null}
    </>
  );
}
