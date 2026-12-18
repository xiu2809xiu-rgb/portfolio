'use client';

import { useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { compileNow, meshesUnder, whenReady, type Compiling } from './compile-ahead';

/*
  The scene's shaders, compiled before they are needed: the world's before it
  is first shown. See compile-ahead.ts.
*/

/** However the first compile goes, the world is shown by then. */
const FIRST_LIMIT_MS = 8000;

/**
 * Holds the world back until its shaders are compiled, then says to show it.
 *
 * The world used to be drawn as soon as it was built, and that first frame
 * compiled some thirty shaders one after another, waiting on each: the page
 * froze for well over a second with the loading spinner on it. Now the
 * world's group starts hidden (DriveScene) and its shaders are compiled all
 * at once, off the page's own thread where the browser can, and `onReady`
 * comes once they are done. The page keeps its loading state until then.
 *
 * Mounted inside the physics, so it starts with the world. One frame is
 * drawn first: the frame loop is what sets up what the shaders depend on —
 * the lights the clock asks for, the reflection bound to the car — and a
 * shader compiled before that would not be the one drawn.
 */
export function HoldUntilCompiled({
  world,
  onScreen,
  onReady,
}: {
  /** The group held back, hidden until `onReady`. */
  world: React.RefObject<THREE.Group | null>;
  /** Whether the scene is drawn to the screen, as on the tier without a composer. */
  onScreen: boolean;
  onReady: () => void;
}) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const job = useRef<{ frames: number; compiling: Compiling | null; ready: boolean }>({
    frames: 0,
    compiling: null,
    ready: false,
  });

  /* Flagging the scene and showing a group for a moment are what this is
     for; the harness waits on the flag, as it waits on the car body's. */
  /* eslint-disable react-hooks/immutability */
  useLayoutEffect(() => {
    const state = job.current;
    if (!state.ready) scene.userData.held = true;
    return () => state.compiling?.cancel();
  }, [scene]);

  useFrame(() => {
    const state = job.current;
    const group = world.current;
    if (!group || state.ready || state.compiling) return;
    state.frames += 1;
    if (state.frames < 2) return;

    const ready = () => {
      if (state.ready) return;
      state.ready = true;
      scene.userData.held = false;
      onReady();
    };
    /* Shown for the compile itself, so that the lights inside it count. */
    const hidden = !group.visible;
    group.visible = true;
    try {
      state.compiling = whenReady(compileNow(gl, scene, camera, meshesUnder(scene), onScreen), FIRST_LIMIT_MS);
    } catch {
      /* Shown without it, then; the first frame compiles what it needs. */
      state.compiling = { ready: Promise.resolve(true), cancel: () => {} };
    } finally {
      group.visible = !hidden;
    }
    void state.compiling.ready.then((go) => {
      if (go) ready();
    });
  });
  /* eslint-enable react-hooks/immutability */

  return null;
}
