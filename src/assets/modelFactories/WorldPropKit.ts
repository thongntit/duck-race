import * as THREE from 'three';
import type { MaterialLibrary } from '../MaterialLibrary';
import { getRaceModeConfig, type RaceMode } from '../../game/RaceMode';

export class WorldPropKit {
  private readonly sharedGeometries: THREE.BufferGeometry[] = [];
  private readonly sharedTextures: THREE.Texture[] = [];
  private readonly isMobile = typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches;

  constructor(private readonly materials: MaterialLibrary) {}

  createTrack(laneCount: number, startZ: number, finishZ: number, mode: RaceMode = 'road'): THREE.Group {
    if (mode === 'water') return this.createWaterTrack(laneCount, startZ, finishZ);
    if (mode === 'air') return this.createAirTrack(laneCount, startZ, finishZ);
    return this.createRoadTrack(laneCount, startZ, finishZ);
  }

  private createRoadTrack(laneCount: number, startZ: number, finishZ: number): THREE.Group {
    const group = new THREE.Group();
    group.name = 'duckDerbyWorld';
    const trackLength = startZ - finishZ + 5;
    const centerZ = (startZ + finishZ) / 2;

    const baseGeometry = this.remember(new THREE.BoxGeometry(15.8, 0.42, trackLength));
    const base = new THREE.Mesh(baseGeometry, this.materials.track);
    base.name = 'trackBase';
    base.position.set(0, -0.25, centerZ);
    base.receiveShadow = true;
    group.add(base);

    const laneGeometry = this.remember(new THREE.BoxGeometry(1.24, 0.075, trackLength - 1));
    for (let lane = 0; lane < laneCount; lane += 1) {
      const x = laneToX(lane, laneCount);
      const laneMesh = new THREE.Mesh(laneGeometry, lane % 2 === 0 ? this.materials.lane : this.materials.track);
      laneMesh.name = `lane_${lane + 1}`;
      laneMesh.position.set(x, 0.005, centerZ);
      laneMesh.receiveShadow = true;
      group.add(laneMesh);
    }

    const stripeGeometry = this.remember(new THREE.BoxGeometry(0.035, 0.025, trackLength - 1));
    for (let lane = 0; lane <= laneCount; lane += 1) {
      const x = (lane - laneCount / 2) * 1.34;
      const stripe = new THREE.Mesh(stripeGeometry, this.materials.laneStripe);
      stripe.position.set(x, 0.055, centerZ);
      stripe.name = `laneStripe_${lane}`;
      group.add(stripe);
    }

    this.addCurbs(group, trackLength, centerZ);
    this.addStartAndFinish(group, startZ, finishZ);
    this.addFinishArch(group, finishZ);
    this.addSideWorld(group, centerZ, trackLength);
    this.addGrandstands(group, finishZ + 10);
    this.addBanners(group, startZ, finishZ);
    this.addClouds(group);
    return group;
  }

