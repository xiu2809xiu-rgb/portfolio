'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CylinderCollider, RigidBody } from '@react-three/rapier';
import {
  districtGate,
  districts,
  HALF,
  inDistrict,
  onRoad,
  PLAZA_RADIUS,
} from '@/content/drive-world';

/**
 * Instanced procedural woodland.
 *
 * The trees stay asset-free, but they are no longer low-poly symbols. Rounded,
 * irregular crown volumes, visible branching, tapered trunks, layered conifer
 * boughs, vertex-level colour variation, and wind produce a natural silhouette
 * while retaining three draw calls for the whole forest.
 *
 * They were also three quarters of every frame's triangles, twice over: the
 * sun's shadow drew every tree again in full. Now a frame draws only the trees
 * in view (see Cull), and the shadow is drawn from a plain stand-in for each
 * tree that only the shadow sees (see Shape). Still three draw calls a pass.
 */

const BARK = new THREE.Color('#493425');
const BARK_DARK = new THREE.Color('#30231b');
const LEAF_TONES = ['#315f2b', '#3f7433', '#275438', '#557d36'].map(
  (colour) => new THREE.Color(colour),
);
const NEEDLE_TONES = ['#173e30', '#20513a', '#2a5e3d', '#18392d'].map(
  (colour) => new THREE.Color(colour),
);

function tagged(
  source: THREE.BufferGeometry,
  colour: THREE.Color,
  swayAt: (y: number) => number,
): THREE.BufferGeometry {
  const geometry = source.index ? source.toNonIndexed() : source;
  const count = geometry.attributes.position.count;
  const colours = new Float32Array(count * 3);
  const sway = new Float32Array(count);
  const position = geometry.attributes.position;

  for (let i = 0; i < count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const variation = 0.94 + Math.sin(x * 7.7 + y * 4.3 + z * 6.1) * 0.045;
    colours[i * 3] = colour.r * variation;
    colours[i * 3 + 1] = colour.g * variation;
    colours[i * 3 + 2] = colour.b * variation;
    sway[i] = swayAt(y);
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  geometry.setAttribute('aSway', new THREE.BufferAttribute(sway, 1));
  return geometry;
}

function merged(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const result = mergeGeometries(parts, false);
  if (!result) throw new Error('drive: tree geometry failed to merge (attribute mismatch)');
  result.computeBoundingBox();
  result.computeBoundingSphere();
  return result;
}

function trunk(height: number, radius: number, sides = 12): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(radius * 0.56, radius, height, sides, 1);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const y = position.getY(i) + height / 2;
    const bend = Math.sin(y * 1.35) * radius * 0.07;
    position.setX(i, position.getX(i) + bend * (y / height));
  }
  geometry.computeVertexNormals();
  geometry.translate(0, height / 2, 0);
  return tagged(geometry, BARK, (y) => Math.max(0, (y / height) * 0.2));
}

function branch(
  start: THREE.Vector3,
  end: THREE.Vector3,
  startRadius: number,
  endRadius: number,
  colour = BARK_DARK,
): THREE.BufferGeometry {
  const direction = end.clone().sub(start);
  const length = direction.length();
  const geometry = new THREE.CylinderGeometry(endRadius, startRadius, length, 6, 1);
  geometry.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      direction.normalize(),
    ),
  );
  geometry.translate(
    (start.x + end.x) / 2,
    (start.y + end.y) / 2,
    (start.z + end.z) / 2,
  );
  return tagged(geometry, colour, (y) => THREE.MathUtils.clamp((y - 1.1) / 3.8, 0, 0.7));
}

/** Every band of a blob of leaves, as angles down from its top: the tree's own. */
const BLOB_BANDS = [30, 60, 90, 120, 150].map((degrees) => (degrees * Math.PI) / 180);

/**
 * A ball of eight sides with bands at these angles down from its top, each
 * point where three's SphereGeometry(1, 8, n) puts a point on the same band,
 * and its triangles made the same way. With a band every 30 degrees it is
 * SphereGeometry(1, 8, 6), the blob the trees have always had; with some of
 * them left out, its points are some of that sphere's own.
 */
