'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  CuboidCollider,
  RigidBody,
  useBeforePhysicsStep,
  useRapier,
  type ContactForcePayload,
  type RapierCollider,
  type RapierRigidBody,
} from '@react-three/rapier';
import { vehicleById, type Vehicle } from '@/content/drive-vehicles';
import { CarBody } from './CarBody';
import { Cockpit } from './Cockpit';
import { useWheelLook, Wheel } from './Wheel';
import type { DriveInputRef } from './useDriveControls';
import type { DayNight } from './useDayNight';
import type { CarHandle, SightLine } from './car-handle';
import { CHASSIS, WHEEL } from './car-dimensions';

/* Defined in a leaf module, so the page can hold a handle without loading the
   car, and still importable from here. */
export { liveBody, type CarHandle } from './car-handle';

/**
 * The physics step, shared with `<Physics timeStep>`.
 *
 * Never read from `world.timestep` inside a step callback: the binding assigns
 * that after running beforeStep callbacks, so a read there returns the previous
 * step's value.
 */
export const FIXED_DT = 1 / 60;

/* ── The car ───────────────────────────────────────────────────────────────
   A spring-and-tyre model written here rather than handed to Rapier's raycast
   vehicle controller, which absorbed better than 90% of the drive whenever its
   wheels were loaded — a 3000N.s impulse that should have produced 10 m/s gave
   0.26. The same impulse on the same body in mid-air gave 9.95, so the chassis
   was never the problem.

   Everything below is SI and sized against the 400kg chassis, which means the
   numbers can be reasoned about rather than swept: static compression is
   CORNER_LOAD / STIFFNESS, peak cornering is GRIP * g, and the car tips at its
   static stability factor.                                                   */

const MASS = 400;
const GRAVITY = 9.81;
const CORNER_LOAD = (MASS * GRAVITY) / 4;

/* In a leaf module, so the body can read the wheel layout without importing
   this file, which renders it. */
export { CHASSIS, WHEEL };

const REST_LENGTH = 0.45;
/** Static compression lands at CORNER_LOAD / STIFFNESS = 0.11m, a quarter of travel. */
const STIFFNESS = 9000;
/** Roughly 0.4 of critical for a 100kg corner: firm, and settles in one bounce. */
const DAMPING = 800;
const MAX_SUSPENSION_FORCE = CORNER_LOAD * 6;

/*
  Peak lateral acceleration is GRIP * g. The body tips at its static stability
  factor — half track over centre-of-mass height — which is about 1.39 here.
  Grip sits below that on purpose, so the tyres let go before the car does.
*/
const GRIP = 1.15;
/** Share of a wheel's sideways velocity cancelled per step. Rear lower, so it slides. */
const LATERAL_BITE = { front: 0.62, rear: 0.5 };

const ENGINE_FORCE = MASS * GRAVITY * 0.5;
const REVERSE_FORCE = ENGINE_FORCE * 0.55;
const BRAKE_FORCE = MASS * GRAVITY * 1.1;

/*
  Space is a handbrake: the rear wheels only, pulled harder than either can
  hold, so they slide; and while it is held the rear tyres keep a third of
  their sideways bite and HANDBRAKE_GRIP of their grip. In a corner the tail
  comes round, which is what a handbrake is for. It was a brake on all four
  wheels, which stopped the car dead straight from any speed and never let
  it slide at all.

  It is the grip that lets the tail go, as a tyre sliding over the road
  holds less than one rolling on it. With the bite alone the tail came out
  by 19 degrees at most, against 14 under the old brake.

  Straight on, both rear wheels slide alike and nothing turns the car, so it
  still stops in a straight line, if later.
*/
const HANDBRAKE_FORCE = BRAKE_FORCE * 0.5;
const HANDBRAKE_BITE = LATERAL_BITE.rear / 3;
/** The share of their grip the rear tyres keep while the handbrake holds them. */
const HANDBRAKE_GRIP = 0.6;

/*
  S, and the brake pedal on a touch screen, are the brakes: on all four
  wheels while the car is still rolling the other way, and reverse only once
  it has all but stopped; W the same, rolling backwards. They used to be
  reverse thrust from the start, which took 18-24 m to stop the car from
  50 kph, and once Space became a handbrake there was nothing stronger.
*/
const SERVICE_BRAKE_FORCE = BRAKE_FORCE;
/** Below this speed, in metres a second, the pedal stops braking and drives the other way. */
const SERVICE_BRAKE_UNTIL = 1;