  private createWaterTrack(laneCount: number, startZ: number, finishZ: number): THREE.Group {
    const group = new THREE.Group();
    group.name = 'tidalRunWorld';
    const trackLength = startZ - finishZ + 8;
    const centerZ = (startZ + finishZ) / 2;

    const waterGeometry = this.remember(new THREE.BoxGeometry(16.8, 0.34, trackLength));
    const water = new THREE.Mesh(waterGeometry, this.materials.water);
    water.name = 'tidalWaterSurface';
    water.position.set(0, -0.28, centerZ);
    water.receiveShadow = true;
    group.add(water);

    const laneGeometry = this.remember(new THREE.BoxGeometry(1.16, 0.045, trackLength - 1));
    for (let lane = 0; lane < laneCount; lane += 1) {
      const laneMesh = new THREE.Mesh(laneGeometry, lane % 2 === 0 ? this.materials.water : this.materials.waterFoam);
      laneMesh.name = `waterLane_${lane + 1}`;
      laneMesh.position.set(laneToX(lane, laneCount), -0.045, centerZ);
      laneMesh.receiveShadow = true;
      group.add(laneMesh);
    }

    const waveGeometry = this.remember(new THREE.TorusGeometry(0.22, 0.018, 6, 16));
    const waveRows = this.isMobile ? 7 : 11;
    const waves = new THREE.InstancedMesh(waveGeometry, this.materials.waterFoam, laneCount * waveRows);
    waves.name = 'instancedWakeMarkers';
    const waveMatrix = new THREE.Matrix4();
    let waveIndex = 0;
    for (let lane = 0; lane < laneCount; lane += 1) {
      for (let row = 0; row < waveRows; row += 1) {
        waveMatrix.makeRotationX(Math.PI / 2);
        waveMatrix.setPosition(
          laneToX(lane, laneCount) + ((row % 2) - 0.5) * 0.42,
          0.015,
          centerZ - trackLength / 2 + 1.3 + row * (trackLength - 2.6) / Math.max(1, waveRows - 1),
        );
        waves.setMatrixAt(waveIndex++, waveMatrix);
      }
    }
    waves.instanceMatrix.needsUpdate = true;
    group.add(waves);

    const buoyRows = this.isMobile ? 8 : 12;
    const buoyGeometry = this.remember(new THREE.SphereGeometry(0.16, 10, 8));
    const boundaryCount = (laneCount + 1) * buoyRows;
    const hazardBuoys = new THREE.InstancedMesh(buoyGeometry, this.materials.hazard, Math.ceil(boundaryCount / 2));
    const rewardBuoys = new THREE.InstancedMesh(buoyGeometry, this.materials.reward, Math.floor(boundaryCount / 2));
    hazardBuoys.name = 'instancedHazardBuoys';
    rewardBuoys.name = 'instancedRewardBuoys';
    const buoyMatrix = new THREE.Matrix4();
    let hazardIndex = 0;
    let rewardIndex = 0;
    for (let boundary = 0; boundary <= laneCount; boundary += 1) {
      for (let row = 0; row < buoyRows; row += 1) {
        buoyMatrix.makeTranslation(
          (boundary - laneCount / 2) * 1.34,
          0.12 + (row % 3) * 0.025,
          centerZ - trackLength / 2 + 1.1 + row * (trackLength - 2.2) / Math.max(1, buoyRows - 1),
        );
        if ((boundary + row) % 2 === 0) hazardBuoys.setMatrixAt(hazardIndex++, buoyMatrix);
        else rewardBuoys.setMatrixAt(rewardIndex++, buoyMatrix);
      }
    }
    hazardBuoys.instanceMatrix.needsUpdate = true;
    rewardBuoys.instanceMatrix.needsUpdate = true;
    hazardBuoys.castShadow = rewardBuoys.castShadow = true;
    group.add(hazardBuoys, rewardBuoys);

    const dockGeometry = this.remember(new THREE.BoxGeometry(2.8, 0.54, trackLength + 5));
    for (const side of [-1, 1]) {
      const dock = new THREE.Mesh(dockGeometry, this.materials.wood);
      dock.name = side < 0 ? 'leftDock' : 'rightDock';
      dock.position.set(side * 10.25, -0.16, centerZ);
      dock.receiveShadow = true;
      group.add(dock);
    }

    const pilingGeometry = this.remember(new THREE.CylinderGeometry(0.13, 0.16, 1.1, 8));
    const pilings = new THREE.InstancedMesh(pilingGeometry, this.materials.trim, this.isMobile ? 12 : 18);
    pilings.name = 'instancedDockPilings';
    const pilingMatrix = new THREE.Matrix4();
    for (let index = 0; index < pilings.count; index += 1) {
      const side = index % 2 === 0 ? -1 : 1;
      const row = Math.floor(index / 2);
      pilingMatrix.makeTranslation(side * 8.95, 0.24, centerZ - trackLength / 2 + 2 + row * (trackLength - 4) / Math.max(1, pilings.count / 2 - 1));
      pilings.setMatrixAt(index, pilingMatrix);
    }
    pilings.instanceMatrix.needsUpdate = true;
    pilings.castShadow = true;
    group.add(pilings);

    const islandGeometry = this.remember(new THREE.DodecahedronGeometry(0.9, 1));
    const islands = new THREE.InstancedMesh(islandGeometry, this.materials.grass, this.isMobile ? 6 : 10);
    islands.name = 'instancedTidalIslands';
    const islandMatrix = new THREE.Matrix4();
    for (let index = 0; index < islands.count; index += 1) {
      const side = index % 2 === 0 ? -1 : 1;
      const row = Math.floor(index / 2);
      islandMatrix.makeTranslation(side * (12.1 + (row % 2) * 0.8), -0.02, centerZ - 13 + row * 6.3);
      islandMatrix.multiply(new THREE.Matrix4().makeScale(1.25, 0.35, 0.72));
      islands.setMatrixAt(index, islandMatrix);
    }
    islands.instanceMatrix.needsUpdate = true;
    islands.receiveShadow = true;
    group.add(islands);

    this.addStartAndFinish(group, startZ, finishZ);
    group.add(this.createGate('WAKE', finishZ + 0.6, laneCount, true));
    this.addClouds(group);
    return group;
  }

