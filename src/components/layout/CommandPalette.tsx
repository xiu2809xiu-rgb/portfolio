'use client';

import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { Terminal } from 'lucide-react';
import { toast } from 'sonner';
import { chromeDict } from '@/i18n/dictionaries/chrome';
import { useT } from '@/i18n/LocaleProvider';
import type { CommandPaletteDialog, PaletteEntry } from './CommandPaletteDialog';

interface CommandPaletteProps {
  projects: PaletteEntry[];
  posts: PaletteEntry[];
}

type PaletteDialog = typeof CommandPaletteDialog;

/*
  The dialog and everything in it (cmdk, the dialog primitives, every entry)
  is its own chunk, fetched the first time anyone reaches for the palette.
  Pointing at or focusing the button starts the fetch early, so by the time it
  is pressed the code is usually there already.

  Fetched by hand rather than through next/dynamic, because the fetch can fail:
  the connection drops, or a deploy has replaced the files the open page was
  built from. next/dynamic throws that failure while rendering, and with no
  error boundary above the header it replaced the whole page with Next's error
  screen; React.lazy, underneath it, also keeps the failure, so the palette
  could not load again until a reload. Here a failed fetch is forgotten, and
  the next attempt starts afresh.
*/
let request: Promise<PaletteDialog> | null = null;
function loadDialog() {
  request ??= import('./CommandPaletteDialog').then(
    (mod) => mod.CommandPaletteDialog,
    (error: unknown) => {
      request = null;
      throw error;
    },
  );
  return request;
}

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
 *
 * If the dialog's code cannot be fetched, the page stays as it is and a
 * notice says so, and that a reload fetches it again: after a deploy, a
 * reload is the only way to the new files.
 */
export function CommandPalette({ projects, posts }: CommandPaletteProps) {
  const [open, setOpen] = useState(false);
  // The dialog, once its code has arrived; nothing is mounted until then.
  const [Dialog, setDialog] = useState<PaletteDialog | null>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  const t = useT(chromeDict).palette;
  const apple = useSyncExternalStore(noSubscription, onApple, () => false);
  const keys = apple ? '⌘K' : 'Ctrl K';
  const hintId = useId();

  const show = useCallback(
    (from: Element | null) => {
      returnTo.current = from instanceof HTMLElement && from !== document.body ? from : null;
      setOpen(true);
      loadDialog().then(
        (dialog) => setDialog(() => dialog),
        () => {
          // Nothing opened, so focus never moved and there is nothing to give back.
          returnTo.current = null;
          setOpen(false);
          toast.error(t.unavailable, {
            // Pressing again while it is still showing replaces it rather than stacking a second.
            id: 'palette-unavailable',
            description: t.unavailableDetail,
          });
        },
      );
    },
    [t],
  );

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

  // A failure here is left unsaid: if the visitor goes on to press the button,
  // that press fetches again, and it is the one that reports.
  const warmUp = () => {
    loadDialog().catch(() => {});
  };

  return (
    <>
      {/*
        Discoverability: a palette nobody knows about is a palette nobody uses.
        The tooltip carries the name and the shortcut, because the button shows
        neither in full: in Malay and Tamil the header's row has no room for
        the key hint, and the icon alone is all that is left. A screen reader
        is given the shortcut alone as the description, so it does not read
        the name out twice, and from a hidden copy: the visible hint is set in
        capitals, and Chrome passes them on ("CTRL K").
      */}
      <button
        type="button"
        onClick={(event) => show(event.currentTarget)}
        onPointerEnter={warmUp}
        onFocus={warmUp}
        aria-label={t.open}
        aria-keyshortcuts={apple ? 'Meta+K' : 'Control+K'}
        aria-describedby={hintId}
        title={`${t.open} · ${keys}`}
        className="hidden h-[2.125rem] items-center gap-2 rounded-full border border-hairline px-3 font-mono uppercase tracking-widest text-muted-foreground transition-colors hover:border-lime/40 hover:text-foreground md:inline-flex pointer-coarse:h-11"
      >
        <Terminal className="size-3.5" />
        <kbd className="rounded border border-hairline px-1.5 py-0.5 font-mono text-label tracking-normal">
          {keys}
        </kbd>
        <span id={hintId} hidden>
          {keys}
        </span>
      </button>

      {Dialog ? (
        <Dialog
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
