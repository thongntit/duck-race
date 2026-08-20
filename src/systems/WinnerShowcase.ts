import * as THREE from 'three';

export class WinnerShowcase {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(34, 1, 0.1, 30);
  private readonly pedestal: THREE.Mesh;
  private champion: THREE.Group | null = null;
  private championYaw = Math.PI - 0.28;
  private width = 0;
  private height = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.setClearColor(0x000000, 0);
    this.camera.position.set(0, 1.5, 5.1);
    this.camera.lookAt(0, 1.1, 0);
    this.scene.add(new THREE.HemisphereLight(0xfff6d8, 0x173b43, 2.1));
    const keyLight = new THREE.DirectionalLight(0xffe7b1, 3.2);
    keyLight.position.set(2.5, 4.2, 4);
    this.scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x75d8e0, 1.8);
    rimLight.position.set(-3, 2.2, -2);
    this.scene.add(rimLight);
    this.pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(1.06, 1.24, 0.18, 16),
      new THREE.MeshStandardMaterial({ color: 0x234e50, roughness: 0.72, metalness: 0.08 }),
    );
    this.pedestal.position.y = 0.02;
    this.scene.add(this.pedestal);
  }

  show(source: THREE.Group): void {
    this.hide();
    const champion = source.clone(true);
    champion.name = 'winnerShowcaseDuck';
    champion.position.set(0, 0.08, 0);
    this.championYaw = source.getObjectByName('tripoDuckModel') ? Math.PI + 0.18 : Math.PI - 0.28;
    champion.rotation.set(0, this.championYaw, 0);
    champion.scale.setScalar(1.04);
    champion.traverse((object) => {
      if (object.name === 'nameplate' || object.name === 'contactShadow') object.visible = false;
    });
    this.champion = champion;
    this.scene.add(champion);
  }

  hide(): void {
    if (!this.champion) return;
    this.scene.remove(this.champion);
    this.champion = null;
  }

  update(elapsed: number, reducedMotion: boolean): void {
    if (!this.champion) return;
    const width = Math.max(1, this.canvas.clientWidth);
    const height = Math.max(1, this.canvas.clientHeight);
    if (width !== this.width || height !== this.height) {
      this.width = width;
      this.height = height;
      this.renderer.setSize(width, height, false);
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    }
    if (!reducedMotion) {
      this.champion.rotation.y = this.championYaw + Math.sin(elapsed * 0.82) * 0.3;
      this.champion.position.y = 0.08 + Math.sin(elapsed * 1.6) * 0.045;
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.hide();
    this.pedestal.geometry.dispose();
    (this.pedestal.material as THREE.Material).dispose();
    this.renderer.dispose();
  }
}
