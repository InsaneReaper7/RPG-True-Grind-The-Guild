import {
  type DungeonConfig,
  type DungeonRoom,
  type GeneratedDungeon,
  type EnemySpawnDef,
  type BushSpawnDef,
  type GridPos,
  type HiddenFeature,
  type ChestTier,
  TileType
} from '../types/game.ts';
import { GameState } from '../systems/GameState.ts';
import { DataLoader } from './DataLoader.ts';
import { TutorialSystem } from '../systems/TutorialSystem.ts';

export class DungeonGenerator {
  /**
   * Deterministic Linear Congruential Generator (LCG) for seed-based dungeon generation
   */
  public static createRng(seed: number): () => number {
    let cur = seed;
    return () => {
      cur = (cur * 9301 + 49297) % 233280;
      return cur / 233280;
    };
  }

  /**
   * Generates a procedural dungeon with rooms, corridors, and populated entities
   * based on the provided configuration.
   * @param config DungeonConfig parameters
   * @param rng Optional custom RNG function returning [0, 1) for deterministic testing
   * @param options Optional generation options (e.g. isDiggingUnlocked, floorNumber, forceBoss)
   */
  public static generate(
    config: DungeonConfig,
    rng: () => number = Math.random,
    options?: {
      isDiggingUnlocked?: boolean;
      floorNumber?: number;
      currentFloorSeed?: number;
      seed?: number;
      forceBoss?: boolean;
      forceBossEnemyId?: string;
      isTutorialComplete?: boolean;
      grove?: { staffObtained: boolean; misses: number };
      puzzles?: boolean;
    }
  ): GeneratedDungeon {
    const width = config.mapWidth;
    const height = config.mapHeight;

    // 1. Initialize grid with all walls (1 = obstacle)
    const gridMatrix: number[][] = [];
    for (let y = 0; y < height; y++) {
      const row: number[] = new Array(width).fill(1);
      gridMatrix.push(row);
    }

    const randInt = (min: number, max: number): number => {
      return Math.floor(rng() * (max - min + 1)) + min;
    };

    const targetRoomCount = randInt(config.roomCount.min, config.roomCount.max);
    const rooms: DungeonRoom[] = [];
    const maxPlacementAttempts = 200;

    // 2. Place non-overlapping rooms with wall buffer
    for (let attempt = 0; attempt < maxPlacementAttempts && rooms.length < targetRoomCount; attempt++) {
      const rw = randInt(config.roomSize.minWidth, config.roomSize.maxWidth);
      const rh = randInt(config.roomSize.minHeight, config.roomSize.maxHeight);

      // Keep at least 2 tiles buffer from map borders
      const rx = randInt(2, width - rw - 3);
      const ry = randInt(2, height - rh - 3);

      // Buffer of 2 tiles between rooms so walls don't merge awkwardly
      const buffer = 2;
      let overlaps = false;
      for (const existing of rooms) {
        if (
          !(
            rx + rw + buffer <= existing.x ||
            existing.x + existing.width + buffer <= rx ||
            ry + rh + buffer <= existing.y ||
            existing.y + existing.height + buffer <= ry
          )
        ) {
          overlaps = true;
          break;
        }
      }

      if (!overlaps) {
        // Carve room floor (0 = walkable)
        for (let y = ry; y < ry + rh; y++) {
          for (let x = rx; x < rx + rw; x++) {
            gridMatrix[y][x] = 0;
          }
        }

        const newRoom: DungeonRoom = {
          id: rooms.length,
          x: rx,
          y: ry,
          width: rw,
          height: rh,
          centerX: Math.floor(rx + rw / 2),
          centerY: Math.floor(ry + rh / 2),
          type: 'light_combat' // placeholder, assigned later
        };
        rooms.push(newRoom);
      }
    }

    // Safety fallback: if fewer than 4 rooms were placed, force-place remaining rooms with 1-tile buffer
    if (rooms.length < 4) {
      for (let attempt = 0; attempt < 200 && rooms.length < 4; attempt++) {
        const rw = randInt(config.roomSize.minWidth, config.roomSize.maxWidth);
        const rh = randInt(config.roomSize.minHeight, config.roomSize.maxHeight);
        const rx = randInt(2, width - rw - 3);
        const ry = randInt(2, height - rh - 3);

        const buffer = 1;
        let overlaps = false;
        for (const existing of rooms) {
          if (
            !(
              rx + rw + buffer <= existing.x ||
              existing.x + existing.width + buffer <= rx ||
              ry + rh + buffer <= existing.y ||
              existing.y + existing.height + buffer <= ry
            )
          ) {
            overlaps = true;
            break;
          }
        }

        if (!overlaps) {
          for (let y = ry; y < ry + rh; y++) {
            for (let x = rx; x < rx + rw; x++) {
              gridMatrix[y][x] = 0;
            }
          }
          rooms.push({
            id: rooms.length,
            x: rx,
            y: ry,
            width: rw,
            height: rh,
            centerX: Math.floor(rx + rw / 2),
            centerY: Math.floor(ry + rh / 2),
            type: 'light_combat'
          });
        }
      }
    }

    // 3. Carve Corridors connecting all rooms
    const cWidth = Math.max(2, config.corridorWidth || 2);

    const carveCorridor = (x1: number, y1: number, x2: number, y2: number) => {
      const horizontalFirst = rng() < 0.5;

      const carveH = (startX: number, endX: number, fixedY: number) => {
        const minX = Math.min(startX, endX);
        const maxX = Math.max(startX, endX);
        for (let x = minX; x <= maxX; x++) {
          for (let w = 0; w < cWidth; w++) {
            const targetY = fixedY + w;
            if (targetY > 0 && targetY < height - 1 && x > 0 && x < width - 1) {
              gridMatrix[targetY][x] = 0;
            }
          }
        }
      };

      const carveV = (startY: number, endY: number, fixedX: number) => {
        const minY = Math.min(startY, endY);
        const maxY = Math.max(startY, endY);
        for (let y = minY; y <= maxY; y++) {
          for (let w = 0; w < cWidth; w++) {
            const targetX = fixedX + w;
            if (targetX > 0 && targetX < width - 1 && y > 0 && y < height - 1) {
              gridMatrix[y][targetX] = 0;
            }
          }
        }
      };

      // Carve full cWidth x cWidth corner block to eliminate diagonal notches at turns
      const carveCorner = (cornerX: number, cornerY: number) => {
        for (let wx = 0; wx < cWidth; wx++) {
          for (let wy = 0; wy < cWidth; wy++) {
            const tx = cornerX + wx;
            const ty = cornerY + wy;
            if (tx > 0 && tx < width - 1 && ty > 0 && ty < height - 1) {
              gridMatrix[ty][tx] = 0;
            }
          }
        }
      };

      if (horizontalFirst) {
        carveH(x1, x2, y1);
        carveV(y1, y2, x2);
        carveCorner(x2, y1);
      } else {
        carveV(y1, y2, x1);
        carveH(x1, x2, y2);
        carveCorner(x1, y2);
      }
    };

    // Chain connect rooms sequentially (room 0 -> 1 -> 2 -> ... -> N-1)
    for (let i = 0; i < rooms.length - 1; i++) {
      carveCorridor(rooms[i].centerX, rooms[i].centerY, rooms[i + 1].centerX, rooms[i + 1].centerY);
    }

    // Also connect the last room back to the first room for loop connectivity
    if (rooms.length > 2) {
      carveCorridor(
        rooms[rooms.length - 1].centerX,
        rooms[rooms.length - 1].centerY,
        rooms[0].centerX,
        rooms[0].centerY
      );
    }

    // Optional cross-connect: connect random pair of rooms for extra path variety
    if (rooms.length >= 5) {
      const idxA = randInt(1, Math.floor(rooms.length / 2));
      const idxB = randInt(Math.floor(rooms.length / 2) + 1, rooms.length - 1);
      carveCorridor(rooms[idxA].centerX, rooms[idxA].centerY, rooms[idxB].centerX, rooms[idxB].centerY);
    }

    // 4. Widen Room Doorways/Entrances along perimeters to minimum cWidth
    const widenRoomDoorways = () => {
      for (const r of rooms) {
        const widenWall = (isHoriz: boolean, fixedCoord: number, minVar: number, maxVar: number) => {
          let run = 0;
          let runStart = -1;
          for (let v = minVar; v <= maxVar; v++) {
            const x = isHoriz ? v : fixedCoord;
            const y = isHoriz ? fixedCoord : v;
            if (gridMatrix[y]?.[x] === 0) {
              if (run === 0) runStart = v;
              run++;
            } else {
              if (run > 0 && run < cWidth) {
                applyWiden(isHoriz, fixedCoord, runStart, run, minVar, maxVar);
              }
              run = 0;
            }
          }
          if (run > 0 && run < cWidth) {
            applyWiden(isHoriz, fixedCoord, runStart, run, minVar, maxVar);
          }
        };

        const applyWiden = (
          isHoriz: boolean,
          fixedCoord: number,
          runStart: number,
          runLen: number,
          minVar: number,
          maxVar: number
        ) => {
          const needed = cWidth - runLen;
          for (let step = 0; step < needed; step++) {
            let widenIdx = runStart + runLen + step;
            if (widenIdx > maxVar) {
              widenIdx = runStart - 1 - step;
            }
            if (widenIdx >= minVar && widenIdx <= maxVar) {
              const x = isHoriz ? widenIdx : fixedCoord;
              const y = isHoriz ? fixedCoord : widenIdx;
              if (y > 0 && y < height - 1 && x > 0 && x < width - 1) {
                gridMatrix[y][x] = 0;
              }
            }
          }
        };

        if (r.y - 1 >= 0) widenWall(true, r.y - 1, r.x, r.x + r.width - 1);
        if (r.y + r.height < height) widenWall(true, r.y + r.height, r.x, r.x + r.width - 1);
        if (r.x - 1 >= 0) widenWall(false, r.x - 1, r.y, r.y + r.height - 1);
        if (r.x + r.width < width) widenWall(false, r.x + r.width, r.y, r.y + r.height - 1);
      }
    };
    widenRoomDoorways();

    // 5. Connectivity Verification via BFS
    const verifyConnectivityAndRepair = () => {
      const visited = new Set<string>();
      const queue: GridPos[] = [{ x: rooms[0].centerX, y: rooms[0].centerY }];
      visited.add(`${rooms[0].centerX},${rooms[0].centerY}`);

      const dirs = [
        { x: 1, y: 0 },
        { x: -1, y: 0 },
        { x: 0, y: 1 },
        { x: 0, y: -1 }
      ];

      while (queue.length > 0) {
        const curr = queue.shift()!;
        for (const d of dirs) {
          const nx = curr.x + d.x;
          const ny = curr.y + d.y;
          if (nx > 0 && nx < width - 1 && ny > 0 && ny < height - 1 && gridMatrix[ny][nx] === 0) {
            const key = `${nx},${ny}`;
            if (!visited.has(key)) {
              visited.add(key);
              queue.push({ x: nx, y: ny });
            }
          }
        }
      }

      // Check if all room centers were visited
      let repaired = false;
      for (let i = 1; i < rooms.length; i++) {
        const key = `${rooms[i].centerX},${rooms[i].centerY}`;
        if (!visited.has(key)) {
          // Unconnected room detected: carve direct corridor to room 0
          carveCorridor(rooms[i].centerX, rooms[i].centerY, rooms[0].centerX, rooms[0].centerY);
          repaired = true;
        }
      }
      if (repaired) {
        widenRoomDoorways();
      }
    };
    verifyConnectivityAndRepair();

    // 5. Room Type Assignment
    // Room 0 is always Entrance Room
    rooms[0].type = 'entrance';
    const portalPos: GridPos = { x: rooms[0].centerX, y: rooms[0].centerY };

    // Milestone 34 / Rarity Correction & Milestone 40 Depth Scaling:
    // Determines if Boss room should spawn based on:
    // 1. Explicit override in options (e.g. forceBoss: true / false for tests)
    // 2. Guaranteed milestone interval (every 5th floor of the current run: floors 5, 10, 15...)
    // 3. Low-probability independent roll on non-milestone floors (scales with depth)
    const floorNumber = options?.floorNumber ?? (
      typeof GameState !== 'undefined' ? GameState.getInstance().getDungeonFloorCount() : 1
    );

    let shouldSpawnBossRoom = false;
    if (rooms.length >= 2) {
      if (options?.forceBoss !== undefined) {
        shouldSpawnBossRoom = options.forceBoss;
      } else {
        const milestoneInterval = config.bossMilestoneInterval ?? 5;
        const isMilestone = floorNumber > 0 && floorNumber % milestoneInterval === 0;

        let isTutorialComplete = options?.isTutorialComplete;
        if (isTutorialComplete === undefined) {
          try {
            isTutorialComplete = TutorialSystem.getInstance().getIsCompleted();
          } catch {
            isTutorialComplete = false;
          }
        }

        const currentRegion = config.regions?.find((r) => {
          const min = r.minFloor ?? 1;
          const max = r.maxFloor ?? Infinity;
          return floorNumber >= min && floorNumber <= max;
        });

        const regionFloorOffset = Math.max(0, floorNumber - (currentRegion?.minFloor ?? 1));
        const regionDepthOffset = (currentRegion?.depthScalingOffset ?? 0) + regionFloorOffset;

        const baseBossRandom = config.bossRandomChance ?? 0.02;
        const bossRandomPerFloor = config.depthScaling?.bossRandomChancePerFloor ?? 0;
        const maxBossRandom = config.depthScaling?.maxBossRandomChance ?? 0.05;
        const effectiveBossRandom = Math.min(maxBossRandom, baseBossRandom + regionDepthOffset * bossRandomPerFloor);

        // Director Mandate:
        // 1. NO random bosses in the Ancient Crypts (F1-5). Bone Warden appears ONLY on F5 milestone.
        // 2. NO random bosses while tutorial is incomplete, in ANY region.
        const canRollRandomBoss = isTutorialComplete && currentRegion?.id !== 'ancient_crypts';
        const isRandomBoss = canRollRandomBoss && (rng() < effectiveBossRandom);

        const allowsBoss = currentRegion ? currentRegion.bossEnemyId !== null : true;

        shouldSpawnBossRoom = (isMilestone || isRandomBoss) && (config.bossRoom ?? true) && allowsBoss;
      }
    }

    let bossRoomIdx = -1;
    if (shouldSpawnBossRoom) {
      let maxDist = -1;
      for (let i = 1; i < rooms.length; i++) {
        const dist = Math.hypot(rooms[i].centerX - rooms[0].centerX, rooms[i].centerY - rooms[0].centerY);
        if (dist > maxDist) {
          maxDist = dist;
          bossRoomIdx = i;
        }
      }
      if (bossRoomIdx !== -1) {
        rooms[bossRoomIdx].type = 'boss';
      }
    }

    // From remaining non-entrance, non-boss rooms, guarantee at least 1 Gathering, 1 Light Combat, 1 Heavy Combat
    const nonEntranceIndices: number[] = [];
    for (let i = 1; i < rooms.length; i++) {
      if (i !== bossRoomIdx) {
        nonEntranceIndices.push(i);
      }
    }

    // Shuffle non-entrance room indices
    for (let i = nonEntranceIndices.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const temp = nonEntranceIndices[i];
      nonEntranceIndices[i] = nonEntranceIndices[j];
      nonEntranceIndices[j] = temp;
    }

    // Guaranteed assignments
    if (nonEntranceIndices.length >= 3) {
      rooms[nonEntranceIndices[0]].type = 'gathering';
      rooms[nonEntranceIndices[1]].type = 'light_combat';
      rooms[nonEntranceIndices[2]].type = 'heavy_combat';
    } else {
      if (nonEntranceIndices[0] !== undefined) rooms[nonEntranceIndices[0]].type = 'gathering';
      if (nonEntranceIndices[1] !== undefined) rooms[nonEntranceIndices[1]].type = 'light_combat';
      if (nonEntranceIndices[2] !== undefined) rooms[nonEntranceIndices[2]].type = 'heavy_combat';
    }

    // Remaining rooms assigned by weighted randomness
    const gatheringWeight = config.roomTypes?.gathering?.weight ?? 25;
    const lightWeight = config.roomTypes?.light_combat?.weight ?? 45;
    const heavyWeight = config.roomTypes?.heavy_combat?.weight ?? 30;
    const totalWeight = gatheringWeight + lightWeight + heavyWeight;

    for (let i = 3; i < nonEntranceIndices.length; i++) {
      const roll = rng() * totalWeight;
      const rIdx = nonEntranceIndices[i];
      if (roll < gatheringWeight) {
        rooms[rIdx].type = 'gathering';
      } else if (roll < gatheringWeight + lightWeight) {
        rooms[rIdx].type = 'light_combat';
      } else {
        rooms[rIdx].type = 'heavy_combat';
      }
    }

    // 5b. Teleporter Crystal Placement (Milestone 40)
    // Deliberate design mandate:
    // - On Boss floors: crystal is placed inside the Boss chamber (Boss gates the exit / continuation).
    // - On non-Boss floors: crystal is placed in the room furthest from the entrance.
    let crystalRoomIdx = -1;
    if (bossRoomIdx !== -1) {
      crystalRoomIdx = bossRoomIdx;
    } else {
      let maxDist = -1;
      for (let i = 1; i < rooms.length; i++) {
        const dist = Math.hypot(rooms[i].centerX - rooms[0].centerX, rooms[i].centerY - rooms[0].centerY);
        if (dist > maxDist) {
          maxDist = dist;
          crystalRoomIdx = i;
        }
      }
    }
    if (crystalRoomIdx === -1 && rooms.length > 1) {
      crystalRoomIdx = rooms.length - 1;
    } else if (crystalRoomIdx === -1) {
      crystalRoomIdx = 0;
    }

    const cRoom = rooms[crystalRoomIdx];
    let crystalPos: GridPos = { x: cRoom.centerX, y: cRoom.centerY };
    if (cRoom.type === 'boss') {
      // Offset from Boss center so boss doesn't stand directly on top of crystal
      const candidateOffsets = [
        { x: 0, y: -2 },
        { x: 0, y: 2 },
        { x: 2, y: 0 },
        { x: -2, y: 0 },
        { x: 1, y: 1 },
        { x: -1, y: -1 }
      ];
      let placed = false;
      for (const off of candidateOffsets) {
        const cx = cRoom.centerX + off.x;
        const cy = cRoom.centerY + off.y;
        if (gridMatrix[cy]?.[cx] === 0) {
          crystalPos = { x: cx, y: cy };
          placed = true;
          break;
        }
      }
      if (!placed) {
        crystalPos = { x: cRoom.centerX, y: cRoom.centerY };
      }
    } else {
      if (gridMatrix[cRoom.centerY]?.[cRoom.centerX] === 0) {
        crystalPos = { x: cRoom.centerX, y: cRoom.centerY };
      } else {
        for (let y = cRoom.y; y < cRoom.y + cRoom.height; y++) {
          for (let x = cRoom.x; x < cRoom.x + cRoom.width; x++) {
            if (gridMatrix[y]?.[x] === 0) {
              crystalPos = { x, y };
              break;
            }
          }
          if (crystalPos.x !== cRoom.centerX || crystalPos.y !== cRoom.centerY) break;
        }
      }
    }

    // 5c. Milestone — Water Terrain Generation
    // Placed in eligible rooms (gathering, light_combat) before enemies and bushes
    // Subject to strict path, doorway clearance, and connectivity invariants
    const waterTiles: GridPos[] = [];
    const waterConfig = config.water;
    const isWaterEnabled = waterConfig?.enabled ?? true;

    if (isWaterEnabled && rooms.length >= 2) {
      const eligibleTypes = new Set(waterConfig?.eligibleRoomTypes ?? ['gathering', 'light_combat']);
      const chancePerRoom = waterConfig?.chancePerEligibleRoom ?? 0.6;
      const minPoolSize = waterConfig?.minPoolSize ?? 2;
      const maxPoolSize = waterConfig?.maxPoolSize ?? 5;

      for (let rIdx = 0; rIdx < rooms.length; rIdx++) {
        const room = rooms[rIdx];
        if (room.type === 'entrance' || room.type === 'boss') continue;
        if (!eligibleTypes.has(room.type)) continue;
        if (room.width < 5 || room.height < 5) continue;

        // Derive deterministic local PRNG for water terrain generation in this room
        // based on room geometry and topology so:
        // 1. Water generation is 100% deterministic given room layout
        // 2. Identical seeds across non-boss floors produce byte-identical grid matrices
        // 3. Sequential multi-floor simulations do not have their main RNG stream perturbed
        let roomWaterSeed = (
          (room.x * 1009) ^
          (room.y * 2017) ^
          (room.width * 3001) ^
          (room.height * 4003) ^
          (rIdx * 5009)
        ) >>> 0;
        const waterRng = () => {
          roomWaterSeed = (roomWaterSeed * 9301 + 49297) % 233280;
          return roomWaterSeed / 233280;
        };

        // Roll probability for this eligible room
        if (waterRng() >= chancePerRoom) continue;

        // 1. Identify all doorway perimeter threshold tiles for this room
        // A doorway tile is a walkable tile (0) inside the room that is orthogonally adjacent to an outside tile with value 0
        const doorwayTiles: GridPos[] = [];
        for (let y = room.y; y < room.y + room.height; y++) {
          for (let x = room.x; x < room.x + room.width; x++) {
            if (gridMatrix[y]?.[x] === 0) {
              const hasExternalWalkableNeighbor =
                (x === room.x && gridMatrix[y]?.[x - 1] === 0) ||
                (x === room.x + room.width - 1 && gridMatrix[y]?.[x + 1] === 0) ||
                (y === room.y && gridMatrix[y - 1]?.[x] === 0) ||
                (y === room.y + room.height - 1 && gridMatrix[y + 1]?.[x] === 0);
              if (hasExternalWalkableNeighbor) {
                doorwayTiles.push({ x, y });
              }
            }
          }
        }

        // 2. Identify candidate interior tiles
        // Must maintain at least 1-tile clearance from any doorway tile (Chebyshev distance >= 2)
        // Must not be room center (room.centerX, room.centerY)
        // Must not be crystalPos or adjacent to crystalPos
        // Must not be portalPos
        const isDoorwayBuffer = (tx: number, ty: number): boolean => {
          for (const d of doorwayTiles) {
            if (Math.abs(tx - d.x) <= 1 && Math.abs(ty - d.y) <= 1) {
              return true;
            }
          }
          return false;
        };

        const isProtectedTile = (tx: number, ty: number): boolean => {
          if (tx === portalPos.x && ty === portalPos.y) return true;
          if (tx === crystalPos.x && ty === crystalPos.y) return true;
          if (Math.abs(tx - crystalPos.x) <= 1 && Math.abs(ty - crystalPos.y) <= 1) return true;
          if (tx === room.centerX && ty === room.centerY) return true;
          return isDoorwayBuffer(tx, ty);
        };

        const candidateInterior: GridPos[] = [];
        for (let y = room.y + 1; y <= room.y + room.height - 2; y++) {
          for (let x = room.x + 1; x <= room.x + room.width - 2; x++) {
            if (gridMatrix[y]?.[x] === 0 && !isProtectedTile(x, y)) {
              candidateInterior.push({ x, y });
            }
          }
        }

        if (candidateInterior.length === 0) continue;

        // Shuffle candidate interior tiles
        for (let i = candidateInterior.length - 1; i > 0; i--) {
          const j = Math.floor(waterRng() * (i + 1));
          const tmp = candidateInterior[i];
          candidateInterior[i] = candidateInterior[j];
          candidateInterior[j] = tmp;
        }

        // Desired pool size
        const targetPoolSize = Math.min(
          candidateInterior.length,
          Math.floor(waterRng() * (maxPoolSize - minPoolSize + 1)) + minPoolSize
        );

        // Grow contiguous pool starting from seed tile
        let bestPool: GridPos[] | null = null;
        for (const seedTile of candidateInterior) {
          const pool: GridPos[] = [seedTile];
          const poolSet = new Set<string>([`${seedTile.x},${seedTile.y}`]);
          const frontier: GridPos[] = [seedTile];

          while (frontier.length > 0 && pool.length < targetPoolSize) {
            const curr = frontier.shift()!;
            const neighbors = [
              { x: curr.x + 1, y: curr.y },
              { x: curr.x - 1, y: curr.y },
              { x: curr.x, y: curr.y + 1 },
              { x: curr.x, y: curr.y - 1 }
            ];
            // Shuffle neighbor exploration
            for (let i = neighbors.length - 1; i > 0; i--) {
              const j = Math.floor(waterRng() * (i + 1));
              const t = neighbors[i];
              neighbors[i] = neighbors[j];
              neighbors[j] = t;
            }

            for (const n of neighbors) {
              const k = `${n.x},${n.y}`;
              if (
                !poolSet.has(k) &&
                n.x >= room.x + 1 && n.x <= room.x + room.width - 2 &&
                n.y >= room.y + 1 && n.y <= room.y + room.height - 2 &&
                gridMatrix[n.y]?.[n.x] === 0 &&
                !isProtectedTile(n.x, n.y)
              ) {
                poolSet.add(k);
                pool.push(n);
                frontier.push(n);
                if (pool.length >= targetPoolSize) break;
              }
            }
          }

          if (pool.length < minPoolSize) continue;

          // 3. Validation Check: Intra-Room Door-to-Door and Center Traversal
          // Temporarily mark candidate pool as water (TileType.WATER = 2)
          for (const p of pool) {
            gridMatrix[p.y][p.x] = TileType.WATER;
          }

          let isValid = true;

          // A. Check that all water tiles have at least one adjacent walkable floor tile in the room
          for (const p of pool) {
            const adjDirs = [
              { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 },
              { x: 1, y: 1 }, { x: -1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: -1 }
            ];
            const hasWalkableBank = adjDirs.some((d) => {
              const ax = p.x + d.x;
              const ay = p.y + d.y;
              return ax >= room.x && ax < room.x + room.width &&
                     ay >= room.y && ay < room.y + room.height &&
                     gridMatrix[ay]?.[ax] === 0;
            });
            if (!hasWalkableBank) {
              isValid = false;
              break;
            }
          }

          // B. Check intra-room door-to-door connectivity and center reachability
          if (isValid) {
            const startPos = doorwayTiles.length > 0 ? doorwayTiles[0] : { x: room.centerX, y: room.centerY };
            const localVisited = new Set<string>();
            const q: GridPos[] = [startPos];
            localVisited.add(`${startPos.x},${startPos.y}`);

            const cardinalDirs = [
              { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }
            ];

            while (q.length > 0) {
              const curr = q.shift()!;
              for (const d of cardinalDirs) {
                const nx = curr.x + d.x;
                const ny = curr.y + d.y;
                if (
                  nx >= room.x && nx < room.x + room.width &&
                  ny >= room.y && ny < room.y + room.height &&
                  gridMatrix[ny]?.[nx] === 0
                ) {
                  const key = `${nx},${ny}`;
                  if (!localVisited.has(key)) {
                    localVisited.add(key);
                    q.push({ x: nx, y: ny });
                  }
                }
              }
            }

            // Every doorway must be visited
            for (const d of doorwayTiles) {
              if (!localVisited.has(`${d.x},${d.y}`)) {
                isValid = false;
                break;
              }
            }

            // Room center must be visited
            if (!localVisited.has(`${room.centerX},${room.centerY}`)) {
              isValid = false;
            }

            // Crystal must be visited if in this room
            if (crystalPos.x >= room.x && crystalPos.x < room.x + room.width &&
                crystalPos.y >= room.y && crystalPos.y < room.y + room.height) {
              if (!localVisited.has(`${crystalPos.x},${crystalPos.y}`)) {
                isValid = false;
              }
            }
          }

          // C. Global Connectivity Verification: Ensure full dungeon connectivity from portalPos
          if (isValid) {
            const gVisited = new Set<string>();
            const gQueue: GridPos[] = [{ x: portalPos.x, y: portalPos.y }];
            gVisited.add(`${portalPos.x},${portalPos.y}`);
            const cardinalDirs = [
              { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 }
            ];

            while (gQueue.length > 0) {
              const curr = gQueue.shift()!;
              for (const d of cardinalDirs) {
                const nx = curr.x + d.x;
                const ny = curr.y + d.y;
                if (
                  nx >= 0 && nx < width &&
                  ny >= 0 && ny < height &&
                  gridMatrix[ny]?.[nx] === 0
                ) {
                  const key = `${nx},${ny}`;
                  if (!gVisited.has(key)) {
                    gVisited.add(key);
                    gQueue.push({ x: nx, y: ny });
                  }
                }
              }
            }

            for (const r of rooms) {
              if (!gVisited.has(`${r.centerX},${r.centerY}`)) {
                isValid = false;
                break;
              }
            }
            if (!gVisited.has(`${crystalPos.x},${crystalPos.y}`)) {
              isValid = false;
            }
          }

          if (isValid) {
            bestPool = pool;
            break;
          } else {
            // Revert temporary water assignment
            for (const p of pool) {
              gridMatrix[p.y][p.x] = 0;
            }
          }
        }

        if (bestPool) {
          for (const p of bestPool) {
            waterTiles.push(p);
          }
        }
      }
    }

    // 6. Populate Rooms with Enemies and Bushes
    const enemySpawns: EnemySpawnDef[] = [];
    const bushSpawns: BushSpawnDef[] = [];

    const currentRegion = config.regions?.find((r) => {
      const min = r.minFloor ?? 1;
      const max = r.maxFloor ?? Infinity;
      return floorNumber >= min && floorNumber <= max;
    });

    let band = 1;
    if (currentRegion?.id === 'abyssal_depths') band = 2;
    else if (currentRegion?.id === 'infernal_caldera') band = 3;
    else if (currentRegion?.id === 'glacial_caverns') band = 4;
    else band = 1;

    const regionEnemyPool = currentRegion?.enemyPool && currentRegion.enemyPool.length > 0
      ? currentRegion.enemyPool
      : null;
    const fallbackEnemyPool = config.enemyPool && config.enemyPool.length > 0
      ? config.enemyPool
      : ['wolf', 'goblin', 'skeleton', 'undead'];

    const pickRegularEnemy = (): string => {
      if (regionEnemyPool) {
        const totalWeight = regionEnemyPool.reduce((sum, e) => sum + (e.weight || 1), 0);
        let roll = rng() * totalWeight;
        for (const entry of regionEnemyPool) {
          const w = entry.weight || 1;
          if (roll < w) return entry.enemyId;
          roll -= w;
        }
        return regionEnemyPool[0].enemyId;
      }
      return fallbackEnemyPool[Math.floor(rng() * fallbackEnemyPool.length)];
    };

    for (let rIdx = 0; rIdx < rooms.length; rIdx++) {
      const room = rooms[rIdx];

      // Collect interior walkable tiles (leaving 1 tile border from walls where possible)
      const interiorTiles: GridPos[] = [];
      const xStart = room.width > 3 ? room.x + 1 : room.x;
      const xEnd = room.width > 3 ? room.x + room.width - 2 : room.x + room.width - 1;
      const yStart = room.height > 3 ? room.y + 1 : room.y;
      const yEnd = room.height > 3 ? room.y + room.height - 2 : room.y + room.height - 1;

      for (let y = yStart; y <= yEnd; y++) {
        for (let x = xStart; x <= xEnd; x++) {
          if (gridMatrix[y]?.[x] === 0) {
            // Do not spawn on entrance portal or teleporter crystal
            if (rIdx === 0 && x === portalPos.x && y === portalPos.y) {
              continue;
            }
            if (x === crystalPos.x && y === crystalPos.y) {
              continue;
            }
            interiorTiles.push({ x, y });
          }
        }
      }

      // Shuffle interior tiles
      for (let i = interiorTiles.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const temp = interiorTiles[i];
        interiorTiles[i] = interiorTiles[j];
        interiorTiles[j] = temp;
      }

      if (room.type === 'boss') {
        // Milestone 34 & Second Boss Enemy: Dedicated Boss Encounter Room - Spawn exactly 1 Boss at room center
        let bossId = options?.forceBossEnemyId;
        if (!bossId) {
          if (currentRegion?.bossEnemyId) {
            bossId = currentRegion.bossEnemyId;
          } else if (config.bossPool && config.bossPool.length > 0) {
            bossId = config.bossPool[Math.floor(rng() * config.bossPool.length)];
          } else {
            bossId = config.bossEnemyId || 'abyssal_colossus';
          }
        }

        enemySpawns.push({
          enemyId: bossId,
          x: room.centerX,
          y: room.centerY,
          roomIndex: rIdx
        });
        // 0 bushes spawned in Boss chamber
      } else if (room.type !== 'entrance') {
        const roomConfig = config.roomTypes?.[room.type as keyof typeof config.roomTypes];
        let tileIdx = 0;

        // Enemies
        const [minE, maxE] = roomConfig?.enemiesRange ?? (
          room.type === 'light_combat' ? [1, 2] : room.type === 'heavy_combat' ? [3, 5] : [0, 0]
        );
        const enemyCount = Math.min(Math.max(0, interiorTiles.length - tileIdx), randInt(minE, maxE));

        // Rarity Correction & Milestone 40 Depth Scaling: In Heavy Combat rooms, roll for rare Epic or Elite champions
        let specialEnemyId: string | null = null;
        if (room.type === 'heavy_combat') {
          const regionEpicId = currentRegion !== undefined ? currentRegion.epicEnemyId : config.epicEnemyId;
          const regionEliteId = currentRegion !== undefined ? currentRegion.eliteEnemyId : config.eliteEnemyId;

          const regionFloorOffset = Math.max(0, floorNumber - (currentRegion?.minFloor ?? 1));
          const regionDepthOffset = (currentRegion?.depthScalingOffset ?? 0) + regionFloorOffset;

          const baseEpicChance = config.epicChance ?? 0.05;
          const epicPerFloor = config.depthScaling?.epicChancePerFloor ?? 0;
          const maxEpic = config.depthScaling?.maxEpicChance ?? 0.20;
          const effectiveEpicChance = Math.min(maxEpic, baseEpicChance + regionDepthOffset * epicPerFloor);

          const baseEliteChance = config.eliteChance ?? 0.12;
          const elitePerFloor = config.depthScaling?.eliteChancePerFloor ?? 0;
          const maxElite = config.depthScaling?.maxEliteChance ?? 0.35;
          const effectiveEliteChance = Math.min(maxElite, baseEliteChance + regionDepthOffset * elitePerFloor);

          if (regionEpicId && rng() < effectiveEpicChance) {
            specialEnemyId = regionEpicId;
          } else if (regionEliteId && rng() < effectiveEliteChance) {
            specialEnemyId = regionEliteId;
          }
        }

        for (let i = 0; i < enemyCount; i++) {
          const enemyId = (i === 0 && specialEnemyId)
            ? specialEnemyId
            : pickRegularEnemy();
          enemySpawns.push({
            enemyId,
            x: interiorTiles[tileIdx].x,
            y: interiorTiles[tileIdx].y,
            roomIndex: rIdx
          });
          tileIdx++;
        }

        // Gathering Nodes (Foraging Bushes, Woodcutting Trees, Mining Rocks)
        const [minB, maxB] = roomConfig?.bushesRange ?? (
          room.type === 'gathering' ? [2, 4] : room.type === 'light_combat' ? [1, 3] : room.type === 'heavy_combat' ? [2, 5] : [0, 0]
        );
        const nodeTypes = ['foraging_bush', 'woodcutting_tree', 'mining_rock', 'stone_outcrop'];
        const vegetableNodeChance = (config as any).vegetableNodeChance ?? 0.10;
        const bushCount = Math.min(Math.max(0, interiorTiles.length - tileIdx), randInt(minB, maxB));
        let roomTreeCount = 0;
        for (let i = 0; i < bushCount; i++) {
          const isRareVegetable = rng() < vegetableNodeChance;
          const nodeTypeId = isRareVegetable ? 'vegetable_node' : nodeTypes[(rIdx + i) % nodeTypes.length];
          if (nodeTypeId === 'woodcutting_tree') {
            roomTreeCount++;
          }
          bushSpawns.push({
            x: interiorTiles[tileIdx].x,
            y: interiorTiles[tileIdx].y,
            roomIndex: rIdx,
            nodeTypeId
          });
          tileIdx++;
        }

        // Ancient Crypts (F1-5): Add ~50% bonus tree nodes without altering foraging bush (herbs) or mining rock (ore) counts
        const isEarlyWoodBonus = currentRegion?.id === 'ancient_crypts';
        if (isEarlyWoodBonus && roomTreeCount > 0) {
          // Exactly 1 bonus tree per 2 baseline trees (e.g. 1 tree -> 50% chance for +1; 2 trees -> +1 guaranteed; 3 trees -> 1 + 50% for 2nd)
          const bonusTrees = Math.floor(roomTreeCount / 2) + ((roomTreeCount % 2 === 1 && rng() < 0.50) ? 1 : 0);
          for (let b = 0; b < bonusTrees; b++) {
            if (tileIdx < interiorTiles.length) {
              bushSpawns.push({
                x: interiorTiles[tileIdx].x,
                y: interiorTiles[tileIdx].y,
                roomIndex: rIdx,
                nodeTypeId: 'woodcutting_tree'
              });
              tileIdx++;
            }
          }
        }
      }
      // 'entrance' room: 0 bushes, 0 enemies
    }

    // Milestone 8 Part A: Gathering Room Critter Spawn (25% chance, 50/50 cave_goat / crypt_fowl)
    const tamingConfig = DataLoader.getInstance().getTamingConfig();
    const critterChance = tamingConfig.critterSpawn?.chance ?? 0.25;
    const critters = tamingConfig.critterSpawn?.critters ?? ['cave_goat', 'crypt_fowl'];
    for (let rIdx = 0; rIdx < rooms.length; rIdx++) {
      const room = rooms[rIdx];
      if (room.type === 'gathering' && rng() < critterChance) {
        const occupied = new Set([
          ...enemySpawns.filter(e => e.roomIndex === rIdx).map(e => `${e.x},${e.y}`),
          ...bushSpawns.filter(b => b.roomIndex === rIdx).map(b => `${b.x},${b.y}`)
        ]);
        const available: { x: number; y: number }[] = [];
        for (let y = room.y + 1; y < room.y + room.height - 1; y++) {
          for (let x = room.x + 1; x < room.x + room.width - 1; x++) {
            if (!occupied.has(`${x},${y}`) && gridMatrix[y]?.[x] === 0) {
              available.push({ x, y });
            }
          }
        }
        if (available.length > 0) {
          const critterId = critters[Math.floor(rng() * critters.length)];
          const tile = available[Math.floor(rng() * available.length)];
          enemySpawns.push({
            enemyId: critterId,
            x: tile.x,
            y: tile.y,
            roomIndex: rIdx
          });
        }
      }
    }

    // Milestone — Digging: Procedural Dig Spots Placed in Additive Post-Generation Pass
    const isDiggingUnlocked = options?.isDiggingUnlocked ?? (
      typeof GameState !== 'undefined' ? GameState.getInstance().isDiggingUnlocked() : false
    );

    if (isDiggingUnlocked) {
      // Seed the dig pass from the floor seed (with deterministic layout fallback if not provided)
      const floorSeed = options?.currentFloorSeed ?? options?.seed ?? (
        (portalPos.x * 73856093) ^
        (portalPos.y * 19349663) ^
        (crystalPos.x * 83492791) ^
        (crystalPos.y * 23456789) ^
        (rooms.length * 39334273)
      ) >>> 0;

      // Deterministic PRNG derived from floor seed + fixed salt.
      // Strictly does NOT consume the shared dungeon RNG stream.
      let digSeed = (floorSeed ^ 0x9E3779B9) >>> 0;
      const digRng = () => {
        digSeed = (digSeed * 9301 + 49297) % 233280;
        return digSeed / 233280;
      };

      // Identify doorway tiles for clearance checks
      const doorwayTiles = new Set<string>();
      for (const r of rooms) {
        for (let y = r.y; y < r.y + r.height; y++) {
          for (let x = r.x; x < r.x + r.width; x++) {
            if (gridMatrix[y]?.[x] === 0 || gridMatrix[y]?.[x] === TileType.WATER) {
              const hasExternalWalkable =
                (x === r.x && gridMatrix[y]?.[x - 1] === 0) ||
                (x === r.x + r.width - 1 && gridMatrix[y]?.[x + 1] === 0) ||
                (y === r.y && gridMatrix[y - 1]?.[x] === 0) ||
                (y === r.y + r.height - 1 && gridMatrix[y + 1]?.[x] === 0);
              if (hasExternalWalkable) {
                doorwayTiles.add(`${x},${y}`);
              }
            }
          }
        }
      }

      // Existing occupied tile set
      const occupiedTiles = new Set<string>();
      occupiedTiles.add(`${portalPos.x},${portalPos.y}`);
      occupiedTiles.add(`${crystalPos.x},${crystalPos.y}`);
      for (const e of enemySpawns) {
        occupiedTiles.add(`${e.x},${e.y}`);
      }
      for (const b of bushSpawns) {
        occupiedTiles.add(`${b.x},${b.y}`);
      }
      for (const wt of waterTiles) {
        occupiedTiles.add(`${wt.x},${wt.y}`);
      }

      // Eligible rooms: not entrance, not boss
      const eligibleRooms = rooms.filter(r => r.type !== 'entrance' && r.type !== 'boss');

      // Target count: strictly 2 to 3 dig spots per floor
      const targetCount = 2 + Math.floor(digRng() * 2);

      interface CandidateTile {
        x: number;
        y: number;
        roomIndex: number;
      }

      const roomCandidates = new Map<number, CandidateTile[]>();
      for (const room of eligibleRooms) {
        const candidates: CandidateTile[] = [];
        for (let y = room.y + 1; y <= room.y + room.height - 2; y++) {
          for (let x = room.x + 1; x <= room.x + room.width - 2; x++) {
            if (gridMatrix[y]?.[x] !== 0) continue;
            if (x === room.centerX && y === room.centerY) continue;
            const key = `${x},${y}`;
            if (occupiedTiles.has(key)) continue;

            // Check doorway clearance (>= 1-tile clearance from any doorway tile)
            let tooCloseToDoor = false;
            for (const dKey of doorwayTiles) {
              const commaIdx = dKey.indexOf(',');
              const dx = Number(dKey.slice(0, commaIdx));
              const dy = Number(dKey.slice(commaIdx + 1));
              if (Math.abs(x - dx) <= 1 && Math.abs(y - dy) <= 1) {
                tooCloseToDoor = true;
                break;
              }
            }
            if (tooCloseToDoor) continue;

            candidates.push({ x, y, roomIndex: room.id });
          }
        }
        if (candidates.length > 0) {
          roomCandidates.set(room.id, candidates);
        }
      }

      // Distribute dig spots across eligible rooms
      const candidateRoomIds = Array.from(roomCandidates.keys());
      for (let i = candidateRoomIds.length - 1; i > 0; i--) {
        const j = Math.floor(digRng() * (i + 1));
        [candidateRoomIds[i], candidateRoomIds[j]] = [candidateRoomIds[j], candidateRoomIds[i]];
      }

      let placedCount = 0;
      // First pass: pick 1 spot per room
      for (const rId of candidateRoomIds) {
        if (placedCount >= targetCount) break;
        const candidates = roomCandidates.get(rId)!;
        const available = candidates.filter(c => !occupiedTiles.has(`${c.x},${c.y}`));
        if (available.length > 0) {
          const pickIdx = Math.floor(digRng() * available.length);
          const picked = available[pickIdx];
          bushSpawns.push({
            x: picked.x,
            y: picked.y,
            roomIndex: picked.roomIndex,
            nodeTypeId: 'dig_spot'
          });
          occupiedTiles.add(`${picked.x},${picked.y}`);
          placedCount++;
        }
      }

      // Second pass: if targetCount not yet met, pick from remaining candidates across rooms
      if (placedCount < targetCount) {
        const allRemaining: CandidateTile[] = [];
        for (const rId of candidateRoomIds) {
          const candidates = roomCandidates.get(rId)!;
          for (const c of candidates) {
            if (!occupiedTiles.has(`${c.x},${c.y}`)) {
              allRemaining.push(c);
            }
          }
        }
        while (placedCount < targetCount && allRemaining.length > 0) {
          const pickIdx = Math.floor(digRng() * allRemaining.length);
          const picked = allRemaining.splice(pickIdx, 1)[0];
          bushSpawns.push({
            x: picked.x,
            y: picked.y,
            roomIndex: picked.roomIndex,
            nodeTypeId: 'dig_spot'
          });
          occupiedTiles.add(`${picked.x},${picked.y}`);
          placedCount++;
        }
      }
    }

    // 7. Elemental Enemy Spawn (Milestone: Magical Crafting - GDD §8.1)
    // - Appears on every floor of every band, at a low chance (50% per floor)
    // - Extra enemy added to one random combat room (never replaces core or carry-over)
    // - Never in entrance, gathering, or boss rooms
    // - ZERO spawns while tutorial is incomplete
    let isTutorialComplete = options?.isTutorialComplete;
    if (isTutorialComplete === undefined) {
      try {
        isTutorialComplete = TutorialSystem.getInstance().getIsCompleted();
      } catch {
        isTutorialComplete = false;
      }
    }

    if (isTutorialComplete) {
      const elementalRng = options?.seed !== undefined
        ? DungeonGenerator.createRng(options.seed * 31 + 1013)
        : rng;
      const elementalRoll = elementalRng();
      if (elementalRoll < 0.50) {
        const bandFavoured: Record<number, string[]> = {
          1: ['holy', 'dark'],
          2: ['arcane', 'water', 'earth'],
          3: ['fire', 'lightning'],
          4: ['ice', 'wind']
        };
        const allSchools = ['fire', 'water', 'ice', 'earth', 'nature', 'lightning', 'wind', 'holy', 'dark', 'arcane'];
        const favoured = bandFavoured[band] || bandFavoured[1];

        let chosenSchool = '';
        const schoolRoll = elementalRng();
        if (schoolRoll < 0.50) {
          chosenSchool = favoured[Math.floor(elementalRng() * favoured.length)];
        } else if (schoolRoll < 0.62) {
          // Director Decision: Nature has a fixed 12% share of elemental rolls across all bands
          chosenSchool = 'nature';
        } else {
          // Remaining 38% spread pool distributed across non-nature schools
          const spreadPool = allSchools.filter((s) => s !== 'nature');
          chosenSchool = spreadPool[Math.floor(elementalRng() * spreadPool.length)];
        }

        // Disabled schools (gap schools: water, earth, nature, wind) are treated as NO SPAWN (null roll)
        const isSchoolEnabled = DataLoader.getInstance().isElementalSchoolEnabled(chosenSchool);
        if (isSchoolEnabled) {
          const combatRooms = rooms.filter(r => r.type === 'light_combat' || r.type === 'heavy_combat');
          if (combatRooms.length > 0) {
            const chosenRoom = combatRooms[Math.floor(elementalRng() * combatRooms.length)];
            const occupiedTiles = new Set<string>();
            occupiedTiles.add(`${portalPos.x},${portalPos.y}`);
            occupiedTiles.add(`${crystalPos.x},${crystalPos.y}`);
            for (const e of enemySpawns) {
              occupiedTiles.add(`${e.x},${e.y}`);
            }
            for (const b of bushSpawns) {
              occupiedTiles.add(`${b.x},${b.y}`);
            }
            for (const wt of waterTiles) {
              occupiedTiles.add(`${wt.x},${wt.y}`);
            }

            const candidateTiles: GridPos[] = [];
            for (let y = chosenRoom.y + 1; y <= chosenRoom.y + chosenRoom.height - 2; y++) {
              for (let x = chosenRoom.x + 1; x <= chosenRoom.x + chosenRoom.width - 2; x++) {
                if (gridMatrix[y]?.[x] === 0 && !occupiedTiles.has(`${x},${y}`)) {
                  candidateTiles.push({ x, y });
                }
              }
            }
            if (candidateTiles.length > 0) {
              const picked = candidateTiles[Math.floor(elementalRng() * candidateTiles.length)];
              enemySpawns.push({
                enemyId: `${chosenSchool}_elemental`,
                x: picked.x,
                y: picked.y,
                roomIndex: chosenRoom.id
              });
              occupiedTiles.add(`${picked.x},${picked.y}`);
            }
          }
        }
      }
    }

    // 8. Overgrown Grove Event (Pure: reads options.grove, returns overgrownGrove & groveEligible)
    let overgrownGrove: { roomIndex: number; treantPos: GridPos } | null = null;
    const floorNum = options?.floorNumber ?? 1;
    const groveEligible = Boolean(isTutorialComplete && floorNum >= 3);
    const groveOpts = options?.grove ?? { staffObtained: true, misses: 0 };

    if (groveEligible) {
      const groveSeed = options?.seed ?? options?.currentFloorSeed;
      const groveRng = groveSeed !== undefined
        ? DungeonGenerator.createRng(groveSeed * 37 + 2029)
        : rng;
      const groveRoll = groveRng();
      const shouldSpawnGrove = groveRoll < 0.06 || (!groveOpts.staffObtained && groveOpts.misses >= 15);

      if (shouldSpawnGrove) {
        const eligibleRooms = rooms.filter(
          (r) => r.id !== 0 && r.type !== 'entrance' && r.id !== crystalRoomIdx && r.type !== 'boss'
        );
        const gatheringCandidates = eligibleRooms.filter((r) => r.type === 'gathering');
        const lightCombatCandidates = eligibleRooms.filter((r) => r.type === 'light_combat');
        const candidatePool = gatheringCandidates.length > 0 ? gatheringCandidates : lightCombatCandidates;

        if (candidatePool.length > 0) {
          const chosenRoom = candidatePool[Math.floor(groveRng() * candidatePool.length)];

          // Remove all other enemy spawns in the converted room
          for (let i = enemySpawns.length - 1; i >= 0; i--) {
            if (enemySpawns[i].roomIndex === chosenRoom.id) {
              enemySpawns.splice(i, 1);
            }
          }

          const occupiedTiles = new Set<string>();
          occupiedTiles.add(`${portalPos.x},${portalPos.y}`);
          occupiedTiles.add(`${crystalPos.x},${crystalPos.y}`);
          for (const e of enemySpawns) {
            occupiedTiles.add(`${e.x},${e.y}`);
          }
          for (const wt of waterTiles) {
            occupiedTiles.add(`${wt.x},${wt.y}`);
          }

          // Relocate any bush sitting on the room centre so the Ancient Treant stands at room centre
          const treantPos: GridPos = { x: chosenRoom.centerX, y: chosenRoom.centerY };
          occupiedTiles.add(`${treantPos.x},${treantPos.y}`);

          const centerBush = bushSpawns.find(
            (b) => b.roomIndex === chosenRoom.id && b.x === treantPos.x && b.y === treantPos.y
          );
          for (const b of bushSpawns) {
            if (b !== centerBush) {
              occupiedTiles.add(`${b.x},${b.y}`);
            }
          }

          // Collect open interior tiles in the chosen room
          const candidateTiles: GridPos[] = [];
          const xStart = chosenRoom.width > 3 ? chosenRoom.x + 1 : chosenRoom.x;
          const xEnd = chosenRoom.width > 3 ? chosenRoom.x + chosenRoom.width - 2 : chosenRoom.x + chosenRoom.width - 1;
          const yStart = chosenRoom.height > 3 ? chosenRoom.y + 1 : chosenRoom.y;
          const yEnd = chosenRoom.height > 3 ? chosenRoom.y + chosenRoom.height - 2 : chosenRoom.y + chosenRoom.height - 1;
          for (let y = yStart; y <= yEnd; y++) {
            for (let x = xStart; x <= xEnd; x++) {
              if (gridMatrix[y]?.[x] === 0 && !occupiedTiles.has(`${x},${y}`)) {
                candidateTiles.push({ x, y });
              }
            }
          }

          // Deterministically shuffle candidateTiles with groveRng
          for (let i = candidateTiles.length - 1; i > 0; i--) {
            const j = Math.floor(groveRng() * (i + 1));
            const tmp = candidateTiles[i];
            candidateTiles[i] = candidateTiles[j];
            candidateTiles[j] = tmp;
          }

          let tileCursor = 0;
          if (centerBush && tileCursor < candidateTiles.length) {
            centerBush.x = candidateTiles[tileCursor].x;
            centerBush.y = candidateTiles[tileCursor].y;
            tileCursor++;
          }

          // 1 Ancient Treant in the room centre
          enemySpawns.push({
            enemyId: 'ancient_treant',
            x: treantPos.x,
            y: treantPos.y,
            roomIndex: chosenRoom.id
          });

          // 2 Nature Elementals with normal band stats
          for (let n = 0; n < 2; n++) {
            if (tileCursor < candidateTiles.length) {
              enemySpawns.push({
                enemyId: 'nature_elemental',
                x: candidateTiles[tileCursor].x,
                y: candidateTiles[tileCursor].y,
                roomIndex: chosenRoom.id
              });
              tileCursor++;
            }
          }

          // +3 foraging bushes on top of the room's normal count
          for (let b = 0; b < 3; b++) {
            if (tileCursor < candidateTiles.length) {
              bushSpawns.push({
                x: candidateTiles[tileCursor].x,
                y: candidateTiles[tileCursor].y,
                roomIndex: chosenRoom.id,
                nodeTypeId: 'foraging_bush'
              });
              tileCursor++;
            }
          }

          overgrownGrove = {
            roomIndex: chosenRoom.id,
            treantPos
          };
        }
      }
    }

    // 9. Hidden Caches Pass (Pure: reads options, returns hiddenCaches)
    const hiddenCaches: { x: number; y: number; roomIndex: number }[] = [];
    const cachesEligible = Boolean(isTutorialComplete && floorNum >= 2 && isDiggingUnlocked);

    if (cachesEligible) {
      const cacheSeed = options?.seed ?? options?.currentFloorSeed;
      const cacheRng = cacheSeed !== undefined
        ? DungeonGenerator.createRng(cacheSeed * 43 + 3079)
        : rng;

      const cacheCount = 1 + (cacheRng() < 0.5 ? 1 : 0);

      // Exclude entrance, crystal room, boss room, and Overgrown Grove room
      const excludedRoomIds = new Set<number>();
      excludedRoomIds.add(0);
      excludedRoomIds.add(crystalRoomIdx);
      if (overgrownGrove) {
        excludedRoomIds.add(overgrownGrove.roomIndex);
      }

      const eligibleRooms = rooms.filter(
        (r) => !excludedRoomIds.has(r.id) && r.type !== 'entrance' && r.type !== 'boss'
      );

      // Build occupied tiles set
      const occupiedTiles = new Set<string>();
      occupiedTiles.add(`${portalPos.x},${portalPos.y}`);
      occupiedTiles.add(`${crystalPos.x},${crystalPos.y}`);
      for (const e of enemySpawns) {
        occupiedTiles.add(`${e.x},${e.y}`);
      }
      for (const b of bushSpawns) {
        occupiedTiles.add(`${b.x},${b.y}`);
      }
      for (const wt of waterTiles) {
        occupiedTiles.add(`${wt.x},${wt.y}`);
      }

      // Deterministically shuffle eligible rooms using cacheRng
      const shuffledRooms = [...eligibleRooms];
      for (let i = shuffledRooms.length - 1; i > 0; i--) {
        const j = Math.floor(cacheRng() * (i + 1));
        const tmp = shuffledRooms[i];
        shuffledRooms[i] = shuffledRooms[j];
        shuffledRooms[j] = tmp;
      }

      const usedRoomIds = new Set<number>();

      for (const room of shuffledRooms) {
        if (hiddenCaches.length >= cacheCount) break;
        if (usedRoomIds.has(room.id)) continue;

        // Collect interior walkable tiles (leaving border where room is large enough)
        const xStart = room.width > 3 ? room.x + 1 : room.x;
        const xEnd = room.width > 3 ? room.x + room.width - 2 : room.x + room.width - 1;
        const yStart = room.height > 3 ? room.y + 1 : room.y;
        const yEnd = room.height > 3 ? room.y + room.height - 2 : room.y + room.height - 1;

        const candidateTiles: GridPos[] = [];
        for (let y = yStart; y <= yEnd; y++) {
          for (let x = xStart; x <= xEnd; x++) {
            if (gridMatrix[y]?.[x] === 0 && !occupiedTiles.has(`${x},${y}`)) {
              candidateTiles.push({ x, y });
            }
          }
        }

        if (candidateTiles.length > 0) {
          // Deterministically shuffle candidate tiles with cacheRng
          for (let i = candidateTiles.length - 1; i > 0; i--) {
            const j = Math.floor(cacheRng() * (i + 1));
            const tmp = candidateTiles[i];
            candidateTiles[i] = candidateTiles[j];
            candidateTiles[j] = tmp;
          }

          const picked = candidateTiles[0];
          hiddenCaches.push({
            x: picked.x,
            y: picked.y,
            roomIndex: room.id
          });
          occupiedTiles.add(`${picked.x},${picked.y}`);
          usedRoomIds.add(room.id);
        }
      }
    }

    // 10. Puzzles & Vaults Pass (Pure: uses dedicated puzzleRng seeded floorSeed * 59 + 4127)
    const hiddenFeatures: HiddenFeature[] = hiddenCaches.map((c, idx) => ({
      id: `cache_${idx}`,
      kind: 'cache',
      x: c.x,
      y: c.y,
      roomIndex: c.roomIndex,
      stepReveal: true
    }));

    const puzzlesEnabled = options?.puzzles !== false;
    if (puzzlesEnabled && isTutorialComplete) {
      const puzzleSeed = options?.seed ?? options?.currentFloorSeed ?? 1;
      const puzzleRng = DungeonGenerator.createRng(puzzleSeed * 59 + 4127);
      const puzzleConfig = DataLoader.getInstance().getPuzzleConfig();

      const shuffleWithPuzzleRng = <T>(arr: T[]): T[] => {
        const copy = [...arr];
        for (let i = copy.length - 1; i > 0; i--) {
          const j = Math.floor(puzzleRng() * (i + 1));
          const tmp = copy[i];
          copy[i] = copy[j];
          copy[j] = tmp;
        }
        return copy;
      };

      const pickRegularEnemyWithPuzzleRng = (): string => {
        if (regionEnemyPool) {
          const totalWeight = regionEnemyPool.reduce((sum, e) => sum + (e.weight || 1), 0);
          let roll = puzzleRng() * totalWeight;
          for (const entry of regionEnemyPool) {
            const w = entry.weight || 1;
            if (roll < w) return entry.enemyId;
            roll -= w;
          }
          return regionEnemyPool[0].enemyId;
        }
        return fallbackEnemyPool[Math.floor(puzzleRng() * fallbackEnemyPool.length)];
      };

      const allOccupied = new Set<string>();
      allOccupied.add(`${portalPos.x},${portalPos.y}`);
      allOccupied.add(`${crystalPos.x},${crystalPos.y}`);
      for (const e of enemySpawns) allOccupied.add(`${e.x},${e.y}`);
      for (const b of bushSpawns) allOccupied.add(`${b.x},${b.y}`);
      for (const wt of waterTiles) allOccupied.add(`${wt.x},${wt.y}`);
      for (const c of hiddenCaches) allOccupied.add(`${c.x},${c.y}`);
      if (overgrownGrove?.treantPos) {
        allOccupied.add(`${overgrownGrove.treantPos.x},${overgrownGrove.treantPos.y}`);
      }

      const getFreeInteriorTiles = (room: DungeonRoom): GridPos[] => {
        const xStart = room.width > 3 ? room.x + 1 : room.x;
        const xEnd = room.width > 3 ? room.x + room.width - 2 : room.x + room.width - 1;
        const yStart = room.height > 3 ? room.y + 1 : room.y;
        const yEnd = room.height > 3 ? room.y + room.height - 2 : room.y + room.height - 1;
        const tiles: GridPos[] = [];
        for (let y = yStart; y <= yEnd; y++) {
          for (let x = xStart; x <= xEnd; x++) {
            if (gridMatrix[y]?.[x] === 0 && !allOccupied.has(`${x},${y}`)) {
              tiles.push({ x, y });
            }
          }
        }
        if (tiles.length === 0) {
          for (let y = room.y; y < room.y + room.height; y++) {
            for (let x = room.x; x < room.x + room.width; x++) {
              if (gridMatrix[y]?.[x] === 0 && !allOccupied.has(`${x},${y}`)) {
                tiles.push({ x, y });
              }
            }
          }
        }
        return shuffleWithPuzzleRng(tiles);
      };

      const cacheRoomIds = new Set(hiddenCaches.map(c => c.roomIndex));
      let vaultRoom: DungeonRoom | null = null;

      // 10a. Secret Vault Room & Secret Doors
      if (floorNumber >= puzzleConfig.vault.minFloor && puzzleRng() < puzzleConfig.vault.chancePerFloor) {
        const vaultCandidates = shuffleWithPuzzleRng(
          rooms.filter(r =>
            (r.type === 'gathering' || r.type === 'light_combat' || r.type === 'heavy_combat') &&
            r.id !== 0 &&
            r.id !== crystalRoomIdx &&
            r.id !== overgrownGrove?.roomIndex &&
            !cacheRoomIds.has(r.id)
          )
        );

        for (const candidate of vaultCandidates) {
          const doorways: GridPos[] = [];
          const seenDoor = new Set<string>();
          const pushDoorIfValid = (dx: number, dy: number) => {
            const key = `${dx},${dy}`;
            if (!seenDoor.has(key) && gridMatrix[dy]?.[dx] === 0) {
              seenDoor.add(key);
              doorways.push({ x: dx, y: dy });
            }
          };

          for (let y = candidate.y; y < candidate.y + candidate.height; y++) {
            pushDoorIfValid(candidate.x - 1, y);
            pushDoorIfValid(candidate.x + candidate.width, y);
          }
          for (let x = candidate.x; x < candidate.x + candidate.width; x++) {
            pushDoorIfValid(x, candidate.y - 1);
            pushDoorIfValid(x, candidate.y + candidate.height);
          }

          if (doorways.length === 0) continue;
          // Change 4: Reject if any doorway tile holds an existing spawn, node, dig spot, cache, portal, or crystal
          if (doorways.some(d => allOccupied.has(`${d.x},${d.y}`))) continue;

          // Seal check: BFS from portalPos with candidate room + doorways blocked
          const blocked = new Set<string>(seenDoor);
          for (let y = candidate.y; y < candidate.y + candidate.height; y++) {
            for (let x = candidate.x; x < candidate.x + candidate.width; x++) {
              blocked.add(`${x},${y}`);
            }
          }

          const startKey = `${portalPos.x},${portalPos.y}`;
          if (blocked.has(startKey)) continue;

          const visited = new Set<string>([startKey]);
          const queue: GridPos[] = [{ x: portalPos.x, y: portalPos.y }];
          let head = 0;
          while (head < queue.length) {
            const cur = queue[head++];
            const dirs = [
              { x: cur.x + 1, y: cur.y },
              { x: cur.x - 1, y: cur.y },
              { x: cur.x, y: cur.y + 1 },
              { x: cur.x, y: cur.y - 1 }
            ];
            for (const n of dirs) {
              if (n.x < 0 || n.x >= width || n.y < 0 || n.y >= height) continue;
              const nKey = `${n.x},${n.y}`;
              if (visited.has(nKey) || blocked.has(nKey)) continue;
              if (gridMatrix[n.y]?.[n.x] === 0) {
                visited.add(nKey);
                queue.push(n);
              }
            }
          }

          if (!visited.has(`${crystalPos.x},${crystalPos.y}`)) continue;

          let allOtherRoomsReachable = true;
          for (const r of rooms) {
            if (r.id === candidate.id) continue;
            let roomReachable = false;
            for (let y = r.y; y < r.y + r.height && !roomReachable; y++) {
              for (let x = r.x; x < r.x + r.width; x++) {
                if (visited.has(`${x},${y}`)) {
                  roomReachable = true;
                  break;
                }
              }
            }
            if (!roomReachable) {
              allOtherRoomsReachable = false;
              break;
            }
          }
          if (!allOtherRoomsReachable) continue;

          // Candidate passed seal check!
          vaultRoom = candidate;
          const vaultFeatureId = 'vault_door';
          for (const d of doorways) {
            gridMatrix[d.y][d.x] = 1;
            allOccupied.add(`${d.x},${d.y}`);
          }

          hiddenFeatures.push({
            id: vaultFeatureId,
            kind: 'secret_door',
            x: doorways[0].x,
            y: doorways[0].y,
            roomIndex: vaultRoom.id,
            tiles: doorways,
            stepReveal: false,
            data: { opened: false, vaultRoomId: vaultRoom.id }
          });

          const freeTiles = getFreeInteriorTiles(vaultRoom);
          let tilePtr = 0;

          if (vaultRoom.type === 'light_combat' || vaultRoom.type === 'heavy_combat') {
            const existingEnemies = enemySpawns.filter(e => e.roomIndex === vaultRoom!.id);
            for (const e of existingEnemies) {
              e.vaultFeatureId = vaultFeatureId;
            }
            const targetCount = existingEnemies.length * puzzleConfig.vault.enemyMultiplier;
            const extraCount = Math.max(0, targetCount - existingEnemies.length);
            // Change 3: Region elite only, no fallback to config.eliteEnemyId
            const regionEliteId = currentRegion?.eliteEnemyId ?? null;
            let hasElite = Boolean(regionEliteId && existingEnemies.some(e => e.enemyId === regionEliteId));

            if (regionEliteId && !hasElite && extraCount === 0 && existingEnemies.length > 0) {
              existingEnemies[0].enemyId = regionEliteId;
              hasElite = true;
            }

            for (let i = 0; i < extraCount && tilePtr < freeTiles.length; i++) {
              const pos = freeTiles[tilePtr++];
              let enemyId: string;
              if (regionEliteId && !hasElite) {
                enemyId = regionEliteId;
                hasElite = true;
              } else {
                enemyId = pickRegularEnemyWithPuzzleRng();
              }
              enemySpawns.push({
                enemyId,
                x: pos.x,
                y: pos.y,
                roomIndex: vaultRoom.id,
                vaultFeatureId
              });
              allOccupied.add(`${pos.x},${pos.y}`);
            }
          } else if (vaultRoom.type === 'gathering') {
            const existingNodes = bushSpawns.filter(b => b.roomIndex === vaultRoom!.id);
            const targetCount = existingNodes.length * puzzleConfig.vault.nodeMultiplier;
            const extraCount = Math.max(0, targetCount - existingNodes.length);
            const nodeTypes = ['foraging_bush', 'woodcutting_tree', 'mining_rock', 'stone_outcrop'];
            for (let i = 0; i < extraCount && tilePtr < freeTiles.length; i++) {
              const pos = freeTiles[tilePtr++];
              const nodeTypeId = nodeTypes[Math.floor(puzzleRng() * nodeTypes.length)];
              bushSpawns.push({
                x: pos.x,
                y: pos.y,
                roomIndex: vaultRoom.id,
                nodeTypeId
              });
              allOccupied.add(`${pos.x},${pos.y}`);
            }
          }

          // Vault Sturdy locked chest (never trapped)
          if (tilePtr < freeTiles.length) {
            const chestPos = freeTiles[tilePtr++];
            allOccupied.add(`${chestPos.x},${chestPos.y}`);
            hiddenFeatures.push({
              id: 'vault_chest',
              kind: 'locked_chest',
              x: chestPos.x,
              y: chestPos.y,
              roomIndex: vaultRoom.id,
              stepReveal: true,
              data: {
                tier: 'sturdy' as ChestTier,
                trapped: false,
                trapType: null,
                trapSpotted: false,
                trapDisarmed: false,
                trapTriggered: false,
                opened: false,
                jammed: false,
                isVaultChest: true
              }
            });
          }

          // Hidden Lever in a different non-entrance, non-boss room
          const leverRooms = shuffleWithPuzzleRng(
            rooms.filter(r =>
              r.type !== 'entrance' &&
              r.type !== 'boss' &&
              r.id !== vaultRoom!.id &&
              r.id !== overgrownGrove?.roomIndex
            )
          );
          for (const lr of leverRooms) {
            const lTiles = getFreeInteriorTiles(lr);
            if (lTiles.length > 0) {
              const lPos = lTiles[0];
              allOccupied.add(`${lPos.x},${lPos.y}`);
              hiddenFeatures.push({
                id: 'vault_lever',
                kind: 'lever',
                x: lPos.x,
                y: lPos.y,
                roomIndex: lr.id,
                stepReveal: true,
                data: {
                  pulled: false,
                  targetVaultId: vaultFeatureId
                }
              });
              break;
            }
          }

          break;
        }
      }

      // 10b. Locked & Trapped Chests
      const bandCfg = puzzleConfig.chest.tierWeightsByFloorBand.find(b => floorNumber <= b.maxFloor)
        ?? puzzleConfig.chest.tierWeightsByFloorBand[puzzleConfig.chest.tierWeightsByFloorBand.length - 1];

      const rollChestTier = (): ChestTier => {
        const total = bandCfg.simple + bandCfg.sturdy + bandCfg.masterwork;
        let r = puzzleRng() * total;
        if (r < bandCfg.simple) return 'simple';
        r -= bandCfg.simple;
        if (r < bandCfg.sturdy) return 'sturdy';
        return 'masterwork';
      };

      if (floorNumber >= puzzleConfig.chest.minFloor) {
        for (let slot = 0; slot < puzzleConfig.chest.maxPerFloor; slot++) {
          if (puzzleRng() >= puzzleConfig.chest.chancePerSlot) continue;
          const chestRooms = shuffleWithPuzzleRng(
            rooms.filter(r =>
              r.type !== 'entrance' &&
              r.type !== 'boss' &&
              r.id !== vaultRoom?.id &&
              r.id !== overgrownGrove?.roomIndex
            )
          );
          for (const cr of chestRooms) {
            const cTiles = getFreeInteriorTiles(cr);
            if (cTiles.length === 0) continue;
            const cPos = cTiles[0];
            allOccupied.add(`${cPos.x},${cPos.y}`);
            const tier = rollChestTier();
            const trapped = puzzleRng() < puzzleConfig.chest.trapChance;
            const trapTypes = puzzleConfig.trap.types;
            const trapType = trapped && trapTypes.length > 0
              ? trapTypes[Math.floor(puzzleRng() * trapTypes.length)]
              : null;
            hiddenFeatures.push({
              id: `chest_${slot}`,
              kind: 'locked_chest',
              x: cPos.x,
              y: cPos.y,
              roomIndex: cr.id,
              stepReveal: true,
              data: {
                tier,
                trapped,
                trapType,
                trapSpotted: false,
                trapDisarmed: false,
                trapTriggered: false,
                opened: false,
                jammed: false,
                isVaultChest: false
              }
            });
            break;
          }
        }
      }

      // 10c. Part B Puzzles (strictly after all Part A puzzleRng draws)
      const partBEligibleRooms = rooms.filter(r =>
        r.id !== 0 &&
        r.type !== 'boss' &&
        r.id !== vaultRoom?.id &&
        r.id !== overgrownGrove?.roomIndex
      );

      // 10c-1. Nine-Tile Picture Puzzle
      if (floorNumber >= puzzleConfig.tilePuzzle.minFloor && puzzleRng() < puzzleConfig.tilePuzzle.chancePerFloor) {
        const tpRooms = shuffleWithPuzzleRng(partBEligibleRooms);
        for (const r of tpRooms) {
          const tiles = getFreeInteriorTiles(r);
          if (tiles.length === 0) continue;
          const pos = tiles[0];
          allOccupied.add(`${pos.x},${pos.y}`);
          const pictureIds = ['guild_crest', 'sun_mountains', 'ancient_tree', 'dragon_head'];
          const pictureId = pictureIds[Math.floor(puzzleRng() * pictureIds.length)];
          const rotations: number[] = [];
          for (let i = 0; i < 9; i++) {
            rotations.push(Math.floor(puzzleRng() * 4));
          }
          while (rotations.filter(rot => rot !== 0).length < puzzleConfig.tilePuzzle.minScrambledTiles) {
            const zeroIndices = rotations.map((rot, idx) => (rot === 0 ? idx : -1)).filter(idx => idx !== -1);
            if (zeroIndices.length === 0) break;
            const pickIdx = zeroIndices[Math.floor(puzzleRng() * zeroIndices.length)];
            rotations[pickIdx] = 1 + Math.floor(puzzleRng() * 3);
          }
          const par = rotations.reduce((sum, k) => sum + Math.min(k, 4 - k), 0);
          hiddenFeatures.push({
            id: 'tile_puzzle_0',
            kind: 'tile_puzzle',
            x: pos.x,
            y: pos.y,
            roomIndex: r.id,
            stepReveal: true,
            data: { pictureId, rotations, par, moves: 0, solved: false }
          });
          break;
        }
      }

      // 10c-2. Rune Altar + Inscription (different rooms)
      if (floorNumber >= puzzleConfig.runeAltar.minFloor && puzzleRng() < puzzleConfig.runeAltar.chancePerFloor) {
        const raRooms = shuffleWithPuzzleRng(partBEligibleRooms);
        let altarRoom: DungeonRoom | null = null;
        let altarPos: GridPos | null = null;
        let inscRoom: DungeonRoom | null = null;
        let inscPos: GridPos | null = null;

        for (const r of raRooms) {
          const tiles = getFreeInteriorTiles(r);
          if (tiles.length === 0) continue;
          if (!altarRoom) {
            altarRoom = r;
            altarPos = tiles[0];
          } else if (r.id !== altarRoom.id) {
            inscRoom = r;
            inscPos = tiles[0];
            break;
          }
        }

        if (altarRoom && altarPos && inscRoom && inscPos) {
          allOccupied.add(`${altarPos.x},${altarPos.y}`);
          allOccupied.add(`${inscPos.x},${inscPos.y}`);
          const glyphs = ['☀', '☾', '🔥', '🌊', '🍃', '⚡'];
          const seqCfg = puzzleConfig.runeAltar.sequenceLengthByFloor.find(b => floorNumber <= b.maxFloor)
            ?? puzzleConfig.runeAltar.sequenceLengthByFloor[puzzleConfig.runeAltar.sequenceLengthByFloor.length - 1];
          const sequence: string[] = [];
          for (let i = 0; i < seqCfg.length; i++) {
            sequence.push(glyphs[Math.floor(puzzleRng() * glyphs.length)]);
          }
          hiddenFeatures.push({
            id: 'rune_altar_0',
            kind: 'rune_altar',
            x: altarPos.x,
            y: altarPos.y,
            roomIndex: altarRoom.id,
            stepReveal: true,
            data: {
              sequence,
              solved: false,
              broken: false,
              wrongCount: 0,
              lockoutUntilMs: 0,
              notesRead: false
            }
          });
          hiddenFeatures.push({
            id: 'rune_inscription_0',
            kind: 'inscription',
            x: inscPos.x,
            y: inscPos.y,
            roomIndex: inscRoom.id,
            stepReveal: true,
            data: {
              sequence,
              targetAltarId: 'rune_altar_0',
              read: false
            }
          });
        }
      }

      // 10c-3. Collapsed Passage (cracked_wall)
      if (floorNumber >= puzzleConfig.crackedWall.minFloor && puzzleRng() < puzzleConfig.crackedWall.chancePerFloor) {
        const minLen = puzzleConfig.crackedWall.tunnelLengthMin;
        const maxLen = puzzleConfig.crackedWall.tunnelLengthMax;
        const tunnelLen = minLen + Math.floor(puzzleRng() * (maxLen - minLen + 1));
        const cwRooms = shuffleWithPuzzleRng(partBEligibleRooms);

        let placedWall = false;
        for (const r of cwRooms) {
          if (placedWall) break;
          const edgeCandidates: Array<{ wx: number; wy: number; dx: number; dy: number; rx: number; ry: number }> = [];
          for (let y = r.y; y < r.y + r.height; y++) {
            if (gridMatrix[y]?.[r.x] === 0) edgeCandidates.push({ wx: r.x - 1, wy: y, dx: -1, dy: 0, rx: r.x, ry: y });
            if (gridMatrix[y]?.[r.x + r.width - 1] === 0) edgeCandidates.push({ wx: r.x + r.width, wy: y, dx: 1, dy: 0, rx: r.x + r.width - 1, ry: y });
          }
          for (let x = r.x; x < r.x + r.width; x++) {
            if (gridMatrix[r.y]?.[x] === 0) edgeCandidates.push({ wx: x, wy: r.y - 1, dx: 0, dy: -1, rx: x, ry: r.y });
            if (gridMatrix[r.y + r.height - 1]?.[x] === 0) edgeCandidates.push({ wx: x, wy: r.y + r.height, dx: 0, dy: 1, rx: x, ry: r.y + r.height - 1 });
          }

          for (const cand of shuffleWithPuzzleRng(edgeCandidates)) {
            const tunnelTiles: GridPos[] = [];
            for (let i = 0; i < tunnelLen; i++) {
              tunnelTiles.push({ x: cand.wx + i * cand.dx, y: cand.wy + i * cand.dy });
            }
            const cx = cand.wx + (tunnelLen + 1) * cand.dx;
            const cy = cand.wy + (tunnelLen + 1) * cand.dy;
            const alcoveTiles: GridPos[] = [];
            for (let ay = cy - 1; ay <= cy + 1; ay++) {
              for (let ax = cx - 1; ax <= cx + 1; ax++) {
                alcoveTiles.push({ x: ax, y: ay });
              }
            }

            const allPassage = [...tunnelTiles, ...alcoveTiles];
            let valid = true;
            for (let idx = 0; idx < allPassage.length && valid; idx++) {
              const t = allPassage[idx];
              if (t.x <= 0 || t.x >= width - 1 || t.y <= 0 || t.y >= height - 1) {
                valid = false;
                break;
              }
              if (gridMatrix[t.y]?.[t.x] !== 1 || allOccupied.has(`${t.x},${t.y}`)) {
                valid = false;
                break;
              }
              const ortho = [
                { x: t.x + 1, y: t.y },
                { x: t.x - 1, y: t.y },
                { x: t.x, y: t.y + 1 },
                { x: t.x, y: t.y - 1 }
              ];
              for (const n of ortho) {
                if (gridMatrix[n.y]?.[n.x] === 0) {
                  // Only tunnelTiles[0] may touch (cand.rx, cand.ry)
                  if (!(idx === 0 && n.x === cand.rx && n.y === cand.ry)) {
                    valid = false;
                    break;
                  }
                }
              }
            }

            if (valid) {
              const chestTier = rollChestTier();
              const chestTrapped = puzzleRng() < puzzleConfig.chest.trapChance;
              const trapTypes = puzzleConfig.trap.types;
              const chestTrapType = chestTrapped && trapTypes.length > 0
                ? trapTypes[Math.floor(puzzleRng() * trapTypes.length)]
                : null;
              allOccupied.add(`${tunnelTiles[0].x},${tunnelTiles[0].y}`);
              hiddenFeatures.push({
                id: 'cracked_wall_0',
                kind: 'cracked_wall',
                x: tunnelTiles[0].x,
                y: tunnelTiles[0].y,
                roomIndex: r.id,
                stepReveal: false,
                data: {
                  tunnelTiles,
                  alcoveTiles,
                  broken: false,
                  chestTier,
                  chestTrapped,
                  chestTrapType
                }
              });
              placedWall = true;
              break;
            }
          }
        }
      }
    }

    return {
      width,
      height,
      gridMatrix,
      rooms,
      portalPos,
      crystalPos,
      enemySpawns,
      bushSpawns,
      waterTiles,
      seed: options?.seed,
      band,
      overgrownGrove,
      groveEligible,
      hiddenCaches,
      hiddenFeatures,
      crystalRoomIdx
    };
  }
}
