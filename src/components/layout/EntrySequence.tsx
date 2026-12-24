'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { profileContent } from '@/content/localized/profile';
import { useT } from '@/i18n/LocaleProvider';

/** Nothing to subscribe to: the answer below never changes once it is known. */
const noSubscription = () => () => {};

/**
 * Brief branded entry curtain: the home page's greeting, once per visit.
 *
 * The original site ran a fake percentage counter on a timer, which is the thing
 * everyone rightly complains about — it lies, and it holds the page hostage for a
 * fixed duration whether or not anything is loading. The version after that
 * waited for the browser's load event, which on a phone meant waiting for every
 * script and image on the page: the curtain itself sat blank until the scripts
 * had run, then held the finished page back for seconds more.
 *
 * Now nothing about it waits. The server's HTML draws the curtain and its
 * wordmark, visible in the first frame, and plain CSS animates from there: the
 * name settles into place, the line draws, and a second after the first paint
 * the curtain fades away, whether or not a single script has loaded. The page
 * underneath comes in the same HTML and is drawn at full opacity behind it, so
 * the curtain lifts onto the page rather than onto black. JavaScript only takes
 * the finished curtain out of the document.
 *
 * Whether it shows at all is decided before first paint by `introGuardScript`
 * in `./intro-guard`: only on the home page, only the first page of a visit,
 * never for reduced motion. That script lives in its own file, outside this
 * client module, for a reason explained there.
 */
export function EntrySequence() {
  const { profile } = useT(profileContent);
  const curtain = useRef<HTMLDivElement>(null);

  /*
    A curtain is only ever one the server drew. While React hydrates the
    server's HTML this reads the server's answer, true; in a tree the browser
    builds on its own — a page whose server render failed and is drawn by the
    client instead — it reads false, so a curtain never appears halfway through
    a visit. The state keeps the first answer, which is the one that counts.
  */
  const fromServer = useSyncExternalStore(
    noSubscription,
    () => false,
    () => true,
  );
  const [present, setPresent] = useState(fromServer);

  useEffect(() => {
    if (!present) return;
    const root = document.documentElement;
    let cancelled = false;

    /*
      Out of the DOM, and marked so CSS hides it at once if anything renders
      it again. On a page where the guard said no, the curtain was never
      visible: this runs on the next frame purely to tidy up.
    */
    const remove = () => {
      if (cancelled) return;
      root.dataset.intro = 'skip';
      setPresent(false);
    };

    if (root.dataset.intro === 'skip') {
      const frame = requestAnimationFrame(remove);
      return () => {
        cancelled = true;
        cancelAnimationFrame(frame);
      };
    }

    /*
      Showing: wait for the curtain's own fade to finish. It may well have
      finished already — on a slow phone the scripts arrive after it — and then
      the promise is settled and this removes it straight away. The timer is
      for a browser without the animations API; it outlasts the fade.
    */
    const lift = curtain.current?.getAnimations?.()[0];
    if (lift) {
      lift.finished.then(remove, remove);
      return () => {
        cancelled = true;
      };
    }
    const timer = window.setTimeout(remove, 1600);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [present]);

  if (!present) return null;

  return (
    <div
      ref={curtain}
      data-intro-curtain
      aria-hidden="true"
      /*
        The fade: a second after the curtain first appears it fades out over
        half a second and stays faded. pointer-events-none for its whole short
        life, so a tap or a scroll in that second reaches the page beneath
        instead of being swallowed.
      */
      className="pointer-events-none fixed inset-0 z-[300] grid place-items-center bg-[#05070a] animate-out fade-out fill-mode-forwards delay-1000 animation-duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]"
    >
      {/*
        The name and role are at full opacity in the very first frame — the
        name only settles the last few pixels into place — so the first thing
        painted is the greeting, not a black screen waiting for a fade.
      */}
      <div className="flex flex-col items-center">
        <p className="font-heading text-2xl font-extrabold tracking-tight animate-in slide-in-from-bottom-2 animation-duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] sm:text-3xl">
          RICHIE<span className="text-lime">.</span>KOH
        </p>

        <div className="mt-5 h-px w-40 origin-left bg-gradient-to-r from-lime to-aqua animate-in zoom-in animation-duration-1100 ease-[cubic-bezier(0.16,1,0.3,1)]" />

        <p className="mt-4 font-mono text-[0.62rem] uppercase tracking-[0.3em] text-muted-foreground">
          {profile.role}
        </p>
      </div>
    </div>
  );
}
