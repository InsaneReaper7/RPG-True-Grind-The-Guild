import { GameState } from './GameState.ts';
import type { ClassDef, Requirement, ClassesData, SkillDef, TrainableStat, ExpTransaction, PassiveImbuementDef, ProgressionLevelUpEvent } from '../types/game.ts';
import { BuildingSystem } from './BuildingSystem.ts';
import type { ConstructionTierDef } from './BuildingSystem.ts';
import { LevelingSystem } from './LevelingSystem.ts';
import { DataLoader } from '../utils/DataLoader.ts';
import { EventLog } from './EventLog.ts';

export interface UnlockEvent {
  classDef: ClassDef;
  memberName?: string;
}

export interface SkillDiscoveredEvent {
  skillId: string;
  level: number;
  memberName?: string;
}

export type { ProgressionLevelUpEvent };

export class ProgressionSystem {
  public static readonly HIDDEN_SKILL_IDS: readonly string[] = [
    'evasion',
    'parry',
    'block',
    'counterattack',
    'resilience',
    'health_regen',
    'mana_regen',
    'energy_regen',
    'iron_back',
    'poison_resistance',
    'luck',
    'critical_strike',
    'life_steal',
    'stealth'
  ];

  public static readonly ARMOR_PROFICIENCY_IDS: readonly string[] = [
    'light_armor',
    'medium_armor',
    'heavy_armor'
  ];

  public ownerName: string = 'Guild Hero';
  public character?: any;

  private static expLog: ExpTransaction[] = [];
  private static expListeners: ((tx: ExpTransaction) => void)[] = [];

  public static recordExpTransaction(tx: ExpTransaction): void {
    ProgressionSystem.expLog.push(tx);
    if (ProgressionSystem.expLog.length > 500) {
      ProgressionSystem.expLog.shift();
    }
    for (const listener of ProgressionSystem.expListeners) {
      try {
        listener(tx);
      } catch (err) {
        console.error('[ProgressionSystem] Error in expListener:', err);
      }
    }
  }

  public static getExpLog(): ExpTransaction[] {
    return [...ProgressionSystem.expLog];
  }

  public static clearExpLog(): void {
    ProgressionSystem.expLog = [];
  }

  public static resetExpListeners(): void {
    ProgressionSystem.expListeners = [];
  }

  public static onExpGranted(cb: (tx: ExpTransaction) => void): () => void {
    ProgressionSystem.expListeners.push(cb);
    return () => {
      const idx = ProgressionSystem.expListeners.indexOf(cb);
      if (idx !== -1) {
        ProgressionSystem.expListeners.splice(idx, 1);
      }
    };
  }

  private proficiencies: Map<string, TrainableStat> = new Map();
  private classLevels: Map<string, number> = new Map();
  private classStats: Map<string, TrainableStat> = new Map();
  private unlockedClasses: Set<string> = new Set();
  private activityCounts: Map<string, number> = new Map();
  private triggerCounts: Map<string, number> = new Map();
  private dualWieldUnlocked: boolean = false;
  private classesData: ClassesData;
  private onUnlockCallbacks: ((event: UnlockEvent) => void)[] = [];
  private onSkillDiscoveredCallbacks: ((event: SkillDiscoveredEvent) => void)[] = [];
  private onDualWieldUnlockedCallbacks: (() => void)[] = [];
  private onProgressionLevelUpCallbacks: ((event: ProgressionLevelUpEvent) => void)[] = [];

  constructor(classesData?: ClassesData, ownerName: string = 'Guild Hero') {
    this.classesData = classesData ?? DataLoader.getInstance().getClassesData();
    this.ownerName = ownerName;
    this.initDefaultProficiencies();
  }

