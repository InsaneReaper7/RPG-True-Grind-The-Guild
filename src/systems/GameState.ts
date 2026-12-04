import type { Player } from '../entities/Player.ts';
import { ProgressionSystem } from './ProgressionSystem.ts';
import type {
  PlayerData,
  PlayerSnapshot,
  CharacterSnapshot,
  PlacedBuildable,
  TrainableStat,
  FoodItemInstance,
  FoodQuality,
  LockpickAttemptResult,
  PlantingPlotData,
  SeedMakerData,
  TamedAnimal,
  SaveMetadata,
  GameSaveFile,
  GearItemInstance,
  RecruitDef,
  MerchantVisitState,
  CharacterAppearance
} from '../types/game.ts';
import { getAppearanceRoleForCharacterId, getAppearanceTextureKey, resolveAppearance } from '../utils/appearance.ts';
import { DataLoader } from '../utils/DataLoader.ts';
import { LockpickingSystem } from './LockpickingSystem.ts';
import { EventLog } from './EventLog.ts';
import { isCraftingClass, getBaseItemId } from '../utils/gearResolver.ts';
import { createPassiveRng } from '../utils/rng.ts';
import { MerchantSystem } from './MerchantSystem.ts';

export function validateCharacterName(name: string | null | undefined, defaultName: string): string {
  if (typeof name !== 'string') return defaultName;
  const trimmed = name.trim();
  if (!trimmed) return defaultName;
  return trimmed.slice(0, 16);
}

export class GameState {
  public static readonly SAVE_STORAGE_KEY = 'RPG_TRUE_GRIND_SAVE_V1';
  public static readonly SAVE_VERSION = 1;

  private static instance: GameState;
  private snapshot: PlayerSnapshot | null = null;
  private partySnapshots: CharacterSnapshot[] = [];
  private isInitialized: boolean = false;
  private resources: { wood: number; ore: number; [key: string]: number } = { wood: 100, ore: 0 };
  private placedBuildables: PlacedBuildable[] = [];
  private researchPoints: number = 0;
  private unlockedBuildables: Set<string> = new Set(['floor', 'wall', 'door', 'bed', 'research_station']);
  private completedResearchIds: Set<string> = new Set();
  private inventory: Map<string, number> = new Map();
  private bookLearnedSkills: Set<string> = new Set();
  private discoveredCookingRecipes: Set<string> = new Set();
  private triedCookingSignatures: Set<string> = new Set();
  private discoveredAlchemyRecipes: Set<string> = new Set(['bandage', 'antidote', 'energy_potion', 'escape_stone']);
  private knownGearRecipes: Set<string> = new Set();
  private encounteredEnemies: Set<string> = new Set();
  private discoveredProficiencies: Set<string> = new Set();
  private discoveredStatusEffects: Set<string> = new Set();
  private discoveredGatheringNodes: Set<string> = new Set();

  // Milestone 7: Day/Clock, Food & Mood Systems
  private currentGameDay: number = 1;
  private dayProgressMs: number = 0;
  /** Debug-only runtime override of the day length (not saved); null = use data/clockConfig.json. */
  private dayDurationOverrideMs: number | null = null;
  private foodItems: FoodItemInstance[] = [];
  private isSafeZone: boolean = false;
  public static readonly DISCOVERY_RP_BONUS: number = 1;
  public onSpoilageCallback?: (spoiledCount: number) => void;
  public onResearchPointsChanged?: (newPoints: number, delta: number) => void;
  public onSaveFailedCallback?: (errorMessage: string) => void;
  private lastSaveError: string | null = null;
  private dungeonFloorCount: number = 0;
  private lifetimeDungeonFloorCount: number = 0;
  private lastDungeonFloorVisited: number = 0;

  // Milestone 8 Part A: Taming & Husbandry
  public tamedAnimals: TamedAnimal[] = [];
  private beastHpState: Map<string, { currentHp: number; isDowned: boolean }> = new Map();

  public getBeastHpState(uid: string): { currentHp: number; isDowned: boolean } | undefined {
    return this.beastHpState.get(uid);
  }

  public setBeastHpState(uid: string, state: { currentHp: number; isDowned: boolean }): void {
    this.beastHpState.set(uid, state);
  }

  public clearBeastHpState(): void {
    this.beastHpState.clear();
  }
  private tamingRng: () => number = createPassiveRng(0x2a91b4c3);
  private husbandryRng: () => number = createPassiveRng(0x4b7291a5);
  private appearancePickerOpenCount: number = 0;

  public nextAppearancePickerSeed(): number {
    this.appearancePickerOpenCount += 1;
    return (0x5a17c3d1 + this.appearancePickerOpenCount * 7919) >>> 0;
  }

  // Milestone: Tutorial & Onboarding
  private tutorialStep: number = 0;
  private tutorialStepId?: string;
  private tutorialCompleted: boolean = false;
  private tutorialDismissed: boolean = false;
  private hasReceivedTutorialSupplyCrate: boolean = false;

  // Milestone: Environments Every 5 Floors & Area Boss Gates
  private defeatedAreaBosses: Set<string> = new Set();

  // Milestone: Crafting Mastery, Apprentice Rank — Gear Instance Registry
  private gearInstances: Map<string, GearItemInstance> = new Map();

  // Milestone: Use Buttons + 4-Slot Consumable Quick Bar
  private quickSlots: (string | null)[] = ['revive_potion', 'bandage', 'energy_potion', 'antidote'];

  // Milestone: Druid Staff & Overgrown Grove Event
  private worldFlags: Record<string, boolean> = {};
  private grovePityCounter: number = 0;

  public getWorldFlag(flag: string): boolean {
    return Boolean(this.worldFlags[flag]);
  }

  public setWorldFlag(flag: string, value: boolean = true): void {
    this.worldFlags[flag] = value;
    if (this.snapshot) {
      this.snapshot.worldFlags = { ...this.worldFlags };
    }
  }

  public hasObtainedDruidStaff(): boolean {
    return this.getWorldFlag('druidStaffObtained');
  }

  public setDruidStaffObtained(value: boolean = true): void {
    this.setWorldFlag('druidStaffObtained', value);
  }

  public getGrovePityCounter(): number {
    return this.grovePityCounter;
  }

  public setGrovePityCounter(count: number): void {
    this.grovePityCounter = Math.max(0, Math.floor(count));
    if (this.snapshot) {
      this.snapshot.grovePityCounter = this.grovePityCounter;
    }
  }

  // Milestone 9: The Merchant, Gold and Haggling
  private gold: number = 0;
  private merchantVisitState: MerchantVisitState = {
    placed: false,
    present: false,
    nextArrivalDay: 1,
    visitNumber: 0,
    stock: []
  };

  public getGold(): number {
    return this.gold;
  }

  public addGold(amount: number): void {
    if (amount <= 0) return;
    this.gold = Math.floor(this.gold + amount);
    if (this.snapshot) {
      this.snapshot.gold = this.gold;
    }
  }

  public consumeGold(amount: number): boolean {
    if (amount <= 0) return true;
    if (this.gold >= amount) {
      this.gold = Math.floor(this.gold - amount);
      if (this.snapshot) {
        this.snapshot.gold = this.gold;
      }
      return true;
    }
    return false;
  }

  public setGold(amount: number): void {
    this.gold = Math.max(0, Math.floor(amount));
    if (this.snapshot) {
      this.snapshot.gold = this.gold;
    }
  }

  public getMerchantState(): MerchantVisitState {
    return this.merchantVisitState;
  }

  public getMerchantVisitState(): MerchantVisitState {
    return this.merchantVisitState;
  }

  public setMerchantState(state: MerchantVisitState): void {
    this.merchantVisitState = state;
    if (this.snapshot) {
      this.snapshot.merchantVisit = {
        ...this.merchantVisitState,
        stock: [...this.merchantVisitState.stock]
      };
    }
  }

  public setMerchantVisitState(state: MerchantVisitState): void {
    this.setMerchantState(state);
  }

  public applyGroveGenerationResult(dungeon: { overgrownGrove?: unknown | null; groveEligible?: boolean }): void {
    if (dungeon.overgrownGrove) {
      this.setGrovePityCounter(0);
    } else if (dungeon.groveEligible) {
      this.setGrovePityCounter(this.grovePityCounter + 1);
    }
  }

  public getQuickSlots(): (string | null)[] {
    return [...this.quickSlots];
  }

  public setQuickSlot(index: number, itemId: string | null): void {
    if (index >= 0 && index < 4) {
      this.quickSlots[index] = itemId;
      if (this.snapshot) {
        this.snapshot.quickSlots = [...this.quickSlots];
      }
    }
  }

  public initializeNewGameSlots(): void {
    this.quickSlots = ['revive_potion', 'bandage', 'energy_potion', 'antidote'];
    if (this.snapshot) {
      this.snapshot.quickSlots = [...this.quickSlots];
    }
  }

  public registerGearInstance(instance: GearItemInstance): void {
    this.gearInstances.set(instance.instanceId, { ...instance });
    if (this.snapshot) {
      this.snapshot.gearInstances = Object.fromEntries(this.gearInstances);
    }
  }

  public getGearInstance(instanceId: string): GearItemInstance | undefined {
    return this.gearInstances.get(instanceId);
  }

  public unregisterGearInstance(instanceId: string): boolean {
    const existed = this.gearInstances.delete(instanceId);
    if (this.snapshot && this.snapshot.gearInstances) {
      delete this.snapshot.gearInstances[instanceId];
    }
    return existed;
  }

  public getAllGearInstances(): Map<string, GearItemInstance> {
    return new Map(this.gearInstances);
  }

  public getBaseItemId(idOrInstanceId: string): string {
    const inst = this.gearInstances.get(idOrInstanceId);
    return inst ? inst.baseItemId : idOrInstanceId;
  }

  private constructor() {}

  public static getInstance(): GameState {
    if (!GameState.instance) {
      GameState.instance = new GameState();
      if (typeof window !== 'undefined') {
        (window as any).GameState = GameState;
      }
    }
    return GameState.instance;
  }

  public static validateCharacterName(name: string | null | undefined, defaultName: string = 'Guild Hero'): string {
    return validateCharacterName(name, defaultName);
  }

  public resolveStartingKit(
    kitId: string,
    rng: () => number = Math.random
  ): { mainWeaponId: string; offhandWeaponId: string | null } {
    if (kitId === 'random_magic_staff') {
      const dataLoader = DataLoader.getInstance();
      const pool = dataLoader.getOffensiveMagicSchools();
      if (pool.length === 0) {
        throw new Error('Cannot resolve Random Magic Staff: No offensive magic schools available.');
      }
      const selected = pool[Math.floor(rng() * pool.length)];
      const conduit = dataLoader.getConduitForSpell(selected);
      return {
        mainWeaponId: conduit.id,
        offhandWeaponId: null
      };
    } else if (kitId === 'sword_and_shield') {
      return { mainWeaponId: 'short_swords', offhandWeaponId: 'shields' };
    } else if (kitId === '2h_longsword') {
      return { mainWeaponId: 'longsword_2h', offhandWeaponId: null };
    } else if (kitId === 'bow_and_dagger') {
      return { mainWeaponId: 'bows', offhandWeaponId: 'daggers' };
    } else if (kitId === 'unarmed' || kitId === 'bare_hands' || kitId === 'fist') {
      return { mainWeaponId: 'fist', offhandWeaponId: null };
    }
    return { mainWeaponId: kitId, offhandWeaponId: null };
  }

  /**
   * One-time boot initialization from player.json data.
   * Never called again after initial game start.
   */
  public initFromPlayerData(playerData: PlayerData, startingKitId?: string, heroName?: string, heroAppearance?: Partial<CharacterAppearance>): void {
    if (this.isInitialized) return;

    const resolvedKit = startingKitId ? this.resolveStartingKit(startingKitId) : null;
    const initialMainWeapon = resolvedKit ? resolvedKit.mainWeaponId : playerData.startingWeaponId;
    const initialOffhandWeapon = resolvedKit ? resolvedKit.offhandWeaponId : null;
    const finalHeroName = validateCharacterName(heroName, playerData.name || 'Guild Hero');

    const known = playerData.knownSkillIds ? [...playerData.knownSkillIds] : [];
    const equipped = playerData.equippedSkillIds ? [...playerData.equippedSkillIds] : [];
    const autocastObj: Record<string, boolean> = {};
    for (const s of equipped) {
      autocastObj[s] = true;
    }

    this.resources = {
      wood: playerData.resources?.wood ?? 0,
      ore: (playerData.resources as any)?.ore ?? 0,
      ...(playerData.resources ?? {})
    };
    if (this.resources.wood > 0) {
      this.inventory.set('wood', this.resources.wood);
    }
    if (this.resources.ore > 0) {
      this.inventory.set('ore', this.resources.ore);
    }

    const seedProficiencies: Record<string, TrainableStat> = {
      [initialMainWeapon]: { level: 0, currentExp: 0 },
      construction: { level: 0, currentExp: 0 },
      fist: { level: 0, currentExp: 0 }
    };
    if (initialOffhandWeapon) {
      seedProficiencies[initialOffhandWeapon] = { level: 0, currentExp: 0 };
    }

    if (playerData.proficiencies) {
      for (const [k, v] of Object.entries(playerData.proficiencies)) {
        if (typeof v === 'number') {
          seedProficiencies[k] = { level: v, currentExp: 0 };
        } else if (v && typeof v === 'object') {
          seedProficiencies[k] = { level: v.level ?? 0, currentExp: v.currentExp ?? 0 };
        }
      }
    }

    if (initialMainWeapon) {
      this.discoveredProficiencies.add(initialMainWeapon);
    }
    if (initialOffhandWeapon) {
      this.discoveredProficiencies.add(initialOffhandWeapon);
    }

    this.snapshot = {
      hp: playerData.maxHp,
      criticalHp: playerData.criticalHpMax,
      energy: playerData.maxEnergy,
      knownSkillIds: known,
      equippedSkillIds: equipped,
      autocastMap: autocastObj,
      skillCooldownsRemainingMs: {},
      proficiencies: seedProficiencies,
      classLevels: {},
      unlockedClasses: [],
      resources: { ...this.resources },
      placedBuildables: [],
      hunger: 100,
      mood: DataLoader.getInstance().isMoodEnabled() ? 80 : 50,
      currentGameDay: 1,
      foodItems: [],
      equippedWeaponId: initialMainWeapon,
      offhandWeaponId: initialOffhandWeapon,
      dungeonFloorCount: 0,
      encounteredEnemies: Array.from(this.encounteredEnemies),
      discoveredProficiencies: Array.from(this.discoveredProficiencies),
      discoveredStatusEffects: Array.from(this.discoveredStatusEffects),
      discoveredGatheringNodes: Array.from(this.discoveredGatheringNodes),
      defeatedAreaBosses: Array.from(this.defeatedAreaBosses),
      quickSlots: ['revive_potion', 'bandage', 'energy_potion', 'antidote'],
      worldFlags: { ...this.worldFlags },
      grovePityCounter: this.grovePityCounter,
      gold: 0,
      merchantVisit: {
        placed: false,
        present: false,
        nextArrivalDay: 1,
        visitNumber: 0,
        stock: []
      }
    };

    const startingConsumableKit: Record<string, number> = {
      revive_potion: 5,
      bandage: 5,
      antidote: 5,
      energy_potion: 5
    };

    const resolvedHeroAppearance = resolveAppearance(heroAppearance, 'hero');
    const heroTextureKey = getAppearanceTextureKey(resolvedHeroAppearance);

    const heroSnapshot: CharacterSnapshot = {
      id: playerData.id || 'hero',
      name: finalHeroName,
      avatarKey: heroTextureKey,
      avatarTextureKey: heroTextureKey,
      appearance: resolvedHeroAppearance,
      hp: playerData.maxHp,
      criticalHp: playerData.criticalHpMax,
      energy: playerData.maxEnergy,
      equippedWeaponId: initialMainWeapon,
      offhandWeaponId: initialOffhandWeapon,
      inventory: { ...startingConsumableKit },
      knownSkillIds: known,
      equippedSkillIds: equipped,
      autocastMap: autocastObj,
      skillCooldownsRemainingMs: {},
      proficiencies: seedProficiencies,
      classLevels: {},
      classStats: {},
      unlockedClasses: [],
      activeClass: null,
      bookLearnedSkills: [],
      hunger: 100,
      mood: DataLoader.getInstance().isMoodEnabled() ? 80 : 50,
      state: 'idle'
    };

    const valerieProficiencies: Record<string, TrainableStat> = {
      daggers: { level: 10, currentExp: 0 },
      bows: { level: 15, currentExp: 0 },
      construction: { level: 0, currentExp: 0 },
      fist: { level: 0, currentExp: 0 }
    };
    this.discoveredProficiencies.add('daggers');
    this.discoveredProficiencies.add('bows');

    const resolvedValerieAppearance = resolveAppearance(undefined, 'valerie');
    const valerieTextureKey = getAppearanceTextureKey(resolvedValerieAppearance);

    const valerieSnapshot: CharacterSnapshot = {
      id: 'companion_1',
      name: 'Valerie',
      avatarKey: valerieTextureKey,
      avatarTextureKey: valerieTextureKey,
      appearance: resolvedValerieAppearance,
      hp: 50,
      criticalHp: 25,
      energy: 100,
      equippedWeaponId: 'bows',
      offhandWeaponId: 'daggers',
      inventory: { ...startingConsumableKit },
      knownSkillIds: ['quickshot', 'mark_target'],
      equippedSkillIds: ['quickshot', 'mark_target'],
      autocastMap: { quickshot: true, mark_target: true },
      skillCooldownsRemainingMs: {},
      proficiencies: valerieProficiencies,
      classLevels: { scout: 10 },
      classStats: { scout: { level: 10, currentExp: 0 } },
      unlockedClasses: ['scout'],
      activeClass: 'scout',
      bookLearnedSkills: [],
      hunger: 100,
      mood: DataLoader.getInstance().isMoodEnabled() ? 80 : 50,
      state: 'idle'
    };

    this.partySnapshots = [heroSnapshot, valerieSnapshot];
    this.snapshot.party = [heroSnapshot, valerieSnapshot];

    this.isInitialized = true;
    console.log('[GameState] Initialized from player.json boot seed with Hero & Valerie:', this.snapshot);
  }

