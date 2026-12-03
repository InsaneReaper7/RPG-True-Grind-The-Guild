import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Module from 'node:module';
import { fileURLToPath } from 'node:url';

// 1. Intercept phaser3spectorjs require if Phaser WebGL debug probes for it
const originalRequire = (Module as any).prototype.require;
(Module as any).prototype.require = function (id: string) {
  if (id === 'phaser3spectorjs') {
    return {};
  }
  return originalRequire.apply(this, arguments);
};

if (typeof (global as any).window === 'undefined') {
  const noop = () => {};
  (global as any).window = {
    addEventListener: noop,
    removeEventListener: noop,
    location: { href: 'http://localhost' },
    focus: noop,
    navigator: { userAgent: 'node' }
  };
  (globalThis as any).window = (global as any).window;
  const dummyCtx: any = new Proxy({
    fillStyle: '',
    globalCompositeOperation: '',
    getImageData: () => ({ data: [0, 0, 0, 0] }),
    createImageData: () => ({ data: [0, 0, 0, 0] })
  }, {
    get(target, prop) {
      if (prop in target) return (target as any)[prop];
      return noop;
    },
    set(target, prop, value) {
      (target as any)[prop] = value;
      return true;
    }
  });
  (global as any).document = {
    createElement: () => ({
      getContext: () => dummyCtx,
      style: {}
    }),
    addEventListener: noop,
    removeEventListener: noop,
    documentElement: {},
    body: {}
  };
  (globalThis as any).document = (global as any).document;
  (global as any).Image = class Image {};
  (global as any).HTMLCanvasElement = class HTMLCanvasElement {};
}

// Setup node mock fetch to read actual project JSON files
(global as any).fetch = async (url: string) => {
  const cleanPath = url.startsWith('/') ? url.slice(1) : url;
  const content = fs.readFileSync(path.join(rootDir, cleanPath), 'utf8');
  return {
    json: async () => JSON.parse(content)
  };
};

import { ProgressionSystem } from '../src/systems/ProgressionSystem.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const classesData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/classes.json'), 'utf8'));
const skillsData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/skills.json'), 'utf8'));
const statusEffectsData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/statusEffects.json'), 'utf8'));
const playerData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/player.json'), 'utf8'));
const weaponsData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/weapons.json'), 'utf8'));
const statGainsData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/statGains.json'), 'utf8'));
const hiddenSkillsData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/hiddenSkills.json'), 'utf8'));

console.log('=== DATA LINT GLOBAL GUARD TEST ===\n');

// 1. Skill and class IDs are unique
console.log('1. Checking ID uniqueness...');
const classIds = new Set<string>();
for (const c of classesData.classes) {
  assert.ok(!classIds.has(c.id), `Duplicate class ID found: "${c.id}"`);
  classIds.add(c.id);
}
assert.strictEqual(classIds.size, classesData.classes.length, 'All class IDs must be unique');

const skillIds = new Set<string>();
for (const s of skillsData.skills) {
  assert.ok(!skillIds.has(s.id), `Duplicate skill ID found: "${s.id}"`);
  skillIds.add(s.id);
}
assert.strictEqual(skillIds.size, skillsData.skills.length, 'All skill IDs must be unique');
console.log(`✓ PASS: ${classIds.size} class IDs and ${skillIds.size} skill IDs are unique.\n`);

// 2. Every combat (non-crafting) class has exactly 5 skills
console.log('2. Checking combat class skill counts...');
const combatClasses = classesData.classes.filter(
  (c: any) => c.category !== 'crafting' && c.tier !== 'crafting' && !c.isCrafting
);
assert.strictEqual(combatClasses.length, 97, 'There must be exactly 97 combat classes');
const craftingClasses = classesData.classes.filter(
  (c: any) => c.category === 'crafting' || c.tier === 'crafting' || c.isCrafting
);
assert.strictEqual(craftingClasses.length, 54, 'There must be exactly 54 crafting classes');

const classSkillsMap = new Map<string, string[]>();
for (const c of combatClasses) {
  classSkillsMap.set(c.id, []);
}

for (const s of skillsData.skills) {
  const req = (s.requirements || []).find((r: any) => r.type === 'classLevel');
  if (req && classSkillsMap.has(req.target)) {
    classSkillsMap.get(req.target)!.push(s.id);
  }
}

