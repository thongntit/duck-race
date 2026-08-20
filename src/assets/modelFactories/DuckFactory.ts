import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { DuckPalette, MaterialLibrary } from '../MaterialLibrary';
import type { RaceMode } from '../../game/RaceMode';
import { createSeededRandom } from '../../utils/random';

export type DuckEventVisual = 'none' | 'boost' | 'slip' | 'splash' | 'fallApart' | 'sprint';

export type DuckHeadwear = 'helmet' | 'racingVisor' | 'cap' | 'crown';
export type DuckEyewear = 'none' | 'goggles' | 'shades';
export type DuckTorsoWear = 'none' | 'vest' | 'jersey' | 'bowtie';
export type DuckAccessory = 'none' | 'backpack' | 'medal' | 'flag';

export type DuckOutfit = {
  headwear: DuckHeadwear;
  eyewear: DuckEyewear;
  torso: DuckTorsoWear;
  accessory: DuckAccessory;
  primaryColor: THREE.ColorRepresentation;
  secondaryColor: THREE.ColorRepresentation;
};

export function createRandomDuckOutfit(seed: number, palette: DuckPalette): DuckOutfit {
  const rng = createSeededRandom(seed);
  const primaryColors: readonly THREE.ColorRepresentation[] = [
    palette.signal,
    palette.scarf,
    palette.wing,
    0xe96851,
    0x6f7cf6,
    0x42c99c,
    0xf0b84f,
  ];
  const secondaryColors: readonly THREE.ColorRepresentation[] = [
    palette.scarf,
    palette.beak,
    palette.signal,
    0x142b33,
    0xffd271,
    0xf5edcf,
  ];
  const primaryColor = pickRandom(rng, primaryColors);
  let secondaryColor = pickRandom(rng, secondaryColors);
  if (secondaryColor === primaryColor) {
    secondaryColor = secondaryColors[(secondaryColors.indexOf(secondaryColor) + 1) % secondaryColors.length];
  }

  return {
    headwear: pickRandom(rng, ['helmet', 'racingVisor', 'cap', 'crown'] as const),
    eyewear: pickRandom(rng, ['none', 'none', 'goggles', 'shades'] as const),
    torso: pickRandom(rng, ['none', 'none', 'vest', 'jersey', 'bowtie'] as const),
    accessory: pickRandom(rng, ['none', 'none', 'backpack', 'medal', 'flag'] as const),
    primaryColor,
    secondaryColor,
  };
}

export function formatDuckOutfitLabel(outfit: DuckOutfit): string {
  const labels = [
    outfit.headwear === 'racingVisor' ? 'visor' : outfit.headwear,
    outfit.eyewear,
    outfit.torso,
    outfit.accessory,
  ].filter((item) => item !== 'none');
  return labels.join(' + ');
}

function pickRandom<T>(rng: () => number, values: readonly T[]): T {
  return values[Math.min(values.length - 1, Math.floor(rng() * values.length))];
}

type DuckMaterials = ReturnType<MaterialLibrary['createDuckMaterials']>;

type DetachablePart = {
  object: THREE.Object3D;
  basePosition: THREE.Vector3;
  baseRotation: THREE.Euler;
  burst: THREE.Vector3;
  spin: THREE.Vector3;
};

export class DuckVisual {
  readonly root = new THREE.Group();
  readonly name: string;
  readonly lane: number;
  readonly signalColor: THREE.Color;
  readonly outfit: DuckOutfit;
  readonly outfitLabel: string;

