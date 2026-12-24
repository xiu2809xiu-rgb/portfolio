'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Vehicle } from '@/content/drive-vehicles';
import { carModels, type Point } from '@/content/drive-car-models';
import { WHEEL } from './car-dimensions';
import { BONNET_REACH } from './Cockpit';
import { COCKPIT_VIEW, VIEWS } from './views';
import { asShown, compileNow, meshesUnder, shadowsOf, whenReady, type Compiling } from './compile-ahead';
import { reflectionOf, useSkyReflection } from './sky-reflection';
import { lightsFor } from './WarmUp';
import type { DayNight } from './useDayNight';
import type { DriveInputRef } from './useDriveControls';

/**
 * The material slots every body is exported with.
 *
 * The models carry no colours of their own that matter: each mesh is tagged
 * with one of these names, and the page swaps in its own material for it here.
 * That is what lets one model take each car's paint, trim and glass from
 * drive-vehicles.ts, and what lets the lamps be driven — a lens can only glow
 * on cue if the material it wears is one this file holds a reference to.
 */
const SLOTS = [
  'paint',
  'trim',
  'glass',
  'black',
  'chrome',
  'headlamp',
  'reflector',
  'projector',
  'taillamp',
  'brake',
  'reflex',
  'reverse',
  'indicator',
  'interior',
  'seat',
  'plate',
  'rearplate',
  'screen',
] as const;
/**
 * Every material the body holds: one per slot, and the box body's cabin. The
 * modelled glass is see-through, with a cabin behind it; the box body has
 * nothing inside, so its greenhouse keeps a glass of its own that is not.
 */
const KEYS = [...SLOTS, 'boxGlass'] as const;
type Key = (typeof KEYS)[number];
type BodyMaterials = Record<Key, THREE.MeshStandardMaterial>;

const LENSES: ReadonlySet<string> = new Set([
  'headlamp',
  'reflector',
  'projector',
  'taillamp',
  'brake',
  'reflex',
  'reverse',
  'indicator',
]);

/**
 * How brightly a headlamp's reflector glows: a little by day, so it reads as
 * polished metal rather than a hole in the lens, and this much more at night,
 * when the whole unit lights up. That stays under the point where the bloom
 * picks it up, so the running light and the projectors still burn hottest.
 */
const REFLECTOR_GLOW = [0.2, 0.95] as const;

/** How much of the cabin behind it the glass lets through, as opacity. */
const GLASS_OPACITY = 0.5;

/**
 * How strongly each surface reflects its surroundings (sky-reflection.ts).
 * A see-through material's reflection is scaled by its opacity too, so the
 * glass asks for more to show as much as it did when it was opaque.
 */
const REFLECTIVITY: Partial<Record<Key, number>> = {
  paint: 0.9,
  glass: 0.95 / GLASS_OPACITY,
  boxGlass: 0.95,
  chrome: 1,
  trim: 0.8,
  headlamp: 0.7,
  reflector: 1.4,
  projector: 1,
  black: 0.35,
  plate: 0.25,
  rearplate: 0.25,
  screen: 1.6,
};

/**
 * A number plate's face: the car's code in black, on white at the front and
 * on yellow at the back, as Singapore's plates are.
 *
 * The plates are mapped as glTF maps everything, top of the image at the top
 * of the plate, so the canvas is not flipped on its way to the GPU. A plate
 * without texture coordinates reads the canvas's corner for all of it, so it
 * stays a plain plate in the background colour.
 */
function plateTexture(text: string, background: string): THREE.CanvasTexture {
  const W = 512;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#111111';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    let size = 96;
    ctx.font = `700 ${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    const width = ctx.measureText(text).width;
    if (width > W * 0.84) {
      size = Math.floor((size * W * 0.84) / width);
      ctx.font = `700 ${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
    }
    /* Capitals and figures stand about 0.72 of the size tall: centred on that. */
    ctx.fillText(text, W / 2, H / 2 + size * 0.36);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false;
  texture.anisotropy = 8;
  return texture;
}

