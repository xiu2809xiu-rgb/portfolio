'use client';

import * as THREE from 'three';

/*
  Compiling shaders before the frame that first draws with them.

  three compiles a material's shader the first time it draws it, and that
  draw then waits on the GPU driver until the shader is done: the frame lasts
  as long as every new shader in it takes. That froze the first frame after
  Start, the frame the car's model replaced the box, and the drive itself for
  seconds at dusk and again at sunset, when the street lamps and headlights
  come on and the sun stops casting its shadow: each lit material needs a
  shader for the new set of lights, and they were all compiled at once.

  Here they are compiled ahead, and nothing waits for them. three hands each
  shader to the driver, which compiles it on threads of its own where the
  browser offers KHR_parallel_shader_compile, and this asks every few
  milliseconds whether they are done instead of a draw blocking until they
  are. Without the extension the driver compiles them all the same, and the
  first draw that meets one still compiling waits for it, as it always did.
*/

/** What three keeps for each material it has prepared. Not in its types. */
interface Prepared {
  programs?: Map<string, Program>;
}

/** three's own program object. `program` is emptied once the program is deleted. */
export interface Program {
  program?: unknown;
  isReady(): boolean;
  getUniforms(): unknown;
}

/** Where a pass draws: into a target off the screen, or (null) onto the screen. */
type Into = THREE.WebGLRenderTarget | null;

/**
 * Whether three would light this material: such materials take a different
 * shader for each set of lights, and they are the only ones that do.
 */
export function isLit(material: THREE.Material): boolean {
  return (
    material instanceof THREE.MeshStandardMaterial ||
    material instanceof THREE.MeshLambertMaterial ||
    material instanceof THREE.MeshPhongMaterial ||
    material instanceof THREE.MeshToonMaterial ||
    material instanceof THREE.ShadowMaterial ||
    (material instanceof THREE.ShaderMaterial && material.lights)
  );
}

/** Drawn in the opaque pass: neither blended nor refracting what is behind it. */
function isOpaque(material: THREE.Material): boolean {
  return !material.transparent && !((material as THREE.MeshPhysicalMaterial).transmission > 0);
}

function materialsOf(object: THREE.Object3D): THREE.Material[] {
  const material = (object as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
  return material ? [material].flat() : [];
}

/** The meshes under `root` that `keep` says yes to, for at least one of their materials. */
export function meshesUnder(
  root: THREE.Object3D,
  keep: (material: THREE.Material) => boolean = () => true,
): THREE.Object3D[] {
  const found: THREE.Object3D[] = [];
  root.traverse((object) => {
    if (materialsOf(object).some(keep)) found.push(object);
  });
  return found;
}

/**
 * Something for `gl.compile` to walk: just these objects, and none of their
 * lights. The scene's own lights are still the ones compiled for, as they
 * are passed in as the scene.
 */
function only(objects: readonly THREE.Object3D[]): THREE.Object3D {
  const root = new THREE.Object3D();
  root.traverse = (visit) => {
    for (const object of objects) visit(object);
  };
  root.traverseVisible = () => {};
  return root;
}

/**
 * The passes a frame draws these objects in, as targets and the objects each
 * draws.
 *
 * Each pass needs a shader of its own where it draws to a different kind of
 * target: the screen takes colours through the tone curve and into sRGB, a
 * target off the screen takes them linear. The post tiers draw the scene off
 * the screen for the composer, and refracting glass has three draw the opaque
 * objects off the screen again behind it, so there one shader serves both.
 * Without the composer the scene is drawn to the screen, and if anything
 * refracts, the opaque objects need their second shader too.
 */
function passes(
  scene: THREE.Scene,
  objects: readonly THREE.Object3D[],
  onScreen: boolean,
  offScreen: () => THREE.WebGLRenderTarget,
): [Into, readonly THREE.Object3D[]][] {
  if (!onScreen) return [[offScreen(), objects]];
  let refracts = false;
  scene.traverse((object) => {
    if (!refracts) refracts = materialsOf(object).some((m) => (m as THREE.MeshPhysicalMaterial).transmission > 0);
  });
  const list: [Into, readonly THREE.Object3D[]][] = [[null, objects]];
  if (refracts) list.push([offScreen(), objects.filter((o) => materialsOf(o).some(isOpaque))]);
  return list;
}

/**
 * Compiles `objects` as the next frame would draw them, under the scene's
 * lights as they are set now, and returns the programs that holds; none is
 * waited for. `onScreen` is whether the scene is drawn to the screen, as on
 * the tier without a composer.
 */
export function compileNow(
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  objects: readonly THREE.Object3D[],
  onScreen: boolean,
): Program[] {
  let target: THREE.WebGLRenderTarget | null = null;
  const offScreen = () => (target ??= new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }));
  const previous = gl.getRenderTarget();
  const programs = new Set<Program>();
  try {
    for (const [into, drawn] of passes(scene, objects, onScreen, offScreen)) {
      if (drawn.length === 0) continue;
      gl.setRenderTarget(into);
      for (const material of gl.compile(only(drawn), camera, scene)) {
        const prepared = gl.properties.get(material) as Prepared;
        prepared.programs?.forEach((program) => programs.add(program));
      }
    }
  } finally {
    gl.setRenderTarget(previous);
    (target as THREE.WebGLRenderTarget | null)?.dispose();
  }
  return [...programs];
}

/** Programs compiled ahead, on their way to the driver's finishing them. */
export interface Compiling {
  /** Settles true once every program is ready to draw with, or the limit has passed; false if cancelled first. */
  readonly ready: Promise<boolean>;
  /** Stops asking. A scene that is going away must, as its materials and their programs go with it. */
  cancel(): void;
}

/** How often to ask whether the driver has finished. */
const POLL_MS = 10;
/** How long the first use of finished programs may take on one turn. */
const FIRST_USE_MS = 4;

/**
 * Waits for programs to be ready, without blocking: true once they all are,
 * or once `limitMs` has passed whatever they are doing.
 *
 * A program that is ready is used once here as well — three reads back its
 * uniforms and checks it compiled cleanly the first time it is used, each
 * a query that waits on the GPU — so the frame that first draws with it
 * finds that done too.
 */
export function whenReady(programs: readonly Program[], limitMs: number): Compiling {
  let timer = 0;
  let settle: (finished: boolean) => void = () => {};
  const ready = new Promise<boolean>((resolve) => {
    settle = (finished) => {
      window.clearTimeout(timer);
      settle = () => {};
      resolve(finished);
    };
  });
  const pending = new Set(programs);
  const unused = new Set(programs);
  const until = performance.now() + limitMs;
  const check = () => {
    const start = performance.now();
    for (const program of pending) {
      /* Deleted while waiting: its material went with the scene. */
      if (program.program === undefined || program.isReady()) pending.delete(program);
    }
    for (const program of unused) {
      if (pending.has(program)) continue;
      if (performance.now() - start > FIRST_USE_MS) break;
      if (program.program !== undefined) program.getUniforms();
      unused.delete(program);
    }
    if (unused.size === 0 || performance.now() > until) settle(true);
    else timer = window.setTimeout(check, POLL_MS);
  };
  check();
  return {
    ready,
    cancel: () => settle(false),
  };
}
