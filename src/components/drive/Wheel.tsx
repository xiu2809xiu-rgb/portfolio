'use client';

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CarHandle } from './car-handle';
import { COCKPIT_VIEW, VIEWS } from './views';
import type { DayNight } from './useDayNight';
import type { DriveInputRef } from './useDriveControls';
import { useSkyReflection } from './sky-reflection';

/*
  The wheel's outside, sized to the physics: 0.34m radius and 0.30m across, the
  same as the plain cylinder it replaces. Built along +X, the axle, with the face
  of the rim outward; the left and right wheels are mirror images of each other.
*/
const RADIUS = 0.34;

/** Tyre section: bead, sidewall, shoulder, tread and back. (radius, axial) */
const TYRE: readonly (readonly [number, number])[] = [
  [0.244, -0.128],
  [0.272, -0.143],
  [0.305, -0.15],
  [0.328, -0.146],
  [0.339, -0.13],
  [RADIUS, -0.09],
  [RADIUS, 0.09],
  [0.339, 0.13],
  [0.328, 0.146],
  [0.305, 0.15],
  [0.272, 0.143],
  [0.244, 0.128],
];

/** The inside of the rim, seen between the spokes: lip, then the barrel. */
const BARREL: readonly (readonly [number, number])[] = [
  [0.248, 0.13],
  [0.236, 0.128],
  [0.226, 0.114],
  [0.222, 0.09],
  [0.222, -0.11],
  [0.236, -0.126],
];

/** The disc that stands in for the spokes at speed: its radius and how far out it sits. */
const BLUR_RADIUS = 0.236;
const BLUR_AXIAL = 0.133;
/** Its finish: between the rim's polished metal and the dark parts' duller one. */
const BLUR_METALNESS = 0.75;
const BLUR_ROUGHNESS = 0.4;

function lathe(profile: readonly (readonly [number, number])[], segments: number): THREE.BufferGeometry {
  const geometry = new THREE.LatheGeometry(
    profile.map(([r, a]) => new THREE.Vector2(r, a)),
    segments,
  );
  /* Lathe turns about +Y; the axle is +X. */
  geometry.rotateZ(-Math.PI / 2);
  return geometry;
}

/**
 * Where each point of a profile falls along it, 0 to 1, by distance.
 *
 * A lathe spaces its texture evenly by point, which would give the tread —
 * one long step between two points — the same share of the texture as each
 * short step round the shoulder. By distance, it gets its real share.
 */
function alongProfile(profile: readonly (readonly [number, number])[]): number[] {
  const at = [0];
  for (let j = 1; j < profile.length; j += 1) {
    const [r0, a0] = profile[j - 1];
    const [r1, a1] = profile[j];
    at.push(at[j - 1] + Math.hypot(r1 - r0, a1 - a0));
  }
  return at.map((d) => d / at[at.length - 1]);
}

const TYRE_ALONG = alongProfile(TYRE);
/** Where the tread's flat starts and ends along the tyre's section. */
const TREAD = [TYRE_ALONG[5], TYRE_ALONG[6]] as const;

function tyreGeometry(segments: number): THREE.BufferGeometry {
  const geometry = lathe(TYRE, segments);
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i += 1) uv.setY(i, TYRE_ALONG[i % TYRE.length]);
  return geometry;
}

/** One spoke: a tapered bar from hub to rim, dished so the hub sits back. */
function spoke(): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i += 1) {
    const t = position.getY(i) + 0.5;
    const front = position.getX(i) > 0;
    const radius = THREE.MathUtils.lerp(0.058, 0.226, t);
    const width = THREE.MathUtils.lerp(0.054, 0.034, t);
    const axial = front ? THREE.MathUtils.lerp(0.1, 0.124, t) : THREE.MathUtils.lerp(0.07, 0.1, t);
    position.setXYZ(i, axial, radius, position.getZ(i) * width);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function cylinderX(radiusTop: number, radiusBottom: number, length: number, segments: number, x: number) {
  const geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, length, segments);
  geometry.rotateZ(-Math.PI / 2);
  geometry.translate(x, 0, 0);
  return geometry;
}

