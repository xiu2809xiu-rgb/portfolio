'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Physics } from '@react-three/rapier';
import * as THREE from 'three';
import { SPAWN } from '@/content/drive-world';
import { Car, FIXED_DT, type CarHandle } from './Car';
import { FollowCamera } from './FollowCamera';
import { Post } from './Post';
import { Sky } from './Sky';
import { World } from './World';
import { ZoneTracker } from './ZoneTracker';
import type { ZoneState } from './zone-state';
import { Beacon } from './Beacon';
import { useDayNight } from './day-night-colours';
import type { DayNight } from './useDayNight';
import { useDriveControls, type DriveInputRef } from './useDriveControls';
import type { EngineAudio } from './engine-audio';
import { qualityById, type QualityId } from './quality';
import { HoldUntilCompiled, WarmEveningLights } from './WarmUp';

/**
 * The drivable world.
 *
 * Deliberately not a copy of a hand-modelled village — there is no low-poly
 * asset library here, and licensing one would cost megabytes for something seen
 * at 45kph. Everything is primitives placed from map data, which ends up the
 * better answer: it reads as an extension of the portfolio rather than as
 * someone else's world with different furniture in it.
 */
export function DriveScene({
  handle,
  clockRef,
  zoneRef,
  onClock,
  vehicleId,
  audio,
  qualityId,
  onContextLost,
  onTierUnsupported,
  onShown,
}: {
  handle: React.RefObject<CarHandle>;
  /* Owned by the client wrapper so the HTML HUD can read them; the HUD lives
     outside the canvas and cannot reach into the scene graph. */
  clockRef: React.RefObject<DayNight>;
  zoneRef: React.RefObject<ZoneState>;
  onClock?: (label: string, daylight: number) => void;
  /** Appearance only — every body shares one suspension model. */
  vehicleId?: string;
  /** Null until the visitor starts the engine; audio needs a user gesture. */
  audio?: EngineAudio | null;
  qualityId?: QualityId;
  /**
   * Called once if the context is lost, so the page can offer a way out.
   * `inBackground` is whether the page was out of sight when it went, or had
   * only just come back: a browser drops a hidden page's context to save
   * memory, which says nothing about whether this GPU can draw the scene.
   */
  onContextLost?: (inBackground: boolean) => void;
  /** Called before the first frame if this GPU cannot draw the tier at all; see onCreated. */
  onTierUnsupported?: () => void;
  /** Called once the world has first been drawn, its shaders compiled; until then the page shows it loading. */
  onShown?: () => void;
}) {
  const input = useDriveControls();
  const quality = qualityById(qualityId);
  const { colours, advance } = useDayNight(clockRef);
  /* Everything but the sky, hidden until its shaders are compiled: see
     HoldUntilCompiled, which shows it itself, a frame before it says so. */
  const world = useRef<THREE.Group>(null);
  const [shown, setShown] = useState(false);
  const show = useCallback(() => {
    setShown(true);
    onShown?.();
  }, [onShown]);

  /*
    `?debug` turns on Rapier's collider wireframes and publishes the car handle,
    so the chassis can be inspected from a test script. Tuning a vehicle by
    screenshot alone is guesswork — you cannot see a centre of mass.
  */
  const [debug] = useState(
    () => typeof window !== 'undefined' && new URLSearchParams(location.search).has('debug'),
  );

  /*
    `?shot` is the screenshot harness's flag, kept separate from `?debug` so a
    capture is not covered in collider wireframes.

    It preserves the drawing buffer and publishes the renderer. Both are needed
    because a headless browser has only software WebGL: it will not composite
    this canvas into a page screenshot at all, so the pixels have to be read
    back off the canvas instead — and `preserveDrawingBuffer` is what makes that
    return the frame rather than an empty image.
  */
  const [shot] = useState(
    () => typeof window !== 'undefined' && new URLSearchParams(location.search).has('shot'),
  );

  /*
    `?probe` publishes the renderer WITHOUT preserving the drawing buffer.
    Keeping the buffer alive makes the compositor read it back every frame —
    a real, measurable GPU stall — so a diagnostic that needs `?shot` cannot
    tell you anything about how the page performs for an actual visitor.
  */
  const [probe] = useState(
    () => typeof window !== 'undefined' && new URLSearchParams(location.search).has('probe'),
  );

  useEffect(() => {
    if (!debug) return;
    (window as unknown as { __drive?: unknown }).__drive = handle;
  }, [debug, handle]);

  const publish = (state: { gl: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.Camera }) => {
    if (!shot && !probe) return;
    (window as unknown as { __three?: unknown }).__three = state;
  };

  /* The harness needs to see tour state to assert on it; refs are invisible. */
  useEffect(() => {
    if (!shot && !probe) return;
    const w = window as unknown as { __zone?: unknown; __car?: unknown; __input?: unknown };
    w.__zone = zoneRef;
    w.__car = handle;
    /* The harness drives the camera itself, so it needs to be able to change
       view without a keyboard — and the cockpit only builds itself when the
       cockpit view is selected. */
    w.__input = input;
  }, [shot, probe, zoneRef, handle, input]);

  return (
    <Canvas
      /*
        The tier's shadow type goes to R3F here, not into onCreated. R3F runs
        its configure step again on every render of the Canvas: the reveal once
        Rapier's WASM has loaded, every resize, every re-render of the page. A
        plain `shadows={true}` puts PCFSoftShadowMap back each time, and three
        0.185 swaps that for PCF with a deprecation warning, so the tier's VSM
        lasted a few seconds. An object is assigned onto gl.shadowMap on every
        configure instead, which keeps the type the tier asked for.
      */
      shadows={{ enabled: quality.shadows, type: quality.shadowType }}
      /* Capped: a physics world plus shadows on a 4x-density phone screen is the
         quickest way to turn a toy into a space heater. */
      dpr={[1, quality.dpr]}
      camera={{ position: [0, 6, -14], fov: 55, near: 0.1, far: 400 }}
      /*
        `preserveDrawingBuffer` only under ?debug. Without it the drawing buffer
        is swapped out after compositing, so anything reading the canvas back —
        `toDataURL`, `drawImage` — gets an empty image and a screenshot harness
        cannot tell "rendered black" from "rendered nothing". It costs a buffer
        copy per frame, which is why it is not on for visitors.
      */
      /*
        Browser MSAA is useful only when there is no composer. Post tiers render
        into an off-screen target and use the final SMAA pass instead; the safe
        tier renders straight to the default framebuffer and therefore enables
        native MSAA here.
      */
      gl={{ antialias: !quality.post, powerPreference: quality.power, preserveDrawingBuffer: shot }}
      onCreated={(state) => {
        /*
          No background colour: the sky is a dome now. A clear colour is painted
          by a path that skips tone mapping, so it would sit at a different
          exposure from the entire rest of the world — which is exactly the
          "bright blue sky over black ground" this world had.
        */
        state.scene.background = null;
        /*
          Exponential, not linear. Linear fog has a visible start distance where
          haze switches on; exponential thickens from the camera outward the way
          air actually does, and it is what makes a 160m world feel open.
        */
        state.scene.fog = new THREE.FogExp2('#a9c7e2', 0.006);

        /*
          With no composer there is no pass to tone map at the end, so the curve
          has to go back on the renderer: the same curve at the same exposure.
          The composer's Neutral pass reads the renderer's exposure, which the
          post tiers leave at 1, so this stays at 1 as well; anything else makes
          this tier's colours brighter or darker than the others'. Dropping the
          post chain costs bloom, not colour.
        */
        if (!quality.post) {
          state.gl.toneMapping = THREE.NeutralToneMapping;
          state.gl.toneMappingExposure = 1;
        }

        /*
          Soft shadows and the post chain both draw into half-float targets,
          which a GPU can only do with one of these two extensions. Without
          them three warns once and carries on, and every frame comes out
          black — with the context still alive, so the step down on a lost
          context never comes. The safe tier needs neither, so the page
          rebuilds the scene on it.
        */
        const halfFloat =
          state.gl.extensions.has('EXT_color_buffer_float') ||
          state.gl.extensions.has('EXT_color_buffer_half_float');
        if (!halfFloat && (quality.post || quality.shadowType === THREE.VSMShadowMap)) {
          onTierUnsupported?.();
        }

        publish(state);
      }}
    >
      <Sky colours={colours} advance={advance} onTick={onClock} quality={quality} />

      <group ref={world} visible={shown}>
        {/*
          Fixed timestep, not "vary". The vehicle integrates its own suspension
          against the dt it is handed, so a step that changes length frame to frame
          makes the spring alternately bottom out and launch. 1/60 also makes the
          handling identical on a 60Hz laptop and a 144Hz monitor.
        */}
        <Physics timeStep={FIXED_DT} debug={debug} gravity={[0, -9.81, 0]}>
          <World clock={clockRef} quality={quality} />
          <Car
            input={input}
            spawn={SPAWN}
            handle={handle}
            clock={clockRef}
            vehicleId={vehicleId}
            onScreen={!quality.post}
          />
          <HoldUntilCompiled world={world} onScreen={!quality.post} onReady={show} />
        </Physics>
        <ZoneTracker handle={handle} zoneRef={zoneRef} input={input} />
        <Beacon zoneRef={zoneRef} />
      </group>
      <WarmEveningLights onScreen={!quality.post} clock={clockRef} />

      <EngineSound audio={audio} handle={handle} input={input} />
      <FollowCamera handle={handle} input={input} vehicleId={vehicleId} />
      {quality.post ? <Post shot={shot || probe} /> : null}
      <ContextGuard onLost={onContextLost} />
      <SharedTableRelease />
    </Canvas>
  );
}

