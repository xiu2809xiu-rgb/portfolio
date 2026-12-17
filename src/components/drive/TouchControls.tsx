'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ChevronsDown,
  ChevronsUp,
  Megaphone,
  RotateCcw,
  SwitchCamera,
  type LucideIcon,
} from 'lucide-react';
import { driveDict } from '@/i18n/dictionaries/drive';
import { useT } from '@/i18n/LocaleProvider';
import { cn } from '@/lib/utils';
import { touchInput, type TouchPress } from './useDriveControls';

/* ── Touch-first ─────────────────────────────────────────────────────────── */

const TOUCH_FIRST = '(hover: none) and (pointer: coarse)';

const subscribe = (onChange: () => void) => {
  const query = window.matchMedia(TOUCH_FIRST);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};

const getSnapshot = () => window.matchMedia(TOUCH_FIRST).matches;

/* The server cannot know, so it renders the keyboard version. */
const getServerSnapshot = () => false;

/**
 * Whether the screen is the controller: a coarse primary pointer that cannot
 * hover, which is a phone or a tablet in the hand. A touch laptop reports its
 * trackpad — a fine pointer — and keeps the keyboard layout, whose keys work on
 * it either way.
 *
 * An external store for the reason `useStillness` is one: the server render
 * and the hydrating render agree, and the real answer follows in the same
 * commit. The HUD only exists after Start, so in practice its first render
 * already has the real answer.
 */
export function useTouchFirst(): boolean {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/**
 * Runs `letGo` whenever nobody can be touching the page any more — the window
 * loses focus, the tab is hidden, the page is put away — and on unmount. A
 * finger that is down when that happens never sends its pointerup here, and
 * without this the car would carry on driving by itself.
 */
function useLetGo(letGo: () => void) {
  const latest = useRef(letGo);
  useEffect(() => {
    latest.current = letGo;
  });
  useEffect(() => {
    const run = () => latest.current();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') run();
    };
    window.addEventListener('blur', run);
    window.addEventListener('pagehide', run);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('blur', run);
      window.removeEventListener('pagehide', run);
      document.removeEventListener('visibilitychange', onVisibility);
      run();
    };
  }, []);
}

/* Implicit for touch already; explicit so a pen or a mouse behaves the same.
   It throws for a pointer the browser no longer considers active. */
function capture(element: Element, pointerId: number) {
  try {
    element.setPointerCapture(pointerId);
  } catch {
    /* already gone — its pointerup or pointercancel follows */
  }
}

/** How far outside a button a finger may lift and still count as a tap on it. */
const SLOP = 12;

/** Whether a pointer lifted on the element it went down on, or within SLOP of it. */
function liftedInside(event: React.PointerEvent<Element>): boolean {
  const rect = event.currentTarget.getBoundingClientRect();
  return (
    event.clientX >= rect.left - SLOP &&
    event.clientX <= rect.right + SLOP &&
    event.clientY >= rect.top - SLOP &&
    event.clientY <= rect.bottom + SLOP
  );
}

/** How long after a finger has activated something the browser's own click for it may still arrive. */
const CLICK_AFTER_LIFT_MS = 800;

/**
 * Taps for the links and buttons over the drive that are not driving controls:
 * a chapter's Open, the way back, and mute.
 *
 * They act on `click`, and the browser only turns the first finger on the
 * screen into clicks — the reason TapButton exists. With a thumb resting on the
 * steering or a pedal, a tap on Open did nothing at all. So a finger lifting
 * inside one of these clicks it from here, and the link or button does what it
 * does on any click: a link navigates through its own handler, in the reader's
 * language. The click the browser then makes for a lone finger is dropped, so
 * nothing happens twice. A mouse, a pen and the keyboard keep the ordinary click.
 *
 * Spread the result onto the element, with the element's own click handler, if
 * it has one, passed in here instead.
 */
