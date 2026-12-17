'use client';

import { useEffect, useRef, useState } from 'react';
import { Link } from '@/i18n/Link';
import { Navigation } from 'lucide-react';
import type { District } from '@/content/drive-world';
import { driveWorldContent } from '@/content/localized/drive-world';
import { driveDict } from '@/i18n/dictionaries/drive';
import { useT } from '@/i18n/LocaleProvider';
import type { CarHandle } from './Car';
import { TouchControls, TouchHints, useTouchFirst } from './TouchControls';
import type { ZoneState } from './Zones';
import { clockLabel, DAY_LENGTH_SECONDS, START_AT, type DayNight } from './useDayNight';
import { cn } from '@/lib/utils';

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
  const needleRef = useRef<HTMLSpanElement>(null);
  const distanceRef = useRef<HTMLSpanElement>(null);
  const [showKeys, setShowKeys] = useState(true);
  /* Once faded, the touch list leaves the layout too, so a chapter panel
     arriving later takes its place instead of sitting below an empty gap. */
  const [keysGone, setKeysGone] = useState(false);
  const [zone, setZone] = useState<District | null>(null);
  const [target, setTarget] = useState<District | null>(districts[0]);
  const [done, setDone] = useState(0);
  const [scrubbing, setScrubbing] = useState(false);
  const seenVersion = useRef(-1);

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
      const kph = handle.current?.speedKph ?? 0;
      if (speedRef.current) speedRef.current.textContent = String(Math.round(kph));
      if (barRef.current) barRef.current.style.transform = `scaleX(${Math.min(kph / 90, 1)})`;
      if (clockTextRef.current && clockRef.current) {
        clockTextRef.current.textContent = clockLabel(clockRef.current.t);
      }

      const zoneState = zoneRef.current;
      if (zoneState) {
        /* The needle every frame; the words only when they change. */
        if (needleRef.current && zoneState.target) {
          needleRef.current.style.transform = `rotate(${zoneState.targetHeading}rad)`;
        }
        if (distanceRef.current && zoneState.target) {
          distanceRef.current.textContent = `${Math.round(zoneState.targetDistance)} m`;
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
  }, [handle, clockRef, zoneRef]);

  useEffect(() => {
    const fade = setTimeout(() => setShowKeys(false), 9000);
    const gone = setTimeout(() => setKeysGone(true), 9700);
    return () => {
      clearTimeout(fade);
      clearTimeout(gone);
    };
  }, []);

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
            touch ? 'text-4xl' : 'text-5xl',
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
          touch ? 'w-20' : 'w-32',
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
      <div
        className={cn(
          'pointer-events-none absolute inset-x-0 top-[max(1.25rem,env(safe-area-inset-top))] z-20 flex flex-col items-center gap-2 px-[15.25rem]',
          '[@media(max-width:767px)_and_(min-height:501px)]:top-[calc(max(.75rem,env(safe-area-inset-top))+3.25rem)] [@media(max-width:767px)_and_(min-height:501px)]:px-3',
          '[@media(max-height:500px)]:left-[calc(max(.75rem,env(safe-area-inset-left))+6.75rem)] [@media(max-height:500px)]:right-[calc(max(.75rem,env(safe-area-inset-right))+11.75rem)] [@media(max-height:500px)]:top-[max(.75rem,env(safe-area-inset-top))] [@media(max-height:500px)]:px-0',
        )}
      >
        <div className="flex max-w-full items-center gap-4 rounded-2xl border border-white/10 bg-black/50 px-5 py-3 backdrop-blur [@media(max-width:767px),(max-height:500px)]:gap-3 [@media(max-width:767px),(max-height:500px)]:px-3.5 [@media(max-width:767px),(max-height:500px)]:py-2">
          {next ? (
            <>
              <span
                ref={needleRef}
                className="grid size-9 shrink-0 place-items-center rounded-full border border-lime/40 bg-lime/10 text-lime [@media(max-width:767px),(max-height:500px)]:size-8"
                style={{ transform: 'rotate(0rad)' }}
              >
                <Navigation className="size-4 fill-current" />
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
                0 m
              </span>
            </>
          ) : (
            <span className="text-center">
              <span className="block font-mono text-[0.55rem] uppercase tracking-[0.22em] text-lime">
                {t.hud.allFound(districts.length)}
              </span>
              <span className="mt-0.5 block font-heading text-sm font-bold tracking-tight text-white">
                {t.hud.wholeCv}
              </span>
            </span>
          )}
        </div>

        {touch && here ? <TouchChapter here={here} /> : null}
        {touch && !here && !keysGone ? <TouchHints visible={showKeys} /> : null}
      </div>

      {/* ── Speed ── */}
      {touch ? <TouchControls speed={speedometer} /> : speedometer}

      {/* ── Time of day ── */}
      <div className="absolute right-[max(1.5rem,env(safe-area-inset-right))] top-[max(1.25rem,env(safe-area-inset-top))] z-30 w-52 rounded-2xl border border-white/10 bg-black/45 p-3 backdrop-blur [@media(max-width:767px),(max-height:500px)]:right-[max(.75rem,env(safe-area-inset-right))] [@media(max-width:767px),(max-height:500px)]:top-[max(.75rem,env(safe-area-inset-top))] [@media(max-width:767px),(max-height:500px)]:flex [@media(max-width:767px),(max-height:500px)]:h-11 [@media(max-width:767px),(max-height:500px)]:w-44 [@media(max-width:767px),(max-height:500px)]:items-center [@media(max-width:767px),(max-height:500px)]:gap-3 [@media(max-width:767px),(max-height:500px)]:rounded-full [@media(max-width:767px),(max-height:500px)]:px-4 [@media(max-width:767px),(max-height:500px)]:py-0">
        <div className="flex items-baseline justify-between">
          <span
            ref={clockTextRef}
            className="font-mono text-lg font-bold tabular-nums tracking-widest text-white [@media(max-width:767px),(max-height:500px)]:text-sm [@media(max-width:767px),(max-height:500px)]:tracking-wider"
          >
            00:00
          </span>
          <span className="font-mono text-[0.55rem] uppercase tracking-[0.2em] text-white/40 [@media(max-width:767px),(max-height:500px)]:hidden">
            {t.hud.dayLength(Math.round(DAY_LENGTH_SECONDS / 60))}
          </span>
        </div>
        {/*
          A scrubber, not a toggle. Time runs on its own; dragging this holds it
          somewhere while you look, and letting go hands it back to the clock —
          which is the difference between choosing a moment and freezing one.

          On a small screen the line is drawn in the middle of a 44px box, so a
          thumb has something to hit; the background stops at the content box,
          which is the line.
        */}
        <input
          type="range"
          min={0}
          max={1}
          step={0.005}
          /* The constant, not the live ref — reading a ref during render is
             exactly the thing the compiler is right to complain about. */
          defaultValue={START_AT}
          aria-label={t.hud.timeOfDay}
          onPointerDown={() => setScrubbing(true)}
          onChange={(event) => {
            if (clockRef.current) clockRef.current.scrub = Number(event.target.value);
          }}
          onPointerUp={() => {
            setScrubbing(false);
            if (clockRef.current) clockRef.current.scrub = null;
          }}
          onBlur={() => {
            if (clockRef.current) clockRef.current.scrub = null;
          }}
          className="pitch-range mt-2 w-full [@media(max-width:767px),(max-height:500px)]:mt-0 [@media(max-width:767px),(max-height:500px)]:h-11 [@media(max-width:767px),(max-height:500px)]:min-w-0 [@media(max-width:767px),(max-height:500px)]:flex-1 [@media(max-width:767px),(max-height:500px)]:bg-clip-content [@media(max-width:767px),(max-height:500px)]:py-[21px]"
        />
        <p className="mt-1 font-mono text-[0.55rem] uppercase tracking-[0.18em] text-white/35 [@media(max-width:767px),(max-height:500px)]:hidden">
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
 * sky rather than the car, with a link a thumb can hit in place of "press E".
 * On a phone on its side it is one row, and the blurb gives way.
 */
