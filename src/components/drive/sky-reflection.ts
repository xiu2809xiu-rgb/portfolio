'use client';

import { useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { DayNight } from './useDayNight';

/**
 * The sky, as something for paint, glass and metal to reflect.
 *
 * The world has no environment map — nothing else in it is glossy enough to
 * need one — and without one a clear coat has nothing to show but the sun's
 * highlight, which is half of why the old bodies read as matt plastic. This is
 * a gradient dome, sky over a bright horizon over dark ground, prefiltered once
 * per renderer. It is only ever bound to the car's own materials, so the rest
 * of the world looks exactly as it did.
 */
const skies = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();

export function skyReflection(gl: THREE.WebGLRenderer): THREE.Texture {
  const cached = skies.get(gl);
  if (cached) return cached;

  const geometry = new THREE.SphereGeometry(1, 48, 24);
  const position = geometry.getAttribute('position');
  const zenith = new THREE.Color('#6f98c6');
  const horizon = new THREE.Color('#c6d8ea');
  const ground = new THREE.Color('#3b3833');
  const deep = new THREE.Color('#121110');
  const colour = new THREE.Color();
  const colours: number[] = [];
  for (let i = 0; i < position.count; i += 1) {
    const y = position.getY(i);
    if (y >= 0) colour.copy(horizon).lerp(zenith, Math.pow(y, 0.55));
    else colour.copy(ground).lerp(deep, Math.min(1, -y * 3));
    colours.push(colour.r, colour.g, colour.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
  const scene = new THREE.Scene();
  scene.add(new THREE.Mesh(geometry, material));

  const pmrem = new THREE.PMREMGenerator(gl);
  const target = pmrem.fromScene(scene, 0.03);
  pmrem.dispose();
  geometry.dispose();
  material.dispose();
  skies.set(gl, target.texture);
  return target.texture;
}

/**
 * Binds the sky to some materials and keeps its strength on the day's curve.
 *
 * Bound on the first frame, inside the render loop, rather than while React is
 * rendering. Daylight scales it so the car does not go on reflecting a noon sky
 * at midnight. `entries` pairs each material with how strongly it reflects.
 */
export function useSkyReflection(
  entries: readonly (readonly [THREE.MeshStandardMaterial, number])[],
  clock?: React.RefObject<DayNight>,
) {
  const bound = useRef<typeof entries | null>(null);

  /* Mutating materials in the frame loop is the point of a frame loop. */
  /* eslint-disable react-hooks/immutability */
  useFrame((state) => {
    if (bound.current !== entries) {
      const sky = skyReflection(state.gl);
      for (const [material] of entries) {
        material.envMap = sky;
        material.needsUpdate = true;
      }
      bound.current = entries;
    }
    const daylight = clock?.current ? clock.current.daylight : 1;
    for (const [material, strength] of entries) {
      material.envMapIntensity = strength * (0.15 + 0.85 * daylight);
    }
  });
  /* eslint-enable react-hooks/immutability */
}
