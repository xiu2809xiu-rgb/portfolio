'use client';

import { Suspense, useLayoutEffect, useRef, type RefObject } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { compileNow, meshesUnder, whenReady, type Compiling } from '@/components/drive/compile-ahead';
import { AvatarModel } from './AvatarModel';

/*
  The studio light the avatar is lit by: drei's `studio` preset
  (studio_small_03 from pmndrs/drei-assets), downsampled from 1024x512 to
  256x128 by area average and served from this site.

  The preset was fetched at run time from raw.githack.com, a proxy in front of
  GitHub: 1.6 MB from a third party on every visit, which some networks block,
  and one failed fetch took the whole page down with it. At 0.55 intensity the
  light only fills and tints a rough, mostly matte figure, which reads the map
  through its blurriest levels anyway; at a sixteenth of the pixels it comes to
  about 105 KB and lights the model the same.
*/
const LIGHT_MAP_URL = '/models/studio_small_03_256.hdr';

/*
  How long the light map and the model wait for the driver before they are
  drawn anyway. Drawing then waits on the GPU, so this is only a backstop for
  a driver that never says it has finished; a slow one is waited for, with the
  spinner up and the page free.
*/
const COMPILE_LIMIT_MS = 30000;

interface AvatarSceneProps {
  /** Track name from `avatarClips.ts`. */
  clip: string;
  /** Whether the stage is on screen. Off screen, nothing is drawn. */
  active: boolean;
  /** Whether the model has been shown, so its speech bubble can start. */
  shown: boolean;
  /** Called once a frame has drawn the model. */
  onReady: () => void;
  /** Called if this browser cannot give the page WebGL at all. */
  onUnsupported: () => void;
  /** Called if the browser takes the context back once the scene is up. */
  onLost: () => void;
}

/**
 * The avatar's canvas: camera, lights, light map and the model, nothing else.
 *
 * Loaded on its own, after the page around it is up (AvatarStage). Everything
 * that costs the main thread is either done ahead of the frame that needs it
 * or not done at all:
 *
 *   - No WebGL probe. The real context is the test: if it cannot be made, the
 *     renderer's constructor throws, and that is caught here rather than
 *     making a throwaway context first, which cost up to 0.85 s while the GPU
 *     was busy with the page.
 *   - The light map's filter and the model's shaders are compiled before
 *     anything is drawn with them, without blocking (StudioLight,
 *     RevealWhenCompiled), and three's per-shader error check, a query that
 *     waits on the GPU, is off in production.
 *   - Off screen the frame loop stops, and the context is kept: building it
 *     again each time the hero scrolled back meant compiling every shader
 *     again too.
 */
export function AvatarScene({ clip, active, shown, onReady, onUnsupported, onLost }: AvatarSceneProps) {
  const held = useRef<THREE.Group>(null);
  /** Set once the light map is filtered and in the scene. */
  const lit = useRef(false);

  return (
    <Canvas
      /*
        Full retina. The avatar is the centrepiece and sits in a ~350px box, so
        the extra pixels cost little and are the difference between crisp and
        soft on a high-DPI screen.
      */
      dpr={[1, 2]}
      /*
        PCF by name. `true` or "soft" asks three for PCFSoftShadowMap, which
        three 0.185 replaces with PCF and a deprecation warning on every
        configure; the result was PCF all along.
      */
      shadows="percentage"
      frameloop={active ? 'always' : 'never'}
      gl={async (defaults) => {
        try {
          return new THREE.WebGLRenderer({ ...defaults, antialias: true, alpha: true, powerPreference: 'high-performance' });
        } catch {
          /*
            No WebGL here. Report it and leave the canvas waiting for a
            renderer that never comes: the stage takes the canvas away at
            once, and a rejected promise would only surface as an unhandled
            error in the console.
          */
          onUnsupported();
          return new Promise<never>(() => {});
        }
      }}
      onCreated={({ gl }) => {
        gl.setClearAlpha(0);
        // ACES filmic keeps the lime rim light from clipping to white where it
        // hits the shoulders, and holds detail in the dark trousers.
        gl.toneMappingExposure = 1.15;
        /*
          Three asks the GPU whether each shader compiled, and reads its logs,
          the first time the shader is used: a query that waits for the GPU to
          finish compiling. Worth it while developing, not for visitors.
        */
        gl.debug.checkShaderErrors = process.env.NODE_ENV !== 'production';
      }}
      className="!absolute inset-0"
    >
      <ContextLossWatch onLost={onLost} />

      {/*
        Far enough back, and low enough, that the shoes stay inside the card in
        every clip: at [0, 0.15, 3.1] the soles touched the bottom edge in all
        seven. The headroom above is the speech bubble's, and it grows a little.
      */}
      <PerspectiveCamera makeDefault position={[0, 0.06, 3.5]} fov={38} />

      <ambientLight intensity={0.55} />
      <directionalLight
        position={[3, 4, 3]}
        intensity={2.1}
        castShadow
        /*
          The shadow is only the figure's own (an arm across the body), so
          the shadow camera is fitted to the figure rather than left at
          three's 10 x 10 units. That keeps a texel the size it was at 2048
          with a sixteenth of the pixels to draw each frame. Near and far are
          three's own: the bias below is a fraction of that depth range.
        */
        shadow-mapSize={[512, 512]}
        shadow-camera-left={-1.4}
        shadow-camera-right={1.4}
        shadow-camera-top={1.4}
        shadow-camera-bottom={-1.4}
        shadow-bias={-0.0005}
      />
      {/* Rim lights, kept low and placed behind the shoulders rather than
          above: aimed higher they wash the top of the hair green instead of
          just catching the silhouette edge. */}
      <directionalLight position={[-3, 0.4, -2.5]} intensity={0.75} color="#b4ff39" />
      <directionalLight position={[2.5, 0.2, -3]} intensity={0.4} color="#39ffd8" />
      {/* Soft fill under the chin so the face is not lost in shadow. */}
      <directionalLight position={[0, -1.5, 2]} intensity={0.35} color="#ffffff" />

      <Suspense fallback={null}>
        <StudioLight lit={lit} />
        <group ref={held} visible={false}>
          <AvatarModel clip={clip} thoughts={shown} />
        </group>
        <RevealWhenCompiled target={held} lit={lit} onReady={onReady} />
      </Suspense>
    </Canvas>
  );
}

