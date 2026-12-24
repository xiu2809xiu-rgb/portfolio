'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { Environment, PerspectiveCamera } from '@react-three/drei';
import { Pause, Play } from 'lucide-react';
import * as THREE from 'three';
import { homeDict } from '@/i18n/dictionaries/home';
import { useT } from '@/i18n/LocaleProvider';
import { cn } from '@/lib/utils';
import { AVATAR_CLIPS, DEFAULT_CLIP } from './avatarClips';
import { AvatarModel } from './AvatarModel';
import { AvatarParticleName } from './AvatarParticleName';

interface AvatarStageProps {
  className?: string;
  /** Show the clip switcher chips under the canvas. */
  controls?: boolean;
}

/** Whether this browser can give a page WebGL at all; asked once a page load. */
let webgl: boolean | undefined;

/**
 * Cheap WebGL probe — cheaper than mounting a Canvas and catching its throw.
 *
 * Asked once and remembered, and the context it makes is let go at once. It
 * used to be asked by every first render of the stage, and a visit to the home
 * page from another page renders the stage over and over while the page's
 * pieces arrive, each try thrown away: dozens of contexts in a second or two,
 * each kept until it was collected, and Chrome warning that it had too many
 * and was dropping the oldest, which could as well be one the page draws with.
 */
function hasWebGL(): boolean {
  if (webgl === undefined) {
    try {
      const canvas = document.createElement('canvas');
      const context = (canvas.getContext('webgl2') ??
        canvas.getContext('webgl') ??
        canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
      webgl = context !== null;
      context?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      webgl = false;
    }
  }
  return webgl;
}

/**
 * Canvas wrapper for the 3D avatar.
 *
 * Everything expensive is deferred: the canvas only mounts once it scrolls into
 * view (via IntersectionObserver) and the frameloop parks on `demand` whenever it
 * leaves, so an off-screen avatar costs nothing. WebGL failures and reduced-motion
 * both fall back to a still photograph rather than an empty box.
 */
export function AvatarStage({ className, controls = true }: AvatarStageProps) {
  const t = useT(homeDict).avatar;
  const hostRef = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [clip, setClip] = useState(DEFAULT_CLIP.track);
  const [failed, setFailed] = useState(false);
  /** Cycles through the clips until someone picks one by hand. */
  const [autoplay, setAutoplay] = useState(true);

  /**
   * In a lazy initialiser rather than an effect: the stage is imported with
   * `ssr: false`, so `document` exists on the very first render and the answer
   * never changes for the life of the page.
   */
  const [supported] = useState(hasWebGL);

  useEffect(() => {
    const node = hostRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => setVisible(entries[0]?.isIntersecting ?? false),
      { rootMargin: '200px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  /**
   * Advance to the next clip when the current one has had time to play through.
   *
   * Each clip gets its own duration from `avatarClips.ts` rather than a fixed
   * interval, so a 3-second wave is not held on screen as long as a 12-second
   * dance. Paused while off-screen so a backgrounded tab is not cycling a rig
   * nobody is watching.
   */
  useEffect(() => {
    if (!autoplay || !visible || failed) return;

    const current = AVATAR_CLIPS.find((item) => item.track === clip) ?? DEFAULT_CLIP;
    // A beat on top of the clip length so it lands before cutting away.
    const holdMs = (current.seconds + 0.6) * 1000;

    const timer = setTimeout(() => {
      const index = AVATAR_CLIPS.findIndex((item) => item.track === clip);
      const next = AVATAR_CLIPS[(index + 1) % AVATAR_CLIPS.length];
      setClip(next.track);
    }, holdMs);

    return () => clearTimeout(timer);
  }, [autoplay, visible, failed, clip]);

  /** A manual pick takes over — nobody wants the demo reel fighting their choice. */
  const selectClip = (track: string) => {
    setAutoplay(false);
    setClip(track);
  };

  const usable = supported && !failed;

  return (
    <div className={cn('flex flex-col items-center gap-4', className)}>
      <div
        ref={hostRef}
        className="relative aspect-[3/4] w-full max-w-[22rem] overflow-hidden rounded-3xl border border-hairline bg-gradient-to-b from-white/[0.04] to-transparent sm:max-w-sm"
      >
        {/* Lime floor glow behind the model. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-[radial-gradient(ellipse_at_bottom,rgba(180,255,57,0.16),transparent_70%)]"
        />

        {usable && visible ? (
          <Canvas
            /*
              Full retina. The avatar is the centrepiece and sits in a ~350px
              box, so the extra pixels cost little and are the difference between
              crisp and soft on a high-DPI screen.
            */
            dpr={[1, 2]}
            /*
              PCF by name. `true` or "soft" asks three for PCFSoftShadowMap,
              which three 0.185 replaces with PCF and a deprecation warning on
              every configure; the result was PCF all along.
            */
            shadows="percentage"
            frameloop={visible ? 'always' : 'demand'}
            gl={{
              antialias: true,
              alpha: true,
              powerPreference: 'high-performance',
              // ACES filmic keeps the lime rim light from clipping to white where
              // it hits the shoulders, and holds detail in the dark trousers.
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.15,
            }}
            onCreated={({ gl }) => gl.setClearAlpha(0)}
            onError={() => setFailed(true)}
            className="!absolute inset-0"
          >
            {/*
              Far enough back, and low enough, that the shoes stay inside the
              card in every clip: at [0, 0.15, 3.1] the soles touched the
              bottom edge in all seven. The headroom above is the speech
              bubble's, and it grows a little.
            */}
            <PerspectiveCamera makeDefault position={[0, 0.06, 3.5]} fov={38} />

            <ambientLight intensity={0.55} />
            <directionalLight
              position={[3, 4, 3]}
              intensity={2.1}
              castShadow
              shadow-mapSize={[2048, 2048]}
              shadow-bias={-0.0005}
            />
            {/* Rim lights, kept low and placed behind the shoulders rather than
                above: aimed higher they wash the top of the hair green instead of
                just catching the silhouette edge. */}
            <directionalLight position={[-3, 0.4, -2.5]} intensity={0.75} color="#b4ff39" />
            <directionalLight position={[2.5, 0.2, -3]} intensity={0.4} color="#39ffd8" />
            {/* Soft fill under the chin so the face is not lost in shadow. */}
            <directionalLight position={[0, -1.5, 2]} intensity={0.35} color="#ffffff" />

            <Suspense fallback={null}>
              <AvatarModel clip={clip} />
              {/* `studio` has broader, softer sources than `city`, which reads
                  better on skin than city's hard window reflections. */}
              <Environment preset="studio" environmentIntensity={0.55} />
            </Suspense>
          </Canvas>
        ) : null}

        {!usable ? (
          <div className="absolute inset-0 grid place-items-center px-6 text-center">
            <p className="font-mono text-xs text-muted-foreground">{t.unavailable(<br />)}</p>
          </div>
        ) : null}

        {usable && !visible ? (
          <div className="absolute inset-0 grid place-items-center">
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

      {controls && usable ? (
        <div
          className="flex max-w-[22rem] flex-wrap items-center justify-center gap-1.5 sm:max-w-sm"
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