  private initDefaultProficiencies(): void {
    this.proficiencies.set('short_swords', { level: 0, currentExp: 0 });
    this.proficiencies.set('daggers', { level: 0, currentExp: 0 });
    this.proficiencies.set('shields', { level: 0, currentExp: 0 });
    this.proficiencies.set('mace', { level: 0, currentExp: 0 });
    this.proficiencies.set('staff', { level: 0, currentExp: 0 });
    this.proficiencies.set('druid_staff', { level: 0, currentExp: 0 });
    this.proficiencies.set('healing_magic', { level: 0, currentExp: 0 });
    this.proficiencies.set('fire_magic', { level: 0, currentExp: 0 });
    this.proficiencies.set('lightning_magic', { level: 0, currentExp: 0 });
    this.proficiencies.set('ice_magic', { level: 0, currentExp: 0 });
    this.proficiencies.set('holy_magic', { level: 0, currentExp: 0 });
    this.proficiencies.set('dark_magic', { level: 0, currentExp: 0 });
    this.proficiencies.set('arcane_magic', { level: 0, currentExp: 0 });
    this.proficiencies.set('water_magic', { level: 0, currentExp: 0 });
    this.proficiencies.set('earth_magic', { level: 0, currentExp: 0 });
    this.proficiencies.set('nature_magic', { level: 0, currentExp: 0 });
    this.proficiencies.set('wind_magic', { level: 0, currentExp: 0 });
    this.proficiencies.set('dual_wielding', { level: 0, currentExp: 0 });
    this.proficiencies.set('construction', { level: 0, currentExp: 0 });
    this.proficiencies.set('woodworking', { level: 0, currentExp: 0 });
    this.proficiencies.set('stonemason', { level: 0, currentExp: 0 });
    this.proficiencies.set('alchemy', { level: 0, currentExp: 0 });
    this.proficiencies.set('cooking', { level: 0, currentExp: 0 });
    this.proficiencies.set('blacksmithing', { level: 0, currentExp: 0 });
    this.proficiencies.set('foraging', { level: 0, currentExp: 0 });
    this.proficiencies.set('woodcutting', { level: 0, currentExp: 0 });
    this.proficiencies.set('mining', { level: 0, currentExp: 0 });
    this.proficiencies.set('armorsmithing', { level: 0, currentExp: 0 });
    this.proficiencies.set('digging', { level: 0, currentExp: 0 });
    this.proficiencies.set('perception', { level: 0, currentExp: 0 });
    this.proficiencies.set('skinning', { level: 0, currentExp: 0 });
    this.proficiencies.set('butchering', { level: 0, currentExp: 0 });
    this.proficiencies.set('bows', { level: 0, currentExp: 0 });
    this.proficiencies.set('crossbows', { level: 0, currentExp: 0 });
    this.proficiencies.set('bowyer', { level: 0, currentExp: 0 });
    this.proficiencies.set('lockpicking', { level: 0, currentExp: 0 });
    this.proficiencies.set('gardening', { level: 0, currentExp: 0 });
    this.proficiencies.set('fist', { level: 0, currentExp: 0 });
    this.proficiencies.set('longswords', { level: 0, currentExp: 0 });
    this.proficiencies.set('greatswords', { level: 0, currentExp: 0 });
    this.proficiencies.set('spears', { level: 0, currentExp: 0 });
    this.proficiencies.set('katana', { level: 0, currentExp: 0 });
    this.proficiencies.set('throwing_weapons', { level: 0, currentExp: 0 });
    this.proficiencies.set('light_armor', { level: 0, currentExp: 0 });
    this.proficiencies.set('medium_armor', { level: 0, currentExp: 0 });
    this.proficiencies.set('heavy_armor', { level: 0, currentExp: 0 });
    this.proficiencies.set('fishing', { level: 0, currentExp: 0 });
    this.proficiencies.set('enchanting', { level: 0, currentExp: 0 });
    this.proficiencies.set('tailoring', { level: 0, currentExp: 0 });
    this.proficiencies.set('jewelcrafting', { level: 0, currentExp: 0 });
    this.proficiencies.set('taming', { level: 0, currentExp: 0 });
    this.proficiencies.set('animal_husbandry', { level: 0, currentExp: 0 });
    for (const hiddenId of ProgressionSystem.HIDDEN_SKILL_IDS) {
      this.proficiencies.set(hiddenId, { level: 0, currentExp: 0 });
    }
  }

  public onClassUnlocked(callback: (event: UnlockEvent) => void): void {
    this.onUnlockCallbacks.push(callback);
  }

  public onSkillDiscovered(callback: (event: SkillDiscoveredEvent) => void): void {
    this.onSkillDiscoveredCallbacks.push(callback);
  }

