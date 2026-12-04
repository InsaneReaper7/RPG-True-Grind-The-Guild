export interface GridPos {
  x: number;
  y: number;
}

export interface TrainableStat {
  level: number;
  currentExp: number;
}

export interface WeaponLevelBonus {
  accuracyPerLevel?: number;
  damagePerLevel?: number;
  attackSpeedPerLevel?: number;
  blockPerLevel?: number;
  mitigationPerLevel?: number;
  healPerLevel?: number;
  energyCostReductionPerLevel?: number;
  burnChancePerLevel?: number;
  stunChancePerLevel?: number;
  shockChancePerLevel?: number;
  slowChancePerLevel?: number;
  radianceHealPerLevel?: number;
  curseChancePerLevel?: number;
  manaSiphonPerLevel?: number;
  tidalHealPerLevel?: number;
  poisonChancePerLevel?: number;
}

export interface GearItemInstance {
  instanceId: string;
  baseItemId: string;
  crafterId?: string;
  crafterName: string;
  bonusPercent: number;
  craftedAt?: number;
}

export interface WeaponDef {
  frostbiteChance?: number;
  id: string;
  name: string;
  category: string;
  twoHanded: boolean;
  attackIntervalMs: number;
  baseDamage: number;
  baseAccuracy?: number;
  bleedChance?: number;
  burnChance?: number;
  shockChance?: number;
  slowChance?: number;
  curseChance?: number;
  manaSiphonAmount?: number;
  radianceHealAmount?: number;
  tidalHealAmount?: number;
  poisonChance?: number;
  pierceLineTargets?: number;
  stoneskinDurationMs?: number;
  regrowthDurationMs?: number;
  chainTargets?: number;
  chainHopRangeTiles?: number;
  chainDamageFalloff?: number;
  attackRangeTiles?: number;
  aoeRadiusTiles?: number;
  aoeSplashPercent?: number;
  baseBlock?: number;
  baseMitigation?: number;
  baseHealAmount?: number;
  healThresholdPercent?: number;
  energyCostPerCast?: number;
  stunChance?: number;
  weight?: number;
  proficiencyId?: string;
  proficiencyDescription?: string;
  conduitWeaponId?: string;
  spellWeaponId?: string;
  castCrossTraining?: { proficiencyId: string; amount: number };
  levelBonus?: WeaponLevelBonus;
  instanceId?: string;
  crafterName?: string;
  bonusPercent?: number;
  baseItemId?: string;
  rarity?: string;
  band?: number;
  luckBonus?: number;
  merchantExclusive?: boolean;
}

export interface StartingKitDef {
  id: string;
  name: string;
  description: string;
  mainWeaponId: string;
  offhandWeaponId: string | null;
  isRandomMagic?: boolean;
}

export interface ProficiencyTiers {
  novice: number;
  adept: number;
  expert: number;
  master: number;
}

export interface WeaponsData {
  weapons: WeaponDef[];
  proficiencyTiers: ProficiencyTiers;
}

export interface Requirement {
  type: 'proficiency' | 'classLevel' | 'activityCount' | 'triggerCount' | 'anyOf' | 'oneOf' | 'discoveredRecipes';
  target?: string;
  value?: number;
  count?: number;
  of?: Requirement[];
}

export interface PassiveImbuementProcDef {
  statusEffectId: string;
  baseChance: number;
  maxChance: number;
  scalingStat?: 'classLevel';
  minLevel?: number;
  maxLevel?: number;
  chancePerLevel?: number;
}

export interface PassiveImbuementExpDef {
  proficiency: string;
  exp?: number;
  share?: number;
}

export interface PassiveImbuementDef {
  bonusDamagePercent?: number;
  energyRegenPerSecond?: number;
  bonusDamageMultiplier?: number;
  proc?: PassiveImbuementProcDef;
  secondaryExp?: PassiveImbuementExpDef;
}

export interface ClassDef {
  /** Weapons that can use this class's skills although they are not in its requirements (e.g. Runeblade's blades). Read by SkillSystem.getSkillWeaponSet. */
  extraSkillWeapons?: string[];
  id: string;
  name: string;
  tier: string;
  category?: string;
  requirements: Requirement[];
  fantasy: string;
  hiddenSkillBonuses?: Record<string, number>;
  passiveImbuement?: PassiveImbuementDef;
  primaryAttribute?: 'str' | 'dex' | 'int';
  spellDamageMultiplier?: number;
  selfCraftedWeaponBonus?: number;
}

export interface ClassesData {
  classes: ClassDef[];
}

export interface HarvestItem {
  method: string;
  item: string;
  weight?: number;
  amount?: [number, number] | number;
  count?: number | [number, number];
  chance?: number;
  flag?: string;
  floatText?: string;
  floatColor?: string;
  tags: string[];
  note?: string;
}

export interface CorpseHarvestEntry {
  item: string;
  name: string;
  count: number;
  exp: number;
  tags?: string[];
  note?: string;
  premiumItem?: string;
  premiumChance?: number;
}

export interface CorpseHarvestDef {
  skinning?: CorpseHarvestEntry;
  butchering?: CorpseHarvestEntry;
}

export interface EnemyBandStatDef {
  hp: number;
  criticalHpMax: number;
  meleeDamage: number;
  attackIntervalMs: number;
}

export interface EnemyDef {
  id: string;
  name: string;
  tier: string;
  school?: string;
  hp: number;
  criticalHpMax?: number;
  meleeDamage: number;
  aggroRadius: number;
  attackIntervalMs: number;
  moveSpeed: number;
  attackRangeTiles?: number;
  dropChance?: number;
  bandStats?: Record<string, EnemyBandStatDef>;
  harvest: HarvestItem[];
  ingredientDrops?: Array<{ item: string; weight: number }>;
  lostRecipeScrolls?: string[];
  corpseHarvest?: CorpseHarvestDef;
  poisonChance?: number;
  burnChance?: number;
  stunChance?: number;
  curseChance?: number;
  bleedChance?: number;
  slowChance?: number;
  blindChance?: number;
  frostbiteChance?: number;
  onHitStatuses?: Array<{ statusId: string; chance: number }>;
  description?: string;
  researchPoints?: number | { min: number; max: number };
}

export interface EnemiesData {
  enemies: EnemyDef[];
}

export interface FootprintDef {
  width: number;
  height: number;
}

export interface PlantingPlotData {
  state: 'empty' | 'growing' | 'ready';
  plantedCropId?: string;
  plantedAtDay: number;
  plantedAtDayProgress: number;
  growthDays: number;
}

