import * as THREE from 'three';

type BurstPiece = {
  position: THREE.Vector3;
  rotation: THREE.Vector3;
  scale: THREE.Vector3;
  velocity: THREE.Vector3;
  spin: THREE.Vector3;
};

type Burst = {
  group: THREE.Group;
  age: number;
  duration: number;
  ring: THREE.Mesh;
  pieces: BurstPiece[];
  pieceMesh: THREE.InstancedMesh;
  pieceMaterial: THREE.MeshBasicMaterial;
};

type LightningStrike = {
  group: THREE.Group;
  age: number;
  duration: number;
  bolts: THREE.Line[];
  boltMaterial: THREE.LineBasicMaterial;
  core: THREE.Mesh;
  coreGeometry: THREE.TubeGeometry;
  coreMaterial: THREE.MeshBasicMaterial;
  sprite: THREE.Sprite;
  spriteMaterial: THREE.SpriteMaterial;
  flash: THREE.Mesh;
  ring: THREE.Mesh;
  flashMaterial: THREE.MeshBasicMaterial;
};

type BananaPeel = {
  id: number;
  group: THREE.Group;
  state: 'waiting' | 'falling';
  age: number;
  duration: number;
  maxLifetime: number;
  baseY: number;
  peelMaterial: THREE.MeshStandardMaterial;
  stemMaterial: THREE.MeshStandardMaterial;
  shadowMaterial: THREE.MeshBasicMaterial;
  marker: THREE.Sprite;
  markerMaterial: THREE.SpriteMaterial;
};

export class VfxSystem {
  private readonly bursts: Burst[] = [];
  private readonly lightningStrikes: LightningStrike[] = [];
  private readonly bananaPeels: BananaPeel[] = [];
  private nextBananaId = 1;
  private readonly isMobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches;
  private readonly pieceGeometry = new THREE.BoxGeometry(0.1, 0.06, 0.18);
  private readonly ringGeometry = new THREE.RingGeometry(0.18, 0.24, 28);
  private readonly lightningFlashGeometry = new THREE.SphereGeometry(0.2, 10, 8);
  private readonly lightningRingGeometry = new THREE.RingGeometry(0.22, 0.31, 20);
  private readonly lightningTexture = createLightningTexture();
  private readonly bananaTexture = createBananaTexture();
  private readonly bananaGeometry = createBananaGeometry();
  private readonly bananaStemGeometry = new THREE.CylinderGeometry(0.075, 0.05, 0.22, 7);
  private readonly bananaShadowGeometry = new THREE.CircleGeometry(0.66, 24);

  constructor(private readonly scene: THREE.Scene) {}

