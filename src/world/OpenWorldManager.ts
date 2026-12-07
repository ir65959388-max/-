import * as THREE from 'three';
import { removeAndDispose } from '../core/ResourceDisposal';
import type { EnemyAIManager } from '../entities/EnemyAI';
import type { VfxSystem } from '../combat/VfxSystem';
import type { AudioSynth } from '../core/AudioSynth';

export interface OpenWorldZone {
  id: string;
  name: string;
  subtitle: string;
  pos: [number, number, number];
  accent: string;
}

export const OPEN_WORLD_FAST_TRAVEL_ZONES: OpenWorldZone[] = [
  { id: 'hub', name: '呪術高専（南）', subtitle: '安全拠点・訓練カカシ', pos: [0, 0, 210], accent: '#f59e0b' },
  { id: 'shibuya', name: '渋谷駅周辺（中央）', subtitle: '都市圏・特級反応あり', pos: [0, 0, 14], accent: '#38bdf8' },
  { id: 'sugisawa', name: '杉沢第三高校（西）', subtitle: '校庭・呪霊の群れ', pos: [-175, 0, 28], accent: '#22c55e' },
  { id: 'detention', name: '霧の少年院（東）', subtitle: '収容棟・特級呪胎', pos: [175, 0, 28], accent: '#60a5fa' },
  { id: 'shinjuku', name: '新宿決戦区画（北）', subtitle: '最難関・最強級拠点', pos: [0, 0, -145], accent: '#ef4444' },
];

interface EncounterSpot {
  id: string;
  label: string;
  pos: THREE.Vector3;
  isBoss: boolean;
  enemyIds: string[];
  rewardCrystals: number;
  rewardXp: number;
  accent: string;
  spawnedEnemyIds: number[];
  engaged: boolean;
  respawnTimer: number;
  beaconMesh: THREE.Mesh;
}

interface CrystalNode {
  id: string;
  pos: THREE.Vector3;
  crystals: number;
  respawnTimer: number;
  mesh: THREE.Mesh;
}

export interface OpenWorldCompassEntry {
  id: string;
  label: string;
  x: number;
  z: number;
  kind: 'boss' | 'enemy' | 'crystal';
}

export interface OpenWorldCallbacks {
  onGrantReward: (crystals: number, xp: number, healPct: number) => void;
  onCutin: (subtitle: string, title: string, accent: string) => void;
  onFloatingText: (pos: THREE.Vector3, color: string, label: string) => void;
}

