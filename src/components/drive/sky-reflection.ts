'use client';

import { useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { compileAlone, whenReady, type Compiling } from './compile-ahead';
import { daylightAt, elevationAt, paletteAt, START_AT, type DayNight } from './useDayNight';

/**
 * The world, as something for paint, glass and metal to reflect.
 *
 * The world has no environment map — nothing else in it is glossy enough to
 * need one — and without one a clear coat has nothing to show but the sun's
 * highlight, which is half of why the old bodies read as matt plastic. This is
 * a small painting of what stands round the car, wrapped round it: the sky in
 * the world's own colours with a soft sun where the sun is, a dark band of
 * trees and a few buildings on a crisp horizon, and sunlit ground below. It is
 * only ever bound to the car's own materials, so the rest of the world looks
 * exactly as it did.
 *
 * It used to be a plain gradient over near-black ground. Chrome mostly faces
 * the ground, so chrome read as black — the van's and the pickup's grille bars
 * came out (4,12,21) — and at night the same daytime sky was only dimmed,
 * which left a grey-lavender sheen on a dark orange bonnet. The painting now
 * follows the clock instead, and is painted again as the day moves on.
 *
 * After dark it is a moonlit night. The world's own night light is a dim blue
 * from above, and away from the street lamps nothing else, which leaves a car
 * next to nothing to show: painted from the night palette, all but black, the
 * white pickup came out black on the black road, (2,8,14) from the side. So
 * after dark the sky the car reflects is lighter than the one overhead, a
 * grey brightest along the horizon, over ground with moonlight's cool cast,
 * enough for each body's shape and colour to read; and as it stands for no
 * lamp, nothing in it is warm.
 */

/* 256 across prefilters to cube faces of 64 texels, a little under 1.4
   degrees each. The map is 336x256 half floats, 0.7MB (half that where it is
   8-bit, see filterAhead), and the filter keeps a scratch target of the same
   size for repainting. */
const WIDTH = 256;
const HEIGHT = 128;
const HORIZON = HEIGHT / 2;

/** Steps of the day the painting moves in: about two degrees of sun each. */
const STEPS_PER_DAY = 192;
/** Not painted again sooner than this, however fast the clock is dragged. */
const REPAINT_MS = 120;
/**
 * However long the driver takes over the filter's shaders, the first painting
 * is filtered by then, under the loading screen: the world is shown at the
 * latest two seconds later (HoldUntilCompiled).
 */
const FILTER_LIMIT_MS = 6000;

/**
 * Where the car's reflection is on a renderer: its filter's shaders still
 * compiling, so nothing painted yet; painted and ready; or unavailable, on a
 * GPU that cannot draw into the filter's targets at all.
 */
export type Reflection = 'compiling' | 'ready' | 'unavailable';

interface Sky {
  /**
   * The prefiltered map: the same texture for as long as this sky lasts,
   * bound before anything is painted into it. Null where it is unavailable.
   */
  readonly texture: THREE.Texture | null;
  readonly state: Reflection;
  /** Paints and prefilters again if the clock has moved on a step; first, once the filter's shaders are ready. */
  update(clock: DayNight | null | undefined): void;
  /**
   * How much brighter the sky is at the clock's time than as last painted, as
   * seen by a surface that takes its light in the proportions `weights` gives
   * (see weightsOf). The painting moves in steps; scaled by this, its light
   * does not.
   */
  glide(clock: DayNight | null | undefined, weights: Rgb): number;
}

/** Red, green and blue, in linear light. */
type Rgb = readonly [number, number, number];

const skies = new WeakMap<THREE.WebGLRenderer, Sky>();

/** Which step of the day a clock is at; without one, the morning the page opens on. */
const stepOf = (clock: DayNight | null | undefined) => Math.round((clock ? clock.t : START_AT) * STEPS_PER_DAY);

/** One sky per renderer, kept until its context is lost and given back. */
function skyFor(gl: THREE.WebGLRenderer, clock: DayNight | null | undefined): Sky {
  const cached = skies.get(gl);
  if (cached) return cached;

  const sky = createSky(gl, stepOf(clock));
  skies.set(gl, sky);
  /*
    A context that is lost and then restored keeps its renderer, but not what
    was drawn into render targets: three rebuilds its own state and uploads
    textures again, while a prefiltered map is never uploaded, only drawn, so
    it would come back empty and the car would lose its reflections. The sky
    is dropped instead, and the next frame paints a new one and binds it.
    Dropped, not disposed: what it held on the GPU went with the old context,
    and freeing it now would only send deletes the new context does not know.
  */
  const canvas = gl.domElement;
  const restored = () => {
    canvas.removeEventListener('webglcontextrestored', restored);
    if (skies.get(gl) === sky) skies.delete(gl);
  };
  canvas.addEventListener('webglcontextrestored', restored);
  return sky;
}

/** No reflection: a GPU that cannot draw into the filter's targets. */
const UNAVAILABLE: Sky = { texture: null, state: 'unavailable', update() {}, glide: () => 1 };

function createSky(gl: THREE.WebGLRenderer, step: number): Sky {
  const pmrem = new THREE.PMREMGenerator(gl);
  /* Without float targets only the filter set up ahead, in 8-bit, can draw. */
  const eightBit = !canPrefilter(gl);
  const ahead = filterAhead(gl, pmrem, eightBit);
  if (!ahead && eightBit) {
    pmrem.dispose();
    return UNAVAILABLE;
  }

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  const source = new THREE.CanvasTexture(canvas);
  source.mapping = THREE.EquirectangularReflectionMapping;
  source.colorSpace = THREE.SRGBColorSpace;
  const skyline = theSkyline();

  const paintAndFilter = (step: number, into?: THREE.WebGLRenderTarget) => {
    if (ctx) paint(ctx, paintState(step), skyline);
    source.needsUpdate = true;
    /* Later paintings are filtered into the first one's target, so the
       materials keep the texture they were given. */
    const filtered = into ? pmrem.fromEquirectangular(source, into) : pmrem.fromEquirectangular(source);
    /* The painting is only needed while it is filtered. Freed, it keeps its
       pixels and goes up again with the next one. */
    source.dispose();
    return filtered;
  };

  let painted = step;
  let paintedAt = performance.now();
  let paintedLight = lightOf(painted);
  let glided = { at: painted, light: paintedLight };
  /* Where the filter could not be set up ahead, the first painting is
     filtered at once, as it always was, its shaders compiled as it draws. */
  const target = ahead ? ahead.target : paintAndFilter(painted);
  let filled = !ahead;
  let compiled = !ahead;
  void ahead?.compiling.ready.then(() => {
    compiled = true;
  });

  return {
    texture: target.texture,
    get state() {
      return filled ? 'ready' : 'compiling';
    },
    update(clock) {
      const next = stepOf(clock);
      if (filled && next === painted) return;
      if (!compiled) return;
      const now = performance.now();
      if (filled && now - paintedAt < REPAINT_MS) return;
      paintAndFilter(next, target);
      filled = true;
      painted = next;
      paintedAt = now;
      paintedLight = lightOf(painted);
    },
    glide(clock, weights) {
      /* Asked for every reflecting material each frame, at the same time. */
      const now = clock ? clock.t * STEPS_PER_DAY : painted;
      if (now !== glided.at) glided = { at: now, light: lightOf(now) };
      return dot(glided.light, weights) / Math.max(dot(paintedLight, weights), 1e-6);
    },
  };
}

/**
 * three's PMREMGenerator, the filter, as far as filterAhead reaches into it.
 * None of this is in three's types: it is three 0.185's own workings, relied
 * on as compile-ahead.ts relies on its renderer's, and checked before use, so
 * that a three that works differently gets the plain filter (or on a GPU
 * without float targets, no reflection) rather than an error. Look again at
 * PMREMGenerator.js on every upgrade of three.
 */
interface FilterWorkings {
  /** Sizes the filter for cube faces this many texels across, as fromEquirectangular does for a painting four times as wide. */
  _setSize?: (cubeSize: number) => void;
  /** Makes a target for a map, and with the first, the filter's scratch target, its planes and its shaders; none is drawn into yet. */
  _allocateTargets?: () => unknown;
  _pingPongRenderTarget?: unknown;
  /** The planes it draws on, one for each size of face, the largest first. */
  _lodMeshes?: unknown[];
  /** The shader that blurs each size of face from the one before. */
  _ggxMaterial?: unknown;
  /** The shader that lays a painting out on the cube's faces: made by compileEquirectangularShader, or by the first painting. */
  _equirectMaterial?: unknown;
  /** How compileEquirectangularShader compiles it: on an empty shape. */
  _compileMaterial?: (material: unknown) => void;
}

/**
 * The filter's targets and its shaders, made before the first painting rather
 * than by it: the target the map is filtered into, and its shaders compiling.
 * Null if three's filter does not work as this expects.
 *
 * three makes them as it first filters a map, and the shader that blurs it,
 * which samples the map 256 times a texel, then compiled in that frame,
 * waiting on the GPU driver. On Windows, where the driver turns it into
 * Direct3D's own, that held the page for about a second of every Start, and
 * held the world's own shaders back behind it. Made ahead, the shader is
 * handed to the driver and compiles while the world's shaders do, and the
 * first painting waits for it (see compile-ahead.ts); the map is bound to the
 * materials meanwhile, so they compile for it, and the world is held back
 * until it is painted (HoldUntilCompiled). The filter's other shader, which
 * lays the painting out on the cube's faces, is made and compiled ahead with
 * it (layoutOf). Small as it is, compiled at the first painting it waited for
 * every shader the driver had been handed before it, the world's among them:
 * mostly for a few milliseconds, but in two Starts on a busy machine for 9
 * and 54 seconds.
 *
 * Where the GPU cannot draw into half floats (`eightBit`), both targets are
 * made 8-bit sRGB instead, which every WebGL 2 GPU can draw into. The painting
 * is 8-bit sRGB itself, the filter only blurs it, and sRGB spends its
 * precision on the dark colours, where the eye sees steps, so the map looks
 * as the half-float one does. three chooses a target's format from its
 * texture's type and colour space when the target is first bound, and the
 * GPU does the conversion both ways, so the change is made before that and
 * nothing else changes. Should the GPU still not draw into them, the filter
 * is not used at all.
 */
function filterAhead(
  gl: THREE.WebGLRenderer,
  pmrem: THREE.PMREMGenerator,
  eightBit: boolean,
): { target: THREE.WebGLRenderTarget; compiling: Compiling } | null {
  const workings = pmrem as unknown as FilterWorkings;
  if (typeof workings._setSize !== 'function' || typeof workings._allocateTargets !== 'function') return null;
  workings._setSize(WIDTH / 4);
  const target = workings._allocateTargets();
  const scratch = workings._pingPongRenderTarget;
  const blur = workings._ggxMaterial;
  const [face, plane] = workings._lodMeshes ?? [];
  if (
    !(target instanceof THREE.WebGLRenderTarget) ||
    !(scratch instanceof THREE.WebGLRenderTarget) ||
    !(blur instanceof THREE.ShaderMaterial) ||
    !(plane instanceof THREE.Mesh)
  ) {
    return null;
  }
  if (eightBit) {
    for (const each of [target, scratch]) {
      each.texture.type = THREE.UnsignedByteType;
      each.texture.colorSpace = THREE.SRGBColorSpace;
    }
    if (!drawable(gl, target) || !drawable(gl, scratch)) {
      target.dispose();
      return null;
    }
  }
  const layout = layoutOf(pmrem);
  try {
    /* Each on the planes the filter draws it on, into its target, as it draws. */
    const flat = new THREE.OrthographicCamera();
    const programs = compileAlone(gl, new THREE.Mesh(plane.geometry, blur), flat, target);
    if (layout && face instanceof THREE.Mesh) {
      programs.push(...compileAlone(gl, new THREE.Mesh(face.geometry, layout), flat, target));
    }
    return { target, compiling: whenReady(programs, FILTER_LIMIT_MS) };
  } catch {
    /* The filter compiles them as it draws, then, as it always did. */
    return { target, compiling: { ready: Promise.resolve(true), cancel: () => {} } };
  }
}

/**
 * The filter's shader that lays the painting out on the cube's faces, made as
 * three's compileEquirectangularShader makes it, but not compiled there. That
 * compiles it on an empty shape, for whatever the renderer draws into at the
 * time, and three keys a shader by both: by whether its shape has positions,
 * which the filter's planes have, and by whether it draws to the screen,
 * which the filter never does. So the shader it compiled was one the filter
 * never draws with. Null if three's filter does not work as this expects; the
 * first painting then makes and compiles it, as it always did.
 */
function layoutOf(pmrem: THREE.PMREMGenerator): THREE.ShaderMaterial | null {
  const workings = pmrem as unknown as FilterWorkings;
  if (typeof workings._compileMaterial !== 'function') return null;
  const own = Object.getOwnPropertyDescriptor(workings, '_compileMaterial');
  workings._compileMaterial = () => {};
  try {
    pmrem.compileEquirectangularShader();
  } catch {
    return null;
  } finally {
    if (own) Object.defineProperty(workings, '_compileMaterial', own);
    else delete workings._compileMaterial;
  }
  return workings._equirectMaterial instanceof THREE.ShaderMaterial ? workings._equirectMaterial : null;
}

/** Whether the GPU can draw into a target: three gives it its storage as it is first bound. */
function drawable(gl: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget): boolean {
  const previous = gl.getRenderTarget();
  const context = gl.getContext();
  try {
    gl.setRenderTarget(target);
    return context.checkFramebufferStatus(context.FRAMEBUFFER) === context.FRAMEBUFFER_COMPLETE;
  } finally {
    gl.setRenderTarget(previous);
  }
}

const dot = (a: Rgb, b: Rgb) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** What the painting depends on, for one step of the day. */
interface Paint {
  readonly zenith: THREE.Color;
  readonly horizon: THREE.Color;
  readonly sun: THREE.Color;
  /** Unit vector towards the sun, in world space. */
  readonly sunDir: THREE.Vector3;
  readonly elevation: number;
  readonly daylight: number;
}

/** What the painting depends on at a step of the day, which may fall between two. */
function paintState(step: number): Paint {
  const t = (((step / STEPS_PER_DAY) % 1) + 1) % 1;
  const colours = { sky: new THREE.Color(), fog: new THREE.Color(), sun: new THREE.Color(), ambient: new THREE.Color() };
  paletteAt(t, colours);
  /* The path the sun takes in Sky.tsx. */
  const angle = t * Math.PI * 2;
  const elevation = elevationAt(t);
  return {
    zenith: colours.sky,
    horizon: colours.fog,
    sun: colours.sun,
    sunDir: new THREE.Vector3(Math.sin(angle) * 90, elevation * 80, Math.cos(angle) * 40).normalize(),
    elevation,
    daylight: daylightAt(elevation),
  };
}

/* ── The painting ──────────────────────────────────────────────────────────
   An equirectangular image, the layout three reads: x runs once round the
   horizon, y from straight up at the top to straight down at the bottom, a
   little over 1.4 degrees a pixel. Colours are mixed in linear light and
   written out as sRGB.                                                      */

/** Ground, as reflected: sunlit and neutral. A green one tinted the chrome olive. */
const GROUND_DAY = new THREE.Color('#6b6862');
const DEEP_DAY = new THREE.Color('#2f2d2a');
/* By moonlight, and cool: see MOON_HORIZON. */
const GROUND_NIGHT = new THREE.Color('#2a323e');
const DEEP_NIGHT = new THREE.Color('#0c0e12');
const TREES_DAY = new THREE.Color('#1b231f');
const TREES_NIGHT = new THREE.Color('#020304');
const BLOCKS_DAY = new THREE.Color('#1a1f27');
const BLOCKS_NIGHT = new THREE.Color('#030405');

/**
 * The sky by moonlight, at the horizon and overhead: what lights a car after
 * dark away from the street lamps. A body's flanks face the horizon, so the
 * horizon is the brighter of the two, and that is where a side shows its
 * shape.
 *
 * Grey, while the night ground under it is cool. A bonnet, a roof and the
 * roadster's deck mirror the sky, and a blue one, as the old reflection's
 * was, puts a lavender sheen on orange paint. But a white car needs some
 * blue to read pale at night: under grey light the tone curve, which takes
 * the most from dark colours nearest grey, left the white pickup no lighter
 * than the orange car. A car's flanks see as much ground as sky, and its
 * bonnet and roof none, so the cool cast goes there.
 */
const MOON_HORIZON = new THREE.Color('#5a5e64');
const MOON_ZENITH = new THREE.Color('#2e2e30');

/**
 * The glow low over the horizon while the sun is just down, for the trees to
 * stand against.
 *
 * It used to stay all night as the street lamps' glow, with a warm dot for
 * each lamp, and after dark those were the brightest things the bodies
 * reflected: an amber bar along the van's roof edge, an orange smear on the
 * pickup's wing, an orange spoke on a black wheel, a brown wash in the hatch's
 * rear side window. The world's lamps stand on the ring road, forty metres and
 * more from the plaza, and blurred across the rougher finishes even dim dots
 * came out as stains rather than glints. So there are no dots, and the glow
 * belongs to dusk and dawn, fading as the moonlit sky takes over.
 */
const GLOW = new THREE.Color('#3a2c1e');
const BLACK = new THREE.Color('#000000');

/** Linear luminance, as the tone curve and the eye weigh the channels. */
const luminance = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

interface Skyline {
  /** Height of the tree band above the horizon, in pixels, per column. */
  readonly trees: Float32Array;
  /** Buildings: left edge, width and height, in pixels. */
  readonly blocks: readonly (readonly [number, number, number])[];
}

let skyline: Skyline | null = null;
/** The skyline, made once: it is the same every time. */
const theSkyline = () => (skyline ??= makeSkyline());

/** The same skyline every time, from a fixed seed. */
function makeSkyline(): Skyline {
  let seed = 20261217;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  /* Pointed and uneven, like conifers: two to six degrees high, never level. */
  const trees = new Float32Array(WIDTH);
  for (let x = 0; x < WIDTH; x += 1) {
    const crown = 1.4 + 1.4 * Math.abs(Math.sin(x * 0.9 + random() * 0.6)) + random() * 1.2;
    trees[x] = crown + 0.6 * Math.sin(x * 0.07) + 0.5 * Math.sin(x * 0.23 + 1.3);
  }
  const blocks: [number, number, number][] = [];
  for (let i = 0; i < 6; i += 1) {
    blocks.push([Math.floor(random() * WIDTH), 4 + Math.floor(random() * 8), 4 + Math.floor(random() * 3)]);
  }
  return { trees, blocks };
}

const mixed = new THREE.Color();
const srgb = { r: 0, g: 0, b: 0 };
/** A CSS colour for linear `a` mixed towards `b` by `k`, with an alpha. */
function css(a: THREE.Color, b: THREE.Color, k: number, alpha = 1): string {
  mixed.copy(a).lerp(b, k).getRGB(srgb, THREE.SRGBColorSpace);
  const c = (v: number) => Math.round(THREE.MathUtils.clamp(v, 0, 1) * 255);
  return `rgba(${c(srgb.r)},${c(srgb.g)},${c(srgb.b)},${alpha})`;
}

const row = new THREE.Color();
const moon = new THREE.Color();

function paint(ctx: CanvasRenderingContext2D, state: Paint, skyline: Skyline) {
  const { daylight } = state;
  const dark = 1 - daylight;

  /* Sky: the dome's own gradient, a tight band at the horizon rising to the
     zenith colour, row by row as Sky.tsx's shader has it.

     After dark, moonlight makes up whatever the palette's sky lacks of its
     own brightness, in its own colour: in full night nearly all of it, at
     dusk, while the palette's sky is still bright, nothing, so sunset keeps
     its own colours. */
  for (let y = 0; y < HORIZON; y += 1) {
    const h = Math.sin(((HORIZON - y - 0.5) / HORIZON) * (Math.PI / 2));
    const k = Math.pow(THREE.MathUtils.clamp(h * 1.5 + 0.06, 0, 1), 0.55);
    row.copy(state.horizon).lerp(state.zenith, k);
    moon.copy(MOON_HORIZON).lerp(MOON_ZENITH, k);
    const short = dark - luminance(row) / luminance(moon);
    if (short > 0) row.add(moon.multiplyScalar(short));
    ctx.fillStyle = css(row, row, 0);
    ctx.fillRect(0, y, WIDTH, 1);
  }

  /* The sun, soft: something for a clear coat to catch where the real sun
     is, gone once it has set. Drawn either side as well, for the seam. */
  const sunUp = THREE.MathUtils.smoothstep(state.elevation, -0.05, 0.25);
  if (sunUp > 0) {
    const sx = (Math.atan2(state.sunDir.z, state.sunDir.x) / (Math.PI * 2) + 0.5) * WIDTH;
    const sy = (0.5 - Math.asin(state.sunDir.y) / Math.PI) * HEIGHT;
    const sun = state.sun.clone().multiplyScalar(0.75 * sunUp);
    ctx.globalCompositeOperation = 'lighter';
    for (const x of [sx - WIDTH, sx, sx + WIDTH]) {
      const glow = ctx.createRadialGradient(x, sy, 0, x, sy, 16);
      glow.addColorStop(0, css(sun, sun, 0, 1));
      glow.addColorStop(1, css(sun, sun, 0, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(x - 16, sy - 16, 32, 32);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  /* Dusk's glow, faded out over the sun's last few degrees below the
     horizon, by when the night is as dark as it gets. */
  const glowing = dark * THREE.MathUtils.smoothstep(state.elevation, -0.18, -0.1);
  if (glowing > 0.01) {
    const glow = ctx.createLinearGradient(0, HORIZON - 16, 0, HORIZON);
    glow.addColorStop(0, css(BLACK, GLOW, glowing, 0));
    glow.addColorStop(1, css(BLACK, GLOW, glowing, 1));
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = glow;
    ctx.fillRect(0, HORIZON - 16, WIDTH, 16);
    ctx.globalCompositeOperation = 'source-over';
  }

  /* Ground: lightest at the horizon, darker towards straight down. */
  const ground = ctx.createLinearGradient(0, HORIZON, 0, HEIGHT);
  ground.addColorStop(0, css(GROUND_NIGHT, GROUND_DAY, daylight));
  ground.addColorStop(1, css(DEEP_NIGHT, DEEP_DAY, daylight));
  ctx.fillStyle = ground;
  ctx.fillRect(0, HORIZON, WIDTH, HEIGHT - HORIZON);

  /* Buildings, then trees in front of them, standing on the horizon. */
  ctx.fillStyle = css(BLOCKS_NIGHT, BLOCKS_DAY, daylight);
  for (const [x, w, h] of skyline.blocks) {
    ctx.fillRect(x, HORIZON - h, w, h);
    if (x + w > WIDTH) ctx.fillRect(x - WIDTH, HORIZON - h, w, h);
  }
  ctx.fillStyle = css(TREES_NIGHT, TREES_DAY, daylight);
  ctx.beginPath();
  ctx.moveTo(0, HORIZON);
  for (let x = 0; x < WIDTH; x += 1) ctx.lineTo(x + 0.5, HORIZON - skyline.trees[x]);
  ctx.lineTo(WIDTH, HORIZON - skyline.trees[0]);
  ctx.lineTo(WIDTH, HORIZON);
  ctx.closePath();
  ctx.fill();
}

/* ── The painting's light ──────────────────────────────────────────────────
   What the glide divides by: how much light the painting holds at a time of
   day, in linear red, green and blue, each row of it weighted by the share of
   the sphere it covers.

   It used to be worked out from the palette, and left out what is drawn over
   the sky: the sun, the trees, and dusk's glow, which the canvas adds to the
   sky in sRGB rather than in linear light, so that it adds several times the
   light its own colour holds. Through dusk, as the glow grew, the painting
   held more light than that said, the reflection glided too dim between
   paintings, and each painting brightened the car again, most plainly the
   orange car, which shows the most of the glow's red. Now each step of the
   day is painted as the reflection paints it, and read back.              */

/** sRGB bytes, as linear light. */
const LINEAR = Float32Array.from({ length: 256 }, (_, v) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
});

/** Each row's share of the sphere: rows near the top and bottom cover less of it. */
const ROW_WEIGHTS = Float32Array.from({ length: HEIGHT }, (_, y) => Math.sin(((y + 0.5) / HEIGHT) * Math.PI));

/** The light of each whole step of the day, as it is read back. The same every day, so kept. */
const stepLight = new Map<number, Rgb>();
let reading: CanvasRenderingContext2D | null | undefined;

/** The light of the painting at a whole step of the day. */
function lightAtStep(step: number): Rgb {
  const key = ((step % STEPS_PER_DAY) + STEPS_PER_DAY) % STEPS_PER_DAY;
  const known = stepLight.get(key);
  if (known) return known;
  if (reading === undefined) {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    reading = canvas.getContext('2d', { willReadFrequently: true });
  }
  /* Without a canvas to read, the same light at every step: no glide. */
  if (!reading) return [1, 1, 1];
  paint(reading, paintState(key), theSkyline());
  const data = reading.getImageData(0, 0, WIDTH, HEIGHT).data;
  let r = 0;
  let g = 0;
  let b = 0;
  let weights = 0;
  for (let y = 0; y < HEIGHT; y += 1) {
    const weight = ROW_WEIGHTS[y];
    let rr = 0;
    let gg = 0;
    let bb = 0;
    for (let i = y * WIDTH * 4, end = i + WIDTH * 4; i < end; i += 4) {
      rr += LINEAR[data[i]];
      gg += LINEAR[data[i + 1]];
      bb += LINEAR[data[i + 2]];
    }
    r += rr * weight;
    g += gg * weight;
    b += bb * weight;
    weights += WIDTH * weight;
  }
  const light: Rgb = [r / weights, g / weights, b / weights];
  stepLight.set(key, light);
  return light;
}

/** The light of the painting at a step of the day which may fall between two: the painting changes smoothly between them. */
function lightOf(step: number): Rgb {
  const whole = Math.floor(step);
  const a = lightAtStep(whole);
  const k = step - whole;
  if (k === 0) return a;
  const b = lightAtStep(whole + 1);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

/** How the eye weighs the channels in linear light. */
const LUMA: Rgb = [0.2126, 0.7152, 0.0722];

/**
 * What every surface's finish reflects of the sky's own colour, whatever its
 * own: a lacquer's or a pane's, the share of light a clear finish sends back
 * head on. Beside a bright colour it is little; a dark surface shows almost
 * nothing else.
 */
const SHEEN = 0.04;

/**
 * How a surface takes the sky's light, channel by channel: through its own
 * colour, and its finish's sheen, as the eye weighs the channels. An orange
 * car shows the sky mostly through its red, which fades at dusk more slowly
 * than the green the eye weighs most, so the sky's plain brightness was the
 * wrong measure for it.
 */
function weightsOf(material: THREE.MeshStandardMaterial): Rgb {
  const { r, g, b } = material.color;
  return [LUMA[0] * (r + SHEEN), LUMA[1] * (g + SHEEN), LUMA[2] * (b + SHEEN)];
}

/**
 * Whether this GPU can draw into half floats, which three's filter draws the
 * reflection into, with one of these two extensions. Without them every
 * filter used to fail, with a GL error each time, and the map stayed black;
 * there it is filtered into 8-bit targets instead (see filterAhead).
 */
function canPrefilter(gl: THREE.WebGLRenderer): boolean {
  return gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float');
}

/**
 * Where the car's reflection is on this renderer (see Reflection). Null until a
 * material has asked for it, which it does in the first frame.
 */
export function reflectionOf(gl: THREE.WebGLRenderer): Reflection | null {
  return skies.get(gl)?.state ?? null;
}

/**
 * Light for a car with no reflection, after dark, as a share of each surface's
 * own colour: about what the moonlit painting gave, cool as it is. That was the
 * bodies' only light at night away from the lamps; without it a car was a
 * near-black shape on a black road.
 */
const NIGHT_FILL = new THREE.Color().setRGB(0.02, 0.025, 0.035);

const black = new THREE.Color(0, 0, 0);

/**
 * Binds the reflection to some materials and keeps it in step with the day.
 *
 * Bound on the first frame, inside the render loop, rather than while React is
 * rendering. `entries` pairs each material with how strongly it reflects. The
 * painting itself follows the day into night, so the strength does not have
 * to; but it is painted afresh only every step of the day, and through dusk
 * and dawn a whole step made the paint jump brighter or darker every second
 * and a quarter, while the sky and the road changed smoothly. So between
 * paintings the strength follows the painting's light instead, as each
 * surface takes it.
 *
 * Where the reflection is unavailable, none is bound, and after dark the
 * surfaces that have no light of their own are given a little in its place.
 */
export function useSkyReflection(
  entries: readonly (readonly [THREE.MeshStandardMaterial, number])[],
  clock?: React.RefObject<DayNight>,
) {
  const gl = useThree((state) => state.gl);
  const bound = useRef<{ entries: typeof entries; texture: THREE.Texture; weights: Rgb[] } | null>(null);
  const unlit = useRef<{ entries: typeof entries; filled: readonly (readonly [THREE.MeshStandardMaterial, number])[] } | null>(
    null,
  );

  /* Mutating materials in the frame loop is the point of a frame loop. */
  /* eslint-disable react-hooks/immutability */
  useFrame(() => {
    if (gl.getContext().isContextLost()) return;

    const sky = skyFor(gl, clock?.current);
    if (sky.texture === null) {
      if (unlit.current?.entries !== entries) {
        unlit.current = { entries, filled: entries.filter(([material]) => material.emissive.equals(black)) };
      }
      const dark = clock?.current ? 1 - clock.current.daylight : 0;
      for (const [material, strength] of unlit.current.filled) {
        material.emissive.copy(material.color).multiply(NIGHT_FILL).multiplyScalar(strength * dark);
      }
      return;
    }

    sky.update(clock?.current);
    if (bound.current?.entries !== entries || bound.current.texture !== sky.texture) {
      for (const [material] of entries) {
        material.envMap = sky.texture;
        material.needsUpdate = true;
      }
      bound.current = { entries, texture: sky.texture, weights: entries.map(([material]) => weightsOf(material)) };
    }
    const { weights } = bound.current;
    entries.forEach(([material, strength], i) => {
      material.envMapIntensity = strength * sky.glide(clock?.current, weights[i]);
    });
  });
  /* eslint-enable react-hooks/immutability */
}
