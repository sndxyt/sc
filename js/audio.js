/* Multi-Engine Procedural Motorcycle Audio: Cruiser Single, Iron 500 Single & SPEED 600RR Inline-4 */
(function (global) {
  'use strict';

  function makeDistortionCurve(amount) {
    const n = 256;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((1 + amount) * x) / (1 + amount * Math.abs(x));
    }
    return curve;
  }

  class ChopperAudio {
    constructor() {
      this.ctx = null;
      this.initialized = false;
      this.muted = false;
      this.bikeType = 'cruiser'; // 'cruiser' | 'dirt' | 'sport'

      this.masterGain = null;
      this.subBus = null;
      this.engineBus = null;
      this.masterLP = null;
      this.windGain = null;
      this.windFilter = null;
      this.noiseBuffer = null;

      // Continuous Inline-4 voices for SPEED 600RR smooth screaming whine
      this.i4Osc1 = null;
      this.i4Osc2 = null;
      this.i4Osc3 = null;
      this.i4Filter = null;
      this.i4Gain = null;

      this.nextFireTime = 0;
      this.rpm = 820;
      this.load = 0.14;
      this.speed = 0;

      this.pulseTimes = [];
      this.lastPulseLevel = 0;
      this.prevLoad = 0.14;
      this.popCooldown = 0;
      this.starting = false;
    }

    init() {
      if (this.initialized) {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }

      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.initialized = true;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 1.32;

      const compressor = this.ctx.createDynamicsCompressor();
      compressor.threshold.value = -7;
      compressor.knee.value = 14;
      compressor.ratio.value = 2.8;
      compressor.attack.value = 0.006;
      compressor.release.value = 0.15;

      this.masterGain.connect(compressor);
      compressor.connect(this.ctx.destination);

      // Dedicated compressor-free misfire pop-bang bus (never squashed under engine thump!)
      this.popBus = this.ctx.createGain();
      this.popBus.gain.value = this.muted ? 0 : 2.35;
      const popLimiter = this.ctx.createDynamicsCompressor();
      popLimiter.threshold.value = -1;
      popLimiter.knee.value = 5;
      popLimiter.ratio.value = 4;
      popLimiter.attack.value = 0.001;
      popLimiter.release.value = 0.08;
      this.popBus.connect(popLimiter);
      popLimiter.connect(this.ctx.destination);

      // Dedicated CLEAN Sub-Bass Bus (Royal Enfield deep hollow thump)
      this.subBus = this.ctx.createGain();
      this.subBus.gain.value = 2.85;
      const subShelf = this.ctx.createBiquadFilter();
      subShelf.type = 'lowshelf'; subShelf.frequency.value = 64; subShelf.gain.value = 11.5;
      const subLP = this.ctx.createBiquadFilter();
      subLP.type = 'lowpass'; subLP.frequency.value = 145; subLP.Q.value = 0.85;
      this.subBus.connect(subShelf); subShelf.connect(subLP); subLP.connect(this.masterGain);

      // Pipe / Bark Bus
      this.engineBus = this.ctx.createGain();
      this.engineBus.gain.value = 2.45;
      const shaper = this.ctx.createWaveShaper();
      shaper.curve = makeDistortionCurve(1.8); shaper.oversample = '2x';
      const bassBoost = this.ctx.createBiquadFilter();
      bassBoost.type = 'lowshelf'; bassBoost.frequency.value = 74; bassBoost.gain.value = 9.5;
      const bodyPeak = this.ctx.createBiquadFilter();
      bodyPeak.type = 'peaking'; bodyPeak.frequency.value = 128; bodyPeak.Q.value = 1.1; bodyPeak.gain.value = 7.8;
      this.masterLP = this.ctx.createBiquadFilter();
      this.masterLP.type = 'lowpass'; this.masterLP.frequency.value = 580; this.masterLP.Q.value = 0.65;

      this.engineBus.connect(shaper);
      shaper.connect(bassBoost);
      bassBoost.connect(bodyPeak);
      bodyPeak.connect(this.masterLP);
      this.masterLP.connect(this.masterGain);

      // Continuous Inline-4 Supersport Screamer Engine (SPEED 600RR)
      this.i4Osc1 = this.ctx.createOscillator();
      this.i4Osc2 = this.ctx.createOscillator();
      this.i4Osc3 = this.ctx.createOscillator();
      this.i4Osc1.type = 'sawtooth';
      this.i4Osc2.type = 'sawtooth';
      this.i4Osc3.type = 'triangle';

      const i4Shaper = this.ctx.createWaveShaper();
      i4Shaper.curve = makeDistortionCurve(1.4);
      this.i4Filter = this.ctx.createBiquadFilter();
      this.i4Filter.type = 'bandpass';
      this.i4Filter.frequency.value = 420;
      this.i4Filter.Q.value = 1.1;
      this.i4Gain = this.ctx.createGain();
      this.i4Gain.gain.value = 0.0;

      this.i4Osc1.connect(i4Shaper);
      this.i4Osc2.connect(i4Shaper);
      this.i4Osc3.connect(i4Shaper);
      i4Shaper.connect(this.i4Filter);
      this.i4Filter.connect(this.i4Gain);
      this.i4Gain.connect(this.masterGain);

      this.i4Osc1.start();
      this.i4Osc2.start();
      this.i4Osc3.start();

      // Shared brown/pink noise buffer for exhaust puff & wind
      const len = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      let lastOut = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.055 * white) / 1.055;
        lastOut = data[i];
        data[i] *= 2.9;
      }

      const windSrc = this.ctx.createBufferSource();
      windSrc.buffer = this.noiseBuffer;
      windSrc.loop = true;
      this.windFilter = this.ctx.createBiquadFilter();
      this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 195; this.windFilter.Q.value = 0.55;
      this.windGain = this.ctx.createGain();
      this.windGain.gain.value = 0.0;
      windSrc.connect(this.windFilter); this.windFilter.connect(this.windGain); this.windGain.connect(this.masterGain);
      windSrc.start();

      this.applyBikeFilterProfile();
      this.nextFireTime = this.ctx.currentTime + 0.14;
      this.playStarter();
    }

    setBikeType(type) {
      this.bikeType = type;
      this.pulseTimes = [];
      this.applyBikeFilterProfile();
      if (this.ctx && this.ctx.state === 'running') {
        this.nextFireTime = this.ctx.currentTime + 0.06;
      }
    }

    applyBikeFilterProfile() {
      if (!this.masterLP || !this.subBus || !this.engineBus) return;
      const now = this.ctx.currentTime;
      if (this.bikeType === 'cruiser') {
        this.subBus.gain.setTargetAtTime(2.85, now, 0.05);
        this.engineBus.gain.setTargetAtTime(2.45, now, 0.05);
        this.masterLP.frequency.setTargetAtTime(920, now, 0.05);

      } else {
        this.subBus.gain.setTargetAtTime(0.45, now, 0.05);
        this.engineBus.gain.setTargetAtTime(0.25, now, 0.05);
        this.masterLP.frequency.setTargetAtTime(1400, now, 0.05);
      }
    }

    playStarter() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.starting = true;
      for (let i = 0; i < 2; i++) {
        const t = now + i * 0.16;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(118 + i * 16, t);
        osc.frequency.exponentialRampToValueAtTime(54, t + 0.12);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.18, t + 0.015);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
        osc.connect(g); g.connect(this.masterGain);
        osc.start(t); osc.stop(t + 0.14);
      }
      this.nextFireTime = now + 0.36;
      setTimeout(() => { this.starting = false; }, 420);
    }

    setMuted(muted) {
      this.muted = !!muted;
      if (this.masterGain && this.ctx) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1.32, now, 0.04);
        if (this.popBus) {
          this.popBus.gain.setTargetAtTime(this.muted ? 0 : 2.35, now, 0.02);
        }
      }
    }

    toggleMute() {
      this.setMuted(!this.muted);
      return this.muted;
    }

    playShift(isUp) {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(isUp ? 215 : 175, now);
      osc.frequency.exponentialRampToValueAtTime(isUp ? 68 : 54, now + 0.068);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.32, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      osc.connect(g); g.connect(this.masterGain);
      osc.start(now); osc.stop(now + 0.095);

      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass'; filter.frequency.value = isUp ? 920 : 680; filter.Q.value = 2.2;
        const ng = this.ctx.createGain();
        ng.gain.setValueAtTime(0.001, now);
        ng.gain.linearRampToValueAtTime(0.14, now + 0.004);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
        src.connect(filter); filter.connect(ng); ng.connect(this.masterGain);
        src.start(now, Math.random() * 0.8, 0.065);
      }
    }


    triggerThrottleReleasePop(rpm, maxRpm, speed) {
      if (!this.ctx || this.muted || speed < 2.2) return;
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      const now = this.ctx.currentTime;
      if (now < (this.releasePopLock || 0)) return;
      const rpmFrac = Math.min(1, Math.max(0, rpm / Math.max(1000, maxRpm)));
      const isSport = this.bikeType === 'sport';
      const chance = isSport ? (0.58 + rpmFrac * 0.30) : (0.78 + rpmFrac * 0.18);
      if (Math.random() > chance) return;
      this.releasePopLock = now + (isSport ? 0.30 : 0.26) + Math.random() * 0.28;
      const intensity = Math.min(1.0, 0.78 + rpmFrac * 0.35);

      // Momentary engine hesitation dip on Iron 500 so the misfire BANG hits cleanly in the gap!
      if (!isSport && this.subBus && this.engineBus) {
        this.subBus.gain.cancelScheduledValues(now);
        this.engineBus.gain.cancelScheduledValues(now);
        this.subBus.gain.setTargetAtTime(0.85, now, 0.015);
        this.engineBus.gain.setTargetAtTime(0.75, now, 0.015);
        this.subBus.gain.setTargetAtTime(2.85, now + 0.19, 0.06);
        this.engineBus.gain.setTargetAtTime(2.45, now + 0.19, 0.06);
      }

      this.playDecelPop(intensity, 0.055 + Math.random() * 0.03);
      if (Math.random() < (isSport ? 0.52 : 0.62)) {
        this.playDecelPop(intensity * 0.86, (isSport ? 0.14 : 0.20) + Math.random() * 0.08);
      }
      if (isSport && Math.random() < 0.35) {
        this.playDecelPop(intensity * 0.68, 0.27 + Math.random() * 0.08);
      }
    }

    playDecelPop(intensity, delaySec = 0) {
      if (!this.ctx || this.muted || !this.noiseBuffer) return;
      const dest = this.popBus || this.masterGain;
      const now = this.ctx.currentTime + delaySec;
      const isSport = this.bikeType === 'sport';
      const vol = Math.min(1.75, 1.15 + intensity * 0.60);

      // 1. Crisp, unmistakable dry exhaust crack (cuts cleanly on laptop/phone speakers!)
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(
        isSport ? (1500 + Math.random() * 700) : (980 + Math.random() * 520),
        now
      );
      filter.Q.value = isSport ? 1.8 : 1.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(vol * (isSport ? 0.95 : 1.25), now + 0.002);
      g.gain.exponentialRampToValueAtTime(0.001, now + (isSport ? 0.10 : 0.165));
      src.connect(filter); filter.connect(g); g.connect(dest);
      src.start(now, Math.random() * 1.1, isSport ? 0.12 : 0.19);

      // 2. Heavy thumpy pipe bang punch straight to compressor-free popBus
      const osc = this.ctx.createOscillator();
      const og = this.ctx.createGain();
      osc.type = isSport ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(isSport ? 420 : 215, now);
      osc.frequency.exponentialRampToValueAtTime(isSport ? 95 : 40, now + (isSport ? 0.065 : 0.145));
      og.gain.setValueAtTime(0.001, now);
      og.gain.linearRampToValueAtTime(vol * (isSport ? 0.52 : 1.32), now + 0.002);
      og.gain.exponentialRampToValueAtTime(0.001, now + (isSport ? 0.085 : 0.185));
      osc.connect(og); og.connect(dest);
      osc.start(now); osc.stop(now + (isSport ? 0.095 : 0.20));

      // 3. Extra Iron 500 hollow pipe slap harmonic so the "BA-POP" is impossible to miss
      if (!isSport) {
        const slap = this.ctx.createOscillator();
        const sg = this.ctx.createGain();
        slap.type = 'square';
        const slapLP = this.ctx.createBiquadFilter();
        slapLP.type = 'lowpass'; slapLP.frequency.value = 1150;
        slap.frequency.setValueAtTime(280 + Math.random() * 60, now);
        slap.frequency.exponentialRampToValueAtTime(62, now + 0.08);
        sg.gain.setValueAtTime(0.001, now);
        sg.gain.linearRampToValueAtTime(vol * 0.42, now + 0.0015);
        sg.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
        slap.connect(slapLP); slapLP.connect(sg); sg.connect(dest);
        slap.start(now); slap.stop(now + 0.105);
      }
    }

    playHorn() {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      [342, 412].forEach((f) => {
        const osc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        const g = this.ctx.createGain();
        osc.type = 'sawtooth'; osc.frequency.setValueAtTime(f, now);
        filter.type = 'lowpass'; filter.frequency.value = 1220; filter.Q.value = 1.5;
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.11, now + 0.02);
        g.gain.setValueAtTime(0.10, now + 0.24);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.connect(filter); filter.connect(g); g.connect(this.masterGain);
        osc.start(now); osc.stop(now + 0.36);
      });
    }

    playCrash() {
      if (!this.ctx || this.muted) return;
      const now = this.ctx.currentTime;
      const thud = this.ctx.createOscillator();
      const thudG = this.ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(118, now);
      thud.frequency.exponentialRampToValueAtTime(22, now + 0.4);
      thudG.gain.setValueAtTime(0.001, now);
      thudG.gain.linearRampToValueAtTime(0.85, now + 0.008);
      thudG.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
      thud.connect(thudG); thudG.connect(this.subBus);
      thud.start(now); thud.stop(now + 0.46);

      if (this.noiseBuffer) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(580, now);
        filter.frequency.exponentialRampToValueAtTime(110, now + 0.45);
        filter.Q.value = 0.85;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.45, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
        src.connect(filter); filter.connect(g); g.connect(this.masterGain);
        src.start(now, 0, 0.55);
      }
    }

    scheduleCruiserStroke(time, rpm, load) {
      const ctx = this.ctx;
      const normRpm = Math.min(1, Math.max(0, (rpm - 720) / 3600));
      const decay = (0.175 - normRpm * 0.088) * (0.94 + load * 0.28);

      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(82 + normRpm * 46 + load * 10, time);
      subOsc.frequency.exponentialRampToValueAtTime(26 + normRpm * 14, time + decay * 0.92);
      subGain.gain.setValueAtTime(0.001, time);
      subGain.gain.linearRampToValueAtTime(1.42 + load * 0.48, time + 0.008);
      subGain.gain.exponentialRampToValueAtTime(0.001, time + decay * 1.12);
      subOsc.connect(subGain); subGain.connect(this.subBus);
      subOsc.start(time); subOsc.stop(time + decay * 1.18);

      const bodyOsc = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      bodyOsc.type = 'triangle';
      bodyOsc.frequency.setValueAtTime(96 + normRpm * 50, time);
      bodyOsc.frequency.exponentialRampToValueAtTime(34 + normRpm * 18, time + decay * 0.78);
      bodyGain.gain.setValueAtTime(0.001, time);
      bodyGain.gain.linearRampToValueAtTime(0.74 + load * 0.34, time + 0.006);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, time + decay * 0.88);
      bodyOsc.connect(bodyGain); bodyGain.connect(this.engineBus);
      bodyOsc.start(time); bodyOsc.stop(time + decay * 0.94);

      const barkOsc = ctx.createOscillator();
      const barkFilter = ctx.createBiquadFilter();
      const barkGain = ctx.createGain();
      barkOsc.type = 'sawtooth';
      barkOsc.frequency.setValueAtTime(50 + normRpm * 42, time);
      barkOsc.frequency.exponentialRampToValueAtTime(31 + normRpm * 20, time + decay * 0.82);
      barkFilter.type = 'bandpass';
      barkFilter.frequency.setValueAtTime(118 + normRpm * 155 + load * 62, time);
      barkFilter.Q.value = 2.8 - normRpm * 0.55;
      barkGain.gain.setValueAtTime(0.001, time);
      barkGain.gain.linearRampToValueAtTime(0.68 + load * 0.34, time + 0.006);
      barkGain.gain.exponentialRampToValueAtTime(0.001, time + decay * 0.76);
      barkOsc.connect(barkFilter); barkFilter.connect(barkGain); barkGain.connect(this.engineBus);
      barkOsc.start(time); barkOsc.stop(time + decay * 0.84);

      if (this.noiseBuffer) {
        const nSrc = ctx.createBufferSource();
        nSrc.buffer = this.noiseBuffer;
        const nFilter = ctx.createBiquadFilter();
        nFilter.type = 'bandpass';
        nFilter.frequency.setValueAtTime(125 + normRpm * 165 + load * 90, time);
        nFilter.Q.value = 1.4;
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.001, time);
        nGain.gain.linearRampToValueAtTime(0.16 + load * 0.2, time + 0.009);
        nGain.gain.exponentialRampToValueAtTime(0.001, time + decay * 0.74);
        nSrc.connect(nFilter); nFilter.connect(nGain); nGain.connect(this.engineBus);
        nSrc.start(time, Math.random() * 1.4, decay + 0.03);
      }
      this.pulseTimes.push({ t: time, amp: 0.7 + load * 0.35 });
      if (this.pulseTimes.length > 20) this.pulseTimes.shift();
    }

    scheduleDirtStroke(time, rpm, load) {
      // YZ450Z: sharp, snappy, high-compression 450cc motocross single bark
      const ctx = this.ctx;
      const normRpm = Math.min(1, Math.max(0, (rpm - 1400) / 8800));
      const decay = 0.078 - normRpm * 0.044;

      const punch = ctx.createOscillator();
      const punchG = ctx.createGain();
      punch.type = 'sawtooth';
      punch.frequency.setValueAtTime(118 + normRpm * 145 + load * 34, time);
      punch.frequency.exponentialRampToValueAtTime(52 + normRpm * 38, time + decay);
      punchG.gain.setValueAtTime(0.001, time);
      punchG.gain.linearRampToValueAtTime(0.55 + load * 0.32, time + 0.003);
      punchG.gain.exponentialRampToValueAtTime(0.001, time + decay);
      punch.connect(punchG); punchG.connect(this.engineBus);
      punch.start(time); punch.stop(time + decay + 0.01);

      const sub = ctx.createOscillator();
      const subG = ctx.createGain();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(102 + normRpm * 52, time);
      sub.frequency.exponentialRampToValueAtTime(38, time + decay);
      subG.gain.setValueAtTime(0.001, time);
      subG.gain.linearRampToValueAtTime(0.45 + load * 0.25, time + 0.004);
      subG.gain.exponentialRampToValueAtTime(0.001, time + decay);
      sub.connect(subG); subG.connect(this.subBus);
      sub.start(time); sub.stop(time + decay + 0.01);

      if (this.noiseBuffer) {
        const nSrc = ctx.createBufferSource();
        nSrc.buffer = this.noiseBuffer;
        const nF = ctx.createBiquadFilter();
        nF.type = 'bandpass';
        nF.frequency.setValueAtTime(420 + normRpm * 720, time);
        nF.Q.value = 1.6;
        const nG = ctx.createGain();
        nG.gain.setValueAtTime(0.001, time);
        nG.gain.linearRampToValueAtTime(0.28 + load * 0.25, time + 0.003);
        nG.gain.exponentialRampToValueAtTime(0.001, time + decay * 0.85);
        nSrc.connect(nF); nF.connect(nG); nG.connect(this.engineBus);
        nSrc.start(time, Math.random() * 1.2, decay + 0.01);
      }

      this.pulseTimes.push({ t: time, amp: 0.45 + load * 0.25 });
      if (this.pulseTimes.length > 20) this.pulseTimes.shift();
    }

    update(rpm, throttleLoad, speedMs) {
      this.rpm = Math.max(600, Math.min(15200, rpm));
      this.load = Math.max(0, Math.min(1, throttleLoad));
      this.speed = Math.max(0, speedMs);

      if (!this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;

      const speedNorm = Math.min(1, this.speed / 65);
      this.windGain.gain.setTargetAtTime(Math.pow(speedNorm, 1.35) * 0.22, now, 0.12);
      this.windFilter.frequency.setTargetAtTime(190 + speedNorm * 820, now, 0.12);

      // Smooth inline-4 continuous screamer for SPEED 600RR
      if (this.bikeType === 'sport' && this.i4Osc1) {
        // SPEED 600RR Inline-4: silky fundamental + howling fifth + screaming octave + intake roar
        const fBase = this.rpm / 30;
        const norm = Math.min(1, (this.rpm - 1200) / 13300);
        this.i4Osc1.frequency.setTargetAtTime(fBase, now, 0.022);
        this.i4Osc2.frequency.setTargetAtTime(fBase * 2.006, now, 0.022); // octave supersport scream
        this.i4Osc3.frequency.setTargetAtTime(fBase * 1.498, now, 0.022); // throat fifth howl
        this.i4Filter.frequency.setTargetAtTime(260 + Math.pow(norm, 1.35) * 2450 + this.load * 380, now, 0.025);
        this.i4Filter.Q.setTargetAtTime(1.45 - norm * 0.35, now, 0.04);
        this.i4Gain.gain.setTargetAtTime(0.16 + this.load * 0.16 + Math.pow(norm, 1.2) * 0.14, now, 0.035);
        // Subtle overrun exhaust crackle when chopping throttle at high RPM
        if (this.prevLoad > 0.55 && this.load < 0.22 && this.rpm > 6500 && now > this.popCooldown) {
          this.playDecelPop(0.55);
          this.popCooldown = now + 0.16 + Math.random() * 0.18;
        }
        this.prevLoad = this.load;
        return;
      } else if (this.i4Gain) {
        this.i4Gain.gain.setTargetAtTime(0.0, now, 0.06);
      }

      if (this.nextFireTime < now - 0.18) {
        this.nextFireTime = now + 0.02;
      }

      // Iron 500 heavy thumpy exhaust decel pop on sharp throttle chop
      if (this.bikeType === 'cruiser' && this.prevLoad > 0.42 && this.load < 0.30 && this.rpm > 1450 && now > this.popCooldown) {
        this.playDecelPop(0.95);
        this.popCooldown = now + 0.28 + Math.random() * 0.34;
      }
      this.prevLoad = this.load;

      const lookahead = 0.095;
      while (this.nextFireTime < now + lookahead) {
        const isDirt = this.bikeType === 'dirt';
        const jitter = (Math.random() - 0.5) * (isDirt ? 0.004 : (this.rpm < 1100 ? 0.008 : 0.002));
        if (isDirt) {
          this.scheduleDirtStroke(Math.max(now, this.nextFireTime + jitter), this.rpm, this.load);
        } else {
          this.scheduleCruiserStroke(Math.max(now, this.nextFireTime + jitter), this.rpm, this.load);
        }
        // Single-cylinder 4-stroke = 120 / rpm seconds per power stroke
        this.nextFireTime += Math.max(0.011, 120 / this.rpm);
      }
    }

    getVibrationPulse() {
      if (this.bikeType === 'sport') {
        // Silky high-freq inline-4 micro-hum
        return 0.18 + Math.min(0.25, (this.rpm / 15000) * 0.28);
      }
      if (!this.ctx || this.ctx.state !== 'running') {
        const t = performance.now() * 0.001;
        return Math.exp(-(((t * 6.5) % 1) * 8.0)) * 0.55;
      }
      const now = this.ctx.currentTime;
      let peak = 0;
      for (let i = this.pulseTimes.length - 1; i >= 0; i--) {
        const dt = now - this.pulseTimes[i].t;
        if (dt >= 0 && dt < 0.2) {
          const val = Math.exp(-dt * (this.bikeType === 'dirt' ? 28 : 19)) * this.pulseTimes[i].amp;
          if (val > peak) peak = val;
        }
      }
      this.lastPulseLevel = this.lastPulseLevel * 0.55 + peak * 0.45;
      return this.lastPulseLevel;
    }
  }

  global.ChopperAudio = ChopperAudio;
})(window);
