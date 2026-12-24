'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { makeCarHandle, type CarHandle, type CarPose } from '@/components/drive/car-handle';
import {
  loadDrive,
  makeZoneState,
  resumeZone,
  saveDrive,
  type ZoneState,
} from '@/components/drive/Zones';
import { daylightAt, elevationAt, makeClock, type DayNight } from '@/components/drive/useDayNight';
import { EngineAudio } from '@/components/drive/engine-audio';
import { Hud } from '@/components/drive/Hud';
import { isDownloadFailure, SceneBoundary } from '@/components/drive/SceneBoundary';
import { useFingerTap } from '@/components/drive/TouchControls';
import { DEFAULT_VEHICLE, vehicleById } from '@/content/drive-vehicles';
import { driveVehiclesContent } from '@/content/localized/drive-vehicles';
import { driveDict } from '@/i18n/dictionaries/drive';
import { useT } from '@/i18n/LocaleProvider';
import {
  QUALITIES,
  setQuality,
  stepDown,
  useQuality,
  type QualityId,
} from '@/components/drive/quality';
import dynamic from 'next/dynamic';
import { Link } from '@/i18n/Link';
import { ArrowLeft, TriangleAlert, Volume2, VolumeX } from 'lucide-react';
import { REDUCED_MOTION_QUERY, useStillness } from '@/lib/use-stillness';
import { cn } from '@/lib/utils';

/**
 * Runs `load` again if it fails, after each of `waits` in turn.
 *
 * For the scene's download. A failed request is retried once by the bundler's
 * own loader, straight away, which does not ride out a connection that drops
 * for a second. And once the scene's import has failed it stays failed: the
 * component that loads it is built once, so neither Start again nor leaving
 * and coming back can try again — only a reload can.
 */
function withRetries<T>(load: () => Promise<T>, waits: readonly number[] = [1000, 3000]): Promise<T> {
  return load().catch((error: unknown) => {
    const [wait, ...rest] = waits;
    if (wait === undefined) throw error;
    return new Promise<void>((resolve) => setTimeout(resolve, wait)).then(() => withRetries(load, rest));
  });
}

/*
  ssr:false is not optional here. Rapier is a WebAssembly module and three needs a
  WebGL context; both explode on the server. The loading state is what a visitor
  looks at while roughly a megabyte of physics engine arrives, when Start is
  pressed before the prefetch below has brought it in.

  The import stays written inside the call, retries and all: that is where the
  bundler looks for it, to load the scene's files the way the prefetch below
  does and to leave the scene out of the server's build.
*/
const DriveScene = dynamic(
  () => withRetries(() => import('@/components/drive/DriveScene')).then((m) => m.DriveScene),
  {
    ssr: false,
    loading: () => <SceneLoading />,
  },
);

/*
  The same import again, for the prefetch in DriveClient: rendered, this fetches
  and runs the scene's code, then draws nothing. It goes through next/dynamic
  like the scene, so it loads the very same files. A bare import() of the same
  module does not: it gets a loader of its own, with one file the scene's does
  not use, and the server build bundles the whole scene for it. It never fails:
  a prefetch that cannot load only loses its head start, and Start tries again.
*/
const ScenePrefetch = dynamic(
  () =>
    import('@/components/drive/DriveScene').then(
      () => Nothing,
      () => Nothing,
    ),
  { ssr: false },
);

/*
  …and before it, the three libraries the scene is built on, one at a time.
  Loaded together, all of the scene's code was run in a single task as its
  last file arrived: 0.4 s on a slow phone, during which a tap on the start
  card did nothing. Each step runs one library and yields before the next, so
  the work is the same but no part of it holds the page for long; the scene's
  own import then finds them already run. Through next/dynamic like the rest,
  so they stay out of the server's build, and a step that fails only moves on.
*/
const PrefetchThree = dynamic(() => import('three').then(() => Loaded, () => Loaded), { ssr: false });
const PrefetchFiber = dynamic(() => import('@react-three/fiber').then(() => Loaded, () => Loaded), {
  ssr: false,
});
const PrefetchRapier = dynamic(() => import('@react-three/rapier').then(() => Loaded, () => Loaded), {
  ssr: false,
});

function Nothing() {
  return null;
}