/** Below this speed, in metres a second, the brakes ease off, or at rest they would rock the car across zero. */
const BRAKE_FADE_SPEED = 0.5;

/*
  The tyres' slip, for the sound: a tyre asked for more than its grip is
  sliding, and slip is how far past its grip, times how fast its patch moves
  over the road, sideways or, held by the handbrake, along it. Full at this
  speed in metres a second.
*/
const SLIP_FULL_SPEED = 4;
/*
  The front tyres count for half. Turned to full lock at speed they push wide
  and scrub, which on a keyboard is every corner; it is the back letting go,
  under power or the handbrake, that should be heard.
*/
const FRONT_SLIP_SHARE = 0.5;

/*
  A knock the body takes is passed to the sound from this force, in newtons:
  about what it takes to stop the 400kg car from 1 km/h in a single step.
  Leaning on a wall at full throttle pushes with a quarter of that, and sends
  nothing.
*/
const KNOCK_MIN_FORCE = 8000;

/** The ball swept from the car to the camera: how far the lens stays from anything solid. */
const SIGHT_CLEARANCE = 0.35;

const ROLLING_RESISTANCE = 22;
const DRAG = 2.4;

const MAX_STEER = 0.55;
/** Steering tightens with speed, or the car is undriveable above a crawl. */
const STEER_FALLOFF = 0.05;

const UP = new THREE.Vector3(0, 1, 0);
/** No turn at all, for the ball the camera's line of sight is swept with. */
const UPRIGHT = { x: 0, y: 0, z: 0, w: 1 };

/*
  The way the car faces at the start and after R: its nose (+Z) turned half
  round, to -Z, up the north spur to the campus gate 44 m ahead — the first
  chapter, and where the compass points. Facing +Z, the first thing on the
  screen was the WORK letters, a wall 20 m off, with the chapter behind.
*/
const SPAWN_YAW = Math.PI;

interface CarProps {
  input: DriveInputRef;
  spawn?: [number, number, number];
  handle: React.RefObject<CarHandle>;
  /** Drives the headlights, which come on as the sun goes down. */
  clock?: React.RefObject<DayNight>;
  /** Appearance only. Every body style shares one suspension model. */
  vehicleId?: string;
  /** Whether the scene is drawn to the screen, as on the tier without a composer: the body compiles its model for it. */
  onScreen: boolean;
}

/** Scratch vectors. Allocating inside a 60Hz loop is how you invite the GC in. */
const v = {
  pos: new THREE.Vector3(),
  quat: new THREE.Quaternion(),
  mount: new THREE.Vector3(),
  down: new THREE.Vector3(),
  contact: new THREE.Vector3(),
  normal: new THREE.Vector3(),
  vel: new THREE.Vector3(),
  ang: new THREE.Vector3(),
  arm: new THREE.Vector3(),
  com: new THREE.Vector3(),
  forward: new THREE.Vector3(),
  right: new THREE.Vector3(),
  patch: new THREE.Vector3(),
  impulse: new THREE.Vector3(),
};

