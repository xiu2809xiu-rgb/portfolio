'use client';

import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import * as THREE from 'three';
import { useFrame, useLoader } from '@react-three/fiber';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Vehicle } from '@/content/drive-vehicles';
import { carModels, type Point } from '@/content/drive-car-models';
import { CHASSIS, WHEEL } from './Car';
import { VIEWS } from './FollowCamera';
import type { DayNight } from './useDayNight';
import type { DriveInputRef } from './useDriveControls';

/** Matches the index of 'Cockpit' in the camera's view list. */
const COCKPIT_VIEW = VIEWS.indexOf('Cockpit');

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
  'taillamp',
  'reverse',
  'indicator',
  'interior',
  'plate',
  'screen',
] as const;
type Slot = (typeof SLOTS)[number];
type BodyMaterials = Record<Slot, THREE.MeshStandardMaterial>;

const LENSES: ReadonlySet<string> = new Set(['headlamp', 'taillamp', 'reverse', 'indicator']);

/** How strongly each surface reflects the sky, before daylight scales it. */
const REFLECTIVITY: Partial<Record<Slot, number>> = {
  paint: 1,
  glass: 1.3,
  chrome: 1,
  trim: 0.8,
  headlamp: 0.7,
  black: 0.35,
  plate: 0.25,
  screen: 1.6,
};

function makeMaterials(vehicle: Vehicle): BodyMaterials {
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
    }),
    /* A little of its own light, so a bright trim keeps the site's neon edge. */
    trim: new THREE.MeshStandardMaterial({
      color: vehicle.trim,
      metalness: 0.55,
      roughness: 0.3,
      emissive: vehicle.trim,
      emissiveIntensity: 0.22,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: vehicle.glass,
      metalness: 0.1,
      roughness: 0.05,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
    }),
    black: new THREE.MeshStandardMaterial({ color: '#0c0f13', metalness: 0.15, roughness: 0.62 }),
    chrome: new THREE.MeshStandardMaterial({ color: '#dfe5ea', metalness: 1, roughness: 0.16 }),
    headlamp: new THREE.MeshStandardMaterial({
      color: '#dfe7ee',
      metalness: 0.5,
      roughness: 0.12,
      emissive: '#eaffd0',
      emissiveIntensity: 0.4,
      toneMapped: false,
    }),
    taillamp: new THREE.MeshStandardMaterial({
      color: '#8a1016',
      roughness: 0.25,
      emissive: '#ff2a2a',
      emissiveIntensity: 0.7,
      toneMapped: false,
    }),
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
    interior: new THREE.MeshStandardMaterial({ color: '#16191d', roughness: 0.85 }),
    plate: new THREE.MeshStandardMaterial({ color: '#e6eaee', roughness: 0.45 }),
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

/**
 * The sky, as something for paint and glass to reflect.
 *
 * The world has no environment map — nothing else in it is glossy enough to
 * need one — and without one a clear coat has nothing to show but the sun's
 * highlight, which is why the old bodies read as matt plastic. This is a
 * gradient dome, sky over a bright horizon over dark ground, prefiltered once
 * per renderer. It is only ever bound to the car's own materials, so the rest
 * of the world looks exactly as it did; daylight scales it, so the car does not
 * go on reflecting a noon sky at midnight.
 */
const skies = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();