interface WheelGeometry {
  readonly tyre: THREE.BufferGeometry;
  readonly rim: THREE.BufferGeometry;
  readonly dark: THREE.BufferGeometry;
  readonly blur: THREE.BufferGeometry;
}

/*
  Built once per spoke count and shared by every wheel of every car, as are the
  textures below. Every renderer that draws them keeps its own copy on the GPU
  and a listener on them to free it, which holds on to that renderer, so they
  are disposed of when the car leaves the scene (see useWheelLook): that frees
  the copy and drops the listener, and the next renderer uploads them again
  from what is kept here. Other shared pieces of the world still hold an old
  renderer the same way; these no longer do.
*/
const built = new Map<number, WheelGeometry>();

function wheelGeometry(spokes: number): WheelGeometry {
  const cached = built.get(spokes);
  if (cached) return cached;

  const rimParts = [lathe(BARREL, 36)];
  const flange = new THREE.RingGeometry(0.222, 0.248, 36, 1);
  flange.rotateY(Math.PI / 2);
  flange.translate(0.131, 0, 0);
  rimParts.push(flange);
  for (let i = 0; i < spokes; i += 1) {
    const one = spoke();
    one.rotateX((i / spokes) * Math.PI * 2);
    rimParts.push(one);
  }
  rimParts.push(cylinderX(0.064, 0.07, 0.03, 16, 0.098));
  rimParts.push(cylinderX(0.034, 0.04, 0.02, 12, 0.118));
  for (let i = 0; i < spokes; i += 1) {
    const a = ((i + 0.5) / spokes) * Math.PI * 2;
    const nut = cylinderX(0.009, 0.009, 0.02, 6, 0.116);
    nut.translate(0, Math.cos(a) * 0.047, Math.sin(a) * 0.047);
    rimParts.push(nut);
  }

  /* Behind the spokes: the brake disc, and a plate closing the rim's back, so
     the wheel is not see-through at full lock. */
  const darkParts = [cylinderX(0.19, 0.19, 0.022, 28, 0.035), cylinderX(0.222, 0.222, 0.01, 28, -0.105)];

  const blur = new THREE.CircleGeometry(BLUR_RADIUS, 48);
  blur.rotateY(Math.PI / 2);
  blur.translate(BLUR_AXIAL, 0, 0);

  const geometry: WheelGeometry = {
    tyre: tyreGeometry(36),
    rim: mergeGeometries(rimParts.map((part) => part.toNonIndexed())),
    dark: mergeGeometries(darkParts),
    blur,
  };
  for (const part of [...rimParts, ...darkParts]) part.dispose();
  built.set(spokes, geometry);
  return geometry;
}

/* ── Textures ──────────────────────────────────────────────────────────── */

interface WheelTextures {
  /** Tread and sidewall: colour, then roughness, wrapped once round the tyre. */
  readonly tyre: THREE.Texture;
  readonly tyreRoughness: THREE.Texture;
}

let textures: WheelTextures | null = null;

function wheelTextures(): WheelTextures {
  textures ??= tyreTextures();
  return textures;
}

/** The spokes as a turning wheel smears them, one per rim colour and spoke count. */
const blurs = new Map<string, THREE.Texture>();

function blurFor(rim: string, spokes: number): THREE.Texture {
  const key = `${rim}/${spokes}`;
  let texture = blurs.get(key);
  if (!texture) {
    texture = blurTexture(rim, spokes);
    blurs.set(key, texture);
  }
  return texture;
}

/**
 * A tyre's tread and sidewall, drawn round it: three grooves and the blocks
 * between them on the tread, ribs on the sidewalls. x runs round the tyre, y
 * along its section from the back bead to the front one.
 *
 * No lettering: the right-hand wheels are the left ones mirrored, so any
 * writing on the sidewall would read backwards on one side of the car.
 */
