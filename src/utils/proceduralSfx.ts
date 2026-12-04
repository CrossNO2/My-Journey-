export interface SfxAudioState {
  enabled: boolean;
  muted: boolean;
  volume: number;
}

// F major pentatonic scale across octaves (matches AmbientJournalSynth Fmaj9/Dm9/Bbmaj7/C6)
const PENTATONIC_FREQS = [
  349.23, // F4
  392.0, // G4
  440.0, // A4
  523.25, // C5
  587.33, // D5
  698.46, // F5
  783.99, // G5
  880.0, // A5
  1046.5, // C6
] as const;

/**
 * Self-contained 100% Web Audio API procedural SFX engine.
 * Provides dynamic flight wind and harmonious pentatonic chimes
 * respecting the app's audio state (enabled, muted, volume).
 */
export class ProceduralSfxEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;

  // Dynamic flight wind graph (single looping noise buffer -> BiquadFilterNode -> GainNode)
  private windSource: AudioBufferSourceNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;

  private enabled = false;
  private muted = false;
  private volume = 0.35;
  private proximityNoteIdx = 0;

  public setAudioState(state: SfxAudioState): void {
    this.enabled = state.enabled;
    this.muted = state.muted;
    this.volume = Math.max(0, Math.min(1, state.volume));
    this.updateMasterGain();

    if (!this.enabled || this.muted) {
      this.silenceWindImmediate();
    }
  }

  /**
   * Unlocks/resumes AudioContext on explicit user gesture and initializes the wind graph.
   */
  public unlock(): void {
    if (!this.enabled) return;

    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.setupMasterAndWind();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    this.updateMasterGain();
  }

  private setupMasterAndWind(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(this.effectiveMasterGain(), now);
    this.masterGain.connect(this.ctx.destination);

    // 2-second soft pink-tinted noise buffer for natural wind
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.14;
    }

    this.windSource = this.ctx.createBufferSource();
    this.windSource.buffer = buffer;
    this.windSource.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.setValueAtTime(240, now);
    this.windFilter.Q.setValueAtTime(0.85, now);

    this.windGain = this.ctx.createGain();
    this.windGain.gain.setValueAtTime(0.0001, now);

    this.windSource.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.masterGain);
    this.windSource.start(now);
  }

  private effectiveMasterGain(): number {
    if (!this.enabled || this.muted || this.volume <= 0) {
      return 0.0001;
    }
    return Math.max(0.0001, this.volume * 0.65);
  }

  private updateMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.effectiveMasterGain(), now, 0.06);
  }

  private silenceWindImmediate(): void {
    if (!this.ctx || !this.windGain) return;
    const now = this.ctx.currentTime;
    this.windGain.gain.setTargetAtTime(0.0001, now, 0.05);
  }

  private canPlay(): boolean {
    if (!this.enabled || this.muted || this.volume <= 0) return false;
    if (!this.ctx) {
      this.unlock();
    }
    if (!this.ctx || !this.masterGain) return false;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return true;
  }

  /**
   * Smoothly ramps wind filter frequency & gain while gliding and fades on land.
   */
  public updateFlightWind(
    isGliding: boolean,
    speed: number,
    altitudeAboveGround: number,
  ): void {
    if (!this.ctx || !this.windFilter || !this.windGain) return;

    const now = this.ctx.currentTime;
    if (!this.enabled || this.muted || this.volume <= 0 || !isGliding) {
      this.windGain.gain.setTargetAtTime(0.0001, now, 0.1);
      this.windFilter.frequency.setTargetAtTime(220, now, 0.12);
      return;
    }

    const speedNorm = Math.min(1, Math.max(0, speed / 8));
    const altNorm = Math.min(1, Math.max(0, altitudeAboveGround / 6));

    const targetFreq = 260 + speedNorm * 480 + altNorm * 320;
    const targetGain = 0.045 + speedNorm * 0.13 + altNorm * 0.075;

    this.windFilter.frequency.setTargetAtTime(targetFreq, now, 0.09);
    this.windGain.gain.setTargetAtTime(targetGain, now, 0.09);
  }

  /**
   * Resonant warm Sky-style chime when pressing C / Call button.
   */
  public playSkyCall(): void {
    if (!this.canPlay() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    // Warm F5 + C6 fifth resonance with slight upward vocal-like inflection
    this.playBellVoice(698.46, now, 1.35, 0.22, 675);
    this.playBellVoice(1046.5, now + 0.03, 1.15, 0.11, 1020);
  }

  /**
   * Soft ascending pentatonic shimmer on glide start.
   */
  public playWingSpread(): void {
    if (!this.canPlay() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const notes = [523.25, 698.46, 880.0]; // C5 -> F5 -> A5
    notes.forEach((freq, idx) => {
      this.playBellVoice(freq, now + idx * 0.055, 0.65, 0.09);
    });
  }

  /**
   * Delicate bell note when entering a structure's interactRadius.
   */
  public playProximityChime(): void {
    if (!this.canPlay() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const pool = [523.25, 587.33, 698.46, 880.0]; // C5, D5, F5, A5
    const freq = pool[this.proximityNoteIdx % pool.length];
    this.proximityNoteIdx += 1;
    this.playBellVoice(freq, now, 0.85, 0.11);
  }

  /**
   * Warm ascending pentatonic arpeggio when completing a milestone.
   */
  public playMilestoneComplete(): void {
    if (!this.canPlay() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const arpeggio = [
      PENTATONIC_FREQS[0], // F4
      PENTATONIC_FREQS[2], // A4
      PENTATONIC_FREQS[3], // C5
      PENTATONIC_FREQS[4], // D5
      PENTATONIC_FREQS[5], // F5
      PENTATONIC_FREQS[7], // A5
    ];
    arpeggio.forEach((freq, idx) => {
      this.playBellVoice(freq, now + idx * 0.085, 1.5, idx === arpeggio.length - 1 ? 0.18 : 0.12);
    });
  }

  /**
   * Soft pentatonic chime played at each Journey Time-Lapse stop.
   */
  public playTimeLapseNote(stopIndex: number): void {
    if (!this.canPlay() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const freq = PENTATONIC_FREQS[Math.abs(stopIndex) % PENTATONIC_FREQS.length];
    this.playBellVoice(freq, now, 1.45, 0.105);
  }

  /**
   * Luminous ascending shimmer when entering a teleport portal.
   */
  public playPortalTeleport(): void {
    if (!this.canPlay() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const notes = [PENTATONIC_FREQS[2], PENTATONIC_FREQS[3], PENTATONIC_FREQS[5], PENTATONIC_FREQS[7]];
    notes.forEach((freq, idx) => {
      this.playBellVoice(freq, now + idx * 0.06, 0.9, 0.095);
    });
  }

  /**
   * Warm pentatonic graduation chord ("Bình Minh 15/09/2029").
   */
  public playGraduationDawn(): void {
    if (!this.canPlay() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const chord = [
      { freq: PENTATONIC_FREQS[0], delay: 0.0, dur: 3.1, gain: 0.13 }, // F4
      { freq: PENTATONIC_FREQS[2], delay: 0.09, dur: 2.9, gain: 0.12 }, // A4
      { freq: PENTATONIC_FREQS[3], delay: 0.18, dur: 2.8, gain: 0.13 }, // C5
      { freq: PENTATONIC_FREQS[4], delay: 0.27, dur: 2.7, gain: 0.1 }, // D5
      { freq: PENTATONIC_FREQS[5], delay: 0.36, dur: 2.9, gain: 0.12 }, // F5
      { freq: PENTATONIC_FREQS[6], delay: 0.48, dur: 2.8, gain: 0.09 }, // G5
      { freq: PENTATONIC_FREQS[8], delay: 0.62, dur: 3.2, gain: 0.14 }, // C6
    ];
    chord.forEach(({ freq, delay, dur, gain }) => {
      this.playBellVoice(freq, now + delay, dur, gain);
    });
  }

  /**
   * Uplifting breeze shimmer when entering an updraft wind stream.
   */
  public playUpdraftBoost(): void {
    if (!this.canPlay() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const notes = [PENTATONIC_FREQS[1], PENTATONIC_FREQS[3], PENTATONIC_FREQS[6], PENTATONIC_FREQS[8]];
    notes.forEach((freq, idx) => {
      this.playBellVoice(freq, now + idx * 0.05, 0.72, 0.075, freq * 0.9);
    });
  }

  /**
   * Crystalline ascending chime when collecting a Starlight Mote.
   */
  public playStarCollect(comboCount = 1): void {
    if (!this.canPlay() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const baseIdx = Math.min(PENTATONIC_FREQS.length - 2, Math.max(0, (comboCount - 1) % PENTATONIC_FREQS.length));
    const rootFreq = PENTATONIC_FREQS[baseIdx];
    const fifthFreq = PENTATONIC_FREQS[Math.min(PENTATONIC_FREQS.length - 1, baseIdx + 2)];
    this.playBellVoice(rootFreq, now, 0.9, 0.14);
    this.playBellVoice(fifthFreq, now + 0.06, 1.05, 0.11);
  }

  /**
   * Soft pentatonic chime when triggering a Sky Emote.
   */
  public playEmoteChime(emoteIndex: number): void {
    if (!this.canPlay() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const freq = PENTATONIC_FREQS[(Math.abs(emoteIndex) + 2) % PENTATONIC_FREQS.length];
    this.playBellVoice(freq, now, 0.65, 0.085);
  }

  /**
   * Delicate shutter click + warm memory sparkle when capturing a Photo Snapshot.
   */
  public playPhotoShutter(): void {
    if (!this.canPlay() || !this.ctx || !this.masterGain) return;

    const now = this.ctx.currentTime;
    const clickOsc = this.ctx.createOscillator();
    const clickGain = this.ctx.createGain();
    clickOsc.type = 'triangle';
    clickOsc.frequency.setValueAtTime(1400, now);
    clickOsc.frequency.exponentialRampToValueAtTime(320, now + 0.055);
    clickGain.gain.setValueAtTime(0.09, now);
    clickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    clickOsc.connect(clickGain);
    clickGain.connect(this.masterGain);
    clickOsc.start(now);
    clickOsc.stop(now + 0.07);

    this.playBellVoice(PENTATONIC_FREQS[5], now + 0.04, 0.75, 0.09);
    this.playBellVoice(PENTATONIC_FREQS[8], now + 0.1, 0.9, 0.08);
  }

  private playBellVoice(
    frequency: number,
    startTime: number,
    durationSec: number,
    peakGain: number,
    glideFromFreq?: number,
  ): void {
    if (!this.ctx || !this.masterGain) return;

    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const overtoneGain = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    osc.type = 'sine';
    if (glideFromFreq !== undefined) {
      osc.frequency.setValueAtTime(glideFromFreq, startTime);
      osc.frequency.exponentialRampToValueAtTime(frequency, startTime + 0.09);
    } else {
      osc.frequency.setValueAtTime(frequency, startTime);
    }

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(frequency * 2, startTime);
    overtoneGain.gain.setValueAtTime(0.16, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, startTime);
    filter.frequency.exponentialRampToValueAtTime(520, startTime + durationSec);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(filter);
    overtone.connect(overtoneGain);
    overtoneGain.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);

    osc.start(startTime);
    overtone.start(startTime);
    osc.stop(startTime + durationSec + 0.04);
    overtone.stop(startTime + durationSec + 0.04);
  }

  public dispose(): void {
    if (this.windSource) {
      try {
        this.windSource.stop();
        this.windSource.disconnect();
      } catch {
        // Ignore already stopped source
      }
      this.windSource = null;
    }
    this.windFilter?.disconnect();
    this.windFilter = null;
    this.windGain?.disconnect();
    this.windGain = null;
    this.masterGain?.disconnect();
    this.masterGain = null;

    if (this.ctx) {
      const ctxToClose = this.ctx;
      this.ctx = null;
      void ctxToClose.close();
    }
  }
}

export const proceduralSfx = new ProceduralSfxEngine();