for (const c of combatClasses) {
  const skillsForClass = classSkillsMap.get(c.id) || [];
  assert.strictEqual(
    skillsForClass.length,
    5,
    `Combat class "${c.id}" must have exactly 5 skills (found ${skillsForClass.length}: ${skillsForClass.join(', ')})`
  );
}
console.log(`✓ PASS: All ${combatClasses.length} combat classes have exactly 5 skills.\n`);

// 3. Every applyStatus / requiresTargetStatus / requiresSelfStatus status exists in statusEffects.json
console.log('3. Checking status effect references...');
const validStatusIds = new Set<string>(statusEffectsData.statusEffects.map((s: any) => s.id));

for (const s of skillsData.skills) {
  for (const eff of s.effects || []) {
    if (eff.type === 'applyStatus') {
      assert.ok(
        validStatusIds.has(eff.status),
        `Skill "${s.id}" applyStatus references unknown status "${eff.status}"`
      );
    }
    if (eff.requiresTargetStatus) {
      assert.ok(
        validStatusIds.has(eff.requiresTargetStatus.status),
        `Skill "${s.id}" requiresTargetStatus references unknown status "${eff.requiresTargetStatus.status}"`
      );
    }
    if (eff.requiresSelfStatus) {
      assert.ok(
        validStatusIds.has(eff.requiresSelfStatus.status),
        `Skill "${s.id}" requiresSelfStatus references unknown status "${eff.requiresSelfStatus.status}"`
      );
    }
  }
}
console.log(`✓ PASS: All status references exist in statusEffects.json (${validStatusIds.size} valid statuses).\n`);

// 4. Every requirement target exists, recursing into anyOf/oneOf
console.log('4. Checking requirement targets (recursing into anyOf/oneOf)...');
const validProficiencies = new Set<string>([
  ...Object.keys(playerData.proficiencies || {}),
  'short_swords', 'longswords', 'greatswords', 'daggers', 'katana', 'spears',
  'mace', 'bows', 'crossbows', 'throwing_weapons', 'fist', 'staff', 'druid_staff',
  'shields', 'light_armor', 'medium_armor', 'heavy_armor',
  'arcane_magic', 'fire_magic', 'water_magic', 'ice_magic', 'earth_magic',
  'nature_magic', 'lightning_magic', 'wind_magic', 'holy_magic', 'dark_magic', 'healing_magic',
  'blacksmithing', 'armorsmithing', 'alchemy', 'bowyer', 'enchanting',
  'mining', 'woodcutting', 'foraging', 'digging', 'fishing', 'gardening',
  'skinning', 'butchering', 'lockpicking', 'perception', 'construction', 'cooking',
  'evasion', 'parry', 'block', 'counterattack', 'resilience',
  'health_regen', 'mana_regen', 'energy_regen', 'dual_wielding'
]);

// Include hidden skills
for (const h of hiddenSkillsData.hiddenSkills) {
  if (h.id) validProficiencies.add(h.id);
}

// Include weapons categories and IDs
for (const w of weaponsData.weapons) {
  if (w.id) validProficiencies.add(w.id);
  if (w.category) validProficiencies.add(w.category);
  if (w.proficiencyId) validProficiencies.add(w.proficiencyId);
}

function checkRequirement(req: any, context: string): void {
  if (!req) return;
  if (req.type === 'classLevel') {
    assert.ok(
      classIds.has(req.target),
      `In ${context}: classLevel target "${req.target}" does not exist in classes.json`
    );
  } else if (req.type === 'proficiency') {
    assert.ok(
      validProficiencies.has(req.target),
      `In ${context}: proficiency target "${req.target}" is not a recognized proficiency`
    );
  }
  const children = req.of || req.anyOf || req.oneOf || req.requirements;
  if (Array.isArray(children)) {
    for (const child of children) {
      checkRequirement(child, context);
    }
  }
}

for (const c of classesData.classes) {
  for (const r of c.requirements || []) {
    checkRequirement(r, `class "${c.id}"`);
  }
}

for (const s of skillsData.skills) {
  for (const r of s.requirements || []) {
    checkRequirement(r, `skill "${s.id}"`);
  }
}
console.log('✓ PASS: Every requirement target exists across all classes and skills.\n');