  private readonly head = new THREE.Group();
  private readonly wingLeft = new THREE.Group();
  private readonly wingRight = new THREE.Group();
  private readonly footLeft = new THREE.Group();
  private readonly footRight = new THREE.Group();
  private readonly tail = new THREE.Group();
  private readonly bike = new THREE.Group();
  private readonly waterGear = new THREE.Group();
  private readonly airGear = new THREE.Group();
  private readonly outfitRoot = new THREE.Group();
  private readonly outfitGeometries: THREE.BufferGeometry[] = [];
  private readonly bikeWheels: THREE.Mesh[] = [];
  private readonly nameplate: THREE.Sprite;
  private readonly contactShadow: THREE.Mesh;
  private readonly parts: DetachablePart[] = [];
  private readonly proceduralCore: THREE.Object3D[] = [];
  private readonly bodyMaterial: THREE.MeshPhysicalMaterial;
  private readonly wingMaterial: THREE.MeshStandardMaterial;
  private readonly beakMaterial: THREE.MeshStandardMaterial;
  private readonly scarfMaterial: THREE.MeshStandardMaterial;
  private readonly accentMaterial: THREE.MeshStandardMaterial;
  private readonly shadowMaterial = new THREE.MeshBasicMaterial({
    color: 0x0d1c22,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  private readonly nameTexture: THREE.CanvasTexture;
  private readonly baseScale = new THREE.Vector3(1, 1, 1);
  private generatedModel: THREE.Group | null = null;
  private nameplateBaseY = 2.18;
  private event: DuckEventVisual = 'none';
  private raceMode: RaceMode = 'road';
  private heightOffset = 0;
  private fallTimer = 0;
  private fallSeed = 0;

  constructor(
    name: string,
    lane: number,
    palette: DuckPalette,
    geometries: DuckGeometryKit,
    materials: DuckMaterials,
    shared: { eye: THREE.MeshStandardMaterial; pupil: THREE.MeshStandardMaterial },
    sharedBike: { tire: THREE.MeshStandardMaterial },
    sharedOutfit: {
      dark: THREE.MeshStandardMaterial;
      lens: THREE.MeshPhysicalMaterial;
      light: THREE.MeshStandardMaterial;
    },
    private readonly isMobile = false,
    outfitSeed = 0,
    raceMode: RaceMode = 'road',
    verticalOffset = 0,
  ) {
    this.name = name;
    this.lane = lane;
    this.signalColor = new THREE.Color(palette.signal);
    this.outfit = createRandomDuckOutfit(outfitSeed, palette);
    this.outfitLabel = formatDuckOutfitLabel(this.outfit);
    this.bodyMaterial = materials.body;
    this.wingMaterial = materials.wing;
    this.beakMaterial = materials.beak;
    this.scarfMaterial = materials.scarf;
    this.accentMaterial = new THREE.MeshStandardMaterial({
      color: this.outfit.primaryColor,
      emissive: this.outfit.primaryColor,
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.18,
    });
    this.scarfMaterial.color.set(this.outfit.secondaryColor);

    this.configureBike(geometries, sharedBike.tire);
    this.root.add(this.bike);
    this.parts.push(this.makePart(this.bike, new THREE.Vector3(-0.18, 0.06, 0.14), new THREE.Vector3(0.16, -0.26, 0.32)));

    this.configureWaterGear(geometries);
    this.configureAirGear(geometries);
    this.root.add(this.waterGear, this.airGear);
    this.parts.push(this.makePart(this.waterGear, new THREE.Vector3(0.16, 0.04, 0.12), new THREE.Vector3(-0.1, 0.22, 0.2)));
    this.parts.push(this.makePart(this.airGear, new THREE.Vector3(0.18, 0.1, -0.16), new THREE.Vector3(0.16, -0.24, 0.18)));

    const body = new THREE.Mesh(geometries.body, this.bodyMaterial);
    body.name = 'duckBody';
    body.position.set(0, 0.76, 0.03);
    body.scale.set(0.86, 0.94, 1.18);
    body.castShadow = true;
    body.receiveShadow = true;
    this.root.add(body);
    this.proceduralCore.push(body);
    this.parts.push(this.makePart(body, new THREE.Vector3(0.24, 0.03, -0.2), new THREE.Vector3(0.3, -0.22, 0.2)));

    const collar = new THREE.Mesh(geometries.collar, this.scarfMaterial);
    collar.name = 'scarfCollar';
    collar.position.set(0, 1.03, -0.22);
    collar.rotation.x = Math.PI / 2;
    collar.scale.set(0.75, 0.75, 0.75);
    collar.castShadow = true;
    this.root.add(collar);
    this.proceduralCore.push(collar);
    this.parts.push(this.makePart(collar, new THREE.Vector3(0.08, 0.04, -0.02), new THREE.Vector3(-0.2, 0.2, 0.1)));

    this.head.name = 'duckHead';
    this.head.position.set(0, 1.34, -0.35);
    const headMesh = new THREE.Mesh(geometries.head, this.bodyMaterial);
    headMesh.name = 'headShell';
    headMesh.scale.set(0.88, 0.92, 0.94);
    headMesh.castShadow = true;
    this.head.add(headMesh);

    const leftEye = new THREE.Mesh(geometries.eye, shared.eye);
    leftEye.name = 'leftEye';
    leftEye.position.set(-0.19, 0.1, -0.39);
    const rightEye = leftEye.clone();
    rightEye.name = 'rightEye';
    rightEye.position.x = 0.19;
    this.head.add(leftEye, rightEye);

    const leftPupil = new THREE.Mesh(geometries.pupil, shared.pupil);
    leftPupil.position.set(-0.19, 0.1, -0.445);
    const rightPupil = leftPupil.clone();
    rightPupil.position.x = 0.19;
    this.head.add(leftPupil, rightPupil);

    const beak = new THREE.Mesh(geometries.beak, this.beakMaterial);
    beak.name = 'beak';
    beak.position.set(0, -0.02, -0.54);
    beak.rotation.x = Math.PI / 2;
    beak.scale.set(0.92, 0.82, 0.62);
    beak.castShadow = true;
    this.head.add(beak);

    const brow = new THREE.Mesh(geometries.tuft, this.wingMaterial);
    brow.name = 'headTuft';
    brow.position.set(0, 0.43, -0.02);
    brow.rotation.z = Math.PI;
    brow.scale.set(0.58, 0.84, 0.58);
    brow.castShadow = true;
    this.head.add(brow);
    this.root.add(this.head);
    this.proceduralCore.push(this.head);
    this.parts.push(this.makePart(this.head, new THREE.Vector3(0.2, 0.03, -0.28), new THREE.Vector3(-0.28, 0.18, -0.24)));

    this.configureWing(this.wingLeft, -1, geometries.wing);
    this.configureWing(this.wingRight, 1, geometries.wing);
    this.root.add(this.wingLeft, this.wingRight);
    this.proceduralCore.push(this.wingLeft, this.wingRight);
    this.parts.push(this.makePart(this.wingLeft, new THREE.Vector3(-0.32, 0.15, -0.02), new THREE.Vector3(0.5, 0.2, -0.4)));
    this.parts.push(this.makePart(this.wingRight, new THREE.Vector3(0.32, 0.15, -0.02), new THREE.Vector3(-0.5, -0.2, 0.4)));

    this.configureFoot(this.footLeft, -1, geometries.foot);
    this.configureFoot(this.footRight, 1, geometries.foot);
    this.root.add(this.footLeft, this.footRight);
    this.proceduralCore.push(this.footLeft, this.footRight);
    this.parts.push(this.makePart(this.footLeft, new THREE.Vector3(-0.32, -0.07, -0.3), new THREE.Vector3(-0.2, 0.3, 0.45)));
    this.parts.push(this.makePart(this.footRight, new THREE.Vector3(0.32, -0.07, -0.3), new THREE.Vector3(0.2, -0.3, -0.45)));

    this.tail.name = 'tailFeathers';
    this.tail.position.set(0, 0.87, 0.8);
    for (const x of [-0.14, 0, 0.14]) {
      const feather = new THREE.Mesh(geometries.feather, this.wingMaterial);
      feather.position.set(x, 0.1 + Math.abs(x) * 0.25, 0);
      feather.rotation.z = x * 1.4;
      feather.castShadow = true;
      this.tail.add(feather);
    }
    this.root.add(this.tail);
    this.proceduralCore.push(this.tail);
    this.parts.push(this.makePart(this.tail, new THREE.Vector3(0.22, 0.1, 0.14), new THREE.Vector3(0.15, 0.4, -0.2)));
    if (this.isMobile) this.tail.visible = false;

    const signal = new THREE.Mesh(geometries.signal, this.accentMaterial);
    signal.name = 'signalBadge';
    signal.position.set(0, 0.97, -0.3);
    signal.scale.set(0.14, 0.14, 0.06);
    signal.rotation.x = Math.PI / 2;
    if (this.isMobile) signal.visible = false;
    this.root.add(signal);
    this.proceduralCore.push(signal);

    const shadow = new THREE.Mesh(geometries.shadow, this.shadowMaterial);
    shadow.name = 'contactShadow';
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.015;
    shadow.scale.set(0.9, 0.68, 1);
    this.contactShadow = shadow;
    this.root.add(shadow);

    this.buildOutfit(geometries, sharedOutfit);
    this.compactOutfitGeometry();
    this.root.add(this.outfitRoot);
    this.parts.push(this.makePart(this.outfitRoot, new THREE.Vector3(0.3, 0.12, 0.24), new THREE.Vector3(-0.24, 0.36, 0.22)));

    this.nameTexture = createNameplateTexture(name, lane + 1, this.signalColor);
    this.nameplate = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.nameTexture,
        transparent: true,
        depthWrite: false,
        opacity: 0.95,
      }),
    );
    this.nameplate.name = 'nameplate';
    this.nameplate.position.set(0, 2.18, 0);
    this.nameplate.scale.set(1.42, 0.34, 1);
    this.root.add(this.nameplate);
    this.setRaceMode(raceMode, verticalOffset);
  }

  setFinished(isFinished: boolean, isWinner = false): void {
    this.nameplate.visible = !isFinished || isWinner;
    this.baseScale.setScalar(isWinner ? 1.08 : 1);
  }

  setEvent(event: DuckEventVisual): void {
    this.event = event;
  }

  setRaceMode(mode: RaceMode, verticalOffset = 0): void {
    this.raceMode = mode;
    this.heightOffset = verticalOffset;
    this.bike.visible = mode === 'road';
    this.waterGear.visible = mode === 'water';
    this.airGear.visible = mode === 'air';
    this.contactShadow.visible = mode !== 'water';
    this.nameplateBaseY = mode === 'air' ? 2.44 : mode === 'water' ? 2.28 : 2.18;
  }

  setContactShadowVisible(visible: boolean): void {
    this.contactShadow.visible = visible;
  }

  configureGameMaster(): void {
    this.bike.visible = false;
    this.baseScale.setScalar(1.14);
    this.nameplateBaseY = 2.28;
    this.nameplate.scale.set(1.74, 0.42, 1);
  }

  get usesGeneratedModel(): boolean {
    return this.generatedModel !== null;
  }

  setGeneratedModel(template: THREE.Group): void {
    if (this.generatedModel) return;

    const model = template.clone(true);
    model.name = 'tripoDuckModel';
    // Tripo's generated duck faces +X; the race course advances toward -Z.
    model.rotation.set(0, Math.PI / 2, 0);
    model.updateMatrixWorld(true);

    const sourceBounds = new THREE.Box3().setFromObject(model);
    const sourceSize = sourceBounds.getSize(new THREE.Vector3());
    if (sourceSize.y <= 0) return;

    const targetHeight = 1.82;
    model.scale.setScalar(targetHeight / sourceSize.y);
    model.updateMatrixWorld(true);
    const normalizedBounds = new THREE.Box3().setFromObject(model);
    const normalizedCenter = normalizedBounds.getCenter(new THREE.Vector3());
    model.position.set(
      -normalizedCenter.x,
      0.06 - normalizedBounds.min.y,
      -normalizedCenter.z,
    );

    this.generatedModel = model;
    this.root.add(model);
    this.parts.push(this.makePart(model, new THREE.Vector3(0.22, 0.04, -0.18), new THREE.Vector3(-0.18, 0.24, 0.18)));
    for (const object of this.proceduralCore) object.visible = false;
  }

  triggerFallApart(seed: number): void {
    this.event = 'fallApart';
    this.fallTimer = 2.15;
    this.fallSeed = seed;
  }

  update(delta: number, elapsed: number, speed: number): void {
    const moving = Math.min(speed / 5.4, 1.2);
    const bob = this.raceMode === 'air'
      ? Math.sin(elapsed * 7.2 + this.lane * 1.7) * (0.06 + moving * 0.06)
      : this.raceMode === 'water'
        ? Math.sin(elapsed * 10.5 + this.lane * 1.7) * (0.05 + moving * 0.045)
        : Math.sin(elapsed * 12 + this.lane * 1.7) * (0.035 + moving * 0.035);
    const eventLean = this.event === 'slip' ? Math.sin(elapsed * 21 + this.lane) * 0.12 : 0;
    this.root.position.y = this.heightOffset + bob;
    this.root.rotation.x = this.raceMode === 'air' ? Math.sin(elapsed * 4.5 + this.lane) * 0.035 : 0;
    this.root.rotation.z = eventLean + Math.sin(elapsed * 4.6 + this.lane) * 0.018;
    this.root.scale.lerp(this.baseScale, 1 - Math.exp(-delta * 10));

    this.head.rotation.x = Math.sin(elapsed * 7.5 + this.lane) * 0.025;
    const wingFlap = this.raceMode === 'air' ? 0.2 + moving * 0.12 : 0.08 + moving * 0.06;
    const wingRate = this.raceMode === 'air' ? 19 : 14;
    this.wingLeft.rotation.z = -0.16 + Math.sin(elapsed * wingRate + this.lane) * wingFlap;
    this.wingRight.rotation.z = 0.16 - Math.sin(elapsed * wingRate + this.lane) * wingFlap;
    this.footLeft.rotation.z = Math.sin(elapsed * 15 + this.lane) * 0.22;
    this.footRight.rotation.z = -Math.sin(elapsed * 15 + this.lane) * 0.22;
    this.tail.rotation.y = Math.sin(elapsed * 8 + this.lane) * 0.08;
    this.bike.rotation.z = eventLean * 0.7;
    this.waterGear.rotation.y = Math.sin(elapsed * 2.2 + this.lane) * 0.06;
    this.airGear.rotation.z = Math.sin(elapsed * 5.6 + this.lane) * 0.04;
    for (const wheel of this.bikeWheels) wheel.rotation.x += speed * delta * 2.6;
    this.nameplate.position.y = this.nameplateBaseY + bob;

    if (this.event === 'boost' || this.event === 'sprint') {
      this.nameplate.material.opacity = 0.95 + Math.sin(elapsed * 20) * 0.05;
    } else if (this.event === 'fallApart') {
      this.nameplate.material.opacity = 0.58 + Math.sin(elapsed * 28) * 0.2;
    } else {
      this.nameplate.material.opacity = 0.95;
    }

    if (this.fallTimer > 0) {
      this.fallTimer = Math.max(0, this.fallTimer - delta);
      const progress = 1 - this.fallTimer / 2.15;
      const explode = smoothstep(0.02, 0.23, progress) * (1 - smoothstep(0.68, 1, progress));
      const reassemble = smoothstep(0.68, 0.98, progress);
      for (const [index, part] of this.parts.entries()) {
        const weight = explode * (1 - reassemble);
        part.object.position.copy(part.basePosition).addScaledVector(part.burst, weight);
        part.object.rotation.set(
          part.baseRotation.x + part.spin.x * weight,
          part.baseRotation.y + part.spin.y * weight,
          part.baseRotation.z + part.spin.z * weight,
        );
        part.object.position.y += Math.sin(elapsed * 16 + index + this.fallSeed) * 0.045 * weight;
      }
      if (this.fallTimer === 0) {
        this.event = 'none';
        this.resetParts();
      }
    }

    const signalMaterial = this.accentMaterial;
    signalMaterial.emissiveIntensity = this.event === 'boost' || this.event === 'sprint' ? 1.35 : 0.45;
  }

  dispose(): void {
    this.nameTexture.dispose();
    this.nameplate.material.dispose();
    this.bodyMaterial.dispose();
    this.wingMaterial.dispose();
    this.beakMaterial.dispose();
    this.scarfMaterial.dispose();
    this.accentMaterial.dispose();
    this.shadowMaterial.dispose();
    for (const geometry of this.outfitGeometries) geometry.dispose();
  }

  private configureWing(wing: THREE.Group, side: number, geometry: THREE.BufferGeometry): void {
    wing.name = side < 0 ? 'leftWing' : 'rightWing';
    wing.position.set(side * 0.51, 0.77, 0.04);
    const mesh = new THREE.Mesh(geometry, this.wingMaterial);
    mesh.scale.set(0.7, 0.92, 0.74);
    mesh.rotation.z = side * 0.16;
    mesh.castShadow = true;
    wing.add(mesh);
  }

  private configureFoot(foot: THREE.Group, side: number, geometry: THREE.BufferGeometry): void {
    foot.name = side < 0 ? 'leftFoot' : 'rightFoot';
    foot.position.set(side * 0.25, 0.25, -0.26);
    const mesh = new THREE.Mesh(geometry, this.beakMaterial);
    mesh.scale.set(0.52, 0.72, 0.9);
    mesh.rotation.z = Math.PI / 2;
    mesh.castShadow = true;
    foot.add(mesh);
  }

  private configureBike(geometries: DuckGeometryKit, tireMaterial: THREE.MeshStandardMaterial): void {
    this.bike.name = 'duckBike';
    // Keep the frame just outside the duck's silhouette so the rear-follow camera can read it.
    this.bike.position.set(0.62, 0, 0.02);

    const frame = new THREE.Mesh(geometries.bikeFrame, this.accentMaterial);
    frame.name = 'bikeFrame';
    frame.castShadow = true;
    frame.receiveShadow = true;

    const rearWheel = new THREE.Mesh(geometries.bikeWheel, tireMaterial);
    rearWheel.name = 'bikeRearWheel';
    rearWheel.position.set(0, 0.34, 0.47);
    rearWheel.castShadow = true;
    const frontWheel = new THREE.Mesh(geometries.bikeWheel, tireMaterial);
    frontWheel.name = 'bikeFrontWheel';
    frontWheel.position.set(0, 0.34, -0.62);
    frontWheel.castShadow = true;
    this.bikeWheels.push(rearWheel, frontWheel);
    this.bike.add(frame, rearWheel, frontWheel);
  }

  private configureWaterGear(geometries: DuckGeometryKit): void {
    this.waterGear.name = 'waterFloatGear';
    const float = new THREE.Mesh(geometries.floatRing, this.accentMaterial);
    float.name = 'floatRing';
    float.rotation.x = Math.PI / 2;
    float.position.y = 0.62;
    float.scale.set(1.08, 0.84, 1);
    float.castShadow = true;
    this.waterGear.add(float);
    const flag = new THREE.Mesh(geometries.floatFlag, this.scarfMaterial);
    flag.name = 'floatFlag';
    flag.position.set(0, 1.38, 0.18);
    flag.rotation.x = Math.PI / 2;
    this.waterGear.add(flag);
  }

  private configureAirGear(geometries: DuckGeometryKit): void {
    this.airGear.name = 'airFlightGear';
    for (const side of [-1, 1]) {
      const foil = new THREE.Mesh(geometries.airfoil, this.accentMaterial);
      foil.name = side < 0 ? 'leftAirfoil' : 'rightAirfoil';
      foil.position.set(side * 0.52, 0.79, 0.18);
      foil.rotation.z = side * 0.12;
      foil.castShadow = true;
      this.airGear.add(foil);
    }
    const tailFin = new THREE.Mesh(geometries.airFin, this.scarfMaterial);
    tailFin.name = 'airTailFin';
    tailFin.position.set(0, 0.97, 0.63);
    tailFin.rotation.x = Math.PI / 2;
    this.airGear.add(tailFin);
  }

  private buildOutfit(
    geometries: DuckGeometryKit,
    shared: {
      dark: THREE.MeshStandardMaterial;
      lens: THREE.MeshPhysicalMaterial;
      light: THREE.MeshStandardMaterial;
    },
  ): void {
    this.outfitRoot.name = 'duckOutfit';
    const primary = this.accentMaterial;
    const secondary = this.scarfMaterial;

    switch (this.outfit.headwear) {
      case 'helmet': {
        this.addOutfitMesh(
          geometries.outfitHelmet,
          primary,
          'duckOutfitHelmet',
          new THREE.Vector3(0, 1.52, -0.35),
          new THREE.Vector3(0.98, 0.72, 0.98),
        );
        this.addOutfitMesh(
          geometries.outfitVisor,
          secondary,
          'duckOutfitHelmetVisor',
          new THREE.Vector3(0, 1.54, -0.79),
          new THREE.Vector3(0.82, 1, 0.56),
        );
        break;
      }
      case 'racingVisor': {
        this.addOutfitMesh(
          geometries.outfitHelmet,
          primary,
          'duckOutfitRacingShell',
          new THREE.Vector3(0, 1.59, -0.35),
          new THREE.Vector3(0.98, 0.38, 0.96),
        );
        this.addOutfitMesh(
          geometries.outfitVisor,
          shared.dark,
          'duckOutfitRacingVisor',
          new THREE.Vector3(0, 1.54, -0.8),
          new THREE.Vector3(0.9, 1, 0.64),
        );
        break;
      }
      case 'cap': {
        this.addOutfitMesh(
          geometries.outfitCap,
          primary,
          'duckOutfitCap',
          new THREE.Vector3(0, 1.72, -0.35),
          new THREE.Vector3(0.98, 0.82, 0.94),
        );
        this.addOutfitMesh(
          geometries.outfitVisor,
          secondary,
          'duckOutfitCapBrim',
          new THREE.Vector3(0, 1.7, -0.7),
          new THREE.Vector3(0.88, 1, 0.72),
        );
        break;
      }
      case 'crown': {
        this.addOutfitMesh(
          geometries.outfitCrown,
          primary,
          'duckOutfitCrown',
          new THREE.Vector3(0, 1.75, -0.35),
          new THREE.Vector3(0.98, 0.9, 0.98),
        );
        this.addOutfitMesh(
          geometries.outfitStripe,
          secondary,
          'duckOutfitCrownBand',
          new THREE.Vector3(0, 1.65, -0.67),
          new THREE.Vector3(0.72, 1, 1.1),
        );
        break;
      }
    }

    switch (this.outfit.eyewear) {
      case 'goggles': {
        for (const x of [-0.19, 0.19]) {
          this.addOutfitMesh(
            geometries.outfitGoggle,
            primary,
            `duckOutfitGoggle_${x < 0 ? 'left' : 'right'}`,
            new THREE.Vector3(x, 1.44, -0.805),
          );
          this.addOutfitMesh(
            geometries.outfitLens,
            shared.lens,
            `duckOutfitGoggleLens_${x < 0 ? 'left' : 'right'}`,
            new THREE.Vector3(x, 1.44, -0.817),
          );
        }
        this.addOutfitMesh(
          geometries.outfitBridge,
          primary,
          'duckOutfitGoggleBridge',
          new THREE.Vector3(0, 1.44, -0.805),
        );
        break;
      }
      case 'shades': {
        for (const x of [-0.19, 0.19]) {
          this.addOutfitMesh(
            geometries.outfitShade,
            shared.dark,
            `duckOutfitShade_${x < 0 ? 'left' : 'right'}`,
            new THREE.Vector3(x, 1.44, -0.815),
            new THREE.Vector3(1, 1, 1.2),
          );
        }
        this.addOutfitMesh(
          geometries.outfitBridge,
          primary,
          'duckOutfitShadeBridge',
          new THREE.Vector3(0, 1.44, -0.81),
        );
        break;
      }
      case 'none':
        break;
    }

    switch (this.outfit.torso) {
      case 'vest': {
        this.addOutfitMesh(
          geometries.outfitChest,
          secondary,
          'duckOutfitVest',
          new THREE.Vector3(0, 0.82, -0.58),
          new THREE.Vector3(0.94, 0.68, 0.2),
        );
        this.addOutfitMesh(
          geometries.outfitStripe,
          primary,
          'duckOutfitVestStripe',
          new THREE.Vector3(0, 0.84, -0.77),
          new THREE.Vector3(1.02, 1, 1),
        );
        this.addOutfitMesh(
          geometries.outfitChest,
          secondary,
          'duckOutfitVestBack',
          new THREE.Vector3(0, 0.82, 0.72),
          new THREE.Vector3(0.94, 0.68, 0.2),
        );
        break;
      }
      case 'jersey': {
        this.addOutfitMesh(
          geometries.outfitChest,
          primary,
          'duckOutfitJersey',
          new THREE.Vector3(0, 0.82, -0.58),
          new THREE.Vector3(0.94, 0.68, 0.2),
        );
        this.addOutfitMesh(
          geometries.outfitStripe,
          secondary,
          'duckOutfitJerseyStripe',
          new THREE.Vector3(0, 0.84, -0.77),
          new THREE.Vector3(1.02, 1.5, 1),
        );
        this.addOutfitMesh(
          geometries.outfitChest,
          primary,
          'duckOutfitJerseyBack',
          new THREE.Vector3(0, 0.82, 0.72),
          new THREE.Vector3(0.94, 0.68, 0.2),
        );
        break;
      }
      case 'bowtie': {
        for (const x of [-0.16, 0.16]) {
          this.addOutfitMesh(
            geometries.outfitBow,
            primary,
            `duckOutfitBow_${x < 0 ? 'left' : 'right'}`,
            new THREE.Vector3(x, 1.05, -0.68),
            new THREE.Vector3(0.9, 0.65, 0.42),
          );
        }
        this.addOutfitMesh(
          geometries.outfitBow,
          secondary,
          'duckOutfitBowKnot',
          new THREE.Vector3(0, 1.05, -0.7),
          new THREE.Vector3(0.48, 0.48, 0.48),
        );
        break;
      }
      case 'none':
        break;
    }

    switch (this.outfit.accessory) {
      case 'backpack': {
        this.addOutfitMesh(
          geometries.outfitBackpack,
          secondary,
          'duckOutfitBackpack',
          new THREE.Vector3(0, 0.8, 0.8),
          new THREE.Vector3(0.92, 0.92, 1),
        );
        this.addOutfitMesh(
          geometries.outfitPocket,
          primary,
          'duckOutfitBackpackPocket',
          new THREE.Vector3(0, 0.77, 0.92),
          new THREE.Vector3(1, 1, 0.85),
        );
        for (const x of [-0.24, 0.24]) {
          this.addOutfitMesh(
            geometries.outfitStrap,
            primary,
            `duckOutfitBackpackStrap_${x < 0 ? 'left' : 'right'}`,
            new THREE.Vector3(x, 0.82, 0.74),
          );
        }
        break;
      }
      case 'medal': {
        this.addOutfitMesh(
          geometries.outfitRibbon,
          secondary,
          'duckOutfitMedalRibbon',
          new THREE.Vector3(0, 1.02, -0.68),
          new THREE.Vector3(1, 0.9, 1),
        );
        this.addOutfitMesh(
          geometries.outfitMedal,
          primary,
          'duckOutfitMedal',
          new THREE.Vector3(0, 0.86, -0.76),
          new THREE.Vector3(1, 1, 1),
          new THREE.Euler(Math.PI / 2, 0, 0),
        );
        this.addOutfitMesh(
          geometries.outfitMedal,
          shared.light,
          'duckOutfitMedalHighlight',
          new THREE.Vector3(0, 0.86, -0.78),
          new THREE.Vector3(0.45, 1, 0.45),
          new THREE.Euler(Math.PI / 2, 0, 0),
        );
        break;
      }
      case 'flag': {
        this.addOutfitMesh(
          geometries.outfitFlagPole,
          primary,
          'duckOutfitFlagPole',
          new THREE.Vector3(0.54, 1.13, 0.54),
        );
        this.addOutfitMesh(
          geometries.outfitFlag,
          secondary,
          'duckOutfitFlag',
          new THREE.Vector3(0.76, 1.4, 0.54),
          new THREE.Vector3(1, 1, 1),
          new THREE.Euler(0, Math.PI, 0),
        );
        this.addOutfitMesh(
          geometries.outfitFlag,
          primary,
          'duckOutfitFlagStripe',
          new THREE.Vector3(0.76, 1.4, 0.532),
          new THREE.Vector3(0.72, 0.18, 1),
          new THREE.Euler(0, Math.PI, 0),
        );
        break;
      }
      case 'none':
        break;
    }
  }

  private addOutfitMesh(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    name: string,
    position: THREE.Vector3,
    scale?: THREE.Vector3,
    rotation?: THREE.Euler,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.position.copy(position);
    if (scale) mesh.scale.copy(scale);
    if (rotation) mesh.rotation.copy(rotation);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.outfitRoot.add(mesh);
    return mesh;
  }

  private compactOutfitGeometry(): void {
    const batches = new Map<THREE.Material, { geometries: THREE.BufferGeometry[]; names: string[] }>();
    for (const child of [...this.outfitRoot.children]) {
      if (!(child instanceof THREE.Mesh) || Array.isArray(child.material)) continue;
      child.updateMatrix();
      const geometry = child.geometry.clone().applyMatrix4(child.matrix);
      const batch = batches.get(child.material) ?? { geometries: [], names: [] };
      batch.geometries.push(geometry);
      batch.names.push(child.name);
      batches.set(child.material, batch);
    }

    this.outfitRoot.clear();
    for (const [index, [material, batch]] of [...batches.entries()].entries()) {
      const merged = batch.geometries.length === 1 ? batch.geometries[0] : mergeGeometries(batch.geometries);
      if (!merged) {
        for (const geometry of batch.geometries) geometry.dispose();
        continue;
      }
      if (merged !== batch.geometries[0]) {
        for (const geometry of batch.geometries) geometry.dispose();
      }
      merged.computeVertexNormals();
      this.outfitGeometries.push(merged);
      const mesh = new THREE.Mesh(merged, material);
      mesh.name = `duckOutfitBatch_${index}_${batch.names.join('_')}`;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.outfitRoot.add(mesh);
    }
  }

  private makePart(object: THREE.Object3D, burst: THREE.Vector3, spin: THREE.Vector3): DetachablePart {
    return {
      object,
      basePosition: object.position.clone(),
      baseRotation: object.rotation.clone(),
      burst,
      spin,
    };
  }

  private resetParts(): void {
    for (const part of this.parts) {
      part.object.position.copy(part.basePosition);
      part.object.rotation.copy(part.baseRotation);
    }
  }
}