export interface SeedMakerData {
  state: 'idle' | 'processing' | 'ready';
  inputItem?: string;
  outputItem?: string;
  outputCount?: number;
  startedTimeMs?: number;
  durationMs?: number;
}

export interface BuildableDef {
  id: string;
  name: string;
  woodCost: number;
  clayCost?: number;
  oreCost?: number;
  itemCosts?: Record<string, number>;
  structure?: 'wall' | 'door' | 'floor';
  materialTier?: number;
  quality?: number;
  textureKeyPrefix?: string;
  requiredProficiency?: { proficiency: string; level: number };
  footprint: FootprintDef;
  rotatable: boolean;
  indoorRequired: boolean;
  walkable: boolean;
  roomTag?: string;
  roomTags?: string[];
  description: string;
  lockedByDefault?: boolean;
  capacity?: number;
  maxCount?: number;
}

export interface BuildablesData {
  buildables: BuildableDef[];
}

export interface PenAnimalRecord {
  uid: string;
  fedToday: boolean;
  storedProducts: Record<string, number>;
}

export interface AnimalPenData {
  animals: PenAnimalRecord[];
}

export interface TamedAnimal {
  uid: string;
  speciesId: string;
  name: string;
}

export interface PlacedBuildable {
  id: string;
  x: number;
  y: number;
  rotation: number; // 0, 90, 180, 270
  costPaid?: number;
  itemsPaid?: Record<string, number>;
  gardeningData?: PlantingPlotData;
  seedMakerData?: SeedMakerData;
  penData?: AnimalPenData;
}

export interface RoomRuleDef {
  id: string;
  name: string;
  priority: number;
  requiredTags: string[];
  description?: string;
}

export interface RoomsData {
  rules: RoomRuleDef[];
  roomQuality?: {
    wallTierWeight: number;
    thresholds: Record<string, number> | Array<{ id: string; label: string; minQuality: number }>;
  };
}

export interface PlayerData {
  id: string;
  name: string;
  maxHp: number;
  criticalHpMax: number;
  maxEnergy: number;
  hpRegenPerSecond?: number;
  energyRegenPerSecond: number;
  outOfCombatRegenMultiplier?: number;
  moveSpeed: number;
  baseCarryCapacity?: number;
  attackRangeTiles: number;
  startingWeaponId: string;
  knownSkillIds?: string[];
  equippedSkillIds?: string[];
  proficiencies?: Record<string, number | TrainableStat>;
  resources?: {
    wood: number;
    [key: string]: number;
  };
}

export interface PlayerCoating {
  itemId: string;
  statusId: string;
  chance: number;
  hitsRemaining: number;
}

export type AppearanceRole = 'hero' | 'valerie' | 'kaelen' | 'barris';

export interface CharacterAppearance {
  skinTone: string;
  hairStyle: string;
  hairColor: string;
  outfitColor: string;
}

export interface AppearanceColorOption {
  id: string;
  name: string;
  hex: string;
}

export interface AppearanceHairStyleOption {
  id: string;
  name: string;
  noHair?: boolean;
}

/** data/clockConfig.json: how long an in-game day lasts in real time. */
export interface ClockConfig {
  dayDurationMs: number;
  /** Alpha tuning aid: the Debug Panel's day-length button cycles through these (not saved). */
  debugDayDurationOptionsMs?: number[];
}

export interface AppearanceData {
  skinTones: AppearanceColorOption[];
  hairStyles: AppearanceHairStyleOption[];
  hairColors: AppearanceColorOption[];
  outfitColors: AppearanceColorOption[];
  defaults: Record<AppearanceRole, CharacterAppearance>;
  fixed: string[];
}

export interface CharacterSnapshot {
  id: string;
  name: string;
  avatarKey?: string;
  avatarTextureKey?: string;
  appearance?: CharacterAppearance;
  x?: number;
  y?: number;
  hp: number;
  criticalHp: number;
  energy: number;
  baseCarryCapacity?: number;
  equippedWeaponId: string;
  offhandWeaponId?: string | null;
  equippedHelmetId?: string | null;
  equippedBodyArmorId?: string | null;
  equippedNecklaceId?: string | null;
  equippedRingId?: string | null;
  equippedAccessoryId?: string | null;
  inventory?: Record<string, number>;
  foodItems?: FoodItemInstance[];
  knownSkillIds: string[];
  equippedSkillIds: string[];
  autocastMap: Record<string, boolean>;
  skillCooldownsRemainingMs?: Record<string, number>;
  proficiencies: Record<string, TrainableStat>;
  classLevels: Record<string, number>;
  classStats?: Record<string, TrainableStat>;
  activeClass?: string | null;
  unlockedClasses: string[];
  activityCounts?: Record<string, number>;
  triggerCounts?: Record<string, number>;
  bookLearnedSkills?: string[];
  hunger?: number;
  mood?: number;
  state?: EntityState;
  coating?: PlayerCoating | null;
  companionUid?: string | null;
  useCustomSkillOrder?: boolean;
}

export interface PlayerSnapshot {
  hp: number;
  criticalHp: number;
  energy: number;
  knownSkillIds: string[];
  equippedSkillIds: string[];
  useCustomSkillOrder?: boolean;
  autocastMap: Record<string, boolean>;
  skillCooldownsRemainingMs: Record<string, number>;
  proficiencies: Record<string, TrainableStat>;
  classLevels: Record<string, number>;
  classStats?: Record<string, TrainableStat>;
  activeClass?: string | null;
  unlockedClasses: string[];
  activityCounts?: Record<string, number>;
  triggerCounts?: Record<string, number>;
  resources: {
    wood: number;
    ore?: number;
    [key: string]: number | undefined;
  };
  placedBuildables?: PlacedBuildable[];
  researchPoints?: number;
  unlockedBuildables?: string[];
  completedResearchIds?: string[];
  inventory?: Record<string, number>;
  bookLearnedSkills?: string[];
  hunger?: number;
  mood?: number;
  currentGameDay?: number;
  foodItems?: FoodItemInstance[];
  equippedWeaponId?: string;
  offhandWeaponId?: string | null;
  equippedHelmetId?: string | null;
  equippedBodyArmorId?: string | null;
  equippedNecklaceId?: string | null;
  equippedRingId?: string | null;
  equippedAccessoryId?: string | null;
  party?: CharacterSnapshot[];
  discoveredCookingRecipes?: string[];
  triedCookingSignatures?: string[];
  migrations?: Record<string, boolean>;
  discoveredAlchemyRecipes?: string[];
  dungeonFloorCount?: number;
  lifetimeDungeonFloorCount?: number;
  dayProgressMs?: number;
  encounteredEnemies?: string[];
  discoveredProficiencies?: string[];
  discoveredStatusEffects?: string[];
  discoveredGatheringNodes?: string[];
  tutorialStep?: number;
  tutorialStepId?: string;
  tutorialCompleted?: boolean;
  tutorialDismissed?: boolean;
  hasReceivedTutorialSupplyCrate?: boolean;
  defeatedAreaBosses?: string[];
  gearInstances?: Record<string, GearItemInstance>;
  quickSlots?: (string | null)[];
  worldFlags?: Record<string, boolean>;
  grovePityCounter?: number;
  knownGearRecipes?: string[];
  lastDungeonFloorVisited?: number;
  tamedAnimals?: TamedAnimal[];
  gold?: number;
  merchantVisit?: MerchantVisitState;
}