export class OpenWorldManager {
  public active = false;
  private scene: THREE.Scene;
  private spots: EncounterSpot[] = [];
  private crystalNodes: CrystalNode[] = [];
  private ambushTimer = 65;
  private ambushEnemyIds: number[] = [];
  private spotsClearedCount = 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public setup(): void {
    this.clear();
    this.active = true;
    this.ambushTimer = 65;
    this.spotsClearedCount = 0;

    const spotDefs: {
      id: string;
      label: string;
      pos: [number, number, number];
      isBoss: boolean;
      enemyIds: string[];
      rewardCrystals: number;
      rewardXp: number;
      accent: string;
    }[] = [
      {
        id: 'spot_shibuya_pack',
        label: '渋谷交差点・呪霊群',
        pos: [0, 0, 20],
        isBoss: false,
        enemyIds: ['curse_grade2', 'curse_grade2', 'curse_grade1'],
        rewardCrystals: 220,
        rewardXp: 160,
        accent: '#38bdf8',
      },
      {
        id: 'spot_shibuya_mahito',
        label: '渋谷地下・真人',
        pos: [28, 0, -32],
        isBoss: true,
        enemyIds: ['mahito'],
        rewardCrystals: 850,
        rewardXp: 520,
        accent: '#a855f7',
      },
      {
        id: 'spot_sugisawa_pack',
        label: '杉沢校庭・呪霊群',
        pos: [-175, 0, 12],
        isBoss: false,
        enemyIds: ['curse_grade2', 'curse_grade1', 'curse_finger'],
        rewardCrystals: 280,
        rewardXp: 210,
        accent: '#22c55e',
      },
      {
        id: 'spot_sugisawa_jogo',
        label: '杉沢屋上・漏瑚',
        pos: [-185, 0, -30],
        isBoss: true,
        enemyIds: ['jogo'],
        rewardCrystals: 900,
        rewardXp: 560,
        accent: '#f97316',
      },
      {
        id: 'spot_detention_pack',
        label: '少年院・特級呪胎群',
        pos: [175, 0, 14],
        isBoss: false,
        enemyIds: ['curse_grade1', 'curse_finger', 'curse_finger'],
        rewardCrystals: 320,
        rewardXp: 240,
        accent: '#60a5fa',
      },
      {
        id: 'spot_detention_hanami',
        label: '少年院・花御',
        pos: [175, 0, -36],
        isBoss: true,
        enemyIds: ['hanami'],
        rewardCrystals: 950,
        rewardXp: 600,
        accent: '#22c55e',
      },
      {
        id: 'spot_shinjuku_toji',
        label: '新宿西・伏黒甚爾',
        pos: [-42, 0, -175],
        isBoss: true,
        enemyIds: ['boss_toji'],
        rewardCrystals: 1400,
        rewardXp: 900,
        accent: '#a855f7',
      },
      {
        id: 'spot_shinjuku_sukuna',
        label: '新宿決戦・完全体宿儺',
        pos: [24, 0, -205],
        isBoss: true,
        enemyIds: ['sukuna_true'],
        rewardCrystals: 2200,
        rewardXp: 1400,
        accent: '#ef4444',
      },
    ];

    for (const def of spotDefs) {
      const mat = new THREE.MeshBasicMaterial({
        color: def.accent,
        transparent: true,
        opacity: def.isBoss ? 0.55 : 0.4,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(def.isBoss ? 4.2 : 2.8, def.isBoss ? 5.0 : 3.4, 28),
        mat,
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(def.pos[0], 0.12, def.pos[2]);
      this.scene.add(ring);

      this.spots.push({
        id: def.id,
        label: def.label,
        pos: new THREE.Vector3(def.pos[0], def.pos[1], def.pos[2]),
        isBoss: def.isBoss,
        enemyIds: def.enemyIds,
        rewardCrystals: def.rewardCrystals,
        rewardXp: def.rewardXp,
        accent: def.accent,
        spawnedEnemyIds: [],
        engaged: false,
        respawnTimer: 0,
        beaconMesh: ring,
      });
    }

    const nodeCoords: [number, number, number, number][] = [
      [0, 1.2, 95, 160],
      [-92, 1.2, 42, 180],
      [92, 1.2, 42, 180],
      [-46, 35.2, -38, 280],
      [46, 29.2, -38, 280],
      [0, 1.2, -108, 240],
    ];
    for (let i = 0; i < nodeCoords.length; i++) {
      const [x, y, z, crystals] = nodeCoords[i];
      const mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.1, 0),
        new THREE.MeshBasicMaterial({ color: '#38bdf8', wireframe: false, transparent: true, opacity: 0.88 }),
      );
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.crystalNodes.push({
        id: `crystal_${i}`,
        pos: new THREE.Vector3(x, y, z),
        crystals,
        respawnTimer: 0,
        mesh,
      });
    }
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    enemies: EnemyAIManager,
    vfx: VfxSystem,
    audio: AudioSynth,
    callbacks: OpenWorldCallbacks,
  ): void {
    if (!this.active) return;

    // 1. Crystal Nodes (exploration rewards + heal)
    for (const node of this.crystalNodes) {
      if (node.respawnTimer > 0) {
        node.respawnTimer = Math.max(0, node.respawnTimer - dt);
        node.mesh.visible = false;
        continue;
      }
      node.mesh.visible = true;
      node.mesh.rotation.y = elapsed * 1.8;
      node.mesh.position.y = node.pos.y + Math.sin(elapsed * 2.5) * 0.25;
      if (playerPos.distanceTo(node.pos) <= 4.2) {
        node.respawnTimer = 60;
        node.mesh.visible = false;
        audio.playRctBurst();
        vfx.spawnShockwave(node.pos, '#38bdf8', 0.4, 4.5, 0.35, true);
        callbacks.onGrantReward(node.crystals, 60, 0.25);
        callbacks.onFloatingText(
          node.pos.clone().add(new THREE.Vector3(0, 1.5, 0)),
          '#38bdf8',
          `結晶鉱脈 +${node.crystals} · 回復`,
        );
      }
    }

    // 2. Encounter Spots (proximity spawn, clear reward, respawn)
    const aliveIds = new Set(enemies.getAliveCombatEnemies().map((e) => e.id));
    for (const spot of this.spots) {
      if (spot.respawnTimer > 0) {
        spot.respawnTimer = Math.max(0, spot.respawnTimer - dt);
        spot.beaconMesh.visible = false;
        continue;
      }

      if (!spot.engaged) {
        spot.beaconMesh.visible = true;
        spot.beaconMesh.rotation.z = elapsed * 0.8;
        const dist = playerPos.distanceTo(spot.pos);
        if (dist <= (spot.isBoss ? 48 : 42)) {
          spot.engaged = true;
          spot.beaconMesh.visible = false;
          spot.spawnedEnemyIds = [];
          for (let i = 0; i < spot.enemyIds.length; i++) {
            const ang = (i / Math.max(1, spot.enemyIds.length)) * Math.PI * 2;
            const r = spot.enemyIds.length > 1 ? 6.5 : 0;
            const inst = enemies.spawn(spot.enemyIds[i], [
              spot.pos.x + Math.cos(ang) * r,
              spot.pos.y,
              spot.pos.z + Math.sin(ang) * r,
            ]);
            spot.spawnedEnemyIds.push(inst.id);
            vfx.spawnMagicSigil(inst.position.clone(), spot.isBoss ? 4.8 : 2.8, spot.accent, 0.6, false);
          }
          if (spot.isBoss) {
            audio.playTobariDrop();
            callbacks.onCutin('強敵領域遭遇', spot.label, spot.accent);
          } else {
            audio.playSkillCast(0.95);
          }
        }
      } else {
        const stillAlive = spot.spawnedEnemyIds.some((id) => aliveIds.has(id));
        if (!stillAlive) {
          spot.engaged = false;
          spot.spawnedEnemyIds = [];
          spot.respawnTimer = spot.isBoss ? 45 : 30;
          this.spotsClearedCount += 1;
          audio.playRctBurst();
          callbacks.onGrantReward(spot.rewardCrystals, spot.rewardXp, 0.15);
          callbacks.onCutin(
            `拠点制圧 · 結晶 +${spot.rewardCrystals}`,
            `${spot.label} 討伐完了`,
            '#f5d061',
          );
        }
      }
    }

    // 3. Random Hyakki Yakou Ambush outside the South Hub safe zone (z < 145)
    if (this.ambushEnemyIds.length > 0) {
      const ambushAlive = this.ambushEnemyIds.some((id) => aliveIds.has(id));
      if (!ambushAlive) {
        this.ambushEnemyIds = [];
        callbacks.onGrantReward(420, 260, 0.2);
        callbacks.onCutin('緊急迎撃完了 · 結晶 +420', '百鬼夜行・撃退', '#f59e0b');
      }
    } else if (playerPos.z < 145) {
      this.ambushTimer -= dt;
      if (this.ambushTimer <= 0) {
        this.ambushTimer = 75;
        const count = 3 + Math.min(2, Math.floor(this.spotsClearedCount / 2));
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2;
          const sx = playerPos.x + Math.cos(ang) * 18;
          const sz = playerPos.z + Math.sin(ang) * 18;
          const eid = i === 0 ? 'curse_finger' : 'curse_grade1';
          const inst = enemies.spawn(eid, [sx, 0, sz]);
          this.ambushEnemyIds.push(inst.id);
          vfx.spawnMagicSigil(inst.position.clone(), 2.8, '#ef4444', 0.55, false);
        }
        audio.playDomainExpand(true);
        callbacks.onCutin('突発襲撃イベント', '百鬼夜行・周辺出現！', '#ef4444');
      }
    }
  }

  public getCompassTargets(playerPos: THREE.Vector3): OpenWorldCompassEntry[] {
    if (!this.active) return [];
    const results: { entry: OpenWorldCompassEntry; distSq: number }[] = [];
    for (const spot of this.spots) {
      if (spot.respawnTimer > 0 && !spot.engaged) continue;
      results.push({
        entry: {
          id: spot.id,
          label: spot.label,
          x: spot.pos.x,
          z: spot.pos.z,
          kind: spot.isBoss ? 'boss' : 'enemy',
        },
        distSq: playerPos.distanceToSquared(spot.pos),
      });
    }
    for (const node of this.crystalNodes) {
      if (node.respawnTimer > 0) continue;
      results.push({
        entry: {
          id: node.id,
          label: '結晶鉱脈',
          x: node.pos.x,
          z: node.pos.z,
          kind: 'crystal',
        },
        distSq: playerPos.distanceToSquared(node.pos),
      });
    }
    results.sort((a, b) => a.distSq - b.distSq);
    return results.slice(0, 5).map((r) => r.entry);
  }

  public clear(): void {
    this.active = false;
    for (const s of this.spots) removeAndDispose(this.scene, s.beaconMesh);
    for (const n of this.crystalNodes) removeAndDispose(this.scene, n.mesh);
    this.spots = [];
    this.crystalNodes = [];
    this.ambushEnemyIds = [];
  }
}