  /**
   * Milestone: The Real Game Start
   * Creates a genuine blank-slate recruit (Level 0 in all proficiencies, unclassed, no skills)
   * with only a chosen starting weapon kit.
   */
  public createBlankRecruitSnapshot(
    name: string = 'Kaelen',
    id: string = 'companion_2',
    startingKitId: string = 'sword_and_shield',
    rng: () => number = Math.random,
    appearance?: Partial<CharacterAppearance>
  ): CharacterSnapshot {
    const validatedName = validateCharacterName(name, 'Kaelen');
    const resolvedKit = this.resolveStartingKit(startingKitId, rng);
    const seedProficiencies: Record<string, TrainableStat> = {
      [resolvedKit.mainWeaponId]: { level: 0, currentExp: 0 },
      construction: { level: 0, currentExp: 0 },
      fist: { level: 0, currentExp: 0 }
    };
    if (resolvedKit.offhandWeaponId) {
      seedProficiencies[resolvedKit.offhandWeaponId] = { level: 0, currentExp: 0 };
    }
    if (resolvedKit.mainWeaponId) {
      this.discoveredProficiencies.add(resolvedKit.mainWeaponId);
    }
    if (resolvedKit.offhandWeaponId) {
      this.discoveredProficiencies.add(resolvedKit.offhandWeaponId);
    }

    const resolvedRecruitAppearance = resolveAppearance(appearance, getAppearanceRoleForCharacterId(id));
    const recruitTextureKey = getAppearanceTextureKey(resolvedRecruitAppearance);

    const recruitSnapshot: CharacterSnapshot = {
      id,
      name: validatedName,
      avatarKey: recruitTextureKey,
      avatarTextureKey: recruitTextureKey,
      appearance: resolvedRecruitAppearance,
      hp: 50,
      criticalHp: 25,
      energy: 100,
      equippedWeaponId: resolvedKit.mainWeaponId,
      offhandWeaponId: resolvedKit.offhandWeaponId,
      knownSkillIds: [],
      equippedSkillIds: [],
      autocastMap: {},
      skillCooldownsRemainingMs: {},
      proficiencies: seedProficiencies,
      classLevels: {},
      classStats: {},
      unlockedClasses: [],
      activeClass: null,
      bookLearnedSkills: [],
      hunger: 100,
      mood: DataLoader.getInstance().isMoodEnabled() ? 80 : 50,
      state: 'idle'
    };
    return recruitSnapshot;
  }

  public getWood(): number {
    return Math.max(this.resources.wood ?? 0, this.inventory.get('wood') ?? 0);
  }

  public consumeWood(amount: number): boolean {
    const current = this.getWood();
    if (current >= amount) {
      this.resources.wood = current - amount;
      if (this.resources.wood <= 0) {
        this.inventory.delete('wood');
      } else {
        this.inventory.set('wood', this.resources.wood);
      }
      if (this.snapshot) {
        this.snapshot.resources.wood = this.resources.wood;
        this.snapshot.inventory = Object.fromEntries(this.inventory);
      }
      return true;
    }
    return false;
  }

  public addWood(amount: number): void {
    this.resources.wood = this.getWood() + amount;
    this.inventory.set('wood', this.resources.wood);
    if (this.snapshot) {
      this.snapshot.resources.wood = this.resources.wood;
      this.snapshot.inventory = Object.fromEntries(this.inventory);
    }
  }

  public setWood(amount: number): void {
    this.resources.wood = Math.max(0, amount);
    if (this.resources.wood <= 0) {
      this.inventory.delete('wood');
    } else {
      this.inventory.set('wood', this.resources.wood);
    }
    if (this.snapshot) {
      this.snapshot.resources.wood = this.resources.wood;
      this.snapshot.inventory = Object.fromEntries(this.inventory);
    }
  }

  public getOre(): number {
    return Math.max(this.resources.ore ?? 0, this.inventory.get('ore') ?? 0);
  }

  public consumeOre(amount: number): boolean {
    const current = this.getOre();
    if (current >= amount) {
      this.resources.ore = current - amount;
      if (this.resources.ore <= 0) {
        this.inventory.delete('ore');
      } else {
        this.inventory.set('ore', this.resources.ore);
      }
      if (this.snapshot) {
        this.snapshot.resources.ore = this.resources.ore;
        this.snapshot.inventory = Object.fromEntries(this.inventory);
      }
      return true;
    }
    return false;
  }

  public addOre(amount: number): void {
    this.resources.ore = this.getOre() + amount;
    this.inventory.set('ore', this.resources.ore);
    if (this.snapshot) {
      this.snapshot.resources.ore = this.resources.ore;
      this.snapshot.inventory = Object.fromEntries(this.inventory);
    }
  }

  public setOre(amount: number): void {
    this.resources.ore = Math.max(0, amount);
    if (this.resources.ore <= 0) {
      this.inventory.delete('ore');
    } else {
      this.inventory.set('ore', this.resources.ore);
    }
    if (this.snapshot) {
      this.snapshot.resources.ore = this.resources.ore;
      this.snapshot.inventory = Object.fromEntries(this.inventory);
    }
  }

  // --- Research Points & Tree Unlocks ---
  public getResearchPoints(): number {
    return this.researchPoints;
  }

  public addResearchPoints(amount: number): void {
    this.researchPoints += amount;
    if (this.snapshot) {
      this.snapshot.researchPoints = this.researchPoints;
    }
    this.onResearchPointsChanged?.(this.researchPoints, amount);
  }

  public consumeResearchPoints(amount: number): boolean {
    if (this.researchPoints >= amount) {
      this.researchPoints -= amount;
      if (this.snapshot) {
        this.snapshot.researchPoints = this.researchPoints;
      }
      this.onResearchPointsChanged?.(this.researchPoints, -amount);
      return true;
    }
    return false;
  }

  public isBuildableUnlocked(buildableId: string): boolean {
    return this.unlockedBuildables.has(buildableId);
  }

  public unlockBuildable(buildableId: string): void {
    this.unlockedBuildables.add(buildableId);
    if (this.snapshot) {
      this.snapshot.unlockedBuildables = Array.from(this.unlockedBuildables);
    }
    if (this.isSafeZone && this.snapshot) {
      this.saveToDisk();
    }
  }

  public getUnlockedBuildables(): string[] {
    return Array.from(this.unlockedBuildables);
  }

  public isResearchCompleted(researchId: string): boolean {
    return this.completedResearchIds.has(researchId);
  }

  public completeResearch(researchId: string): void {
    this.completedResearchIds.add(researchId);
    if (this.snapshot) {
      this.snapshot.completedResearchIds = Array.from(this.completedResearchIds);
    }
    if (this.isSafeZone && this.snapshot) {
      this.saveToDisk();
    }
  }

  public getCompletedResearch(): string[] {
    return Array.from(this.completedResearchIds);
  }

  public isDiggingUnlocked(): boolean {
    return this.isResearchCompleted('research_digging') || this.isResearchCompleted('digging');
  }

  public isSkinningUnlocked(): boolean {
    return this.isResearchCompleted('research_skinning') || this.isResearchCompleted('skinning');
  }

  public isButcheringUnlocked(): boolean {
    return this.isResearchCompleted('research_butchering') || this.isResearchCompleted('butchering');
  }

  public isGardeningUnlocked(): boolean {
    return this.isResearchCompleted('research_gardening') || this.isResearchCompleted('gardening');
  }

  public isFishingUnlocked(): boolean {
    return this.isResearchCompleted('research_fishing');
  }

  public isTamingUnlocked(): boolean {
    return this.isResearchCompleted('research_taming');
  }

  // --- Clock & Game Day System (Milestone 7 & 39) ---
  public getCurrentGameDay(): number {
    return this.currentGameDay;
  }

  public getDayProgress(): number {
    return Math.min(1.0, this.dayProgressMs / this.getDayDurationMs());
  }

  public getDayProgressMs(): number {
    return this.dayProgressMs;
  }

  public setDayProgressMs(ms: number): void {
    this.dayProgressMs = Math.max(0, ms);
    if (this.snapshot) {
      this.snapshot.dayProgressMs = this.dayProgressMs;
    }
  }

  public getDayDurationMs(): number {
    if (this.dayDurationOverrideMs !== null) return this.dayDurationOverrideMs;
    const ms = DataLoader.getInstance().getClockConfig().dayDurationMs;
    return Number.isFinite(ms) && ms > 0 ? ms : 300000;
  }

  /** Debug Panel: cycle the day length through clockConfig.debugDayDurationOptionsMs. Returns the new length. */
  public cycleDebugDayDuration(): number {
    const cfg = DataLoader.getInstance().getClockConfig();
    const options = cfg.debugDayDurationOptionsMs && cfg.debugDayDurationOptionsMs.length > 0
      ? cfg.debugDayDurationOptionsMs : [cfg.dayDurationMs];
    const current = this.getDayDurationMs();
    const idx = options.indexOf(current);
    this.dayDurationOverrideMs = options[(idx + 1) % options.length];
    return this.dayDurationOverrideMs;
  }

  public setSafeZone(safe: boolean): void {
    this.isSafeZone = safe;
  }

  public getIsSafeZone(): boolean {
    return this.isSafeZone;
  }

  /**
   * Advances clock progress. When 1 full game day elapses (clockConfig.dayDurationMs),
   * advances the day counter and triggers food spoilage check.
   */
  public updateClock(deltaMs: number): boolean {
    this.dayProgressMs += deltaMs;
    this.updateGardeningPlots();
    this.updateSeedMakers();
    const dayDurationMs = this.getDayDurationMs();
    if (this.dayProgressMs >= dayDurationMs) {
      const daysToAdvance = Math.floor(this.dayProgressMs / dayDurationMs);
      this.dayProgressMs = this.dayProgressMs % dayDurationMs;
      this.advanceGameDay(daysToAdvance);
      return true;
    }
    return false;
  }

  /**
   * Advances the game day counter by N days.
   * Runs food spoilage check immediately.
   */
  public advanceGameDay(days: number = 1): number {
    for (let d = 0; d < days; d++) {
      this.currentGameDay += 1;
      console.log(`%c[Clock] 🌅 Game Day advanced by +1 -> Day ${this.currentGameDay}`, 'color: #f59e0b; font-weight: bold;');
      this.updateGardeningPlots();
      this.updateAnimalPens(1);
      MerchantSystem.getInstance().onGameDayAdvanced(this.currentGameDay);
    }
    const spoiled = this.checkFoodSpoilage();
    if (this.snapshot) {
      this.snapshot.currentGameDay = this.currentGameDay;
      this.snapshot.foodItems = [...this.foodItems];
      this.snapshot.tamedAnimals = [...this.tamedAnimals];
      this.snapshot.gold = this.gold;
      this.snapshot.merchantVisit = {
        ...this.merchantVisitState,
        stock: [...this.merchantVisitState.stock]
      };
    }
    return spoiled;
  }

  // --- Gardening System (Milestone 39) ---
  public getPlot(x: number, y: number): PlacedBuildable | undefined {
    return this.placedBuildables.find((b) => b.id === 'planting_plot' && b.x === x && b.y === y);
  }

  public getPlotState(x: number, y: number): PlantingPlotData | undefined {
    const plot = this.getPlot(x, y);
    if (!plot) return undefined;
    if (!plot.gardeningData) {
      plot.gardeningData = {
        state: 'empty',
        plantedAtDay: 0,
        plantedAtDayProgress: 0,
        growthDays: 1
      };
    }
    return plot.gardeningData;
  }

  public plantCrop(x: number, y: number, seedItemId: string = 'seeds'): boolean {
    const plot = this.getPlot(x, y);
    if (!plot) return false;
    const state = this.getPlotState(x, y);
    if (!state || state.state !== 'empty') return false;

    if (this.getItemCount(seedItemId) < 1) return false;
    this.consumeItem(seedItemId, 1);

    state.state = 'growing';
    state.plantedCropId = seedItemId;
    state.plantedAtDay = this.currentGameDay;
    state.plantedAtDayProgress = this.getDayProgress();
    const cropConfig = DataLoader.getInstance().getCropsConfig()?.crops?.[seedItemId];
    state.growthDays = cropConfig?.growthDays ?? 1;
    return true;
  }

  public harvestCrop(x: number, y: number): { success: boolean; produceId: string; count: number } | null {
    const plot = this.getPlot(x, y);
    if (!plot) return null;
    const state = this.getPlotState(x, y);
    if (!state || state.state !== 'ready') return null;

    const seedItemId = state.plantedCropId || 'seeds';
    const cropConfig = DataLoader.getInstance().getCropsConfig()?.crops?.[seedItemId];
    const produceId = cropConfig?.produceId || 'carrot';
    const count = cropConfig?.yieldCount ?? 2;

    state.state = 'empty';
    state.plantedCropId = undefined;
    this.addItem(produceId, count);
    return { success: true, produceId, count };
  }

