import * as THREE from 'three';

const PARTICLE_COUNT = 220;

export class ZaneiSystem {
  private points: THREE.Points | null = null;
  private material: THREE.PointsMaterial | null = null;
  private geometry: THREE.BufferGeometry | null = null;
  private positions: Float32Array;
  private phases: Float32Array;
  private waypoints: THREE.Vector3[] = [];
  private intensity = 0;

  constructor() {
    this.positions = new Float32Array(PARTICLE_COUNT * 3);
    this.phases = new Float32Array(PARTICLE_COUNT);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this.phases[i] = Math.random();
    }
  }

  public setup(scene: THREE.Scene, waypoints: [number, number, number][]): void {
    this.clear(scene);
    this.waypoints = waypoints.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    if (this.waypoints.length === 0) return;

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));

    this.material = new THREE.PointsMaterial({
      color: new THREE.Color('#a855f7'),
      size: 0.72,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  public update(
    dt: number,
    elapsed: number,
    active: boolean,
    playerPos: THREE.Vector3,
    targetPos: THREE.Vector3 | null,
  ): void {
    if (!this.points || !this.material || !this.geometry) return;

    const targetIntensity = active ? 1.0 : 0.14;
    this.intensity = THREE.MathUtils.damp(this.intensity, targetIntensity, 8, dt);
    this.material.opacity = this.intensity * 0.85;
    this.material.size = active ? 0.92 : 0.45;

    const posAttr = this.geometry.attributes.position as THREE.BufferAttribute;
    const pts: THREE.Vector3[] = [];
    if (targetPos) {
      pts.push(playerPos);
      // Include waypoints that sit roughly between player and target
      for (let i = 0; i < this.waypoints.length; i++) {
        pts.push(this.waypoints[i]);
      }
      pts.push(targetPos);
    } else if (this.waypoints.length >= 2) {
      for (let i = 0; i < this.waypoints.length; i++) pts.push(this.waypoints[i]);
    }

    if (pts.length < 2) {
      this.points.visible = false;
      return;
    }
    this.points.visible = true;

    const segCount = pts.length - 1;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      this.phases[i] = (this.phases[i] + dt * (active ? 0.22 : 0.09)) % 1;
      const t = this.phases[i];
      const scaled = t * segCount;
      const idx = Math.min(segCount - 1, Math.floor(scaled));
      const localT = scaled - idx;
      const a = pts[idx];
      const b = pts[idx + 1];

      const swirl = Math.sin(elapsed * 2.4 + i * 1.7) * (active ? 0.85 : 0.45);
      const lift = 0.65 + Math.abs(Math.cos(elapsed * 1.9 + i * 0.9)) * 1.3;
      const x = THREE.MathUtils.lerp(a.x, b.x, localT) + swirl;
      const y = THREE.MathUtils.lerp(a.y, b.y, localT) + lift;
      const z = THREE.MathUtils.lerp(a.z, b.z, localT) + Math.cos(elapsed * 2.1 + i) * 0.65;

      posAttr.setXYZ(i, x, y, z);
    }
    posAttr.needsUpdate = true;
  }

  public clear(scene: THREE.Scene): void {
    if (this.points) {
      scene.remove(this.points);
      this.points = null;
    }
    if (this.geometry) {
      this.geometry.dispose();
      this.geometry = null;
    }
    if (this.material) {
      this.material.dispose();
      this.material = null;
    }
    this.waypoints = [];
  }
}