export interface SaveMetadata {
  leaderName: string;
  gameDay: number;
  partySize: number;
  researchPoints: number;
  wood: number;
  ore: number;
  saveTime: number;
  saveVersion: number;
}

export interface GameSaveFile {
  version: number;
  savedAt: number;
  metadata: SaveMetadata;
  snapshot: PlayerSnapshot;
}

export type BugReportCategory =
  | 'Combat'
  | 'Items & gear'
  | 'Classes & skills'
  | 'UI'
  | 'Crash'
  | 'Other';

export interface BugReportBundle {
  reportId: string;
  timestamp: string;
  version: string;
  buildDate: string;
  browser: string;
  screenSize: string;
  sessionLengthMs: number;
  playerText: {
    whatHappened: string;
    whatExpected?: string;
    category: BugReportCategory;
  };
  whatHappened: string;
  whatExpected?: string;
  category: BugReportCategory;
  liveSnapshot: PlayerSnapshot;
  lastSavedFile: string | null;
  eventLog: {
    entries: any[];
    text: string;
  };
}

export type KnowledgeBaseTab =
  | 'weapons'
  | 'classes'
  | 'hidden_skills'
  | 'gathering'
  | 'crafting'
  | 'status_effects'
  | 'bestiary';

export interface SkillBookDef {
  id: string;
  name: string;
  skillId: string;
  researchPoints: number;
  description: string;
}

export interface SkillBooksData {
  skillBooks: SkillBookDef[];
}

export interface ResearchNodeDef {
  id: string;
  name: string;
  targetBuildableId?: string;
  /** Additional buildables unlocked together when this node completes (e.g. a material tier's floor, wall and door). */
  unlocksBuildables?: string[];
  cost: number;
  prerequisites: string[];
  description: string;
}

export interface ResearchTreeData {
  nodes: ResearchNodeDef[];
}

export interface AlchemyRecipeDef {
  id: string;
  name: string;
  resultItemId?: string;
  resultCount?: number;
  cures?: string[];
  ingredients: Record<string, number>;
  expGranted: number;
  energyRestored?: number;
  energyPercent?: number;
  requiresScroll?: boolean;
  buffDurationMs?: number;
  buffRegenPerSec?: number;
  targetRegenSkill?: string;
  requiredLevel?: number;
  description: string;
  rarity?: string;
}

export interface AlchemyRecipesData {
  recipes: AlchemyRecipeDef[];
}

export interface CookingSlotDef {
  item?: string;
  tag?: string;
}

export interface CookingRecipeDef {
  id: string;
  name: string;
  ingredients: Record<string, number>;
  resultFoodId: string;
  expGranted: number;
  maxQuality?: FoodQuality;
  requiredLevel?: number;
  description: string;
  slots?: CookingSlotDef[];
  tier?: number;
  rarity?: 'epic' | 'legendary';
  lostRecipe?: boolean;
  multiplier?: number;
  durationMultiplier?: number;
  buffs?: string[];
  buffMultipliers?: Record<string, number>;
}

export interface CookingRecipesData {
  recipes: CookingRecipeDef[];
}

export interface BlacksmithRecipeDef {
  id: string;
  name: string;
  resultWeaponId?: string;
  resultItemId?: string;
  resultCount?: number;
  requiredLevel: number;
  ingredients: Record<string, number>;
  expGranted: number;
  description: string;
  requiresScroll?: boolean;
  rarity?: string;
}

export interface ElementalSchoolConfig {
  enabled: boolean;
  homeBand: number | null;
}

export interface CraftingConfigData {
  salvageRefundRate?: number;
  salvageExpRate?: number;
  elementalSchools?: Record<string, ElementalSchoolConfig>;
}

export interface EnchantingRecipeDef {
  id: string;
  name: string;
  station: string;
  requiredLevel: number;
  ingredients: Record<string, number>;
  resultWeaponId?: string;
  resultItemId?: string;
  expGranted: number;
  profession: string;
  school?: string;
  description: string;
}

export interface EnchantingRecipesData {
  recipes: EnchantingRecipeDef[];
}

export interface IntroNarrativeData {
  title: string;
  speaker: string;
  lines: string[];
  defaultHeroName: string;
  tabHint?: string;
}

export interface BlacksmithRecipesData {
  salvageRefundRate?: number;
  salvageExpRate?: number;
  recipes: BlacksmithRecipeDef[];
}

export interface BowyerRecipeDef {
  id: string;
  name: string;
  resultWeaponId: string;
  requiredLevel: number;
  ingredients: Record<string, number>;
  expGranted: number;
  description: string;
  requiresScroll?: boolean;
  rarity?: string;
}

export interface BowyerRecipesData {
  salvageRefundRate?: number;
  salvageExpRate?: number;
  recipes: BowyerRecipeDef[];
}

export interface WoodworkingRecipeDef {
  id: string;
  name: string;
  resultItemId?: string;
  resultCount?: number;
  requiredLevel: number;
  ingredients: Record<string, number>;
  expGranted: number;
  description: string;
  requiresScroll?: boolean;
  rarity?: string;
}

export interface WoodworkingRecipesData {
  recipes: WoodworkingRecipeDef[];
}

export interface StonemasonRecipeDef {
  id: string;
  name: string;
  resultItemId?: string;
  resultCount?: number;
  requiredLevel: number;
  ingredients: Record<string, number>;
  expGranted: number;
  description: string;
  requiresScroll?: boolean;
  rarity?: string;
}

export interface StonemasonRecipesData {
  recipes: StonemasonRecipeDef[];
}

