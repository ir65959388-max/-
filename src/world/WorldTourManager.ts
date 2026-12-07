import * as THREE from 'three';
import { removeAndDispose } from '../core/ResourceDisposal';
import type { EnemyAIManager } from '../entities/EnemyAI';
import type { VfxSystem } from '../combat/VfxSystem';
import type { AudioSynth } from '../core/AudioSynth';
import { WORLD_TOUR_SCALE } from './HaizoraWorldBridge';
import type { OpenWorldZone, OpenWorldCompassEntry } from './OpenWorldManager';

const RAW_FAST_TRAVEL_ZONES: OpenWorldZone[] = [
  { id: 'plains', name: '錆びた平原（中央）', subtitle: '旅のはじまりの土地・給水塔/風車', pos: [0, 35, 0], accent: '#a3e635' },
  { id: 'city', name: '廃墟都市（北）', subtitle: '止まった時計の街・電波塔/図書館', pos: [0, 50, -3300], accent: '#38bdf8' },
  { id: 'desert', name: '砂の高速道路（東）', subtitle: '砂に呑まれた大動脈・貨物船/旧空港', pos: [3500, 50, 100], accent: '#f59e0b' },
  { id: 'drowned', name: '水没した街（西）', subtitle: '屋根だけが残った港町・教会/クレーン', pos: [-3300, 45, 700], accent: '#60a5fa' },
  { id: 'marsh', name: '毒の湿地（南東）', subtitle: '甘い匂いのする死の沼・冷却塔/研究所', pos: [2400, 30, 3100], accent: '#4ade80' },
  { id: 'snow', name: '雪の高地（北西）', subtitle: '空に近い白い山々・山小屋/大ダム', pos: [-3150, 720, -3000], accent: '#e0f2fe' },
  { id: 'ash', name: '灰の海・旧王都（南）', subtitle: '灰の海の底に沈む大聖堂と王都', pos: [0, 45, 7400], accent: '#cbd5e1' },
  { id: 'far', name: '最果ての地（極南）', subtitle: '灰の向こうに残された静かな台地', pos: [0, 120, 11500], accent: '#c084fc' },
];

export const WORLD_TOUR_FAST_TRAVEL_ZONES: OpenWorldZone[] = RAW_FAST_TRAVEL_ZONES.map((z) => ({
  ...z,
  pos: [z.pos[0] * WORLD_TOUR_SCALE, z.pos[1] * WORLD_TOUR_SCALE, z.pos[2] * WORLD_TOUR_SCALE],
}));

interface UpdraftRing {
  id: string;
  pos: THREE.Vector3;
  cooldown: number;
  mesh: THREE.Mesh;
}