function tyreTextures(): WheelTextures {
  const W = 512;
  const H = 128;
  const colour = document.createElement('canvas');
  const rough = document.createElement('canvas');
  for (const canvas of [colour, rough]) {
    canvas.width = W;
    canvas.height = H;
  }
  const c = colour.getContext('2d');
  const r = rough.getContext('2d');
  const [treadFrom, treadTo] = TREAD.map((v) => v * H);
  const tread = treadTo - treadFrom;
  if (c && r) {
    /* Sidewall rubber, satin; the tread duller and a shade lighter, worn. */
    c.fillStyle = '#1c1f23';
    c.fillRect(0, 0, W, H);
    r.fillStyle = '#b4b4b4';
    r.fillRect(0, 0, W, H);
    c.fillStyle = '#25282c';
    c.fillRect(0, treadFrom - 6, W, tread + 12);
    r.fillStyle = '#ebebeb';
    r.fillRect(0, treadFrom - 6, W, tread + 12);

    /* Ribs round each sidewall, halfway out, and a raised band by the rim
       that catches the light. */
    c.fillStyle = '#121417';
    for (const v of [0.13, 0.87]) c.fillRect(0, v * H - 1, W, 2);
    c.fillStyle = '#2a2d31';
    for (const v of [0.035, 0.965]) c.fillRect(0, v * H - 1.5, W, 3);

    /* Blocks across the tread and onto the shoulders, staggered row by row. */
    const blocks = 64;
    const step = W / blocks;
    const lanes = [treadFrom - 8, treadFrom + tread * 0.25, treadFrom + tread * 0.5, treadFrom + tread * 0.75, treadTo + 8];
    c.fillStyle = '#0d0f11';
    r.fillStyle = '#ffffff';
    for (let lane = 0; lane < lanes.length - 1; lane += 1) {
      const y = lanes[lane];
      const h = lanes[lane + 1] - y;
      const offset = (lane % 2) * step * 0.5;
      for (let i = 0; i <= blocks; i += 1) {
        const x = i * step + offset;
        c.fillRect(x, y, 1.5, h);
        r.fillRect(x, y, 1.5, h);
      }
    }
    /* Three grooves round the tread, between the lanes of blocks. */
    for (const y of lanes.slice(1, 4)) {
      c.fillRect(0, y - 2, W, 4);
      r.fillRect(0, y - 2, W, 4);
    }
  }
  const tyre = new THREE.CanvasTexture(colour);
  tyre.colorSpace = THREE.SRGBColorSpace;
  tyre.wrapS = THREE.RepeatWrapping;
  tyre.anisotropy = 4;
  const tyreRoughness = new THREE.CanvasTexture(rough);
  tyreRoughness.wrapS = THREE.RepeatWrapping;
  return { tyre, tyreRoughness };
}

/** The colour behind the spokes: the brake disc and the plate closing the rim. */
const DARK = '#2a2f35';

/**
 * The spokes as the eye sees them once they turn too fast to follow: smeared
 * round into rings, each the colour the wheel averages out to at that radius
 * as it turns — the rim's metal where the spokes pass, the dark disc behind
 * them in between. Near the hub, where the spokes are thick, it is mostly
 * metal; out towards the rim, mostly the dark. Nothing in it changes round the
 * circle, so however fast it turns it never shows. The hub and the lip are
 * left showing through: they are round already.
 *
 * It used to be the rim's colour at a fixed share of light, the same for every
 * wheel. But the dark behind the spokes is the same on every car, so a dark
 * rim's wheel took on a disc darker than it looked standing, and the gold one
 * a brighter one: the van's and the pickup's wheels went 35-43% darker as the
 * disc came in, and the roadster's 15% brighter.
 */