  public updateGardeningPlots(): void {
    const currentDay = this.currentGameDay;
    const currentProgress = this.getDayProgress();

    for (const b of this.placedBuildables) {
      if (b.id === 'planting_plot' && b.gardeningData && b.gardeningData.state === 'growing') {
        const elapsedDays = (currentDay - b.gardeningData.plantedAtDay) + (currentProgress - b.gardeningData.plantedAtDayProgress);
        if (elapsedDays >= b.gardeningData.growthDays) {
          b.gardeningData.state = 'ready';
          console.log(`[Gardening] 🥕 Crop at (${b.x}, ${b.y}) is fully grown and ready for harvest!`);
        }
      }
    }
  }

  // --- Seed Maker System (Milestone 39) ---
  public getSeedMaker(x: number, y: number): PlacedBuildable | undefined {
    return this.placedBuildables.find((b) => b.id === 'seed_maker' && b.x === x && b.y === y);
  }

  public getSeedMakerState(x: number, y: number): SeedMakerData | undefined {
    const sm = this.getSeedMaker(x, y);
    if (!sm) return undefined;
    if (!sm.seedMakerData) {
      sm.seedMakerData = {
        state: 'idle',
        startedTimeMs: 0,
        durationMs: 10000,
        inputItem: 'vegetable',
        outputItem: 'seeds',
        outputCount: 2
      };
    }
    return sm.seedMakerData;
  }

  public insertSeedMakerProduce(x: number, y: number, produceId: string = 'vegetable', durationMs: number = 10000): boolean {
    const sm = this.getSeedMaker(x, y);
    if (!sm) return false;
    const state = this.getSeedMakerState(x, y);
    if (!state || state.state !== 'idle') return false;

    if (this.getItemCount(produceId) < 1) return false;
    this.consumeItem(produceId, 1);

    state.state = 'processing';
    state.inputItem = produceId;
    state.outputItem = 'seeds';
    state.outputCount = 2;
    state.startedTimeMs = Date.now();
    state.durationMs = durationMs;
    return true;
  }

  public collectSeedMakerSeeds(x: number, y: number): { success: boolean; count: number } | null {
    const sm = this.getSeedMaker(x, y);
    if (!sm) return null;
    const state = this.getSeedMakerState(x, y);
    if (!state || state.state !== 'ready') return null;

    const count = state.outputCount || 2;
    const outputItem = state.outputItem || 'seeds';
    state.state = 'idle';
    this.addItem(outputItem, count);
    return { success: true, count };
  }

  public updateSeedMakers(nowMs: number = Date.now()): void {
    for (const b of this.placedBuildables) {
      if (b.id === 'seed_maker' && b.seedMakerData && b.seedMakerData.state === 'processing') {
        const start = b.seedMakerData.startedTimeMs ?? 0;
        const dur = b.seedMakerData.durationMs ?? 10000;
        if (nowMs - start >= dur) {
          b.seedMakerData.state = 'ready';
          console.log(`[SeedMaker] ✨ Seed Maker at (${b.x}, ${b.y}) finished processing! Seeds ready for collection.`);
        }
      }
    }
  }

  // --- Milestone 8 Part A: Taming & Animal Husbandry ---
  public setTamingRng(rng: (() => number) | undefined): void {
    this.tamingRng = rng ?? createPassiveRng(0x2a91b4c3);
  }

  public getTamingRng(): () => number {
    return this.tamingRng;
  }

  public setHusbandryRng(rng: (() => number) | undefined): void {
    this.husbandryRng = rng ?? createPassiveRng(0x4b7291a5);
  }

  public getHusbandryRng(): () => number {
    return this.husbandryRng;
  }

  public rollTaming(chance: number): boolean {
    return this.tamingRng() < chance;
  }

  public getTamedAnimals(): TamedAnimal[] {
    return [...this.tamedAnimals];
  }

  public addTamedAnimal(speciesId: string, customName?: string): TamedAnimal | null {
    const tamingConfig = DataLoader.getInstance().getTamingConfig();
    const cap = tamingConfig.rosterCap ?? 12;
    if (this.tamedAnimals.length >= cap) {
      return null;
    }
    const count = this.tamedAnimals.filter(a => a.speciesId === speciesId).length + 1;
    const enemyDef = DataLoader.getInstance().getEnemy(speciesId);
    const baseName = enemyDef?.name || speciesId.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    const name = customName || `${baseName} #${count}`;
    const animal: TamedAnimal = {
      uid: 'tame_' + Date.now() + '_' + Math.floor(Math.random() * 100000),
      speciesId,
      name
    };
    this.tamedAnimals.push(animal);
    return animal;
  }

  public updateAnimalPens(days: number = 1): void {
    const husbandryConfig = DataLoader.getInstance().getHusbandryConfig();
    const storageCap = husbandryConfig.storageCapPerAnimal ?? 5;
    const extraPerLv = husbandryConfig.extraProductPerLevel ?? 0.005;
    const maxExtra = husbandryConfig.maxExtraProductChance ?? 0.5;

    // Highest Husbandry level among guild members
    let highestHusbandryLv = 0;
    for (const snap of this.partySnapshots) {
      const lv = snap.proficiencies?.animal_husbandry?.level ?? 0;
      if (lv > highestHusbandryLv) highestHusbandryLv = lv;
    }
    const extraProductChance = Math.min(maxExtra, highestHusbandryLv * extraPerLv);

    const pens = this.placedBuildables.filter(b => b.id === 'animal_pen');
    for (let d = 0; d < days; d++) {
      for (const pen of pens) {
        if (!pen.penData) pen.penData = { animals: [] };
        for (const record of pen.penData.animals) {
          if (record.fedToday) {
            const animal = this.tamedAnimals.find(a => a.uid === record.uid);
            if (animal) {
              const prodDef = husbandryConfig.production[animal.speciesId];
              if (prodDef) {
                if (!record.storedProducts) record.storedProducts = {};

                let currentTotal = Object.values(record.storedProducts).reduce((sum, v) => sum + v, 0);

                // 1. Base product
                if (currentTotal < storageCap) {
                  const addCount = Math.min(storageCap - currentTotal, prodDef.dailyAmount ?? 1);
                  record.storedProducts[prodDef.dailyProduct] = (record.storedProducts[prodDef.dailyProduct] ?? 0) + addCount;
                  currentTotal += addCount;
                }

                // 2. Bonus product (e.g. crypt_fowl 50% chance of +1 feather)
                if (prodDef.bonus && currentTotal < storageCap) {
                  if (this.husbandryRng() < prodDef.bonus.chance) {
                    const addBonus = Math.min(storageCap - currentTotal, prodDef.bonus.amount ?? 1);
                    record.storedProducts[prodDef.bonus.item] = (record.storedProducts[prodDef.bonus.item] ?? 0) + addBonus;
                    currentTotal += addBonus;
                  }
                }

                // 3. Husbandry perk: extra-product chance 0.005 * Husbandry Lv
                if (extraProductChance > 0 && currentTotal < storageCap) {
                  if (this.husbandryRng() < extraProductChance) {
                    record.storedProducts[prodDef.dailyProduct] = (record.storedProducts[prodDef.dailyProduct] ?? 0) + 1;
                    currentTotal += 1;
                  }
                }
              }
            }
            record.fedToday = false;
          }
        }
      }
    }
  }

  public feedPenAnimal(pen: PlacedBuildable, animalUid: string, feeder?: Player): { success: boolean; reason?: string } {
    if (!pen.penData) pen.penData = { animals: [] };
    const record = pen.penData.animals.find(a => a.uid === animalUid);
    if (!record) return { success: false, reason: 'Animal not in this pen' };
    if (record.fedToday) return { success: false, reason: 'Already fed today' };

    const animal = this.tamedAnimals.find(a => a.uid === animalUid);
    if (!animal) return { success: false, reason: 'Animal not found' };

    const husbandryConfig = DataLoader.getInstance().getHusbandryConfig();
    const prodDef = husbandryConfig.production[animal.speciesId];
    if (!prodDef) return { success: false, reason: 'No feed requirement defined' };

    const feedItem = prodDef.feedItem;
    let consumed = false;
    if (feeder && feeder.getItemCount(feedItem) > 0) {
      feeder.removeItem(feedItem, 1);
      consumed = true;
    } else if (this.getItemCount(feedItem) > 0) {
      this.consumeItem(feedItem, 1);
      consumed = true;
    }

    if (!consumed) {
      const itemDef = DataLoader.getInstance().getItem(feedItem);
      return { success: false, reason: `Requires 1x ${itemDef?.name || feedItem}` };
    }

    record.fedToday = true;
    const exp = husbandryConfig.expPerFeed ?? 10;
    if (feeder && feeder.progression) {
      feeder.progression.addProficiencyExp('animal_husbandry', exp);
    }
    return { success: true };
  }

  public collectPenProducts(pen: PlacedBuildable, animalUid: string, collector?: Player): { collected: Record<string, number>; totalCount: number } {
    if (!pen.penData) pen.penData = { animals: [] };
    const record = pen.penData.animals.find(a => a.uid === animalUid);
    if (!record || !record.storedProducts) return { collected: {}, totalCount: 0 };

    const collected: Record<string, number> = {};
    let totalCount = 0;
    for (const [itemId, count] of Object.entries(record.storedProducts)) {
      if (count > 0) {
        this.addItem(itemId, count);
        collected[itemId] = count;
        totalCount += count;
      }
    }
    record.storedProducts = {};

    if (totalCount > 0 && collector && collector.progression) {
      const expPerCollect = DataLoader.getInstance().getHusbandryConfig().expPerCollect ?? 15;
      collector.progression.addProficiencyExp('animal_husbandry', expPerCollect);
    }
    return { collected, totalCount };
  }

  public assignAnimalToPen(pen: PlacedBuildable, animalUid: string): { success: boolean; reason?: string } {
    if (!pen.penData) pen.penData = { animals: [] };
    const capacity = (pen as any).capacity ?? DataLoader.getInstance().getBuildable(pen.id)?.capacity ?? DataLoader.getInstance().getHusbandryConfig().penCapacity ?? 2;
    if (pen.penData.animals.length >= capacity) {
      return { success: false, reason: 'Pen is full' };
    }

    const animal = this.tamedAnimals.find(a => a.uid === animalUid);
    if (!animal) return { success: false, reason: 'Animal not found' };

    for (const otherPen of this.placedBuildables.filter(b => b.id === 'animal_pen')) {
      if (otherPen.penData?.animals.some(a => a.uid === animalUid)) {
        return { success: false, reason: 'Animal is already assigned to a pen' };
      }
    }

    const tamingConfig = DataLoader.getInstance().getTamingConfig();
    const speciesDef = tamingConfig.species.find(s => s.enemyId === animal.speciesId);
    if (!speciesDef || speciesDef.kind !== 'livestock') {
      return { success: false, reason: 'Predators cannot be assigned to pens' };
    }

    pen.penData.animals.push({
      uid: animalUid,
      fedToday: false,
      storedProducts: {}
    });
    return { success: true };
  }

  public removeAnimalFromPen(pen: PlacedBuildable, animalUid: string): boolean {
    if (!pen.penData) return false;
    const idx = pen.penData.animals.findIndex(a => a.uid === animalUid);
    if (idx !== -1) {
      pen.penData.animals.splice(idx, 1);
      return true;
    }
    return false;
  }

  // --- Food & Spoilage System (Milestone 7) ---
  /**
   * Checks all food items in inventory for spoilage.
   * A food item spoils and is completely deleted when:
   * currentGameDay >= acquiredDay + threshold
   */
  public checkFoodSpoilage(activeParty?: any[]): number {
    const dataLoader = DataLoader.getInstance();
    const fresh: FoodItemInstance[] = [];
    let spoiledCount = 0;

    // 1. Stockpile spoilage check
    for (const item of this.foodItems) {
      const foodDef = dataLoader.getFood(item.id);
      const threshold = foodDef ? foodDef.spoilageDays : 7;
      if (this.currentGameDay >= item.acquiredDay + threshold) {
        spoiledCount++;
        console.log(
          `%c[Spoilage] 🪰 1x ${foodDef?.name || item.id} (acquired Day ${item.acquiredDay}) in stockpile exceeded ${threshold}-day shelf life on Day ${this.currentGameDay} and was deleted.`,
          'color: #ef4444; font-weight: bold;'
        );
      } else {
        fresh.push(item);
      }
    }

    if (this.foodItems.length !== fresh.length) {
      this.foodItems = fresh;
      this.syncFoodInventory();
    }

    // 2. Active party bags spoilage check
    const party = activeParty || (globalThis as any).window?.activeHUD?.currentParty || (globalThis as any).window?.game?.scene?.getScene('MainScene')?.party || (globalThis as any).window?.game?.scene?.getScene('OutpostScene')?.party;
    if (Array.isArray(party)) {
      for (const member of party) {
        if (typeof member?.checkFoodSpoilage === 'function') {
          spoiledCount += member.checkFoodSpoilage(this.currentGameDay);
        }
      }
    }

    // 3. Update party snapshots if active party was not present
    for (const snap of this.partySnapshots) {
      if (snap.foodItems && snap.foodItems.length > 0) {
        const freshSnap: FoodItemInstance[] = [];
        for (const item of snap.foodItems) {
          const foodDef = dataLoader.getFood(item.id);
          const threshold = foodDef ? foodDef.spoilageDays : 7;
          if (this.currentGameDay >= item.acquiredDay + threshold) {
            if (!party) spoiledCount++;
          } else {
            freshSnap.push(item);
          }
        }
        snap.foodItems = freshSnap;
        if (snap.inventory) {
          for (const food of dataLoader.getFoods()) {
            const count = freshSnap.filter((f) => f.id === food.id).length;
            if (count > 0) {
              snap.inventory[food.id] = count;
            } else {
              delete snap.inventory[food.id];
            }
          }
        }
      }
    }

    if (spoiledCount > 0) {
      this.onSpoilageCallback?.(spoiledCount);
    }
    return spoiledCount;
  }

