export type RaceMode = 'road' | 'water' | 'air';
export type RaceModeSelection = 'random' | RaceMode;

export type RaceEventKind = 'boost' | 'shell' | 'splash' | 'banana' | 'chaos' | 'fallApart';

export type RaceEventMessage = {
  title: string;
  detail: (targets: readonly string[]) => string;
};

export type RaceModeConfig = {
  label: string;
  selectorLabel: string;
  selectorDetail: string;
  eyebrow: string;
  setupIntro: string;
  courseLabel: string;
  background: number;
  fog: number;
  fogNear: number;
  fogFar: number;
  hemisphereSky: number;
  hemisphereGround: number;
  keyLight: number;
  rimLight: number;
  exposure: number;
  cameraSetupY: number;
  cameraSetupTargetY: number;
  cameraRaceY: number;
  cameraRaceTargetY: number;
  cameraFinalY: number;
  cameraFinalTargetY: number;
  duckHeight: (lane: number, laneCount: number) => number;
  eventMessages: Record<RaceEventKind, RaceEventMessage>;
};

const names = (targets: readonly string[]): string => targets.join(' + ');

export const RACE_WORLD_ORDER: readonly RaceMode[] = ['road', 'water', 'air'];
export const RACE_MODE_ORDER: readonly RaceModeSelection[] = ['random', ...RACE_WORLD_ORDER];

