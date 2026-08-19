import * as THREE from 'three';

export type DuckPalette = {
  body: THREE.ColorRepresentation;
  wing: THREE.ColorRepresentation;
  beak: THREE.ColorRepresentation;
  scarf: THREE.ColorRepresentation;
  signal: THREE.ColorRepresentation;
};

/**
 * Shared material roles keep the world cohesive and keep repeated geometry
 * cheap. Duck bodies get per-racer material instances so each name remains
 * visually identifiable without inventing a new rendering language per duck.
 */
export class MaterialLibrary {
  readonly track = new THREE.MeshStandardMaterial({
    color: 0x28353a,
    roughness: 0.86,
    metalness: 0.05,
  });
  readonly trackEdge = new THREE.MeshStandardMaterial({
    color: 0xd7ad58,
    roughness: 0.42,
    metalness: 0.4,
  });
  readonly lane = new THREE.MeshStandardMaterial({
    color: 0x34464a,
    roughness: 0.78,
    metalness: 0.08,
  });
  readonly laneStripe = new THREE.MeshStandardMaterial({
    color: 0xf2e6bd,
    roughness: 0.68,
    metalness: 0.05,
  });
  readonly curb = new THREE.MeshStandardMaterial({
    color: 0xe45d48,
    roughness: 0.54,
    metalness: 0.12,
  });
  readonly curbLight = new THREE.MeshStandardMaterial({
    color: 0xf3e8c7,
    roughness: 0.58,
    metalness: 0.06,
  });
  readonly water = new THREE.MeshPhysicalMaterial({
    color: 0x234f63,
    roughness: 0.2,
    metalness: 0.15,
    clearcoat: 0.75,
    clearcoatRoughness: 0.18,
    transparent: true,
    opacity: 0.9,
  });
  readonly riverWater = new THREE.MeshPhysicalMaterial({
    color: 0x056fb8,
    roughness: 0.22,
    metalness: 0.02,
    clearcoat: 0.62,
    clearcoatRoughness: 0.2,
    transparent: true,
    opacity: 0.74,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  readonly riverBed = new THREE.MeshStandardMaterial({
    color: 0x083a69,
    roughness: 0.86,
    metalness: 0.02,
  });
  readonly riverSand = new THREE.MeshStandardMaterial({
    color: 0xc8a96a,
    roughness: 0.9,
    metalness: 0.02,
  });
  readonly riverRock = new THREE.MeshStandardMaterial({
    color: 0x3f5356,
    roughness: 0.88,
    metalness: 0.04,
  });
  readonly riverLaneRope = new THREE.MeshStandardMaterial({
    color: 0x2b573b,
    roughness: 0.84,
    metalness: 0.01,
  });
  readonly riverRopePost = new THREE.MeshStandardMaterial({
    color: 0x405238,
    roughness: 0.9,
    metalness: 0.01,
  });
  readonly riverMoss = new THREE.MeshStandardMaterial({
    color: 0x56864c,
    roughness: 0.76,
    metalness: 0.01,
  });
  readonly waterFoam = new THREE.MeshStandardMaterial({
    color: 0x8edbd8,
    emissive: 0x194e53,
    emissiveIntensity: 0.28,
    roughness: 0.34,
    metalness: 0.04,
  });
  readonly airCloud = new THREE.MeshStandardMaterial({
    color: 0xeaf8f6,
    roughness: 0.98,
    metalness: 0,
  });
  readonly airGate = new THREE.MeshStandardMaterial({
    color: 0x8de8f0,
    emissive: 0x2aa3b2,
    emissiveIntensity: 0.85,
    roughness: 0.3,
    metalness: 0.18,
  });
  readonly airBeacon = new THREE.MeshStandardMaterial({
    color: 0xffe18b,
    emissive: 0xc56a2a,
    emissiveIntensity: 1.1,
    roughness: 0.26,
    metalness: 0.12,
  });
  readonly grass = new THREE.MeshStandardMaterial({
    color: 0x253f38,
    roughness: 0.98,
    metalness: 0,
  });
  readonly wood = new THREE.MeshStandardMaterial({
    color: 0x6a3e35,
    roughness: 0.84,
    metalness: 0.02,
  });
  readonly canvas = new THREE.MeshStandardMaterial({
    color: 0xf4d08a,
    roughness: 0.76,
    metalness: 0.02,
  });
  readonly trim = new THREE.MeshStandardMaterial({
    color: 0x1b252a,
    roughness: 0.4,
    metalness: 0.45,
  });
  readonly hazard = new THREE.MeshStandardMaterial({
    color: 0xea6a46,
    emissive: 0x51150f,
    emissiveIntensity: 0.36,
    roughness: 0.5,
    metalness: 0.12,
  });
  readonly reward = new THREE.MeshStandardMaterial({
    color: 0x8fe1ba,
    emissive: 0x2f8e6d,
    emissiveIntensity: 1.3,
    roughness: 0.24,
    metalness: 0.32,
  });
  readonly signal = new THREE.MeshBasicMaterial({ color: 0xffd271 });
  readonly black = new THREE.MeshStandardMaterial({
    color: 0x10191d,
    roughness: 0.58,
    metalness: 0.16,
  });
  readonly white = new THREE.MeshStandardMaterial({
    color: 0xfff8e9,
    roughness: 0.34,
    metalness: 0.02,
  });

  readonly duckPalettes: readonly DuckPalette[] = [
    { body: 0xf4c45f, wing: 0xe9a94e, beak: 0xe26947, scarf: 0x2e7f79, signal: 0x90e4cb },
    { body: 0xf6dca4, wing: 0xddba7d, beak: 0xdf704f, scarf: 0x4e6793, signal: 0x97b9ff },
    { body: 0xc7d9d5, wing: 0x95bcb8, beak: 0xd6694d, scarf: 0xa14555, signal: 0xffa0a0 },
    { body: 0xf29c74, wing: 0xd96d5a, beak: 0xf4c55c, scarf: 0x4a7083, signal: 0xa8d6e5 },
    { body: 0xd8e873, wing: 0x97b952, beak: 0xed8655, scarf: 0x6a4a88, signal: 0xd4a4ff },
    { body: 0xb8b1e8, wing: 0x8882c1, beak: 0xf1a75c, scarf: 0x3b785d, signal: 0xb2efbd },
    { body: 0xf19cb0, wing: 0xd66b94, beak: 0xe9b254, scarf: 0x426e9b, signal: 0x92c7ff },
    { body: 0xa9d9e6, wing: 0x71afc4, beak: 0xf2a35c, scarf: 0xb0544d, signal: 0xffa182 },
  ];

  createDuckMaterials(palette: DuckPalette): {
    body: THREE.MeshPhysicalMaterial;
    wing: THREE.MeshStandardMaterial;
    beak: THREE.MeshStandardMaterial;
    scarf: THREE.MeshStandardMaterial;
  } {
    return {
      body: new THREE.MeshPhysicalMaterial({
        color: palette.body,
        roughness: 0.42,
        metalness: 0.02,
        clearcoat: 0.46,
        clearcoatRoughness: 0.2,
        envMapIntensity: 0.72,
      }),
      wing: new THREE.MeshStandardMaterial({
        color: palette.wing,
        roughness: 0.64,
        metalness: 0.01,
      }),
      beak: new THREE.MeshStandardMaterial({
        color: palette.beak,
        roughness: 0.44,
        metalness: 0.03,
      }),
      scarf: new THREE.MeshStandardMaterial({
        color: palette.scarf,
        roughness: 0.76,
        metalness: 0.02,
      }),
    };
  }

  dispose(): void {
    const materials = [
      this.track,
      this.trackEdge,
      this.lane,
      this.laneStripe,
      this.curb,
      this.curbLight,
      this.water,
      this.riverWater,
      this.riverBed,
      this.riverSand,
      this.riverRock,
      this.riverLaneRope,
      this.riverRopePost,
      this.riverMoss,
      this.waterFoam,
      this.airCloud,
      this.airGate,
      this.airBeacon,
      this.grass,
      this.wood,
      this.canvas,
      this.trim,
      this.hazard,
      this.reward,
      this.signal,
      this.black,
      this.white,
    ];
    for (const material of materials) material.dispose();
  }
}