function ball(bands: readonly number[]): THREE.BufferGeometry {
  const rows = [0, ...bands, Math.PI];
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  rows.forEach((theta, row) => {
    for (let column = 0; column <= 8; column += 1) {
      const phi = (column / 8) * Math.PI * 2;
      positions.push(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta));
      uvs.push(column / 8, 1 - row / (rows.length - 1));
    }
  });
  for (let row = 0; row < rows.length - 1; row += 1) {
    for (let column = 0; column < 8; column += 1) {
      const a = row * 9 + column + 1;
      const b = row * 9 + column;
      const c = (row + 1) * 9 + column;
      const d = (row + 1) * 9 + column + 1;
      if (row !== 0) indices.push(a, b, d);
      if (row !== rows.length - 2) indices.push(b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geometry;
}

function crown(
  centre: [number, number, number],
  size: [number, number, number],
  seed: number,
  colour: THREE.Color,
  swayBase = 1.35,
  bands: readonly number[] = BLOB_BANDS,
): THREE.BufferGeometry {
  const geometry = ball(bands);
  const position = geometry.attributes.position;

  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const ripple =
      1 +
      Math.sin(x * 5.1 + y * 3.7 + seed) * 0.065 +
      Math.cos(z * 6.3 - y * 2.9 + seed * 1.7) * 0.045;
    position.setXYZ(
      i,
      centre[0] + x * size[0] * ripple,
      centre[1] + y * size[1] * (1 + Math.sin(x * 4 + seed) * 0.035),
      centre[2] + z * size[2] * ripple,
    );
  }

  geometry.computeVertexNormals();
  return tagged(geometry, colour, (y) =>
    THREE.MathUtils.clamp((y - swayBase) / Math.max(centre[1] + size[1] - swayBase, 0.2), 0, 1),
  );
}

/**
 * A tree's shape and the stand-in that draws its shadow, in one buffer.
 *
 * The sun's shadow can do without branches about as thin as one of its
 * texels, a dozen sides to a trunk, or the bands nearest the top and bottom of
 * a blob of leaves, and it was drawing all of them for every tree in the
 * world. The stand-in is the same blobs, cones and trunk in the same places
 * without those: about two fifths of the triangles. Its outline is the tree's
 * while the sun is more than about 45 degrees up, which in this world is only
 * from about half past nine to half past two on the drive's clock. The rest of
 * the day, the start of every drive included, what was left out would have
 * drawn part of the outline, and the trees' shadows on the ground measure
 * about 3% smaller in all, up to 5% with the sun barely up. Keeping every
 * other point of the blobs' top and bottom bands would win back about one
 * point of that, for a quarter more triangles in the trees' shadow, so they
 * stay out.
 *
 * Every point of the stand-in is a point of the tree, so it lies inside the
 * tree, and the tree does not shade its own sunlit side where the two differ.
 * Each piece is closed, as the tree's are: on the tier with hard shadows three
 * draws the shadow from the far sides of shapes, and cones left open
 * underneath let the sun through to the ground beside the trunk.
 *
 * It sways in the wind with the tree, since the wind is a function of the
 * height in the shape, and it follows the tree's own placement, as one
 * instanced draw holds both: the frame draws the first `detail` vertices of
 * the buffer, and the shadow the `caster` vertices after them (see Grove).
 */
interface Shape {
  geometry: THREE.BufferGeometry;
  detail: number;
  caster: number;
}

/**
 * A blob of leaves for the shadow: the tree's own, with the bands nearest its
 * top and bottom left out. The sun sees a blob's outline. From high in the sky
 * that is drawn by the blob's widest bands, which are all kept; from lower,
 * the top and bottom of it are drawn by the two bands left out, and without
 * them it is up to a tenth smaller (see Shape).
 */
const CASTER_BANDS = [60, 90, 120].map((degrees) => (degrees * Math.PI) / 180);

function shape(detail: THREE.BufferGeometry[], caster: THREE.BufferGeometry[]): Shape {
  const vertices = (parts: THREE.BufferGeometry[]) =>
    parts.reduce((total, part) => total + part.attributes.position.count, 0);
  const geometry = merged([...detail, ...caster]);
  const made = { geometry, detail: vertices(detail), caster: vertices(caster) };
  geometry.setDrawRange(0, made.detail);
  return made;
}

function broadleaf(): Shape {
  const parts: THREE.BufferGeometry[] = [trunk(2.75, 0.24)];
  const shadow: THREE.BufferGeometry[] = [trunk(2.75, 0.24, 6)];
  const branchEnds: [number, number, number][] = [
    [0.9, 3.15, 0.25],
    [-0.82, 3.0, -0.38],
    [0.22, 3.5, -0.78],
    [-0.25, 3.72, 0.62],
    [0.6, 3.85, 0.55],
  ];

  branchEnds.forEach(([x, y, z], index) => {
    const start = new THREE.Vector3(0, 1.62 + index * 0.12, 0);
    const end = new THREE.Vector3(x, y - 0.42, z);
    parts.push(branch(start, end, 0.085, 0.035));
  });

  const crowns: Array<{
    centre: [number, number, number];
    size: [number, number, number];
    tone: number;
  }> = [
    { centre: [0, 3.72, 0], size: [1.28, 1.05, 1.18], tone: 1 },
    { centre: [0.88, 3.35, 0.28], size: [0.88, 0.77, 0.82], tone: 0 },
    { centre: [-0.76, 3.34, -0.38], size: [0.86, 0.76, 0.82], tone: 2 },
    { centre: [0.18, 4.36, -0.34], size: [0.83, 0.71, 0.78], tone: 3 },
    { centre: [-0.32, 4.08, 0.66], size: [0.8, 0.7, 0.76], tone: 0 },
    { centre: [0.67, 4.06, 0.58], size: [0.72, 0.64, 0.7], tone: 2 },
    { centre: [-0.92, 3.82, 0.4], size: [0.64, 0.58, 0.68], tone: 1 },
  ];

  crowns.forEach((blob, index) => {
    const tone = LEAF_TONES[blob.tone];
    parts.push(crown(blob.centre, blob.size, 17 + index * 11, tone));
    shadow.push(crown(blob.centre, blob.size, 17 + index * 11, tone, undefined, CASTER_BANDS));
  });

  return shape(parts, shadow);
}

function coniferTier(y: number, radius: number, height: number, seed: number, tone: number) {
  const geometry = new THREE.ConeGeometry(radius, height, 10, 1, false);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const angle = Math.atan2(z, x);
    const irregular = 1 + Math.sin(angle * 5 + seed) * 0.07 + Math.cos(angle * 9 - seed) * 0.035;
    position.setX(i, x * irregular);
    position.setZ(i, z * irregular);
  }
  geometry.computeVertexNormals();
  geometry.translate(0, y, 0);
  return tagged(geometry, NEEDLE_TONES[tone], (vy) =>
    THREE.MathUtils.clamp((vy - 0.8) / 4.2, 0, 1),
  );
}