  public onDualWieldUnlocked(callback: () => void): void {
    this.onDualWieldUnlockedCallbacks.push(callback);
  }

  public onProgressionLevelUp(callback: (event: ProgressionLevelUpEvent) => void): void {
    this.onProgressionLevelUpCallbacks.push(callback);
  }

  public notifyProgressionLevelUp(event: ProgressionLevelUpEvent): void {
    for (const cb of this.onProgressionLevelUpCallbacks) {
      try {
        cb(event);
      } catch (err) {
        console.error('[ProgressionSystem] Error in onProgressionLevelUp callback:', err);
      }
    }
  }

  public getProficiencyStat(id: string): TrainableStat {
    let stat = this.proficiencies.get(id);
    if (!stat) {
      stat = { level: 0, currentExp: 0 };
      this.proficiencies.set(id, stat);
    }
    return stat;
  }

  /** Read-only lookup: never creates an entry (use for UI/listing reads of arbitrary IDs). */
  public peekProficiencyStat(id: string): TrainableStat | undefined {
    return this.proficiencies.get(id);
  }

  /**
   * True for an untouched entry that isn't one of the default proficiencies. These were created
   * as a side effect of UI reads (e.g. the Knowledge Base listing every weapon ID) and are not
   * real skills, so they are never saved and are dropped when an old save loads.
   */
  private isPhantomProficiency(id: string, stat: { level?: number; currentExp?: number }, defaults: Set<string>): boolean {
    return (stat.level ?? 0) === 0 && (stat.currentExp ?? 0) === 0 && !defaults.has(id);
  }

  private getDefaultProficiencyIds(): Set<string> {
    const saved = this.proficiencies;
    this.proficiencies = new Map();
    this.initDefaultProficiencies();
    const ids = new Set(this.proficiencies.keys());
    this.proficiencies = saved;
    return ids;
  }

  public getAllProficiencyStats(): Map<string, TrainableStat> {
    const copy = new Map<string, TrainableStat>();
    for (const [id, stat] of this.proficiencies.entries()) {
      copy.set(id, { ...stat });
    }
    return copy;
  }

  public getProficiencyLevel(id: string): number {
    return this.proficiencies.get(id)?.level ?? 0;
  }

  /**
   * Returns equipment luck bonus if a character is bound.
   */
  public getEquippedLuckBonus(): number {
    if (this.character && typeof this.character.getEquippedLuckBonus === 'function') {
      return this.character.getEquippedLuckBonus();
    }
    return 0;
  }

  /**
   * Returns effective Luck level: base stored level + equipment luckBonus (if character bound).
   * Single source of truth for effective Luck everywhere it is read.
   */
  public getEffectiveLuck(baseLevel?: number): number {
    const base = baseLevel !== undefined ? baseLevel : this.getProficiencyLevel('luck');
    return base + this.getEquippedLuckBonus();
  }

  /**
   * Compatibility method: returns the current level of the proficiency.
   * Every tier-gate requirement now checks against level, not raw accumulated exp.
   */
  public getProficiency(id: string): number {
    return this.getProficiencyLevel(id);
  }

  public getConstructionTier(): ConstructionTierDef {
    return BuildingSystem.getConstructionTier(this.getProficiencyLevel('construction'));
  }

  public getClassDef(classId: string): ClassDef | undefined {
    return this.classesData?.classes?.find((c) => c.id === classId) ?? DataLoader.getInstance().getClass(classId);
  }

  public getActivePassiveImbuement(activeClassId?: string | null): PassiveImbuementDef | undefined {
    if (!activeClassId) return undefined;
    return this.getClassDef(activeClassId)?.passiveImbuement;
  }

  public getClassLevel(classId: string): number {
    const stat = this.classStats.get(classId);
    if (stat) return stat.level;
    const lvl = this.classLevels.get(classId);
    if (lvl !== undefined) return lvl;
    return this.unlockedClasses.has(classId) ? 1 : 0;
  }

