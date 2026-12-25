/**
 * Procedural Web Audio API sound synthesizer.
 * Zero external audio assets — generates layered gunshots, suppressed thumps,
 * bolt clicks, shell casings, hitmarker ticks, footsteps, slides, and zone chimes.
 */
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.noiseBuffer = null;
    this.masterVolume = 0.75;
    this.sfxVolume = 0.85;
    this.muted = false;
    this._lastShotAt = 0;
    this._lastBotShotAt = 0;
    this._lastHitmarkerAt = 0;
    this._lastFootstepAt = 0;
    this._activeShotVoices = 0;
    this._maxShotVoices = 6;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.sfxGain = this.ctx.createGain();

    this.sfxGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);
    this._applyVolumes();

    // Generate reusable 1.5s white noise buffer
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * 1.5);
    this.noiseBuffer = this.ctx.createBuffer(1, len, sr);
    const data = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
  }

  setVolumes(master, sfx) {
    this.masterVolume = Math.max(0, Math.min(1, master));
    this.sfxVolume = Math.max(0, Math.min(1, sfx));
    this._applyVolumes();
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this._applyVolumes();
  }

  _applyVolumes() {
    if (!this.masterGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVolume, now, 0.015);
    this.sfxGain.gain.setTargetAtTime(this.sfxVolume, now, 0.015);
  }

  playShot(weaponId, suppressed = false, distanceAttenuation = 1) {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    if (this.ctx.state === 'suspended') return;

    const nowMs = performance.now();
    const isPlayer = distanceAttenuation >= 0.99;
    if (isPlayer) {
      if (nowMs - this._lastShotAt < 22) return;
      this._lastShotAt = nowMs;
    } else {
      if (nowMs - this._lastBotShotAt < 50 || this._activeShotVoices >= this._maxShotVoices) return;
      this._lastBotShotAt = nowMs;
    }

    const now = this.ctx.currentTime;
    const vol = Math.max(0.03, Math.min(1, distanceAttenuation));
    const jitter = 0.94 + Math.random() * 0.12;
    this._activeShotVoices += 1;
    window.setTimeout(() => {
      this._activeShotVoices = Math.max(0, this._activeShotVoices - 1);
    }, 240);

    const isSniper = weaponId === 'intervention';
    const isSmg = weaponId === 'mp5';
    const isPistol = weaponId === 'glock17';

    // 1. Sub/Body Punch
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = suppressed ? 'sine' : isSniper ? 'sawtooth' : 'triangle';

    const startFreq = (suppressed ? 160 : isSniper ? 140 : isSmg ? 220 : isPistol ? 250 : 185) * jitter;
    const endFreq = isSniper ? 32 : 46;
    const punchDur = suppressed ? 0.09 : isSniper ? 0.24 : 0.11;

    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + punchDur);
    oscGain.gain.setValueAtTime((suppressed ? 0.28 : isSniper ? 0.55 : 0.36) * vol, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + punchDur);

    osc.connect(oscGain);
    oscGain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + punchDur + 0.02);

    // 2. Crack / Gas Blast Noise Layer
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = suppressed ? 'lowpass' : 'bandpass';
    filter.frequency.setValueAtTime(
      (suppressed ? 720 : isSniper ? 1100 : isSmg ? 1750 : isPistol ? 1900 : 1450) * jitter,
      now
    );
    filter.frequency.exponentialRampToValueAtTime(suppressed ? 240 : 380, now + (isSniper ? 0.32 : 0.14));
    filter.Q.value = suppressed ? 1.1 : isSniper ? 0.5 : 0.7;

    const nGain = this.ctx.createGain();
    const dur = suppressed ? 0.11 : isSniper ? 0.42 : isSmg ? 0.12 : isPistol ? 0.13 : 0.17;
    nGain.gain.setValueAtTime((suppressed ? 0.22 : isSniper ? 0.62 : 0.42) * vol, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(this.sfxGain);
    noise.start(now, Math.random() * 0.4, dur + 0.03);

    // 3. Crisp supersonic snap (unsuppressed rifles/sniper)
    if (!suppressed) {
      const snap = this.ctx.createBufferSource();
      snap.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = isSniper ? 2600 : 3200;
      const sGain = this.ctx.createGain();
      sGain.gain.setValueAtTime((isSniper ? 0.32 : 0.2) * vol, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + (isSniper ? 0.075 : 0.04));
      snap.connect(hp);
      hp.connect(sGain);
      sGain.connect(this.sfxGain);
      snap.start(now, Math.random() * 0.6, 0.09);
    }

    // 4. Mechanical bolt clack / suppressed slide tick
    this._scheduleClick(now + (isSniper ? 0.28 : 0.035), (isSniper ? 1400 : 2800) * jitter, (isSniper ? 0.09 : 0.035) * vol);

    // 5. Delayed brass shell casing clink for player shots
    if (distanceAttenuation >= 0.99 && Math.random() < 0.85) {
      this._scheduleShellCasing(now + (isSniper ? 0.68 : 0.32 + Math.random() * 0.12), vol * 0.055);
    }
  }

  _scheduleClick(time, freq, gainVal) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.45, time + 0.02);
    g.gain.setValueAtTime(gainVal, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + 0.025);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(time);
    osc.stop(time + 0.03);
  }

  _scheduleShellCasing(time, gainVal) {
    if (!this.ctx) return;
    const base = 4200 + Math.random() * 1400;
    for (let i = 0; i < 2; i++) {
      const t = time + i * (0.06 + Math.random() * 0.04);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base * (i === 0 ? 1 : 0.96), t);
      g.gain.setValueAtTime(gainVal * (i === 0 ? 1 : 0.55), t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.04);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.05);
    }
  }

  playReloadStart() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._scheduleClick(now + 0.04, 1600, 0.08);
    this._scheduleClick(now + 0.14, 980, 0.06);
  }

  playReloadEnd() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._scheduleClick(now + 0.02, 1150, 0.08);
    this._scheduleClick(now + 0.11, 2100, 0.1);
    this._scheduleClick(now + 0.19, 1750, 0.09);
  }

  playEmptyClick() {
    if (!this.ctx || this.muted) return;
    this._scheduleClick(this.ctx.currentTime, 2400, 0.07);
  }

  playHitmarker(kind = 'body') {
    if (!this.ctx || this.muted) return;
    const nowMs = performance.now();
    if (kind === 'body' && nowMs - this._lastHitmarkerAt < 30) return;
    this._lastHitmarkerAt = nowMs;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();

    if (kind === 'head') {
      // Crisp bright metallic double-ping for headshot
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(2150, now);
      osc.frequency.exponentialRampToValueAtTime(1480, now + 0.065);
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      this._scheduleClick(now + 0.012, 3400, 0.12);
    } else if (kind === 'kill') {
      // Punchy rewarding kill confirm thump + high harmonic
      osc.type = 'sine';
      osc.frequency.setValueAtTime(620, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.11);
      g.gain.setValueAtTime(0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      const ping = this.ctx.createOscillator();
      const pg = this.ctx.createGain();
      ping.type = 'triangle';
      ping.frequency.setValueAtTime(2600, now);
      ping.frequency.exponentialRampToValueAtTime(1920, now + 0.09);
      pg.gain.setValueAtTime(0.18, now);
      pg.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      ping.connect(pg);
      pg.connect(this.sfxGain);
      ping.start(now);
      ping.stop(now + 0.11);
    } else {
      // Subtle crisp body tick
      osc.type = 'square';
      osc.frequency.setValueAtTime(1250, now);
      osc.frequency.exponentialRampToValueAtTime(680, now + 0.035);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    }

    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playFootstep(sprinting = false, metal = false) {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    const nowMs = performance.now();
    if (nowMs - this._lastFootstepAt < 120) return;
    this._lastFootstepAt = nowMs;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = metal ? 'bandpass' : 'lowpass';
    filter.frequency.value = metal ? 900 + Math.random() * 250 : 280 + Math.random() * 140;
    filter.Q.value = metal ? 3.0 : 0.8;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(sprinting ? 0.095 : 0.055, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now, Math.random() * 0.5, 0.085);
  }

  playSlide() {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(950, now);
    filter.frequency.exponentialRampToValueAtTime(340, now + 0.42);
    filter.Q.value = 1.0;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now, 0.1, 0.48);
  }

  playLand(intensity = 0.7) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.1);
    g.gain.setValueAtTime(0.18 * Math.min(1, intensity), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playZoneCaptured(friendly = true) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = friendly ? [523.25, 659.25, 783.99] : [392.0, 329.63];
    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.11, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.27);
    });
  }

  playDamageTaken() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.14);
    g.gain.setValueAtTime(0.16, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  playExplosion(attenuation = 1) {
    if (!this.ctx || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const vol = Math.max(0.08, Math.min(1, attenuation));

    // Deep sub boom
    const osc = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(22, now + 0.62);
    og.gain.setValueAtTime(0.65 * vol, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
    osc.connect(og);
    og.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.72);

    // Filtered blast roar
    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1100, now);
    lp.frequency.exponentialRampToValueAtTime(120, now + 0.85);
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.62 * vol, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
    noise.connect(lp);
    lp.connect(ng);
    ng.connect(this.sfxGain);
    noise.start(now, 0, 0.95);
  }

  playPinPull() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    this._scheduleClick(now + 0.02, 3200, 0.09);
    this._scheduleClick(now + 0.09, 2600, 0.07);
  }

  playGongPing() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [880, 1340, 2110].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.11 / (idx + 1), now);
      g.gain.exponentialRampToValueAtTime(0.0005, now + 0.45);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.48);
    });
  }

  playKillStreak(streak = 2) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const base = streak >= 4 ? 784 : streak === 3 ? 659 : 587;
    [base, base * 1.25].forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.14, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