export type ArmorSlot = 'helmet' | 'body' | 'necklace' | 'ring' | 'accessory';

export type ArmorWeightClass = 'light' | 'medium' | 'heavy';

export function getArmorProficiencyId(weightClass: ArmorWeightClass | string): string {
  if (weightClass.endsWith('_armor')) return weightClass;
  return `${weightClass}_armor`;
}

export interface ArmorDef {
  id: string;
  name: string;
  slot: ArmorSlot;
  weightClass?: ArmorWeightClass;
  hpBonus: number;
  armorRating?: number;
  tier?: 'starter' | 'mid' | 'void' | 'frost';
  weight?: number;
  carryCapacityBonus?: number;
  splitRatio?: string | [number, number];
  hpSplitRatio?: string | [number, number];
  description: string;
  instanceId?: string;
  crafterName?: string;
  bonusPercent?: number;
  baseItemId?: string;
  rarity?: string;
  band?: number;
  luckBonus?: number;
  spellDamagePercent?: number;
  maxEnergyBonus?: number;
  energyRegenBonus?: number;
  ingredientCapacityKg?: number;
  merchantExclusive?: boolean;
}

export function getArmorHpSplit(armor: ArmorDef): { mainHpBonus: number; criticalHpBonus: number } {
  const raw = armor.splitRatio ?? armor.hpSplitRatio;
  let mainRatio = 0.5;

  if (typeof raw === 'string') {
    const parts = raw.split('/').map((s) => parseFloat(s.trim()));
    if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1]) && (parts[0] + parts[1] > 0)) {
      const sum = parts[0] + parts[1];
      mainRatio = parts[0] / sum;
    }
  } else if (Array.isArray(raw) && raw.length === 2) {
    const sum = raw[0] + raw[1];
    if (sum > 0) {
      mainRatio = raw[0] / sum;
    }
  }

  const mainHpBonus = Math.round(armor.hpBonus * mainRatio);
  const criticalHpBonus = armor.hpBonus - mainHpBonus;
  return { mainHpBonus, criticalHpBonus };
}

export interface ArmorsData {
  armors: ArmorDef[];
}

export interface ArmorsmithRecipeDef {
  id: string;
  name: string;
  resultArmorId: string;
  requiredLevel: number;
  ingredients: Record<string, number>;
  expGranted: number;
  description: string;
  requiresScroll?: boolean;
  rarity?: string;
}

export interface ArmorsmithRecipesData {
  salvageRefundRate?: number;
  salvageExpRate?: number;
  recipes: ArmorsmithRecipeDef[];
}

export interface TailoringRecipeDef {
  id: string;
  name: string;
  resultArmorId: string;
  requiredLevel: number;
  ingredients: Record<string, number>;
  expGranted: number;
  description: string;
  requiresScroll?: boolean;
  rarity?: string;
}

export interface TailoringRecipesData {
  salvageRefundRate?: number;
  salvageExpRate?: number;
  recipes: TailoringRecipeDef[];
}

export interface JewelcraftingRecipeDef {
  id: string;
  name: string;
  resultArmorId: string;
  requiredLevel: number;
  ingredients: Record<string, number>;
  expGranted: number;
  description: string;
  requiresScroll?: boolean;
  rarity?: string;
}

export interface JewelcraftingRecipesData {
  salvageRefundRate?: number;
  salvageExpRate?: number;
  recipes: JewelcraftingRecipeDef[];
}

export type SkillRole = 'rotation' | 'opener' | 'gapCloser' | 'defensive' | 'support' | 'finisher';

export interface SkillAiCondition {
  selfHpBelow?: number;
  allyHpBelow?: number;
  enemyHpBelow?: number;
  targetHpBelow?: number;
  enemiesInRadius?: number;
  requiresHarmfulStatus?: boolean;
  requiresDownedAlly?: boolean;
  requiresRiposteReady?: boolean;
  requiresTargetStatus?: string;
}

export interface SkillAiDef {
  role: SkillRole;
  priority: number;
  condition?: SkillAiCondition;
}

export interface SkillEffectArea {
  shape: 'single' | 'cleave' | 'radius' | 'line' | 'chain';
  radius?: number;
  falloff?: number;
  maxTargets?: number;
  center?: 'target' | 'caster';
}

export interface SkillEffectDamage {
  type: 'damage';
  multiplier: number;
  scaling?: 'weapon' | 'spell';
  hits?: number;
  hitDelayMs?: number;
  flatBonus?: number;
  minDamage?: number;
  profBonus?: {
    prof?: string;
    partnerOf?: [string, string];
    perLevel: number;
  };
  area?: SkillEffectArea;
  lowHealthBonus?: { threshold: number; multiplier: number };
  requiresTargetStatus?: { status: string; multiplier: number };
  resourceDumpMultiplier?: number;
  lifesteal?: number;
  resourceDump?: {
    maxBonusEnergy: number;
    perEnergy: number;
  };
  distanceBonus?: number;
  requiresSelfStatus?: {
    status: string;
    multiplier?: number;
    energyRefund?: number;
    label?: string;
    color?: string;
    area?: SkillEffectArea;
  };
  asCounterattack?: boolean;
}

export interface SkillEffectApplyStatus {
  type: 'applyStatus';
  status: string;
  target?: 'self' | 'lowestAlly' | 'target';
  chance?: number;
  durationMs?: number;
  durationOverrideReason?: string;
}

export interface SkillEffectHeal {
  type: 'heal';
  amount?: number;
  percent?: number;
  target?: 'self' | 'lowestAlly' | 'party' | 'radius';
  radiusTiles?: number;
}

export interface SkillEffectHealOverTime {
  type: 'healOverTime';
  amountPerTick: number;
  tickIntervalMs?: number;
  durationMs: number;
  target?: 'self' | 'lowestAlly';
}

export interface SkillEffectShield {
  type: 'shield';
  shieldAmount: number;
  durationMs: number;
  target?: 'self' | 'lowestAlly';
}

export interface SkillEffectBuffDebuff {
  type: 'buff' | 'debuff';
  stat?: 'damageReductionPercent' | 'damageTakenMultiplier' | 'damageAmplificationPercent' | 'bonusDamagePercent' | 'flatBonusDamage' | 'evasionBonus' | 'parryBonus' | 'moveSpeedMultiplier';
  value?: number;
  durationMs: number;
  target?: 'self' | 'enemy' | 'party' | 'lowestAlly' | 'ally';
}