  public getClassStat(classId: string): TrainableStat {
    let stat = this.classStats.get(classId);
    if (!stat) {
      const lvl = this.classLevels.get(classId);
      if (lvl !== undefined && lvl > 0) {
        stat = { level: lvl, currentExp: 0 };
        this.classStats.set(classId, stat);
      } else if (this.unlockedClasses.has(classId)) {
        stat = { level: 1, currentExp: 0 };
        this.classStats.set(classId, stat);
      } else {
        return { level: 0, currentExp: 0 };
      }
    }
    return stat;
  }

  public getAllClassStats(): Map<string, TrainableStat> {
    const copy = new Map<string, TrainableStat>();
    for (const classId of this.unlockedClasses) {
      copy.set(classId, { ...this.getClassStat(classId) });
    }
    return copy;
  }

  public addClassExp(classId: string, amount: number): { levelsGained: number; leveledUp: boolean } {
    if (!this.unlockedClasses.has(classId)) {
      return { levelsGained: 0, leveledUp: false };
    }
    const stat = this.getClassStat(classId);
    const result = LevelingSystem.addExp(stat, amount);
    this.classLevels.set(classId, stat.level);
    const nextExp = LevelingSystem.expForNextLevel(stat.level);
    console.log(`[Progression] +${amount} Class EXP for '${classId}' (${this.ownerName}). Current: Level ${stat.level} (${stat.currentExp}/${nextExp} EXP)`);

    const tx: ExpTransaction = {
      id: `class_${classId}`,
      amount,
      memberName: this.ownerName || 'Guild Hero',
      timestamp: Date.now(),
      currentLevel: stat.level,
      currentExp: stat.currentExp,
      nextExp
    };
    ProgressionSystem.recordExpTransaction(tx);

    if (result.leveledUp) {
      console.log(`[Progression] CLASS LEVEL UP! '${classId}' is now Level ${stat.level}!`);
      EventLog.getInstance().add('progression', `${this.ownerName || 'Hero'}: Class '${classId}' leveled up to Level ${stat.level} (+${result.levelsGained})`, { type: 'class', id: classId, level: stat.level, levelsGained: result.levelsGained });
      this.checkClassUnlocks();
      this.notifyProgressionLevelUp({
        type: 'class',
        id: classId,
        level: stat.level,
        levelsGained: result.levelsGained,
        memberName: this.ownerName
      });
    }
    return result;
  }

  public setClassLevel(classId: string, level: number): void {
    this.unlockedClasses.add(classId);
    const stat = this.getClassStat(classId);
    stat.level = level;
    stat.currentExp = 0;
    this.classLevels.set(classId, level);
    console.log(`[Progression] Set class '${classId}' to Level ${level} (0 EXP) on ${this.ownerName}`);
    this.checkClassUnlocks();
    this.notifyProgressionLevelUp({
      type: 'class',
      id: classId,
      level,
      levelsGained: 0,
      memberName: this.ownerName
    });
  }

  public getActivityCount(target: string): number {
    return this.activityCounts.get(target) ?? 0;
  }

  public recordActivity(target: string, amount: number = 1): number {
    const current = this.getActivityCount(target);
    const updated = current + amount;
    this.activityCounts.set(target, updated);
    console.log(`[Progression] Activity '${target}' count: ${current} -> ${updated} (+${amount})`);
    this.checkClassUnlocks();
    return updated;
  }

  public getTriggerCount(target: string): number {
    return this.triggerCounts.get(target) ?? 0;
  }

  public recordTrigger(target: string, amount: number = 1): number {
    const current = this.getTriggerCount(target);
    const updated = current + amount;
    this.triggerCounts.set(target, updated);
    console.log(`[Progression] Trigger '${target}' count: ${current} -> ${updated} (+${amount})`);
    this.checkClassUnlocks();
    return updated;
  }

  public isStatRevealed(statId: string): boolean {
    return this.getProficiencyLevel(statId) >= 1;
  }

  public isHiddenSkillRevealed(skillId: string): boolean {
    return this.isStatRevealed(skillId);
  }

  public getClassHiddenBonus(skillId: string): number {
    let bonus = 0;
    for (const classDef of this.classesData.classes) {
      if (this.unlockedClasses.has(classDef.id)) {
        const classBonus = classDef.hiddenSkillBonuses?.[skillId];
        if (typeof classBonus === 'number') {
          bonus += classBonus;
        }
      }
    }
    return bonus;
  }

