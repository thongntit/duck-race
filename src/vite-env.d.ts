/// <reference types="vite/client" />

interface ThreeGameDiagnostics {
  frame: number;
  elapsed: number;
  state: 'setup' | 'countdown' | 'racing' | 'final' | 'complete';
  raceMode: 'road' | 'water' | 'air';
  raceModeSelection: 'random' | 'road' | 'water' | 'air';
  courseLabel: string;
  raceTime: number;
  raceDuration: number;
  countdown: number;
  countdownStep: number;
  winner: string;
  duckCount: number;
  generatedDuckCount: number;
  bikeCount: number;
  leaderProgress: number;
  cameraView: string;
  startGatePresent: boolean;
  ducks: Array<{
    name: string;
    lane: number;
    laneX: number;
    progress: number;
    finished: boolean;
    event: string;
    outfit: string;
  }>;
  eventLog: Array<{
    kind: string;
    time: number;
    targets: string[];
    targetRanks: number[];
    effect: string;
  }>;
  gameMaster: {
    visible: boolean;
    facingTrack: boolean;
    throwActive: boolean;
    throwCount: number;
    thrownObject: string | null;
  };
  vfx: {
    bursts: number;
    lightning: number;
    bananas: number;
    bananaWaiting: number;
    bananaFalling: number;
  };
  renderer: {
    calls: number;
    triangles: number;
    geometries: number;
    textures: number;
  };
  quality: {
    dpr: number;
    postPasses: number;
    shadowMap: number;
    instancedCurbBlocks: number;
  };
  canvas: {
    clientWidth: number;
    clientHeight: number;
    width: number;
    height: number;
    dpr: number;
  };
}

interface ThreeGameTestHooks {
  seed(value: number): void;
  setDuration(value: number): void;
  setMode(name: string): void;
  setState(name: string): void;
  setPausedForScreenshot(paused: boolean): void;
  setReducedMotion(enabled: boolean): void;
  hideDebugUi(hidden: boolean): void;
}

interface Window {
  __THREE_GAME_DIAGNOSTICS__?: ThreeGameDiagnostics;
  __THREE_GAME_TEST_HOOKS__?: ThreeGameTestHooks;
}