export function useFingerTap<T extends HTMLElement>(onClick?: (event: React.MouseEvent<T>) => void) {
  const finger = useRef<number | null>(null);
  const clicking = useRef(false);
  const liftedAt = useRef(-Infinity);

  const forget = () => {
    finger.current = null;
  };

  return {
    onPointerDown(event: React.PointerEvent<T>) {
      if (event.pointerType !== 'touch' || finger.current !== null) return;
      finger.current = event.pointerId;
    },
    onPointerUp(event: React.PointerEvent<T>) {
      if (finger.current !== event.pointerId) return;
      forget();
      if (!liftedInside(event)) return;
      liftedAt.current = performance.now();
      clicking.current = true;
      try {
        event.currentTarget.click();
      } finally {
        clicking.current = false;
      }
    },
    onPointerCancel(event: React.PointerEvent<T>) {
      if (finger.current === event.pointerId) forget();
    },
    /* A long press that brought up the link's menu is not a tap. */
    onContextMenu: forget,
    onClick(event: React.MouseEvent<T>) {
      /* A pointer's click counts its presses in `detail`; the keyboard's is 0. */
      const browsersOwn =
        !clicking.current &&
        event.detail !== 0 &&
        performance.now() - liftedAt.current < CLICK_AFTER_LIFT_MS;
      if (browsersOwn) {
        event.preventDefault();
        return;
      }
      onClick?.(event);
    },
  };
}

/**
 * The on-screen controls, for a touch screen: steering under the left thumb,
 * pedals under the right, and the three keys a driver reaches for between.
 *
 * Every control follows its own pointers, so a thumb on the steering and a
 * thumb on the accelerator are two independent presses, as two keys are. They
 * write targets into `touchInput`, and the keyboard's own easing turns those
 * into driving — nothing here touches the car.
 *
 * `speed` is the speedometer, passed in because the HUD owns the nodes it
 * writes to each frame; on a touch screen it sits above the steering, where the
 * keyboard layout keeps it in the corner the pedals now occupy.
 */
