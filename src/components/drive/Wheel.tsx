'use client';

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { DayNight } from './useDayNight';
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

function lathe(profile: readonly (readonly [number, number])[], segments: number): THREE.BufferGeometry {
  const geometry = new THREE.LatheGeometry(
    profile.map(([r, a]) => new THREE.Vector2(r, a)),
    segments,
  );
  /* Lathe turns about +Y; the axle is +X. */
  geometry.rotateZ(-Math.PI / 2);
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
}

/* Built once per spoke count and shared by every wheel of every car. */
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

  const geometry: WheelGeometry = {
    tyre: lathe(TYRE, 36),
    rim: mergeGeometries(rimParts.map((part) => part.toNonIndexed())),
    dark: mergeGeometries(darkParts),
  };
  for (const part of [...rimParts, ...darkParts]) part.dispose();
  built.set(spokes, geometry);
  return geometry;
}

export interface WheelLook {
  readonly tyre: THREE.MeshStandardMaterial;
  readonly rim: THREE.MeshStandardMaterial;
  readonly dark: THREE.MeshStandardMaterial;
  readonly spokes: number;
}

/** The materials all four wheels share, in the car's rim colour. */
export function useWheelLook(rim: string, spokes: number, clock?: React.RefObject<DayNight>): WheelLook {
  const look = useMemo<WheelLook>(
    () => ({
      tyre: new THREE.MeshStandardMaterial({ color: '#16191e', roughness: 0.86 }),
      rim: new THREE.MeshStandardMaterial({ color: rim, metalness: 0.85, roughness: 0.26 }),
      dark: new THREE.MeshStandardMaterial({ color: '#2a2f35', metalness: 0.7, roughness: 0.45 }),
      spokes,
    }),
    [rim, spokes],
  );
  useEffect(
    () => () => {
      look.tyre.dispose();
      look.rim.dispose();
      look.dark.dispose();
    },
    [look],
  );
  const reflective = useMemo(
    () =>
      [
        [look.rim, 1],
        [look.dark, 0.5],
        [look.tyre, 0.2],
      ] as const,
    [look],
  );
  useSkyReflection(reflective, clock);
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
    </group>
  );
}
