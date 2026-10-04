import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const TRIPO_DUCK_MODEL_URL = '/models/racer-duck/racer-duck.glb';

/**
 * Loads the generated hero duck once and keeps the source scene alive while
 * race ducks share cloned geometry and materials. The game can still boot
 * with the procedural duck if this optional asset is unavailable.
 */
export class TripoDuckAsset {
  readonly ready: Promise<THREE.Group | null>;

  private readonly loader = new GLTFLoader();
  private template: THREE.Group | null = null;

  constructor(private readonly url = TRIPO_DUCK_MODEL_URL) {
    this.ready = this.load();
  }

  private async load(): Promise<THREE.Group | null> {
    try {
      const gltf = await this.loader.loadAsync(this.url);
      const template = gltf.scene;
      template.name = 'tripoDuckTemplate';
      template.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.castShadow = true;
        object.receiveShadow = true;
      });
      this.template = template;
      return template;
    } catch (error) {
      console.warn(`[TripoDuckAsset] Could not load ${this.url}; using procedural duck fallback.`, error);
      return null;
    }
  }

  dispose(): void {
    if (!this.template) return;
    this.template.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.dispose();
      if (Array.isArray(object.material)) {
        for (const material of object.material) material.dispose();
      } else {
        object.material.dispose();
      }
    });
    this.template = null;
  }
}