// 5. applyStatus.durationMs appears only on poison, or with durationOverrideReason
console.log('5. Checking applyStatus.durationMs rule...');
let poisonCount = 0;
let overrideCount = 0;

for (const s of skillsData.skills) {
  for (const eff of s.effects || []) {
    if (eff.type === 'applyStatus' && eff.durationMs !== undefined) {
      const hasReason = eff.durationOverrideReason !== undefined || (s as any).durationOverrideReason !== undefined;
      const isPoison = eff.status === 'poison';
      assert.ok(
        isPoison || hasReason,
        `Skill "${s.id}" has applyStatus.durationMs (${eff.durationMs}ms) for "${eff.status}", but durationMs is only allowed for poison or with durationOverrideReason`
      );
      if (isPoison) poisonCount++;
      if (hasReason && !isPoison) overrideCount++;
    }
  }
}
assert.strictEqual(overrideCount, 4, 'Exactly 4 non-poison skills must have durationOverrideReason');
console.log(`✓ PASS: applyStatus.durationMs verified (${poisonCount} poison, ${overrideCount} durationOverrideReason overrides).\n`);

// 6. Every skill has effects, ai and a description
console.log('6. Checking skill definition completeness...');
for (const s of skillsData.skills) {
  assert.ok(Array.isArray(s.effects) && s.effects.length > 0, `Skill "${s.id}" must have non-empty effects array`);
  assert.ok(s.ai && typeof s.ai === 'object', `Skill "${s.id}" must have an ai definition object`);
  assert.ok(typeof s.ai.role === 'string' && s.ai.role.length > 0, `Skill "${s.id}" ai must have role`);
  assert.ok(typeof s.ai.priority === 'number', `Skill "${s.id}" ai must have numeric priority`);
  assert.ok(typeof s.description === 'string' && s.description.trim().length > 0, `Skill "${s.id}" must have a non-empty description`);
}
// 7. Weapon scaling completeness: every non-magic, non-offhand weapon has damagePerLevel > 0
console.log('7. Checking weapon levelBonus.damagePerLevel rule...');
for (const w of weaponsData.weapons) {
  if (w.category !== 'magic' && w.category !== 'offhand') {
    assert.ok(
      w.levelBonus && typeof w.levelBonus.damagePerLevel === 'number' && w.levelBonus.damagePerLevel > 0,
      `Weapon "${w.id}" (${w.category}) must have levelBonus.damagePerLevel > 0`
    );
  }
}
console.log('✓ PASS: All non-magic, non-offhand weapons have positive damagePerLevel.\n');

// 8. Stat gains proficiency coverage: every proficiency registered in ProgressionSystem defaults is assigned exactly once in statGains.json
console.log('8. Checking stat gains proficiency assignment rule...');
assert.ok(statGainsData && typeof statGainsData === 'object', 'statGains.json must exist and be valid JSON');
assert.ok(statGainsData.categories && typeof statGainsData.categories === 'object', 'statGains.json must have categories');
assert.ok(statGainsData.assignments && typeof statGainsData.assignments === 'object', 'statGains.json must have assignments');

const prog = new ProgressionSystem(classesData);
const defaultProficiencies = Array.from(prog.getAllProficiencyStats().keys());
const assignedProficiencies = Object.keys(statGainsData.assignments);

// Check 1: Every registered default proficiency is assigned exactly once
for (const profId of defaultProficiencies) {
  assert.ok(
    profId in statGainsData.assignments,
    `ProgressionSystem default proficiency "${profId}" is missing from statGains.json assignments`
  );
  const cat = statGainsData.assignments[profId];
  assert.ok(
    cat === 'excluded' || cat in statGainsData.categories,
    `Proficiency "${profId}" assigned to unknown category "${cat}" in statGains.json`
  );
}

// Check 2: Every assigned proficiency exists in default proficiencies (no phantom assignments)
for (const assignedId of assignedProficiencies) {
  assert.ok(
    defaultProficiencies.includes(assignedId),
    `statGains.json assigns unknown proficiency "${assignedId}" not found in ProgressionSystem defaults`
  );
}

assert.strictEqual(
  assignedProficiencies.length,
  defaultProficiencies.length,
  `Assigned proficiencies count (${assignedProficiencies.length}) must match ProgressionSystem defaults (${defaultProficiencies.length})`
);
console.log(`✓ PASS: All ${defaultProficiencies.length} proficiencies in ProgressionSystem defaults are assigned exactly once in statGains.json.\n`);

