// Studio-grade Web Audio API Procedural Soundscape & Horology Chime Engine

export const SOUND_CHANNELS = [
  { id: 'rain', name: 'Rain' },
  { id: 'white', name: 'White Noise' },
  { id: 'brown', name: 'Brown Noise' },
  { id: 'thunder', name: 'Thunderstorm' },
  { id: 'wind', name: 'Forest Wind' },
  { id: 'fire', name: 'Fireplace' }
];

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.channels = {};
    this.volumes = {
      rain: 0,
      thunder: 0,
      brown: 0,
      white: 0,
      wind: 0,
      fire: 0,
      tick: 0,
      drone: 0
    };
    this.masterVolume = 0.85;
    this.muted = false;
    this.tickTimer = null;
    this.thunderTimer = null;
    this.tickAlternate = false;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.masterVolume;
      this.masterGain.connect(this.ctx.destination);
      this.buildChannels();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  createWhiteBuffer(seconds = 5) {
    const length = this.ctx.sampleRate * seconds;
    const buffer = this.ctx.createBuffer(2, length, this.ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    return buffer;
  }

  createPinkBuffer(seconds = 5) {
    const length = this.ctx.sampleRate * seconds;
    const buffer = this.ctx.createBuffer(2, length, this.ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
      }
    }
    return buffer;
  }

  createBrownBuffer(seconds = 5) {
    const length = this.ctx.sampleRate * seconds;
    const buffer = this.ctx.createBuffer(2, length, this.ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 3.4;
      }
    }
    return buffer;
  }

  createRainBuffer(seconds = 6) {
    const sr = this.ctx.sampleRate;
    const length = sr * seconds;
    const buffer = this.ctx.createBuffer(2, length, sr);
    const pink = this.createPinkBuffer(seconds);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      const base = pink.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = base[i] * 0.65;
      }
      // Layer subtle individual water droplets
      const dropCount = Math.floor(seconds * 130);
      for (let d = 0; d < dropCount; d++) {
        const start = Math.floor(Math.random() * (length - 800));
        const amp = 0.05 + Math.random() * 0.12;
        const decay = 120 + Math.random() * 320;
        const freq = 900 + Math.random() * 2100;
        for (let k = 0; k < 600; k++) {
          const env = Math.exp(-k / decay);
          data[start + k] += Math.sin((2 * Math.PI * freq * k) / sr) * amp * env * (0.5 + Math.random() * 0.5);
        }
      }
    }
    return buffer;
  }

  createFireBuffer(seconds = 6) {
    const sr = this.ctx.sampleRate;
    const length = sr * seconds;
    const buffer = this.ctx.createBuffer(2, length, sr);
    const brown = this.createBrownBuffer(seconds);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      const base = brown.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        data[i] = base[i] * 0.35;
      }
      // Wood ember pops & crackles
      const crackleCount = Math.floor(seconds * 26);
      for (let c = 0; c < crackleCount; c++) {
        const start = Math.floor(Math.random() * (length - 500));
        const amp = 0.12 + Math.random() * 0.28;
        const dur = 40 + Math.floor(Math.random() * 220);
        for (let k = 0; k < dur; k++) {
          const env = Math.exp(-k / (dur * 0.28));
          data[start + k] += (Math.random() * 2 - 1) * amp * env;
        }
      }
    }
    return buffer;
  }

  startLoopingBuffer(buffer, filterConfig) {
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    let lastNode = src;
    const filters = [];

    for (const cfg of filterConfig) {
      const f = this.ctx.createBiquadFilter();
      f.type = cfg.type;
      f.frequency.value = cfg.freq;
      if (cfg.Q !== undefined) f.Q.value = cfg.Q;
      if (cfg.gain !== undefined) f.gain.value = cfg.gain;
      lastNode.connect(f);
      lastNode = f;
      filters.push(f);
    }

    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    lastNode.connect(gain);
    gain.connect(this.masterGain);

    src.start(0);
    return { src, filters, gain };
  }

  buildChannels() {
    const whiteBuf = this.createWhiteBuffer(5);
    const pinkBuf = this.createPinkBuffer(5);
    const brownBuf = this.createBrownBuffer(5);
    const rainBuf = this.createRainBuffer(6);
    const fireBuf = this.createFireBuffer(6);

    // 1. White Noise (softened velvet profile)
    this.channels.white = this.startLoopingBuffer(whiteBuf, [
      { type: 'highpass', freq: 130 },
      { type: 'lowpass', freq: 6200 }
    ]);

    // 2. Brown Noise
    this.channels.brown = this.startLoopingBuffer(brownBuf, [
      { type: 'lowpass', freq: 650 }
    ]);

    // 3. Rain
    this.channels.rain = this.startLoopingBuffer(rainBuf, [
      { type: 'highpass', freq: 180 },
      { type: 'lowpass', freq: 3400 }
    ]);

    // 4. Distant Thunder base bed + periodic rumbles
    this.channels.thunder = this.startLoopingBuffer(brownBuf, [
      { type: 'lowpass', freq: 125 }
    ]);

    // 5. Forest Wind with slow LFO filter sweep
    const windChan = this.startLoopingBuffer(pinkBuf, [
      { type: 'bandpass', freq: 410, Q: 2.2 }
    ]);
    const windLfo = this.ctx.createOscillator();
    const windLfoGain = this.ctx.createGain();
    windLfo.type = 'sine';
    windLfo.frequency.value = 0.085;
    windLfoGain.gain.value = 210;
    windLfo.connect(windLfoGain);
    windLfoGain.connect(windChan.filters[0].frequency);
    windLfo.start(0);
    this.channels.wind = windChan;

    // 6. Cozy Fireplace
    this.channels.fire = this.startLoopingBuffer(fireBuf, [
      { type: 'lowpass', freq: 2900 }
    ]);

    // 7. Mechanical Escapement Tick gain bus
    const tickGain = this.ctx.createGain();
    tickGain.gain.value = 0;
    tickGain.connect(this.masterGain);
    this.channels.tick = { gain: tickGain };

    // 8. Harmonic Focus Pad (A2 + E3 + A3 gentle lowpassed chord)
    const droneGain = this.ctx.createGain();
    droneGain.gain.value = 0;
    const droneFilter = this.ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 390;

    const freqs = [110, 164.81, 220.2, 277.18];
    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      subGain.gain.value = idx === 3 ? 0.06 : 0.15;
      osc.connect(subGain);
      subGain.connect(droneFilter);
      osc.start(0);
    });
    droneFilter.connect(droneGain);
    droneGain.connect(this.masterGain);
    this.channels.drone = { gain: droneGain };

    this.syncSchedulers();
  }

  triggerMechanicalTick() {
    if (!this.ctx || this.muted || this.volumes.tick <= 0.01) return;
    const now = this.ctx.currentTime;
    this.tickAlternate = !this.tickAlternate;

    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(this.tickAlternate ? 2950 : 2550, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.012);

    filter.type = 'bandpass';
    filter.frequency.value = this.tickAlternate ? 2400 : 2100;
    filter.Q.value = 3.5;

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.28, now + 0.0015);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.channels.tick.gain);

    osc.start(now);
    osc.stop(now + 0.022);
  }

  triggerThunderSwell() {
    if (!this.ctx || this.muted || this.volumes.thunder <= 0.02) return;
    const now = this.ctx.currentTime;
    const brownBuf = this.createBrownBuffer(4);
    const src = this.ctx.createBufferSource();
    src.buffer = brownBuf;

    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(160, now);
    lp.frequency.exponentialRampToValueAtTime(58, now + 3.5);

    const swell = this.ctx.createGain();
    const peak = this.volumes.thunder * 0.75;
    swell.gain.setValueAtTime(0.001, now);
    swell.gain.linearRampToValueAtTime(peak, now + 0.65);
    swell.gain.exponentialRampToValueAtTime(0.001, now + 3.8);

    src.connect(lp);
    lp.connect(swell);
    swell.connect(this.masterGain);

    src.start(now);
    src.stop(now + 3.9);
  }

  syncSchedulers() {
    // Mechanical watch escapement (4 beats per second = 250ms horology beat)
    if (this.volumes.tick > 0.01 && !this.muted) {
      if (!this.tickTimer) {
        this.tickTimer = setInterval(() => this.triggerMechanicalTick(), 250);
      }
    } else if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }

    // Periodic thunder swells
    if (this.volumes.thunder > 0.02 && !this.muted) {
      if (!this.thunderTimer) {
        this.thunderTimer = setInterval(() => {
          if (Math.random() < 0.55) this.triggerThunderSwell();
        }, 7500);
      }
    } else if (this.thunderTimer) {
      clearInterval(this.thunderTimer);
      this.thunderTimer = null;
    }
  }

  setChannelVolume(channelId, value) {
    const clamped = Math.max(0, Math.min(1, Number(value) || 0));
    this.volumes[channelId] = clamped;

    if (clamped > 0 && !this.ctx) {
      this.ensureContext();
    }
    if (!this.ctx) return;

    const ch = this.channels[channelId];
    if (ch?.gain) {
      // Scale individual channel headroom for balanced mixing
      const scaleMap = {
        white: 0.22,
        brown: 0.52,
        rain: 0.58,
        thunder: 0.55,
        wind: 0.48,
        fire: 0.50,
        tick: 0.70,
        drone: 0.42
      };
      const target = clamped * (scaleMap[channelId] ?? 0.45);
      ch.gain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
    }
    this.syncSchedulers();
  }

  applyMix(channelsObj = {}) {
    if (Object.values(channelsObj).some((v) => Number(v) > 0)) {
      this.ensureContext();
    }
    for (const ch of SOUND_CHANNELS) {
      const nextVal = Number(channelsObj[ch.id] || 0);
      this.setChannelVolume(ch.id, nextVal);
    }
  }

  stopAllChannels() {
    for (const id of Object.keys(this.volumes)) {
      this.setChannelVolume(id, 0);
    }
  }

  selectSingleSound(soundId, level = 0.65) {
    if (!soundId || soundId === 'off') {
      this.stopAllChannels();
      return;
    }
    this.ensureContext();
    for (const id of Object.keys(this.volumes)) {
      if (id === soundId) {
        this.setChannelVolume(id, level);
      } else if (soundId === 'thunder' && id === 'rain') {
        this.setChannelVolume('rain', level * 0.45);
      } else {
        this.setChannelVolume(id, 0);
      }
    }
  }

  setMasterVolume(val) {
    this.masterVolume = Math.max(0, Math.min(1, Number(val)));
    if (this.ctx && this.masterGain && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.05);
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(
        this.muted ? 0 : this.masterVolume,
        this.ctx.currentTime,
        0.05
      );
    }
    this.syncSchedulers();
  }

  playChime(type = 'complete') {
    this.ensureContext();
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    const notes =
      type === 'task'
        ? [523.25, 659.25] // C5 -> E5 gentle task transition chime
        : [440, 554.37, 659.25, 880]; // A4 major warm bell chord

    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);

      g.gain.setValueAtTime(0.0001, now + idx * 0.14);
      g.gain.linearRampToValueAtTime(0.18, now + idx * 0.14 + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 1.9);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 2.0);
    });
  }
}

export const soundEngine = new SoundEngine();