export class DuckFactory {
  readonly geometries = new DuckGeometryKit();
  private readonly eye = new THREE.MeshStandardMaterial({ color: 0xfff8e9, roughness: 0.25 });
  private readonly pupil = new THREE.MeshStandardMaterial({ color: 0x132026, roughness: 0.32 });
  private readonly bikeTire = new THREE.MeshStandardMaterial({
    color: 0x10191d,
    roughness: 0.68,
    metalness: 0.12,
  });
  private readonly outfitDark = new THREE.MeshStandardMaterial({
    color: 0x122126,
    roughness: 0.3,
    metalness: 0.28,
  });
  private readonly outfitLens = new THREE.MeshPhysicalMaterial({
    color: 0x82d7d0,
    emissive: 0x1f7774,
    emissiveIntensity: 0.55,
    roughness: 0.16,
    metalness: 0.18,
    clearcoat: 0.85,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });
  private readonly outfitLight = new THREE.MeshStandardMaterial({
    color: 0xfff1bf,
    roughness: 0.4,
    metalness: 0.06,
  });

  private readonly isMobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches;

  constructor(private readonly materials: MaterialLibrary) {}

  create(
    name: string,
    lane: number,
    palette: DuckPalette,
    outfitSeed = 0,
    raceMode: RaceMode = 'road',
    verticalOffset = 0,
  ): DuckVisual {
    return new DuckVisual(
      name,
      lane,
      palette,
      this.geometries,
      this.materials.createDuckMaterials(palette),
      { eye: this.eye, pupil: this.pupil },
      { tire: this.bikeTire },
      { dark: this.outfitDark, lens: this.outfitLens, light: this.outfitLight },
      this.isMobile,
      outfitSeed,
      raceMode,
      verticalOffset,
    );
  }

