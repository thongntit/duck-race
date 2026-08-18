export type AudioCue = 'click' | 'start' | 'event' | 'fall' | 'banana' | 'lightning' | 'finish' | 'win';

/** Procedural SFX keeps this toy randomizer self-contained and offline-friendly. */
export class AudioSystem {
  private context: AudioContext | null = null;
  private unlocked = false;
  private muted = false;

  async unlock(): Promise<void> {
    if (this.muted) return;
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    if (!this.context) this.context = new AudioContextClass();
    if (this.context.state !== 'running') await this.context.resume();
    this.unlocked = true;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      void this.context?.suspend();
    } else {
      void this.unlock();
    }
  }

  cue(cue: AudioCue, pitch = 1): void {
    if (!this.context || !this.unlocked || this.muted || this.context.state !== 'running') return;
    const now = this.context.currentTime;
    const patterns: Record<AudioCue, [number, number, number]> = {
      click: [280, 1.03, 0.07],
      start: [420, 1.48, 0.18],
      event: [330, 1.22, 0.16],
      fall: [190, 0.52, 0.28],
      banana: [270, 0.68, 0.22],
      lightning: [760, 0.38, 0.24],
      finish: [520, 1.62, 0.2],
      win: [620, 1.74, 0.34],
    };
    const [frequency, endRatio, duration] = patterns[cue];
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = cue === 'fall' ? 'sawtooth' : cue === 'event' || cue === 'lightning' || cue === 'banana' ? 'square' : 'triangle';
    oscillator.frequency.setValueAtTime(frequency * pitch, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(80, frequency * endRatio * pitch), now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(cue === 'win' ? 0.12 : 0.07, now + Math.min(0.035, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain).connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
    if (cue === 'win') this.chord(now, pitch);
  }

  dispose(): void {
    void this.context?.close();
    this.context = null;
    this.unlocked = false;
  }

  private chord(now: number, pitch: number): void {
    if (!this.context) return;
    for (const [offset, ratio] of [[0, 1], [0.03, 1.25], [0.06, 1.5]] as const) {
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(620 * ratio * pitch, now + offset * 0.03);
      gain.gain.setValueAtTime(0.0001, now + offset * 0.03);
      gain.gain.exponentialRampToValueAtTime(0.04, now + offset * 0.03 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
      oscillator.connect(gain).connect(this.context.destination);
      oscillator.start(now + offset * 0.03);
      oscillator.stop(now + 0.52);
    }
  }
}
