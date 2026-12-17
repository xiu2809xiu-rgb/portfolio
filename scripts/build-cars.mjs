/**
 * Builds the /drive car bodies, from the Blender script to the files the page loads.
 *
 *   npm run cars:build -- [--only hatch] [--blender <path to blender.exe>]
 *
 * 1. Runs scripts/build-cars.py in Blender, headless. It models each body and
 *    exports one raw GLB per body, plus the lamp positions, into .tmp-cars/.
 *    It also measures every lamp against the body it sits on, and stops the
 *    build if any lens dips into the paint.
 * 2. Optimises each GLB with gltf-transform: the passes _glbopt.mjs uses, then
 *    meshopt compression, which the page's loader already decodes.
 * 3. Names each file after a hash of its contents. /models/ is served as
 *    immutable for a year (vercel.json), so a body that changes has to change
 *    its address too, or returning visitors would keep the old car.
 * 4. Writes src/content/drive-car-models.ts: where each body lives, what it
 *    costs, and where its lamps are, so the headlight beams leave from the
 *    lenses that were modelled rather than from where the old box had them.
 *
 * Blender is looked for at --blender, then $BLENDER, then the default Windows
 * install path.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, flatten, join, meshopt, prune, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const RAW = path.join(ROOT, '.tmp-cars');
const OUT = path.join(ROOT, 'public', 'models', 'cars');
const MANIFEST = path.join(ROOT, 'src', 'content', 'drive-car-models.ts');
const ONLY = flag('only');
const BLENDER =
  flag('blender') ||
  process.env.BLENDER ||
  'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe';

/** The per-body budget the page was promised. */
const BUDGET = { triangles: 12000, bytes: 150 * 1024 };

if (!existsSync(BLENDER)) {
  console.error(`Blender not found at ${BLENDER}. Pass --blender <path> or set BLENDER.`);
  process.exit(1);
}

mkdirSync(RAW, { recursive: true });
mkdirSync(OUT, { recursive: true });

const blenderArgs = [
  '--background',
  '--factory-startup',
  '--python-exit-code',
  '1',
  '--python',
  path.join(ROOT, 'scripts', 'build-cars.py'),
  '--',
  '--out',
  RAW,
  ...(ONLY ? ['--only', ONLY] : []),
];
const run = spawnSync(BLENDER, blenderArgs, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const log = `${run.stdout ?? ''}${run.stderr ?? ''}`;
for (const line of log.split(/\r?\n/)) {
  if (/^built |^checked |Error|Traceback|error:/i.test(line)) console.log(`  blender: ${line}`);
}
if (run.status !== 0 || /Traceback/.test(log)) {
  console.error(log.split(/\r?\n/).slice(-40).join('\n'));
  process.exit(1);
}

const report = JSON.parse(readFileSync(path.join(RAW, 'anchors.json'), 'utf8'));
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

/* Keep what is already in the manifest for bodies not rebuilt this run. */
const previous = existsSync(MANIFEST)
  ? JSON.parse(readFileSync(MANIFEST, 'utf8').match(/\/\* data \*\/([\s\S]*?)\/\* end \*\//)?.[1] ?? '{}')
  : {};
const models = { ...previous };

/*
  The baked ambient occlusion arrives as four 16-bit channels a vertex, one
  grey value four times over. Three 8-bit channels hold it as well, in well
  under half the bytes: it is a multiplier between 0.4 and 1, and 1/255 of
  that is not a step anyone can see.
*/
function compactColours(doc) {
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const colour = prim.getAttribute('COLOR_0');
      if (!colour) continue;
      const count = colour.getCount();
      const array = new Uint8Array(count * 3);
      const element = [];
      for (let i = 0; i < count; i += 1) {
        colour.getElement(i, element);
        for (let k = 0; k < 3; k += 1) array[i * 3 + k] = Math.round(Math.min(1, Math.max(0, element[k])) * 255);
      }
      const compact = doc
        .createAccessor()
        .setType('VEC3')
        .setArray(array)
        .setNormalized(true)
        .setBuffer(colour.getBuffer());
      prim.setAttribute('COLOR_0', compact);
    }
  }
}

/*
  Every part of a body carries a colour per vertex: the baked shading, white
  on the parts left out of the bake. The page multiplies it into the paint,
  trim, black, chrome and cabin materials, so a part without it would come
  out black there, while the box body shown before a model loads still looked
  fine. A body with any part missing it is refused.
*/
function uncoloured(doc) {
  const missing = [];
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      if (!prim.getAttribute('COLOR_0')) missing.push(`${mesh.getName()}/${prim.getMaterial()?.getName() ?? '?'}`);
    }
  }
  return missing;
}