/**
 * Reports a context the browser takes back while the scene is up (memory
 * pressure, a GPU reset), so the stage can show the still instead.
 *
 * Listened to from inside the canvas, and let go of as the scene unmounts.
 * React Three Fiber forces the context's loss itself half a second after an
 * unmount, to free the GPU, and that loss is the scene leaving, not failing.
 * While the listener stayed for the canvas's whole life, that loss was
 * reported as a failure: with reduced motion switched on and off again in an
 * open page, the card stayed a still with its clip buttons gone until a reload.
 */
function ContextLossWatch({ onLost }: { onLost: () => void }) {
  const gl = useThree((state) => state.gl);

  /* A layout effect, so it is let go of in the same commit that unmounts the scene. */
  useLayoutEffect(() => {
    const canvas = gl.domElement;
    const lost = () => onLost();
    canvas.addEventListener('webglcontextlost', lost);
    return () => canvas.removeEventListener('webglcontextlost', lost);
  }, [gl, onLost]);

  return null;
}

/** The parts of three's PMREMGenerator this reaches into. Not in its types. */
interface FilterInternals {
  _setSize?: (cubeSize: number) => void;
  _allocateTargets?: () => THREE.WebGLRenderTarget;
  _lodMeshes?: THREE.Mesh[];
  _ggxMaterial?: THREE.ShaderMaterial | null;
  _equirectMaterial?: THREE.ShaderMaterial | null;
}

/**
 * The light map, filtered into the form three samples (PMREM) and set as the
 * scene's environment, with `lit` set once it is.
 *
 * Done here rather than by the renderer the first time a material meets the
 * map, and without waiting on the GPU. Filtering compiles three's GGX shader,
 * a long importance-sampling loop: three compiles it and draws with it at once,
 * and the page waited about 0.8 s on a desktop GPU for the driver to finish.
 * Here the filter's two shaders are made and handed to the driver first, as
 * three would make them (its own targets, an off-screen pass, no lights), and
 * the map is filtered once they report ready.
 *
 * That reaches into PMREMGenerator's private parts, so each is checked first;
 * if a three update has moved any of them, the map is filtered the plain way,
 * which only costs the wait again.
 *
 * The filtered map's texture goes into the scene at once, before it holds
 * anything, so that the model's shaders compile for it in the meantime.
 * `studio` has broader, softer sources than `city`, which reads better on skin
 * than city's hard window reflections.
 */