  spawnBurst(position: THREE.Vector3, color: THREE.ColorRepresentation, intensity = 1): void {
    const group = new THREE.Group();
    group.position.copy(position);
    const ringMaterial = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(this.ringGeometry, ringMaterial);
    ring.rotation.x = -Math.PI / 2;
    group.add(ring);
    const pieceMaterial = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92 });
    const pieces: BurstPiece[] = [];
    const count = this.isMobile ? Math.max(4, Math.round(6 * intensity)) : Math.max(6, Math.round(10 * intensity));
    const pieceMesh = new THREE.InstancedMesh(this.pieceGeometry, pieceMaterial, count);
    pieceMesh.name = 'burstPieces';
    pieceMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(pieceMesh);
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    for (let index = 0; index < count; index += 1) {
      const angle = (index / count) * Math.PI * 2;
      const piece = {
        position: new THREE.Vector3(Math.cos(angle) * 0.08, 0.2, Math.sin(angle) * 0.08),
        rotation: new THREE.Vector3(),
        scale: new THREE.Vector3().setScalar(0.7 + (index % 3) * 0.16),
        velocity: new THREE.Vector3(Math.cos(angle) * (0.9 + intensity * 0.4), 1.5 + (index % 2) * 0.35, Math.sin(angle) * (0.9 + intensity * 0.4)),
        spin: new THREE.Vector3(2.2 + index * 0.08, -1.6 + index * 0.04, 1.2),
      };
      pieces.push(piece);
      matrix.compose(piece.position, quaternion, piece.scale);
      pieceMesh.setMatrixAt(index, matrix);
    }
    pieceMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(group);
    this.bursts.push({ group, age: 0, duration: 0.9 + intensity * 0.18, ring, pieces, pieceMesh, pieceMaterial });
  }

  spawnConfetti(position: THREE.Vector3, color: THREE.ColorRepresentation): void {
    const group = new THREE.Group();
    group.position.copy(position);
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.94 });
    const pieces: BurstPiece[] = [];
    const count = this.isMobile ? 12 : 18;
    const pieceMesh = new THREE.InstancedMesh(this.pieceGeometry, material, count);
    pieceMesh.name = 'confettiPieces';
    pieceMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    group.add(pieceMesh);
    const matrix = new THREE.Matrix4();
    const quaternion = new THREE.Quaternion();
    for (let index = 0; index < count; index += 1) {
      const angle = (index / count) * Math.PI * 2;
      const piece = {
        position: new THREE.Vector3(0, 0.1, 0),
        rotation: new THREE.Vector3(),
        scale: new THREE.Vector3(0.8, 0.7, 0.8),
        velocity: new THREE.Vector3(Math.cos(angle) * (1.3 + (index % 4) * 0.18), 2.2 + (index % 3) * 0.22, Math.sin(angle) * (1.3 + (index % 4) * 0.18)),
        spin: new THREE.Vector3(4.1, 2.4, 3.4),
      };
      pieces.push(piece);
      matrix.compose(piece.position, quaternion, piece.scale);
      pieceMesh.setMatrixAt(index, matrix);
    }
    pieceMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(group);
    this.bursts.push({
      group,
      age: 0,
      duration: 1.55,
      ring: new THREE.Mesh(this.ringGeometry, material),
      pieces,
      pieceMesh,
      pieceMaterial: material,
    });
  }

  spawnLightning(position: THREE.Vector3, color: THREE.ColorRepresentation, seed = 0): void {
    const group = new THREE.Group();
    group.name = 'lightningStrike';
    group.position.copy(position);

    const boltMaterial = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 1,
      depthWrite: false,
    });
    const flashMaterial = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 1,
      depthWrite: false,
    });
    const offset = (seed % 3) * 0.07;
    const paths: THREE.Vector3[][] = [
      [
        new THREE.Vector3(-0.12 + offset, 3.65, 0.02),
        new THREE.Vector3(0.16, 3.03, -0.02),
        new THREE.Vector3(-0.08, 2.38, 0.04),
        new THREE.Vector3(0.12, 1.72, -0.02),
        new THREE.Vector3(-0.02, 0.94, 0.01),
        new THREE.Vector3(0.02, 0.27, 0),
      ],
      [
        new THREE.Vector3(0.03, 2.45, 0.04),
        new THREE.Vector3(0.42, 1.88, 0.02),
        new THREE.Vector3(0.2, 1.32, 0.06),
        new THREE.Vector3(0.28, 0.74, 0.02),
      ],
    ];
    if (!this.isMobile) {
      paths.push([
        new THREE.Vector3(-0.02, 2.12, -0.03),
        new THREE.Vector3(-0.42, 1.65, -0.04),
        new THREE.Vector3(-0.22, 1.08, -0.02),
        new THREE.Vector3(-0.28, 0.62, 0),
      ]);
    }
    const coreGeometry = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(paths[0], false, 'centripetal'),
      14,
      this.isMobile ? 0.11 : 0.14,
      6,
      false,
    );
    const coreMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffe8,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const core = new THREE.Mesh(coreGeometry, coreMaterial);
    core.name = 'lightningCore';
    group.add(core);
    const bolts = paths.map((points) => {
      const bolt = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), boltMaterial);
      bolt.name = 'lightningBolt';
      group.add(bolt);
      return bolt;
    });

    const spriteMaterial = new THREE.SpriteMaterial({
      map: this.lightningTexture,
      color: 0xfff1a5,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sprite = new THREE.Sprite(spriteMaterial);
    sprite.name = 'lightningBillboard';
    sprite.position.y = 1.95;
    sprite.scale.set(this.isMobile ? 0.92 : 1.12, this.isMobile ? 3.35 : 3.85, 1);
    group.add(sprite);

    const flash = new THREE.Mesh(this.lightningFlashGeometry, flashMaterial);
    flash.name = 'lightningFlash';
    flash.position.y = 0.26;
    flash.scale.set(1.2, 0.52, 1.2);
    const ring = new THREE.Mesh(this.lightningRingGeometry, flashMaterial);
    ring.name = 'lightningImpactRing';
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    group.add(flash, ring);
    this.scene.add(group);
    this.lightningStrikes.push({
      group,
      age: 0,
      duration: 1.15,
      bolts,
      boltMaterial,
      core,
      coreGeometry,
      coreMaterial,
      sprite,
      spriteMaterial,
      flash,
      ring,
      flashMaterial,
    });
  }

  spawnBanana(position: THREE.Vector3, seed = 0, maxLifetime = 6, sideOffset?: number): number {
    const id = this.nextBananaId;
    const group = new THREE.Group();
    group.name = 'bananaPeelHazard';
    group.position.copy(position);
    group.position.x += sideOffset ?? (seed % 2 === 0 ? 0.48 : -0.48);
    const baseY = 0.05;
    group.position.y = baseY;
    group.position.z += 0.12;
    group.rotation.y = ((seed % 5) - 2) * 0.16;
    group.scale.setScalar(1.14);

    const shadowMaterial = new THREE.MeshBasicMaterial({
      color: 0x402819,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const shadow = new THREE.Mesh(this.bananaShadowGeometry, shadowMaterial);
    shadow.name = 'bananaShadow';
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -0.045;

    const peelMaterial = new THREE.MeshStandardMaterial({
      color: 0xffc928,
      emissive: 0x7a3c00,
      emissiveIntensity: 0.9,
      roughness: 0.3,
      metalness: 0.03,
      transparent: true,
      opacity: 1,
    });
    const peel = new THREE.Mesh(this.bananaGeometry, peelMaterial);
    peel.name = 'bananaPeel';
    peel.castShadow = true;

    const stemMaterial = new THREE.MeshStandardMaterial({
      color: 0x5b7136,
      emissive: 0x19250d,
      emissiveIntensity: 0.4,
      roughness: 0.72,
      transparent: true,
      opacity: 1,
    });
    const stem = new THREE.Mesh(this.bananaStemGeometry, stemMaterial);
    stem.name = 'bananaStem';
    stem.position.set(0.56, 0.18, 0.03);
    stem.rotation.z = -0.32;
    stem.castShadow = true;

    const markerMaterial = new THREE.SpriteMaterial({
      map: this.bananaTexture,
      color: 0xffd23f,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
    });
    const marker = new THREE.Sprite(markerMaterial);
    marker.name = 'bananaWarningMarker';
    marker.position.set(0, 0.92, 0.04);
    marker.scale.set(0.88, 0.62, 1);

    group.add(shadow, peel, stem, marker);
    this.scene.add(group);
    this.bananaPeels.push({
      group,
      age: 0,
      id,
      state: 'waiting',
      duration: 0.82,
      maxLifetime,
      baseY,
      peelMaterial,
      stemMaterial,
      shadowMaterial,
      marker,
      markerMaterial,
    });
    this.nextBananaId += 1;
    return id;
  }

  triggerBanana(id: number): boolean {
    const banana = this.bananaPeels.find((candidate) => candidate.id === id);
    if (!banana || banana.state !== 'waiting') return false;
    banana.state = 'falling';
    banana.age = 0;
    return true;
  }

  removeBanana(id: number): void {
    const index = this.bananaPeels.findIndex((banana) => banana.id === id);
    if (index < 0) return;
    const [banana] = this.bananaPeels.splice(index, 1);
    this.scene.remove(banana.group);
    disposeBanana(banana);
  }

  clearBananas(): void {
    for (const banana of this.bananaPeels) {
      this.scene.remove(banana.group);
      disposeBanana(banana);
    }
    this.bananaPeels.length = 0;
  }

  getDiagnostics(): { bursts: number; lightning: number; bananas: number; bananaWaiting: number; bananaFalling: number } {
    return {
      bursts: this.bursts.length,
      lightning: this.lightningStrikes.length,
      bananas: this.bananaPeels.length,
      bananaWaiting: this.bananaPeels.filter((banana) => banana.state === 'waiting').length,
      bananaFalling: this.bananaPeels.filter((banana) => banana.state === 'falling').length,
    };
  }

  update(delta: number): void {
    for (let index = this.bursts.length - 1; index >= 0; index -= 1) {
      const burst = this.bursts[index];
      burst.age += delta;
      const progress = burst.age / burst.duration;
      if (progress >= 1) {
        this.scene.remove(burst.group);
        disposeBurst(burst);
        this.bursts.splice(index, 1);
        continue;
      }
      const fade = 1 - progress;
      burst.ring.scale.setScalar(1 + progress * 4.5);
      const ringMaterial = burst.ring.material as THREE.MeshBasicMaterial;
      ringMaterial.opacity = fade * 0.8;
      burst.pieceMaterial.opacity = fade * 0.92;
      const matrix = new THREE.Matrix4();
      const quaternion = new THREE.Quaternion();
      for (const [pieceIndex, piece] of burst.pieces.entries()) {
        piece.velocity.y -= 4.2 * delta;
        piece.position.addScaledVector(piece.velocity, delta);
        piece.rotation.x += piece.spin.x * delta;
        piece.rotation.y += piece.spin.y * delta;
        piece.rotation.z += piece.spin.z * delta;
        quaternion.setFromEuler(new THREE.Euler(piece.rotation.x, piece.rotation.y, piece.rotation.z));
        matrix.compose(piece.position, quaternion, piece.scale);
        burst.pieceMesh.setMatrixAt(pieceIndex, matrix);
      }
      burst.pieceMesh.instanceMatrix.needsUpdate = true;
    }

    for (let index = this.lightningStrikes.length - 1; index >= 0; index -= 1) {
      const strike = this.lightningStrikes[index];
      strike.age += delta;
      const progress = strike.age / strike.duration;
      if (progress >= 1) {
        this.scene.remove(strike.group);
        disposeLightning(strike);
        this.lightningStrikes.splice(index, 1);
        continue;
      }
      const flash = progress < 0.18 ? 1 : 1 - smoothstep(0.18, 1, progress);
      strike.boltMaterial.opacity = flash;
      strike.coreMaterial.opacity = flash * 0.98;
      strike.spriteMaterial.opacity = flash * 0.98;
      strike.flashMaterial.opacity = flash * 0.95;
      strike.flash.scale.set(1.2 + flash * 1.85, 0.52 + flash * 0.38, 1.2 + flash * 1.85);
      strike.sprite.scale.set(
        (this.isMobile ? 0.92 : 1.12) + flash * 0.48,
        (this.isMobile ? 3.35 : 3.85) + flash * 0.45,
        1,
      );
      strike.sprite.material.rotation = Math.sin(strike.age * 18) * 0.045;
      strike.ring.scale.setScalar(0.8 + progress * 4.2);
    }

    for (let index = this.bananaPeels.length - 1; index >= 0; index -= 1) {
      const banana = this.bananaPeels[index];
      banana.age += delta;
      if (banana.state === 'waiting') {
        if (banana.age >= banana.maxLifetime) {
          this.scene.remove(banana.group);
          disposeBanana(banana);
          this.bananaPeels.splice(index, 1);
          continue;
        }
        banana.group.position.y = banana.baseY + Math.sin(banana.age * 5.8) * 0.018;
        banana.group.rotation.y += delta * 0.18;
        banana.group.scale.setScalar(1.14 + Math.sin(banana.age * 5.2) * 0.035);
        banana.marker.position.y = 0.92 + Math.sin(banana.age * 5.8) * 0.04;
        banana.marker.scale.set(0.88 + Math.sin(banana.age * 5.2) * 0.04, 0.62 + Math.sin(banana.age * 5.2) * 0.03, 1);
        continue;
      }
      const progress = banana.age / banana.duration;
      if (progress >= 1) {
        this.scene.remove(banana.group);
        disposeBanana(banana);
        this.bananaPeels.splice(index, 1);
        continue;
      }
      const fall = smoothstep(0, 1, progress);
      const fade = progress > 0.48 ? 1 - smoothstep(0.48, 1, progress) : 1;
      banana.group.position.y = banana.baseY + 0.02 - fall * 0.24;
      banana.group.rotation.x += delta * 3.4;
      banana.group.rotation.y += delta * 0.85;
      banana.group.rotation.z += delta * 6.4;
      banana.group.scale.setScalar(1.14 + progress * 0.12);
      banana.marker.position.y = 0.92 - fall * 0.48;
      banana.marker.scale.set(0.88 + progress * 0.12, 0.62 + progress * 0.08, 1);
      banana.peelMaterial.opacity = fade;
      banana.stemMaterial.opacity = fade;
      banana.shadowMaterial.opacity = fade * 0.24;
      banana.markerMaterial.opacity = fade;
    }
  }

  dispose(): void {
    for (const strike of this.lightningStrikes) {
      this.scene.remove(strike.group);
      disposeLightning(strike);
    }
    this.lightningStrikes.length = 0;
    this.clearBananas();
    for (const burst of this.bursts) {
      this.scene.remove(burst.group);
      disposeBurst(burst);
    }
    this.bursts.length = 0;
    this.pieceGeometry.dispose();
    this.ringGeometry.dispose();
    this.lightningFlashGeometry.dispose();
    this.lightningRingGeometry.dispose();
    this.lightningTexture.dispose();
    this.bananaTexture.dispose();
    this.bananaGeometry.dispose();
    this.bananaStemGeometry.dispose();
    this.bananaShadowGeometry.dispose();
  }
}

function disposeLightning(strike: LightningStrike): void {
  for (const bolt of strike.bolts) bolt.geometry.dispose();
  strike.coreGeometry.dispose();
  strike.boltMaterial.dispose();
  strike.coreMaterial.dispose();
  strike.spriteMaterial.dispose();
  strike.flashMaterial.dispose();
}

function disposeBanana(banana: BananaPeel): void {
  banana.peelMaterial.dispose();
  banana.stemMaterial.dispose();
  banana.shadowMaterial.dispose();
  banana.markerMaterial.dispose();
}

function disposeBurst(burst: Burst): void {
  const materials = new Set<THREE.Material>();
  burst.group.traverse((object) => {
    const mesh = object as THREE.Mesh;
    const material = mesh.material;
    if (material) {
      for (const item of Array.isArray(material) ? material : [material]) materials.add(item);
    }
  });
  for (const material of materials) material.dispose();
}

function smoothstep(edge0: number, edge1: number, value: number): number {
  const t = THREE.MathUtils.clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function createBananaGeometry(): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.58, 0.08, 0.04),
    new THREE.Vector3(-0.42, 0.3, 0.08),
    new THREE.Vector3(-0.1, 0.46, 0.02),
    new THREE.Vector3(0.25, 0.35, -0.04),
    new THREE.Vector3(0.52, 0.12, 0.02),
  ], false, 'centripetal');
  return new THREE.TubeGeometry(curve, 14, 0.095, 7, false);
}

function createBananaTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create banana texture');
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.shadowColor = '#fff0a0';
  context.shadowBlur = 18;
  context.strokeStyle = '#f0a916';
  context.lineWidth = 38;
  drawBananaPath(context);
  context.shadowBlur = 0;
  context.strokeStyle = '#ffd52f';
  context.lineWidth = 29;
  drawBananaPath(context);
  context.strokeStyle = '#fff1a2';
  context.lineWidth = 8;
  drawBananaPath(context);
  context.strokeStyle = '#5c7133';
  context.lineWidth = 13;
  context.beginPath();
  context.moveTo(211, 40);
  context.lineTo(229, 20);
  context.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function drawBananaPath(context: CanvasRenderingContext2D): void {
  context.beginPath();
  context.moveTo(34, 42);
  context.bezierCurveTo(64, 128, 166, 144, 214, 39);
  context.stroke();
}

function createLightningTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create lightning texture');
  const points = [
    [66, 5],
    [42, 54],
    [74, 55],
    [28, 122],
    [62, 121],
    [47, 191],
    [68, 248],
  ] as const;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.shadowColor = '#fff4a8';
  context.shadowBlur = 22;
  context.strokeStyle = 'rgba(255, 224, 98, 0.9)';
  context.lineWidth = 24;
  drawLightningPath(context, points);
  context.shadowBlur = 8;
  context.strokeStyle = '#f3b92e';
  context.lineWidth = 14;
  drawLightningPath(context, points);
  context.shadowBlur = 0;
  context.strokeStyle = '#fffce8';
  context.lineWidth = 6;
  drawLightningPath(context, points);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function drawLightningPath(context: CanvasRenderingContext2D, points: readonly (readonly [number, number])[]): void {
  context.beginPath();
  context.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points.slice(1)) context.lineTo(x, y);
  context.stroke();
}