function conifer(): Shape {
  const parts: THREE.BufferGeometry[] = [trunk(4.65, 0.2, 10)];
  const shadow: THREE.BufferGeometry[] = [trunk(4.65, 0.2, 5)];
  const tiers = [
    { y: 1.42, r: 1.48, h: 1.38, tone: 0 },
    { y: 2.0, r: 1.34, h: 1.42, tone: 2 },
    { y: 2.58, r: 1.16, h: 1.36, tone: 1 },
    { y: 3.12, r: 0.98, h: 1.28, tone: 3 },
    { y: 3.64, r: 0.78, h: 1.18, tone: 1 },
    { y: 4.1, r: 0.56, h: 1.05, tone: 2 },
  ];

  tiers.forEach((tier, index) => {
    const cone = () => coniferTier(tier.y, tier.r, tier.h, 29 + index * 7, tier.tone);
    parts.push(cone());
    shadow.push(cone());
    if (index % 2 === 0) {
      for (let spoke = 0; spoke < 7; spoke += 1) {
        const angle = (spoke / 7) * Math.PI * 2 + index * 0.23;
        const reach = tier.r * 0.82;
        parts.push(
          branch(
            new THREE.Vector3(0, tier.y + 0.1, 0),
            new THREE.Vector3(Math.cos(angle) * reach, tier.y - 0.12, Math.sin(angle) * reach),
            0.042,
            0.014,
          ),
        );
      }
    }
  });

  return shape(parts, shadow);
}

