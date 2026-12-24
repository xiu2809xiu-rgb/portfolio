import type { ReactNode } from 'react';
import type { QualityId } from '@/components/drive/quality';
import type { DriveStrings } from '../drive';

/*
  PLACEHOLDER — a copy of the English, so the site compiles while this file is
  translated. Replace every string; keep every key, every function's
  parameters and every non-text value (hrefs, ids, numbers) as they are.
*/

/**
 * Strings for the drivable world at /drive: the start card, the HUD laid over
 * the canvas, and the panels that take the scene's place when it cannot run.
 *
 * Only what is drawn in HTML is here. Lettering that belongs to the world — the
 * letters in the plaza, the boards over the gates, the dials in the cockpit — is
 * geometry and canvas texture, and reads the same in both languages.
 *
 * Districts and cars are content rather than interface, and live in
 * `content/drive-world.ts` and `content/drive-vehicles.ts` with their Chinese
 * twins. The graphics tiers are here because their settings are not text: the
 * numbers stay in `components/drive/quality.ts`, and this holds what each tier
 * is called.
 */

/** Wraps part of a sentence in whatever element the component styles it with. */
type Wrap = (text: string) => ReactNode;

export const ta: DriveStrings = {
  meta: {
    title: 'Drive',
    description:
      'A drivable corner of the portfolio. Real vehicle physics, a plaza to knock about, and my work parked around it.',
  },

  /** The way out, which this route has to bring itself — it covers the header. */
  backToSite: 'Back to the site',

  startCard: {
    title: (accent: Wrap) => <>Take the {accent('car')} out</>,
    lede: 'A town with a ring road, a real day and night cycle, and my work behind six gates. Nothing here is on the critical path of the portfolio — it loads only if you ask.',
    pickBody: 'Pick a body',
    eachDiffers: 'Each one has its own pace, brakes and engine note',
    graphics: 'Graphics',
    engineSound: (on: boolean): string => (on ? 'Engine sound on' : 'Engine sound off'),
    start: 'Start engine',
  },

  /** Keyed by tier id, so a tier added to `quality.ts` fails to compile until it is named. */
  quality: {
    high: {
      name: 'High',
      blurb: 'Soft shadows, bloom, full resolution. Wants a discrete GPU.',
    },
    balanced: {
      name: 'Balanced',
      blurb: 'Soft shadows at half the resolution. The default.',
    },
    safe: {
      name: 'Safe',
      blurb: 'No post-processing, hard shadows. For laptops and older GPUs.',
    },
  } satisfies Record<QualityId, { name: string; blurb: string }>,

  /**
   * What each key does. The key caps themselves are written in the components:
   * a key is called what is printed on it, in any language. Space is the one
   * exception, because in Chinese that key has a name.
   */
  controls: {
    space: 'Space',
    drive: 'Drive',
    handbrake: 'Handbrake',
    horn: 'Horn',
    changeView: 'Change view',
    openProject: 'Open a project',
    openChapter: 'Open a chapter',
    reset: 'Reset',
  },

  /**
   * Phones and tablets, which have no keys: the names of the on-screen
   * controls, and the list that takes the key list's place on the start card
   * and in the HUD. Horn, view and reset reuse the names under `controls`.
   */
  touch: {
    /** The pad under the left thumb, named for screen readers. */
    steer: 'Steering',
    /** Printed on the two pedals, which makes it their names too. */
    gas: 'Gas',
    brake: 'Brake',
    /** [control, what it does], in the order they sit on the screen. */
    hints: [
      ['Steering', 'Slide left or right'],
      ['Gas', 'Hold to drive'],
      ['Brake', 'Hold to stop, then reverse'],
      ['Buttons', 'Horn, view, reset'],
    ],
  },

  /** Shown while the physics engine and the renderer download. */
  loading: 'Warming the engine',

  /** The mute button once driving. It names the state it is in, not the one it leads to. */
  sound: {
    on: 'Sound on',
    muted: 'Muted',
  },

  hud: {
    next: (position: number, total: number) => `Next · ${position} of ${total}`,
    allFound: (total: number) => `All ${total} found`,
    wholeCv: 'That is the whole CV. Drive around as long as you like.',
    speedUnit: 'kph',
    /** How long a full day and night takes, in real minutes. */
    dayLength: (minutes: number) => `${minutes} min day`,
    timeOfDay: 'Time of day',
    clockHolding: 'Holding',
    clockRunning: 'Running',
    open: 'Press E to open',
    /** The same link on a touch screen, where there is no E to press: a button that says what it does. */
    openTouch: 'Open',
  },

  reducedMotion: {
    heading: 'This one is all movement',
    body: 'Your system asks for reduced motion, and a driving game is continuous camera movement by definition — there is no calmer version of it worth shipping. Everything it links to lives on the ordinary pages.',
    seeWork: 'See the work instead',
  },

  contextLost: {
    heading: 'The graphics ran out of room',
    cause:
      'Your browser gave up the 3D context, which it does when the GPU is asked for more than it has. Nothing is broken and nothing was lost — it just cannot carry on from here.',
    turnedDown: (tier: string, accent: Wrap) => (
      <>Graphics have been turned down to {accent(tier)}. Starting again should hold.</>
    ),
    restart: 'Start again',
  },

  /** When the scene's code fails to download after Start. Only a reload fetches it again. */
  downloadFailed: {
    heading: 'The scene did not finish downloading',
    body: 'Part of it never arrived, so it cannot start. Reloading the page fetches it again.',
    reload: 'Reload the page',
  },
};
