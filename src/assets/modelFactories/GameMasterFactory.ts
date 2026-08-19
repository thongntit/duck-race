import * as THREE from 'three';
import { DuckFactory, type DuckVisual } from './DuckFactory';
import type { MaterialLibrary } from '../MaterialLibrary';

export type GameMasterThrowKind = 'boost' | 'shell' | 'splash' | 'banana' | 'lightning' | 'fallApart';

/**
 * A small authored character that makes the item system legible in-world.
 * The master is deliberately procedural: it reuses the duck language, then
 * adds a podium, sign, flag, and a short parabolic item throw.
 */
export class GameMasterVisual {
  readonly root = new THREE.Group();

  private readonly duck: DuckVisual;
  private readonly duckHolder = new THREE.Group();
  private readonly podiumMaterials = [
    new THREE.MeshStandardMaterial({ color: 0x17363c, roughness: 0.66, metalness: 0.2 }),
    new THREE.MeshStandardMaterial({ color: 0xd8a653, roughness: 0.42, metalness: 0.3 }),
    new THREE.MeshStandardMaterial({ color: 0x80d4bd, roughness: 0.5, metalness: 0.18 }),
    new THREE.MeshStandardMaterial({ color: 0xe96851, roughness: 0.5, metalness: 0.12 }),
  ];
  private readonly podiumGeometries: THREE.BufferGeometry[] = [];
  private readonly throwProps = new Map<GameMasterThrowKind, THREE.Group>();
  private readonly throwGeometries: THREE.BufferGeometry[] = [];
  private readonly throwMaterials: THREE.Material[] = [];
  private readonly signTexture = createSignTexture();
  private readonly signMaterial = new THREE.MeshBasicMaterial({
    map: this.signTexture,
    transparent: true,
    depthWrite: false,
  });
  private throwProp: THREE.Group | null = null;
  private readonly throwStart = new THREE.Vector3();
  private readonly throwEnd = new THREE.Vector3();
  private throwAge = Number.POSITIVE_INFINITY;
  private readonly throwDuration = 0.78;
  private throwCount = 0;

  constructor(duckFactory: DuckFactory, materials: MaterialLibrary) {
    this.root.name = 'raceMasterRig';
    this.duck = duckFactory.create('RACE MASTER', 7, materials.duckPalettes[7]);
    this.duck.configureGameMaster();

    this.duckHolder.name = 'raceMasterDuckHolder';
    this.duckHolder.position.y = 0.58;
    // Ducks face down-track (-Z); the master stands on the left shoulder and
    // turns inward so the throw and megaphone read as directed at the racers.
    this.duckHolder.rotation.y = -Math.PI / 2;
    this.duckHolder.add(this.duck.root);
    this.root.add(this.createPodium(), this.duckHolder, this.createFlag());
    this.createMegaphone();
  }

  throwObject(kind: GameMasterThrowKind, color: THREE.ColorRepresentation, targetPosition: THREE.Vector3): void {
    this.removeThrownObject();
    this.root.updateWorldMatrix(true, false);

    this.throwProp = this.getThrowProp(kind, color);
    this.throwProp.name = `gameMasterThrown_${kind}`;
    this.root.add(this.throwProp);

    const handPosition = this.duckHolder.localToWorld(new THREE.Vector3(-0.68, 1.02, -0.52));
    this.throwStart.copy(this.root.worldToLocal(handPosition));
    this.throwEnd.copy(this.root.worldToLocal(targetPosition.clone()));
    this.throwEnd.y += 0.78;
    this.throwAge = 0;
    this.throwCount += 1;
    this.duck.setEvent('boost');
  }

  clearThrow(): void {
    this.removeThrownObject();
    this.duck.setEvent('none');
  }