function StudioLight({ lit }: { lit: RefObject<boolean> }) {
  const map = useLoader(HDRLoader, LIGHT_MAP_URL);
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);

  /* Filling in the scene's environment and the flag the reveal waits on is what this is for. */
  /* eslint-disable react-hooks/immutability */
  useLayoutEffect(() => {
    map.mapping = THREE.EquirectangularReflectionMapping;
    const generator = new THREE.PMREMGenerator(gl);
    const filter = generator as unknown as FilterInternals;
    let compiling: Compiling | null = null;
    let target: THREE.WebGLRenderTarget | null = null;
    let filtered = false;

    const finish = () => {
      target = generator.fromEquirectangular(map, target);
      generator.dispose();
      filtered = true;
      scene.environment = target.texture;
      scene.environmentIntensity = 0.55;
      lit.current = true;
    };

    try {
      if (typeof filter._setSize !== 'function' || typeof filter._allocateTargets !== 'function') {
        throw new Error('PMREMGenerator has changed');
      }
      filter._setSize(map.image.width / 4);
      target = filter._allocateTargets();
      generator.compileEquirectangularShader();
      const meshes = filter._lodMeshes;
      const ggx = filter._ggxMaterial;
      const equirect = filter._equirectMaterial;
      if (!meshes || meshes.length < 2 || !(ggx instanceof THREE.ShaderMaterial) || !(equirect instanceof THREE.ShaderMaterial)) {
        throw new Error('PMREMGenerator has changed');
      }
      scene.environment = target.texture;
      scene.environmentIntensity = 0.55;
      const programs = compileNow(
        gl,
        new THREE.Scene(),
        new THREE.OrthographicCamera(),
        [new THREE.Mesh(meshes[0].geometry, equirect), new THREE.Mesh(meshes[1].geometry, ggx)],
        false,
      );
      compiling = whenReady(programs, COMPILE_LIMIT_MS);
      void compiling.ready.then((go) => go && finish());
    } catch {
      target?.dispose();
      target = null;
      finish();
    }

    return () => {
      compiling?.cancel();
      if (!filtered) generator.dispose();
      scene.environment = null;
      lit.current = false;
      target?.dispose();
    };
  }, [map, gl, scene, lit]);
  /* eslint-enable react-hooks/immutability */

  return null;
}

/**
 * Holds the model back until its shaders are compiled, then shows it.
 *
 * The model's first frame used to compile its shaders there and then, and the
 * page waited on the GPU driver for all of them: 1.2 to 3.6 seconds of frozen
 * main thread on a desktop with a cold shader cache. Now the model's group
 * starts hidden; one frame is drawn first, so the camera and the lights are
 * set up as the model will be drawn with them; then its shaders are handed to
 * the driver all at once (compile-ahead.ts) and asked after every few
 * milliseconds until they are done. Where the browser offers
 * KHR_parallel_shader_compile the driver compiles them on threads of its own
 * while the page goes on; without it the first draw waits, as it always did.
 *
 * Meanwhile its textures go up to the GPU, one a frame, as each is a few tens
 * of milliseconds. Once those, the shaders and the light map (`lit`) are all
 * done, the group is shown, and `onReady` comes once a frame has drawn it.
 */
function RevealWhenCompiled({
  target,
  lit,
  onReady,
}: {
  target: RefObject<THREE.Group | null>;
  lit: RefObject<boolean>;
  onReady: () => void;
}) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const job = useRef<{
    frames: number;
    compiling: Compiling | null;
    compiled: boolean;
    textures: THREE.Texture[];
    until: number;
    step: 'held' | 'compiling' | 'drawing' | 'ready';
  }>({ frames: 0, compiling: null, compiled: false, textures: [], until: 0, step: 'held' });

  useLayoutEffect(() => {
    const state = job.current;
    return () => state.compiling?.cancel();
  }, []);

  /* Showing the group is what this is for. */
  /* eslint-disable react-hooks/immutability */
  useFrame(() => {
    const state = job.current;
    const group = target.current;
    if (!group) return;
    if (state.step === 'drawing') {
      state.step = 'ready';
      onReady();
      return;
    }
    if (state.step === 'compiling') {
      const texture = state.textures.shift();
      if (texture) gl.initTexture(texture);
      const done = state.compiled && state.textures.length === 0 && lit.current;
      if (done || performance.now() > state.until) {
        /* This frame draws it. */
        group.visible = true;
        state.step = 'drawing';
      }
      return;
    }
    if (state.step !== 'held') return;
    state.frames += 1;
    /* The light map's texture has to be in the scene before the model's shaders are made for it. */
    if (state.frames < 2 || !scene.environment) return;

    state.until = performance.now() + COMPILE_LIMIT_MS;
    const meshes = meshesUnder(group);
    const textures = new Set<THREE.Texture>();
    for (const mesh of meshes) {
      for (const material of [(mesh as THREE.Mesh).material].flat()) {
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
      }
    }
    state.textures = [...textures];
    /* Shown for the compile itself, so that it counts as drawn. */
    group.visible = true;
    try {
      state.compiling = whenReady(compileNow(gl, scene, camera, meshes, true), COMPILE_LIMIT_MS);
    } catch {
      /* Shown without it, then; the first frame compiles what it needs. */
      state.compiling = { ready: Promise.resolve(true), cancel: () => {} };
    } finally {
      group.visible = false;
    }
    state.step = 'compiling';
    void state.compiling.ready.then((go) => {
      if (go) state.compiled = true;
    });
  });
  /* eslint-enable react-hooks/immutability */

  return null;
}