export interface SkillEffectCleanse {
  type: 'cleanse';
  target?: 'self' | 'lowestAlly' | 'party';
}

export interface SkillEffectTaunt {
  type: 'taunt';
  radiusTiles?: number;
  durationMs?: number;
}

export interface SkillEffectMove {
  type: 'move';
  moveType: 'dash' | 'leap' | 'teleportBehind' | 'blink' | 'retreat';
  rangeTiles?: number;
  distance?: number;
}

export interface SkillEffectResource {
  type: 'resource';
  energyRestore?: number;
  hpCost?: number;
  siphon?: number;
}

export interface SkillEffectReactive {
  type: 'reactive';
  windowStatus: string;
}

export interface SkillEffectRevive {
  type: 'revive';
  radiusTiles: number;
}

export interface SkillEffectConsumeStatus {
  type: 'consumeStatus';
  status: string;
}

export interface SkillEffectBeastCommand {
  type: 'beastCommand';
  action: 'strike' | 'heal' | 'buff' | 'taunt';
  multiplier?: number;
  fraction?: number;
  attackSpeedPercent?: number;
  damagePercent?: number;
  durationMs?: number;
  radiusTiles?: number;
}

export interface BeastCompanionConfig {
  hpPerClassLevel: number;
  damagePerClassLevel: number;
  followDistanceTiles: number;
  assistRadiusTiles: number;
  leashTiles: number;
  reviveHpFraction: number;
  killCreditTo: string;
  tamingExpPerKill: number;
}

export type SkillEffect =
  | SkillEffectDamage
  | SkillEffectApplyStatus
  | SkillEffectHeal
  | SkillEffectHealOverTime
  | SkillEffectShield
  | SkillEffectBuffDebuff
  | SkillEffectCleanse
  | SkillEffectTaunt
  | SkillEffectMove
  | SkillEffectResource
  | SkillEffectReactive
  | SkillEffectRevive
  | SkillEffectConsumeStatus
  | SkillEffectBeastCommand;

export interface SkillDef {
  id: string;
  name: string;
  energyCost: number;
  cooldownMs: number;
  damageMultiplier?: number;
  healAmount?: number;
  targetType?: 'enemy' | 'ally' | 'self';
  requirements: Requirement[];
  description?: string;
  ai?: SkillAiDef;
  effects?: SkillEffect[];
  durationOverrideReason?: string;
  stunDurationMs?: number;
  mitigationPercent?: number;
  durationMs?: number;
  radiusTiles?: number;
  damageImmunity?: boolean;
  accuracyBonus?: number;
  rangeTiles?: number;
  strikeCount?: number;
  damagePerHitMultiplier?: number;
  shieldAmount?: number;
  tickIntervalMs?: number;
  healPerTick?: number;
  executeThreshold?: number;
  executeMultiplier?: number;
  bleedChance?: number;
  hpCost?: number;
  drainPercent?: number;
  maxBonusEnergy?: number;
  bonusDamagePerEnergy?: number;
  stunChance?: number;
  reflectPercent?: number;
  distanceBonusMultiplier?: number;
  damageToEnergyPercent?: number;
  energyRegenPerSecond?: number;
  spellDamageMultiplier?: number;
  spellEnergyCostMultiplier?: number;
  bonusDamagePercent?: number;
  energySiphonOnHit?: number;
  parryBonus?: number;
  floatColor?: string;
  vfx?: string;
  proficiencyExp?: { proficiencyId: string; amount: number };
  partnerExp?: number;
}

export interface SkillsData {
  skills: SkillDef[];
}

export interface StatusEffectDef {
  energyRegenPerSecond?: number;
  id: string;
  name: string;
  durationMs?: number;
  tickIntervalMs: number;
  damagePerTick: number;
  color?: string;
  disablesActions?: boolean;
  disablesMovement?: boolean;
  interruptsAttack?: boolean;
  moveSpeedMultiplier?: number;
  isHarmful?: boolean;
  shieldAmount?: number;
  healPerTick?: number;
  holyBonusDamage?: number;
  flatBonusDamage?: number;
  damageAmplificationPercent?: number;
  damageReductionPercent?: number;
  damageTakenMultiplier?: number;
  evasionBonus?: number;
  accuracyReduction?: number;
  reflectPercent?: number;
  damageToEnergyPercent?: number;
  spellDamageMultiplier?: number;
  spellEnergyCostMultiplier?: number;
  bonusDamagePercent?: number;
  energySiphonOnHit?: number;
  counterOnHit?: { consume?: boolean };
  nextSpell?: {
    damageMultiplier: number;
    energyCostMultiplier: number;
  };
  parryBonus?: number;
  persistent?: boolean;
  actionFailChance?: number;
  misdirectChance?: number;
  outgoingDamageMultiplier?: number;
  disablesSkills?: boolean;
  undetectable?: boolean;
  breaksOnDamageDealt?: boolean;
}

export interface StatusEffectsData {
  statusEffects: StatusEffectDef[];
}

export interface ActiveStatusEffect {
  def: StatusEffectDef;
  remainingMs: number;
  nextTickMs: number;
  shieldHp?: number;
}

export type HiddenSkillTriggerType =
  | 'onIncomingAttack'
  | 'onMeleeAttacked'
  | 'onShieldAttacked'
  | 'onDodgeParryBlock'
  | 'onDamageTaken'
  | 'onOutOfCombatTick'
  | 'onManaTick';

export interface HiddenSkillEligibility {
  gear?: string;
  weaponCategories?: string[];
  shieldRequired?: boolean;
  meleeWeaponRequired?: boolean;
  magicProficiencyRequired?: boolean;
}

export interface HiddenSkillTierEffect {
  level: number;
  description: string;
  dodgeChance?: number;
  deflectDamage?: boolean;
  reflectPercent?: number;
  stunOnParry?: boolean;
  blockDamageReduction?: number;
  negateCrits?: boolean;
  counterDamageMultiplier?: number;
  canCrit?: boolean;
  chainAttack?: boolean;
  damageReduction?: number;
  negationChance?: number;
  healAmount?: number;
  burstHeal?: boolean;
  energyAmount?: number;
  burstEnergy?: boolean;
  inCombat?: boolean;
  cureOnTickChance?: number;
  resistApplicationChance?: number;
  poisonImmune?: boolean;
}

export interface HiddenSkillDef {
  id: string;
  name: string;
  triggerType: HiddenSkillTriggerType;
  eligibility: HiddenSkillEligibility;
  baseProcChance: number;
  procChancePerLevel: number;
  expPerProc: number;
  description: string;
  tierEffects: HiddenSkillTierEffect[];
  aggroReductionPerLevel?: number;
  minAggroMultiplier?: number;
  growthBandMultiplier?: number;
  growthCheckIntervalMs?: number;
}

