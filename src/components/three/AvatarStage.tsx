'use client';

import dynamic from 'next/dynamic';
import Image from 'next/image';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { homeDict } from '@/i18n/dictionaries/home';
import { useT } from '@/i18n/LocaleProvider';
import { useStillness } from '@/lib/use-stillness';
import { cn } from '@/lib/utils';
import { AVATAR_CLIPS, DEFAULT_CLIP } from './avatarClips';
import { AvatarParticleName } from './AvatarParticleName';
import { SceneBoundary } from './SceneBoundary';

/* three, React Three Fiber and the model's loaders: the heaviest script on the page. */
const AvatarScene = dynamic(() => import('./AvatarScene').then((mod) => mod.AvatarScene), {
  ssr: false,
});

/**
 * The avatar as it first appears in its Idle clip, drawn by the scene itself
 * with the same camera and lights. Shown wherever the 3D is not: to visitors
 * who asked for reduced motion, and if WebGL or a 3D file fails.
 */
const STILL = '/img/avatar/idle.webp';

/** How long the browser may stay busy before the 3D loads anyway. */
const IDLE_TIMEOUT_MS = 2500;

interface AvatarStageProps {
  className?: string;
  /** Show the clip switcher chips under the canvas. */
  controls?: boolean;
}

/**
 * The 3D avatar beside the headline, with its name and clip switcher.
 *
 * Rendered on the server like the rest of the hero, at its final size: the
 * card, the name and the chips are all in the first paint, so nothing moves
 * when the 3D arrives. The scene itself (AvatarScene) is loaded on its own:
 *
 *   - after the page has painted and the browser is idle, so it does not
 *     compete with the page's own script for the main thread;
 *   - only while the stage is near the screen, and once loaded it stays,
 *     drawing nothing while it is away;
 *   - never for visitors who asked for reduced motion, who get the still
 *     instead, as do visitors whose browser cannot draw it.
 *
 * Until the scene has compiled and drawn its first frame it stays invisible
 * behind a spinner, then fades in.
 */