// 9. If spellDamageMultiplier is present on a class, it must be a number > 0 and <= 2
console.log('9. Checking class spellDamageMultiplier values...');
for (const c of classesData.classes) {
  if (c.spellDamageMultiplier !== undefined) {
    assert.strictEqual(
      typeof c.spellDamageMultiplier,
      'number',
      `Class "${c.id}" spellDamageMultiplier must be a number`
    );
    assert.ok(
      c.spellDamageMultiplier > 0 && c.spellDamageMultiplier <= 2,
      `Class "${c.id}" spellDamageMultiplier must be > 0 and <= 2 (found ${c.spellDamageMultiplier})`
    );
  }
}
console.log('✓ PASS: All spellDamageMultiplier values are numbers > 0 and <= 2.\n');

// 10. Food & Cooking Data Integrity Guard
console.log('10. Checking Food & Cooking data integrity...');
const itemsData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/items.json'), 'utf8'));
const cookingRecipesData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/cookingRecipes.json'), 'utf8'));
const cropsData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/crops.json'), 'utf8'));
const gatheringNodesData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/gatheringNodes.json'), 'utf8'));
const enemiesData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/enemies.json'), 'utf8'));
const cookingConfigData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/cookingConfig.json'), 'utf8'));

const itemMap = new Map(itemsData.items.map((it: any) => [it.id, it]));

// 10a. Dead IDs must be absent
const deadIds = ['raw_meat', 'monster_meat', 'wolf_meat', 'raw_fish', 'vegetable'];
for (const dId of deadIds) {
  assert.ok(!itemMap.has(dId), `Dead legacy ID "${dId}" must not exist in items.json`);
}

// 10b. Fishing table sum is exactly 100
const fishingNode = gatheringNodesData.nodes?.fishing_spot;
assert.ok(fishingNode?.lootTable, 'fishing_spot must have lootTable');
const fishingWeightSum = fishingNode.lootTable.reduce((sum: number, e: any) => sum + (e.weight || 0), 0);
assert.strictEqual(fishingWeightSum, 100, `Fishing table weights must sum to exactly 100 (got ${fishingWeightSum})`);

// 10c. Crops config validity
for (const [seedId, crop] of Object.entries(cropsData.crops) as [string, any][]) {
  assert.ok(itemMap.has(seedId), `Crop seed "${seedId}" must exist in items.json`);
  assert.ok(itemMap.has(crop.produceId), `Crop produce "${crop.produceId}" must exist in items.json`);
}

// 10d. Recipe ingredient validity
const validTags = ['meat', 'fish', 'shellfish', 'vegetable', 'herb', 'spice', 'seasoning'];
for (const r of cookingRecipesData.recipes) {
  if (r.id === 'burnt_mush') continue;
  assert.ok(r.slots && r.slots.length >= 2 && r.slots.length <= 5, `Recipe ${r.id} must have 2..5 slots`);
  for (const s of r.slots) {
    if (s.item) {
      const it = itemMap.get(s.item);
      assert.ok(it, `Recipe ${r.id} slot item "${s.item}" must exist in items.json`);
      assert.ok(it.ingredient, `Recipe ${r.id} slot item "${s.item}" must have ingredient: true`);
    }
    if (s.tag) {
      assert.ok(validTags.includes(s.tag), `Recipe ${r.id} slot tag "${s.tag}" must be valid`);
    }
  }
}

// 10e. Enemy scroll drops
const allowedTiers = Object.keys(cookingConfigData.lostRecipeChanceByTier);
for (const enemy of enemiesData.enemies) {
  if (enemy.lostRecipeScrolls) {
    assert.ok(allowedTiers.includes(enemy.tier), `Enemy ${enemy.id} tier "${enemy.tier}" must be in lostRecipeChanceByTier`);
    for (const sId of enemy.lostRecipeScrolls) {
      const it = itemMap.get(sId);
      assert.ok(it, `Scroll "${sId}" in enemy ${enemy.id} must exist in items.json`);
      assert.strictEqual(it.category, 'consumables', `Scroll "${sId}" must be consumables category`);
    }
  }
}
console.log('✓ PASS: All Food & Cooking data integrity rules verified.\n');