/*
  Every body is optimised and checked before anything is written. One over
  budget or missing its colours leaves public/models/cars and the manifest as
  they were, rather than putting a model that fails in place of a good one.
*/
const built = [];
let refused = false;
for (const [id, info] of Object.entries(report)) {
  const doc = await io.read(path.join(RAW, `${id}.glb`));
  const missing = uncoloured(doc);
  if (missing.length) {
    console.error(`${id}: ${missing.length} parts have no vertex colours: ${missing.join(', ')}`);
    refused = true;
    continue;
  }
  compactColours(doc);
  /*
    No quantize() of its own: meshopt() quantizes as part of compressing.
    Normals keep 10 bits rather than 8, because clear-coated paint shows its
    reflections, and banding in a highlight is the first thing that reads as
    cheap. prune() keeps vertex attributes no texture uses yet: the number
    plates carry texture coordinates for the lettering the page paints on.
    Materials are left out of dedup(): the page finds each slot by its
    material's name, and two slots that happen to share preview values, as
    the high brake lamp and the tail lamps do, would be merged into one.
  */
  await doc.transform(
    dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH, PropertyType.TEXTURE] }),
    flatten(),
    join(),
    weld(),
    prune({ keepAttributes: true }),
    meshopt({ encoder: MeshoptEncoder, level: 'high', quantizePosition: 14, quantizeNormal: 10 }),
  );
  const bytes = await io.writeBinary(doc);
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 8);
  const file = `${id}.${hash}.glb`;

  const triangles = info.triangles;
  const over = triangles > BUDGET.triangles || bytes.byteLength > BUDGET.bytes;
  refused ||= over;
  console.log(
    `${id.padEnd(9)} ${String(triangles).padStart(6)} triangles  ${(bytes.byteLength / 1024).toFixed(1).padStart(6)} KB  ${file}${over ? '  OVER BUDGET' : ''}`,
  );
  built.push({ id, file, bytes, triangles, anchors: info.anchors });
}

if (refused) {
  console.error('nothing written: public/models/cars and the manifest are as they were');
  process.exit(2);
}

for (const { id, file, bytes, triangles, anchors } of built) {
  for (const old of readdirSync(OUT)) {
    if (new RegExp(`^${id}\\.[0-9a-f]{8}\\.glb$`).test(old) && old !== file) rmSync(path.join(OUT, old));
  }
  writeFileSync(path.join(OUT, file), bytes);
  models[id] = {
    url: `/models/cars/${file}`,
    triangles,
    bytes: bytes.byteLength,
    ...anchors,
  };
}

/* To the millimetre, all the way down: arrays, numbers and the objects that hold them. */
const round = (value) => {
  if (Array.isArray(value)) return value.map(round);
  if (typeof value === 'number') return Math.round(value * 1000) / 1000;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, round(inner)]));
  }
  return value;
};
/* One point per line rather than one number per line. */
const data = JSON.stringify(round(models), null, 2).replace(
  /\[\s*(-?[\d.e-]+),\s*(-?[\d.e-]+),\s*(-?[\d.e-]+)\s*\]/g,
  '[$1, $2, $3]',
);

writeFileSync(
  MANIFEST,
  `/**
 * Where each car body's model lives, and where its lamps are.
 *
 * Generated by \`node scripts/build-cars.mjs\` from scripts/build-cars.py — do
 * not edit by hand; change the script and rebuild.
 *
 * Positions are in the car's own space, as in drive-vehicles.ts: +Z is the
 * nose, +Y up. Each is the centre of a modelled lens.
 */

export type Point = readonly [number, number, number];

export interface CarModel {
  readonly url: string;
  readonly triangles: number;
  readonly bytes: number;
  readonly headlamps: readonly Point[];
  readonly taillamps: readonly Point[];
  readonly reverse: readonly Point[];
  /** A high-mount brake lamp, on the bodies that have one: lit only under braking. */
  readonly brake?: readonly Point[];
}

export const carModels: Readonly<Record<string, CarModel>> = /* data */ ${data} /* end */;
`,
);
console.log(`wrote ${path.relative(ROOT, MANIFEST)}`);