function scrub(): Shape {
  const blobs: Array<{
    centre: [number, number, number];
    size: [number, number, number];
    tone: number;
  }> = [
    { centre: [0, 0.56, 0], size: [0.68, 0.54, 0.62], tone: 1 },
    { centre: [0.48, 0.43, 0.22], size: [0.48, 0.4, 0.46], tone: 0 },
    { centre: [-0.42, 0.42, -0.28], size: [0.5, 0.38, 0.45], tone: 2 },
    { centre: [-0.25, 0.5, 0.38], size: [0.43, 0.4, 0.42], tone: 3 },
    { centre: [0.3, 0.62, -0.3], size: [0.4, 0.42, 0.39], tone: 1 },
  ];
  const blob = (bands?: readonly number[]) =>
    blobs.map((b, index) => crown(b.centre, b.size, 73 + index * 9, LEAF_TONES[b.tone], 0.05, bands));
  return shape(blob(), blob(CASTER_BANDS));
}

const SPECIES = [
  { shape: broadleaf, share: 0.46, minScale: 0.82, maxScale: 1.38, collides: true },
  { shape: conifer, share: 0.34, minScale: 0.88, maxScale: 1.48, collides: true },
  { shape: scrub, share: 0.2, minScale: 0.8, maxScale: 1.55, collides: false },
];

/*
  The shapes are built the first time the trees are, after Start and under
  the loading screen, and kept for the life of the page. They used to be built
  when this module loaded, and the start card loads it ahead of Start, in an
  idle moment (DriveClient): on a slow phone that was over a quarter of the
  card's longest task, during which a tap on the card went unanswered.

  Every renderer that draws a shape leaves a listener on it to free its copy on
  the GPU, and the listener holds on to that renderer, so when the trees leave
  the scene the shapes are disposed of: the copies are freed, the listeners go,
  and the next renderer uploads the shapes again from what is kept here.
*/
let shapes: Shape[] | null = null;

function shapesOf(): Shape[] {
  shapes ??= SPECIES.map((species) => species.shape());
  return shapes;
}

function releaseShapes() {
  for (const made of shapes ?? []) made.geometry.dispose();
}

const WIND_UNIFORMS = { uTime: { value: 0 }, uWind: { value: 0.12 } };
const WIND_PARS = /* glsl */ `
  uniform float uTime;
  uniform float uWind;
  attribute float aSway;
`;
const WIND_BODY = /* glsl */ `
  #include <begin_vertex>
  {
    vec3 instancePos = instanceMatrix[3].xyz;
    float phase = instancePos.x * 0.14 + instancePos.z * 0.19;
    float t = uTime * 0.92 + phase;
    float gust = 0.72 + 0.28 * sin(uTime * 0.21 + instancePos.z * 0.03);
    transformed.x += sin(t) * aSway * uWind * gust;
    transformed.z += cos(t * 0.81) * aSway * uWind * 0.62 * gust;
    transformed.y -= abs(sin(t)) * aSway * uWind * 0.08;
  }
`;
/**
 * How far the wind can carry a vertex from where the shape has it, in the
 * shape's own units: the three terms above at full sway and gust, rounded up.
 */
const WIND_REACH = 0.15;

function addWind(material: THREE.Material) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = WIND_UNIFORMS.uTime;
    shader.uniforms.uWind = WIND_UNIFORMS.uWind;
    shader.vertexShader = WIND_PARS + shader.vertexShader.replace('#include <begin_vertex>', WIND_BODY);
  };
  material.customProgramCacheKey = () => 'drive-natural-wind-v2';
}

interface Placed {
  x: number;
  z: number;
  scale: number;
  spin: number;
  species: number;
  tint: number;
}