  public addFoodItem(foodId: string, count: number = 1, quality?: FoodQuality, tier?: number): void {
    for (let i = 0; i < count; i++) {
      this.foodItems.push({
        id: foodId,
        acquiredDay: this.currentGameDay,
        instanceId: `${foodId}_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
        quality: quality ?? 'common',
        tier: tier ?? 1
      });
    }
    this.syncFoodInventory();
    if (this.snapshot) {
      this.snapshot.foodItems = [...this.foodItems];
    }
    console.log(`[Food] Added ${count}x '${foodId}' (${quality ?? 'common'}) on Day ${this.currentGameDay}. Total: ${this.getFoodItemCount(foodId)}`);
  }

  public addFoodInstance(instance: FoodItemInstance): void {
    this.foodItems.push({ ...instance });
    this.syncFoodInventory();
    if (this.snapshot) {
      this.snapshot.foodItems = [...this.foodItems];
    }
  }

  // --- Recipe Discovery (Cooking System - Milestone 10) ---
  public discoverCookingRecipe(recipeId: string): boolean {
    if (!this.discoveredCookingRecipes.has(recipeId)) {
      this.discoveredCookingRecipes.add(recipeId);
      if (this.snapshot) {
        this.snapshot.discoveredCookingRecipes = Array.from(this.discoveredCookingRecipes);
      }
      this.addResearchPoints(GameState.DISCOVERY_RP_BONUS);
      console.log(`[Cooking] ✨ Recipe permanently discovered: '${recipeId}'! (+${GameState.DISCOVERY_RP_BONUS} RP)`);
      return true;
    }
    return false;
  }

  public recordTriedCookingSignature(signature: string): void {
    this.triedCookingSignatures.add(signature);
    if (this.snapshot) {
      this.snapshot.triedCookingSignatures = Array.from(this.triedCookingSignatures);
    }
  }

  public hasTriedCookingSignature(signature: string): boolean {
    return this.triedCookingSignatures.has(signature);
  }

  public getTriedCookingSignatures(): string[] {
    return Array.from(this.triedCookingSignatures);
  }

  public isCookingRecipeDiscovered(recipeId: string): boolean {
    return this.discoveredCookingRecipes.has(recipeId);
  }

  public getDiscoveredCookingRecipes(): string[] {
    return Array.from(this.discoveredCookingRecipes);
  }

  // --- Recipe Discovery (Alchemy System - Milestone 19) ---
  public discoverAlchemyRecipe(recipeId: string): boolean {
    if (!this.discoveredAlchemyRecipes.has(recipeId)) {
      this.discoveredAlchemyRecipes.add(recipeId);
      if (this.snapshot) {
        this.snapshot.discoveredAlchemyRecipes = Array.from(this.discoveredAlchemyRecipes);
      }
      this.addResearchPoints(GameState.DISCOVERY_RP_BONUS);
      console.log(`[Alchemy] ✨ Recipe discovered: '${recipeId}'! (+${GameState.DISCOVERY_RP_BONUS} RP)`);
      return true;
    }
    return false;
  }

  public isAlchemyRecipeDiscovered(recipeId: string): boolean {
    return this.discoveredAlchemyRecipes.has(recipeId);
  }

  public getDiscoveredAlchemyRecipes(): string[] {
    return Array.from(this.discoveredAlchemyRecipes);
  }

  // --- Gear Recipe Discovery (Milestone 7: Drop-Only Rarity Gear) ---
  public learnGearRecipe(recipeId: string): boolean {
    if (!this.knownGearRecipes.has(recipeId)) {
      this.knownGearRecipes.add(recipeId);
      if (this.snapshot) {
        this.snapshot.knownGearRecipes = Array.from(this.knownGearRecipes);
      }
      this.addResearchPoints(GameState.DISCOVERY_RP_BONUS);
      console.log(`[Gear] 📜 Gear recipe learned: '${recipeId}'! (+${GameState.DISCOVERY_RP_BONUS} RP)`);
      return true;
    }
    return false;
  }

  public isGearRecipeKnown(recipeId: string): boolean {
    return this.knownGearRecipes.has(recipeId);
  }

  public getKnownGearRecipes(): string[] {
    return Array.from(this.knownGearRecipes);
  }

  public getLastDungeonFloorVisited(): number {
    return this.lastDungeonFloorVisited;
  }

  public setLastDungeonFloorVisited(count: number): void {
    this.lastDungeonFloorVisited = Math.max(0, count);
    if (this.snapshot) {
      this.snapshot.lastDungeonFloorVisited = this.lastDungeonFloorVisited;
    }
  }

  // --- Knowledge Base Discoveries (Milestone 50) ---
  public recordEnemyEncountered(enemyId: string): boolean {
    if (!this.encounteredEnemies.has(enemyId)) {
      this.encounteredEnemies.add(enemyId);
      if (this.snapshot) {
        this.snapshot.encounteredEnemies = Array.from(this.encounteredEnemies);
      }
      this.addResearchPoints(GameState.DISCOVERY_RP_BONUS);
      console.log(`[KnowledgeBase] 🐺 First encountered enemy: '${enemyId}'! (+${GameState.DISCOVERY_RP_BONUS} RP)`);
      return true;
    }
    return false;
  }

  public isEnemyEncountered(enemyId: string): boolean {
    return this.encounteredEnemies.has(enemyId);
  }

  public getEncounteredEnemies(): string[] {
    return Array.from(this.encounteredEnemies);
  }

  public discoverProficiency(id: string): boolean {
    if (!this.discoveredProficiencies.has(id)) {
      this.discoveredProficiencies.add(id);
      if (this.snapshot) {
        this.snapshot.discoveredProficiencies = Array.from(this.discoveredProficiencies);
      }
      this.addResearchPoints(GameState.DISCOVERY_RP_BONUS);
      console.log(`[KnowledgeBase] ⚔️ Proficiency discovered: '${id}'! (+${GameState.DISCOVERY_RP_BONUS} RP)`);
      return true;
    }
    return false;
  }

  public isProficiencyDiscovered(id: string): boolean {
    return this.discoveredProficiencies.has(id);
  }

  public getDiscoveredProficiencies(): string[] {
    return Array.from(this.discoveredProficiencies);
  }

  public discoverStatusEffect(id: string): boolean {
    if (!this.discoveredStatusEffects.has(id)) {
      this.discoveredStatusEffects.add(id);
      if (this.snapshot) {
        this.snapshot.discoveredStatusEffects = Array.from(this.discoveredStatusEffects);
      }
      this.addResearchPoints(GameState.DISCOVERY_RP_BONUS);
      console.log(`[KnowledgeBase] 🧪 Status effect discovered: '${id}'! (+${GameState.DISCOVERY_RP_BONUS} RP)`);
      return true;
    }
    return false;
  }

  public isStatusEffectDiscovered(id: string): boolean {
    return this.discoveredStatusEffects.has(id);
  }

  public getDiscoveredStatusEffects(): string[] {
    return Array.from(this.discoveredStatusEffects);
  }

  public discoverGatheringNode(id: string): boolean {
    if (!this.discoveredGatheringNodes.has(id)) {
      this.discoveredGatheringNodes.add(id);
      if (this.snapshot) {
        this.snapshot.discoveredGatheringNodes = Array.from(this.discoveredGatheringNodes);
      }
      this.addResearchPoints(GameState.DISCOVERY_RP_BONUS);
      console.log(`[KnowledgeBase] 🪵 Gathering node discovered: '${id}'! (+${GameState.DISCOVERY_RP_BONUS} RP)`);
      return true;
    }
    return false;
  }

  public isGatheringNodeDiscovered(id: string): boolean {
    return this.discoveredGatheringNodes.has(id);
  }

  public getDiscoveredGatheringNodes(): string[] {
    return Array.from(this.discoveredGatheringNodes);
  }

  public resetDiscoveries(clearSnapshot: boolean = false): void {
    this.encounteredEnemies.clear();
    this.discoveredProficiencies = new Set(['short_swords']);
    this.discoveredStatusEffects.clear();
    this.discoveredGatheringNodes.clear();
    this.discoveredCookingRecipes.clear();
    if (clearSnapshot && this.snapshot) {
      this.snapshot.encounteredEnemies = [];
      this.snapshot.discoveredProficiencies = ['short_swords'];
      this.snapshot.discoveredStatusEffects = [];
      this.snapshot.discoveredGatheringNodes = [];
      this.snapshot.discoveredCookingRecipes = [];
    }
  }

  public consumeOldestFood(foodId: string): FoodItemInstance | null {
    const idx = this.foodItems.findIndex((f) => f.id === foodId);
    if (idx !== -1) {
      const consumed = this.foodItems.splice(idx, 1)[0];
      this.syncFoodInventory();
      if (this.snapshot) {
        this.snapshot.foodItems = [...this.foodItems];
      }
      return consumed;
    }
    return null;
  }

  public getFoodItemCount(foodId: string): number {
    return this.foodItems.filter((f) => f.id === foodId).length;
  }

  public getFoodItems(): FoodItemInstance[] {
    return [...this.foodItems];
  }

  private syncFoodInventory(): void {
    const counts: Record<string, number> = {};
    for (const item of this.foodItems) {
      counts[item.id] = (counts[item.id] || 0) + 1;
    }
    const dataLoader = DataLoader.getInstance();
    for (const food of dataLoader.getFoods()) {
      const c = counts[food.id] || 0;
      if (c > 0) {
        this.inventory.set(food.id, c);
      } else {
        this.inventory.delete(food.id);
      }
    }
    if (this.snapshot) {
      this.snapshot.inventory = Object.fromEntries(this.inventory);
    }
  }

  // --- Inventory System (Bandages, Rations, etc.) ---
  public getItemCount(itemId: string): number {
    if (itemId === 'wood') {
      return this.getWood();
    }
    if (itemId === 'ore') {
      return this.getOre();
    }
    if (itemId === 'research_points') {
      return this.getResearchPoints();
    }
    const dataLoader = DataLoader.getInstance();
    if (dataLoader.getFood(itemId)) {
      return this.getFoodItemCount(itemId);
    }
    let total = this.inventory.get(itemId) || 0;
    for (const [key, count] of this.inventory.entries()) {
      if (key !== itemId && this.getBaseItemId(key) === itemId) {
        total += count;
      }
    }
    return total;
  }

  public addItem(itemId: string, count: number): void {
    if (count <= 0) return;
    EventLog.getInstance().logItemTransaction('Stockpile', '+', itemId, count);
    if (itemId === 'wood') {
      this.addWood(count);
      return;
    }
    if (itemId === 'ore') {
      this.addOre(count);
      return;
    }
    if (itemId === 'research_points') {
      this.addResearchPoints(count);
      return;
    }
    const dataLoader = DataLoader.getInstance();
    if (dataLoader.getFood(itemId)) {
      this.addFoodItem(itemId, count);
      return;
    }
    const current = this.getItemCount(itemId);
    this.inventory.set(itemId, current + count);
    if (this.snapshot) {
      this.snapshot.inventory = Object.fromEntries(this.inventory);
    }
  }

  public consumeItem(itemId: string, count: number = 1): boolean {
    if (itemId === 'wood') {
      return this.consumeWood(count);
    }
    if (itemId === 'ore') {
      return this.consumeOre(count);
    }
    if (itemId === 'research_points') {
      return this.consumeResearchPoints(count);
    }
    const dataLoader = DataLoader.getInstance();
    if (dataLoader.getFood(itemId)) {
      for (let i = 0; i < count; i++) {
        if (!this.consumeOldestFood(itemId)) {
          return false;
        }
      }
      EventLog.getInstance().logItemTransaction('Stockpile', '-', itemId, count);
      return true;
    }
    const directQty = this.inventory.get(itemId) || 0;
    if (directQty >= count) {
      const remaining = directQty - count;
      if (remaining <= 0) {
        this.inventory.delete(itemId);
      } else {
        this.inventory.set(itemId, remaining);
      }
      if (this.snapshot) {
        this.snapshot.inventory = Object.fromEntries(this.inventory);
      }
      EventLog.getInstance().logItemTransaction('Stockpile', '-', itemId, count);
      return true;
    }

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
      if (this.snapshot) {
        this.snapshot.inventory = Object.fromEntries(this.inventory);
      }
      EventLog.getInstance().logItemTransaction('Stockpile', '-', itemId, count);
      return true;
    }
    return false;
  }

  public getAllStockpileCounts(): Record<string, number> {
    const counts: Record<string, number> = {};
    counts['wood'] = this.getWood();
    counts['ore'] = this.getOre();
    counts['research_points'] = this.getResearchPoints();

    for (const [key, value] of this.inventory.entries()) {
      counts[key] = value;
    }

    const dataLoader = DataLoader.getInstance();
    const foods = dataLoader.getFoods ? dataLoader.getFoods() : [];
    for (const food of foods) {
      const c = this.getFoodItemCount(food.id);
      if (c > 0) {
        counts[food.id] = c;
      }
    }
    return counts;
  }

  public getInventoryMap(): Map<string, number> {
    const map = new Map(this.inventory);
    map.set('wood', this.getWood());
    map.set('ore', this.getOre());
    return map;
  }

  // --- Milestone 51: Item Transfer & Discarding between Party Members ---
  public transferItem(fromPlayer: Player, toPlayer: Player, itemId: string, count: number = 1): boolean {
    if (fromPlayer === toPlayer || count <= 0) return false;
    if (fromPlayer.getItemCount(itemId) < count) return false;
    const dataLoader = DataLoader.getInstance();
    if (dataLoader.getFood(itemId)) {
      for (let i = 0; i < count; i++) {
        const inst = fromPlayer.consumeOldestFood(itemId);
        if (inst) {
          toPlayer.addFoodInstance(inst);
        }
      }
      return true;
    }
    const removed = fromPlayer.removeItem(itemId, count);
    if (removed) {
      toPlayer.addItem(itemId, count);
      return true;
    }
    return false;
  }

  public discardItem(player: Player, itemId: string, count: number = 1): boolean {
    if (count <= 0) return false;
    return player.removeItem(itemId, count);
  }

  public depositItem(player: Player, itemId: string, count: number = 1): boolean {
    if (count <= 0) return false;
    if (player.getItemCount(itemId) < count) return false;
    const dataLoader = DataLoader.getInstance();
    if (dataLoader.getFood(itemId)) {
      for (let i = 0; i < count; i++) {
        const inst = player.consumeOldestFood(itemId);
        if (inst) {
          this.addFoodInstance(inst);
        }
      }
      return true;
    }
    const removed = player.removeItem(itemId, count);
    if (removed) {
      this.addItem(itemId, count);
      return true;
    }
    return false;
  }

  /**
   * Playtest Round 2 (Item 1): Stores a single gear item from player's bag back to the Outpost stockpile.
   * Only allowed at the Outpost. Instance-aware: preserves crafting bonus and instance registration.
   */
  public depositGearItem(player: Player, itemId: string): boolean {
    if (!this.isSafeZone) {
      console.warn('[GameState] Cannot store gear outside the Outpost.');
      return false;
    }
    if ((player.inventory.get(itemId) || 0) < 1) {
      return false;
    }
    const removed = player.removeItem(itemId, 1);
    if (removed) {
      this.addItem(itemId, 1);
      return true;
    }
    return false;
  }

  /**
   * Playtest Round 2 (Item 1): Stores all unequipped gear from a player's personal bag to the Outpost stockpile.
   * Strictly never touches equipped items. Instance-aware.
   */
  public depositAllUnequippedGear(player: Player): number {
    if (!this.isSafeZone) {
      console.warn('[GameState] Cannot store gear outside the Outpost.');
      return 0;
    }
    const dataLoader = DataLoader.getInstance();
    const gearIdsToDeposit: string[] = [];

    for (const [id, count] of player.inventory.entries()) {
      if (count <= 0) continue;
      const baseId = getBaseItemId(id);
      const isGear = Boolean(
        dataLoader.getWeapon(baseId) ||
        dataLoader.getArmor(baseId) ||
        this.getGearInstance(id)
      );
      if (isGear) {
        for (let i = 0; i < count; i++) {
          gearIdsToDeposit.push(id);
        }
      }
    }

    let storedCount = 0;
    for (const id of gearIdsToDeposit) {
      if (this.depositGearItem(player, id)) {
        storedCount++;
      }
    }
    return storedCount;
  }


  public withdrawItem(player: Player, itemId: string, count: number = 1): boolean {
    if (count <= 0) return false;
    if (this.getItemCount(itemId) < count) return false;
    const dataLoader = DataLoader.getInstance();
    if (dataLoader.getFood(itemId)) {
      for (let i = 0; i < count; i++) {
        const inst = this.consumeOldestFood(itemId);
        if (inst) {
          player.addFoodInstance(inst);
        }
      }
      return true;
    }
    const removed = this.consumeItem(itemId, count);
    if (removed) {
      player.addItem(itemId, count);
      return true;
    }
    return false;
  }

  public static isDepositedMaterial(itemOrId: string | any): boolean {
    const dataLoader = DataLoader.getInstance();
    const itemId = typeof itemOrId === 'string' ? itemOrId : itemOrId?.id;
    if (!itemId) return false;

    // Gear never deposits
    if (dataLoader.getWeapon(itemId) || dataLoader.getArmor(itemId)) {
      return false;
    }
    // Food never deposits
    if (dataLoader.getFood(itemId)) {
      return false;
    }
    const itemDef = typeof itemOrId === 'object' && itemOrId.id ? itemOrId : dataLoader.getItem(itemId);
    if (!itemDef) {
      // Direct raw resource fallback
      if (itemId === 'wood' || itemId === 'ore') return true;
      return false;
    }
    // Explicit keep flag
    if (itemDef.keepOnReturn) {
      return false;
    }
    // Explicit ingredient flag (Change 5)
    if (itemDef.ingredient) {
      return true;
    }
    // Categories to keep in bags
    if (itemDef.category === 'tool' || itemDef.category === 'consumables' || itemDef.category === 'equipment') {
      return false;
    }
    // Categories to deposit to stockpile
    if (itemDef.category === 'gathering' || itemDef.category === 'reagents' || itemDef.category === 'ingredients') {
      return true;
    }
    if (itemId === 'wood' || itemId === 'ore') {
      return true;
    }
    return false;
  }

  public autoDepositPartyMaterials(party: Player[]): { depositedCount: number; summary: string } {
    if (!party || party.length === 0) {
      return { depositedCount: 0, summary: '' };
    }

    const dataLoader = DataLoader.getInstance();
    const depositedCounts: Record<string, number> = {};
    let totalDeposited = 0;

    for (const member of party) {
      const itemsToDeposit: { id: string; count: number }[] = [];
      for (const [itemId, count] of member.inventory.entries()) {
        if (count > 0 && GameState.isDepositedMaterial(itemId)) {
          itemsToDeposit.push({ id: itemId, count });
        }
      }

      for (const { id, count } of itemsToDeposit) {
        member.removeItem(id, count);
        this.addItem(id, count);
        depositedCounts[id] = (depositedCounts[id] || 0) + count;
        totalDeposited += count;
      }

      member.updateEncumbrance();
    }

    if (totalDeposited === 0) {
      return { depositedCount: 0, summary: '' };
    }

    const parts: string[] = [];
    for (const [id, count] of Object.entries(depositedCounts)) {
      const itemDef = dataLoader.getItem(id);
      const name = itemDef?.name || id.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      parts.push(`${count} ${name}`);
    }

    const summary = `Deposited to stockpile: ${parts.join(', ')}`;
    console.log(`%c[Auto-Deposit] 📦 ${summary}`, 'color: #38bdf8; font-weight: bold;');

    if (this.snapshot) {
      this.snapshot.inventory = Object.fromEntries(this.inventory);
      this.snapshot.resources = { ...this.resources };
    }

    return { depositedCount: totalDeposited, summary };
  }

  // --- Lockpicking System (Milestone 38) ---
  public attemptLockpick(
    memberProgression: ProgressionSystem,
    memberName: string = 'Guild Hero',
    rng: () => number = Math.random,
    playerEntity?: any
  ): LockpickAttemptResult {
    const result = LockpickingSystem.getInstance().attemptUnlock(memberProgression, memberName, rng, playerEntity);
    if (this.snapshot) {
      this.snapshot.inventory = Object.fromEntries(this.inventory);
      this.snapshot.researchPoints = this.researchPoints;
      this.snapshot.resources = { ...this.resources };
    }
    return result;
  }

  // --- Book-Learned Skills (Cross-class usability) ---
  public recordBookLearnedSkill(skillId: string): void {
    this.bookLearnedSkills.add(skillId);
    if (this.snapshot) {
      this.snapshot.bookLearnedSkills = Array.from(this.bookLearnedSkills);
    }
  }

  public isSkillBookLearned(skillId: string): boolean {
    return this.bookLearnedSkills.has(skillId);
  }

  public getBookLearnedSkills(): string[] {
    return Array.from(this.bookLearnedSkills);
  }

  public getPlacedBuildables(): PlacedBuildable[] {
    return [...this.placedBuildables];
  }

  private bestRoomQualities: Record<string, number> = {};

  public getBestRoomQuality(ruleId: string): number {
    return this.bestRoomQualities[ruleId] ?? 0;
  }

  public setBestRoomQuality(ruleId: string, quality: number): void {
    const cur = this.bestRoomQualities[ruleId] ?? 0;
    if (quality > cur) {
      this.bestRoomQualities[ruleId] = quality;
    }
  }

  public clearBestRoomQualities(): void {
    this.bestRoomQualities = {};
  }

  public hasPlacedBuildable(buildableId: string): boolean {
    return this.placedBuildables.some((b) => b.id === buildableId);
  }

  public addPlacedBuildable(item: PlacedBuildable): void {
    // Replace any existing buildable on the exact same tile (e.g. wall replacing floor) or append
    this.removePlacedBuildable(item.x, item.y);
    this.placedBuildables.push(item);
    if (this.snapshot) {
      this.snapshot.placedBuildables = [...this.placedBuildables];
    }
    this.requestAutosave('build');
  }

  public removePlacedBuildable(x: number, y: number): PlacedBuildable | undefined {
    const idx = this.placedBuildables.findIndex((b) => b.x === x && b.y === y);
    if (idx !== -1) {
      const removed = this.placedBuildables.splice(idx, 1)[0];
      if (this.snapshot) {
        this.snapshot.placedBuildables = [...this.placedBuildables];
      }
      this.requestAutosave('demolish');
      return removed;
    }
    return undefined;
  }

  public hasSnapshot(): boolean {
    return this.snapshot !== null;
  }

  public getSnapshot(): PlayerSnapshot | null {
    return this.snapshot;
  }

  public getPartySnapshots(): CharacterSnapshot[] {
    return [...this.partySnapshots];
  }

  public addCompanionToParty(companion: any, sceneTime: number = 0): void {
    const snap: CharacterSnapshot = ('getSnapshot' in companion)
      ? companion.getSnapshot(sceneTime)
      : companion;
    const existingIdx = this.partySnapshots.findIndex((m) => m.id === snap.id);
    if (existingIdx !== -1) {
      this.partySnapshots[existingIdx] = snap;
    } else {
      this.partySnapshots.push(snap);
    }
    if (this.snapshot) {
      this.snapshot.party = [...this.partySnapshots];
    }
    console.log(`[GameState] Added/Updated companion '${snap.name}' (id: ${snap.id}) in party. Total members: ${this.partySnapshots.length}`);
    EventLog.getInstance().add('party', `Added/Updated companion '${snap.name}' (id: ${snap.id}) in party. Total members: ${this.partySnapshots.length}`);
  }

  /**
   * Captures snapshots of all active party members at scene transition.
   */
  public savePartySnapshot(party: Player[], sceneTime: number): void {
    this.partySnapshots = party.map((p) => p.getSnapshot(sceneTime));
    if (this.partySnapshots.length > 0) {
      const leader = this.partySnapshots[0];
      this.snapshot = {
        hp: leader.hp,
        criticalHp: leader.criticalHp,
        energy: leader.energy,
        knownSkillIds: [...leader.knownSkillIds],
        equippedSkillIds: [...leader.equippedSkillIds],
        autocastMap: { ...leader.autocastMap },
        skillCooldownsRemainingMs: { ...leader.skillCooldownsRemainingMs },
        proficiencies: { ...leader.proficiencies },
        classLevels: { ...leader.classLevels },
        unlockedClasses: [...leader.unlockedClasses],
        classStats: leader.classStats ? { ...leader.classStats } : undefined,
        activeClass: leader.activeClass ?? null,
        resources: { ...this.resources },
        placedBuildables: [...this.placedBuildables],
        researchPoints: this.researchPoints,
        unlockedBuildables: Array.from(this.unlockedBuildables),
        completedResearchIds: Array.from(this.completedResearchIds),
        inventory: Object.fromEntries(this.inventory),
        bookLearnedSkills: leader.bookLearnedSkills ? [...leader.bookLearnedSkills] : [],
        hunger: leader.hunger,
        mood: leader.mood,
        currentGameDay: this.currentGameDay,
        dayProgressMs: this.dayProgressMs,
        foodItems: [...this.foodItems],
        equippedWeaponId: leader.equippedWeaponId,
        offhandWeaponId: leader.offhandWeaponId,
        equippedHelmetId: leader.equippedHelmetId,
        equippedBodyArmorId: leader.equippedBodyArmorId,
        equippedNecklaceId: leader.equippedNecklaceId,
        equippedRingId: leader.equippedRingId,
        equippedAccessoryId: leader.equippedAccessoryId,
        party: [...this.partySnapshots],
        discoveredCookingRecipes: Array.from(this.discoveredCookingRecipes),
        discoveredAlchemyRecipes: Array.from(this.discoveredAlchemyRecipes),
        knownGearRecipes: Array.from(this.knownGearRecipes),
        lastDungeonFloorVisited: this.lastDungeonFloorVisited,
        dungeonFloorCount: this.dungeonFloorCount,
        lifetimeDungeonFloorCount: this.lifetimeDungeonFloorCount,
        encounteredEnemies: Array.from(this.encounteredEnemies),
        discoveredProficiencies: Array.from(this.discoveredProficiencies),
        discoveredStatusEffects: Array.from(this.discoveredStatusEffects),
        discoveredGatheringNodes: Array.from(this.discoveredGatheringNodes),
        defeatedAreaBosses: Array.from(this.defeatedAreaBosses),
        gearInstances: Object.fromEntries(this.gearInstances),
        gold: this.gold,
        merchantVisit: { ...this.merchantVisitState, stock: [...this.merchantVisitState.stock] }
      };
    }
    console.log(
      `%c[SceneTransition Handoff-OUT] Saved party snapshot (${party.length} members) at sceneTime=${sceneTime.toFixed(0)}ms:`,
      'color: #38bdf8; font-weight: bold;',
      this.partySnapshots
    );
  }

  /**
   * Called strictly at scene exit / transition.
   * Captures snapshot of live Player entity and ProgressionSystem.
   */
  public saveSnapshot(player: Player, progression: ProgressionSystem, sceneTime: number): void {
    const dataLoader = DataLoader.getInstance();
    const autocastObj: Record<string, boolean> = {};
    for (const [k, v] of player.autocastMap.entries()) {
      autocastObj[k] = v;
    }

    // Cooldown conversion: scene-relative timestamp -> absolute remaining duration in ms
    const remainingCooldowns: Record<string, number> = {};
    for (const skillId of player.equippedSkillIds) {
      const skillDef = dataLoader.getSkill(skillId);
      if (skillDef) {
        const lastUsed = player.lastSkillUseTimes.get(skillId) || 0;
        if (lastUsed > 0) {
          const elapsed = sceneTime - lastUsed;
          const remaining = Math.max(0, skillDef.cooldownMs - elapsed);
          if (remaining > 0) {
            remainingCooldowns[skillId] = remaining;
          }
        }
      }
    }

    const progData = progression.getSnapshotData();
    const playerSnap = player.getSnapshot(sceneTime);

    const existingIdx = this.partySnapshots.findIndex((m) => m.id === player.id);
    if (existingIdx !== -1) {
      this.partySnapshots[existingIdx] = playerSnap;
    } else {
      this.partySnapshots.push(playerSnap);
    }

    this.snapshot = {
      hp: player.hp,
      criticalHp: player.criticalHp,
      energy: player.energy,
      knownSkillIds: [...player.knownSkillIds],
      equippedSkillIds: [...player.equippedSkillIds],
      useCustomSkillOrder: player.useCustomSkillOrder ?? false,
      autocastMap: autocastObj,
      skillCooldownsRemainingMs: remainingCooldowns,
      proficiencies: progData.proficiencies,
      classLevels: progData.classLevels,
      unlockedClasses: progData.unlockedClasses,
      classStats: progData.classStats,
      activeClass: player.activeClass,
      activityCounts: progData.activityCounts,
          triggerCounts: (progData as any).triggerCounts,
      resources: { ...this.resources },
      placedBuildables: [...this.placedBuildables],
      researchPoints: this.researchPoints,
      unlockedBuildables: Array.from(this.unlockedBuildables),
      completedResearchIds: Array.from(this.completedResearchIds),
      inventory: Object.fromEntries(this.inventory),
      bookLearnedSkills: Array.from(player.bookLearnedSkills),
      hunger: (!dataLoader.isHungerEnabled() && player.savedHunger !== undefined) ? player.savedHunger : player.hunger,
      mood: (!dataLoader.isMoodEnabled() && player.savedMood !== undefined) ? player.savedMood : player.mood,
      currentGameDay: this.currentGameDay,
      dayProgressMs: this.dayProgressMs,
      foodItems: [...this.foodItems],
      equippedWeaponId: player.equippedWeapon.id,
      offhandWeaponId: player.offhandWeapon?.id ?? null,
      equippedHelmetId: player.equippedHelmet?.id ?? null,
      equippedBodyArmorId: player.equippedBodyArmor?.id ?? null,
      equippedNecklaceId: player.equippedNecklace?.id ?? null,
      equippedRingId: player.equippedRing?.id ?? null,
      equippedAccessoryId: player.equippedAccessory?.id ?? null,
      party: [...this.partySnapshots],
      discoveredCookingRecipes: Array.from(this.discoveredCookingRecipes),
      discoveredAlchemyRecipes: Array.from(this.discoveredAlchemyRecipes),
      knownGearRecipes: Array.from(this.knownGearRecipes),
      lastDungeonFloorVisited: this.lastDungeonFloorVisited,
      dungeonFloorCount: this.dungeonFloorCount,
      lifetimeDungeonFloorCount: this.lifetimeDungeonFloorCount,
      encounteredEnemies: Array.from(this.encounteredEnemies),
      discoveredProficiencies: Array.from(this.discoveredProficiencies),
      discoveredStatusEffects: Array.from(this.discoveredStatusEffects),
      discoveredGatheringNodes: Array.from(this.discoveredGatheringNodes),
      defeatedAreaBosses: Array.from(this.defeatedAreaBosses),
      gearInstances: Object.fromEntries(this.gearInstances),
      worldFlags: { ...this.worldFlags },
      grovePityCounter: this.grovePityCounter,
      tamedAnimals: [...this.tamedAnimals],
      gold: this.gold,
      merchantVisit: {
        ...this.merchantVisitState,
        stock: [...this.merchantVisitState.stock]
      }
    };

    console.log(
      `%c[SceneTransition Handoff-OUT] Saved state snapshot at sceneTime=${sceneTime.toFixed(0)}ms:\n` +
      `  HP: ${this.snapshot.hp.toFixed(1)} / ${player.maxHp}\n` +
      `  Critical HP: ${this.snapshot.criticalHp.toFixed(1)} / ${player.maxCriticalHp}\n` +
      `  Energy: ${this.snapshot.energy.toFixed(1)} / ${player.maxEnergy}\n` +
      `  Equipped Skills: [${this.snapshot.equippedSkillIds.join(', ')}]\n` +
      `  Autocast: ${JSON.stringify(this.snapshot.autocastMap)}\n` +
      `  Remaining Cooldowns (ms): ${JSON.stringify(this.snapshot.skillCooldownsRemainingMs)}\n` +
      `  Proficiencies: ${JSON.stringify(this.snapshot.proficiencies)}\n` +
      `  Unlocked Classes: [${this.snapshot.unlockedClasses.join(', ')}]\n` +
      `  Wood: ${this.resources.wood}\n` +
      `  Placed Buildables: ${this.placedBuildables.length}\n` +
      `  Day: ${this.currentGameDay}, Hunger: ${this.snapshot.hunger?.toFixed(1)}, Mood: ${this.snapshot.mood?.toFixed(1)}, Rations: ${this.getFoodItemCount('ration')}`,
      'color: #38bdf8; font-weight: bold;'
    );
  }

  /**
   * Called strictly at scene creation.
   * Restores state into newly instantiated Player and ProgressionSystem.
   */
  public restoreTo(player: Player, progression: ProgressionSystem, sceneTime: number): void {
    if (!this.snapshot) {
      console.warn('[GameState] No snapshot available to restore. Using defaults.');
      return;
    }

    const snap = this.snapshot;
    player.hp = snap.hp;
    player.criticalHp = snap.criticalHp;
    player.energy = snap.energy;
    player.knownSkillIds = [...snap.knownSkillIds];
    player.equippedSkillIds = [...snap.equippedSkillIds];
    player.useCustomSkillOrder = snap.useCustomSkillOrder ?? false;

    if (snap.resources) {
      this.resources = { ...snap.resources, wood: snap.resources.wood ?? 0, ore: snap.resources.ore ?? 0 };
      if (this.resources.wood > 0) {
        this.inventory.set('wood', this.resources.wood);
      }
      if (this.resources.ore > 0) {
        this.inventory.set('ore', this.resources.ore);
      }
    }
    if (snap.placedBuildables) {
      this.placedBuildables = [...snap.placedBuildables];
    }

    if (snap.researchPoints !== undefined) {
      this.researchPoints = snap.researchPoints;
    }
    if (snap.unlockedBuildables) {
      this.unlockedBuildables = new Set(snap.unlockedBuildables);
    }
    if (snap.completedResearchIds) {
      this.completedResearchIds = new Set(snap.completedResearchIds);
    }
    if (snap.inventory) {
      this.inventory.clear();
      for (const [k, v] of Object.entries(snap.inventory)) {
        this.inventory.set(k, v);
      }
    }
    if (snap.bookLearnedSkills) {
      this.bookLearnedSkills = new Set(snap.bookLearnedSkills);
      player.bookLearnedSkills = new Set(snap.bookLearnedSkills);
    }
    if (snap.hunger !== undefined) {
      player.savedHunger = snap.hunger;
      player.hunger = DataLoader.getInstance().isHungerEnabled() ? snap.hunger : 100;
    } else {
      player.hunger = 100;
    }
    if (snap.mood !== undefined) {
      player.savedMood = snap.mood;
      player.mood = DataLoader.getInstance().isMoodEnabled() ? snap.mood : 50;
    } else {
      player.mood = DataLoader.getInstance().isMoodEnabled() ? 80 : 50;
    }
    if (snap.currentGameDay !== undefined) {
      this.currentGameDay = snap.currentGameDay;
    }
    if (snap.dayProgressMs !== undefined) {
      this.dayProgressMs = snap.dayProgressMs;
    }
    if (snap.foodItems) {
      this.foodItems = [...snap.foodItems];
      this.syncFoodInventory();
    }
    if (snap.discoveredCookingRecipes) {
      this.discoveredCookingRecipes = new Set(snap.discoveredCookingRecipes);
    }
    if (snap.discoveredAlchemyRecipes) {
      this.discoveredAlchemyRecipes = new Set(snap.discoveredAlchemyRecipes);
    }
    if (snap.knownGearRecipes) {
      this.knownGearRecipes = new Set(snap.knownGearRecipes);
    }
    if (snap.lastDungeonFloorVisited !== undefined) {
      this.lastDungeonFloorVisited = snap.lastDungeonFloorVisited;
    }
    if (snap.encounteredEnemies) {
      this.encounteredEnemies = new Set(snap.encounteredEnemies);
    }
    if (snap.discoveredProficiencies) {
      this.discoveredProficiencies = new Set(snap.discoveredProficiencies);
    }
    if (snap.discoveredStatusEffects) {
      this.discoveredStatusEffects = new Set(snap.discoveredStatusEffects);
    }
    if (snap.discoveredGatheringNodes) {
      this.discoveredGatheringNodes = new Set(snap.discoveredGatheringNodes);
    }
    if (snap.dungeonFloorCount !== undefined) {
      this.dungeonFloorCount = snap.dungeonFloorCount;
    }
    if (snap.lifetimeDungeonFloorCount !== undefined) {
      this.lifetimeDungeonFloorCount = snap.lifetimeDungeonFloorCount;
    }
    if (snap.tamedAnimals) {
      this.tamedAnimals = [...snap.tamedAnimals];
    } else {
      this.tamedAnimals = [];
    }

    player.autocastMap.clear();
    for (const [k, v] of Object.entries(snap.autocastMap)) {
      player.autocastMap.set(k, v);
    }

    progression.loadSnapshotData({
      proficiencies: snap.proficiencies,
      classLevels: snap.classLevels,
      unlockedClasses: snap.unlockedClasses,
      activityCounts: snap.activityCounts,
        triggerCounts: (snap as any).triggerCounts,
      classStats: snap.classStats
    });

    if (snap.gearInstances) {
      for (const [k, v] of Object.entries(snap.gearInstances)) {
        this.gearInstances.set(k, { ...v });
      }
    }

    if (snap.activeClass !== undefined) {
      if (snap.activeClass && isCraftingClass(snap.activeClass)) {
        console.log(`[SaveMigration] Cleared crafting class '${snap.activeClass}' from activeClass for ${player.entityName}`);
        player.activeClass = null;
      } else {
        player.activeClass = snap.activeClass;
      }
    }

    // Re-anchor remaining cooldowns in the new scene's relative clock
    const dataLoader = DataLoader.getInstance();
    player.lastSkillUseTimes.clear();
    const verifiedRemaining: Record<string, number> = {};

    for (const [skillId, remainingMs] of Object.entries(snap.skillCooldownsRemainingMs)) {
      const skillDef = dataLoader.getSkill(skillId);
      if (skillDef && remainingMs > 0) {
        const reanchoredLastUsed = sceneTime - (skillDef.cooldownMs - remainingMs);
        player.lastSkillUseTimes.set(skillId, reanchoredLastUsed);
        verifiedRemaining[skillId] = Math.max(0, skillDef.cooldownMs - (sceneTime - reanchoredLastUsed));
      }
    }

    if (snap.equippedWeaponId) {
      const mainWpn = dataLoader.getWeapon(snap.equippedWeaponId);
      if (mainWpn) player.equippedWeapon = mainWpn;
    }
    if (snap.offhandWeaponId) {
      const offWpn = dataLoader.getWeapon(snap.offhandWeaponId);
      player.offhandWeapon = offWpn ?? null;
    } else {
      player.offhandWeapon = null;
    }

    if (snap.equippedHelmetId) {
      const helmet = dataLoader.getArmor(snap.equippedHelmetId);
      player.equippedHelmet = helmet ?? null;
    } else {
      player.equippedHelmet = null;
    }
    if (snap.equippedBodyArmorId) {
      const bodyArmor = dataLoader.getArmor(snap.equippedBodyArmorId);
      player.equippedBodyArmor = bodyArmor ?? null;
    } else {
      player.equippedBodyArmor = null;
    }
    if (snap.equippedNecklaceId) {
      const necklace = dataLoader.getArmor(snap.equippedNecklaceId);
      player.equippedNecklace = necklace ?? null;
    } else {
      player.equippedNecklace = null;
    }
    if (snap.equippedRingId) {
      const ring = dataLoader.getArmor(snap.equippedRingId);
      player.equippedRing = ring ?? null;
    } else {
      player.equippedRing = null;
    }
    if (snap.equippedAccessoryId) {
      const accessory = dataLoader.getArmor(snap.equippedAccessoryId);
      player.equippedAccessory = accessory ?? null;
    } else {
      player.equippedAccessory = null;
    }
    if (typeof player.recalculateDerivedStats === 'function') {
      player.recalculateDerivedStats(false);
    }

    // Ensure HP, Critical HP, and Energy are safely clamped to the recalculated maxes (no magic 25)
    player.hp = Math.min(player.maxHp, snap.hp);
    player.criticalHp = Math.min(player.maxCriticalHp, snap.criticalHp);
    player.energy = Math.min(player.maxEnergy, snap.energy);

    // Downed state restoration
    // Two-bar system: Downed only occurs when BOTH Main HP and Critical HP reach zero.
    // When Main HP <= 0 but Critical HP > 0, the character is in Critical state (conscious, warning-only), NOT downed.
    const leaderSnap = snap.party?.[0];
    const isLeaderDowned = (leaderSnap?.state === 'downed' || (player.hp <= 0 && player.criticalHp <= 0)) && player.hp <= 0 && player.criticalHp <= 0;
    if (isLeaderDowned) {
      if (typeof (player as any).onDowned === 'function') {
        (player as any).onDowned();
      } else {
        player.state = 'downed';
        (player as any).avatarSprite?.setAngle(90);
        (player as any).avatarSprite?.setAlpha(0.6);
      }
    } else {
      if (typeof (player as any).clearDownedState === 'function') {
        (player as any).clearDownedState();
      } else {
        player.state = 'idle';
        (player as any).avatarSprite?.setAngle(0);
        (player as any).avatarSprite?.setAlpha(1);
      }
    }

    if (leaderSnap?.inventory) {
      if (!player.inventory) player.inventory = new Map();
      player.inventory.clear();
      for (const [k, v] of Object.entries(leaderSnap.inventory)) {
        if (v > 0) player.inventory.set(k, v);
      }
    } else if (snap.inventory) {
      if (!player.inventory) player.inventory = new Map();
      player.inventory.clear();
      for (const [k, v] of Object.entries(snap.inventory)) {
        if (v > 0) player.inventory.set(k, v);
      }
    }
    if (typeof player.updateEncumbrance === 'function') {
      player.updateEncumbrance();
    }

    player.drawHpBar();

    console.log(
      `%c[SceneTransition Handoff-IN] Restored state into new scene at sceneTime=${sceneTime.toFixed(0)}ms:\n` +
      `  HP: ${player.hp.toFixed(1)} / ${player.maxHp}\n` +
      `  Critical HP: ${player.criticalHp.toFixed(1)} / ${player.maxCriticalHp}\n` +
      `  Energy: ${player.energy.toFixed(1)} / ${player.maxEnergy}\n` +
      `  Equipped Skills: [${player.equippedSkillIds.join(', ')}]\n` +
      `  Autocast: ${JSON.stringify(Object.fromEntries(player.autocastMap))}\n` +
      `  Remaining Cooldowns (ms): ${JSON.stringify(verifiedRemaining)}\n` +
      `  Proficiencies: ${JSON.stringify(progression.getSnapshotData().proficiencies)}\n` +
      `  Unlocked Classes: [${progression.getSnapshotData().unlockedClasses.join(', ')}]\n` +
      `  Day: ${this.currentGameDay}, Hunger: ${player.hunger.toFixed(1)}, Mood: ${player.mood.toFixed(1)}, Rations: ${this.getFoodItemCount('ration')}`,
      'color: #4ade80; font-weight: bold;'
    );
  }

  public getDungeonFloorCount(): number {
    return this.dungeonFloorCount;
  }

  public getLifetimeDungeonFloorCount(): number {
    return this.lifetimeDungeonFloorCount;
  }

  public resetDungeonFloorCount(): void {
    this.clearBeastHpState();
    if (this.dungeonFloorCount > 0) {
      this.lastDungeonFloorVisited = this.dungeonFloorCount;
      if (this.snapshot) {
        this.snapshot.lastDungeonFloorVisited = this.lastDungeonFloorVisited;
      }
    }
    this.dungeonFloorCount = 0;
    if (this.snapshot) {
      this.snapshot.dungeonFloorCount = 0;
    }
  }

  public setDungeonFloorCount(count: number): void {
    this.dungeonFloorCount = count;
    if (count > 0) {
      this.lastDungeonFloorVisited = count;
      if (this.snapshot) {
        this.snapshot.lastDungeonFloorVisited = this.lastDungeonFloorVisited;
      }
    }
    if (count > this.lifetimeDungeonFloorCount) {
      this.lifetimeDungeonFloorCount = count;
    }
    if (this.snapshot) {
      this.snapshot.dungeonFloorCount = count;
    }
  }

  public setLifetimeDungeonFloorCount(count: number): void {
    this.lifetimeDungeonFloorCount = Math.max(0, count);
    if (this.snapshot) {
      this.snapshot.lifetimeDungeonFloorCount = this.lifetimeDungeonFloorCount;
    }
  }

  public incrementDungeonFloorCount(): number {
    this.dungeonFloorCount++;
    this.lifetimeDungeonFloorCount++;
    if (this.dungeonFloorCount > 0) {
      this.lastDungeonFloorVisited = this.dungeonFloorCount;
    }
    if (this.snapshot) {
      this.snapshot.dungeonFloorCount = this.dungeonFloorCount;
      this.snapshot.lifetimeDungeonFloorCount = this.lifetimeDungeonFloorCount;
      this.snapshot.lastDungeonFloorVisited = this.lastDungeonFloorVisited;
    }
    return this.dungeonFloorCount;
  }

  // --- Milestone: Environments Every 5 Floors & Area Boss Gates ---
  public recordDefeatedAreaBoss(bossId: string): void {
    if (!bossId) return;
    this.defeatedAreaBosses.add(bossId);
    if (this.snapshot) {
      this.snapshot.defeatedAreaBosses = Array.from(this.defeatedAreaBosses);
    }
    console.log(`[GameState] 🏆 Recorded defeated area boss: ${bossId}. All defeated:`, Array.from(this.defeatedAreaBosses));
  }

  public isAreaBossDefeated(bossId: string): boolean {
    if (!bossId) return false;
    return this.defeatedAreaBosses.has(bossId);
  }

  public getDefeatedAreaBosses(): string[] {
    return Array.from(this.defeatedAreaBosses);
  }

  // --- Client-Side Persistence System (Milestone: Persistent Saves) ---
  public getStorage(): Storage | null {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage;
      }
      if (typeof localStorage !== 'undefined') {
        return localStorage;
      }
    } catch {
      return null;
    }
    return null;
  }

  public isStorageAvailable(): boolean {
    try {
      const storage = this.getStorage();
      if (!storage) return false;
      const testKey = '__rpg_storage_probe__';
      storage.setItem(testKey, testKey);
      storage.removeItem(testKey);
      return true;
    } catch {
      return false;
    }
  }

  public getLastSaveError(): string | null {
    return this.lastSaveError;
  }

  public hasSave(): boolean {
    return this.getSaveMetadata() !== null;
  }

  public getSaveMetadata(): SaveMetadata | null {
    try {
      const storage = this.getStorage();
      if (!storage) return null;
      const raw = storage.getItem(GameState.SAVE_STORAGE_KEY);
      if (!raw) return null;
      const saveFile = JSON.parse(raw) as GameSaveFile;
      return saveFile?.metadata ?? null;
    } catch {
      return null;
    }
  }

  public getTutorialState(): { step: number; stepId?: string; completed: boolean; dismissed: boolean; hasReceivedTutorialSupplyCrate: boolean } {
    return {
      step: this.tutorialStep,
      stepId: this.tutorialStepId,
      completed: this.tutorialCompleted,
      dismissed: this.tutorialDismissed,
      hasReceivedTutorialSupplyCrate: this.hasReceivedTutorialSupplyCrate
    };
  }

  public setTutorialState(state: { step?: number; stepId?: string; completed?: boolean; dismissed?: boolean; hasReceivedTutorialSupplyCrate?: boolean }): void {
    if (typeof state.step === 'number') this.tutorialStep = state.step;
    if (state.stepId !== undefined) this.tutorialStepId = state.stepId;
    if (typeof state.completed === 'boolean') this.tutorialCompleted = state.completed;
    if (typeof state.dismissed === 'boolean') this.tutorialDismissed = state.dismissed;
    if (typeof state.hasReceivedTutorialSupplyCrate === 'boolean') this.hasReceivedTutorialSupplyCrate = state.hasReceivedTutorialSupplyCrate;
  }

  public checkAndGrantTutorialSupplyCrate(): { granted: boolean; added: { wild_herbs: number; ectoplasm: number; bone: number } } {
    if (this.hasReceivedTutorialSupplyCrate) {
      return { granted: false, added: { wild_herbs: 0, ectoplasm: 0, bone: 0 } };
    }
    const currentHerbs = this.getItemCount('wild_herbs');
    const currentEcto = this.getItemCount('ectoplasm');
    const currentBone = this.getItemCount('bone');
    const currentBoneMeal = this.getItemCount('bone_meal');
    const effectiveBones = currentBone + Math.floor(currentBoneMeal / 2);

    const neededHerbs = Math.max(0, 5 - currentHerbs);
    const neededEcto = Math.max(0, 1 - currentEcto);
    const neededBone = Math.max(0, 1 - effectiveBones);

    this.hasReceivedTutorialSupplyCrate = true;

    if (neededHerbs > 0) this.addItem('wild_herbs', neededHerbs);
    if (neededEcto > 0) this.addItem('ectoplasm', neededEcto);
    if (neededBone > 0) this.addItem('bone', neededBone);

    if (this.snapshot) {
      this.snapshot.hasReceivedTutorialSupplyCrate = true;
      try {
        this.saveToDisk();
      } catch (err) {
        // Ignored in non-disk environments
      }
    }
    return {
      granted: true,
      added: {
        wild_herbs: neededHerbs,
        ectoplasm: neededEcto,
        bone: neededBone
      }
    };
  }

  public createFourthMemberRecruitSnapshot(recruitDef?: RecruitDef, name?: string, appearance?: Partial<CharacterAppearance>): CharacterSnapshot {
    const dataLoader = DataLoader.getInstance();
    const def = (recruitDef && typeof recruitDef === 'object' && 'name' in recruitDef)
      ? recruitDef
      : dataLoader.getFourthMemberRecruitDef();
    const defaultRecruitName = def?.name || 'Barris';
    const recruitName = typeof name === 'string' ? validateCharacterName(name, defaultRecruitName) : defaultRecruitName;
    const weaponId = def?.equippedWeaponId || 'healing_staff';

    const seedProficiencies: Record<string, TrainableStat> = {
      staff: { level: 0, currentExp: 0 },
      healing_magic: { level: 0, currentExp: 0 },
      construction: { level: 0, currentExp: 0 },
      fist: { level: 0, currentExp: 0 }
    };
    this.discoveredProficiencies.add('staff');
    this.discoveredProficiencies.add('healing_magic');

    const resolvedFourthAppearance = resolveAppearance(appearance, getAppearanceRoleForCharacterId('companion_3'));
    const fourthTextureKey = getAppearanceTextureKey(resolvedFourthAppearance);

    const recruitSnapshot: CharacterSnapshot = {
      id: 'companion_3',
      name: recruitName,
      avatarKey: fourthTextureKey,
      avatarTextureKey: fourthTextureKey,
      appearance: resolvedFourthAppearance,
      hp: 50,
      criticalHp: 25,
      energy: 100,
      equippedWeaponId: weaponId,
      offhandWeaponId: null,
      knownSkillIds: [],
      equippedSkillIds: [],
      autocastMap: {},
      skillCooldownsRemainingMs: {},
      proficiencies: seedProficiencies,
      classLevels: {},
      classStats: {},
      unlockedClasses: [],
      activeClass: null,
      bookLearnedSkills: [],
      inventory: {},
      hunger: 100,
      mood: dataLoader.isMoodEnabled() ? 80 : 50,
      state: 'idle'
    };
    return recruitSnapshot;
  }

  // --- AUTOSAVE (owner request 2026-11-15): save after every craft, structure placement/removal and tutorial step ---
  /** Requests within this window are merged into one save (batch crafting, dragging walls). */
  public static readonly AUTOSAVE_DEBOUNCE_MS = 400;
  private autosaveHandler: ((reasons: string) => void) | null = null;
  private autosaveTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingAutosaveReasons: Set<string> = new Set();

  /**
   * The active safe-zone scene registers a handler that refreshes the party snapshot and writes to disk.
   * Pass null when the scene shuts down.
   */
  public setAutosaveHandler(handler: ((reasons: string) => void) | null): void {
    this.autosaveHandler = handler;
    if (!handler && this.autosaveTimer) {
      clearTimeout(this.autosaveTimer);
      this.autosaveTimer = null;
    }
  }

  /**
   * Ask for a save. In the Outpost (handler registered) a full save runs after AUTOSAVE_DEBOUNCE_MS.
   * Without a handler, a safe zone saves guild state immediately (previous behaviour). In the dungeon nothing
   * is written mid-floor; the next floor/outpost checkpoint save includes everything.
   */
  public requestAutosave(reason: string): void {
    if (!this.snapshot) return;
    if (!this.autosaveHandler) {
      if (this.isSafeZone) {
        try { this.saveToDisk(); } catch (_err) { /* non-browser environments */ }
      }
      return;
    }
    this.pendingAutosaveReasons.add(reason);
    if (this.autosaveTimer) return;
    this.autosaveTimer = setTimeout(() => this.flushAutosave(), GameState.AUTOSAVE_DEBOUNCE_MS);
  }

  /** Runs a pending autosave now. Returns true if a save was performed. */
  public flushAutosave(): boolean {
    if (this.autosaveTimer) {
      clearTimeout(this.autosaveTimer);
      this.autosaveTimer = null;
    }
    if (this.pendingAutosaveReasons.size === 0 || !this.autosaveHandler) return false;
    const reasons = Array.from(this.pendingAutosaveReasons).join(', ');
    this.pendingAutosaveReasons.clear();
    try {
      this.autosaveHandler(reasons);
      return true;
    } catch (err) {
      console.warn('[GameState] Autosave failed:', err);
      return false;
    }
  }

  public hasPendingAutosave(): boolean {
    return this.pendingAutosaveReasons.size > 0;
  }

  public saveToDisk(): boolean {
    this.lastSaveError = null;
    try {
      const storage = this.getStorage();
      if (!storage) {
        throw new Error('Browser localStorage is not available or blocked.');
      }

      if (!this.snapshot) {
        throw new Error('No GameState snapshot available to persist.');
      }

      // Synchronize latest Outpost-state into snapshot before saving
      this.snapshot.resources = { ...this.resources };
      this.snapshot.placedBuildables = [...this.placedBuildables];
      this.snapshot.researchPoints = this.researchPoints;
      this.snapshot.unlockedBuildables = Array.from(this.unlockedBuildables);
      this.snapshot.completedResearchIds = Array.from(this.completedResearchIds);
      this.snapshot.inventory = Object.fromEntries(this.inventory);
      this.snapshot.bookLearnedSkills = Array.from(this.bookLearnedSkills);
      this.snapshot.currentGameDay = this.currentGameDay;
      this.snapshot.dayProgressMs = this.dayProgressMs;
      this.snapshot.foodItems = [...this.foodItems];
      this.snapshot.party = [...this.partySnapshots];
      this.snapshot.discoveredCookingRecipes = Array.from(this.discoveredCookingRecipes);
      this.snapshot.discoveredAlchemyRecipes = Array.from(this.discoveredAlchemyRecipes);
      this.snapshot.knownGearRecipes = Array.from(this.knownGearRecipes);
      this.snapshot.lastDungeonFloorVisited = this.lastDungeonFloorVisited;
      this.snapshot.dungeonFloorCount = this.dungeonFloorCount;
      this.snapshot.lifetimeDungeonFloorCount = this.lifetimeDungeonFloorCount;
      this.snapshot.encounteredEnemies = Array.from(this.encounteredEnemies);
      this.snapshot.discoveredProficiencies = Array.from(this.discoveredProficiencies);
      this.snapshot.discoveredStatusEffects = Array.from(this.discoveredStatusEffects);
      this.snapshot.discoveredGatheringNodes = Array.from(this.discoveredGatheringNodes);
      this.snapshot.tutorialStep = this.tutorialStep;
      this.snapshot.tutorialStepId = this.tutorialStepId;
      this.snapshot.tutorialCompleted = this.tutorialCompleted;
      this.snapshot.tutorialDismissed = this.tutorialDismissed;
      this.snapshot.hasReceivedTutorialSupplyCrate = this.hasReceivedTutorialSupplyCrate;
      this.snapshot.defeatedAreaBosses = Array.from(this.defeatedAreaBosses);
      this.snapshot.quickSlots = [...this.quickSlots];
      this.snapshot.worldFlags = { ...this.worldFlags };
      this.snapshot.grovePityCounter = this.grovePityCounter;

      const leader = this.partySnapshots[0];
      const metadata: SaveMetadata = {
        leaderName: leader?.name || 'Hero',
        gameDay: this.currentGameDay,
        partySize: this.partySnapshots.length,
        researchPoints: this.researchPoints,
        wood: this.getWood(),
        ore: this.getOre(),
        saveTime: Date.now(),
        saveVersion: GameState.SAVE_VERSION
      };

      const saveFile: GameSaveFile = {
        version: GameState.SAVE_VERSION,
        savedAt: Date.now(),
        metadata,
        snapshot: this.snapshot
      };

      const serialized = JSON.stringify(saveFile);
      storage.setItem(GameState.SAVE_STORAGE_KEY, serialized);
      console.log(
        `%c[GameState] 💾 Checkpoint persisted to storage (Day ${metadata.gameDay}, ${metadata.partySize} members, ${serialized.length} bytes)`,
        'color: #10b981; font-weight: bold;'
      );
      EventLog.getInstance().add('save', `Saved game to disk (Day ${metadata.gameDay}, ${metadata.partySize} members, ${serialized.length} bytes)`, metadata);
      return true;
    } catch (err: any) {
      const errMsg = err?.message || 'Storage quota exceeded or storage disabled';
      this.lastSaveError = errMsg;
      console.error('[GameState] ❌ Failed to persist save to disk:', err);
      EventLog.getInstance().add('save', `Save failed: ${errMsg}`);
      this.onSaveFailedCallback?.(errMsg);
      return false;
    }
  }

  public loadFromDisk(): boolean {
    this.lastSaveError = null;
    try {
      const storage = this.getStorage();
      if (!storage) {
        throw new Error('Browser localStorage is not available or blocked.');
      }
      const raw = storage.getItem(GameState.SAVE_STORAGE_KEY);
      if (!raw) {
        console.warn('[GameState] No save data found in storage to load.');
        return false;
      }
      const saveFile = JSON.parse(raw) as GameSaveFile;
      if (!saveFile || !saveFile.snapshot) {
        throw new Error('Save file is malformed or missing snapshot.');
      }
      this.restoreFromLoadedSnapshot(saveFile.snapshot);
      console.log(
        `%c[GameState] 📂 Successfully loaded save from storage (Day ${saveFile.metadata?.gameDay ?? this.currentGameDay}, Leader: ${saveFile.metadata?.leaderName ?? 'Hero'})`,
        'color: #38bdf8; font-weight: bold;'
      );
      EventLog.getInstance().add('save', `Loaded save from disk (Day ${saveFile.metadata?.gameDay ?? this.currentGameDay}, Leader: ${saveFile.metadata?.leaderName ?? 'Hero'})`);
      return true;
    } catch (err: any) {
      const errMsg = err?.message || 'Failed to load save from storage';
      this.lastSaveError = errMsg;
      console.error('[GameState] ❌ Failed to load save from disk:', err);
      EventLog.getInstance().add('save', `Load failed: ${errMsg}`);
      return false;
    }
  }

  public restoreFromLoadedSnapshot(snap: PlayerSnapshot): void {
    if (!snap.proficiencies) {
      snap.proficiencies = {};
    }
    if (!snap.proficiencies.druid_staff) {
      snap.proficiencies.druid_staff = { level: 0, currentExp: 0 };
    }
    if (!snap.proficiencies.perception) {
      snap.proficiencies.perception = { level: 0, currentExp: 0 };
    }
    if (snap.party && Array.isArray(snap.party)) {
      for (const member of snap.party) {
        if (!member.proficiencies) {
          member.proficiencies = {};
        }
        if (!member.proficiencies.druid_staff) {
          member.proficiencies.druid_staff = { level: 0, currentExp: 0 };
        }
        if (!member.proficiencies.perception) {
          member.proficiencies.perception = { level: 0, currentExp: 0 };
        }
        member.appearance = resolveAppearance(member.appearance, getAppearanceRoleForCharacterId(member.id));
        member.avatarTextureKey = getAppearanceTextureKey(member.appearance);
      }
    }

    this.snapshot = snap;
    this.partySnapshots = snap.party ? [...snap.party] : [];

    this.resources = {
      ...(snap.resources ?? {}),
      wood: snap.resources?.wood ?? 0,
      ore: (snap.resources as any)?.ore ?? 0
    };


    // One-time Save Migration: Food & Cooking V2
    if (!snap.migrations?.cookingV2) {
      const renameMap: Record<string, string> = {
        monster_meat: 'crypt_meat',
        wolf_meat: 'crypt_meat',
        raw_meat: 'crypt_meat',
        raw_fish: 'river_carp',
        vegetable: 'carrot',
        seeds: 'mixed_seeds'
      };

      // 1. Stockpile inventory map
      if (snap.inventory) {
        for (const [oldId, newId] of Object.entries(renameMap)) {
          if (snap.inventory[oldId]) {
            snap.inventory[newId] = (snap.inventory[newId] || 0) + snap.inventory[oldId];
            delete snap.inventory[oldId];
          }
        }
      }

      // 2. Stockpile food items: vegetable food becomes carrot items
      if (snap.foodItems && Array.isArray(snap.foodItems)) {
        let vegFoodCount = 0;
        snap.foodItems = snap.foodItems.filter(f => {
          if (f.id === 'vegetable') {
            vegFoodCount += (f.count || 1);
            return false;
          }
          return true;
        });
        if (vegFoodCount > 0 && snap.inventory) {
          snap.inventory['carrot'] = (snap.inventory['carrot'] || 0) + vegFoodCount;
        }
      }

      // 3. Party members' bags
      const partyList = [snap, ...(snap.party || [])];
      for (const member of partyList) {
        if (member.inventory) {
          for (const [oldId, newId] of Object.entries(renameMap)) {
            if (member.inventory[oldId]) {
              member.inventory[newId] = (member.inventory[newId] || 0) + member.inventory[oldId];
              delete member.inventory[oldId];
            }
          }
        }
        if (member.foodItems && Array.isArray(member.foodItems)) {
          let vegFoodCount = 0;
          member.foodItems = member.foodItems.filter(f => {
            if (f.id === 'vegetable') {
              vegFoodCount += (f.count || 1);
              return false;
            }
            return true;
          });
          if (vegFoodCount > 0 && member.inventory) {
            member.inventory['carrot'] = (member.inventory['carrot'] || 0) + vegFoodCount;
          }
        }
        const m = member as any;
        if (m.quickSlots && Array.isArray(m.quickSlots)) {
          for (let i = 0; i < m.quickSlots.length; i++) {
            const slotItem = m.quickSlots[i];
            if (slotItem && (renameMap as Record<string, string>)[slotItem]) {
              m.quickSlots[i] = (renameMap as Record<string, string>)[slotItem];
            }
          }
        }
      }

      // 4. Quick slots at root
      if (snap.quickSlots && Array.isArray(snap.quickSlots)) {
        for (let i = 0; i < snap.quickSlots.length; i++) {
          const slotItem = snap.quickSlots[i];
          if (slotItem && (renameMap as Record<string, string>)[slotItem]) {
            snap.quickSlots[i] = (renameMap as Record<string, string>)[slotItem];
          }
        }
      }

      // 5. Placed buildables: plots and seed makers
      if (snap.placedBuildables && Array.isArray(snap.placedBuildables)) {
        for (const b of snap.placedBuildables) {
          if (b.seedMakerData) {
            if (b.seedMakerData.inputItem === 'vegetable') {
              b.seedMakerData.inputItem = 'carrot';
            }
            if (b.seedMakerData.outputItem === 'seeds') {
              b.seedMakerData.outputItem = 'carrot_seed';
            }
          }
        }
      }

      // 6. Discoveries: herb_stew and beast_stew stay discovered
      if (!snap.discoveredCookingRecipes) {
        snap.discoveredCookingRecipes = [];
      }
      if (!snap.discoveredCookingRecipes.includes('herb_stew')) {
        snap.discoveredCookingRecipes.push('herb_stew');
      }
      if (!snap.discoveredCookingRecipes.includes('beast_stew')) {
        snap.discoveredCookingRecipes.push('beast_stew');
      }

      snap.migrations = snap.migrations || {};
      snap.migrations.cookingV2 = true;
      console.log('[GameState] 🍳 Save Migration applied: Food & Cooking V2.');
    }

    this.placedBuildables = snap.placedBuildables ? JSON.parse(JSON.stringify(snap.placedBuildables)) : [];
    this.researchPoints = snap.researchPoints ?? 0;
    this.unlockedBuildables = new Set(snap.unlockedBuildables ?? ['floor', 'wall', 'door', 'bed', 'research_station']);
    this.completedResearchIds = new Set(snap.completedResearchIds ?? []);

    // One-time migration for Fishing Research Gate:
    // If research_fishing is not completed, but any party member (leader or companion) has Fishing EXP > 0 or level > 0,
    // grant research_fishing retroactively to preserve pre-gate save access.
    if (!this.completedResearchIds.has('research_fishing')) {
      let hasPreGateFishing = false;
      const leaderFishingExp = (snap.proficiencies?.fishing?.currentExp ?? 0) + (snap.proficiencies?.fishing?.level ?? 0);
      if (leaderFishingExp > 0) {
        hasPreGateFishing = true;
      }
      if (!hasPreGateFishing && snap.party) {
        for (const companion of snap.party) {
          const compFishingExp = (companion.proficiencies?.fishing?.currentExp ?? 0) + (companion.proficiencies?.fishing?.level ?? 0);
          if (compFishingExp > 0) {
            hasPreGateFishing = true;
            break;
          }
        }
      }
      if (hasPreGateFishing) {
        this.completedResearchIds.add('research_fishing');
        if (this.snapshot) {
          this.snapshot.completedResearchIds = Array.from(this.completedResearchIds);
        }
        console.log('[GameState] 🎣 Migration applied: Existing party possesses Fishing progress (EXP > 0). Granted research_fishing retroactively.');
      }
    }

    this.inventory.clear();
    this.gearInstances.clear();
    if (snap.gearInstances) {
      for (const [k, v] of Object.entries(snap.gearInstances)) {
        this.gearInstances.set(k, { ...v });
      }
    }
    if (snap.activeClass && isCraftingClass(snap.activeClass)) {
      console.log(`[SaveMigration] Cleared crafting class '${snap.activeClass}' from leader activeClass`);
      snap.activeClass = null;
    }
    if (snap.party && Array.isArray(snap.party)) {
      for (const companion of snap.party) {
        if (companion.activeClass && isCraftingClass(companion.activeClass)) {
          console.log(`[SaveMigration] Cleared crafting class '${companion.activeClass}' from companion '${companion.name || companion.id}' activeClass`);
          companion.activeClass = null;
        }
      }
    }
    if (snap.inventory) {
      for (const [k, v] of Object.entries(snap.inventory)) {
        this.inventory.set(k, v);
      }
    }
    if (this.resources.wood > 0) {
      this.inventory.set('wood', this.resources.wood);
    }
    if (this.resources.ore > 0) {
      this.inventory.set('ore', this.resources.ore);
    }

    this.bookLearnedSkills = new Set(snap.bookLearnedSkills ?? []);
    this.discoveredCookingRecipes = new Set(snap.discoveredCookingRecipes ?? []);
    this.discoveredAlchemyRecipes = new Set(snap.discoveredAlchemyRecipes ?? ['bandage', 'antidote', 'energy_potion', 'escape_stone']);
    this.knownGearRecipes = new Set(snap.knownGearRecipes ?? []);
    this.lastDungeonFloorVisited = snap.lastDungeonFloorVisited ?? 0;
    this.encounteredEnemies = new Set(snap.encounteredEnemies ?? []);
    this.discoveredProficiencies = new Set(snap.discoveredProficiencies ?? []);
    this.discoveredStatusEffects = new Set(snap.discoveredStatusEffects ?? []);
    this.discoveredGatheringNodes = new Set(snap.discoveredGatheringNodes ?? []);

    this.tutorialStep = snap.tutorialStep ?? 0;
    this.tutorialStepId = snap.tutorialStepId;
    this.tutorialCompleted = snap.tutorialCompleted ?? false;
    this.tutorialDismissed = snap.tutorialDismissed ?? false;
    this.hasReceivedTutorialSupplyCrate = snap.hasReceivedTutorialSupplyCrate ?? false;

    this.currentGameDay = snap.currentGameDay ?? 1;
    this.dayProgressMs = snap.dayProgressMs ?? 0;
    this.foodItems = snap.foodItems ? [...snap.foodItems] : [];
    this.dungeonFloorCount = snap.dungeonFloorCount ?? 0;
    this.lifetimeDungeonFloorCount = snap.lifetimeDungeonFloorCount ?? 0;

    // Milestone: Environments Every 5 Floors & Area Boss Gates
    this.defeatedAreaBosses = new Set(snap.defeatedAreaBosses ?? []);
    // Old Save Migration: never lock a player out of depth they've already reached
    const deepestFloorReached = Math.max(this.lifetimeDungeonFloorCount, this.dungeonFloorCount);
    const bossGateFloors: Array<{ floor: number; bossId: string; name: string }> = [
      { floor: 5, bossId: 'bone_warden', name: 'Bone Warden' },
      { floor: 10, bossId: 'abyssal_colossus', name: 'Abyssal Colossus' },
      { floor: 15, bossId: 'magma_tyrant', name: 'Magma Tyrant' },
      { floor: 20, bossId: 'glacial_sovereign', name: 'Glacial Sovereign' }
    ];
    for (const gate of bossGateFloors) {
      if (deepestFloorReached > gate.floor && !this.defeatedAreaBosses.has(gate.bossId)) {
        this.defeatedAreaBosses.add(gate.bossId);
        console.log(`[GameState:Migration] 🔓 Auto-unlocked area boss gate for ${gate.name} (${gate.bossId}) because deepest floor reached is ${deepestFloorReached} > ${gate.floor}.`);
      }
    }

    if (snap.quickSlots !== undefined) {
      this.quickSlots = snap.quickSlots ? [...snap.quickSlots] : [null, null, null, null];
      while (this.quickSlots.length < 4) this.quickSlots.push(null);
    } else {
      // Existing saves start empty
      this.quickSlots = [null, null, null, null];
    }

    this.worldFlags = snap.worldFlags ? { ...snap.worldFlags } : {};
    this.grovePityCounter = typeof snap.grovePityCounter === 'number' ? Math.max(0, Math.floor(snap.grovePityCounter)) : 0;
    this.tamedAnimals = snap.tamedAnimals ? [...snap.tamedAnimals] : [];
    snap.worldFlags = { ...this.worldFlags };
    snap.grovePityCounter = this.grovePityCounter;

    this.gold = typeof snap.gold === 'number' ? Math.max(0, Math.floor(snap.gold)) : 0;
    if (snap.merchantVisit) {
      this.merchantVisitState = {
        placed: !!snap.merchantVisit.placed,
        present: !!snap.merchantVisit.present,
        nextArrivalDay: snap.merchantVisit.nextArrivalDay ?? 1,
        visitNumber: snap.merchantVisit.visitNumber ?? 0,
        stock: Array.isArray(snap.merchantVisit.stock) ? [...snap.merchantVisit.stock] : []
      };
    } else {
      this.merchantVisitState = {
        placed: false,
        present: false,
        nextArrivalDay: 1,
        visitNumber: 0,
        stock: []
      };
    }

    this.syncFoodInventory();
    this.isInitialized = true;
  }

  public clearSave(): boolean {
    try {
      const storage = this.getStorage();
      if (storage) {
        storage.removeItem(GameState.SAVE_STORAGE_KEY);
      }
      this.lastSaveError = null;
      console.log('%c[GameState] 🗑️ Saved game deleted from storage.', 'color: #f59e0b; font-weight: bold;');
      return true;
    } catch (err: any) {
      console.error('[GameState] ❌ Failed to clear save from disk:', err);
      return false;
    }
  }

  public resetToDefault(playerData?: PlayerData, startingKitId?: string, heroName?: string, heroAppearance?: Partial<CharacterAppearance>): void {
    this.snapshot = null;
    this.partySnapshots = [];
    this.isInitialized = false;
    this.resources = { wood: 100, ore: 0 };
    this.placedBuildables = [];
    this.researchPoints = 0;
    this.unlockedBuildables = new Set(['floor', 'wall', 'door', 'bed', 'research_station']);
    this.completedResearchIds = new Set();
    this.inventory.clear();
    this.gearInstances.clear();
    this.bookLearnedSkills = new Set();
    this.discoveredCookingRecipes = new Set();
    this.discoveredAlchemyRecipes = new Set(['bandage', 'antidote', 'energy_potion', 'escape_stone']);
    this.knownGearRecipes = new Set();
    this.lastDungeonFloorVisited = 0;
    this.encounteredEnemies = new Set();
    this.discoveredProficiencies = new Set();
    this.discoveredStatusEffects = new Set();
    this.discoveredGatheringNodes = new Set();
    this.defeatedAreaBosses = new Set();
    this.tutorialStep = 0;
    this.tutorialStepId = undefined;
    this.tutorialCompleted = false;
    this.tutorialDismissed = false;
    this.hasReceivedTutorialSupplyCrate = false;
    this.currentGameDay = 1;
    this.dayProgressMs = 0;
    this.foodItems = [];
    this.quickSlots = ['revive_potion', 'bandage', 'energy_potion', 'antidote'];
    this.worldFlags = {};
    this.grovePityCounter = 0;
    this.gold = 0;
    this.merchantVisitState = {
      placed: false,
      present: false,
      nextArrivalDay: 1,
      visitNumber: 0,
      stock: []
    };
    this.dungeonFloorCount = 0;
    this.lifetimeDungeonFloorCount = 0;
    this.lastSaveError = null;

    const data = playerData || DataLoader.getInstance().getPlayer();
    if (data) {
      this.initFromPlayerData(data, startingKitId, heroName, heroAppearance);
    }
  }

  /**
   * Non-destructive diagnostic audit of saved gear duplicates and stockpile consumables in localStorage.
   * Reports per-item counts across party personal bags, equipped slots, and shared stockpile.
   * Never mutates or strips items from the save.
   */
  public static auditSavedDuplicateGear(): {
    hasSave: boolean;
    duplicateGear: Array<{ itemId: string; name: string; type: 'weapon' | 'armor'; totalCount: number; locations: Record<string, number> }>;
    stockpileConsumables: Array<{ itemId: string; count: number }>;
    reportText: string;
  } {
    const storage = typeof window !== 'undefined' ? window.localStorage : (globalThis as any).localStorage;
    if (!storage) {
      return { hasSave: false, duplicateGear: [], stockpileConsumables: [], reportText: 'Storage unavailable.' };
    }
    const raw = storage.getItem(GameState.SAVE_STORAGE_KEY);
    if (!raw) {
      const msg = 'No save file found in storage (RPG_TRUE_GRIND_SAVE_V1 is empty).';
      console.log(`[Save Audit] ${msg}`);
      return { hasSave: false, duplicateGear: [], stockpileConsumables: [], reportText: msg };
    }

    try {
      const saveFile = JSON.parse(raw) as GameSaveFile;
      const snapshot = saveFile?.snapshot;
      if (!snapshot) {
        return { hasSave: false, duplicateGear: [], stockpileConsumables: [], reportText: 'Save file is missing snapshot.' };
      }

      const dataLoader = DataLoader.getInstance();
      const allWeapons = dataLoader.getAllWeapons();
      const allArmors = dataLoader.getAllArmors();
      const gearMap = new Map<string, { name: string; type: 'weapon' | 'armor' }>();
      for (const w of allWeapons) gearMap.set(w.id, { name: w.name, type: 'weapon' });
      for (const a of allArmors) gearMap.set(a.id, { name: a.name, type: 'armor' });

      const duplicateGear: Array<{ itemId: string; name: string; type: 'weapon' | 'armor'; totalCount: number; locations: Record<string, number> }> = [];

      for (const [id, def] of gearMap.entries()) {
        const locations: Record<string, number> = {};
        let total = 0;

        // Stockpile
        const inStockpile = snapshot.inventory?.[id] || 0;
        if (inStockpile > 0) {
          locations['Stockpile'] = inStockpile;
          total += inStockpile;
        }

        // Party members
        if (Array.isArray(snapshot.party)) {
          for (const m of snapshot.party) {
            const memberName = m.name || m.id;
            const inBag = m.inventory?.[id] || 0;
            if (inBag > 0) {
              locations[`${memberName} (Bag)`] = (locations[`${memberName} (Bag)`] || 0) + inBag;
              total += inBag;
            }
            let eqCount = 0;
            if (m.equippedWeaponId === id) eqCount++;
            if (m.offhandWeaponId === id) eqCount++;
            if (m.equippedHelmetId === id) eqCount++;
            if (m.equippedBodyArmorId === id) eqCount++;
            if (m.equippedNecklaceId === id) eqCount++;
            if (m.equippedRingId === id) eqCount++;
            if (m.equippedAccessoryId === id) eqCount++;
            if (eqCount > 0) {
              locations[`${memberName} (Equipped)`] = eqCount;
              total += eqCount;
            }
          }
        }

        if (total > 1) {
          duplicateGear.push({ itemId: id, name: def.name, type: def.type, totalCount: total, locations });
        }
      }

      // Stockpile consumables audit (Alchemy stackables)
      const consumableIds = ['bandage', 'antidote', 'energy_potion', 'mana_potion', 'bone_meal', 'revive_potion', 'escape_stone'];
      const stockpileConsumables: Array<{ itemId: string; count: number }> = [];
      for (const cid of consumableIds) {
        const count = snapshot.inventory?.[cid] || 0;
        if (count > 0) {
          stockpileConsumables.push({ itemId: cid, count });
        }
      }

      let reportText = `=== Save Duplicate Gear & Stockpile Consumables Audit ===\n`;
      reportText += `Saved at: ${new Date(saveFile.savedAt).toISOString()} | Day: ${snapshot.currentGameDay}\n`;
      reportText += `Duplicate Gear items detected: ${duplicateGear.length}\n`;
      for (const g of duplicateGear) {
        reportText += `  - ${g.name} (${g.itemId}): Total ${g.totalCount} copies [${Object.entries(g.locations).map(([loc, cnt]) => `${loc}: ${cnt}`).join(', ')}]\n`;
      }
      reportText += `Stockpile Alchemy Consumables:\n`;
      for (const c of stockpileConsumables) {
        reportText += `  - ${c.itemId}: ${c.count} in stockpile\n`;
      }
      console.log(reportText);

      return { hasSave: true, duplicateGear, stockpileConsumables, reportText };
    } catch (err: any) {
      return { hasSave: false, duplicateGear: [], stockpileConsumables: [], reportText: `Error parsing save: ${err?.message}` };
    }
  }
}

if (typeof window !== 'undefined') {
  (window as any).__auditSavedDuplicateGear = () => GameState.auditSavedDuplicateGear();
}
