'use client';

import { useEffect, useRef, useState } from 'react';
import { Link } from '@/i18n/Link';
import { Navigation2 } from 'lucide-react';
import type { District } from '@/content/drive-world';
import { driveWorldContent } from '@/content/localized/drive-world';
import { driveDict } from '@/i18n/dictionaries/drive';
import { useT } from '@/i18n/LocaleProvider';
import { liveBody, type CarHandle } from './car-handle';
import { TouchControls, TouchHints, useFingerTap, useTouchFirst } from './TouchControls';
import type { ZoneState } from './Zones';
import { clockLabel, DAY_LENGTH_SECONDS, START_AT, type DayNight } from './useDayNight';
import { cn } from '@/lib/utils';

/*
  Class lists for the parts of the HUD that rearrange with the screen. The
  three arrangements are described on Hud below; these name the pieces.
*/

/** The column under the top edge: the next stop and, on a touch screen, the hints or the chapter. */
const NEXT_COLUMN = cn(
  /* Wide: centred, kept clear of the corner buttons and the clock on either side. */
  'pointer-events-none absolute inset-x-0 top-[max(1.25rem,env(safe-area-inset-top))] z-20 flex flex-col items-center gap-2 px-[15.25rem]',
  /* Portrait: a second row under the icons and the clock, the full width. */
  '[@media(max-width:767px)_and_(min-height:501px)]:top-[calc(max(.75rem,env(safe-area-inset-top))+3.25rem)] [@media(max-width:767px)_and_(min-height:501px)]:px-3',
  /* Landscape: in the top row itself, between the two icons and the clock. */
  '[@media(max-height:500px)]:left-[calc(max(.75rem,env(safe-area-inset-left))+6.75rem)] [@media(max-height:500px)]:right-[calc(max(.75rem,env(safe-area-inset-right))+11.75rem)] [@media(max-height:500px)]:top-[max(.75rem,env(safe-area-inset-top))] [@media(max-height:500px)]:px-0',
);

const NEXT_PANEL =
  'flex max-w-full items-center gap-4 rounded-2xl border border-white/10 bg-black/50 px-5 py-3 backdrop-blur [@media(max-width:767px),(max-height:500px)]:gap-3 [@media(max-width:767px),(max-height:500px)]:px-3.5 [@media(max-width:767px),(max-height:500px)]:py-2';

const NEEDLE =
  'grid size-9 shrink-0 place-items-center rounded-full border border-lime/40 bg-lime/10 text-lime [@media(max-width:767px),(max-height:500px)]:size-8';

/**
 * The clock: a panel on a large screen, a single 44px pill on a small one.
 * The pill gives up width below about 300px across, where at full width it
 * covered part of the mute button beside the way back.
 */
const CLOCK_PANEL = cn(
  'absolute right-[max(1.5rem,env(safe-area-inset-right))] top-[max(1.25rem,env(safe-area-inset-top))] z-30 w-52 rounded-2xl border border-white/10 bg-black/45 p-3 backdrop-blur',
  '[@media(max-width:767px),(max-height:500px)]:right-[max(.75rem,env(safe-area-inset-right))] [@media(max-width:767px),(max-height:500px)]:top-[max(.75rem,env(safe-area-inset-top))] [@media(max-width:767px),(max-height:500px)]:flex [@media(max-width:767px),(max-height:500px)]:h-11 [@media(max-width:767px),(max-height:500px)]:w-[min(11rem,calc(100vw-8rem))] [@media(max-width:767px),(max-height:500px)]:items-center [@media(max-width:767px),(max-height:500px)]:gap-3 [@media(max-width:767px),(max-height:500px)]:rounded-full [@media(max-width:767px),(max-height:500px)]:px-4 [@media(max-width:767px),(max-height:500px)]:py-0',
);