function seeded(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function Trees({ count = 620 }: { count?: number }) {
  const placed = useMemo(() => {
    const random = seeded(20260901);
    const out: Placed[] = [];
    let guard = 0;

    while (out.length < count && guard < 60000) {
      guard += 1;
      const x = (random() - 0.5) * 2 * (HALF - 2);
      const z = (random() - 0.5) * 2 * (HALF - 2);
      const fromCentre = Math.hypot(x, z);

      if (onRoad(x, z) || inDistrict(x, z)) continue;
      if (
        districts.some((district) => {
          const [gx, gz] = districtGate(district);
          return Math.hypot(x - gx, z - gz) < 12;
        })
      ) {
        continue;
      }

      const density = THREE.MathUtils.clamp(
        (fromCentre - PLAZA_RADIUS) / (HALF - PLAZA_RADIUS),
        0,
        1,
      );
      if (random() > 0.3 + density * 0.7) continue;

      const roll = random();
      let species = 0;
      let accumulated = 0;
      for (let i = 0; i < SPECIES.length; i += 1) {
        accumulated += SPECIES[i].share;
        if (roll <= accumulated) {
          species = i;
          break;
        }
      }

      const spacing = species === 2 ? 1.6 : 3.35;
      if (out.some((tree) => Math.hypot(tree.x - x, tree.z - z) < spacing)) continue;

      const selected = SPECIES[species];
      out.push({
        x,
        z,
        scale: selected.minScale + random() * (selected.maxScale - selected.minScale),
        spin: random() * Math.PI * 2,
        species,
        tint: 0.88 + random() * 0.24,
      });
    }
    return out;
  }, [count]);

  const kinds = useMemo(
    () => SPECIES.map((_, index) => placed.filter((tree) => tree.species === index)),
    [placed],
  );

  useFrame((state) => {
    WIND_UNIFORMS.uTime.value = state.clock.elapsedTime;
  });

  /* The shapes outlive the scene: see shapes. */
  useEffect(() => releaseShapes, []);

  return (
    <>
      {shapesOf().map((made, index) => (
        <Grove key={index} shape={made} items={kinds[index]} />
      ))}

      <RigidBody type="fixed" name="trees">
        {placed
          .filter((tree) => SPECIES[tree.species].collides)
          .map((tree, index) => (
            <CylinderCollider
              key={index}
              args={[1.75 * tree.scale, 0.3 * tree.scale]}
              position={[tree.x, 1.75 * tree.scale, tree.z]}
            />
          ))}
      </RigidBody>
    </>
  );
}

/** The world is this many tiles across each way, for culling. */
const TILES = 8;
const TILE = (HALF * 2) / TILES;

/**
 * One kind of tree, laid out for culling: each tree's matrix, tint and
 * bounding sphere, with the trees of each tile together, and each tile's own
 * bounding sphere over its trees. Spheres are x, y, z and radius.
 */
interface Layout {
  matrices: Float32Array;
  tints: Float32Array;
  spheres: Float32Array;
  tiles: { sphere: [number, number, number, number]; from: number; to: number }[];
}

function layOut(items: readonly Placed[], geometry: THREE.BufferGeometry): Layout {
  const tileOf = (tree: Placed) =>
    Math.floor((tree.x + HALF) / TILE) * TILES + Math.floor((tree.z + HALF) / TILE);
  /* Each tree keeps the index it always had, which its proportions come from. */
  const order = items.map((tree, index) => ({ tree, index }));
  order.sort((a, b) => tileOf(a.tree) - tileOf(b.tree));

  const n = items.length;
  const matrices = new Float32Array(n * 16);
  const tints = new Float32Array(n * 3);
  const spheres = new Float32Array(n * 4);
  const bounds = geometry.boundingSphere ?? new THREE.Sphere();
  const matrix = new THREE.Matrix4();
  const position = new THREE.Vector3();
  const quaternion = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const centre = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);

  order.forEach(({ tree, index }, at) => {
    position.set(tree.x, 0, tree.z);
    quaternion.setFromAxisAngle(up, tree.spin);
    scale.set(
      tree.scale * (0.91 + (index % 5) * 0.035),
      tree.scale,
      tree.scale * (0.93 + (index % 4) * 0.028),
    );
    matrix.compose(position, quaternion, scale);
    matrix.toArray(matrices, at * 16);
    tints.fill(tree.tint, at * 3, at * 3 + 3);
    centre.copy(bounds.center).applyMatrix4(matrix);
    centre.toArray(spheres, at * 4);
    spheres[at * 4 + 3] = (bounds.radius + WIND_REACH) * Math.max(scale.x, scale.y, scale.z);
  });

  const tiles: Layout['tiles'] = [];
  for (let from = 0; from < n; ) {
    let to = from + 1;
    while (to < n && tileOf(order[to].tree) === tileOf(order[from].tree)) to += 1;
    /* Centred on the box around its trees' spheres, and wide enough for all of them. */
    const box = new THREE.Box3();
    for (let i = from; i < to; i += 1) {
      const r = spheres[i * 4 + 3];
      centre.fromArray(spheres, i * 4);
      box.expandByPoint(position.copy(centre).addScalar(r));
      box.expandByPoint(position.copy(centre).addScalar(-r));
    }
    box.getCenter(centre);
    let radius = 0;
    for (let i = from; i < to; i += 1) {
      radius = Math.max(radius, centre.distanceTo(position.fromArray(spheres, i * 4)) + spheres[i * 4 + 3]);
    }
    tiles.push({ sphere: [centre.x, centre.y, centre.z, radius], from, to });
    from = to;
  }

  return { matrices, tints, spheres, tiles };
}

