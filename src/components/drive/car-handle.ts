import type { RapierRigidBody } from '@react-three/rapier';

/*
  The handle the page holds on the car, and the one safe way to read it.

  A module of its own that imports nothing but types. The page creates the
  handle before the scene exists and the zone tracker reads it, and while this
  lived in Car.tsx, either import pulled the whole car in after it: the physics
  engine, the body's model loader and its WebAssembly decoder, all downloaded
  and run on the start card before anyone had pressed Start.
*/

export interface CarHandle {
  body: RapierRigidBody | null;
  speedKph: number;
  grounded: number;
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