function skyReflection(gl: THREE.WebGLRenderer): THREE.Texture {
  const cached = skies.get(gl);
  if (cached) return cached;

  const geometry = new THREE.SphereGeometry(1, 48, 24);
  const position = geometry.getAttribute('position');
  const zenith = new THREE.Color('#4a78b0');
  const horizon = new THREE.Color('#e4eef7');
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

/** Where the old box body had its lamps, for a car with no model of its own. */
function boxLamps(vehicle: Vehicle) {
  const { hull } = vehicle;
  const x = hull.w * 0.58;
  const l = CHASSIS.halfLength;
  return {
    headlamps: [
      [-x, hull.y + hull.h * 0.35, l],
      [x, hull.y + hull.h * 0.35, l],
    ] as Point[],
  };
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
}: {
  clock?: React.RefObject<DayNight>;
  vehicle: Vehicle;
  input: DriveInputRef;
}) {
  const model = carModels[vehicle.id];
  const materials = useMemo(() => makeMaterials(vehicle), [vehicle]);
  useEffect(
    () => () => {
      for (const material of Object.values(materials)) material.dispose();
    },
    [materials],
  );

  /* False while the model is on its way; the visual harness waits on it. */
  const [ready, setReady] = useState(!model);
  const markReady = useCallback(() => setReady(true), []);

  const headlamps = model?.headlamps ?? boxLamps(vehicle).headlamps;
  const beams = useRef<(THREE.SpotLight | null)[]>([]);
  const aims = useRef<(THREE.Object3D | null)[]>([]);
  const sky = useRef<THREE.Texture | null>(null);
  const hidden = useRef(false);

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
    const daylight = clock?.current ? clock.current.daylight : 1;
    const dark = 1 - daylight;

    /* The sky is prefiltered on the first frame, inside the render loop, rather
       than while React is rendering. */
    if (!sky.current) {
      sky.current = skyReflection(state.gl);
      for (const slot of SLOTS) {
        if (REFLECTIVITY[slot] === undefined) continue;
        materials[slot].envMap = sky.current;
        materials[slot].needsUpdate = true;
      }
    }
    for (const slot of SLOTS) {
      const strength = REFLECTIVITY[slot];
      if (strength !== undefined) materials[slot].envMapIntensity = strength * (0.15 + 0.85 * daylight);
    }

    /*
      Headlights follow the same daylight curve as the street lamps rather than a
      separate switch, so they come up through dusk instead of snapping on. Two
      spot lights are cheap; two shadow-casting spot lights are not, so they do
      not cast.
    */
    for (const beam of beams.current) {
      if (!beam) continue;
      beam.intensity = dark * 90;
      beam.visible = dark > 0.08;
    }
    materials.headlamp.emissiveIntensity = 0.4 + dark * 3.2;

    /* Tail lamps carry information rather than being a constant red rectangle:
       bright under braking, and a white lamp when the throttle is in reverse. */
    const control = input.current;
    const braking = control.brake || control.throttle < -0.05;
    materials.taillamp.emissiveIntensity = braking ? 5.2 : 0.7 + dark * 1.4;
    materials.reverse.emissiveIntensity = control.throttle < -0.05 ? 4 : 0.04;

    /*
      From the driver's seat the bodywork is not drawn. The camera sits inside
      the hull, and the skin it would see from there — the top of the bonnet and
      the inside of the roof line — is not what a driver sees: on the lime hatch
      it filled the bottom half of the windscreen with paint. The cockpit brings
      its own dash, pillars and a dark, low bonnet instead. Colour and depth
      writes are switched off rather than the meshes hidden, so the car keeps its
      shadow on the road.
    */
    const view = ((control.view % VIEWS.length) + VIEWS.length) % VIEWS.length;
    const inside = view === COCKPIT_VIEW;
    if (inside !== hidden.current) {
      hidden.current = inside;
      for (const slot of SLOTS) {
        materials[slot].colorWrite = !inside;
        /* The see-through screen never writes depth, in or out. */
        materials[slot].depthWrite = !inside && slot !== 'screen';
      }
    }
  });
  /* eslint-enable react-hooks/immutability */

  return (
    <group name="car-body" userData={{ ready }}>
      {model ? (
        <ModelBoundary fallback={<BoxShell vehicle={vehicle} materials={materials} />} onFail={markReady}>
          <Suspense fallback={<BoxShell vehicle={vehicle} materials={materials} />}>
            <ModelShell url={model.url} materials={materials} onReady={markReady} />
          </Suspense>
        </ModelBoundary>
      ) : (
        <BoxShell vehicle={vehicle} materials={materials} />
      )}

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
            angle={0.5}
            penumbra={0.6}
            distance={34}
            decay={1.4}
            intensity={0}
            color="#eaffd0"
          />
        </group>
      ))}
    </group>
  );
}

