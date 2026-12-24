'use client';

import type { Engine, Vehicle } from '@/content/drive-vehicles';
import type { CarHandle } from './car-handle';
import type { ZoneState } from './zone-state';

/**
 * Engine note and horn, synthesised, and the sounds the drive makes around
 * them: the tyres sliding, the body knocking into things, and a chime the
 * first time each chapter is reached.
 *
 * No samples. A convincing engine loop is a few hundred KB of audio that has to
 * be pitch-shifted to track revs anyway, and pitch-shifting a recording is
 * exactly where browser engine sounds usually start sounding wrong. Building the
 * note from oscillators means the pitch IS the revs, so it can never drift out
 * of step with what the car is doing, and it costs nothing to download.
 *
 * An engine is a periodic bang, not a tone, so this is stacked harmonics through
 * a lowpass whose cutoff opens with throttle — which is most of what makes the
 * difference between "accelerating" and "getting louder". Road noise is filtered
 * white noise that tracks speed rather than revs, so it stays up when you lift
 * off and the engine note drops.
 *
 * Every parameter change goes through `setTargetAtTime` rather than a direct
 * assignment. Assigning to an AudioParam mid-stream steps it discontinuously,
 * which is audible as a click on every single frame.
 *
 * Everything goes through the one master gain, so the drive's mute, and the
 * fade and suspend while the page is out of sight, cover every sound here.
 */

/** Speed at which the road's roar is at its loudest. */
const ROAD_FULL_KPH = 88;

/** How quickly parameters chase their target. Small = tight, large = laggy. */
const SMOOTHING = 0.06;

/* ── Gears ─────────────────────────────────────────────────────────────────
   One rising note from idle to the limiter, all the way up, is a fairground
   ride rather than a car. Each car has a few gears instead: the revs climb
   through each one, and at each change they fall back and the note dips for a
   moment, as it does while a clutch is in. The gears are only heard and read
   off the cockpit's dial; the car pulls the same in all of them. */

/** Where each car changes up, in km/h: three changes, four gears, spaced to its pace. */
const SHIFTS: Readonly<Record<string, readonly number[]>> = {
  hatch: [16, 30, 44],
  van: [13, 25, 37],
  roadster: [19, 35, 51],
  pickup: [15, 28, 41],
};

/** How far into its range the engine is just after changing up, and when it changes. */
const AFTER_SHIFT = 0.45;
const AT_SHIFT = 0.9;

/** A gear is kept this far below where it was changed into, so the gears do not hunt at one speed. */
const SHIFT_HYSTERESIS_KPH = 3;

/** How long a change takes, and how far the note drops while it does. */
const SHIFT_SECONDS = 0.07;
const SHIFT_DIP = 0.5;

/**
 * The gear for a speed, and how far through its range the engine is in it.
 * Kept apart from the sound so the cockpit's rev counter can read the same.
 */
export class Gearbox {
  private readonly shifts: readonly number[];
  /** Where the top gear runs out: past any car's top speed. */
  private readonly limit: number;
  gear = 0;

  constructor(vehicleId: string) {
    this.shifts = SHIFTS[vehicleId] ?? SHIFTS.hatch;
    this.limit = this.shifts[this.shifts.length - 1] * 1.4;
  }

  /**
   * Moves to the gear for `kph`, and returns how far through its range the
   * engine is: 0 at a standstill, AT_SHIFT where it changes up.
   */
  revs(kph: number): number {
    const speed = Math.abs(kph);
    const shifts = this.shifts;
    while (this.gear < shifts.length && speed > shifts[this.gear]) this.gear += 1;
    while (this.gear > 0 && speed < shifts[this.gear - 1] - SHIFT_HYSTERESIS_KPH) this.gear -= 1;

    const from = this.gear === 0 ? 0 : shifts[this.gear - 1];
    const to = this.gear < shifts.length ? shifts[this.gear] : this.limit;
    const low = this.gear === 0 ? 0 : AFTER_SHIFT;
    const through = Math.min(Math.max((speed - from) / (to - from), 0), 1);
    return low + (AT_SHIFT - low) * through;
  }
}

