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
 * One of `objects` for each way three would compile them: the same materials,
 * on the same kind of object, with the same kind of geometry.
 *
 * A material's shader depends on the object it is drawn on only through these
 * (three 0.185's WebGLPrograms.getParameters): whether it is instanced, batched
 * or skinned, has colours per instance or morphs, and which attributes and
 * morphs its geometry has. Another mesh with the same materials and the same
 * of these finds its shaders compiled already, so it need not be compiled
 * again. The key errs on the side of telling meshes apart: it has all of the
 * geometry's attributes, not only those three reads.
 */
export function oneOfEachKind(objects: readonly THREE.Object3D[]): THREE.Object3D[] {
  const seen = new Set<string>();
  return objects.filter((object) => {
    const kind = kindOf(object);
    if (seen.has(kind)) return false;
    seen.add(kind);
    return true;
  });
}

function kindOf(object: THREE.Object3D): string {
  const instanced = object as Partial<THREE.InstancedMesh>;
  const geometry = (object as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
  const attributes = geometry ? Object.entries(geometry.attributes) : [];
  const morphs = geometry ? Object.entries(geometry.morphAttributes) : [];
  return [
    materialsOf(object)
      .map((material) => material.uuid)
      .join(),
    object.type,
    instanced.instanceColor ? 'colours' : '',
    instanced.morphTexture ? 'morphs' : '',
    attributes.map(([name, attribute]) => `${name}${attribute.itemSize}`).join(),
    morphs.map(([name, list]) => `${name}${list.length}`).join(),
  ].join('|');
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

/** Whether anything in the scene refracts what is behind it. */
function refracts(scene: THREE.Scene): boolean {
  let found = false;
  scene.traverse((object) => {
    if (!found) found = materialsOf(object).some((m) => (m as THREE.MeshPhysicalMaterial).transmission > 0);
  });
  return found;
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
  objects: readonly THREE.Object3D[],
  onScreen: boolean,
  refracting: boolean,
  offScreen: () => THREE.WebGLRenderTarget,
): [Into, readonly THREE.Object3D[]][] {
  if (!onScreen) return [[offScreen(), objects]];
  const list: [Into, readonly THREE.Object3D[]][] = [[null, objects]];
  if (refracting) list.push([offScreen(), objects.filter((o) => materialsOf(o).some(isOpaque))]);
  return list;
}

/**
 * The scene, as something to compile against without disturbing the frames.
 *
 * three keeps the lights' state for each scene it draws, and compiling against
 * a scene sets that state up for its lights as they are at that moment. The
 * evening's shaders are compiled with the lights switched, between frames, to
 * the evening's; compiled against the scene itself, the next frame found its
 * lights changed back, and every lit material it drew went back through
 * three's choice of shader, in the frame after each of those compiles. Worse,
 * three draws the sun's shadow before it sets a frame's lights up, so that
 * frame's shadow was drawn as if under the evening's lights, and compiled
 * shaders of its own for them, some of which could never be used.
 *
 * This is a scene of its own to three, so it has its own state for the lights.
 * Everything else it takes from the scene, as it is made from it: the fog and
 * the environment, and the lights, as they are set at the time. Only the
 * lights are looked for in it, so it holds a list of them rather than going
 * through the whole scene on every call; the scene's lights do not come and
 * go in the few seconds a compiler is used for.
 */
function asideFrom(scene: THREE.Scene): THREE.Scene {
  const lights: THREE.Object3D[] = [];
  scene.traverse((object) => {
    if ((object as THREE.Light).isLight) lights.push(object);
  });
  const aside = Object.create(scene) as THREE.Scene;
  aside.traverseVisible = (visit) => {
    for (const light of lights) if (showing(light, scene)) visit(light);
  };
  return aside;
}

/** Whether an object is drawn: it, and everything it hangs from up to the scene, visible. */
function showing(object: THREE.Object3D, scene: THREE.Scene): boolean {
  for (let node: THREE.Object3D | null = object; node; node = node.parent) {
    if (!node.visible) return false;
    if (node === scene) return true;
  }
  return false;
}

/** Compiles call after call, sharing what the calls have in common. */
export interface Compiler {
  /**
   * Compiles `objects` as the next frame would draw them, under the scene's
   * lights as they are set now, and returns the programs that holds; none is
   * waited for.
   */
  compile(objects: readonly THREE.Object3D[]): Program[];
  /** Lets go of the target off the screen, if one was made. */
  dispose(): void;
}

/**
 * Compiles for this scene, drawn with this camera. `onScreen` is whether the
 * scene is drawn to the screen, as on the tier without a composer. `aside`
 * compiles against a stand-in for the scene (see asideFrom): for lights other
 * than those the frames are drawn with.
 */
export function compilerFor(
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  { onScreen, aside = false }: { onScreen: boolean; aside?: boolean },
): Compiler {
  let target: THREE.WebGLRenderTarget | null = null;
  const offScreen = () => (target ??= new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false }));
  /* What refracts is decided by the tier, so it is looked for once. */
  const refracting = onScreen && refracts(scene);
  const against = aside ? asideFrom(scene) : scene;
  return {
    compile(objects) {
      const previous = gl.getRenderTarget();
      const programs = new Set<Program>();
      try {
        for (const [into, drawn] of passes(objects, onScreen, refracting, offScreen)) {
          if (drawn.length === 0) continue;
          gl.setRenderTarget(into);
          for (const material of gl.compile(only(drawn), camera, against)) {
            const prepared = gl.properties.get(material) as Prepared;
            prepared.programs?.forEach((program) => programs.add(program));
          }
        }
      } finally {
        gl.setRenderTarget(previous);
      }
      return [...programs];
    },
    dispose() {
      (target as THREE.WebGLRenderTarget | null)?.dispose();
      target = null;
    },
  };
}

/**
 * Compiles `objects` once, as the next frame would draw them, under the
 * scene's lights as they are set now, and returns the programs that holds;
 * none is waited for.
 */
export function compileNow(
  gl: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  objects: readonly THREE.Object3D[],
  onScreen: boolean,
): Program[] {
  const compiler = compilerFor(gl, scene, camera, { onScreen });
  try {
    return compiler.compile(objects);
  } finally {
    compiler.dispose();
  }
}

/**
 * Compiles `object`'s materials as three's own passes draw it: on its own, as
 * if it were the scene, so with no lights, fog or environment, into a target
 * of the same kind as `into`. Returns the programs that holds; none is waited
 * for. A shader drawn into a target off the screen is a different shader from
 * the one drawn onto it (see passes), so the kind of target matters.
 */
export function compileAlone(
  gl: THREE.WebGLRenderer,
  object: THREE.Object3D,
  camera: THREE.Camera,
  into: THREE.WebGLRenderTarget,
): Program[] {
  const previous = gl.getRenderTarget();
  const programs = new Set<Program>();
  try {
    gl.setRenderTarget(into);
    for (const material of gl.compile(object, camera)) {
      const prepared = gl.properties.get(material) as Prepared;
      prepared.programs?.forEach((program) => programs.add(program));
    }
  } finally {
    gl.setRenderTarget(previous);
  }
  return [...programs];
}

/**
 * Runs `compile` with what `object` hangs from shown, and hides again what
 * was hidden; nothing is drawn in between.
 *
 * A light hidden is a light a compile leaves out, and the world is held back
 * hidden while its shaders compile (HoldUntilCompiled), with the street lamps
 * and the headlights in it. After dark, a shader compiled under it would be
 * for the lights without them, not the one the world is first drawn with.
 * Shown for the compile, the lights count as they will once it is.
 */
export function asShown<T>(object: THREE.Object3D, compile: () => T): T {
  const hidden: THREE.Object3D[] = [];
  for (let node = object.parent; node; node = node.parent) {
    if (node.visible) continue;
    hidden.push(node);
    node.visible = true;
  }
  try {
    return compile();
  } finally {
    for (const node of hidden) node.visible = false;
  }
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
