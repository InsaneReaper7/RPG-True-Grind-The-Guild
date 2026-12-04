import type {
  CropDef,
  CropsConfig,
  CookingConfig,
  PlayerData,
  WeaponsData,
  ClassesData,
  EnemiesData,
  SkillsData,
  StatusEffectsData,
  WeaponDef,
  EnemyDef,
  SkillDef,
  StatusEffectDef,
  BuildableDef,
  BuildablesData,
  RoomRuleDef,
  RoomsData,
  HiddenSkillDef,
  HiddenSkillsData,
  SkillBookDef,
  SkillBooksData,
  ResearchNodeDef,
  ResearchTreeData,
  AlchemyRecipeDef,
  AlchemyRecipesData,
  CookingRecipeDef,
  CookingRecipesData,
  BlacksmithRecipeDef,
  BlacksmithRecipesData,
  ArmorDef,
  ArmorsData,
  ArmorSlot,
  ArmorsmithRecipeDef,
  ArmorsmithRecipesData,
  TailoringRecipeDef,
  TailoringRecipesData,
  JewelcraftingRecipeDef,
  JewelcraftingRecipesData,
  CampConfig,
  PuzzleConfig,
  BowyerRecipeDef,
  BowyerRecipesData,
  WoodworkingRecipeDef,
  WoodworkingRecipesData,
  StonemasonRecipeDef,
  StonemasonRecipesData,
  FoodDef,
  FoodsData,
  MoodTierDef,
  MoodEffectsData,
  DungeonConfig,
  GatheringNodesConfig,
  GatheringNodeDef,
  StartingKitDef,
  DungeonRegionDef,
  ItemDef,
  ItemsData,
  RecruitDef,
  RecruitsData,
  CraftingConfigData,
  IntroNarrativeData,
  EnchantingRecipeDef,
  EnchantingRecipesData,
  StatGainsData,
  CraftingRanksData,
  LuckConfig,
  AlchemyConfig,
  ThrowingConfig,
  GearRarityData,
  GearRarityTierDef,
  TamingConfig,
  HusbandryConfig,
  BeastCompanionConfig,
  MerchantConfig,
  MerchantStockData,
  MerchantStockEntry,
  AppearanceData,
  ClockConfig
} from '../types/game.ts';
import { HiddenSkillSystem } from '../systems/HiddenSkillSystem.ts';
import { resolveGearStats, getBaseItemId, isCraftingClass, resolvePartyGearSource, getPartyGearOwnership, canEquipBowDaggerSidearm, getRarityDisplay } from './gearResolver.ts';

export { resolveGearStats, getBaseItemId, isCraftingClass, resolvePartyGearSource, getPartyGearOwnership, canEquipBowDaggerSidearm, getRarityDisplay };

export class DataLoader {
  private static instance: DataLoader;
  private playerData!: PlayerData;
  private weaponsData!: WeaponsData;
  private classesData!: ClassesData;
  private enemiesData!: EnemiesData;
  private skillsData!: SkillsData;
  private statusEffectsData!: StatusEffectsData;
  private buildablesData!: BuildablesData;
  private roomsData!: RoomsData;
  private hiddenSkillsData!: HiddenSkillsData;
  private skillBooksData!: SkillBooksData;
  private researchTreeData!: ResearchTreeData;
  private alchemyRecipesData!: AlchemyRecipesData;
  private cookingRecipesData!: CookingRecipesData;
  private blacksmithRecipesData!: BlacksmithRecipesData;
  private bowyerRecipesData!: BowyerRecipesData;
  private armorsData!: ArmorsData;
  private armorsmithRecipesData!: ArmorsmithRecipesData;
  private foodsData!: FoodsData;
  private moodEffectsData!: MoodEffectsData;
  private dungeonConfig!: DungeonConfig;
  private gatheringNodesConfig!: GatheringNodesConfig;
  private itemsData!: ItemsData;
  private recruitsData!: RecruitsData;
  private craftingConfigData?: CraftingConfigData;
  private introNarrativeData?: IntroNarrativeData;
  private appearanceData?: AppearanceData;
  private clockConfigData?: ClockConfig;
  private enchantingRecipesData?: EnchantingRecipesData;
  private statGainsData?: StatGainsData;
  private cropsConfig?: CropsConfig;
  private cookingConfigData?: CookingConfig;
  private campConfigData?: CampConfig;
  private puzzleConfigData?: PuzzleConfig;
  private craftingRanksData?: CraftingRanksData;
  private luckConfigData?: LuckConfig;
  private woodworkingRecipesData?: WoodworkingRecipesData;
  private stonemasonRecipesData?: StonemasonRecipesData;
  private alchemyConfigData?: AlchemyConfig;
  private throwingConfigData?: ThrowingConfig;
  private gearRarityData?: GearRarityData;
  private tamingConfigData?: TamingConfig;
  private husbandryConfigData?: HusbandryConfig;
  private beastCompanionConfigData?: BeastCompanionConfig;
  private merchantConfigData?: MerchantConfig;
  private merchantStockData?: MerchantStockData;
  private tailoringRecipesData?: TailoringRecipesData;
  private jewelcraftingRecipesData?: JewelcraftingRecipesData;

  private constructor() {}

  public static getInstance(): DataLoader {
    if (!DataLoader.instance) {
      DataLoader.instance = new DataLoader();
    }
    return DataLoader.instance;
  }