function TouchChapter({ here }: { here: District }) {
  const t = useT(driveDict);
  return (
    <div
      className={cn(
        'pointer-events-auto w-[min(92vw,32rem)] max-w-full rounded-2xl border border-lime/30 bg-black/65 p-4 backdrop-blur',
        'animate-in fade-in slide-in-from-top-2 duration-300',
        '[@media(max-height:500px)]:flex [@media(max-height:500px)]:items-center [@media(max-height:500px)]:gap-4 [@media(max-height:500px)]:py-2.5',
      )}
    >
      <div className="min-w-0 [@media(max-height:500px)]:flex-1">
        <p className="truncate font-mono text-[0.58rem] uppercase tracking-[0.25em] text-lime">
          {here.kicker}
        </p>
        <h2 className="mt-1.5 truncate font-heading text-xl font-extrabold tracking-tight text-white [@media(max-height:500px)]:mt-0.5 [@media(max-height:500px)]:text-base">
          {here.name}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-white/70 [@media(max-height:500px)]:hidden">
          {here.blurb}
        </p>
      </div>
      <Link
        href={here.href}
        className="mt-3 inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-lime px-5 font-mono text-[0.62rem] font-bold uppercase tracking-widest text-black [-webkit-tap-highlight-color:transparent] [@media(max-height:500px)]:mt-0"
      >
        {t.hud.tapToOpen}
      </Link>
    </div>
  );
}