  dispose(): void {
    this.geometries.dispose();
    this.eye.dispose();
    this.pupil.dispose();
    this.bikeTire.dispose();
    this.outfitDark.dispose();
    this.outfitLens.dispose();
    this.outfitLight.dispose();
  }
}

export class DuckGeometryKit {
  readonly body = new THREE.SphereGeometry(0.62, 20, 14);
  readonly head = new THREE.SphereGeometry(0.49, 18, 14);
  readonly eye = new THREE.SphereGeometry(0.1, 10, 8);
  readonly pupil = new THREE.SphereGeometry(0.047, 8, 6);
  readonly beak = new THREE.ConeGeometry(0.22, 0.5, 6);
  readonly tuft = new THREE.ConeGeometry(0.15, 0.42, 5);
  readonly wing = new THREE.SphereGeometry(0.38, 14, 10);
  readonly foot = new THREE.CapsuleGeometry(0.105, 0.32, 5, 8);
  readonly feather = new THREE.ConeGeometry(0.12, 0.36, 5);
  readonly collar = new THREE.TorusGeometry(0.37, 0.075, 8, 24);
  readonly signal = new THREE.CylinderGeometry(0.18, 0.18, 0.08, 16);
  readonly shadow = new THREE.CircleGeometry(0.7, 20);
  readonly bikeWheel = new THREE.TorusGeometry(0.34, 0.06, 8, 18);
  readonly bikeFrame = createBikeFrameGeometry();
  readonly floatRing = new THREE.TorusGeometry(0.62, 0.075, 8, 24);
  readonly floatFlag = new THREE.PlaneGeometry(0.34, 0.2);
  readonly airfoil = new THREE.BoxGeometry(0.64, 0.055, 0.24);
  readonly airFin = new THREE.ConeGeometry(0.14, 0.42, 4);
  readonly outfitHelmet = new THREE.SphereGeometry(0.52, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.55);
  readonly outfitVisor = new THREE.BoxGeometry(0.9, 0.08, 0.3);
  readonly outfitCap = new THREE.CylinderGeometry(0.34, 0.42, 0.16, 10);
  readonly outfitCrown = new THREE.ConeGeometry(0.34, 0.34, 5);
  readonly outfitGoggle = new THREE.TorusGeometry(0.13, 0.035, 8, 14);
  readonly outfitLens = new THREE.CircleGeometry(0.105, 12);
  readonly outfitBridge = new THREE.BoxGeometry(0.18, 0.035, 0.04);
  readonly outfitShade = new THREE.BoxGeometry(0.25, 0.12, 0.025);
  readonly outfitChest = new THREE.SphereGeometry(0.46, 12, 8);
  readonly outfitStripe = new THREE.BoxGeometry(0.55, 0.055, 0.045);
  readonly outfitBow = new THREE.SphereGeometry(0.16, 10, 8);
  readonly outfitBackpack = new THREE.BoxGeometry(0.52, 0.38, 0.2);
  readonly outfitPocket = new THREE.BoxGeometry(0.24, 0.18, 0.04);
  readonly outfitStrap = new THREE.BoxGeometry(0.07, 0.58, 0.06);
  readonly outfitRibbon = new THREE.BoxGeometry(0.14, 0.22, 0.04);
  readonly outfitMedal = new THREE.CylinderGeometry(0.12, 0.12, 0.035, 12);
  readonly outfitFlagPole = new THREE.CylinderGeometry(0.025, 0.035, 0.68, 7);
  readonly outfitFlag = new THREE.PlaneGeometry(0.4, 0.24);