  private createAirTrack(laneCount: number, startZ: number, finishZ: number): THREE.Group {
    const group = new THREE.Group();
    group.name = 'skywayGrandPrixWorld';
    const trackLength = startZ - finishZ + 12;
    const centerZ = (startZ + finishZ) / 2;
    const config = getRaceModeConfig('air');

    const cloudDeckGeometry = this.remember(new THREE.BoxGeometry(18.8, 0.48, trackLength));
    const cloudDeck = new THREE.Mesh(cloudDeckGeometry, this.materials.airCloud);
    cloudDeck.name = 'cloudDeck';
    cloudDeck.position.set(0, -2.1, centerZ);
    cloudDeck.receiveShadow = true;
    group.add(cloudDeck);

    const laneGeometry = this.remember(new THREE.BoxGeometry(1.06, 0.07, trackLength - 1));
    for (let lane = 0; lane < laneCount; lane += 1) {
      const laneMesh = new THREE.Mesh(laneGeometry, this.materials.airLane);
      laneMesh.name = `airLane_${lane + 1}`;
      laneMesh.position.set(laneToX(lane, laneCount), config.duckHeight(lane, laneCount), centerZ);
      laneMesh.receiveShadow = true;
      group.add(laneMesh);
    }

    const markerGeometry = this.remember(new THREE.BoxGeometry(0.84, 0.045, 0.32));
    const markerRows = this.isMobile ? 8 : 13;
    const markers = new THREE.InstancedMesh(markerGeometry, this.materials.airBeacon, laneCount * markerRows);
    markers.name = 'instancedSkywayMarkers';
    const markerMatrix = new THREE.Matrix4();
    let markerIndex = 0;
    for (let lane = 0; lane < laneCount; lane += 1) {
      for (let row = 0; row < markerRows; row += 1) {
        markerMatrix.makeTranslation(
          laneToX(lane, laneCount),
          config.duckHeight(lane, laneCount) + 0.08,
          centerZ - trackLength / 2 + 1.2 + row * (trackLength - 2.4) / Math.max(1, markerRows - 1),
        );
        markers.setMatrixAt(markerIndex++, markerMatrix);
      }
    }
    markers.instanceMatrix.needsUpdate = true;
    group.add(markers);

    const gateHeight = config.duckHeight(Math.floor(laneCount / 2), laneCount) + 0.45;
    group.add(this.createAirGate(startZ, 'LAUNCH', gateHeight, false));
    group.add(this.createAirGate(finishZ, 'FINISH', gateHeight, true));
    this.addAirCloudBanks(group, centerZ);
    this.addAirBeacons(group, centerZ, trackLength);
    return group;
  }