/**
 * What the last cull saw: the camera it culled for, where that camera stood
 * and how it projected, and how many trees, at the front of the instances, are
 * in its view. `missed` counts the draws in a row that found that camera moved.
 */
interface Culled {
  camera: THREE.Camera | null;
  world: THREE.Matrix4;
  projection: THREE.Matrix4;
  shown: number;
  missed: number;
}

/** Draws in a row from a camera moved since its cull, before the cull is mounted again, to run last. */
const MISSES_BEFORE_REORDER = 30;

/**
 * One kind of tree, as one instanced mesh, drawn in every pass from the same
 * instances in a different way.
 *
 * Its own frames draw the trees in view, which Cull moves to the front of the
 * instances, and the tree's full shape. The sun's shadow draws every tree, as
 * a tree out of view can still throw its shadow into it, and only the shape's
 * stand-in (see Shape). Any other drawing, from a camera Cull has not seen
 * where it is now, draws every tree, so nothing is ever missing from a view.
 *
 * three reads the range of vertices to draw and the number of instances at the
 * moment of each draw, after the object's onBeforeRender, or onBeforeShadow
 * for a shadow (WebGLRenderer.renderBufferDirect and WebGLShadowMap.renderObject
 * in three 0.185), so the two hooks below set both for the draw that follows.
 * If a later three reads them earlier, the frames would show the stand-ins or
 * miss trees: check the trees in view and the shadows under them after an
 * upgrade.
 */
function Grove({ shape: made, items }: { shape: Shape; items: Placed[] }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const layout = useMemo(() => layOut(items, made.geometry), [items, made]);
  const culled = useRef<Culled>({
    camera: null,
    world: new THREE.Matrix4(),
    projection: new THREE.Matrix4(),
    shown: 0,
    missed: 0,
  });
  /* See Cull: a cull set to run from the second frame on, and again later if it ever runs too early. */
  const [cullFrom, setCullFrom] = useState(0);

  const material = useMemo(() => {
    const next = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.86,
      metalness: 0,
      flatShading: false,
      dithering: true,
    });
    addWind(next);
    return next;
  }, []);

  const depthMaterial = useMemo(() => {
    const next = new THREE.MeshDepthMaterial();
    addWind(next);
    return next;
  }, []);

  useEffect(
    () => () => {
      material.dispose();
      depthMaterial.dispose();
    },
    [material, depthMaterial],
  );

  /* Before the first frame, so that it draws the trees where they stand. */
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const total = items.length;

    mesh.instanceMatrix.array.set(layout.matrices);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.setColorAt(0, WHITE);
    mesh.instanceColor?.array.set(layout.tints);
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    /* Every tree until the first cull, in the order of the layout. */
    mesh.count = total;
    const last = culled.current;
    last.camera = null;
    /* For the order of the draws only; the mesh is never culled whole. */
    mesh.boundingSphere = null;
    mesh.computeBoundingSphere();

    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.customDepthMaterial = depthMaterial;

    mesh.onBeforeShadow = () => {
      made.geometry.setDrawRange(made.detail, made.caster);
      mesh.count = total;
    };
    mesh.onBeforeRender = (_renderer, _scene, camera) => {
      made.geometry.setDrawRange(0, made.detail);
      const seen =
        last.camera === camera &&
        last.world.equals(camera.matrixWorld) &&
        last.projection.equals(camera.projectionMatrix);
      mesh.count = seen ? last.shown : total;
      last.missed = seen || last.camera === null ? 0 : last.missed + 1;
    };
  }, [items, layout, made, depthMaterial]);

  useFrame(() => {
    if (cullFrom === 0) setCullFrom(1);
    else if (culled.current.missed > MISSES_BEFORE_REORDER) {
      culled.current.missed = 0;
      setCullFrom(cullFrom + 1);
    }
  });

  if (!items.length) return null;

  return (
    <>
      <instancedMesh
        ref={ref}
        args={[made.geometry, material, items.length]}
        frustumCulled={false}
        dispose={null}
      />
      {cullFrom > 0 ? <Cull key={cullFrom} mesh={ref} layout={layout} culled={culled} /> : null}
    </>
  );
}