export function TouchControls({ speed }: { speed: ReactNode }) {
  const t = useT(driveDict);

  /*
    A long press is a held pedal, or a thumb resting on the scene — never a
    request for a context menu. Anywhere on the page, for as long as these
    controls are on it: the drive covers the whole page while they are.

    Links are the exception. Their menu is how a chapter is opened in a new
    tab, which is the one way to read it without leaving the drive.
  */
  useEffect(() => {
    const block = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('a[href]')) return;
      event.preventDefault();
    };
    window.addEventListener('contextmenu', block);
    return () => window.removeEventListener('contextmenu', block);
  }, []);

  /*
    `data-no-sound` keeps the site's click sound off these. It plays on the
    press of any button, and a pedal is pressed dozens of times a minute —
    each press clicked over the engine, and the drive's own mute, which only
    silences the engine, could not stop it.
  */
  return (
    <div
      data-no-sound
      className={cn(
        'pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between gap-4',
        'pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))]',
        'select-none [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none]',
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col items-start gap-3">
        {speed}
        <SteeringPad label={t.touch.steer} />
      </div>

      <div className="flex shrink-0 flex-col items-end gap-3">
        {/* A column up the edge in portrait, clear of the car; a row elsewhere. */}
        <div className="flex gap-2 [@media(max-width:767px)_and_(min-height:501px)]:flex-col">
          <HornButton label={t.controls.horn} />
          <TapButton action="view" label={t.controls.changeView} icon={SwitchCamera} />
          <TapButton action="reset" label={t.controls.reset} icon={RotateCcw} />
        </div>
        <Pedals gas={t.touch.gas} brake={t.touch.brake} />
      </div>
    </div>
  );
}

/**
 * What the touch controls do, in place of the key list. Same card, same fade.
 *
 * On a phone on its side there is room across and none down: the car starts
 * not far below the top row. So the four lines become two rows of two, and
 * the card may be wider than the gap between the corner buttons and the clock
 * — it sits below them, not beside. That gap is off-centre (two icons on one
 * side, the wider clock on the other), so the card moves 2.5rem right to sit
 * in the middle of the screen instead, which is what keeps a wide card on it.
 *
 * Below 320px of height there is no room for it at all: it reached down past
 * the round buttons and under the pedals, its words hidden behind them. The
 * start card lists the same four lines.
 */
export function TouchHints({ visible }: { visible: boolean }) {
  const t = useT(driveDict);
  return (
    <div
      className={cn(
        'rounded-2xl border border-white/10 bg-black/50 p-4 backdrop-blur transition-opacity duration-700',
        '[@media(max-height:500px)]:w-max [@media(max-height:500px)]:max-w-[calc(100vw-1.5rem)] [@media(max-height:500px)]:translate-x-10 [@media(max-height:500px)]:px-4 [@media(max-height:500px)]:py-2.5',
        '[@media(max-height:319px)]:hidden',
        visible ? 'opacity-100' : 'opacity-0',
      )}
    >
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 font-mono text-[0.62rem] uppercase tracking-widest text-white/60 [@media(max-height:500px)]:grid-cols-[auto_auto_auto_auto] [@media(max-height:500px)]:gap-x-5 [@media(max-height:500px)]:gap-y-1">
        {t.touch.hints.map(([control, action]) => (
          <div key={control} className="contents">
            <dt className="text-white/85">{control}</dt>
            <dd>{action}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Below this share of full travel the pad reads as centred, so a resting thumb does not drift. */
const DEAD_ZONE = 0.08;

/**
 * Analogue steering: a horizontal pad, centred, with a knob that follows the
 * thumb. How far the thumb is from the middle is how far the wheels turn, so a
 * thumb held on the left half steers left and a slide is a smooth turn.
 *
 * The knob is moved by writing to its node rather than through state: it
 * follows a thumb at the screen's refresh rate, and a render for every
 * pointermove would cost more than everything else this component does.
 */
function SteeringPad({ label }: { label: string }) {
  const padRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLSpanElement>(null);
  /* The pointer that is steering, if any. */
  const finger = useRef<number | null>(null);
  /* Every finger on the pad, steering or not, and where each last was. */
  const onPad = useRef(new Map<number, number>());

  const show = (offset: number, value: number, held: boolean) => {
    const knob = knobRef.current;
    if (knob) {
      knob.style.transform = `translateX(${offset}px)`;
      /* Glued to the thumb while held; springs back to the middle on release. */
      knob.style.transitionDuration = held ? '0ms' : '';
    }
    const pad = padRef.current;
    if (pad) {
      pad.dataset.held = String(held);
      pad.setAttribute('aria-valuenow', String(Math.round(value * 100)));
    }
  };

  /* Measured on every move rather than once on touch-down, so turning the
     phone mid-corner, which moves the pad, does not leave the thumb steering
     against where the pad used to be. */
  const follow = (clientX: number) => {
    const pad = padRef.current;
    if (finger.current === null || !pad) return;
    const rect = pad.getBoundingClientRect();
    const knob = knobRef.current?.offsetWidth ?? 56;
    const travel = Math.max(24, (rect.width - knob) / 2 - 4);
    const offset = Math.max(-travel, Math.min(travel, clientX - (rect.left + rect.width / 2)));
    const raw = offset / travel;
    const value =
      Math.abs(raw) < DEAD_ZONE ? 0 : (Math.sign(raw) * (Math.abs(raw) - DEAD_ZONE)) / (1 - DEAD_ZONE);
    touchInput.steer(value);
    show(offset, value, true);
  };

  const letGo = () => {
    finger.current = null;
    onPad.current.clear();
    touchInput.steer(0);
    show(0, 0, false);
  };
  useLetGo(letGo);

  /*
    When the steering thumb lifts while another finger is still on the pad —
    a re-grip the screen reports as a new touch — that finger steers from
    where it is, rather than the pad ignoring it until it too is lifted.
  */
  const end = (event: React.PointerEvent) => {
    if (!onPad.current.delete(event.pointerId) || finger.current !== event.pointerId) return;
    const [next] = onPad.current;
    if (!next) {
      letGo();
      return;
    }
    finger.current = next[0];
    follow(next[1]);
  };

  return (
    <div
      ref={padRef}
      role="slider"
      aria-label={label}
      aria-orientation="horizontal"
      aria-valuemin={-100}
      aria-valuemax={100}
      aria-valuenow={0}
      tabIndex={0}
      className={cn(
        'group pointer-events-auto relative h-[4.5rem] w-full max-w-44 touch-none rounded-full',
        'border border-white/12 bg-black/45 backdrop-blur transition-colors data-[held=true]:border-lime/45',
        'outline-none focus-visible:ring-2 focus-visible:ring-lime',
        /* An invisible margin a thumb can land in: one that comes down just
           above the pad still takes hold of it. Narrower at the sides, so it
           stops short of the brake on the smallest phones. */
        "before:absolute before:-inset-x-2 before:-inset-y-4 before:content-['']",
      )}
      onPointerDown={(event) => {
        onPad.current.set(event.pointerId, event.clientX);
        capture(event.currentTarget, event.pointerId);
        /* One thumb steers. A second finger on the pad waits its turn; see end. */
        if (finger.current !== null) return;
        finger.current = event.pointerId;
        follow(event.clientX);
      }}
      onPointerMove={(event) => {
        if (!onPad.current.has(event.pointerId)) return;
        onPad.current.set(event.pointerId, event.clientX);
        if (finger.current === event.pointerId) follow(event.clientX);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      <span aria-hidden className="absolute inset-x-8 top-1/2 h-px bg-white/15" />
      <ChevronLeft
        aria-hidden
        className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-white/45"
      />
      <ChevronRight
        aria-hidden
        className="absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-white/45"
      />
      <span
        ref={knobRef}
        aria-hidden
        className={cn(
          'absolute left-1/2 top-1/2 -ml-7 -mt-7 grid size-14 place-items-center rounded-full',
          'border border-lime/55 bg-lime/15 transition-[transform,background-color] duration-200 ease-out',
          'group-data-[held=true]:bg-lime',
        )}
        style={{ transform: 'translateX(0px)' }}
      >
        <span className="h-5 w-1 rounded-full bg-lime/70 group-data-[held=true]:bg-black/40" />
      </span>
    </div>
  );
}

type Pedal = 'gas' | 'brake';

const pedalButton =
  'pointer-events-auto flex touch-none flex-col items-center justify-end gap-1 rounded-2xl border pb-3 font-mono text-[0.58rem] font-bold uppercase tracking-[0.18em] backdrop-blur transition-colors duration-75';

/**
 * Brake and accelerator, held like keys: gas is W, brake is S — negative
 * throttle, which slows the car and, once it has stopped, backs it up.
 *
 * One map of fingers for both, so a thumb can roll from one pedal onto the
 * other without lifting, and which pedal it is on is decided by which side of
 * the gap between them it is — drifting off the top of a pedal mid-corner does
 * not let go of the throttle.
 */
function Pedals({ gas, brake }: { gas: string; brake: string }) {
  const gasRef = useRef<HTMLButtonElement>(null);
  const fingers = useRef(new Map<number, Pedal>());
  const [pressed, setPressed] = useState({ gas: false, brake: false });

  const apply = () => {
    const held = [...fingers.current.values()];
    const onGas = held.includes('gas');
    const onBrake = held.includes('brake');
    /* Both at once cancel, as W and S together do. */
    touchInput.pedal((onGas ? 1 : 0) - (onBrake ? 1 : 0));
    setPressed((last) =>
      last.gas === onGas && last.brake === onBrake ? last : { gas: onGas, brake: onBrake },
    );
  };

  const pedalAt = (clientX: number): Pedal => {
    const rect = gasRef.current?.getBoundingClientRect();
    return rect && clientX >= rect.left - 5 ? 'gas' : 'brake';
  };

  useLetGo(() => {
    fingers.current.clear();
    apply();
  });

  const down = (event: React.PointerEvent<HTMLButtonElement>) => {
    capture(event.currentTarget, event.pointerId);
    fingers.current.set(event.pointerId, event.currentTarget.dataset.pedal as Pedal);
    apply();
  };
  const move = (event: React.PointerEvent) => {
    const current = fingers.current.get(event.pointerId);
    if (!current) return;
    const now = pedalAt(event.clientX);
    if (now === current) return;
    fingers.current.set(event.pointerId, now);
    apply();
  };
  const up = (event: React.PointerEvent) => {
    if (fingers.current.delete(event.pointerId)) apply();
  };

  return (
    <div className="flex items-end gap-2.5">
      <button
        type="button"
        data-pedal="brake"
        data-pressed={pressed.brake}
        className={cn(
          pedalButton,
          'h-[5.5rem] w-[4.5rem] border-white/15 bg-black/45 text-white/75',
          'data-[pressed=true]:border-white data-[pressed=true]:bg-white data-[pressed=true]:text-black',
        )}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onLostPointerCapture={up}
      >
        <ChevronsDown aria-hidden className="size-5" />
        {brake}
      </button>
      <button
        ref={gasRef}
        type="button"
        data-pedal="gas"
        data-pressed={pressed.gas}
        className={cn(
          pedalButton,
          'h-28 w-16 border-lime/45 bg-lime/10 text-lime',
          'data-[pressed=true]:border-lime data-[pressed=true]:bg-lime data-[pressed=true]:text-black',
        )}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onLostPointerCapture={up}
      >
        <ChevronsUp aria-hidden className="size-5" />
        {gas}
      </button>
    </div>
  );
}

const roundButton = cn(
  'pointer-events-auto grid size-11 touch-none place-items-center rounded-full',
  'border border-white/12 bg-black/45 text-white/75 backdrop-blur transition-colors duration-75',
  'data-[pressed=true]:border-lime/60 data-[pressed=true]:bg-lime/20 data-[pressed=true]:text-lime',
);

/**
 * The horn sounds for as long as it is held, like H.
 *
 * Activated from the keyboard — Enter on the focused button, which is a click
 * with no pointer behind it — it gives a short toot instead.
 */
function HornButton({ label }: { label: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const fingers = useRef(new Set<number>());

  const sync = () => {
    const held = fingers.current.size > 0;
    touchInput.horn(held);
    if (ref.current) ref.current.dataset.pressed = String(held);
  };

  useLetGo(() => {
    fingers.current.clear();
    sync();
  });

  const up = (event: React.PointerEvent) => {
    if (fingers.current.delete(event.pointerId)) sync();
  };

  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      className={roundButton}
      onPointerDown={(event) => {
        capture(event.currentTarget, event.pointerId);
        fingers.current.add(event.pointerId);
        sync();
      }}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
      onClick={(event) => {
        if (event.detail !== 0) return;
        touchInput.horn(true);
        setTimeout(() => {
          if (fingers.current.size === 0) touchInput.horn(false);
        }, 250);
      }}
    >
      <Megaphone aria-hidden className="size-[1.1rem]" />
    </button>
  );
}

/**
 * A button that does one thing per tap — change view, or reset.
 *
 * It acts on the finger lifting inside it rather than on `click`, because the
 * browser only turns the *first* finger on the screen into clicks: with a thumb
 * already on the accelerator, a tap here would otherwise do nothing at all.
 * Sliding off before lifting cancels, as it does on any button. A click with
 * no pointer behind it — Enter from the keyboard — still works.
 */
function TapButton({
  action,
  label,
  icon: Icon,
}: {
  action: TouchPress;
  label: string;
  icon: LucideIcon;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const finger = useRef<number | null>(null);

  const forget = () => {
    finger.current = null;
    if (ref.current) ref.current.dataset.pressed = 'false';
  };
  useLetGo(forget);

  const cancel = (event: React.PointerEvent) => {
    if (finger.current === event.pointerId) forget();
  };

  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      className={roundButton}
      onPointerDown={(event) => {
        if (finger.current !== null) return;
        capture(event.currentTarget, event.pointerId);
        finger.current = event.pointerId;
        event.currentTarget.dataset.pressed = 'true';
      }}
      onPointerUp={(event) => {
        if (finger.current !== event.pointerId) return;
        forget();
        if (liftedInside(event)) touchInput.press(action);
      }}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onClick={(event) => {
        if (event.detail === 0) touchInput.press(action);
      }}
    >
      <Icon aria-hidden className="size-[1.1rem]" />
    </button>
  );
}
