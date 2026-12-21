'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import {
  compileNow,
  compilerFor,
  isLit,
  meshesUnder,
  whenReady,
  type Compiler,
  type Compiling,
  type Program,
} from './compile-ahead';

/*
  The scene's shaders, compiled before they are needed: the world's before it
  is first shown, and those the evening's lights need before the evening
  comes. See compile-ahead.ts.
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
 *
 * If the car's model has arrived by then and its own shaders are still
 * compiling (CarBody), the world waits for those too, within the same limit,
 * so that it is first shown with the car and not the box standing in for it.
 * A model still on its way is not waited for.
 *
 * Then the group is shown here, still under the loading screen, and `onReady`
 * waits for a frame to have drawn it. That first frame is the slowest of the
 * drive even now — the world's buffers and textures go up to the GPU in it,
 * and the shadow's own shaders compile — and the page used to take its
 * loading screen away as it was told, before the world had been drawn: for as
 * long as that frame took, the screen showed the empty sky with the HUD over
 * it.
 */
export function HoldUntilCompiled({
  world,
  onScreen,
  onReady,
}: {
  /** The group held back, hidden until its shaders are ready. */
  world: React.RefObject<THREE.Group | null>;
  /** Whether the scene is drawn to the screen, as on the tier without a composer. */
  onScreen: boolean;
  /** Called once a frame has drawn the world. */
  onReady: () => void;
}) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const job = useRef<{
    frames: number;
    compiling: Compiling | null;
    /** Until when the world is held back, however its shaders and the car's are doing. */
    until: number;
    /** Held; compiling; compiled, the car's model perhaps not; being drawn; drawn, so ready. */
    step: 'held' | 'compiling' | 'car' | 'drawing' | 'ready';
  }>({
    frames: 0,
    compiling: null,
    until: 0,
    step: 'held',
  });

  /* Flagging the scene and showing a group are what this is for; the harness
     waits on the flag, as it waits on the car body's. */
  /* eslint-disable react-hooks/immutability */
  useLayoutEffect(() => {
    const state = job.current;
    if (state.step !== 'ready') scene.userData.held = true;
    return () => state.compiling?.cancel();
  }, [scene]);

  useFrame(() => {
    const state = job.current;
    const group = world.current;
    if (!group) return;
    if (state.step === 'car') {
      const car = scene.getObjectByName('car-body');
      if (car?.userData.compiling === true && performance.now() < state.until) return;
      /* This frame draws it. */
      group.visible = true;
      state.step = 'drawing';
      return;
    }
    if (state.step === 'drawing') {
      state.step = 'ready';
      scene.userData.held = false;
      onReady();
      return;
    }
    if (state.step !== 'held') return;
    state.frames += 1;
    if (state.frames < 2) return;

    state.until = performance.now() + FIRST_LIMIT_MS;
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
    state.step = 'compiling';
    void state.compiling.ready.then((go) => {
      if (go && state.step === 'compiling') state.step = 'car';
    });
  });
  /* eslint-enable react-hooks/immutability */

  return null;
}

/**
 * The lights the day moves through. The street lamps and the headlights
 * (the point and spot lights) come on together, at dusk, and the sun stops
 * casting its shadow a little after; at dawn the same in reverse. So the
 * scene only ever has these three sets of lights.
 */
const LIGHT_SETS = [
  { night: false, sunShadow: true },
  { night: true, sunShadow: true },
  { night: true, sunShadow: false },
] as const;

/**
 * When the evening's shaders are compiled: this long after the world is shown
 * with the car's body in, once the start has settled. The evening is a minute
 * and a half away even then.
 */
const EVENING_AFTER_MS = 8000;
/** However long the driver takes over them, this is given up on after this long. */
const EVENING_LIMIT_MS = 30000;
/** Meshes compiled at a time, between looks at the clock: one, as one can take a shader or two. */
const BATCH = 1;
/** Time one turn may take when the browser cannot say how much it has idle. */
const TURN_MS = 6;

/**
 * The longest wait for an idle moment: a busy page may have none, and the
 * evening has to be ready in time. Each turn compiles a shader or two, a few
 * milliseconds' work on a laptop and several times that on a phone, so they
 * are spaced out rather than run back to back.
 */
