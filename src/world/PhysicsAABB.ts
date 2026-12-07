import * as THREE from 'three';

export interface WorldAABB {
  id: string;
  x: number; // center X
  z: number; // center Z
  width: number;
  depth: number;
  height: number; // top Y (base is baseY, default 0)
  baseY?: number;
  isTemporary?: boolean;
}

export interface CollisionResult {
  grounded: boolean;
  groundY: number;
  hitWall: boolean;
  wallNormalX: number;
  wallNormalZ: number;
}

export class PhysicsAABB {
  private boxes: WorldAABB[] = [];
  private halfBound = 95;
  private terrainHeightFn: ((x: number, z: number) => number) | null = null;

  public reset(areaSize: number): void {
    this.boxes = [];
    this.halfBound = Math.max(36, areaSize * 0.47);
    this.terrainHeightFn = null;
  }

  public setTerrainHeightFn(fn: ((x: number, z: number) => number) | null): void {
    this.terrainHeightFn = fn;
  }

  public getTerrainHeightAt(x: number, z: number): number {
    return this.terrainHeightFn ? this.terrainHeightFn(x, z) : 0;
  }

  public addBox(box: WorldAABB): void {
    this.boxes.push(box);
  }

  public removeBoxById(id: string): void {
    this.boxes = this.boxes.filter((b) => b.id !== id);
  }

  public getBoxes(): readonly WorldAABB[] {
    return this.boxes;
  }

  public getHalfBound(): number {
    return this.halfBound;
  }