/* ── Tyres ──────────────────────────────────────────────────────────────── */

/**
 * How loud the tyres get at full slip. Their noise is white noise narrowed to
 * a band that keeps about a sixtieth of its power, so this gain is far above
 * the engine's, and at full slip the tyres still sit about 12 dB under it.
 */
const SLIP_GAIN = 0.7;
/** Below this speed a sliding tyre makes no sound worth hearing. */
const SLIP_QUIET_BELOW_KPH = 12;

/* ── Knocks ─────────────────────────────────────────────────────────────── */

/** Forces, in newtons, from the softest knock heard to one as loud as a knock gets. */
const KNOCK_SOFTEST = 10000;
const KNOCK_HARDEST = 300000;
/** At most one knock this often, so a car grinding along a wall is not a drum roll. */
const KNOCK_GAP_SECONDS = 0.12;
const KNOCK_GAIN = 0.55;

/* ── Arrival ────────────────────────────────────────────────────────────── */

/** Two notes a fifth apart, the second a beat after the first: soft, and over the engine. */
const CHIME_NOTES = [659.25, 987.77] as const;
const CHIME_GAP_SECONDS = 0.13;
const CHIME_GAIN = 0.07;

/** What the sounds beyond the engine listen to. */
export interface DriveSounds {
  /** The car: its tyres' slip, and the knocks its body takes. */
  car: React.RefObject<CarHandle>;
  /** The tour: a chapter reached for the first time chimes. */
  zone: React.RefObject<ZoneState>;
}

export class EngineAudio {
  /*
    The voice is fixed for the life of the instance: the car is chosen before
    the engine starts, so there is no case where the harmonic stack has to
    change under a running oscillator — which would mean rebuilding the graph
    mid-note and hearing the seam.
  */
  private readonly profile: Engine;
  private readonly gearbox: Gearbox;
  private readonly sounds: DriveSounds | null;

  constructor(vehicle: Vehicle, sounds: DriveSounds | null = null) {
    this.profile = vehicle.engine;
    this.gearbox = new Gearbox(vehicle.id);
    this.sounds = sounds;
  }

  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private lowpass: BiquadFilterNode | null = null;
  private oscillators: OscillatorNode[] = [];
  private noise: AudioBufferSourceNode | null = null;
  private noiseGain: GainNode | null = null;
  private noiseFilter: BiquadFilterNode | null = null;
  private hornGain: GainNode | null = null;
  private hornOscillators: OscillatorNode[] = [];
  private hiss: AudioBufferSourceNode | null = null;
  private slipGain: GainNode | null = null;
  private slipFilter: BiquadFilterNode | null = null;
  private slipLevel = 0;
  /** The short burst a knock is made of, made once. */
  private knockBuffer: AudioBuffer | null = null;
  private lastKnockAt = -Infinity;
  private gear = 0;
  /** Until when the note is dipped for a change of gear, in the context's time. */
  private shiftingUntil = 0;
  /** How many chapters had been reached when the sound last looked; -1 before it has. */
  private reached = -1;
  private muted = false;
  private running = false;
  /** Out of sight: faded out, and the context suspended once it has. */
  private paused = false;
  private pauseTimer = 0;

  /** Must be called from a user gesture, or the context starts suspended. */
  start(): void {
    if (this.running) return;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;

    const ctx = new Ctor();
    this.ctx = ctx;
    this.running = true;

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(ctx.destination);

    /* ── Engine ── */
    this.lowpass = ctx.createBiquadFilter();
    this.lowpass.type = 'lowpass';
    this.lowpass.frequency.value = this.profile.cutoffBase;
    this.lowpass.Q.value = 3.5;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;

    this.lowpass.connect(this.engineGain);
    this.engineGain.connect(this.master);

    for (const partial of this.profile.partials) {
      const osc = ctx.createOscillator();
      osc.type = partial.type;
      osc.frequency.value = this.profile.idleHz * partial.ratio;
      osc.detune.value = partial.detune;
      const gain = ctx.createGain();
      gain.gain.value = partial.gain;
      osc.connect(gain);
      gain.connect(this.lowpass);
      osc.start();
      this.oscillators.push(osc);
    }

    /* ── Road and wind noise ── */
    const seconds = 2;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    /* Brown-ish noise: white noise integrated. Plain white is hiss; this has
       the low-frequency weight that reads as tyres on tarmac. */
    let last = 0;
    for (let i = 0; i < data.length; i += 1) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    }

