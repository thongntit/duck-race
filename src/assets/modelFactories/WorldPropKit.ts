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
    group.name = 'deepRiverWorld';
    const trackLength = startZ - finishZ + 8;
    const centerZ = (startZ + finishZ) / 2;
    const waterWidth = 20.8;

    const riverbedGeometry = this.remember(new THREE.BoxGeometry(waterWidth, 0.32, trackLength + 6));
    const riverbed = new THREE.Mesh(riverbedGeometry, this.materials.riverBed);
    riverbed.name = 'deepRiverbed';
    riverbed.position.set(0, -1.92, centerZ);
    group.add(riverbed);

    const waterGeometry = this.remember(new THREE.PlaneGeometry(waterWidth, trackLength + 6));
    const water = new THREE.Mesh(waterGeometry, this.materials.riverWater);
    water.name = 'deepRiverWaterSurface';
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, -0.12, centerZ);
    water.renderOrder = 3;
    group.add(water);

    const postRows = this.isMobile ? 4 : 5;
    const ropeSpan = (trackLength - 3.2) / Math.max(1, postRows - 1);
    const ropeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.32, -ropeSpan / 2),
      new THREE.Vector3(0.035, 0.08, 0),
      new THREE.Vector3(0, 0.32, ropeSpan / 2),
    ]);
    const ropeGeometry = this.remember(new THREE.TubeGeometry(ropeCurve, 10, 0.058, 5, false));
    const ropes = new THREE.InstancedMesh(ropeGeometry, this.materials.riverLaneRope, (laneCount + 1) * (postRows - 1));
    ropes.name = 'instancedSaggingMossyRiverLaneRopes';
    const ropeMatrix = new THREE.Matrix4();

    const postGeometry = this.remember(new THREE.CylinderGeometry(0.095, 0.13, 0.92, 6));
    const posts = new THREE.InstancedMesh(postGeometry, this.materials.riverRopePost, (laneCount + 1) * postRows);
    posts.name = 'instancedMossyRiverLanePosts';
    const postMatrix = new THREE.Matrix4();

    const mossGeometry = this.remember(new THREE.ConeGeometry(0.052, 0.32, 4));
    const moss = new THREE.InstancedMesh(mossGeometry, this.materials.riverMoss, (laneCount + 1) * postRows * 2);
    moss.name = 'instancedMossOnRiverLanePosts';
    const mossMatrix = new THREE.Matrix4();
    let ropeIndex = 0;
    let postIndex = 0;
    let mossIndex = 0;
    for (let boundary = 0; boundary <= laneCount; boundary += 1) {
      const laneX = (boundary - laneCount / 2) * 1.34;
      for (let post = 0; post < postRows; post += 1) {
        const postZ = centerZ - trackLength / 2 + 1.6 + post * ropeSpan;
        postMatrix.makeTranslation(laneX, 0.34, postZ);
        posts.setMatrixAt(postIndex++, postMatrix);
        for (let frond = 0; frond < 2; frond += 1) {
          mossMatrix.makeRotationY((boundary * 1.3 + post * 0.9 + frond * 1.8) % (Math.PI * 2));
          mossMatrix.setPosition(
            laneX + (frond === 0 ? -0.075 : 0.085),
            0.66 + frond * 0.04,
            postZ + (frond === 0 ? -0.07 : 0.075),
          );
          mossMatrix.scale(new THREE.Vector3(0.8 + frond * 0.16, 0.9 + ((boundary + post + frond) % 3) * 0.14, 0.8));
          moss.setMatrixAt(mossIndex++, mossMatrix);
        }
        if (post < postRows - 1) {
          ropeMatrix.makeTranslation(laneX, 0, postZ + ropeSpan / 2);
          ropes.setMatrixAt(ropeIndex++, ropeMatrix);
        }
      }
    }
    ropes.instanceMatrix.needsUpdate = true;
    posts.instanceMatrix.needsUpdate = true;
    moss.instanceMatrix.needsUpdate = true;
    group.add(ropes, posts, moss);

    const sandGeometry = this.remember(new THREE.BoxGeometry(3.4, 0.34, trackLength + 9));
    const bankGeometry = this.remember(new THREE.BoxGeometry(5.0, 0.5, trackLength + 10));
    for (const side of [-1, 1]) {
      const sand = new THREE.Mesh(sandGeometry, this.materials.riverSand);
      sand.name = side < 0 ? 'leftRiverShore' : 'rightRiverShore';
      sand.position.set(side * 12.1, -0.3, centerZ);
      group.add(sand);

      const bank = new THREE.Mesh(bankGeometry, this.materials.grass);
      bank.name = side < 0 ? 'leftRiverBank' : 'rightRiverBank';
      bank.position.set(side * 16.25, -0.23, centerZ);
      group.add(bank);
    }

    const rockGeometry = this.remember(new THREE.DodecahedronGeometry(0.62, 0));
    const rocks = new THREE.InstancedMesh(rockGeometry, this.materials.riverRock, this.isMobile ? 12 : 20);
    rocks.name = 'instancedRiverbankRocks';
    const rockMatrix = new THREE.Matrix4();
    for (let index = 0; index < rocks.count; index += 1) {
      const side = index % 2 === 0 ? -1 : 1;
      const row = Math.floor(index / 2);
      rockMatrix.makeRotationY(index * 0.57);
      rockMatrix.setPosition(
        side * (11.15 + (row % 3) * 0.78),
        -0.02 + (row % 2) * 0.06,
        centerZ - trackLength / 2 + 2.5 + row * (trackLength - 5) / Math.max(1, rocks.count / 2 - 1),
      );
      rockMatrix.scale(new THREE.Vector3(0.75 + (row % 3) * 0.24, 0.56 + (row % 2) * 0.18, 0.68 + (row % 2) * 0.2));
      rocks.setMatrixAt(index, rockMatrix);
    }
    rocks.instanceMatrix.needsUpdate = true;
    group.add(rocks);

    const reedGeometry = this.remember(new THREE.ConeGeometry(0.09, 0.95, 5));
    const reeds = new THREE.InstancedMesh(reedGeometry, this.materials.grass, this.isMobile ? 16 : 28);
    reeds.name = 'instancedRiverbankReeds';
    const reedMatrix = new THREE.Matrix4();
    for (let index = 0; index < reeds.count; index += 1) {
      const side = index % 2 === 0 ? -1 : 1;
      const row = Math.floor(index / 2);
      reedMatrix.makeRotationY(index * 0.43);
      reedMatrix.setPosition(
        side * (10.82 + (row % 3) * 0.26),
        0.22,
        centerZ - trackLength / 2 + 1.5 + row * (trackLength - 3) / Math.max(1, reeds.count / 2 - 1),
      );
      reeds.setMatrixAt(index, reedMatrix);
    }
    reeds.instanceMatrix.needsUpdate = true;
    group.add(reeds);
    this.addRiverbankWildlife(group, centerZ, trackLength);

    this.addStartAndFinish(group, startZ, finishZ);
    group.add(this.createGate('RIVER', finishZ + 0.6, laneCount, true));
    this.addClouds(group);
    return group;
  }

  private addRiverbankWildlife(group: THREE.Group, centerZ: number, trackLength: number): void {
    const wildlife = new THREE.Group();
    wildlife.name = 'riverbankWildlife';
    const bodyGeometry = this.remember(new THREE.DodecahedronGeometry(0.42, 1));
    const headGeometry = this.remember(new THREE.SphereGeometry(0.24, 10, 7));
    const eyeGeometry = this.remember(new THREE.SphereGeometry(0.065, 8, 6));
    const legGeometry = this.remember(new THREE.CylinderGeometry(0.032, 0.042, 0.8, 6));
    const beakGeometry = this.remember(new THREE.ConeGeometry(0.09, 0.48, 4));
    const frogCount = this.isMobile ? 3 : 5;

    for (let index = 0; index < frogCount; index += 1) {
      const side = index % 2 === 0 ? -1 : 1;
      const frog = new THREE.Group();
      frog.name = `riverFrog_${index + 1}`;
      frog.position.set(side * (11.35 + (index % 3) * 0.24), 0.14, centerZ - trackLength / 2 + 5 + index * (trackLength - 9) / Math.max(1, frogCount - 1));
      frog.rotation.y = side * (0.7 + (index % 2) * 0.24);
      frog.scale.setScalar(0.88 + (index % 2) * 0.12);
      frog.userData.wildlife = { baseY: frog.position.y, phase: index * 1.7, kind: 'frog' };

      const body = new THREE.Mesh(bodyGeometry, this.materials.riverMoss);
      body.name = 'frogBody';
      body.scale.set(1.15, 0.58, 0.9);
      const head = new THREE.Mesh(headGeometry, this.materials.riverMoss);
      head.name = 'frogHead';
      head.position.set(0, 0.18, -0.3);
      for (const eyeX of [-0.13, 0.13]) {
        const eye = new THREE.Mesh(eyeGeometry, this.materials.white);
        eye.position.set(eyeX, 0.31, -0.39);
        const pupil = new THREE.Mesh(this.remember(new THREE.SphereGeometry(0.026, 6, 5)), this.materials.black);
        pupil.position.set(eyeX, 0.31, -0.448);
        frog.add(eye, pupil);
      }
      frog.add(body, head);
      wildlife.add(frog);
    }

    const capybaraCount = this.isMobile ? 2 : 3;
    for (let index = 0; index < capybaraCount; index += 1) {
      const side = index % 2 === 0 ? 1 : -1;
      const capybara = new THREE.Group();
      capybara.name = `riverCapybara_${index + 1}`;
      capybara.position.set(side * (14.25 + (index % 2) * 0.9), 0.22, centerZ - 10 + index * 8.7);
      capybara.rotation.y = side * (index % 2 === 0 ? -0.65 : 0.72);
      capybara.scale.setScalar(0.98 + (index % 2) * 0.12);
      capybara.userData.wildlife = { baseY: capybara.position.y, phase: 0.9 + index * 1.9, kind: 'capybara' };

      const body = new THREE.Mesh(bodyGeometry, this.materials.wood);
      body.name = 'capybaraBody';
      body.scale.set(1.48, 0.72, 1.12);
      const head = new THREE.Mesh(headGeometry, this.materials.wood);
      head.name = 'capybaraHead';
      head.position.set(0, 0.05, -0.42);
      head.scale.set(1.12, 0.88, 1.06);
      const snout = new THREE.Mesh(this.remember(new THREE.SphereGeometry(0.12, 8, 6)), this.materials.riverRock);
      snout.position.set(0, -0.015, -0.63);
      for (const earX of [-0.15, 0.15]) {
        const ear = new THREE.Mesh(this.remember(new THREE.SphereGeometry(0.075, 7, 5)), this.materials.wood);
        ear.position.set(earX, 0.25, -0.37);
        capybara.add(ear);
      }
      capybara.add(body, head, snout);
      wildlife.add(capybara);
    }

    const heronCount = this.isMobile ? 1 : 2;
    for (let index = 0; index < heronCount; index += 1) {
      const side = index === 0 ? -1 : 1;
      const heron = new THREE.Group();
      heron.name = `riverHeron_${index + 1}`;
      heron.position.set(side * 12.65, 0.2, centerZ + (index === 0 ? 8.8 : -10.8));
      heron.rotation.y = side * 0.38;
      heron.userData.wildlife = { baseY: heron.position.y, phase: 3.2 + index * 1.4, kind: 'heron' };

      const body = new THREE.Mesh(bodyGeometry, this.materials.white);
      body.name = 'heronBody';
      body.position.y = 1.05;
      body.scale.set(0.78, 1.25, 0.7);
      const neck = new THREE.Mesh(this.remember(new THREE.CylinderGeometry(0.1, 0.13, 1.05, 8)), this.materials.white);
      neck.position.set(0, 1.82, -0.04);
      neck.rotation.z = -0.16;
      const head = new THREE.Mesh(headGeometry, this.materials.white);
      head.position.set(-0.08, 2.32, -0.1);
      const beak = new THREE.Mesh(beakGeometry, this.materials.hazard);
      beak.position.set(-0.08, 2.3, -0.37);
      beak.rotation.x = -Math.PI / 2;
      for (const legX of [-0.12, 0.12]) {
        const leg = new THREE.Mesh(legGeometry, this.materials.riverRock);
        leg.position.set(legX, 0.4, 0.03);
        heron.add(leg);
      }
      heron.add(body, neck, head, beak);
      wildlife.add(heron);
    }
    group.add(wildlife);
  }

  private createAirTrack(laneCount: number, startZ: number, finishZ: number): THREE.Group {
    const group = new THREE.Group();
    group.name = 'skywayGrandPrixWorld';
    const trackLength = startZ - finishZ + 12;
    const centerZ = (startZ + finishZ) / 2;
    const config = getRaceModeConfig('air');

    const cloudLineCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.88, -trackLength / 2 + 0.8),
      new THREE.Vector3(0.16, 0.64, -trackLength / 4),
      new THREE.Vector3(-0.12, 0.73, -trackLength / 12),
      new THREE.Vector3(0.13, 0.61, trackLength / 7),
      new THREE.Vector3(-0.08, 0.74, trackLength / 3),
      new THREE.Vector3(0, 0.88, trackLength / 2 - 0.8),
    ]);
    const cloudLineGeometry = this.remember(new THREE.TubeGeometry(cloudLineCurve, this.isMobile ? 22 : 34, 0.068, 6, false));
    const cloudSeparators = new THREE.InstancedMesh(cloudLineGeometry, this.materials.airCloud, laneCount + 1);
    cloudSeparators.name = 'instancedContinuousCloudLaneSeparators';
    const cloudLineMatrix = new THREE.Matrix4();
    const cloudPuffGeometry = this.remember(new THREE.DodecahedronGeometry(0.38, 1));
    const cloudPuffRows = this.isMobile ? 10 : 14;
    const cloudPuffs = new THREE.InstancedMesh(cloudPuffGeometry, this.materials.airCloud, (laneCount + 1) * cloudPuffRows);
    cloudPuffs.name = 'instancedPuffyCloudLaneSeparators';
    const cloudPuffMatrix = new THREE.Matrix4();
    let cloudPuffIndex = 0;
    for (let boundary = 0; boundary <= laneCount; boundary += 1) {
      const laneX = (boundary - laneCount / 2) * 1.34;
      cloudLineMatrix.makeTranslation(laneX, 0, centerZ);
      cloudSeparators.setMatrixAt(boundary, cloudLineMatrix);
      for (let puff = 0; puff < cloudPuffRows; puff += 1) {
        const progress = puff / Math.max(1, cloudPuffRows - 1);
        const point = cloudLineCurve.getPointAt(progress);
        const scale = 0.84 + ((boundary + puff) % 3) * 0.06;
        cloudPuffMatrix.compose(
          new THREE.Vector3(laneX + point.x, point.y + 0.035 + ((puff % 2) - 0.5) * 0.025, centerZ + point.z),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (boundary * 0.7 + puff * 0.45) % (Math.PI * 2), 0)),
          new THREE.Vector3(0.55 * scale, 0.22 * scale, 0.65 * scale),
        );
        cloudPuffs.setMatrixAt(cloudPuffIndex++, cloudPuffMatrix);
      }
    }
    cloudSeparators.instanceMatrix.needsUpdate = true;
    cloudPuffs.instanceMatrix.needsUpdate = true;
    group.add(cloudSeparators, cloudPuffs);

    const gateHeight = config.duckHeight(Math.floor(laneCount / 2), laneCount) + 0.45;
    group.add(this.createAirGate(startZ, 'LAUNCH', gateHeight, false));
    group.add(this.createAirGate(finishZ, 'FINISH', gateHeight, true));
    this.addAirCloudBanks(group, centerZ);
    this.addAirBirdFlock(group, centerZ);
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
    const bankGroup = new THREE.Group();
    bankGroup.name = 'driftingAirCloudBanks';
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
    bankGroup.add(clouds);
    group.add(bankGroup);
  }

  private addAirBirdFlock(group: THREE.Group, centerZ: number): void {
    const flock = new THREE.Group();
    flock.name = 'airBirdFlock';
    const bodyGeometry = this.remember(new THREE.DodecahedronGeometry(0.12, 0));
    const leftWingGeometry = this.remember(new THREE.BufferGeometry());
    leftWingGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
      0, 0, 0, -0.12, 0, -0.24, -0.42, 0, 0.1,
    ]), 3));
    leftWingGeometry.computeVertexNormals();
    const rightWingGeometry = this.remember(new THREE.BufferGeometry());
    rightWingGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
      0, 0, 0, 0.42, 0, 0.1, 0.12, 0, -0.24,
    ]), 3));
    rightWingGeometry.computeVertexNormals();
    const birdCount = this.isMobile ? 6 : 10;
    for (let index = 0; index < birdCount; index += 1) {
      const row = Math.floor(index / 3);
      const column = index % 3;
      const scale = 0.72 + (index % 3) * 0.16;
      const bird = new THREE.Group();
      bird.name = `airBird_${index + 1}`;
      bird.position.set((column - 1) * 0.78 + row * 0.16, 5.1 + (index % 4) * 0.26, centerZ - 5.5 + row * 0.58);
      bird.scale.setScalar(scale);
      bird.rotation.y = 0.18;
      bird.userData.flight = { baseX: bird.position.x, baseY: bird.position.y, phase: index * 0.87 };

      const body = new THREE.Mesh(bodyGeometry, this.materials.black);
      body.name = 'birdBody';
      body.position.set(0, 0.035, -0.05);
      body.scale.set(1.1, 0.6, 1.45);
      const leftWing = new THREE.Mesh(leftWingGeometry, this.materials.black);
      leftWing.name = 'leftBirdWing';
      const rightWing = new THREE.Mesh(rightWingGeometry, this.materials.black);
      rightWing.name = 'rightBirdWing';
      bird.add(body, leftWing, rightWing);
      flock.add(bird);
    }
    group.add(flock);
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