// 11. Gear Rarity & Drop-Only Gear integrity (Milestone 7)
console.log('11. Checking Gear Rarity & Drop-Only Gear integrity...');
const gearRarityData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/gearRarity.json'), 'utf8'));
const armorsData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/armors.json'), 'utf8'));
const bsData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/blacksmithRecipes.json'), 'utf8'));
const asData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/armorsmithRecipes.json'), 'utf8'));
const byData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/bowyerRecipes.json'), 'utf8'));
const tlData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/tailoringRecipes.json'), 'utf8'));
const jcData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/jewelcraftingRecipes.json'), 'utf8'));

const expectedTiers = ['common', 'uncommon', 'rare', 'very_rare', 'mythical', 'legendary'];
assert.strictEqual(gearRarityData.rarities.length, 6, 'Must define exactly 6 rarity tiers');
for (const tierId of expectedTiers) {
  const t = gearRarityData.rarities.find((r: any) => r.id === tierId);
  assert.ok(t, `Tier "${tierId}" must exist in gearRarity.json`);
  assert.ok(t.colour && t.colour.startsWith('#'), `Tier "${tierId}" must have hex colour`);
}

const expectedPieces = [
  'gravewardens_blade', 'boneguard_cap', 'cryptstalker_bow', 'ossuary_plate',
  'wardens_cleaver', 'spidersilk_vestment', 'deepwater_katana', 'orcbreaker_mace',
  'delvers_crossbow', 'colossus_halberd', 'ember_fangs', 'cinderguard_helm',
  'ashen_lance', 'magmaheart_pendant', 'tyrants_greatblade', 'rimewalker_hood',
  'glacier_chakrams', 'yetihide_armor', 'frostfang_longbow', 'sovereigns_pike',
  'worldsplitter', 'everwinter_plate', 'dawnbreaker', 'heart_of_winter'
];
assert.strictEqual(expectedPieces.length, 24, 'Must verify all 24 drop-only rarity pieces');

const allWeaponsList = weaponsData.weapons;
const allArmorsList = armorsData.armors;
const allRecipesList = [...bsData.recipes, ...asData.recipes, ...byData.recipes, ...tlData.recipes, ...jcData.recipes];

for (const pId of expectedPieces) {
  const weapon = allWeaponsList.find((w: any) => w.id === pId);
  const armor = allArmorsList.find((a: any) => a.id === pId);
  const piece = weapon || armor;
  assert.ok(piece, `Piece "${pId}" must exist in weapons.json or armors.json`);
  assert.ok(piece.rarity && expectedTiers.includes(piece.rarity), `Piece "${pId}" must have valid rarity`);
  assert.ok(piece.description && piece.description.length > 5, `Piece "${pId}" must have an evocative description`);

  const recipe = allRecipesList.find((r: any) => r.id === pId);
  assert.ok(recipe, `Recipe "${pId}" must exist in blacksmithing, armorsmithing, bowyer, tailoring, or jewelcrafting recipes`);
  assert.strictEqual(recipe.requiresScroll, true, `Recipe "${pId}" must have requiresScroll: true`);
  assert.strictEqual(recipe.rarity, piece.rarity, `Recipe "${pId}" rarity must match piece rarity`);

  const scrollId = 'gear_recipe_' + pId;
  const scroll = itemMap.get(scrollId);
  assert.ok(scroll, `Scroll "${scrollId}" must exist in items.json`);
  assert.strictEqual(scroll.category, 'recipes', `Scroll "${scrollId}" category must be "recipes"`);
  assert.strictEqual(scroll.teachesRecipeId, pId, `Scroll "${scrollId}" teachesRecipeId must be "${pId}"`);
  assert.strictEqual(scroll.rarity, piece.rarity, `Scroll "${scrollId}" rarity must match piece rarity`);
  assert.strictEqual(scroll.weight, 0.1, `Scroll "${scrollId}" weight must be 0.1`);
}

assert.ok(gearRarityData.bandByRegion, 'Must define bandByRegion in gearRarity.json');
assert.ok(gearRarityData.drops, 'Must define drops block in gearRarity.json');
console.log('✓ PASS: All 24 rarity gear pieces, station recipes, scrolls, and rarity tiers verified.\n');