    this.noise = ctx.createBufferSource();
    this.noise.buffer = buffer;
    this.noise.loop = true;

    this.noiseFilter = ctx.createBiquadFilter();
    this.noiseFilter.type = 'bandpass';
    this.noiseFilter.frequency.value = 700;
    this.noiseFilter.Q.value = 0.7;

    this.noiseGain = ctx.createGain();
    this.noiseGain.gain.value = 0;

    this.noise.connect(this.noiseFilter);
    this.noiseFilter.connect(this.noiseGain);
    this.noiseGain.connect(this.master);
    this.noise.start();

    /* ── Tyres sliding ──
       White noise through a narrow band a little over a kilohertz: the
       scrub and whine of rubber dragged sideways, which the road's roar,
       all low end, leaves room for. Silent until the tyres slide. */
    const white = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const hissData = white.getChannelData(0);
    for (let i = 0; i < hissData.length; i += 1) hissData[i] = Math.random() * 2 - 1;
    this.hiss = ctx.createBufferSource();
    this.hiss.buffer = white;
    this.hiss.loop = true;

    this.slipFilter = ctx.createBiquadFilter();
    this.slipFilter.type = 'bandpass';
    this.slipFilter.frequency.value = 1100;
    this.slipFilter.Q.value = 3;

    this.slipGain = ctx.createGain();
    this.slipGain.gain.value = 0;

    this.hiss.connect(this.slipFilter);
    this.slipFilter.connect(this.slipGain);
    this.slipGain.connect(this.master);
    this.hiss.start();