export function Car({ input, spawn = [0, 1, 0], handle, clock, vehicleId, onScreen }: CarProps) {
  const vehicle: Vehicle = vehicleById(vehicleId);
  const bodyRef = useRef<RapierRigidBody>(null);

  /*
    Whoever creates the body owns its lifetime in the handle. Without this the
    handle keeps pointing at a freed body after an unmount, and the next reader
    to run — the chase camera or the zone check — traps in wasm before the
    replacement car has written itself in.
  */
  /*
    The physics step is registered once; reading `vehicle` through it directly
    would capture whichever car was selected at registration. A ref kept current
    by an effect is the version that cannot go stale.
  */
  const tune = useRef(vehicle.tune);
  useEffect(() => {
    tune.current = vehicle.tune;
  }, [vehicle.tune]);

  useEffect(
    () => () => {
      if (handle.current) {
        handle.current.body = null;
        handle.current.speedKph = 0;
        handle.current.grounded = 0;
        handle.current.slip = 0;
        handle.current.braking = false;
        handle.current.sight = null;
      }
    },
    [handle],
  );
  const wheelRefs = useRef<(THREE.Object3D | null)[]>([]);
  const wheelLook = useWheelLook(vehicle.rim, vehicle.spokes, clock, handle, input);
  const { world, rapier } = useRapier();

  /*
    What stands between the car and the camera, for the camera, which is drawn
    outside the physics and cannot ask the world itself. A ball as wide as the
    lens's clearance is swept from the car towards where the camera wants to
    be, against what is fixed: trunks, gate columns, lamp posts, buildings, the
    letters and the boundary. The car is left out, and so is everything else
    that moves: a crate tumbling across the line would jerk the camera in and
    out.
  */
  const sight = useMemo<SightLine>(() => {
    const ball = new rapier.Ball(SIGHT_CLEARANCE);
    const fixedOnly = rapier.QueryFilterFlags.ONLY_FIXED | rapier.QueryFilterFlags.EXCLUDE_SENSORS;
    return (from, to) => {
      const way = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
      const hit = world.castShape(from, UPRIGHT, way, ball, 0, 1, false, fixedOnly);
      return hit ? hit.time_of_impact : 1;
    };
  }, [world, rapier]);

  /*
    The driver's input as the lamps should show it. The body lights the white
    reversing lamp whenever the pedal is below zero, and the brake lamps for
    Space; but S and the brake pedal brake a car still rolling forwards
    before they reverse it, and W brakes one rolling backwards. Braking with S
    lit the reversing lamp, and braking with W lit nothing. While the pedal
    brakes, the body is shown it at rest and the brake on.
  */
  const lamps = useMemo<DriveInputRef>(
    () => ({
      current: {
        get steer() {
          return input.current.steer;
        },
        get throttle() {
          return handle.current?.braking ? 0 : input.current.throttle;
        },
        get brake() {
          return input.current.brake || (handle.current?.braking ?? false);
        },
        get reset() {
          return input.current.reset;
        },
        get interact() {
          return input.current.interact;
        },
        get horn() {
          return input.current.horn;
        },
        get view() {
          return input.current.view;
        },
      },
    }),
    [input, handle],
  );

  /*
    Knocks, for the sound: the hardest push the body takes from anything it
    meets, kept until the sound has read it. Rapier reports one only past
    KNOCK_MIN_FORCE, so leaning on a wall or a crate sends nothing. Called
    from Rapier's step, like the physics below; the handle is there to be
    written to outside of rendering, which the compiler's rule cannot see.
  */
  const chassis = useRef<RapierCollider>(null);
  useEffect(() => {
    chassis.current?.setContactForceEventThreshold(KNOCK_MIN_FORCE);
  }, []);
  /* eslint-disable react-hooks/immutability */
  const knock = (payload: ContactForcePayload) => {
    const car = handle.current;
    if (car) car.impact = Math.max(car.impact, payload.totalForceMagnitude);
  };
  /* eslint-enable react-hooks/immutability */

  /* Per-wheel state, written in the physics step and read when rendering. */
  const wheels = useRef(
    [0, 1, 2, 3].map(() => ({ compression: 0, spin: 0, steer: 0, grounded: false })),
  );

  const [armed, setArmed] = useState(false);
  const smoothFrames = useRef(0);
  const elapsed = useRef(0);
  const upsideDownFor = useRef(0);

  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    /*
      Mass set explicitly rather than derived from collider density, so the centre
      of mass can sit below the axle line. A box chassis puts it in the middle of
      the box, above the contact patches, and a car with only tyre grip resisting
      roll then trips over its outside wheels in every corner.
    */
    body.setAdditionalMassProperties(
      MASS,
      { x: 0, y: -0.18, z: 0 },
      {
        x: (MASS / 3) * (CHASSIS.halfHeight ** 2 + CHASSIS.halfLength ** 2),
        y: (MASS / 3) * (CHASSIS.halfWidth ** 2 + CHASSIS.halfLength ** 2),
        z: (MASS / 3) * (CHASSIS.halfWidth ** 2 + CHASSIS.halfHeight ** 2) * 1.6,
      },
      { x: 0, y: 0, z: 0, w: 1 },
      true,
    );
  }, []);

  /*
    The React Compiler's immutability rule does not know what useBeforePhysicsStep
    is, so it reads these writes as render-phase mutation. They are not: this runs
    from Rapier's fixed-step loop, which is exactly what refs are for.
  */
  /* eslint-disable react-hooks/immutability */
  useBeforePhysicsStep(() => {
    const body = bodyRef.current;
    if (!body) return;

    const t = body.translation();
    const r = body.rotation();
    v.pos.set(t.x, t.y, t.z);
    v.quat.set(r.x, r.y, r.z, r.w);

    const linvel = body.linvel();
    const angvel = body.angvel();
    v.vel.set(linvel.x, linvel.y, linvel.z);
    v.ang.set(angvel.x, angvel.y, angvel.z);
    const com = body.worldCom();
    v.com.set(com.x, com.y, com.z);

    const { steer, throttle, brake, reset } = input.current;
    const speed = v.vel.length();

    if (reset) {
      respawn(body, spawn, SPAWN_YAW);
      input.current.reset = false;
      return;
    }

    /*
      A drive taken up again — after the page was reloaded, or put away by the
      browser and loaded afresh on the way back to it, or rebuilt after its
      context was lost — starts where it was left, facing the way it was going,
      rather than back at the start. On the first step, before the car is
      armed, so it settles there as it would at the start.
    */
    const resume = handle.current?.resumeAt;
    if (resume) {
      respawn(body, [resume.x, spawn[1], resume.z], resume.yaw);
      /*
        Where it stands, until it is armed and writes its own. Cleared with
        nothing in its place, a drive left in that second or so, as the
        loading ends, kept no place at all and began again at the start.
      */
      handle.current.pose = { ...resume };
      handle.current.resumeAt = null;
      return;
    }

    /*
      Right itself rather than stranding the player. Upside down the wheels point
      at the sky and find no ground, so no force exists that could turn it back.
      Where it lies, and still facing the way it was going: turned to face
      south whichever way it had been heading, it took the driver's bearings
      with it.
    */
    const upY = 1 - 2 * (r.x * r.x + r.z * r.z);
    if (upY < 0.2 && speed < 2) {
      upsideDownFor.current += FIXED_DT;
      if (upsideDownFor.current > 1.2) {
        v.forward.set(0, 0, 1).applyQuaternion(v.quat);
        respawn(body, [t.x, spawn[1], t.z], Math.atan2(v.forward.x, v.forward.z));
        upsideDownFor.current = 0;
        return;
      }
    } else {
      upsideDownFor.current = 0;
    }

    if (!armed) return;

    // Speed along the car's own nose, which is what steering should scale on.
    v.forward.set(0, 0, 1).applyQuaternion(v.quat);
    const forwardSpeed = v.vel.dot(v.forward);

    /*
      Negated, and the sign is not arbitrary. `steer` is the driver's intent:
      +1 means "go right". A positive rotation about the contact normal turns the
      wheel's forward vector toward world +X — and the chase camera looks along
      the car's +Z, which puts its own right vector at world -X. So world +X is
      screen LEFT, and an unnegated positive steer sends the car the opposite way
      to the key that asked for it.
    */
    const steerAngle =
      (-steer * MAX_STEER * tune.current.agility) /
      (1 + Math.abs(forwardSpeed) * STEER_FALLOFF);
    v.down.set(0, -1, 0).applyQuaternion(v.quat);

    let grounded = 0;
    /* The hardest-sliding tyre's slip, this step; see SLIP_FULL_SPEED. */
    let slip = 0;

    /* The pedal against the way the car is rolling is a brake, until it has all but stopped. */
    const serviceBrake =
      (throttle < 0 && forwardSpeed > SERVICE_BRAKE_UNTIL) ||
      (throttle > 0 && forwardSpeed < -SERVICE_BRAKE_UNTIL)
        ? Math.abs(throttle)
        : 0;

    for (let i = 0; i < 4; i += 1) {
      const isFront = i < 2;
      const wheel = wheels.current[i];
      wheel.steer = isFront ? steerAngle : 0;

      v.mount
        .set(
          i % 2 === 0 ? WHEEL.halfTrack : -WHEEL.halfTrack,
          WHEEL.mount,
          isFront ? WHEEL.front : WHEEL.back,
        )
        .applyQuaternion(v.quat)
        .add(v.pos);

      /*
        filterExcludeRigidBody takes the body itself. An earlier attempt compared
        collider.parent().handle against the chassis handle, but that getter reads
        back as a denormal through this binding, so every handle compared equal
        and the filter excluded the entire world.
      */
      const hit = world.castRayAndGetNormal(
        new rapier.Ray(v.mount, v.down),
        REST_LENGTH + WHEEL.radius,
        true,
        undefined,
        undefined,
        undefined,
        body,
      );

      if (!hit) {
        wheel.grounded = false;
        wheel.compression = 0;
        // A free wheel keeps turning rather than stopping dead in mid-air.
        wheel.spin += (forwardSpeed / WHEEL.radius) * FIXED_DT;
        continue;
      }

      wheel.grounded = true;
      grounded += 1;

      const centreDistance = Math.max(hit.timeOfImpact - WHEEL.radius, 0);
      const compression = Math.max(REST_LENGTH - centreDistance, 0);
      wheel.compression = compression;

      v.contact.copy(v.down).multiplyScalar(hit.timeOfImpact).add(v.mount);
      v.normal.set(hit.normal.x, hit.normal.y, hit.normal.z);
      if (v.normal.dot(UP) < 0) v.normal.negate();

      // Chassis velocity at the contact patch: v + ω × r.
      v.arm.copy(v.contact).sub(v.com);
      v.patch.copy(v.ang).cross(v.arm).add(v.vel);

      /* ── Suspension: a spring that can only ever push ── */
      const springVelocity = v.patch.dot(v.normal);
      const suspensionForce = Math.min(
        Math.max(STIFFNESS * compression - DAMPING * springVelocity, 0),
        MAX_SUSPENSION_FORCE,
      );
      v.impulse.copy(v.normal).multiplyScalar(suspensionForce * FIXED_DT);
      body.applyImpulseAtPoint(v.impulse, v.contact, true);

      /* ── Tyre: one budget of grip, spent on turning and driving together ── */
      v.right
        .set(1, 0, 0)
        .applyQuaternion(v.quat)
        .applyAxisAngle(v.normal, wheel.steer)
        .projectOnPlane(v.normal)
        .normalize();
      /*
        right x normal, not normal x right. The car's nose is +Z (the headlights
        are modelled there and the chase camera sits behind it), and
        normal x right resolves to -Z — so the engine force was pushing out of
        the back. Distance-based tests never caught it because distance is
        unsigned; the harness now asserts direction.
      */
      v.forward.copy(v.right).cross(v.normal).normalize();

      const lateralSpeed = v.patch.dot(v.right);
      const rollSpeed = v.patch.dot(v.forward);

      const handbrake = brake && !isFront;
      const bite = isFront ? LATERAL_BITE.front : handbrake ? HANDBRAKE_BITE : LATERAL_BITE.rear;
      let lateralImpulse = -lateralSpeed * (MASS / 4) * bite;

      let driveForce = 0;
      if (!isFront && !serviceBrake) {
        // Rear-wheel drive, halved because two wheels share it.
        driveForce =
          (throttle >= 0 ? throttle * ENGINE_FORCE : throttle * REVERSE_FORCE) *
          0.5 *
          tune.current.accel;
      }
      /* The handbrake on each rear wheel; the service brake shared by all four. */
      const fade = Math.min(Math.abs(rollSpeed) / BRAKE_FADE_SPEED, 1);
      const brakeForce =
        -Math.sign(rollSpeed) *
        tune.current.braking *
        fade *
        ((handbrake ? HANDBRAKE_FORCE : 0) + serviceBrake * SERVICE_BRAKE_FORCE * 0.25);
      const resistance = -rollSpeed * ROLLING_RESISTANCE;
      let longitudinalImpulse = (driveForce + brakeForce + resistance) * FIXED_DT;

      /*
        The friction circle. A tyre cannot corner and accelerate at full commitment
        at once; without this the car would behave as though it were on rails, and
        the moment where the back steps out under power would never happen.
      */
      const budget = (handbrake ? GRIP * HANDBRAKE_GRIP : GRIP) * suspensionForce * FIXED_DT;
      const demand = Math.hypot(lateralImpulse, longitudinalImpulse);
      if (demand > budget && demand > 0) {
        const scale = budget / demand;
        lateralImpulse *= scale;
        longitudinalImpulse *= scale;
        const sliding = Math.hypot(lateralSpeed, handbrake ? rollSpeed : 0);
        const share = isFront ? FRONT_SLIP_SHARE : 1;
        slip = Math.max(slip, share * (1 - scale) * Math.min(sliding / SLIP_FULL_SPEED, 1));
      }

      v.impulse
        .copy(v.right)
        .multiplyScalar(lateralImpulse)
        .addScaledVector(v.forward, longitudinalImpulse);
      body.applyImpulseAtPoint(v.impulse, v.contact, true);

      wheel.spin += (rollSpeed / WHEEL.radius) * FIXED_DT;
    }

    // Drag, so the car has a top speed rather than an ever-rising one.
    if (speed > 0.1) {
      /* Top speed is set by where drag balances engine force, so a higher top
         speed is less drag rather than more power — which keeps acceleration
         and maximum speed independently tunable. */
      v.impulse
        .copy(v.vel)
        .multiplyScalar((-DRAG / tune.current.topSpeed) * speed * FIXED_DT);
      body.applyImpulse(v.impulse, true);
    }

    if (handle.current) {
      handle.current.body = body;
      handle.current.speedKph = Math.abs(forwardSpeed) * 3.6;
      handle.current.grounded = grounded;
      handle.current.slip = slip;
      handle.current.braking = serviceBrake > 0;
      handle.current.sight = sight;
      /* Where it stands and the way its nose points, laid flat; kept for a drive taken up again. */
      const pose = (handle.current.pose ??= { x: 0, z: 0, yaw: 0 });
      pose.x = t.x;
      pose.z = t.z;
      pose.yaw = Math.atan2(2 * (r.x * r.z + r.w * r.y), 1 - 2 * (r.x * r.x + r.y * r.y));
    }
  });
  /* eslint-enable react-hooks/immutability */

  useFrame((_, delta) => {
    if (!armed) {
      /*
        Arm on measured smoothness, not a stopwatch. Compiling the physics WASM
        stalls the main thread; the fixed-step loop then catches up on the whole
        backlog at once, and a suspension integrated across a dozen steps in one
        go throws the car onto its roof before the player has seen anything. The
        wall-clock fallback matters too — a weak GPU may never meet the budget,
        and a car that refuses to start is worse than a rough first second.
      */
      elapsed.current += delta;
      smoothFrames.current = delta < 0.1 ? smoothFrames.current + 1 : 0;
      if (smoothFrames.current > 20 || elapsed.current > 4) setArmed(true);
    }

    for (let i = 0; i < 4; i += 1) {
      const node = wheelRefs.current[i];
      const wheel = wheels.current[i];
      if (!node) continue;

      const drop = wheel.grounded ? REST_LENGTH - wheel.compression : REST_LENGTH;
      node.position.set(
        i % 2 === 0 ? WHEEL.halfTrack : -WHEEL.halfTrack,
        WHEEL.mount - drop,
        i < 2 ? WHEEL.front : WHEEL.back,
      );
      node.rotation.set(-wheel.spin, wheel.steer, 0, 'YXZ');
    }
  });

  return (
    <RigidBody
      ref={bodyRef}
      position={spawn}
      rotation={[0, SPAWN_YAW, 0]}
      colliders={false}
      /* Mass comes from setAdditionalMassProperties, so the centre of mass is ours. */
      linearDamping={0}
      angularDamping={0.4}
      canSleep={false}
      ccd
      gravityScale={armed ? 1 : 0}
      name="car"
    >
      <CuboidCollider
        ref={chassis}
        args={[CHASSIS.halfWidth, CHASSIS.halfHeight, CHASSIS.halfLength]}
        density={0}
        /* Low: the tyres are meant to provide grip, not the box scraping along. */
        friction={0.2}
        restitution={0.05}
        onContactForce={knock}
      />

      <CarBody key={vehicle.id} clock={clock} vehicle={vehicle} input={lamps} onScreen={onScreen} />
      <Cockpit vehicle={vehicle} input={input} handle={handle} clock={clock} />

      {[0, 1, 2, 3].map((i) => (
        <group
          key={i}
          ref={(node) => {
            wheelRefs.current[i] = node;
          }}
        >
          <Wheel look={wheelLook} side={i % 2 === 0 ? 1 : -1} />
        </group>
      ))}
    </RigidBody>
  );
}

/** Upright and at rest at `spawn`, the nose turned `yaw` radians from +Z towards +X. */
function respawn(body: RapierRigidBody, spawn: [number, number, number], yaw: number) {
  body.setTranslation({ x: spawn[0], y: spawn[1], z: spawn[2] }, true);
  body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
  body.setLinvel({ x: 0, y: 0, z: 0 }, true);
  body.setAngvel({ x: 0, y: 0, z: 0 }, true);
}
