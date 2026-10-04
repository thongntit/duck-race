import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { TripoDuckAsset } from '../assets/TripoDuckAsset';
import { DuckFactory, type DuckEventVisual, type DuckVisual } from '../assets/modelFactories/DuckFactory';
import { GameMasterVisual, type GameMasterThrowKind } from '../assets/modelFactories/GameMasterFactory';
import { laneToX, WorldPropKit } from '../assets/modelFactories/WorldPropKit';
import { MaterialLibrary } from '../assets/MaterialLibrary';
import { Loop } from '../core/Loop';
import { createRenderer, resizeRenderer } from '../core/Renderer';
import { AudioSystem, type AudioCue } from '../systems/AudioSystem';
import { CameraRig } from '../systems/CameraRig';
import { Hud, type HudDuckRow } from '../systems/Hud';
import { VfxSystem } from '../systems/VfxSystem';
import { WinnerShowcase } from '../systems/WinnerShowcase';
import { createSeededRandom } from '../utils/random';
import {
  getRaceModeConfig,
  RACE_WORLD_ORDER,
  type RaceEventKind,
  type RaceMode,
  type RaceModeSelection,
} from './RaceMode';

const LANE_COUNT = 8;
const START_Z = 15.5;
const FINISH_Z = -25.5;
const DEFAULT_RACE_DURATION = 20;
const MIN_RACE_DURATION = 5;
const MAX_RACE_DURATION = 120;
const COUNTDOWN_DURATION = 3;
const FINAL_SPRINT_THRESHOLD = 0.82;

type RaceState = 'setup' | 'countdown' | 'racing' | 'final' | 'complete';
type EventKind = RaceEventKind;

type ScheduledEvent = {
  at: number;
  kind: EventKind;
  applied: boolean;
};

type EventLogEntry = {
  kind: string;
  time: number;
  targets: string[];
  targetRanks: number[];
  effect: string;
};

type BananaHazard = {
  target: RaceDuck;
  progress: number;
  vfxId: number;
  expiresAt: number;
  eventLog: EventLogEntry;
};

type RaceDuck = {
  name: string;
  lane: number;
  laneX: number;
  visual: DuckVisual;
  basePace: number;
  startZ: number;
  courseLength: number;
  progress: number;
  speedMultiplier: number;
  modifierUntil: number;
  event: DuckEventVisual;
  finished: boolean;
  finishTime: number;
  finishRank: number;
};