  public addProficiencyExp(id: string, amount: number): { levelsGained: number; leveledUp: boolean } {
    let stat = this.proficiencies.get(id);
    if (!stat) {
      stat = { level: 0, currentExp: 0 };
      this.proficiencies.set(id, stat);
    }

    const oldLevel = stat.level;
    const result = LevelingSystem.addExp(stat, amount);
    const nextExp = LevelingSystem.expForNextLevel(stat.level);
    console.log(`[Progression] +${amount} EXP for '${id}' (${this.ownerName}). Current: Level ${stat.level} (${stat.currentExp}/${nextExp} EXP)`);

    // Record EXP transaction for debug panel and live tooling
    const tx: ExpTransaction = {
      id,
      amount,
      memberName: this.ownerName || 'Guild Hero',
      timestamp: Date.now(),
      currentLevel: stat.level,
      currentExp: stat.currentExp,
      nextExp
    };
    ProgressionSystem.recordExpTransaction(tx);
    console.log(`[Progression] Recorded tx '${tx.id}': +${tx.amount} EXP for ${tx.memberName}, resulting total: Level ${tx.currentLevel} (${tx.currentExp}/${tx.nextExp} EXP)`);

    if (result.leveledUp) {
      console.log(`[Progression] LEVEL UP! '${id}' is now Level ${stat.level}! (Gained ${result.levelsGained} level(s))`);
      EventLog.getInstance().add('progression', `${this.ownerName || 'Hero'}: Proficiency '${id}' leveled up to Level ${stat.level} (+${result.levelsGained})`, { type: 'proficiency', id, level: stat.level, levelsGained: result.levelsGained });
      this.checkClassUnlocks();
      this.checkDualWieldUnlock();

      if (oldLevel === 0 && stat.level >= 1) {
        console.log(`[Progression] ✨ SKILL DISCOVERED: '${id}' reached Level ${stat.level} by ${this.ownerName}! ✨`);
        for (const cb of this.onSkillDiscoveredCallbacks) {
          cb({ skillId: id, level: stat.level, memberName: this.ownerName });
        }
      }

      this.notifyProgressionLevelUp({
        type: 'proficiency',
        id,
        level: stat.level,
        levelsGained: result.levelsGained,
        memberName: this.ownerName
      });
    }

    return result;
  }

  public evaluateRequirement(req: Requirement): boolean {
    if (req.type === 'proficiency') {
      const currentLevel = this.getProficiencyLevel(req.target ?? '');
      return currentLevel >= (req.value ?? 0);
    } else if (req.type === 'classLevel') {
      const currentLevel = this.getClassLevel(req.target ?? '');
      return currentLevel >= (req.value ?? 0);
    } else if (req.type === 'activityCount') {
      const currentCount = this.getActivityCount(req.target ?? '');
      return currentCount >= (req.value ?? 0);
    } else if (req.type === 'discoveredRecipes') {
      const target = req.target ?? 'cooking';
      if (target === 'cooking') {
        const discovered = GameState.getInstance().getDiscoveredCookingRecipes();
        const validDiscovered = discovered.filter(id => id !== 'burnt_mush');
        return validDiscovered.length >= (req.value ?? 0);
      }
      return false;
    } else if (req.type === 'triggerCount') {
      const currentCount = this.getTriggerCount(req.target ?? '');
      return currentCount >= (req.value ?? 0);
    } else if (req.type === 'anyOf') {
      const needed = req.count ?? 1;
      const subReqs = req.of ?? [];
      let met = 0;
      for (const sub of subReqs) {
        if (this.evaluateRequirement(sub)) {
          met++;
          if (met >= needed) return true;
        }
      }
      return met >= needed;
    } else if (req.type === 'oneOf') {
      const subReqs = req.of ?? [];
      return subReqs.some((sub) => this.evaluateRequirement(sub));
    }
    return false;
  }

  /**
   * Generic Requirement Evaluator Engine
   * Evaluates any class definition's requirements array (ANDed) dynamically against level.
   */
  public evaluateRequirements(classDef: ClassDef): boolean {
    if (this.unlockedClasses.has(classDef.id)) {
      return false; // Already unlocked
    }

    return classDef.requirements.every((req: Requirement) => this.evaluateRequirement(req));
  }