export interface TameableSpeciesDef {
  enemyId: string;
  kind: 'predator' | 'livestock';
  tameItem: string;
  baseChance: number;
  hpThreshold: number;
}

export interface TamingConfig {
  species: TameableSpeciesDef[];
  chancePerTamingLevel: number;
  maxChance: number;
  expPerAttempt: number;
  expPerSuccess: number;
  rosterCap: number;
  channelDurationMs: number;
  rangeTiles: number;
  critterSpawn: {
    chance: number;
    critters: string[];
  };
}

export interface HusbandryProductionDef {
  feedItem: string;
  dailyProduct: string;
  dailyAmount: number;
  bonus?: {
    item: string;
    chance: number;
    amount: number;
  };
}

export interface HusbandryConfig {
  storageCapPerAnimal: number;
  extraProductPerLevel: number;
  maxExtraProductChance: number;
  expPerFeed: number;
  expPerCollect: number;
  penCapacity: number;
  production: Record<string, HusbandryProductionDef>;
}

export interface HiddenSkillsData {
  hiddenSkills: HiddenSkillDef[];
}

export type EntityState = 'idle' | 'moving' | 'chasing' | 'attacking' | 'returning' | 'downed' | 'dead' | 'channeling';

export type FoodQuality = 'common' | 'good' | 'excellent' | 'perfect';

export interface FoodQualityModifier {
  hungerMultiplier: number;
  buffDurationMs: number;
  hpRegenPerSec: number;
}

export interface FoodBuffDef {
  id: string;
  name: string;
  durationMs: number;
  hpRegenPerSec: number;
  description: string;
}

export interface FoodDef {
  id: string;
  name: string;
  icon?: string;
  hungerRestored: number;
  weight?: number;
  spoilageDays: number;
  buff?: FoodBuffDef;
  buffs?: string[];
  rarity?: string;
  recipeId?: string;
  qualities?: Record<FoodQuality, FoodQualityModifier>;
  description: string;
}

export interface FoodsData {
  foods: FoodDef[];
}

export interface ItemDef {
  id: string;
  name: string;
  weight: number;
  category?: string;
  icon?: string;
  description?: string;
  keepOnReturn?: boolean;
  healAmount?: number;
  healPercent?: number;
  energyPercent?: number;
  cooldownMs?: number;
  ingredient?: boolean;
  cookingTags?: string[];
  ingredientTier?: number;
  premium?: boolean;
  cures?: string[];
  coatingStatusId?: string;
  coatingChance?: number;
  throwDamage?: number;
  throwRangeTiles?: number;
  aoeRadiusTiles?: number;
  statusId?: string;
  statusChance?: number;
  teachesRecipeId?: string;
  rarity?: string;
}

export interface GearRarityTierDef {
  id: string;
  name: string;
  colour: string;
  statMultiplier: number;
  ingredientMultiplier: number;
  levelOffset: number;
}

export interface GearRarityDropEntry {
  rarity: string;
  chance: number;
}

export interface GearRarityEnemySpecificDropEntry {
  enemyId: string;
  rarity: string;
  chance: number;
}

export interface GearRarityDropsDef {
  commonKill: GearRarityDropEntry;
  eliteEpicKill: GearRarityDropEntry;
  bossKill: GearRarityDropEntry;
  lockedBox: GearRarityDropEntry[];
  enemySpecific: GearRarityEnemySpecificDropEntry[];
}

export interface GearRarityData {
  duplicateScrollExp: number;
  rarities: GearRarityTierDef[];
  bandByRegion: Record<string, number>;
  drops: GearRarityDropsDef;
}

export interface AlchemyConfig {
  coatings: {
    hitsPerApplication: number;
    maxHits: number;
  };
}

export interface ThrowingConfig {
  throwDamagePerLevel: number;
  throwExpPerHit: number;
  throwCooldownMs: number;
}

export interface ItemsData {
  items: ItemDef[];
}

export interface RecruitDef {
  name: string;
  avatarKey?: string;
  avatarIcon?: string;
  equippedWeaponId: string;
  introLine?: string;
  quote?: string;
}

export interface RecruitsData {
  fourth_member: RecruitDef;
}

export interface FoodItemInstance {
  id: string;
  name?: string;
  tier?: number;
  acquiredDay: number;
  instanceId: string;
  quality?: FoodQuality;
  foodId?: string;
  count?: number;
  computedDish?: any;
}

export type MoodTierName = 'high' | 'content' | 'low';

export interface MoodTierDef {
  tier: MoodTierName;
  name: string;
  minMood: number;
  combatDamageMultiplier: number;
  combatAccuracyBonus: number;
  alchemyYieldBonus: number;
  description: string;
}

export interface MoodEffectsData {
  hungerEnabled?: boolean;
  moodEnabled?: boolean;
  moodTiers: MoodTierDef[];
  roomQuality?: {
    bedroomMoodPerSecPerPoint: number;
    bedroomMoodCapPerSec: number;
    diningMoodPerSecPerPoint: number;
    diningMoodCapPerSec: number;
  };
}

export interface ExpTransaction {
  id: string; // proficiency/stat ID (e.g. 'short_swords', 'foraging')
  amount: number; // e.g. 2, 15
  memberName: string; // e.g. 'Valerie', 'Guild Hero'
  timestamp: number;
  currentLevel: number;
  currentExp: number;
  nextExp: number;
}

// Milestone — Water Terrain Generation: Tile & Obstacle Classification
export enum TileType {
  FLOOR = 0, // Walkable floor
  WALL = 1,  // Impassable wall/bedrock
  WATER = 2  // Impassable water terrain (hard movement obstacle, interactable from adjacent tiles)
}

export const TILE_FLOOR = TileType.FLOOR;
export const TILE_WALL = TileType.WALL;
export const TILE_WATER = TileType.WATER;

export interface DungeonWaterConfig {
  enabled: boolean;
  chancePerEligibleRoom: number;
  eligibleRoomTypes: DungeonRoomType[];
  minPoolSize: number;
  maxPoolSize: number;
}

// Milestone 13 & 34: Procedural Dungeon Generation Types
export type DungeonRoomType = 'entrance' | 'gathering' | 'light_combat' | 'heavy_combat' | 'boss';