  constructor() {
    this.bikeWheel.rotateY(Math.PI / 2);
  }

  dispose(): void {
    const geometries = [
      this.body,
      this.head,
      this.eye,
      this.pupil,
      this.beak,
      this.tuft,
      this.wing,
      this.foot,
      this.feather,
      this.collar,
      this.signal,
      this.shadow,
      this.bikeWheel,
      this.bikeFrame,
      this.floatRing,
      this.floatFlag,
      this.airfoil,
      this.airFin,
      this.outfitHelmet,
      this.outfitVisor,
      this.outfitCap,
      this.outfitCrown,
      this.outfitGoggle,
      this.outfitLens,
      this.outfitBridge,
      this.outfitShade,
      this.outfitChest,
      this.outfitStripe,
      this.outfitBow,
      this.outfitBackpack,
      this.outfitPocket,
      this.outfitStrap,
      this.outfitRibbon,
      this.outfitMedal,
      this.outfitFlagPole,
      this.outfitFlag,
    ];
    for (const geometry of geometries) geometry.dispose();
  }
}

function createBikeFrameGeometry(): THREE.BufferGeometry {
  const rearHub = new THREE.Vector3(0, 0.34, 0.47);
  const frontHub = new THREE.Vector3(0, 0.34, -0.62);
  const crank = new THREE.Vector3(0, 0.49, 0.02);
  const seatPost = new THREE.Vector3(0, 0.7, 0.27);
  const handlePost = new THREE.Vector3(0, 0.77, -0.46);
  const rearRim = new THREE.TorusGeometry(0.24, 0.028, 6, 16);
  rearRim.translate(0, rearHub.y, rearHub.z);
  const frontRim = new THREE.TorusGeometry(0.24, 0.028, 6, 16);
  frontRim.translate(0, frontHub.y, frontHub.z);
  const pieces: THREE.BufferGeometry[] = [
    cylinderBetween(rearHub, crank, 0.06),
    cylinderBetween(crank, frontHub, 0.06),
    cylinderBetween(rearHub, seatPost, 0.06),
    cylinderBetween(seatPost, crank, 0.06),
    cylinderBetween(seatPost, frontHub, 0.06),
    cylinderBetween(frontHub, handlePost, 0.06),
    cylinderBetween(handlePost, seatPost, 0.05),
    cylinderBetween(new THREE.Vector3(-0.2, 0.78, -0.46), new THREE.Vector3(0.2, 0.78, -0.46), 0.045),
    cylinderBetween(new THREE.Vector3(-0.12, 0.49, 0.02), new THREE.Vector3(0.12, 0.49, 0.02), 0.042),
    translatedBox(0.32, 0.07, 0.15, 0, 0.72, 0.27),
    rearRim,
    frontRim,
  ];
  const merged = mergeGeometries(pieces);
  for (const piece of pieces) piece.dispose();
  if (!merged) throw new Error('Could not merge duck bike frame geometry.');
  merged.computeVertexNormals();
  return merged;
}