const IDLE_WAIT_MS = 300;

type Idle = (run: (deadline?: IdleDeadline) => void) => void;
const whenIdle: Idle = (run) => {
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(run, { timeout: IDLE_WAIT_MS });
  else window.setTimeout(run, IDLE_WAIT_MS / 3);
};

/**
 * Compiles the shaders for the evening's lights, and the morning's, well
 * before either comes.
 *
 * Each lit material needs a shader of its own for each set of lights. At
 * dusk, about a minute and a half after Start, the lamps and headlights came
 * on and every lit material compiled a new one in the same frame, waiting on
 * each: the drive froze for seconds, and again at sunset when the sun's
 * shadow went off, as it would at dawn. Here, a few seconds after the world
 * is shown and the car's model is in, the lights are switched to each
 * set in turn, for a moment between frames, and the lit materials compiled
 * for it a few at a time in idle moments; nothing is drawn under those
 * lights. When the evening comes, the shaders are ready.
 */
export function WarmEveningLights({ onScreen }: { onScreen: boolean }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const job = useRef<{
    frames: number;
    started: boolean;
    cancelled: boolean;
    timer: number;
    compiler: Compiler | null;
    compiling: Compiling | null;
  }>({
    frames: 0,
    started: false,
    cancelled: false,
    timer: 0,
    compiler: null,
    compiling: null,
  });

  useEffect(() => {
    const state = job.current;
    return () => {
      state.cancelled = true;
      window.clearTimeout(state.timer);
      state.compiler?.dispose();
      state.compiling?.cancel();
    };
  }, []);

  useFrame(() => {
    const state = job.current;
    if (state.started) return;
    /* A look twice a second is plenty. */
    state.frames += 1;
    if (state.frames % 30 !== 0) return;
    if (scene.userData.held !== false) return;
    if (scene.getObjectByName('car-body')?.userData.ready !== true) return;
    state.started = true;

    const run = () => {
      const night: THREE.Light[] = [];
      const suns: THREE.DirectionalLight[] = [];
      scene.traverse((object) => {
        if (object instanceof THREE.PointLight || object instanceof THREE.SpotLight) night.push(object);
        else if (object instanceof THREE.DirectionalLight) suns.push(object);
      });
      const meshes = meshesUnder(scene, isLit);
      const programs = new Set<Program>();
      /* Against a stand-in for the scene, so the frames' own lights are left as they are. */
      const compiler = compilerFor(gl, scene, camera, { onScreen, aside: true });
      state.compiler = compiler;
      let set = 0;
      let next = 0;

      const turn = (deadline?: IdleDeadline) => {
        /* A lost context compiles nothing; the scene that replaces it starts over. */
        if (state.cancelled || gl.getContext().isContextLost()) return;
        const start = performance.now();
        const more = () =>
          deadline && !deadline.didTimeout ? deadline.timeRemaining() > 2 : performance.now() - start < TURN_MS;
        do {
          const lights = LIGHT_SETS[set];
          const were = [night.map((light) => light.visible), suns.map((sun) => sun.castShadow)] as const;
          for (const light of night) light.visible = lights.night;
          for (const sun of suns) sun.castShadow = lights.sunShadow;
          try {
            for (const program of compiler.compile(meshes.slice(next, next + BATCH))) {
              programs.add(program);
            }
          } catch {
            /* Left to compile when the evening comes, as it always did. */
            state.cancelled = true;
            return;
          } finally {
            night.forEach((light, i) => (light.visible = were[0][i]));
            suns.forEach((sun, i) => (sun.castShadow = were[1][i]));
          }
          next += BATCH;
          if (next >= meshes.length) {
            next = 0;
            set += 1;
          }
        } while (set < LIGHT_SETS.length && more());

        if (set < LIGHT_SETS.length) {
          whenIdle(turn);
          return;
        }
        compiler.dispose();
        state.compiler = null;
        state.compiling = whenReady([...programs], EVENING_LIMIT_MS);
        void state.compiling.ready.then((finished) => {
          if (finished) scene.userData.lightsWarm = true;
        });
      };
      whenIdle(turn);
    };
    state.timer = window.setTimeout(run, EVENING_AFTER_MS);
  });

  return null;
}