export interface DungeonRoomConfig {
  weight?: number;
  bushesRange: [number, number];
  enemiesRange: [number, number];
}

export interface DungeonConfig {
  _comment?: string;
  mapWidth: number;
  mapHeight: number;
  tileSize: number;
  roomCount: {
    min: number;
    max: number;
  };
  roomSize: {
    minWidth: number;
    maxWidth: number;
    minHeight: number;
    maxHeight: number;
  };
  corridorWidth: number;
  roomTypes: {
    gathering: DungeonRoomConfig;
    light_combat: DungeonRoomConfig;
    heavy_combat: DungeonRoomConfig;
    boss?: DungeonRoomConfig;
  };
  enemyPool: string[];
  bossEnemyId?: string;
  bossPool?: string[];
  bossRoom?: boolean;
  bossMilestoneInterval?: number;
  bossRandomChance?: number;
  eliteEnemyId?: string;
  eliteChance?: number;
  epicEnemyId?: string;
  epicChance?: number;
  crystalPlacement?: string;
  depthScaling?: DepthScalingConfig;
  floorRespawnTimerSec?: number;
  regions?: DungeonRegionDef[];
  water?: DungeonWaterConfig;
}

export interface RegionEnemyPoolEntry {
  enemyId: string;
  weight: number;
  type?: 'core' | 'carry_over';
}

export interface DungeonRegionDef {
  id: string;
  name: string;
  minFloor: number;
  maxFloor?: number;
  walkableTexture: string;
  obstacleTexture: string;
  waterTexture?: string;
  accentColor: string;
  tagline?: string;
  depthScalingOffset?: number;
  bossEnemyId?: string;
  eliteEnemyId?: string | null;
  epicEnemyId?: string | null;
  corePercentage?: number;
  carryOverPercentage?: number;
  enemyPool?: RegionEnemyPoolEntry[];
}

export interface DepthScalingConfig {
  eliteChancePerFloor?: number;
  maxEliteChance?: number;
  epicChancePerFloor?: number;
  maxEpicChance?: number;
  bossRandomChancePerFloor?: number;
  maxBossRandomChance?: number;
}

export interface DungeonRoom {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  centerX: number;
  centerY: number;
  type: DungeonRoomType;
}

export interface EnemySpawnDef {
  enemyId: string;
  x: number;
  y: number;
  roomIndex: number;
  vaultFeatureId?: string;
}

export interface GatheringLootEntry {
  itemId?: string;
  resourceId?: string;
  name?: string;
  weight?: number;
  count?: number;
  yieldCount?: number;
}

export interface GatheringNodeDef {
  id: string;
  name: string;
  skillId: string;
  resourceId: string;
  yieldCount: number;
  expGranted: number;
  channelDurationMs: number;
  respawnTimeMs: number;
  textureKey: string;
  textureDepletedKey: string;
  label: string;
  depletedLabel: string;
  color: string;
  actionVerb: string;
  lootTable?: GatheringLootEntry[];
  requiredToolItemId?: string;
  bonusLootPerk?: string;
  bonusClassExp?: { classId: string; amount: number }[];
  regionTables?: Record<string, { item: string; weight: number }[]>;
}

export interface GatheringNodesConfig {
  defaultChannelDurationMs: number;
  interruptOnDamage: boolean;
  debugRespawnTimeMs: number;
  nodes: Record<string, GatheringNodeDef>;
}

export interface GatheringNodeSpawnDef {
  x: number;
  y: number;
  roomIndex: number;
  nodeTypeId: string;
}

export interface BushSpawnDef {
  x: number;
  y: number;
  roomIndex: number;
  nodeTypeId?: string;
}

export type HiddenFeatureKind =
  | 'cache'
  | 'secret_door'
  | 'lever'
  | 'locked_chest'
  | 'tile_puzzle'
  | 'rune_altar'
  | 'inscription'
  | 'cracked_wall';

export type ChestTier = 'simple' | 'sturdy' | 'masterwork';

export interface HiddenFeature {
  id: string;
  kind: HiddenFeatureKind;
  x: number;
  y: number;
  roomIndex: number;
  tiles?: GridPos[];
  stepReveal?: boolean;
  data?: Record<string, any>;
}

export interface PuzzleConfig {
  perceptionExpOnReveal: {
    secret_door: number;
    lever: number;
    locked_chest: number;
    trap: number;
    tile_puzzle: number;
    rune_altar: number;
    inscription: number;
    cracked_wall: number;
    [key: string]: number;
  };
  lockpickExp: {
    doorSuccess: number;
    chestSuccess: number;
    lever: number;
    disarm: number;
    fail: number;
  };
  vault: {
    minFloor: number;
    chancePerFloor: number;
    enemyMultiplier: number;
    nodeMultiplier: number;
    doorLockPenalty: number;
  };
  chest: {
    minFloor: number;
    maxPerFloor: number;
    chancePerSlot: number;
    tiers: Record<ChestTier, { lockPenalty: number; lootRolls: number; expMultiplier: number }>;
    tierWeightsByFloorBand: Array<{
      maxFloor: number;
      simple: number;
      sturdy: number;
      masterwork: number;
    }>;
    trapChance: number;
  };
  trap: {
    disarmPenalty: number;
    bladeDamagePercent: number;
    bonusLootRolls: number;
    types: Array<'poison' | 'blade'>;
  };
  tilePuzzle: {
    minFloor: number;
    chancePerFloor: number;
    minScrambledTiles: number;
    solveExp: number;
    lootRolls: number;
    parBonusLootRolls: number;
  };
  runeAltar: {
    minFloor: number;
    chancePerFloor: number;
    sequenceLengthByFloor: Array<{ maxFloor: number; length: number }>;
    readExp: number;
    solveExp: number;
    lootRolls: number;
    maxWrong: number;
    lockoutMs: number;
    blessingStatusId: string;
  };
  crackedWall: {
    minFloor: number;
    chancePerFloor: number;
    tunnelLengthMin: number;
    tunnelLengthMax: number;
    channelMs: number;
    miningExp: number;
    alcoveNodeCount: number;
  };
}

export interface GeneratedDungeon {
  width: number;
  height: number;
  gridMatrix: number[][]; // TileType: 0 = walkable floor, 1 = obstacle/wall, 2 = water terrain
  rooms: DungeonRoom[];
  portalPos: GridPos;
  crystalPos: GridPos;
  enemySpawns: EnemySpawnDef[];
  bushSpawns: BushSpawnDef[];
  waterTiles?: GridPos[];
  seed?: number;
  band?: number;
  overgrownGrove?: { roomIndex: number; treantPos: GridPos } | null;
  groveEligible?: boolean;
  hiddenCaches?: { x: number; y: number; roomIndex: number }[];
  hiddenFeatures?: HiddenFeature[];
  crystalRoomIdx?: number;
}

