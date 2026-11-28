/**
 * Self-contained Web Audio API ambient felt-piano and warm pad synthesizer.
 * Starts only on explicit user interaction (never auto-plays).
 */
export class AmbientJournalSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private loopTimer: number | null = null;
  private padOscillators: OscillatorNode[] = [];
  private isPlaying = false;
  private isMuted = false;
  private volume = 0.35;
  private chordIndex = 0;

  // Warm, contemplative chord voicings (Fmaj7 -> Dm9 -> Bbmaj7 -> C6)
  private readonly chords: number[][] = [
    [174.61, 220.0, 261.63, 329.63, 392.0], // Fmaj9
    [146.83, 220.0, 261.63, 329.63, 349.23], // Dm9
    [116.54, 174.61, 220.0, 293.66, 349.23], // Bbmaj7
    [130.81, 196.0, 220.0, 261.63, 329.63], // C6
  ];

  public start(): void {
    if (this.isPlaying) return;

    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (!AudioCtx) {
      return;
    }

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    const now = this.ctx.currentTime;
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.setValueAtTime(0.0001, now);
    this.masterGain.gain.linearRampToValueAtTime(this.effectiveGain(), now + 1.4);
    this.masterGain.connect(this.ctx.destination);

    this.padFilter = this.ctx.createBiquadFilter();
    this.padFilter.type = 'lowpass';
    this.padFilter.frequency.setValueAtTime(520, now);
    this.padFilter.Q.setValueAtTime(0.7, now);
    this.padFilter.connect(this.masterGain);

    this.startWarmPad(now);
    this.isPlaying = true;
    this.scheduleNextPhrase();
  }

  public stop(): void {
    if (!this.isPlaying) return;
    this.isPlaying = false;

    if (this.loopTimer !== null) {
      window.clearTimeout(this.loopTimer);
      this.loopTimer = null;
    }

    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(this.masterGain.gain.value, 0.0001), now);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.6);
    }

    const oscsToStop = [...this.padOscillators];
    this.padOscillators = [];

    window.setTimeout(() => {
      oscsToStop.forEach((osc) => {
        try {
          osc.stop();
          osc.disconnect();
        } catch {
          // Ignore already stopped oscillators
        }
      });
    }, 650);
  }

  public setVolume(nextVolume: number): void {
    this.volume = Math.max(0, Math.min(1, nextVolume));
    this.updateGainRamp();
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    this.updateGainRamp();
  }

  public dispose(): void {
    this.stop();
    if (this.ctx) {
      const ctxToClose = this.ctx;
      this.ctx = null;
      window.setTimeout(() => {
        void ctxToClose.close();
      }, 700);
    }
  }

  private effectiveGain(): number {
    if (this.isMuted) return 0.0001;
    return Math.max(0.0001, this.volume * 0.45);
  }

  private updateGainRamp(): void {
    if (!this.ctx || !this.masterGain || !this.isPlaying) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(this.masterGain.gain.value, 0.0001), now);
    this.masterGain.gain.linearRampToValueAtTime(this.effectiveGain(), now + 0.15);
  }

  private startWarmPad(now: number): void {
    if (!this.ctx || !this.padFilter) return;

    const padFrequencies = [174.61, 261.63]; // F3 + C4 gentle drone
    padFrequencies.forEach((freq, idx) => {
      if (!this.ctx || !this.padFilter) return;
      const osc = this.ctx.createOscillator();
      const padGain = this.ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      osc.detune.setValueAtTime(idx === 0 ? -4 : 5, now);

      padGain.gain.setValueAtTime(idx === 0 ? 0.12 : 0.05, now);
      osc.connect(padGain);
      padGain.connect(this.padFilter);
      osc.start(now);
      this.padOscillators.push(osc);
    });
  }

  private scheduleNextPhrase(): void {
    if (!this.isPlaying || !this.ctx || !this.masterGain) return;

    const chord = this.chords[this.chordIndex % this.chords.length];
    this.chordIndex += 1;

    // Play a soft arpeggiated felt-piano pattern over 4.8 seconds
    const noteOffsets = [0, 0.75, 1.5, 2.35, 3.1];
    chord.forEach((freq, idx) => {
      const offset = noteOffsets[idx % noteOffsets.length];
      this.playFeltNote(freq, offset, 2.8, idx === 0 ? 0.18 : 0.12);
    });

    // Subtle upper melody sparkle on alternate chords
    if (this.chordIndex % 2 === 0) {
      this.playFeltNote(chord[3] * 2, 3.65, 2.4, 0.07);
    }

    this.loopTimer = window.setTimeout(() => {
      this.scheduleNextPhrase();
    }, 4800);
  }

  private playFeltNote(
    frequency: number,
    delaySec: number,
    durationSec: number,
    peakGain: number,
  ): void {
    if (!this.ctx || !this.masterGain || !this.isPlaying) return;

    const startTime = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const noteGain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, startTime);

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(frequency * 2, startTime);

    const overtoneGain = this.ctx.createGain();
    overtoneGain.gain.setValueAtTime(0.14, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(900, startTime);
    filter.frequency.exponentialRampToValueAtTime(280, startTime + durationSec);

    noteGain.gain.setValueAtTime(0.0001, startTime);
    noteGain.gain.linearRampToValueAtTime(peakGain, startTime + 0.06);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, startTime + durationSec);

    osc.connect(filter);
    overtone.connect(overtoneGain);
    overtoneGain.connect(filter);
    filter.connect(noteGain);
    noteGain.connect(this.masterGain);

    osc.start(startTime);
    overtone.start(startTime);
    osc.stop(startTime + durationSec + 0.05);
    overtone.stop(startTime + durationSec + 0.05);
  }
}