// 12. Beast Companion Configuration Guard
console.log('12. Checking Beast Companion configuration...');
const beastConfig = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/beastCompanionConfig.json'), 'utf8'));
assert.strictEqual(beastConfig.killCreditTo, 'owner', 'beastCompanionConfig.killCreditTo must be "owner"');
assert.ok(typeof beastConfig.hpPerClassLevel === 'number' && beastConfig.hpPerClassLevel > 0);
assert.ok(typeof beastConfig.damagePerClassLevel === 'number' && beastConfig.damagePerClassLevel > 0);
assert.ok(typeof beastConfig.followDistanceTiles === 'number' && beastConfig.followDistanceTiles > 0);
assert.ok(typeof beastConfig.assistRadiusTiles === 'number' && beastConfig.assistRadiusTiles > 0);
assert.ok(typeof beastConfig.leashTiles === 'number' && beastConfig.leashTiles > 0);
assert.ok(typeof beastConfig.reviveHpFraction === 'number' && beastConfig.reviveHpFraction > 0);
assert.ok(typeof beastConfig.tamingExpPerKill === 'number' && beastConfig.tamingExpPerKill > 0);
console.log('✓ PASS: Beast companion configuration and killCreditTo verified.\n');

// 13. Merchant Economy & Rarity Multiplier Guard (Milestone 9)
console.log('13. Checking Merchant economy rarity multiplier and gear rarity integrity...');
const merchantConfig = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/merchantConfig.json'), 'utf8'));
const validRarityIds = gearRarityData.rarities.map((r: any) => r.id);
const multiplierKeys = Object.keys(merchantConfig.rarityMultiplier);
assert.deepStrictEqual(
  multiplierKeys.sort(),
  [...validRarityIds].sort(),
  'merchantConfig.rarityMultiplier keys must equal the IDs in gearRarity.json'
);

// Every weapon, armor, and recipe with a rarity property must be one of the valid rarity IDs
for (const w of weaponsData.weapons) {
  if (w.rarity) {
    assert.ok(validRarityIds.includes(w.rarity), `Weapon "${w.id}" has invalid rarity "${w.rarity}"`);
  }
}
for (const a of armorsData.armors) {
  if (a.rarity) {
    assert.ok(validRarityIds.includes(a.rarity), `Armor "${a.id}" has invalid rarity "${a.rarity}"`);
  }
}
const alcData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/alchemyRecipes.json'), 'utf8'));
const cookData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/cookingRecipes.json'), 'utf8'));
const woodData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/woodworkingRecipes.json'), 'utf8'));
const stoneData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/stonemasonRecipes.json'), 'utf8'));
const allStationRecipes = [
  ...bsData.recipes,
  ...asData.recipes,
  ...byData.recipes,
  ...(Array.isArray(tlData) ? tlData : tlData.recipes || []),
  ...(Array.isArray(jcData) ? jcData : jcData.recipes || []),
  ...(Array.isArray(alcData) ? alcData : alcData.recipes || []),
  ...(Array.isArray(woodData) ? woodData : woodData.recipes || []),
  ...(Array.isArray(stoneData) ? stoneData : stoneData.recipes || [])
];
for (const r of allStationRecipes) {
  if (r.rarity) {
    assert.ok(validRarityIds.includes(r.rarity), `Recipe "${r.id}" has invalid rarity "${r.rarity}"`);
  }
}
// Cooking lost recipes use their own rarity scale ('epic' / 'legendary'), read by CookingSystem and the
// cooking modal. They are NOT gear rarities and must not be renamed to gear IDs.
const cookingRarities = ['common', 'epic', 'legendary'];
const foodData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/food.json'), 'utf8'));
const foodList = Array.isArray(foodData) ? foodData : (foodData.foods || foodData.food || foodData.items || []);
for (const r of [...(Array.isArray(cookData) ? cookData : cookData.recipes || []), ...foodList]) {
  if (r.rarity) {
    assert.ok(cookingRarities.includes(r.rarity), `Cooking recipe/food "${r.id}" has invalid cooking rarity "${r.rarity}" (expected common, epic or legendary)`);
  }
}
const epicLost = (Array.isArray(cookData) ? cookData : cookData.recipes || []).filter((r: any) => r.rarity === 'epic').length;
assert.ok(epicLost >= 6, `Expected at least 6 epic lost cooking recipes, found ${epicLost}`);
console.log('✓ PASS: Merchant rarity multipliers and weapon/armor/recipe rarity integrity verified.\n');