/**
 * Feeds the synthesiser from the car, once per frame.
 *
 * Inside the canvas because that is where the input ref and the car handle both
 * live, and because `useFrame` is already the clock everything else here runs
 * on — a second requestAnimationFrame loop for audio would drift against it.
 */
function EngineSound({
  audio,
  handle,
  input,
}: {
  audio?: EngineAudio | null;
  handle: React.RefObject<CarHandle>;
  input: DriveInputRef;
}) {
  useFrame(() => {
    if (!audio) return;
    const car = handle.current;
    audio.update(car?.speedKph ?? 0, input.current.throttle, (car?.grounded ?? 0) === 0);
    audio.horn(input.current.horn);
  });
  return null;
}

/**
 * Notices when the GPU takes the context away.
 *
 * three already calls preventDefault on the lost event, which is what asks the
 * browser to restore — but a driver that has just run out of resources usually
 * cannot, and nothing comes back. The canvas then paints blank white and the
 * HUD carries on over the top of it, which is exactly the state this was
 * reported in: a white page with a working clock on it.
 *
 * There is no rendering trick that recovers from this. The useful thing is to
 * say so, and offer a way back at a cheaper setting.
 *
 * Unless the page was out of sight. A browser takes the context from a page in
 * the background — a phone does when another app comes to the front — to have
 * the memory back, and it may report it as the page comes back into view, so
 * a loss in the moment after that counts as one in the background too.
 */