const WHITE = new THREE.Color(1, 1, 1);

/* Where a sphere is against the view: wholly out of it, partly in, or wholly in. */
const OUT = 0;
const PARTLY = 1;
const IN = 2;

function sideOf(planes: readonly THREE.Plane[], spheres: ArrayLike<number>, at: number): number {
  const x = spheres[at];
  const y = spheres[at + 1];
  const z = spheres[at + 2];
  const r = spheres[at + 3];
  let side = IN;
  for (const plane of planes) {
    const d = plane.normal.x * x + plane.normal.y * y + plane.normal.z * z + plane.constant;
    if (d < -r) return OUT;
    if (d < r) side = PARTLY;
  }
  return side;
}

/**
 * Each frame, moves the trees in view to the front of the instances, and says
 * how many there are, for Grove's own frames to draw no others.
 *
 * Tiles first: a tile wholly out of view is skipped and one wholly in it taken
 * whole, so only the trees of tiles across the edge of the view are tested one
 * by one. The instances are written again only when the trees in view change,
 * and the frame then sends them to the GPU again: at most about ten kilobytes
 * for one kind of tree.
 *
 * It has to cull for the camera as the frame will draw from it, so it runs
 * after the camera has been moved for the frame, and R3F runs frame callbacks
 * in the order they were added: it is mounted from Grove's second frame, after
 * whatever moves the camera, which mounted with the scene. Should that ever be
 * otherwise, the frames find the camera moved since the cull and draw every
 * tree (see Grove), and once they have for a while, Grove mounts it again, at
 * the end of the order.
 */
function Cull({
  mesh,
  layout,
  culled,
}: {
  mesh: React.RefObject<THREE.InstancedMesh | null>;
  layout: Layout;
  culled: React.RefObject<Culled>;
}) {
  const work = useMemo(
    () => ({
      frustum: new THREE.Frustum(),
      view: new THREE.Matrix4(),
      inView: new Uint8Array(layout.spheres.length / 4),
      fresh: true,
    }),
    [layout],
  );

  /* eslint-disable react-hooks/immutability */
  useFrame(({ camera }) => {
    const instances = mesh.current;
    const last = culled.current;
    if (!instances || !instances.instanceColor) return;
    camera.updateMatrixWorld();
    if (
      !work.fresh &&
      last.camera === camera &&
      last.world.equals(camera.matrixWorld) &&
      last.projection.equals(camera.projectionMatrix)
    ) {
      return;
    }

    work.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const planes = work.frustum.setFromProjectionMatrix(work.view).planes;
    const { spheres, tiles } = layout;
    const inView = work.inView;
    let shown = 0;
    let changed = work.fresh;
    for (const tile of tiles) {
      const side = sideOf(planes, tile.sphere, 0);
      for (let i = tile.from; i < tile.to; i += 1) {
        const seen = side === IN || (side === PARTLY && sideOf(planes, spheres, i * 4) !== OUT) ? 1 : 0;
        if (inView[i] !== seen) {
          inView[i] = seen;
          changed = true;
        }
        shown += seen;
      }
    }

    if (changed) {
      const matrices = instances.instanceMatrix.array as Float32Array;
      const tints = instances.instanceColor.array as Float32Array;
      let front = 0;
      let back = shown;
      for (let i = 0; i < inView.length; i += 1) {
        const at = inView[i] ? front++ : back++;
        for (let k = 0; k < 16; k += 1) matrices[at * 16 + k] = layout.matrices[i * 16 + k];
        for (let k = 0; k < 3; k += 1) tints[at * 3 + k] = layout.tints[i * 3 + k];
      }
      instances.instanceMatrix.needsUpdate = true;
      instances.instanceColor.needsUpdate = true;
    }

    work.fresh = false;
    last.camera = camera;
    last.world.copy(camera.matrixWorld);
    last.projection.copy(camera.projectionMatrix);
    last.shown = shown;
  });
  /* eslint-enable react-hooks/immutability */

  return null;
}