const CLOCK_DIGITS =
  'font-mono text-lg font-bold tabular-nums tracking-widest text-white [@media(max-width:767px),(max-height:500px)]:text-sm [@media(max-width:767px),(max-height:500px)]:tracking-wider';

/** What the one-line clock leaves out: how long a day is, and whether it is held. */
const SMALL_HIDDEN = '[@media(max-width:767px),(max-height:500px)]:hidden';

/** The time slider's step: about seven minutes of the day, which the clock runs through in 1.2 s. */
const SLIDER_STEP = 0.005;

/** What gives way on a touch screen 340px tall or less: a small phone on its side, or a larger one at a large page zoom. */
const SHORT_HIDDEN = '[@media(max-height:340px)]:hidden';

/*
  On a small screen, and anywhere the pointer is a finger, the scrubber's line
  is drawn in the middle of a 44px box, so a thumb has something to hit; the
  background stops at the content box, which is the line. In the full-size
  panel, negative margins give the box back, so the line and the panel stay
  exactly where they were.
*/
const CLOCK_RANGE = cn(
  'pitch-range mt-2 w-full',
  'pointer-coarse:relative pointer-coarse:z-10 pointer-coarse:-mb-[21px] pointer-coarse:-mt-[13px] pointer-coarse:h-11 pointer-coarse:bg-clip-content pointer-coarse:py-[21px]',
  '[@media(max-width:767px),(max-height:500px)]:mb-0 [@media(max-width:767px),(max-height:500px)]:mt-0 [@media(max-width:767px),(max-height:500px)]:h-11 [@media(max-width:767px),(max-height:500px)]:min-w-0 [@media(max-width:767px),(max-height:500px)]:flex-1 [@media(max-width:767px),(max-height:500px)]:bg-clip-content [@media(max-width:767px),(max-height:500px)]:py-[21px]',
);

/**
 * Speed, time of day, the compass, the controls card, and the panel that names
 * whichever chapter the car is standing in front of.
 *
 * Continuous values are written straight into DOM nodes on each frame rather
 * than held in React state — at 60Hz, state would re-render this subtree sixty
 * times a second to change two digits and a clock, which would be the most
 * expensive thing on the page and spent on the least important part of it.
 *
 * The district panel and the compass heading are the exceptions, and
 * deliberately so: they change a few times a minute, carry real content, and are
 * worth a render when they do. The compass *needle* is not — it moves every
 * frame, so it is a transform written to a node.
 *
 * The top of the screen has three arrangements, chosen by the screen's size:
 *
 *  · wide, 768px across and more than 500px tall — the desktop layout;
 *  · portrait, narrower than that but taller than 500px — a phone held
 *    upright. The corner buttons shrink to icons, the clock to one line, and
 *    the next stop moves to a second row, where it has the width;
 *  · landscape, 500px tall or less — a phone on its side. One compact row,
 *    because height is what there is least of.
 *
 * Tailwind only sees whole class names, so the media queries are spelled out:
 * `[@media(max-width:767px)_and_(min-height:501px)]` is portrait,
 * `[@media(max-height:500px)]` is landscape, and the comma list is either.
 *
 * On a touch screen the controls card becomes the touch controls, the
 * speedometer moves above the steering, and the chapter panel joins the next
 * stop at the top — the bottom of the screen belongs to the thumbs.
 */