export const RACE_MODE_CONFIGS: Record<RaceModeSelection, RaceModeConfig> = {
  random: {
    label: 'Random race',
    selectorLabel: 'Random',
    selectorDetail: 'Road · water · air',
    eyebrow: 'LUCKY DRAW',
    setupIntro: 'Let the course choose. Every seeded draw can send the ducks to asphalt, open water, or the cloud deck.',
    courseLabel: 'RANDOM DRAW',
    background: 0x91b4ad,
    fog: 0x91b4ad,
    fogNear: 28,
    fogFar: 70,
    hemisphereSky: 0xf9eac8,
    hemisphereGround: 0x18333a,
    keyLight: 0xffefd0,
    rimLight: 0x7fc9d0,
    exposure: 1.08,
    cameraSetupY: 7.8,
    cameraSetupTargetY: 0.8,
    cameraRaceY: 8.3,
    cameraRaceTargetY: 0.7,
    cameraFinalY: 7.1,
    cameraFinalTargetY: 1.45,
    duckHeight: () => 0.02,
    eventMessages: {
      boost: { title: 'MYSTERY BOOST', detail: (targets) => `${names(targets)} got the suspicious shortcut` },
      shell: { title: 'RANDOM SHOCK', detail: (targets) => `${names(targets)} was leading. That felt temporary.` },
      splash: { title: 'WEATHER EVENT', detail: (targets) => `${names(targets)} cannot see the racing line` },
      banana: { title: 'SURPRISE HAZARD', detail: (targets) => `${names(targets)} has trouble waiting up ahead` },
      chaos: { title: 'CHAOS DRAW', detail: (targets) => `${names(targets)} got struck · the pack is reshuffled` },
      fallApart: { title: 'UNLUCKY QUACK', detail: (targets) => `${names(targets)} has come apart, emotionally and physically` },
    },
  },
  road: {
    label: 'Road race',
    selectorLabel: 'Road',
    selectorDetail: 'Asphalt · item chaos',
    eyebrow: 'ASPHALT CIRCUIT',
    setupIntro: 'Pick a world, enter a lineup, and let the ducks turn a clean race into a public incident.',
    courseLabel: 'ROAD CIRCUIT',
    background: 0x91b4ad,
    fog: 0x91b4ad,
    fogNear: 28,
    fogFar: 70,
    hemisphereSky: 0xf9eac8,
    hemisphereGround: 0x18333a,
    keyLight: 0xffefd0,
    rimLight: 0x7fc9d0,
    exposure: 1.08,
    cameraSetupY: 7.8,
    cameraSetupTargetY: 0.8,
    cameraRaceY: 8.3,
    cameraRaceTargetY: 0.7,
    cameraFinalY: 7.1,
    cameraFinalTargetY: 1.45,
    duckHeight: () => 0.02,
    eventMessages: {
      boost: { title: 'MUSHROOM MAYHEM', detail: (targets) => `${names(targets)} got the suspicious shortcut` },
      shell: { title: 'SHELL SHOCK', detail: (targets) => `${names(targets)} was leading. That felt temporary.` },
      splash: { title: 'INKY PUDDLE', detail: (targets) => `${names(targets)} cannot see the racing line` },
      banana: { title: 'BANANA DROP', detail: (targets) => `${names(targets)} has a peel waiting up ahead` },
      chaos: { title: 'LIGHTNING QUACK', detail: (targets) => `${names(targets)} got struck · the back row smells opportunity` },
      fallApart: { title: 'STRUCTURAL QUACK', detail: (targets) => `${names(targets)} has come apart, emotionally and physically` },
    },
  },
  water: {
    label: 'Water race',
    selectorLabel: 'Water',
    selectorDetail: 'Clear blue · water plants',
    eyebrow: 'RIVER RUN',
    setupIntro: 'Trade the tarmac for a clear blue river. Follow the water plants, dodge the wakes, and try not to become scenery.',
    courseLabel: 'RIVER RUN',
    background: 0x5aa0c2,
    fog: 0x5aa0c2,
    fogNear: 24,
    fogFar: 82,
    hemisphereSky: 0xd8eff0,
    hemisphereGround: 0x103c59,
    keyLight: 0xffe4ac,
    rimLight: 0x62c7e4,
    exposure: 1.1,
    cameraSetupY: 6.9,
    cameraSetupTargetY: 0.35,
    cameraRaceY: 6.6,
    cameraRaceTargetY: 0.3,
    cameraFinalY: 6.1,
    cameraFinalTargetY: 0.8,
    duckHeight: () => 0.12,
    eventMessages: {
      boost: { title: 'RIVER BOOST', detail: (targets) => `${names(targets)} caught a fast current` },
      shell: { title: 'WAKE SHOCK', detail: (targets) => `${names(targets)} got sideswiped by a rival wake` },
      splash: { title: 'SPLASHDOWN', detail: (targets) => `${names(targets)} disappeared into the deep blue` },
      banana: { title: 'REED SNAG', detail: (targets) => `${names(targets)} found the water plants in the worst possible place` },
      chaos: { title: 'RIVER SURGE', detail: (targets) => `${names(targets)} got rolled by the current · the pack is reshuffled` },
      fallApart: { title: 'WET QUACK', detail: (targets) => `${names(targets)} is taking on water and dignity` },
    },
  },
  air: {
    label: 'Air race',
    selectorLabel: 'Air',
    selectorDetail: 'Cloud gates · tailwinds · turbulence',
    eyebrow: 'SKYWAY GRAND PRIX',
    setupIntro: 'Leave the ground behind. Fly the cloud gates, ride the jet stream, and try not to let one duck become weather.',
    courseLabel: 'SKYWAY GRAND PRIX',
    background: 0x76b8e2,
    fog: 0x76b8e2,
    fogNear: 30,
    fogFar: 105,
    hemisphereSky: 0xf3fbff,
    hemisphereGround: 0x315b83,
    keyLight: 0xfff3d2,
    rimLight: 0x9fd9ff,
    exposure: 1.16,
    cameraSetupY: 9.7,
    cameraSetupTargetY: 1.7,
    cameraRaceY: 9.3,
    cameraRaceTargetY: 1.5,
    cameraFinalY: 8.8,
    cameraFinalTargetY: 2.2,
    duckHeight: (lane, laneCount) => 1.28 + ((lane % 3) - 1) * 0.38 + (laneCount > 8 ? Math.floor(lane / 8) * 0.18 : 0),
    eventMessages: {
      boost: { title: 'TAILWIND TAKEOFF', detail: (targets) => `${names(targets)} found a clean line through the clouds` },
      shell: { title: 'THUNDERCLAP', detail: (targets) => `${names(targets)} got bounced out of the lead cloud` },
      splash: { title: 'CLOUD BURST', detail: (targets) => `${names(targets)} lost visibility in a pocket of weather` },
      banana: { title: 'WIND RING', detail: (targets) => `${names(targets)} has turbulence waiting up ahead` },
      chaos: { title: 'JET STREAM', detail: (targets) => `${names(targets)} got clipped · the back row is airborne` },
      fallApart: { title: 'WING WOBBLE', detail: (targets) => `${names(targets)} is one bad flap from becoming a forecast` },
    },
  },
};

export function getRaceModeConfig(mode: RaceModeSelection): RaceModeConfig {
  return RACE_MODE_CONFIGS[mode];
}