  /**
   * Returns highest walkable surface beneath (x, z) that is <= maxFootY + stepAllowance.
   */
  public getGroundHeightAt(x: number, z: number, currentFootY: number, radius = 0.55): number {
    let bestY = this.getTerrainHeightAt(x, z);
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      const hw = b.width * 0.5 + radius * 0.65;
      const hd = b.depth * 0.5 + radius * 0.65;
      if (Math.abs(x - b.x) <= hw && Math.abs(z - b.z) <= hd) {
        if (currentFootY >= b.height - 0.85 && b.height > bestY) {
          bestY = b.height;
        }
      }
    }
    return bestY;
  }

  /**
   * Resolves horizontal AABB pushout, rooftop landing, and wall-kick normal detection.
   */
  public resolveActor(
    pos: THREE.Vector3,
    vel: THREE.Vector3,
    prevY: number,
    radius = 0.58,
    actorHeight = 1.85,
  ): CollisionResult {
    let grounded = false;
    let groundY = this.getTerrainHeightAt(pos.x, pos.z);
    let hitWall = false;
    let wallNormalX = 0;
    let wallNormalZ = 0;

    // Area perimeter clamp (Tobari boundary)
    if (pos.x > this.halfBound) {
      pos.x = this.halfBound;
      hitWall = true;
      wallNormalX = -1;
    } else if (pos.x < -this.halfBound) {
      pos.x = -this.halfBound;
      hitWall = true;
      wallNormalX = 1;
    }
    if (pos.z > this.halfBound) {
      pos.z = this.halfBound;
      hitWall = true;
      wallNormalZ = -1;
    } else if (pos.z < -this.halfBound) {
      pos.z = -this.halfBound;
      hitWall = true;
      wallNormalZ = 1;
    }

    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      const baseY = b.baseY ?? 0;
      const hw = b.width * 0.5 + radius;
      const hd = b.depth * 0.5 + radius;
      const dx = pos.x - b.x;
      const dz = pos.z - b.z;

      if (Math.abs(dx) < hw && Math.abs(dz) < hd) {
        // Check if landing on top of roof/monolith
        if (prevY >= b.height - 0.45 && pos.y <= b.height + 0.15 && vel.y <= 0.5) {
          if (b.height > groundY) {
            groundY = b.height;
          }
          continue;
        }

        // Check if completely above or below
        if (pos.y >= b.height - 0.1 || pos.y + actorHeight <= baseY + 0.1) {
          continue;
        }

        // Side collision -> push out along shallowest axis
        const penX = hw - Math.abs(dx);
        const penZ = hd - Math.abs(dz);
        if (penX < penZ) {
          const sign = dx >= 0 ? 1 : -1;
          pos.x = b.x + sign * hw;
          if (vel.x * sign < 0) vel.x = 0;
          hitWall = true;
          wallNormalX = sign;
          wallNormalZ = 0;
        } else {
          const sign = dz >= 0 ? 1 : -1;
          pos.z = b.z + sign * hd;
          if (vel.z * sign < 0) vel.z = 0;
          hitWall = true;
          wallNormalX = 0;
          wallNormalZ = sign;
        }
      }
    }

    if (pos.y <= groundY) {
      pos.y = groundY;
      if (vel.y < 0) vel.y = 0;
      grounded = true;
    }

    return {
      grounded,
      groundY,
      hitWall,
      wallNormalX,
      wallNormalZ,
    };
  }

  /**
   * Finds nearest wall normal within wallCheckDist for wall-kick parkour.
   */
  public findNearbyWallNormal(pos: THREE.Vector3, checkDist = 1.25): THREE.Vector3 | null {
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      const baseY = b.baseY ?? 0;
      if (pos.y + 1.5 < baseY || pos.y > b.height - 0.3) continue;
      const hw = b.width * 0.5;
      const hd = b.depth * 0.5;
      const dx = pos.x - b.x;
      const dz = pos.z - b.z;
      const absX = Math.abs(dx);
      const absZ = Math.abs(dz);

      if (absX < hw + checkDist && absZ < hd + checkDist) {
        const distToX = absX - hw;
        const distToZ = absZ - hd;
        if (distToX >= distToZ) {
          return new THREE.Vector3(dx >= 0 ? 1 : -1, 0, 0);
        } else {
          return new THREE.Vector3(0, 0, dz >= 0 ? 1 : -1);
        }
      }
    }
    return null;
  }

  /**
   * Clips a desired third-person camera position against solid AABB buildings, area bounds,
   * and ground plane so the camera never clips inside walls or underground.
   */
  public clipCameraPosition(
    origin: THREE.Vector3,
    desired: THREE.Vector3,
    padding = 0.52,
  ): THREE.Vector3 {
    const dirX = desired.x - origin.x;
    const dirY = desired.y - origin.y;
    const dirZ = desired.z - origin.z;

    let minT = 1.0;

    // 1. Slab ray intersection against every solid AABB box
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      const minX = b.x - b.width * 0.5 - padding;
      const maxX = b.x + b.width * 0.5 + padding;
      const minY = (b.baseY ?? 0) - 0.1;
      const maxY = b.height + padding;
      const minZ = b.z - b.depth * 0.5 - padding;
      const maxZ = b.z + b.depth * 0.5 + padding;

      // Skip if ray origin starts inside this expanded box
      if (
        origin.x > minX &&
        origin.x < maxX &&
        origin.y > minY &&
        origin.y < maxY &&
        origin.z > minZ &&
        origin.z < maxZ
      ) {
        continue;
      }

      let tMin = 0.0;
      let tMax = minT;
      let hit = true;

      const slabs: [number, number, number, number][] = [
        [origin.x, dirX, minX, maxX],
        [origin.y, dirY, minY, maxY],
        [origin.z, dirZ, minZ, maxZ],
      ];

      for (let s = 0; s < 3; s++) {
        const [o, d, bMin, bMax] = slabs[s];
        if (Math.abs(d) < 1e-6) {
          if (o < bMin || o > bMax) {
            hit = false;
            break;
          }
        } else {
          let t1 = (bMin - o) / d;
          let t2 = (bMax - o) / d;
          if (t1 > t2) {
            const tmp = t1;
            t1 = t2;
            t2 = tmp;
          }
          tMin = Math.max(tMin, t1);
          tMax = Math.min(tMax, t2);
          if (tMin > tMax) {
            hit = false;
            break;
          }
        }
      }

      if (hit && tMin > 0.02 && tMin < minT) {
        minT = Math.max(0.18, tMin);
      }
    }

    // 2. Clamp against outer Tobari area bounds
    const maxBound = Math.max(12, this.halfBound - padding);
    const axisClamp = (o: number, d: number, limit: number): number => {
      if (d > 1e-6 && o + d * minT > limit) {
        return Math.max(0.18, (limit - o) / d);
      }
      if (d < -1e-6 && o + d * minT < -limit) {
        return Math.max(0.18, (-limit - o) / d);
      }
      return minT;
    };
    minT = axisClamp(origin.x, dirX, maxBound);
    minT = axisClamp(origin.z, dirZ, maxBound);

    const out = new THREE.Vector3(
      origin.x + dirX * minT,
      origin.y + dirY * minT,
      origin.z + dirZ * minT,
    );
    const floorY = this.getTerrainHeightAt(out.x, out.z) + 0.65;
    if (out.y < floorY) {
      out.y = floorY;
    }
    return out;
  }
}