  public async loadAll(): Promise<void> {
    const [player, weapons, classes, enemies, skills, statusEffects, buildables, rooms, hiddenSkills, skillBooks, researchTree, alchemyRecipes, cookingRecipes, blacksmithRecipes, bowyerRecipes, armors, armorsmithRecipes, foods, moodEffects, dungeon, gathering, items, recruits, craftingConfig, introNarrative, enchantingRecipes, statGains, crops, cookingConfig, campConfig, craftingRanks, luckConfig, woodworkingRecipes, stonemasonRecipes, alchemyConfig, throwingConfig, gearRarity, tamingConfig, husbandryConfig, beastCompanionConfig, merchantConfig, merchantStock, tailoringRecipes, jewelcraftingRecipes, puzzleConfig, appearance, clockConfig] = await Promise.all([
      fetch('/data/player.json').then((res) => res.json()),
      fetch('/data/weapons.json').then((res) => res.json()),
      fetch('/data/classes.json').then((res) => res.json()),
      fetch('/data/enemies.json').then((res) => res.json()),
      fetch('/data/skills.json').then((res) => res.json()),
      fetch('/data/statusEffects.json').then((res) => res.json()),
      fetch('/data/buildables.json').then((res) => res.json()),
      fetch('/data/rooms.json').then((res) => res.json()),
      fetch('/data/hiddenSkills.json').then((res) => res.json()),
      fetch('/data/skillBooks.json').then((res) => res.json()),
      fetch('/data/researchTree.json').then((res) => res.json()),
      fetch('/data/alchemyRecipes.json').then((res) => res.json()),
      fetch('/data/cookingRecipes.json').then((res) => res.json()),
      fetch('/data/blacksmithRecipes.json').then((res) => res.json()),
      fetch('/data/bowyerRecipes.json').then((res) => res.json()),
      fetch('/data/armors.json').then((res) => res.json()),
      fetch('/data/armorsmithRecipes.json').then((res) => res.json()),
      fetch('/data/food.json').then((res) => res.json()),
      fetch('/data/moodEffects.json').then((res) => res.json()),
      fetch('/data/dungeonConfig.json').then((res) => res.json()).catch(() => null),
      fetch('/data/gatheringNodes.json').then((res) => res.json()).catch(() => null),
      fetch('/data/items.json').then((res) => res.json()).catch(() => null),
      fetch('/data/recruits.json').then((res) => res.json()).catch(() => null),
      fetch('/data/craftingConfig.json').then((res) => res.json()).catch(() => null),
      fetch('/data/introNarrative.json').then((res) => res.json()).catch(() => null),
      fetch('/data/enchantingRecipes.json').then((res) => res.json()).catch(() => null),
      fetch('/data/statGains.json').then((res) => res.json()).catch(() => null),
      fetch('/data/crops.json').then((res) => res.json()).catch(() => null),
      fetch('/data/cookingConfig.json').then((res) => res.json()).catch(() => null),
      fetch('/data/campConfig.json').then((res) => res.json()).catch(() => null),
      fetch('/data/craftingRanks.json').then((res) => res.json()).catch(() => null),
      fetch('/data/luckConfig.json').then((res) => res.json()).catch(() => null),
      fetch('/data/woodworkingRecipes.json').then((res) => res.json()).catch(() => null),
      fetch('/data/stonemasonRecipes.json').then((res) => res.json()).catch(() => null),
      fetch('/data/alchemyConfig.json').then((res) => res.json()).catch(() => null),
      fetch('/data/throwingConfig.json').then((res) => res.json()).catch(() => null),
      fetch('/data/gearRarity.json').then((res) => res.json()).catch(() => null),
      fetch('/data/tamingConfig.json').then((res) => res.json()).catch(() => null),
      fetch('/data/husbandryConfig.json').then((res) => res.json()).catch(() => null),
      fetch('/data/beastCompanionConfig.json').then((res) => res.json()).catch(() => null),
      fetch('/data/merchantConfig.json').then((res) => res.json()).catch(() => null),
      fetch('/data/merchantStock.json').then((res) => res.json()).catch(() => null),
      fetch('/data/tailoringRecipes.json').then((res) => res.json()).catch(() => null),
      fetch('/data/jewelcraftingRecipes.json').then((res) => res.json()).catch(() => null),
      fetch('/data/puzzleConfig.json').then((res) => res.json()).catch(() => null),
      fetch('/data/appearance.json').then((res) => res.json()).catch(() => null),
      fetch('/data/clockConfig.json').then((res) => res.json()).catch(() => null)
    ]);

    this.playerData = player as PlayerData;
    this.weaponsData = weapons as WeaponsData;
    this.classesData = classes as ClassesData;
    this.enemiesData = enemies as EnemiesData;
    this.skillsData = skills as SkillsData;
    this.statusEffectsData = statusEffects as StatusEffectsData;
    this.buildablesData = buildables as BuildablesData;
    this.roomsData = rooms as RoomsData;
    this.hiddenSkillsData = hiddenSkills as HiddenSkillsData;
    this.skillBooksData = skillBooks as SkillBooksData;
    this.researchTreeData = researchTree as ResearchTreeData;
    this.alchemyRecipesData = alchemyRecipes as AlchemyRecipesData;
    this.cookingRecipesData = cookingRecipes as CookingRecipesData;
    this.blacksmithRecipesData = blacksmithRecipes as BlacksmithRecipesData;
    this.bowyerRecipesData = bowyerRecipes as BowyerRecipesData;
    this.armorsData = armors as ArmorsData;
    this.armorsmithRecipesData = armorsmithRecipes as ArmorsmithRecipesData;
    this.foodsData = foods as FoodsData;
    this.moodEffectsData = moodEffects as MoodEffectsData;
    this.itemsData = (items as ItemsData) || { items: [] };
    if (statGains) {
      this.statGainsData = statGains as StatGainsData;
    }
    if (crops) {
      this.cropsConfig = crops as CropsConfig;
    }
    if (cookingConfig) {
      this.cookingConfigData = cookingConfig as CookingConfig;
    }
    this.recruitsData = (recruits as RecruitsData) || {
      fourth_member: {
        name: 'Barris',
        avatarKey: 'companion-avatar',
        avatarIcon: '🪄',
        equippedWeaponId: 'healing_staff',
        introLine: 'Too invested in research to be useful at HQ, but eager to study the dungeon frontline.',
        quote: 'Barris has arrived from Guild HQ equipped with a Healing Staff. Our four-member expedition is complete!'
      }
    };
    if (campConfig) {
      this.campConfigData = campConfig as CampConfig;
    }
    if (craftingRanks) {
      this.craftingRanksData = craftingRanks as CraftingRanksData;
    }
    if (luckConfig) {
      this.luckConfigData = luckConfig as LuckConfig;
    }
    if (puzzleConfig) {
      this.puzzleConfigData = puzzleConfig as PuzzleConfig;
    }
    if (alchemyConfig) {
      this.alchemyConfigData = alchemyConfig as AlchemyConfig;
    }
    if (throwingConfig) {
      this.throwingConfigData = throwingConfig as ThrowingConfig;
    }
    if (gearRarity) {
      this.gearRarityData = gearRarity as GearRarityData;
    }
    if (tamingConfig) {
      this.tamingConfigData = tamingConfig as TamingConfig;
    }
    if (husbandryConfig) {
      this.husbandryConfigData = husbandryConfig as HusbandryConfig;
    }
    if (beastCompanionConfig) {
      this.beastCompanionConfigData = beastCompanionConfig as BeastCompanionConfig;
    }
    if (merchantConfig) {
      this.merchantConfigData = merchantConfig as MerchantConfig;
    }
    if (merchantStock) {
      this.merchantStockData = merchantStock as MerchantStockData;
    }
    if (tailoringRecipes) {
      this.tailoringRecipesData = tailoringRecipes as TailoringRecipesData;
    }
    if (jewelcraftingRecipes) {
      this.jewelcraftingRecipesData = jewelcraftingRecipes as JewelcraftingRecipesData;
    }
    if (craftingConfig) {
      this.craftingConfigData = craftingConfig as CraftingConfigData;
    }
    if (introNarrative) {
      this.introNarrativeData = introNarrative as IntroNarrativeData;
    }
    if (appearance) {
      this.appearanceData = appearance as AppearanceData;
    }
    if (clockConfig) {
      this.clockConfigData = clockConfig as ClockConfig;
    }
    if (enchantingRecipes) {
      this.enchantingRecipesData = enchantingRecipes as EnchantingRecipesData;
    }
    if (woodworkingRecipes) {
      this.woodworkingRecipesData = woodworkingRecipes as WoodworkingRecipesData;
    }
    if (stonemasonRecipes) {
      this.stonemasonRecipesData = stonemasonRecipes as StonemasonRecipesData;
    }
    if (dungeon) {
      this.dungeonConfig = dungeon as DungeonConfig;
    }
    if (gathering) {
      this.gatheringNodesConfig = gathering as GatheringNodesConfig;
    } else {
      this.gatheringNodesConfig = {
        defaultChannelDurationMs: 2500,
        interruptOnDamage: true,
        debugRespawnTimeMs: 15000,
        nodes: {
          foraging_bush: {
            id: 'foraging_bush',
            name: 'Wild Herbs',
            skillId: 'foraging',
            resourceId: 'wild_herbs',
            yieldCount: 1,
            expGranted: 15,
            channelDurationMs: 2500,
            respawnTimeMs: 15000,
            textureKey: 'foraging-bush',
            textureDepletedKey: 'foraging-bush-depleted',
            label: 'Wild Herbs',
            depletedLabel: 'Stripped',
            color: '#34d399',
            actionVerb: 'Foraging'
          },
          woodcutting_tree: {
            id: 'woodcutting_tree',
            name: 'Tree',
            skillId: 'woodcutting',
            resourceId: 'wood',
            yieldCount: 2,
            expGranted: 15,
            channelDurationMs: 2500,
            respawnTimeMs: 15000,
            textureKey: 'woodcutting-tree',
            textureDepletedKey: 'woodcutting-tree-depleted',
            label: 'Tree',
            depletedLabel: 'Stump',
            color: '#f59e0b',
            actionVerb: 'Logging'
          },
          mining_rock: {
            id: 'mining_rock',
            name: 'Rock Vein',
            skillId: 'mining',
            resourceId: 'ore',
            yieldCount: 1,
            expGranted: 15,
            channelDurationMs: 2500,
            respawnTimeMs: 15000,
            textureKey: 'mining-rock',
            textureDepletedKey: 'mining-rock-depleted',
            label: 'Rock Vein',
            depletedLabel: 'Depleted',
            color: '#94a3b8',
            actionVerb: 'Mining'
          },
          dig_spot: {
            id: 'dig_spot',
            name: 'Dig Spot',
            skillId: 'digging',
            resourceId: 'dirt',
            yieldCount: 1,
            expGranted: 15,
            channelDurationMs: 2500,
            respawnTimeMs: 15000,
            textureKey: 'dig-spot',
            textureDepletedKey: 'dig-spot-depleted',
            label: 'Dig Spot',
            depletedLabel: 'Excavated',
            color: '#b45309',
            actionVerb: 'Digging',
            lootTable: [
              { itemId: 'dirt', name: 'Dirt', weight: 35, count: 1 },
              { itemId: 'clay', name: 'Clay', weight: 30, count: 1 },
              { itemId: 'seeds', name: 'Seeds', weight: 20, count: 1 },
              { itemId: 'locked_box', name: 'Locked Box', weight: 15, count: 1 }
            ]
          },
          fishing_spot: {
            id: 'fishing_spot',
            name: 'Fishing Spot',
            skillId: 'fishing',
            resourceId: 'raw_fish',
            yieldCount: 1,
            expGranted: 15,
            channelDurationMs: 2500,
            respawnTimeMs: 15000,
            textureKey: 'fishing-spot',
            textureDepletedKey: 'fishing-spot-depleted',
            label: 'Fishing Spot',
            depletedLabel: 'Fished Out',
            color: '#38bdf8',
            actionVerb: 'Fishing',
            requiredToolItemId: 'fishing_rod',
            lootTable: [
              { itemId: 'raw_fish', name: 'Raw Fish', weight: 70, count: 1 },
              { itemId: 'aquatic_reagent', name: 'Aquatic Reagent', weight: 30, count: 1 }
            ]
          }
        }
      };
    }

    if (this.hiddenSkillsData?.hiddenSkills) {
      HiddenSkillSystem.getInstance().registerSkillDefs(this.hiddenSkillsData.hiddenSkills);
    }
  }