/** The modelled body: the chosen car's file, wearing this car's materials. */
function ModelShell({
  url,
  materials,
  onReady,
}: {
  url: string;
  materials: BodyMaterials;
  onReady: () => void;
}) {
  const gltf = useLoader(GLTFLoader, url, (loader) => {
    loader.setMeshoptDecoder(MeshoptDecoder);
  });

  const body = useMemo(() => {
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
  }, [gltf, materials]);

  useEffect(() => {
    onReady();
  }, [onReady]);

  return <primitive object={body} />;
}

/**
 * Falls back to the box body if the model cannot be fetched or read.
 *
 * Without this the error would climb to the scene's own boundary, which swaps
 * the whole canvas for a failure notice — far worse than an older-looking car.
 */
class ModelBoundary extends Component<
  { children: ReactNode; fallback: ReactNode; onFail: () => void },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn('drive: car model unavailable, keeping the box body', error);
    this.props.onFail();
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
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
  const { halfLength: l } = CHASSIS;
  const { hull, cabin, bed } = vehicle;
  /* Lamps sit at the hull's own corners, so they move with the body style. */
  const lampX = hull.w * 0.58;

  return (
    <group>
      <mesh position={[0, hull.y, hull.z]} material={materials.paint} castShadow receiveShadow>
        <boxGeometry args={[hull.w * 2, hull.h * 2, hull.l * 2]} />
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
          <boxGeometry args={[0.34, hull.h * 1.5, 0.98]} />
        </mesh>
      ))}

      {/* Greenhouse, or a low screen on an open car. */}
      {cabin ? (
        <>
          <mesh position={[0, cabin.y, cabin.z]} material={materials.glass} castShadow receiveShadow>
            <boxGeometry args={[cabin.w * 2, cabin.h * 2, cabin.l * 2]} />
          </mesh>
          {vehicle.roofBars
            ? [-cabin.w * 0.6, cabin.w * 0.6].map((x) => (
                <mesh
                  key={`bar-${x}`}
                  position={[x, cabin.y + cabin.h + 0.05, cabin.z]}
                  material={materials.trim}
                  castShadow
                >
                  <boxGeometry args={[0.07, 0.07, cabin.l * 1.7]} />
                </mesh>
              ))
            : null}
        </>
      ) : (
        <mesh position={[0, hull.y + hull.h + 0.18, 0.35]} material={materials.glass} castShadow>
          <boxGeometry args={[hull.w * 1.3, 0.36, 0.05]} />
        </mesh>
      )}

      {/* Load bed. */}
      {bed ? (
        <>
          <mesh position={[0, bed.y - bed.h, bed.z]} material={materials.black} castShadow receiveShadow>
            <boxGeometry args={[bed.w * 2, 0.08, bed.l * 2]} />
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
              <boxGeometry args={[wall[2] || 0.1, bed.h * 2, wall[3] || 0.1]} />
            </mesh>
          ))}
        </>
      ) : null}

      {/* Trim strip across the nose. */}
      <mesh position={[0, hull.y + hull.h * 0.45, hull.l - 0.02]} material={materials.trim}>
        <boxGeometry args={[hull.w * 1.5, 0.12, 0.06]} />
      </mesh>

      {/* Headlights, and tail lamps: brake outboard, reverse inboard. */}
      {[-lampX, lampX].map((x) => (
        <group key={`lamps-${x}`}>
          <mesh position={[x, hull.y + hull.h * 0.35, l]} material={materials.headlamp}>
            <boxGeometry args={[0.3, 0.16, 0.08]} />
          </mesh>
          <mesh position={[x, hull.y + hull.h * 0.4, -l]} material={materials.taillamp}>
            <boxGeometry args={[0.22, 0.14, 0.07]} />
          </mesh>
          <mesh position={[x * 0.52, hull.y + hull.h * 0.4, -l]} material={materials.reverse}>
            <boxGeometry args={[0.12, 0.1, 0.07]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
