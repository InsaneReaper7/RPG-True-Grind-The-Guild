import type Phaser from 'phaser';
import { Entity } from '../entities/Entity.ts';
import { Player } from '../entities/Player.ts';
import { Enemy } from '../entities/Enemy.ts';
import { BeastCompanion } from '../entities/BeastCompanion.ts';
import { Pathfinder } from '../utils/Pathfinder.ts';
import { ProgressionSystem } from './ProgressionSystem.ts';
import { DataLoader } from '../utils/DataLoader.ts';
import type { GridPos, WeaponDef, ArmorDef, PassiveImbuementDef, PassiveImbuementProcDef, EnemyDef, SkillDef } from '../types/game.ts';
import { HiddenSkillSystem, type CombatContext, type CounterattackResult } from './HiddenSkillSystem.ts';
import { GameState } from './GameState.ts';
import { SkillSystem } from './SkillSystem.ts';
import { EventLog } from './EventLog.ts';
import { CookingSystem } from './CookingSystem.ts';
import { createPassiveRng } from '../utils/rng.ts';

export class CombatSystem {
  public static readonly DEBUG_AI: boolean = false;
  public static activeInstance: CombatSystem | null = null;

  private scene: Phaser.Scene;
  public party: Player[];
  public enemies: Enemy[];
  private pathfinder: Pathfinder;
  private onEnemyDeathCallback?: (enemy: Enemy) => void;
  private lastCombatTimeMs: number = 0;
  private lastPassiveTickTimeMs: number = 0;
  private enemyTargets: Map<Enemy, Player | BeastCompanion> = new Map();
  public beastCompanions: BeastCompanion[] = [];
  private casterRegrowthTargets: Map<string, Entity> = new Map();
  public skillSystem: SkillSystem;

  private wasInCombat: boolean = false;
  private materialLootRng?: () => number;
  private cookingLootRng?: () => number;
  public static createPassiveRng = createPassiveRng;
  private luckRng: () => number = CombatSystem.createPassiveRng(0x7f4a7c15);
  private combatPassiveRng: () => number = CombatSystem.createPassiveRng(0x9e3779b9);
  private statusRng: () => number = CombatSystem.createPassiveRng(0x85ebca6b);
  private recipeDropRng: () => number = CombatSystem.createPassiveRng(0x517cc1b7);
  private stealthRng: () => number = CombatSystem.createPassiveRng(0x3c6ef372);
  private stealthGrowthTimerMs: number = 0;
  private enableCookingDrops: boolean = true;
  private combatStartTimeMs: number = 0;
  private damageDealtByMember: Map<string, number> = new Map();
  private damageTakenByMember: Map<string, number> = new Map();
  private biggestHitTaken: { amount: number; memberName: string; source: string } | null = null;

  constructor(
    scene: Phaser.Scene,
    playerOrParty: Player | Player[],
    enemies: Enemy[],
    pathfinder?: Pathfinder,
    _progressionSystem?: ProgressionSystem,
    onEnemyDeath?: (enemy: Enemy) => void
  ) {
    CombatSystem.activeInstance = this;
    // Consolidated damage listener (Fix #8): active instance check, damage summary, Hidden break, tame cancel
    Entity.damageListener = (victim: Entity, amountLost: number, source?: Entity | string) => {
      if (CombatSystem.activeInstance !== this) return;
      this.recordDamageEvent(victim, amountLost, source);

      // Hidden break: source is a party member -> remove statuses with breaksOnDamageDealt
      if (source && typeof source !== 'string' && (this.party.includes(source as Player) || (source as any).isPartyMember)) {
        for (const [id, activeEffect] of Array.from(source.activeStatusEffects.entries())) {
          if (activeEffect.def?.breaksOnDamageDealt) {
            source.removeStatusEffect(id);
          }
        }
      }

      // Tame & Puzzle cancel/modal close: victim is a party member
      if (victim && (this.party.includes(victim as Player) || (victim as any).isPartyMember)) {
        const sc = (this.scene as any) || (victim as any).scene;
        if (sc && typeof sc.cancelTameChannelOnDamage === 'function') {
          sc.cancelTameChannelOnDamage(victim);
        }
        if (sc && typeof sc.onPartyMemberDamagedForPuzzles === 'function') {
          sc.onPartyMemberDamagedForPuzzles(victim);
        }
      }
    };
    this.scene = scene;
    this.party = Array.isArray(playerOrParty) ? playerOrParty : (playerOrParty ? [playerOrParty] : []);
    this.enemies = enemies || [];
    this.pathfinder = pathfinder ?? (scene as any)?.pathfinder;
    this.onEnemyDeathCallback = onEnemyDeath;
    this.skillSystem = new SkillSystem(this);
  }

  public cleanupRemovedEnemy(enemy: Enemy): void {
    this.enemyTargets.delete(enemy);
    for (const member of this.party) {
      if (member.targetEntity === enemy) {
        member.clearTarget();
      }
    }
    if (this.beastCompanions) {
      for (const beast of this.beastCompanions) {
        if (beast.targetEntity === enemy) {
          beast.clearTarget();
        }
      }
    }
  }

  public get player(): Player {
    return this.party[0];
  }

  public get progressionSystem(): ProgressionSystem {
    return this.party[0]?.progression;
  }

  public setMaterialLootRng(rng: (() => number) | undefined): void {
    this.materialLootRng = rng;
  }

  public setCookingLootRng(rng: (() => number) | undefined): void {
    this.cookingLootRng = rng;
  }

  public setLuckRng(rng: (() => number) | undefined): void {
    this.luckRng = rng ?? CombatSystem.createPassiveRng(0x7f4a7c15);
  }

  public getLuckRng(): () => number {
    return this.luckRng;
  }

  public setCombatPassiveRng(rng: (() => number) | undefined): void {
    this.combatPassiveRng = rng ?? CombatSystem.createPassiveRng(0x9e3779b9);
  }

  public getCombatPassiveRng(): () => number {
    return this.combatPassiveRng;
  }

  public setStatusRng(rng: (() => number) | undefined): void {
    this.statusRng = rng ?? CombatSystem.createPassiveRng(0x85ebca6b);
  }

  public getStatusRng(): () => number {
    return this.statusRng;
  }

  public setRecipeDropRng(rng: (() => number) | undefined): void {
    this.recipeDropRng = rng ?? CombatSystem.createPassiveRng(0x517cc1b7);
  }

  public getRecipeDropRng(): () => number {
    return this.recipeDropRng;
  }

  public setStealthRng(rng: (() => number) | undefined): void {
    this.stealthRng = rng ?? CombatSystem.createPassiveRng(0x3c6ef372);
  }

  public getStealthRng(): () => number {
    return this.stealthRng;
  }

  public setEnableCookingDrops(enabled: boolean): void {
    this.enableCookingDrops = enabled;
  }

  public setParty(party: Player[]): void {
    this.party = party;
  }

  public setEnemies(enemies: Enemy[]): void {
    this.enemies = enemies;
  }

  public addPartyMember(member: Player): void {
    if (!this.party.includes(member)) {
      this.party.push(member);
    }
  }

  public getParty(): Player[] {
    return [...this.party];
  }

  public setBeastCompanions(beasts: BeastCompanion[]): void {
    this.beastCompanions = beasts;
  }

  public isEnemySealedInVault(enemy: Enemy): boolean {
    if (!enemy?.vaultFeatureId) return false;
    const s = this.scene as any;
    return Boolean(s && typeof s.isVaultClosed === 'function' && s.isVaultClosed(enemy.vaultFeatureId));
  }

  public getEnemyTargetCandidates(): (Player | BeastCompanion)[] {
    const candidates: (Player | BeastCompanion)[] = this.party.filter(
      (m) => m.state !== 'dead' && m.state !== 'downed'
    );
    if (this.beastCompanions) {
      for (const b of this.beastCompanions) {
        if (b.state !== 'dead' && b.state !== 'downed' && b.hp > 0) {
          candidates.push(b);
        }
      }
    }
    return candidates;
  }

  /**
   * Finds the closest valid, living party member or beast companion within enemy's aggro radius and LOS.
   */
  public findBestTargetInParty(enemy: Enemy): Player | BeastCompanion | null {
    if (this.isEnemySealedInVault(enemy)) return null;
    const enemyTile = {
      x: Math.floor(enemy.x / enemy.tileSize),
      y: Math.floor(enemy.y / enemy.tileSize)
    };
    const distFromSpawn = Math.max(
      Math.abs(enemyTile.x - enemy.spawnPos.x),
      Math.abs(enemyTile.y - enemy.spawnPos.y)
    );
    if (distFromSpawn > enemy.maxLeashDistance) return null;

    const validCandidates: { member: Player | BeastCompanion; dist: number }[] = [];

    const stealthDef = HiddenSkillSystem.getInstance().getSkillDef('stealth');
    const aggroRedPerLv = stealthDef?.aggroReductionPerLevel ?? 0.004;
    const minAggroMult = stealthDef?.minAggroMultiplier ?? 0.6;

    for (const member of this.getEnemyTargetCandidates()) {
      if (member.state === 'downed' || member.state === 'dead') continue;
      if (typeof member.hasStatusEffect === 'function' && member.hasStatusEffect('hidden')) continue; // Hidden members cannot be proximity aggroed
      const memberTile = {
        x: Math.floor(member.x / member.tileSize),
        y: Math.floor(member.y / member.tileSize)
      };
      const dist = Math.max(Math.abs(enemyTile.x - memberTile.x), Math.abs(enemyTile.y - memberTile.y));

      const stealthLevel = (member instanceof Player && member.progression) ? member.progression.getProficiencyLevel('stealth') : 0;
      const aggroMult = stealthLevel >= 1 ? Math.max(minAggroMult, 1 - aggroRedPerLv * stealthLevel) : 1.0;
      const effectiveAggroRadius = enemy.enemyData.aggroRadius * aggroMult;

      if (dist <= effectiveAggroRadius) {
        if (this.pathfinder.hasLineOfSight(enemyTile, memberTile)) {
          validCandidates.push({ member, dist });
        }
      }
    }

    if (validCandidates.length === 0) return null;
    validCandidates.sort((a, b) => a.dist - b.dist);
    return validCandidates[0].member;
  }

  /**
   * Calculates Research Points awarded upon defeating an enemy based on its definition or tier.
   * - Boss: Guaranteed flat amount (20 RP).
   * - Epic: Rolls between 7 and 10 RP.
   * - Elite: Rolls between 3 and 6 RP.
   * - Common / other: 0 RP.
   */
  public static calculateResearchPointsForEnemy(enemyDef: EnemyDef, rng: () => number = Math.random): number {
    if (enemyDef.researchPoints !== undefined) {
      if (typeof enemyDef.researchPoints === 'number') {
        return enemyDef.researchPoints;
      }
      if (typeof enemyDef.researchPoints === 'object') {
        const min = enemyDef.researchPoints.min ?? 0;
        const max = enemyDef.researchPoints.max ?? min;
        return Math.floor(rng() * (max - min + 1)) + min;
      }
    }
    const tier = enemyDef.tier?.toLowerCase();
    if (tier === 'boss') {
      return 20;
    } else if (tier === 'epic') {
      return 7 + Math.floor(rng() * 4); // 7 to 10
    } else if (tier === 'elite') {
      return 3 + Math.floor(rng() * 4); // 3 to 6
    }
    return 0;
  }

  public static rollCommonEnemyDrop(enemyDef: EnemyDef, rng: () => number = Math.random): { item: string; method?: string } | null {
    if (!enemyDef.harvest || enemyDef.harvest.length === 0) return null;
    const validHarvest = enemyDef.harvest.filter(
      (h) => h.method !== 'skinning' &&
             h.method !== 'butchering' &&
             !['wolf_pelt', 'spider_silk', 'wolf_meat', 'monster_meat'].includes(h.item)
    );
    if (validHarvest.length === 0) return null;
    const dropChance = enemyDef.dropChance ?? 0.40;
    if (rng() >= dropChance) return null;

    const totalWeight = validHarvest.reduce((sum, h) => sum + (h.weight ?? 1), 0);
    let r = rng() * totalWeight;
    for (const h of validHarvest) {
      const w = h.weight ?? 1;
      if (r < w) {
        return h;
      }
      r -= w;
    }
    return validHarvest[0];
  }

  public static recordBestiaryEncounter(enemy: Enemy, scene?: Phaser.Scene): void {
    if (!enemy || !enemy.enemyData) return;
    const isFirst = GameState.getInstance().recordEnemyEncountered(enemy.enemyData.id);
    if (isFirst) {
      console.log(`%c[Bestiary] 🐺 First encounter with ${enemy.enemyData.name}! (+${GameState.DISCOVERY_RP_BONUS} RP)`, 'color: #f59e0b; font-weight: bold;');
      const hud = (scene as any)?.hud;
      if (hud && typeof hud.showToast === 'function') {
        hud.showToast(`📖 Bestiary Updated: ${enemy.enemyData.name} encountered! (+${GameState.DISCOVERY_RP_BONUS} Research Point)`, 'success', 3500);
      }
    }
  }

  public recordBestiaryEncounter(enemy: Enemy): void {
    CombatSystem.recordBestiaryEncounter(enemy, this.scene);
  }

  private getOtherUnitPositions(currentUnit?: Entity): GridPos[] {
    const positions: GridPos[] = [];
    for (const e of this.enemies) {
      if (e !== currentUnit && e.state !== 'dead' && e.state !== 'downed') {
        positions.push(e.gridPos);
      }
    }
    for (const m of this.party) {
      if (m !== currentUnit && m.state !== 'dead' && m.state !== 'downed') {
        positions.push(m.gridPos);
      }
    }
    return positions;
  }

  private getBestAdjacentTile(enemyTile: GridPos, playerTile: GridPos, currentEnemy?: Enemy): GridPos | null {
    // 8 Chebyshev surrounding tiles (4 orthogonal + 4 diagonal)
    const neighbors: GridPos[] = [
      { x: playerTile.x + 1, y: playerTile.y },
      { x: playerTile.x - 1, y: playerTile.y },
      { x: playerTile.x, y: playerTile.y + 1 },
      { x: playerTile.x, y: playerTile.y - 1 },
      { x: playerTile.x + 1, y: playerTile.y + 1 },
      { x: playerTile.x - 1, y: playerTile.y + 1 },
      { x: playerTile.x + 1, y: playerTile.y - 1 },
      { x: playerTile.x - 1, y: playerTile.y - 1 }
    ];

    // Filter walkable tiles
    const walkableNeighbors = neighbors.filter((n) => !this.pathfinder.isObstacle(n.x, n.y));
    if (walkableNeighbors.length === 0) return null;

    // Filter out tiles occupied or claimed by other units (other enemies or party members)
    const isOccupiedByOther = (tile: GridPos) => {
      return this.isTileClaimedOrOccupiedByOther(tile.x, tile.y, currentEnemy as any);
    };

    // If enemy is already on one of the walkable adjacent tiles and it's not occupied by another unit, keep that tile!
    if (!isOccupiedByOther(enemyTile)) {
      const currentIsAdjacent = walkableNeighbors.find(
        (n) => n.x === enemyTile.x && n.y === enemyTile.y
      );
      if (currentIsAdjacent) {
        return currentIsAdjacent;
      }
    }

    const unoccupiedNeighbors = walkableNeighbors.filter((n) => !isOccupiedByOther(n));
    const candidateList = unoccupiedNeighbors.length > 0 ? unoccupiedNeighbors : walkableNeighbors;

    // Sort candidate neighbors by Chebyshev distance to enemyTile to pick the closest adjacent tile
    candidateList.sort((a, b) => {
      const distA = Math.max(Math.abs(a.x - enemyTile.x), Math.abs(a.y - enemyTile.y));
      const distB = Math.max(Math.abs(b.x - enemyTile.x), Math.abs(b.y - enemyTile.y));
      return distA - distB;
    });

    return candidateList[0];
  }