  public static readonly DEFAULT_REGIONS: DungeonRegionDef[] = [
    {
      id: 'ancient_crypts',
      name: 'Ancient Crypts',
      minFloor: 1,
      maxFloor: 5,
      walkableTexture: 'tile-walkable',
      obstacleTexture: 'tile-obstacle',
      waterTexture: 'tile-water',
      accentColor: '#a78bfa',
      tagline: 'The Upper Stone Chambers',
      bossEnemyId: 'bone_warden',
      depthScalingOffset: 0
    },
    {
      id: 'abyssal_depths',
      name: 'Abyssal Depths',
      minFloor: 6,
      maxFloor: 10,
      walkableTexture: 'tile-abyssal-walkable',
      obstacleTexture: 'tile-abyssal-obstacle',
      waterTexture: 'tile-abyssal-water',
      accentColor: '#c084fc',
      tagline: 'The Deep Void Stratum',
      bossEnemyId: 'abyssal_colossus',
      depthScalingOffset: 0
    },
    {
      id: 'infernal_caldera',
      name: 'Infernal Caldera',
      minFloor: 11,
      maxFloor: 15,
      walkableTexture: 'tile-caldera-walkable',
      obstacleTexture: 'tile-caldera-obstacle',
      waterTexture: 'tile-caldera-water',
      accentColor: '#f97316',
      tagline: 'The Scorched Subterranean Core',
      bossEnemyId: 'magma_tyrant',
      depthScalingOffset: 5
    },
    {
      id: 'glacial_caverns',
      name: 'Glacial Caverns',
      minFloor: 16,
      walkableTexture: 'tile-glacial-walkable',
      obstacleTexture: 'tile-glacial-obstacle',
      waterTexture: 'tile-glacial-water',
      accentColor: '#06b6d4',
      tagline: 'The Sub-Zero Crystalline Depths',
      bossEnemyId: 'glacial_sovereign',
      depthScalingOffset: 10
    }
  ];

  public static readonly DEFAULT_GEAR_RARITY: GearRarityData = {
    duplicateScrollExp: 50,
    rarities: [
      { id: 'common', name: 'Common', colour: '#e5e7eb', statMultiplier: 1.0, ingredientMultiplier: 1.0, levelOffset: 0 },
      { id: 'uncommon', name: 'Uncommon', colour: '#22c55e', statMultiplier: 1.10, ingredientMultiplier: 1.5, levelOffset: 2 },
      { id: 'rare', name: 'Rare', colour: '#3b82f6', statMultiplier: 1.20, ingredientMultiplier: 2.0, levelOffset: 4 },
      { id: 'very_rare', name: 'Very Rare', colour: '#a855f7', statMultiplier: 1.30, ingredientMultiplier: 2.5, levelOffset: 6 },
      { id: 'mythical', name: 'Mythical', colour: '#f97316', statMultiplier: 1.45, ingredientMultiplier: 3.0, levelOffset: 10 },
      { id: 'legendary', name: 'Legendary', colour: '#facc15', statMultiplier: 1.60, ingredientMultiplier: 3.5, levelOffset: 14 }
    ],
    bandByRegion: {
      ancient_crypts: 1,
      abyssal_depths: 2,
      infernal_caldera: 3,
      glacial_caverns: 4
    },
    drops: {
      commonKill: { rarity: 'uncommon', chance: 0.005 },
      eliteEpicKill: { rarity: 'rare', chance: 0.05 },
      bossKill: { rarity: 'very_rare', chance: 0.15 },
      lockedBox: [
        { rarity: 'uncommon', chance: 0.08 },
        { rarity: 'rare', chance: 0.03 }
      ],
      enemySpecific: [
        { enemyId: 'magma_tyrant', rarity: 'mythical', chance: 0.03 },
        { enemyId: 'glacial_sovereign', rarity: 'mythical', chance: 0.05 },
        { enemyId: 'glacial_sovereign', rarity: 'legendary', chance: 0.01 }
      ]
    }
  };

  public getGearRarityData(): GearRarityData {
    return this.gearRarityData || DataLoader.DEFAULT_GEAR_RARITY;
  }

  public setGearRarityData(data: GearRarityData): void {
    this.gearRarityData = data;
  }

  public getGearRarity(id?: string): GearRarityTierDef | undefined {
    const data = this.getGearRarityData();
    const targetId = id || 'common';
    return data.rarities.find((r) => r.id === targetId);
  }

  public getAllGearRarities(): GearRarityTierDef[] {
    return this.getGearRarityData().rarities;
  }

  public getBandForRegion(regionId: string): number {
    const data = this.getGearRarityData();
    return data.bandByRegion[regionId] ?? 1;
  }

  public getBandForFloor(floorNumber: number): number {
    const region = this.getRegionForFloor(floorNumber);
    return this.getBandForRegion(region.id);
  }

  public getGearPiecesForRarity(rarity: string, band?: number): (WeaponDef | ArmorDef)[] {
    const weapons = this.getAllWeapons();
    const armors = this.getAllArmors();
    const allGear: (WeaponDef | ArmorDef)[] = [...weapons, ...armors].filter((g) => !g.merchantExclusive);
    if (rarity === 'mythical' || rarity === 'legendary') {
      return allGear.filter((g) => g.rarity === rarity);
    }
    return allGear.filter((g) => g.rarity === rarity && g.band === band);
  }

  public getRegionForFloor(floorNumber: number): DungeonRegionDef {
    const config = this.getDungeonConfig();
    const regions = config.regions && config.regions.length > 0 ? config.regions : DataLoader.DEFAULT_REGIONS;
    const match = regions.find((r) => {
      const min = r.minFloor ?? 1;
      const max = r.maxFloor ?? Infinity;
      return floorNumber >= min && floorNumber <= max;
    });
    return match || regions[0] || DataLoader.DEFAULT_REGIONS[0];
  }

  public getDungeonConfig(): DungeonConfig {
    return (
      this.dungeonConfig || {
        mapWidth: 48,
        mapHeight: 48,
        tileSize: 32,
        roomCount: { min: 5, max: 7 },
        roomSize: { minWidth: 7, maxWidth: 12, minHeight: 7, maxHeight: 12 },
        corridorWidth: 2,
        water: {
          enabled: true,
          chancePerEligibleRoom: 0.6,
          eligibleRoomTypes: ['gathering', 'light_combat'],
          minPoolSize: 2,
          maxPoolSize: 5
        },
        roomTypes: {
          gathering: { weight: 25, bushesRange: [2, 4], enemiesRange: [0, 0] },
          light_combat: { weight: 45, bushesRange: [1, 3], enemiesRange: [1, 2] },
          heavy_combat: { weight: 30, bushesRange: [2, 5], enemiesRange: [3, 5] }
        },
        enemyPool: ['wolf', 'goblin', 'skeleton', 'undead']
      }
    );
  }

  public setDungeonConfig(config: DungeonConfig): void {
    this.dungeonConfig = config;
  }

  public getRoomsData(): RoomsData {
    return this.roomsData;
  }

  public getRoomRules(): RoomRuleDef[] {
    return this.roomsData?.rules ?? [];
  }

  public getBuildablesData(): BuildablesData {
    return this.buildablesData;
  }

  public getBuildables(): BuildableDef[] {
    return this.buildablesData.buildables;
  }

  public getBuildable(id: string): BuildableDef | undefined {
    return this.buildablesData.buildables.find((b) => b.id === id);
  }

  public getPlayer(): PlayerData {
    return this.playerData;
  }

  public getOutOfCombatRegenMultiplier(): number {
    return this.playerData?.outOfCombatRegenMultiplier ?? 2.0;
  }

  public getStatGainsData(): StatGainsData {
    if (this.statGainsData) {
      return this.statGainsData;
    }
    // Node.js direct filesystem fallback for headless test runners
    try {
      if (typeof process !== 'undefined' && process.versions?.node) {
        const fsModule = (globalThis as any).fs || (typeof require !== 'undefined' ? require('node:fs') : undefined);
        if (fsModule && fsModule.existsSync('data/statGains.json')) {
          this.statGainsData = JSON.parse(fsModule.readFileSync('data/statGains.json', 'utf8'));
          return this.statGainsData!;
        }
      }
    } catch { /* fallback to default structure */ }

    return {
      categories: {
        weapon: { maxHpPerLevel: 0.5, maxEnergyPerLevel: 0.0, inCombatEnergyRegenPerLevel: 0.005 },
        magic: { maxHpPerLevel: 0.0, maxEnergyPerLevel: 0.5, inCombatEnergyRegenPerLevel: 0.02 },
        profession: { maxHpPerLevel: 0.1, maxEnergyPerLevel: 0.1, inCombatEnergyRegenPerLevel: 0.0 },
        classLevel: { maxHpPerLevel: 0.2, maxEnergyPerLevel: 0.0, inCombatEnergyRegenPerLevel: 0.002 }
      },
      criticalHpMultiplier: 0.5,
      assignments: {
        short_swords: 'weapon', longswords: 'weapon', greatswords: 'weapon', katana: 'weapon',
        daggers: 'weapon', mace: 'weapon', spears: 'weapon', bows: 'weapon', crossbows: 'weapon',
        throwing_weapons: 'weapon', staff: 'weapon', druid_staff: 'weapon', fist: 'weapon', shields: 'weapon',
        healing_magic: 'magic', fire_magic: 'magic', lightning_magic: 'magic', ice_magic: 'magic',
        holy_magic: 'magic', dark_magic: 'magic', arcane_magic: 'magic', water_magic: 'magic',
        earth_magic: 'magic', nature_magic: 'magic', wind_magic: 'magic',
        construction: 'profession', alchemy: 'profession', cooking: 'profession', blacksmithing: 'profession',
        foraging: 'profession', woodcutting: 'profession', mining: 'profession', armorsmithing: 'profession',
        digging: 'profession', perception: 'profession', skinning: 'profession', butchering: 'profession',
        bowyer: 'profession', lockpicking: 'profession', gardening: 'profession', fishing: 'profession',
        enchanting: 'profession',
        evasion: 'excluded', parry: 'excluded', block: 'excluded', counterattack: 'excluded',
        resilience: 'excluded', health_regen: 'excluded', mana_regen: 'excluded', energy_regen: 'excluded',
        iron_back: 'excluded', poison_resistance: 'excluded', dual_wielding: 'excluded',
        light_armor: 'excluded', medium_armor: 'excluded', heavy_armor: 'excluded'
      }
    };
  }