// 14. Skill Weapon Sets & Usability Integrity (Milestone: Skills Need Their Weapon)
console.log('14. Checking skill weapon sets & usability integrity...');
const { DataLoader } = await import('../src/utils/DataLoader.ts');
const { SkillSystem } = await import('../src/systems/SkillSystem.ts');
await DataLoader.getInstance().loadAll();
const validWeaponAndProfIds = new Set<string>();
for (const w of weaponsData.weapons) {
  validWeaponAndProfIds.add(w.id);
  if (w.proficiencyId) validWeaponAndProfIds.add(w.proficiencyId);
}

let nonEmpties = 0;
for (const s of skillsData.skills) {
  const wSet = SkillSystem.getSkillWeaponSet(s.id);
  assert.ok(wSet.size > 0, `Skill "${s.id}" has an empty weapon set (must be non-empty)`);
  for (const wId of wSet) {
    assert.ok(
      validWeaponAndProfIds.has(wId),
      `Skill "${s.id}" weapon set references unknown weapon ID "${wId}"`
    );
  }
  nonEmpties++;
}
console.log(`✓ PASS: All ${nonEmpties} skills have non-empty weapon sets and all resolved weapon IDs exist in weapons.json.\n`);

// 15. Character Appearance Data Integrity (Checklist 12)
console.log('15. Checking character appearance data integrity...');
const appearanceData = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/appearance.json'), 'utf8'));
const hexRegex = /^#[0-9a-fA-F]{6}$/;

const assertUniqueIdsAndHex = (list: any[], label: string, requireHex: boolean): Set<string> => {
  assert.ok(Array.isArray(list) && list.length > 0, `appearance.${label} must be a non-empty array`);
  const seen = new Set<string>();
  for (const entry of list) {
    assert.ok(typeof entry.id === 'string' && entry.id.length > 0, `appearance.${label} entry missing id`);
    assert.ok(!seen.has(entry.id), `Duplicate id "${entry.id}" in appearance.${label}`);
    seen.add(entry.id);
    if (requireHex) {
      assert.ok(typeof entry.hex === 'string' && hexRegex.test(entry.hex), `Invalid hex "${entry.hex}" for ${label}.${entry.id}`);
    }
  }
  return seen;
};

const skinIds = assertUniqueIdsAndHex(appearanceData.skinTones, 'skinTones', true);
const styleIds = assertUniqueIdsAndHex(appearanceData.hairStyles, 'hairStyles', false);
const hairColorIds = assertUniqueIdsAndHex(appearanceData.hairColors, 'hairColors', true);
const outfitIds = assertUniqueIdsAndHex(appearanceData.outfitColors, 'outfitColors', true);

assert.ok(appearanceData.defaults && typeof appearanceData.defaults === 'object', 'appearance.defaults must exist');
for (const role of ['hero', 'valerie', 'kaelen', 'barris']) {
  const def = appearanceData.defaults[role];
  assert.ok(def, `Missing appearance.defaults.${role}`);
  assert.ok(skinIds.has(def.skinTone), `appearance.defaults.${role}.skinTone "${def.skinTone}" is invalid`);
  assert.ok(styleIds.has(def.hairStyle), `appearance.defaults.${role}.hairStyle "${def.hairStyle}" is invalid`);
  assert.ok(hairColorIds.has(def.hairColor), `appearance.defaults.${role}.hairColor "${def.hairColor}" is invalid`);
  assert.ok(outfitIds.has(def.outfitColor), `appearance.defaults.${role}.outfitColor "${def.outfitColor}" is invalid`);
}

assert.ok(Array.isArray(appearanceData.fixed), 'appearance.fixed must be an array');
for (const fixedRole of appearanceData.fixed) {
  assert.ok(Boolean(appearanceData.defaults[fixedRole]), `appearance.fixed entry "${fixedRole}" must exist in defaults`);
}
console.log('✓ PASS: appearance.json IDs, hex colours, defaults, and fixed entries verified.\n');

console.log('🎉 ALL DATA LINT CHECKS PASSED PERFECTLY!');

