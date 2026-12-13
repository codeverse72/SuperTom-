/**
 * Web Audio API synthesizer for mobile game sound effects.
 * Zero external audio file dependencies.
 * Features a tactile, premium "gold coins & chain drop on carpet" sound effect for UI clicks.
 */

class SoundController {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  public enabled: boolean = true;
  private lastDropTime: number = 0;
  private variantIndex: number = 0;

  private initCtx() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (this.ctx && !this.noiseBuffer) {
      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * 0.25);
      const buffer = this.ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = buffer;
    }
  }

  /**
   * Internal gold coins & chain drop effect reserved exclusively for Bottom Navigation Bar menu clicks.
   */
  private playGoldCoinsNavSound(forcedPitch?: number) {
    if (!this.enabled) return;
    const nowMs = Date.now();
    if (nowMs - this.lastDropTime < 60) return; // Prevent double-trigger flutter within 60ms
    this.lastDropTime = nowMs;

    try {
      this.initCtx();
      if (!this.ctx) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;

      // Subtle organic variation across consecutive taps
      this.variantIndex = (this.variantIndex + 1) % 4;
      const pitchVariants = [1.0, 1.04, 0.97, 1.02];
      const pitchMult = forcedPitch ?? pitchVariants[this.variantIndex];

      // Master warmth & ceiling bus to keep metallic transients silky
      const masterBus = ctx.createBiquadFilter();
      masterBus.type = 'lowpass';
      masterBus.frequency.setValueAtTime(8600, now);
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.85, now);
      masterBus.connect(masterGain);
      masterGain.connect(ctx.destination);

      // 1. Soft Carpet Impact Thud (warm damped weight, 0-48ms)
      const thudOsc = ctx.createOscillator();
      const thudGain = ctx.createGain();
      thudOsc.type = 'sine';
      thudOsc.frequency.setValueAtTime(118 * pitchMult, now);
      thudOsc.frequency.exponentialRampToValueAtTime(42, now + 0.048);
      thudGain.gain.setValueAtTime(0.001, now);
      thudGain.gain.linearRampToValueAtTime(0.16, now + 0.005);
      thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.052);
      thudOsc.connect(thudGain);
      thudGain.connect(masterBus);
      thudOsc.start(now);
      thudOsc.stop(now + 0.055);

      if (this.noiseBuffer) {
        const carpetNoise = ctx.createBufferSource();
        carpetNoise.buffer = this.noiseBuffer;
        const carpetFilter = ctx.createBiquadFilter();
        carpetFilter.type = 'lowpass';
        carpetFilter.frequency.setValueAtTime(420, now);
        const carpetGain = ctx.createGain();
        carpetGain.gain.setValueAtTime(0.13, now);
        carpetGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        carpetNoise.connect(carpetFilter);
        carpetFilter.connect(carpetGain);
        carpetGain.connect(masterBus);
        carpetNoise.start(now);
        carpetNoise.stop(now + 0.05);
      }

      // 2. Damped Gold Coin Clinks (3 quick settles into carpet pile)
      const coinImpacts = [
        { offset: 0.0, baseFreq: 2380, amp: 0.14, decay: 0.075 },
        { offset: 0.022, baseFreq: 2840, amp: 0.1, decay: 0.06 },
        { offset: 0.048, baseFreq: 2560, amp: 0.055, decay: 0.048 },
      ];

      // Characteristic inharmonic coin/metal partials
      const partialRatios = [
        { ratio: 1.0, weight: 0.55 },
        { ratio: 1.56, weight: 0.4 },
        { ratio: 2.34, weight: 0.25 },
        { ratio: 3.12, weight: 0.15 },
      ];

      for (const impact of coinImpacts) {
        const t = now + impact.offset;
        for (const partial of partialRatios) {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = partial.ratio > 2 ? 'triangle' : 'sine';
          const f = impact.baseFreq * partial.ratio * pitchMult;
          osc.frequency.setValueAtTime(f, t);

          const peak = impact.amp * partial.weight;
          const partialDecay = impact.decay / Math.sqrt(partial.ratio);
          g.gain.setValueAtTime(0.0005, t);
          g.gain.linearRampToValueAtTime(peak, t + 0.002);
          g.gain.exponentialRampToValueAtTime(0.0005, t + partialDecay);

          osc.connect(g);
          g.connect(masterBus);
          osc.start(t);
          osc.stop(t + partialDecay + 0.008);
        }
      }

      // 3. Fine Gold Chain Link Settling Texture (high bandpass micro-glints)
      if (this.noiseBuffer) {
        const chainGlints = [
          { offset: 0.01, freq: 5200, amp: 0.05, dur: 0.024 },
          { offset: 0.032, freq: 6400, amp: 0.038, dur: 0.022 },
          { offset: 0.06, freq: 5700, amp: 0.022, dur: 0.02 },
          { offset: 0.088, freq: 6800, amp: 0.012, dur: 0.018 },
        ];

        for (const glint of chainGlints) {
          const t = now + glint.offset;
          const src = ctx.createBufferSource();
          src.buffer = this.noiseBuffer;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(glint.freq * pitchMult, t);
          bp.Q.setValueAtTime(3.2, t);

          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0005, t);
          g.gain.linearRampToValueAtTime(glint.amp, t + 0.002);
          g.gain.exponentialRampToValueAtTime(0.0005, t + glint.dur);

          src.connect(bp);
          bp.connect(g);
          g.connect(masterBus);
          src.start(t);
          src.stop(t + glint.dur + 0.005);
        }
      }
    } catch {
      // AudioContext policy suppression fallback
    }
  }

  public playGoldDrop(_forcedPitch?: number) {
    // Gold coins click sound removed from general Mini App interactions
  }

  public playTap() {
    // Removed gold coin tap sound outside navigation bar menus
  }

  public playClick() {
    // Removed gold coin click sound outside navigation bar menus
  }

  public playTabSwitch() {
    // Removed gold coin sound from inner sub-tabs; bottom navigation uses playNavBarClick()
  }

  public playNavBarClick() {
    this.playGoldCoinsNavSound(1.06);
  }

  public playCoin() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(987.77, now); // B5
      osc.frequency.setValueAtTime(1318.51, now + 0.08); // E6

      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.28);
    } catch {
      // ignore
    }
  }

  public playMunch() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      // 2 short crunch sounds
      [0, 0.08, 0.16].forEach((offset, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(220 + idx * 80, now + offset);
        osc.frequency.exponentialRampToValueAtTime(120, now + offset + 0.05);

        gain.gain.setValueAtTime(0.1, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.05);

        osc.connect(gain);
        gain.connect(this.ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.05);
      });
    } catch {
      // ignore
    }
  }

  public playWheelTick() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(600, now);
      osc.frequency.exponentialRampToValueAtTime(400, now + 0.03);

      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.03);
    } catch {
      // ignore
    }
  }

  public playWin() {
    if (!this.enabled) return;
    try {
      this.initCtx();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
      notes.forEach((freq, i) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.08);

        gain.gain.setValueAtTime(0.18, now + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.35);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.35);
      });
    } catch {
      // ignore
    }
  }

  public playReward() {
    this.playWin();
  }

  public playCelebration() {
    this.playWin();
  }
}

export const sound = new SoundController();
