/**
 * Visual harness for /drive.
 *
 * Two things make this awkward, and both are the headless browser's fault
 * rather than the scene's:
 *
 *  1. Playwright's page screenshot will not composite this WebGL canvas — it
 *     comes back white. Reading the canvas back with `drawImage`/`toDataURL`
 *     does work, which is why ?debug turns on `preserveDrawingBuffer`.
 *  2. Under `next dev` the context is lost a few seconds in. That one turned
 *     out not to be the browser: StrictMode mounts the canvas twice, and R3F's
 *     delayed teardown of the first mount calls forceContextLoss on the context
 *     the second mount is still using. Against a production build
 *     (`next start`) with --gpu it holds, and the car arms and settles.
 *
 * Hence the shape: poll until the first frame lands, then — inside that window
 * — place the camera and force a synchronous render for each view, reading the
 * pixels back immediately. No driving required, and any viewpoint is reachable.
 * The composer is called directly; the R3F loop does not run between placing
 * the camera and reading the pixels.
 *
 *   node scripts/_driveshot.mjs <out-dir> [tag] [options]
 *
 *   --base=<url>      Server to shoot. Default http://localhost:3000.
 *   --car=<id>        Pick a body on the start card first: hatch, van, roadster, pickup.
 *   --set=car         Views of the car itself — chase, front, three-quarters, side,
 *                     rear, cockpit — instead of the tour of the world.
 *   --night           Hold the clock at midnight, for the lamps and headlights.
 *   --gpu             Ask for the real GPU (ANGLE on Direct3D 11). With a
 *                     production build the context then holds long enough for
 *                     the car to arm, drop onto its springs and settle before
 *                     anything is shot, so the pictures show the ride height a
 *                     visitor sees rather than wheels hanging at full droop
 *                     under a car still floating at the spawn point.
 *   --channel=chrome  Use the installed Google Chrome instead of Playwright's
 *                     own build, for when that build is not downloaded.
 *   --block-models    Refuse every car model request, to see the box body the
 *                     page falls back on. The output lists the model files the
 *                     page asked for either way: only the chosen car's should
 *                     ever be fetched.
 *   --quality=<id>    Graphics tier: high, balanced or safe. Written to the
 *                     page's own localStorage key before it loads, so the start
 *                     card comes up with that tier chosen, as it would for a
 *                     returning visitor. Without it the page's default applies.
 *                     The output reports the tier, tone mapping and shadow type
 *                     the renderer actually ended up with.
 *   --time=<t>        Hold the clock at t, 0 to 1 (0 midnight, 0.5 noon), in the
 *                     scrubber's steps of 0.005. --night is --time=0.02.
 *   --state=<s>       With --set=car: brake (brake held) or reverse (reverse
 *                     held, so the car creeps back) while the outside views are
 *                     shot, for the brake and reverse lamps.
 *   --views=<a,b>     With --set=car: only these views, from the six above,
 *                     cockpit, and two more — rear-close, and wheel, a side-on
 *                     close-up of the near front wheel.
 *   --spin=<kph,...>  With --set=car: the wheel strobe test. For each speed the
 *                     page is told the car is doing that speed, and the near
 *                     front wheel is shot side-on for ten consecutive frames of
 *                     a 60Hz display, turned between frames by exactly what
 *                     that speed turns it. One strip per speed, plus the spoke
 *                     contrast and the rotation the eye would read from frame
 *                     to frame (negative: the spokes seem to turn backwards).
 *   --drive[=<s>]     With --set=car, last: drive off for real. Holds the
 *                     throttle for s seconds (default 3), then the brake,
 *                     shooting the frame the page drew and the car from the
 *                     side and from behind at each point, with the speed.
 *                     The car starts on the plaza facing the WORK letters,
 *                     so much past three seconds it reaches them.
 */
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const positional = args.filter((a) => !a.startsWith('--'));
const flag = (name) => {
  const hit = args.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return null;
  return hit.includes('=') ? hit.slice(hit.indexOf('=') + 1) : true;
};

