import type * as THREE from 'three';

export interface TransientEffect {
  obj: THREE.Object3D;
  life: number;
  maxLife: number;
  update?: (dt: number, t: number) => void;
}

export interface ProjectileEntity {
  id: number;
  owner: 'player' | 'enemy';
  kind: string;
  mesh: THREE.Object3D;
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  radius: number;
  damage: number;
  life: number;
  piercing?: boolean;
  homingTargetPos?: () => THREE.Vector3 | null;
  hitIds: Set<number>;
  color: string;
  label?: string;
  isEnemySkill?: boolean;
  leavesCreatedObject?: 'sword' | 'feather';
  trailColor?: string;
  trailTimer?: number;
  onExpire?: (pos: THREE.Vector3) => void;
}

export interface CreatedObjectEntity {
  id: number;
  kind: 'sword' | 'monolith' | 'feather';
  mode: 'orbit' | 'planted';
  mesh: THREE.Object3D;
  position: THREE.Vector3;
  life: number;
  aabbId?: string;
}

export interface TelegraphHazard {
  id: number;
  kind: 'volcano' | 'meteor' | 'flower_field' | 'world_slash' | 'roots' | 'gravity_blue';
  mesh: THREE.Object3D;
  position: THREE.Vector3;
  direction?: THREE.Vector3;
  radius: number;
  delay: number;
  duration: number;
  elapsed: number;
  triggered: boolean;
  damage: number;
  owner: 'player' | 'enemy';
  meteorMesh?: THREE.Mesh;
  tickTimer: number;
  onDetonate?: () => void;
}


/** VFX ビルダー群が VfxSystem に依存せず利用するためのホストコンテキスト */
export interface VfxHostContext {
  scene: THREE.Scene;
  starTex: THREE.CanvasTexture;
  mistTex: THREE.CanvasTexture;
  effects: TransientEffect[];
  spawnShockwave(
    pos: THREE.Vector3,
    colorHex: string,
    startRadius: number,
    endRadius: number,
    duration?: number,
    tiltRandom?: boolean,
  ): void;
  spawnSparkBurst(
    pos: THREE.Vector3,
    count: number,
    colorA: string,
    colorB?: string,
    speed?: number,
    upBias?: number,
    duration?: number,
  ): void;
  spawnDebrisBurst(
    pos: THREE.Vector3,
    count: number,
    colorHex: string,
    accentHex: string,
    speed?: number,
    duration?: number,
  ): void;
  spawnMagicSigil(pos: THREE.Vector3, radius: number, colorHex: string, duration?: number, vertical?: boolean): void;
  spawnSpatialCrack(pos: THREE.Vector3, scale?: number, colorHex?: string): void;
  spawnBeam(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    length: number,
    radius: number,
    coreColor: string,
    outerColor: string,
    duration?: number,
  ): void;
  spawnExplosion(pos: THREE.Vector3, colorHex: string, radius: number, duration?: number): void;
  spawnSlashArc(
    pos: THREE.Vector3,
    yaw: number,
    colorHex: string,
    scale?: number,
    forwardOffset?: number,
    tiltAngle?: number,
  ): void;
}