  private createAirGate(z: number, label: string, y: number, finish: boolean): THREE.Group {
    const gate = new THREE.Group();
    gate.name = `${label.toLowerCase()}SkyGate`;
    const ring = new THREE.Mesh(
      this.remember(new THREE.TorusGeometry(5.75, 0.11, 10, 48)),
      finish ? this.materials.hazard : this.materials.airGate,
    );
    ring.name = 'skyGateRing';
    ring.position.set(0, y, z);
    ring.scale.y = 0.58;
    ring.castShadow = true;
    gate.add(ring);

    const beacon = new THREE.Mesh(this.remember(new THREE.SphereGeometry(0.24, 12, 8)), this.materials.airBeacon);
    beacon.name = 'skyGateBeacon';
    beacon.position.set(0, y, z + 0.08);
    gate.add(beacon);

    const bannerTexture = this.makeBannerTexture(label, finish);
    const bannerMaterial = new THREE.MeshBasicMaterial({ map: bannerTexture, transparent: true, side: THREE.DoubleSide });
    const banner = new THREE.Mesh(this.remember(new THREE.PlaneGeometry(3.6, 0.58)), bannerMaterial);
    banner.name = 'skyGateLabel';
    banner.position.set(0, y + 3.25, z + 0.12);
    gate.add(banner);
    return gate;
  }

  private addAirCloudBanks(group: THREE.Group, centerZ: number): void {
    const cloudGeometry = this.remember(new THREE.DodecahedronGeometry(1.25, 1));
    const cloudCount = this.isMobile ? 10 : 18;
    const clouds = new THREE.InstancedMesh(cloudGeometry, this.materials.airCloud, cloudCount);
    clouds.name = 'instancedCloudBanks';
    const cloudMatrix = new THREE.Matrix4();
    for (let index = 0; index < cloudCount; index += 1) {
      const side = index % 2 === 0 ? -1 : 1;
      const row = Math.floor(index / 2);
      const scale = 0.8 + (index % 3) * 0.24;
      cloudMatrix.compose(
        new THREE.Vector3(side * (9.8 + (index % 3) * 1.8), -0.9 + (index % 4) * 0.42, centerZ - 16 + row * 4.2),
        new THREE.Quaternion(),
        new THREE.Vector3(scale * 1.5, scale * 0.62, scale),
      );
      clouds.setMatrixAt(index, cloudMatrix);
    }
    clouds.instanceMatrix.needsUpdate = true;
    clouds.receiveShadow = true;
    group.add(clouds);
  }

