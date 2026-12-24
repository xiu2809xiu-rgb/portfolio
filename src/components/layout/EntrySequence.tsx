'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { profileContent } from '@/content/localized/profile';
import { useT } from '@/i18n/LocaleProvider';
import { markIntroSeen } from './intro-guard';

/** Nothing to subscribe to: the answer below never changes once it is known. */
const noSubscription = () => () => {};

/** The site's quick-out curve, the same one the route transition uses. */
const EASE = 'cubic-bezier(0.16, 1, 0.3, 1)';

/*
  The curtain's motion, as keyframes of its own rather than the animation
  utilities. Those animate everything they might be asked to (opacity, a
  transform assembled from variables, and a blur), and Chrome cannot hand an
  animation like that to the compositor: it runs it frame by frame on the
  page's main thread, the thread that is busy evaluating scripts and
  hydrating the page in exactly this second. On a slow phone the fade froze,
  fully opaque, until the scripts were done with it.

  Each keyframe here moves one thing the compositor can run by itself, opacity
  or a plain transform, so the greeting keeps its timing however busy the page
  is. The release is the exception: visibility is changed on the main thread,
  but only once, when the curtain has already faded out of sight.
*/
const KEYFRAMES =
  '@keyframes intro-lift{to{opacity:0}}' +
  '@keyframes intro-release{to{visibility:hidden}}' +
  '@keyframes intro-settle{from{transform:translateY(0.5rem)}}' +
  '@keyframes intro-draw{from{transform:scaleX(0)}}';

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
 * the curtain fades away, whether or not a single script has loaded and however
 * busy the page is with the ones that have. JavaScript only takes the finished
 * curtain out of the document.
 *
 * The page underneath comes in the same HTML and is drawn behind the curtain
 * from the first paint (see template.tsx), so the curtain lifts onto the page
 * rather than onto black. That relies on the hero drawing its words from the
 * first paint as well, with nothing the main thread has to run: a hero whose
 * entrance waits for the scripts, or animates something the compositor cannot
 * (a blur, say), is still coming in when the curtain lifts on a slow phone.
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

  /*
    The guard marks the visit as started before the first paint, but it is an
    inline script, and it only runs on a page whose HTML the server sent whole.
    A 404 arrives as Next's empty error shell and is drawn by the browser, so
    the guard never ran there; marking it from here makes that page count as
    the start of the visit like any other. Everywhere else this repeats what
    the guard has already done.
  */
  useEffect(() => {
    markIntroSeen();
  }, []);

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
      Showing: wait for the curtain's own animations, the fade and the release
      after it, to finish. They may well have finished already — on a slow
      phone the scripts arrive after them — and then the promise is settled and
      this removes it straight away. The timer is for a browser without the
      animations API; it outlasts both.
    */
    const animations = curtain.current?.getAnimations?.() ?? [];
    if (animations.length) {
      Promise.all(animations.map((animation) => animation.finished)).then(remove, remove);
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
    <>
      <style>{KEYFRAMES}</style>
      <div
        ref={curtain}
        data-intro-curtain
        aria-hidden="true"
        className="fixed inset-0 z-[300] grid place-items-center bg-[#05070a]"
        /*
          A second after it first appears the curtain fades out over half a
          second, then stops being there at all. Until then it takes taps
          itself. Tapping a greeting is how people hurry one along, and a tap
          that fell through landed on whatever was hidden beneath it: the
          hero's booking link, or the menu.
        */
        style={{ animation: `intro-lift 0.5s ${EASE} 1s forwards, intro-release 0s 1.5s forwards` }}
      >
        {/*
          The name and role are at full opacity in the very first frame — the
          name only settles the last few pixels into place — so the first thing
          painted is the greeting, not a black screen waiting for a fade.
        */}
        <div className="flex flex-col items-center">
          <p
            className="font-heading text-2xl font-extrabold tracking-tight sm:text-3xl"
            style={{ animation: `intro-settle 0.5s ${EASE}` }}
          >
            RICHIE<span className="text-lime">.</span>KOH
          </p>

          <div
            className="mt-5 h-px w-40 origin-left bg-gradient-to-r from-lime to-aqua"
            style={{ animation: `intro-draw 1.1s ${EASE}` }}
          />

          <p className="mt-4 font-mono text-[0.62rem] uppercase tracking-[0.3em] text-muted-foreground">
            {profile.role}
          </p>
        </div>
      </div>
    </>
  );
}