export function AvatarStage({ className, controls = true }: AvatarStageProps) {
  const t = useT(homeDict).avatar;
  const still = useStillness();
  const hostRef = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [idle, setIdle] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [ready, setReady] = useState(false);
  /** `webgl`: this browser cannot draw it; `failed`: a file or the GPU let it down. */
  const [broken, setBroken] = useState<false | 'webgl' | 'failed'>(false);
  const [clip, setClip] = useState(DEFAULT_CLIP.track);
  /** Cycles through the clips until someone picks one by hand. */
  const [autoplay, setAutoplay] = useState(true);

  useEffect(() => {
    const node = hostRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => setNear(entries[0]?.isIntersecting ?? false),
      { rootMargin: '200px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  /*
    The scene waits for the browser to be idle once the page is up. Its script
    and the first look at the GPU used to land in the same second as the page's
    own hydration, and a click then could wait half a second for an answer.
  */
  useEffect(() => {
    if (typeof window.requestIdleCallback !== 'function') {
      const timer = window.setTimeout(() => setIdle(true), 300);
      return () => window.clearTimeout(timer);
    }
    const handle = window.requestIdleCallback(() => setIdle(true), { timeout: IDLE_TIMEOUT_MS });
    return () => window.cancelIdleCallback(handle);
  }, []);

  /* Once loaded, the scene stays mounted and only stops drawing while away. */
  if (near && idle && !still && !loaded) setLoaded(true);

  /**
   * Advance to the next clip when the current one has had time to play through.
   *
   * Each clip gets its own duration from `avatarClips.ts` rather than a fixed
   * interval, so a 3-second wave is not held on screen as long as a 12-second
   * dance. Paused while off-screen so a backgrounded tab is not cycling a rig
   * nobody is watching.
   */
  useEffect(() => {
    if (!autoplay || !near || !ready || still) return;

    const current = AVATAR_CLIPS.find((item) => item.track === clip) ?? DEFAULT_CLIP;
    // A beat on top of the clip length so it lands before cutting away.
    const holdMs = (current.seconds + 0.6) * 1000;

    const timer = setTimeout(() => {
      const index = AVATAR_CLIPS.findIndex((item) => item.track === clip);
      const next = AVATAR_CLIPS[(index + 1) % AVATAR_CLIPS.length];
      setClip(next.track);
    }, holdMs);

    return () => clearTimeout(timer);
  }, [autoplay, near, ready, still, clip]);

  /** A manual pick takes over — nobody wants the demo reel fighting their choice. */
  const selectClip = (track: string) => {
    setAutoplay(false);
    setClip(track);
  };

  const onReady = useCallback(() => setReady(true), []);
  const onUnsupported = useCallback(() => setBroken('webgl'), []);
  const onError = useCallback(() => setBroken((value) => value || 'failed'), []);

  const live = loaded && !still && !broken;
  /*
    A scene that goes away takes its first frame with it. Mounted again, when
    reduced motion is switched off in an open page, it starts behind the
    spinner until it has drawn, rather than as an empty card.
  */
  if (!live && ready) setReady(false);

  return (
    <div
      /*
        The column sets its own width rather than taking it from its widest
        child, which was the row of chips: with the chips hidden the card
        shrank to the width of the name under it.

        No wider than 46% of the screen's height, so on a short screen (a
        laptop browser window, a phone held sideways) the card is not taller
        than the screen it is on. Tall screens get the full 24rem.
      */
      className={cn(
        'flex w-full max-w-[22rem] flex-col items-center gap-4 sm:max-w-[min(24rem,46svh)]',
        className,
      )}
    >
      <div
        ref={hostRef}
        // What the card shows, for screenshots and tests that wait for the model.
        data-avatar={broken || still ? 'still' : ready ? 'ready' : 'loading'}
        className="relative aspect-[3/4] w-full overflow-hidden rounded-3xl border border-hairline bg-gradient-to-b from-white/[0.04] to-transparent"
      >
        {/* Lime floor glow behind the model. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-[radial-gradient(ellipse_at_bottom,rgba(180,255,57,0.16),transparent_70%)]"
        />

        {/*
          The still. Decided in CSS for reduced motion, so it is right in the
          first paint; lazily loaded, so visitors who never see it never fetch
          it. Decorative, like the canvas it stands in for: the name is below.
        */}
        <Image
          src={STILL}
          alt=""
          aria-hidden
          fill
          sizes="(min-width: 640px) 24rem, 22rem"
          className={cn('object-contain', broken ? 'block' : 'hidden motion-reduce:block')}
        />

        {live ? (
          <div
            data-avatar-scene
            className={cn(
              'absolute inset-0 transition-opacity duration-700 ease-out',
              ready ? 'opacity-100' : 'opacity-0',
            )}
          >
            <SceneBoundary onError={onError}>
              <AvatarScene
                clip={clip}
                active={near}
                shown={ready}
                onReady={onReady}
                onUnsupported={onUnsupported}
                onLost={onError}
              />
            </SceneBoundary>
          </div>
        ) : null}

        {!broken && !ready ? (
          <div className="absolute inset-0 grid place-items-center motion-reduce:hidden">
            <div className="size-6 animate-spin rounded-full border-2 border-hairline border-t-lime" />
          </div>
        ) : null}

        {/* Bottom-left: the thought bubble sits top-centre and was colliding here. */}
        <div className="pointer-events-none absolute bottom-4 left-4 rounded-full border border-hairline bg-black/40 px-2.5 py-1 font-mono text-[0.6rem] uppercase tracking-widest text-muted-foreground backdrop-blur">
          avatar.glb
        </div>
      </div>

      {/* Particle wordmark, sitting between the model and its clip switcher. */}
      <AvatarParticleName className="-mt-2" />

      {broken === 'webgl' ? (
        <p className="text-center font-mono text-xs text-muted-foreground">
          {t.unavailable(<br />)}
        </p>
      ) : null}

      {controls && !broken ? (
        /* No animation to pick under reduced motion: hidden in CSS, so the first paint is already right. */
        <div
          className="flex flex-wrap items-center justify-center gap-1.5 motion-reduce:hidden"
          role="group"
          aria-label={t.controlsLabel}
        >
          <button
            type="button"
            onClick={() => setAutoplay((value) => !value)}
            aria-pressed={autoplay}
            title={t.autoTitle(autoplay)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[0.65rem] uppercase tracking-widest transition-all',
              autoplay
                ? 'border-lime/50 bg-lime/12 text-lime'
                : 'border-hairline text-muted-foreground hover:border-lime/30 hover:text-foreground',
            )}
          >
            {autoplay ? <Pause className="size-3" /> : <Play className="size-3" />}
            {t.auto}
          </button>

          {AVATAR_CLIPS.map((item) => (
            <button
              key={item.track}
              type="button"
              onClick={() => selectClip(item.track)}
              aria-pressed={clip === item.track}
              className={cn(
                'rounded-full border px-3 py-1.5 font-mono text-[0.65rem] uppercase tracking-widest transition-all',
                clip === item.track
                  ? 'border-lime/50 bg-lime/12 text-lime'
                  : 'border-hairline text-muted-foreground hover:border-lime/30 hover:text-foreground',
              )}
            >
              {t.clips[item.id]}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
