import type { RapierRigidBody } from '@react-three/rapier';

/*
  The handle the page holds on the car, and the one safe way to read it.

  A module of its own that imports nothing but types. The page creates the
  handle before the scene exists and the zone tracker reads it, and while this
  lived in Car.tsx, either import pulled the whole car in after it: the physics
  engine, the body's model loader and its WebAssembly decoder, all downloaded
  and run on the start card before anyone had pressed Start.
*/

/** A point in the world, in metres. */
export interface Point {
  x: number;
  y: number;
  z: number;
}

/** Where the car stands on the ground, and the way its nose (+Z) is turned: `yaw` radians towards +X. */
export interface CarPose {
  x: number;
  z: number;
  yaw: number;
}

/**
 * How far along the way from `from` to `to` the camera can go before it would
 * meet something fixed and solid: 1 when nothing is in the way, less when
 * something is, at a margin the camera's lens stays clear of.
 */
export type SightLine = (from: Point, to: Point) => number;

export interface CarHandle {
  body: RapierRigidBody | null;
  speedKph: number;
  grounded: number;
  /** How hard the tyres are sliding, 0 to 1, for the sound. Written by every physics step. */
  slip: number;
  /**
   * Whether the pedal is braking the car rather than driving it: the engine is
   * not revved by it, and the brake lamps show it, not the reversing lamp.
   */
  braking: boolean;
  /**
   * The hardest knock the body has taken since the sound last looked, in
   * newtons. The sound reads it and sets it back to 0.
   */
  impact: number;
  /**
   * Where the car stood at the last physics step, kept after the car has gone,
   * so that a drive can be taken up again where it was left.
   */
  pose: CarPose | null;
  /** Where to build the car instead of at the start: a drive taken up again. Read once, then cleared. */
  resumeAt: CarPose | null;
  /** Asks the physics world what stands between the car and the camera; null until the car is built. */
  sight: SightLine | null;
}

/** A handle for a car not built yet, to be built at `resumeAt` if one is given. */
export function makeCarHandle(resumeAt: CarPose | null = null): CarHandle {
  return {
    body: null,
    speedKph: 0,
    grounded: 0,
    slip: 0,
    braking: false,
    impact: 0,
    pose: null,
    resumeAt,
    sight: null,
  };
}

/**
 * The car's body, but only while Rapier still owns it.
 *
 * The handle outlives the scene: it belongs to the page, so that the HUD — which
 * lives outside the canvas — can read the speed. When the scene is rebuilt, the
 * old rigid body is freed on the Rust side while the handle still points at it,
 * and a freed body is indistinguishable from a live one from JavaScript. Calling
 * anything on it traps in wasm as "null pointer passed to rust", which is what
 * put a runtime error over the page after a restart.
 *
 * `isValid()` is the only way to ask from this side, so every reader goes
 * through here rather than touching `handle.current.body` directly.
 */
export function liveBody(handle: React.RefObject<CarHandle> | undefined): RapierRigidBody | null {
  const body = handle?.current?.body;
  if (!body) return null;
  return body.isValid() ? body : null;
}
