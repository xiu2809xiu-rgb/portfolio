'use client';

import { useEffect, useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import {
  compileNow,
  compilerFor,
  isLit,
  meshesUnder,
  oneOfEachKind,
  shadowsOf,
  whenReady,
  type Compiler,
  type Compiling,
  type Program,
} from './compile-ahead';
import { reflectionOf } from './sky-reflection';
import type { DayNight } from './useDayNight';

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
 * A model still on its way is not waited for. It waits for the car's
 * reflection too: the filter that paints it compiles its shader meanwhile,
 * and the map is bound to the car's materials before anything is painted
 * into it (sky-reflection.ts), so shown before, the car would reflect nothing
 * for a moment.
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
      const waiting = car?.userData.compiling === true || reflectionOf(gl) === 'compiling';
      if (waiting && performance.now() < state.until) return;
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
      const meshes = [...meshesUnder(scene), ...shadowsOf(scene, gl.shadowMap.type)];
      state.compiling = whenReady(compileNow(gl, scene, camera, meshes, onScreen), FIRST_LIMIT_MS);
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
 * The order the sets are compiled for: dusk's first, as a drive starts in the
 * morning, then the night's, then the day's. Whichever set the frames are
 * drawn with goes last: the world was compiled under it before it was shown.
 */
const SET_ORDER = [1, 2, 0] as const;

/**
 * When the evening's shaders are compiled: this long after the world is shown
 * with the car's body in, once the start has settled; at once if the clock is
 * moved before then.
 */
const EVENING_AFTER_MS = 3000;
/** However long the driver takes over them, this is given up on after this long. */
const EVENING_LIMIT_MS = 30000;

/**
 * How long a turn may take. A turn runs after each frame, in the time before
 * the next, which on a fast screen would be idle anyway; most of the calls in
 * it find their shader compiled already and take a fraction of a millisecond.
 * While the clock is being moved, or the evening is near, a turn may take
 * longer.
 */
const TURN_MS = 4;
const HURRY_MS = 16;
/**
 * The sun's heights between which the lights are about to change, or are
 * changing, near enough to hurry: from about seven seconds of the clock before
 * dusk, and about eight before dawn. Not the whole night: a scene built after
 * dark, as one rebuilt after its context was lost in the evening, has minutes
 * before the morning, and hurried, its warm-up was seconds of stutter.
 */
const HURRY_BELOW = 0.5;
const HURRY_ABOVE = -0.2;

/**
 * Once a call has handed a new shader to the driver, the calls wait for the
 * driver to finish it before the next: at least this long, so that frames are
 * drawn in between, and at most the longer, however slow it is. Handed several
 * at once, frame after frame, the driver held up the frames drawn meanwhile,
 * and the warm-up became a few seconds of stutter. Not while hurrying.
 */
const SHADER_GAP_MS = 100;
const SHADER_WAIT_MS = 2000;

/** One pass over the lights the scene is not drawn with yet. */
interface Run {
  compiler: Compiler;
  /** The lights that come on at dusk, and the suns whose shadow goes at sunset. */
  night: THREE.Light[];
  suns: THREE.DirectionalLight[];
  /** One of each kind of lit mesh: see oneOfEachKind. */
  meshes: THREE.Object3D[];
  /** The light sets still to compile for, the next first. */
  sets: number[];
  /** The mesh to compile next, for the first of `sets`. */
  next: number;
  programs: Set<Program>;
  /** The shaders the last call handed the driver, and when. */
  handed: { programs: Program[]; at: number } | null;
}

function beginRun(
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  onScreen: boolean,
): Run {
  const night: THREE.Light[] = [];
  const suns: THREE.DirectionalLight[] = [];
  scene.traverse((object) => {
    if (object instanceof THREE.PointLight || object instanceof THREE.SpotLight) night.push(object);
    else if (object instanceof THREE.DirectionalLight) suns.push(object);
  });
  const drawn = LIGHT_SETS.findIndex(
    (set) =>
      set.night === night.some((light) => light.visible) && set.sunShadow === suns.some((sun) => sun.castShadow),
  );
  const meshes = [...oneOfEachKind(meshesUnder(scene, isLit)), ...shadowsOf(scene, gl.shadowMap.type)];
  return {
    /* Against a stand-in for the scene, so the frames' own lights are left as they are. */
    compiler: compilerFor(gl, scene, camera, { onScreen, aside: true }),
    night,
    suns,
    meshes,
    sets: meshes.length === 0 ? [] : [...SET_ORDER.filter((set) => set !== drawn), ...SET_ORDER.filter((set) => set === drawn)],
    next: 0,
    programs: new Set(),
    handed: null,
  };
}

/** The programs the renderer has made, newest last. */
const programsOf = (gl: THREE.WebGLRenderer) => (gl.info.programs ?? []) as unknown as Program[];

/**
 * Compiles the run's next meshes, one call at a time, until `until`: at least
 * one call, unless the last new shader is still with the driver (see
 * SHADER_GAP_MS), and no more once a call hands the driver a new one. True
 * once every set is done.
 *
 * The lights are switched to the set for each call and back straight after,
 * in the same task, so no frame is ever drawn under them.
 */
function step(gl: THREE.WebGLRenderer, run: Run, until: number, hurry: boolean): boolean {
  if (run.handed && !hurry) {
    const waited = performance.now() - run.handed.at;
    const done = run.handed.programs.every((program) => program.program === undefined || program.isReady());
    if (waited < SHADER_GAP_MS || (waited < SHADER_WAIT_MS && !done)) return false;
  }
  run.handed = null;
  while (run.sets.length > 0) {
    const lights = LIGHT_SETS[run.sets[0]];
    const were = [run.night.map((light) => light.visible), run.suns.map((sun) => sun.castShadow)] as const;
    const before = programsOf(gl).length;
    for (const light of run.night) light.visible = lights.night;
    for (const sun of run.suns) sun.castShadow = lights.sunShadow;
    try {
      for (const program of run.compiler.compile([run.meshes[run.next]])) run.programs.add(program);
    } finally {
      run.night.forEach((light, i) => (light.visible = were[0][i]));
      run.suns.forEach((sun, i) => (sun.castShadow = were[1][i]));
    }
    run.next += 1;
    if (run.next >= run.meshes.length) {
      run.next = 0;
      run.sets.shift();
    }
    const made = programsOf(gl).slice(before);
    if (made.length > 0 && !hurry) {
      run.handed = { programs: made, at: performance.now() };
      break;
    }
    if (performance.now() >= until) break;
  }
  return run.sets.length === 0;
}

/**
 * Compiles the shaders for the evening's lights, and the morning's, well
 * before either comes.
 *
 * Each lit material needs a shader of its own for each set of lights. At
 * dusk, about a minute and a half after Start, the lamps and headlights came
 * on and every lit material compiled a new one in the same frame, waiting on
 * each: the drive froze for seconds, and again at sunset when the sun's
 * shadow went off, as it would at dawn. Here, a few seconds after the world
 * is shown and the car's model is in, the lights are switched to each set in
 * turn, for a moment between frames, and the lit materials compiled for it a
 * few at a time, a turn after each frame; nothing is drawn under those
 * lights. When the evening comes, the shaders are ready.
 *
 * Turns used to wait for the browser to be idle, and a phone is rarely idle
 * in a drive: they came a few times a second, and on a slow phone the evening
 * came before they were done, so it froze all the same. Now there is a turn
 * after every frame, a few milliseconds long, and only a call that hands the
 * driver a new shader holds the next ones back, until the driver is done
 * with it.
 */
export function WarmEveningLights({ onScreen, clock }: { onScreen: boolean; clock: React.RefObject<DayNight> }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const job = useRef<{
    frames: number;
    /** When the world was first seen shown with the car's body in. */
    settledAt: number | null;
    phase: 'waiting' | 'compiling' | 'over';
    run: Run | null;
    /** A turn waiting to run once this frame is done. */
    timer: number;
    compiling: Compiling | null;
  }>({ frames: 0, settledAt: null, phase: 'waiting', run: null, timer: 0, compiling: null });

  useEffect(() => {
    const state = job.current;
    return () => {
      state.phase = 'over';
      window.clearTimeout(state.timer);
      state.run?.compiler.dispose();
      state.run = null;
      state.compiling?.cancel();
    };
  }, []);

  const finish = (compiled: boolean) => {
    const state = job.current;
    const run = state.run;
    state.phase = 'over';
    state.run = null;
    if (!run) return;
    run.compiler.dispose();
    if (!compiled) return;
    state.compiling = whenReady([...run.programs], EVENING_LIMIT_MS);
    void state.compiling.ready.then((finished) => {
      if (finished) scene.userData.lightsWarm = true;
    });
  };

  const turn = () => {
    const state = job.current;
    state.timer = 0;
    const run = state.run;
    if (state.phase !== 'compiling' || !run) return;
    /* A lost context compiles nothing; the scene that replaces it starts over. */
    if (gl.getContext().isContextLost()) {
      finish(false);
      return;
    }
    const day = clock.current;
    const hurry = day.scrub !== null || (day.elevation < HURRY_BELOW && day.elevation > HURRY_ABOVE);
    let done = false;
    try {
      done = step(gl, run, performance.now() + (hurry ? HURRY_MS : TURN_MS), hurry);
    } catch {
      /* Left to compile when the evening comes, as it always did. */
      finish(false);
      return;
    }
    if (done) finish(true);
  };

  useFrame(() => {
    const state = job.current;
    if (state.phase === 'over') return;
    if (state.phase === 'waiting') {
      const moved = clock.current.scrub !== null;
      /* A look twice a second is plenty, unless the clock is being moved. */
      state.frames += 1;
      if (!moved && state.frames % 30 !== 0) return;
      if (scene.userData.held !== false) return;
      if (scene.getObjectByName('car-body')?.userData.ready !== true) return;
      state.settledAt ??= performance.now();
      if (!moved && performance.now() - state.settledAt < EVENING_AFTER_MS) return;
      state.run = beginRun(gl, scene, camera, onScreen);
      state.phase = 'compiling';
    }
    if (state.timer === 0) state.timer = window.setTimeout(turn, 0);
  });

  return null;
}