function blurTexture(rim: string, spokes: number): THREE.Texture {
  const size = 128;
  const metal = new THREE.Color(rim);
  const dark = new THREE.Color(DARK);
  const mixed = new THREE.Color();
  const srgb = { r: 0, g: 0, b: 0 };
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const image = ctx.createImageData(size, size);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        /* Radius in metres on the wheel. */
        const r = Math.hypot((x + 0.5) / size - 0.5, (y + 0.5) / size - 0.5) * 2 * BLUR_RADIUS;
        const inside = THREE.MathUtils.smoothstep(r, 0.06, 0.07) * (1 - THREE.MathUtils.smoothstep(r, 0.218, 0.228));
        /* Metal's share of each ring: the spokes taper from 54mm to 34mm
           round a widening circle. Towards the rim the wheel standing reads
           brighter than that share of metal alone, up to half as bright again,
           where the spokes broaden into the rim and its barrel shows between
           them. Mixed in linear light, as the eye averages a turning wheel. */
        const width = THREE.MathUtils.lerp(0.054, 0.034, THREE.MathUtils.clamp((r - 0.058) / 0.168, 0, 1));
        const bare = (spokes * width) / (2 * Math.PI * Math.max(r, 0.058));
        const share = THREE.MathUtils.clamp(bare * (1 + 0.5 * THREE.MathUtils.smoothstep(r, 0.08, 0.2)), 0, 1);
        mixed.copy(dark).lerp(metal, share).getRGB(srgb, THREE.SRGBColorSpace);
        const k = (y * size + x) * 4;
        image.data[k] = Math.round(srgb.r * 255);
        image.data[k + 1] = Math.round(srgb.g * 255);
        image.data[k + 2] = Math.round(srgb.b * 255);
        image.data[k + 3] = Math.round(inside * 255);
      }
    }
    ctx.putImageData(image, 0, 0);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Frees what the shared geometry and textures hold on the GPU; they upload again on next use. */
function releaseShared() {
  for (const geometry of built.values()) {
    geometry.tyre.dispose();
    geometry.rim.dispose();
    geometry.dark.dispose();
    geometry.blur.dispose();
  }
  if (textures) {
    textures.tyre.dispose();
    textures.tyreRoughness.dispose();
  }
  for (const texture of blurs.values()) texture.dispose();
}

/* ── The look ──────────────────────────────────────────────────────────── */

export interface WheelLook {
  readonly tyre: THREE.MeshStandardMaterial;
  readonly rim: THREE.MeshStandardMaterial;
  readonly dark: THREE.MeshStandardMaterial;
  /** The disc over the spokes at speed, faded in with it. */
  readonly blur: THREE.MeshStandardMaterial;
  readonly spokes: number;
}

/*
  A wheel seen turning more than half a spoke's angle a frame is read as
  turning the other way: at 60 frames a second, 46km/h for five spokes and
  38km/h for six. This is that speed for a wheel with a single spoke; divided
  by the count it gives the real one. The disc fades in from a little over
  half of it and is in place just before it.
*/
const ONE_SPOKE_ALIAS_KPH = Math.PI * RADIUS * 60 * 3.6;

/**
 * The materials all four wheels share, in the car's rim colour.
 *
 * `handle` is the car's, for its speed. The spokes are what make a turning
 * wheel read as turning, but at a fixed frame rate they alias: a five-spoke
 * wheel at 60km/h turns 47 degrees a frame, 25 short of the next spoke, and is
 * seen turning backwards; at 100 it barely seems to move. Past the speed where
 * that starts, a disc smeared the way motion blur would smear them fades in
 * over the spokes.
 *
 * `input` is for the camera. From the driver's seat the wheels are not drawn,
 * as the body is not: the roadster's front tyre showed beside the dash, and a
 * sliver of the hatch's.
 */