    /* ── A knock: a burst of low noise, dying away in a fifth of a second ── */
    const knock = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.25), ctx.sampleRate);
    const knockData = knock.getChannelData(0);
    let thud = 0;
    for (let i = 0; i < knockData.length; i += 1) {
      thud = (thud + 0.08 * (Math.random() * 2 - 1)) / 1.08;
      knockData[i] = thud * 4 * Math.exp(-i / (ctx.sampleRate * 0.06));
    }
    this.knockBuffer = knock;

    /* ── Horn ──
       Two tones a little under a major third apart, which is roughly what a real
       twin-tone horn is, and why one note alone sounds like a test signal. */
    this.hornGain = ctx.createGain();
    this.hornGain.gain.value = 0;
    this.hornGain.connect(this.master);

    for (const hz of this.profile.horn) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = hz;
      const shaped = ctx.createBiquadFilter();
      shaped.type = 'lowpass';
      shaped.frequency.value = 2200;
      osc.connect(shaped);
      shaped.connect(this.hornGain);
      osc.start();
      this.hornOscillators.push(osc);
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx && !this.paused) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.5, this.ctx.currentTime, 0.05);
    }
    /* Unmuting is a press of a button: a chance to start a sound left suspended. */
    if (!muted) this.wake();
  }

  /**
   * Starts the sound again if the browser has left it suspended, as Safari on
   * an iPhone may when the page comes back from another app. Called from a
   * touch or a key press, which a browser will let a page resume sound from;
   * nothing if the page itself has paused it, or it is running.
   */
  wake(): void {
    const ctx = this.ctx;
    if (!ctx || this.paused || ctx.state === 'running') return;
    ctx.resume().catch(() => {});
  }

  /**
   * Silences everything while the page is out of sight.
   *
   * The sound is only ever told what to do from the frame loop, and a hidden
   * page runs none, so whatever it was doing — the engine at full revs, the
   * horn held — it would otherwise go on doing. A quick fade rather than a cut,
   * which clicks; the context is suspended once it is silent, so it costs
   * nothing in the background.
   */
  pause(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || this.paused) return;
    this.paused = true;
    this.horn(false);
    this.master.gain.setTargetAtTime(0, ctx.currentTime, 0.02);
    this.pauseTimer = window.setTimeout(() => {
      /* Refused while the system has the audio; there is nothing to do about that here. */
      if (this.paused && this.ctx === ctx) ctx.suspend().catch(() => {});
    }, 150);
  }

  /**
   * Back in view: the sound comes back as it was, muted or not. A browser may
   * refuse to resume it without a touch; wake() asks again on the next one.
   */
  resume(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.paused) return;
    this.paused = false;
    window.clearTimeout(this.pauseTimer);
    ctx.resume().catch(() => {});
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, ctx.currentTime, 0.05);
  }

  get isMuted(): boolean {
    return this.muted;
  }

  /**
   * Called every frame with the car's state.
   *
   * `throttle` is the driver's input, `speedKph` is what the car is actually
   * doing. Both matter: revs should rise the instant the pedal moves, before the
   * car has gone anywhere, which is what makes it feel connected.
   */
  update(speedKph: number, throttle: number, airborne: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.lowpass || !this.engineGain || !this.noiseGain || !this.noiseFilter) return;

    const now = ctx.currentTime;
    const speed = Math.min(Math.abs(speedKph) / ROAD_FULL_KPH, 1);
    /* The pedal held against the way the car is rolling is braking it, not revving it. */
    const demand = this.sounds?.car.current?.braking ? 0 : Math.abs(throttle);

    /*
      Load, not just speed. A car pinned at low speed with the throttle open is
      revving hard; the same speed coasting is not. Airborne wheels spin up,
      which is the one time revs and speed genuinely disagree.
    */
    const inGear = this.gearbox.revs(speedKph);
    if (this.gearbox.gear !== this.gear) {
      this.gear = this.gearbox.gear;
      this.shiftingUntil = now + SHIFT_SECONDS;
    }
    const revs = Math.min(inGear * 0.75 + demand * 0.25 + (airborne ? 0.22 : 0), 1);
    const { idleHz, redlineHz, partials } = this.profile;
    const fundamental = idleHz + (redlineHz - idleHz) * revs;

    for (let i = 0; i < this.oscillators.length; i += 1) {
      const partial = partials[i];
      this.oscillators[i].frequency.setTargetAtTime(
        fundamental * partial.ratio,
        now,
        SMOOTHING,
      );
    }

    /* Opening the filter is what "accelerating" sounds like; volume alone is
       just the same note louder. */
    this.lowpass.frequency.setTargetAtTime(
      this.profile.cutoffBase + revs * this.profile.cutoffSweep + demand * this.profile.cutoffThrottle,
      now,
      SMOOTHING,
    );
    /* While a gear changes, the note drops away quickly and comes back at the
       usual pace once it is in. */
    const shifting = now < this.shiftingUntil;
    const level = 0.1 + revs * 0.3 + demand * 0.1;
    this.engineGain.gain.setTargetAtTime(
      shifting ? level * SHIFT_DIP : level,
      now,
      shifting ? 0.012 : SMOOTHING,
    );

    /* Road noise follows the ground speed and cuts out when the wheels do. */
    this.noiseGain.gain.setTargetAtTime(airborne ? 0.015 : speed * this.profile.noise, now, 0.12);
    this.noiseFilter.frequency.setTargetAtTime(420 + speed * 1500, now, 0.12);

    this.tyres(now, speedKph, airborne);
    this.knocks(now);
    this.arrivals(now);
  }

  /**
   * The tyres, from the slip the car reports: in quickly as they let go, out
   * a little slower, rising in pitch with speed. Nothing in the air or at a
   * crawl.
   */
  private tyres(now: number, speedKph: number, airborne: boolean): void {
    const car = this.sounds?.car.current;
    if (!this.slipGain || !this.slipFilter || !car) return;
    const pace = Math.min(Math.max((Math.abs(speedKph) - SLIP_QUIET_BELOW_KPH) / 20, 0), 1);
    const slip = airborne ? 0 : Math.min(Math.max((car.slip - 0.08) / 0.6, 0), 1);
    const level = SLIP_GAIN * slip * slip * pace;
    this.slipGain.gain.setTargetAtTime(level, now, level > this.slipLevel ? 0.03 : 0.12);
    this.slipLevel = level;
    this.slipFilter.frequency.setTargetAtTime(950 + 450 * pace, now, 0.1);
  }

  /** The hardest knock the car took since the last frame, if it is worth a sound. */
  private knocks(now: number): void {
    const car = this.sounds?.car.current;
    const ctx = this.ctx;
    if (!car || !ctx || !this.master || !this.knockBuffer) return;
    const force = car.impact;
    car.impact = 0;
    if (force < KNOCK_SOFTEST || now - this.lastKnockAt < KNOCK_GAP_SECONDS) return;
    this.lastKnockAt = now;

    /* Loudness by the logarithm of the force: a tap is heard, a crash is not deafening. */
    const strength = Math.min(Math.log(force / KNOCK_SOFTEST) / Math.log(KNOCK_HARDEST / KNOCK_SOFTEST), 1);
    const source = ctx.createBufferSource();
    source.buffer = this.knockBuffer;
    /* Harder knocks are lower and duller. */
    source.playbackRate.value = 1.15 - 0.35 * strength;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = 260 + 520 * strength;
    const gain = ctx.createGain();
    gain.gain.value = KNOCK_GAIN * (0.25 + 0.75 * strength);
    source.connect(tone);
    tone.connect(gain);
    gain.connect(this.master);
    source.onended = () => gain.disconnect();
    source.start(now);
  }

  /** A chime the first time each chapter is reached; not for those reached before this drive began. */
  private arrivals(now: number): void {
    const zone = this.sounds?.zone.current;
    if (!zone) return;
    const reached = zone.visited.length;
    if (this.reached < 0 || reached < this.reached) {
      this.reached = reached;
      return;
    }
    if (reached === this.reached) return;
    this.reached = reached;
    CHIME_NOTES.forEach((hz, index) => this.note(hz, now + index * CHIME_GAP_SECONDS));
  }

  /** One soft bell-like note: a sine with a little of its octave, struck and left to ring. */
  private note(hz: number, at: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(CHIME_GAIN, at + 0.008);
    gain.gain.setTargetAtTime(0, at + 0.008, 0.28);
    gain.connect(this.master);
    const octave = ctx.createGain();
    octave.gain.value = 0.18;
    octave.connect(gain);
    const tones = [ctx.createOscillator(), ctx.createOscillator()];
    tones.forEach((osc, index) => {
      osc.type = 'sine';
      osc.frequency.value = hz * (index + 1);
      osc.connect(index === 0 ? gain : octave);
      osc.start(at);
      osc.stop(at + 1.6);
    });
    /* Both stop together; once they have, nothing of the note is left to hear. */
    tones[0].onended = () => {
      gain.disconnect();
      octave.disconnect();
    };
  }

  /** Held down rather than triggered, so leaning on it works. */
  horn(on: boolean): void {
    if (!this.ctx || !this.hornGain) return;
    /* A short ramp, not a step: an instant gain change on a running oscillator
       is a click at both ends. */
    this.hornGain.gain.setTargetAtTime(on ? 0.16 : 0, this.ctx.currentTime, on ? 0.008 : 0.03);
  }

  dispose(): void {
    window.clearTimeout(this.pauseTimer);
    for (const osc of [...this.oscillators, ...this.hornOscillators]) {
      try {
        osc.stop();
      } catch {
        /* already stopped */
      }
      osc.disconnect();
    }
    this.oscillators = [];
    this.hornOscillators = [];
    for (const source of [this.noise, this.hiss]) {
      try {
        source?.stop();
      } catch {
        /* already stopped */
      }
      source?.disconnect();
    }
    void this.ctx?.close();
    this.ctx = null;
    this.running = false;
  }
}
