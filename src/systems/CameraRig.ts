import * as THREE from 'three';
import { getRaceModeConfig, type RaceMode } from '../game/RaceMode';

export type CameraMode = 'setup' | 'race' | 'final';
export type RaceCameraView = 'chase' | 'wide' | 'trackside';

const RACE_CAMERA_VIEWS: readonly RaceCameraView[] = ['chase', 'wide', 'trackside'];

export class CameraRig {
  private readonly desiredPosition = new THREE.Vector3();
  private readonly desiredTarget = new THREE.Vector3();
  private readonly currentTarget = new THREE.Vector3();
  private mode: CameraMode = 'setup';
  private raceView: RaceCameraView = 'chase';
  private finalProgress = 0;
  private raceMode: RaceMode = 'road';

  constructor(private readonly camera: THREE.PerspectiveCamera) {}

  setRaceMode(mode: RaceMode): void {
    this.raceMode = mode;
  }

  setMode(mode: CameraMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    if (mode === 'final') this.finalProgress = 0;
  }

  resetRaceView(): void {
    this.raceView = 'chase';
  }

  cycleRaceView(): RaceCameraView {
    if (this.mode !== 'race') return this.raceView;
    const currentIndex = RACE_CAMERA_VIEWS.indexOf(this.raceView);
    this.raceView = RACE_CAMERA_VIEWS[(currentIndex + 1) % RACE_CAMERA_VIEWS.length];
    return this.raceView;
  }

  get viewName(): string {
    if (this.mode === 'setup') return 'setup';
    if (this.mode === 'final') return 'finish';
    return this.raceView;
  }

  get viewLabel(): string {
    switch (this.viewName) {
      case 'wide':
        return 'Wide cam';
      case 'trackside':
        return 'Trackside cam';
      case 'finish':
        return 'Finish cam';
      case 'setup':
        return 'Setup cam';
      case 'chase':
      default:
        return 'Chase cam';
    }
  }

  snapSetup(): void {
    const config = getRaceModeConfig(this.raceMode);
    this.mode = 'setup';
    this.desiredPosition.set(0, config.cameraSetupY, 15.8);
    this.desiredTarget.set(0, config.cameraSetupTargetY, -4.2);
    this.camera.position.copy(this.desiredPosition);
    this.currentTarget.copy(this.desiredTarget);
    this.camera.lookAt(this.currentTarget);
  }

  snapRace(startZ: number): void {
    const config = getRaceModeConfig(this.raceMode);
    this.mode = 'race';
    this.desiredPosition.set(0, config.cameraRaceY + 0.3, startZ + 6.8);
    this.desiredTarget.set(0, config.cameraRaceTargetY, startZ - 10);
    this.camera.position.copy(this.desiredPosition);
    this.currentTarget.copy(this.desiredTarget);
    this.camera.lookAt(this.currentTarget);
  }

  enterFinal(): void {
    this.setMode('final');
  }

  update(delta: number, packCenter: THREE.Vector3, finishZ: number, startZ: number): void {
    const config = getRaceModeConfig(this.raceMode);
    if (this.mode === 'setup') {
      this.desiredPosition.set(0, config.cameraSetupY, 15.8);
      this.desiredTarget.set(0, config.cameraSetupTargetY, -4.2);
    } else if (this.mode === 'race') {
      if (this.raceView === 'wide') {
        this.desiredPosition.set(0, config.cameraRaceY + 4.9, packCenter.z + 14.5);
        this.desiredTarget.set(0, config.cameraRaceTargetY - 0.3, packCenter.z - 7.8);
      } else if (this.raceView === 'trackside') {
        this.desiredPosition.set(12.4, config.cameraRaceY - 2.7, packCenter.z + 2.8);
        this.desiredTarget.set(0, config.cameraRaceTargetY + 0.1, packCenter.z - 4.8);
      } else {
        this.desiredPosition.set(0, config.cameraRaceY, packCenter.z + 10.6);
        this.desiredTarget.set(0, config.cameraRaceTargetY, packCenter.z - 8.2);
      }
      this.desiredPosition.z = Math.max(this.desiredPosition.z, finishZ + 11);
    } else {
      this.finalProgress = Math.min(1, this.finalProgress + delta * 0.65);
      const cinematic = this.finalProgress * this.finalProgress * (3 - 2 * this.finalProgress);
      const finishFocus = Math.min(1, cinematic * 1.8 + 0.2);
      const focusZ = THREE.MathUtils.lerp(packCenter.z, finishZ + 3.5, finishFocus);
      this.desiredPosition.set(4.8, config.cameraFinalY, finishZ - 10.5);
      this.desiredTarget.set(0, config.cameraFinalTargetY, focusZ);
      this.desiredPosition.x = THREE.MathUtils.lerp(0, 4.8, Math.min(1, cinematic * 1.25));
    }
    const follow = 1 - Math.exp(-delta / (this.mode === 'final' ? 0.62 : 0.2));
    this.camera.position.lerp(this.desiredPosition, follow);
    this.currentTarget.lerp(this.desiredTarget, follow);
    this.camera.lookAt(this.currentTarget);
    const raceFov = this.mode === 'race'
      ? this.raceView === 'wide' ? 54 : this.raceView === 'trackside' ? 52 : 49
      : 49;
    this.camera.fov = this.mode === 'final' ? 52 - cinematicFov(this.finalProgress) * 0.7 : raceFov;
    this.camera.updateProjectionMatrix();
    if (this.mode === 'race' && this.raceView === 'chase') {
      this.camera.position.y += Math.sin(packCenter.z * 0.02 + startZ) * 0.04;
    }
  }
}

function cinematicFov(progress: number): number {
  return THREE.MathUtils.smoothstep(progress, 0, 1) * 5;
}