function makeMaterials(vehicle: Vehicle): BodyMaterials {
  const rearPlate = plateTexture(vehicle.plate, '#f2c230');
  return {
    /* Car paint is a pigment coat under a clear lacquer, and that second
       specular lobe is most of why a car reads as a car rather than as a
       painted box. */
    paint: new THREE.MeshPhysicalMaterial({
      color: vehicle.paint,
      metalness: 0.35,
      roughness: 0.32,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      vertexColors: true,
    }),
    /* A little of its own light, so a bright trim keeps the site's neon edge. */
    trim: new THREE.MeshStandardMaterial({
      color: vehicle.trim,
      metalness: 0.55,
      roughness: 0.3,
      emissive: vehicle.trim,
      emissiveIntensity: 0.22,
      vertexColors: true,
    }),
    /* Tinted and see-through, with the cabin modelled behind it. Plain alpha
       blending rather than `transmission`, which would draw the whole scene
       again every frame to refract it. Both faces are drawn, so a look in
       through one window meets the far one as glass too. */
    glass: new THREE.MeshPhysicalMaterial({
      color: vehicle.glass,
      metalness: 0.1,
      roughness: 0.05,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: GLASS_OPACITY,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    boxGlass: new THREE.MeshPhysicalMaterial({
      color: vehicle.glass,
      metalness: 0.1,
      roughness: 0.05,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
    }),
    black: new THREE.MeshStandardMaterial({ color: '#0c0f13', metalness: 0.15, roughness: 0.62, vertexColors: true }),
    chrome: new THREE.MeshStandardMaterial({ color: '#dfe5ea', metalness: 1, roughness: 0.16, vertexColors: true }),
    headlamp: new THREE.MeshStandardMaterial({
      color: '#dfe7ee',
      metalness: 0.5,
      roughness: 0.12,
      emissive: '#eaffd0',
      emissiveIntensity: 0.04,
      toneMapped: false,
    }),
    /* The chrome bowl behind a headlamp's lens, round its projectors. Rough
       enough to catch the sky and not only the dark band of trees on the
       horizon, which made the lamps look smoked by day; lit with the lamp at
       night. */
    reflector: new THREE.MeshStandardMaterial({
      color: '#e9eef3',
      metalness: 1,
      roughness: 0.3,
      emissive: '#eaffd0',
      emissiveIntensity: REFLECTOR_GLOW[0],
      toneMapped: false,
    }),
    /* The projectors' lenses: dark glass by day, which a pale disc on the
       reflector was not, and lit with the running light at night. */
    projector: new THREE.MeshStandardMaterial({
      color: '#1a2230',
      metalness: 0.6,
      roughness: 0.05,
      emissive: '#eaffd0',
      emissiveIntensity: 0.04,
      toneMapped: false,
    }),
    taillamp: new THREE.MeshStandardMaterial({
      color: '#8a1016',
      roughness: 0.25,
      emissive: '#ff2a2a',
      emissiveIntensity: 0.55,
      toneMapped: false,
    }),
    /* A high brake lamp: dark until the brakes go on, then as bright as the
       tail lamps are under braking. */
    brake: new THREE.MeshStandardMaterial({
      color: '#8a1016',
      roughness: 0.25,
      emissive: '#ff2a2a',
      emissiveIntensity: 0,
      toneMapped: false,
    }),
    /* Red reflectors: plastic that throws back light, with none of its own. */
    reflex: new THREE.MeshStandardMaterial({ color: '#a3121a', roughness: 0.3 }),
    reverse: new THREE.MeshStandardMaterial({
      color: '#e8eef5',
      roughness: 0.25,
      emissive: '#ffffff',
      emissiveIntensity: 0.04,
      toneMapped: false,
    }),
    indicator: new THREE.MeshStandardMaterial({
      color: '#c96a10',
      roughness: 0.3,
      emissive: '#ff8a1c',
      emissiveIntensity: 0.25,
    }),
    interior: new THREE.MeshStandardMaterial({ color: '#16191d', roughness: 0.85, vertexColors: true }),
    /* The panels on the seat backs: the trim's colour, but cloth, with none of
       its glow, so the cabin stays the darkest part of the car at night. */
    seat: new THREE.MeshStandardMaterial({ color: vehicle.trim, roughness: 0.8, vertexColors: true }),
    plate: new THREE.MeshStandardMaterial({ map: plateTexture(vehicle.plate, '#eeeeea'), roughness: 0.45 }),
    /* The back plate is lit after dark, as by a plate lamp above it: its own
       lettering is the emissive map, so the characters stay dark. */
    rearplate: new THREE.MeshStandardMaterial({
      map: rearPlate,
      emissiveMap: rearPlate,
      roughness: 0.45,
      emissive: '#fff1d6',
      emissiveIntensity: 0,
    }),
    /* The open car's windscreen, the one pane you can see through: tinted, and
       glazed on both faces in the model, so it reads from behind as well. */
    screen: new THREE.MeshPhysicalMaterial({
      color: vehicle.glass,
      metalness: 0,
      roughness: 0.05,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  };
}

/** A body's lamps: the middle of each lens, in the car's own space. */
interface Lamps {
  readonly headlamps: readonly Point[];
  readonly taillamps: readonly Point[];
  readonly reverse: readonly Point[];
  /** A high-mount brake lamp, where the body has one. */
  readonly brake?: readonly Point[];
}

/** The headlight beams' cone, and the one they throw from the driver's seat. */
const BEAM = { angle: 0.5, penumbra: 0.6, decay: 1.4, distance: 34 } as const;
const COCKPIT_BEAM = { angle: 0.75, penumbra: 0.45, decay: 0.9, distance: 45 } as const;

/** The box body's lamps, as width, height and depth. */
const BOX_HEADLAMP = [0.3, 0.16, 0.08] as const;
const BOX_TAILLAMP = [0.22, 0.14, 0.07] as const;
const BOX_REVERSE = [0.12, 0.1, 0.07] as const;

/**
 * Where the box body's lamps face out: the middle of each lamp's outer face,
 * as the model's own lamp positions are the middle of each lens.
 *
 * Each lamp is centred on the end of the hull, so it stands proud of it by
 * half its depth. They used to sit at the collider's length instead, which on
 * the two bodies with longer hulls left the tail lamps 5mm inside the paint
 * and the headlamps flush with it, flickering.
 */
function boxLamps(vehicle: Vehicle): Lamps {
  const { hull } = vehicle;
  const x = hull.w * 0.58;
  const front = hull.z + hull.l + BOX_HEADLAMP[2] / 2;
  const back = hull.z - hull.l - BOX_TAILLAMP[2] / 2;
  const headY = hull.y + hull.h * 0.35;
  const tailY = hull.y + hull.h * 0.4;
  return {
    headlamps: [
      [x, headY, front],
      [-x, headY, front],
    ],
    taillamps: [
      [x, tailY, back],
      [-x, tailY, back],
    ],
    reverse: [
      [x * 0.52, tailY, back],
      [-x * 0.52, tailY, back],
    ],
  };
}

/* ── Lamp glow ─────────────────────────────────────────────────────────────
   A soft halo round each lamp, drawn as a square that always faces the
   camera. The composer's bloom cannot give these lamps one: it only picks up
   light brighter than the tone curve's white, and a red lamp pushed that far
   comes out pink. The safe tier has no bloom at all. So the lamps carry their
   own, all of them in one draw.                                             */

/** How far proud of its lens a glow sits. */
const GLOW_PROUD = 0.03;
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;

/** Linear colours of the glows: headlamp, tail and brake (the high brake lamp's too), reverse. */
const GLOW_HEAD = new THREE.Color('#eaffd0');
const GLOW_TAIL = new THREE.Color('#ff1d12');
const GLOW_REVERSE = new THREE.Color('#f2f6ff');

/**
 * The high brake lamp's halo, as fractions of its width: how much of it lies
 * flat along the bar, seen square on, and how tall it is. The lamp is a long,
 * thin bar across the top of the van's tailgate, and a round halo the bar's
 * width read as a red ball at night and left a pink disc on the rear glass by
 * day; this one lies along the bar instead.
 */
const BAR_HALO = { length: 0.6, height: 0.24 } as const;

const GLOW_VERTEX = /* glsl */ `
  attribute vec2 corner;
  attribute vec3 facing;
  attribute float kind;
  /* Per kind of lamp: linear colour times strength, and width in metres. */
  uniform vec4 uLamps[4];
  varying vec2 vCorner;
  varying vec3 vColour;
  /* How much of the halo's half-width lies flat along a bar; 0 for a lamp that is a point. */
  varying float vBar;
  #include <fog_pars_vertex>

  void main() {
    vec4 lamp = kind < 0.5 ? uLamps[0] : (kind < 1.5 ? uLamps[1] : (kind < 2.5 ? uLamps[2] : uLamps[3]));
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);

    /* A lamp glows towards where it points. Edge on, or from behind, the glow
       fades out, which also keeps a headlamp's halo from showing round the
       body to someone standing behind the car. */
    vec3 toEye = normalize(-mvPosition.xyz);
    float towards = smoothstep(0.08, 0.5, dot(normalize(normalMatrix * facing), toEye));

    /* The high brake lamp is a bar across the car, so its halo is long and
       low, lies along the bar as it looks from here, and is as long as it
       looks: shorter seen at an angle, down to round seen end on. Only its
       middle used to shorten, and the halo kept its whole length: seen from a
       rear corner it reached past the end of the bar, off the van and into
       the air beside it. */
    float bar = kind > 2.5 ? 1.0 : 0.0;
    vec3 axis = normalize(normalMatrix * vec3(1.0, 0.0, 0.0));
    float across = dot(axis, toEye);
    float seen = sqrt(max(1.0 - across * across, 0.0));
    float extent = mix(1.0, max(seen, ${BAR_HALO.height.toFixed(2)}), bar);
    vBar = bar * ${BAR_HALO.length.toFixed(2)} * seen / extent;
    /* The way the bar runs on the screen. In perspective that is not the
       axis's own x and y, but the line between where its two ends land. */
    vec2 lies = axis.xy - mvPosition.xy * (axis.z / mvPosition.z);
    vec2 along = bar > 0.5 && length(lies) > 0.01 ? normalize(lies) : vec2(1.0, 0.0);

    /* Drawn a little nearer the eye than the lamp, so the bodywork round the
       lens does not cut into the halo, and spread into a square facing it. */
    mvPosition.xyz += toEye * 0.12;
    vec2 spread = corner * vec2(extent, mix(1.0, ${BAR_HALO.height.toFixed(2)}, bar)) * lamp.w * 0.5 * step(0.001, towards);
    mvPosition.xy += spread.x * along + spread.y * vec2(-along.y, along.x);

    vCorner = corner;
    vColour = lamp.rgb * towards;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const GLOW_FRAGMENT = /* glsl */ `
  uniform sampler2D uGlow;
  uniform float uScreenGlow;
  varying vec2 vCorner;
  varying vec3 vColour;
  varying float vBar;
  #include <fog_pars_fragment>

  void main() {
    /* Along a bar the halo keeps its middle's strength, and falls off past its ends. */
    vec2 at = vec2(sign(vCorner.x) * max(abs(vCorner.x) - vBar, 0.0) / (1.0 - vBar), vCorner.y);
    vec3 colour = vColour * texture2D(uGlow, at * 0.5 + 0.5).r;
    /* Glow is light added to the frame, so fog takes it away rather than
       tinting it the fog's colour. */
    #ifdef USE_FOG
      #ifdef FOG_EXP2
        colour *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
      #else
        colour *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
      #endif
    #endif
    /* Drawn straight to the screen, as in the safe tier, the glow is added to
       colours already through the tone curve, which over a sunlit body is far
       stronger than the same light added before it: a red halo on lime paint
       came out yellow. There it is scaled back by day. */
    #ifdef TONE_MAPPING
      colour *= uScreenGlow;
    #endif
    gl_FragColor = vec4(colour, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** One camera-facing square per lamp, all in one geometry. */
function glowGeometry(lamps: Lamps): THREE.BufferGeometry {
  const position: number[] = [];
  const corner: number[] = [];
  const facing: number[] = [];
  const kind: number[] = [];
  const index: number[] = [];
  const sets = [
    [lamps.headlamps, 0, 1],
    [lamps.taillamps, 1, -1],
    [lamps.reverse, 2, -1],
    [lamps.brake ?? [], 3, -1],
  ] as const;
  const out = new THREE.Vector3();
  for (const [points, k, end] of sets) {
    for (const [x, y, z] of points) {
      /* Out of the end the lamp is on, and a little towards its own side:
         most of the lenses wrap round the corners. */
      out.set(Math.sign(x) * 0.3, 0, end).normalize();
      const base = position.length / 3;
      for (const [u, v] of CORNERS) {
        position.push(x, y, z + end * GLOW_PROUD);
        corner.push(u, v);
        facing.push(out.x, out.y, out.z);
        kind.push(k);
      }
      index.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('corner', new THREE.Float32BufferAttribute(corner, 2));
  geometry.setAttribute('facing', new THREE.Float32BufferAttribute(facing, 3));
  geometry.setAttribute('kind', new THREE.Float32BufferAttribute(kind, 1));
  geometry.setIndex(index);
  return geometry;
}

/**
 * The halo's shape: soft all the way in, brought to nothing at the edge. No
 * bright core — the middle of the square lands on the lens, and anything it
 * adds there is more light on a red lamp, which turns it pink.
 */
function glowTexture(): THREE.Texture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const image = ctx.createImageData(size, size);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const r = Math.min(1, Math.hypot(((x + 0.5) / size) * 2 - 1, ((y + 0.5) / size) * 2 - 1));
        const glow = (0.6 * Math.exp(-((r / 0.3) ** 2)) + 0.4 * Math.exp(-((r / 0.6) ** 2))) * (1 - r * r) ** 2;
        const k = (y * size + x) * 4;
        image.data[k] = image.data[k + 1] = image.data[k + 2] = Math.round(glow * 255);
        image.data[k + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  }
  return new THREE.CanvasTexture(canvas);
}

function glowMaterial(texture: THREE.Texture): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      uGlow: { value: texture },
      uScreenGlow: { value: 1 },
      uLamps: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
    },
    vertexShader: GLOW_VERTEX,
    fragmentShader: GLOW_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: true,
  });
}

/* ── Contact shadow ────────────────────────────────────────────────────────
   A soft dark patch on the road under the car, where the sun's shadow map is
   too coarse to darken anything and where at night there is no sun shadow at
   all: without it the car seems to float. One square, laid on the road.     */

/**
 * Half its width and length: out to the tyres' outer walls and a little past
 * the bumpers. It used to reach 15cm further each way, with a softer edge, and
 * only its middle was dark: under the body, where nobody sees it. At the sills
 * it was a quarter dark by day, and on grass the car seemed pasted on.
 */
const CONTACT_HALF = [1.05, 2.05] as const;
/** How dark it is at its darkest, by day and in full night. */
const CONTACT_OPACITY = [0.7, 0.9] as const;
/** How far below its mount a wheel's centre hangs at full droop: Car's REST_LENGTH. */
const FULL_DROOP = 0.45;

/** A rounded rectangle, dark out to the sills, fading out past the tyres. */
function contactTexture(): THREE.Texture {
  const W = 64;
  const H = 128;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const image = ctx.createImageData(W, H);
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const u = ((x + 0.5) / W) * 2 - 1;
        const v = ((y + 0.5) / H) * 2 - 1;
        const d = Math.pow(u ** 4 + v ** 4, 0.25);
        const a = THREE.MathUtils.smoothstep(1 - d, 0, 0.2);
        const k = (y * W + x) * 4;
        image.data[k] = image.data[k + 1] = image.data[k + 2] = Math.round(a * 255);
        image.data[k + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
  }
  return new THREE.CanvasTexture(canvas);
}

function contactShadow(): { geometry: THREE.BufferGeometry; material: THREE.MeshBasicMaterial } {
  const geometry = new THREE.PlaneGeometry(CONTACT_HALF[0] * 2, CONTACT_HALF[1] * 2);
  geometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({
    color: '#000000',
    alphaMap: contactTexture(),
    transparent: true,
    depthWrite: false,
    /* Drawn a hair in front of the road it lies on, so the two never fight. */
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  return { geometry, material };
}

/**
 * The car's bodywork, lamps and headlight beams.
 *
 * The body is a model built by scripts/build-cars.py, one file per body style,
 * and only the chosen car's file is fetched. Until it arrives — and for good if
 * it never does — the car wears the box body it used to have, built from the
 * same `Vehicle` record, so there is never a moment with no car on the road.
 *
 * Nothing in here reaches the suspension: the collider, the wheel mounts and
 * the spring rates are the same whichever body is on top, which is why the
 * picker can promise they all drive identically and mean it.
 */
export function CarBody({
  clock,
  vehicle,
  input,
  onScreen,
}: {
  clock?: React.RefObject<DayNight>;
  vehicle: Vehicle;
  input: DriveInputRef;
  /** Whether the scene is drawn to the screen, as on the tier without a composer. */
  onScreen: boolean;
}) {
  const model = carModels[vehicle.id];
  const materials = useMemo(() => makeMaterials(vehicle), [vehicle]);
  useEffect(
    () => () => {
      for (const material of Object.values(materials)) {
        material.map?.dispose();
        material.dispose();
      }
    },
    [materials],
  );

  const loaded = useModel(model?.url);
  const dressed = useMemo(() => (loaded.gltf ? dress(loaded.gltf, materials) : null), [loaded.gltf, materials]);
  const root = useRef<THREE.Group>(null);
  const body = usePrecompiled(dressed, root, onScreen, materials.paint);
  /* False while the model is on its way; the visual harness waits on it. */
  const ready = !model || body !== null || loaded.failed;
  /* The model is in, and its shaders are compiling: the world waits for it
     before it is first shown (HoldUntilCompiled), so it is not the box. */
  const compiling = dressed !== null && body === null;

  /*
    The model is kept for the life of the page, and every renderer that draws
    it leaves a listener on its geometry, holding on to that renderer and its
    copy on the GPU. When the body leaves the scene its geometry is disposed
    of: the copy is freed, the listener goes, and the next renderer uploads it
    again from what the cache still holds. The trees' and the ground's shared
    geometry and textures, and three's own lookup table, are let go of the
    same way when the scene ends, so none of them keeps a scene that has gone.
  */
  useEffect(() => {
    const gltf = loaded.gltf;
    if (!gltf) return;
    return () => {
      gltf.scene.traverse((node) => {
        if (node instanceof THREE.Mesh) node.geometry.dispose();
      });
    };
  }, [loaded.gltf]);

  const reflective = useMemo(
    () =>
      KEYS.flatMap((key) => {
        const strength = REFLECTIVITY[key];
        return strength === undefined ? [] : [[materials[key], strength] as const];
      }),
    [materials],
  );
  useSkyReflection(reflective, clock);

  /* The lamps of whichever body is on show, so the glow sits on a lens. */
  const lamps = useMemo<Lamps>(() => (body && model ? model : boxLamps(vehicle)), [body, model, vehicle]);
  const headlamps = lamps.headlamps;
  const beams = useRef<(THREE.SpotLight | null)[]>([]);
  const aims = useRef<(THREE.Object3D | null)[]>([]);
  const hidden = useRef(false);

  const glow = useMemo(() => {
    const texture = glowTexture();
    return { texture, material: glowMaterial(texture) };
  }, []);
  const glowShape = useMemo(() => glowGeometry(lamps), [lamps]);
  const glowMesh = useRef<THREE.Mesh>(null);
  /* Drawn for a few frames at the start, and whenever the renderer has
     compiled anything new, whatever the lamps are doing, as is the contact
     shadow: their shaders then compile with everything else rather than on
     their own the first time a lamp glows or the car lands. See the wheels'
     blur disc in Wheel.tsx. */
  const glowWarmUp = useRef({ frames: 3, programs: -1 });
  useEffect(
    () => () => {
      glow.texture.dispose();
      glow.material.dispose();
    },
    [glow],
  );
  useEffect(() => () => glowShape.dispose(), [glowShape]);

  const contact = useMemo(() => contactShadow(), []);
  const contactMesh = useRef<THREE.Mesh>(null);
  const wheelNodes = useRef<THREE.Object3D[]>([]);
  useEffect(
    () => () => {
      contact.geometry.dispose();
      contact.material.alphaMap?.dispose();
      contact.material.dispose();
    },
    [contact],
  );

  /*
    A SpotLight aims at its `target`, which is a separate object three.js expects
    to find in the scene — and `target-position` sets that object's position in
    WORLD space. Left like that the beam pointed at a fixed patch of ground and
    stayed there while the car drove away from it. Parenting each target inside
    the car group and assigning it here means the beam turns with the car.
  */
  useEffect(() => {
    beams.current.forEach((beam, i) => {
      const aim = aims.current[i];
      if (beam && aim) beam.target = aim;
    });
  }, [headlamps]);

  /*
    Mutating lights and materials in the frame loop, which the React Compiler
    reads as render-phase mutation. It is not: this is the render loop, and
    routing a headlight's intensity through state would re-render the car sixty
    times a second.
  */
  /* eslint-disable react-hooks/immutability */
  useFrame((state) => {
    const dark = clock?.current ? 1 - clock.current.daylight : 0;

    /*
      Headlights follow the same daylight curve as the street lamps rather than a
      separate switch, so they come up through dusk instead of snapping on. Two
      spot lights are cheap; two shadow-casting spot lights are not, so they do
      not cast. Like the lamps, they come on once the shaders for them are
      ready, and come up then (lightsFor); the lenses glow at once.
    */
    const lit = clock?.current ? lightsFor(state.scene, clock.current, state.clock.elapsedTime) : null;
    for (const beam of beams.current) {
      if (!beam) continue;
      beam.intensity = dark * 90 * (lit?.level ?? 0);
      beam.visible = lit?.night ?? false;
    }
    /* All but off by day. Lit at 0.4 the whole lens glowed one flat colour, a
       sticker over the lamp; unlit, it shows what it reflects. */
    materials.headlamp.emissiveIntensity = 0.04 + dark * 3.4;
    materials.projector.emissiveIntensity = materials.headlamp.emissiveIntensity;
    materials.reflector.emissiveIntensity = REFLECTOR_GLOW[0] + dark * REFLECTOR_GLOW[1];

    /*
      Tail lamps carry information rather than being a constant red rectangle:
      brighter under braking, and a white lamp when the throttle is in reverse.

      Brighter only so far. In the high and balanced tiers every pixel goes
      through the composer's Neutral tone curve, which pushes a bright colour
      towards white; the lens's `toneMapped: false` only counts when the
      renderer draws straight to the screen, as the safe tier does. At the old
      5.2 a braking lamp came out pink, (254,166,166) by day. These stay below
      the point where red starts to wash out.
    */
    const control = input.current;
    const reversing = control.throttle < -0.05;
    const braking = control.brake || reversing;
    materials.taillamp.emissiveIntensity = braking ? 1.3 - 0.1 * dark : 0.55 + 0.35 * dark;
    /* The high brake lamp is a brake lamp only: dark otherwise, day or night. */
    materials.brake.emissiveIntensity = braking ? 1.3 - 0.1 * dark : 0;
    materials.reverse.emissiveIntensity = reversing ? 4 : 0.04;
    materials.rearplate.emissiveIntensity = dark * 0.22;

    const view = ((control.view % VIEWS.length) + VIEWS.length) % VIEWS.length;
    const inside = view === COCKPIT_VIEW;

    /*
      The halos follow the same cues as the lenses: the headlamps' with the
      dark, the brake lamps' by day as well, and none from inside the car. The
      halo also lands on its own lens, so at night it is the halo that grows
      under braking while the lens holds back: a red lamp has only so much
      light to give before the tone curve turns it pink.
    */
    const [headGlow, tailGlow, reverseGlow, brakeGlow] = glow.material.uniforms.uLamps.value as THREE.Vector4[];
    const head = dark * 0.45;
    const tail = braking ? 0.25 + 0.2 * dark : 0.22 * dark;
    const reverse = reversing ? 0.15 + 0.25 * dark : 0;
    const brake = braking ? 0.25 + 0.2 * dark : 0;
    headGlow.set(GLOW_HEAD.r * head, GLOW_HEAD.g * head, GLOW_HEAD.b * head, 0.9);
    tailGlow.set(GLOW_TAIL.r * tail, GLOW_TAIL.g * tail, GLOW_TAIL.b * tail, braking ? 0.75 : 0.5);
    reverseGlow.set(GLOW_REVERSE.r * reverse, GLOW_REVERSE.g * reverse, GLOW_REVERSE.b * reverse, 0.45);
    brakeGlow.set(GLOW_TAIL.r * brake, GLOW_TAIL.g * brake, GLOW_TAIL.b * brake, 0.85);
    glow.material.uniforms.uScreenGlow.value = 0.3 + 0.7 * dark;
    const programs = state.gl.info.programs?.length ?? 0;
    if (programs !== glowWarmUp.current.programs) glowWarmUp.current = { frames: 3, programs };
    const warming = glowWarmUp.current.frames > 0;
    if (glowMesh.current) {
      glowMesh.current.visible = warming || (!inside && head + tail + reverse + brake > 0.003);
    }
    if (warming) glowWarmUp.current.frames -= 1;

    /*
      The contact shadow lies on the road, not on the body: the body rolls and
      pitches on its springs, and a patch fixed to it would lift off the road
      on one side and sink into it on the other. So each frame it is laid on
      the plane through the four tyres' contact points, which sit a wheel's
      radius below each wheel's centre — the wheels are the body's siblings,
      placed by Car. It fades with every wheel off the ground.
    */
    const shadow = contactMesh.current;
    const parent = root.current?.parent;
    if (shadow && parent) {
      if (wheelNodes.current.length !== 4) {
        wheelNodes.current = parent.children.filter(
          (node) =>
            Math.abs(Math.abs(node.position.x) - WHEEL.halfTrack) < 0.01 &&
            Math.abs(Math.abs(node.position.z) - WHEEL.front) < 0.01,
        );
      }
      const wheels = wheelNodes.current;
      const droop = WHEEL.mount - FULL_DROOP;
      let grounded = 0;
      let left = 0;
      let right = 0;
      let front = 0;
      let back = 0;
      for (const node of wheels) {
        const y = node.position.y - WHEEL.radius;
        if (node.position.y > droop + 0.005) grounded += 1;
        if (node.position.x > 0) left += y / 2;
        else right += y / 2;
        if (node.position.z > 0) front += y / 2;
        else back += y / 2;
      }
      const placed = !inside && wheels.length === 4 && grounded > 0;
      /* During the warm-up it is drawn whatever it is doing, if need be at
         nothing: drawn, it has its shader compiled. */
      shadow.visible = placed || warming;
      if (placed) {
        shadow.position.set(0, (left + right) / 2 + 0.015, (WHEEL.front + WHEEL.back) / 2);
        shadow.rotation.set(
          Math.atan2(back - front, WHEEL.front - WHEEL.back),
          0,
          Math.atan2(left - right, WHEEL.halfTrack * 2),
        );
        contact.material.opacity = THREE.MathUtils.lerp(CONTACT_OPACITY[0], CONTACT_OPACITY[1], dark) * (grounded / 4);
      } else {
        contact.material.opacity = 0;
      }
    }

    /*
      The beams leave from the lenses — except from the driver's seat, where the
      lenses cannot be seen and the cockpit's own low bonnet runs out past the
      real nose, right through the cone. Lit from beneath like that it glowed in
      the paint colour at the foot of the windscreen. There the beams start just
      beyond it instead; nobody can see where a beam starts from inside the car.

      They are aimed differently from there too. From the seat the binnacle and
      its hood hide the road for 20m ahead and the bonnet everything inside
      5m, and that is exactly where a beam aimed from the lens is brightest:
      the road either side of the binnacle, all a driver can see of it, got
      nothing and read black. So inside, the beams start above the car and
      throw a wider, flatter cone down the road ahead, out to either side.
    */
    const reach = vehicle.eye[2] + BONNET_REACH + 0.05;
    beams.current.forEach((beam, i) => {
      const lamp = headlamps[i];
      const aim = aims.current[i];
      if (!beam || !aim || !lamp) return;
      const [x, y, z] = lamp;
      const cone = inside ? COCKPIT_BEAM : BEAM;
      if (inside) {
        beam.position.set(x, 1.2, Math.max(z + 0.05, reach));
        aim.position.set(Math.sign(x) * 1.4, -0.84, 11);
      } else {
        beam.position.set(x, y, z + 0.05);
        aim.position.set(x * 0.4, -1.1, z + 16);
      }
      beam.angle = cone.angle;
      beam.penumbra = cone.penumbra;
      beam.decay = cone.decay;
      beam.distance = cone.distance;
    });

    /*
      From the driver's seat the bodywork is not drawn. The camera sits inside
      the hull, and the skin it would see from there — the top of the bonnet and
      the inside of the roof line — is not what a driver sees: on the lime hatch
      it filled the bottom half of the windscreen with paint. The cockpit brings
      its own dash, pillars and a dark, low bonnet instead. Colour and depth
      writes are switched off rather than the meshes hidden, so the car keeps its
      shadow on the road.
    */
    if (inside !== hidden.current) {
      hidden.current = inside;
      for (const key of KEYS) {
        materials[key].colorWrite = !inside;
        /* The see-through screen and glass never write depth, in or out. */
        materials[key].depthWrite = !inside && key !== 'screen' && key !== 'glass';
      }
    }
  });
  /* eslint-enable react-hooks/immutability */

  return (
    <group ref={root} name="car-body" userData={{ ready, compiling }}>
      {body ? <primitive object={body} /> : <BoxShell vehicle={vehicle} materials={materials} />}

      {/* Drawn after the see-through glass whichever is nearer the camera:
          transparent things are drawn far to near by their middles, and from
          behind the glass's middle is the nearer, so it went over the tail
          lamps' halos and dimmed them where they rise past the rear window. */}
      <mesh
        ref={glowMesh}
        geometry={glowShape}
        material={glow.material}
        frustumCulled={false}
        visible={false}
        renderOrder={1}
      />
      <mesh
        ref={contactMesh}
        geometry={contact.geometry}
        material={contact.material}
        visible={false}
      />

      {headlamps.map(([x, y, z], i) => (
        <group key={`beam-${i}`}>
          <object3D
            ref={(node) => {
              aims.current[i] = node;
            }}
            position={[x * 0.4, -1.1, z + 16]}
          />
          <spotLight
            ref={(light) => {
              beams.current[i] = light;
            }}
            /* Just ahead of the lens, so the beam leaves from the lamp. */
            position={[x, y, z + 0.05]}
            angle={BEAM.angle}
            penumbra={BEAM.penumbra}
            distance={BEAM.distance}
            decay={BEAM.decay}
            intensity={0}
            color="#eaffd0"
          />
        </group>
      ))}
    </group>
  );
}

/*
  One request per file for the life of the page, however often the scene is
  rebuilt; a failure is forgotten, so a later rebuild tries again.
*/
const models = new Map<string, Promise<GLTF>>();

function loadModel(url: string): Promise<GLTF> {
  let pending = models.get(url);
  if (!pending) {
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    pending = loader.loadAsync(url);
    pending.catch(() => models.delete(url));
    models.set(url, pending);
  }
  return pending;
}

/**
 * The chosen car's model, or null until it arrives.
 *
 * Loaded by hand rather than through Suspense. A suspended loader that fails
 * throws, and even an error boundary that catches it leaves React reporting an
 * uncaught error. Here a failure is an ordinary outcome: the box body stays,
 * and the console gets a warning saying why.
 */
function useModel(url: string | undefined): { gltf: GLTF | null; failed: boolean } {
  const [state, setState] = useState<{ url?: string; gltf: GLTF | null; failed: boolean }>({
    gltf: null,
    failed: false,
  });
  useEffect(() => {
    if (!url) return;
    let live = true;
    loadModel(url).then(
      (gltf) => {
        if (live) setState({ url, gltf, failed: false });
      },
      (error: unknown) => {
        console.warn('drive: car model unavailable, keeping the box body', error);
        if (live) setState({ url, gltf: null, failed: true });
      },
    );
    return () => {
      live = false;
    };
  }, [url]);
  return state.url === url ? state : { gltf: null, failed: false };
}

/** The modelled body: the chosen car's file, wearing this car's materials. */
function dress(gltf: GLTF, materials: BodyMaterials): THREE.Group {
  const root = gltf.scene.clone(true);
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const slot = (node.material as THREE.Material).name;
    node.material = (materials as Record<string, THREE.Material>)[slot] ?? materials.black;
    /* Glass casts: the cabin's shadow on the road should be a cabin's, not a
       roof floating over four pillars. The open car's screen does not. */
    node.castShadow = !LENSES.has(slot) && slot !== 'screen';
    node.receiveShadow = slot === 'paint';
  });
  return root;
}

/** However the compile goes, the model is shown by then. */
const COMPILE_LIMIT_MS = 4000;

/**
 * The model, once its shaders are compiled; until then null, and the box
 * stays.
 *
 * The model wears materials the box never draws, or draws differently: the
 * see-through glass, both of its sides, the plates and their lettering, the
 * cabin. Swapped straight in, all of them compiled at once in the frame that
 * first drew it, and the scene froze for about half a second just as the car
 * settled. So they are compiled beforehand, without blocking — three hands
 * the work to the GPU driver where it can, and the box goes on being drawn
 * meanwhile — and only then does the model replace it. They are compiled as
 * the car is drawn: into the kind of target the tier draws the scene into,
 * `onScreen` or not, and with the reflection bound, which this waits for; on
 * the tier that draws to the screen, also as glass that refracts has the
 * opaque ones drawn again behind it (compile-ahead.ts).
 *
 * The compile used to wait for the car to have been drawn once, to see what
 * it was drawn into. The car is not drawn while the world is held back
 * (HoldUntilCompiled), so a model that had arrived before the world was shown
 * waited for it all the same, and the world came up with the box, swapped for
 * the model a moment later. Now the tier says what the scene is drawn into,
 * and the model's shaders compile alongside the world's.
 *
 * Under the lights the car will be drawn with, too. The compile waits for a
 * frame, as the frame loop is what switches the lamps and headlights on or
 * off for the time of day; until then they are all on. And while the world is
 * held back it is shown for the compile (asShown), as the lamps and the
 * headlights are in it: a scene built after dark, as one rebuilt after its
 * context was lost in the evening, had the model's shaders compiled for the
 * night without them, and the first frame of the world compiled them all
 * again, under the loading screen.
 *
 * Waited for here rather than through three's compileAsync, which cannot be
 * stopped: when the scene ended while it waited, the scene's materials were
 * disposed of under it, and its next look at them threw.
 */
function usePrecompiled(
  model: THREE.Group | null,
  /** Where the model goes: shown for the compile if the world it is in is held back. */
  at: React.RefObject<THREE.Object3D | null>,
  onScreen: boolean,
  reflecting: THREE.MeshStandardMaterial,
): THREE.Group | null {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const [compiled, setCompiled] = useState<THREE.Group | null>(null);
  useEffect(() => {
    if (!model) return;
    let live = true;
    let frame = 0;
    let compiling: Compiling | null = null;
    let shown = false;
    const show = () => {
      shown = true;
      if (live) setCompiled(model);
    };
    const limit = window.setTimeout(show, COMPILE_LIMIT_MS);
    /* Counted by three each time it draws: once it moves on, a frame has run.
       A lost context draws nothing, and the limit shows the model anyway. */
    const since = gl.info.render.frame;
    const compile = () => {
      if (!live || shown) return;
      /* After a frame: see above. The reflection is bound in the first, before
         anything is painted into it, except where it is unavailable. */
      if (gl.info.render.frame === since || (!reflecting.envMap && reflectionOf(gl) !== 'unavailable')) {
        frame = requestAnimationFrame(compile);
        return;
      }
      try {
        const programs = asShown(at.current ?? scene, () =>
          compileNow(gl, scene, camera, [...meshesUnder(model), ...shadowsOf(model, gl.shadowMap.type)], onScreen),
        );
        compiling = whenReady(programs, COMPILE_LIMIT_MS);
        void compiling.ready.then((ready) => {
          if (ready) show();
        });
      } catch {
        /* Shown without it, then. */
        show();
      }
    };
    compile();
    return () => {
      live = false;
      window.clearTimeout(limit);
      cancelAnimationFrame(frame);
      compiling?.cancel();
    };
  }, [model, at, onScreen, reflecting, gl, scene, camera]);
  return compiled === model ? compiled : null;
}

/** White at each of a box's 24 vertices. */
const WHITE_BOX = new Float32Array(24 * 3).fill(1);

/**
 * A box for the box body, white at every vertex: it wears the model's own
 * materials, which multiply in the shading baked into the model's vertices,
 * and a box with no colours of its own would come out black.
 */
function Box({ args }: { args: readonly [number, number, number] }) {
  return (
    <boxGeometry args={[...args]}>
      <bufferAttribute attach="attributes-color" args={[WHITE_BOX, 3]} />
    </boxGeometry>
  );
}

/**
 * The box body: the car as it was before it had a model.
 *
 * Built from primitives and driven entirely by the `Vehicle` record. It is what
 * shows while the model downloads and if it fails, so it shares the model's
 * materials — lamps included, which therefore glow and brake the same way.
 *
 * The hull is deliberately larger than the physics chassis and extends below
 * it. The suspension holds the collider about half a metre clear of the road at
 * rest, so a body that stopped at the collider's own underside left the car
 * visibly hovering with daylight under the sills.
 */
function BoxShell({ vehicle, materials }: { vehicle: Vehicle; materials: BodyMaterials }) {
  const { hull, cabin, bed } = vehicle;
  /* Lamps sit at the hull's own corners, so they move with the body style. */
  const lamps = boxLamps(vehicle);

  return (
    <group>
      <mesh position={[0, hull.y, hull.z]} material={materials.paint} castShadow receiveShadow>
        <Box args={[hull.w * 2, hull.h * 2, hull.l * 2]} />
      </mesh>

      {/* Wheel arches, so the tyres do not appear to pass through the sills. */}
      {[
        [WHEEL.halfTrack, WHEEL.front],
        [-WHEEL.halfTrack, WHEEL.front],
        [WHEEL.halfTrack, WHEEL.back],
        [-WHEEL.halfTrack, WHEEL.back],
      ].map(([x, z]) => (
        <mesh
          key={`arch-${x}-${z}`}
          position={[x * 0.86, hull.y - 0.02, z]}
          material={materials.paint}
          castShadow
        >
          <Box args={[0.34, hull.h * 1.5, 0.98]} />
        </mesh>
      ))}

      {/* Greenhouse, or a low screen on an open car. */}
      {cabin ? (
        <>
          <mesh position={[0, cabin.y, cabin.z]} material={materials.boxGlass} castShadow receiveShadow>
            <Box args={[cabin.w * 2, cabin.h * 2, cabin.l * 2]} />
          </mesh>
          {vehicle.roofBars
            ? [-cabin.w * 0.6, cabin.w * 0.6].map((x) => (
                <mesh
                  key={`bar-${x}`}
                  position={[x, cabin.y + cabin.h + 0.05, cabin.z]}
                  material={materials.trim}
                  castShadow
                >
                  <Box args={[0.07, 0.07, cabin.l * 1.7]} />
                </mesh>
              ))
            : null}
        </>
      ) : (
        /* See-through, like the model's own screen, and casting no shadow. */
        <mesh position={[0, hull.y + hull.h + 0.18, 0.35]} material={materials.screen}>
          <Box args={[hull.w * 1.3, 0.36, 0.05]} />
        </mesh>
      )}

      {/* Load bed. */}
      {bed ? (
        <>
          <mesh position={[0, bed.y - bed.h, bed.z]} material={materials.black} castShadow receiveShadow>
            <Box args={[bed.w * 2, 0.08, bed.l * 2]} />
          </mesh>
          {[
            [bed.w, 0, 0.1, bed.l * 2],
            [-bed.w, 0, 0.1, bed.l * 2],
            [0, -bed.l, bed.w * 2, 0.1],
          ].map((wall, i) => (
            <mesh
              key={`bedwall-${i}`}
              position={[wall[0], bed.y, bed.z + wall[1]]}
              material={materials.paint}
              castShadow
            >
              <Box args={[wall[2] || 0.1, bed.h * 2, wall[3] || 0.1]} />
            </mesh>
          ))}
        </>
      ) : null}

      {/* Trim strip across the nose. */}
      <mesh position={[0, hull.y + hull.h * 0.45, hull.l - 0.02]} material={materials.trim}>
        <Box args={[hull.w * 1.5, 0.12, 0.06]} />
      </mesh>

      {/* Headlights, and tail lamps: brake outboard, reverse inboard. Each is
          placed from its outer face, which is where its glow goes. */}
      {lamps.headlamps.map(([x, y, z]) => (
        <mesh key={`head-${x}`} position={[x, y, z - BOX_HEADLAMP[2] / 2]} material={materials.headlamp}>
          <Box args={[...BOX_HEADLAMP]} />
        </mesh>
      ))}
      {lamps.taillamps.map(([x, y, z]) => (
        <mesh key={`tail-${x}`} position={[x, y, z + BOX_TAILLAMP[2] / 2]} material={materials.taillamp}>
          <Box args={[...BOX_TAILLAMP]} />
        </mesh>
      ))}
      {lamps.reverse.map(([x, y, z]) => (
        <mesh key={`reverse-${x}`} position={[x, y, z + BOX_REVERSE[2] / 2]} material={materials.reverse}>
          <Box args={[...BOX_REVERSE]} />
        </mesh>
      ))}
    </group>
  );
}