const OUT = positional[0];
const TAG = positional[1] || 'shot';
const BASE = flag('base') || 'http://localhost:3000';
const CAR = flag('car');
const SET = flag('set') || 'world';
const NIGHT = !!flag('night');
const GPU = !!flag('gpu');
const CHANNEL = flag('channel');
const BLOCK_MODELS = !!flag('block-models');
const QUALITY = flag('quality');
const TIERS = ['high', 'balanced', 'safe'];
if (QUALITY !== null && !TIERS.includes(QUALITY)) {
  console.log(JSON.stringify({ ok: false, reason: `--quality must be one of ${TIERS.join(', ')}` }));
  process.exit(1);
}
const TIME = NIGHT ? '0.02' : flag('time');
const STATE = flag('state');
const ONLY = typeof flag('views') === 'string' ? flag('views').split(',') : null;
const SPIN = typeof flag('spin') === 'string' ? flag('spin').split(',').map(Number) : [];
const DRIVE = flag('drive') ? (flag('drive') === true ? 3 : Number(flag('drive'))) : 0;

/** [name, camera position, look-at target] in world space. */
const WORLD_VIEWS = [
  ['chase', [0, 4.2, -18], [0, 1.2, -4]],
  ['plaza-high', [0, 34, -46], [0, 0, 6]],
  ['ring', [44, 9, -44], [8, 0, -6]],
  ['gate', [0, 6, -74], [0, 4, -52]],
  ['treeline', [58, 5, 20], [24, 2, 6]],
  ['aerial', [0, 130, -95], [0, 0, 0]],
];

/*
  [name, camera, look-at, fov] in the CAR's own space: +Z is the nose, +Y up.
  Chase and front are where FollowCamera puts them (8.5 behind and 3.6 up,
  looking 4 ahead; 9.5 ahead and 2.2 up, looking back at the body). The rest
  are the angles a person walking round the car would judge it from. The
  cockpit view is built from the car's own eye position, below.
*/
const CAR_VIEWS = [
  ['chase', [0, 3.6, -8.5], [0, 0, 4], 55],
  ['front', [0, 2.2, 9.5], [0, 0.4, 0], 55],
  ['three-quarter', [4.6, 1.5, 5.4], [0, 0.05, 0.15], 40],
  ['side', [7.2, 0.9, 0], [0, 0.05, 0], 36],
  ['rear', [-4.4, 1.9, -5.6], [0, 0.1, -0.2], 40],
  ['close', [2.3, 0.9, 3.1], [0.55, -0.05, 1.1], 45],
];
/* Only on request, through --views. The wheel view is square on to the near
   front wheel's hub at ride height; --spin shoots from it too. */
const EXTRA_VIEWS = [
  ['rear-close', [-2.0, 0.9, -3.6], [-0.2, -0.05, -1.4], 40],
  ['wheel', [2.9, -0.5, 1.22], [0.86, -0.5, 1.22], 28],
];
const OUTSIDE = (ONLY
  ? [...CAR_VIEWS, ...EXTRA_VIEWS].filter(([name]) => ONLY.includes(name))
  : CAR_VIEWS);
const COCKPIT = !ONLY || ONLY.includes('cockpit');

const launch = { headless: true };
if (CHANNEL) launch.channel = CHANNEL;
if (GPU) launch.args = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];