interface CountryEncounter {
  id: string;
  label: string;
  relicName?: string;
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

interface SkyCrystal {
  id: string;
  pos: THREE.Vector3;
  crystals: number;
  respawnTimer: number;
  mesh: THREE.Mesh;
}

export interface WorldTourCallbacks {
  onAirBoost: () => void;
  onGrantReward: (
    crystals: number,
    xp: number,
    healPct: number,
    relicName?: string,
  ) => void;
  onCutin: (subtitle: string, title: string, accent: string) => void;
  onFloatingText: (pos: THREE.Vector3, color: string, label: string) => void;
}

export class WorldTourManager {
  public active = false;
  private scene: THREE.Scene;
  private rings: UpdraftRing[] = [];
  private encounters: CountryEncounter[] = [];
  private crystals: SkyCrystal[] = [];
  private groundAtFn: (x: number, z: number) => number = () => 0;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public setup(groundAt: (x: number, z: number) => number): void {
    this.clear();
    this.active = true;
    this.groundAtFn = groundAt;
    const K = WORLD_TOUR_SCALE;

    // 1. Updraft Wind Rings near Plains spawn & major regional sky routes
    const ringCoords: [number, number, number][] = [
      [0, 26, -80],
      [0, 38, -220],
      [180, 32, -160],
      [-180, 32, 160],
      [0, 40, -3220],
      [3420, 42, 100],
      [-3220, 35, 700],
      [2320, 24, 3100],
      [-3100, 710, -2920],
      [0, 38, 7320],
      [0, 95, 11420],
    ];
    for (let i = 0; i < ringCoords.length; i++) {
      const [rx, ryOff, rz] = ringCoords[i];
      const x = rx * K;
      const yOff = ryOff * K;
      const z = rz * K;
      const baseH = groundAt(x, z);
      const ry = Math.max(yOff, baseH + 16);
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(5.0, 0.34, 8, 28),
        new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.78 }),
      );
      mesh.position.set(x, ry, z);
      if (Math.abs(x) > Math.abs(z)) mesh.rotation.y = Math.PI / 2;
      this.scene.add(mesh);
      this.rings.push({
        id: `ring_${i}`,
        pos: new THREE.Vector3(x, ry, z),
        cooldown: 0,
        mesh,
      });
    }

    // 2. Regional Bosses & Curse Packs across Haizora's 8 Regions
    const encDefs: {
      id: string;
      label: string;
      relicName?: string;
      pos: [number, number];
      isBoss: boolean;
      enemyIds: string[];
      rewardCrystals: number;
      rewardXp: number;
      accent: string;
    }[] = [
      {
        id: 'wt_plains_pack',
        label: '錆びた平原・呪霊群',
        pos: [120, -120],
        isBoss: false,
        enemyIds: ['curse_grade2', 'curse_grade2', 'curse_grade1'],
        rewardCrystals: 220,
        rewardXp: 150,
        accent: '#a3e635',
      },
      {
        id: 'wt_plains_hanami',
        label: '風車の丘・花御',
        relicName: '風車の緑晶',
        pos: [1100, 900],
        isBoss: true,
        enemyIds: ['hanami'],
        rewardCrystals: 750,
        rewardXp: 480,
        accent: '#22c55e',
      },
      {
        id: 'wt_city_mahito',
        label: '廃墟都市・真人',
        relicName: '止まった懐中時計',
        pos: [0, -3300],
        isBoss: true,
        enemyIds: ['mahito'],
        rewardCrystals: 880,
        rewardXp: 540,
        accent: '#a855f7',
      },
      {
        id: 'wt_desert_jogo',
        label: '砂の高速道路・漏瑚',
        relicName: '灼熱の魔導石',
        pos: [3500, 100],
        isBoss: true,
        enemyIds: ['jogo'],
        rewardCrystals: 950,
        rewardXp: 600,
        accent: '#f97316',
      },
      {
        id: 'wt_drowned_dagon',
        label: '水没した街・陀艮',
        relicName: '蒼海の羅針盤',
        pos: [-3000, 350],
        isBoss: true,
        enemyIds: ['dagon'],
        rewardCrystals: 920,
        rewardXp: 580,
        accent: '#38bdf8',
      },
      {
        id: 'wt_marsh_pack',
        label: '毒の湿地・特級呪胎群',
        pos: [2400, 3100],
        isBoss: false,
        enemyIds: ['curse_grade1', 'curse_finger', 'curse_womb'],
        rewardCrystals: 420,
        rewardXp: 300,
        accent: '#4ade80',
      },
      {
        id: 'wt_snow_gojo',
        label: '雪の高地・五条悟（幻影）',
        relicName: '白銀の魔導書',
        pos: [-3150, -3000],
        isBoss: true,
        enemyIds: ['boss_gojo'],
        rewardCrystals: 1200,
        rewardXp: 800,
        accent: '#60a5fa',
      },
      {
        id: 'wt_oldcap_sukuna',
        label: '旧王都大聖堂・最強の呪王 宿儺',
        relicName: '灰空の王冠',
        pos: [0, 7400],
        isBoss: true,
        enemyIds: ['sukuna_true'],
        rewardCrystals: 4000,
        rewardXp: 3000,
        accent: '#fde047',
      },
    ];

    for (const def of encDefs) {
      def.pos = [def.pos[0] * K, def.pos[1] * K];
      const groundY = groundAt(def.pos[0], def.pos[1]);
      const beacon = new THREE.Mesh(
        new THREE.RingGeometry(def.isBoss ? 6.0 : 4.2, def.isBoss ? 7.0 : 4.9, 32),
        new THREE.MeshBasicMaterial({
          color: def.accent,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.75,
        }),
      );
      beacon.rotation.x = -Math.PI / 2;
      beacon.position.set(def.pos[0], groundY + 0.3, def.pos[1]);
      this.scene.add(beacon);
      this.encounters.push({
        id: def.id,
        label: def.label,
        relicName: def.relicName,
        pos: new THREE.Vector3(def.pos[0], groundY, def.pos[1]),
        isBoss: def.isBoss,
        enemyIds: def.enemyIds,
        rewardCrystals: def.rewardCrystals,
        rewardXp: def.rewardXp,
        accent: def.accent,
        spawnedEnemyIds: [],
        engaged: false,
        respawnTimer: 0,
        beaconMesh: beacon,
      });
    }

    // 3. Sky Crystal Nodes at iconic POIs
    const crystalCoords: [number, number, number][] = [
      [420, -380, 180],
      [-900, 700, 220],
      [300, -3500, 260],
      [4300, -650, 280],
      [-3750, 950, 260],
      [2950, 3400, 300],
      [-2650, -4150, 340],
      [0, 11500, 500],
    ];
    for (let i = 0; i < crystalCoords.length; i++) {
      const [cx, cz, val] = crystalCoords[i];
      const x = cx * K;
      const z = cz * K;
      const gy = groundAt(x, z) + 2.5;
      const mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.5, 0),
        new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.9 }),
      );
      mesh.position.set(x, gy, z);
      this.scene.add(mesh);
      this.crystals.push({
        id: `wt_crystal_${i}`,
        pos: new THREE.Vector3(x, gy, z),
        crystals: val,
        respawnTimer: 0,
        mesh,
      });
    }
  }

  public refreshHeights(): void {
    if (!this.active) return;
    for (const enc of this.encounters) {
      const gy = this.groundAtFn(enc.pos.x, enc.pos.z);
      enc.pos.y = gy;
      enc.beaconMesh.position.y = gy + 0.3;
    }
    for (const c of this.crystals) {
      const gy = this.groundAtFn(c.pos.x, c.pos.z) + 2.5;
      c.pos.y = gy;
      c.mesh.position.y = gy;
    }
    for (const r of this.rings) {
      const baseH = this.groundAtFn(r.pos.x, r.pos.z);
      if (r.pos.y < baseH + 14) {
        r.pos.y = baseH + 16;
        r.mesh.position.y = r.pos.y;
      }
    }
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    enemies: EnemyAIManager,
    vfx: VfxSystem,
    audio: AudioSynth,
    callbacks: WorldTourCallbacks,
  ): void {
    if (!this.active) return;

    // 1. Updraft Wind Rings
    for (let i = 0; i < this.rings.length; i++) {
      const ring = this.rings[i];
      if (ring.cooldown > 0) ring.cooldown = Math.max(0, ring.cooldown - dt);
      ring.mesh.rotation.z = elapsed * 1.4 + i;
      if (ring.cooldown <= 0 && playerPos.distanceTo(ring.pos) < 6.5) {
        ring.cooldown = 4.5;
        callbacks.onAirBoost();
        callbacks.onGrantReward(30, 20, 0.08);
        audio.playWingFlap();
        vfx.spawnMagicSigil(ring.pos.clone(), 4.5, '#38bdf8', 0.45, false);
        callbacks.onFloatingText(ring.pos.clone(), '#38bdf8', '上昇気流加速！ +30 結晶');
      }
    }

    // 2. Sky Crystals
    for (const c of this.crystals) {
      if (c.respawnTimer > 0) {
        c.respawnTimer = Math.max(0, c.respawnTimer - dt);
        c.mesh.visible = false;
        continue;
      }
      c.mesh.visible = true;
      c.mesh.rotation.y = elapsed * 2.1;
      if (playerPos.distanceTo(c.pos) < 5.5) {
        c.respawnTimer = 45;
        c.mesh.visible = false;
        callbacks.onGrantReward(c.crystals, 60, 0.18);
        audio.playUiClick();
        vfx.spawnMagicSigil(c.pos.clone(), 2.8, '#fde047', 0.45, false);
        callbacks.onFloatingText(c.pos.clone(), '#fde047', `+${c.crystals} 結晶`);
      }
    }

    // 3. Regional Encounters & Boss Relics
    const aliveIds = new Set(enemies.getAliveCombatEnemies().map((e) => e.id));
    for (const enc of this.encounters) {
      if (enc.respawnTimer > 0) {
        enc.respawnTimer = Math.max(0, enc.respawnTimer - dt);
        enc.beaconMesh.visible = false;
        continue;
      }
      if (!enc.engaged) {
        enc.beaconMesh.visible = true;
        const pulse = 1 + Math.sin(elapsed * 3.0) * 0.08;
        enc.beaconMesh.scale.set(pulse, pulse, 1);
        const triggerRadius = enc.isBoss ? 32 : 24;
        if (Math.hypot(playerPos.x - enc.pos.x, playerPos.z - enc.pos.z) < triggerRadius) {
          enc.engaged = true;
          enc.beaconMesh.visible = false;
          enc.spawnedEnemyIds = [];
          const spawnGroundY = this.groundAtFn(enc.pos.x, enc.pos.z);
          for (let i = 0; i < enc.enemyIds.length; i++) {
            const ang = (i / Math.max(1, enc.enemyIds.length)) * Math.PI * 2;
            const spread = enc.enemyIds.length > 1 ? 5.2 : 0;
            const sx = enc.pos.x + Math.cos(ang) * spread;
            const sz = enc.pos.z + Math.sin(ang) * spread;
            const sy = this.groundAtFn(sx, sz) || spawnGroundY;
            const inst = enemies.spawn(enc.enemyIds[i], [sx, sy, sz]);
            enc.spawnedEnemyIds.push(inst.id);
            vfx.spawnMagicSigil(inst.position.clone(), 3.2, enc.accent, 0.55, false);
          }
          audio.playDomainExpand(enc.isBoss);
          callbacks.onCutin(
            enc.isBoss ? 'ご当地ボス遭遇！' : '旅路の戦闘発生',
            enc.label,
            enc.accent,
          );
        }
      } else {
        const anyAlive = enc.spawnedEnemyIds.some((id) => aliveIds.has(id));
        if (!anyAlive) {
          enc.engaged = false;
          enc.spawnedEnemyIds = [];
          enc.respawnTimer = enc.isBoss ? 65 : 35;
          callbacks.onGrantReward(
            enc.rewardCrystals,
            enc.rewardXp,
            0.35,
            enc.relicName,
          );
          audio.playRctBurst();
          callbacks.onCutin(
            enc.relicName ? `秘宝発見「${enc.relicName}」` : 'エリア制圧完了',
            `${enc.label} 撃破 (+${enc.rewardCrystals} 結晶)`,
            enc.accent,
          );
        }
      }
    }
  }

  public getCompassTargets(playerPos: THREE.Vector3): OpenWorldCompassEntry[] {
    if (!this.active) return [];
    const results: { entry: OpenWorldCompassEntry; distSq: number }[] = [];
    for (const enc of this.encounters) {
      if (enc.respawnTimer > 0 && !enc.engaged) continue;
      results.push({
        entry: {
          id: enc.id,
          label: enc.label,
          x: enc.pos.x,
          z: enc.pos.z,
          kind: enc.isBoss ? 'boss' : 'enemy',
        },
        distSq: playerPos.distanceToSquared(enc.pos),
      });
    }
    for (const c of this.crystals) {
      if (c.respawnTimer > 0) continue;
      results.push({
        entry: {
          id: c.id,
          label: '空の結晶',
          x: c.pos.x,
          z: c.pos.z,
          kind: 'crystal',
        },
        distSq: playerPos.distanceToSquared(c.pos),
      });
    }
    results.sort((a, b) => a.distSq - b.distSq);
    return results.slice(0, 6).map((r) => r.entry);
  }

  public clear(): void {
    this.active = false;
    for (const r of this.rings) removeAndDispose(this.scene, r.mesh);
    for (const e of this.encounters) removeAndDispose(this.scene, e.beaconMesh);
    for (const c of this.crystals) removeAndDispose(this.scene, c.mesh);
    this.rings = [];
    this.encounters = [];
    this.crystals = [];
  }
}