function cylinderBetween(from: THREE.Vector3, to: THREE.Vector3, radius: number): THREE.BufferGeometry {
  const geometry = new THREE.CylinderGeometry(radius, radius, 1, 8);
  const direction = new THREE.Vector3().subVectors(to, from);
  const length = direction.length();
  direction.normalize();
  const quaternion = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction);
  const midpoint = new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5);
  geometry.applyMatrix4(new THREE.Matrix4().compose(midpoint, quaternion, new THREE.Vector3(1, length, 1)));
  return geometry;
}

function translatedBox(
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  z: number,
): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(width, height, depth);
  geometry.translate(x, y, z);
  return geometry;
}

function createNameplateTexture(name: string, lane: number, color: THREE.Color): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 76;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Could not create duck nameplate canvas.');
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = 'rgba(10, 21, 26, 0.9)';
  roundRect(context, 2, 2, 316, 72, 18);
  context.fill();
  context.fillStyle = `#${color.getHexString()}`;
  roundRect(context, 2, 2, 8, 72, 4);
  context.fill();
  context.fillStyle = '#f7edcf';
  context.font = '700 27px Avenir Next, Arial, sans-serif';
  context.textBaseline = 'middle';
  context.fillText(truncate(name, 16), 26, 39);
  context.fillStyle = `#${color.getHexString()}`;
  context.font = '700 18px Avenir Next, Arial, sans-serif';
  context.textAlign = 'right';
  context.fillText(String(lane).padStart(2, '0'), 292, 39);
  context.textAlign = 'left';
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  return texture;
}

function roundRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  context.beginPath();
  context.moveTo(x + radius, y);
  context.arcTo(x + width, y, x + width, y + height, radius);
  context.arcTo(x + width, y + height, x, y + height, radius);
  context.arcTo(x, y + height, x, y, radius);
  context.arcTo(x, y, x + width, y, radius);
  context.closePath();
}

function truncate(value: string, length: number): string {
  return value.length > length ? `${value.slice(0, length - 1)}…` : value;
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = THREE.MathUtils.clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}
