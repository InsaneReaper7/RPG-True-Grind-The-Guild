import Phaser from 'phaser';
import { Entity } from './Entity.ts';
import type { PlayerData, WeaponDef, CharacterSnapshot, CharacterAppearance, ArmorDef, ArmorSlot, ArmorWeightClass, FoodQuality, FoodItemInstance, StatusEffectDef, StatGainsResult, PlayerCoating } from '../types/game.ts';
import { getAppearanceRoleForCharacterId, resolveAppearance } from '../utils/appearance.ts';
import type { ClassifiedRoom } from '../systems/RoomClassifier.ts';
import { getArmorHpSplit, getArmorProficiencyId } from '../types/game.ts';
import { GameState } from '../systems/GameState.ts';
import { DataLoader } from '../utils/DataLoader.ts';
import { CookingSystem } from '../systems/CookingSystem.ts';
import { ProgressionSystem } from '../systems/ProgressionSystem.ts';
import { StatGainsSystem } from '../systems/StatGainsSystem.ts';
import { isCraftingClass, getBaseItemId, canEquipBowDaggerSidearm } from '../utils/gearResolver.ts';
import { TutorialSystem } from '../systems/TutorialSystem.ts';
import { EventLog } from '../systems/EventLog.ts';

export { canEquipBowDaggerSidearm };

export class Player extends Entity {
  public id: string;
  public progression: ProgressionSystem;
  public currentRoom: ClassifiedRoom | null = null;
  public currentRoomName: string | null = null;
  public equippedWeapon: WeaponDef;
  public offhandWeapon: WeaponDef | null = null;
  public equippedHelmet: ArmorDef | null = null;
  public equippedBodyArmor: ArmorDef | null = null;
  public equippedNecklace: ArmorDef | null = null;
  public equippedRing: ArmorDef | null = null;
  public equippedAccessory: ArmorDef | null = null;
  public baseMaxHp: number = 50;
  public baseMaxCriticalHp: number = 25;
  public targetEntity: Entity | null = null;
  public lastAttackTime: number = 0;
  public attackRangeTiles: number = 1;
  public avatarTextureKey: string;
  public appearance: CharacterAppearance;
  public inventory: Map<string, number> = new Map();
  public foodItems: FoodItemInstance[] = [];
  public baseCarryCapacity: number = 45.0;
  private encumberedMoveTimeMs: number = 0;

  public energy: number;
  public maxEnergy: number;
  public baseMaxEnergy: number = 100;
  public energyRegenPerSecond: number;
  public baseEnergyRegenPerSecond: number = 0.5;
  public hpRegenPerSecond: number = 0.25;
  public hpFractionalAccumulator: number = 0;
  public lastSkillUseTimes: Map<string, number> = new Map();

  public activeClass: string | null = null;
  public knownSkillIds: string[] = [];
  public equippedSkillIds: string[] = [];
  public autocastMap: Map<string, boolean> = new Map();
  public bookLearnedSkills: Set<string> = new Set();
  public companionUid: string | null = null;

  // Milestone 10: Player Skill Priority
  public useCustomSkillOrder: boolean = false;

  // Milestone 7: Hunger, Mood & Food Buff
  public hunger: number = 100;
  public maxHunger: number = 100;
  public hungerDrainPerSecond: number = 0.5; // ~30 hunger per minute
  public autoEatThreshold: number = 25;

  public mood: number = 50;
  public maxMood: number = 100;
  public savedHunger?: number;
  public savedMood?: number;

  public wellFedRemainingMs: number = 0;
  public wellFedEnergyPerSec: number = 0;
  public wellFedNextTickMs: number = 0;
  public wellFedHpPerSec: number = 2;

  // Milestone 19: Energy Scarcity & Potions
  public inCombat: boolean = false;
  public energyPotionRemainingMs: number = 0;
  public energyPotionRegenPerSec: number = 0;
  public manaPotionRemainingMs: number = 0;
  public manaPotionRegenPerSec: number = 0;
  public healthPotionCooldownRemainingMs: number = 0;
  public lastDiagRegenLog?: number;
  public lastDiagInCombatLog?: number;

  // Milestone 31: Clickable Revive Icon for Downed Ally
  public reviveIconSprite?: Phaser.GameObjects.Sprite;
  private reviveIconTween?: Phaser.Tweens.Tween;

  // Attributes (STR, DEX, INT)
  public coating: PlayerCoating | null = null;
  public lastThrowTimeMs: number = 0;
  public strength: number = 1.0;
  public dexterity: number = 1.0;
  public intelligence: number = 1.0;
  public strMultiplier: number = 1.0;
  public dexMultiplier: number = 1.0;
  public intMultiplier: number = 1.0;
  public classSpellDamageMultiplier: number = 1.0;
  public spellDamagePercent: number = 0;

