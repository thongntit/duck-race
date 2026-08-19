import type { RaceMode } from '../game/RaceMode';

export type AudioCue = 'click' | 'start' | 'event' | 'fall' | 'banana' | 'lightning' | 'finish' | 'win';
type MusicMode = RaceMode | 'landing';

/** Lightweight Web Audio SFX plus a licensed, loopable race-theme bed. */
const MUSIC_TRACKS: Record<MusicMode, string> = {
  landing: '/audio/duck-derby-theme.mp3',
  road: '/audio/road-race-theme.mp3',
  water: '/audio/water-race-theme.mp3',
  air: '/audio/air-race-theme.mp3',
};

export class AudioSystem {
  private context: AudioContext | null = null;
  private unlocked = false;
  private muted = false;
  private activeMusicMode: MusicMode | null = null;
  private readonly music = new Audio();
  private readonly raceMasterThrow = new Audio('/audio/race-master-throw-generated.mp3');
  private readonly raceMasterImpact = new Audio('/audio/race-master-impact-generated.mp3');
  private readonly bananaSlip = new Audio('/audio/banana-slip-generated.mp3');
  private readonly lightningStrike = new Audio('/audio/lightning-strike-generated.mp3');

  constructor() {
    this.music.loop = true;
    this.music.preload = 'auto';
    // Intentional headroom keeps Race Master's throws and finish calls on top.
    this.music.volume = 0.34;
    this.raceMasterThrow.preload = 'auto';
    this.raceMasterImpact.preload = 'auto';
    this.bananaSlip.preload = 'auto';
    this.lightningStrike.preload = 'auto';
  }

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
      this.music.pause();
      void this.context?.suspend();
    } else {
      void this.unlock();
    }
  }

  startMusic(mode: RaceMode): void {
    this.startTrack(mode);
  }

  startLandingMusic(): void {
    this.startTrack('landing');
  }

  private startTrack(mode: MusicMode): void {
    if (!this.unlocked || this.muted) return;
    if (this.activeMusicMode !== mode) {
      this.music.pause();
      this.music.src = MUSIC_TRACKS[mode];
      this.music.load();
      this.activeMusicMode = mode;
    }
    void this.music.play().catch(() => {
      // A browser can still deny playback until the next explicit game interaction.
    });
  }

  stopMusic(): void {
    this.activeMusicMode = null;
    this.music.pause();
    this.music.currentTime = 0;
  }

  setPaused(paused: boolean): void {
    if (paused) this.music.pause();
  }

  playRaceMasterThrow(kind: string): void {
    if (!this.unlocked || this.muted) return;
    this.playSample(this.raceMasterThrow, 0.46, kind === 'boost' ? 1.08 : kind === 'lightning' ? 0.92 : 1);
    if (kind === 'boost') return;
    window.setTimeout(() => this.playSample(this.raceMasterImpact, kind === 'lightning' ? 0.22 : 0.3, kind === 'banana' ? 1.13 : 0.96), 520);
  }

  cue(cue: AudioCue, pitch = 1): void {
    if (!this.context || !this.unlocked || this.muted || this.context.state !== 'running') return;
    if (cue === 'banana') {
      this.playSample(this.bananaSlip, 0.44, pitch);
      return;
    }
    if (cue === 'lightning') {
      this.playSample(this.lightningStrike, 0.52, pitch);
      return;
    }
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
    oscillator.type = cue === 'fall' ? 'sawtooth' : cue === 'event' ? 'square' : 'triangle';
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
    this.stopMusic();
    this.music.removeAttribute('src');
    this.music.load();
    this.raceMasterThrow.removeAttribute('src');
    this.raceMasterImpact.removeAttribute('src');
    this.bananaSlip.removeAttribute('src');
    this.lightningStrike.removeAttribute('src');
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

  private playSample(sample: HTMLAudioElement, volume: number, playbackRate: number): void {
    if (this.muted) return;
    const instance = sample.cloneNode() as HTMLAudioElement;
    instance.volume = volume;
    instance.playbackRate = playbackRate;
    void instance.play().catch(() => {
      // The next explicit player interaction can unlock a browser that blocks playback.
    });
  }
}
