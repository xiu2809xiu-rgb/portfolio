import { districts, type District } from '@/content/drive-world';

/*
  The tour's state, shared between the page and the zone tracker in the scene.

  A module of its own that reads only map data. The page builds this before
  the scene exists, so whatever it imports is loaded with the start card; kept
  beside the tracker, that import brought the renderer and the whole car along.
*/

export interface ZoneState {
  /** The district the car is standing in front of, or null. */
  active: District | null;
  /** Bumped whenever `active`, `target` or `visited` changes. */
  version: number;
  /** District ids, in the order they were reached. */
  visited: string[];
  /** Where to head next, or null once every chapter has been reached. */
  target: District | null;
  /** Metres to the target's gate. */
  targetDistance: number;
  /**
   * Radians from the car's nose to the target, signed. Feeds the compass
   * needle directly — 0 is dead ahead, negative is to the left.
   */
  targetHeading: number;
}

export function makeZoneState(): ZoneState {
  return {
    active: null,
    version: 0,
    visited: [],
    target: districts[0],
    targetDistance: 0,
    targetHeading: 0,
  };
}