  public getEffectiveSpellDamageMultiplier(): number {
    const classMult = this.classSpellDamageMultiplier ?? 1.0;
    const gearSpellBonus = (this.spellDamagePercent ?? 0) / 100;
    return classMult * (1 + gearSpellBonus);
  }

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    playerData: PlayerData,
    startingWeapon: WeaponDef,
    tileSize: number = 32,
    avatarKey: string = 'player-avatar',
    progression?: ProgressionSystem
  ) {
    const initialMaxHp = playerData.maxHp ?? (playerData as any).hp ?? 100;
    const initialCritHpMax = playerData.criticalHpMax ?? (playerData as any).criticalHp ?? 25;
    super(
      scene,
      x,
      y,
      avatarKey,
      playerData.name,
      initialMaxHp,
      initialCritHpMax,
      tileSize
    );

    this.id = playerData.id || 'hero';
    this.isPartyMember = true;
    this.baseMaxHp = initialMaxHp;
    this.baseMaxCriticalHp = initialCritHpMax;
    this.avatarTextureKey = avatarKey;
    this.appearance = resolveAppearance(undefined, getAppearanceRoleForCharacterId(this.id));
    this.moveSpeed = playerData.moveSpeed;
    this.equippedWeapon = startingWeapon ?? DataLoader.getInstance().getWeapon('fist') ?? DataLoader.getInstance().getWeapon('short_swords')!;
    this.attackRangeTiles = this.equippedWeapon?.attackRangeTiles ?? playerData.attackRangeTiles ?? 1;

    this.baseMaxEnergy = playerData.maxEnergy ?? 100;
    this.baseEnergyRegenPerSecond = playerData.energyRegenPerSecond ?? 0.5;
    this.energy = this.baseMaxEnergy;
    this.maxEnergy = this.baseMaxEnergy;
    this.energyRegenPerSecond = this.baseEnergyRegenPerSecond;
    this.hpRegenPerSecond = playerData.hpRegenPerSecond ?? 0.25;

    this.progression = progression || new ProgressionSystem(DataLoader.getInstance().getClassesData(), this.entityName);
    this.bindProgression(this.progression);
    this.hp = this.maxHp;
    this.criticalHp = this.maxCriticalHp;
    this.energy = this.maxEnergy;

    this.knownSkillIds = playerData.knownSkillIds ? [...playerData.knownSkillIds] : [];
    this.equippedSkillIds = playerData.equippedSkillIds ? [...playerData.equippedSkillIds] : [];
    for (const skillId of this.equippedSkillIds) {
      this.autocastMap.set(skillId, true);
    }

    this.baseCarryCapacity = playerData.baseCarryCapacity ?? 45.0;

    this.checkSkillUnlocks();
    this.updateEncumbrance();

    const dl = DataLoader.getInstance();
    if (dl && dl.isMoodEnabled()) {
      this.mood = 80;
    } else {
      this.mood = 50;
    }
    if (dl && !dl.isHungerEnabled()) {
      this.hunger = 100;
    }
  }

  private static equipEventListeners: Array<(item: any, member: Player, slot: string) => void> = [];
  private equipListeners: Array<(item: any, slot: string) => void> = [];

  public static onAnyGearEquipped(listener: (item: any, member: Player, slot: string) => void): () => void {
    Player.equipEventListeners.push(listener);
    return () => {
      Player.equipEventListeners = Player.equipEventListeners.filter(l => l !== listener);
    };
  }

  public onGearEquipped(listener: (item: any, slot: string) => void): () => void {
    this.equipListeners.push(listener);
    return () => {
      this.equipListeners = this.equipListeners.filter(l => l !== listener);
    };
  }

  public emitGearEquipped(item: any, slot: string): void {
    if (!item) return;
    for (const listener of this.equipListeners) {
      listener(item, slot);
    }
    for (const listener of Player.equipEventListeners) {
      listener(item, this, slot);
    }
    TutorialSystem.getInstance().notifyGearEquipped(item, this, slot);
  }

  public setActiveClass(classId: string | null, options?: { confirmFn?: (message: string) => boolean; bypassConfirm?: boolean }): boolean {
    const prevClass = this.activeClass;
    if (prevClass === 'scout' && classId !== 'scout') {
      const isBowSidearmDagger = this.offhandWeapon && canEquipBowDaggerSidearm({ activeClass: 'scout', equippedWeapon: this.equippedWeapon }, this.offhandWeapon);
      if (isBowSidearmDagger && !options?.bypassConfirm) {
        const clsDef = classId ? DataLoader.getInstance().getClass(classId) : null;
        const targetClassName = clsDef?.name || classId || 'None';
        const msg = `Switching ${this.entityName} to ${targetClassName} will unequip ${this.entityName}'s off-hand ${this.offhandWeapon!.name || 'Dagger'}. Continue?`;
        let proceed = true;
        if (options?.confirmFn) {
          proceed = options.confirmFn(msg);
        } else if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
          proceed = window.confirm(msg);
        }
        if (!proceed) {
          console.log(`[Player:${this.entityName}] Class switch to ${targetClassName} cancelled by user.`);
          EventLog.getInstance().add('class', `Class switch to ${targetClassName} cancelled by user`);
          return false;
        }
      }
    }

    if (classId === null) {
      this.activeClass = null;
      console.log(`[Player:${this.entityName}] Cleared active class (Unranked).`);
      EventLog.getInstance().add('class', `${this.entityName}: Cleared active class (Unranked)`);
      this.handleClassChangeOffhandCheck(prevClass);
      this.handleClassChangeCompanionCheck(prevClass);
      this.recalculateDerivedStats(true);
      return true;
    }
    if (isCraftingClass(classId)) {
      console.warn(`[Player:${this.entityName}] Cannot set active class to '${classId}': crafting classes are passive masteries.`);
      return false;
    }
    if (this.progression.isClassUnlocked(classId)) {
      this.activeClass = classId;
      console.log(`[Player:${this.entityName}] Active class set to: ${classId}`);
      EventLog.getInstance().add('class', `${this.entityName}: Active class set to: ${classId}`);
      this.handleClassChangeOffhandCheck(prevClass);
      this.handleClassChangeCompanionCheck(prevClass);
      this.checkSkillUnlocks();
      this.recalculateDerivedStats(true);
      return true;
    }
    console.warn(`[Player:${this.entityName}] Cannot set active class to '${classId}': not unlocked.`);
    return false;
  }

  private handleClassChangeOffhandCheck(prevClass: string | null): void {
    if (prevClass === 'scout' && this.activeClass !== 'scout') {
      if (this.offhandWeapon && canEquipBowDaggerSidearm({ activeClass: 'scout', equippedWeapon: this.equippedWeapon }, this.offhandWeapon)) {
        const removed = this.offhandWeapon;
        this.offhandWeapon = null;
        this.addItem(removed.id, 1);
        this.updateEncumbrance();
        const reason = 'Scout class required';
        const msg = `${this.entityName}'s off-hand ${removed.name} was unequipped: ${reason}`;
        console.log(`[Player:${this.entityName}] ${msg}`);
        EventLog.getInstance().add('equip', `${this.entityName}: off-hand ${removed.name} unequipped: ${reason}`);
        const hud = (globalThis as any).activeHUD || (globalThis as any).window?.activeHUD || (this.scene as any)?.hud;
        hud?.showToast(msg, 'warn', 6000);
      }
    }
  }

  private handleClassChangeCompanionCheck(prevClass: string | null): void {
    if (prevClass === 'beastmaster' && this.activeClass !== 'beastmaster') {
      this.companionUid = null;
    }
  }

  public checkSkillUnlocks(): string[] {
    const dataLoader = DataLoader.getInstance();
    let allSkills: any[] = [];
    try {
      allSkills = dataLoader.getSkills();
    } catch {
      allSkills = [];
    }
    const newlyLearned: string[] = [];
    for (const skill of allSkills) {
      if (this.progression.isSkillUnlocked(skill, this)) {
        if (!this.knownSkillIds.includes(skill.id)) {
          this.learnSkill(skill.id);
          newlyLearned.push(skill.id);
          if (this.equippedSkillIds.length < 5 && !this.equippedSkillIds.includes(skill.id)) {
            this.equipSkill(skill.id);
          }
        }
      }
    }
    return newlyLearned;
  }

  public equipWeapon(weapon: WeaponDef | null, isOutpost: boolean = true): boolean {
    if (!isOutpost || this.inCombat) {
      console.warn(`[Player:${this.entityName}] Cannot equip or unequip weapon outside the Outpost / during combat!`);
      return false;
    }
    const resolvedWeapon = weapon ?? DataLoader.getInstance().getWeapon('fist') ?? {
      id: 'fist',
      name: 'Fist',
      category: 'unarmed',
      twoHanded: false,
      attackIntervalMs: 750,
      baseDamage: 4,
      baseAccuracy: 0.65,
      levelBonus: { accuracyPerLevel: 0.004, damagePerLevel: 1.5 }
    };
    this.equippedWeapon = resolvedWeapon;
    this.attackRangeTiles = resolvedWeapon.attackRangeTiles ?? ((resolvedWeapon.category === 'magic' && resolvedWeapon.baseDamage > 0) || resolvedWeapon.category === 'ranged' ? 4 : 1);
    if (resolvedWeapon.twoHanded && this.offhandWeapon) {
      const isBow = resolvedWeapon.category === 'ranged' || resolvedWeapon.proficiencyId === 'bows' || getBaseItemId(resolvedWeapon.id) === 'bows';
      const isDagger = getBaseItemId(this.offhandWeapon.id) === 'daggers' || this.offhandWeapon.proficiencyId === 'daggers';
      const isScoutSidearm = (this.activeClass === 'scout') && isBow && isDagger;
      if (!isScoutSidearm) {
        const removed = this.offhandWeapon;
        this.offhandWeapon = null;
        this.addItem(removed.id, 1);
        const reason = `${resolvedWeapon.name} is two-handed`;
        const msg = `${this.entityName}'s off-hand ${removed.name} was unequipped: ${reason}`;
        console.log(`[Player:${this.entityName}] ${msg}`);
        EventLog.getInstance().add('equip', `${this.entityName}: off-hand ${removed.name} unequipped: ${reason}`);
        const hud = (globalThis as any).activeHUD || (globalThis as any).window?.activeHUD || (this.scene as any)?.hud;
        hud?.showToast(msg, 'warn', 6000);
      }
    }
    this.updateEncumbrance();
    const equipMsg = weapon === null
      ? `${this.entityName}: Unequipped main weapon`
      : `${this.entityName}: Equipped main weapon: ${resolvedWeapon.name}`;
    console.log(`[Player:${this.entityName}] Equipped main weapon: ${resolvedWeapon.name} (Range: ${this.attackRangeTiles} tiles)`);
    EventLog.getInstance().add('equip', equipMsg);
    if (weapon !== null && resolvedWeapon.id !== 'fist') {
      this.emitGearEquipped(resolvedWeapon, 'main');
    }
    return true;
  }

  public equipOffhandWeapon(weapon: WeaponDef | null, isOutpost: boolean = true): boolean {
    if (!isOutpost || this.inCombat) {
      console.warn(`[Player:${this.entityName}] Cannot equip or unequip offhand outside the Outpost / during combat!`);
      return false;
    }
    if (weapon === null) {
      this.offhandWeapon = null;
      this.updateEncumbrance();
      console.log(`[Player:${this.entityName}] Unequipped offhand weapon`);
      EventLog.getInstance().add('equip', `${this.entityName}: Unequipped offhand weapon`);
      return true;
    }
    const isBowSidearmDagger = canEquipBowDaggerSidearm(this, weapon);

    const isJavelin = this.activeClass === 'javelin' || (this.progression && this.progression.getClassLevel('javelin') > 0);
    const mainBaseId = this.equippedWeapon ? getBaseItemId(this.equippedWeapon.id) : '';
    const offBaseId = getBaseItemId(weapon.id);
    const isMainSpear = this.equippedWeapon?.proficiencyId === 'spears' || mainBaseId === 'spears' || mainBaseId === 'spears_2h';
    const isOffhandThrowing = offBaseId === 'throwing_weapons' || weapon.proficiencyId === 'throwing_weapons';
    const isMainThrowing = mainBaseId === 'throwing_weapons' || this.equippedWeapon?.proficiencyId === 'throwing_weapons';
    const isOffhand1HSpear = (offBaseId === 'spears' || weapon.proficiencyId === 'spears') && !weapon.twoHanded;
    const isJavelinSidearm = isJavelin && ((isMainSpear && isOffhandThrowing) || (isMainThrowing && isOffhand1HSpear));

    const isThrower = this.activeClass === 'thrower' || (this.progression && this.progression.getClassLevel('thrower') > 0);
    const isOffhandDagger = offBaseId === 'daggers' || weapon.proficiencyId === 'daggers';
    const isMainDagger = mainBaseId === 'daggers' || this.equippedWeapon?.proficiencyId === 'daggers';
    const isThrowerSidearm = isThrower && ((isMainThrowing && isOffhandDagger) || (isMainDagger && isOffhandThrowing));

    const isAllowedSidearm = isBowSidearmDagger || isJavelinSidearm || isThrowerSidearm;

    if (this.equippedWeapon?.twoHanded) {
      if (!isAllowedSidearm) {
        console.warn(`[Player:${this.entityName}] Cannot equip offhand while wielding a two-handed weapon!`);
        return false;
      }
    }
    // Shield, Bow-sidearm Dagger, or Javelin sidearm can be equipped directly in offhand without requiring Dual Wielding
    if (weapon.category === 'offhand' || weapon.id === 'shields' || isAllowedSidearm) {
      this.offhandWeapon = weapon;
      this.updateEncumbrance();
      console.log(`[Player:${this.entityName}] Equipped ${isAllowedSidearm ? 'sidearm weapon' : 'shield'} in offhand: ${weapon.name}`);
      EventLog.getInstance().add('equip', `${this.entityName}: Equipped offhand weapon: ${weapon.name}`);
      this.emitGearEquipped(weapon, 'offhand');
      return true;
    }
    // Second one-handed weapon requires Dual Wielding unlocked
    if (!this.progression.isDualWieldUnlocked()) {
      console.warn(`[Player:${this.entityName}] Cannot equip offhand weapon: Dual Wielding is locked!`);
      return false;
    }
    if (weapon.category !== 'melee_1h' || weapon.twoHanded) {
      console.warn(`[Player:${this.entityName}] Cannot equip ${weapon.name} in offhand: must be a one-handed melee weapon or shield`);
      return false;
    }
    this.offhandWeapon = weapon;
    this.updateEncumbrance();
    console.log(`[Player:${this.entityName}] Equipped offhand weapon: ${weapon.name}`);
    EventLog.getInstance().add('equip', `${this.entityName}: Equipped offhand weapon: ${weapon.name}`);
    this.emitGearEquipped(weapon, 'offhand');
    return true;
  }

  // --- Milestone 51: Personal Inventory & Weight System ---

  public addItem(itemId: string, count: number = 1): void {
    if (count <= 0) return;
    EventLog.getInstance().logItemTransaction(this.entityName, '+', itemId, count);
    const dataLoader = DataLoader.getInstance();
    if (dataLoader.getFood(itemId)) {
      this.addFoodItem(itemId, count);
      return;
    }
    const current = this.inventory.get(itemId) || 0;
    this.inventory.set(itemId, current + count);
    this.updateEncumbrance();
  }

  public removeItem(itemId: string, count: number = 1): boolean {
    if (count <= 0) return false;
    const dataLoader = DataLoader.getInstance();
    if (dataLoader.getFood(itemId)) {
      const currentCount = this.getFoodItemCount(itemId);
      if (currentCount < count) return false;
      for (let i = 0; i < count; i++) {
        const idx = this.foodItems.findIndex((f) => f.id === itemId);
        if (idx !== -1) {
          this.foodItems.splice(idx, 1);
        }
      }
      this.syncFoodInventory();
      EventLog.getInstance().logItemTransaction(this.entityName, '-', itemId, count);
      return true;
    }
    const current = this.inventory.get(itemId) || 0;
    if (current >= count) {
      const remaining = current - count;
      if (remaining <= 0) {
        this.inventory.delete(itemId);
      } else {
        this.inventory.set(itemId, remaining);
      }
      this.updateEncumbrance();
      EventLog.getInstance().logItemTransaction(this.entityName, '-', itemId, count);
      return true;
    }
    // If exact key insufficient, check for matching gear instances by baseItemId
    let remainingToConsume = count;
    for (const [key, qty] of Array.from(this.inventory.entries())) {
      if (getBaseItemId(key) === itemId) {
        const take = Math.min(remainingToConsume, qty);
        const rem = qty - take;
        if (rem <= 0) {
          this.inventory.delete(key);
        } else {
          this.inventory.set(key, rem);
        }
        remainingToConsume -= take;
        if (remainingToConsume <= 0) break;
      }
    }
    if (remainingToConsume <= 0) {
      this.updateEncumbrance();
      EventLog.getInstance().logItemTransaction(this.entityName, '-', itemId, count);
      return true;
    }
    return false;
  }

  public syncFoodInventory(): void {
    const dataLoader = DataLoader.getInstance();
    const counts: Record<string, number> = {};
    for (const item of this.foodItems) {
      counts[item.id] = (counts[item.id] || 0) + 1;
    }
    for (const food of dataLoader.getFoods()) {
      const c = counts[food.id] || 0;
      if (c > 0) {
        this.inventory.set(food.id, c);
      } else {
        this.inventory.delete(food.id);
      }
    }
    this.updateEncumbrance();
  }

  public addFoodItem(foodId: string, count: number = 1, quality?: FoodQuality, acquiredDay?: number, tier?: number): void {
    if (count <= 0) return;
    const day = acquiredDay !== undefined ? acquiredDay : GameState.getInstance().getCurrentGameDay();
    for (let i = 0; i < count; i++) {
      this.foodItems.push({
        id: foodId,
        acquiredDay: day,
        instanceId: `${foodId}_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
        quality: quality ?? 'common',
        tier: tier ?? 1
      });
    }
    this.syncFoodInventory();
  }

  public addFoodInstance(instance: FoodItemInstance): void {
    this.foodItems.push({ ...instance });
    this.syncFoodInventory();
  }

  public consumeOldestFood(foodId?: string): FoodItemInstance | null {
    if (this.foodItems.length === 0) return null;
    let idx = -1;
    if (foodId) {
      idx = this.foodItems.findIndex((f) => f.id === foodId);
    } else {
      idx = 0;
    }
    if (idx !== -1) {
      const consumed = this.foodItems.splice(idx, 1)[0];
      this.syncFoodInventory();
      return consumed;
    }
    return null;
  }

  public getFoodItems(): FoodItemInstance[] {
    return [...this.foodItems];
  }

  public getFoodItemCount(foodId: string): number {
    return this.foodItems.filter((f) => f.id === foodId).length;
  }

  public checkFoodSpoilage(currentDay: number): number {
    const dataLoader = DataLoader.getInstance();
    const fresh: FoodItemInstance[] = [];
    let spoiledCount = 0;
    for (const item of this.foodItems) {
      const foodDef = dataLoader.getFood(item.id);
      const threshold = foodDef ? foodDef.spoilageDays : 7;
      if (currentDay >= item.acquiredDay + threshold) {
        spoiledCount++;
        console.log(
          `%c[Spoilage] 🪰 1x ${foodDef?.name || item.id} (acquired Day ${item.acquiredDay}) in ${this.entityName}'s bag exceeded ${threshold}-day shelf life on Day ${currentDay} and spoiled.`,
          'color: #ef4444; font-weight: bold;'
        );
      } else {
        fresh.push(item);
      }
    }
    if (spoiledCount > 0) {
      this.foodItems = fresh;
      this.syncFoodInventory();
    }
    return spoiledCount;
  }

  public getItemCount(itemId: string): number {
    let count = this.inventory.get(itemId) || 0;
    for (const [key, qty] of this.inventory.entries()) {
      if (key !== itemId && getBaseItemId(key) === itemId) {
        count += qty;
      }
    }
    return count;
  }

  public getInventoryMap(): Map<string, number> {
    return new Map(this.inventory);
  }

  public clearInventory(): void {
    this.inventory.clear();
    this.foodItems = [];
    this.updateEncumbrance();
  }

  public getEquippedArmorPieceWeight(armor: ArmorDef | null): number {
    if (!armor || armor.weight === undefined) return 0;
    if (!armor.weightClass || (armor.slot !== 'helmet' && armor.slot !== 'body')) {
      return armor.weight;
    }
    const profId = getArmorProficiencyId(armor.weightClass);
    const level = this.progression ? this.progression.getProficiencyLevel(profId) : 0;
    // Floor at 0.5x original weight, 0.5% weight reduction per level
    const reductionMultiplier = Math.max(0.5, 1 - 0.005 * level);
    return Math.round(armor.weight * reductionMultiplier * 100) / 100;
  }

  public getEquippedWeight(): number {
    let weight = 0;
    if (this.equippedWeapon?.weight !== undefined) weight += this.equippedWeapon.weight;
    if (this.offhandWeapon?.weight !== undefined) weight += this.offhandWeapon.weight;
    if (this.equippedHelmet) weight += this.getEquippedArmorPieceWeight(this.equippedHelmet);
    if (this.equippedBodyArmor) weight += this.getEquippedArmorPieceWeight(this.equippedBodyArmor);
    if (this.equippedNecklace?.weight !== undefined) weight += this.equippedNecklace.weight;
    if (this.equippedRing?.weight !== undefined) weight += this.equippedRing.weight;
    if (this.equippedAccessory?.weight !== undefined) weight += this.equippedAccessory.weight;
    return Math.round(weight * 100) / 100;
  }

  public getInventoryWeight(): number {
    const dataLoader = DataLoader.getInstance();
    let ingredientWeight = 0;
    let nonIngredientWeight = 0;

    for (const [id, count] of this.inventory.entries()) {
      const itemDef = dataLoader.getItem(id);
      const itemWeight = dataLoader.getItemWeight(id) * count;
      if (itemDef?.ingredient) {
        ingredientWeight += itemWeight;
      } else {
        nonIngredientWeight += itemWeight;
      }
    }

    // Ingredient Bag accessory exemption (15 kg of ingredients)
    if (this.equippedAccessory?.id === 'ingredient_bag') {
      const exemptWeight = Math.min(15.0, ingredientWeight);
      ingredientWeight -= exemptWeight;
    }

    return Math.round((nonIngredientWeight + ingredientWeight) * 100) / 100;
  }

  public getTotalWeight(): number {
    return Math.round((this.getEquippedWeight() + this.getInventoryWeight()) * 100) / 100;
  }

  public getEffectiveCarryCapacity(): number {
    let bonus = 0;
    if (this.equippedAccessory?.carryCapacityBonus !== undefined) {
      bonus += this.equippedAccessory.carryCapacityBonus;
    }
    // Iron Back hidden skill tier scaling
    if (this.progression) {
      const ironBackLevel = this.progression.getProficiencyLevel('iron_back');
      if (ironBackLevel >= 90) {
        bonus += 50;
      } else if (ironBackLevel >= 60) {
        bonus += 35;
      } else if (ironBackLevel >= 30) {
        bonus += 20;
      } else if (ironBackLevel >= 1) {
        bonus += 10;
      }
    }
    return Math.round((this.baseCarryCapacity + bonus) * 100) / 100;
  }

  public updateEncumbrance(): boolean {
    const totalWeight = this.getTotalWeight();
    const capacity = this.getEffectiveCarryCapacity();
    this.isEncumbered = totalWeight > capacity;

    if (this.progression) {
      const ironBackLevel = this.progression.getProficiencyLevel('iron_back');
      if (ironBackLevel >= 90) {
        this.encumbranceMultiplier = 0.80; // softens penalty to -20%
      } else if (ironBackLevel >= 60) {
        this.encumbranceMultiplier = 0.60; // softens penalty to -40%
      } else if (ironBackLevel >= 30) {
        this.encumbranceMultiplier = 0.40; // softens penalty to -60%
      } else {
        this.encumbranceMultiplier = 0.20; // default flat -80% penalty
      }
    } else {
      this.encumbranceMultiplier = 0.20;
    }

    return this.isEncumbered;
  }

  /** Active "X has reached Lv N!" texts above this character, so simultaneous level-ups stack instead of overlapping. */
  private levelUpFloatTexts: Phaser.GameObjects.Text[] = [];

  /**
   * Owner request (2026-11-15): every skill/proficiency or class level-up shows a short announcement above the
   * character who gained it (e.g. "Katanas has reached Lv 3!"), for every party member. It holds, then fades.
   */
  public showLevelUpFloatText(event: { type: 'proficiency' | 'class'; id: string; level: number; levelsGained: number }): void {
    if (!event || event.levelsGained <= 0) return; // restores and debug level sets report 0 levels gained
    const scene: any = this.scene;
    if (!scene || !scene.add || typeof scene.add.text !== 'function' || !this.active) return;

    const dataLoader = DataLoader.getInstance();
    const rawName = event.type === 'class'
      ? dataLoader.getClass(event.id)?.name
      : dataLoader.getTrainableStatDef(event.id)?.name;
    const name = rawName || event.id.replace(/_/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase());
    const label = event.type === 'class' ? `${name} (class) has reached Lv ${event.level}!` : `${name} has reached Lv ${event.level}!`;
    const color = event.type === 'class' ? '#c4b5fd' : '#fde047';

    this.levelUpFloatTexts = this.levelUpFloatTexts.filter((t) => t.active);
    const stackIndex = this.levelUpFloatTexts.length;
    const text: Phaser.GameObjects.Text = scene.add.text(0, -40 - stackIndex * 14, label, {
      fontSize: '12px',
      color,
      fontStyle: 'bold',
      stroke: '#000000',
      strokeThickness: 3
    });
    text.setOrigin(0.5);
    // Child of the character container, so it follows the character while it moves.
    this.add(text);
    this.levelUpFloatTexts.push(text);

    const finish = () => {
      this.levelUpFloatTexts = this.levelUpFloatTexts.filter((t) => t !== text);
      text.destroy();
    };
    if (scene.tweens && typeof scene.tweens.add === 'function') {
      scene.tweens.add({
        targets: text,
        y: text.y - 12,
        alpha: 0,
        delay: 1800,
        duration: 900,
        onComplete: finish
      });
    } else if (scene.time && typeof scene.time.delayedCall === 'function') {
      scene.time.delayedCall(2700, finish);
    }
  }

  public bindProgression(progression: ProgressionSystem): void {
    this.progression = progression;
    if (this.progression) {
      this.progression.ownerName = this.entityName;
      this.progression.character = this;
      this.progression.onProgressionLevelUp((event) => {
        this.recalculateDerivedStats(true);
        this.showLevelUpFloatText(event);
      });
      this.progression.onClassUnlocked((event) => {
        if (!this.activeClass && !isCraftingClass(event.classDef.id)) {
          this.setActiveClass(event.classDef.id);
        }
        this.checkSkillUnlocks();
        this.recalculateDerivedStats(true);
      });
    }
    this.recalculateDerivedStats(false);
  }

  public recalculateDerivedStats(isMidRun: boolean = false): void {
    const oldMaxHp = this.maxHp ?? this.baseMaxHp;
    const oldMaxCritHp = this.maxCriticalHp ?? this.baseMaxCriticalHp;
    const oldMaxEnergy = this.maxEnergy ?? this.baseMaxEnergy;

    let bonusMainHp = 0;
    let bonusCritHp = 0;
    let bonusMaxEnergy = 0;
    let bonusEnergyRegen = 0;
    let bonusSpellDamagePercent = 0;

    const pieces = [
      this.equippedHelmet,
      this.equippedBodyArmor,
      this.equippedNecklace,
      this.equippedRing,
      this.equippedAccessory
    ];

    for (const p of pieces) {
      if (p) {
        const { mainHpBonus, criticalHpBonus } = getArmorHpSplit(p);
        bonusMainHp += mainHpBonus;
        bonusCritHp += criticalHpBonus;
        if (p.maxEnergyBonus) bonusMaxEnergy += p.maxEnergyBonus;
        if (p.energyRegenBonus) bonusEnergyRegen += p.energyRegenBonus;
        if (p.spellDamagePercent) bonusSpellDamagePercent += p.spellDamagePercent;
      }
    }

    const gains: StatGainsResult = this.progression
      ? StatGainsSystem.calculateStatGains(this.progression)
      : {
          hpGain: 0,
          critHpGain: 0,
          energyGain: 0,
          regenGain: 0,
          strength: 1.0,
          dexterity: 1.0,
          intelligence: 1.0,
          strMultiplier: 1.0,
          dexMultiplier: 1.0,
          intMultiplier: 1.0
        };

    this.maxHp = this.baseMaxHp + bonusMainHp + gains.hpGain;
    this.maxCriticalHp = this.baseMaxCriticalHp + bonusCritHp + gains.critHpGain;
    this.maxEnergy = this.baseMaxEnergy + gains.energyGain + bonusMaxEnergy;
    this.energyRegenPerSecond = this.baseEnergyRegenPerSecond + gains.regenGain + bonusEnergyRegen;
    this.spellDamagePercent = bonusSpellDamagePercent;

    this.strength = gains.strength ?? 1.0;
    this.dexterity = gains.dexterity ?? 1.0;
    this.intelligence = gains.intelligence ?? 1.0;
    this.strMultiplier = gains.strMultiplier ?? (1 + 0.02 * (this.strength - 1));
    this.dexMultiplier = gains.dexMultiplier ?? (1 + 0.02 * (this.dexterity - 1));
    this.intMultiplier = gains.intMultiplier ?? (1 + 0.02 * (this.intelligence - 1));

    if (this.activeClass) {
      try {
        const clsDef = DataLoader.getInstance().getClass(this.activeClass);
        this.classSpellDamageMultiplier = clsDef?.spellDamageMultiplier ?? 1.0;
      } catch {
        this.classSpellDamageMultiplier = 1.0;
      }
    } else {
      this.classSpellDamageMultiplier = 1.0;
    }

    if (isMidRun) {
      if (this.maxHp > oldMaxHp) {
        this.hp += (this.maxHp - oldMaxHp);
      }
      if (this.maxCriticalHp > oldMaxCritHp) {
        this.criticalHp += (this.maxCriticalHp - oldMaxCritHp);
      }
      if (this.maxEnergy > oldMaxEnergy) {
        this.energy += (this.maxEnergy - oldMaxEnergy);
      }
    }

    if (this.hp > this.maxHp) {
      this.hp = this.maxHp;
    }
    if (this.criticalHp > this.maxCriticalHp) {
      this.criticalHp = this.maxCriticalHp;
    }
    if (this.energy > this.maxEnergy) {
      this.energy = this.maxEnergy;
    }
    this.updateEncumbrance();
    this.drawHpBar();
  }

  public recalculateMaxHp(): void {
    this.recalculateDerivedStats(false);
  }

  public equipArmorSlot(slot: ArmorSlot, armor: ArmorDef | null, isOutpost: boolean = false): boolean {
    if (!isOutpost || this.inCombat) {
      console.warn(`[Player:${this.entityName}] Cannot equip or unequip ${slot} outside the Outpost / during combat!`);
      return false;
    }
    if (armor !== null && armor.slot !== slot) {
      console.warn(`[Player:${this.entityName}] Cannot equip ${armor.name} in ${slot} slot (slot is ${armor.slot})`);
      return false;
    }

    let prevArmor: ArmorDef | null = null;
    switch (slot) {
      case 'helmet': prevArmor = this.equippedHelmet; break;
      case 'body': prevArmor = this.equippedBodyArmor; break;
      case 'necklace': prevArmor = this.equippedNecklace; break;
      case 'ring': prevArmor = this.equippedRing; break;
      case 'accessory': prevArmor = this.equippedAccessory; break;
    }

    if (prevArmor) {
      const prevSplit = getArmorHpSplit(prevArmor);
      // Main HP can freely drop to 0 (normal Critical warning state)
      this.hp = Math.max(0, this.hp - prevSplit.mainHpBonus);
      // Critical HP is strictly floored at exactly 1
      this.criticalHp = Math.max(1, this.criticalHp - prevSplit.criticalHpBonus);
    }

    switch (slot) {
      case 'helmet': this.equippedHelmet = armor; break;
      case 'body': this.equippedBodyArmor = armor; break;
      case 'necklace': this.equippedNecklace = armor; break;
      case 'ring': this.equippedRing = armor; break;
      case 'accessory': this.equippedAccessory = armor; break;
    }

    this.recalculateMaxHp();

    if (armor) {
      const newSplit = getArmorHpSplit(armor);
      this.hp += newSplit.mainHpBonus;
      this.criticalHp += newSplit.criticalHpBonus;
      if (this.hp > this.maxHp) this.hp = this.maxHp;
      if (this.criticalHp > this.maxCriticalHp) this.criticalHp = this.maxCriticalHp;
    }

    this.drawHpBar();
    this.updateEncumbrance();
    console.log(`[Player:${this.entityName}] ${armor ? `Equipped ${slot}: ${armor.name} (+${armor.hpBonus} HP)` : `Unequipped ${slot}`}. Current HP: ${this.hp}/${this.maxHp}, Crit HP: ${this.criticalHp}/${this.maxCriticalHp}`);
    EventLog.getInstance().add('equip', `${this.entityName}: ${armor ? `Equipped ${slot}: ${armor.name}` : `Unequipped ${slot}`}`);
    if (armor) {
      this.emitGearEquipped(armor, slot);
    }
    return true;
  }

  public equipHelmet(armor: ArmorDef | null, isOutpost: boolean = false): boolean {
    return this.equipArmorSlot('helmet', armor, isOutpost);
  }

  public equipBodyArmor(armor: ArmorDef | null, isOutpost: boolean = false): boolean {
    return this.equipArmorSlot('body', armor, isOutpost);
  }

  public equipNecklace(armor: ArmorDef | null, isOutpost: boolean = false): boolean {
    return this.equipArmorSlot('necklace', armor, isOutpost);
  }

  public equipRing(armor: ArmorDef | null, isOutpost: boolean = false): boolean {
    return this.equipArmorSlot('ring', armor, isOutpost);
  }

  public equipAccessory(armor: ArmorDef | null, isOutpost: boolean = false): boolean {
    return this.equipArmorSlot('accessory', armor, isOutpost);
  }

  /**
   * Returns true armor pieces (Helmet and Body) that contribute to weight-class proficiency training.
   * Accessories (Necklace, Ring, Accessory) are pure stat/jewelry items and are explicitly excluded.
   */
  public getEquippedWeightArmors(): ArmorDef[] {
    const list: ArmorDef[] = [];
    if (this.equippedHelmet && this.equippedHelmet.weightClass) {
      list.push(this.equippedHelmet);
    }
    if (this.equippedBodyArmor && this.equippedBodyArmor.weightClass) {
      list.push(this.equippedBodyArmor);
    }
    return list;
  }

  public getEquippedArmors(): ArmorDef[] {
    const list: ArmorDef[] = [];
    if (this.equippedHelmet) list.push(this.equippedHelmet);
    if (this.equippedBodyArmor) list.push(this.equippedBodyArmor);
    if (this.equippedNecklace) list.push(this.equippedNecklace);
    if (this.equippedRing) list.push(this.equippedRing);
    if (this.equippedAccessory) list.push(this.equippedAccessory);
    return list;
  }

  /**
   * Returns the total luck bonus from all equipped gear pieces.
   */
  public getEquippedLuckBonus(): number {
    let bonus = 0;
    for (const piece of this.getEquippedArmors()) {
      if (typeof piece.luckBonus === 'number') {
        bonus += piece.luckBonus;
      }
    }
    return bonus;
  }

  /**
   * Computes the unique armor weight classes actively worn on true armor slots (Helmet, Body).
   * Necklace, Ring, and Accessory slots are explicitly excluded — they are pure stat items.
   */
  public getEquippedArmorWeightClasses(): ArmorWeightClass[] {
    const classes = new Set<ArmorWeightClass>();
    // Explicitly iterate only true armor pieces (Helmet and Body)
    for (const armor of this.getEquippedWeightArmors()) {
      if ((armor.slot === 'helmet' || armor.slot === 'body') && armor.weightClass) {
        classes.add(armor.weightClass);
      }
    }
    return Array.from(classes);
  }

  /**
   * Awards armor proficiency EXP through wear.
   * Only true armor slots (Helmet, Body) contribute to armor proficiency.
   * Jewelry & accessories (Necklace, Ring, Accessory) are pure stat items and explicitly contribute ZERO EXP.
   * - 'hit': Struck / absorbing incoming attack in combat. Each equipped true armor piece (Helmet/Body) absorbs the blow and awards +1 EXP to its weight class.
   * - 'attack': Performing attacks / maneuvers in combat. Awards +1 EXP toward each unique weight class worn on true armor slots.
   * - 'kill': Defeating an enemy while wearing armor. Awards +2 EXP toward each unique weight class worn on true armor slots.
   */
  public awardArmorWearExp(type: 'hit' | 'attack' | 'kill'): void {
    if (!this.progression) return;
    // Explicitly restrict to true armor pieces (Helmet, Body).
    // Accessories (Necklace, Ring, Accessory) provide pure stats and are completely excluded from armor proficiency.
    const armors = this.getEquippedWeightArmors();
    if (armors.length === 0) return;

    if (type === 'hit') {
      for (const armor of armors) {
        // Explicit safeguard: only true armor slots (helmet, body) ever award armor proficiency EXP
        if ((armor.slot === 'helmet' || armor.slot === 'body') && armor.weightClass) {
          const profId = getArmorProficiencyId(armor.weightClass);
          const res = this.progression.addProficiencyExp(profId, 1);
          GameState.getInstance().discoverProficiency(profId);
          if (res.leveledUp) {
            const newLevel = this.progression.getProficiencyLevel(profId);
            const name = armor.weightClass.charAt(0).toUpperCase() + armor.weightClass.slice(1) + ' Armor';
            this.createFloatingText(`${name} Level ${newLevel}!`, '#22c55e');
          }
        }
      }
    } else if (type === 'attack') {
      const uniqueClasses = this.getEquippedArmorWeightClasses();
      for (const wc of uniqueClasses) {
        const profId = getArmorProficiencyId(wc);
        const res = this.progression.addProficiencyExp(profId, 1);
        GameState.getInstance().discoverProficiency(profId);
        if (res.leveledUp) {
          const newLevel = this.progression.getProficiencyLevel(profId);
          const name = wc.charAt(0).toUpperCase() + wc.slice(1) + ' Armor';
          this.createFloatingText(`${name} Level ${newLevel}!`, '#22c55e');
        }
      }
    } else if (type === 'kill') {
      const uniqueClasses = this.getEquippedArmorWeightClasses();
      for (const wc of uniqueClasses) {
        const profId = getArmorProficiencyId(wc);
        const res = this.progression.addProficiencyExp(profId, 2);
        GameState.getInstance().discoverProficiency(profId);
        if (res.leveledUp) {
          const newLevel = this.progression.getProficiencyLevel(profId);
          const name = wc.charAt(0).toUpperCase() + wc.slice(1) + ' Armor';
          this.createFloatingText(`${name} Level ${newLevel}!`, '#22c55e');
        }
      }
    }
  }

  public getEffectiveArmorRating(): number {
    let total = 0;
    const armors = this.getEquippedWeightArmors();
    for (const armor of armors) {
      if ((armor.slot === 'helmet' || armor.slot === 'body') && armor.armorRating && armor.weightClass) {
        const profId = getArmorProficiencyId(armor.weightClass);
        const level = this.progression ? this.progression.getProficiencyLevel(profId) : 0;
        const effective = armor.armorRating * (1 + 0.02 * level);
        total += effective;
      }
    }
    return Math.round(total * 100) / 100;
  }

  public getArmorDamageReduction(): number {
    const r = this.getEffectiveArmorRating();
    if (r <= 0) return 0;
    return r / (r + 100);
  }

  public applyArmorMitigation(incomingDamage: number): {
    finalDamage: number;
    mitigatedAmount: number;
    effectiveRating: number;
    reductionPercent: number;
  } {
    if (incomingDamage <= 0) {
      return { finalDamage: 0, mitigatedAmount: 0, effectiveRating: 0, reductionPercent: 0 };
    }
    const r = this.getEffectiveArmorRating();
    if (r <= 0) {
      return { finalDamage: incomingDamage, mitigatedAmount: 0, effectiveRating: 0, reductionPercent: 0 };
    }
    const reduction = r / (r + 100);
    const mitigated = Math.round(incomingDamage * (1 - reduction));
    const finalDamage = Math.max(1, mitigated);
    const mitigatedAmount = Math.max(0, incomingDamage - finalDamage);
    return {
      finalDamage,
      mitigatedAmount,
      effectiveRating: r,
      reductionPercent: reduction
    };
  }

  public isDualWielding(): boolean {
    const mainWeapon = this.equippedWeapon;
    const offhand = this.offhandWeapon;
    if (!mainWeapon || !offhand) return false;

    // Both weapons must be one-handed melee weapons (never ranged, two-handed, or shield)
    const isMain1HMelee = (mainWeapon.category === 'melee_1h' || (mainWeapon.category as string) === 'melee') && !mainWeapon.twoHanded;
    const isOffhand1HMelee = (offhand.category === 'melee_1h' || (offhand.category as string) === 'melee') && !offhand.twoHanded;
    if (!isMain1HMelee || !isOffhand1HMelee) return false;

    // Dual Wielding must be unlocked by reaching 30 in any two 1H melee weapon types
    if (this.progression && typeof this.progression.isDualWieldUnlocked === 'function') {
      if (!this.progression.isDualWieldUnlocked()) {
        return false;
      }
    }

    return true;
  }

  public hasShield(): boolean {
    return this.offhandWeapon !== null && (this.offhandWeapon.category === 'offhand' || this.offhandWeapon.id === 'shields');
  }

  public isAutocastEnabled(skillId: string): boolean {
    if (!this.autocastMap.has(skillId)) {
      return true; // default ON
    }
    return this.autocastMap.get(skillId) === true;
  }

  public setAutocast(skillId: string, enabled: boolean): void {
    this.autocastMap.set(skillId, enabled);
    console.log(`[Player] Autocast for skill '${skillId}' set to ${enabled ? 'ON' : 'OFF'}`);
  }

  public equipSkill(skillId: string, slotIndex?: number): boolean {
    if (!this.knownSkillIds.includes(skillId)) {
      console.warn(`[Player] Cannot equip unknown skill: ${skillId}`);
      return false;
    }
    // If already equipped, return false or no-op
    const existingIndex = this.equippedSkillIds.indexOf(skillId);
    if (existingIndex !== -1) {
      if (slotIndex !== undefined && slotIndex !== existingIndex && slotIndex < 5) {
        // Swap or move within slots
        this.equippedSkillIds.splice(existingIndex, 1);
        this.equippedSkillIds.splice(slotIndex, 0, skillId);
        this.useCustomSkillOrder = true;
        return true;
      }
      return false;
    }

    if (this.equippedSkillIds.length >= 5 && slotIndex === undefined) {
      console.warn(`[Player] Cannot equip more than 5 skills`);
      return false;
    }

    if (slotIndex !== undefined && slotIndex >= 0 && slotIndex < 5) {
      if (slotIndex < this.equippedSkillIds.length) {
        this.equippedSkillIds[slotIndex] = skillId;
      } else {
        this.equippedSkillIds.push(skillId);
      }
    } else {
      if (this.equippedSkillIds.length < 5) {
        this.equippedSkillIds.push(skillId);
      }
    }

    if (!this.autocastMap.has(skillId)) {
      this.autocastMap.set(skillId, true);
    }
    console.log(`[Player] Equipped skill: ${skillId}. Current loadout: [${this.equippedSkillIds.join(', ')}]`);
    EventLog.getInstance().add('skill', `${this.entityName}: Equipped skill ${skillId}`);
    return true;
  }

  public unequipSkill(skillId: string): boolean {
    const idx = this.equippedSkillIds.indexOf(skillId);
    if (idx === -1) return false;
    this.equippedSkillIds.splice(idx, 1);
    console.log(`[Player] Unequipped skill: ${skillId}. Current loadout: [${this.equippedSkillIds.join(', ')}]`);
    EventLog.getInstance().add('skill', `${this.entityName}: Unequipped skill ${skillId}`);
    return true;
  }

  public resetSkillOrderToDefault(): void {
    const dataLoader = DataLoader.getInstance();
    this.equippedSkillIds.sort((a, b) => {
      const defA = dataLoader.getSkill(a);
      const defB = dataLoader.getSkill(b);
      const prioA = defA?.ai?.priority ?? 50;
      const prioB = defB?.ai?.priority ?? 50;
      return prioB - prioA;
    });
    this.useCustomSkillOrder = false;
    console.log(`[Player] Reset skill order to default. Current loadout: [${this.equippedSkillIds.join(', ')}]`);
  }

  public learnSkill(skillId: string, fromBook: boolean = false): boolean {
    let newlyLearned = false;
    if (!this.knownSkillIds.includes(skillId)) {
      this.knownSkillIds.push(skillId);
      newlyLearned = true;
    }
    if (fromBook) {
      this.bookLearnedSkills.add(skillId);
    }
    return newlyLearned;
  }

  public isSkillLearnedFromBook(skillId: string): boolean {
    return this.bookLearnedSkills.has(skillId);
  }

  public getPartyMembers(): Player[] {
    if (this.scene && Array.isArray((this.scene as any).party) && (this.scene as any).party.length > 0) {
      return (this.scene as any).party;
    }
    return [this];
  }

  public getPartyCarriedItemCount(itemId: string): number {
    const members = this.getPartyMembers();
    let total = 0;
    for (const m of members) {
      total += m.getItemCount(itemId);
    }
    return total;
  }

  public consumeCarriedConsumable(itemId: string, count: number = 1): boolean {
    if (count <= 0) return false;
    // 1. Check acting character's own bag first
    if (this.getItemCount(itemId) >= count) {
      return this.removeItem(itemId, count);
    }
    // 2. Then check other party members' bags in order
    const members = this.getPartyMembers();
    for (const m of members) {
      if (m !== this && m.getItemCount(itemId) >= count) {
        return m.removeItem(itemId, count);
      }
    }
    // Consumables NEVER draw from stockpile!
    return false;
  }

  public isAtOutpost(): boolean {
    if (this.scene) {
      if ((this.scene as any).isOutpost !== undefined) {
        return !!(this.scene as any).isOutpost;
      }
      if (this.scene.scene?.key) {
        return this.scene.scene.key === 'OutpostScene';
      }
    }
    const hud = (globalThis as any).window?.activeHUD || (this.scene as any)?.hud;
    if (hud && hud.isOutpost !== undefined) {
      return !!hud.isOutpost;
    }
    return false;
  }

  public applyBandage(): boolean {
    if (!this.activeStatusEffects.has('bleed')) {
      return false;
    }
    const consumed = this.consumeCarriedConsumable('bandage', 1);
    if (!consumed) {
      return false;
    }
    this.removeStatusEffect('bleed');
    return true;
  }

  public applyAntidote(): boolean {
    if (!this.activeStatusEffects.has('poison')) {
      return false;
    }
    const consumed = this.consumeCarriedConsumable('antidote', 1);
    if (!consumed) {
      return false;
    }
    this.removeStatusEffect('poison');
    return true;
  }

  public drinkPotion(potionId: string): boolean {
    if (potionId !== 'energy_potion' && potionId !== 'mana_potion' && potionId !== 'greater_energy_draught') {
      return false;
    }
    const dataLoader = DataLoader.getInstance();
    const recipe = dataLoader.getAlchemyRecipe(potionId);
    if (!recipe) return false;

    const consumed = this.consumeCarriedConsumable(potionId, 1);
    if (!consumed) return false;

    const energyRestored = recipe.energyPercent !== undefined
      ? Math.round(this.maxEnergy * (recipe.energyPercent / 100))
      : (recipe.energyRestored ?? 35);
    const oldEnergy = this.energy;
    this.energy = Math.min(this.maxEnergy, this.energy + energyRestored);
    const restored = Math.floor(this.energy - oldEnergy);

    const buffDuration = recipe.buffDurationMs ?? 15000;
    const buffRegen = recipe.buffRegenPerSec ?? 2;

    if (potionId === 'greater_energy_draught') {
      console.log(`[Potion] ⚡ ${this.entityName} drank Greater Energy Draught! +${restored} EN restored`);
      this.createFloatingText(`+${restored} EN (Greater Energy Draught)`, '#38bdf8');
    } else if (potionId === 'energy_potion') {
      this.energyPotionRemainingMs = buffDuration;
      this.energyPotionRegenPerSec = buffRegen;
      console.log(`[Potion] ⚡ ${this.entityName} drank Energy Potion! +${restored} EN restored, +${buffRegen} EN/s for ${(buffDuration / 1000).toFixed(0)}s`);
      this.createFloatingText(`+${restored} EN (Energy Potion)`, '#38bdf8');
    } else {
      this.manaPotionRemainingMs = buffDuration;
      this.manaPotionRegenPerSec = buffRegen;
      console.log(`[Potion] 🔷 ${this.entityName} drank Mana Potion! +${restored} EN restored, +${buffRegen} EN/s for ${(buffDuration / 1000).toFixed(0)}s`);
      this.createFloatingText(`+${restored} EN (Mana Potion)`, '#a855f7');
    }
    return true;
  }

  public lastCombatRepathTimeMs: number = 0;
  public combatRepathIntervalMs: number = 400;

  public setTarget(target: Entity | null): void {
    this.targetEntity = target;
  }

  public clearTarget(): void {
    const hadTarget = this.targetEntity !== null;
    this.targetEntity = null;
    if (hadTarget) {
      this.stopMovement();
    }
    if (this.state === 'attacking') {
      this.state = 'idle';
    }
  }

  public override onDowned(): void {
    super.onDowned();
    this.showReviveIcon();
  }

  public override clearDownedState(): void {
    super.clearDownedState();
    this.clearTarget();
    this.hideReviveIcon();
  }

  public showReviveIcon(): void {
    if (this.state !== 'downed' || this.reviveIconSprite || !this.scene?.add) return;

    const posX = this.x;
    const posY = this.y - 24;
    const textureKey = this.scene.textures?.exists('revive-icon') ? 'revive-icon' : undefined;

    if (textureKey) {
      this.reviveIconSprite = this.scene.add.sprite(posX, posY, textureKey);
    } else {
      this.reviveIconSprite = this.scene.add.sprite(posX, posY, 'player-avatar');
      this.reviveIconSprite.setTint(0xfacc15);
    }

    this.reviveIconSprite.setDepth(10002);
    this.reviveIconSprite.setInteractive({ useHandCursor: true });

    this.reviveIconSprite.on('pointerdown', (_pointer: Phaser.Input.Pointer, _localX: number, _localY: number, event?: Phaser.Types.Input.EventData) => {
      event?.stopPropagation();
      console.log(`[ReviveIcon] Clicked revive icon for ${this.entityName}`);
      if (typeof (this.scene as any).interactReviveAlly === 'function') {
        (this.scene as any).interactReviveAlly(this);
      }
    });

    if (this.scene.tweens) {
      this.reviveIconTween = this.scene.tweens.add({
        targets: this.reviveIconSprite,
        y: posY - 4,
        scale: 1.1,
        duration: 700,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut'
      });
    }
  }

  public hideReviveIcon(): void {
    if (this.reviveIconTween) {
      this.reviveIconTween.stop();
      this.reviveIconTween = undefined;
    }
    if (this.reviveIconSprite) {
      this.reviveIconSprite.destroy();
      this.reviveIconSprite = undefined;
    }
  }

  public revive(reviver?: Player): void {
    if (this.state !== 'downed') return;

    this.hp = Math.floor(this.maxHp * 0.5);
    this.criticalHp = this.maxCriticalHp;
    this.clearDownedState();
    console.log(`[Player] Revived with ${this.hp} Main HP and ${this.criticalHp} Critical HP!`);
    EventLog.getInstance().add('combat', `${this.entityName} was revived!`);

    // Track Ally Revived activity on the reviver (or leader/first non-downed living ally)
    const actor = reviver || (this.scene as any)?.party?.find((m: Player) => m !== this && m.state !== 'downed' && m.state !== 'dead') || (this.scene as any)?.player;
    if (actor && actor !== this && actor.progression) {
      actor.progression.recordActivity('Ally Revived', 1);
    }
  }

  public override heal(amount: number): number {
    return super.heal(amount);
  }

  public useSkill(skillId: string, target?: Entity | Player | number, time?: number): boolean {
    let targetEntity: Entity | Player | undefined;
    let effectiveTime: number | undefined = time;
    if (typeof target === 'number') {
      effectiveTime = target;
      targetEntity = undefined;
    } else {
      targetEntity = target;
    }

    const scene = this.scene as any;
    if (scene?.combatSystem && typeof scene.combatSystem.castSkill === 'function') {
      return scene.combatSystem.castSkill(this, skillId, targetEntity, effectiveTime);
    }
    const dataLoader = DataLoader.getInstance();
    const skillDef = dataLoader.getSkill(skillId);
    if (!skillDef || !this.progression.isSkillUnlocked(skillDef, this)) return false;
    const now = effectiveTime ?? Date.now();
    const lastUsed = this.lastSkillUseTimes.get(skillId);
    if (lastUsed !== undefined && now - lastUsed < skillDef.cooldownMs) return false;
    if (this.energy < skillDef.energyCost) return false;

    if (skillDef.effects && skillDef.effects.length > 0) {
      const hasSupportEffect = skillDef.effects.some(
        (eff) => eff.type === 'cleanse' || eff.type === 'shield' || eff.type === 'healOverTime' || eff.type === 'heal'
      );
      if (!hasSupportEffect) {
        return false;
      }
      const targetAlly = (targetEntity as Player) || this;
      this.energy -= skillDef.energyCost;
      this.lastSkillUseTimes.set(skillId, now);
      for (const eff of skillDef.effects) {
        if (eff.type === 'cleanse') {
          targetAlly.removeHarmfulStatusEffects();
        } else if (eff.type === 'shield') {
          const effDef = dataLoader.getStatusEffect(skillId);
          if (effDef) targetAlly.applyStatusEffect(effDef);
        } else if (eff.type === 'healOverTime') {
          const effDef = dataLoader.getStatusEffect(skillId) || dataLoader.getStatusEffect('regenerate');
          if (effDef) targetAlly.applyStatusEffect(effDef);
        } else if (eff.type === 'heal') {
          targetAlly.heal(eff.amount || 20);
        }
      }
      return true;
    }
    return false;
  }

  /**
   * Fully restores Main HP, Critical HP, and Energy to their maximums instantly.
   * Recovers downed state if downed, clears active status effects, and redraws HP bar.
   * Returns true if any stat was actually restored, or false if already at 100% capacity.
   */
  public rest(): boolean {
    const wasFull =
      this.hp >= this.maxHp &&
      this.criticalHp >= this.maxCriticalHp &&
      this.energy >= this.maxEnergy &&
      this.state !== 'downed';

    this.hp = this.maxHp;
    this.criticalHp = this.maxCriticalHp;
    this.energy = this.maxEnergy;

    if (this.state === 'downed') {
      this.clearDownedState();
    } else {
      this.hideReviveIcon();
    }

    if (this.activeStatusEffects.size > 0) {
      this.activeStatusEffects.clear();
      if (this.statusIconSprite) this.statusIconSprite.setVisible(false);
      this.avatarSprite.clearTint();
    }

    this.drawHpBar();
    return !wasFull;
  }

  public getSnapshot(sceneTime: number): CharacterSnapshot {
    const dataLoader = DataLoader.getInstance();
    const autocastObj: Record<string, boolean> = {};
    for (const [k, v] of this.autocastMap.entries()) {
      autocastObj[k] = v;
    }

    const remainingCooldowns: Record<string, number> = {};
    for (const skillId of this.equippedSkillIds) {
      const skillDef = dataLoader.getSkill(skillId);
      if (skillDef) {
        const lastUsed = this.lastSkillUseTimes.get(skillId) || 0;
        if (lastUsed > 0) {
          const elapsed = sceneTime - lastUsed;
          const remaining = Math.max(0, skillDef.cooldownMs - elapsed);
          if (remaining > 0) {
            remainingCooldowns[skillId] = remaining;
          }
        }
      }
    }

    const progData = this.progression.getSnapshotData();

    // Two-bar system: Downed only occurs when BOTH Main HP and Critical HP reach zero.
    // When Main HP <= 0 but Critical HP > 0, the character is in Critical state (conscious, warning-only), NOT downed.
    const isDowned = (this.state === 'downed' || (this.hp <= 0 && this.criticalHp <= 0)) && this.hp <= 0 && this.criticalHp <= 0;
    const currentState = isDowned ? 'downed' : (this.state === 'downed' ? 'idle' : this.state);

    return {
      id: this.id,
      name: this.entityName,
      avatarKey: this.avatarTextureKey,
      avatarTextureKey: this.avatarTextureKey,
      appearance: { ...this.appearance },
      x: this.gridPos.x,
      y: this.gridPos.y,
      hp: this.hp,
      criticalHp: this.criticalHp,
      energy: this.energy,
      equippedWeaponId: this.equippedWeapon.id,
      offhandWeaponId: this.offhandWeapon?.id ?? null,
      equippedHelmetId: this.equippedHelmet?.id ?? null,
      equippedBodyArmorId: this.equippedBodyArmor?.id ?? null,
      equippedNecklaceId: this.equippedNecklace?.id ?? null,
      equippedRingId: this.equippedRing?.id ?? null,
      equippedAccessoryId: this.equippedAccessory?.id ?? null,
      baseCarryCapacity: this.baseCarryCapacity,
      inventory: Object.fromEntries(this.inventory),
      foodItems: this.foodItems.map((f) => ({ ...f })),
      knownSkillIds: [...this.knownSkillIds],
      equippedSkillIds: [...this.equippedSkillIds],
      useCustomSkillOrder: this.useCustomSkillOrder ?? false,
      autocastMap: autocastObj,
      skillCooldownsRemainingMs: remainingCooldowns,
      activeClass: this.activeClass,
      proficiencies: progData.proficiencies,
      classLevels: progData.classLevels,
      classStats: progData.classStats,
      unlockedClasses: progData.unlockedClasses,
      activityCounts: progData.activityCounts,
      triggerCounts: (progData as any).triggerCounts,
      bookLearnedSkills: Array.from(this.bookLearnedSkills),
      hunger: (!dataLoader.isHungerEnabled() && this.savedHunger !== undefined) ? this.savedHunger : this.hunger,
      mood: (!dataLoader.isMoodEnabled() && this.savedMood !== undefined) ? this.savedMood : this.mood,
      state: currentState,
      coating: this.coating ? { ...this.coating } : null,
      companionUid: this.companionUid
    };
  }

  public restoreFromSnapshot(snapshot: CharacterSnapshot, sceneTime: number): void {
    const dataLoader = DataLoader.getInstance();
    if (snapshot.id) {
      this.id = snapshot.id;
    }
    const resolvedAppearance = resolveAppearance(snapshot.appearance, getAppearanceRoleForCharacterId(this.id));
    this.appearance = resolvedAppearance;
    if (!snapshot.appearance) {
      snapshot.appearance = { ...resolvedAppearance };
    }
    if (snapshot.name) {
      this.entityName = snapshot.name;
      if (this.progression) {
        this.progression.ownerName = snapshot.name;
      }
    }
    this.hp = snapshot.hp;
    this.criticalHp = snapshot.criticalHp;
    this.energy = snapshot.energy;

    let normalizedWeaponId = snapshot.equippedWeaponId;
    const rawWeapon = dataLoader.getWeapon(normalizedWeaponId);
    if (rawWeapon && (rawWeapon.category === 'magic' || rawWeapon.conduitWeaponId)) {
      normalizedWeaponId = dataLoader.getConduitForSpell(rawWeapon).id;
    }
    const mainWeapon = dataLoader.getWeapon(normalizedWeaponId);
    if (mainWeapon) {
      this.equippedWeapon = mainWeapon;
      this.attackRangeTiles = mainWeapon.attackRangeTiles ?? ((mainWeapon.category === 'magic' && mainWeapon.baseDamage > 0) || mainWeapon.category === 'ranged' ? 4 : 1);
    }

    if (snapshot.offhandWeaponId) {
      const offWeapon = dataLoader.getWeapon(snapshot.offhandWeaponId);
      this.offhandWeapon = offWeapon ?? null;
    } else {
      this.offhandWeapon = null;
    }

    if (snapshot.equippedHelmetId) {
      this.equippedHelmet = dataLoader.getArmor(snapshot.equippedHelmetId) ?? null;
    } else {
      this.equippedHelmet = null;
    }

    if (snapshot.equippedBodyArmorId) {
      this.equippedBodyArmor = dataLoader.getArmor(snapshot.equippedBodyArmorId) ?? null;
    } else {
      this.equippedBodyArmor = null;
    }

    if (snapshot.equippedNecklaceId) {
      this.equippedNecklace = dataLoader.getArmor(snapshot.equippedNecklaceId) ?? null;
    } else {
      this.equippedNecklace = null;
    }

    if (snapshot.equippedRingId) {
      this.equippedRing = dataLoader.getArmor(snapshot.equippedRingId) ?? null;
    } else {
      this.equippedRing = null;
    }

    if (snapshot.equippedAccessoryId) {
      this.equippedAccessory = dataLoader.getArmor(snapshot.equippedAccessoryId) ?? null;
    } else {
      this.equippedAccessory = null;
    }

    this.knownSkillIds = snapshot.knownSkillIds ? [...snapshot.knownSkillIds] : [];
    this.equippedSkillIds = snapshot.equippedSkillIds ? [...snapshot.equippedSkillIds] : [];
    this.useCustomSkillOrder = snapshot.useCustomSkillOrder ?? false;

    this.autocastMap.clear();
    if (snapshot.autocastMap) {
      for (const [k, v] of Object.entries(snapshot.autocastMap)) {
        this.autocastMap.set(k, v);
      }
    }

    if (snapshot.bookLearnedSkills) {
      this.bookLearnedSkills = new Set(snapshot.bookLearnedSkills);
    }
    if (snapshot.hunger !== undefined) {
      this.savedHunger = snapshot.hunger;
      this.hunger = dataLoader.isHungerEnabled() ? snapshot.hunger : 100;
    } else {
      this.hunger = 100;
    }
    if (snapshot.mood !== undefined) {
      this.savedMood = snapshot.mood;
      this.mood = dataLoader.isMoodEnabled() ? snapshot.mood : 50;
    } else {
      this.mood = dataLoader.isMoodEnabled() ? 80 : 50;
    }
    this.activeClass = snapshot.activeClass ?? null;
    if (snapshot.companionUid !== undefined) {
      this.companionUid = snapshot.companionUid ?? null;
    }
    if (this.activeClass && isCraftingClass(this.activeClass)) {
      console.warn(`[Player:${this.entityName}] Migrating activeClass from crafting class '${this.activeClass}' to null.`);
      this.activeClass = null;
    }

    this.progression.loadSnapshotData({
      proficiencies: snapshot.proficiencies,
      classLevels: snapshot.classLevels,
      classStats: snapshot.classStats,
      unlockedClasses: snapshot.unlockedClasses,
      activityCounts: snapshot.activityCounts,
        triggerCounts: (snapshot as any).triggerCounts
    });
    this.checkSkillUnlocks();

    this.recalculateDerivedStats(false);

    // Fix 1: Clamp only, no magic 25:
    this.hp = Math.min(this.maxHp, snapshot.hp);
    this.criticalHp = Math.min(this.maxCriticalHp, snapshot.criticalHp);
    this.energy = Math.min(this.maxEnergy, snapshot.energy);

    // Re-anchor cooldowns in current scene clock
    this.lastSkillUseTimes.clear();
    if (snapshot.skillCooldownsRemainingMs) {
      for (const [skillId, remainingMs] of Object.entries(snapshot.skillCooldownsRemainingMs)) {
        const ms = Number(remainingMs);
        const skillDef = dataLoader.getSkill(skillId);
        if (skillDef && ms > 0) {
          const reanchoredLastUsed = sceneTime - (skillDef.cooldownMs - ms);
          this.lastSkillUseTimes.set(skillId, reanchoredLastUsed);
        }
      }
    }

    // Downed state restoration
    // Two-bar system: Downed only occurs when BOTH Main HP and Critical HP reach zero.
    // When Main HP <= 0 but Critical HP > 0, the character is in Critical state (conscious, warning-only), NOT downed.
    const isDowned = (snapshot.state === 'downed' || (this.hp <= 0 && this.criticalHp <= 0)) && this.hp <= 0 && this.criticalHp <= 0;
    if (isDowned) {
      this.onDowned();
    } else {
      this.clearDownedState();
    }

    if (snapshot.baseCarryCapacity !== undefined) {
      this.baseCarryCapacity = snapshot.baseCarryCapacity;
    }
    this.inventory.clear();
    this.foodItems = [];
    if (snapshot.foodItems && snapshot.foodItems.length > 0) {
      this.foodItems = snapshot.foodItems.map((f) => ({ ...f }));
    }
    if (snapshot.inventory) {
      for (const [k, v] of Object.entries(snapshot.inventory)) {
        if (v > 0) this.inventory.set(k, v);
      }
    }

    if (snapshot.coating !== undefined) {
      this.coating = snapshot.coating ? { ...snapshot.coating } : null;
    }

    // Save migration: food in existing saves stored as plain bag counts becomes instances
    const currentDay = GameState.getInstance().getCurrentGameDay();
    for (const food of dataLoader.getFoods()) {
      const invCount = this.inventory.get(food.id) || 0;
      const instCount = this.foodItems.filter((f) => f.id === food.id).length;
      if (invCount > instCount) {
        const missing = invCount - instCount;
        for (let i = 0; i < missing; i++) {
          this.foodItems.push({
            id: food.id,
            acquiredDay: currentDay,
            instanceId: `${food.id}_migrated_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
            quality: 'common'
          });
        }
        console.log(
          `[Save Migration] Migrated ${missing}x '${food.id}' in ${this.entityName}'s bag to FoodItemInstances (Day ${currentDay}, quality: common)`
        );
      }
    }
    this.syncFoodInventory();
    this.updateEncumbrance();

    this.drawHpBar();
  }

  public applyDishBuff(dishName: string, buffs: {
    durationMs: number;
    hpRegenPerSec?: number;
    energyRegenPerSec?: number;
    bonusDamagePercent?: number;
    damageTakenMultiplier?: number;
    evasionBonus?: number;
  }): void {
    this.wellFedHpPerSec = buffs.hpRegenPerSec || 0;
    this.wellFedEnergyPerSec = buffs.energyRegenPerSec || 0;
    this.wellFedRemainingMs = buffs.durationMs;
    this.wellFedNextTickMs = 1000;

    const dishBuffDef: any = {
      id: 'dish_buff',
      name: dishName,
      durationMs: buffs.durationMs,
      bonusDamagePercent: buffs.bonusDamagePercent,
      damageTakenMultiplier: buffs.damageTakenMultiplier,
      evasionBonus: buffs.evasionBonus,
      icon: '🍲',
      description: `Combat buffs from ${dishName}`
    };
    this.applyStatusEffect(dishBuffDef);
  }

  public eatFood(foodId?: string): boolean {
    const dataLoader = DataLoader.getInstance();
    const gameState = GameState.getInstance();
    const atOutpost = this.isAtOutpost();

    let consumedInstance: FoodItemInstance | null = null;

    if (foodId) {
      // 1. Check acting character's own bag
      consumedInstance = this.consumeOldestFood(foodId);
      // 2. Check other party members' bags in order
      if (!consumedInstance) {
        const members = this.getPartyMembers();
        for (const m of members) {
          if (m !== this) {
            consumedInstance = m.consumeOldestFood(foodId);
            if (consumedInstance) break;
          }
        }
      }
      // 3. Check stockpile (Outpost only)
      if (!consumedInstance && atOutpost) {
        consumedInstance = gameState.consumeOldestFood(foodId);
      }
    } else {
      // Auto-eat: oldest instance in actor's bag -> party bags -> stockpile (Outpost only)
      consumedInstance = this.consumeOldestFood();
      if (!consumedInstance) {
        const members = this.getPartyMembers();
        for (const m of members) {
          if (m !== this) {
            consumedInstance = m.consumeOldestFood();
            if (consumedInstance) break;
          }
        }
      }
      if (!consumedInstance && atOutpost) {
        const foodItems = gameState.getFoodItems();
        if (foodItems.length > 0) {
          consumedInstance = gameState.consumeOldestFood(foodItems[0].id);
        }
      }
    }

    if (!consumedInstance) return false;

    const targetFoodId = consumedInstance.id;
    const consumedQuality: FoodQuality = consumedInstance.quality || 'common';
    const consumedTier: number = consumedInstance.tier || 1;

    if (!targetFoodId) return false;
    const foodDef = dataLoader.getFood(targetFoodId);
    if (!foodDef) {
      console.warn(`[Player] Unknown food item: ${targetFoodId}`);
      return false;
    }

    const qualityDef = foodDef.qualities?.[consumedQuality];
    const baseHunger = foodDef.hungerRestored;
    const hungerRestored = qualityDef ? Math.round(baseHunger * qualityDef.hungerMultiplier) : baseHunger;

    const oldHunger = this.hunger;
    this.hunger = Math.min(this.maxHunger, this.hunger + hungerRestored);
    const restored = this.hunger - oldHunger;

    // Apply dish buff and refresh Well Fed (Change 1)
    const recipe = dataLoader.getCookingRecipe(foodDef.recipeId || targetFoodId);
    if (recipe) {
      const computedDish = CookingSystem.computeDish(recipe, consumedQuality, consumedTier);
      if (computedDish) {
        this.applyDishBuff(computedDish.name, {
          durationMs: computedDish.buffs.durationMs,
          hpRegenPerSec: computedDish.buffs.hpRegenPerSec,
          energyRegenPerSec: computedDish.buffs.energyRegenPerSec,
          bonusDamagePercent: computedDish.buffs.bonusDamagePercent,
          damageTakenMultiplier: computedDish.buffs.damageTakenMultiplier,
          evasionBonus: computedDish.buffs.evasionBonus
        });
      } else {
        const buffDuration = qualityDef ? qualityDef.buffDurationMs : (foodDef.buff?.durationMs || 120000);
        const buffRegen = qualityDef ? qualityDef.hpRegenPerSec : (foodDef.buff?.hpRegenPerSec || 2);
        this.applyDishBuff(foodDef.name, {
          durationMs: buffDuration,
          hpRegenPerSec: buffRegen
        });
      }
    } else {
      const buffDuration = qualityDef ? qualityDef.buffDurationMs : (foodDef.buff?.durationMs || 120000);
      const buffRegen = qualityDef ? qualityDef.hpRegenPerSec : (foodDef.buff?.hpRegenPerSec || 2);
      this.applyDishBuff(foodDef.name, {
        durationMs: buffDuration,
        hpRegenPerSec: buffRegen
      });
    }

    const qualityLabel = consumedQuality !== 'common' ? ` [${consumedQuality.charAt(0).toUpperCase() + consumedQuality.slice(1)}]` : '';
    console.log(
      `%c[Player] 🍖 Ate ${foodDef.name}${qualityLabel}! Restored +${restored.toFixed(1)} Hunger (Now: ${this.hunger.toFixed(1)}/100). Well Fed buff refreshed (${((this.wellFedRemainingMs || 0) / 1000).toFixed(0)}s @ +${this.wellFedHpPerSec} HP/s).`,
      'color: #10b981; font-weight: bold;'
    );
    this.createFloatingText(`+${restored.toFixed(0)} Hunger${qualityLabel} (Well Fed)`, '#10b981');
    return true;
  }

  public setHunger(amount: number): void {
    this.hunger = Math.max(0, Math.min(this.maxHunger, amount));
    console.log(`[Player] Hunger set to: ${this.hunger.toFixed(1)} / ${this.maxHunger}`);
  }

  public setMood(amount: number): void {
    this.mood = Math.max(0, Math.min(this.maxMood, amount));
    console.log(`[Player] Mood set to: ${this.mood.toFixed(1)} / ${this.maxMood}`);
  }

  public createFloatingText(textString: string, colorHex: string): void {
    const text = this.scene.add.text(this.x, this.y - 20, textString, {
      fontSize: '11px',
      color: colorHex,
      fontStyle: 'bold',
      backgroundColor: 'rgba(0,0,0,0.6)',
      padding: { x: 4, y: 2 }
    });
    text.setOrigin(0.5);
    text.setDepth(this.y + 1000);

    this.scene.tweens.add({
      targets: text,
      y: text.y - 20,
      alpha: 0,
      duration: 1000,
      onComplete: () => text.destroy()
    });
  }

  public override update(time: number, delta: number): void {
    super.update(time, delta);

    if (this.healthPotionCooldownRemainingMs > 0) {
      this.healthPotionCooldownRemainingMs = Math.max(0, this.healthPotionCooldownRemainingMs - delta);
    }

    // Invariant: Living/conscious characters must never have a lingering revive icon
    if (this.state !== 'downed' && this.reviveIconSprite) {
      this.hideReviveIcon();
    }

    if ((this.state as string) !== 'downed' && (this.state as string) !== 'dead') {
      const dataLoader = DataLoader.getInstance();
      const oocMultiplier = dataLoader.getOutOfCombatRegenMultiplier();
      const scene = this.scene as any;
      const inCamp = !this.inCombat && scene && typeof scene.isInCampRadius === 'function' && scene.isInCampRadius(this);
      const campRegenMultiplier = inCamp ? (dataLoader.getCampConfig()?.campRegenMultiplier ?? 2.0) : 1.0;
      const currentRegenMultiplier = (this.inCombat ? 1.0 : oocMultiplier) * campRegenMultiplier;

      // 1a. Base Passive Energy regeneration over time (in-combat = 1.0x, out-of-combat = 2.0x)
      if (this.energy < this.maxEnergy) {
        const preEnergy = this.energy;
        const effectiveEnergyRate = this.energyRegenPerSecond * currentRegenMultiplier;
        this.energy = Math.min(this.maxEnergy, this.energy + (effectiveEnergyRate * delta) / 1000);
        if (!this.lastDiagRegenLog || time - this.lastDiagRegenLog >= 2000) {
          this.lastDiagRegenLog = time;
          console.log(
            `[DIAG:Regen] ${this.entityName} | inCombat: ${this.inCombat} | Rate: ${effectiveEnergyRate.toFixed(2)} EN/s | Energy: ${preEnergy.toFixed(1)} -> ${this.energy.toFixed(1)} (+${(this.energy - preEnergy).toFixed(2)})`
          );
        }
      }

      // 1b. Base Passive HP regeneration over time (in-combat = 1.0x, out-of-combat = 2.0x, fills Critical HP first via this.heal())
      if (this.hp < this.maxHp || this.criticalHp < this.maxCriticalHp) {
        const effectiveHpRate = this.hpRegenPerSecond * currentRegenMultiplier;
        this.hpFractionalAccumulator += (effectiveHpRate * delta) / 1000;
        if (this.hpFractionalAccumulator >= 1.0) {
          const wholeHp = Math.floor(this.hpFractionalAccumulator);
          this.hpFractionalAccumulator -= wholeHp;
          this.heal(wholeHp);
        }
      } else {
        this.hpFractionalAccumulator = 0;
      }

      // 2. Hunger Drain over time
      if (dataLoader.isHungerEnabled()) {
        if (this.hunger > 0) {
          this.hunger = Math.max(0, this.hunger - (this.hungerDrainPerSecond * delta) / 1000);
        }

        // 3. Auto-Eat when crossing low threshold
        if (this.hunger <= this.autoEatThreshold) {
          this.eatFood();
        }
      } else {
        this.hunger = 100;
      }

      // 4. Well Fed HP Regen Buff Ticking (in-combat = 1.0x, out-of-combat = 2.0x)
      if (this.wellFedRemainingMs > 0) {
        this.wellFedRemainingMs -= delta;
        this.wellFedNextTickMs -= delta;
        if (this.wellFedNextTickMs <= 0) {
          this.wellFedNextTickMs += 1000;
          if (this.state !== 'downed' && this.state !== 'dead') {
            if (this.hp < this.maxHp || this.criticalHp < this.maxCriticalHp) {
              const foodMultiplier = (this.inCombat ? 1.0 : oocMultiplier) * campRegenMultiplier;
              const effectiveHeal = this.wellFedHpPerSec * foodMultiplier;
              const healed = this.heal(effectiveHeal);
              if (healed > 0) {
                console.log(`[Well Fed] Regenerated +${healed} HP from food buff!`);
                this.createFloatingText(`+${healed} HP`, '#22c55e');
              }
            }
            if (this.wellFedEnergyPerSec > 0 && this.energy < this.maxEnergy) {
              const prevEnergy = this.energy;
              this.energy = Math.min(this.maxEnergy, this.energy + this.wellFedEnergyPerSec);
              const enGained = this.energy - prevEnergy;
              if (enGained > 0) {
                this.createFloatingText(`+${enGained} EN`, '#38bdf8');
              }
            }
          }
        }
      }

      // 4b. Energy & Mana Potion Buff Ticking
      if (this.energyPotionRemainingMs > 0) {
        this.energyPotionRemainingMs -= delta;
        if (this.energy < this.maxEnergy) {
          this.energy = Math.min(this.maxEnergy, this.energy + (this.energyPotionRegenPerSec * delta) / 1000);
        }
      }
      if (this.manaPotionRemainingMs > 0) {
        this.manaPotionRemainingMs -= delta;
        if (this.energy < this.maxEnergy) {
          this.energy = Math.min(this.maxEnergy, this.energy + (this.manaPotionRegenPerSec * delta) / 1000);
        }
      }

      // 5. Dynamic Mood System (Asymmetric Rest vs Dungeon Crawl & Hunger Inputs)
      if (dataLoader.isMoodEnabled()) {
        const isSafeZone = GameState.getInstance().getIsSafeZone();
        let moodDeltaPerSec = 0;

        // Rest Input: Safe Outpost vs Dungeon Crawl Fatigue
        if (isSafeZone) {
          moodDeltaPerSec += 0.35; // Outpost recovery (+21/min)
          const rqCfg = dataLoader.getMoodEffectsData()?.roomQuality;
          if (rqCfg) {
            const bestBedroom = GameState.getInstance().getBestRoomQuality('bedroom');
            const bestDining = GameState.getInstance().getBestRoomQuality('cooking_dining');
            const bedroomBonus = Math.min(rqCfg.bedroomMoodCapPerSec, bestBedroom * rqCfg.bedroomMoodPerSecPerPoint);
            const diningBonus = Math.min(rqCfg.diningMoodCapPerSec, bestDining * rqCfg.diningMoodPerSecPerPoint);
            moodDeltaPerSec += bedroomBonus + diningBonus;
          }
        } else {
          moodDeltaPerSec -= 0.50; // Dungeon crawling stress (-30/min)
        }

        // Hunger Input: Pure Mood drain when hungry
        if (dataLoader.isHungerEnabled()) {
          if (this.hunger < 20) {
            moodDeltaPerSec -= 0.80; // Starvation severe drain
          } else if (this.hunger < 50) {
            moodDeltaPerSec -= 0.30; // Mild hunger drain
          }
        }

        this.mood = Math.max(0, Math.min(this.maxMood, this.mood + (moodDeltaPerSec * delta) / 1000));
      } else {
        this.mood = 50;
      }

      // 6. Milestone 51: Iron Back Hidden Skill proc check during encumbered movement
      if (this.isMoving() && this.isEncumbered) {
        this.encumberedMoveTimeMs += delta;
        if (this.encumberedMoveTimeMs >= 1000) {
          this.encumberedMoveTimeMs = 0;
          const ironBackDef = DataLoader.getInstance().getHiddenSkill('iron_back');
          if (ironBackDef && this.progression) {
            const currentLevel = this.progression.getProficiencyLevel('iron_back');
            const procChance = ironBackDef.baseProcChance + (ironBackDef.procChancePerLevel ?? 0) * currentLevel;
            if (Math.random() < procChance) {
              this.progression.addProficiencyExp('iron_back', ironBackDef.expPerProc);
              GameState.getInstance().discoverProficiency('iron_back');
              this.updateEncumbrance();
            }
          }
        }
      }
    }
  }

  public override applyStatusEffect(effectDef: StatusEffectDef): void {
    if (this.state === 'downed' || this.state === 'dead') return;

    if (effectDef.id === 'poison' && this.progression) {
      const poisonResLevel = this.progression.getProficiencyLevel('poison_resistance');
      const hiddenSkillDef = DataLoader.getInstance().getHiddenSkill('poison_resistance');
      const tierEffects = hiddenSkillDef?.tierEffects;

      let immune = false;
      let resistChance = 0;

      const t100 = tierEffects?.find(t => t.level === 100);
      const t50 = tierEffects?.find(t => t.level === 50);
      const t25 = tierEffects?.find(t => t.level === 25);

      if (poisonResLevel >= 100 && t100?.poisonImmune) {
        immune = true;
      } else if (poisonResLevel >= 50 && t50?.resistApplicationChance !== undefined) {
        resistChance = t50.resistApplicationChance;
      } else if (poisonResLevel >= 25 && t25?.resistApplicationChance !== undefined) {
        resistChance = t25.resistApplicationChance;
      }

      if (immune || (resistChance > 0 && Math.random() < resistChance)) {
        console.log(`[Combat] ${this.entityName} resisted poison! (Poison Resistance Lv ${poisonResLevel})`);
        this.createFloatingText('RESISTED', '#16a34a');
        return;
      }
    }

    super.applyStatusEffect(effectDef);
  }

  protected override updateStatusEffects(deltaMs: number): void {
    if (this.state === 'dead') return;

    // Check if poison tick will occur this frame to grant Poison Resistance EXP & roll cure chance
    const poisonEffect = this.activeStatusEffects.get('poison');
    if (poisonEffect && this.progression) {
      const isPersistent = poisonEffect.def?.persistent === true;
      const willTick = (poisonEffect.nextTickMs - deltaMs <= 0) && (isPersistent || (poisonEffect.remainingMs - deltaMs >= 0));

      if (willTick) {
        const poisonResDef = DataLoader.getInstance().getHiddenSkill('poison_resistance');
        const expPerProc = poisonResDef?.expPerProc ?? 5;
        this.progression.addProficiencyExp('poison_resistance', expPerProc);
        GameState.getInstance().discoverProficiency('poison_resistance');

        const poisonResLevel = this.progression.getProficiencyLevel('poison_resistance');
        const tierEffects = poisonResDef?.tierEffects;
        let cureChance = 0;

        const t50 = tierEffects?.find(t => t.level === 50);
        const t1 = tierEffects?.find(t => t.level === 1);

        if (poisonResLevel >= 50 && t50?.cureOnTickChance !== undefined) {
          cureChance = t50.cureOnTickChance;
        } else if (poisonResLevel >= 1 && t1?.cureOnTickChance !== undefined) {
          cureChance = t1.cureOnTickChance;
        }

        if (cureChance > 0 && Math.random() < cureChance) {
          console.log(`[Combat] ${this.entityName} cured poison on damage tick! (Poison Resistance Lv ${poisonResLevel})`);
          this.createFloatingText('CURED', '#16a34a');
          this.removeStatusEffect('poison');
        }
      }
    }

    super.updateStatusEffects(deltaMs);
  }

  public override destroy(fromScene?: boolean): void {
    this.hideReviveIcon();
    super.destroy(fromScene);
  }
}