  public checkClassUnlocks(): void {
    if (!this.classesData?.classes) return;
    for (const classDef of this.classesData.classes) {
      if (this.evaluateRequirements(classDef)) {
        this.unlockedClasses.add(classDef.id);
        if (!this.classStats.has(classDef.id)) {
          this.classStats.set(classDef.id, { level: 1, currentExp: 0 });
        }
        this.classLevels.set(classDef.id, this.classStats.get(classDef.id)!.level);
        console.log(`[Progression] Class Unlocked: ${classDef.name} (${classDef.id}) for ${this.ownerName}!`);

        for (const cb of this.onUnlockCallbacks) {
          cb({ classDef, memberName: this.ownerName });
        }
      }
    }
  }

  public isClassUnlocked(classId: string): boolean {
    return this.unlockedClasses.has(classId);
  }

  public isSkillUnlocked(
    skill: SkillDef,
    player?: { isSkillLearnedFromBook?: (id: string) => boolean; knownSkillIds?: string[] }
  ): boolean {
    if (player?.isSkillLearnedFromBook?.(skill.id)) {
      return true;
    }
    // Grandfather rule: If player already knows this skill (e.g. from an earlier milestone/save/snapshot),
    // it remains unlocked and usable even if requirements have since increased.
    if (player?.knownSkillIds && player.knownSkillIds.includes(skill.id)) {
      return true;
    }
    return skill.requirements.every((req: Requirement) => this.evaluateRequirement(req));
  }

  /**
   * Generic Dual Wielding Unlock:
   * Counts how many eligible one-handed melee weapon proficiencies have reached Level 30+.
   * Dynamically queries DataLoader.getOneHandedMeleeWeaponIds() so any future 1H melee weapon
   * (e.g. Katana, Mace, Spears) seamlessly qualifies with zero rewrites.
   */
  public isDualWieldUnlocked(): boolean {
    if (this.dualWieldUnlocked) return true;

    let eligibleIds: string[];
    try {
      eligibleIds = DataLoader.getInstance().getOneHandedMeleeWeaponIds();
    } catch {
      eligibleIds = ['short_swords', 'daggers', 'katana', 'mace', 'spears'];
    }
    if (!eligibleIds || eligibleIds.length === 0) {
      eligibleIds = ['short_swords', 'daggers', 'katana', 'mace', 'spears'];
    }

    // Resolve weapon IDs to their proficiency IDs (e.g. heavy_mace -> mace)
    // and deduplicate so variant weapons sharing a proficiency count once
    const uniqueProfIds = new Set<string>();
    for (const weaponId of eligibleIds) {
      let profId = weaponId;
      try {
        const wpnDef = DataLoader.getInstance().getWeapon(weaponId);
        if (wpnDef?.proficiencyId) profId = wpnDef.proficiencyId;
      } catch { /* fallback to weaponId */ }
      uniqueProfIds.add(profId);
    }

    let qualifiedCount = 0;
    for (const profId of uniqueProfIds) {
      if (this.getProficiencyLevel(profId) >= 30) {
        qualifiedCount++;
      }
    }

    if (qualifiedCount >= 2) {
      this.dualWieldUnlocked = true;
      console.log(`%c[Progression] ✨ DUAL WIELDING UNLOCKED! Two 1H melee weapon proficiencies reached Level 30! ✨`, 'color: #f59e0b; font-weight: bold;');
      for (const cb of this.onDualWieldUnlockedCallbacks) {
        cb();
      }
      return true;
    }
    return false;
  }

  public checkDualWieldUnlock(): boolean {
    if (this.dualWieldUnlocked) return false;
    return this.isDualWieldUnlocked();
  }

  /**
   * Accuracy penalty for dual wielding:
   * Starts at -20% (-0.20) at Level 0, and shrinks through 10/30/60/90:
   * - Level 0-9: -0.20 (-20%)
   * - Level 10-29 (Novice): -0.15 (-15%)
   * - Level 30-59 (Adept): -0.10 (-10%)
   * - Level 60-89 (Expert): -0.05 (-5%)
   * - Level 90+ (Master): 0.00 (0% penalty)
   */
  public getDualWieldPenalty(): number {
    const level = this.getProficiencyLevel('dual_wielding');
    if (level >= 90) return 0.0;
    if (level >= 60) return 0.05;
    if (level >= 30) return 0.10;
    if (level >= 10) return 0.15;
    return 0.20;
  }