  /**
   * Milestone 20: Finds an open staging tile within attackRangeTiles with direct Line of Sight
   * for ranged enemies so they do not close to melee distance during pursuit.
   */
  public findRangedStagingTile(enemy: Enemy, target: Entity, attackRange: number): GridPos | null {
    const enemyTile = enemy.gridPos;
    const targetTile = target.gridPos;
    const candidates: { tile: GridPos; distToEnemy: number; distToTarget: number }[] = [];

    // Search concentric rings from attackRange down to Math.max(2, attackRange - 1)
    for (let r = attackRange; r >= Math.max(2, attackRange - 1); r--) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const tx = targetTile.x + dx;
          const ty = targetTile.y + dy;

          if (this.pathfinder.isObstacle(tx, ty)) continue;
          if (this.isTileClaimedOrOccupiedByOther(tx, ty, enemy)) continue;

          const distFromSpawn = Math.max(Math.abs(tx - enemy.spawnPos.x), Math.abs(ty - enemy.spawnPos.y));
          if (distFromSpawn > enemy.maxLeashDistance) continue;

          if (!this.pathfinder.hasLineOfSight({ x: tx, y: ty }, targetTile)) continue;

          const distToEnemy = Math.max(Math.abs(tx - enemyTile.x), Math.abs(ty - enemyTile.y));
          candidates.push({ tile: { x: tx, y: ty }, distToEnemy, distToTarget: r });
        }
      }
      if (candidates.length > 0) break; // Found open staging tiles in outermost ring
    }

    if (candidates.length === 0) {
      // Fallback: getBestAdjacentTile if no ring tiles open
      return this.getBestAdjacentTile(enemyTile, targetTile, enemy);
    }

    // Sort by distance to enemy (pick the nearest staging tile to current enemy position)
    candidates.sort((a, b) => a.distToEnemy - b.distToEnemy);
    return candidates[0].tile;
  }

  /**
   * Milestone 20: Evaluates retreat tiles when a target closes in on a ranged enemy (distance <= 2)
   * to backpedal and maintain spacing while preserving line of sight and staying within leash distance.
   */
  public findKiteTile(enemy: Enemy, target: Entity, attackRange: number): GridPos | null {
    const enemyTile = enemy.gridPos;
    const targetTile = target.gridPos;
    const currentDist = Math.max(Math.abs(enemyTile.x - targetTile.x), Math.abs(enemyTile.y - targetTile.y));

    const candidates: { tile: GridPos; distToTarget: number; distToEnemy: number }[] = [];

    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -2; dy <= 2; dy++) {
        if (dx === 0 && dy === 0) continue;
        const tx = enemyTile.x + dx;
        const ty = enemyTile.y + dy;

        if (this.pathfinder.isObstacle(tx, ty)) continue;
        if (this.isTileClaimedOrOccupiedByOther(tx, ty, enemy)) continue;

        const distFromSpawn = Math.max(Math.abs(tx - enemy.spawnPos.x), Math.abs(ty - enemy.spawnPos.y));
        if (distFromSpawn > enemy.maxLeashDistance) continue;

        const distToTarget = Math.max(Math.abs(tx - targetTile.x), Math.abs(ty - targetTile.y));
        // Must strictly increase distance from target and not exceed attackRange
        if (distToTarget <= currentDist) continue;
        if (distToTarget > attackRange) continue;

        if (!this.pathfinder.hasLineOfSight({ x: tx, y: ty }, targetTile)) continue;

        const distToEnemy = Math.max(Math.abs(dx), Math.abs(dy));
        candidates.push({ tile: { x: tx, y: ty }, distToTarget, distToEnemy });
      }
    }

    if (candidates.length === 0) return null;

    // Prioritize tiles that maximize distance to target up to attackRange, while minimizing move distance from enemy
    candidates.sort((a, b) => {
      const scoreA = (attackRange - a.distToTarget) * 2 + a.distToEnemy;
      const scoreB = (attackRange - b.distToTarget) * 2 + b.distToEnemy;
      return scoreA - scoreB;
    });

    return candidates[0].tile;
  }

  /**
   * Milestone 22: Opens the Riposte window (3s) following a successful Evade or Parry proc.
   */
  public openRiposteWindow(target: Player, enemy: Entity): void {
    const dataLoader = DataLoader.getInstance();
    const hasRiposteSkill = dataLoader.getSkills().some(s =>
      s.ai?.condition?.requiresRiposteReady === true && target.progression.isSkillUnlocked(s, target)
    );
    if (!hasRiposteSkill) {
      return;
    }
    const effDef = dataLoader.getStatusEffect('riposte_window') || {
      id: 'riposte_window',
      name: 'Riposte Ready',
      durationMs: 3000,
      tickIntervalMs: 3000,
      damagePerTick: 0,
      color: '#eab308'
    };
    target.applyStatusEffect(effDef);
    (target as any).lastRiposteTarget = enemy;
    this.createFloatingText(target.x, target.y - 12, 'RIPOSTE READY!', '#eab308');
    console.log(`[Combat] ⚡ Riposte window opened for ${target.entityName} against ${enemy.entityName}!`);
  }

  public isTileClaimedOrOccupiedByOther(
    tx: number,
    ty: number,
    currentUnit?: Entity,
    reservedKeys?: Set<string>
  ): boolean {
    if (this.pathfinder.isObstacle(tx, ty)) return true;
    const key = `${tx},${ty}`;
    if (reservedKeys && reservedKeys.has(key)) return true;

    for (const m of this.party) {
      if (m !== currentUnit && m.state !== 'dead' && m.state !== 'downed') {
        if (m.gridPos.x === tx && m.gridPos.y === ty) return true;
        if (m.claimedDestination && m.claimedDestination.x === tx && m.claimedDestination.y === ty) return true;
      }
    }
    for (const e of this.enemies) {
      if (e !== currentUnit && e.state !== 'dead' && e.state !== 'downed') {
        if (e.gridPos.x === tx && e.gridPos.y === ty) return true;
        if (e.claimedDestination && e.claimedDestination.x === tx && e.claimedDestination.y === ty) return true;
      }
    }
    return false;
  }

  public findOpenAttackTileForMember(
    enemy: Entity,
    member: Player,
    reservedKeys?: Set<string>
  ): GridPos | null {
    const range = member.attackRangeTiles || 1;
    const candidates: GridPos[] = [];

    // Collect candidate offsets strictly within attackRangeTiles
    for (let dx = -range; dx <= range; dx++) {
      for (let dy = -range; dy <= range; dy++) {
        if (dx === 0 && dy === 0) continue;
        if (Math.max(Math.abs(dx), Math.abs(dy)) > range) continue;
        const tx = enemy.gridPos.x + dx;
        const ty = enemy.gridPos.y + dy;
        if (!this.isTileClaimedOrOccupiedByOther(tx, ty, member, reservedKeys)) {
          candidates.push({ x: tx, y: ty });
        }
      }
    }

    if (candidates.length > 0) {
      candidates.sort((a, b) => {
        const distA = Math.hypot(a.x - member.gridPos.x, a.y - member.gridPos.y);
        const distB = Math.hypot(b.x - member.gridPos.x, b.y - member.gridPos.y);
        return distA - distB;
      });
      return candidates[0];
    }

    // Concentric ring fallback: If all attack-range tiles are occupied/claimed,
    // search rings (range + 1) to (range + 3) for the nearest open staging tile to the enemy.
    for (let r = range + 1; r <= range + 3; r++) {
      const fallbackCandidates: GridPos[] = [];
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const tx = enemy.gridPos.x + dx;
          const ty = enemy.gridPos.y + dy;
          if (!this.isTileClaimedOrOccupiedByOther(tx, ty, member, reservedKeys)) {
            fallbackCandidates.push({ x: tx, y: ty });
          }
        }
      }
      if (fallbackCandidates.length > 0) {
        fallbackCandidates.sort((a, b) => {
          const distA = Math.hypot(a.x - member.gridPos.x, a.y - member.gridPos.y);
          const distB = Math.hypot(b.x - member.gridPos.x, b.y - member.gridPos.y);
          return distA - distB;
        });
        return fallbackCandidates[0];
      }
    }

    // Zero valid tiles found: return null so unit holds position rather than stacking
    return null;
  }

  public findOpenAdjacentForMember(center: GridPos, _preferredNear?: GridPos, currentMember?: Player): GridPos | null {
    if (!currentMember) return null;
    const dummyEnemy = { gridPos: center } as Entity;
    return this.findOpenAttackTileForMember(dummyEnemy, currentMember);
  }

  private currentInCombat: boolean = false;

  public isInCombat(currentTime?: number): boolean {
    const anyAggroed = this.enemies.some((e) => e.isAggroed && e.state !== 'dead' && e.state !== 'downed' && e.enemyData?.tier !== 'critter');
    if (anyAggroed) return true;
    const anyEngaged = this.party.some((m) => m.state !== 'dead' && m.state !== 'downed' && m.targetEntity !== null && m.targetEntity.state !== 'dead' && m.targetEntity.state !== 'downed' && ((m.targetEntity as any).enemyData?.tier !== 'critter'));
    if (anyEngaged) return true;
    const anyEnemyTargetingParty = this.enemies.some((e) => e.state !== 'dead' && e.state !== 'downed' && e.targetEntity !== null && e.targetEntity.state !== 'dead' && e.targetEntity.state !== 'downed' && e.enemyData?.tier !== 'critter');
    if (anyEnemyTargetingParty) return true;

    const now = currentTime ?? (this.scene ? this.scene.time?.now ?? 0 : 0);
    if (now > 0 && this.lastCombatTimeMs > 0 && (now - this.lastCombatTimeMs < 4000)) {
      return true;
    }
    if (currentTime !== undefined) {
      return false;
    }
    return this.currentInCombat || this.party.some((m) => m.inCombat);
  }

  /**
   * Routes one HP loss into the combat summary: party victims count as damage taken (with the
   * attacker or status name as source); enemy victims count as damage dealt by the party member
   * who caused it. DoT ticks on enemies carry a status name, not a member, so they are not
   * attributed to anyone's dealt total.
   */
  public recordDamageEvent(victim: Entity, amountLost: number, source?: Entity | string): void {
    if (amountLost <= 0) return;
    const isVictimBeast = victim instanceof BeastCompanion;
    const isSourceBeast = source instanceof BeastCompanion;
    const sourceIsMember = source instanceof Entity && this.party.includes(source as Player);

    if (isVictimBeast) {
      const sourceName = typeof source === 'string' ? source : (source?.entityName ?? 'Unknown');
      this.recordDamageTaken((victim as BeastCompanion).combatSummaryName, amountLost, sourceName);
    } else if (this.party.includes(victim as Player)) {
      const sourceName = typeof source === 'string' ? source : (source?.entityName ?? 'Unknown');
      this.recordDamageTaken(victim.entityName, amountLost, sourceName);
    } else if (isSourceBeast) {
      this.recordDamageDealt((source as BeastCompanion).combatSummaryName, amountLost);
    } else if (sourceIsMember) {
      this.recordDamageDealt((source as Entity).entityName, amountLost);
    }
  }

  public recordDamageDealt(memberName: string, amount: number): void {
    if (amount <= 0) return;
    const current = this.damageDealtByMember.get(memberName) || 0;
    this.damageDealtByMember.set(memberName, current + amount);
  }

  public recordDamageTaken(memberName: string, amount: number, source: string): void {
    if (amount <= 0) return;
    const current = this.damageTakenByMember.get(memberName) || 0;
    this.damageTakenByMember.set(memberName, current + amount);
    if (!this.biggestHitTaken || amount > this.biggestHitTaken.amount) {
      this.biggestHitTaken = { amount, memberName, source };
    }
  }

  public update(time: number, delta: number): void {
    const anyEnemyAggroed = this.enemies.some((e) => e.isAggroed && e.state !== 'dead' && e.state !== 'downed' && e.enemyData?.tier !== 'critter');
    const anyPartyEngaged = this.party.some((m) => m.state !== 'dead' && m.state !== 'downed' && m.targetEntity && m.targetEntity.state !== 'dead' && m.targetEntity.state !== 'downed' && ((m.targetEntity as any).enemyData?.tier !== 'critter'));
    const anyEnemyTargetingParty = this.enemies.some((e) => e.state !== 'dead' && e.state !== 'downed' && e.targetEntity && e.targetEntity.state !== 'dead' && e.targetEntity.state !== 'downed' && e.enemyData?.tier !== 'critter');
    const activeThreat = anyEnemyAggroed || anyPartyEngaged || anyEnemyTargetingParty;
    if (activeThreat) {
      this.lastCombatTimeMs = time;
    }
    const inCombat = activeThreat || (this.lastCombatTimeMs > 0 && (time - this.lastCombatTimeMs < 4000));
    this.currentInCombat = inCombat;

    if (!this.wasInCombat && inCombat) {
      this.wasInCombat = true;
      this.combatStartTimeMs = time;
      this.damageDealtByMember.clear();
      this.damageTakenByMember.clear();
      this.biggestHitTaken = null;
      EventLog.getInstance().add('combat', 'Combat started');
    } else if (this.wasInCombat && !inCombat) {
      this.wasInCombat = false;
      const durationSec = ((time - this.combatStartTimeMs) / 1000).toFixed(1);
      const dealtList = Array.from(this.damageDealtByMember.entries()).map(([k, v]) => `${k}: ${Math.floor(v)}`).join(', ') || 'None';
      const takenList = Array.from(this.damageTakenByMember.entries()).map(([k, v]) => `${k}: ${Math.floor(v)}`).join(', ') || 'None';
      const biggestStr = this.biggestHitTaken
        ? `${this.biggestHitTaken.memberName} took ${Math.floor(this.biggestHitTaken.amount)} from ${this.biggestHitTaken.source}`
        : 'None';
      const summaryMsg = `Combat ended (${durationSec}s): Dealt [${dealtList}], Taken [${takenList}], Biggest hit: ${biggestStr}`;
      EventLog.getInstance().add('combat', summaryMsg, {
        durationMs: time - this.combatStartTimeMs,
        damageDealt: Object.fromEntries(this.damageDealtByMember),
        damageTaken: Object.fromEntries(this.damageTakenByMember),
        biggestHit: this.biggestHitTaken
      });
    }

    // Clear targets for any downed or dead party members
    for (const member of this.party) {
      if (member.state === 'downed' || member.state === 'dead') {
        member.clearTarget();
      }
    }

    // Stealth Passive Growth Check (once per second, within 1.5x aggroRadius of unengaged living enemies)
    const stealthDef = HiddenSkillSystem.getInstance().getSkillDef('stealth');
    const stealthInterval = stealthDef?.growthCheckIntervalMs ?? 1000;
    this.stealthGrowthTimerMs += delta;
    if (this.stealthGrowthTimerMs >= stealthInterval) {
      this.stealthGrowthTimerMs = 0;
      const bandMult = stealthDef?.growthBandMultiplier ?? 1.5;
      for (const member of this.party) {
        if (member.state === 'downed' || member.state === 'dead') continue;
        const memberTile = {
          x: Math.floor(member.x / member.tileSize),
          y: Math.floor(member.y / member.tileSize)
        };
        for (const enemy of this.enemies) {
          if (enemy.state === 'downed' || enemy.state === 'dead' || enemy.enemyData?.tier === 'critter') continue;
          if (enemy.isAggroed || enemy.targetEntity !== null) continue;
          const enemyTile = {
            x: Math.floor(enemy.x / enemy.tileSize),
            y: Math.floor(enemy.y / enemy.tileSize)
          };
          const dist = Math.max(Math.abs(enemyTile.x - memberTile.x), Math.abs(enemyTile.y - memberTile.y));
          if (dist <= enemy.enemyData.aggroRadius * bandMult) {
            if (stealthDef) {
              HiddenSkillSystem.getInstance().rollProc(stealthDef, { inCombat: false }, member.progression, this.stealthRng);
            }
            break; // Evaluate at most once per member per interval
          }
        }
      }
    }

    // 1. Enemy AI: Aggro detection, Leashing, Retargeting Machine, Pursuit & Auto-Attack
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      // Critters are passive and skipped by the enemy-AI loop entirely (Fix #3)
      if (enemy.state === 'downed' || enemy.state === 'dead' || enemy.enemyData?.tier === 'critter') continue;

      // Sealed vault enemies are explicitly inert while their vault is closed
      if (this.isEnemySealedInVault(enemy)) {
        enemy.isAggroed = false;
        enemy.targetEntity = null;
        this.enemyTargets.delete(enemy);
        enemy.stopMovement();
        continue;
      }

      // Disable check: disabled enemy (stunned, shocked, etc.) halts movement and cannot act
      if (typeof enemy.isDisabled === 'function' ? enemy.isDisabled() : (enemy.hasStatusEffect('stun') || enemy.hasStatusEffect('shock'))) {
        enemy.stopMovement();
        continue;
      }

      let target = this.enemyTargets.get(enemy) || null;

      // Taunt handling & forced targeting
      const isTaunted = enemy.hasStatusEffect('taunted');
      if (isTaunted) {
        if (!enemy.tauntSource || enemy.tauntSource.state === 'downed' || enemy.tauntSource.state === 'dead') {
          // Early break: taunter is dead or downed!
          console.log(`[Combat] 💔 Taunt broke early on ${enemy.entityName}: taunter is downed/dead!`);
          enemy.removeStatusEffect('taunted');
          enemy.tauntSource = null;
          const nextTarget = this.findBestTargetInParty(enemy);
          if (nextTarget) {
            target = nextTarget;
            this.enemyTargets.set(enemy, target);
            enemy.isAggroed = true;
            enemy.outOfAggroTimerMs = 0;
            enemy.state = 'chasing';
          }
        } else if (enemy.tauntSource) {
          // Force locked target to tauntSource
          target = enemy.tauntSource;
          this.enemyTargets.set(enemy, target);
          enemy.isAggroed = true;
          enemy.outOfAggroTimerMs = 0;
        }
      } else if (enemy.tauntSource) {
        // Taunt expired naturally
        console.log(`[Combat] ⏰ Taunt on ${enemy.entityName} expired cleanly. Re-evaluating targeting from scratch.`);
        enemy.tauntSource = null;
        const nextTarget = this.findBestTargetInParty(enemy);
        if (nextTarget) {
          target = nextTarget;
          this.enemyTargets.set(enemy, target);
          enemy.isAggroed = true;
          enemy.outOfAggroTimerMs = 0;
          enemy.state = 'chasing';
        }
      }

      const enemyTile = {
        x: Math.floor(enemy.x / enemy.tileSize),
        y: Math.floor(enemy.y / enemy.tileSize)
      };
      const distFromSpawn = Math.max(
        Math.abs(enemyTile.x - enemy.spawnPos.x),
        Math.abs(enemyTile.y - enemy.spawnPos.y)
      );

      // Proximity Aggro check: if not currently aggroed, evaluate closest party member
      if (!enemy.isAggroed && enemy.state !== 'returning' && distFromSpawn <= enemy.maxLeashDistance) {
        const potentialTarget = this.findBestTargetInParty(enemy);
        if (potentialTarget) {
          target = potentialTarget;
          this.enemyTargets.set(enemy, target);
          enemy.targetEntity = target;
          enemy.isAggroed = true;
          enemy.outOfAggroTimerMs = 0;
          enemy.state = 'chasing';
          const tDist = Math.max(
            Math.abs(enemyTile.x - Math.floor(target.x / target.tileSize)),
            Math.abs(enemyTile.y - Math.floor(target.y / target.tileSize))
          );
          console.log(`[Combat] ${enemy.entityName} aggroed on ${target.entityName}! (Distance: ${tDist} tiles)`);
        }
      }

      if (enemy.isAggroed) {
        const targetTile = target
          ? { x: Math.floor(target.x / target.tileSize), y: Math.floor(target.y / target.tileSize) }
          : { x: 0, y: 0 };
        const distanceTiles = target
          ? Math.max(Math.abs(enemyTile.x - targetTile.x), Math.abs(enemyTile.y - targetTile.y))
          : 999;

        const isTargetDowned = !target || target.state === 'downed' || target.state === 'dead';
        const isTargetHidden = !!target && target.hasStatusEffect('hidden');
        const exceededLeash = distFromSpawn > enemy.maxLeashDistance;

        if (distanceTiles > enemy.enemyData.aggroRadius) {
          enemy.outOfAggroTimerMs += delta;
        } else {
          enemy.outOfAggroTimerMs = 0;
        }
        const timedOut = enemy.outOfAggroTimerMs >= enemy.leashTimeoutMs;
        const hasLOS = target ? this.pathfinder.hasLineOfSight(enemyTile, targetTile) : false;

        let isTargetInvalid = isTargetDowned || isTargetHidden || exceededLeash || timedOut || !hasLOS;
        if (isTaunted && !isTargetDowned && !exceededLeash && !isTargetHidden) {
          isTargetInvalid = false;
        }

        if (isTargetInvalid) {
          // RETARGETING MACHINE: Immediate frame re-evaluation across party
          const altTarget = this.findBestTargetInParty(enemy);
          if (altTarget && altTarget !== target) {
            console.log(
              `%c[Combat Retarget] 🎯 ${enemy.entityName} retargeted from ${target?.entityName ?? 'none'} (invalid: downed=${isTargetDowned}, leash=${exceededLeash}, timeout=${timedOut}, los=${!hasLOS}) to ${altTarget.entityName}!`,
              'color: #f59e0b; font-weight: bold;'
            );
            target = altTarget;
            this.enemyTargets.set(enemy, target);
            enemy.outOfAggroTimerMs = 0;
            enemy.state = 'chasing';
          } else {
            // No valid living party members in range/LOS -> Return to spawn
            const reason = isTargetDowned
              ? `target was downed`
              : exceededLeash
              ? `pursued beyond max leash distance (${distFromSpawn} > ${enemy.maxLeashDistance} tiles)`
              : timedOut
              ? `target outside aggro radius for ${(enemy.outOfAggroTimerMs / 1000).toFixed(1)}s`
              : `line of sight blocked by obstacle`;

            console.log(`[Combat] ${enemy.entityName} gave up chase (${reason}). Returning to spawn (${enemy.spawnPos.x}, ${enemy.spawnPos.y}).`);
            this.enemyTargets.delete(enemy);
            enemy.isAggroed = false;
            enemy.outOfAggroTimerMs = 0;
            enemy.state = 'returning';
            enemy.claimedDestination = { ...enemy.spawnPos };

            const dynamicObstacles = this.getOtherUnitPositions(enemy);
            this.pathfinder.findPath(enemyTile, enemy.spawnPos, dynamicObstacles).then((path) => {
              if (path.length > 0 && enemy.state === 'returning') {
                enemy.followPath(path, () => {
                  if (enemy.state === 'returning') {
                    enemy.state = 'idle';
                    enemy.claimedDestination = null;
                    console.log(`[Combat] ${enemy.entityName} arrived at spawnPos. State set to 'idle'. Proximity aggro restored.`);
                  }
                });
              } else {
                enemy.state = 'idle';
                enemy.claimedDestination = null;
                console.log(`[Combat] ${enemy.entityName} already at spawnPos. State set to 'idle'. Proximity aggro restored.`);
              }
            });
            continue;
          }
        }

        // Target is valid and living: Proceed with Melee Attack vs Pursuit
        if (target) {
          const currentTargetTile = {
            x: Math.floor(target.x / target.tileSize),
            y: Math.floor(target.y / target.tileSize)
          };
          const curDistTiles = Math.max(
            Math.abs(enemyTile.x - currentTargetTile.x),
            Math.abs(enemyTile.y - currentTargetTile.y)
          );
          const attackRange = enemy.enemyData.attackRangeTiles ?? 1;
          const isRanged = attackRange > 1;

          if (curDistTiles <= attackRange) {
            // Milestone 20: Ranged Enemy Kiting AI
            // If target closes into melee distance (<= 2 tiles), attempt to backpedal to maintain spacing
            let isKiting = false;
            if (isRanged && curDistTiles <= 2) {
              const timeForKite = time - enemy.lastRepathTimeMs >= enemy.repathIntervalMs;
              if (!enemy.isMoving() || timeForKite) {
                const kiteTile = this.findKiteTile(enemy, target, attackRange);
                if (kiteTile && (kiteTile.x !== enemyTile.x || kiteTile.y !== enemyTile.y)) {
                  enemy.lastRepathTimeMs = time;
                  enemy.claimedDestination = { ...kiteTile };
                  const dynamicObstacles = this.getOtherUnitPositions(enemy);
                  this.pathfinder.findPath(enemyTile, kiteTile, dynamicObstacles).then((path) => {
                    if (path.length > 0 && enemy.state !== 'downed' && enemy.state !== 'dead' && enemy.isAggroed) {
                      enemy.followPath(path);
                      console.log(`[Combat:Kite] 🏹 ${enemy.entityName} kiting back from ${target?.entityName ?? 'target'} to (${kiteTile.x}, ${kiteTile.y})!`);
                    }
                  });
                  isKiting = true;
                }
              }
            }

            if (!isKiting) {
              if (enemy.isMoving()) {
                enemy.stopMovement();
              }
              enemy.claimedDestination = null;
              enemy.state = 'attacking';
            }

            if (time - enemy.lastAttackTime >= enemy.enemyData.attackIntervalMs) {
              if (curDistTiles <= attackRange) {
                enemy.lastAttackTime = time;
                this.lastCombatTimeMs = time;
                this.recordBestiaryEncounter(enemy);

                if (enemy.hasStatusEffect('paralysis')) {
                  const para = enemy.activeStatusEffects.get('paralysis');
                  const sRng = this.getStatusRng();
                  if (para && sRng() < (para.def?.actionFailChance ?? 0.30)) {
                    this.createFloatingText(enemy.x, enemy.y - 20, 'PARALYZED!', '#eab308');
                    continue;
                  }
                }

                if (enemy.hasStatusEffect('confused')) {
                  const conf = enemy.activeStatusEffects.get('confused');
                  const sRng = this.getStatusRng();
                  if (conf && sRng() < (conf.def?.misdirectChance ?? 0.35)) {
                    this.createFloatingText(enemy.x, enemy.y - 20, 'CONFUSED!', '#c084fc');
                    this.stumbleActor(enemy);
                    continue;
                  }
                }

                // Milestone 48: Blind status effect reduced accuracy / miss chance
                if (enemy.hasStatusEffect('blind')) {
                  const blindEffect = enemy.activeStatusEffects.get('blind');
                  const missChance = blindEffect?.def?.accuracyReduction ?? 0.35;
                  if (Math.random() < missChance) {
                    this.createFloatingText(enemy.x, enemy.y - 12, 'BLIND MISS!', '#6b21a8');
                    console.log(`[Combat] 👁️ ${enemy.entityName} is blinded and missed attack against ${target.entityName}!`);
                    continue;
                  }
                }

                let baseEnemyDamage = enemy.enemyData.meleeDamage;
                // Generic outgoing attack damage reduction from any active status effect (e.g. Curse, Enfeeble)
                for (const activeEffect of enemy.activeStatusEffects.values()) {
                  if (activeEffect.def?.damageReductionPercent && activeEffect.def.damageReductionPercent > 0) {
                    const reduction = activeEffect.def.damageReductionPercent;
                    baseEnemyDamage = Math.max(1, Math.round(baseEnemyDamage * (1 - reduction)));
                    console.log(`[Combat] 💀 ${enemy.entityName}'s attack enfeebled by ${activeEffect.def.name} (-${(reduction * 100).toFixed(0)}% damage -> ${baseEnemyDamage})!`);
                  }
                }
                if (baseEnemyDamage > 0) {
                  const outMult = this.getOutgoingDamageMultiplier(enemy);
                  if (outMult !== 1.0) {
                    baseEnemyDamage = Math.max(1, Math.round(baseEnemyDamage * outMult));
                  }
                }
                const rawDamage = baseEnemyDamage;

                if (target instanceof BeastCompanion) {
                  const attackColor = enemy.enemyData.id === 'glacial_sovereign' ? 0x06b6d4 : (isRanged ? 0xf59e0b : 0xef4444);
                  this.createAttackEffect(enemy.x, enemy.y, target.x, target.y, attackColor);
                  const actualDamage = rawDamage;
                  console.log(`[Combat] ${enemy.entityName} hits ${target.entityName} for ${actualDamage} damage!`);
                  const targetDowned = target.takeDamage(actualDamage, enemy);
                  this.createFloatingText(target.x, target.y - 20, `-${actualDamage}`, '#ef4444');

                  if (targetDowned) {
                    console.log(`[Combat] ${target.entityName} has been downed by enemy attack!`);
                    target.clearTarget();
                    this.enemyTargets.delete(enemy);
                    const nextTarget = this.findBestTargetInParty(enemy);
                    if (nextTarget) {
                      this.enemyTargets.set(enemy, nextTarget);
                      enemy.state = 'chasing';
                      console.log(`%c[Combat Retarget] 🎯 ${enemy.entityName} immediately switched target to ${nextTarget.entityName}!`, 'color: #f59e0b; font-weight: bold;');
                    }
                  }
                } else {

                const hiddenSystem = HiddenSkillSystem.getInstance();
                const hasShield = target.hasShield();
                const shieldDef = hasShield ? target.offhandWeapon : null;
                const shieldLevel = hasShield ? target.progression.getProficiencyLevel('shields') : 0;
                const shieldBlockBonus = hasShield ? shieldLevel * (shieldDef?.levelBonus?.blockPerLevel ?? 0.005) : 0;
                const shieldMitigationBonus = hasShield
                  ? (shieldDef?.baseMitigation ?? 1) + Math.floor(shieldLevel * (shieldDef?.levelBonus?.mitigationPerLevel ?? 0.2))
                  : 0;

                let maxEvasionBonus: number | undefined = undefined;
                let maxParryBonus: number | undefined = undefined;
                for (const activeEffect of target.activeStatusEffects.values()) {
                  if (activeEffect.def?.evasionBonus !== undefined) {
                    if (maxEvasionBonus === undefined || activeEffect.def.evasionBonus > maxEvasionBonus) {
                      maxEvasionBonus = activeEffect.def.evasionBonus;
                    }
                  }
                  if (activeEffect.def?.parryBonus !== undefined) {
                    if (maxParryBonus === undefined || activeEffect.def.parryBonus > maxParryBonus) {
                      maxParryBonus = activeEffect.def.parryBonus;
                    }
                  }
                }
                const evasionBonus = maxEvasionBonus;
                const parryBonus = maxParryBonus;

                const context: CombatContext = {
                  equippedWeapon: target.equippedWeapon,
                  equippedOffhand: target.offhandWeapon,
                  hasShield,
                  shieldBlockBonus,
                  shieldMitigationBonus,
                  hasMagicProficiency: false,
                  inCombat: true,
                  attackerDistanceTiles: curDistTiles,
                  isMeleeAttack: !isRanged,
                  evasionBonus,
                  parryBonus
                };

                // Avoidance chain evaluated against target's own progression
                const avoidance = hiddenSystem.resolveIncomingAttack(context, target.progression);

                if (avoidance.type === 'evaded') {
                  console.log(`[Combat] 💨 ${target.entityName} EVADED attack from ${enemy.entityName}! (0 damage)`);
                  this.createAttackEffect(enemy.x, enemy.y, target.x, target.y, 0x60a5fa);
                  this.createFloatingText(target.x, target.y - 12, 'EVADED!', '#60a5fa');
                  this.openRiposteWindow(target, enemy);
                  let triggeredCounter = false;
                  for (const [effId, eff] of target.activeStatusEffects.entries()) {
                    if (eff.def?.counterOnHit || effId === 'retaliate') {
                      if (eff.def?.counterOnHit?.consume !== false) {
                        target.removeStatusEffect(effId);
                      }
                      this.executePlayerCounterattack(target, enemy, { procced: true, damageMultiplier: 1.0, canCrit: true, chainAttack: false });
                      this.createFloatingText(target.x, target.y - 12, 'RETALIATE!', '#eab308');
                      triggeredCounter = true;
                      break;
                    }
                  }
                  if (!triggeredCounter) {
                    const counterRes = hiddenSystem.resolveCounterattack(context, target.progression);
                    if (counterRes.procced) {
                      this.executePlayerCounterattack(target, enemy, counterRes);
                    }
                  }
                } else if (avoidance.type === 'parried') {
                  console.log(`[Combat] ⚔️ ${target.entityName} PARRIED attack from ${enemy.entityName}! (0 damage)`);
                  this.createAttackEffect(enemy.x, enemy.y, target.x, target.y, 0xfacc15);
                  this.createFloatingText(target.x, target.y - 12, 'PARRIED!', '#facc15');
                  this.openRiposteWindow(target, enemy);
                  let triggeredCounter = false;
                  for (const [effId, eff] of target.activeStatusEffects.entries()) {
                    if (eff.def?.counterOnHit || effId === 'retaliate') {
                      if (eff.def?.counterOnHit?.consume !== false) {
                        target.removeStatusEffect(effId);
                      }
                      this.executePlayerCounterattack(target, enemy, { procced: true, damageMultiplier: 1.0, canCrit: true, chainAttack: false });
                      this.createFloatingText(target.x, target.y - 12, 'RETALIATE!', '#eab308');
                      triggeredCounter = true;
                      break;
                    }
                  }
                  if (!triggeredCounter) {
                    const counterRes = hiddenSystem.resolveCounterattack(context, target.progression);
                    if (counterRes.procced) {
                      this.executePlayerCounterattack(target, enemy, counterRes);
                    }
                  }
                } else if (avoidance.type === 'blocked') {
                  console.log(`[Combat] 🛡️ ${target.entityName} BLOCKED attack from ${enemy.entityName}! (0 damage)`);
                  this.createAttackEffect(enemy.x, enemy.y, target.x, target.y, 0x38bdf8);
                  this.createFloatingText(target.x, target.y - 12, 'BLOCKED!', '#38bdf8');
                  target.progression.addProficiencyExp('shields', 2);
                  target?.awardArmorWearExp?.('hit');
                  let triggeredCounter = false;
                  for (const [effId, eff] of target.activeStatusEffects.entries()) {
                    if (eff.def?.counterOnHit || effId === 'retaliate') {
                      if (eff.def?.counterOnHit?.consume !== false) {
                        target.removeStatusEffect(effId);
                      }
                      this.executePlayerCounterattack(target, enemy, { procced: true, damageMultiplier: 1.0, canCrit: true, chainAttack: false });
                      this.createFloatingText(target.x, target.y - 12, 'RETALIATE!', '#eab308');
                      triggeredCounter = true;
                      break;
                    }
                  }
                  if (!triggeredCounter) {
                    const counterRes = hiddenSystem.resolveCounterattack(context, target.progression);
                    if (counterRes.procced) {
                      this.executePlayerCounterattack(target, enemy, counterRes);
                    }
                  }
                } else {
                  const attackColor = enemy.enemyData.id === 'glacial_sovereign' ? 0x06b6d4 : (isRanged ? 0xf59e0b : 0xef4444);
                  this.createAttackEffect(enemy.x, enemy.y, target.x, target.y, attackColor);
                  if (context.hasShield) {
                    target.progression.addProficiencyExp('shields', 1);
                  }
                  target?.awardArmorWearExp?.('hit');

                  let actualDamage = rawDamage;
                  let fortuneShieldNegated = false;
                  if (target.progression && typeof target.progression.isClassUnlocked === 'function' && target.progression.isClassUnlocked('lady_fortune')) {
                    const lfLevel = target.progression.getClassLevel('lady_fortune');
                    if (lfLevel >= 30) {
                      const luckCfg = DataLoader.getInstance().getLuckConfig();
                      const perkPct = Math.min(15, lfLevel);
                      const shieldChance = Math.min(
                        luckCfg.fortunesShieldMaxChance ?? 0.075,
                        (perkPct * (luckCfg.fortunesShieldChancePerPerk ?? 0.5)) / 100
                      );
                      const lRng = this.getLuckRng();
                      if (lRng() < shieldChance) {
                        fortuneShieldNegated = true;
                        actualDamage = 0;
                        this.createFloatingText(target.x, target.y - 20, 'LUCKY!', '#fde047');
                        console.log(`[Combat:FortuneShield] ✨ LUCKY! ${target.entityName}'s Fortune's Shield negated direct attack from ${enemy.entityName}!`);
                      }
                    }
                  }

                  if (!fortuneShieldNegated) {

                  if (typeof (target as any).applyArmorMitigation === 'function') {
                    const armorRes = (target as any).applyArmorMitigation(rawDamage);
                    actualDamage = armorRes.finalDamage;
                    if (armorRes.mitigatedAmount > 0) {
                      console.log(`[Combat:Armor] 🛡️ ${target.entityName}'s armor mitigated ${armorRes.mitigatedAmount} damage (Rating: ${armorRes.effectiveRating}, -${(armorRes.reductionPercent * 100).toFixed(1)}%).`);
                    }
                  }

                  const mitigation = hiddenSystem.resolveDamageTaken(context, target.progression, actualDamage);
                  actualDamage = mitigation.finalDamage;

                  if (mitigation.mitigatedAmount > 0) {
                    console.log(`[Combat] ${enemy.entityName} hits ${target.entityName} for ${actualDamage} damage! (Resilience mitigated ${mitigation.mitigatedAmount} dmg)`);
                    this.createFloatingText(target.x, target.y - 20, `-${actualDamage} (${mitigation.mitigatedAmount} RESIST)`, '#a78bfa');
                  } else if (mitigation.procced) {
                    console.log(`[Combat] ${enemy.entityName} hits ${target.entityName} for ${actualDamage} damage! (Resilience proc: +1 EXP)`);
                    this.createFloatingText(target.x, target.y - 20, `RESILIENCE! -${actualDamage}`, '#a78bfa');
                  } else {
                    console.log(`[Combat] ${enemy.entityName} hits ${target.entityName} for ${actualDamage} damage!`);
                  }

                  }
                  // Generic shield status reflectPercent (e.g. Kenjutsu Deflection)
                  if (actualDamage > 0) {
                    for (const [effId, eff] of target.activeStatusEffects.entries()) {
                      const effAny = eff as any;
                      const reflectRate = effAny?.def?.reflectPercent;
                      if (reflectRate && effAny?.def?.shieldAmount) {
                        const shieldRemain = effAny.currentShield ?? effAny.shieldHp ?? effAny.def.shieldAmount;
                        const absorbed = Math.min(shieldRemain, actualDamage);
                        if (absorbed > 0) {
                          actualDamage -= absorbed;
                          const newShield = shieldRemain - absorbed;
                          effAny.currentShield = newShield;
                          effAny.shieldHp = newShield;
                          if (newShield <= 0) {
                            target.removeStatusEffect(effId);
                          }
                          const reflected = Math.max(1, Math.round(absorbed * reflectRate));
                          enemy.takeDamage(reflected, target);
                          this.createFloatingText(target.x, target.y - 32, `ABSORBED ${absorbed}!`, effAny.def.color || '#e11d48');
                          this.createFloatingText(enemy.x, enemy.y - 12, `REFLECT! -${reflected}`, effAny.def.color || '#e11d48');
                        }
                      }
                    }
                  }

                  // Generic counterOnHit status trigger (e.g. Retaliate)
                  for (const [effId, eff] of target.activeStatusEffects.entries()) {
                    if (eff.def?.counterOnHit || effId === 'retaliate') {
                      if (eff.def?.counterOnHit?.consume !== false) {
                        target.removeStatusEffect(effId);
                      }
                      this.executePlayerCounterattack(target, enemy, { procced: true, damageMultiplier: 1.0, canCrit: true, chainAttack: false });
                      this.createFloatingText(target.x, target.y - 12, 'RETALIATE!', '#eab308');
                      break;
                    }
                  }

                  const wasUnengaged = target.targetEntity === null;
                  const targetDowned = target.takeDamage(actualDamage, enemy);
                  if (actualDamage > 0 && this.scene) {
                    if (typeof (this.scene as any).interruptGatherChannel === 'function') {
                      (this.scene as any).interruptGatherChannel(target, enemy);
                    }
                    if (typeof (this.scene as any).interruptReviveChannel === 'function') {
                      (this.scene as any).interruptReviveChannel(target, enemy);
                    }
                  }

                  // Milestone 34 & Environments Milestone: Boss Unique Mechanic — Cleave Shockwave
                  // Bone Warden has 25% splash, Abyssal Colossus & Magma Tyrant have 50% splash
                  if ((enemy.enemyData.id === 'bone_warden' || enemy.enemyData.id === 'abyssal_colossus' || enemy.enemyData.id === 'magma_tyrant') && rawDamage > 0) {
                    const cleaveRatio = enemy.enemyData.id === 'bone_warden' ? 0.25 : 0.5;
                    const rawSplash = Math.max(1, Math.round(rawDamage * cleaveRatio));
                    for (const member of this.getEnemyTargetCandidates()) {
                      if (member !== target && member.state !== 'downed' && member.state !== 'dead') {
                        const dist = Math.hypot(member.gridPos.x - enemy.gridPos.x, member.gridPos.y - enemy.gridPos.y);
                        if (dist <= 1.5) {
                          let splashDamage = rawSplash;
                          if (typeof (member as any).applyArmorMitigation === 'function') {
                            splashDamage = (member as any).applyArmorMitigation(rawSplash).finalDamage;
                          }
                          const memDowned = member.takeDamage(splashDamage, enemy);
                          member?.awardArmorWearExp?.('hit');
                          this.createAttackEffect(enemy.x, enemy.y, member.x, member.y, 0xdc2626);
                          this.createFloatingText(member.x, member.y - 18, `-${splashDamage} (CLEAVE!)`, '#f87171');
                          console.log(`[Combat:Boss Cleave] 💥 ${enemy.entityName} cleave hits ${member.entityName} for ${splashDamage} damage!`);
                          if (this.scene) {
                            if (typeof (this.scene as any).interruptGatherChannel === 'function') {
                              (this.scene as any).interruptGatherChannel(member, enemy);
                            }
                            if (typeof (this.scene as any).interruptReviveChannel === 'function') {
                              (this.scene as any).interruptReviveChannel(member, enemy);
                            }
                          }
                          if (memDowned) {
                            console.log(`[Combat] ${member.entityName} was downed by Boss cleave shockwave!`);
                            member.clearTarget();
                          }
                        }
                      }
                    }
                  }

                  // Milestone 34: Abyssal Colossus Unique Mechanic — Earthshaker Tremor (15% stun chance on hit, tuned down from 30%)
                  if (enemy.enemyData.id === 'abyssal_colossus' && actualDamage > 0 && !targetDowned && !this.isSkillsDisabled(enemy)) {
                    if (Math.random() < 0.15) {
                      const stunEffect = {
                        id: 'stun',
                        name: 'Stun',
                        durationMs: 2000,
                        tickIntervalMs: 2000,
                        damagePerTick: 0,
                        disablesActions: true,
                        disablesMovement: true,
                        isHarmful: true,
                        color: '#facc15'
                      };
                      target.applyStatusEffect(stunEffect);
                      this.createFloatingText(target.x, target.y - 28, 'EARTHSHAKER! STUNNED!', '#facc15');
                      console.log(`[Combat:Boss Tremor] ⚡ ${enemy.entityName} strikes with Earthshaker Tremor! ${target.entityName} is STUNNED (2s)!`);
                    }
                  }

                  // Milestone — Second Boss Enemy: Glacial Sovereign Signature Mechanics
                  if (enemy.enemyData.id === 'glacial_sovereign' && rawDamage > 0 && !this.isSkillsDisabled(enemy)) {
                    // Signature Mechanic 1: Glacial Spike Nova / Permafrost Shards
                    // Projectile shards shatter outward from the impact, hitting all other party members within 3 tiles of the target
                    const rawShard = Math.max(1, Math.round(rawDamage * 0.4));
                    for (const member of this.getEnemyTargetCandidates()) {
                      if (member !== target && member.state !== 'downed' && member.state !== 'dead') {
                        const distToImpact = Math.hypot(member.gridPos.x - target.gridPos.x, member.gridPos.y - target.gridPos.y);
                        if (distToImpact <= 3.0) {
                          let shardDamage = rawShard;
                          if (typeof (member as any).applyArmorMitigation === 'function') {
                            shardDamage = (member as any).applyArmorMitigation(rawShard).finalDamage;
                          }
                          const memDowned = member.takeDamage(shardDamage, enemy);
                          member?.awardArmorWearExp?.('hit');
                          this.createAttackEffect(target.x, target.y, member.x, member.y, 0x06b6d4);
                          this.createFloatingText(member.x, member.y - 18, `-${shardDamage} (GLACIAL SHARD!)`, '#38bdf8');
                          console.log(`[Combat:Glacial Shard] ❄️ Glacial Sovereign icicles shatter into ${member.entityName} for ${shardDamage} damage!`);
                          if (this.scene) {
                            if (typeof (this.scene as any).interruptGatherChannel === 'function') {
                              (this.scene as any).interruptGatherChannel(member, enemy);
                            }
                            if (typeof (this.scene as any).interruptReviveChannel === 'function') {
                              (this.scene as any).interruptReviveChannel(member, enemy);
                            }
                          }
                          if (memDowned) {
                            console.log(`[Combat] ${member.entityName} was downed by Glacial Spike Nova!`);
                            member.clearTarget();
                          }
                        }
                      }
                    }

                    // Signature Mechanic 2: Rime Frostbite handled generically via frostbiteChance: 0.25
                  }

                  // Milestone 42: Enemy Status Effect Proc (Spider Poison proc chance on attack)
                  if (enemy.enemyData.poisonChance && actualDamage > 0 && !targetDowned) {
                    if (Math.random() < enemy.enemyData.poisonChance) {
                      const poisonDef = DataLoader.getInstance().getStatusEffect('poison') || {
                        id: 'poison',
                        name: 'Poison',
                        tickIntervalMs: 2000,
                        damagePerTick: 2,
                        persistent: true,
                        isHarmful: true,
                        color: '#16a34a'
                      };
                      target.applyStatusEffect(poisonDef);
                      this.createFloatingText(target.x, target.y - 28, 'POISONED!', poisonDef.color || '#16a34a');
                      console.log(`[Combat] 🕷️ ${enemy.entityName} inflicts Poison on ${target.entityName}!`);
                    }
                  }

                  // Milestone: Infernal Caldera - Burn proc (Cinder Hound, Magma Tyrant)
                  // Uses standard Burn definition from statusEffects.json (4000ms duration, 1000ms interval, 4 dmg/tick = 4 DPS)
                  if (enemy.enemyData.burnChance && actualDamage > 0 && !targetDowned) {
                    if (Math.random() < enemy.enemyData.burnChance) {
                      const burnDef = DataLoader.getInstance().getStatusEffect('burn');
                      if (burnDef) {
                        target.applyStatusEffect(burnDef);
                        this.createFloatingText(target.x, target.y - 28, 'BURNING!', burnDef.color || '#f97316');
                        console.log(`[Combat] 🔥 ${enemy.entityName} inflicts Burn on ${target.entityName}!`);
                      }
                    }
                  }

                  // Milestone: Infernal Caldera - Stun proc (Magma Brute only: 1s duration)
                  // Note: Magma Tyrant does NOT stun. Stun is strictly limited to Magma Brute (1s) and Abyssal Colossus (Milestone 34 shockwave).
                  if (enemy.enemyData.stunChance && actualDamage > 0 && !targetDowned) {
                    if (Math.random() < enemy.enemyData.stunChance) {
                      const stunDuration = 1000;
                      const loadedStun = DataLoader.getInstance().getStatusEffect('stun');
                      if (loadedStun) {
                        const stunDef = { ...loadedStun, durationMs: stunDuration, tickIntervalMs: stunDuration };
                        target.applyStatusEffect(stunDef);
                        target.stopMovement();
                        this.createFloatingText(target.x, target.y - 28, 'STUNNED!', stunDef.color || '#facc15');
                        console.log(`[Combat] 💫 ${enemy.entityName} inflicts Stun (${stunDuration}ms) on ${target.entityName}!`);
                      }
                    }
                  }

                  // Milestone: Infernal Caldera - Curse proc (Ash Wraith)
                  // Uses standard Curse definition from statusEffects.json (-25% outgoing damage for 5s, NO DoT)
                  if (enemy.enemyData.curseChance && actualDamage > 0 && !targetDowned) {
                    if (Math.random() < enemy.enemyData.curseChance) {
                      const curseDef = DataLoader.getInstance().getStatusEffect('curse');
                      if (curseDef) {
                        target.applyStatusEffect(curseDef);
                        this.createFloatingText(target.x, target.y - 28, 'CURSED!', curseDef.color || '#a855f7');
                        console.log(`[Combat] 💀 ${enemy.entityName} inflicts Curse on ${target.entityName}!`);
                      }
                    }
                  }

                  // Milestone: Abyssal Depths Expansion - Bleed proc (Deep Crawler)
                  // Uses standard Bleed definition from statusEffects.json (6000ms duration, 1000ms interval, 3 dmg/tick = 18 total DoT)
                  if (enemy.enemyData.bleedChance && actualDamage > 0 && !targetDowned) {
                    if (Math.random() < enemy.enemyData.bleedChance) {
                      const bleedDef = DataLoader.getInstance().getStatusEffect('bleed');
                      if (bleedDef) {
                        target.applyStatusEffect(bleedDef);
                        this.createFloatingText(target.x, target.y - 28, 'BLEEDING!', bleedDef.color || '#ef4444');
                        console.log(`[Combat] 🩸 ${enemy.entityName} inflicts Bleed on ${target.entityName}!`);
                      }
                    }
                  }

                  // Milestone: Abyssal Depths Expansion - Slow proc (Void Thrall)
                  // Uses standard Slow definition from statusEffects.json (3000ms duration, 50% move speed reduction)
                  if (enemy.enemyData.slowChance && actualDamage > 0 && !targetDowned) {
                    if (Math.random() < enemy.enemyData.slowChance) {
                      const slowDef = DataLoader.getInstance().getStatusEffect('slow');
                      if (slowDef) {
                        target.applyStatusEffect(slowDef);
                        this.createFloatingText(target.x, target.y - 28, 'SLOWED!', slowDef.color || '#67e8f9');
                        console.log(`[Combat] ❄️ ${enemy.entityName} inflicts Slow on ${target.entityName}!`);
                      }
                    }
                  }

                  // Milestone: Abyssal Depths Expansion - Blind proc (Abyssal Lurker)
                  // Uses standard Blind definition from statusEffects.json (4000ms duration, 35% miss penalty)
                                    // Milestone: Glacial Caverns - Frostbite proc (Frostfang Stalker, Ice Wraith, Glacial Sovereign)
                  // Uses standard Frostbite definition from statusEffects.json (4500ms duration, 1500ms interval, 3 dmg/tick = 2 DPS, 0.5 move speed)
                  if (enemy.enemyData.frostbiteChance && actualDamage > 0 && !targetDowned) {
                    const frostRoll = (this as any).combatRng ? (this as any).combatRng() : Math.random();
                    if (frostRoll < enemy.enemyData.frostbiteChance) {
                      const frostbiteDef = DataLoader.getInstance().getStatusEffect('frostbite');
                      if (frostbiteDef) {
                        target.applyStatusEffect(frostbiteDef);
                        this.createFloatingText(target.x, target.y - 28, 'FROSTBITE!', frostbiteDef.color || '#06b6d4');
                        console.log(`[Combat] ❄️ ${enemy.entityName} inflicts Frostbite on ${target.entityName}!`);
                      }
                    }
                  }

                  if (enemy.enemyData.blindChance && actualDamage > 0 && !targetDowned) {
                    if (Math.random() < enemy.enemyData.blindChance) {
                      const blindDef = DataLoader.getInstance().getStatusEffect('blind');
                      if (blindDef) {
                        target.applyStatusEffect(blindDef);
                        this.createFloatingText(target.x, target.y - 28, 'BLINDED!', blindDef.color || '#6b21a8');
                        console.log(`[Combat] 👁️ ${enemy.entityName} inflicts Blind on ${target.entityName}!`);
                      }
                    }
                  }

                  // Milestone: Magical Crafting - Elemental Enemy Status Effect Proc
                  if ((enemy.enemyData.tier === 'elemental' || enemy.enemyData.school) && actualDamage > 0 && !targetDowned && !this.isSkillsDisabled(enemy)) {
                    this.applyElementalAttackStatus(enemy, target);
                  }

                  // Milestone 6: Alchemy Expansion - Generic Enemy onHitStatuses
                  if (enemy.enemyData.onHitStatuses && actualDamage > 0 && !targetDowned) {
                    const sRng = this.getStatusRng();
                    for (const entry of enemy.enemyData.onHitStatuses) {
                      if (sRng() < entry.chance) {
                        const def = DataLoader.getInstance().getStatusEffect(entry.statusId);
                        if (def) {
                          target.applyStatusEffect(def);
                          const floatText = def.id === 'paralysis' ? 'PARALYZED!' : def.id === 'confused' ? 'CONFUSED!' : def.id === 'disarmed' ? 'DISARMED!' : `${def.name.toUpperCase()}!`;
                          this.createFloatingText(target.x, target.y - 28, floatText, def.color || '#eab308');
                          console.log(`[Combat] ⚡ ${enemy.entityName} inflicts ${def.name} on ${target.entityName}!`);
                        }
                      }
                    }
                  }

                  if (targetDowned) {
                    console.log(`[Combat] ${target.entityName} has been downed by enemy attack!`);
                    target.clearTarget();
                    this.enemyTargets.delete(enemy);
                    // Immediate Retarget on same frame
                    const nextTarget = this.findBestTargetInParty(enemy);
                    if (nextTarget) {
                      this.enemyTargets.set(enemy, nextTarget);
                      enemy.state = 'chasing';
                      console.log(`%c[Combat Retarget] 🎯 ${enemy.entityName} immediately switched target to ${nextTarget.entityName}!`, 'color: #f59e0b; font-weight: bold;');
                    }
                  }

                  // Milestone 11: Full-Group Retaliation
                  // When an unengaged party member takes damage, trigger full-group retaliation
                  // for all idle/unengaged members against the attacker
                  if (actualDamage > 0 && wasUnengaged) {
                    this.triggerRetaliation(enemy, target);
                  }
                }
                }
              } else {
                enemy.state = 'chasing';
              }
            }
          } else {
            if (enemy.state === 'attacking' || enemy.state === 'idle') {
              enemy.state = 'chasing';
            }
            if (enemy.state === 'chasing' || enemy.state === 'moving') {
              const startTile = enemy.gridPos;
              const targetDestTile = isRanged
                ? this.findRangedStagingTile(enemy, target, attackRange) || currentTargetTile
                : this.getBestAdjacentTile(startTile, currentTargetTile, enemy) || currentTargetTile;
              const isStopped = !enemy.isMoving();
              const timeForRepath = time - enemy.lastRepathTimeMs >= enemy.repathIntervalMs;

              if (isStopped || timeForRepath) {
                const alreadyHeading =
                  enemy.isMoving() && enemy.gridPos.x === targetDestTile.x && enemy.gridPos.y === targetDestTile.y;
                if (!alreadyHeading) {
                  enemy.lastRepathTimeMs = time;
                  enemy.claimedDestination = { ...targetDestTile };
                  const dynamicObstacles = this.getOtherUnitPositions(enemy);
                  this.pathfinder.findPath(startTile, targetDestTile, dynamicObstacles).then((path) => {
                    if (
                      path.length > 0 &&
                      (enemy.state as string) !== 'downed' &&
                      (enemy.state as string) !== 'dead' &&
                      enemy.isAggroed &&
                      target?.state !== 'downed'
                    ) {
                      enemy.followPath(path);
                    } else {
                      if (!enemy.isMoving()) {
                        enemy.claimedDestination = null;
                      }
                    }
                  });
                }
              }
            }
          }
        }
      }
    }

    // 2. Party Auto-Attack & Auto-Skill Loop against Target Entities
    for (const member of this.party) {
      if (member.state === 'downed' || member.state === 'dead') continue;
      member.inCombat = inCombat;

      if (typeof member.isDisabled === 'function' ? member.isDisabled() : (typeof member.hasStatusEffect === 'function' ? (member.hasStatusEffect('stun') || member.hasStatusEffect('shock')) : false)) {
        member.stopMovement();
        continue;
      }

      // Unconditionally prioritize ally healing via Healing Magic if equipped with Staff
      const castHeal = this.checkAndAutocastHealingMagic(member, time);
      if (castHeal) {
        continue;
      }

      // Check if member has an ally heal or self buff skill that can be autocast
      this.checkAndAutocastAllyHeal(member, time);
      this.checkAndAutocastSelfBuffs(member, time);

      if (!member.targetEntity || member.targetEntity.state === 'downed' || member.targetEntity.state === 'dead') {
        member.clearTarget();
        continue;
      }

      this.updateStaffDynamicRange(member);

      const target = member.targetEntity;
      const distanceTiles = SkillSystem.getTileDistance(member, target);

      // Data-driven approach gap-closer and ranged autocast (when outside melee range up to skill range)
      if (distanceTiles > member.attackRangeTiles && member.targetEntity) {
        const selectedApproach = this.skillSystem.selectSkillForCompanion(
          member,
          'gapCloser',
          time,
          target as Enemy,
          distanceTiles
        );
        if (selectedApproach) {
          const castSuccess = this.castSkill(member, selectedApproach.skillDef.id, selectedApproach.target, time);
          if (castSuccess) {
            continue;
          }
        }
      }

      if (distanceTiles <= member.attackRangeTiles) {
        const hasUnreachedDest = member.claimedDestination &&
          (member.gridPos.x !== member.claimedDestination.x || member.gridPos.y !== member.claimedDestination.y);
        const tileOccupiedByOther = this.party.some(
          (other) => other !== member && other.state !== 'dead' && other.state !== 'downed' &&
            other.gridPos.x === member.gridPos.x && other.gridPos.y === member.gridPos.y
        );

        if (member.isMoving()) {
          if (hasUnreachedDest || tileOccupiedByOther) {
            // Keep moving along path to designated unshared attack tile; do not stop on intermediate occupied tiles
            continue;
          }
          member.stopMovement();
        }
        const dataLoader = DataLoader.getInstance();
        const effectiveWeapon = this.getEffectiveWeaponForAttack(member);
        const weaponId = effectiveWeapon.proficiencyId ?? effectiveWeapon.id;
        const weaponLevel = member.progression.getProficiencyLevel(weaponId);
        const damageBonusPerLevel = effectiveWeapon.levelBonus?.damagePerLevel ?? 0;
        const accuracyBonusPerLevel = effectiveWeapon.levelBonus?.accuracyPerLevel ?? 0;
        const rawBaseDamage = effectiveWeapon.baseDamage + weaponLevel * damageBonusPerLevel;
        const baseAccuracy = effectiveWeapon.baseAccuracy ?? 0.60;

        const moodTier = dataLoader.getMoodTier(member.mood);
        const effectiveBaseDamage = rawBaseDamage * moodTier.combatDamageMultiplier;

        const speedBonus = (effectiveWeapon.levelBonus?.attackSpeedPerLevel ?? 0) * weaponLevel;
        const effectiveAttackInterval = Math.max(300, effectiveWeapon.attackIntervalMs / (1 + speedBonus));

        // Dual Wielding accuracy penalty calculation
        const isDW = member.isDualWielding();
        const dwPenalty = isDW ? member.progression.getDualWieldPenalty() : 0;
        // Milestone 48: Blind status effect penalty on player accuracy
        const blindPenalty = (typeof member.hasStatusEffect === 'function' && member.hasStatusEffect('blind')) ? (member.activeStatusEffects.get('blind')?.def?.accuracyReduction ?? 0.35) : 0;
        const effectiveAccuracy = baseAccuracy + weaponLevel * accuracyBonusPerLevel + moodTier.combatAccuracyBonus - dwPenalty - blindPenalty;

        let usedSkill = false;

        const isWeaponReady = time - member.lastAttackTime >= effectiveAttackInterval;

        if (isWeaponReady) {
          const selectedRotation = this.skillSystem.selectSkillForCompanion(
            member,
            'rotation',
            time,
            target as Enemy,
            distanceTiles
          );
          if (selectedRotation) {
            const success = this.castSkill(member, selectedRotation.skillDef.id, selectedRotation.target, time);
            if (success) {
              usedSkill = true;
              this.lastCombatTimeMs = time;
            }
          }
        }

        // Standard weapon attack if no skill fired
        if (!usedSkill) {
          if (time - member.lastAttackTime >= effectiveAttackInterval) {
            // Energy check for weapons that cost energy per cast (e.g. Magic Schools)
            let energyCost = 0;
            if (effectiveWeapon.energyCostPerCast && effectiveWeapon.energyCostPerCast > 0) {
              const costReduction = (effectiveWeapon.levelBonus?.energyCostReductionPerLevel ?? 0.1) * weaponLevel;
              energyCost = Math.max(1, Math.round(effectiveWeapon.energyCostPerCast - costReduction));
              if (member.energy < energyCost) {
                this.updateStaffDynamicRange(member);
                continue;
              }
              member.energy -= energyCost;
            }

            this.executePlayerBasicAttack(
              member,
              target,
              time,
              effectiveWeapon,
              weaponLevel,
              effectiveBaseDamage,
              effectiveAccuracy,
              isDW,
              dwPenalty,
              energyCost
            );

            // DUAL WIELDING / SIDEARM: Offhand weapon attack strike
            const isScoutSidearm = (member.activeClass === 'scout' || (member.progression && member.progression.getClassLevel('scout') > 0)) &&
              (member.equippedWeapon?.proficiencyId === 'bows' || member.equippedWeapon?.id === 'bows' || member.equippedWeapon?.category === 'ranged') &&
              (member.offhandWeapon?.proficiencyId === 'daggers' || member.offhandWeapon?.id === 'daggers');
            const isJavelinSidearm = (member.activeClass === 'javelin' || (member.progression && member.progression.getClassLevel('javelin') > 0)) &&
              member.offhandWeapon && (member.offhandWeapon.proficiencyId === 'throwing_weapons' || member.offhandWeapon.id === 'throwing_weapons' || member.offhandWeapon.proficiencyId === 'spears' || member.offhandWeapon.id === 'spears');
            const isThrowerSidearm = (member.activeClass === 'thrower' || (member.progression && member.progression.getClassLevel('thrower') > 0)) &&
              member.offhandWeapon && (member.offhandWeapon.proficiencyId === 'throwing_weapons' || member.offhandWeapon.id === 'throwing_weapons' || member.offhandWeapon.proficiencyId === 'daggers' || member.offhandWeapon.id === 'daggers');
            const isAllowedSidearm = isScoutSidearm || isJavelinSidearm || isThrowerSidearm;

            const canOffhandStrike = !(member as any)._attackAborted && member.offhandWeapon && (
              isDW || (isAllowedSidearm && distanceTiles <= (member.offhandWeapon.attackRangeTiles ?? 1))
            );

            if (canOffhandStrike && target.state !== 'downed' && target.state !== 'dead') {
              const offWpn = member.offhandWeapon!;
              const offProfId = offWpn.proficiencyId ?? offWpn.id;
              const offLevel = member.progression.getProficiencyLevel(offProfId);
              const offBonusDmg = offWpn.levelBonus?.damagePerLevel ?? 0;
              const offBonusAcc = offWpn.levelBonus?.accuracyPerLevel ?? 0;
              const offRawDamage = offWpn.baseDamage + offLevel * offBonusDmg;
              const offEffectiveDamage = offRawDamage * moodTier.combatDamageMultiplier;
              const activeDwPenalty = isDW ? dwPenalty : 0;
              const offEffectiveAccuracy =
                (offWpn.baseAccuracy ?? 0.65) + offLevel * offBonusAcc + moodTier.combatAccuracyBonus - activeDwPenalty;

              this.createAttackEffect(member.x, member.y, target.x, target.y, 0xa855f7);

              const offHitRoll = Math.random();
              const isOffHit = offHitRoll < offEffectiveAccuracy;
              const strikeTag = isDW ? 'Dual Wield' : 'Sidearm';

              if (!isOffHit) {
                console.log(
                  `[${strikeTag}] ${member.entityName} offhand strike with ${offWpn.name} MISSED! (Hit Chance: ${(offEffectiveAccuracy * 100).toFixed(1)}%${isDW ? ` [DW Penalty: -${(dwPenalty * 100).toFixed(0)}%]` : ''}, Roll: ${(offHitRoll * 100).toFixed(1)}%)`
                );
                this.createFloatingText(target.x, target.y - 22, `${strikeTag} MISS`, '#9ca3af');
              } else {
                let offDmg = offEffectiveDamage;
                let flatBonusDmg = 0;
                if (member.activeStatusEffects) {
                  for (const activeEffect of member.activeStatusEffects.values()) {
                    if (activeEffect.def?.flatBonusDamage) {
                      flatBonusDmg += activeEffect.def.flatBonusDamage;
                    }
                  }
                }
                if (flatBonusDmg > 0) {
                  offDmg += flatBonusDmg;
                  this.createFloatingText(target.x, target.y - 30, `+${flatBonusDmg} HOLY!`, '#facc15');
                }
                const passiveImbuement = this.getPassiveImbuement(member);
                if (passiveImbuement?.bonusDamagePercent) {
                  offDmg *= (1 + passiveImbuement.bonusDamagePercent);
                }
                const offOutMult = this.getOutgoingDamageMultiplier(member);
                if (offOutMult !== 1.0) {
                  offDmg *= offOutMult;
                }
                console.log(
                  `[${strikeTag}] ⚔️ ${member.entityName} offhand strike with ${offWpn.name} hits ${target.entityName} for ${offDmg.toFixed(1)} damage! (${isDW ? `DW Penalty: -${(dwPenalty * 100).toFixed(0)}%, ` : ''}Hit Chance: ${(offEffectiveAccuracy * 100).toFixed(1)}%)`
                );
                this.createFloatingText(target.x, target.y - 22, `-${offDmg.toFixed(1)} (${strikeTag})`, '#c084fc');

                if (offDmg > 0 && member.coating && member.coating.hitsRemaining > 0) {
                  this.checkAndApplyWeaponCoating(member, target, false);
                }

                member.progression.addProficiencyExp(offProfId, 2);
                if (this.isLegitimatelyDualWielding(member)) {
                  const dwResult = member.progression.addProficiencyExp('dual_wielding', 2);
                  if (dwResult.leveledUp) {
                    const dwLv = member.progression.getProficiencyLevel('dual_wielding');
                    this.createFloatingText(member.x, member.y - 20, `Dual Wield Level ${dwLv}!`, '#a855f7');
                  }
                }

                this.checkAndApplyStun(member, target, offWpn);
                this.checkAndApplyFrostbite(member, target, offWpn);
                if (passiveImbuement?.proc) {
                  this.checkAndApplyPassiveImbuementProc(member, target, passiveImbuement.proc);
                }

                this.lastCombatTimeMs = time;
                if ((target.state as string) !== 'dead' && (target.state as string) !== 'downed') (target as any).isAggroed = true;
                const offTargetDowned = target.takeDamage(offDmg, member);
                if (offTargetDowned) {
                  this.handleTargetDefeated(member, target, offProfId);
                }
              }
            }
          }
        }
      } else {
        // Target is outside attack range: Party Member Pursuit & Surround Maintenance
        if (member.attackRangeTiles === 1 && (member.equippedWeapon?.category === 'magic' || member.equippedWeapon?.id.endsWith('_staff') || member.equippedWeapon?.spellWeaponId)) {
          console.log(
            `[DIAG:Combat] 🏃 ${member.entityName} DRY FALLBACK: Range is 1 (${member.energy.toFixed(1)} EN). Pursuing ${target.entityName} to melee distance (currently ${distanceTiles} tiles)...`
          );
        }
        const isStopped = !member.isMoving();
        const timeForRepath = time - member.lastCombatRepathTimeMs >= member.combatRepathIntervalMs;

        if (isStopped || timeForRepath) {
          let needsRepath = true;
          if (member.claimedDestination && (member.isMoving() || !isStopped)) {
            const dest = member.claimedDestination;
            const cdx = Math.abs(dest.x - target.gridPos.x);
            const cdy = Math.abs(dest.y - target.gridPos.y);
            const isAdjacent = Math.max(cdx, cdy) <= member.attackRangeTiles && (cdx > 0 || cdy > 0);

            // Exclusive ownership check: no other party member has claimed this destination AND no other party member is occupying it
            const anotherMemberClaimedOrOccupies = this.party.some(
              (other) => other !== member && other.state !== 'dead' && other.state !== 'downed' && (
                (other.claimedDestination !== null && other.claimedDestination.x === dest.x && other.claimedDestination.y === dest.y) ||
                (other.gridPos.x === dest.x && other.gridPos.y === dest.y)
              )
            );
            const blockedByStaticOrEnemy = this.pathfinder.isObstacle(dest.x, dest.y) ||
              this.enemies.some(e => e.state !== 'dead' && e.state !== 'downed' && (
                (e.gridPos.x === dest.x && e.gridPos.y === dest.y) ||
                (e.claimedDestination !== null && e.claimedDestination.x === dest.x && e.claimedDestination.y === dest.y)
              ));

            if (isAdjacent && !anotherMemberClaimedOrOccupies && !blockedByStaticOrEnemy) {
              needsRepath = false; // already en route to a valid exclusive adjacent tile!
            }
          }

          if (needsRepath) {
            member.lastCombatRepathTimeMs = time;
            const targetTile = this.findOpenAttackTileForMember(target, member);
            if (targetTile) {
              member.claimedDestination = { ...targetTile };
              const hardObs: GridPos[] = [];
              const softObs: GridPos[] = [];
              for (const e of this.enemies) {
                if (e !== target && e.state !== 'dead' && e.state !== 'downed') {
                  hardObs.push(e.gridPos);
                }
              }
              for (const m of this.party) {
                if (m !== member && m.state !== 'dead' && m.state !== 'downed') {
                  softObs.push(m.gridPos);
                }
              }
              this.pathfinder.findPath(member.gridPos, targetTile, { soft: softObs, hard: hardObs }).then((path) => {
                if (
                  path.length > 0 &&
                  member.state !== 'downed' &&
                  member.state !== 'dead' &&
                  member.targetEntity === target
                ) {
                  member.followPath(path);
                } else {
                  // No reachable path to targetTile: cancel claim so unit does not hold ghost claims
                  member.claimedDestination = null;
                  if (member.isMoving()) {
                    member.stopMovement();
                  }
                }
              });
            } else {
              // No open tile available (all surround and fallback tiles full): hold current position
              member.claimedDestination = null;
              if (member.isMoving()) {
                member.stopMovement();
              }
            }
          }
        }
      }
    }

    // 2b. Beast Companion AI Loop: Follow, Assist, Attack, Leash
    for (const beast of this.beastCompanions) {
      if (beast.isDowned) continue;
      beast.updateBeastBehavior(time, delta, this);
    }

    // 3. Passive Regen Ticks (Out of Combat Health & Mana Regen) per Party Member
    if (time - this.lastPassiveTickTimeMs >= 3000) {
      this.lastPassiveTickTimeMs = time;
      const hiddenSystem = HiddenSkillSystem.getInstance();

      for (const member of this.party) {
        if (member.state === 'downed' || member.state === 'dead') continue;
        const dataLoader = DataLoader.getInstance();
        const magicSchoolIds = dataLoader.getMagicSchoolIds();
        const hasMagicProficiency = magicSchoolIds.some(
          (id) => member.progression.getProficiencyLevel(id) >= 1
        );
        const context: CombatContext = {
          equippedWeapon: member.equippedWeapon,
          equippedOffhand: member.offhandWeapon,
          hasShield: typeof member.hasShield === 'function' ? member.hasShield() : (member.offhandWeapon?.category === 'offhand'),
          hasMagicProficiency,
          inCombat,
          hasEnergyPotionBuff: member.energyPotionRemainingMs > 0,
          hasManaPotionBuff: member.manaPotionRemainingMs > 0,
          campMultiplier: (!inCombat && (this as any).scene?.isInCampRadius && (this as any).scene.isInCampRadius(member)) ? (dataLoader.getCampConfig()?.campRegenMultiplier ?? 2.0) : 1.0
        };

        const regenResult = hiddenSystem.resolvePassiveRegen(context, member.progression);
        if (regenResult.healthRestored > 0) {
          const restored = member.heal(regenResult.healthRestored);
          if (restored > 0) {
            console.log(`[Regen] ${member.entityName} Health Regen tick! Restored +${restored} HP`);
            this.createFloatingText(member.x, member.y - 15, `+${restored} HP`, '#22c55e');
          }
        }
        if (regenResult.energyRestored > 0) {
          const oldEnergy = member.energy;
          member.energy = Math.min(member.maxEnergy, member.energy + regenResult.energyRestored);
          const restored = Math.floor(member.energy - oldEnergy);
          if (restored > 0) {
            const label = regenResult.manaProcced && regenResult.energyRegenProcced
              ? 'Energy & Mana Regen'
              : regenResult.manaProcced
              ? 'Mana Regen'
              : 'Energy Regen';
            console.log(`[Regen] ${member.entityName} ${label} tick! Restored +${restored} Energy`);
            this.createFloatingText(member.x, member.y - 15, `+${restored} EN`, '#3b82f6');
          }
        }
      }
    }
  }

  public executePlayerCounterattack(
    counterAttacker: Player,
    enemy: Enemy,
    counterResult: CounterattackResult
  ): void {
    if (enemy.state === 'downed' || enemy.state === 'dead') return;
    this.recordBestiaryEncounter(enemy);
    const weapon = counterAttacker.equippedWeapon;
    const weaponLevel = counterAttacker.progression.getProficiencyLevel(weapon.id);
    const damageBonusPerLevel = weapon.levelBonus?.damagePerLevel ?? 0;
    const baseDamage = weapon.baseDamage + weaponLevel * damageBonusPerLevel;

    let counterDmg = Math.max(1, Math.round(baseDamage * counterResult.damageMultiplier));
    let isCrit = false;
    if (counterResult.canCrit && Math.random() < 0.25) {
      counterDmg = Math.round(counterDmg * 1.5);
      isCrit = true;
    }

    console.log(
      `[Combat] ⚡ COUNTERATTACK! ${counterAttacker.entityName} retaliates against ${enemy.entityName} for ${counterDmg} damage!`
    );
    this.createSkillAttackEffect(counterAttacker.x, counterAttacker.y, enemy.x, enemy.y);
    this.createFloatingText(
      enemy.x,
      enemy.y - 15,
      isCrit ? `CRIT COUNTER! -${counterDmg}` : `COUNTER! -${counterDmg}`,
      '#f59e0b'
    );

    const enemyDowned = enemy.takeDamage(counterDmg, counterAttacker);
    if (enemyDowned) {
      this.handleTargetDefeated(counterAttacker, enemy, weapon.id);
    }
  }

  public getOutgoingDamageMultiplier(actor: Entity | Player): number {
    if (!actor || !actor.activeStatusEffects) return 1.0;
    for (const active of actor.activeStatusEffects.values()) {
      if (active.def?.outgoingDamageMultiplier !== undefined) {
        return active.def.outgoingDamageMultiplier;
      }
    }
    return 1.0;
  }

  public isSkillsDisabled(actor: Entity | Player): boolean {
    if (!actor || !actor.activeStatusEffects) return false;
    for (const active of actor.activeStatusEffects.values()) {
      if (active.def?.disablesSkills) {
        return true;
      }
    }
    return false;
  }

  public stumbleActor(actor: Entity | Player): boolean {
    const cx = actor.gridPos.x;
    const cy = actor.gridPos.y;
    const neighbors: Array<{ x: number; y: number }> = [
      { x: cx + 1, y: cy },
      { x: cx - 1, y: cy },
      { x: cx, y: cy + 1 },
      { x: cx, y: cy - 1 },
      { x: cx + 1, y: cy + 1 },
      { x: cx - 1, y: cy + 1 },
      { x: cx + 1, y: cy - 1 },
      { x: cx - 1, y: cy - 1 }
    ];

    const freeNeighbors = neighbors.filter((n) => {
      if (this.pathfinder && (this.pathfinder.isObstacle(n.x, n.y) || !this.pathfinder.isWalkable(n.x, n.y))) {
        return false;
      }
      if (this.isTileClaimedOrOccupiedByOther(n.x, n.y, actor as any)) {
        return false;
      }
      return true;
    });

    if (freeNeighbors.length === 0) {
      return false;
    }

    const sRng = this.getStatusRng();
    const chosenIndex = Math.floor(sRng() * freeNeighbors.length);
    const chosen = freeNeighbors[chosenIndex];

    actor.gridPos.x = chosen.x;
    actor.gridPos.y = chosen.y;
    actor.x = chosen.x * actor.tileSize + actor.tileSize / 2;
    actor.y = chosen.y * actor.tileSize + actor.tileSize / 2;
    if (typeof (actor as any).stopMovement === 'function') {
      (actor as any).stopMovement();
    }
    return true;
  }

  public checkAndApplyWeaponCoating(attacker: Player, target: Entity, isSpell: boolean): void {
    if (isSpell) return;
    if (!attacker || !attacker.coating || attacker.coating.hitsRemaining <= 0) return;

    attacker.coating.hitsRemaining--;
    const sRng = this.getStatusRng();
    if (sRng() < attacker.coating.chance) {
      const def = DataLoader.getInstance().getStatusEffect(attacker.coating.statusId);
      if (def) {
        target.applyStatusEffect(def);
        const text = def.id === 'paralysis' ? 'PARALYZED!' : def.id === 'burn' ? 'BURN!' : def.id === 'poison' ? 'POISON!' : `${def.name.toUpperCase()}!`;
        this.createFloatingText(target.x, target.y - 25, text, def.color || '#22c55e');
      }
    }

    if (attacker.coating.hitsRemaining <= 0) {
      const coatingItem = DataLoader.getInstance().getItem(attacker.coating.itemId);
      attacker.coating = null;
      const hud = (this.scene as any)?.hud;
      if (hud && typeof hud.showToast === 'function') {
        hud.showToast(`${coatingItem?.name ?? 'Weapon coating'} wore off`, 'info');
      }
    }
  }

  public executeThrowAttack(
    thrower: Player,
    primaryTarget: Entity,
    itemDef: any,
    time: number
  ): boolean {
    const dataLoader = DataLoader.getInstance();
    const throwingLevel = thrower.progression ? thrower.progression.getProficiencyLevel('throwing_weapons') : 0;
    const baseAccuracy = 0.65;
    const accBonusPerLevel = 0.004;
    const moodTier = dataLoader.getMoodTier ? dataLoader.getMoodTier(thrower.mood) : { combatDamageMultiplier: 1.0, combatAccuracyBonus: 0 };
    const blindPenalty = (typeof thrower.hasStatusEffect === 'function' && thrower.hasStatusEffect('blind'))
      ? (thrower.activeStatusEffects.get('blind')?.def?.accuracyReduction ?? 0.35)
      : 0;
    const effectiveAccuracy = baseAccuracy + throwingLevel * accBonusPerLevel + (moodTier?.combatAccuracyBonus ?? 0) - blindPenalty;

    thrower.lastAttackTime = time;
    thrower.state = 'attacking';
    this.lastCombatTimeMs = time;

    // Roll accuracy once against primary target using statusRng
    const sRng = this.getStatusRng();
    const hitRoll = sRng();
    const isHit = hitRoll < effectiveAccuracy;

    if (!isHit) {
      this.createFloatingText(primaryTarget.x, primaryTarget.y - 10, 'MISSED', '#9ca3af');
      return false;
    }

    this.createAttackEffect(thrower.x, thrower.y, primaryTarget.x, primaryTarget.y, 0xf59e0b);

    const throwCfg = dataLoader.getThrowingConfig();
    const rawBaseDamage = (itemDef.throwDamage ?? 0) * (1 + throwCfg.throwDamagePerLevel * throwingLevel);
    let damage = rawBaseDamage * (moodTier?.combatDamageMultiplier ?? 1.0);

    // Attribute damage multiplier (DEX for ranged/throwing)
    const dexMult = (thrower.dexMultiplier ?? (1 + 0.02 * ((thrower.dexterity ?? 1.0) - 1)));
    damage *= dexMult;

    // Critical strike roll & proc
    const pRng = this.getCombatPassiveRng();
    const hiddenSystem = HiddenSkillSystem.getInstance();
    if (thrower.progression) {
      const critDef = hiddenSystem.getSkillDef('critical_strike');
      if (critDef) {
        hiddenSystem.rollProc(critDef, { inCombat: true }, thrower.progression, pRng);
      }
      const critLvl = thrower.progression.getProficiencyLevel('critical_strike');
      if (critLvl >= 1 && damage > 0) {
        const luckCfg = dataLoader.getLuckConfig();
        const critChance = (luckCfg.critChanceBase ?? 0.01) + (luckCfg.critChancePerLevel ?? 0.002) * critLvl;
        if (pRng() < critChance) {
          const critMult = (luckCfg.critDamageBaseMultiplier ?? 1.5) + (luckCfg.critDamagePerLevelMultiplier ?? 0.005) * critLvl;
          damage *= critMult;
          this.createFloatingText(primaryTarget.x, primaryTarget.y - 30, 'CRIT!', '#facc15');
        }
      }
    }

    const outMult = this.getOutgoingDamageMultiplier(thrower);
    if (outMult !== 1.0) {
      damage *= outMult;
    }

    // Determine targets: AoE radius or single target
    const aoeRadius = itemDef.aoeRadiusTiles ?? 0;
    const hitTargets: Entity[] = [];
    if (aoeRadius > 0) {
      for (const enemy of this.enemies) {
        if (enemy.state === 'dead' || enemy.state === 'downed') continue;
        const dist = Math.hypot(enemy.gridPos.x - primaryTarget.gridPos.x, enemy.gridPos.y - primaryTarget.gridPos.y);
        if (dist <= aoeRadius) {
          hitTargets.push(enemy);
        }
      }
    } else {
      if (primaryTarget.state !== 'dead' && primaryTarget.state !== 'downed') {
        hitTargets.push(primaryTarget);
      }
    }

    for (const enemy of hitTargets) {
      if ((enemy as any).enemyData?.tier !== 'critter') {
        (enemy as any).isAggroed = true;
      }
      if (damage > 0) {
        this.createFloatingText(enemy.x, enemy.y - 10, `-${damage.toFixed(1)}`, '#f59e0b');
      }

      // Roll status independently for each hit enemy
      if (itemDef.statusId && itemDef.statusChance) {
        if (sRng() < itemDef.statusChance) {
          const statusDef = dataLoader.getStatusEffect(itemDef.statusId);
          if (statusDef) {
            enemy.applyStatusEffect(statusDef);
            const text = statusDef.id === 'paralysis' ? 'PARALYZED!' : statusDef.id === 'burn' ? 'BURNING!' : statusDef.id === 'blind' ? 'BLINDED!' : statusDef.id === 'slow' ? 'SLOWED!' : statusDef.id === 'confused' ? 'CONFUSED!' : statusDef.id === 'bleed' ? 'BLEEDING!' : `${statusDef.name.toUpperCase()}!`;
            this.createFloatingText(enemy.x, enemy.y - 25, text, statusDef.color || '#eab308');
          }
        }
      }

      const downed = enemy.takeDamage(damage, thrower);
      if (downed) {
        this.handleTargetDefeated(thrower, enemy, 'throwing_weapons');
      }
    }

    // Award +3 Throwing Weapons EXP to thrower if hit at least one target
    if (hitTargets.length > 0 && thrower.progression) {
      const expRes = thrower.progression.addProficiencyExp('throwing_weapons', throwCfg.throwExpPerHit);
      if (expRes && expRes.leveledUp) {
        const newLvl = thrower.progression.getProficiencyLevel('throwing_weapons');
        this.createFloatingText(thrower.x, thrower.y - 20, `THROWING WEAPONS Level ${newLvl}!`, '#22c55e');
      }
    }

    return true;
  }

  private checkAndApplyBleed(attacker: Player, target: Entity, weaponOverride?: WeaponDef): void {
    const weapon = weaponOverride ?? attacker.equippedWeapon;
    if (weapon.bleedChance && Math.random() < weapon.bleedChance) {
      const bleedDef = DataLoader.getInstance().getStatusEffect('bleed');
      if (bleedDef) {
        console.log(`[StatusEffect] Applied Bleed to ${target.entityName}!`);
        target.applyStatusEffect(bleedDef);
        this.createFloatingText(target.x, target.y - 25, 'BLEED!', '#ef4444');
      }
    }
  }

  private checkAndApplyFrostbite(attacker: Player, target: Entity, weaponOverride?: WeaponDef): void {
    const weapon = weaponOverride ?? attacker.equippedWeapon;
    if (!weapon.frostbiteChance) return;

    const roll = (this as any).combatRng ? (this as any).combatRng() : ((attacker as any).combatRng ? (attacker as any).combatRng() : Math.random());
    if (roll < weapon.frostbiteChance) {
      const frostbiteDef = DataLoader.getInstance().getStatusEffect('frostbite');
      if (frostbiteDef) {
        console.log(`[StatusEffect] Applied Frostbite to ${target.entityName}!`);
        target.applyStatusEffect(frostbiteDef);
        this.createFloatingText(target.x, target.y - 25, 'FROSTBITE!', frostbiteDef.color || '#06b6d4');
      }
    }
  }

  private checkAndApplyBurn(attacker: Player, target: Entity, weaponOverride?: WeaponDef): void {
    const weapon = weaponOverride ?? attacker.equippedWeapon;
    if (!weapon.burnChance) return;

    const weaponLevel = attacker.progression.getProficiencyLevel(weapon.proficiencyId ?? weapon.id);
    const burnBonusPerLevel = weapon.levelBonus?.burnChancePerLevel ?? 0;
    const effectiveBurnChance = weapon.burnChance + weaponLevel * burnBonusPerLevel;

    if (Math.random() < effectiveBurnChance) {
      const burnDef = DataLoader.getInstance().getStatusEffect('burn');
      if (burnDef) {
        console.log(
          `[StatusEffect] Applied Burn to ${target.entityName}! (Proc Chance: ${(effectiveBurnChance * 100).toFixed(1)}%)`
        );
        target.applyStatusEffect(burnDef);
        this.createFloatingText(target.x, target.y - 25, 'BURN!', '#f97316');
      }
    }
  }

  private checkAndApplyStun(attacker: Player, target: Entity, weaponOverride?: WeaponDef): void {
    const weapon = weaponOverride ?? attacker.equippedWeapon;
    if (!weapon.stunChance) return;

    const weaponLevel = attacker.progression.getProficiencyLevel(weapon.proficiencyId ?? weapon.id);
    const stunBonusPerLevel = weapon.levelBonus?.stunChancePerLevel ?? 0;
    const effectiveStunChance = weapon.stunChance + weaponLevel * stunBonusPerLevel;

    if (Math.random() < effectiveStunChance) {
      const stunDef = DataLoader.getInstance().getStatusEffect('stun') || {
        id: 'stun',
        name: 'Stun',
        durationMs: 2000,
        tickIntervalMs: 2000,
        damagePerTick: 0,
        disablesActions: true,
        disablesMovement: true,
        color: '#facc15'
      };
      console.log(
        `[StatusEffect] Stun proc on ${target.entityName}! (Proc Chance: ${(effectiveStunChance * 100).toFixed(1)}%)`
      );
      target.applyStatusEffect(stunDef);
      target.stopMovement();
      this.createFloatingText(target.x, target.y - 25, 'STUNNED!', '#facc15');
    }
  }

  private checkAndApplyShock(attacker: Player, target: Entity, weaponOverride?: WeaponDef): void {
    const weapon = weaponOverride ?? attacker.equippedWeapon;
    if (!weapon.shockChance) return;

    const weaponLevel = attacker.progression.getProficiencyLevel(weapon.proficiencyId ?? weapon.id);
    const shockBonusPerLevel = weapon.levelBonus?.shockChancePerLevel ?? 0;
    const effectiveShockChance = weapon.shockChance + weaponLevel * shockBonusPerLevel;

    if (Math.random() < effectiveShockChance) {
      const shockDef = DataLoader.getInstance().getStatusEffect('shock') || {
        id: 'shock',
        name: 'Shock',
        durationMs: 1000,
        tickIntervalMs: 1000,
        damagePerTick: 0,
        disablesActions: true,
        disablesMovement: true,
        interruptsAttack: true,
        color: '#06b6d4'
      };
      console.log(
        `[StatusEffect] ⚡ Shock proc on ${target.entityName}! (Proc Chance: ${(effectiveShockChance * 100).toFixed(1)}%)`
      );
      target.applyStatusEffect(shockDef);
      if (shockDef.disablesMovement) {
        target.stopMovement();
      }
      if (shockDef.interruptsAttack) {
        if ('lastAttackTimeMs' in target) {
          (target as any).lastAttackTimeMs = Date.now();
        }
        if ('state' in target && (target as any).state === 'attacking') {
          (target as any).state = 'chasing';
        }
      }
      this.createFloatingText(target.x, target.y - 25, 'SHOCKED!', '#06b6d4');
      this.createShockSparksEffect(target.x, target.y);
    }
  }

  private checkAndApplySlow(attacker: Player, target: Entity, weaponOverride?: WeaponDef): void {
    const weapon = weaponOverride ?? attacker.equippedWeapon;
    if (!weapon.slowChance) return;

    const weaponLevel = attacker.progression.getProficiencyLevel(weapon.proficiencyId ?? weapon.id);
    const slowBonusPerLevel = weapon.levelBonus?.slowChancePerLevel ?? 0;
    const effectiveSlowChance = weapon.slowChance + weaponLevel * slowBonusPerLevel;

    if (Math.random() < effectiveSlowChance) {
      const slowDef = DataLoader.getInstance().getStatusEffect('slow') || {
        id: 'slow',
        name: 'Slow',
        durationMs: 3000,
        tickIntervalMs: 1000,
        damagePerTick: 0,
        moveSpeedMultiplier: 0.5,
        isHarmful: true,
        color: '#67e8f9'
      };
      console.log(
        `[StatusEffect] ❄️ Slow proc on ${target.entityName}! (Proc Chance: ${(effectiveSlowChance * 100).toFixed(1)}%)`
      );
      target.applyStatusEffect(slowDef);
      this.createFloatingText(target.x, target.y - 25, 'SLOWED!', '#67e8f9');
      this.createFrostEffect(target.x, target.y);
    }
  }

  public checkAndApplyCurse(
    attacker: Player,
    target: Entity,
    weapon: WeaponDef,
    _weaponLevelParam?: number
  ): void {
    if (!weapon.curseChance || weapon.curseChance <= 0) return;

    const weaponLevel = attacker.progression.getProficiencyLevel(weapon.proficiencyId ?? weapon.id);
    const curseBonusPerLevel = weapon.levelBonus?.curseChancePerLevel ?? 0;
    const effectiveCurseChance = weapon.curseChance + weaponLevel * curseBonusPerLevel;

    if (Math.random() < effectiveCurseChance) {
      const curseDef = DataLoader.getInstance().getStatusEffect('curse') || {
        id: 'curse',
        name: 'Curse',
        durationMs: 5000,
        tickIntervalMs: 5000,
        damagePerTick: 0,
        damageReductionPercent: 0.25,
        isHarmful: true,
        color: '#a855f7'
      };
      console.log(
        `[StatusEffect] 💀 Curse proc on ${target.entityName}! (Proc Chance: ${(effectiveCurseChance * 100).toFixed(1)}%)`
      );
      target.applyStatusEffect(curseDef);
      this.createFloatingText(target.x, target.y - 25, 'CURSED!', '#a855f7');
      this.createDarkImpactEffect(target.x, target.y);
    }
  }

  public checkAndApplyPoison(
    attacker: Player,
    target: Entity,
    weaponOverride?: WeaponDef,
    weaponLevel?: number
  ): void {
    const weapon = weaponOverride ?? attacker.equippedWeapon;
    if (!weapon.poisonChance || weapon.poisonChance <= 0) return;

    const wLevel = weaponLevel ?? attacker.progression.getProficiencyLevel(weapon.proficiencyId ?? weapon.id);
    const poisonBonusPerLevel = weapon.levelBonus?.poisonChancePerLevel ?? 0;
    const effectivePoisonChance = weapon.poisonChance + wLevel * poisonBonusPerLevel;

    if (Math.random() < effectivePoisonChance) {
      const dataLoader = DataLoader.getInstance();
      const poisonDef = {
        ...(dataLoader.getStatusEffect('poison') || {
          id: 'poison',
          name: 'Poison',
          tickIntervalMs: 2000,
          damagePerTick: 2,
          isHarmful: true,
          color: '#16a34a'
        }),
        persistent: false,
        durationMs: 6000
      };
      target.applyStatusEffect(poisonDef);
      this.createFloatingText(target.x, target.y - 25, 'POISONED!', '#16a34a');
      console.log(`[Combat:Nature] 🍃 Poison proc on ${target.entityName} (6s duration)!`);
    }
  }

  /**
   * Shared helper for weapon skill attacks (legacy branch & SkillSystem).
   * Resolves:
   * - Accuracy roll (with skill accuracyBonus, DW penalty, blind penalty)
   * - MISS floating text if missed
   * - Target isAggroed on hit
   * - Hit floating text
   * - Weapon on-hit procs (bleed, burn, stun)
   * - Dual-wield & armor-wear EXP
   * - Damage application & handleTargetDefeated
   */
  public executeWeaponSkillAttack(
    caster: Player,
    target: Entity,
    skillDef: SkillDef,
    skillDamage: number,
    weaponId: string,
    time: number,
    hits: number = 1
  ): boolean {
    const dataLoader = DataLoader.getInstance();
    const effectiveWeapon = this.getEffectiveWeaponForAttack(caster);
    const weaponLevel = caster.progression.getProficiencyLevel(weaponId);
    const accuracyBonusPerLevel = effectiveWeapon.levelBonus?.accuracyPerLevel ?? 0;
    const baseAccuracy = effectiveWeapon.baseAccuracy ?? 0.60;
    const moodTier = dataLoader.getMoodTier(caster.mood);

    const isDW = caster.isDualWielding();
    const dwPenalty = isDW ? caster.progression.getDualWieldPenalty() : 0;
    const blindPenalty = (typeof caster.hasStatusEffect === 'function' && caster.hasStatusEffect('blind'))
      ? (caster.activeStatusEffects.get('blind')?.def?.accuracyReduction ?? 0.35)
      : 0;
    const effectiveAccuracy = baseAccuracy + weaponLevel * accuracyBonusPerLevel + moodTier.combatAccuracyBonus - dwPenalty - blindPenalty;

    const skillAccBonus = skillDef.accuracyBonus ?? 0;
    const effectiveSkillAccuracy = Math.min(1.0, effectiveAccuracy + skillAccBonus);
    const hitRoll = Math.random();
    const isHit = hitRoll < effectiveSkillAccuracy;

    if (!isHit) {
      console.log(
        `[Skill] ${caster.entityName} casts ${skillDef.name} but MISSED! (Hit Chance: ${(effectiveSkillAccuracy * 100).toFixed(1)}%${isDW ? ` [DW Penalty -${(dwPenalty * 100).toFixed(0)}%]` : ''}, Roll: ${(hitRoll * 100).toFixed(1)}%)`
      );
      this.createFloatingText(target.x, target.y - 10, 'MISS', '#9ca3af');
      return false;
    }

    if (target.state !== 'dead' && target.state !== 'downed') {
      (target as any).isAggroed = true;
    }

    const outMult = this.getOutgoingDamageMultiplier(caster);
    if (outMult !== 1.0) {
      skillDamage *= outMult;
    }
    const damagePerHit = hits > 1 ? skillDamage / hits : skillDamage;
    for (let h = 0; h < hits; h++) {
      if (target.state === 'dead' || target.state === 'downed') break;
      const floatColor = skillDef.floatColor || '#f59e0b';
      this.createFloatingText(target.x, target.y - 10 - (h * 6), `${skillDef.name.toUpperCase()}! -${damagePerHit.toFixed(1)}`, floatColor);
      const downed = target.takeDamage(damagePerHit, caster);
      if (damagePerHit > 0 && caster.coating && caster.coating.hitsRemaining > 0) {
        this.checkAndApplyWeaponCoating(caster, target, false);
      }
      if (downed) {
        this.handleTargetDefeated(caster, target, weaponId);
        break;
      }
    }

    // Weapon on-hit procs
    this.checkAndApplyBleed(caster, target, effectiveWeapon);
    this.checkAndApplyBurn(caster, target, effectiveWeapon);
    this.checkAndApplyStun(caster, target, effectiveWeapon);
    this.checkAndApplyFrostbite(caster, target, effectiveWeapon);

    let totalSiphon = 0;
    if (caster.activeStatusEffects) {
      for (const activeEffect of caster.activeStatusEffects.values()) {
        if (activeEffect.def?.energySiphonOnHit) {
          totalSiphon += activeEffect.def.energySiphonOnHit;
        }
      }
    }
    if (totalSiphon > 0) {
      const maxEnergy = caster.maxEnergy ?? 100;
      caster.energy = Math.min(maxEnergy, (caster.energy ?? 0) + totalSiphon);
      this.createFloatingText(caster.x, caster.y - 20, `RUNIC SIPHON! +${totalSiphon} EN`, '#818cf8');
    }

    const result = caster.progression.addProficiencyExp(weaponId, 2);
    if (result.leveledUp) {
      const newLevel = caster.progression.getProficiencyLevel(weaponId);
      this.createFloatingText(caster.x, caster.y - 20, `${effectiveWeapon.name} Level ${newLevel}!`, '#22c55e');
    }

    if (isDW && this.isLegitimatelyDualWielding(caster)) {
      caster.progression.addProficiencyExp('dual_wielding', 2);
    }

    caster?.awardArmorWearExp?.('attack');

    this.lastCombatTimeMs = time;
    return true;
  }

  public applyElementalAttackStatus(enemy: Enemy, target: Entity): void {
    const school = (enemy.enemyData as any).school || enemy.enemyData.id.replace('_elemental', '');
    const dataLoader = DataLoader.getInstance();

    switch (school) {
      case 'fire': {
        // Fire: Burn (30% proc, DoT)
        if (Math.random() < 0.30) {
          const burnDef = dataLoader.getStatusEffect('burn');
          if (burnDef) {
            target.applyStatusEffect(burnDef);
            this.createFloatingText(target.x, target.y - 25, 'BURN!', '#f97316');
          }
        }
        break;
      }
      case 'ice': {
        // Ice: Frostbite (25% proc, 4.5s DoT + 50% slow)
        if (Math.random() < 0.25) {
          const frostbiteDef = dataLoader.getStatusEffect('frostbite') || {
            id: 'frostbite',
            name: 'Frostbite',
            durationMs: 4500,
            tickIntervalMs: 1500,
            damagePerTick: 3,
            moveSpeedMultiplier: 0.5,
            isHarmful: true,
            color: '#06b6d4'
          };
          target.applyStatusEffect(frostbiteDef);
          this.createFloatingText(target.x, target.y - 25, 'FROSTBITE!', '#06b6d4');
          this.createFrostEffect(target.x, target.y);
        }
        break;
      }
      case 'water': {
        // Water: Slow (25% proc, -50% move)
        if (Math.random() < 0.25) {
          const slowDef = dataLoader.getStatusEffect('slow') || {
            id: 'slow',
            name: 'Slow',
            durationMs: 3000,
            tickIntervalMs: 1000,
            damagePerTick: 0,
            moveSpeedMultiplier: 0.5,
            isHarmful: true,
            color: '#67e8f9'
          };
          target.applyStatusEffect(slowDef);
          this.createFloatingText(target.x, target.y - 25, 'SLOWED!', '#67e8f9');
          this.createFrostEffect(target.x, target.y);
        }
        break;
      }
      case 'lightning': {
        // Lightning: Shock (25% proc, interrupt)
        if (Math.random() < 0.25) {
          const shockDef = dataLoader.getStatusEffect('shock') || {
            id: 'shock',
            name: 'Shock',
            durationMs: 1000,
            tickIntervalMs: 1000,
            damagePerTick: 0,
            disablesActions: true,
            disablesMovement: true,
            interruptsAttack: true,
            color: '#06b6d4'
          };
          target.applyStatusEffect(shockDef);
          if (shockDef.disablesMovement) target.stopMovement();
          this.createFloatingText(target.x, target.y - 25, 'SHOCKED!', '#06b6d4');
          this.createShockSparksEffect(target.x, target.y);
        }
        break;
      }
      case 'earth': {
        // Earth: Stun (20% proc, 1s duration override on elemental attack)
        if (Math.random() < 0.20) {
          const stunDef = {
            ...(dataLoader.getStatusEffect('stun') || {
              id: 'stun',
              name: 'Stun',
              tickIntervalMs: 1000,
              damagePerTick: 0,
              disablesActions: true,
              disablesMovement: true,
              color: '#facc15'
            }),
            durationMs: 1000,
            tickIntervalMs: 1000
          };
          target.applyStatusEffect(stunDef);
          if (stunDef.disablesMovement) target.stopMovement();
          this.createFloatingText(target.x, target.y - 25, 'STUNNED!', '#facc15');
        }
        break;
      }
      case 'dark': {
        // Dark: Curse (25% proc, -25% dmg)
        if (Math.random() < 0.25) {
          const curseDef = dataLoader.getStatusEffect('curse') || {
            id: 'curse',
            name: 'Curse',
            durationMs: 5000,
            tickIntervalMs: 5000,
            damagePerTick: 0,
            damageReductionPercent: 0.25,
            isHarmful: true,
            color: '#a855f7'
          };
          target.applyStatusEffect(curseDef);
          this.createFloatingText(target.x, target.y - 25, 'CURSED!', '#a855f7');
          this.createDarkImpactEffect(target.x, target.y);
        }
        break;
      }
      case 'nature': {
        // Nature: Poison (25% proc, 6s duration override)
        if (Math.random() < 0.25) {
          const poisonDef = {
            ...(dataLoader.getStatusEffect('poison') || {
              id: 'poison',
              name: 'Poison',
              tickIntervalMs: 2000,
              damagePerTick: 2,
              isHarmful: true,
              color: '#16a34a'
            }),
            persistent: false,
            durationMs: 6000
          };
          target.applyStatusEffect(poisonDef);
          this.createFloatingText(target.x, target.y - 25, 'POISONED!', '#16a34a');
        }
        break;
      }
      case 'holy': {
        // Holy: Blind (25% proc, 5s miss chance)
        if (Math.random() < 0.25) {
          const blindDef = dataLoader.getStatusEffect('blind') || {
            id: 'blind',
            name: 'Blind',
            durationMs: 5000,
            tickIntervalMs: 5000,
            damagePerTick: 0,
            accuracyReduction: 0.35,
            isHarmful: true,
            color: '#4c1d95'
          };
          target.applyStatusEffect(blindDef);
          this.createFloatingText(target.x, target.y - 25, 'BLINDED!', '#facc15');
        }
        break;
      }
      // Arcane, Wind: Plain damage, no status
      default:
        break;
    }
  }

  public getPassiveImbuement(member: Player): PassiveImbuementDef | null {
    if (!member.activeClass) return null;
    const clsDef =
      (member.progression as any)?.getClassDef?.(member.activeClass) ??
      (member.progression as any)?.classesData?.classes?.find((c: any) => c.id === member.activeClass) ??
      DataLoader.getInstance().getClass(member.activeClass);
    return clsDef?.passiveImbuement ?? null;
  }

  public calculatePassiveProcChance(procDef: PassiveImbuementProcDef, classLevel: number): number {
    const minLvl = procDef.minLevel ?? 1;
    const maxLvl = procDef.maxLevel ?? 100;
    const base = procDef.baseChance ?? 0;
    const max = procDef.maxChance ?? base;

    if (procDef.chancePerLevel !== undefined) {
      const chance = base + Math.max(0, classLevel - minLvl) * procDef.chancePerLevel;
      return Math.min(max, Math.max(base, chance));
    }

    if (classLevel <= minLvl) return base;
    if (classLevel >= maxLvl) return max;
    return base + ((classLevel - minLvl) / (maxLvl - minLvl)) * (max - base);
  }

  public checkAndApplyPassiveImbuementProc(
    attacker: Player,
    target: Entity,
    procDef: PassiveImbuementProcDef
  ): boolean {
    if (!attacker.activeClass || target.state === 'dead' || target.state === 'downed') return false;
    const classLevel = attacker.progression ? attacker.progression.getClassLevel(attacker.activeClass) : 1;
    const procChance = this.calculatePassiveProcChance(procDef, classLevel);

    if (Math.random() < procChance) {
      const effectDef = DataLoader.getInstance().getStatusEffect(procDef.statusEffectId) || {
        id: procDef.statusEffectId,
        name: procDef.statusEffectId.charAt(0).toUpperCase() + procDef.statusEffectId.slice(1),
        durationMs: 5000,
        tickIntervalMs: 5000,
        damagePerTick: 0,
        damageReductionPercent: procDef.statusEffectId === 'curse' ? 0.25 : undefined,
        isHarmful: true,
        color: '#a855f7'
      };
      target.applyStatusEffect(effectDef);
      console.log(
        `[PassiveImbuement] 💀 ${effectDef.name} proc on ${target.entityName} from ${attacker.entityName} (${attacker.activeClass} Lv ${classLevel})! (Proc Chance: ${(procChance * 100).toFixed(1)}%)`
      );
      this.createFloatingText(target.x, target.y - 25, `${effectDef.name.toUpperCase()}!`, effectDef.color ?? '#a855f7');
      if (procDef.statusEffectId === 'curse') {
        this.createDarkImpactEffect(target.x, target.y);
      }
      return true;
    }
    return false;
  }

  public executePlayerBasicAttack(
    member: Player,
    target: Entity,
    time: number = 0,
    paramWeapon?: WeaponDef,
    paramWeaponLevel?: number,
    paramEffectiveBaseDamage?: number,
    paramEffectiveAccuracy?: number,
    paramIsDW?: boolean,
    paramDwPenalty?: number,
    paramEnergyCost: number = 0
  ): boolean {
    const dataLoader = DataLoader.getInstance();
    const effectiveWeapon = paramWeapon ?? this.getEffectiveWeaponForAttack(member);
    const weaponId = effectiveWeapon.proficiencyId ?? effectiveWeapon.id;
    const weaponLevel = paramWeaponLevel ?? (member.progression ? member.progression.getProficiencyLevel(weaponId) : 0);
    const damageBonusPerLevel = effectiveWeapon.levelBonus?.damagePerLevel ?? 0;
    const accuracyBonusPerLevel = effectiveWeapon.levelBonus?.accuracyPerLevel ?? 0;
    const rawBaseDamage = effectiveWeapon.baseDamage + weaponLevel * damageBonusPerLevel;
    const baseAccuracy = effectiveWeapon.baseAccuracy ?? 0.60;

    const moodTier = dataLoader.getMoodTier ? dataLoader.getMoodTier(member.mood) : { combatDamageMultiplier: 1.0, combatAccuracyBonus: 0 };
    const effectiveBaseDamage = paramEffectiveBaseDamage ?? (rawBaseDamage * (moodTier?.combatDamageMultiplier ?? 1.0));

    const isDW = paramIsDW !== undefined ? paramIsDW : (typeof member.isDualWielding === 'function' ? member.isDualWielding() : false);
    const dwPenalty = paramDwPenalty !== undefined ? paramDwPenalty : (isDW && member.progression ? member.progression.getDualWieldPenalty() : 0);
    const blindPenalty = (typeof member.hasStatusEffect === 'function' && member.hasStatusEffect('blind')) ? (member.activeStatusEffects.get('blind')?.def?.accuracyReduction ?? 0.35) : 0;
    const effectiveAccuracy = paramEffectiveAccuracy ?? (baseAccuracy + weaponLevel * accuracyBonusPerLevel + (moodTier?.combatAccuracyBonus ?? 0) - dwPenalty - blindPenalty);
    const distanceTiles = Math.max(Math.abs(member.gridPos.x - target.gridPos.x), Math.abs(member.gridPos.y - target.gridPos.y));

    member.lastAttackTime = time;
    member.state = 'attacking';
    if (target instanceof Enemy) {
      this.recordBestiaryEncounter(target);
    }

    if (typeof member.hasStatusEffect === 'function' && member.hasStatusEffect('paralysis')) {
      const effect = member.activeStatusEffects?.get('paralysis');
      const failChance = effect?.def?.actionFailChance ?? 0.30;
      if (this.getStatusRng()() < failChance) {
        this.createFloatingText(member.x, member.y - 20, 'PARALYZED!', '#facc15');
        (member as any)._attackAborted = true;
        return false;
      }
    }

    if (typeof member.hasStatusEffect === 'function' && member.hasStatusEffect('confused')) {
      const effect = member.activeStatusEffects?.get('confused');
      const misdirectChance = effect?.def?.misdirectChance ?? 0.35;
      if (this.getStatusRng()() < misdirectChance) {
        this.createFloatingText(member.x, member.y - 20, 'CONFUSED!', '#c084fc');
        this.stumbleActor(member);
        (member as any)._attackAborted = true;
        return false;
      }
    }
    (member as any)._attackAborted = false;

    console.log(
      `[DIAG:Combat] ⚔️ ${member.entityName} attacks ${target.entityName} with ${effectiveWeapon.name}! inCombat: ${member.inCombat}, Pre-EN: ${((member.energy ?? 0) + paramEnergyCost).toFixed(1)}, Post-EN: ${(member.energy ?? 0).toFixed(1)}, Range: ${member.attackRangeTiles}, Dist: ${distanceTiles}`
    );

    const isFist = effectiveWeapon.id === 'fist' || effectiveWeapon.category === 'unarmed';
    const isFire = effectiveWeapon.id === 'fire_magic';
    const isLightning = effectiveWeapon.id === 'lightning_magic';
    const isIce = effectiveWeapon.id === 'ice_magic';
    const isHoly = effectiveWeapon.id === 'holy_magic';
    const isDark = effectiveWeapon.id === 'dark_magic';
    const isArcane = effectiveWeapon.id === 'arcane_magic';
    const isWater = effectiveWeapon.id === 'water_magic';
    const isEarth = effectiveWeapon.id === 'earth_magic';
    const isNature = effectiveWeapon.id === 'nature_magic';
    const isWind = effectiveWeapon.id === 'wind_magic';
    const isRangedBow = effectiveWeapon.category === 'ranged' || effectiveWeapon.proficiencyId === 'bows' || effectiveWeapon.id === 'bows';
    const attackColor = isFire ? 0xf97316 : isLightning ? 0x38bdf8 : isIce ? 0x67e8f9 : isHoly ? 0xfacc15 : isDark ? 0xa855f7 : isArcane ? 0xc084fc : isWater ? 0x0284c7 : isEarth ? 0x78350f : isNature ? 0x16a34a : isWind ? 0xa7f3d0 : isRangedBow ? 0xf59e0b : isFist ? 0xf97316 : 0x3b82f6;
    if (isLightning) {
      this.createLightningBoltEffect(member.x, member.y, target.x, target.y);
    } else if (isHoly) {
      this.createHolySmiteEffect(member.x, member.y, target.x, target.y);
    } else if (isDark) {
      this.createDarkBoltEffect(member.x, member.y, target.x, target.y);
    } else if (isArcane) {
      this.createArcaneBoltEffect(member.x, member.y, target.x, target.y);
    } else {
      this.createAttackEffect(member.x, member.y, target.x, target.y, attackColor);
    }
    if (isFire) {
      this.createFireExplosionEffect(target.x, target.y);
    } else if (isIce || isWater) {
      this.createFrostEffect(target.x, target.y);
    } else if (isHoly) {
      this.createHolyImpactEffect(target.x, target.y);
    } else if (isDark) {
      this.createDarkImpactEffect(target.x, target.y);
    } else if (isArcane) {
      this.createArcaneImpactEffect(target.x, target.y);
    } else if (isEarth || isNature || isWind) {
      this.createAttackEffect(target.x, target.y, target.x, target.y, attackColor);
    }

    const hitRoll = Math.random();
    const isHit = hitRoll < effectiveAccuracy;

    if (!isHit) {
      console.log(
        `[Combat] ${member.entityName} attacks ${target.entityName} with ${effectiveWeapon.name} but MISSED! (Hit Chance: ${(effectiveAccuracy * 100).toFixed(1)}%${isDW ? ` [DW Penalty: -${(dwPenalty * 100).toFixed(0)}%]` : ''}, Roll: ${(hitRoll * 100).toFixed(1)}%)`
      );
      this.createFloatingText(target.x, target.y - 10, 'MISS', '#9ca3af');
      return false;
    }

    let damage = effectiveBaseDamage;
    let flatBonusDmg = 0;
    if (member.activeStatusEffects) {
      for (const activeEffect of member.activeStatusEffects.values()) {
        if (activeEffect.def?.flatBonusDamage) {
          flatBonusDmg += activeEffect.def.flatBonusDamage;
        }
      }
    }
    if (flatBonusDmg > 0) {
      damage += flatBonusDmg;
      this.createFloatingText(target.x, target.y - 24, `+${flatBonusDmg} HOLY!`, '#facc15');
    }
    const passiveImbuement = this.getPassiveImbuement(member);
    if (passiveImbuement?.bonusDamagePercent) {
      damage *= (1 + passiveImbuement.bonusDamagePercent);
    }
    let statusBonusDamagePercent = 0;
    if (member.activeStatusEffects) {
      for (const activeEffect of member.activeStatusEffects.values()) {
        if (activeEffect.def?.bonusDamagePercent) {
          statusBonusDamagePercent += activeEffect.def.bonusDamagePercent;
        }
      }
    }
    const activeClassDef = DataLoader.getInstance().getClass(member.activeClass || (member.progression as any)?.activeClassId);
    if (activeClassDef?.selfCraftedWeaponBonus && member.equippedWeapon) {
      const inst = GameState.getInstance().getGearInstance(member.equippedWeapon.id);
      if (inst && inst.crafterId && inst.crafterId === member.id) {
        statusBonusDamagePercent += activeClassDef.selfCraftedWeaponBonus;
      }
    }
    if (statusBonusDamagePercent > 0) {
      damage *= (1 + statusBonusDamagePercent);
    }

    // Attribute damage multiplier (STR for physical melee/dry staff, DEX for ranged, INT for magic)
    const isSpell = effectiveWeapon.category === 'magic';
    const isRanged = effectiveWeapon.category === 'ranged';
    const attrMult = isSpell
      ? (member.intMultiplier ?? (1 + 0.02 * ((member.intelligence ?? 1.0) - 1))) * (member.getEffectiveSpellDamageMultiplier ? member.getEffectiveSpellDamageMultiplier() : (member.classSpellDamageMultiplier ?? 1.0))
      : isRanged
        ? (member.dexMultiplier ?? (1 + 0.02 * ((member.dexterity ?? 1.0) - 1)))
        : (member.strMultiplier ?? (1 + 0.02 * ((member.strength ?? 1.0) - 1)));
    damage *= attrMult;
    const outMult = this.getOutgoingDamageMultiplier(member);
    if (outMult !== 1.0) {
      damage *= outMult;
    }

    // Critical Strike & Life Steal
    const pRng = this.getCombatPassiveRng();
    const hiddenSystem = HiddenSkillSystem.getInstance();
    if (member.progression) {
      // 1. Critical Strike growth proc on damaging hit
      const critDef = hiddenSystem.getSkillDef('critical_strike');
      if (critDef) {
        hiddenSystem.rollProc(critDef, { inCombat: true, equippedWeapon: effectiveWeapon }, member.progression, pRng);
      }
      // 2. Critical Strike damage multiplier once Lv >= 1
      const critLvl = member.progression.getProficiencyLevel('critical_strike');
      if (critLvl >= 1) {
        const luckCfg = DataLoader.getInstance().getLuckConfig();
        const critChance = (luckCfg.critChanceBase ?? 0.01) + (luckCfg.critChancePerLevel ?? 0.002) * critLvl;
        if (pRng() < critChance) {
          const critMult = (luckCfg.critDamageBaseMultiplier ?? 1.5) + (luckCfg.critDamagePerLevelMultiplier ?? 0.005) * critLvl;
          damage *= critMult;
          this.createFloatingText(target.x, target.y - 30, 'CRIT!', '#facc15');
        }
      }

      // 3. Life Steal (melee weapon only)
      const isMeleeWeapon = !['ranged', 'bows', 'bow', 'crossbows', 'crossbow', 'throwing', 'throwing_weapons', 'staff', 'magic'].includes((effectiveWeapon.category || '').toLowerCase()) && !['ranged', 'bows', 'bow', 'crossbows', 'crossbow', 'throwing', 'throwing_weapons', 'staff', 'magic'].includes((effectiveWeapon.id || '').toLowerCase());
      if (isMeleeWeapon) {
        const lsDef = hiddenSystem.getSkillDef('life_steal');
        if (lsDef) {
          hiddenSystem.rollProc(lsDef, { inCombat: true, equippedWeapon: effectiveWeapon }, member.progression, pRng);
        }
        const lsLvl = member.progression.getProficiencyLevel('life_steal');
        if (lsLvl >= 1 && damage > 0) {
          const luckCfg = DataLoader.getInstance().getLuckConfig();
          const lsPercent = (luckCfg.lifeStealPerLevel ?? 0.001) * lsLvl;
          if (lsPercent > 0) {
            const healedAmount = Math.max(1, Math.round(damage * lsPercent));
            const actualHealed = member.heal(healedAmount);
            if (actualHealed > 0) {
              this.createHealEffect(member.x, member.y);
              this.createFloatingText(member.x, member.y - 12, `+${actualHealed} HP (LEECH)`, '#22c55e');
            }
          }
        }
      }
    }

    let totalSiphon = 0;
    if (member.activeStatusEffects) {
      for (const activeEffect of member.activeStatusEffects.values()) {
        if (activeEffect.def?.energySiphonOnHit) {
          totalSiphon += activeEffect.def.energySiphonOnHit;
        }
      }
    }
    if (totalSiphon > 0) {
      const maxEnergy = member.maxEnergy ?? 100;
      member.energy = Math.min(maxEnergy, (member.energy ?? 0) + totalSiphon);
      this.createFloatingText(member.x, member.y - 20, `RUNIC SIPHON! +${totalSiphon} EN`, '#818cf8');
    }
    console.log(
      `[Combat] ${member.entityName} attacks ${target.entityName} with ${effectiveWeapon.name} for ${damage.toFixed(1)} damage! (Base: ${effectiveWeapon.baseDamage}, Lv ${weaponLevel} Bonus: +${(weaponLevel * damageBonusPerLevel).toFixed(1)}, Accuracy: ${(effectiveAccuracy * 100).toFixed(1)}%${isDW ? ` [DW Penalty -${(dwPenalty * 100).toFixed(0)}%]` : ''}${passiveImbuement?.bonusDamagePercent ? ` [Passive Imbuement: +${(passiveImbuement.bonusDamagePercent * 100).toFixed(0)}%]` : ''})`
    );
    const dmgColor = isFire ? '#f97316' : isLightning ? '#38bdf8' : isIce ? '#67e8f9' : isHoly ? '#facc15' : isDark ? '#a855f7' : isArcane ? '#c084fc' : isWater ? '#0284c7' : isEarth ? '#b45309' : isNature ? '#16a34a' : isWind ? '#a7f3d0' : isRangedBow ? '#f59e0b' : isFist ? '#f97316' : '#38bdf8';
    const hitText = isFist ? `PUNCH! -${damage.toFixed(1)}` : `-${damage.toFixed(1)}`;
    this.createFloatingText(target.x, target.y - 10, hitText, dmgColor);

    if (damage > 0 && member.coating && member.coating.hitsRemaining > 0) {
      this.checkAndApplyWeaponCoating(member, target, isSpell);
    }

    this.checkAndApplyBleed(member, target, effectiveWeapon);
    this.checkAndApplyBurn(member, target, effectiveWeapon);
    this.checkAndApplyStun(member, target, effectiveWeapon);
    this.checkAndApplyShock(member, target, effectiveWeapon);
    this.checkAndApplySlow(member, target, effectiveWeapon);
    this.checkAndApplyCurse(member, target, effectiveWeapon, weaponLevel);
    this.checkAndApplyPoison(member, target, effectiveWeapon, weaponLevel);
    this.checkAndApplyFrostbite(member, target, effectiveWeapon);
    if (isHoly) {
      this.applyHolyRadiance(member, target, effectiveWeapon, weaponLevel);
    }
    if (isArcane) {
      this.applyArcaneManaSiphon(member, target, effectiveWeapon, weaponLevel);
    }
    if (isWater) {
      this.applyWaterTidalHeal(member, target, effectiveWeapon, weaponLevel);
    }
    if (isEarth) {
      this.applyEarthStoneskin(member, effectiveWeapon);
    }
    if (isNature) {
      this.applyNatureRegrowth(member, effectiveWeapon);
    }
    if (passiveImbuement?.proc) {
      this.checkAndApplyPassiveImbuementProc(member, target, passiveImbuement.proc);
    }

    // Chain targeting for weapons with chainTargets (e.g. Lightning Magic)
    if (effectiveWeapon.chainTargets && effectiveWeapon.chainTargets > 0) {
      const maxHops = effectiveWeapon.chainTargets;
      const hopRange = effectiveWeapon.chainHopRangeTiles ?? 3;
      const falloff = effectiveWeapon.chainDamageFalloff ?? 0.30;
      const chainedEnemies = new Set<Entity>([target]);
      let currentSource: Entity = target;
      let currentDmg = damage;

      for (let hop = 1; hop <= maxHops; hop++) {
        let closestEnemy: Enemy | null = null;
        let closestDist = Infinity;

        for (const candidate of this.enemies) {
          if (candidate.state === 'dead' || candidate.state === 'downed') continue;
          if (chainedEnemies.has(candidate)) continue;

          const cdx = Math.abs(candidate.gridPos.x - currentSource.gridPos.x);
          const cdy = Math.abs(candidate.gridPos.y - currentSource.gridPos.y);
          const dist = Math.max(cdx, cdy);
          if (dist > 0 && dist <= hopRange && dist < closestDist) {
            closestDist = dist;
            closestEnemy = candidate;
          }
        }

        if (!closestEnemy) {
          break;
        }

        chainedEnemies.add(closestEnemy);
        currentDmg = currentDmg * (1 - falloff);
        console.log(`[Combat:Chain] ⚡ Chain hop ${hop} arcs to ${closestEnemy.entityName} for ${currentDmg.toFixed(1)} damage!`);
        this.createLightningChainEffect(currentSource.x, currentSource.y, closestEnemy.x, closestEnemy.y);
        this.createFloatingText(closestEnemy.x, closestEnemy.y - 10, `-${currentDmg.toFixed(1)} (Chain)`, '#38bdf8');
        this.checkAndApplyShock(member, closestEnemy, effectiveWeapon);
        this.lastCombatTimeMs = time;
        closestEnemy.isAggroed = true;
        const chainDowned = closestEnemy.takeDamage(currentDmg, member);
        if (chainDowned) {
          this.handleTargetDefeated(member, closestEnemy, weaponId);
        }
        currentSource = closestEnemy;
      }
    }

    // Ranged AoE splash if weapon has aoeRadiusTiles
    if (effectiveWeapon.aoeRadiusTiles && effectiveWeapon.aoeRadiusTiles > 0) {
      const aoeRadius = effectiveWeapon.aoeRadiusTiles;
      const splashPercent = effectiveWeapon.aoeSplashPercent ?? 0.50;
      const splashDmg = damage * splashPercent;
      for (const enemy of this.enemies) {
        if (enemy === target || enemy.state === 'dead' || enemy.state === 'downed') continue;
        const edx = Math.abs(enemy.gridPos.x - target.gridPos.x);
        const edy = Math.abs(enemy.gridPos.y - target.gridPos.y);
        if (Math.max(edx, edy) <= aoeRadius) {
          console.log(`[Combat:AoE] ${enemy.entityName} caught in fire splash for ${splashDmg.toFixed(1)} damage!`);
          this.createFloatingText(enemy.x, enemy.y - 10, `-${splashDmg.toFixed(1)} (Splash)`, '#f97316');
          this.checkAndApplyBurn(member, enemy, effectiveWeapon);
          if (enemy.enemyData?.tier !== 'critter') {
            this.lastCombatTimeMs = time;
            enemy.isAggroed = true;
          }
          if (splashDmg > 0 && member.coating && member.coating.hitsRemaining > 0) {
            this.checkAndApplyWeaponCoating(member, enemy, isSpell);
          }
          const splashDowned = enemy.takeDamage(splashDmg, member);
          if (splashDowned) {
            this.handleTargetDefeated(member, enemy, weaponId);
          }
        }
      }
    }

    // Piercing Line targeting for weapons with pierceLineTargets (e.g. Wind Magic)
    if (effectiveWeapon.pierceLineTargets && effectiveWeapon.pierceLineTargets > 1 && this.enemies) {
      this.applyWindLinePierce(member, target, damage, effectiveWeapon, weaponId);
    }

    if (member.progression) {
      const result = member.progression.addProficiencyExp(weaponId, 2);
      if (result && result.leveledUp) {
        const newLevel = member.progression.getProficiencyLevel(weaponId);
        this.createFloatingText(member.x, member.y - 20, `${effectiveWeapon.name} Level ${newLevel}!`, '#22c55e');
      }

      const crossTrain = member.equippedWeapon?.castCrossTraining;
      if (crossTrain && effectiveWeapon.category === 'magic' && member.equippedWeapon) {
        const conduitSpell = dataLoader.getSpellForConduit(member.equippedWeapon);
        const conduitSpellId = conduitSpell ? (conduitSpell.proficiencyId ?? conduitSpell.id) : null;
        if (conduitSpellId && weaponId === conduitSpellId) {
          const ctResult = member.progression.addProficiencyExp(crossTrain.proficiencyId, crossTrain.amount);
          if (ctResult && ctResult.leveledUp) {
            const newCtLevel = member.progression.getProficiencyLevel(crossTrain.proficiencyId);
            this.createFloatingText(member.x, member.y - 35, `${crossTrain.proficiencyId.replace('_', ' ').toUpperCase()} Level ${newCtLevel}!`, '#22c55e');
          }
        }
      }

      if (passiveImbuement?.secondaryExp) {
        const secProf = passiveImbuement.secondaryExp.proficiency;
        const secExp = passiveImbuement.secondaryExp.exp ?? (passiveImbuement.secondaryExp.share !== undefined ? Math.round(2 * passiveImbuement.secondaryExp.share) : 1);
        if (secProf) {
          const secResult = member.progression.addProficiencyExp(secProf, secExp);
          if (secResult && secResult.leveledUp) {
            const newSecLevel = member.progression.getProficiencyLevel(secProf);
            this.createFloatingText(member.x, member.y - 35, `${secProf.replace('_', ' ').toUpperCase()} Level ${newSecLevel}!`, '#a855f7');
          }
        }
      }
      member?.awardArmorWearExp?.('attack');
    }

    const isCritter = target instanceof Enemy && target.enemyData?.tier === 'critter';
    if (!isCritter) {
      this.lastCombatTimeMs = time;
      if (target.state !== 'dead' && target.state !== 'downed') (target as any).isAggroed = true;
    }
    const targetDowned = target.takeDamage(damage, member);

    // Glacial Sovereign: Frost Thorns reflection against melee attackers while Glaciated
    if (target instanceof Enemy && (target as any).isGlaciated && (target as any).enemyData?.id === 'glacial_sovereign' && !targetDowned) {
      const dist = Math.hypot(member.gridPos.x - target.gridPos.x, member.gridPos.y - target.gridPos.y);
      if (dist <= 1.5) {
        const reflectDamage = Math.max(1, Math.round(damage * 0.15));
        const memDowned = member.takeDamage(reflectDamage, target);
        this.createFloatingText(member.x, member.y - 14, `-${reflectDamage} (FROST THORNS!)`, '#67e8f9');
        console.log(`[Combat:FrostThorns] ❄️ ${target.entityName}'s Frost Thorns reflect ${reflectDamage} frost damage to ${member.entityName}!`);
        if (memDowned) {
          member.clearTarget();
        }
      }
    }

    if (targetDowned) {
      this.handleTargetDefeated(member, target, weaponId);
    }

    return true;
  }

  public applyHolyRadiance(
    caster: Player,
    _target: Entity,
    weaponDef: WeaponDef,
    weaponLevel: number
  ): void {
    const baseHeal = weaponDef.radianceHealAmount ?? 3;
    const healBonusPerLevel = weaponDef.levelBonus?.radianceHealPerLevel ?? 0.1;
    const healAmount = Math.max(1, Math.round(baseHeal + weaponLevel * healBonusPerLevel));

    const radiusTiles = weaponDef.attackRangeTiles ?? 4;
    const casterTile = {
      x: Math.floor(caster.x / caster.tileSize),
      y: Math.floor(caster.y / caster.tileSize)
    };

    const candidates = this.party && this.party.length > 0 ? this.party : [caster];
    let bestCandidate: Player | null = null;
    let lowestHpRatio = 1.0;

    for (const ally of candidates) {
      if (ally.state === 'dead' || ally.state === 'downed' || (ally.hp <= 0 && ally.criticalHp <= 0)) continue;
      const aTile = {
        x: Math.floor(ally.x / ally.tileSize),
        y: Math.floor(ally.y / ally.tileSize)
      };
      const dist = Math.max(Math.abs(casterTile.x - aTile.x), Math.abs(casterTile.y - aTile.y));
      if (dist <= radiusTiles && (ally.hp < ally.maxHp || ally.criticalHp < ally.maxCriticalHp)) {
        const hpRatio = (ally.hp + ally.criticalHp) / (ally.maxHp + ally.maxCriticalHp);
        if (hpRatio < lowestHpRatio) {
          lowestHpRatio = hpRatio;
          bestCandidate = ally;
        }
      }
    }

    if (bestCandidate) {
      const restored = bestCandidate.heal(healAmount);
      if (restored > 0) {
        this.createHealEffect(bestCandidate.x, bestCandidate.y);
        this.createFloatingText(bestCandidate.x, bestCandidate.y - 14, `+${restored} HP (Radiance)`, '#22c55e');
        console.log(
          `[Combat:Holy] ☀️ Radiance pulse healed ${bestCandidate.entityName} for ${restored} HP! (HP: ${bestCandidate.hp}/${bestCandidate.maxHp}, Crit: ${bestCandidate.criticalHp}/${bestCandidate.maxCriticalHp})`
        );
      }
    }
  }

  public applyArcaneManaSiphon(
    caster: Player,
    target: Entity,
    weaponDef: WeaponDef,
    weaponLevel: number
  ): void {
    const baseSiphon = weaponDef.manaSiphonAmount ?? 4;
    const siphonBonusPerLevel = weaponDef.levelBonus?.manaSiphonPerLevel ?? 0.1;
    const siphonAmount = Math.max(1, Math.round(baseSiphon + weaponLevel * siphonBonusPerLevel));

    const oldEnergy = caster.energy ?? 0;
    const maxEnergy = caster.maxEnergy ?? 100;
    const actualRestored = Math.min(maxEnergy - oldEnergy, siphonAmount);
    caster.energy = Math.min(maxEnergy, oldEnergy + siphonAmount);

    this.createArcaneSiphonEffect(target.x, target.y, caster.x, caster.y);
    this.createFloatingText(caster.x, caster.y - 14, `+${siphonAmount} EN (Siphon)`, '#c084fc');
    console.log(
      `[Combat:Arcane] ✨ Mana Siphon siphoned ${siphonAmount} Energy from ${target.entityName} to ${caster.entityName}! (Restored: +${actualRestored.toFixed(1)}, EN: ${caster.energy.toFixed(1)}/${maxEnergy})`
    );
  }

  public applyWaterTidalHeal(
    caster: Player,
    _target: Entity,
    weaponDef: WeaponDef,
    weaponLevel: number
  ): void {
    const baseHeal = weaponDef.tidalHealAmount ?? 2;
    const healBonusPerLevel = weaponDef.levelBonus?.tidalHealPerLevel ?? 0.1;
    const healAmount = Math.max(1, Math.round(baseHeal + weaponLevel * healBonusPerLevel));

    const radiusTiles = weaponDef.attackRangeTiles ?? 4;
    const casterTile = {
      x: Math.floor(caster.x / caster.tileSize),
      y: Math.floor(caster.y / caster.tileSize)
    };

    const candidates = this.party && this.party.length > 0 ? this.party : [caster];
    let bestCandidate: Player | null = null;
    let lowestHpRatio = 1.0;

    for (const ally of candidates) {
      if (ally.state === 'dead' || ally.state === 'downed' || (ally.hp <= 0 && ally.criticalHp <= 0)) continue;
      const aTile = {
        x: Math.floor(ally.x / ally.tileSize),
        y: Math.floor(ally.y / ally.tileSize)
      };
      const dist = Math.max(Math.abs(casterTile.x - aTile.x), Math.abs(casterTile.y - aTile.y));
      if (dist <= radiusTiles && (ally.hp < ally.maxHp || ally.criticalHp < ally.maxCriticalHp)) {
        const hpRatio = (ally.hp + ally.criticalHp) / (ally.maxHp + ally.maxCriticalHp);
        if (hpRatio < lowestHpRatio) {
          lowestHpRatio = hpRatio;
          bestCandidate = ally;
        }
      }
    }

    if (bestCandidate) {
      const restored = bestCandidate.heal(healAmount);
      if (restored > 0) {
        this.createHealEffect(bestCandidate.x, bestCandidate.y);
        this.createFloatingText(bestCandidate.x, bestCandidate.y - 14, `+${restored} HP (Tidal)`, '#0284c7');
        console.log(
          `[Combat:Water] 🌊 Tidal surge healed ${bestCandidate.entityName} for ${restored} HP! (HP: ${bestCandidate.hp}/${bestCandidate.maxHp}, Crit: ${bestCandidate.criticalHp}/${bestCandidate.maxCriticalHp})`
        );
      }
    }
  }

  public applyEarthStoneskin(
    caster: Player,
    weaponDef: WeaponDef
  ): void {
    const candidates = this.party && this.party.length > 0 ? this.party : [caster];
    const stoneskinDef = DataLoader.getInstance().getStatusEffect('stoneskin') || {
      id: 'stoneskin',
      name: 'Stoneskin',
      durationMs: weaponDef.stoneskinDurationMs ?? 4000,
      tickIntervalMs: 4000,
      damagePerTick: 0,
      damageTakenMultiplier: 0.90,
      isHarmful: false,
      color: '#a8a29e'
    };

    for (const ally of candidates) {
      if (ally.state === 'dead' || ally.state === 'downed' || (ally.hp <= 0 && ally.criticalHp <= 0)) continue;
      ally.applyStatusEffect(stoneskinDef);
      this.createFloatingText(ally.x, ally.y - 16, 'STONESKIN!', '#a8a29e');
    }
    console.log(`[Combat:Earth] 🪨 Stoneskin applied to party (-10% damage taken for 4s)!`);
  }

  public applyNatureRegrowth(
    caster: Player,
    weaponDef: WeaponDef
  ): void {
    const radiusTiles = weaponDef.attackRangeTiles ?? 4;
    const casterTile = {
      x: Math.floor(caster.x / caster.tileSize),
      y: Math.floor(caster.y / caster.tileSize)
    };

    const candidates = this.party && this.party.length > 0 ? this.party : [caster];
    let bestCandidate: Player | null = null;
    let lowestHpRatio = 1.0;

    for (const ally of candidates) {
      if (ally.state === 'dead' || ally.state === 'downed' || (ally.hp <= 0 && ally.criticalHp <= 0)) continue;
      const aTile = {
        x: Math.floor(ally.x / ally.tileSize),
        y: Math.floor(ally.y / ally.tileSize)
      };
      const dist = Math.max(Math.abs(casterTile.x - aTile.x), Math.abs(casterTile.y - aTile.y));
      if (dist <= radiusTiles && (ally.hp < ally.maxHp || ally.criticalHp < ally.maxCriticalHp)) {
        const hpRatio = (ally.hp + ally.criticalHp) / (ally.maxHp + ally.maxCriticalHp);
        if (hpRatio < lowestHpRatio) {
          lowestHpRatio = hpRatio;
          bestCandidate = ally;
        }
      }
    }

    const targetAlly = bestCandidate || caster;
    if (targetAlly.state === 'dead' || targetAlly.state === 'downed' || (targetAlly.hp <= 0 && targetAlly.criticalHp <= 0)) return;

    // Director Rule: Exactly one active Regrowth per caster
    const oldTarget = this.casterRegrowthTargets.get(caster.id);
    if (oldTarget && oldTarget !== targetAlly && oldTarget.hasStatusEffect('regrowth')) {
      oldTarget.removeStatusEffect('regrowth');
      console.log(`[Combat:Nature] 🌿 Regrowth shifted from ${oldTarget.entityName} to ${targetAlly.entityName}!`);
    }

    const regrowthDef = DataLoader.getInstance().getStatusEffect('regrowth') || {
      id: 'regrowth',
      name: 'Regrowth',
      durationMs: weaponDef.regrowthDurationMs ?? 4000,
      tickIntervalMs: 1000,
      damagePerTick: 0,
      healPerTick: 1,
      isHarmful: false,
      color: '#22c55e'
    };

    targetAlly.applyStatusEffect(regrowthDef);
    this.casterRegrowthTargets.set(caster.id, targetAlly);
    this.createFloatingText(targetAlly.x, targetAlly.y - 16, 'REGROWTH!', '#22c55e');
    console.log(`[Combat:Nature] 🌿 Regrowth placed on ${targetAlly.entityName} (1 HP/s for 4s)!`);
  }

  public applyWindLinePierce(
    caster: Player,
    primaryTarget: Entity,
    damage: number,
    _weaponDef: WeaponDef,
    weaponId: string
  ): void {
    if (!this.enemies || this.enemies.length === 0) return;

    const dx = primaryTarget.x - caster.x;
    const dy = primaryTarget.y - caster.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len === 0) return;

    const ux = dx / len;
    const uy = dy / len;
    const tileSize = primaryTarget.tileSize || 32;
    const maxPastDist = 3.0 * tileSize + 4; // up to 3 tiles past primary target
    const maxCorridorHalfWidth = 1.0 * tileSize; // 1-tile corridor

    const candidates: { enemy: Enemy; proj: number }[] = [];

    for (const enemy of this.enemies) {
      if (enemy === primaryTarget || enemy.state === 'dead' || enemy.state === 'downed' || this.isEnemySealedInVault(enemy)) continue;

      const ex = enemy.x - primaryTarget.x;
      const ey = enemy.y - primaryTarget.y;

      // Projection along the shot line (must be > 0, i.e., behind primary target)
      const proj = ex * ux + ey * uy;
      if (proj <= 0 || proj > maxPastDist) continue;

      // Perpendicular distance from shot centerline
      const perp = Math.abs(ex * uy - ey * ux);
      if (perp > maxCorridorHalfWidth) continue;

      candidates.push({ enemy, proj });
    }

    // Sort nearest to primary target first
    candidates.sort((a, b) => a.proj - b.proj);

    // Hit up to 2 extra enemies behind primary target
    const hitList = candidates.slice(0, 2);
    for (let i = 0; i < hitList.length; i++) {
      const { enemy } = hitList[i];
      console.log(`[Combat:Wind] 💨 Piercing wind slices through ${enemy.entityName} for ${damage.toFixed(1)} damage!`);
      this.createAttackEffect(primaryTarget.x, primaryTarget.y, enemy.x, enemy.y, 0xa7f3d0);
      this.createFloatingText(enemy.x, enemy.y - 10, `-${damage.toFixed(1)} (Pierce)`, '#a7f3d0');
      if (enemy.enemyData?.tier !== 'critter') {
        enemy.isAggroed = true;
      }
      const downed = enemy.takeDamage(damage, caster);
      if (downed) {
        this.handleTargetDefeated(caster, enemy, weaponId);
      }
    }
  }

  public handleTargetDefeated(killer: Player, target: Entity, weaponId: string): void {
    console.log(`[Combat] ${target.entityName} defeated/downed by ${killer.entityName}!`);
    const result = killer.progression.addProficiencyExp(weaponId, 4);
    if (result.leveledUp) {
      const newLevel = killer.progression.getProficiencyLevel(weaponId);
      this.createFloatingText(killer.x, killer.y - 20, `Level Up! Level ${newLevel}`, '#22c55e');
    }

    const isKillerScoutSidearm = (killer.activeClass === 'scout' || (killer.progression && killer.progression.getClassLevel('scout') > 0)) &&
      (killer.equippedWeapon?.proficiencyId === 'bows' || killer.equippedWeapon?.id === 'bows' || killer.equippedWeapon?.category === 'ranged') &&
      (killer.offhandWeapon?.proficiencyId === 'daggers' || killer.offhandWeapon?.id === 'daggers');
    const isKillerJavelinSidearm = (killer.activeClass === 'javelin' || (killer.progression && killer.progression.getClassLevel('javelin') > 0)) &&
      killer.offhandWeapon && (killer.offhandWeapon.proficiencyId === 'throwing_weapons' || killer.offhandWeapon.id === 'throwing_weapons' || killer.offhandWeapon.proficiencyId === 'spears' || killer.offhandWeapon.id === 'spears');
    const isKillerThrowerSidearm = (killer.activeClass === 'thrower' || (killer.progression && killer.progression.getClassLevel('thrower') > 0)) &&
      killer.offhandWeapon && (killer.offhandWeapon.proficiencyId === 'throwing_weapons' || killer.offhandWeapon.id === 'throwing_weapons' || killer.offhandWeapon.proficiencyId === 'daggers' || killer.offhandWeapon.id === 'daggers');
    const isKillerSidearm = isKillerScoutSidearm || isKillerJavelinSidearm || isKillerThrowerSidearm;

    if ((killer.isDualWielding() || isKillerSidearm) && killer.offhandWeapon) {
      killer.progression.addProficiencyExp(killer.offhandWeapon.proficiencyId ?? killer.offhandWeapon.id, 2);
      if (this.isLegitimatelyDualWielding(killer)) {
        killer.progression.addProficiencyExp('dual_wielding', 2);
      }
    }

    killer?.awardArmorWearExp?.('kill');

    // Milestone 14 & 34: Class EXP kill hook (scaled by enemy tier: Critter 0, Common +25, Elite +50, Epic +100, Boss +250)
    if (killer.activeClass) {
      const tier = (target instanceof Enemy) ? target.enemyData.tier : 'common';
      const classExpAmount = tier === 'critter' ? 0 : tier === 'boss' ? 250 : tier === 'epic' ? 100 : tier === 'elite' ? 50 : 25;
      if (classExpAmount > 0) {
        const classResult = killer.progression.addClassExp(killer.activeClass, classExpAmount);
        const activeName = killer.activeClass.toUpperCase();
        const expColor = tier === 'boss' ? '#ef4444' : tier === 'epic' ? '#c084fc' : '#f59e0b';
        this.createFloatingText(killer.x, killer.y - 12, `+${classExpAmount} ${activeName} EXP`, expColor);
        if (classResult.leveledUp) {
          const newClassLvl = killer.progression.getClassLevel(killer.activeClass);
          this.createFloatingText(killer.x, killer.y - 30, `Class Level Up! ${activeName} Lv ${newClassLvl}!`, expColor);
          killer.checkSkillUnlocks();
        }
      }
    }

    // Clear target for all party members who had targeted this enemy.
    // INVARIANT: On enemy defeat, members call clearTarget() -> stopMovement().
    // They hold their exact combat positions without automatic re-formation.
    // Formation resumes only when the player issues the next manual movement command.
    for (const member of this.party) {
      if (member.targetEntity === target) {
        member.clearTarget();
      }
    }

    if (target instanceof Enemy) {
      this.enemyTargets.delete(target);
      const gameState = GameState.getInstance();
      const isBoss = target.enemyData.tier === 'boss';

      // Luck Proc & Fortune Trigger on kill (critters never roll Luck)
      let fortuneTriggerProcced = false;
      const lRng = this.getLuckRng();
      if (target.enemyData.tier !== 'critter' && killer && killer.progression) {
        const luckDef = HiddenSkillSystem.getInstance().getSkillDef('luck');
        if (luckDef) {
          const res = HiddenSkillSystem.getInstance().rollProc(luckDef, { inCombat: true }, killer.progression, lRng);
          if (res.procced) {
            const luckCfg = DataLoader.getInstance().getLuckConfig();
            if (lRng() < (luckCfg.fortuneTriggerChance ?? 0.05)) {
              fortuneTriggerProcced = true;
              if (typeof killer.progression.recordTrigger === 'function') killer.progression.recordTrigger('Fortune Trigger', 1);
              if (typeof killer.progression.isClassUnlocked === 'function' && killer.progression.isClassUnlocked('lady_fortune')) {
                if (typeof killer.progression.addClassExp === 'function') killer.progression.addClassExp('lady_fortune', luckCfg.ladyFortuneExpPerFortuneTrigger ?? 50);
              }
              const msg = `✨ Fortune smiles on ${killer.entityName}!`;
              this.createFloatingText(killer.x, killer.y - 40, msg, '#facc15');
              const hud = (this.scene as any)?.hud;
              if (hud && typeof hud.showToast === 'function') {
                hud.showToast(msg, 'success', 3500);
              }
              // Lady Fortune's Blessing (Lv 40 node)
              if (typeof killer.progression.isClassUnlocked === 'function' && killer.progression.isClassUnlocked('lady_fortune') && (typeof killer.progression.getClassLevel === 'function' ? killer.progression.getClassLevel('lady_fortune') : 0) >= 40) {
                const party = this.party && this.party.length > 0 ? this.party : [killer];
                const blessingDef = DataLoader.getInstance().getStatusEffect('fortunes_blessing');
                if (blessingDef) {
                  for (const member of party) {
                    if (member.state !== 'dead' && member.state !== 'downed' && (member.hp > 0 || member.criticalHp > 0)) {
                      member.applyStatusEffect(blessingDef);
                    }
                  }
                }
              }
            }
          }
        }
      }

      let recipient: Player = killer;
      if (!recipient || recipient.state === 'downed' || recipient.state === 'dead' || (recipient.hp <= 0 && recipient.criticalHp <= 0)) {
        recipient = (this.party && this.party[0]) ? this.party[0] : killer;
      }

      // Milestone: Research Points Kill Rewards (Elite, Epic, Boss)
      const rpReward = CombatSystem.calculateResearchPointsForEnemy(target.enemyData);
      if (rpReward > 0) {
        gameState.addResearchPoints(rpReward);
        const rpColor = isBoss ? '#ef4444' : target.enemyData.tier === 'epic' ? '#c084fc' : '#38bdf8';
        this.createFloatingText(target.x, target.y - 48, `+${rpReward} RP`, rpColor);
        const hud = (this.scene as any)?.hud;
        if (hud && typeof hud.showToast === 'function') {
          hud.showToast(`🔬 Defeated ${target.enemyData.name}! (+${rpReward} Research Points)`, 'success', 3000);
        }
        console.log(
          `[Combat] 🔬 Defeated ${target.enemyData.tier.toUpperCase()} ${target.enemyData.name}! Awarded +${rpReward} Research Points. (Total: ${gameState.getResearchPoints()})`
        );
      }

      if (isBoss) {
        // Milestone: Environments Every 5 Floors & Area Boss Gates
        // Defeating an area boss unlocks the gate permanently and for the current run
        gameState.recordDefeatedAreaBoss(target.enemyData.id);
        if (this.scene && typeof (this.scene as any).onAreaBossDefeated === 'function') {
          (this.scene as any).onAreaBossDefeated(target.enemyData.id);
        }
      }

      // Roll and award harvest drops (excluding Skinning and Butchering items moved to manual corpse interaction)
      if (target.enemyData.harvest && target.enemyData.harvest.length > 0) {
        const validHarvest = target.enemyData.harvest.filter(
          (h) => h.method !== 'skinning' &&
                 h.method !== 'butchering' &&
                 !['wolf_pelt', 'spider_silk', 'wolf_meat', 'monster_meat'].includes(h.item)
        );


        const matRng = this.materialLootRng || Math.random;

        if (target.enemyData.tier === 'common') {
          const chosen = CombatSystem.rollCommonEnemyDrop(target.enemyData, matRng);
          if (chosen) {
            if (recipient) {
              recipient.addItem(chosen.item, 1);
            } else {
              gameState.addItem(chosen.item, 1);
            }
            const itemName = chosen.item.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
            const isRare = chosen.method === 'rare_drop';
            const floatColor = isRare ? '#f59e0b' : '#34d399';
            this.createFloatingText(target.x, target.y - 35, `+1 ${itemName}`, floatColor);
          }
          if (fortuneTriggerProcced) {
            const jackpot = typeof killer?.progression?.isClassUnlocked === 'function' && killer.progression.isClassUnlocked('lady_fortune') && (typeof killer.progression.getClassLevel === 'function' ? killer.progression.getClassLevel('lady_fortune') : 0) >= 20;
            const luckCfg = DataLoader.getInstance().getLuckConfig();
            const extraCount = jackpot ? (luckCfg.jackpotExtraRollMultiplier ?? 2) : 1;
            for (let r = 0; r < extraCount; r++) {
              const extraChosen = CombatSystem.rollCommonEnemyDrop(target.enemyData, matRng);
              if (extraChosen) {
                if (recipient) {
                  recipient.addItem(extraChosen.item, 1);
                } else {
                  gameState.addItem(extraChosen.item, 1);
                }
                const itemName = extraChosen.item.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
                this.createFloatingText(target.x, target.y - (50 + r * 15), `+1 ${itemName} (Fortune)`, '#facc15');
              }
            }
          }
        } else if (target.enemyData.tier === 'elemental') {
          // Milestone: Magical Crafting - Elemental Enemy Drops
          // Guaranteed 1-2 Gemstones of elemental's own school (100% drop)
          // Holy elemental has 70% chance of 1 Healing Gemstone
          // Thematic secondary drops rolled by individual chance
          for (const h of validHarvest) {
            let shouldDrop = false;
            let count = 1;

            if (h.method === 'guaranteed') {
              shouldDrop = true;
              count = Array.isArray(h.amount)
                ? Math.floor(matRng() * (h.amount[1] - h.amount[0] + 1)) + h.amount[0]
                : (typeof h.amount === 'number' ? h.amount : 1);
            } else {
              const chance = (h as any).chance ?? (h.method === 'rare_drop' ? 0.35 : 0.5);
              if (matRng() < chance) {
                shouldDrop = true;
                count = Array.isArray(h.amount)
                  ? Math.floor(matRng() * (h.amount[1] - h.amount[0] + 1)) + h.amount[0]
                  : (typeof h.amount === 'number' ? h.amount : 1);
              }
            }

            if (shouldDrop && count > 0) {
              if (recipient) {
                recipient.addItem(h.item, count);
              } else {
                gameState.addItem(h.item, count);
              }
              const itemName = h.item.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
              const floatColor = h.method === 'guaranteed' ? '#38bdf8' : (h.item === 'healing_gemstone' ? '#fde047' : '#a78bfa');
              this.createFloatingText(target.x, target.y - 35, `+${count} ${itemName}`, floatColor);
            }
          }
        } else if (target.enemyData.id === 'bone_warden') {
          // Director-mandated drops for Bone Warden (Band 1 Crypts Boss):
          // 1. Guaranteed: 3 bone, 2 ore
          if (recipient) {
            recipient.addItem('bone', 3);
            recipient.addItem('ore', 2);
          } else {
            gameState.addItem('bone', 3);
            gameState.addItem('ore', 2);
          }
          this.createFloatingText(target.x, target.y - 35, '+3 Bone', '#e4e4e7');
          this.createFloatingText(target.x, target.y - 50, '+2 Ore', '#a1a1aa');
          // 2. Guaranteed 1 Gemstone: Holy or Dark 50/50
          const gemItem = matRng() < 0.50 ? 'holy_gemstone' : 'dark_gemstone';
          const gemName = gemItem === 'holy_gemstone' ? 'Holy Gemstone' : 'Dark Gemstone';
          if (recipient) recipient.addItem(gemItem, 1);
          else gameState.addItem(gemItem, 1);
          this.createFloatingText(target.x, target.y - 65, `+1 ${gemName}`, '#38bdf8');
        } else if (target.enemyData.id === 'magma_tyrant') {
          // Director-mandated drops for Magma Tyrant (Band 3 Milestone Boss):
          // 1. void_plate: 1 at 50%
          if (matRng() < 0.50) {
            if (recipient) recipient.addItem('void_plate', 1);
            else gameState.addItem('void_plate', 1);
            this.createFloatingText(target.x, target.y - 35, '+1 Void Plate', '#ef4444');
          }
          // 2. void_essence: 1 at 50%
          if (matRng() < 0.50) {
            if (recipient) recipient.addItem('void_essence', 1);
            else gameState.addItem('void_essence', 1);
            this.createFloatingText(target.x, target.y - 50, '+1 Void Essence', '#ef4444');
          }
          // 3. Gemstone: 1 guaranteed (Fire or Lightning 50/50)
          const gemItem = matRng() < 0.50 ? 'fire_gemstone' : 'lightning_gemstone';
          const gemName = gemItem === 'fire_gemstone' ? 'Fire Gemstone' : 'Lightning Gemstone';
          if (recipient) recipient.addItem(gemItem, 1);
          else gameState.addItem(gemItem, 1);
          this.createFloatingText(target.x, target.y - 65, `+1 ${gemName}`, '#38bdf8');
          // 4. void_core: 10% chase drop
          if (matRng() < 0.10) {
            if (recipient) recipient.addItem('void_core', 1);
            else gameState.addItem('void_core', 1);
            this.createFloatingText(target.x, target.y - 80, '+1 Void Core', '#c084fc');
          }
        } else {
          // Elite, Epic and Boss keep their existing tiered reward structure
          // Guaranteed Gemstones for Abyssal Colossus and Glacial Sovereign:
          if (target.enemyData.id === 'abyssal_colossus') {
            const roll = matRng();
            const gemItem = roll < 1 / 3 ? 'arcane_gemstone' : roll < 2 / 3 ? 'water_gemstone' : 'earth_gemstone';
            const gemName = gemItem === 'arcane_gemstone' ? 'Arcane Gemstone' : gemItem === 'water_gemstone' ? 'Water Gemstone' : 'Earth Gemstone';
            if (recipient) recipient.addItem(gemItem, 1);
            else gameState.addItem(gemItem, 1);
            this.createFloatingText(target.x, target.y - 65, `+1 ${gemName}`, '#38bdf8');
          } else if (target.enemyData.id === 'glacial_sovereign') {
            const gemItem = matRng() < 0.50 ? 'ice_gemstone' : 'wind_gemstone';
            const gemName = gemItem === 'ice_gemstone' ? 'Ice Gemstone' : 'Wind Gemstone';
            if (recipient) recipient.addItem(gemItem, 1);
            else gameState.addItem(gemItem, 1);
            this.createFloatingText(target.x, target.y - 65, `+1 ${gemName}`, '#38bdf8');
          }

          // Fortune Trigger extra rare drop rolls for Elite / Epic
          if (fortuneTriggerProcced && !isBoss) {
            const rareEntries = validHarvest.filter(h => h.method === 'rare_drop');
            if (rareEntries.length > 0) {
              const jackpot = typeof killer?.progression?.isClassUnlocked === 'function' && killer.progression.isClassUnlocked('lady_fortune') && (typeof killer.progression.getClassLevel === 'function' ? killer.progression.getClassLevel('lady_fortune') : 0) >= 20;
              const luckCfg = DataLoader.getInstance().getLuckConfig();
              const extraRolls = jackpot ? (luckCfg.jackpotExtraRollMultiplier ?? 2) : 1;
              for (let r = 0; r < extraRolls; r++) {
                for (const h of rareEntries) {
                  const rareChance = h.chance ?? 0.35;
                  if (matRng() < rareChance) {
                    const harvestCount = Array.isArray(h.amount)
                      ? Math.floor(matRng() * (h.amount[1] - h.amount[0] + 1)) + h.amount[0]
                      : typeof h.amount === 'number'
                      ? h.amount
                      : 1;
                    if (recipient) {
                      recipient.addItem(h.item, harvestCount);
                    } else {
                      gameState.addItem(h.item, harvestCount);
                    }
                    const itemName = h.item.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
                    this.createFloatingText(target.x, target.y - (50 + r * 15), `+${harvestCount} ${itemName} (Fortune)`, '#facc15');
                  }
                }
              }
            }
          }

          for (const h of validHarvest) {
            if (h.item === 'arcane_gemstone' || h.item === 'ice_gemstone') continue; // handled above
            if (h.method === 'firstKillGuaranteed') {
              const flagName = h.flag || `${h.item}Obtained`;
              const alreadyObtained = gameState.getWorldFlag(flagName);
              const shouldDrop = !alreadyObtained || matRng() < (h.chance ?? 0.15);
              if (shouldDrop) {
                const harvestCount = Array.isArray(h.amount)
                  ? Math.floor(matRng() * (h.amount[1] - h.amount[0] + 1)) + h.amount[0]
                  : typeof h.amount === 'number'
                  ? h.amount
                  : 1;
                gameState.setWorldFlag(flagName, true);
                gameState.addItem(h.item, harvestCount);
                const floatText = h.floatText || `+${harvestCount} ${h.item.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}`;
                const floatColor = h.floatColor || '#16a34a';
                this.createFloatingText(target.x, target.y - 50, floatText, floatColor);
              }
              continue;
            }
            const isRare = h.method === 'rare_drop';
            const roll = matRng();
            const rareThreshold = h.chance ?? (isBoss ? 0.60 : 0.35);
            if (!isRare || roll < rareThreshold) {
              const harvestCount = Array.isArray(h.amount)
                ? Math.floor(matRng() * (h.amount[1] - h.amount[0] + 1)) + h.amount[0]
                : typeof h.amount === 'number'
                ? h.amount
                : Array.isArray(h.count)
                ? Math.floor(matRng() * (h.count[1] - h.count[0] + 1)) + h.count[0]
                : typeof h.count === 'number'
                ? h.count
                : 1;
              if (recipient) {
                recipient.addItem(h.item, harvestCount);
              } else {
                gameState.addItem(h.item, harvestCount);
              }
              const itemName = h.item.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
              const floatColor = isBoss ? '#ef4444' : target.enemyData.tier === 'epic' && isRare ? '#c084fc' : isRare ? '#f59e0b' : '#34d399';
              this.createFloatingText(target.x, target.y - 35, `+${harvestCount} ${itemName}`, floatColor);
            }
          }
        }
      }
      // Milestone: Food & Cooking Drop Rolls (Ingredient roll, Chef bonus, Peppercorn swap, Lost Recipes)
      // Golden Touch (Lady Fortune Lv 10): perk% chance of one extra ingredient roll
      if (typeof killer?.progression?.isClassUnlocked === 'function' && killer.progression.isClassUnlocked('lady_fortune') && (typeof killer.progression.getClassLevel === 'function' ? killer.progression.getClassLevel('lady_fortune') : 0) >= 10) {
        const perkPercent = Math.min(15, killer.progression.getClassLevel('lady_fortune'));
        const luckCfg = DataLoader.getInstance().getLuckConfig();
        const dropChancePerPerk = luckCfg.goldenTouchIngredientDropChancePerPerk ?? 1.0;
        if (lRng() < ((perkPercent * dropChancePerPerk) / 100)) {
          if (target.enemyData.ingredientDrops && target.enemyData.ingredientDrops.length > 0) {
            const totalWeight = target.enemyData.ingredientDrops.reduce((sum, i) => sum + (i.weight || 1), 0);
            let roll = lRng() * totalWeight;
            let chosenItem = target.enemyData.ingredientDrops[0].item;
            for (const entry of target.enemyData.ingredientDrops) {
              const w = entry.weight || 1;
              if (roll < w) {
                chosenItem = entry.item;
                break;
              }
              roll -= w;
            }
            const cookingConfig = DataLoader.getInstance().getCookingConfig();
            if (chosenItem === 'black_pepper' && cookingConfig && lRng() < cookingConfig.peppercornSeedChance) {
              chosenItem = 'peppercorn_seed';
            }
            if (recipient) {
              recipient.addItem(chosenItem, 1);
            } else {
              gameState.addItem(chosenItem, 1);
            }
            const itemName = chosenItem.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
            this.createFloatingText(target.x, target.y - 65, `+1 ${itemName} (Golden Touch)`, '#facc15');
          }
        }
      }

      if (this.enableCookingDrops) {
        const cookRng = this.cookingLootRng || Math.random;
        const cookingConfig = DataLoader.getInstance().getCookingConfig();

        // 1. Ingredient drop roll
        if (target.enemyData.ingredientDrops && target.enemyData.ingredientDrops.length > 0) {
          if (cookRng() < cookingConfig.ingredientDropChance) {
            const totalWeight = target.enemyData.ingredientDrops.reduce((sum, i) => sum + (i.weight || 1), 0);
            let roll = cookRng() * totalWeight;
            let chosenItem = target.enemyData.ingredientDrops[0].item;
            for (const entry of target.enemyData.ingredientDrops) {
              const w = entry.weight || 1;
              if (roll < w) {
                chosenItem = entry.item;
                break;
              }
              roll -= w;
            }

            // Peppercorn swap: 2% of pepper results become peppercorn seeds
            if (chosenItem === 'black_pepper' && cookRng() < cookingConfig.peppercornSeedChance) {
              chosenItem = 'peppercorn_seed';
            }

            if (recipient) {
              recipient.addItem(chosenItem, 1);
            } else {
              gameState.addItem(chosenItem, 1);
            }
            const itemName = chosenItem.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
            this.createFloatingText(target.x, target.y - 45, `+1 ${itemName} (Cooking)`, '#38bdf8');
          }

          // 2. Chef bonus roll: highest Chef-line level in party to that Chef's bag
          let highestChefLevel = 0;
          let highestChefMember: Player | null = null;
          const chefClassIds = CookingSystem.CHEF_CLASSES || ['apprentice_cook', 'line_cook', 'chef', 'executive_chef'];

          const partyMembers = this.party && this.party.length > 0 ? this.party : (killer ? [killer] : []);
          for (const member of partyMembers) {
            if (!member.progression) continue;
            for (const cId of chefClassIds) {
              const lvl = member.progression.getClassLevel(cId) || 0;
              if (lvl > highestChefLevel) {
                highestChefLevel = lvl;
                highestChefMember = member;
              }
            }
          }

          if (highestChefLevel > 0 && highestChefMember) {
            const chefBonusChance = highestChefLevel * cookingConfig.chefBonusRollFactor;
            if (cookRng() < chefBonusChance) {
              const totalWeight = target.enemyData.ingredientDrops.reduce((sum, i) => sum + (i.weight || 1), 0);
              let roll = cookRng() * totalWeight;
              let chosenItem = target.enemyData.ingredientDrops[0].item;
              for (const entry of target.enemyData.ingredientDrops) {
                const w = entry.weight || 1;
                if (roll < w) {
                  chosenItem = entry.item;
                  break;
                }
                roll -= w;
              }

              if (chosenItem === 'black_pepper' && cookRng() < cookingConfig.peppercornSeedChance) {
                chosenItem = 'peppercorn_seed';
              }

              highestChefMember.addItem(chosenItem, 1);
              const itemName = chosenItem.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
              this.createFloatingText(target.x, target.y - 60, `+1 ${itemName} (Chef Bonus)`, '#facc15');
            }
          }
        }

        // 3. Lost-recipe scroll roll by tier
        if (target.enemyData.lostRecipeScrolls && target.enemyData.lostRecipeScrolls.length > 0) {
          const scrollChance = (cookingConfig.lostRecipeChanceByTier as any)?.[target.enemyData.tier] ?? 0;
          if (cookRng() < scrollChance) {
            const scrolls = target.enemyData.lostRecipeScrolls;
            const chosenScroll = scrolls[Math.floor(cookRng() * scrolls.length)];
            if (recipient) {
              recipient.addItem(chosenScroll, 1);
            } else {
              gameState.addItem(chosenScroll, 1);
            }
            const scrollDef = DataLoader.getInstance().getItem(chosenScroll);
            const scrollName = scrollDef?.name || chosenScroll.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
            this.createFloatingText(target.x, target.y - 75, `📜 ${scrollName}!`, '#a855f7');
          }
        }
      }

      // Milestone 7: Drop-only rarity gear recipe scrolls (Uncommon -> Legendary)
      const dataLoader = DataLoader.getInstance();
      const rarityData = dataLoader.getGearRarityData();
      if (rarityData && rarityData.drops) {
        const rRng = this.recipeDropRng;
        const currentFloor = GameState.getInstance().getDungeonFloorCount() || 1;
        const currentRegion = dataLoader.getRegionForFloor(currentFloor);
        const band = dataLoader.getBandForRegion(currentRegion.id);
        const dropsCfg = rarityData.drops;
        const enemyTier = target.enemyData.tier;
        const enemyIsBoss = enemyTier === 'boss';

        const dispenseScroll = (piece: WeaponDef | ArmorDef) => {
          const scrollId = 'gear_recipe_' + piece.id;
          if (recipient) {
            recipient.addItem(scrollId, 1);
          } else {
            gameState.addItem(scrollId, 1);
          }
          const pieceRarity = piece.rarity || 'uncommon';
          const rDef = dataLoader.getGearRarity(pieceRarity);
          const rName = rDef?.name || 'Uncommon';
          const rColour = rDef?.colour || '#22c55e';
          const msg = `📜 ${rName} recipe: ${piece.name}!`;
          this.createFloatingText(target.x, target.y - 75, msg, rColour);
          const hud = (this.scene as any)?.hud || (globalThis as any).activeHUD;
          if (hud && typeof hud.showToast === 'function') {
            hud.showToast(msg, 'success', 3500, rColour);
          }
        };

        if (enemyIsBoss) {
          // Boss kill roll
          if (rRng() < dropsCfg.bossKill.chance) {
            const pool = dataLoader.getGearPiecesForRarity(dropsCfg.bossKill.rarity, band);
            if (pool.length > 0) {
              const picked = pool[Math.floor(rRng() * pool.length)];
              dispenseScroll(picked);
            }
          }
          // Boss enemy-specific rolls (e.g. magma_tyrant, glacial_sovereign)
          if (dropsCfg.enemySpecific && dropsCfg.enemySpecific.length > 0) {
            for (const spec of dropsCfg.enemySpecific) {
              if (spec.enemyId === target.enemyData.id) {
                if (rRng() < spec.chance) {
                  const pool = dataLoader.getGearPiecesForRarity(spec.rarity);
                  if (pool.length > 0) {
                    const picked = pool[Math.floor(rRng() * pool.length)];
                    dispenseScroll(picked);
                  }
                }
              }
            }
          }
        } else if (enemyTier === 'elite' || enemyTier === 'epic') {
          // Elite / Epic roll
          if (rRng() < dropsCfg.eliteEpicKill.chance) {
            const pool = dataLoader.getGearPiecesForRarity(dropsCfg.eliteEpicKill.rarity, band);
            if (pool.length > 0) {
              const picked = pool[Math.floor(rRng() * pool.length)];
              dispenseScroll(picked);
            }
          }
        } else if (enemyTier !== 'critter') {
          // Common kill roll: Anything that isn't elite, epic, boss, or critter, including elemental
          if (rRng() < dropsCfg.commonKill.chance) {
            const pool = dataLoader.getGearPiecesForRarity(dropsCfg.commonKill.rarity, band);
            if (pool.length > 0) {
              const picked = pool[Math.floor(rRng() * pool.length)];
              dispenseScroll(picked);
            }
          }
        }
      }

      if (this.onEnemyDeathCallback) {
        this.onEnemyDeathCallback(target);
      }
    }
  }

  public isLegitimatelyDualWielding(member: Player): boolean {
    if (!member) return false;
    if (typeof member.isDualWielding === 'function' && !member.isDualWielding()) return false;
    const main = member.equippedWeapon;
    const off = member.offhandWeapon;
    if (!main || !off) return false;
    // Both must be one-handed melee weapons (never ranged, two-handed, or shield)
    const isMain1H = (main.category === 'melee_1h' || (main.category as string) === 'melee') && !main.twoHanded;
    const isOffhand1H = (off.category === 'melee_1h' || (off.category as string) === 'melee') && !off.twoHanded;
    if (!isMain1H || !isOffhand1H) return false;
    // Dual Wielding must be unlocked
    if (member.progression && typeof member.progression.isDualWieldUnlocked === 'function') {
      if (!member.progression.isDualWieldUnlocked()) return false;
    }
    return true;
  }

  public createSkillAttackEffect(fromX: number, fromY: number, toX: number, toY: number): void {
    if (!this.scene?.add) return;
    const line = this.scene.add.line(0, 0, fromX, fromY, toX, toY, 0xf59e0b).setOrigin(0).setLineWidth(3).setDepth(2000);
    this.scene.tweens?.add({
      targets: line,
      alpha: 0,
      duration: 250,
      onComplete: () => line.destroy()
    });
  }

  public createAttackEffect(fromX: number, fromY: number, toX: number, toY: number, color: number = 0xffffff): void {
    if (!this.scene?.add) return;
    const line = this.scene.add.line(0, 0, fromX, fromY, toX, toY, color).setOrigin(0).setLineWidth(2).setDepth(2000);
    this.scene.tweens?.add({
      targets: line,
      alpha: 0,
      duration: 200,
      onComplete: () => line.destroy()
    });
  }

  public createFloatingText(x: number, y: number, textString: string, colorHex: string = '#ffffff'): void {
    if (!this.scene?.add) return;
    const text = this.scene.add.text(x, y, textString, {
      fontSize: '11px',
      color: colorHex,
      fontStyle: 'bold'
    });
    text.setOrigin(0.5);

    this.scene.tweens?.add({
      targets: text,
      y: y - 18,
      alpha: 0,
      duration: 700,
      onComplete: () => text.destroy()
    });
  }

  public createHealEffect(x: number, y: number): void {
    if (!this.scene?.add) return;
    const circle = this.scene.add.circle(x, y, 16, 0x22c55e, 0.6).setDepth(2000);
    this.scene.tweens?.add({
      targets: circle,
      scaleX: 1.8,
      scaleY: 1.8,
      alpha: 0,
      duration: 500,
      ease: 'Cubic.easeOut',
      onComplete: () => circle.destroy()
    });
  }

  public createFireExplosionEffect(x: number, y: number): void {
    if (!this.scene?.add) return;
    const burst = this.scene.add.circle(x, y, 18, 0xf97316, 0.7).setDepth(2000);
    const core = this.scene.add.circle(x, y, 9, 0xfef08a, 0.9).setDepth(2001);
    this.scene.tweens?.add({
      targets: [burst, core],
      scaleX: 1.5,
      scaleY: 1.5,
      alpha: 0,
      duration: 350,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        burst.destroy();
        core.destroy();
      }
    });
  }

  public createLightningBoltEffect(x1: number, y1: number, x2: number, y2: number): void {
    if (!this.scene?.add) return;
    const g = this.scene.add.graphics().setDepth(2000);
    g.lineStyle(2, 0x38bdf8, 0.9);

    const midX = (x1 + x2) / 2 + (Math.random() - 0.5) * 16;
    const midY = (y1 + y2) / 2 + (Math.random() - 0.5) * 16;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(midX, midY);
    g.lineTo(x2, y2);
    g.strokePath();

    this.scene.tweens?.add({
      targets: g,
      alpha: 0,
      duration: 180,
      onComplete: () => g.destroy()
    });
  }

  public createLightningChainEffect(x1: number, y1: number, x2: number, y2: number): void {
    if (!this.scene?.add) return;
    const g = this.scene.add.graphics().setDepth(2000);
    g.lineStyle(2, 0x06b6d4, 0.9);

    const midX = (x1 + x2) / 2 + (Math.random() - 0.5) * 12;
    const midY = (y1 + y2) / 2 + (Math.random() - 0.5) * 12;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(midX, midY);
    g.lineTo(x2, y2);
    g.strokePath();

    this.scene.tweens?.add({
      targets: g,
      alpha: 0,
      duration: 160,
      onComplete: () => g.destroy()
    });
  }

  public createShockSparksEffect(x: number, y: number): void {
    if (!this.scene?.add) return;
    const spark = this.scene.add.circle(x, y, 12, 0x06b6d4, 0.7).setDepth(2001);
    this.scene.tweens?.add({
      targets: spark,
      scaleX: 1.6,
      scaleY: 1.6,
      alpha: 0,
      duration: 250,
      ease: 'Cubic.easeOut',
      onComplete: () => spark.destroy()
    });
  }

  public createFrostEffect(x: number, y: number): void {
    if (!this.scene?.add) return;
    const frost = this.scene.add.circle(x, y, 14, 0x67e8f9, 0.7).setDepth(2001);
    this.scene.tweens?.add({
      targets: frost,
      scaleX: 1.7,
      scaleY: 1.7,
      alpha: 0,
      duration: 300,
      ease: 'Cubic.easeOut',
      onComplete: () => frost.destroy()
    });
  }

  public createHolyImpactEffect(x: number, y: number): void {
    if (!this.scene?.add) return;
    const impact = this.scene.add.circle(x, y, 14, 0xfacc15, 0.7).setDepth(2001);
    this.scene.tweens?.add({
      targets: impact,
      scaleX: 1.7,
      scaleY: 1.7,
      alpha: 0,
      duration: 300,
      ease: 'Cubic.easeOut',
      onComplete: () => impact.destroy()
    });
  }

  public createHolySmiteEffect(x1: number, y1: number, x2: number, y2: number): void {
    if (!this.scene?.add) return;
    const g = this.scene.add.graphics().setDepth(2000);
    g.lineStyle(3, 0xfacc15, 0.9);
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.strokePath();

    const burst = this.scene.add.circle(x2, y2, 16, 0xfacc15, 0.8).setDepth(2001);
    this.scene.tweens?.add({
      targets: [g, burst],
      alpha: 0,
      scaleX: 1.5,
      scaleY: 1.5,
      duration: 250,
      onComplete: () => {
        g.destroy();
        burst.destroy();
      }
    });
  }

  public createDarkImpactEffect(x: number, y: number): void {
    if (!this.scene?.add) return;
    const impact = this.scene.add.circle(x, y, 14, 0xa855f7, 0.7).setDepth(2001);
    this.scene.tweens?.add({
      targets: impact,
      scaleX: 1.7,
      scaleY: 1.7,
      alpha: 0,
      duration: 300,
      ease: 'Cubic.easeOut',
      onComplete: () => impact.destroy()
    });
  }

  public createDarkBoltEffect(x1: number, y1: number, x2: number, y2: number): void {
    if (!this.scene?.add) return;
    const g = this.scene.add.graphics().setDepth(2000);
    g.lineStyle(3, 0xa855f7, 0.9);
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.strokePath();

    const burst = this.scene.add.circle(x2, y2, 16, 0x7c3aed, 0.8).setDepth(2001);
    this.scene.tweens?.add({
      targets: [g, burst],
      alpha: 0,
      scaleX: 1.5,
      scaleY: 1.5,
      duration: 250,
      onComplete: () => {
        g.destroy();
        burst.destroy();
      }
    });
  }

  public createArcaneBoltEffect(x1: number, y1: number, x2: number, y2: number): void {
    if (!this.scene?.add) return;
    const g = this.scene.add.graphics().setDepth(2000);
    g.lineStyle(3, 0xc084fc, 0.9);
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.strokePath();

    const burst = this.scene.add.circle(x2, y2, 16, 0xa855f7, 0.8).setDepth(2001);
    this.scene.tweens?.add({
      targets: [g, burst],
      alpha: 0,
      scaleX: 1.5,
      scaleY: 1.5,
      duration: 250,
      onComplete: () => {
        g.destroy();
        burst.destroy();
      }
    });
  }

  public createArcaneImpactEffect(x: number, y: number): void {
    if (!this.scene?.add) return;
    const impact = this.scene.add.circle(x, y, 14, 0xc084fc, 0.7).setDepth(2001);
    this.scene.tweens?.add({
      targets: impact,
      scaleX: 1.7,
      scaleY: 1.7,
      alpha: 0,
      duration: 300,
      ease: 'Cubic.easeOut',
      onComplete: () => impact.destroy()
    });
  }

  public createArcaneSiphonEffect(x1: number, y1: number, x2: number, y2: number): void {
    if (!this.scene?.add) return;
    const g = this.scene.add.graphics().setDepth(2000);
    g.lineStyle(2, 0xe879f9, 0.85);
    const midX = (x1 + x2) / 2 + (Math.random() - 0.5) * 12;
    const midY = (y1 + y2) / 2 + (Math.random() - 0.5) * 12;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(midX, midY);
    g.lineTo(x2, y2);
    g.strokePath();

    this.scene.tweens?.add({
      targets: g,
      alpha: 0,
      duration: 220,
      onComplete: () => g.destroy()
    });
  }

  public createHolyNovaEffect(x: number, y: number, radiusPx: number): void {
    if (!this.scene?.add) return;
    const ring = this.scene.add.circle(x, y, 10, 0xfef08a, 0.8).setDepth(2000);
    this.scene.tweens?.add({
      targets: ring,
      radius: Math.max(30, radiusPx),
      alpha: 0,
      duration: 400,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy()
    });
  }

  public createArcaneNovaEffect(x: number, y: number, radiusPx: number): void {
    if (!this.scene?.add) return;
    const ring = this.scene.add.circle(x, y, 10, 0xc084fc, 0.85).setDepth(2000);
    const core = this.scene.add.circle(x, y, 14, 0xe879f9, 0.7).setDepth(2001);
    this.scene.tweens?.add({
      targets: ring,
      radius: Math.max(30, radiusPx),
      alpha: 0,
      duration: 450,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy()
    });
    this.scene.tweens?.add({
      targets: core,
      scaleX: 2.2,
      scaleY: 2.2,
      alpha: 0,
      duration: 350,
      ease: 'Cubic.easeOut',
      onComplete: () => core.destroy()
    });
  }

  /**
   * Milestone 58: Shared, generic mechanism for consuming Overcharge buff on offensive spellcasting.
   * If Overcharge is active on the caster, deducts an additional 50% base energy cost
   * (or whatever energy is available), consumes the buff, and returns a 1.75x damage multiplier.
   * If Overcharge is not active, returns { multiplier: 1.0, extraEnergyCost: 0, isOvercharged: false }.
   */
  public consumeOverchargeIfActive(
    caster: Player,
    baseEnergyCost: number
  ): { multiplier: number; extraEnergyCost: number; isOvercharged: boolean } {
    let nextSpellStatusId: string | null = null;
    let nextSpellDef: any = null;

    if (caster.activeStatusEffects) {
      for (const [effId, eff] of caster.activeStatusEffects.entries()) {
        if (eff.def?.nextSpell) {
          nextSpellStatusId = effId;
          nextSpellDef = eff.def;
          break;
        }
      }
    }

    if (!nextSpellStatusId || !nextSpellDef) {
      return { multiplier: 1.0, extraEnergyCost: 0, isOvercharged: false };
    }

    const dmgMult = nextSpellDef.nextSpell?.damageMultiplier ?? nextSpellDef.spellDamageMultiplier ?? 1.75;
    const costMult = nextSpellDef.nextSpell?.energyCostMultiplier ?? nextSpellDef.spellEnergyCostMultiplier ?? 1.50;
    const extraCost = Math.round(baseEnergyCost * (costMult - 1.0));

    const actualExtraDeducted = Math.min(extraCost, caster.energy);
    caster.energy -= actualExtraDeducted;
    caster.removeStatusEffect(nextSpellStatusId);

    console.log(
      `[Skill:NextSpell] ⚡ ${caster.entityName} consumed ${nextSpellDef.name}! (${dmgMult}x damage, +${actualExtraDeducted} EN consumed)`
    );

    return {
      multiplier: dmgMult,
      extraEnergyCost: actualExtraDeducted,
      isOvercharged: true
    };
  }

  public createCleanseEffect(x: number, y: number): void {
    if (!this.scene?.add) return;
    const flash = this.scene.add.circle(x, y, 20, 0x38bdf8, 0.75).setDepth(2000);
    this.scene.tweens?.add({
      targets: flash,
      scaleX: 1.8,
      scaleY: 1.8,
      alpha: 0,
      duration: 350,
      onComplete: () => flash.destroy()
    });
  }

  public checkAndAutocastHealingMagic(member: Player, time: number): boolean {
    if (member.state === 'dead' || member.state === 'downed') return false;

    // Healing Magic requires a Healing Staff equipped as conduit (or legacy healing_magic)
    const isHealingStaff = member.equippedWeapon?.id === 'healing_staff' || member.equippedWeapon?.id === 'healing_magic';
    if (!isHealingStaff) return false;

    const dataLoader = DataLoader.getInstance();
    const healDef = dataLoader.getWeapon('healing_magic');
    const healThreshold = healDef?.healThresholdPercent ?? 0.70;
    const maxHealRange = healDef?.attackRangeTiles ?? 4;

    // Scan for living party members within powered range at or below heal threshold (70% combined HP)
    const damagedMembers = this.party.filter((m) => {
      if (m.state === 'dead' || m.state === 'downed') return false;
      const totalMaxHp = m.maxHp + m.maxCriticalHp;
      if (totalMaxHp <= 0) return false;
      const currentCombinedHp = m.hp + m.criticalHp;
      const hpRatio = currentCombinedHp / totalMaxHp;
      if (hpRatio > healThreshold) return false;
      const dist = Math.max(Math.abs(member.gridPos.x - m.gridPos.x), Math.abs(member.gridPos.y - m.gridPos.y));
      return dist <= maxHealRange;
    });

    // Branch 2: Nobody needs healing within range -> proceed to standard combat actions
    if (damagedMembers.length === 0) return false;

    const healInterval = healDef?.attackIntervalMs ?? 1500;

    const lastHeal = member.lastSkillUseTimes.get('healing_magic');
    if (lastHeal !== undefined && time - lastHeal < healInterval) return false;

    const healLevel = member.progression.getProficiencyLevel('healing_magic');
    const costReduction = (healDef?.levelBonus?.energyCostReductionPerLevel ?? 0.1) * healLevel;
    const energyCost = Math.max(1, Math.round((healDef?.energyCostPerCast ?? 22) - costReduction));

    // Branch 3: Damaged ally exists within range, but healer is out of energy (< energyCost)
    if (member.energy < energyCost) {
      // Throttle warning log to once per heal interval to avoid console spamming
      if (lastHeal === undefined || time - lastHeal >= healInterval) {
        console.log(
          `[Healing Magic] ⚠️ Out of Energy to cast Heal (${member.energy.toFixed(0)}/${energyCost})! ${member.entityName} falling back to Staff melee attack.`
        );
        member.lastSkillUseTimes.set('healing_magic', time);
      }
      // If the member is actively moving, has path steps, or has no combat target, respect movement/player commands and do NOT autonomously acquire an enemy
      const isMovingAlongPath = member.isMoving() || (typeof member.hasActivePath === 'function' ? member.hasActivePath() : false) || member.claimedDestination !== null;
      if (isMovingAlongPath || !member.targetEntity) {
        return false;
      }
      return false; // Fall back to melee target attack on existing targetEntity
    }

    // Branch 1: Damaged ally exists within range and healer has sufficient energy -> cast Heal
    // Pick the lowest ally below the threshold (lowest combined HP ratio)
    damagedMembers.sort((a, b) => {
      const aRatio = (a.hp + a.criticalHp) / (a.maxHp + a.maxCriticalHp);
      const bRatio = (b.hp + b.criticalHp) / (b.maxHp + b.maxCriticalHp);
      if (Math.abs(aRatio - bRatio) > 0.001) {
        return aRatio - bRatio;
      }
      const aSelf = a === member ? 1 : 0;
      const bSelf = b === member ? 1 : 0;
      return aSelf - bSelf;
    });

    const targetAlly = damagedMembers[0];
    const distToTarget = Math.max(Math.abs(member.gridPos.x - targetAlly.gridPos.x), Math.abs(member.gridPos.y - targetAlly.gridPos.y));

    // Deduct energy and record cast times
    const preHealEnergy = member.energy;
    member.energy -= energyCost;
    member.lastSkillUseTimes.set('healing_magic', time);
    member.lastAttackTime = time;
    member.state = 'attacking';

    const intMult = member.intMultiplier ?? (1 + 0.02 * ((member.intelligence ?? 1.0) - 1));
    const healBonus = (healDef?.levelBonus?.healPerLevel ?? 0.5) * healLevel;
    const healAmount = Math.max(1, Math.round(((healDef?.baseHealAmount ?? 8) + healBonus) * intMult));

    const restored = targetAlly.heal(healAmount);
    console.log(
      `[DIAG:HealingStaff] Enforced range: ${maxHealRange}, actual distance: ${distToTarget} between ${member.entityName} at (${member.gridPos.x},${member.gridPos.y}) and ${targetAlly.entityName} at (${targetAlly.gridPos.x},${targetAlly.gridPos.y})`
    );
    console.log(
      `[DIAG:Combat] ✨ ${member.entityName} casts Heal on ${targetAlly.entityName}! inCombat: ${member.inCombat}, Pre-EN: ${preHealEnergy.toFixed(1)}, Post-EN: ${member.energy.toFixed(1)} (cost: ${energyCost})`
    );
    console.log(
      `[Healing Magic] ✨ ${member.entityName} casts Heal on ${targetAlly.entityName}! Restored ${restored} HP. (Energy: ${member.energy}/${member.maxEnergy})`
    );

    this.createFloatingText(targetAlly.x, targetAlly.y - 15, `+${restored} HP`, '#22c55e');
    this.createSkillAttackEffect(member.x, member.y, targetAlly.x, targetAlly.y);

    // Flat proficiency EXP grant for Healing Magic (+2)
    const result = member.progression.addProficiencyExp('healing_magic', 2);
    if (result.leveledUp) {
      const newLevel = member.progression.getProficiencyLevel('healing_magic');
      this.createFloatingText(member.x, member.y - 20, `Healing Magic Level ${newLevel}!`, '#22c55e');
    }

    // State yielding lifecycle: Ensure healer state cleanly yields back to moving or idle rather than staying stuck in attacking
    const hasActivePath = member.isMoving() || (typeof member.hasActivePath === 'function' ? member.hasActivePath() : false) || member.claimedDestination !== null;
    if (hasActivePath) {
      member.state = 'moving';
    } else {
      member.state = 'idle';
    }

    return true;
  }

  public checkAndAutocastAllyHeal(member: Player, time: number): boolean {
    const selected = this.skillSystem.selectSkillForCompanion(member, 'support', time);
    if (selected) {
      return this.castSkill(member, selected.skillDef.id, selected.target, time);
    }
    return false;
  }

  public checkAndAutocastSelfBuffs(member: Player, time: number): boolean {
    if (member.state === 'dead' || member.state === 'downed') return false;
    const hasActiveThreat = member.targetEntity !== null || this.enemies.some((e) => e.isAggroed && e.state !== 'downed' && e.state !== 'dead');
    if (!hasActiveThreat) return false;

    const selected = this.skillSystem.selectSkillForCompanion(member, 'defensive', time);
    if (selected) {
      return this.castSkill(member, selected.skillDef.id, selected.target, time);
    }
    return false;
  }

  public castSkill(
    caster: Player,
    skillId: string,
    target?: Entity | Player,
    currentTime?: number
  ): boolean {
    const dataLoader = DataLoader.getInstance();
    const skillDef = dataLoader.getSkill(skillId);
    if (!skillDef || !caster.progression.isSkillUnlocked(skillDef, caster)) {
      console.warn(`[Skill] Cannot cast ${skillId}: not unlocked or not found.`);
      return false;
    }

    const time = currentTime ?? (this.scene as any)?.time?.now ?? Date.now();
    if (caster.lastSkillUseTimes.has(skillId)) {
      const lastUsed = caster.lastSkillUseTimes.get(skillId)!;
      if (time - lastUsed < skillDef.cooldownMs) {
        console.warn(`[Skill] ${skillDef.name} is on cooldown! (${((skillDef.cooldownMs - (time - lastUsed)) / 1000).toFixed(1)}s remaining)`);
        return false;
      }
    }

    if (caster.energy < skillDef.energyCost) {
      console.warn(`[Skill] Not enough energy to cast ${skillDef.name}! (${caster.energy}/${skillDef.energyCost})`);
      return false;
    }

    // Generic Skill Engine delegation:
    if (skillDef.effects && skillDef.effects.length > 0) {
      return this.skillSystem.execute(caster, skillDef, target, time);
    }

    return false;
  }

  public triggerRetaliation(attacker: Enemy, victim: Player | BeastCompanion): void {
    if (attacker.state === 'dead' || attacker.state === 'downed') return;

    // Milestone 11: Non-interference rule - only genuinely idle / unengaged living members join retaliation
    const idleLivingMembers = this.party.filter(
      (m) => m.state !== 'downed' && m.state !== 'dead' && m.targetEntity === null
    );

    if (idleLivingMembers.length === 0) return;

    console.log(
      `%c[Combat Retaliation] ⚔️ ${victim.entityName} was attacked by ${attacker.entityName} while unengaged! Commanding ${idleLivingMembers.length} idle party member(s) to retaliate!`,
      'color: #f87171; font-weight: bold;'
    );

    if (this.scene && typeof (this.scene as any).engageEnemy === 'function') {
      (this.scene as any).engageEnemy(attacker, idleLivingMembers);
    } else {
      this.engageMembers(attacker, idleLivingMembers);
    }
  }

  public engageMembers(enemy: Enemy, livingMembers: Player[]): void {
    if (enemy.state === 'dead' || enemy.state === 'downed') return;
    if (livingMembers.length === 0) return;

    const now = (this.scene as any)?.time?.now ?? Date.now();
    const isCritter = enemy.enemyData?.tier === 'critter';
    if (!isCritter) {
      this.lastCombatTimeMs = Math.max(this.lastCombatTimeMs, now);
      enemy.isAggroed = true;
      if (!enemy.targetEntity || enemy.targetEntity.state === 'downed' || enemy.targetEntity.state === 'dead') {
        enemy.targetEntity = livingMembers[0];
        this.enemyTargets.set(enemy, livingMembers[0]);
        const curDist = Math.max(
          Math.abs(enemy.gridPos.x - livingMembers[0].gridPos.x),
          Math.abs(enemy.gridPos.y - livingMembers[0].gridPos.y)
        );
        if (curDist > (enemy.enemyData.attackRangeTiles ?? 1)) {
          enemy.state = 'chasing';
        }
      }
    }

    // Pass 0: Purge stale targets ONLY for members being commanded
    this.recordBestiaryEncounter(enemy);
    for (const member of livingMembers) {
      if (member.targetEntity !== enemy) {
        member.clearTarget();
      }
    }

    const tileOwner = new Map<string, Player>();
    const memberDest = new Map<Player, GridPos>();
    const claimedKeys = new Set<string>();

    // Reserve tiles/destinations of non-participating living members (e.g. fighting a different enemy)
    for (const other of this.party) {
      if (other.state !== 'dead' && other.state !== 'downed' && !livingMembers.includes(other)) {
        claimedKeys.add(`${other.gridPos.x},${other.gridPos.y}`);
        if (other.claimedDestination) {
          claimedKeys.add(`${other.claimedDestination.x},${other.claimedDestination.y}`);
        }
      }
    }

    // Pass 1: Members that can currently land an attack from their exact current tile hold position
    for (const member of livingMembers) {
      member.setTarget(enemy);
      const dx = Math.abs(member.gridPos.x - enemy.gridPos.x);
      const dy = Math.abs(member.gridPos.y - enemy.gridPos.y);
      const currentDist = Math.max(dx, dy);

      const canAttackNow = currentDist <= member.attackRangeTiles && currentDist > 0;
      const key = `${member.gridPos.x},${member.gridPos.y}`;

      if (canAttackNow && !claimedKeys.has(key)) {
        claimedKeys.add(key);
        tileOwner.set(key, member);
        memberDest.set(member, { ...member.gridPos });
        member.claimedDestination = null;
        if (member.isMoving()) {
          member.stopMovement();
        }
      }
    }

    // Pass 2: Assign distinct reachable tiles within attackRangeTiles to unassigned members
    const unassigned = livingMembers.filter((m) => !memberDest.has(m));
    unassigned.sort((a, b) => {
      const distA = Math.hypot(a.gridPos.x - enemy.gridPos.x, a.gridPos.y - enemy.gridPos.y);
      const distB = Math.hypot(b.gridPos.x - enemy.gridPos.x, b.gridPos.y - enemy.gridPos.y);
      return distA - distB;
    });

    for (const member of unassigned) {
      const targetTile = this.findOpenAttackTileForMember(enemy, member, claimedKeys);
      if (targetTile) {
        const key = `${targetTile.x},${targetTile.y}`;
        claimedKeys.add(key);
        tileOwner.set(key, member);
        memberDest.set(member, targetTile);
      }
    }

    // Pass 3: Execute movement for members that need to travel
    for (const member of livingMembers) {
      const dest = memberDest.get(member);
      if (!dest) {
        member.claimedDestination = null;
        if (member.isMoving()) {
          member.stopMovement();
        }
        continue;
      }

      if (member.gridPos.x === dest.x && member.gridPos.y === dest.y) {
        if (member.isMoving()) {
          member.stopMovement();
        }
        member.claimedDestination = null;
        continue;
      }

      if (member.isMoving() && member.claimedDestination && member.claimedDestination.x === dest.x && member.claimedDestination.y === dest.y) {
        continue;
      }

      member.claimedDestination = { ...dest };
      member.lastCombatRepathTimeMs = now;
      member.state = 'moving';

      const softObs: GridPos[] = [];
      const hardObs: GridPos[] = [];
      for (const m of this.party) {
        if (m !== member && m.state !== 'dead' && m.state !== 'downed') {
          softObs.push(m.gridPos);
        }
      }
      for (const e of this.enemies) {
        if (e.state !== 'dead' && e.state !== 'downed') {
          hardObs.push(e.gridPos);
        }
      }

      this.pathfinder.findPath(member.gridPos, dest, { soft: softObs, hard: hardObs }).then((path) => {
        if (path.length > 0 && member.state !== 'downed' && member.state !== 'dead' && member.targetEntity === enemy) {
          member.followPath(path);
        } else {
          member.claimedDestination = null;
          if (member.isMoving()) {
            member.stopMovement();
          }
        }
      });
    }
  }

  public updateStaffDynamicRange(member: Player): void {
    const dataLoader = DataLoader.getInstance();
    const equipped = member.equippedWeapon;
    if (!equipped) return;

    // Check if equipped weapon is a spell directly or a conduit item
    const spellDef = equipped.category === 'magic'
      ? equipped
      : dataLoader.getSpellForConduit(equipped);

    if (spellDef) {
      if (spellDef.id === 'healing_magic' || (spellDef.baseDamage === 0 && !spellDef.attackRangeTiles)) {
        member.attackRangeTiles = 1;
        return;
      }
      const spellProfLevel = member.progression.getProficiencyLevel(spellDef.proficiencyId ?? spellDef.id);
      const costReduction = (spellDef.levelBonus?.energyCostReductionPerLevel ?? 0.1) * spellProfLevel;
      const energyCost = Math.max(1, Math.round((spellDef.energyCostPerCast ?? 20) - costReduction));
      const canCast = member.energy >= energyCost;
      member.attackRangeTiles = canCast ? (spellDef.attackRangeTiles ?? 4) : 1;
      return;
    }

    if (equipped.category === 'ranged') {
      member.attackRangeTiles = equipped.attackRangeTiles ?? 4;
      return;
    }

    if (equipped.id === 'staff' || equipped.category === 'staff' || equipped.id.endsWith('_staff')) {
      member.attackRangeTiles = 1;
      return;
    }
  }

  public getEffectiveWeaponForAttack(member: Player): WeaponDef {
    const dataLoader = DataLoader.getInstance();
    const equipped = member.equippedWeapon;
    if (!equipped) return member.equippedWeapon;

    // Check if equipped weapon is a spell directly or a conduit item
    const spellDef = equipped.category === 'magic'
      ? equipped
      : dataLoader.getSpellForConduit(equipped);

    if (spellDef) {
      if (spellDef.id === 'healing_magic' || (spellDef.baseDamage === 0 && !spellDef.attackRangeTiles)) {
        if (equipped.proficiencyId && equipped.category !== 'magic') return equipped;
        const staffDef = dataLoader.getWeapon('staff') || member.equippedWeapon;
        return staffDef;
      }
      const spellProfLevel = member.progression.getProficiencyLevel(spellDef.proficiencyId ?? spellDef.id);
      const costReduction = (spellDef.levelBonus?.energyCostReductionPerLevel ?? 0.1) * spellProfLevel;
      const energyCost = Math.max(1, Math.round((spellDef.energyCostPerCast ?? 20) - costReduction));
      const canCast = member.energy >= energyCost;
      if (canCast) {
        return spellDef;
      }
      if (equipped.proficiencyId && equipped.category !== 'magic') return equipped;
      const staffDef = dataLoader.getWeapon('staff') || member.equippedWeapon;
      return staffDef;
    }

    if (equipped.id === 'staff' || equipped.category === 'staff' || equipped.id.endsWith('_staff')) {
      if (equipped.proficiencyId && equipped.category !== 'magic') return equipped;
      const staffDef = dataLoader.getWeapon('staff') || member.equippedWeapon;
      return staffDef;
    }

    return member.equippedWeapon;
  }
}
