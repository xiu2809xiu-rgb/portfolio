import { districts, HALF, type District } from '@/content/drive-world';
import type { CarPose } from './car-handle';

/*
  The tour's state, shared between the page and the zone tracker in the scene,
  and the drive kept for the tab while the page is away.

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

/** Counts these chapters as reached, in this order, and points at the first one still to find. */
export function resumeZone(zone: ZoneState, visited: readonly string[]): void {
  zone.visited = visited.filter(
    (id, index) => districts.some((district) => district.id === id) && visited.indexOf(id) === index,
  );
  zone.target = districts.find((district) => !zone.visited.includes(district.id)) ?? null;
  zone.active = null;
  zone.version += 1;
}

/* ── The drive, kept for the tab ─────────────────────────────────────────────
   Opening a chapter leaves the page. Coming back with Back finds the drive as
   it was only if the browser kept the whole page, and a phone short of memory
   often has not: it loads the page afresh, and the chapters found, the car's
   place and the time of day were gone, with Start and the whole load to sit
   through again. So they are written down as the page goes, for this tab
   only, and taken up again at the next Start. A reload keeps them too. */

/** What is kept of a drive between one page and the next. */
export interface SavedDrive {
  /** Chapters reached, in order. */
  visited: string[];
  /** The time of day, 0 to 1. */
  t: number;
  /** Where the car was, or null if it was not yet on the road. */
  car: CarPose | null;
  /** The body it was driven in, and whether its sound was on. */
  vehicle: string;
  sound: boolean;
}

const SAVED_KEY = 'drive:progress';

/** Keeps the drive for the tab. Quietly does nothing where storage is refused. */
export function saveDrive(drive: SavedDrive): void {
  try {
    sessionStorage.setItem(SAVED_KEY, JSON.stringify(drive));
  } catch {
    /* Private modes and full quotas refuse; the drive simply starts afresh next time. */
  }
}

/** The drive kept for this tab, if there is one and it makes sense; anything else is ignored. */
export function loadDrive(): SavedDrive | null {
  let data: unknown;
  try {
    data = JSON.parse(sessionStorage.getItem(SAVED_KEY) ?? 'null');
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const saved = data as Partial<Record<keyof SavedDrive, unknown>>;
  const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

  const visited = Array.isArray(saved.visited)
    ? saved.visited.filter((id): id is string => typeof id === 'string')
    : [];
  const t = finite(saved.t) && saved.t >= 0 && saved.t < 1 ? saved.t : null;
  const pose = saved.car as Partial<CarPose> | null | undefined;
  const car =
    pose &&
    finite(pose.x) &&
    finite(pose.z) &&
    finite(pose.yaw) &&
    Math.abs(pose.x) < HALF &&
    Math.abs(pose.z) < HALF
      ? { x: pose.x, z: pose.z, yaw: pose.yaw }
      : null;
  if (t === null) return null;
  return {
    visited,
    t,
    car,
    vehicle: typeof saved.vehicle === 'string' ? saved.vehicle : '',
    sound: saved.sound !== false,
  };
}
