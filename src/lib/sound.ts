'use client';

/**
 * SNAPSTYLE's entire audio score is synthesised locally with the Web Audio API.
 * No network calls, no licensing, no missing assets — everything is generated
 * after the first user gesture in accordance with browser autoplay policy.
 */

type AudioContextCtor = typeof AudioContext;

class SnapSoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private cinematicBus: GainNode | null = null;
  private muted = false;
  private ambientNodes: AudioNode[] = [];
  private impulse: AudioBuffer | null = null;

  get isMuted() {
    return this.muted;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.linearRampToValueAtTime(
        muted ? 0 : 0.7,
        this.ctx.currentTime + 0.15,
      );
    }
  }

  ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor: AudioContextCtor | undefined =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
      if (!Ctor) return null;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.7;
      this.master.connect(this.ctx.destination);
      this.cinematicBus = this.ctx.createGain();
      this.cinematicBus.gain.value = 1;
      this.cinematicBus.connect(this.master);
      this.impulse = this.createImpulse(1.7, 2.8);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private createImpulse(seconds: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * seconds);
    const buffer = ctx.createBuffer(2, length, rate);
    for (let channel = 0; channel < 2; channel += 1) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i += 1) {
        data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
      }
    }
    return buffer;
  }

  private stormImpulse: AudioBuffer | null = null;

  private ensureStormImpulse() {
    if (!this.ctx) return null;
    if (!this.stormImpulse) {
      this.stormImpulse = this.createImpulse(3.6, 1.85);
    }
    return this.stormImpulse;
  }

  private connectOut(node: AudioNode, pan = 0) {
    const ctx = this.ctx!;
    if (pan !== 0 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      node.connect(panner);
      panner.connect(this.cinematicBus ?? this.master!);
      return panner;
    }
    node.connect(this.cinematicBus ?? this.master!);
    return node;
  }

  private noiseBuffer(seconds = 1) {
    const ctx = this.ctx!;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private tone(
    frequency: number,
    options: {
      type?: OscillatorType;
      gain?: number;
      attack?: number;
      decay?: number;
      duration?: number;
      pan?: number;
      detune?: number;
      filter?: number;
      delay?: number;
    } = {},
  ) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const {
      type = 'sine',
      gain = 0.08,
      attack = 0.005,
      decay = 0.2,
      duration = 0.4,
      pan = 0,
      detune = 0,
      filter,
      delay = 0,
    } = options;
    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    osc.detune.value = detune;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(gain, start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, start + Math.max(decay, attack + 0.02));
    let tail: AudioNode = osc;
    if (filter) {
      const filterNode = ctx.createBiquadFilter();
      filterNode.type = 'lowpass';
      filterNode.frequency.value = filter;
      osc.connect(filterNode);
      tail = filterNode;
    }
    tail.connect(env);
    if (pan && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = pan;
      env.connect(panner);
      panner.connect(this.cinematicBus ?? this.master!);
    } else {
      env.connect(this.cinematicBus ?? this.master!);
    }
    osc.start(start);
    osc.stop(start + Math.max(duration, decay) + 0.1);
    return osc;
  }

  private noise(
    options: {
      duration?: number;
      gain?: number;
      filter?: BiquadFilterType;
      frequency?: number;
      q?: number;
      pan?: number;
      delay?: number;
      attack?: number;
      reverb?: boolean;
    } = {},
  ) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const {
      duration = 0.3,
      gain = 0.08,
      filter = 'lowpass',
      frequency = 1200,
      q = 0.7,
      pan = 0,
      delay = 0,
      attack = 0.002,
      reverb = false,
    } = options;
    const start = ctx.currentTime + delay;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer(Math.max(duration + 0.1, 0.4));
    const filterNode = ctx.createBiquadFilter();
    filterNode.type = filter;
    filterNode.frequency.value = frequency;
    filterNode.Q.value = q;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.exponentialRampToValueAtTime(gain, start + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    source.connect(filterNode);
    filterNode.connect(env);
    let destination: AudioNode = this.cinematicBus ?? this.master!;
    if (pan && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      panner.connect(destination);
      destination = panner;
    }
    env.connect(destination);
    if (reverb && this.impulse) {
      const convolver = ctx.createConvolver();
      convolver.buffer = this.impulse;
      const wet = ctx.createGain();
      wet.gain.value = 0.22;
      env.connect(convolver);
      convolver.connect(wet);
      wet.connect(destination);
    }
    source.start(start);
    source.stop(start + duration + 0.05);
    return source;
  }

  click() {
    this.noise({ duration: 0.045, gain: 0.028, filter: 'highpass', frequency: 1800 });
  }

  pop() {
    this.tone(540, { type: 'triangle', gain: 0.04, duration: 0.16, decay: 0.16 });
    this.tone(880, { type: 'sine', gain: 0.03, duration: 0.12, decay: 0.12, delay: 0.035 });
  }

  whoosh() {
    this.noise({ duration: 0.28, gain: 0.035, filter: 'bandpass', frequency: 780, q: 1.1 });
  }

  chime() {
    [880, 1320, 1760].forEach((freq, index) => {
      this.tone(freq, {
        type: 'sine',
        gain: 0.035 / (index + 1),
        duration: 0.9,
        decay: 1.15,
        delay: index * 0.075,
      });
    });
  }

  shutter() {
    const ctx = this.ensure();
    if (!ctx) return;
    this.noise({ duration: 0.05, gain: 0.12, filter: 'highpass', frequency: 2400, reverb: true });
    this.noise({ duration: 0.03, gain: 0.06, filter: 'bandpass', frequency: 900, delay: 0.055 });
    this.tone(95, { type: 'square', gain: 0.03, duration: 0.04, decay: 0.04 });
  }

  startStorm() {
    const ctx = this.ensure();
    if (!ctx) return;
    this.stopAmbient();
    const start = ctx.currentTime + 0.05;
    const bus = ctx.createGain();
    bus.gain.setValueAtTime(0.0001, start);
    bus.gain.exponentialRampToValueAtTime(0.055, start + 1.2);
    bus.connect(this.cinematicBus ?? this.master!);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    filter.Q.value = 2.2;
    filter.connect(bus);
    [73.42, 110, 146.83].forEach((freq, index) => {
      const osc = ctx.createOscillator();
      osc.type = index === 2 ? 'triangle' : 'sawtooth';
      osc.frequency.value = freq;
      osc.detune.value = index * 4 - 4;
      const gain = ctx.createGain();
      gain.gain.value = index === 2 ? 0.08 : 0.2;
      osc.connect(gain);
      gain.connect(filter);
      osc.start(start);
      this.ambientNodes.push(osc, gain);
    });
    // slow filter breathing
    filter.frequency.linearRampToValueAtTime(520, start + 3.8);
    this.ambientNodes.push(bus, filter);
    this.ambientGain = bus;
  }

  private ambientGain: GainNode | null = null;

  stopAmbient(fade = 0.6) {
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.ambientGain) {
      try {
        this.ambientGain.gain.cancelScheduledValues(ctx.currentTime);
        this.ambientGain.gain.setTargetAtTime(0.0001, ctx.currentTime, fade / 4);
      } catch {
        // already stopped
      }
    }
    const nodes = this.ambientNodes;
    this.ambientNodes = [];
    this.ambientGain = null;
    setTimeout(() => {
      nodes.forEach((node) => {
        try {
          if ('stop' in node && typeof (node as OscillatorNode).stop === 'function') {
            (node as OscillatorNode).stop();
          }
          node.disconnect();
        } catch {
          // no-op
        }
      });
    }, fade * 1000 + 80);
  }

  heartbeat() {
    this.tone(52, { type: 'sine', gain: 0.1, attack: 0.006, decay: 0.22, duration: 0.3 });
    this.tone(46, { type: 'sine', gain: 0.06, attack: 0.01, decay: 0.3, duration: 0.4, delay: 0.2 });
  }

  /**
   * Multi-layered realistic cinematic thunderclap:
   * - Instant high-voltage electric arc fizz + air-splitting shock transient
   * - Sub-bass concussion wave sweeping down 72Hz -> 28Hz
   * - Rolling distant low-frequency thunder routed through a 3.6s canyon hall reverb
   */
  thunder(strength = 1, pan = -0.25, delay = 0) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const now = ctx.currentTime + delay;
    const stormRev = this.ensureStormImpulse();

    // 1. Air-splitting lightning crack & electric sizzle
    this.noise({
      duration: 0.09,
      gain: 0.24 * strength,
      filter: 'bandpass',
      frequency: 2600,
      q: 0.9,
      pan,
      delay,
      attack: 0.001,
    });
    this.noise({
      duration: 0.28,
      gain: 0.14 * strength,
      filter: 'highpass',
      frequency: 1100,
      pan: -pan * 0.5,
      delay: delay + 0.02,
      attack: 0.004,
      reverb: true,
    });

    // 2. Concussive sub-bass drop
    const sub = ctx.createOscillator();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(76, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.65);
    const subGain = ctx.createGain();
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(0.28 * strength, now + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.6);
    sub.connect(subGain);
    this.connectOut(subGain, pan);
    sub.start(now);
    sub.stop(now + 1.7);

    // 3. Long rolling multi-burst storm rumble with canyon reverb
    [0.03, 0.22, 0.58].forEach((offset, bIdx) => {
      const src = ctx.createBufferSource();
      const dur = 2.8 + strength * 0.9;
      src.buffer = this.noiseBuffer(dur + 0.2);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(340 - bIdx * 65, now + offset);
      lp.frequency.exponentialRampToValueAtTime(75, now + offset + dur * 0.85);
      lp.Q.value = 1.1;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now + offset);
      env.gain.linearRampToValueAtTime((0.26 / (bIdx * 0.4 + 1)) * strength, now + offset + 0.035);
      env.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);

      src.connect(lp);
      lp.connect(env);
      const clampedPan = Math.max(-1, Math.min(1, pan + (bIdx - 1) * 0.35));
      const out = this.connectOut(env, clampedPan);

      if (stormRev) {
        const rev = ctx.createConvolver();
        rev.buffer = stormRev;
        const wet = ctx.createGain();
        wet.gain.value = 0.42;
        env.connect(rev);
        rev.connect(wet);
        wet.connect(out);
      }

      src.start(now + offset);
      src.stop(now + offset + dur + 0.1);
    });
  }

  emberSparkle() {
    [1760, 2340, 3520].forEach((freq, i) => {
      this.tone(freq, {
        type: 'sine',
        gain: 0.034 / (i + 1),
        duration: 1.4,
        decay: 1.7,
        pan: i === 1 ? 0.15 : -0.1,
      });
    });
    this.tone(880, { type: 'sine', gain: 0.02, attack: 0.4, duration: 1.8, decay: 1.8 });
  }

  zoneIgnite(index: number) {
    const freq = 520 + index * 130;
    this.noise({
      duration: 0.32,
      gain: 0.032,
      filter: 'bandpass',
      frequency: freq,
      q: 1.2,
      pan: 0.12,
    });
    this.tone(freq * 1.5, {
      type: 'sine',
      gain: 0.022,
      attack: 0.04,
      duration: 0.5,
      decay: 0.6,
      pan: -0.08,
    });
  }

  riser(duration = 1.7) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const start = ctx.currentTime;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(0.065, start + duration * 0.75);
    gain.gain.linearRampToValueAtTime(0.0001, start + duration);
    gain.connect(this.cinematicBus ?? this.master!);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(450, start);
    filter.frequency.exponentialRampToValueAtTime(3800, start + duration);
    filter.connect(gain);
    [110, 146.83, 174.61, 220].forEach((freq, index) => {
      const osc = ctx.createOscillator();
      osc.type = index % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 2, start + duration);
      osc.detune.value = index * 3;
      const oscGain = ctx.createGain();
      oscGain.gain.value = 0.16;
      osc.connect(oscGain);
      oscGain.connect(filter);
      osc.start(start);
      osc.stop(start + duration + 0.1);
    });
    this.noise({
      duration: duration * 0.9,
      gain: 0.025,
      filter: 'highpass',
      frequency: 900,
      attack: duration * 0.65,
    });
  }

  reveal() {
    // Resolution chord in D major, softly voiced.
    const notes = [146.83, 185, 220, 293.66, 369.99];
    notes.forEach((freq, index) => {
      this.tone(freq, {
        type: index > 2 ? 'sine' : 'triangle',
        gain: 0.055 / (index * 0.2 + 1),
        attack: 0.08,
        duration: 2.6,
        decay: 2.8,
        pan: (index - 2) * 0.14,
        filter: 2400,
      });
      this.tone(freq * 2, {
        type: 'sine',
        gain: 0.018,
        attack: 0.4,
        duration: 2,
        decay: 2,
        delay: 0.08,
      });
    });
    this.noise({
      duration: 0.6,
      gain: 0.07,
      filter: 'lowpass',
      frequency: 620,
      attack: 0.01,
      reverb: true,
    });
    this.chime();
  }

  filmEnd() {
    this.stopAmbient(0.9);
  }

  duck(duration = 800) {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    try {
      const now = ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(this.muted ? 0 : 0.25, now);
      this.master.gain.linearRampToValueAtTime(this.muted ? 0 : 0.7, now + duration / 1000);
    } catch {
      // ignore
    }
  }
}

export const sound = new SnapSoundEngine();