  setShadowsEnabled(enabled: boolean): void {
    this.duck.setContactShadowVisible(enabled);
    this.root.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.castShadow = enabled;
        node.receiveShadow = enabled;
      }
    });
  }

  update(delta: number, elapsed: number): void {
    this.duck.update(delta, elapsed, 0);
    if (!this.throwProp) return;

    this.throwAge += delta;
    const progress = Math.min(1, this.throwAge / this.throwDuration);
    const eased = smoothstep(progress);
    this.throwProp.position.lerpVectors(this.throwStart, this.throwEnd, eased);
    this.throwProp.position.y += Math.sin(progress * Math.PI) * 2.05;
    this.throwProp.rotation.x += delta * 8.5;
    this.throwProp.rotation.y += delta * 6.2;
    this.throwProp.scale.setScalar(1 + Math.sin(progress * Math.PI) * 0.16);

    if (progress >= 1) this.clearThrow();
  }

  getDiagnostics(): {
    visible: boolean;
    facingTrack: boolean;
    throwActive: boolean;
    throwCount: number;
    thrownObject: string | null;
  } {
    return {
      visible: this.root.visible,
      facingTrack: Math.abs(this.duckHolder.rotation.y + Math.PI / 2) < 0.001,
      throwActive: this.throwProp !== null,
      throwCount: this.throwCount,
      thrownObject: this.throwProp?.name ?? null,
    };
  }

  dispose(): void {
    this.clearThrow();
    this.duck.dispose();
    this.signTexture.dispose();
    this.signMaterial.dispose();
    for (const material of this.podiumMaterials) material.dispose();
    for (const geometry of this.podiumGeometries) geometry.dispose();
    for (const geometry of this.throwGeometries) geometry.dispose();
    for (const material of this.throwMaterials) material.dispose();
  }

  private createPodium(): THREE.Group {
    const podium = new THREE.Group();
    podium.name = 'raceMasterPodium';

    const base = new THREE.Mesh(this.rememberPodiumGeometry(new THREE.BoxGeometry(3, 0.28, 2.08)), this.podiumMaterials[0]);
    base.name = 'raceMasterPodiumBase';
    base.position.y = 0.14;
    base.castShadow = true;
    base.receiveShadow = true;

    const top = new THREE.Mesh(this.rememberPodiumGeometry(new THREE.BoxGeometry(2.66, 0.22, 1.78)), this.podiumMaterials[1]);
    top.name = 'raceMasterPodiumTop';
    top.position.y = 0.39;
    top.castShadow = true;
    top.receiveShadow = true;

    const stripe = new THREE.Mesh(this.rememberPodiumGeometry(new THREE.BoxGeometry(2.2, 0.07, 0.08)), this.podiumMaterials[2]);
    stripe.name = 'raceMasterPodiumStripe';
    stripe.position.set(0, 0.52, 0.9);

    const sign = new THREE.Mesh(this.rememberPodiumGeometry(new THREE.PlaneGeometry(2.18, 0.52)), this.signMaterial);
    sign.name = 'raceMasterSign';
    sign.position.set(0, 1.08, 1.01);

    podium.add(base, top, stripe, sign);
    return podium;
  }

  private createFlag(): THREE.Group {
    const flag = new THREE.Group();
    flag.name = 'raceMasterFlag';

    const pole = new THREE.Mesh(
      this.rememberPodiumGeometry(new THREE.CylinderGeometry(0.035, 0.05, 2.15, 8)),
      this.podiumMaterials[0],
    );
    pole.position.set(-1.18, 1.43, 0.1);
    pole.castShadow = true;

    const cloth = new THREE.Mesh(
      this.rememberPodiumGeometry(new THREE.PlaneGeometry(0.78, 0.4)),
      this.podiumMaterials[3],
    );
    cloth.name = 'raceMasterFlagCloth';
    cloth.position.set(-0.82, 2.16, 0.1);
    cloth.rotation.y = Math.PI;

    flag.add(pole, cloth);
    return flag;
  }

  private createMegaphone(): void {
    const megaphone = new THREE.Mesh(
      this.rememberPodiumGeometry(new THREE.ConeGeometry(0.2, 0.48, 10)),
      this.podiumMaterials[2],
    );
    megaphone.name = 'raceMasterMegaphone';
    megaphone.position.set(-0.66, 1.06, -0.5);
    megaphone.rotation.x = -Math.PI / 2;
    megaphone.castShadow = true;
    this.duck.root.add(megaphone);
  }

  private getThrowProp(kind: GameMasterThrowKind, color: THREE.ColorRepresentation): THREE.Group {
    const cached = this.throwProps.get(kind);
    if (cached) return cached.clone(true);

    const prop = new THREE.Group();
    prop.name = `throwProp_${kind}`;
    const primaryColor = new THREE.Color(color);
    const primary = this.rememberThrowMaterial(new THREE.MeshStandardMaterial({
      color: primaryColor,
      emissive: primaryColor,
      emissiveIntensity: 0.42,
      roughness: 0.3,
      metalness: 0.2,
    }));
    const light = this.rememberThrowMaterial(new THREE.MeshStandardMaterial({
      color: 0xfff1bf,
      roughness: 0.45,
      metalness: 0.05,
    }));

    switch (kind) {
      case 'boost': {
        const cap = this.addThrowMesh(prop, new THREE.SphereGeometry(0.34, 12, 8), primary, 'mushroomCap');
        cap.position.y = 0.17;
        cap.scale.set(1.2, 0.62, 1.2);
        const stem = this.addThrowMesh(prop, new THREE.CylinderGeometry(0.13, 0.18, 0.36, 10), light, 'mushroomStem');
        stem.position.y = -0.18;
        const spotGeometry = this.rememberThrowGeometry(new THREE.SphereGeometry(0.075, 8, 6));
        for (const [index, position] of [
          new THREE.Vector3(-0.17, 0.3, -0.2),
          new THREE.Vector3(0.17, 0.3, -0.16),
          new THREE.Vector3(0, 0.34, 0.12),
        ].entries()) {
          const spot = this.addThrowMesh(prop, spotGeometry, light, `mushroomSpot_${index}`);
          spot.position.copy(position);
        }
        break;
      }
      case 'shell': {
        const shell = this.addThrowMesh(prop, new THREE.IcosahedronGeometry(0.34, 1), primary, 'shellBody');
        shell.scale.set(1, 0.82, 1);
        const rim = this.addThrowMesh(prop, new THREE.TorusGeometry(0.28, 0.035, 8, 18), light, 'shellRim');
        rim.rotation.x = Math.PI / 2;
        const spotGeometry = this.rememberThrowGeometry(new THREE.SphereGeometry(0.07, 8, 6));
        for (const [index, position] of [
          new THREE.Vector3(-0.15, 0.12, -0.26),
          new THREE.Vector3(0.16, 0.12, -0.24),
          new THREE.Vector3(0, 0.25, 0.06),
        ].entries()) {
          const spot = this.addThrowMesh(prop, spotGeometry, light, `shellSpot_${index}`);
          spot.position.copy(position);
        }
        break;
      }
      case 'splash': {
        const ink = this.addThrowMesh(prop, new THREE.SphereGeometry(0.3, 12, 8), primary, 'inkBomb');
        ink.scale.set(1.1, 0.72, 1);
        const dropletGeometry = this.rememberThrowGeometry(new THREE.SphereGeometry(0.075, 8, 6));
        for (const [index, position] of [
          new THREE.Vector3(-0.3, 0.02, 0.04),
          new THREE.Vector3(0.28, 0.1, -0.02),
          new THREE.Vector3(0.02, 0.31, 0.06),
        ].entries()) {
          const droplet = this.addThrowMesh(prop, dropletGeometry, light, `inkDroplet_${index}`);
          droplet.position.copy(position);
        }
        break;
      }
      case 'banana': {
        const peel = this.addThrowMesh(prop, createBananaGeometry(), primary, 'bananaPeel');
        peel.scale.setScalar(0.92);
        const stem = this.addThrowMesh(prop, new THREE.CylinderGeometry(0.055, 0.038, 0.18, 7), light, 'bananaStem');
        stem.position.set(0.48, 0.16, 0.03);
        stem.rotation.z = -0.32;
        break;
      }
      case 'lightning': {
        const boltMaterial = this.rememberThrowMaterial(new THREE.LineBasicMaterial({ color: primaryColor, linewidth: 3 }));
        const boltGeometry = this.rememberThrowGeometry(new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(-0.18, 0.48, 0),
          new THREE.Vector3(0.08, 0.18, 0),
          new THREE.Vector3(-0.08, 0.16, 0),
          new THREE.Vector3(0.2, -0.28, 0),
          new THREE.Vector3(0.02, -0.15, 0),
          new THREE.Vector3(-0.18, -0.5, 0),
        ]));
        const bolt = new THREE.Line(boltGeometry, boltMaterial);
        bolt.name = 'lightningBoltToken';
        prop.add(bolt);
        const core = this.addThrowMesh(prop, new THREE.OctahedronGeometry(0.13, 0), light, 'lightningCore');
        core.scale.set(0.75, 1.5, 0.75);
        break;
      }
      case 'fallApart': {
        const crate = this.addThrowMesh(prop, new THREE.BoxGeometry(0.48, 0.38, 0.46), primary, 'structuralCrate');
        crate.position.y = -0.02;
        const barGeometry = this.rememberThrowGeometry(new THREE.BoxGeometry(0.07, 0.44, 0.5));
        const barA = this.addThrowMesh(prop, barGeometry, light, 'crateBraceA');
        const barB = this.addThrowMesh(prop, barGeometry, light, 'crateBraceB');
        barA.rotation.y = Math.PI / 4;
        barB.rotation.y = -Math.PI / 4;
        break;
      }
    }

    this.throwProps.set(kind, prop);
    return prop.clone(true);
  }

  private addThrowMesh(
    group: THREE.Group,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    name: string,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  }

  private rememberThrowGeometry<T extends THREE.BufferGeometry>(geometry: T): T {
    this.throwGeometries.push(geometry);
    return geometry;
  }

  private rememberThrowMaterial<T extends THREE.Material>(material: T): T {
    this.throwMaterials.push(material);
    return material;
  }

  private rememberPodiumGeometry<T extends THREE.BufferGeometry>(geometry: T): T {
    this.podiumGeometries.push(geometry);
    return geometry;
  }

  private removeThrownObject(): void {
    if (this.throwProp) {
      this.root.remove(this.throwProp);
      this.throwProp = null;
    }
    this.throwAge = Number.POSITIVE_INFINITY;
  }
}

function smoothstep(value: number): number {
  return value * value * (3 - 2 * value);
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

function createSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 150;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create race master sign.');
  context.fillStyle = '#132b31';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = '#80d4bd';
  context.lineWidth = 8;
  context.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
  context.fillStyle = '#f5edcf';
  context.font = '900 54px Avenir Next, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('RACE MASTER', canvas.width / 2, canvas.height / 2 + 2);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
