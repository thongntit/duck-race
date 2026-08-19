import { getRaceModeConfig, type RaceMode, type RaceModeSelection } from '../game/RaceMode';

export type HudActions = {
  onStart: () => void;
  onReplay: () => void;
  onEditLineup: () => void;
  onModeChange: (mode: RaceModeSelection) => void;
  onPause: () => void;
  onSound: () => void;
  onCamera: () => void;
};

export type HudDuckRow = {
  name: string;
  progress: number;
  status: string;
  color: string;
};

export class Hud {
  private readonly setupScreen = this.getElement('#setup-screen');
  private readonly raceHud = this.getElement('#race-hud');
  private readonly resultsScreen = this.getElement('#results-screen');
  private readonly pauseScreen = this.getElement('#pause-screen');
  private readonly namesInput = this.getElement<HTMLTextAreaElement>('#names-input');
  private readonly nameCount = this.getElement('#name-count');
  private readonly durationInput = this.getElement<HTMLInputElement>('#duration-input');
  private readonly statusLabel = this.getElement('#phase-label');
  private readonly timerLabel = this.getElement('#race-timer');
  private readonly durationLabel = this.getElement('#race-duration-label');
  private readonly modeLabel = this.getElement('#race-mode-label');
  private readonly eventToast = this.getElement('#event-toast');
  private readonly eventTitle = this.getElement('#event-title');
  private readonly eventDetail = this.getElement('#event-detail');
  private readonly countdownCallout = this.getElement('#countdown-callout');
  private readonly countdownNumber = this.getElement('#countdown-number');
  private readonly countdownCaption = this.getElement('#countdown-caption');
  private readonly standings = this.getElement('#standings');
  private readonly winnerName = this.getElement('#winner-name');
  private readonly winnerMeta = this.getElement('#winner-meta');
  private readonly liveBoard = this.getElement('#live-board');
  private readonly startButton = this.getElement<HTMLButtonElement>('#start-button');
  private readonly replayButton = this.getElement<HTMLButtonElement>('#replay-button');
  private readonly editButton = this.getElement<HTMLButtonElement>('#edit-lineup');
  private readonly pauseButton = this.getElement<HTMLButtonElement>('#pause-button');
  private readonly soundButton = this.getElement<HTMLButtonElement>('#sound-button');
  private readonly setupSoundButton = this.getElement<HTMLButtonElement>('#setup-sound-button');
  private readonly cameraButton = this.getElement<HTMLButtonElement>('#camera-button');
  private readonly resumeButton = this.getElement<HTMLButtonElement>('#resume-button');
  private readonly helper = this.getElement('#name-helper');
  private readonly flash = this.getElement('#screen-flash');
  private readonly modeButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-race-mode]'));
  private isMuted = false;
  private toastTimer = 0;
  private countdownTimer = 0;
  private selectedMode: RaceModeSelection = 'random';
  private onModeChange: (mode: RaceModeSelection) => void = () => undefined;

  constructor() {
    this.namesInput.addEventListener('input', () => this.refreshNameCount());
    for (const button of this.modeButtons) {
      button.addEventListener('click', () => {
        const mode = button.dataset.raceMode;
        if (!isRaceMode(mode)) return;
        this.setMode(mode);
        this.onModeChange(mode);
      });
    }
    this.refreshNameCount();
    this.setMode(this.selectedMode);
  }

  bind(actions: HudActions): void {
    this.onModeChange = actions.onModeChange;
    this.startButton.addEventListener('click', actions.onStart);
    this.replayButton.addEventListener('click', actions.onReplay);
    this.editButton.addEventListener('click', actions.onEditLineup);
    this.pauseButton.addEventListener('click', actions.onPause);
    this.resumeButton.addEventListener('click', actions.onPause);
    this.soundButton.addEventListener('click', actions.onSound);
    this.setupSoundButton.addEventListener('click', actions.onSound);
    this.cameraButton.addEventListener('click', actions.onCamera);
  }

  readNames(): string[] {
    const fallback = ['Waddles', 'Quack Sparrow', 'Mayo', 'Sir Flaps-a-lot', 'Nugget', 'Duchess Bill'];
    const names = this.namesInput.value
      .split(/[\n,]+/)
      .map((name) => name.trim().replace(/\s+/g, ' '))
      .filter(Boolean);
    return names.length >= 2 ? names : fallback;
  }

  readDuration(): number {
    const parsed = Number(this.durationInput.value);
    if (!Number.isFinite(parsed)) return 20;
    return Math.min(120, Math.max(5, Math.round(parsed)));
  }

  readMode(): RaceModeSelection {
    return this.selectedMode;
  }

  setMode(mode: RaceModeSelection): void {
    this.selectedMode = mode;
    const config = getRaceModeConfig(mode);
    for (const button of this.modeButtons) {
      const isSelected = button.dataset.raceMode === mode;
      button.classList.toggle('is-selected', isSelected);
      button.setAttribute('aria-pressed', String(isSelected));
    }
    this.startButton.innerHTML = `Start ${config.selectorLabel.toLowerCase()} race <span aria-hidden="true">↗</span>`;
    this.modeLabel.textContent = config.courseLabel;
  }

  showSetup(): void {
    this.setupScreen.classList.remove('is-hidden');
    this.raceHud.classList.add('is-hidden');
    this.resultsScreen.classList.add('is-hidden');
    this.pauseScreen.classList.add('is-hidden');
    this.eventToast.classList.add('is-hidden');
    this.clearCountdown();
    this.setCameraView('Chase cam', false);
    this.startButton.focus({ preventScroll: true });
  }

  showRace(duration: number, mode: RaceMode): void {
    this.setupScreen.classList.add('is-hidden');
    this.raceHud.classList.remove('is-hidden');
    this.resultsScreen.classList.add('is-hidden');
    this.pauseScreen.classList.add('is-hidden');
    this.clearCountdown();
    this.durationLabel.textContent = `${Math.round(duration)}s RACE`;
    this.modeLabel.textContent = getRaceModeConfig(mode).courseLabel;
    this.setCameraView('Chase cam', true);
    this.setPaused(false);
  }

  showResults(
    winner: string,
    winnerTime: number,
    rows: HudDuckRow[],
    mode: RaceMode,
    selection: RaceModeSelection = mode,
  ): void {
    this.raceHud.classList.remove('is-hidden');
    this.resultsScreen.classList.remove('is-hidden');
    this.pauseScreen.classList.add('is-hidden');
    this.clearCountdown();
    this.setCameraView('Finish cam', false);
    this.setMode(selection);
    this.modeLabel.textContent = getRaceModeConfig(mode).courseLabel;
    this.winnerName.textContent = winner;
    this.winnerMeta.textContent = `${getRaceModeConfig(mode).label} · crossed the line in ${formatTime(winnerTime)} · fate approved`;
    this.standings.innerHTML = rows
      .map(
        (row, index) => `
          <div class="standing-row ${index === 0 ? 'is-winner' : ''}">
            <span class="standing-rank">${String(index + 1).padStart(2, '0')}</span>
            <span class="standing-swatch" style="--row-color:${row.color}"></span>
            <span class="standing-name">${escapeHtml(row.name)}</span>
            <span class="standing-status">${escapeHtml(row.status)}</span>
          </div>`,
      )
      .join('');
  }

  updateRace(
    phase: string,
    raceTime: number,
    countdown: number,
    rows: HudDuckRow[],
    leader: string,
  ): void {
    this.statusLabel.textContent = phase;
    this.timerLabel.textContent = formatTime(raceTime);
    this.liveBoard.innerHTML = rows
      .slice(0, 5)
      .map(
        (row, index) => `
          <div class="live-row ${index === 0 ? 'is-leading' : ''}">
            <span class="live-rank">${index + 1}</span>
            <span class="live-swatch" style="--row-color:${row.color}"></span>
            <span class="live-name">${escapeHtml(row.name)}</span>
            <span class="live-distance">${Math.round(row.progress * 100)}%</span>
          </div>`,
      )
      .join('');
    void countdown;
    this.liveBoard.setAttribute('aria-label', `Leader ${leader}`);
  }

  showCountdown(step: number): void {
    window.clearTimeout(this.countdownTimer);
    window.clearTimeout(this.toastTimer);
    this.eventToast.classList.add('is-hidden');
    this.countdownCallout.classList.remove('is-hidden', 'is-go');
    this.countdownNumber.textContent = String(step);
    this.countdownCaption.textContent = step === 1 ? 'LAST QUACK' : 'GET READY';
    this.countdownCallout.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.68)', opacity: 0 },
        { transform: 'translate(-50%, -50%) scale(1.08)', opacity: 1, offset: 0.62 },
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
      ],
      { duration: 420, easing: 'cubic-bezier(.2,.9,.25,1)' },
    );
  }

  showGo(): void {
    window.clearTimeout(this.countdownTimer);
    this.countdownCallout.classList.remove('is-hidden');
    this.countdownCallout.classList.add('is-go');
    this.countdownNumber.textContent = 'GO!';
    this.countdownCaption.textContent = 'RACE!';
    this.countdownCallout.animate(
      [
        { transform: 'translate(-50%, -50%) scale(0.72)', opacity: 0 },
        { transform: 'translate(-50%, -50%) scale(1.12)', opacity: 1, offset: 0.56 },
        { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 },
      ],
      { duration: 430, easing: 'cubic-bezier(.2,.9,.25,1)' },
    );
    this.countdownTimer = window.setTimeout(() => this.clearCountdown(), 900);
  }

  clearCountdown(): void {
    window.clearTimeout(this.countdownTimer);
    this.countdownCallout.classList.add('is-hidden');
  }

  showEvent(title: string, detail: string, color: string): void {
    this.clearCountdown();
    this.showToast(title, detail, color, 1950);
    this.flash.animate(
      [{ opacity: 0 }, { opacity: 0.14 }, { opacity: 0 }],
      { duration: 220, easing: 'ease-out' },
    );
  }

  setPaused(paused: boolean): void {
    if (paused) {
      this.pauseScreen.classList.remove('is-hidden');
      this.pauseButton.textContent = 'Resume';
    } else {
      this.pauseScreen.classList.add('is-hidden');
      this.pauseButton.textContent = 'Pause';
    }
  }

  setMuted(muted: boolean): void {
    this.isMuted = muted;
    for (const button of [this.soundButton, this.setupSoundButton]) {
      button.textContent = muted ? 'Sound off' : 'Sound on';
      button.setAttribute('aria-pressed', String(muted));
      button.setAttribute('aria-label', muted ? 'Unmute game audio' : 'Mute game audio');
    }
  }

  setCameraView(label: string, enabled = true): void {
    this.cameraButton.textContent = label;
    this.cameraButton.disabled = !enabled;
    this.cameraButton.setAttribute('aria-label', `Change camera angle. Current view: ${label}`);
    this.cameraButton.title = enabled ? 'Change camera angle' : 'Finish camera is locked for the final rush';
  }

  flashWinner(): void {
    this.winnerName.animate(
      [{ transform: 'translateY(12px)', opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }],
      { duration: 550, easing: 'cubic-bezier(.2,.9,.25,1)' },
    );
  }

  setNameHelper(message: string, isError = false): void {
    this.helper.textContent = message;
    this.helper.classList.toggle('is-error', isError);
  }

  get muted(): boolean {
    return this.isMuted;
  }

  private showToast(title: string, detail: string, color: string, duration: number): void {
    window.clearTimeout(this.toastTimer);
    this.eventTitle.textContent = title;
    this.eventDetail.textContent = detail;
    this.eventToast.style.setProperty('--toast-color', color);
    this.eventToast.classList.remove('is-hidden');
    this.eventToast.animate(
      [{ transform: 'translate(-50%, -12px)', opacity: 0 }, { transform: 'translate(-50%, 0)', opacity: 1 }],
      { duration: 180, easing: 'ease-out', fill: 'forwards' },
    );
    this.toastTimer = window.setTimeout(() => {
      this.eventToast.classList.add('is-hidden');
    }, duration);
  }

  private refreshNameCount(): void {
    const count = this.namesInput.value
      .split(/[\n,]+/)
      .map((name) => name.trim())
      .filter(Boolean).length;
    this.nameCount.textContent = count === 0 ? 'ADD NAMES' : `${count} RACER${count === 1 ? '' : 'S'}`;
    this.startButton.disabled = count > 0 && count < 2;
    this.setNameHelper(count === 1 ? 'Add one more duck to unlock the gate.' : 'Unlimited racers · one name per line · no skill required');
  }

  private getElement<T extends HTMLElement = HTMLElement>(selector: string): T {
    const element = document.querySelector<T>(selector);
    if (!element) throw new Error(`Missing HUD element: ${selector}`);
    return element;
  }
}

function isRaceMode(value: string | undefined): value is RaceModeSelection {
  return value === 'random' || value === 'road' || value === 'water' || value === 'air';
}

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, '0');
  const remainder = (seconds % 60).toFixed(1).padStart(4, '0');
  return `${minutes}:${remainder}`;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>'"]/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    "'": '&#39;',
    '"': '&quot;',
  })[character] ?? character);
}
