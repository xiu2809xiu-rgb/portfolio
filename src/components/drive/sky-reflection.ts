'use client';

import { useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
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
 * follows the clock instead: the sky goes dark and the ground with it, a few
 * warm street lamps come on along the horizon, and it is painted again as the
 * day moves on.
 */

/* 256 across prefilters to cube faces of 64 texels, a little under 1.4
   degrees each. The map is 336x256 half floats, 0.7MB, and the filter keeps
   a scratch target of the same size for repainting. */
const WIDTH = 256;
const HEIGHT = 128;
const HORIZON = HEIGHT / 2;

/** Steps of the day the painting moves in: about two degrees of sun each. */
const STEPS_PER_DAY = 192;
/** Not painted again sooner than this, however fast the clock is dragged. */
const REPAINT_MS = 120;

interface Sky {
  /** The prefiltered map: the same texture for as long as this sky lasts. */
  readonly texture: THREE.Texture;
  /** Paints and prefilters again if the clock has moved on a step. */
  update(clock: DayNight | null | undefined): void;
}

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

function createSky(gl: THREE.WebGLRenderer, step: number): Sky {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  const source = new THREE.CanvasTexture(canvas);
  source.mapping = THREE.EquirectangularReflectionMapping;
  source.colorSpace = THREE.SRGBColorSpace;
  const skyline = makeSkyline();
  const pmrem = new THREE.PMREMGenerator(gl);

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
  const target = paintAndFilter(painted);

  return {
    texture: target.texture,
    update(clock) {
      const next = stepOf(clock);
      if (next === painted) return;
      const now = performance.now();
      if (now - paintedAt < REPAINT_MS) return;
      paintAndFilter(next, target);
      painted = next;
      paintedAt = now;
    },
  };
}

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
const GROUND_NIGHT = new THREE.Color('#16140f');
const DEEP_NIGHT = new THREE.Color('#050505');
const TREES_DAY = new THREE.Color('#1b231f');
const TREES_NIGHT = new THREE.Color('#020304');
const BLOCKS_DAY = new THREE.Color('#1a1f27');
const BLOCKS_NIGHT = new THREE.Color('#030405');
const LAMP = new THREE.Color('#ffc47e');
/** After dark, the faint warm glow street lamps put on the low sky. */
const GLOW = new THREE.Color('#3a2c1e');
const BLACK = new THREE.Color('#000000');

interface Skyline {
  /** Height of the tree band above the horizon, in pixels, per column. */
  readonly trees: Float32Array;
  /** Buildings: left edge, width and height, in pixels. */
  readonly blocks: readonly (readonly [number, number, number])[];
  /** Street lamps along the horizon: x, and height above it, in pixels. */
  readonly lamps: readonly (readonly [number, number])[];
}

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
  const lamps: [number, number][] = [];
  for (let i = 0; i < 14; i += 1) lamps.push([Math.floor(random() * WIDTH), 1 + Math.floor(random() * 3)]);
  return { trees, blocks, lamps };
}

const mixed = new THREE.Color();
const srgb = { r: 0, g: 0, b: 0 };
/** A CSS colour for linear `a` mixed towards `b` by `k`, with an alpha. */
function css(a: THREE.Color, b: THREE.Color, k: number, alpha = 1): string {
  mixed.copy(a).lerp(b, k).getRGB(srgb, THREE.SRGBColorSpace);
  const c = (v: number) => Math.round(THREE.MathUtils.clamp(v, 0, 1) * 255);
  return `rgba(${c(srgb.r)},${c(srgb.g)},${c(srgb.b)},${alpha})`;
}

function paint(ctx: CanvasRenderingContext2D, state: Paint, skyline: Skyline) {
  const { daylight } = state;

  /* Sky: the dome's own gradient, a tight band at the horizon rising to the
     zenith colour, row by row as Sky.tsx's shader has it. */
  for (let y = 0; y < HORIZON; y += 1) {
    const h = Math.sin(((HORIZON - y - 0.5) / HORIZON) * (Math.PI / 2));
    const k = Math.pow(THREE.MathUtils.clamp(h * 1.5 + 0.06, 0, 1), 0.55);
    ctx.fillStyle = css(state.horizon, state.zenith, k);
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

  /* After dark, a faint warm glow low over the horizon from the street
     lamps, for the trees to stand against. */
  const dark = 1 - daylight;
  if (dark > 0.05) {
    const glow = ctx.createLinearGradient(0, HORIZON - 16, 0, HORIZON);
    glow.addColorStop(0, css(BLACK, GLOW, dark, 0));
    glow.addColorStop(1, css(BLACK, GLOW, dark, 1));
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

  /* And the street lamps themselves, along the horizon. */
  if (dark > 0.05) {
    ctx.fillStyle = css(TREES_NIGHT, LAMP, Math.min(1, dark * 1.2));
    for (const [x, h] of skyline.lamps) ctx.fillRect(x, HORIZON - h - 2, 3, 2);
  }
}

/**
 * Binds the reflection to some materials and keeps it in step with the day.
 *
 * Bound on the first frame, inside the render loop, rather than while React is
 * rendering. `entries` pairs each material with how strongly it reflects; the
 * painting itself goes dark at night, so the strength no longer has to.
 */
export function useSkyReflection(
  entries: readonly (readonly [THREE.MeshStandardMaterial, number])[],
  clock?: React.RefObject<DayNight>,
) {
  const gl = useThree((state) => state.gl);
  const bound = useRef<{ entries: typeof entries; texture: THREE.Texture } | null>(null);

  /* Mutating materials in the frame loop is the point of a frame loop. */
  /* eslint-disable react-hooks/immutability */
  useFrame(() => {
    if (gl.getContext().isContextLost()) return;
    const sky = skyFor(gl, clock?.current);
    sky.update(clock?.current);
    if (bound.current?.entries !== entries || bound.current.texture !== sky.texture) {
      for (const [material, strength] of entries) {
        material.envMap = sky.texture;
        material.envMapIntensity = strength;
        material.needsUpdate = true;
      }
      bound.current = { entries, texture: sky.texture };
    }
  });
  /* eslint-enable react-hooks/immutability */
}