  public getSnapshotData(): {
    proficiencies: Record<string, TrainableStat>;
    classLevels: Record<string, number>;
    classStats?: Record<string, TrainableStat>;
    unlockedClasses: string[];
    activityCounts?: Record<string, number>;
  triggerCounts?: Record<string, number>;
  } {
    const profObj: Record<string, TrainableStat> = {};
    const defaultIds = this.getDefaultProficiencyIds();
    for (const [k, v] of this.proficiencies.entries()) {
      if (this.isPhantomProficiency(k, v, defaultIds)) continue;
      profObj[k] = { level: v.level, currentExp: v.currentExp };
    }
    const classObj: Record<string, number> = {};
    for (const [k, v] of this.classLevels.entries()) {
      classObj[k] = v;
    }
    const classStatsObj: Record<string, TrainableStat> = {};
    for (const [k, v] of this.classStats.entries()) {
      classStatsObj[k] = { level: v.level, currentExp: v.currentExp };
    }
    const actObj: Record<string, number> = {};
    for (const [k, v] of this.activityCounts.entries()) {
      actObj[k] = v;
    }
    const trigObj: Record<string, number> = {};
    for (const [k, v] of this.triggerCounts.entries()) {
      trigObj[k] = v;
    }
    return {
      proficiencies: profObj,
      classLevels: classObj,
      classStats: classStatsObj,
      unlockedClasses: Array.from(this.unlockedClasses),
      activityCounts: actObj,
    triggerCounts: trigObj
    };
  }

  public loadSnapshotData(data: {
    proficiencies: Record<string, number | TrainableStat>;
    classLevels: Record<string, number>;
    classStats?: Record<string, TrainableStat>;
    unlockedClasses: string[];
    activityCounts?: Record<string, number>;
  triggerCounts?: Record<string, number>;
  }): void {
    this.initDefaultProficiencies();
    const defaultIds = new Set(this.proficiencies.keys());
    for (const [k, v] of Object.entries(data.proficiencies)) {
      const asStat = typeof v === 'number' ? { level: v, currentExp: 0 } : (v && typeof v === 'object' ? v : { level: 0, currentExp: 0 });
      if (this.isPhantomProficiency(k, asStat, defaultIds)) continue;
      if (typeof v === 'number') {
        this.proficiencies.set(k, { level: v, currentExp: 0 });
      } else if (v && typeof v === 'object') {
        this.proficiencies.set(k, { level: v.level ?? 0, currentExp: v.currentExp ?? 0 });
      } else {
        this.proficiencies.set(k, { level: 0, currentExp: 0 });
      }
    }
    this.classLevels.clear();
    if (data.classLevels) {
      for (const [k, v] of Object.entries(data.classLevels)) {
        this.classLevels.set(k, v);
      }
    }
    this.classStats.clear();
    if (data.classStats) {
      for (const [k, v] of Object.entries(data.classStats)) {
        this.classStats.set(k, { level: v.level ?? 0, currentExp: v.currentExp ?? 0 });
      }
    } else if (data.classLevels) {
      for (const [k, v] of Object.entries(data.classLevels)) {
        this.classStats.set(k, { level: v, currentExp: 0 });
      }
    }
    this.unlockedClasses.clear();
    if (data.unlockedClasses) {
      for (const c of data.unlockedClasses) {
        this.unlockedClasses.add(c);
        if (!this.classStats.has(c)) {
          const lvl = this.classLevels.get(c) ?? 1;
          this.classStats.set(c, { level: lvl, currentExp: 0 });
        }
      }
    }
    this.activityCounts.clear();
    if (data.activityCounts) {
      for (const [k, v] of Object.entries(data.activityCounts)) {
        this.activityCounts.set(k, v);
      }
    }
    this.triggerCounts.clear();
    if (data.triggerCounts) {
      for (const [k, v] of Object.entries(data.triggerCounts)) {
        this.triggerCounts.set(k, v);
      }
    }
    this.checkDualWieldUnlock();
  }
}