const browser = await chromium.launch(launch);
const page = await browser.newPage({ viewport: { width: 1280, height: 760 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
const models = [];
await page.route('**/models/cars/**', (route) => {
  models.push(new URL(route.request().url()).pathname);
  return BLOCK_MODELS ? route.abort() : route.continue();
});
if (QUALITY) {
  /* The key quality.ts reads on load; the start card then shows it chosen. */
  await page.addInitScript((tier) => {
    try {
      window.localStorage.setItem('drive:quality', tier);
    } catch {
      /* storage unavailable */
    }
  }, QUALITY);
}

await page.goto(`${BASE}/drive?shot`, { waitUntil: 'domcontentloaded', timeout: 240000 });
await page.waitForTimeout(2000);
if (CAR) {
  const names = { hatch: 'The hatch', van: 'The van', roadster: 'The roadster', pickup: 'The pickup' };
  await page.getByRole('button', { name: names[CAR] ?? CAR, exact: true }).click();
}
await page.getByRole('button', { name: /start engine/i }).click();

if (TIME !== null) {
  /* The HUD's time scrubber holds the clock wherever it is set, until it loses
     focus. Setting it through the native setter is what React's onChange hears. */
  await page.waitForSelector('input[type=range]', { timeout: 60000 });
  await page.evaluate((t) => {
    const el = document.querySelector('input[type=range]');
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(el, t);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }, String(TIME));
}

/* Wait for the first real frame, with the world in it: the scene holds the
   world back while its shaders compile, and flags the scene until it is
   shown (WarmUp.tsx). */
let alive = false;
for (let i = 0; i < 90; i += 1) {
  await page.waitForTimeout(120);
  alive = await page.evaluate(() => {
    const t = window.__three;
    if (!t) return false;
    const gl = t.gl.getContext();
    return !gl.isContextLost() && (t.gl.info.render.calls > 0 || !!t.composer) && t.scene.userData.held !== true;
  });
  if (alive) break;
}
if (!alive) {
  console.log(JSON.stringify({ ok: false, reason: 'never rendered', errors }));
  await browser.close();
  process.exit(1);
}

if (SET === 'car') {
  /* Whatever body is being judged has to be the one on screen, not the box
     stand-in that holds its place while the model downloads. */
  for (let i = 0; i < 150; i += 1) {
    const ready = await page.evaluate(() => {
      const car = window.__three?.scene.getObjectByName('car');
      const body = car?.getObjectByName('car-body');
      return !body || body.userData.ready !== false;
    });
    if (ready) break;
    await page.waitForTimeout(100);
  }
  if (GPU) {
    /* Armed, on all four wheels, and no longer bouncing — three readings in a
       row, because a spring passing through rest is momentarily still too. */
    let still = 0;
    for (let i = 0; i < 120 && still < 3; i += 1) {
      await page.waitForTimeout(150);
      const settled = await page.evaluate(() => {
        const body = window.__car?.current?.body;
        if (!body) return false;
        const v = body.linvel();
        return window.__car.current.grounded === 4 && Math.hypot(v.x, v.y, v.z) < 0.15;
      });
      still = settled ? still + 1 : 0;
    }
  }
}

/*
  One page call per batch of views, so nothing runs between placing the camera
  and reading the pixels back. The R3F loop is not involved; the composer is
  called directly. Returns the shots and what state the car was in.
*/
const shoot = (batch) =>
  page.evaluate(
    ({ set, worldViews, carViews, batch }) => {
      const t = window.__three;
      const composer = t.composer || window.__composer;
      const THREE_Vector3 = t.camera.position.constructor;
      const out = [];
      const car = t.scene.getObjectByName('car');
      const cockpit = car?.getObjectByName('cockpit');
      const armed = !!window.__car?.current?.body;

      /*
        A car that never armed — software WebGL rarely holds the context that
        long — is still floating at the spawn point with its wheels at full
        droop. Shoot it at the ride height it settles to instead: the springs
        compress by a quarter of their travel, 0.11m, so the body comes down by
        that much and the wheels come up by it.
      */
      if (car && !armed && !car.userData.posed) {
        car.userData.posed = true;
        car.position.y -= 0.11;
        for (const child of car.children) {
          if (Math.abs(Math.abs(child.position.x) - 0.86) < 0.01 && Math.abs(Math.abs(child.position.z) - 1.22) < 0.01) {
            child.position.y += 0.11;
          }
        }
      }

      const views = [];
      if (set === 'car' && car) {
        car.updateMatrixWorld(true);
        const toWorld = (p) => new THREE_Vector3(p[0], p[1], p[2]).applyMatrix4(car.matrixWorld);
        if (batch === 'outside') {
          for (const [name, pos, look, fov] of carViews) {
            views.push({ name, pos: toWorld(pos), look: toWorld(look), fov, cockpit: false });
          }
        } else {
          /* The cockpit group is placed at the driver's eye, so its position is
             the per-vehicle eye point FollowCamera uses. */
          const eye = cockpit?.position.toArray();
          if (eye) {
            views.push({
              name: 'cockpit',
              pos: toWorld(eye),
              look: toWorld([eye[0], eye[1] - 0.9, eye[2] + 12]),
              fov: 68,
              cockpit: true,
            });
          }
        }
      } else {
        for (const [name, pos, look] of worldViews) {
          views.push({ name, pos: new THREE_Vector3(...pos), look: new THREE_Vector3(...look), fov: null, cockpit: false });
        }
      }

      const baseFov = t.camera.fov;
      for (const view of views) {
        try {
          if (cockpit) cockpit.visible = view.cockpit;
          t.camera.position.copy(view.pos);
          t.camera.lookAt(view.look);
          if (view.fov) t.camera.fov = view.fov;
          t.camera.updateProjectionMatrix();
          t.camera.updateMatrixWorld();
          /* Through the composer when there is one — otherwise the capture would
             miss bloom and the tone curve, i.e. most of what is being checked.
             Without it, clear first: a mounted composer turns autoClear off. */
          if (composer) composer.render(0);
          else {
            t.gl.setRenderTarget(null);
            t.gl.clear();
            t.gl.render(t.scene, t.camera);
          }
          out.push({ name: view.name, url: t.gl.domElement.toDataURL('image/png'), lost: t.gl.getContext().isContextLost() });
        } catch (e) {
          out.push({ name: view.name, err: String(e).slice(0, 120) });
        }
      }
      t.camera.fov = baseFov;
      t.camera.updateProjectionMatrix();
      const i = t.gl.info.render;
      return {
        out,
        armed,
        composer: !!composer,
        stats: { calls: i.calls, triangles: i.triangles, programs: t.gl.info.programs?.length },
        renderer: {
          quality: window.localStorage.getItem('drive:quality'),
          toneMapping: t.gl.toneMapping,
          exposure: t.gl.toneMappingExposure,
          shadowType: t.gl.shadowMap.type,
        },
      };
    },
    { set: SET, worldViews: WORLD_VIEWS, carViews: OUTSIDE, batch },
  );

/* Brake or reverse held while the outside views are shot. The body reads the
   input every frame, so a few frames have to run before the lamps follow. */
if (SET === 'car' && STATE === 'brake') {
  await page.evaluate(() => {
    if (window.__input) window.__input.current.brake = true;
  });
  await page.waitForTimeout(300);
} else if (SET === 'car' && STATE === 'reverse') {
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(600);
}
const frames = await shoot('outside');
if (STATE === 'brake') {
  await page.evaluate(() => {
    if (window.__input) window.__input.current.brake = false;
  });
} else if (STATE === 'reverse') {
  await page.keyboard.up('KeyS');
}
if (SET === 'car' && COCKPIT) {
  /* The cockpit view is the one the car itself has to react to — the body
     knows which view is selected — so select it and let a few frames run
     before shooting from the driver's eye. */
  await page.evaluate(() => {
    if (window.__input) window.__input.current.view = 1;
  });
  await page.waitForTimeout(400);
  const inside = await shoot('inside');
  frames.out.push(...inside.out);
  await page.evaluate(() => {
    if (window.__input) window.__input.current.view = 0;
  });
}

/*
  The strobe test. Spokes seen at a fixed frame rate alias: at 60km/h a
  five-spoke wheel turns 47 degrees a frame, 25 short of the next spoke, and
  the eye reads that as 25 degrees backwards. The page is told the speed (so
  whatever it draws for a fast wheel is drawn), the car itself stays parked,
  and each frame turns the wheels by one sixtieth of a second at that speed.
  The rotation the eye would pick is the shift that best lines up the spoke
  pattern on a ring round the hub between one frame and the next, within half
  a spoke either way; the contrast is how much pattern there is to line up.
*/
const spins = [];
if (SET === 'car' && SPIN.length) {
  const wheelView = EXTRA_VIEWS.find(([name]) => name === 'wheel');
  const spokes = { van: 6, pickup: 6 }[CAR] ?? 5;
  const setSpeed = (kph) =>
    page.evaluate((kph) => {
      const handle = window.__car.current;
      if (kph === null) {
        Object.defineProperty(handle, 'speedKph', { configurable: true, writable: true, enumerable: true, value: 0 });
      } else {
        Object.defineProperty(handle, 'speedKph', { configurable: true, enumerable: true, get: () => kph, set: () => {} });
      }
    }, kph);
  /* Frames of the near front wheel, each turned forward by `turns` degrees
     from where the wheel stands; the rings sampled round the hub; a strip. */
  const roll = (turns) =>
    page.evaluate(
      ({ turns, view, spokes }) => {
        const t = window.__three;
        const composer = t.composer || window.__composer;
        const V3 = t.camera.position.constructor;
        const car = t.scene.getObjectByName('car');
        car.updateMatrixWorld(true);
        const toWorld = (p) => new V3(p[0], p[1], p[2]).applyMatrix4(car.matrixWorld);
        const wheels = car.children.filter(
          (c) => Math.abs(Math.abs(c.position.x) - 0.86) < 0.01 && Math.abs(Math.abs(c.position.z) - 1.22) < 0.01,
        );
        const start = wheels.map((w) => w.rotation.x);
        const [, pos, look, fov] = view;
        const canvas = t.gl.domElement;
        const size = Math.round(canvas.height * 0.62);
        const crop = document.createElement('canvas');
        crop.width = size;
        crop.height = size;
        const ctx = crop.getContext('2d', { willReadFrequently: true });
        const strip = document.createElement('canvas');
        strip.width = size * turns.length;
        strip.height = size;
        const sctx = strip.getContext('2d');
        /* The hub sits at the image centre; its radius on screen, from the lens. */
        const distance = Math.hypot(pos[0] - look[0], pos[1] - look[1], pos[2] - look[2]);
        const pxPerMetre = canvas.height / 2 / (distance * Math.tan((fov * Math.PI) / 360));
        const RADII = [0.1, 0.15, 0.2];
        const ring = (data, radius) => {
          const out = [];
          for (let i = 0; i < 360; i += 1) {
            const a = (i * Math.PI) / 180;
            const x = Math.round(size / 2 + Math.cos(a) * radius * pxPerMetre);
            const y = Math.round(size / 2 + Math.sin(a) * radius * pxPerMetre);
            const k = (y * size + x) * 4;
            out.push(0.2126 * data[k] + 0.7152 * data[k + 1] + 0.0722 * data[k + 2]);
          }
          return out;
        };
        const profiles = [];
        turns.forEach((deg, f) => {
          /* Forward is a falling rotation.x: Car.tsx sets it to -spin. */
          wheels.forEach((w, i) => {
            w.rotation.x = start[i] - (deg * Math.PI) / 180;
          });
          t.camera.position.copy(toWorld(pos));
          t.camera.lookAt(toWorld(look));
          t.camera.fov = fov;
          t.camera.updateProjectionMatrix();
          t.camera.updateMatrixWorld();
          if (composer) composer.render(0);
          else {
            t.gl.setRenderTarget(null);
            t.gl.clear();
            t.gl.render(t.scene, t.camera);
          }
          ctx.drawImage(canvas, (canvas.width - size) / 2, (canvas.height - size) / 2, size, size, 0, 0, size, size);
          sctx.drawImage(crop, f * size, 0);
          const data = ctx.getImageData(0, 0, size, size).data;
          profiles.push(RADII.map((r) => ring(data, r)));
        });
        wheels.forEach((w, i) => {
          w.rotation.x = start[i];
        });
        const std = (a) => {
          const m = a.reduce((s, v) => s + v, 0) / a.length;
          return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / a.length);
        };
        /* The circular shift that best lines up each frame with the one before,
           within half a spoke either way: what the eye would take for motion. */
        const half = Math.floor(180 / spokes);
        const shifts = [];
        for (let f = 1; f < turns.length; f += 1) {
          let best = 0;
          let bestErr = Infinity;
          for (let s = -half; s <= half; s += 1) {
            let err = 0;
            for (let r = 0; r < RADII.length; r += 1) {
              const a = profiles[f - 1][r];
              const b = profiles[f][r];
              for (let i = 0; i < 360; i += 1) err += (a[i] - b[(i + s + 360) % 360]) ** 2;
            }
            if (err < bestErr) {
              bestErr = err;
              best = s;
            }
          }
          shifts.push(best);
        }
        return {
          contrast: RADII.map((_, r) => +(profiles.reduce((s, p) => s + std(p[r]), 0) / profiles.length).toFixed(1)),
          shifts,
          url: strip.toDataURL('image/png'),
        };
      },
      { turns, view: wheelView, spokes },
    );

  /* Which way forward turns the pattern on screen: a few degrees, standing still. */
  await setSpeed(null);
  await page.waitForTimeout(300);
  const calibration = await roll([0, 4]);
  const forward = Math.sign(calibration.shifts[0]) || 1;
  for (const kph of SPIN) {
    await setSpeed(kph);
    await page.waitForTimeout(400);
    const perFrame = ((kph / 3.6 / 0.34 / 60) * 180) / Math.PI;
    const run = await roll(Array.from({ length: 10 }, (_, f) => f * perFrame));
    writeFileSync(`${OUT}/${TAG}-spin-${kph}.png`, Buffer.from(run.url.split(',')[1], 'base64'));
    spins.push({
      kph,
      truePerFrame: +perFrame.toFixed(1),
      /* Positive is forward; a run of negatives is a wheel seen turning backwards. */
      seen: run.shifts.map((s) => s * forward),
      contrast: run.contrast,
    });
  }
  await setSpeed(null);
}

/*
  A real drive, after everything parked has been shot. Throttle, then brake:
  at each point the frame the page itself drew (the chase camera), and the car
  from the side and from behind, rendered at that same instant.
*/
const drives = [];
if (SET === 'car' && DRIVE > 0) {
  const moment = (name) =>
    page.evaluate(
      ({ name, views }) => {
        const t = window.__three;
        const composer = t.composer || window.__composer;
        const V3 = t.camera.position.constructor;
        const car = t.scene.getObjectByName('car');
        /* The page's own frame first, before the camera is moved. */
        const shots = [{ name: `${name}-live`, url: t.gl.domElement.toDataURL('image/png') }];
        const camera = t.camera.clone();
        car.updateMatrixWorld(true);
        const toWorld = (p) => new V3(p[0], p[1], p[2]).applyMatrix4(car.matrixWorld);
        for (const [view, pos, look, fov] of views) {
          t.camera.position.copy(toWorld(pos));
          t.camera.lookAt(toWorld(look));
          t.camera.fov = fov;
          t.camera.updateProjectionMatrix();
          t.camera.updateMatrixWorld();
          if (composer) composer.render(0);
          else {
            t.gl.setRenderTarget(null);
            t.gl.clear();
            t.gl.render(t.scene, t.camera);
          }
          shots.push({ name: `${name}-${view}`, url: t.gl.domElement.toDataURL('image/png') });
        }
        t.camera.copy(camera);
        t.camera.updateProjectionMatrix();
        return { kph: +(window.__car.current.speedKph ?? 0).toFixed(1), shots };
      },
      { name, views: CAR_VIEWS.filter(([view]) => view === 'side' || view === 'rear') },
    );
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(DRIVE * 1000);
  const moving = await moment('drive');
  await page.keyboard.up('KeyW');
  await page.keyboard.down('Space');
  await page.waitForTimeout(500);
  const braking = await moment('brake');
  await page.keyboard.up('Space');
  for (const { kph, shots } of [moving, braking]) {
    for (const shot of shots) frames.out.push(shot);
    drives.push({ at: shots[0].name.split('-')[0], kph });
  }
}

let saved = 0;
for (const f of frames.out) {
  if (!f.url) { console.log('  ', f.name, 'FAILED', f.err || ''); continue; }
  if (f.lost) console.log('  ', f.name, 'context lost while shooting');
  writeFileSync(`${OUT}/${TAG}-${f.name}.png`, Buffer.from(f.url.split(',')[1], 'base64'));
  saved += 1;
}
console.log(
  JSON.stringify({
    ok: true,
    saved,
    armed: frames.armed,
    composer: frames.composer,
    renderer: frames.renderer,
    models,
    stats: frames.stats,
    ...(spins.length ? { spins } : {}),
    ...(drives.length ? { drives } : {}),
    errors: errors.slice(0, 3),
  }),
);
await browser.close();