export function Hud({
  handle,
  clockRef,
  zoneRef,
}: {
  handle: React.RefObject<CarHandle>;
  clockRef: React.RefObject<DayNight>;
  zoneRef: React.RefObject<ZoneState>;
}) {
  const t = useT(driveDict);
  const { districts } = useT(driveWorldContent);
  const touch = useTouchFirst();
  const speedRef = useRef<HTMLSpanElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const clockTextRef = useRef<HTMLSpanElement>(null);
  const rangeRef = useRef<HTMLInputElement>(null);
  const needleRef = useRef<HTMLSpanElement>(null);
  const distanceRef = useRef<HTMLSpanElement>(null);
  const [showKeys, setShowKeys] = useState(true);
  /* Once it has faded, the touch list is taken off the page rather than left
     on it invisible. The key card on a desktop stays, as it always has. */
  const [keysGone, setKeysGone] = useState(false);
  /* Whether the car exists yet; see the countdown below. */
  const [drivable, setDrivable] = useState(false);
  const sawCar = useRef(false);
  const [zone, setZone] = useState<District | null>(null);
  const [target, setTarget] = useState<District | null>(districts[0]);
  const [done, setDone] = useState(0);
  const [scrubbing, setScrubbing] = useState(false);
  const seenVersion = useRef(-1);

  /*
    Letting go of the slider hands the time back to the clock, wherever the
    finger or the mouse is lifted. A drag carries on past the slider's ends,
    and lifted out there, the slider heard nothing of it: the clock stayed
    held, and the panel said so, until something else took the focus.
  */
  const lifted = useRef<(() => void) | null>(null);
  const letTimeRun = () => {
    lifted.current?.();
    if (clockRef.current) clockRef.current.scrub = null;
    setScrubbing(false);
  };
  const holdUntilLifted = (pointerId: number) => {
    lifted.current?.();
    const lift = (event: PointerEvent) => {
      if (event.pointerId === pointerId) letTimeRun();
    };
    window.addEventListener('pointerup', lift);
    window.addEventListener('pointercancel', lift);
    lifted.current = () => {
      window.removeEventListener('pointerup', lift);
      window.removeEventListener('pointercancel', lift);
      lifted.current = null;
    };
  };
  useEffect(() => () => lifted.current?.(), []);

  /*
    The zone state is written by the scene, which works from the English list —
    that is where the geometry lives. Looking each district up again by id at
    render time is what puts its name and blurb in the reader's language.
  */
  const inReadersLanguage = (district: District | null) =>
    district ? (districts.find((entry) => entry.id === district.id) ?? district) : null;
  const here = inReadersLanguage(zone);
  const next = inReadersLanguage(target);
  const controls = [
    ['W A S D', t.controls.drive],
    [t.controls.space, t.controls.handbrake],
    ['H', t.controls.horn],
    ['V', t.controls.changeView],
    ['E', t.controls.openChapter],
    ['R', t.controls.reset],
  ];

  useEffect(() => {
    let frame = 0;
    const tick = () => {
      if (!sawCar.current && liveBody(handle)) {
        sawCar.current = true;
        setDrivable(true);
      }
      const kph = handle.current?.speedKph ?? 0;
      if (speedRef.current) speedRef.current.textContent = String(Math.round(kph));
      if (barRef.current) barRef.current.style.transform = `scaleX(${Math.min(kph / 90, 1)})`;
      const clock = clockRef.current;
      if (clock) {
        if (clockTextRef.current) clockTextRef.current.textContent = clockLabel(clock.t);
        /*
          The thumb follows the running clock, a step at a time, so the
          slider always shows the time it is. Left where it was last put, it
          sat at the morning while the clock ran on into the night, and
          taking hold of it threw the clock back to wherever it had been
          left. Not while it is being held: then the thumb is the clock.
        */
        const range = rangeRef.current;
        if (range && clock.scrub === null && Math.abs(Number(range.value) - clock.t) >= SLIDER_STEP) {
          range.value = String(clock.t);
          range.setAttribute('aria-valuetext', clockLabel(clock.t));
        }
      }

      const zoneState = zoneRef.current;
      if (zoneState) {
        /* The needle every frame; the words only when they change. */
        if (needleRef.current && zoneState.target) {
          needleRef.current.style.transform = `rotate(${zoneState.targetHeading}rad)`;
        }
        if (distanceRef.current && zoneState.target) {
          distanceRef.current.textContent = t.hud.distance(Math.round(zoneState.targetDistance));
        }

        if (zoneState.version !== seenVersion.current) {
          seenVersion.current = zoneState.version;
          setZone(zoneState.active);
          setTarget(zoneState.target);
          setDone(zoneState.visited.length);
        }
      }

      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // t.hud is the locale's own dictionary object, so it changes only with the language.
  }, [handle, clockRef, zoneRef, t.hud]);

  /*
    The controls card counts down from the moment the car can be driven, not
    from Start. The HUD appears as Start is pressed, but the physics engine
    and the car download after that, and on a slow connection that can take
    longer than the card's nine seconds: counted from Start, it faded just as
    the car appeared, or before.
  */
  useEffect(() => {
    if (!drivable) return;
    const fade = setTimeout(() => setShowKeys(false), 9000);
    const gone = setTimeout(() => setKeysGone(true), 9700);
    return () => {
      clearTimeout(fade);
      clearTimeout(gone);
    };
  }, [drivable]);

  const speedometer = (
    <div
      className={
        touch
          ? 'pointer-events-none text-left'
          : 'pointer-events-none absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] right-[max(1.5rem,env(safe-area-inset-right))] z-20 text-right'
      }
    >
      <div className={cn('flex items-baseline gap-1.5', touch ? 'justify-start' : 'justify-end')}>
        <span
          ref={speedRef}
          className={cn(
            'font-heading font-black leading-none tabular-nums tracking-tight text-white',
            /* Smaller on a phone held upright, smaller again on a narrow
               one: the car takes the middle half of the width, and the
               readout keeps to the quarter left of it. */
            touch
              ? 'text-4xl [@media(max-width:767px)_and_(min-height:501px)]:text-3xl max-[374px]:text-2xl'
              : 'text-5xl',
          )}
        >
          0
        </span>
        <span className="font-mono text-[0.62rem] uppercase tracking-[0.2em] text-white/50">
          {t.hud.speedUnit}
        </span>
      </div>
      <div
        className={cn(
          'mt-2 h-0.5 overflow-hidden rounded-full bg-white/15',
          touch ? 'w-16 max-[374px]:w-12' : 'w-32',
        )}
      >
        <div
          ref={barRef}
          className="h-full w-full origin-left rounded-full bg-lime"
          style={{ transform: 'scaleX(0)' }}
        />
      </div>
    </div>
  );

  return (
    <>
      {/*
        ── Where to go next ──
        The side padding keeps the column clear of the corner buttons and the
        clock at any width; on a desktop the panel is far narrower than the
        space left, so it sits exactly where it always has.
      */}
      <div className={NEXT_COLUMN}>
        {/*
          On a touch screen 340px tall or less, the chapter at a gate takes
          this panel's place: one under the other, the two reached down over
          the steering and the car. The next stop comes back as the car
          leaves the gate.
        */}
        <div className={cn(NEXT_PANEL, touch && here && SHORT_HIDDEN)}>
          {next ? (
            <>
              {/*
                An arrow that points straight up when unrotated, so the
                heading turns it with no correction. Lucide's `Navigation`
                points up and to the right, and with it every bearing read
                45 degrees clockwise of the chapter it named.
              */}
              <span
                ref={needleRef}
                className={NEEDLE}
                style={{ transform: 'rotate(0rad)' }}
              >
                <Navigation2 className="size-4 fill-current" />
              </span>
              <span className="min-w-0">
                <span className="block font-mono text-[0.55rem] uppercase tracking-[0.22em] text-white/45">
                  {t.hud.next(done + 1, districts.length)}
                </span>
                <span className="block truncate font-heading text-sm font-bold tracking-tight text-white">
                  {next.name}
                </span>
              </span>
              <span
                ref={distanceRef}
                className="shrink-0 font-mono text-xs tabular-nums text-lime"
              >
                {t.hud.distance(0)}
              </span>
            </>
          ) : (
            <span className="text-center">
              <span className="block font-mono text-[0.55rem] uppercase tracking-[0.22em] text-lime">
                {t.hud.allFound(districts.length)}
              </span>
              <span className="mt-0.5 block font-heading text-sm font-bold tracking-tight text-white">
                {t.hud.allDone}
              </span>
              {/* The panel lets clicks through to the drive; this link takes them. */}
              <Link
                href="/work"
                className="pointer-events-auto mt-1 inline-block font-mono text-[0.6rem] uppercase tracking-[0.18em] text-lime underline-offset-4 hover:underline focus-visible:underline"
              >
                {t.hud.allWork}
              </Link>
            </span>
          )}
        </div>

        {touch && here ? <TouchChapter here={here} /> : null}
        {touch && !here && !keysGone ? <TouchHints visible={showKeys} /> : null}
      </div>

      {/* ── Speed ── */}
      {touch ? <TouchControls speed={speedometer} /> : speedometer}

      {/* ── Time of day ── */}
      <div className={CLOCK_PANEL}>
        <div className="flex items-baseline justify-between">
          <span
            ref={clockTextRef}
            className={CLOCK_DIGITS}
          >
            00:00
          </span>
          <span className={cn('font-mono text-[0.55rem] uppercase tracking-[0.2em] text-white/40', SMALL_HIDDEN)}>
            {t.hud.dayLength(Math.round(DAY_LENGTH_SECONDS / 60))}
          </span>
        </div>
        {/*
          A scrubber, not a toggle. Time runs on its own; dragging this holds it
          somewhere while you look, and letting go hands it back to the clock —
          which is the difference between choosing a moment and freezing one.

          A press holds the time on show. The thumb is already there, and a
          press that does not move it sends no change, so the press itself
          holds the clock; one on the track moves the thumb, and the change
          that follows holds the time there instead. A key that moves it holds
          it until the slider loses focus.
        */}
        <input
          ref={rangeRef}
          type="range"
          min={0}
          max={1}
          step={SLIDER_STEP}
          /* The constants, not the live ref — reading a ref during render is
             exactly the thing the compiler is right to complain about. The
             tick puts the thumb where the clock is on its first frame. */
          defaultValue={START_AT}
          aria-valuetext={clockLabel(START_AT)}
          aria-label={t.hud.timeOfDay}
          onPointerDown={(event) => {
            const clock = clockRef.current;
            if (!clock) return;
            clock.scrub = clock.t;
            setScrubbing(true);
            holdUntilLifted(event.pointerId);
          }}
          onChange={(event) => {
            const value = Number(event.target.value);
            if (clockRef.current) clockRef.current.scrub = value;
            event.target.setAttribute('aria-valuetext', clockLabel(value));
            setScrubbing(true);
          }}
          onBlur={letTimeRun}
          className={CLOCK_RANGE}
        />
        <p className={cn('mt-1 font-mono text-[0.55rem] uppercase tracking-[0.18em] text-white/35', SMALL_HIDDEN)}>
          {scrubbing ? t.hud.clockHolding : t.hud.clockRunning}
        </p>
      </div>

      {touch ? null : (
        <>
          {/* ── The chapter you are standing in front of ── */}
          <div
            className={cn(
              'absolute inset-x-0 bottom-28 z-20 mx-auto w-[min(92vw,32rem)] rounded-2xl border p-5 backdrop-blur transition-all duration-300',
              here
                ? 'translate-y-0 border-lime/30 bg-black/65 opacity-100'
                : 'pointer-events-none translate-y-3 border-white/5 bg-black/0 opacity-0',
            )}
          >
            {here ? (
              <>
                <p className="font-mono text-[0.58rem] uppercase tracking-[0.25em] text-lime">
                  {here.kicker}
                </p>
                <h2 className="mt-2 font-heading text-2xl font-extrabold tracking-tight text-white">
                  {here.name}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-white/70">{here.blurb}</p>
                <Link
                  href={here.href}
                  className="mt-4 inline-flex items-center gap-2 rounded-full bg-lime px-5 py-2 font-mono text-[0.62rem] font-bold uppercase tracking-widest text-black"
                >
                  {t.hud.open}
                </Link>
              </>
            ) : null}
          </div>

          {/* ── Controls, for the first few seconds ── */}
          <div
            className={cn(
              'pointer-events-none absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-[max(1.5rem,env(safe-area-inset-left))] z-20 rounded-2xl border border-white/10 bg-black/50 p-4 backdrop-blur transition-opacity duration-700',
              showKeys ? 'opacity-100' : 'opacity-0',
            )}
          >
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 font-mono text-[0.62rem] uppercase tracking-widest text-white/60">
              {controls.map(([key, action]) => (
                <div key={key} className="contents">
                  <dt className="text-white/85">{key}</dt>
                  <dd>{action}</dd>
                </div>
              ))}
            </dl>
          </div>
        </>
      )}
    </>
  );
}

/**
 * The chapter panel on a touch screen: under the next stop, where it covers
 * sky rather than the car, with a button a thumb can hit in place of "press E".
 * Kept short — the link sits beside the name, not under the blurb — so that on
 * a phone held upright it ends well above the car. On its side the blurb gives
 * way and the panel is one row.
 *
 * The kicker and the name wrap to a second line rather than being cut, which
 * on most phones, and on a tablet where the column between the corner buttons
 * and the clock is narrow, they otherwise were. The panel keeps to that
 * column even on its side: wider, it reached over the round buttons. There
 * the kicker is set a little tighter instead, so that on the smallest phone
 * every one fits in two lines.
 *
 * On the shortest screens, 340px tall or less, it takes the next stop's place
 * at the top and keeps to the name and Open: the kicker goes, as the blurb
 * already has. Under the next stop, it reached down over the steering and the
 * car. Below 300px across, the blurb goes from a phone held upright too:
 * there it reached over the round buttons and the car. What goes is on the
 * chapter's own page.
 *
 * Open answers a tap from a second finger too, with a thumb still on the
 * steering or a pedal: see useFingerTap. A long press keeps the link's own
 * menu, which the rest of the drive turns off, so a chapter can be opened in
 * a new tab without leaving.
 */
function TouchChapter({ here }: { here: District }) {
  const t = useT(driveDict);
  const open = useFingerTap<HTMLAnchorElement>();
  return (
    <div
      className={cn(
        'pointer-events-auto grid w-[min(92vw,32rem)] max-w-full grid-cols-[1fr_auto] items-center gap-x-4',
        'rounded-2xl border border-lime/30 bg-black/65 px-4 py-3 backdrop-blur',
        'animate-in fade-in slide-in-from-top-2 duration-300',
        '[@media(max-height:500px)]:py-2.5',
      )}
    >
      <div className="min-w-0">
        <p className={cn('line-clamp-2 font-mono text-[0.58rem] uppercase tracking-[0.25em] text-lime [@media(max-height:500px)]:tracking-[0.15em]', SHORT_HIDDEN)}>
          {here.kicker}
        </p>
        <h2 className="mt-1 line-clamp-2 font-heading text-lg font-extrabold tracking-tight text-white [@media(max-height:500px)]:mt-0.5 [@media(max-height:500px)]:text-base [@media(max-height:340px)]:mt-0">
          {here.name}
        </h2>
      </div>
      <Link
        href={here.href}
        {...open}
        className="inline-flex min-h-11 items-center rounded-full bg-lime px-5 font-mono text-[0.62rem] font-bold uppercase tracking-widest text-black [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:default]"
      >
        {t.hud.openTouch}
      </Link>
      <p className="col-span-2 mt-2 text-[0.8rem] leading-snug text-white/70 max-[300px]:hidden [@media(max-height:500px)]:hidden">
        {here.blurb}
      </p>
    </div>
  );
}
