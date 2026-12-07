import * as THREE from 'three';
import { removeAndDispose } from '../core/ResourceDisposal';
import type { EnemyAIManager } from '../entities/EnemyAI';
import type { VfxSystem } from '../combat/VfxSystem';
import type { AudioSynth } from '../core/AudioSynth';
import type { OpenWorldZone, OpenWorldCompassEntry } from './OpenWorldManager';
import { worldTourHeightAt } from './WorldTourTerrain';

export const WORLD_TOUR_FAST_TRAVEL_ZONES: OpenWorldZone[] = [
  { id: 'sakura_jp', name: '始まりの桜の都（南）', subtitle: '安全拠点・旅の出発地', pos: [0, 0, 290], accent: '#f9a8d4' },
  { id: 'clock_city', name: '魔法学院都市ロベリア（中央）', subtitle: '時計塔と石畳の街', pos: [0, 0, 26], accent: '#38bdf8' },
  { id: 'desert_pyramid', name: '黄金砂漠・太陽神殿（西）', subtitle: 'ピラミッドとオアシス', pos: [-235, 0, 18], accent: '#f59e0b' },
  { id: 'snow_castle', name: '白銀の氷都（東）', subtitle: '氷の城と雪原', pos: [235, 0, 18], accent: '#bae6fd' },
  { id: 'sky_temple', name: '雲上の天空神殿（北）', subtitle: '標高26mの空中遺跡', pos: [0, 27, -248], accent: '#fde047' },
];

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

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  public setup(): void {
    this.clear();
    this.active = true;

    // 1. 14 Updraft Wind Rings guiding sky travel between all 5 countries
    const ringCoords: [number, number, number][] = [
      [0, 10, 225],
      [0, 14, 155],
      [0, 14, 85],
      [-70, 12, 0],
      [-145, 14, 0],
      [-205, 12, 0],
      [70, 12, 0],
      [145, 14, 0],
      [205, 12, 0],
      [0, 12, -85],
      [-12, 16, -155],
      [12, 22, -185],
      [0, 28, -212],
      [0, 32, -238],
    ];
    for (let i = 0; i < ringCoords.length; i++) {
      const [x, y, z] = ringCoords[i];
      const mesh = new THREE.Mesh(
        new THREE.TorusGeometry(4.2, 0.28, 8, 28),
        new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.78 }),
      );
      mesh.position.set(x, y, z);
      if (Math.abs(x) > Math.abs(z)) mesh.rotation.y = Math.PI / 2;
      this.scene.add(mesh);
      this.rings.push({
        id: `ring_${i}`,
        pos: new THREE.Vector3(x, y, z),
        cooldown: 0,
        mesh,
      });
    }

    // 2. 5 Country Bosses (with World Relics) + 3 Regional Encounters
    const encDefs: {
      id: string;
      label: string;
      relicName?: string;
      pos: [number, number, number];
      isBoss: boolean;
      enemyIds: string[];
      rewardCrystals: number;
      rewardXp: number;
      accent: string;
    }[] = [
      {
        id: 'wt_sakura_pack',
        label: '桜並木の呪霊群',
        pos: [0, 0, 210],
        isBoss: false,
        enemyIds: ['curse_grade2', 'curse_grade2', 'curse_grade1'],
        rewardCrystals: 220,
        rewardXp: 150,
        accent: '#f9a8d4',
      },
      {
        id: 'wt_sakura_boss',
        label: '桜の都・花御',
        relicName: '桜風の魔導結晶',
        pos: [42, 0, 245],
        isBoss: true,
        enemyIds: ['hanami'],
        rewardCrystals: 750,
        rewardXp: 480,
        accent: '#f9a8d4',
      },
      {
        id: 'wt_clock_boss',
        label: '時計塔の守護者・陀艮',
        relicName: '蒼穹の懐中時計',
        pos: [0, 0, -16],
        isBoss: true,
        enemyIds: ['dagon'],
        rewardCrystals: 880,
        rewardXp: 540,
        accent: '#38bdf8',
      },
      {
        id: 'wt_desert_pack',
        label: '砂漠街道・呪霊群',
        pos: [-165, 0, 0],
        isBoss: false,
        enemyIds: ['curse_grade1', 'curse_finger', 'curse_grade2'],
        rewardCrystals: 300,
        rewardXp: 220,
        accent: '#f59e0b',
      },
      {
        id: 'wt_desert_boss',
        label: '太陽ピラミッド・漏瑚',
        relicName: '太陽の魔導石',
        pos: [-252, 0, 0],
        isBoss: true,
        enemyIds: ['jogo'],
        rewardCrystals: 950,
        rewardXp: 600,
        accent: '#f97316',
      },
      {
        id: 'wt_snow_pack',
        label: '氷原の徘徊呪霊',
        pos: [165, 0, 0],
        isBoss: false,
        enemyIds: ['curse_grade1', 'curse_finger', 'curse_womb'],
        rewardCrystals: 340,
        rewardXp: 250,
        accent: '#bae6fd',
      },
      {
        id: 'wt_snow_boss',
        label: '白銀氷都・五条悟（幻影）',
        relicName: '氷晶の魔導書',
        pos: [256, 0, 0],
        isBoss: true,
        enemyIds: ['boss_gojo'],
        rewardCrystals: 1150,
        rewardXp: 760,
        accent: '#60a5fa',
      },
      {
        id: 'wt_sky_boss',
        label: '天空神殿・両面宿儺',
        relicName: '星屑の王冠',
        pos: [0, 26, -265],
        isBoss: true,
        enemyIds: ['sukuna'],
        rewardCrystals: 1500,
        rewardXp: 1000,
        accent: '#fde047',
      },
    ];

    for (const def of encDefs) {
      const groundY = def.pos[1] > 0 ? def.pos[1] : worldTourHeightAt(def.pos[0], def.pos[2]);
      const beacon = new THREE.Mesh(
        new THREE.RingGeometry(def.isBoss ? 5.2 : 3.8, def.isBoss ? 6.0 : 4.4, 32),
        new THREE.MeshBasicMaterial({
          color: def.accent,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.72,
        }),
      );
      beacon.rotation.x = -Math.PI / 2;
      beacon.position.set(def.pos[0], groundY + 0.14, def.pos[2]);
      this.scene.add(beacon);
      this.encounters.push({
        id: def.id,
        label: def.label,
        relicName: def.relicName,
        pos: new THREE.Vector3(def.pos[0], groundY, def.pos[2]),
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

    // 3. 8 Sky Crystal Nodes
    const crystalCoords: [number, number, number, number][] = [
      [0, 12, 190, 180],
      [-105, 13, 0, 220],
      [105, 13, 0, 220],
      [-232, 3, 46, 260],
      [255, 3, -38, 260],
      [0, 28, -238, 360],
      [-45, 2, 110, 200],
      [45, 2, -110, 240],
    ];
    for (let i = 0; i < crystalCoords.length; i++) {
      const [x, y, z, val] = crystalCoords[i];
      const mesh = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.25, 0),
        new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.9 }),
      );
      mesh.position.set(x, y, z);
      this.scene.add(mesh);
      this.crystals.push({
        id: `wt_crystal_${i}`,
        pos: new THREE.Vector3(x, y, z),
        crystals: val,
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
    callbacks: WorldTourCallbacks,
  ): void {
    if (!this.active) return;

    // 1. Updraft Wind Rings (Sky Boost!)
    for (let i = 0; i < this.rings.length; i++) {
      const ring = this.rings[i];
      if (ring.cooldown > 0) ring.cooldown = Math.max(0, ring.cooldown - dt);
      ring.mesh.rotation.z = elapsed * 1.4 + i;
      const dist = playerPos.distanceTo(ring.pos);
      if (ring.cooldown <= 0 && dist < 5.6) {
        ring.cooldown = 5.0;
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
      c.mesh.position.y += Math.sin(elapsed * 2.8) * 0.004;
      if (playerPos.distanceTo(c.pos) < 4.5) {
        c.respawnTimer = 45;
        c.mesh.visible = false;
        callbacks.onGrantReward(c.crystals, 60, 0.18);
        audio.playUiClick();
        vfx.spawnMagicSigil(c.pos.clone(), 2.8, '#fde047', 0.45, false);
        callbacks.onFloatingText(c.pos.clone(), '#fde047', `+${c.crystals} 結晶`);
      }
    }

    // 3. Country Encounters & Boss Relics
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
        const triggerRadius = enc.isBoss ? 22 : 18;
        if (playerPos.distanceTo(enc.pos) < triggerRadius) {
          enc.engaged = true;
          enc.beaconMesh.visible = false;
          enc.spawnedEnemyIds = [];
          for (let i = 0; i < enc.enemyIds.length; i++) {
            const ang = (i / Math.max(1, enc.enemyIds.length)) * Math.PI * 2;
            const spread = enc.enemyIds.length > 1 ? 5.2 : 0;
            const sx = enc.pos.x + Math.cos(ang) * spread;
            const sz = enc.pos.z + Math.sin(ang) * spread;
            const sy = enc.pos.y > 10 ? enc.pos.y : worldTourHeightAt(sx, sz);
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