export function useWheelLook(
  rim: string,
  spokes: number,
  clock?: React.RefObject<DayNight>,
  handle?: React.RefObject<CarHandle>,
  input?: DriveInputRef,
): WheelLook {
  const look = useMemo<WheelLook>(() => {
    const shared = wheelTextures();
    return {
      tyre: new THREE.MeshStandardMaterial({
        color: '#ffffff',
        map: shared.tyre,
        roughness: 1,
        roughnessMap: shared.tyreRoughness,
      }),
      rim: new THREE.MeshStandardMaterial({ color: rim, metalness: 0.85, roughness: 0.26 }),
      dark: new THREE.MeshStandardMaterial({ color: DARK, metalness: 0.7, roughness: 0.45 }),
      blur: new THREE.MeshStandardMaterial({
        map: blurFor(rim, spokes),
        metalness: BLUR_METALNESS,
        roughness: BLUR_ROUGHNESS,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        visible: false,
      }),
      spokes,
    };
  }, [rim, spokes]);
  useEffect(
    () => () => {
      look.tyre.dispose();
      look.rim.dispose();
      look.dark.dispose();
      look.blur.dispose();
    },
    [look],
  );
  /* The shared pieces outlive any one car, but not the scene: see `built`. */
  useEffect(() => releaseShared, []);

  const reflective = useMemo(
    () =>
      [
        [look.rim, 1],
        [look.dark, 0.5],
        [look.tyre, 0.2],
        [look.blur, 0.8],
      ] as const,
    [look],
  );
  useSkyReflection(reflective, clock);

  /*
    The disc is drawn, invisibly, for a few frames at the start and again
    whenever the renderer has compiled anything new. A material is compiled
    the first time it is drawn, and again whenever something it depends on
    changes: the lights, when the sun sets or rises and stops or starts
    casting a shadow, and when the street lamps and the headlights come on
    at dusk; the kind of shadow map; the cockpit's own materials the first
    time it is entered. Everything on screen recompiles together then, but a
    disc left out would compile alone the next time the car passed about
    20km/h and cost that frame 150ms, mid-drive. The count of programs is
    read here, before the frame that compiled them is drawn, so the disc
    compiles a frame later: a second slow frame straight after the first,
    rather than one of its own later on. The disc is never culled by the
    camera, so this works even before the camera has turned to the car.
  */
  const warmUp = useRef({ frames: 3, programs: -1 });

  /* Fading a material in the frame loop is what the frame loop is for. */
  /* eslint-disable react-hooks/immutability */
  useFrame((state) => {
    const kph = handle?.current?.speedKph ?? 0;
    const aliasing = ONE_SPOKE_ALIAS_KPH / look.spokes;
    const opacity = THREE.MathUtils.smoothstep(kph, aliasing * 0.55, aliasing * 0.95);
    look.blur.opacity = opacity;
    const programs = state.gl.info.programs?.length ?? 0;
    if (programs !== warmUp.current.programs) warmUp.current = { frames: 3, programs };
    /* Not drawn at all below the speed where the spokes can be followed. */
    look.blur.visible = opacity > 0.005 || warmUp.current.frames > 0;
    if (warmUp.current.frames > 0) warmUp.current.frames -= 1;

    /* Colour and depth writes off rather than the wheels hidden, so they keep
       their shadows, as the body does from the driver's seat. */
    const view = input ? ((input.current.view % VIEWS.length) + VIEWS.length) % VIEWS.length : -1;
    const inside = view === COCKPIT_VIEW;
    for (const material of [look.tyre, look.rim, look.dark, look.blur]) {
      material.colorWrite = !inside;
      /* The disc is see-through and never writes depth, in or out. */
      material.depthWrite = !inside && material !== look.blur;
    }
  });
  /* eslint-enable react-hooks/immutability */

  return look;
}

/**
 * Tyre plus rim.
 *
 * The rim is not decoration. A plain cylinder is rotationally symmetric, so a
 * wheel spinning at 40kph looks exactly like a wheel standing still — the spin
 * animation was always correct and simply had nothing to show. Spokes are the
 * honest way to break that symmetry.
 *
 * `side` is +1 for a wheel on the car's left (+X) and -1 on its right, so the
 * face of the rim is always the side you see.
 */
export function Wheel({ look, side }: { look: WheelLook; side: 1 | -1 }) {
  const geometry = wheelGeometry(look.spokes);
  return (
    <group scale={[side, 1, 1]}>
      <mesh geometry={geometry.tyre} material={look.tyre} castShadow />
      <mesh geometry={geometry.rim} material={look.rim} castShadow />
      <mesh geometry={geometry.dark} material={look.dark} />
      <mesh geometry={geometry.blur} material={look.blur} frustumCulled={false} />
    </group>
  );
}