  private addAirBeacons(group: THREE.Group, centerZ: number, trackLength: number): void {
    const beaconGeometry = this.remember(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 8));
    const beaconCount = this.isMobile ? 8 : 14;
    const beacons = new THREE.InstancedMesh(beaconGeometry, this.materials.airBeacon, beaconCount);
    beacons.name = 'instancedSkyBeacons';
    const beaconMatrix = new THREE.Matrix4();
    for (let index = 0; index < beaconCount; index += 1) {
      const side = index % 2 === 0 ? -1 : 1;
      const row = Math.floor(index / 2);
      beaconMatrix.makeTranslation(side * 8.2, 1.1 + (index % 3) * 0.48, centerZ - trackLength / 2 + 2.2 + row * (trackLength - 4.4) / Math.max(1, beaconCount / 2 - 1));
      beacons.setMatrixAt(index, beaconMatrix);
    }
    beacons.instanceMatrix.needsUpdate = true;
    beacons.castShadow = true;
    group.add(beacons);
  }

  dispose(): void {
    for (const geometry of this.sharedGeometries) geometry.dispose();
    for (const texture of this.sharedTextures) texture.dispose();
    this.sharedGeometries.length = 0;
    this.sharedTextures.length = 0;
  }

  private addCurbs(group: THREE.Group, trackLength: number, centerZ: number): void {
    const geometry = this.remember(new THREE.BoxGeometry(0.46, 0.17, 0.78));
    const total = this.isMobile ? 24 : 32;
    const instanced = new THREE.InstancedMesh(geometry, this.materials.curb, total * 2);
    instanced.name = 'instancedCurbBlocks';
    const matrix = new THREE.Matrix4();
    for (let index = 0; index < total; index += 1) {
      const z = centerZ - trackLength / 2 + 0.65 + index * (trackLength - 1.3) / (total - 1);
      for (const side of [-1, 1]) {
        const i = index * 2 + (side > 0 ? 1 : 0);
        matrix.makeRotationY(0);
        matrix.setPosition(side * 8.05, 0.05, z);
        instanced.setMatrixAt(i, matrix);
      }
    }
    instanced.instanceMatrix.needsUpdate = true;
    instanced.castShadow = true;
    instanced.receiveShadow = true;
    group.add(instanced);
  }

  private addStartAndFinish(group: THREE.Group, startZ: number, finishZ: number): void {
    const tileGeometry = this.remember(new THREE.BoxGeometry(0.58, 0.04, 0.5));
    const lightTiles = new THREE.InstancedMesh(tileGeometry, this.materials.curbLight, 14);
    const darkTiles = new THREE.InstancedMesh(tileGeometry, this.materials.trim, 14);
    lightTiles.name = 'instancedLightCheckers';
    darkTiles.name = 'instancedDarkCheckers';
    const matrix = new THREE.Matrix4();
    let lightIndex = 0;
    let darkIndex = 0;
    for (const z of [startZ, finishZ]) {
      for (let lane = 0; lane < 14; lane += 1) {
        matrix.makeTranslation((lane - 6.5) * 0.58, 0.08, z);
        if ((lane + Math.round(z)) % 2 === 0) lightTiles.setMatrixAt(lightIndex++, matrix);
        else darkTiles.setMatrixAt(darkIndex++, matrix);
      }
    }
    lightTiles.instanceMatrix.needsUpdate = true;
    darkTiles.instanceMatrix.needsUpdate = true;
    group.add(lightTiles, darkTiles);

    const finishLine = new THREE.Mesh(this.remember(new THREE.BoxGeometry(11.2, 0.035, 0.26)), this.materials.trackEdge);
    finishLine.name = 'finishLineRibbon';
    finishLine.position.set(0, 0.11, finishZ);
    group.add(finishLine);

  }

  private addFinishArch(group: THREE.Group, finishZ: number): void {
    const arch = this.createGate('FINISH', finishZ + 0.6, 8, true);
    group.add(arch);
  }

  private createGate(label: string, z: number, laneCount: number, finish: boolean): THREE.Group {
    const gate = new THREE.Group();
    gate.name = `${label.toLowerCase()}Gate`;
    const postGeometry = this.remember(new THREE.CylinderGeometry(0.3, 0.42, 4.7, 12));
    const crossGeometry = this.remember(new THREE.BoxGeometry(11.4, 0.42, 0.42));
    const left = new THREE.Mesh(postGeometry, finish ? this.materials.hazard : this.materials.trackEdge);
    const right = left.clone();
    left.position.set(-5.55, 2.3, z);
    right.position.set(5.55, 2.3, z);
    left.castShadow = right.castShadow = true;
    const cross = new THREE.Mesh(crossGeometry, this.materials.trim);
    cross.position.set(0, 4.48, z);
    cross.castShadow = true;
    gate.add(left, right, cross);

    const bannerTexture = this.makeBannerTexture(label, finish);
    const bannerMaterial = new THREE.MeshBasicMaterial({ map: bannerTexture, transparent: true, side: THREE.DoubleSide });
    const bannerWidth = finish ? (this.isMobile ? 4.4 : 5.4) : 5.8;
    const bannerHeight = finish ? (this.isMobile ? 0.72 : 0.96) : 1.28;
    const bannerY = finish ? (this.isMobile ? 4.35 : 4.05) : 3.85;
    const banner = new THREE.Mesh(this.remember(new THREE.PlaneGeometry(bannerWidth, bannerHeight)), bannerMaterial);
    banner.position.set(0, bannerY, z + (finish ? 0.24 : -0.24));
    gate.add(banner);

    if (finish) {
      const reverseBannerTexture = this.makeBannerTexture(label, finish, true);
      const reverseBannerMaterial = bannerMaterial.clone();
      reverseBannerMaterial.map = reverseBannerTexture;
      const reverseBanner = new THREE.Mesh(banner.geometry, reverseBannerMaterial);
      reverseBanner.position.set(0, bannerY, z - 0.24);
      gate.add(reverseBanner);
    }

    if (finish && !this.isMobile) {
      for (let index = 0; index < 5; index += 1) {
        const flag = new THREE.Mesh(
          this.remember(new THREE.ConeGeometry(0.14, 0.4, 4)),
          index % 2 === 0 ? this.materials.curbLight : this.materials.hazard,
        );
        flag.position.set((index - 2) * 0.54, 4.67, z);
        flag.rotation.z = Math.PI;
        gate.add(flag);
      }
    }
    gate.userData.laneCount = laneCount;
    return gate;
  }

  private addSideWorld(group: THREE.Group, centerZ: number, trackLength: number): void {
    const grassGeometry = this.remember(new THREE.BoxGeometry(5.6, 0.25, trackLength + 8));
    for (const side of [-1, 1]) {
      const grass = new THREE.Mesh(grassGeometry, this.materials.grass);
      grass.position.set(side * 10.8, -0.4, centerZ);
      grass.receiveShadow = true;
      group.add(grass);
    }

    const waterGeometry = this.remember(new THREE.BoxGeometry(1.4, 0.1, trackLength + 7));
    for (const side of [-1, 1]) {
      const water = new THREE.Mesh(waterGeometry, this.materials.water);
      water.position.set(side * 14.5, -0.18, centerZ - 1);
      group.add(water);
      if (!this.isMobile) {
        for (let index = 0; index < 6; index += 1) {
          const lily = new THREE.Mesh(this.remember(new THREE.CircleGeometry(0.3 + (index % 2) * 0.12, 12)), this.materials.reward);
          lily.rotation.x = -Math.PI / 2;
          lily.position.set(side * (14.05 + (index % 2) * 0.46), -0.08, centerZ - 12 + index * 4.4);
          lily.scale.x = 1.25;
          group.add(lily);
        }
      }
    }

    const postGeometry = this.remember(new THREE.CylinderGeometry(0.08, 0.08, 1.5, 8));
    const lampGeometry = this.remember(new THREE.SphereGeometry(0.2, 12, 8));
    const lampCount = this.isMobile ? 5 : 9;
    const posts = new THREE.InstancedMesh(postGeometry, this.materials.trim, lampCount * 2);
    const lamps = new THREE.InstancedMesh(lampGeometry, this.materials.signal, lampCount * 2);
    posts.name = 'instancedLampPosts';
    lamps.name = 'instancedTrackLamps';
    const matrix = new THREE.Matrix4();
    for (const side of [-1, 1]) {
      for (let index = 0; index < lampCount; index += 1) {
        const z = centerZ - trackLength / 2 + 1 + index * (trackLength - 2) / Math.max(1, lampCount - 1);
        const instanceIndex = (side > 0 ? lampCount : 0) + index;
        matrix.makeTranslation(side * 9.0, 0.7, z);
        posts.setMatrixAt(instanceIndex, matrix);
        matrix.makeTranslation(side * 9.0, 1.53, z);
        lamps.setMatrixAt(instanceIndex, matrix);
      }
    }
    posts.instanceMatrix.needsUpdate = true;
    lamps.instanceMatrix.needsUpdate = true;
    group.add(posts, lamps);
  }

  private addGrandstands(group: THREE.Group, z: number): void {
    if (this.isMobile) return;
    for (const side of [-1, 1]) {
      const stand = new THREE.Group();
      stand.name = side < 0 ? 'leftGrandstand' : 'rightGrandstand';
      const baseGeometry = this.remember(new THREE.BoxGeometry(3.8, 0.45, 4.8));
      const base = new THREE.Mesh(baseGeometry, this.materials.wood);
      base.position.set(side * 10.2, 0, z);
      base.rotation.z = side * -0.08;
      base.castShadow = true;
      stand.add(base);
      for (let row = 0; row < 3; row += 1) {
        const bench = new THREE.Mesh(this.remember(new THREE.BoxGeometry(3.4, 0.16, 1.15)), row % 2 === 0 ? this.materials.canvas : this.materials.curbLight);
        bench.position.set(side * (9.7 + row * 0.22), 0.52 + row * 0.34, z - 1.45 + row * 1.15);
        bench.rotation.z = side * -0.08;
        stand.add(bench);
        for (let seat = 0; seat < 5; seat += 1) {
          const spectator = new THREE.Mesh(this.remember(new THREE.SphereGeometry(0.16, 8, 6)), this.materials.reward);
          spectator.position.set(side * (8.58 + row * 0.22 + seat * 0.55), 0.9 + row * 0.34, z - 1.3 + row * 1.15);
          stand.add(spectator);
        }
      }
      group.add(stand);
    }
  }

  private addBanners(group: THREE.Group, startZ: number, finishZ: number): void {
    if (this.isMobile) return;
    const signGeometry = this.remember(new THREE.PlaneGeometry(4.5, 0.88));
    const signTexture = this.makeBannerTexture('QUACK ATTACK', false);
    const signMaterial = new THREE.MeshBasicMaterial({ map: signTexture, transparent: true, side: THREE.DoubleSide });
    const sign = new THREE.Mesh(signGeometry, signMaterial);
    sign.position.set(-8.9, 2.45, (startZ + finishZ) / 2 - 2.5);
    sign.rotation.y = Math.PI / 2;
    group.add(sign);

    const buoyGeometry = this.remember(new THREE.SphereGeometry(0.34, 12, 8));
    for (let index = 0; index < 10; index += 1) {
      if (this.isMobile && index % 2 === 1) continue;
      const buoy = new THREE.Mesh(buoyGeometry, index % 2 === 0 ? this.materials.hazard : this.materials.reward);
      buoy.position.set(index % 2 === 0 ? -8.7 : 8.7, 1.14 + (index % 3) * 0.2, startZ - index * 4.1);
      group.add(buoy);
    }
  }

  private addClouds(group: THREE.Group): void {
    if (this.isMobile) return;
    const cloudMaterial = new THREE.MeshStandardMaterial({ color: 0xc7d7d0, roughness: 0.96, transparent: true, opacity: 0.84 });
    const cloudGeometry = this.remember(new THREE.DodecahedronGeometry(1.1, 1));
    const clouds = [
      [-13, 8.8, -13, 1.4],
      [12, 10.4, -4, 1.9],
      [15, 7.4, 9, 1.1],
      [-16, 9.6, 10, 1.6],
    ];
    for (const [x, y, z, scale] of clouds) {
      const cloud = new THREE.Group();
      for (let index = 0; index < 3; index += 1) {
        const puff = new THREE.Mesh(cloudGeometry, cloudMaterial);
        puff.position.set((index - 1) * 0.85, (index % 2) * 0.28, (index - 1) * 0.22);
        puff.scale.setScalar(scale * (0.72 + index * 0.12));
        cloud.add(puff);
      }
      cloud.position.set(x, y, z);
      group.add(cloud);
    }
  }

  private makeBannerTexture(label: string, finish: boolean, mirror = false): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 720;
    canvas.height = 160;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not create banner texture canvas.');
    context.save();
    if (mirror) {
      context.translate(canvas.width, 0);
      context.scale(-1, 1);
    }
    const gradient = context.createLinearGradient(0, 0, canvas.width, canvas.height);
    gradient.addColorStop(0, finish ? '#d74c42' : '#244a5c');
    gradient.addColorStop(1, finish ? '#f2be57' : '#3f8d88');
    context.fillStyle = gradient;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.strokeStyle = '#f6edce';
    context.lineWidth = 8;
    context.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
    context.fillStyle = '#f6edce';
    context.font = '900 76px Avenir Next, Arial, sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(label, canvas.width / 2, canvas.height / 2 + 4);
    context.restore();
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    this.sharedTextures.push(texture);
    return texture;
  }

  private remember<T extends THREE.BufferGeometry>(geometry: T): T {
    this.sharedGeometries.push(geometry);
    return geometry;
  }
}

export function laneToX(index: number, laneCount: number): number {
  return (index - (laneCount - 1) / 2) * 1.34;
}
