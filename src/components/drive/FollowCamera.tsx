'use client';

import { useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { districtGate, districts, HALF, SPUR_WIDTH } from '@/content/drive-world';
import { vehicleById } from '@/content/drive-vehicles';
import { liveBody, type CarHandle, type Point } from './car-handle';
import type { DriveInputRef } from './useDriveControls';
import { COCKPIT_VIEW, FRONT_VIEW, VIEWS } from './views';

/* The views live in a leaf module; still importable from here. */
export { VIEWS, type ViewName } from './views';

const CHASE = { behind: 8.5, height: 3.6, lookAhead: 4 };
const FRONT = { ahead: 9.5, height: 2.2 };

/* ── Keeping the camera out of things ────────────────────────────────────────
   The outside views stand at fixed offsets from the car, and nothing used to
   check what was there: the camera went into trees, behind gate columns and
   up into the gates' roofs, and lost the car. Now the way from the car to the
   camera is tested each frame. Where something is in the way, the camera
   comes in short of it, quickly, and goes back out slowly once the way is
   clear, so that something passing does not jerk the view in and out.

   Three kinds of thing are in the way. What the physics knows as fixed and
   solid — trunks, columns, lamp posts, buildings, the letters, the boundary —
   it answers for itself, through the car (see SightLine). The gates' roofs
   and the trees' leaves are drawn but have nothing to collide with, so they
   are described here: the roofs from the map, the leaves from the trees'
   own shapes, read off the scene once they are in it.

   Leaves only keep the camera itself out of them, and only so far. A line
   from the car runs alongside a roadside crown for metres, and coming in
   short of every leaf near it pulled the camera to within two metres of the
   car at three places on a lap of the ring. Seen through, leaves hide
   little; it is being inside a crown that fills the screen. */

/** Where the camera's way back to the car starts: above its middle, clear of the bodywork. */
const SIGHT_HEIGHT = 1.2;
/** How far the lens keeps from the gates' roofs, as from anything solid. */
const CLEARANCE = 0.35;
/** How quickly the camera comes in, and goes back out, as rates per second. */
const PULL_IN_RATE = 30;
const EASE_OUT_RATE = 2.5;
/** How far, in metres, the eased camera may lag behind the point it must come in to. */
const PULL_IN_SLACK = 0.25;
/** For leaves alone the camera comes no nearer than this share of the way: past it, it stays among them. */
const LEAVES_NEAREST = 0.5;
/** How far the lens keeps from a crown's outline, which is generous already: see profileOf. */
const LEAVES_CLEARANCE = 0.15;

/*
  A gate's roof and the board on its front, as one box in the gate's own
  frame: x across the road through it, y up, z along that road towards the
  plaza. Matches StationPortal in World.tsx: an arched canopy 4.25-4.95 m up,
  SPUR_WIDTH + 3.2 wide and 2.7 deep with its bevel, and the board 3.76-5.34 m
  up on the side facing the plaza.
*/
const ROOF = {
  halfWidth: (SPUR_WIDTH + 3.2) / 2 + 0.1 + CLEARANCE,
  bottom: 3.75 - CLEARANCE,
  top: 5.35 + CLEARANCE,
  back: -1.45 - CLEARANCE,
  front: 1.6 + CLEARANCE,
};

/** Each gate's place and turn, as World.tsx stands it: turned by minus its bearing. */
const GATES = districts.map((district) => {
  const [x, z] = districtGate(district);
  const yaw = -(district.bearing * Math.PI) / 180;
  return { x, z, cos: Math.cos(yaw), sin: Math.sin(yaw) };
});

/**
 * How far along the way from `from` to `to` it first meets a gate's roof, as
 * a share of the way; 1 if it never does. A segment against an axis-aligned
 * box, in each gate's own frame.
 */
function roofsAlong(from: Point, to: Point): number {
  let first = 1;
  for (const gate of GATES) {
    /* Into the gate's frame: back by its place, then back round by its turn. */
    const ax = from.x - gate.x;
    const az = from.z - gate.z;
    const bx = to.x - gate.x;
    const bz = to.z - gate.z;
    const start = [ax * gate.cos - az * gate.sin, from.y, ax * gate.sin + az * gate.cos];
    const end = [bx * gate.cos - bz * gate.sin, to.y, bx * gate.sin + bz * gate.cos];
    const low = [-ROOF.halfWidth, ROOF.bottom, ROOF.back];
    const high = [ROOF.halfWidth, ROOF.top, ROOF.front];
    let enter = 0;
    let leave = 1;
    for (let axis = 0; axis < 3 && enter <= leave; axis += 1) {
      const d = end[axis] - start[axis];
      if (Math.abs(d) < 1e-9) {
        if (start[axis] < low[axis] || start[axis] > high[axis]) leave = -1;
        continue;
      }
      const a = (low[axis] - start[axis]) / d;
      const b = (high[axis] - start[axis]) / d;
      enter = Math.max(enter, Math.min(a, b));
      leave = Math.min(leave, Math.max(a, b));
    }
    /* Starting inside a roof means the car is up there itself; nothing to come in short of. */
    if (enter <= leave && enter > 0) first = Math.min(first, enter);
  }
  return first;
}

/* ── The leaves ── */

/** Heights are read in bands this tall, in a tree's own units. */
const BAND = 0.25;
/** The grid the trees are filed in, for finding those near a point: cells this many metres across. */
const CELL = 4;
const CELLS = Math.ceil((2 * HALF) / CELL);

interface Tree {
  x: number;
  z: number;
  /** How much taller, and how much wider, than its kind's shape this one stands. */
  tall: number;
  wide: number;
  /** How far the tree reaches from its trunk at each band of height, in its own units. */
  profile: Float32Array;
}

/**
 * How far a kind of tree reaches out from its trunk at each height, from its
 * own vertices: a conifer narrows as it rises, a broadleaf is a trunk with a
 * crown on top. Wider than the shape in places — the furthest vertex in a band
 * counts all round the trunk — which only keeps the camera further out.
 */
function profileOf(geometry: THREE.BufferGeometry): Float32Array {
  const position = geometry.getAttribute('position');
  let top = 0;
  for (let i = 0; i < position.count; i += 1) top = Math.max(top, position.getY(i));
  const profile = new Float32Array(Math.ceil(top / BAND) + 1);
  for (let i = 0; i < position.count; i += 1) {
    const band = Math.max(0, Math.floor(position.getY(i) / BAND));
    profile[band] = Math.max(profile[band], Math.hypot(position.getX(i), position.getZ(i)));
  }
  return profile;
}

/**
 * The trees in the scene, filed by where they stand. They are instanced, and
 * their shapes carry the wind's sway attribute, which is how they are told
 * from anything else instanced. Null until they are in the scene and placed:
 * a grove's instances all stand at the origin until it has set them, which
 * it marks by updating their matrices.
 */
function fileTrees(scene: THREE.Scene): Tree[][] | null {
  const grid: Tree[][] = Array.from({ length: CELLS * CELLS }, () => []);
  const matrix = new THREE.Matrix4();
  const place = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const size = new THREE.Vector3();
  let found = 0;
  let unplaced = false;
  scene.traverse((object) => {
    if (!(object instanceof THREE.InstancedMesh) || !object.geometry.getAttribute('aSway')) return;
    if (object.instanceMatrix.version === 0) {
      unplaced = true;
      return;
    }
    object.updateWorldMatrix(true, false);
    const profile = profileOf(object.geometry);
    const reach = Math.max(...profile);
    /* Every instance the buffer holds, not just those last drawn: a grove may draw only those in view. */
    for (let i = 0; i < object.instanceMatrix.count; i += 1) {
      object.getMatrixAt(i, matrix);
      matrix.premultiply(object.matrixWorld).decompose(place, turn, size);
      if (size.y <= 0) continue;
      const tree: Tree = { x: place.x, z: place.z, tall: size.y, wide: Math.max(size.x, size.z), profile };
      found += 1;
      /* Filed in every cell its widest reach, and the lens's clearance, touches. */
      const span = reach * tree.wide + CLEARANCE;
      for (let cx = cellOf(place.x - span); cx <= cellOf(place.x + span); cx += 1) {
        for (let cz = cellOf(place.z - span); cz <= cellOf(place.z + span); cz += 1) {
          grid[cz * CELLS + cx].push(tree);
        }
      }
    }
  });
  return found > 0 && !unplaced ? grid : null;
}

const cellOf = (metres: number) =>
  Math.min(CELLS - 1, Math.max(0, Math.floor((metres + HALF) / CELL)));

/** Whether a point is among a tree's leaves or branches, or within the lens's clearance of them. */
function inLeaves(grid: Tree[][], x: number, y: number, z: number): boolean {
  for (const tree of grid[cellOf(z) * CELLS + cellOf(x)]) {
    const reach = (tree.profile[Math.floor(y / tree.tall / BAND)] ?? 0) * tree.wide;
    if (reach > 0 && Math.hypot(x - tree.x, z - tree.z) < reach + LEAVES_CLEARANCE) return true;
  }
  return false;
}

/**
 * How far along the way from `from` to `to` the camera may stand and be out
 * of every tree's leaves, as a share of the way: 1 when it is not in any,
 * and never less than LEAVES_NEAREST.
 */
function clearOfLeaves(grid: Tree[][], from: Point, to: Point): number {
  const length = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  const steps = Math.max(1, Math.ceil(length / 0.3));
  for (let i = steps; i >= 0; i -= 1) {
    const share = i / steps;
    if (share <= LEAVES_NEAREST) return LEAVES_NEAREST;
    const x = from.x + (to.x - from.x) * share;
    const y = from.y + (to.y - from.y) * share;
    const z = from.z + (to.z - from.z) * share;
    if (!inLeaves(grid, x, y, z)) return share;
  }
  return LEAVES_NEAREST;
}

/**
 * The camera, in three positions.
 *
 * Chase trails the car's *heading* rather than its velocity, so reversing or
 * sliding sideways does not whip the view around. Cockpit sits at the driver's
 * eye, which is per-vehicle — the van's is most of a metre higher than the
 * roadster's, and using one height for all of them would put you through the
 * roof of one and under the bonnet of another. Front stands ahead of the car
 * looking back at it.
 *
 * Every mode eases toward its target with a frame-rate-independent lerp: the
 * `1 - e^(-k·dt)` form converges at the same rate per second regardless of frame
 * rate, where a plain `lerp(0.1)` would make the camera three times tighter on a
 * 144Hz display and feel like a different game.
 *
 * Cockpit is deliberately much tighter than the others. A chase camera that lags
 * reads as weight; a head that lags reads as concussion.
 */
export function FollowCamera({
  handle,
  input,
  vehicleId,
}: {
  handle: React.RefObject<CarHandle>;
  input: DriveInputRef;
  vehicleId?: string;
}) {
  const { camera, scene } = useThree();
  /* How far out along its way from the car the camera is, as a share: 1 when nothing is in the way. */
  const arm = useRef(1);
  const sightFrom = useRef(new THREE.Vector3());
  const trees = useRef<Tree[][] | null>(null);
  const frames = useRef(0);
  const desired = useRef(new THREE.Vector3());
  const target = useRef(new THREE.Vector3());
  const smoothed = useRef(new THREE.Vector3(0, CHASE.height, -CHASE.behind));
  const lookAt = useRef(new THREE.Vector3());
  const quat = useRef(new THREE.Quaternion());
  const forward = useRef(new THREE.Vector3());
  const eye = useRef(new THREE.Vector3());
  const lastView = useRef(-1);

  /*
    Mutating three.js objects and a canvas texture inside the frame loop, which
    the React Compiler reads as render-phase mutation. It is not: this is the
    render loop, and routing a camera position or a speedometer through state
    would re-render the scene sixty times a second.
  */
  /* eslint-disable react-hooks/immutability */
  useFrame((_, delta) => {
    const body = liveBody(handle);
    if (!body) return;

    const t = body.translation();
    const r = body.rotation();
    quat.current.set(r.x, r.y, r.z, r.w);

    // The car's own forward, flattened so a wheelie does not point the camera skyward.
    forward.current.set(0, 0, 1).applyQuaternion(quat.current);
    forward.current.y = 0;
    if (forward.current.lengthSq() < 1e-4) forward.current.set(0, 0, 1);
    forward.current.normalize();

    const view = ((input.current.view % VIEWS.length) + VIEWS.length) % VIEWS.length;
    const speed = handle.current?.speedKph ?? 0;

    /* Snap rather than sweep when the view changes: easing between two cameras
       metres apart is a swoop through the bodywork, not a cut. */
    const switched = view !== lastView.current;
    lastView.current = view;

    if (view === COCKPIT_VIEW) {
      /* ── Cockpit ── */
      const vehicle = vehicleById(vehicleId);
      eye.current
        .set(vehicle.eye[0], vehicle.eye[1], vehicle.eye[2])
        .applyQuaternion(quat.current);
      desired.current.set(t.x, t.y, t.z).add(eye.current);

      target.current
        .copy(desired.current)
        .addScaledVector(forward.current, 12)
        /* Looking very slightly down, the way you actually sit. */
        .add(DOWN_TILT);

      const ease = switched ? 1 : 1 - Math.exp(-26 * delta);
      smoothed.current.lerp(desired.current, ease);
      lookAt.current.lerp(target.current, switched ? 1 : 1 - Math.exp(-22 * delta));
    } else if (view === FRONT_VIEW) {
      /* ── Front: ahead of the car, looking back along its nose. ── */
      desired.current
        .set(t.x, t.y, t.z)
        .addScaledVector(forward.current, FRONT.ahead)
        .add(new THREE.Vector3(0, FRONT.height, 0));

      target.current.set(t.x, t.y + 0.4, t.z);

      const ease = switched ? 1 : 1 - Math.exp(-7 * delta);
      smoothed.current.lerp(desired.current, ease);
      lookAt.current.lerp(target.current, switched ? 1 : 1 - Math.exp(-9 * delta));
    } else {
      /* ── Chase ── */
      // Pull back faster the quicker you are going, which sells the speed.
      const distance = CHASE.behind + Math.min(speed / 26, 3);

      desired.current
        .set(t.x, t.y, t.z)
        .addScaledVector(forward.current, -distance)
        .add(new THREE.Vector3(0, CHASE.height, 0));

      target.current.set(t.x, t.y, t.z).addScaledVector(forward.current, CHASE.lookAhead);

      const ease = switched ? 1 : 1 - Math.exp(-6 * delta);
      smoothed.current.lerp(desired.current, ease);
      lookAt.current.lerp(target.current, switched ? 1 : 1 - Math.exp(-9 * delta));
    }

    if (view === COCKPIT_VIEW) {
      arm.current = 1;
      camera.position.copy(smoothed.current);
    } else {
      /* ── Short of whatever is between the camera and the car ── */
      const from = sightFrom.current.set(t.x, t.y + SIGHT_HEIGHT, t.z);
      const to = smoothed.current;
      if (!trees.current && (frames.current++ % 30 === 0)) trees.current = fileTrees(scene);
      const clear = Math.min(
        handle.current?.sight?.(from, to) ?? 1,
        roofsAlong(from, to),
        trees.current ? clearOfLeaves(trees.current, from, to) : 1,
      );
      const length = from.distanceTo(to);
      if (switched) arm.current = clear;
      else {
        const rate = clear < arm.current ? PULL_IN_RATE : EASE_OUT_RATE;
        arm.current += (clear - arm.current) * (1 - Math.exp(-rate * delta));
        /* Eased, but never more than a little past the point it is coming in to. */
        if (length > 0) arm.current = Math.min(arm.current, clear + PULL_IN_SLACK / length);
      }
      camera.position.copy(from).lerp(to, arm.current);
    }
    camera.lookAt(lookAt.current);

    /*
      A little field-of-view push with speed. Small enough that nobody notices it
      happening and large enough that they notice it stopping — which is most of
      what makes 60kph feel faster than 30 rather than merely be faster.
    */
    if (camera instanceof THREE.PerspectiveCamera) {
      const base = view === COCKPIT_VIEW ? 68 : outsideFov(camera.aspect);
      const wanted = base + Math.min(speed / 12, 7);
      if (Math.abs(camera.fov - wanted) > 0.01) {
        /*
          Cut with the camera, as its place and its aim are. Eased from the
          Canvas's 55 on the first frame, a phone held upright began every
          drive with the world zooming out to 68 as it appeared, and a change
          of view was followed by a slow zoom to the new view's angle.
        */
        camera.fov = switched ? wanted : camera.fov + (wanted - camera.fov) * (1 - Math.exp(-4 * delta));
        camera.updateProjectionMatrix();
      }
    }
  });
  /* eslint-enable react-hooks/immutability */

  return null;
}

const DOWN_TILT = new THREE.Vector3(0, -0.9, 0);

/**
 * The chase and front views' vertical field of view, in degrees, widening as
 * the screen turns portrait.
 *
 * A vertical angle fixes how much of the world shows from top to bottom, so
 * the narrower the screen, the less of it shows across. At 55 on a phone held
 * upright that was about 27 degrees: the car filled nearly half the width,
 * and the road's curve and the next gate were off the sides. 55 on any screen
 * at least as wide as it is tall, as before, opening to 68 at 390x844. The
 * cockpit keeps its own 68 everywhere.
 */
function outsideFov(aspect: number): number {
  const portrait = THREE.MathUtils.clamp((1 - aspect) / 0.54, 0, 1);
  return 55 + 13 * portrait;
}
