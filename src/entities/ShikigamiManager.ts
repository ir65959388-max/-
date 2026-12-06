import * as THREE from 'three';
import { removeAndDispose } from '../core/ResourceDisposal';

export interface ShikigamiUnit {
  id: number;
  kind: 'divine_dog' | 'nue' | 'rabbit_swarm' | 'shadow_clone';
  mesh: THREE.Group;
  position: THREE.Vector3;
  life: number;
  maxLife: number;
  attackCooldown: number;
  power: number;
  tauntsEnemies: boolean;
}

export interface ShikigamiTarget {
  id: number;
  position: THREE.Vector3;
  alive: boolean;
  isDummy?: boolean;
}

export class ShikigamiManager {
  private units: ShikigamiUnit[] = [];
  private nextId = 1;
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public hasActiveDivineDog(): boolean {
    return this.units.some((u) => u.kind === 'divine_dog' && u.life > 0);
  }

  public getActiveCount(): number {
    return this.units.length;
  }

  public getTauntPosition(): THREE.Vector3 | null {
    for (const u of this.units) {
      if (u.tauntsEnemies) return u.position;
    }
    return null;
  }

  public spawnDivineDog(origin: THREE.Vector3, power: number, unlimited = false): void {
    if (!unlimited) {
      const existing = this.units.filter((u) => u.kind === 'divine_dog');
      if (existing.length >= 2) this.removeUnit(existing[0]);
    }

    const g = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: '#0f131c', roughness: 0.7, metalness: 0.1 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#38bdf8', emissive: '#2563eb', emissiveIntensity: 0.9 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 1.3), furMat);
    body.position.y = 0.65;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.42, 0.58), furMat);
    head.position.set(0, 0.95, 0.72);
    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.28, 4), furMat);
    earL.position.set(-0.15, 1.24, 0.65);
    const earR = earL.clone();
    earR.position.x = 0.15;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), eyeMat);
    eyeL.position.set(-0.12, 1.0, 1.02);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.12;
    const claw = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.1, 0.35),
      new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.2 }),
    );
    claw.position.set(0, 0.35, 0.6);
    g.add(body, head, earL, earR, eyeL, eyeR, claw);
    g.position.copy(origin);
    this.scene.add(g);

    this.units.push({
      id: this.nextId++,
      kind: 'divine_dog',
      mesh: g,
      position: g.position,
      life: 16,
      maxLife: 16,
      attackCooldown: 0.2,
      power,
      tauntsEnemies: false,
    });
  }

  public spawnNue(origin: THREE.Vector3, power: number): void {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.65 });
    const maskMat = new THREE.MeshStandardMaterial({ color: '#e5e7eb', roughness: 0.4 });
    const elecMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 0.9,
    });
    const torso = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.2, 6), bodyMat);
    torso.rotation.x = Math.PI / 2;
    const mask = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), maskMat);
    mask.position.set(0, 0.1, 0.55);
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 0.72), bodyMat);
    wingL.position.set(-1.15, 0.1, 0);
    const wingR = wingL.clone();
    wingR.position.x = 1.15;
    const spark = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.04, 6, 18), elecMat);
    spark.rotation.x = Math.PI / 2;
    g.add(torso, mask, wingL, wingR, spark);
    g.position.set(origin.x, origin.y + 3.2, origin.z);
    this.scene.add(g);

    this.units.push({
      id: this.nextId++,
      kind: 'nue',
      mesh: g,
      position: g.position,
      life: 9,
      maxLife: 9,
      attackCooldown: 0.35,
      power,
      tauntsEnemies: false,
    });
  }

  public spawnRabbitEscape(origin: THREE.Vector3, power: number): void {
    const g = new THREE.Group();
    const rabMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.65 });
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2;
      const r = 1.1 + (i % 3) * 0.9;
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), rabMat);
      body.position.set(Math.cos(ang) * r, 0.28, Math.sin(ang) * r);
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.34, 5), rabMat);
      ear.position.set(Math.cos(ang) * r, 0.6, Math.sin(ang) * r);
      g.add(body, ear);
    }
    g.position.copy(origin);
    this.scene.add(g);

    this.units.push({
      id: this.nextId++,
      kind: 'rabbit_swarm',
      mesh: g,
      position: g.position,
      life: 8.5,
      maxLife: 8.5,
      attackCooldown: 1.0,
      power,
      tauntsEnemies: true,
    });
  }

  public spawnShadowClone(origin: THREE.Vector3, power: number): void {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: '#070b14',
      emissive: '#1d4ed8',
      emissiveIntensity: 0.65,
      roughness: 0.3,
    });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.35, 0.35), mat);
    torso.position.y = 1.0;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), mat);
    head.position.y = 1.85;
    g.add(torso, head);
    g.position.copy(origin);
    this.scene.add(g);

    this.units.push({
      id: this.nextId++,
      kind: 'shadow_clone',
      mesh: g,
      position: g.position,
      life: 5.5,
      maxLife: 5.5,
      attackCooldown: 0.25,
      power,
      tauntsEnemies: false,
    });
  }

  public update(
    dt: number,
    elapsed: number,
    targets: ShikigamiTarget[],
    onStrike: (targetId: number, damage: number, hitPos: THREE.Vector3, label: string, color: string) => void,
  ): void {
    const aliveTargets = targets.filter((t) => t.alive);

    for (let i = this.units.length - 1; i >= 0; i--) {
      const u = this.units[i];
      u.life -= dt;
      if (u.life <= 0) {
        this.removeUnit(u);
        continue;
      }

      u.attackCooldown = Math.max(0, u.attackCooldown - dt);

      // Find nearest target
      let nearest: ShikigamiTarget | null = null;
      let bestDistSq = Infinity;
      for (const t of aliveTargets) {
        const dSq = u.position.distanceToSquared(t.position);
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          nearest = t;
        }
      }

      if (u.kind === 'divine_dog' || u.kind === 'shadow_clone') {
        if (nearest) {
          const dx = nearest.position.x - u.position.x;
          const dz = nearest.position.z - u.position.z;
          const dist = Math.hypot(dx, dz);
          u.mesh.rotation.y = Math.atan2(dx, dz);
          if (dist > 2.2) {
            const spd = u.kind === 'shadow_clone' ? 16 : 13.5;
            u.position.x += (dx / dist) * spd * dt;
            u.position.z += (dz / dist) * spd * dt;
            u.position.y = THREE.MathUtils.lerp(u.position.y, nearest.position.y, dt * 6);
          } else if (u.attackCooldown <= 0) {
            u.attackCooldown = u.kind === 'shadow_clone' ? 0.65 : 1.05;
            onStrike(
              nearest.id,
              u.power,
              nearest.position.clone().add(new THREE.Vector3(0, 1.2, 0)),
              u.kind === 'shadow_clone' ? '影分身' : '玉犬「渾」',
              '#60a5fa',
            );
          }
        }
      } else if (u.kind === 'nue') {
        u.mesh.rotation.y = elapsed * 1.4;
        if (nearest) {
          u.position.x = THREE.MathUtils.lerp(u.position.x, nearest.position.x, dt * 2.2);
          u.position.z = THREE.MathUtils.lerp(u.position.z, nearest.position.z, dt * 2.2);
          u.position.y = nearest.position.y + 4.4 + Math.sin(elapsed * 5) * 0.4;
          if (u.attackCooldown <= 0 && Math.hypot(nearest.position.x - u.position.x, nearest.position.z - u.position.z) < 7.5) {
            u.attackCooldown = 1.4;
            onStrike(
              nearest.id,
              u.power,
              nearest.position.clone().add(new THREE.Vector3(0, 1.5, 0)),
              '鵺・落雷',
              '#fde047',
            );
          }
        }
      } else if (u.kind === 'rabbit_swarm') {
        u.mesh.rotation.y += dt * 3.2;
        if (nearest && u.attackCooldown <= 0 && Math.sqrt(bestDistSq) < 5.5) {
          u.attackCooldown = 1.6;
          onStrike(
            nearest.id,
            u.power * 0.4,
            nearest.position.clone().add(new THREE.Vector3(0, 1, 0)),
            '脱兎',
            '#e2e8f0',
          );
        }
      }
    }
  }

  private removeUnit(u: ShikigamiUnit): void {
    removeAndDispose(this.scene, u.mesh);
    const idx = this.units.indexOf(u);
    if (idx >= 0) this.units.splice(idx, 1);
  }

  public clear(): void {
    for (const u of this.units) {
      removeAndDispose(this.scene, u.mesh);
    }
    this.units = [];
  }
}