export interface DynamicObstaclesConfig {
  soft?: GridPos[]; // eligible for corridor bottleneck fallback (friendly party members)
  hard?: GridPos[]; // hard non-negotiable obstacles (living enemies)
}

// Milestone 38: Lockpicking & Locked Box
export interface LockedBoxReward {
  type: 'research_points' | 'item' | 'resource';
  id: string;
  name: string;
  count: number;
  isRare?: boolean;
}

export interface LockpickAttemptResult {
  success: boolean;
  expGained: number;
  rewards: LockedBoxReward[];
  message: string;
  memberName: string;
  newLevel?: number;
  leveledUp?: boolean;
  rollsAttempted?: number;
  lockpicksConsumed?: number;
  boxBroken?: boolean;
  boxPreserved?: boolean;
  treasureSenseProcced?: boolean;
}

// Stat Gains & Progression Level Up
export interface StatGainCategoryDef {
  maxHpPerLevel?: number;
  maxEnergyPerLevel?: number;
  inCombatEnergyRegenPerLevel?: number;
}

export interface StatGainsData {
  categories: Record<string, StatGainCategoryDef>;
  criticalHpMultiplier: number;
  assignments: Record<string, string>;
  baseAttributes?: { str: number; dex: number; int: number };
  damageMultiplierPerAttributePoint?: number;
  classLevelAttributeGain?: number;
  attributeGains?: Record<string, { str?: number; dex?: number; int?: number }>;
}

export interface StatGainsResult {
  hpGain: number;
  critHpGain: number;
  energyGain: number;
  regenGain: number;
  strength: number;
  dexterity: number;
  intelligence: number;
  strMultiplier: number;
  dexMultiplier: number;
  intMultiplier: number;
}

export interface ProgressionLevelUpEvent {
  type: 'proficiency' | 'class';
  id: string;
  level: number;
  levelsGained: number;
  memberName?: string;
}


export interface CropDef {
  seedId: string;
  produceId: string;
  growthDays: number;
  yieldCount: number;
  randomPool?: string[];
}

export interface CropsConfig {
  crops: Record<string, CropDef>;
}

export interface CookingConfig {
  ingredientDropChance: number;
  lostRecipeChanceByTier: Record<string, number>;
  peppercornSeedChance: number;
  chefBonusRollFactor: number;
  herbRollChance: number;
  saffronRollChance: number;
  cinnamonRollChance: number;
}

export interface CampPerksConfig {
  perkMaxEffectiveLevel: number;
  survivalistCostReductionPerLevel: number;
  survivalistTimeReductionPerLevel: number;
  trailblazerDurationBonusPerLevel: number;
  wildernessWardenDetectionPpPerLevel: number;
  wildernessWardenRadiusBonus: number;
  wildernessWardenSenseDurationMs: number;
  grandSurvivalistCombatSetupAllowed: boolean;
  grandSurvivalistCostMultiplier: number;
  grandSurvivalistChannelMs: number;
}

export interface CampConfig {
  setupCost: Record<string, number>;
  setupChannelMs: number;
  campRadiusTiles: number;
  campRegenMultiplier: number;
  respawnHpPercent: number;
  minRestSecondsForBuff: number;
  campRestedStatusId: string;
  classExp: {
    onSetup: number;
    onBreakBuff: number;
  };
  excludedRooms: string[];
  perks: CampPerksConfig;
}

export interface CraftingRanksData {
  perkCap: number;
  builderExpPerPlacement?: number;
  ranks: {
    apprentice: { levelCap: number; perkCap: number };
    journeyman: { unlockProficiency: number; unlockPrereqLevel: number; perkCap: number; refundUnitCount: number };
    master: { unlockProficiency: number; unlockPrereqLevel: number; perkCap: number; maxCombinedGearBonus: number };
    grandmaster: { unlockProficiency: number; unlockPrereqLevel: number; perkCap: number; exceptionalGearBonusPercent: number; exceptionalStackableYieldMultiplier: number };
  };
  professions: Record<string, { apprentice: string; journeyman: string; master: string; grandmaster: string }>;
}

export interface TreasureHunterConfig {
  keenSearchPerkPercentMax?: number;
  pickmasterDivisor?: number;
  expPerHiddenCacheRevealed?: number;
  expPerSuccessfulPick?: number;
  expPerLockedBoxOpened?: number;
}

export interface LuckConfig {
  baseProcChance: number;
  procChancePerLevel: number;
  fortuneTriggerChance: number;
  ladyFortuneExpPerLuckProc: number;
  ladyFortuneExpPerFortuneTrigger: number;
  fortunesFavorMultiplierPerPerk: number;
  goldenTouchIngredientDropChancePerPerk: number;
  jackpotExtraRollMultiplier: number;
  fortunesShieldChancePerPerk: number;
  fortunesShieldMaxChance: number;
  critChanceBase: number;
  critChancePerLevel: number;
  critDamageBaseMultiplier: number;
  critDamagePerLevelMultiplier: number;
  lifeStealPerLevel: number;
  treasureHunter?: TreasureHunterConfig;
}

export interface MerchantConfig {
  visitIntervalDays: number;
  visitLengthDays: number;
  firstVisitDelayDays: number;
  stockSlots: number;
  valuePerIngredientUnit: number;
  valuePerRequiredLevel: number;
  rarityMultiplier: Record<string, number>;
  foodQualityMultiplier: Record<string, number>;
  hagglingPerLevel: number;
}

export interface MerchantStockEntry {
  id: string;
  kind: 'weapon' | 'armor' | 'item' | 'recipeScroll';
  refId: string;
  price: number;
  weight: number;
}

export interface MerchantStockData {
  stock: MerchantStockEntry[];
}

export interface MerchantStockItem extends MerchantStockEntry {
  sold: boolean;
  name?: string;
  description?: string;
  rarity?: string;
}

export interface SellableItemEntry {
  key: string;
  id: string;
  name: string;
  itemOrInstance: any;
  count: number;
  unitPrice: number;
  locationName: string;
  sourceHolder: any;
}

export interface MerchantVisitState {
  placed: boolean;
  present: boolean;
  nextArrivalDay: number;
  departureDay?: number;
  visitNumber: number;
  stock: MerchantStockItem[];
}