function ContextGuard({ onLost }: { onLost?: (inBackground: boolean) => void }) {
  const gl = useThree((state) => state.gl);

  useEffect(() => {
    if (!onLost) return;
    const canvas = gl.domElement;
    let backAt = -Infinity;
    const seen = () => {
      if (document.visibilityState === 'visible') backAt = performance.now();
    };
    const handle = () =>
      onLost(document.visibilityState === 'hidden' || performance.now() - backAt < BACK_FROM_HIDDEN_MS);
    document.addEventListener('visibilitychange', seen);
    canvas.addEventListener('webglcontextlost', handle);
    return () => {
      document.removeEventListener('visibilitychange', seen);
      canvas.removeEventListener('webglcontextlost', handle);
    };
  }, [gl, onLost]);

  return null;
}

/** How long after coming back into view a lost context still counts as lost in the background. */
const BACK_FROM_HIDDEN_MS = 1500;

/**
 * Lets go of three's own lookup table for physically based shading when the
 * scene ends.
 *
 * three keeps a single table for the whole page (its DFG_LUT), a small texture
 * every renderer uploads to draw a physically based material, and each leaves a
 * listener on it to free that copy, which holds on to the renderer. Like the
 * trees' and the ground's shared pieces, it kept the renderer of every scene
 * started and left in the same tab in memory. Disposing it frees every
 * renderer's copy and drops the listeners; a renderer still drawing, the home
 * page's avatar for one, uploads it again on its next frame. three gives no way
 * to it but through the uniforms of a material a renderer has drawn, so it is
 * looked up once this scene has drawn.
 */
function SharedTableRelease() {
  const table = useRef<THREE.Texture | null>(null);
  useFrame(({ gl, scene }) => {
    table.current ??= drawnTable(gl, scene);
  });
  useEffect(() => () => table.current?.dispose(), []);
  return null;
}

/** three's table, from the first material in the scene the renderer has drawn with it. */
function drawnTable(gl: THREE.WebGLRenderer, scene: THREE.Scene): THREE.Texture | null {
  let found: THREE.Texture | null = null;
  scene.traverse((object) => {
    if (found || !(object instanceof THREE.Mesh)) return;
    for (const material of [object.material].flat()) {
      if (!gl.properties.has(material)) continue;
      const drawn = gl.properties.get(material) as { uniforms?: { dfgLUT?: { value?: unknown } } };
      const value = drawn.uniforms?.dfgLUT?.value;
      if (value instanceof THREE.Texture) found = value;
    }
  });
  return found;
}
