export class AudioSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private volume = 0.55;

  public setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;
      this.masterGain.connect(this.ctx.destination);
      this.buildNoiseBuffer();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private buildNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 1.5;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private ready(): boolean {
    if (!this.ctx || !this.masterGain || this.volume <= 0.001) return false;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return true;
  }

  private playNoise(duration: number, filterFreq: number, filterType: BiquadFilterType, gainVal: number, q = 1.2): void {
    if (!this.ready() || !this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.value = q;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  private playTone(
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    gainVal: number,
    delay = 0,
  ): void {
    if (!this.ready() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playSlash(pitch = 1.0): void {
    this.playNoise(0.14, 1600 * pitch, 'bandpass', 0.28, 2.2);
    this.playTone(420 * pitch, 140 * pitch, 0.12, 'sawtooth', 0.14);
  }

  public playHit(heavy = false): void {
    if (heavy) {
      this.playTone(150, 42, 0.22, 'triangle', 0.42);
      this.playNoise(0.16, 480, 'lowpass', 0.34, 1.0);
    } else {
      this.playTone(210, 68, 0.11, 'triangle', 0.28);
      this.playNoise(0.09, 900, 'bandpass', 0.2, 1.4);
    }
  }

  public playBlackFlash(): void {
    // Deep spatial distortion drop + sharp crimson lightning crackle
    this.playTone(110, 28, 0.55, 'sawtooth', 0.52);
    this.playTone(680, 95, 0.32, 'square', 0.24, 0.02);
    this.playTone(1850, 420, 0.24, 'sawtooth', 0.2, 0.05);
    this.playNoise(0.42, 2400, 'highpass', 0.36, 3.0);
    this.playNoise(0.5, 220, 'lowpass', 0.45, 0.8);
  }

  public playSkillCast(accentPitch = 1.0): void {
    this.playTone(260 * accentPitch, 620 * accentPitch, 0.24, 'sine', 0.24);
    this.playTone(520 * accentPitch, 210 * accentPitch, 0.28, 'triangle', 0.18, 0.04);
    this.playNoise(0.22, 1400 * accentPitch, 'bandpass', 0.18, 2.5);
  }

  public playExplosion(scale = 1.0): void {
    this.playTone(120, 26, 0.48 * scale, 'triangle', 0.5);
    this.playNoise(0.52 * scale, 320, 'lowpass', 0.45, 0.9);
    this.playNoise(0.26 * scale, 1800, 'bandpass', 0.22, 1.8);
  }

  public playRctBurst(): void {
    this.playTone(523.25, 1046.5, 0.35, 'sine', 0.24);
    this.playTone(659.25, 1318.5, 0.38, 'sine', 0.18, 0.04);
    this.playTone(783.99, 1567.98, 0.42, 'triangle', 0.14, 0.08);
    this.playNoise(0.28, 3200, 'highpass', 0.14, 2.0);
  }

  public playRctTick(): void {
    this.playTone(720, 960, 0.12, 'sine', 0.08);
  }

  public playGlassShatter(): void {
    // High metallic crystalline fracture (Irena manual destroy / domain shatter)
    const freqs = [1650, 2320, 3180, 4120, 2890];
    freqs.forEach((f, idx) => {
      this.playTone(f, f * 0.62, 0.22 + idx * 0.04, 'triangle', 0.18, idx * 0.018);
    });
    this.playNoise(0.32, 3600, 'highpass', 0.34, 2.6);
    this.playTone(140, 40, 0.28, 'sawtooth', 0.32);
  }

  public playDomainExpand(isEnemy = false): void {
    const base = isEnemy ? 72 : 92;
    this.playTone(base, base * 0.5, 1.1, 'sawtooth', 0.36);
    this.playTone(base * 2, base * 3.5, 0.9, 'sine', 0.22, 0.08);
    this.playNoise(0.9, isEnemy ? 350 : 650, 'bandpass', 0.26, 2.0);
  }

  public playChaosTransformStart(): void {
    // Deep rising resonance + shimmering golden-obsidian harmonic convergence (~3s buildup)
    this.playTone(68, 196, 2.8, 'sawtooth', 0.26);
    this.playTone(136, 440, 2.7, 'triangle', 0.22, 0.15);
    this.playTone(293.66, 880, 2.4, 'sine', 0.16, 0.45);
    this.playNoise(2.6, 520, 'bandpass', 0.16, 2.2);
  }

  public playChaosTransformPulse(progress: number): void {
    const pitch = 320 + progress * 680;
    this.playTone(pitch, pitch * 1.45, 0.28, 'sine', 0.15);
    this.playTone(pitch * 0.5, pitch * 0.72, 0.24, 'triangle', 0.12, 0.02);
  }

  public playTobariDrop(): void {
    this.playTone(130, 44, 1.3, 'sine', 0.34);
    this.playTone(196, 65, 1.2, 'triangle', 0.22, 0.1);
    this.playNoise(1.1, 420, 'lowpass', 0.2, 1.2);
  }

  public playDash(): void {
    this.playNoise(0.14, 1200, 'bandpass', 0.22, 1.4);
    this.playTone(300, 110, 0.12, 'sine', 0.16);
  }

  public playJump(superJump = false): void {
    this.playTone(superJump ? 180 : 220, superJump ? 520 : 390, superJump ? 0.24 : 0.14, 'triangle', 0.2);
    if (superJump) this.playNoise(0.18, 900, 'bandpass', 0.18, 1.6);
  }

  public playWingFlap(): void {
    this.playNoise(0.16, 650, 'bandpass', 0.16, 1.2);
    this.playTone(240, 140, 0.14, 'sine', 0.1);
  }

  public playDragonRoar(): void {
    this.playTone(135, 42, 0.85, 'sawtooth', 0.44);
    this.playTone(215, 78, 0.72, 'square', 0.22, 0.05);
    this.playNoise(0.8, 520, 'bandpass', 0.35, 2.2);
  }

  public playUiClick(): void {
    this.playTone(620, 880, 0.06, 'sine', 0.12);
  }

  public playWarning(): void {
    this.playTone(480, 320, 0.22, 'sawtooth', 0.24);
    this.playTone(480, 320, 0.22, 'sawtooth', 0.2, 0.24);
  }
}