export class Game {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(49, 1, 0.1, 100);
  private readonly materials = new MaterialLibrary();
  private readonly worldKit = new WorldPropKit(this.materials);
  private readonly generatedDuckAsset = new TripoDuckAsset();
  private readonly duckFactory = new DuckFactory(this.materials);
  private readonly gameMaster = new GameMasterVisual(this.duckFactory, this.materials);
  private readonly vfx = new VfxSystem(this.scene);
  private readonly winnerShowcase = new WinnerShowcase(document.querySelector<HTMLCanvasElement>('#winner-model-canvas') ?? (() => { throw new Error('Missing winner showcase canvas.'); })());
  private readonly audio = new AudioSystem();
  private readonly hud = new Hud();
  private readonly cameraRig = new CameraRig(this.camera);
  private readonly hemisphereLight = new THREE.HemisphereLight(0xf9eac8, 0x18333a, 1.8);
  private readonly keyLight = new THREE.DirectionalLight(0xffefd0, 3.2);
  private readonly rimLight = new THREE.DirectionalLight(0x7fc9d0, 1.8);
  private readonly worlds = new Map<RaceMode, THREE.Group>();
  private readonly loop = new Loop(
    (delta, elapsed) => this.update(delta, elapsed),
    () => this.render(),
  );
  private readonly packCenter = new THREE.Vector3();
  private readonly lastPackCenter = new THREE.Vector3();
  private readonly environmentTexture: THREE.Texture | null = null;
  readonly ready: Promise<void>;
  private generatedDuckTemplate: THREE.Group | null = null;
  private disposed = false;
  private readonly sessionSeed = readSessionSeed();
  private currentRaceSeed = this.sessionSeed;
  private rng = createSeededRandom(this.sessionSeed);
  private readonly onKeyDown = (event: KeyboardEvent) => this.handleKeyDown(event);
  private readonly onFirstInteraction = () => {
    void this.audio.unlock().then(() => {
      if (this.state === 'setup') this.audio.startLandingMusic();
    });
  };
  private ducks: RaceDuck[] = [];
  private scheduledEvents: ScheduledEvent[] = [];
  private frame = 0;
  private raceTime = 0;
  private raceDuration = DEFAULT_RACE_DURATION;
  private countdown = COUNTDOWN_DURATION;
  private previewTime = 0;
  private state: RaceState = 'setup';
  private paused = false;
  private reducedMotion = false;
  private muted = false;
  private finalTriggered = false;
  private runCounter = 0;
  private testSeed: number | null = null;
  private testDuration: number | null = null;
  private winner = '';
  private finishCount = 0;
  private eventLog: EventLogEntry[] = [];
  private bananaHazards: BananaHazard[] = [];
  private raceMode: RaceMode = 'road';

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ready = this.generatedDuckAsset.ready
      .then((template) => {
        if (!template || this.disposed) return;
        this.generatedDuckTemplate = template;
        for (const duck of this.ducks) duck.visual.setGeneratedModel(template);
        this.publishDiagnostics();
      })
      .catch((error) => {
        console.warn('[Game] Generated duck asset failed; procedural duck remains active.', error);
      });
    this.renderer = createRenderer(canvas);
    this.renderer.toneMappingExposure = 1.08;
    this.createScene();
    this.hud.bind({
      onStart: () => this.beginRace(this.hud.readNames()),
      onReplay: () => this.beginRace(this.hud.readNames()),
      onEditLineup: () => this.returnToSetup(),
      onModeChange: (mode) => this.setRaceMode(mode),
      onPause: () => this.togglePause(),
      onSound: () => this.toggleSound(),
      onCamera: () => this.changeCamera(),
    });
    this.raceMode = this.resolveRaceMode(this.hud.readMode(), this.sessionSeed);
    this.applyRaceMode();
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('pointerdown', this.onFirstInteraction, { once: true });
    this.buildDucks(this.hud.readNames());
    this.cameraRig.snapSetup();
    resizeRenderer(this.renderer, this.camera, 1.75);
    this.installTestHooks();
    this.publishDiagnostics();
  }

  start(): void {
    this.loop.start();
  }

  dispose(): void {
    this.disposed = true;
    this.loop.stop();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('pointerdown', this.onFirstInteraction);
    this.audio.dispose();
    this.clearDucks();
    this.generatedDuckAsset.dispose();
    this.gameMaster.dispose();
    this.vfx.dispose();
    this.winnerShowcase.dispose();
    this.worldKit.dispose();
    this.duckFactory.dispose();
    this.materials.dispose();
    this.environmentTexture?.dispose();
    this.renderer.dispose();
    window.__THREE_GAME_DIAGNOSTICS__ = undefined;
    window.__THREE_GAME_TEST_HOOKS__ = undefined;
  }

  private update(delta: number, elapsed: number): void {
    this.frame += 1;
    const safeDelta = Math.min(delta, 0.05);
    resizeRenderer(this.renderer, this.camera, 1.75);

    if (this.paused) {
      this.publishDiagnostics();
      return;
    }

    const animationDelta = this.reducedMotion ? 0 : safeDelta;
    if (this.state === 'setup') {
      this.previewTime += animationDelta;
      this.updateVisuals(animationDelta, this.previewTime, 0);
      this.cameraRig.update(animationDelta || safeDelta, this.packCenter, FINISH_Z, START_Z);
    } else if (this.state === 'countdown') {
      const previousStep = Math.ceil(this.countdown);
      this.countdown = Math.max(0, this.countdown - safeDelta);
      const nextStep = Math.ceil(this.countdown);
      if (nextStep > 0 && nextStep !== previousStep) this.hud.showCountdown(nextStep);
      this.previewTime += animationDelta;
      this.updateVisuals(animationDelta, this.previewTime, 0);
      this.cameraRig.update(safeDelta, this.packCenter, FINISH_Z, START_Z);
      if (this.countdown <= 0) {
        this.state = 'racing';
        this.raceTime = 0;
        this.hud.showEvent('GO!', 'the gate has lost control of the situation', '#80d4bd');
        this.hud.showGo();
        this.playCue('start', 1);
      }
    } else if (this.state === 'racing' || this.state === 'final') {
      this.raceTime += safeDelta;
      this.applyScheduledEvents();
      this.updateRace(safeDelta, animationDelta);
      this.updateBananaHazards();
      if (!this.finalTriggered && (this.leadingProgress() >= FINAL_SPRINT_THRESHOLD || this.raceTime >= this.raceDuration * FINAL_SPRINT_THRESHOLD)) this.startFinalSprint();
      if (this.finishCount < this.ducks.length && this.raceTime >= this.raceDuration * 1.45) this.finishRemainingAtTimeLimit();
      if (this.finishCount === this.ducks.length) this.completeRace();
    } else {
      this.updateVisuals(animationDelta, this.raceTime, 0);
      this.cameraRig.update(safeDelta, this.packCenter, FINISH_Z, START_Z);
    }

    this.updateAirAmbience(elapsed);
    this.updateWaterAmbience(elapsed);
    this.winnerShowcase.update(elapsed, this.reducedMotion);
    this.gameMaster.update(animationDelta, this.state === 'setup' ? this.previewTime : this.raceTime);
    this.vfx.update(animationDelta);
    this.updateHud();
    this.publishDiagnostics();
    void elapsed;
  }

  private render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  private createScene(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(room, 0.04).texture;
    this.scene.environmentIntensity = 0.68;
    pmrem.dispose();
    this.hemisphereLight.name = 'softSkyFill';
    this.keyLight.name = 'warmKeyLight';
    this.keyLight.position.set(-9, 17, 12);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 58;
    this.keyLight.shadow.camera.left = -20;
    this.keyLight.shadow.camera.right = 20;
    this.keyLight.shadow.camera.top = 22;
    this.keyLight.shadow.camera.bottom = -22;
    this.keyLight.shadow.bias = -0.0002;
    this.rimLight.name = 'coolRimLight';
    this.rimLight.position.set(11, 8, -26);
    this.scene.add(this.hemisphereLight, this.keyLight, this.rimLight);

    for (const mode of RACE_WORLD_ORDER) {
      const world = this.worldKit.createTrack(LANE_COUNT, START_Z, FINISH_Z, mode);
      world.visible = mode === this.raceMode;
      this.worlds.set(mode, world);
      this.scene.add(world);
    }
    const masterIsMobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches;
    this.gameMaster.root.position.set(masterIsMobile ? -5.1 : -6.8, 0.02, -5.5);
    this.gameMaster.root.scale.setScalar(masterIsMobile ? 0.82 : 1);
    this.scene.add(this.gameMaster.root);
    this.applyRaceMode();
  }

  private applyRaceMode(): void {
    const config = getRaceModeConfig(this.raceMode);
    const shadowsEnabled = this.raceMode !== 'water';
    this.scene.background = new THREE.Color(config.background);
    this.scene.fog = new THREE.Fog(config.fog, config.fogNear, config.fogFar);
    this.renderer.toneMappingExposure = config.exposure;
    this.renderer.shadowMap.enabled = shadowsEnabled;
    this.keyLight.castShadow = shadowsEnabled;
    this.hemisphereLight.color.set(config.hemisphereSky);
    this.hemisphereLight.groundColor.set(config.hemisphereGround);
    this.keyLight.color.set(config.keyLight);
    this.rimLight.color.set(config.rimLight);
    this.cameraRig.setRaceMode(this.raceMode);
    for (const [mode, world] of this.worlds.entries()) world.visible = mode === this.raceMode;

    const masterIsMobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches;
    const masterY = this.raceMode === 'air' ? 2.4 : this.raceMode === 'water' ? 0.12 : 0.02;
    this.gameMaster.root.position.set(masterIsMobile ? -5.1 : -6.8, masterY, -5.5);
    this.gameMaster.root.scale.setScalar(masterIsMobile ? 0.82 : 1);
    this.gameMaster.setShadowsEnabled(shadowsEnabled);
    for (const duck of this.ducks) {
      duck.visual.setRaceMode(this.raceMode, config.duckHeight(duck.lane, LANE_COUNT));
    }
  }

  private setRaceMode(selection: RaceModeSelection): void {
    if (this.state !== 'setup') return;
    this.raceMode = this.resolveRaceMode(selection, this.currentRaceSeed);
    this.applyRaceMode();
    this.hud.setMode(selection);
    if (this.ducks.length > 0) {
      this.clearDucks();
      this.buildDucks(this.hud.readNames());
    }
    this.cameraRig.snapSetup();
    this.publishDiagnostics();
  }

  private beginRace(names: string[], fromTest = false): void {
    const modeSelection = this.hud.readMode();
    if (!fromTest) this.runCounter += 1;
    const seed = this.testSeed ?? (this.sessionSeed + this.runCounter * 7919);
    this.currentRaceSeed = seed;
    this.rng = createSeededRandom(seed);
    this.raceMode = this.resolveRaceMode(modeSelection, seed);
    void this.audio.unlock().then(() => this.audio.startMusic(this.raceMode));
    this.applyRaceMode();
    this.raceDuration = clampRaceDuration(this.testDuration ?? this.hud.readDuration());
    this.cameraRig.resetRaceView();
    this.winnerShowcase.hide();
    this.clearBananaHazards();
    this.clearDucks();
    this.buildDucks(names);
    this.scheduledEvents = this.createEventSchedule();
    this.eventLog = [];
    this.state = 'countdown';
    this.paused = false;
    this.finalTriggered = false;
    this.finishCount = 0;
    this.winner = '';
    this.raceTime = 0;
    this.countdown = COUNTDOWN_DURATION;
    this.lastPackCenter.set(0, 0, START_Z);
    this.hud.showRace(this.raceDuration, this.raceMode);
    this.hud.showEvent('LINEUP LOCKED', `${getRaceModeConfig(this.raceMode).label} · ${this.ducks.length} ducks entered · ${this.raceDuration}s of chaos`, '#f4c45f');
    this.hud.showCountdown(COUNTDOWN_DURATION);
    this.gameMaster.clearThrow();
    this.playCue('click', 0.95);
    this.cameraRig.snapRace(START_Z);
  }

  private buildDucks(names: string[]): void {
    const normalizedNames = names.length >= 2 ? names : ['Waddles', 'Mayo'];
    const laneStart = normalizedNames.length <= LANE_COUNT
      ? Math.floor((LANE_COUNT - normalizedNames.length) / 2)
      : 0;
    for (let index = 0; index < normalizedNames.length; index += 1) {
      const palette = this.materials.duckPalettes[index % this.materials.duckPalettes.length];
      const lane = normalizedNames.length <= LANE_COUNT ? laneStart + index : index % LANE_COUNT;
      const gridRow = Math.floor(index / LANE_COUNT);
      const laneX = laneToX(lane, LANE_COUNT) + ((gridRow % 3) - 1) * 0.08;
      const startZ = START_Z + Math.min(gridRow, 4) * 0.82;
      const courseLength = startZ - FINISH_Z;
      const verticalOffset = getRaceModeConfig(this.raceMode).duckHeight(lane, LANE_COUNT);
      const visual = this.duckFactory.create(
        normalizedNames[index],
        index,
        palette,
        deriveDuckOutfitSeed(this.currentRaceSeed, index, normalizedNames[index]),
        this.raceMode,
        verticalOffset,
      );
      if (this.generatedDuckTemplate) visual.setGeneratedModel(this.generatedDuckTemplate);
      const duck: RaceDuck = {
        name: normalizedNames[index],
        lane,
        laneX,
        visual,
        basePace: 0.92 + this.rng() * 0.18,
        startZ,
        courseLength,
        progress: 0,
        speedMultiplier: 1,
        modifierUntil: 0,
        event: 'none',
        finished: false,
        finishTime: 0,
        finishRank: 0,
      };
      visual.setRaceMode(this.raceMode, verticalOffset);
      visual.root.position.set(laneX, verticalOffset, startZ);
      this.ducks.push(duck);
      this.scene.add(visual.root);
    }
    this.computePackCenter();
  }

  private clearDucks(): void {
    for (const duck of this.ducks) {
      this.scene.remove(duck.visual.root);
      duck.visual.dispose();
    }
    this.ducks.length = 0;
  }

  private createEventSchedule(): ScheduledEvent[] {
    return [
      { at: this.raceDuration * 0.14, kind: 'boost', applied: false },
      { at: this.raceDuration * 0.3, kind: 'shell', applied: false },
      { at: this.raceDuration * 0.46, kind: 'splash', applied: false },
      { at: this.raceDuration * 0.6, kind: 'banana', applied: false },
      { at: this.raceDuration * 0.74, kind: 'chaos', applied: false },
      { at: this.raceDuration * 0.87, kind: 'fallApart', applied: false },
    ];
  }

  private applyScheduledEvents(): void {
    for (const event of this.scheduledEvents) {
      if (event.applied || this.raceTime < event.at) continue;
      event.applied = true;
      switch (event.kind) {
        case 'boost': {
          const active = this.activeStandings();
          const targets = active.slice(-Math.min(2, active.length));
          if (targets.length === 0) continue;
          for (const duck of targets) {
            this.setDuckModifier(duck, 1.52, this.eventDuration(0.12), 'boost');
            this.vfx.spawnBurst(duck.visual.root.position, duck.visual.signalColor, 1.05);
          }
          this.throwGameMasterObject('boost', 0x80d4bd, targets[0]);
          this.recordEvent(event.kind, targets);
          this.showModeEvent(event.kind, targets, '#80d4bd');
          this.playCue('event', 1.08);
          break;
        }
        case 'shell': {
          const standings = this.activeStandings();
          const target = standings[0];
          if (!target) continue;
          this.recordEvent(event.kind, [target], standings, 'leader knockback + fall-apart');
          target.progress = Math.max(0, target.progress - (0.045 + this.rng() * 0.03));
          this.setDuckModifier(target, 0.2, this.eventDuration(0.11), 'fallApart');
          target.visual.triggerFallApart(Math.round(this.rng() * 9));
          this.throwGameMasterObject('shell', 0xe96851, target);
          this.showModeEvent(event.kind, [target], '#e96851');
          this.vfx.spawnBurst(target.visual.root.position, 0xe96851, 1.5);
          this.playCue('fall', 0.82);
          break;
        }
        case 'splash': {
          const targets = this.activeStandings().slice(0, 2);
          if (targets.length === 0) continue;
          for (const duck of targets) this.setDuckModifier(duck, 0.46, this.eventDuration(0.1), 'splash');
          this.recordEvent(event.kind, targets, this.activeStandings(), 'front-pack slow');
          this.throwGameMasterObject('splash', 0x92c7ff, targets[0]);
          this.showModeEvent(event.kind, targets, '#92c7ff');
          for (const duck of targets) this.vfx.spawnBurst(duck.visual.root.position, 0x92c7ff, 0.84);
          this.playCue('event', 0.9);
          break;
        }
        case 'banana': {
          const active = this.activeStandings();
          const target = active[Math.floor(this.rng() * active.length)];
          if (!target) continue;
          const hazardProgress = Math.min(0.92, target.progress + 0.12 + this.rng() * 0.02);
          const lifetime = Math.max(2.2, this.eventDuration(0.22));
          const hazardSideOffset = target.lane % 2 === 0 ? 0.42 : -0.42;
          const hazardPosition = new THREE.Vector3(
            target.laneX,
            0,
            target.startZ - hazardProgress * target.courseLength,
          );
          const eventLog = this.recordEvent(event.kind, [target], active, 'banana peel prop placed ahead; collision pending');
          this.bananaHazards.push({
            target,
            progress: hazardProgress,
            vfxId: this.vfx.spawnBanana(hazardPosition, target.lane, lifetime, hazardSideOffset),
            expiresAt: this.raceTime + lifetime,
            eventLog,
          });
          this.throwGameMasterObject('banana', 0xf4c45f, hazardPosition);
          this.showModeEvent(event.kind, [target], '#f4c45f');
          this.vfx.spawnBurst(hazardPosition, 0xf4c45f, 0.55);
          this.playCue('event', 0.96);
          break;
        }
        case 'fallApart': {
          const active = this.activeStandings();
          const target = active[Math.min(1, active.length - 1)];
          if (!target) continue;
          this.recordEvent(event.kind, [target], active, 'fall-apart + knockback');
          target.progress = Math.max(0, target.progress - 0.035);
          this.setDuckModifier(target, 0.2, this.eventDuration(0.1), 'fallApart');
          target.visual.triggerFallApart(Math.round(this.rng() * 9));
          this.throwGameMasterObject('fallApart', 0xe96851, target);
          this.showModeEvent(event.kind, [target], '#e96851');
          this.vfx.spawnBurst(target.visual.root.position, 0xe96851, 1.45);
          this.playCue('fall', 0.86);
          break;
        }
        case 'chaos': {
          const active = this.activeStandings();
          const front = active.slice(0, Math.min(3, active.length));
          const back = active.slice(-Math.min(2, active.length)).filter((duck) => !front.includes(duck));
          const struck = front.slice(0, Math.min(2, front.length));
          const targets = [...front, ...back];
          if (targets.length === 0) continue;
          for (const duck of front) this.setDuckModifier(duck, 0.64, this.eventDuration(0.09), 'slip');
          for (const duck of struck) {
            duck.progress = Math.max(0, duck.progress - (0.055 + this.rng() * 0.025));
            this.setDuckModifier(duck, 0.24, this.eventDuration(0.14), 'slip');
            this.vfx.spawnLightning(duck.visual.root.position, 0xf4e56d, duck.lane);
          }
          for (const duck of back) this.setDuckModifier(duck, 1.48, this.eventDuration(0.1), 'boost');
          this.throwGameMasterObject('lightning', 0xf4e56d, struck[0] ?? targets[0]);
          this.recordEvent(event.kind, targets, active, 'lightning knockback + temporary slow + trailing boost');
          this.showModeEvent(event.kind, struck.length > 0 ? struck : targets, '#f4c45f');
          for (const duck of targets) this.vfx.spawnBurst(duck.visual.root.position, duck.visual.signalColor, 0.72);
          this.playCue('lightning', 1.18);
          break;
        }
      }
    }
  }

  private activeStandings(): RaceDuck[] {
    return this.sortedDucks().filter((duck) => !duck.finished);
  }

  private eventDuration(fraction: number): number {
    return Math.max(0.75, this.raceDuration * fraction);
  }

  private showModeEvent(kind: EventKind, targets: readonly RaceDuck[], color: string): void {
    const message = getRaceModeConfig(this.raceMode).eventMessages[kind];
    this.hud.showEvent(message.title, message.detail(targets.map((duck) => duck.name)), color);
  }

  private resolveRaceMode(selection: RaceModeSelection, seed: number): RaceMode {
    if (selection !== 'random') return selection;
    const draw = createSeededRandom(seed ^ 0x52414e44)();
    return RACE_WORLD_ORDER[Math.min(RACE_WORLD_ORDER.length - 1, Math.floor(draw * RACE_WORLD_ORDER.length))];
  }

  private updateBananaHazards(): void {
    for (let index = this.bananaHazards.length - 1; index >= 0; index -= 1) {
      const hazard = this.bananaHazards[index];
      const target = hazard.target;
      if (target.finished || this.raceTime >= hazard.expiresAt) {
        this.vfx.removeBanana(hazard.vfxId);
        this.bananaHazards.splice(index, 1);
        continue;
      }
      if (target.progress < hazard.progress - 0.012) continue;
      target.progress = Math.max(0, target.progress - 0.025);
      this.setDuckModifier(target, 0.24, this.eventDuration(0.08), 'slip');
      hazard.eventLog.effect = 'banana peel prop collision + traction loss + small knockback';
      this.vfx.triggerBanana(hazard.vfxId);
      this.vfx.spawnBurst(target.visual.root.position, 0xf4c45f, 0.9);
      const buoyMessage = getRaceModeConfig(this.raceMode).eventMessages.banana;
      this.hud.showEvent(`${buoyMessage.title} HIT`, `${target.name} found the hazard the hard way`, '#f4c45f');
      this.playCue('banana', 0.96);
      this.bananaHazards.splice(index, 1);
    }
  }

  private recordEvent(
    kind: EventKind,
    targets: RaceDuck[],
    standings = this.activeStandings(),
    effect = 'item effect',
  ): EventLogEntry {
    const entry = {
      kind,
      time: Number(this.raceTime.toFixed(2)),
      targets: targets.map((duck) => duck.name),
      targetRanks: targets.map((duck) => standings.indexOf(duck) + 1),
      effect,
    };
    this.eventLog.push(entry);
    return entry;
  }

  private setDuckModifier(duck: RaceDuck, multiplier: number, duration: number, event: DuckEventVisual): void {
    duck.speedMultiplier = multiplier;
    duck.modifierUntil = this.raceTime + duration;
    duck.event = event;
    duck.visual.setEvent(event);
  }

  private updateRace(delta: number, animationDelta: number): void {
    this.computePackCenter();
    const sprintMultiplier = this.state === 'final' ? 1.2 : 1;
    for (const duck of this.ducks) {
      if (duck.modifierUntil > 0 && this.raceTime >= duck.modifierUntil) {
        duck.speedMultiplier = 1;
        duck.modifierUntil = 0;
        duck.event = 'none';
        duck.visual.setEvent('none');
      }
      const speed = duck.courseLength * duck.basePace * duck.speedMultiplier * sprintMultiplier / this.raceDuration;
      if (!duck.finished) {
        duck.progress = Math.min(1, duck.progress + speed * delta / duck.courseLength);
        if (duck.progress >= 1) this.finishDuck(duck);
      }
      const drift = Math.sin(this.raceTime * 2.6 + duck.lane * 1.8) * 0.045;
      const slip = duck.event === 'slip' ? Math.sin(this.raceTime * 20 + duck.lane) * 0.16 : 0;
      duck.visual.root.position.x = duck.laneX + drift + slip;
      duck.visual.root.position.z = duck.startZ - duck.progress * duck.courseLength;
      duck.visual.update(animationDelta, this.raceTime, duck.finished ? 0.5 : speed);
    }
    this.computePackCenter();
    this.cameraRig.update(delta, this.packCenter, FINISH_Z, START_Z);
  }

  private updateVisuals(delta: number, time: number, speed: number): void {
    this.computePackCenter();
    for (const duck of this.ducks) {
      const previewSpeed = speed || (duck.courseLength * duck.basePace) / this.raceDuration;
      duck.visual.update(delta, time, previewSpeed * 0.8);
    }
  }

  private updateAirAmbience(elapsed: number): void {
    if (this.raceMode !== 'air' || this.reducedMotion) return;
    const airWorld = this.worlds.get('air');
    if (!airWorld) return;
    const cloudBanks = airWorld.getObjectByName('driftingAirCloudBanks');
    if (cloudBanks) {
      cloudBanks.position.x = Math.sin(elapsed * 0.16) * 0.72;
      cloudBanks.position.y = Math.sin(elapsed * 0.11) * 0.16;
    }
    const flock = airWorld.getObjectByName('airBirdFlock');
    if (flock) {
      flock.position.x = Math.sin(elapsed * 0.28) * 3.4;
      flock.position.y = Math.sin(elapsed * 0.46) * 0.22;
      flock.position.z = Math.cos(elapsed * 0.19) * 1.15;
      for (const child of flock.children) {
        const flight = child.userData.flight as { baseX: number; baseY: number; phase: number } | undefined;
        if (!flight) continue;
        const flap = Math.sin(elapsed * 8.2 + flight.phase) * 0.58;
        child.position.x = flight.baseX + Math.sin(elapsed * 0.9 + flight.phase) * 0.08;
        child.position.y = flight.baseY + Math.sin(elapsed * 2.1 + flight.phase) * 0.1;
        child.rotation.y = 0.18 + Math.sin(elapsed * 0.52 + flight.phase) * 0.09;
        const leftWing = child.getObjectByName('leftBirdWing');
        const rightWing = child.getObjectByName('rightBirdWing');
        if (leftWing) leftWing.rotation.z = 0.2 + flap;
        if (rightWing) rightWing.rotation.z = -0.2 - flap;
      }
    }
  }

  private updateWaterAmbience(elapsed: number): void {
    if (this.raceMode !== 'water' || this.reducedMotion) return;
    const waterWorld = this.worlds.get('water');
    const wildlife = waterWorld?.getObjectByName('riverbankWildlife');
    if (!wildlife) return;
    for (const animal of wildlife.children) {
      const motion = animal.userData.wildlife as { baseY: number; phase: number; kind: string } | undefined;
      if (!motion) continue;
      const isFrog = motion.kind === 'frog';
      const bob = Math.sin(elapsed * (isFrog ? 2.1 : 1.1) + motion.phase);
      animal.position.y = motion.baseY + bob * (isFrog ? 0.06 : 0.022);
      if (motion.kind === 'heron') animal.rotation.z = Math.sin(elapsed * 0.75 + motion.phase) * 0.025;
      if (motion.kind === 'capybara') animal.rotation.y += Math.sin(elapsed * 0.6 + motion.phase) * 0.0007;
    }
  }

  private finishDuck(duck: RaceDuck): void {
    duck.progress = 1;
    duck.finished = true;
    duck.finishTime = this.raceTime;
    this.finishCount += 1;
    duck.finishRank = this.finishCount;
    duck.visual.setFinished(true, this.finishCount === 1);
    this.vfx.spawnConfetti(duck.visual.root.position, duck.visual.signalColor);
    this.playCue('finish', 0.93 + this.finishCount * 0.035);
    if (this.finishCount === 1) {
      this.winner = duck.name;
      this.hud.showEvent('PHOTO FINISH', `${duck.name} has committed to victory`, '#f4c45f');
    }
  }

  private finishRemainingAtTimeLimit(): void {
    for (const duck of this.sortedDucks()) {
      if (!duck.finished) this.finishDuck(duck);
    }
  }

  private startFinalSprint(): void {
    this.finalTriggered = true;
    this.state = 'final';
    this.cameraRig.enterFinal();
    this.hud.setCameraView(this.cameraRig.viewLabel, false);
    for (const duck of this.ducks) {
      if (!duck.finished) {
        duck.event = 'sprint';
        duck.visual.setEvent('sprint');
      }
    }
    const finalLabel = this.raceMode === 'air' ? 'FINAL FLIGHT' : this.raceMode === 'water' ? 'FINAL SPLASH' : 'FINAL WADDLE';
    this.hud.showEvent(finalLabel, 'the item boxes are empty · nobody is safe', '#80d4bd');
    this.vfx.spawnBurst(new THREE.Vector3(0, 0.2, FINISH_Z + 0.4), 0xf4c45f, 1.35);
    this.playCue('event', 1.25);
  }

  private completeRace(): void {
    if (this.state === 'complete') return;
    this.state = 'complete';
    this.winner = this.winner || this.sortedDucks()[0]?.name || 'Nobody';
    const sorted = this.sortedDucks();
    for (const [index, duck] of sorted.entries()) duck.visual.setFinished(true, index === 0);
    if (sorted[0]) this.winnerShowcase.show(sorted[0].visual.root);
    this.audio.stopMusic();
    this.hud.showResults(
      this.winner,
      sorted[0]?.finishTime ?? this.raceTime,
      sorted.map((duck) => this.toHudRow(duck)),
      this.raceMode,
      this.hud.readMode(),
    );
    this.hud.flashWinner();
    this.vfx.spawnConfetti(new THREE.Vector3(0, 0.4, FINISH_Z), 0xf4c45f);
    this.playCue('win', 1);
  }

  private updateHud(): void {
    if (this.state === 'setup' || this.state === 'complete') return;
    const sorted = this.sortedDucks();
    const phase = this.state === 'countdown' ? 'COUNTDOWN' : this.state === 'final' ? 'FINAL SPRINT' : 'RACING';
    this.hud.updateRace(phase, this.raceTime, this.countdown, sorted.map((duck) => this.toHudRow(duck)), sorted[0]?.name ?? '—');
  }

  private toHudRow(duck: RaceDuck): HudDuckRow {
    return {
      name: duck.name,
      progress: duck.progress,
      status: duck.finished ? `finished · ${formatSeconds(duck.finishTime)}` : this.statusForDuck(duck),
      color: `#${duck.visual.signalColor.getHexString()}`,
    };
  }

  private statusForDuck(duck: RaceDuck): string {
    if (duck.event === 'fallApart') return 'in pieces';
    if (duck.event === 'splash') return this.raceMode === 'water' ? 'in the chop' : this.raceMode === 'air' ? 'in a cloud' : 'soggy';
    if (duck.event === 'boost' || duck.event === 'sprint') return 'zooming';
    if (duck.event === 'slip') return this.raceMode === 'air' ? 'turbulent' : this.raceMode === 'water' ? 'drifting' : 'wobbling';
    return this.raceMode === 'air' ? 'flapping' : this.raceMode === 'water' ? 'paddling' : 'waddling';
  }

  private sortedDucks(): RaceDuck[] {
    return [...this.ducks].sort((a, b) => {
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      return b.progress - a.progress;
    });
  }

  private leadingProgress(): number {
    return this.ducks.reduce((best, duck) => Math.max(best, duck.progress), 0);
  }

  private computePackCenter(): void {
    if (this.ducks.length === 0) {
      this.packCenter.set(0, 0, START_Z);
      return;
    }
    this.packCenter.set(0, 0, 0);
    for (const duck of this.ducks) {
      this.packCenter.x += duck.visual.root.position.x;
      this.packCenter.y += duck.visual.root.position.y;
      this.packCenter.z += duck.visual.root.position.z;
    }
    this.packCenter.multiplyScalar(1 / this.ducks.length);
    this.lastPackCenter.lerp(this.packCenter, 0.14);
    this.packCenter.copy(this.lastPackCenter);
  }

  private togglePause(): void {
    if (this.state !== 'countdown' && this.state !== 'racing' && this.state !== 'final') return;
    this.paused = !this.paused;
    this.hud.setPaused(this.paused);
    this.audio.setPaused(this.paused);
    if (!this.paused) void this.audio.unlock().then(() => this.audio.startMusic(this.raceMode));
    this.playCue('click', this.paused ? 0.82 : 1.08);
  }

  private toggleSound(): void {
    this.muted = !this.muted;
    this.audio.setMuted(this.muted);
    this.hud.setMuted(this.muted);
    if (!this.muted) {
      void this.audio.unlock().then(() => {
        if (this.state === 'setup') this.audio.startLandingMusic();
        else if (this.state === 'countdown' || this.state === 'racing' || this.state === 'final') this.audio.startMusic(this.raceMode);
      });
      this.playCue('click', 1.12);
    }
  }

  private changeCamera(): void {
    if (this.state !== 'countdown' && this.state !== 'racing') return;
    this.cameraRig.cycleRaceView();
    this.hud.setCameraView(this.cameraRig.viewLabel, true);
    this.playCue('click', 1.04);
  }

  private returnToSetup(): void {
    this.paused = false;
    this.audio.stopMusic();
    void this.audio.unlock().then(() => this.audio.startLandingMusic());
    this.state = 'setup';
    this.clearBananaHazards();
    this.gameMaster.clearThrow();
    this.clearDucks();
    this.cameraRig.resetRaceView();
    this.buildDucks(this.hud.readNames());
    this.hud.showSetup();
    this.cameraRig.snapSetup();
  }

  private handleKeyDown(event: KeyboardEvent): void {
    if (event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement) return;

    if (event.code === 'KeyP') {
      event.preventDefault();
      this.togglePause();
    } else if (event.code === 'Enter' && this.state === 'setup') {
      event.preventDefault();
      this.beginRace(this.hud.readNames());
    } else if (event.code === 'KeyR' && this.state === 'complete') {
      event.preventDefault();
      this.beginRace(this.hud.readNames());
    }
  }

  private clearBananaHazards(): void {
    for (const hazard of this.bananaHazards) this.vfx.removeBanana(hazard.vfxId);
    this.bananaHazards.length = 0;
    this.vfx.clearBananas();
  }

  private playCue(cue: AudioCue, pitch: number): void {
    if (!this.muted) this.audio.cue(cue, pitch);
  }

  private throwGameMasterObject(kind: GameMasterThrowKind, color: THREE.ColorRepresentation, target: RaceDuck | THREE.Vector3): void {
    const targetPosition = target instanceof THREE.Vector3 ? target : target.visual.root.position;
    this.gameMaster.throwObject(kind, color, targetPosition);
    this.audio.playRaceMasterThrow(kind);
  }

  private installTestHooks(): void {
    window.__THREE_GAME_TEST_HOOKS__ = {
      seed: (value: number) => {
        this.testSeed = value;
      },
      setDuration: (value: number) => {
        this.testDuration = clampRaceDuration(value);
      },
      setMode: (name: string) => {
        if (name === 'random' || name === 'road' || name === 'water' || name === 'air') this.setRaceMode(name);
        else console.warn(`Unknown race mode: ${name}`);
      },
      setState: (name: string) => {
        if (name === 'setup') this.returnToSetup();
        else if (name === 'active-play') this.setTestActivePlay();
        else if (name === 'complete') this.setTestComplete();
        else console.warn(`Unknown test state: ${name}`);
      },
      setPausedForScreenshot: (paused: boolean) => {
        this.paused = paused;
        this.hud.setPaused(paused && this.state !== 'complete' && this.state !== 'setup');
      },
      setReducedMotion: (enabled: boolean) => {
        this.reducedMotion = enabled;
      },
      hideDebugUi: () => undefined,
    };
  }

  private setTestActivePlay(): void {
    this.beginRace(this.hud.readNames(), true);
    this.state = 'racing';
    this.countdown = 0;
    this.raceTime = 3.55;
    for (const [index, duck] of this.ducks.entries()) {
      duck.progress = 0.21 + index * 0.035 + this.rng() * 0.08;
      duck.visual.root.position.z = duck.startZ - duck.progress * duck.courseLength;
    }
    this.cameraRig.snapRace(START_Z);
    this.updateHud();
  }

  private setTestComplete(): void {
    this.beginRace(this.hud.readNames(), true);
    const sorted = [...this.ducks].sort((a, b) => b.basePace - a.basePace);
    for (const [index, duck] of sorted.entries()) {
      duck.progress = 1;
      duck.finished = true;
      duck.finishRank = index + 1;
      duck.finishTime = 7.2 + index * 0.13;
      duck.visual.root.position.z = FINISH_Z;
      duck.visual.setFinished(true, index === 0);
    }
    this.finishCount = this.ducks.length;
    this.winner = sorted[0]?.name ?? 'Nobody';
    this.finalTriggered = true;
    this.state = 'complete';
    this.cameraRig.enterFinal();
    if (sorted[0]) this.winnerShowcase.show(sorted[0].visual.root);
    this.hud.showResults(
      this.winner,
      sorted[0]?.finishTime ?? 7.2,
      sorted.map((duck) => this.toHudRow(duck)),
      this.raceMode,
      this.hud.readMode(),
    );
  }

  private publishDiagnostics(): void {
    const info = this.renderer.info;
    window.__THREE_GAME_DIAGNOSTICS__ = {
      frame: this.frame,
      elapsed: this.raceTime,
      state: this.state,
      raceMode: this.raceMode,
      raceModeSelection: this.hud.readMode(),
      courseLabel: getRaceModeConfig(this.raceMode).courseLabel,
      raceTime: this.raceTime,
      raceDuration: this.raceDuration,
      countdown: this.countdown,
      countdownStep: this.state === 'countdown' ? Math.ceil(this.countdown) : 0,
      winner: this.winner,
      duckCount: this.ducks.length,
      generatedDuckCount: this.ducks.filter((duck) => duck.visual.usesGeneratedModel).length,
      bikeCount: this.ducks.reduce(
        (count, duck) => count + (duck.visual.root.getObjectByName('duckBike')?.visible ? 1 : 0),
        0,
      ),
      leaderProgress: this.leadingProgress(),
      cameraView: this.cameraRig.viewName,
      startGatePresent: this.scene.getObjectByName('startGate') !== undefined,
      ducks: this.sortedDucks().map((duck) => ({
        name: duck.name,
        lane: duck.lane,
        laneX: Number(duck.laneX.toFixed(3)),
        progress: Number(duck.progress.toFixed(3)),
        finished: duck.finished,
        event: duck.event,
        outfit: duck.visual.outfitLabel,
      })),
      eventLog: this.eventLog,
      gameMaster: this.gameMaster.getDiagnostics(),
      vfx: this.vfx.getDiagnostics(),
      renderer: {
        calls: info.render.calls,
        triangles: info.render.triangles,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
      },
      quality: {
        dpr: Math.min(window.devicePixelRatio || 1, 1.75),
        postPasses: 0,
        shadowMap: this.renderer.shadowMap.enabled ? 1024 : 0,
        instancedCurbBlocks: 1,
      },
      canvas: {
        clientWidth: this.canvas.clientWidth,
        clientHeight: this.canvas.clientHeight,
        width: this.canvas.width,
        height: this.canvas.height,
        dpr: Math.min(window.devicePixelRatio || 1, 1.75),
      },
    };
  }
}

function readSessionSeed(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const values = new Uint32Array(1);
    crypto.getRandomValues(values);
    return values[0];
  }
  return 0x5eed1234;
}

function formatSeconds(value: number): string {
  return `${value.toFixed(1)}s`;
}

function clampRaceDuration(value: number): number {
  return Math.min(MAX_RACE_DURATION, Math.max(MIN_RACE_DURATION, Math.round(value)));
}

function deriveDuckOutfitSeed(seed: number, index: number, name: string): number {
  let value = (seed ^ Math.imul(index + 1, 0x9e3779b9)) >>> 0;
  for (let character = 0; character < name.length; character += 1) {
    value = Math.imul(value ^ name.charCodeAt(character), 0x01000193) >>> 0;
  }
  return value;
}