  public setStatGainsData(data: StatGainsData): void {
    this.statGainsData = data;
  }

  public getWeaponsData(): WeaponsData {
    return this.weaponsData;
  }

  public getRawWeapon(id: string): WeaponDef | undefined {
    const found = this.weaponsData?.weapons?.find((w) => w.id === id);
    if (found) return found;
    // Backward-compatibility fallback for legacy references to 'longswords'
    if (id === 'longswords') {
      return this.weaponsData?.weapons?.find((w) => w.id === 'longsword_2h');
    }
    if (id === 'spear' || id === 'spear_1h') {
      return this.weaponsData?.weapons?.find((w) => w.id === 'spears');
    }
    if (id === 'spear_2h') {
      return this.weaponsData?.weapons?.find((w) => w.id === 'spears_2h');
    }
    return undefined;
  }

  public getWeapon(id: string): WeaponDef | undefined {
    const resolved = resolveGearStats(id);
    if (resolved.weapon) return resolved.weapon;
    return this.getRawWeapon(id);
  }

  public getAllWeapons(): WeaponDef[] {
    return this.weaponsData?.weapons ?? [];
  }

  public getOneHandedMeleeWeaponIds(): string[] {
    if (!this.weaponsData?.weapons) {
      return ['short_swords', 'daggers', 'katana', 'mace', 'spears'];
    }
    return this.weaponsData.weapons
      .filter((w) => w.category === 'melee_1h' && !w.twoHanded)
      .map((w) => w.id);
  }

  public getMagicSchoolIds(): string[] {
    if (!this.weaponsData?.weapons) {
      return [
        'arcane_magic',
        'fire_magic',
        'water_magic',
        'ice_magic',
        'earth_magic',
        'nature_magic',
        'lightning_magic',
        'wind_magic',
        'healing_magic',
        'holy_magic',
        'dark_magic'
      ];
    }
    return this.weaponsData.weapons
      .filter((w) => w.category === 'magic')
      .map((w) => w.id);
  }

  public getClassesData(): ClassesData {
    return this.classesData;
  }

  public getClasses(): any[] {
    return this.classesData?.classes ?? [];
  }

  public getClass(id: string): any | undefined {
    return this.classesData?.classes?.find((c) => c.id === id);
  }

  public getEnemiesData(): EnemiesData {
    return this.enemiesData;
  }

  public getEnemy(id: string): EnemyDef | undefined {
    return this.enemiesData.enemies.find((e) => e.id === id);
  }

  public getSkillsData(): SkillsData {
    return this.skillsData;
  }

  public getSkills(): SkillDef[] {
    return this.skillsData?.skills ?? [];
  }

  public getSkill(id: string): SkillDef | undefined {
    return this.skillsData.skills.find((s) => s.id === id);
  }

  public getStatusEffectsData(): StatusEffectsData {
    return this.statusEffectsData;
  }

  public getStatusEffect(id: string): StatusEffectDef | undefined {
    return this.statusEffectsData.statusEffects.find((e) => e.id === id);
  }

  public getHiddenSkillsData(): HiddenSkillsData {
    return this.hiddenSkillsData;
  }

  public getHiddenSkills(): HiddenSkillDef[] {
    return this.hiddenSkillsData?.hiddenSkills ?? [];
  }

  public getHiddenSkill(id: string): HiddenSkillDef | undefined {
    return this.hiddenSkillsData?.hiddenSkills.find((s) => s.id === id);
  }