/** Draws nothing; once loaded, waits for a quiet moment and moves the prefetch on. */
function Loaded({ then }: { then: () => void }) {
  useEffect(() => {
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(then, { timeout: 500 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(then, 50);
    return () => window.clearTimeout(id);
  }, [then]);
  return null;
}

/*
  "A small screen", below, is one narrower than 768px or 500px tall or less —
  a phone either way up, and the two compact arrangements of the HUD. Tailwind
  only finds whole class names, so that media query is spelled out in each
  class that uses it rather than built from a variable.
*/

/** The way back and the mute button. A finger gets at least 44px of height. */
const CORNER_BUTTON =
  'absolute z-20 inline-flex items-center gap-2 rounded-full border border-white/12 bg-black/45 px-4 py-2 font-mono text-[0.62rem] uppercase tracking-[0.2em] text-white/70 backdrop-blur transition-colors hover:border-lime/50 hover:text-white pointer-coarse:min-h-11';

/** Once driving on a small screen: a round 44px icon in the top row, inside the safe area. */
const CORNER_ICON =
  '[@media(max-width:767px),(max-height:500px)]:top-[max(.75rem,env(safe-area-inset-top))] [@media(max-width:767px),(max-height:500px)]:size-11 [@media(max-width:767px),(max-height:500px)]:justify-center [@media(max-width:767px),(max-height:500px)]:p-0';

const CORNER_GLYPH = 'size-3.5 [@media(max-width:767px),(max-height:500px)]:size-4';

/** The words an icon replaces stay, for screen readers. */
const CORNER_ICON_LABEL = '[@media(max-width:767px),(max-height:500px)]:sr-only';

/**
 * On a small screen the start card scrolls in a box that begins below the way
 * back — nothing slides under it — and fades in at that top edge.
 *
 * What the keyboard moves to is scrolled clear of Start, pinned below (the
 * bar's height, from SMALL_START_BAR and SMALL_START_BUTTON): left to itself,
 * the browser stopped as soon as a card or the sound switch reached the
 * bottom edge, which put it behind the bar, focus and all.
 */
const SMALL_SCROLL_AREA =
  '[@media(max-width:767px),(max-height:500px)]:absolute [@media(max-width:767px),(max-height:500px)]:inset-x-0 [@media(max-width:767px),(max-height:500px)]:bottom-0 [@media(max-width:767px),(max-height:500px)]:top-[calc(max(1.25rem,env(safe-area-inset-top))+3.5rem)] [@media(max-width:767px),(max-height:500px)]:h-auto [@media(max-width:767px),(max-height:500px)]:px-[max(1.5rem,env(safe-area-inset-left),env(safe-area-inset-right))] [@media(max-width:767px),(max-height:500px)]:pb-0 [@media(max-width:767px),(max-height:500px)]:pt-4 [@media(max-width:767px),(max-height:500px)]:[mask-image:linear-gradient(to_bottom,transparent,black_1rem)] [@media(max-width:767px),(max-height:500px)]:scroll-pb-[calc(4.5rem+max(1rem,env(safe-area-inset-bottom)))]';

/**
 * …and Start is pinned to its bottom edge, over a fade, clear of the home
 * indicator. The fade lets taps through to the cards seen in it; below it,
 * the row Start sits in takes them, so nothing hidden under the bar can be
 * picked by a tap beside the button.
 */
const SMALL_START_BAR =
  '[@media(max-width:767px),(max-height:500px)]:pointer-events-none [@media(max-width:767px),(max-height:500px)]:sticky [@media(max-width:767px),(max-height:500px)]:bottom-0 [@media(max-width:767px),(max-height:500px)]:z-10 [@media(max-width:767px),(max-height:500px)]:mt-2 [@media(max-width:767px),(max-height:500px)]:bg-linear-to-t [@media(max-width:767px),(max-height:500px)]:from-[#04060a] [@media(max-width:767px),(max-height:500px)]:from-60% [@media(max-width:767px),(max-height:500px)]:to-transparent [@media(max-width:767px),(max-height:500px)]:pt-6';

const SMALL_START_ROW =
  '[@media(max-width:767px),(max-height:500px)]:pointer-events-auto [@media(max-width:767px),(max-height:500px)]:pb-[max(1rem,env(safe-area-inset-bottom))]';

const SMALL_START_BUTTON =
  '[@media(max-width:767px),(max-height:500px)]:mt-0 [@media(max-width:767px),(max-height:500px)]:min-h-12 [@media(max-width:767px),(max-height:500px)]:w-full [@media(max-width:767px),(max-height:500px)]:max-w-xs [@media(max-width:767px),(max-height:500px)]:justify-center';

/*
  Keys on a keyboard, thumbs on a touch screen. Both lists are in the HTML and
  a media query shows one, so the server's page is right for both without
  knowing which it is talking to.
*/
const KEYS_ONLY = '[@media(hover:none)_and_(pointer:coarse)]:hidden';
const TOUCH_ONLY = 'hidden [@media(hover:none)_and_(pointer:coarse)]:grid';
const SMALL_LIST_END =
  '[@media(max-width:767px),(max-height:500px)]:mt-6 [@media(max-width:767px),(max-height:500px)]:pb-6';

/* ── Pinch zoom ──────────────────────────────────────────────────────────── */

const subscribeToZoom = (onChange: () => void) => {
  const viewport = window.visualViewport;
  viewport?.addEventListener('resize', onChange);
  return () => viewport?.removeEventListener('resize', onChange);
};

/* A hair over 1, so rounding in the browser's own number does not count. */
const zoomedIn = () => (window.visualViewport?.scale ?? 1) > 1.01;

/** Whether the visitor has pinched the page bigger than it is laid out. */
function useZoomedIn(): boolean {
  return useSyncExternalStore(subscribeToZoom, zoomedIn, () => false);
}

/*
  What the page speaks from, left out when everything behind the drive is
  made inert: Next's announcer, which names the page just arrived at a moment
  after the drive has made the rest inert, and the toasts. They take no
  focus, and a screen reader hears nothing from an inert one: arriving at the
  drive went unannounced.
*/
const LIVE_REGIONS = 'next-route-announcer, [aria-live]';

/* ── The drive kept for the tab ──────────────────────────────────────────── */

/*
  Read as the page is drawn, and written only as a drive is left, so nothing
  ever needs to announce a change. The server has none, so the page it sends
  has the defaults and the kept choices follow in the same commit, as
  useZoomedIn's answer does.
*/
const keptUnchanging = () => () => {};
const keptBody = () => loadDrive()?.vehicle ?? null;
const keptSound = () => loadDrive()?.sound ?? null;
const keptNothing = () => null;

/** Where a car was left: where it last stood, or where it was still to be built. A copy, as the car writes its pose in place. */
function whereLeft(car: CarHandle): CarPose | null {
  const pose = car.pose ?? car.resumeAt;
  return pose ? { ...pose } : null;
}

export function DriveClient() {
  const t = useT(driveDict);
  const reduced = useStillness();
  const zoomed = useZoomedIn();
  const [started, setStarted] = useState(false);
  /*
    The car and the sound as picked on the start card, or, until something
    is picked, as they were for the drive this tab last left.
  */
  const [pickedVehicle, setVehicleId] = useState<string | null>(null);
  const [pickedSound, setSoundOn] = useState<boolean | null>(null);
  const keptVehicle = useSyncExternalStore(keptUnchanging, keptBody, keptNothing);
  const keptSoundOn = useSyncExternalStore(keptUnchanging, keptSound, keptNothing);
  const vehicleId = pickedVehicle ?? (keptVehicle ? vehicleById(keptVehicle).id : DEFAULT_VEHICLE);
  const soundOn = pickedSound ?? keptSoundOn ?? true;
  const qualityId = useQuality();
  /*
    The tier the scene on screen was built with, fixed when it is built: at
    Start and at each rebuild. The chosen tier can change under a scene —
    losing the context steps it down — and handed straight to that scene, the
    change reconfigured a renderer that had just been lost: hard shadows over
    a soft-shadow map, so if the browser restored the context, every shadowed
    draw under the panel failed. A step down is for the next scene.
  */
  const [sceneQuality, setSceneQuality] = useState<QualityId>(qualityId);
  const [lost, setLost] = useState(false);
  /* Whether losing the context dropped the tier, which the panel then says; at the bottom tier it cannot. */
  const [steppedDown, setSteppedDown] = useState(false);
  /* Bumped to build a fresh Canvas — and with it a fresh GL context. */
  const [sceneKey, setSceneKey] = useState(0);
  const hostRef = useRef<HTMLDivElement>(null);
  const handle = useRef<CarHandle>(makeCarHandle());
  /*
    The handle the scene on screen was built with, in a ref of its own; the
    one above follows the newest car, for the HUD, the sound and what is
    kept. A scene being replaced runs on until React takes it down: after a
    context lost out of sight, for a frame or more once the new handle is
    made. While both scenes read the one ref, the old car took the place
    the new car was to be built at for its own, and the new car began back
    at the start. Null until the first Start.
  */
  const [sceneHandle, setSceneHandle] = useState<React.RefObject<CarHandle> | null>(null);
  /*
    The clock and the current district live in refs shared with the scene. They
    change continuously, and putting either in React state would re-render this
    tree — and with it the canvas — many times a second.
  */
  const clockRef = useRef<DayNight>(makeClock());
  const zoneRef = useRef<ZoneState>(makeZoneState());
  const [audio, setAudio] = useState<EngineAudio | null>(null);
  /* Mirrors `audio` so teardown does not have to depend on it — see below. */
  const audioRef = useRef<EngineAudio | null>(null);

  const rebuild = useCallback((tier: QualityId) => {
    /*
      A new handle for the new scene, before it mounts, in the page's ref
      and in one of the scene's own. The page's ref outlives the rebuild;
      left as it was, it would still point at a rigid body Rapier has
      already freed — and the first reader to touch it traps in wasm. The
      new car is built where the old one stood, or where it was going to be.
    */
    handle.current = makeCarHandle(whereLeft(handle.current));
    setSceneHandle({ current: handle.current });
    if (zoneRef.current) zoneRef.current.active = null;
    setSceneQuality(tier);
    setLost(false);
    setSceneKey((key) => key + 1);
  }, []);

  const restart = useCallback(() => rebuild(qualityId), [rebuild, qualityId]);

  /*
    The rebuild waiting for the page to come back into view, after the context
    went while it was out of sight (see below). It listens from the moment the
    loss is reported. Left to an effect, it began listening only once React had
    got round to it, and a page that came back in the meantime — a browser may
    report the loss just as the page comes back — was never rebuilt: a dead
    canvas with the HUD running over it, and no panel.
  */
  const awayRef = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      if (awayRef.current) document.removeEventListener('visibilitychange', awayRef.current);
      awayRef.current = null;
    },
    [],
  );

  /*
    A lost context does not come back on its own. The browser only retries if the
    driver has resources to spare, and one that has just run out generally has
    not — so the canvas stays blank white with the HUD still ticking over it.
    Stepping the tier down and offering a restart is the only thing that actually
    helps, and it beats leaving someone looking at a white page.

    Except when the page was out of sight. A browser takes the memory back
    from a page nobody is looking at, and that says nothing about whether the
    GPU can draw the scene: the panel blamed the GPU and the tier was turned
    down for good, on a phone that had only been put down to answer a message.
    The scene is built again on the same tier instead, once the page is back
    in view.
  */
  const handleContextLost = useCallback(
    (inBackground: boolean) => {
      if (inBackground) {
        if (document.visibilityState === 'visible') {
          rebuild(sceneQuality);
        } else if (!awayRef.current) {
          const back = () => {
            if (document.visibilityState !== 'visible') return;
            document.removeEventListener('visibilitychange', back);
            awayRef.current = null;
            rebuild(sceneQuality);
          };
          awayRef.current = back;
          document.addEventListener('visibilitychange', back);
        }
        return;
      }
      setLost(true);
      const next = stepDown(sceneQuality);
      if (next) setQuality(next);
      setSteppedDown(next !== null);
    },
    [rebuild, sceneQuality],
  );

  /*
    Which scene has been shown. A scene holds the world back while its shaders
    compile (DriveScene), and the page goes on showing it loading until then;
    a rebuilt scene starts unshown, as it has a key of its own.
  */
  const [shownScene, setShownScene] = useState(-1);
  const shown = shownScene === sceneKey;
  const handleShown = useCallback(() => setShownScene(sceneKey), [sceneKey]);

  /*
    This GPU cannot draw the tier at all (see DriveScene). Rebuild on the safe
    tier before anyone sees a black screen, and keep it for next time, as a
    lost context would.
  */
  const handleTierUnsupported = useCallback(() => {
    setQuality('safe');
    rebuild('safe');
  }, [rebuild]);

  /* Arrow keys and space drive the car; they must not also scroll the page. */
  useEffect(() => {
    if (!started) return;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, [started]);

  /*
    Nothing behind the drive can take focus while it is on the page. It covers
    the whole page, the site's header and footer included, but to the keyboard
    they were still there: from the start card, the first six presses of Tab
    went to links under it, and once driving, Tab went on from the time slider
    to the footer's, with the focus nowhere to be seen. Everything in the body
    but the drive is made inert while it is here, and given back as it goes.
    What was inert already is left as it was, and so are the live regions
    (see LIVE_REGIONS).
  */
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const behind = Array.from(document.body.children).filter(
      (child) => !child.contains(host) && !child.hasAttribute('inert') && !child.matches(LIVE_REGIONS),
    );
    for (const element of behind) element.setAttribute('inert', '');
    return () => {
      for (const element of behind) element.removeAttribute('inert');
    };
  }, [reduced]);

  /*
    An AudioContext created outside a user gesture starts suspended, so it is
    built here — in the handler for a button that says "Start engine", which is
    about as clear a piece of consent as this could ask for. Sound is on by
    default for exactly that reason, and can be turned off before starting or at
    any point afterwards.
  */
  const start = useCallback(() => {
    /*
      A drive this tab left before is taken up where it was: the chapters
      found, the time of day and the car's place. Start is still pressed for
      it, as sound may only begin from a press, and the scene loads anyway.
    */
    const kept = loadDrive();
    if (kept) {
      resumeZone(zoneRef.current, kept.visited);
      const clock = clockRef.current;
      clock.t = kept.t;
      clock.elevation = elevationAt(kept.t);
      clock.daylight = daylightAt(clock.elevation);
      handle.current.resumeAt = kept.car;
    }
    const engine = new EngineAudio(vehicleById(vehicleId), { car: handle, zone: zoneRef });
    engine.start();
    engine.setMuted(!soundOn);
    audioRef.current = engine;
    setAudio(engine);
    setSceneHandle({ current: handle.current });
    setSceneQuality(qualityId);
    /* A key of its own for each drive's scene, so it starts unshown. A drive
       ended by Reduce Motion kept the key it had, already marked shown, and
       the next Start put the HUD over a world still held back, with no
       loading state. */
    setSceneKey((key) => key + 1);
    setStarted(true);
  }, [soundOn, vehicleId, qualityId]);

  /*
    Empty dependencies, reading through a ref. Keyed on `audio` instead, this
    would be a cleanup with no setup — and StrictMode's mount/unmount/mount in
    development runs that cleanup immediately after the context is created,
    tearing down the audio graph the moment it is built.
  */
  useEffect(
    () => () => {
      audioRef.current?.dispose();
      audioRef.current = null;
    },
    [],
  );

  /*
    Reduce Motion switched on mid-drive puts the notice below in the drive's
    place. That takes the scene away but not this component, so the engine —
    and the horn, if it was held — went on sounding, with the mute button gone
    and nothing on the page to stop it. The drive ends instead, as if left:
    the sound stops, and switching the setting back off shows the start card.
  */
  useEffect(() => {
    if (!started) return;
    const query = window.matchMedia(REDUCED_MOTION_QUERY);
    const stop = () => {
      if (!query.matches) return;
      audioRef.current?.dispose();
      audioRef.current = null;
      setAudio(null);
      /* As for a rebuild: the next scene must not find this one's car, but is built where it was. */
      handle.current = makeCarHandle(whereLeft(handle.current));
      if (zoneRef.current) zoneRef.current.active = null;
      setLost(false);
      setStarted(false);
    };
    query.addEventListener('change', stop);
    return () => query.removeEventListener('change', stop);
  }, [started]);

  /*
    The engine is fed from the frame loop, and a page out of sight draws no
    frames: switched away from mid-drive, the drone went on from the background
    at whatever revs it had, until the page was closed or came back. It goes
    quiet with the page instead, and picks up again with it.
  */
  useEffect(() => {
    if (!started) return;
    const follow = () => {
      if (document.visibilityState === 'hidden') audioRef.current?.pause();
      else audioRef.current?.resume();
    };
    document.addEventListener('visibilitychange', follow);
    return () => document.removeEventListener('visibilitychange', follow);
  }, [started]);

  /*
    Coming back, the sound is asked to resume, but a browser can refuse a page
    that is not being touched: Safari on an iPhone may leave it suspended after
    another app has had the audio, and then nothing asked again, so the engine
    stayed silent for the rest of the drive. Any touch, click or key press while
    driving asks again if it is not running, and that is a gesture it accepts.
  */
  useEffect(() => {
    if (!started) return;
    const wake = () => audioRef.current?.wake();
    const events = ['pointerup', 'touchend', 'keydown'] as const;
    for (const name of events) window.addEventListener(name, wake, { capture: true, passive: true });
    return () => {
      for (const name of events) window.removeEventListener(name, wake, { capture: true });
    };
  }, [started]);

  const toggleSound = useCallback(() => {
    audio?.setMuted(soundOn);
    setSoundOn(!soundOn);
  }, [audio, soundOn]);

  /*
    The drive is kept for the tab as it is left (see zone-state.ts): as the
    page goes, as it is put out of sight, which on a phone may be the last
    word it gets, and as the drive leaves the page within the site. The car's
    place comes from the last physics step, which the handle keeps after the
    car itself has gone.
  */
  useEffect(() => {
    if (!started) return;
    const keep = () =>
      saveDrive({
        visited: [...zoneRef.current.visited],
        t: clockRef.current.t,
        car: whereLeft(handle.current),
        vehicle: vehicleId,
        sound: soundOn,
      });
    const keepIfHidden = () => {
      if (document.visibilityState === 'hidden') keep();
    };
    window.addEventListener('pagehide', keep);
    document.addEventListener('visibilitychange', keepIfHidden);
    return () => {
      window.removeEventListener('pagehide', keep);
      document.removeEventListener('visibilitychange', keepIfHidden);
      keep();
    };
  }, [started, vehicleId, soundOn]);

  /* The way back and mute answer a finger even while another is on a control. */
  const backTap = useFingerTap<HTMLAnchorElement>();
  const soundTap = useFingerTap<HTMLButtonElement>(toggleSound);

  /*
    Fetch the scene while the start card is being read, so that Start only has
    to build it. The scene no longer comes with the card, and without this
    Start would first have to download over a megabyte: Rapier, three, React
    Three Fiber. It waits for an idle moment, so it never competes with the
    card becoming usable, then runs three, React Three Fiber and Rapier one at
    a time, and then mounts ScenePrefetch, which loads exactly the files Start
    will.

    Not for reduced-motion visitors, who only see the notice, nor when the
    browser asks to save data. Pages that prefetch this route from the header
    never run it: it starts only once this page is open.
  */
  const [prefetchStep, setPrefetchStep] = useState(0);
  const nextPrefetchStep = useCallback(() => setPrefetchStep((step) => step + 1), []);
  useEffect(() => {
    if (reduced || started || prefetchStep > 0) return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (connection?.saveData) return;
    if (typeof window.requestIdleCallback === 'function') {
      const id = window.requestIdleCallback(nextPrefetchStep, { timeout: 2000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(nextPrefetchStep, 1000);
    return () => window.clearTimeout(id);
  }, [reduced, started, prefetchStep, nextPrefetchStep]);

  if (reduced) return <ReducedMotionNotice />;

  return (
    <div
      ref={hostRef}
      /* Marks a surface that takes the whole screen, for the site's own styles to make way for. */
      data-immersive
      /*
        Above the site header (z-50) and the footer, which follows <main> in the
        DOM and would otherwise paint over a canvas that has no stacking context
        of its own. A driving surface is a full-screen takeover — the page chrome
        has no business floating on top of it, and this route brings its own way
        back.

        Once driving, the whole surface is a controller. `touch-none` hands every
        touch to the page — no panning, so no pull-to-refresh or swipe back out
        of it mid-corner, no pinch, no double-tap zoom — and on a touch screen a
        long press selects nothing and opens no callout. A mouse is left alone.

        Except while the page is zoomed in. Someone who pinched the start card
        bigger to read it and pressed Start would otherwise be stuck there, with
        the pedals and the way back off the screen and no gesture to undo it.
        So until they are back at full size, a pinch on the scene zooms. The
        controls keep `touch-none` of their own, and a gesture with a finger on
        one of them does not zoom.
      */
      className={cn(
        'fixed inset-0 z-[60] bg-[#04060a]',
        started &&
          '[-webkit-touch-callout:none] [@media(hover:none)_and_(pointer:coarse)]:select-none',
        started && (zoomed ? 'touch-pinch-zoom' : 'touch-none'),
      )}
    >
      {started ? (
        <>
          <SceneBoundary
            key={sceneKey}
            /*
              A scene that never downloaded is not a graphics problem, and
              starting again cannot fetch it — see withRetries. Anything else
              the scene throws gets the restart, with nothing turned down.
            */
            fallback={(reset, error) =>
              isDownloadFailure(error) ? (
                <DownloadFailedPanel />
              ) : (
                <ContextLostPanel
                  turnedDownTo={null}
                  onRestart={() => {
                    reset();
                    restart();
                  }}
                />
              )
            }
          >
            {sceneHandle ? (
              <DriveScene
                handle={sceneHandle}
                clockRef={clockRef}
                zoneRef={zoneRef}
                vehicleId={vehicleId}
                audio={audio}
                qualityId={sceneQuality}
                onContextLost={handleContextLost}
                onTierUnsupported={handleTierUnsupported}
                onShown={handleShown}
              />
            ) : null}
            {/* Over the canvas while the world's shaders compile: the same
                loading state as while the scene downloads, so it reads as
                one wait. The way back and the mute button stay above it. */}
            {shown ? null : (
              <div className="absolute inset-0 z-10 bg-[#04060a]">
                <SceneLoading />
              </div>
            )}
          </SceneBoundary>
          {lost || !shown ? null : <Hud handle={handle} clockRef={clockRef} zoneRef={zoneRef} />}
          {lost ? (
            <ContextLostPanel
              turnedDownTo={steppedDown ? t.quality[qualityId].name : null}
              onRestart={restart}
            />
          ) : null}
        </>
      ) : (
        <StartCard
          onStart={start}
          vehicleId={vehicleId}
          onPickVehicle={setVehicleId}
          soundOn={soundOn}
          onToggleSound={() => setSoundOn(!soundOn)}
          qualityId={qualityId}
          onPickQuality={setQuality}
        />
      )}

      {/*
        ── Chrome ──
        Once driving on a small screen these shrink to two round icons side by
        side, in the row the clock shares (see Hud). On the start card the way
        back keeps its label: there is room.
      */}
      <Link
        href="/"
        {...backTap}
        className={cn(
          CORNER_BUTTON,
          'left-[max(1.25rem,env(safe-area-inset-left))] top-[max(1.25rem,env(safe-area-inset-top))]',
          started
            ? cn(CORNER_ICON, '[@media(max-width:767px),(max-height:500px)]:left-[max(.75rem,env(safe-area-inset-left))]')
            : 'pointer-coarse:px-5',
        )}
      >
        <ArrowLeft className={CORNER_GLYPH} />
        <span className={started ? CORNER_ICON_LABEL : undefined}>{t.backToSite}</span>
      </Link>

      {started ? (
        <button
          type="button"
          {...soundTap}
          aria-pressed={soundOn}
          className={cn(
            CORNER_BUTTON,
            CORNER_ICON,
            'left-[max(1.25rem,env(safe-area-inset-left))] top-[calc(max(1.25rem,env(safe-area-inset-top))+3.35rem)]',
            '[@media(max-width:767px),(max-height:500px)]:left-[calc(max(.75rem,env(safe-area-inset-left))+3.25rem)]',
          )}
        >
          {soundOn ? <Volume2 className={CORNER_GLYPH} /> : <VolumeX className={CORNER_GLYPH} />}
          <span className={CORNER_ICON_LABEL}>{soundOn ? t.sound.on : t.sound.muted}</span>
        </button>
      ) : null}

      {/* Draw nothing; see the prefetch above. */}
      {started ? null : (
        <>
          {prefetchStep === 1 ? <PrefetchThree then={nextPrefetchStep} /> : null}
          {prefetchStep === 2 ? <PrefetchFiber then={nextPrefetchStep} /> : null}
          {prefetchStep === 3 ? <PrefetchRapier then={nextPrefetchStep} /> : null}
          {prefetchStep >= 4 ? <ScenePrefetch /> : null}
        </>
      )}
    </div>
  );
}

/**
 * Pre-flight: pick a body, decide about sound, then start.
 *
 * The picker is honest about what it does and does not change. Someone choosing
 * the van might reasonably expect it to wallow, and it does not — so the card
 * says so, rather than letting them find out and conclude the physics is broken.
 */
function StartCard({
  onStart,
  vehicleId,
  onPickVehicle,
  soundOn,
  onToggleSound,
  qualityId,
  onPickQuality,
}: {
  onStart: () => void;
  vehicleId: string;
  onPickVehicle: (id: string) => void;
  soundOn: boolean;
  onToggleSound: () => void;
  qualityId: QualityId;
  onPickQuality: (id: QualityId) => void;
}) {
  const t = useT(driveDict);
  /* The picker's words in the reader's language; the car itself is the same either way. */
  const { vehicles } = useT(driveVehiclesContent);
  const chosen = vehicles.find((v) => v.id === vehicleId) ?? vehicles[0];
  const controls = [
    ['W A S D', t.controls.drive],
    [t.controls.space, t.controls.handbrake],
    ['H', t.controls.horn],
    ['V', t.controls.changeView],
    ['E', t.controls.openProject],
    ['R', t.controls.reset],
  ];

  /*
    On a small screen the card scrolls below the way back and Start stays
    pinned to the bottom: the default car, tier and sound are a perfectly good
    way in, and nobody should have to hunt for the button. Larger screens keep
    the card as it was.

    What switches here switches in CSS, not in a hook. This card is rendered
    on the server, which knows neither the screen nor the pointer.
  */
  return (
    <div className={cn('grid h-full place-items-center overflow-y-auto px-6 py-24', SMALL_SCROLL_AREA)}>
      <div className="w-full max-w-lg text-center">
        <p className="font-mono text-[0.62rem] uppercase tracking-[0.3em] text-lime">
          ~/richie/drive
        </p>
        <h1 className="mt-4 font-heading text-4xl font-extrabold tracking-tight sm:text-5xl">
          {t.startCard.title((word) => (
            <span className="text-gradient-lime">{word}</span>
          ))}
        </h1>
        <p className="mx-auto mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">
          {t.startCard.lede}
        </p>

        {/* ── Body ── */}
        <fieldset className="mt-9 text-left">
          <legend className="mb-3 w-full text-center font-mono text-[0.58rem] uppercase tracking-[0.25em] text-muted-foreground">
            {t.startCard.pickBody}
          </legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {vehicles.map((vehicle) => {
              const active = vehicle.id === vehicleId;
              return (
                <button
                  key={vehicle.id}
                  type="button"
                  onClick={() => onPickVehicle(vehicle.id)}
                  aria-pressed={active}
                  className={cn(
                    'rounded-xl border p-3 text-left transition-colors',
                    active
                      ? 'border-lime/60 bg-lime/10'
                      : 'border-hairline hover:border-lime/30 hover:bg-white/[0.03]',
                  )}
                >
                  <span
                    className="block h-1.5 w-8 rounded-full"
                    style={{ backgroundColor: vehicle.paint }}
                  />
                  <span className="mt-2 block font-heading text-xs font-bold tracking-tight">
                    {vehicle.name}
                  </span>
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-center text-xs leading-relaxed text-muted-foreground">
            {chosen.blurb}
          </p>
          <p className="mt-1 text-center text-xs leading-relaxed text-lime/80">
            {chosen.character}
          </p>
          {/* The full muted grey: at 70% this small line measured 3.7:1 on the card, under the 4.5:1 text needs. */}
          <p className="mt-2 text-center font-mono text-[0.55rem] uppercase tracking-[0.16em] text-muted-foreground">
            {t.startCard.eachDiffers}
          </p>
        </fieldset>

        {/* ── Graphics ── */}
        <fieldset className="mt-7 text-left">
          <legend className="mb-3 w-full text-center font-mono text-[0.58rem] uppercase tracking-[0.25em] text-muted-foreground">
            {t.startCard.graphics}
          </legend>
          <div className="grid grid-cols-3 gap-2">
            {QUALITIES.map((q) => {
              const active = q.id === qualityId;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => onPickQuality(q.id)}
                  aria-pressed={active}
                  className={cn(
                    'rounded-xl border px-3 py-2 font-mono text-[0.6rem] uppercase tracking-[0.14em] transition-colors pointer-coarse:min-h-11',
                    active
                      ? 'border-lime/60 bg-lime/10 text-lime'
                      : 'border-hairline text-muted-foreground hover:border-lime/30',
                  )}
                >
                  {t.quality[q.id].name}
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-center text-xs leading-relaxed text-muted-foreground">
            {t.quality[qualityId].blurb}
          </p>
        </fieldset>

        {/* ── Sound ── */}
        <button
          type="button"
          onClick={onToggleSound}
          aria-pressed={soundOn}
          className={cn(
            'mt-6 inline-flex items-center gap-2 rounded-full border px-4 py-2 font-mono text-[0.6rem] uppercase tracking-[0.2em] transition-colors pointer-coarse:min-h-11',
            soundOn
              ? 'border-lime/40 bg-lime/10 text-lime'
              : 'border-hairline text-muted-foreground hover:text-foreground',
          )}
        >
          {soundOn ? <Volume2 className="size-3.5" /> : <VolumeX className="size-3.5" />}
          {t.startCard.engineSound(soundOn)}
        </button>

        <div className={SMALL_START_BAR}>
          <div className={SMALL_START_ROW}>
            <button
              type="button"
              onClick={onStart}
              className={cn(
                'mt-6 inline-flex items-center gap-2 rounded-full bg-lime px-7 py-3.5 font-mono text-xs font-bold uppercase tracking-widest text-black transition-transform hover:-translate-y-0.5',
                SMALL_START_BUTTON,
              )}
            >
              {t.startCard.start}
            </button>
          </div>
        </div>

        <dl
          className={cn(
            'mx-auto mt-10 grid max-w-sm grid-cols-2 gap-x-6 gap-y-2 text-left font-mono text-[0.62rem] uppercase tracking-widest text-muted-foreground',
            KEYS_ONLY,
            SMALL_LIST_END,
          )}
        >
          {controls.map(([key, action]) => (
            <div key={key} className="contents">
              <dt className="text-foreground/80">{key}</dt>
              <dd>{action}</dd>
            </div>
          ))}
        </dl>
        <dl
          className={cn(
            'mx-auto mt-10 max-w-sm grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-left font-mono text-[0.62rem] uppercase tracking-widest text-muted-foreground',
            TOUCH_ONLY,
            SMALL_LIST_END,
          )}
        >
          {t.touch.hints.map(([control, action]) => (
            <div key={control} className="contents">
              <dt className="text-foreground/80">{control}</dt>
              <dd>{action}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

function SceneLoading() {
  const t = useT(driveDict);
  return (
    <div className="grid h-full place-items-center">
      <div className="text-center">
        <div className="mx-auto size-10 animate-spin rounded-full border-2 border-white/10 border-t-lime" />
        <p className="mt-5 font-mono text-[0.62rem] uppercase tracking-[0.25em] text-muted-foreground">
          {t.loading}
        </p>
      </div>
    </div>
  );
}

/**
 * There is no honest reduced-motion version of a driving game.
 *
 * Everything it is depends on continuous movement under the player's control, so
 * rather than shipping something degraded it says what it is and offers the way
 * back. The visitor can still choose to go in.
 */
function ReducedMotionNotice() {
  const t = useT(driveDict).reducedMotion;
  return (
    <div className="wrap grid min-h-[70vh] place-items-center pb-24 pt-32">
      <div className="max-w-md text-center">
        <p className="eyebrow">~/richie/drive</p>
        <h1 className="mt-4 font-heading text-3xl font-extrabold tracking-tight sm:text-4xl">
          {t.heading}
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{t.body}</p>
        <Link
          href="/work"
          className={cn(
            'mt-8 inline-flex items-center gap-2 rounded-full border border-hairline px-6 py-3 pointer-coarse:min-h-11',
            'font-mono text-xs uppercase tracking-widest text-muted-foreground',
            'transition-colors hover:border-lime/50 hover:text-foreground',
          )}
        >
          {t.seeWork}
        </Link>
      </div>
    </div>
  );
}

/**
 * What a visitor sees instead of a blank canvas.
 *
 * A lost WebGL context paints the canvas white and leaves the DOM overlay
 * running on top, so the page looks broken in a way that gives no clue what
 * happened or what to do. This says both, in one sentence, and has already
 * dropped the graphics tier by the time it appears — so the restart button is a
 * real fix rather than an invitation to hit the same wall again.
 *
 * `turnedDownTo` names the tier it dropped to, and is null when nothing was
 * dropped — already at the bottom tier, or the scene failed some other way —
 * so the panel never claims a change that did not happen.
 */
function ContextLostPanel({
  turnedDownTo,
  onRestart,
}: {
  turnedDownTo: string | null;
  onRestart: () => void;
}) {
  const t = useT(driveDict);
  return (
    <FailurePanel
      heading={t.contextLost.heading}
      action={
        <button type="button" onClick={onRestart} className={PANEL_ACTION}>
          {t.contextLost.restart}
        </button>
      }
    >
      <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{t.contextLost.cause}</p>
      {turnedDownTo ? (
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          {t.contextLost.turnedDown(turnedDownTo, (tier) => (
            <span className="text-lime">{tier}</span>
          ))}
        </p>
      ) : null}
    </FailurePanel>
  );
}

/**
 * When the scene's code did not arrive: a dropped connection, or files that
 * are no longer there. It is not the graphics, and starting again cannot help,
 * because a failed import stays failed until the page loads again — so this
 * offers the reload.
 */
function DownloadFailedPanel() {
  const t = useT(driveDict);
  return (
    <FailurePanel
      heading={t.downloadFailed.heading}
      action={
        <button type="button" onClick={() => window.location.reload()} className={PANEL_ACTION}>
          {t.downloadFailed.reload}
        </button>
      }
    >
      <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{t.downloadFailed.body}</p>
    </FailurePanel>
  );
}

/* Phones meet these panels too — a lost context is common on one — so a finger gets 44px, as on the HUD. */
const PANEL_ACTION =
  'rounded-full bg-lime px-6 py-3 font-mono text-xs font-bold uppercase tracking-widest text-black transition-transform hover:-translate-y-0.5 pointer-coarse:min-h-11';

/**
 * The layout both panels share: a warning, what happened, one way forward and the way back.
 *
 * It scrolls on its own. On a phone on its side at a large page zoom it can be
 * taller than the screen, and nothing else here scrolls once the drive has
 * started — the page is held still and the drive's surface takes every touch —
 * so centred, its buttons sat below the bottom edge out of reach. It stays
 * centred while it fits, and starts at the top when it does not.
 */
function FailurePanel({
  heading,
  action,
  children,
}: {
  heading: string;
  action: React.ReactNode;
  children: React.ReactNode;
}) {
  const t = useT(driveDict);
  return (
    <div className="absolute inset-0 z-40 grid place-items-center-safe overflow-y-auto bg-[#04060a] px-6 py-6">
      <div className="max-w-md text-center">
        <TriangleAlert className="mx-auto size-7 text-lime" />
        <h2 className="mt-5 font-heading text-2xl font-extrabold tracking-tight">{heading}</h2>
        {children}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          {action}
          <Link
            href="/"
            className="inline-flex items-center rounded-full border border-hairline px-6 py-3 font-mono text-xs uppercase tracking-widest text-muted-foreground transition-colors hover:border-lime/40 hover:text-foreground pointer-coarse:min-h-11"
          >
            {t.backToSite}
          </Link>
        </div>
      </div>
    </div>
  );
}
