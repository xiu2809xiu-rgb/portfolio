'use client';

import { useEffect, useRef } from 'react';

export interface DriveInput {
  /** -1 full left … +1 full right */
  steer: number;
  /** -1 full reverse … +1 full throttle */
  throttle: number;
  brake: boolean;
  reset: boolean;
  interact: boolean;
  horn: boolean;
  /**
   * Which camera. Counts up forever and is taken modulo the number of views, so
   * adding a view never needs this to know how many there are.
   */
  view: number;
}

/** Shared mutable input, written by keyboard and touch alike. */
export type DriveInputRef = { current: DriveInput };

const KEYS: Record<
  string,
  keyof typeof AXES | 'brake' | 'reset' | 'interact' | 'horn' | 'view'
> = {
  KeyW: 'forward',
  ArrowUp: 'forward',
  KeyS: 'back',
  ArrowDown: 'back',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'brake',
  KeyR: 'reset',
  KeyE: 'interact',
  KeyH: 'horn',
  KeyV: 'view',
};

const AXES = { forward: 0, back: 0, left: 0, right: 0 };

const clamp = (value: number) => Math.min(1, Math.max(-1, value));

/* ── Touch ────────────────────────────────────────────────────────────────
  The on-screen controls are HTML laid over the canvas, and the input they
  drive is created inside it, by the scene — no prop could carry one to the
  other. So they meet here, in the one module both already import.

  What a thumb writes is what a key writes: a target for the easing below, a
  horn that is either held or not, or a single press. A phone therefore drives
  through exactly the same smoothing as a keyboard, and on a touch laptop the
  two add up rather than one cancelling the other. */

const touch = { steer: 0, throttle: 0, horn: false };

/** What a tap does once, the way a key does on its way down. */
export type TouchPress = 'view' | 'reset';

interface Listener {
  press(action: TouchPress): void;
  syncHorn(): void;
}

/** One per mounted scene — two only while a restarted scene replaces the old one. */
const listeners = new Set<Listener>();

export const touchInput = {
  /** -1 full left … +1 full right, analogue. */
  steer(value: number): void {
    touch.steer = clamp(value);
  },
  /**
   * The pedals: +1 accelerator, -1 brake. Like S on the keyboard, the brake is
   * negative throttle, which slows the car and then, once it has stopped,
   * reverses it.
   */
  pedal(value: number): void {
    touch.throttle = clamp(value);
  },
  horn(on: boolean): void {
    touch.horn = on;
    listeners.forEach((listener) => listener.syncHorn());
  },
  press(action: TouchPress): void {
    listeners.forEach((listener) => listener.press(action));
  },
  /** Every finger off at once. */
  release(): void {
    touch.steer = 0;
    touch.throttle = 0;
    touchInput.horn(false);
  },
};

/**
 * Keyboard and touch driving input, smoothed.
 *
 * Steering and throttle are eased toward their target rather than snapped. A
 * raw digital key on a raycast vehicle makes the front wheels teleport to full
 * lock, which reads as twitchy and unsettles the suspension; ramping over a few
 * frames is what gives a keyboard the feel of an analogue stick. Touch sets the
 * same targets, so a thumb lifted off the pedal eases off exactly as a key does.
 *
 * Returns a ref rather than state on purpose — this is read inside the physics
 * step, and re-rendering React 60 times a second to carry two numbers would be
 * the most expensive part of the whole scene.
 */
export function useDriveControls(): DriveInputRef {
  const input = useRef<DriveInput>({
    steer: 0,
    throttle: 0,
    brake: false,
    reset: false,
    interact: false,
    horn: false,
    view: 0,
  });

  useEffect(() => {
    const held = { ...AXES };
    /* The horn sounds while H or the horn button is down, so it is kept per
       source: letting go of one must not silence the other. */
    let hornKey = false;
    let frame = 0;

    const syncHorn = () => {
      input.current.horn = hornKey || touch.horn;
    };

    const onKey = (event: KeyboardEvent, down: boolean) => {
      const action = KEYS[event.code];
      if (!action) return;

      // Arrow keys and space scroll the page; a driving surface must not.
      if (event.code.startsWith('Arrow') || event.code === 'Space') event.preventDefault();

      if (action === 'brake') input.current.brake = down;
      else if (action === 'reset') input.current.reset = down;
      else if (action === 'interact') input.current.interact = down;
      else if (action === 'horn') {
        hornKey = down;
        syncHorn();
      }
      /* On the way down only, and once per press: holding V should not cycle
         through every view at the keyboard repeat rate. */
      else if (action === 'view') {
        if (down && !event.repeat) input.current.view += 1;
      }
      else held[action] = down ? 1 : 0;
    };

    const downHandler = (e: KeyboardEvent) => onKey(e, true);
    const upHandler = (e: KeyboardEvent) => onKey(e, false);

    /* Releasing focus must not leave a key stuck on. */
    const clear = () => {
      Object.keys(held).forEach((key) => {
        held[key as keyof typeof AXES] = 0;
      });
      input.current.brake = false;
      hornKey = false;
      syncHorn();
    };

    const listener: Listener = {
      press: (action) => {
        if (action === 'view') input.current.view += 1;
        /* Cleared by the car once it has acted on it, as the key's is. */
        else input.current.reset = true;
      },
      syncHorn,
    };
    listeners.add(listener);

    const tick = () => {
      const targetSteer = clamp(held.right - held.left + touch.steer);
      const targetThrottle = clamp(held.forward - held.back + touch.throttle);

      // Steering returns to centre faster than it turns in, the way a real rack does.
      const steerRate = targetSteer === 0 ? 0.22 : 0.12;
      input.current.steer += (targetSteer - input.current.steer) * steerRate;
      input.current.throttle += (targetThrottle - input.current.throttle) * 0.14;

      if (Math.abs(input.current.steer) < 0.002) input.current.steer = 0;
      if (Math.abs(input.current.throttle) < 0.002) input.current.throttle = 0;

      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    window.addEventListener('keydown', downHandler);
    window.addEventListener('keyup', upHandler);
    window.addEventListener('blur', clear);
    return () => {
      cancelAnimationFrame(frame);
      listeners.delete(listener);
      window.removeEventListener('keydown', downHandler);
      window.removeEventListener('keyup', upHandler);
      window.removeEventListener('blur', clear);
    };
  }, []);

  return input;
}