  public getTrainableStatDef(id: string): { id: string; name: string; description: string; tierEffects?: any[] } | undefined {
    const hidden = this.getHiddenSkill(id);
    if (hidden) return hidden;

    const weapon = this.getWeapon(id);
    if (weapon) {
      let description = `Proficiency with ${weapon.name.toLowerCase()} in melee and combat.`;
      if (weapon.proficiencyDescription) {
        description = weapon.proficiencyDescription;
      } else if (weapon.category === 'offhand') {
        description = 'Proficiency with shields to block and deflect incoming attacks.';
      } else if (weapon.id === 'healing_magic') {
        description = 'Proficiency with healing magic to restore health to injured allies.';
      } else if (weapon.id === 'fire_magic') {
        description = 'Proficiency with fire magic to incinerate enemies with ranged flames.';
      } else if (weapon.id === 'lightning_magic') {
        description = 'Proficiency with lightning magic to shock and chain arcs between enemies.';
      } else if (weapon.id === 'ice_magic') {
        description = 'Proficiency with ice magic to chill enemies and slow their movement.';
      } else if (weapon.id === 'holy_magic') {
        description = 'Proficiency with holy magic to punish the wicked and mend allies with radiant light.';
      } else if (weapon.id === 'dark_magic') {
        description = 'Proficiency with dark magic to enfeeble foes with weakening curses and destructive shadow.';
      } else if (weapon.id === 'arcane_magic') {
        description = 'Proficiency with arcane magic to siphon raw mana and unleash pure magical energy.';
      } else if (weapon.id === 'water_magic' || id === 'water_magic') {
        description = 'Proficiency with water magic. Unleashes tidal bolts that slow enemy movement by 20% and mend the most injured ally within range for 2 HP per hit. Cast through the Water Staff. Home Band: Band 2 (Abyssal Depths).';
      } else if (weapon.id === 'earth_magic' || id === 'earth_magic') {
        description = 'Proficiency with earth magic. Hurls heavy stone strikes with a 20% chance to stun foes for 2s, granting all party members Stoneskin (-10% damage taken for 4s, refreshed on cast). Cast through the Earth Staff. Home Band: Band 2 (Abyssal Depths).';
      } else if (weapon.id === 'nature_magic' || id === 'nature_magic') {
        description = 'Proficiency with nature magic. Discharges thorny bolts with a 30% chance to inflict a 6s decaying poison (2 dmg/tick) and grants Regrowth (1 HP/s HoT for 4s) to the most injured ally, limited to one active Regrowth per caster. Cast through the Nature Staff. Home Band: All dungeon bands & wilderness.';
      } else if (weapon.id === 'wind_magic' || id === 'wind_magic') {
        description = 'Proficiency with wind magic. Casts swift, low-cost cutting gales (1000ms, 14 EN) that pierce through up to 3 lined-up enemies within a 1-tile corridor. Cast through the Wind Staff. Home Band: Band 4 (Glacial Depths).';
      } else if (weapon.id === 'staff' || weapon.id.endsWith('_staff')) {
        description = 'Proficiency with two-handed staves in melee combat.';
      } else if (weapon.id === 'fist') {
        description = 'Unarmed combat technique. Deceptively humble beginnings that scale toward absurd punch power.';
      } else if (weapon.id === 'spears' || weapon.id === 'spears_2h' || id === 'spears') {
        description = 'Proficiency with spears and lances in melee combat.';
        return {
          id: 'spears',
          name: 'Spears',
          description
        };
      } else if (weapon.id === 'throwing_weapons' || id === 'throwing_weapons') {
        description = 'Proficiency with throwing weapons in ranged skirmish combat.';
        return {
          id: 'throwing_weapons',
          name: 'Throwing Weapons',
          description
        };
      } else if (weapon.id === 'crossbows' || id === 'crossbows') {
        description = 'Proficiency with mechanical crossbows and heavy arbalests in ranged combat.';
        return {
          id: 'crossbows',
          name: 'Crossbows',
          description
        };
      }
      return {
        id: weapon.id,
        name: weapon.name,
        description
      };
    }

    if (id === 'construction') {
      return {
        id: 'construction',
        name: 'Construction',
        description: 'Building, repairing, and upgrading outpost structures.'
      };
    }

    if (id === 'alchemy') {
      return {
        id: 'alchemy',
        name: 'Alchemy',
        description: 'Brewing remedies, potions, and crafting medicine.'
      };
    }

    if (id === 'dual_wielding') {
      return {
        id: 'dual_wielding',
        name: 'Dual Wielding',
        description: 'Wielding two one-handed melee weapons simultaneously in combat.'
      };
    }

    if (id === 'foraging') {
      return {
        id: 'foraging',
        name: 'Foraging',
        description: 'Gathering wild plants, herbs, and natural resources from dungeons and wilderness.'
      };
    }

    if (id === 'woodcutting') {
      return {
        id: 'woodcutting',
        name: 'Woodcutting',
        description: 'Felling trees and harvesting logs and timber in dungeons and wilderness.'
      };
    }

    if (id === 'mining') {
      return {
        id: 'mining',
        name: 'Mining',
        description: 'Quarrying stone, rock veins, and extracting raw ore from dungeons and caverns.'
      };
    }

    if (id === 'cooking') {
      return {
        id: 'cooking',
        name: 'Cooking',
        description: 'Preparing meals, discovering recipes, and crafting quality dishes at cooking stations.'
      };
    }

    if (id === 'blacksmithing') {
      return {
        id: 'blacksmithing',
        name: 'Blacksmithing',
        description: 'Smelting ore and forging weapons at the blacksmithing station.'
      };
    }

    if (id === 'armorsmithing') {
      return {
        id: 'armorsmithing',
        name: 'Armorsmithing',
        description: 'Crafting heavy and medium armor from hides and metal at the armorsmithing bench.'
      };
    }

    if (id === 'tailoring') {
      return {
        id: 'tailoring',
        name: 'Tailoring',
        description: 'Weaving silk and crafting light robes and hoods at the tailor\'s loom.'
      };
    }

    if (id === 'jewelcrafting') {
      return {
        id: 'jewelcrafting',
        name: 'Jewelcrafting',
        description: 'Cutting gems, setting rings, and crafting wondrous accessories at the jewelcrafting bench.'
      };
    }

    if (id === 'digging') {
      return {
        id: 'digging',
        name: 'Digging',
        description: 'Excavating earth and uncovering buried resources, soil, and curiosities in dungeons.'
      };
    }

    if (id === 'perception') {
      return {
        id: 'perception',
        name: 'Perception',
        description: 'Notice what others walk past: hidden caches, and later traps and secrets.'
      };
    }

    if (id === 'skinning') {
      return {
        id: 'skinning',
        name: 'Skinning',
        description: 'Harvesting pelts, hides, and fine silk from defeated animal creatures.'
      };
    }

    if (id === 'butchering') {
      return {
        id: 'butchering',
        name: 'Butchering',
        description: 'Carving usable meat and cuts from eligible defeated monster corpses.'
      };
    }

    if (id === 'bows') {
      return {
        id: 'bows',
        name: 'Bows',
        description: 'Archery proficiency, bow handling, and ranged accuracy.'
      };
    }

    if (id === 'bowyer') {
      return {
        id: 'bowyer',
        name: 'Bowyer',
        description: 'Guild bowcrafting, shaping seasoned staves, and crafting ranged weapons.'
      };
    }

    if (id === 'lockpicking') {
      return {
        id: 'lockpicking',
        name: 'Lockpicking',
        description: 'Bypassing locks, manipulating mechanical tumblers, and opening sealed containers.'
      };
    }

    if (id === 'gardening') {
      return {
        id: 'gardening',
        name: 'Gardening',
        description: 'Cultivating crops, tending planting plots, and extracting seeds at the outpost.'
      };
    }

    if (id === 'throwing_weapons') {
      return {
        id: 'throwing_weapons',
        name: 'Throwing Weapons',
        description: 'Proficiency with throwing weapons in ranged skirmish combat.'
      };
    }

    if (id === 'crossbows') {
      return {
        id: 'crossbows',
        name: 'Crossbows',
        description: 'Proficiency with mechanical crossbows and heavy arbalests in ranged combat.'
      };
    }

    if (id === 'light_armor') {
      return {
        id: 'light_armor',
        name: 'Light Armor',
        description: 'Proficiency with light garments, silk robes, and supple leather in combat.'
      };
    }

    if (id === 'medium_armor') {
      return {
        id: 'medium_armor',
        name: 'Medium Armor',
        description: 'Proficiency with reinforced hide, sturdy leather, and medium armor in combat.'
      };
    }

    if (id === 'heavy_armor') {
      return {
        id: 'heavy_armor',
        name: 'Heavy Armor',
        description: 'Proficiency with heavy plate, mail, and bulky armor in combat.'
      };
    }

    if (id === 'fishing') {
      return {
        id: 'fishing',
        name: 'Fishing',
        description: 'Harvesting raw fish and aquatic reagents from deep water pools in dungeons.'
      };
    }

    if (id === 'enchanting') {
      return {
        id: 'enchanting',
        name: 'Enchanting',
        description: 'Imbuing catalysts and shaping magical crystals into staves at the magical weapon station.'
      };
    }

    return {
      id,
      name: id.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' '),
      description: `Proficiency in ${id}.`
    };
  }

  public getCropsConfig(): CropsConfig | undefined {
    return this.cropsConfig;
  }

  public getCrop(seedId: string): CropDef | undefined {
    return this.cropsConfig?.crops?.[seedId];
  }

  /** Game clock settings (data/clockConfig.json). Real milliseconds per in-game day. */
  public getClockConfig(): ClockConfig {
    if (this.clockConfigData) {
      return this.clockConfigData;
    }
    try {
      if (typeof process !== 'undefined' && process.versions?.node) {
        const fsModule = (globalThis as any).fs || (typeof require !== 'undefined' ? require('node:fs') : undefined);
        if (fsModule && fsModule.existsSync('data/clockConfig.json')) {
          this.clockConfigData = JSON.parse(fsModule.readFileSync('data/clockConfig.json', 'utf8'));
          return this.clockConfigData!;
        }
      }
    } catch { /* fallback */ }
    return { dayDurationMs: 300000, debugDayDurationOptionsMs: [120000, 180000, 300000, 480000, 600000] };
  }

  public getCampConfig(): CampConfig {
    if (this.campConfigData) {
      return this.campConfigData;
    }
    try {
      if (typeof process !== 'undefined' && process.versions?.node) {
        const fsModule = (globalThis as any).fs || (typeof require !== 'undefined' ? require('node:fs') : undefined);
        if (fsModule && fsModule.existsSync('data/campConfig.json')) {
          this.campConfigData = JSON.parse(fsModule.readFileSync('data/campConfig.json', 'utf8'));
          return this.campConfigData!;
        }
      }
    } catch { /* fallback */ }

    return {
      setupCost: { wood: 5, wild_herbs: 2 },
      setupChannelMs: 5000,
      campRadiusTiles: 3,
      campRegenMultiplier: 2.0,
      respawnHpPercent: 0.5,
      minRestSecondsForBuff: 20,
      campRestedStatusId: 'camp_rested',
      classExp: { onSetup: 50, onBreakBuff: 25 },
      excludedRooms: ['boss', 'entrance', 'crystal'],
      perks: {
        perkMaxEffectiveLevel: 15,
        survivalistCostReductionPerLevel: 0.02,
        survivalistTimeReductionPerLevel: 0.02,
        trailblazerDurationBonusPerLevel: 0.04,
        wildernessWardenDetectionPpPerLevel: 1.0,
        wildernessWardenRadiusBonus: 1,
        wildernessWardenSenseDurationMs: 60000,
        grandSurvivalistCombatSetupAllowed: true,
        grandSurvivalistCostMultiplier: 2.0,
        grandSurvivalistChannelMs: 3000
      }
    };
  }

  public getCraftingRanks(): CraftingRanksData | undefined {
    if (this.craftingRanksData) {
      return this.craftingRanksData;
    }
    try {
      if (typeof process !== 'undefined' && process.versions?.node) {
        const fsModule = (globalThis as any).fs || (typeof require !== 'undefined' ? require('node:fs') : undefined);
        if (fsModule && fsModule.existsSync('data/craftingRanks.json')) {
          this.craftingRanksData = JSON.parse(fsModule.readFileSync('data/craftingRanks.json', 'utf8'));
          return this.craftingRanksData;
        }
      }
    } catch { /* fallback */ }
    return this.craftingRanksData;
  }
  public getLuckConfig(): LuckConfig {
    if (this.luckConfigData) {
      return this.luckConfigData;
    }
    try {
      if (typeof process !== 'undefined' && process.versions?.node) {
        const fsModule = (globalThis as any).fs || (typeof require !== 'undefined' ? require('node:fs') : undefined);
        if (fsModule && fsModule.existsSync('data/luckConfig.json')) {
          this.luckConfigData = JSON.parse(fsModule.readFileSync('data/luckConfig.json', 'utf8'));
          return this.luckConfigData!;
        }
      }
    } catch { /* fallback */ }
    return this.luckConfigData || {
      baseProcChance: 0.01,
      procChancePerLevel: 0.002,
      fortuneTriggerChance: 0.05,
      ladyFortuneExpPerLuckProc: 5,
      ladyFortuneExpPerFortuneTrigger: 50,
      fortunesFavorMultiplierPerPerk: 2.0,
      goldenTouchIngredientDropChancePerPerk: 1.0,
      jackpotExtraRollMultiplier: 2,
      fortunesShieldChancePerPerk: 0.5,
      fortunesShieldMaxChance: 0.075,
      critChanceBase: 0.01,
      critChancePerLevel: 0.002,
      critDamageBaseMultiplier: 1.5,
      critDamagePerLevelMultiplier: 0.005,
      lifeStealPerLevel: 0.001
    };
  }

  public getPuzzleConfig(): PuzzleConfig {
    if (this.puzzleConfigData) {
      return this.puzzleConfigData;
    }
    try {
      if (typeof process !== 'undefined' && process.versions?.node) {
        const fsModule = (globalThis as any).fs || (typeof require !== 'undefined' ? require('node:fs') : undefined);
        if (fsModule && fsModule.existsSync('data/puzzleConfig.json')) {
          this.puzzleConfigData = JSON.parse(fsModule.readFileSync('data/puzzleConfig.json', 'utf8'));
          return this.puzzleConfigData!;
        }
      }
    } catch { /* fallback */ }
    return {
      perceptionExpOnReveal: {
        secret_door: 15, lever: 10, locked_chest: 10, trap: 10,
        tile_puzzle: 10, rune_altar: 10, inscription: 10, cracked_wall: 15
      },
      lockpickExp: { doorSuccess: 40, chestSuccess: 35, lever: 20, disarm: 25, fail: 5 },
      vault: { minFloor: 3, chancePerFloor: 0.35, enemyMultiplier: 2, nodeMultiplier: 2, doorLockPenalty: 0.15 },
      chest: {
        minFloor: 2,
        maxPerFloor: 2,
        chancePerSlot: 0.5,
        tiers: {
          simple: { lockPenalty: 0, lootRolls: 1, expMultiplier: 1 },
          sturdy: { lockPenalty: 0.10, lootRolls: 2, expMultiplier: 1.5 },
          masterwork: { lockPenalty: 0.20, lootRolls: 3, expMultiplier: 2 }
        },
        tierWeightsByFloorBand: [
          { maxFloor: 5, simple: 70, sturdy: 25, masterwork: 5 },
          { maxFloor: 10, simple: 40, sturdy: 45, masterwork: 15 },
          { maxFloor: 9999, simple: 20, sturdy: 45, masterwork: 35 }
        ],
        trapChance: 0.3
      },
      trap: { disarmPenalty: 0.10, bladeDamagePercent: 0.15, bonusLootRolls: 1, types: ['poison', 'blade'] },
      tilePuzzle: { minFloor: 2, chancePerFloor: 0.25, minScrambledTiles: 4, solveExp: 40, lootRolls: 2, parBonusLootRolls: 1 },
      runeAltar: {
        minFloor: 4,
        chancePerFloor: 0.25,
        sequenceLengthByFloor: [
          { maxFloor: 5, length: 3 },
          { maxFloor: 10, length: 4 },
          { maxFloor: 9999, length: 5 }
        ],
        readExp: 10,
        solveExp: 45,
        lootRolls: 1,
        maxWrong: 3,
        lockoutMs: 30000,
        blessingStatusId: 'rune_blessing'
      },
      crackedWall: { minFloor: 2, chancePerFloor: 0.30, tunnelLengthMin: 3, tunnelLengthMax: 5, channelMs: 4000, miningExp: 30, alcoveNodeCount: 2 }
    };
  }


  public getCookingConfig(): CookingConfig {
    return this.cookingConfigData || {
      ingredientDropChance: 0.12,
      lostRecipeChanceByTier: { elite: 0.05, epic: 0.05, boss: 0.20 },
      peppercornSeedChance: 0.02,
      chefBonusRollFactor: 0.0035,
      herbRollChance: 0.08,
      saffronRollChance: 0.01,
      cinnamonRollChance: 0.05
    };
  }

  public getAlchemyConfig(): AlchemyConfig {
    if (this.alchemyConfigData) {
      return this.alchemyConfigData;
    }
    try {
      if (typeof process !== 'undefined' && process.versions?.node) {
        const fsModule = (globalThis as any).fs || (typeof require !== 'undefined' ? require('node:fs') : undefined);
        if (fsModule && fsModule.existsSync('data/alchemyConfig.json')) {
          this.alchemyConfigData = JSON.parse(fsModule.readFileSync('data/alchemyConfig.json', 'utf8'));
          return this.alchemyConfigData!;
        }
      }
    } catch { /* fallback */ }
    return this.alchemyConfigData || {
      coatings: {
        hitsPerApplication: 30,
        maxHits: 120
      }
    };
  }

  public getThrowingConfig(): ThrowingConfig {
    if (this.throwingConfigData) {
      return this.throwingConfigData;
    }
    try {
      if (typeof process !== 'undefined' && process.versions?.node) {
        const fsModule = (globalThis as any).fs || (typeof require !== 'undefined' ? require('node:fs') : undefined);
        if (fsModule && fsModule.existsSync('data/throwingConfig.json')) {
          this.throwingConfigData = JSON.parse(fsModule.readFileSync('data/throwingConfig.json', 'utf8'));
          return this.throwingConfigData!;
        }
      }
    } catch { /* fallback */ }
    return this.throwingConfigData || {
      throwDamagePerLevel: 0.01,
      throwExpPerHit: 3,
      throwCooldownMs: 1500
    };
  }

  public getTamingConfig(): TamingConfig {
    if (this.tamingConfigData) {
      return this.tamingConfigData;
    }
    try {
      if (typeof process !== 'undefined' && process.versions?.node) {
        const fsModule = (globalThis as any).fs || (typeof require !== 'undefined' ? require('node:fs') : undefined);
        if (fsModule && fsModule.existsSync('data/tamingConfig.json')) {
          this.tamingConfigData = JSON.parse(fsModule.readFileSync('data/tamingConfig.json', 'utf8'));
          return this.tamingConfigData!;
        }
      }
    } catch { /* fallback */ }
    return this.tamingConfigData || {
      species: [],
      chancePerTamingLevel: 0.005,
      maxChance: 0.95,
      expPerAttempt: 5,
      expPerSuccess: 40,
      rosterCap: 12,
      channelDurationMs: 3000,
      rangeTiles: 2,
      critterSpawn: { chance: 0.25, critters: ['cave_goat', 'crypt_fowl'] }
    };
  }

  public getHusbandryConfig(): HusbandryConfig {
    if (this.husbandryConfigData) {
      return this.husbandryConfigData;
    }
    try {
      if (typeof process !== 'undefined' && process.versions?.node) {
        const fsModule = (globalThis as any).fs || (typeof require !== 'undefined' ? require('node:fs') : undefined);
        if (fsModule && fsModule.existsSync('data/husbandryConfig.json')) {
          this.husbandryConfigData = JSON.parse(fsModule.readFileSync('data/husbandryConfig.json', 'utf8'));
          return this.husbandryConfigData!;
        }
      }
    } catch { /* fallback */ }
    return this.husbandryConfigData || {
      storageCapPerAnimal: 5,
      extraProductPerLevel: 0.005,
      maxExtraProductChance: 0.5,
      expPerFeed: 10,
      expPerCollect: 15,
      penCapacity: 2,
      production: {}
    };
  }

  public getBeastCompanionConfig(): BeastCompanionConfig {
    if (this.beastCompanionConfigData) {
      return this.beastCompanionConfigData;
    }
    try {
      if (typeof process !== 'undefined' && process.versions?.node) {
        const fsModule = (globalThis as any).fs || (typeof require !== 'undefined' ? require('node:fs') : undefined);
        if (fsModule && fsModule.existsSync('data/beastCompanionConfig.json')) {
          this.beastCompanionConfigData = JSON.parse(fsModule.readFileSync('data/beastCompanionConfig.json', 'utf8'));
          return this.beastCompanionConfigData!;
        }
      }
    } catch { /* fallback */ }
    return this.beastCompanionConfigData || {
      hpPerClassLevel: 0.03,
      damagePerClassLevel: 0.03,
      followDistanceTiles: 2,
      assistRadiusTiles: 4,
      leashTiles: 8,
      reviveHpFraction: 0.5,
      killCreditTo: 'owner',
      tamingExpPerKill: 2
    };
  }

  public getMerchantConfig(): MerchantConfig {
    if (this.merchantConfigData) {
      return this.merchantConfigData;
    }
    try {
      if (typeof process !== 'undefined' && process.versions?.node) {
        const fsModule = (globalThis as any).fs || (typeof require !== 'undefined' ? require('node:fs') : undefined);
        if (fsModule && fsModule.existsSync('data/merchantConfig.json')) {
          this.merchantConfigData = JSON.parse(fsModule.readFileSync('data/merchantConfig.json', 'utf8'));
          return this.merchantConfigData!;
        }
      }
    } catch { /* fallback */ }
    return this.merchantConfigData || {
      visitIntervalDays: 5,
      visitLengthDays: 3,
      firstVisitDelayDays: 1,
      stockSlots: 6,
      valuePerIngredientUnit: 3,
      valuePerRequiredLevel: 0.10,
      rarityMultiplier: { common: 1, uncommon: 1.5, rare: 2.5, epic: 4, legendary: 6 },
      foodQualityMultiplier: { poor: 0.5, common: 1.0, good: 1.25, excellent: 1.5, perfect: 1.75 },
      hagglingPerLevel: 0.005
    };
  }

  public getMerchantStock(): MerchantStockEntry[] {
    if (this.merchantStockData?.stock) {
      return this.merchantStockData.stock;
    }
    try {
      if (typeof process !== 'undefined' && process.versions?.node) {
        const fsModule = (globalThis as any).fs || (typeof require !== 'undefined' ? require('node:fs') : undefined);
        if (fsModule && fsModule.existsSync('data/merchantStock.json')) {
          this.merchantStockData = JSON.parse(fsModule.readFileSync('data/merchantStock.json', 'utf8'));
          return this.merchantStockData?.stock ?? [];
        }
      }
    } catch { /* fallback */ }
    return this.merchantStockData?.stock ?? [];
  }

  public getGatheringNodesConfig(): GatheringNodesConfig {
    return this.gatheringNodesConfig;
  }

  public getGatheringNode(id: string): GatheringNodeDef | undefined {
    return this.gatheringNodesConfig?.nodes?.[id];
  }

  public getSkillBooksData(): SkillBooksData {
    return this.skillBooksData;
  }

  public getSkillBooks(): SkillBookDef[] {
    return this.skillBooksData?.skillBooks ?? [];
  }

  public getSkillBook(id: string): SkillBookDef | undefined {
    return this.skillBooksData?.skillBooks.find((b) => b.id === id);
  }

  public getSkillBookBySkillId(skillId: string): SkillBookDef | undefined {
    return this.skillBooksData?.skillBooks.find((b) => b.skillId === skillId);
  }

  public getResearchTreeData(): ResearchTreeData {
    return this.researchTreeData;
  }

  public getResearchNodes(): ResearchNodeDef[] {
    return this.researchTreeData?.nodes ?? [];
  }

  public getResearchNode(id: string): ResearchNodeDef | undefined {
    return this.researchTreeData?.nodes.find((n) => n.id === id);
  }

  public getAlchemyRecipesData(): AlchemyRecipesData {
    return this.alchemyRecipesData;
  }

  public getAlchemyRecipes(): AlchemyRecipeDef[] {
    return this.alchemyRecipesData?.recipes ?? [];
  }

  public getAlchemyRecipe(id: string): AlchemyRecipeDef | undefined {
    return this.alchemyRecipesData?.recipes.find((r) => r.id === id);
  }

  public getCookingRecipesData(): CookingRecipesData {
    return this.cookingRecipesData;
  }

  public getCookingRecipes(): CookingRecipeDef[] {
    return this.cookingRecipesData?.recipes ?? [];
  }

  public getCookingRecipe(id: string): CookingRecipeDef | undefined {
    return this.cookingRecipesData?.recipes.find((r) => r.id === id);
  }

  public getBlacksmithRecipesData(): BlacksmithRecipesData {
    return this.blacksmithRecipesData;
  }

  public getBlacksmithRecipes(): BlacksmithRecipeDef[] {
    return this.blacksmithRecipesData?.recipes ?? [];
  }

  public getBlacksmithRecipe(id: string): BlacksmithRecipeDef | undefined {
    return this.blacksmithRecipesData?.recipes.find((r) => r.id === id);
  }

  public getBowyerRecipesData(): BowyerRecipesData {
    return this.bowyerRecipesData;
  }

  public getBowyerRecipes(): BowyerRecipeDef[] {
    return this.bowyerRecipesData?.recipes ?? [];
  }

  public getBowyerRecipe(id: string): BowyerRecipeDef | undefined {
    return this.bowyerRecipesData?.recipes.find((r) => r.id === id);
  }

  public getWoodworkingRecipesData(): WoodworkingRecipesData | undefined {
    if (!this.woodworkingRecipesData) {
      try {
        if (typeof process !== 'undefined' && process.versions?.node) {
          const fsModule = (globalThis as any).fs || (typeof require !== 'undefined' ? require('node:fs') : undefined);
          if (fsModule && fsModule.existsSync('data/woodworkingRecipes.json')) {
            this.woodworkingRecipesData = JSON.parse(fsModule.readFileSync('data/woodworkingRecipes.json', 'utf8'));
          }
        }
      } catch { /* fallback */ }
    }
    return this.woodworkingRecipesData;
  }

  public getWoodworkingRecipes(): WoodworkingRecipeDef[] {
    return this.getWoodworkingRecipesData()?.recipes ?? [];
  }

  public getWoodworkingRecipe(id: string): WoodworkingRecipeDef | undefined {
    return this.getWoodworkingRecipes().find((r) => r.id === id);
  }

  public getStonemasonRecipesData(): StonemasonRecipesData | undefined {
    if (!this.stonemasonRecipesData) {
      try {
        if (typeof process !== 'undefined' && process.versions?.node) {
          const fsModule = (globalThis as any).fs || (typeof require !== 'undefined' ? require('node:fs') : undefined);
          if (fsModule && fsModule.existsSync('data/stonemasonRecipes.json')) {
            this.stonemasonRecipesData = JSON.parse(fsModule.readFileSync('data/stonemasonRecipes.json', 'utf8'));
          }
        }
      } catch { /* fallback */ }
    }
    return this.stonemasonRecipesData;
  }

  public getStonemasonRecipes(): StonemasonRecipeDef[] {
    return this.getStonemasonRecipesData()?.recipes ?? [];
  }

  public getStonemasonRecipe(id: string): StonemasonRecipeDef | undefined {
    return this.getStonemasonRecipes().find((r) => r.id === id);
  }

  public getRoomQualityConfig(): { wallTierWeight: number; thresholds: Record<string, number> | Array<{ id: string; label: string; minQuality: number }> } | undefined {
    return this.roomsData?.roomQuality;
  }

  public getRoomQualityMoodConfig(): { bedroomMoodPerSecPerPoint: number; bedroomMoodCapPerSec: number; diningMoodPerSecPerPoint: number; diningMoodCapPerSec: number } | undefined {
    return this.moodEffectsData?.roomQuality;
  }

  public getArmorsData(): ArmorsData {
    return this.armorsData;
  }

  public getAllArmors(): ArmorDef[] {
    return this.armorsData?.armors ?? [];
  }

  public getRawArmor(id: string): ArmorDef | undefined {
    return this.armorsData?.armors.find((a) => a.id === id);
  }

  public getArmor(id: string): ArmorDef | undefined {
    const resolved = resolveGearStats(id);
    if (resolved.armor) return resolved.armor;
    return this.getRawArmor(id);
  }

  public getArmorsBySlot(slot: ArmorSlot): ArmorDef[] {
    return (this.armorsData?.armors ?? []).filter((a) => a.slot === slot);
  }

  public getArmorsmithRecipesData(): ArmorsmithRecipesData {
    return this.armorsmithRecipesData;
  }

  public getArmorsmithRecipes(): ArmorsmithRecipeDef[] {
    return this.armorsmithRecipesData?.recipes ?? [];
  }

  public getArmorsmithRecipe(id: string): ArmorsmithRecipeDef | undefined {
    return this.armorsmithRecipesData?.recipes.find((r) => r.id === id);
  }

  public getTailoringRecipesData(): TailoringRecipesData | undefined {
    return this.tailoringRecipesData;
  }

  public getTailoringRecipes(): TailoringRecipeDef[] {
    return this.tailoringRecipesData?.recipes ?? [];
  }

  public getTailoringRecipe(id: string): TailoringRecipeDef | undefined {
    return this.tailoringRecipesData?.recipes.find((r) => r.id === id);
  }

  public getJewelcraftingRecipesData(): JewelcraftingRecipesData | undefined {
    return this.jewelcraftingRecipesData;
  }

  public getJewelcraftingRecipes(): JewelcraftingRecipeDef[] {
    return this.jewelcraftingRecipesData?.recipes ?? [];
  }

  public getJewelcraftingRecipe(id: string): JewelcraftingRecipeDef | undefined {
    return this.jewelcraftingRecipesData?.recipes.find((r) => r.id === id);
  }

  public getEnchantingRecipesData(): EnchantingRecipesData | undefined {
    return this.enchantingRecipesData;
  }

  public getEnchantingRecipes(): EnchantingRecipeDef[] {
    return this.enchantingRecipesData?.recipes ?? [];
  }

  public getEnchantingRecipe(id: string): EnchantingRecipeDef | undefined {
    return this.enchantingRecipesData?.recipes.find((r) => r.id === id);
  }

  public isElementalSchoolEnabled(school: string): boolean {
    return this.craftingConfigData?.elementalSchools?.[school]?.enabled ?? false;
  }

  public getSalvageRefundRate(): number {
    return this.craftingConfigData?.salvageRefundRate ?? this.blacksmithRecipesData?.salvageRefundRate ?? 0.5;
  }

  public getSalvageExpRate(): number {
    return this.craftingConfigData?.salvageExpRate ?? this.blacksmithRecipesData?.salvageExpRate ?? 0.5;
  }

  public getAppearanceData(): AppearanceData {
    return this.appearanceData || {
      skinTones: [
        { id: 'porcelain', name: 'Porcelain', hex: '#f6dccb' },
        { id: 'fair', name: 'Fair', hex: '#eac4a6' },
        { id: 'olive', name: 'Olive', hex: '#c99a6e' },
        { id: 'tan', name: 'Tan', hex: '#b07a4f' },
        { id: 'brown', name: 'Brown', hex: '#8a5636' },
        { id: 'deep', name: 'Deep', hex: '#5c3a24' }
      ],
      hairStyles: [
        { id: 'cropped', name: 'Cropped' },
        { id: 'long', name: 'Long' },
        { id: 'ponytail', name: 'Ponytail' },
        { id: 'braid', name: 'Braid' },
        { id: 'topknot', name: 'Topknot' },
        { id: 'bald', name: 'Bald', noHair: true }
      ],
      hairColors: [
        { id: 'black', name: 'Black', hex: '#1f1b1a' },
        { id: 'brown', name: 'Brown', hex: '#5a3a22' },
        { id: 'auburn', name: 'Auburn', hex: '#8c3b1f' },
        { id: 'blonde', name: 'Blonde', hex: '#d9b45a' },
        { id: 'ash', name: 'Ash', hex: '#9a948c' },
        { id: 'white', name: 'White', hex: '#e8e6e1' },
        { id: 'crimson', name: 'Crimson', hex: '#b3242f' },
        { id: 'azure', name: 'Azure', hex: '#2f6fd1' }
      ],
      outfitColors: [
        { id: 'guild_blue', name: 'Guild Blue', hex: '#3b82f6' },
        { id: 'violet', name: 'Violet', hex: '#8b5cf6' },
        { id: 'forest', name: 'Forest', hex: '#15803d' },
        { id: 'crimson', name: 'Crimson', hex: '#b91c1c' },
        { id: 'amber', name: 'Amber', hex: '#d97706' },
        { id: 'slate', name: 'Slate', hex: '#475569' },
        { id: 'teal', name: 'Teal', hex: '#0d9488' },
        { id: 'rose', name: 'Rose', hex: '#db2777' }
      ],
      defaults: {
        hero: { skinTone: 'fair', hairStyle: 'cropped', hairColor: 'brown', outfitColor: 'guild_blue' },
        valerie: { skinTone: 'olive', hairStyle: 'ponytail', hairColor: 'auburn', outfitColor: 'forest' },
        kaelen: { skinTone: 'tan', hairStyle: 'long', hairColor: 'black', outfitColor: 'violet' },
        barris: { skinTone: 'fair', hairStyle: 'topknot', hairColor: 'ash', outfitColor: 'slate' }
      },
      fixed: ['valerie']
    };
  }

  public getIntroNarrative(): IntroNarrativeData {
    return this.introNarrativeData || {
      title: 'Welcome to the Frontier Outpost',
      speaker: 'Valerie',
      lines: [
        '"Welcome to the edge of the uncharted territory. I was the first settler to establish this outpost—honed as a Scout, bow and daggers in hand."',
        '"You\'re our newest recruit: a clean slate with no skills, no class, and everything to prove. Here in the Guild, you learn by doing."',
        '"Choose your starting weapon kit and tell me your name. We have an expedition to prepare."'
      ],
      defaultHeroName: 'Guild Hero',
      tabHint: 'Tip: Press [Tab] anytime to hide or show the HUD info panel.'
    };
  }

  public getFoodsData(): FoodsData {
    return this.foodsData;
  }

  public getFoods(): FoodDef[] {
    return this.foodsData?.foods ?? [];
  }

  public getFood(id: string): FoodDef | undefined {
    return this.foodsData?.foods.find((f) => f.id === id);
  }

  public getMoodEffectsData(): MoodEffectsData {
    return this.moodEffectsData;
  }

  public isHungerEnabled(): boolean {
    return this.moodEffectsData?.hungerEnabled ?? true;
  }

  public isMoodEnabled(): boolean {
    return this.moodEffectsData?.moodEnabled ?? true;
  }

  public setHungerEnabled(enabled: boolean): void {
    if (!this.moodEffectsData) {
      this.moodEffectsData = { hungerEnabled: enabled, moodEnabled: true, moodTiers: [] };
    } else {
      this.moodEffectsData.hungerEnabled = enabled;
    }
  }

  public setMoodEnabled(enabled: boolean): void {
    if (!this.moodEffectsData) {
      this.moodEffectsData = { hungerEnabled: true, moodEnabled: enabled, moodTiers: [] };
    } else {
      this.moodEffectsData.moodEnabled = enabled;
    }
  }

  public getMoodTiers(): MoodTierDef[] {
    return this.moodEffectsData?.moodTiers ?? [];
  }

  public getMoodTier(mood: number): MoodTierDef {
    const tiers = this.getMoodTiers();
    // High to low check
    for (const t of tiers) {
      if (mood >= t.minMood) {
        return t;
      }
    }
    return (
      tiers[tiers.length - 1] || {
        tier: 'content',
        name: 'Content',
        minMood: 25,
        combatDamageMultiplier: 1.0,
        combatAccuracyBonus: 0.0,
        alchemyYieldBonus: 0,
        description: 'Standard performance.'
      }
    );
  }

  public getOffensiveMagicSchools(): WeaponDef[] {
    if (!this.weaponsData?.weapons) {
      return [];
    }
    return this.weaponsData.weapons.filter(
      (w) => w.category === 'magic' && w.id !== 'healing_magic' && w.baseDamage > 0 && w.energyCostPerCast !== undefined
    );
  }

  public getConduitForSpell(spellDef: WeaponDef): WeaponDef {
    if (spellDef.conduitWeaponId) {
      const conduit = this.getWeapon(spellDef.conduitWeaponId);
      if (conduit) return conduit;
    }
    const fallbackId = spellDef.id.endsWith('_magic')
      ? spellDef.id.replace(/_magic$/, '_staff')
      : `${spellDef.id}_staff`;
    const fallbackConduit = this.getWeapon(fallbackId);
    if (fallbackConduit) return fallbackConduit;
    return spellDef;
  }

  public getSpellForConduit(conduitDef: WeaponDef): WeaponDef | null {
    if (conduitDef.spellWeaponId) {
      return this.getWeapon(conduitDef.spellWeaponId) ?? null;
    }
    if (conduitDef.id.endsWith('_staff')) {
      const fallbackSpellId = conduitDef.id.replace(/_staff$/, '_magic');
      return this.getWeapon(fallbackSpellId) ?? null;
    }
    return null;
  }

  public getStartingKits(): StartingKitDef[] {
    return [
      {
        id: 'sword_and_shield',
        name: 'Sword and Shield',
        description: 'Short Swords + Shields — feeds toward the Vanguard/Knight line.',
        mainWeaponId: 'short_swords',
        offhandWeaponId: 'shields'
      },
      {
        id: '2h_longsword',
        name: '2H Longsword',
        description: 'Longswords — feeds toward the Dark Knight/Sword Saint line.',
        mainWeaponId: 'longsword_2h',
        offhandWeaponId: null
      },
      {
        id: 'bow_and_dagger',
        name: 'Bow and Dagger',
        description: 'Bows + Daggers — same kit as the Scout mentor NPC.',
        mainWeaponId: 'bows',
        offhandWeaponId: 'daggers'
      },
      {
        id: 'random_magic_staff',
        name: 'Random Magic Staff',
        description: 'A randomly assigned starting magic school — feeds toward that school’s Tier 0/1 line.',
        mainWeaponId: 'fire_staff',
        offhandWeaponId: null,
        isRandomMagic: true
      }
    ];
  }

  public getStartingKit(id: string): StartingKitDef | undefined {
    return this.getStartingKits().find((k) => k.id === id);
  }

  public getItems(): ItemDef[] {
    return this.getItemsData().items;
  }

  public getItemsData(): ItemsData {
    return this.itemsData || { items: [] };
  }

  public getItem(id: string): ItemDef | undefined {
    return this.getItemsData().items.find((i) => i.id === id);
  }

  public getItemWeight(id: string): number {
    if (id === 'research_points') return 0;
    const baseId = getBaseItemId(id);
    const item = this.getItem(baseId);
    if (item && item.weight !== undefined) return item.weight;
    const weapon = this.getWeapon(baseId);
    if (weapon && weapon.weight !== undefined) return weapon.weight;
    const armor = this.getArmor(baseId);
    if (armor && armor.weight !== undefined) return armor.weight;
    const food = this.getFood(baseId);
    if (food && food.weight !== undefined) return food.weight;
    return 0.5; // sensible fallback default for unlisted items
  }

  public getFourthMemberRecruitDef(): RecruitDef {
    return this.recruitsData?.fourth_member || {
      name: 'Barris',
      avatarKey: 'companion-avatar',
      avatarIcon: '🪄',
      equippedWeaponId: 'healing_staff',
      introLine: 'Too invested in research to be useful at HQ, but eager to study the dungeon frontline.',
      quote: 'Barris has arrived from Guild HQ equipped with a Healing Staff. Our four-member expedition is complete!'
    };
  }
}

