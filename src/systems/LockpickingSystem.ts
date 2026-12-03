import { HiddenSkillSystem } from './HiddenSkillSystem.ts';
import { GameState } from './GameState.ts';
import { ProgressionSystem } from './ProgressionSystem.ts';
import { DataLoader } from '../utils/DataLoader.ts';
import { ResearchSystem } from './ResearchSystem.ts';
import { CraftingSystem } from './CraftingSystem.ts';
import { createPassiveRng } from '../utils/rng.ts';
import type { LockedBoxReward, LockpickAttemptResult } from '../types/game.ts';

export interface PuzzleLockpickOptions {
  memberProgression: ProgressionSystem;
  memberName?: string;
  rng?: () => number;
  luckRng?: () => number;
  recipeDropRng?: () => number;
  playerEntity?: any;
  penalty?: number;
  minSuccessRate?: number;
  successExp?: number;
  failExp?: number;
  fullBreakExp?: number;
  maxAttempts?: number;
  breakOnThreeFails?: boolean;
  grantLoot?: boolean;
  lootRolls?: number;
  actorOnlyPicks?: boolean;
  isLockedBoxItem?: boolean;
  targetLabel?: string;
  onBeforeSuccessLoot?: () => void;
}

export class LockpickingSystem {
  private static instance: LockpickingSystem;
  private recipeDropRng: () => number = createPassiveRng(0x517cc1b7);

  public static readonly BASE_SUCCESS_RATE = 0.25; // 25% at Level 0
  public static readonly SUCCESS_RATE_PER_LEVEL = 0.0075; // +0.75% per Level (100% at Level 100)
  public static readonly MAX_SUCCESS_RATE = 1.0; // 100% cap
  public static readonly FAIL_EXP = 5; // Token failure EXP
  public static readonly FULL_BREAK_EXP = 30; // Doubled total EXP on full 3-fail box break gamble
  public static readonly SUCCESS_EXP = 35;

  private constructor() {}

  public static getInstance(): LockpickingSystem {
    if (!LockpickingSystem.instance) {
      LockpickingSystem.instance = new LockpickingSystem();
    }
    return LockpickingSystem.instance;
  }

  public setRecipeDropRng(rng: (() => number) | undefined): void {
    this.recipeDropRng = rng ?? createPassiveRng(0x517cc1b7);
  }

  public getRecipeDropRng(): () => number {
    return this.recipeDropRng;
  }

  /**
   * Calculates success rate given a character's Lockpicking proficiency level.
   * Scales linearly from 25% at Level 0 to 100% at Level 100 (+0.75% per level).
   */
  public calculateSuccessRate(level: number, pickmasterBonus: number = 0): number {
    const raw = LockpickingSystem.BASE_SUCCESS_RATE + level * LockpickingSystem.SUCCESS_RATE_PER_LEVEL + pickmasterBonus;
    return Math.min(LockpickingSystem.MAX_SUCCESS_RATE, Math.max(LockpickingSystem.BASE_SUCCESS_RATE, raw));
  }

  /**
   * Generates loot for a successfully picked Locked Box.
   * Strictly uses established assets: Research Points, existing crafting reagents,
   * existing potions, and existing jewelry / skill books. No dead currencies or items.
   */
  public rollLockedBoxLoot(rng: () => number = Math.random): LockedBoxReward[] {
    const rewards: LockedBoxReward[] = [];

    // 1. Currency: Guaranteed Research Points (10-20 RP)
    const rpCount = 10 + Math.floor(rng() * 11);
    rewards.push({
      type: 'research_points',
      id: 'research_points',
      name: 'Research Points',
      count: rpCount
    });

    // 2. Material Bundle 1: Mining / Smithing
    if (rng() < 0.55) {
      const oreCount = 5 + Math.floor(rng() * 8); // 5-12 Ore
      rewards.push({
        type: 'resource',
        id: 'ore',
        name: 'Ore',
        count: oreCount
      });
    } else {
      const scrapCount = 2 + Math.floor(rng() * 3); // 2-4 Steel Scrap
      rewards.push({
        type: 'item',
        id: 'steel_scrap',
        name: 'Steel Scrap',
        count: scrapCount
      });
    }

    // 3. Material Bundle 2: Tailoring / Bowyer / Salvage
    const matRoll = rng();
    if (matRoll < 0.30) {
      const silkCount = 2 + Math.floor(rng() * 4); // 2-5 Spider Silk
      rewards.push({
        type: 'item',
        id: 'spider_silk',
        name: 'Spider Silk',
        count: silkCount
      });
    } else if (matRoll < 0.60) {
      const peltCount = 2 + Math.floor(rng() * 4); // 2-5 Wolf Pelt
      rewards.push({
        type: 'item',
        id: 'wolf_pelt',
        name: 'Wolf Pelt',
        count: peltCount
      });
    } else if (matRoll < 0.85) {
      const boneCount = 3 + Math.floor(rng() * 4); // 3-6 Bone
      rewards.push({
        type: 'item',
        id: 'bone',
        name: 'Bone',
        count: boneCount
      });
    } else {
      const hideCount = 1 + Math.floor(rng() * 2); // 1-2 Orc Heavy Hide
      rewards.push({
        type: 'item',
        id: 'orc_heavy_hide',
        name: 'Orc Heavy Hide',
        count: hideCount
      });
    }

    // 4. Consumable Aid: Bandage / Energy Potion / Mana Potion
    const potRoll = rng();
    if (potRoll < 0.40) {
      const bandageCount = 2 + Math.floor(rng() * 3); // 2-4 Bandages
      rewards.push({
        type: 'item',
        id: 'bandage',
        name: 'Bandage',
        count: bandageCount
      });
    } else if (potRoll < 0.70) {
      const energyCount = 1 + Math.floor(rng() * 2); // 1-2 Energy Potions
      rewards.push({
        type: 'item',
        id: 'energy_potion',
        name: 'Energy Potion',
        count: energyCount
      });
    } else {
      const manaCount = 1 + Math.floor(rng() * 2); // 1-2 Mana Potions
      rewards.push({
        type: 'item',
        id: 'mana_potion',
        name: 'Mana Potion',
        count: manaCount
      });
    }

    // Bonus 20% roll for a life-saving Revive Potion
    if (rng() < 0.20) {
      rewards.push({
        type: 'item',
        id: 'revive_potion',
        name: 'Revive Potion',
        count: 1
      });
    }

    // 5. Rare Item Drop (35% chance)
    if (rng() < 0.35) {
      const rareCategory = rng();
      if (rareCategory < 0.50) {
        // Established Tier-1 Jewelry
        const jewelryPool = [
          { id: 'bone_necklace', name: 'Bone Necklace' },
          { id: 'wolf_claw_ring', name: 'Wolf Claw Ring' },
          { id: 'venom_charm', name: 'Venom Charm' }
        ];
        const selectedJewelry = jewelryPool[Math.floor(rng() * jewelryPool.length)];
        rewards.push({
          type: 'item',
          id: selectedJewelry.id,
          name: selectedJewelry.name,
          count: 1,
          isRare: true
        });
      } else {
        // Established Skill Books
        const bookPool = [
          { id: 'book_power_strike', name: 'Tome of Power Strike' },
          { id: 'book_thrust', name: 'Tome of Thrust' }
        ];
        const selectedBook = bookPool[Math.floor(rng() * bookPool.length)];
        rewards.push({
          type: 'item',
          id: selectedBook.id,
          name: selectedBook.name,
          count: 1,
          isRare: true
        });
      }
    }

    return rewards;
  }

  /**
   * Performs an attempt to pick a Locked Box using the specified character.
   * Runs a continuous sequence bounded by available lockpicks (up to 3 rolls).
   * - Consumes 1 lockpick per failed roll; lockpick survives on success.
   * - If player has < 3 lockpicks and fails, the Locked Box is preserved untouched.
   * - If player had 3 lockpicks and all 3 fail, the box breaks into a Broken Lockbox
   *   and awards a doubled consolation bonus of 30 EXP (vs 15 for 3 separate 1-pick fails).
   * - Mixed sequences with a success do NOT receive the doubled break bonus.
   */
  public attemptUnlock(
    memberProgression: ProgressionSystem,
    memberName: string = 'Guild Hero',
    rng: () => number = Math.random,
    playerEntity?: any,
    luckRng?: () => number,
    recipeDropRng?: () => number
  ): LockpickAttemptResult {
    const gameState = GameState.getInstance();

    const carriedBoxes = (playerEntity && typeof playerEntity.getPartyCarriedItemCount === 'function')
      ? playerEntity.getPartyCarriedItemCount('locked_box')
      : 0;
    if (gameState.getItemCount('locked_box') + carriedBoxes <= 0) {
      return {
        success: false,
        expGained: 0,
        rewards: [],
        message: 'No Locked Box in inventory to pick!',
        memberName,
        rollsAttempted: 0,
        lockpicksConsumed: 0,
        boxBroken: false,
        boxPreserved: false
      };
    }

    return this.attemptPuzzleLockpick({
      memberProgression,
      memberName,
      rng,
      luckRng: luckRng || Math.random,
      recipeDropRng,
      playerEntity,
      penalty: 0,
      minSuccessRate: LockpickingSystem.BASE_SUCCESS_RATE,
      successExp: LockpickingSystem.SUCCESS_EXP,
      failExp: LockpickingSystem.FAIL_EXP,
      fullBreakExp: LockpickingSystem.FULL_BREAK_EXP,
      maxAttempts: 3,
      breakOnThreeFails: true,
      grantLoot: true,
      lootRolls: 1,
      actorOnlyPicks: false,
      isLockedBoxItem: true,
      targetLabel: 'Locked Box'
    });
  }

  /**
   * Shared lockpicking core for Locked Boxes, Secret Vault Doors, Locked Chests, and Trap Disarming.
   * Applies Pickmaster, Locksmith Steady Hands, Luck Fortune Trigger, and (when grantLoot is true) Treasure Sense.
   */
  public attemptPuzzleLockpick(options: PuzzleLockpickOptions): LockpickAttemptResult {
    const {
      memberProgression,
      memberName = 'Guild Hero',
      rng = Math.random,
      luckRng,
      recipeDropRng,
      playerEntity,
      penalty = 0,
      minSuccessRate = 0.05,
      successExp = LockpickingSystem.SUCCESS_EXP,
      failExp = LockpickingSystem.FAIL_EXP,
      fullBreakExp = LockpickingSystem.FULL_BREAK_EXP,
      maxAttempts = 3,
      breakOnThreeFails = false,
      grantLoot = false,
      lootRolls = 1,
      actorOnlyPicks = true,
      isLockedBoxItem = false,
      targetLabel = 'lock',
      onBeforeSuccessLoot
    } = options;

    const gameState = GameState.getInstance();

    const availableLockpicks = actorOnlyPicks
      ? (playerEntity && typeof playerEntity.getItemCount === 'function'
          ? playerEntity.getItemCount('lockpick')
          : gameState.getItemCount('lockpick'))
      : ((playerEntity && typeof playerEntity.getPartyCarriedItemCount === 'function')
          ? playerEntity.getPartyCarriedItemCount('lockpick')
          : gameState.getItemCount('lockpick'));

    if (availableLockpicks <= 0) {
      return {
        success: false,
        expGained: 0,
        rewards: [],
        message: actorOnlyPicks
          ? 'Craft Lockpicks at the Blacksmith'
          : 'No Lockpicks in inventory! Craft Lockpicks at the Blacksmithing Bench.',
        memberName,
        rollsAttempted: 0,
        lockpicksConsumed: 0,
        boxBroken: false,
        boxPreserved: false
      };
    }

    const consumeOnePick = (): void => {
      if (actorOnlyPicks) {
        if (playerEntity && typeof playerEntity.removeItem === 'function') {
          playerEntity.removeItem('lockpick', 1);
        } else {
          gameState.consumeItem('lockpick', 1);
        }
      } else {
        if (playerEntity && typeof playerEntity.consumeCarriedConsumable === 'function') {
          playerEntity.consumeCarriedConsumable('lockpick', 1);
        } else {
          gameState.consumeItem('lockpick', 1);
        }
      }
    };

    const lRng = luckRng || rng;
    let cantBreakPick = false;
    if (memberProgression) {
      const luckDef = HiddenSkillSystem.getInstance().getSkillDef('luck');
      if (luckDef) {
        const res = HiddenSkillSystem.getInstance().rollProc(luckDef, { inCombat: false }, memberProgression, lRng);
        if (res.procced) {
          const luckCfg = DataLoader.getInstance().getLuckConfig();
          if (lRng() < (luckCfg.fortuneTriggerChance ?? 0.05)) {
            cantBreakPick = true;
            memberProgression.recordTrigger('Fortune Trigger', 1);
            if (memberProgression.isClassUnlocked('lady_fortune')) {
              memberProgression.addClassExp('lady_fortune', luckCfg.ladyFortuneExpPerFortuneTrigger ?? 50);
            }
            const msg = `✨ Fortune smiles on ${memberName}!`;
            if (playerEntity && typeof playerEntity.scene?.createFloatingText === 'function') {
              playerEntity.scene.createFloatingText(playerEntity.x, playerEntity.y - 40, msg, '#facc15');
            }
            const hud = (playerEntity?.scene as any)?.hud || (globalThis as any).activeHUD;
            if (hud && typeof hud.showToast === 'function') {
              hud.showToast(msg, 'success', 3500);
            }
            if (memberProgression.isClassUnlocked('lady_fortune') && memberProgression.getClassLevel('lady_fortune') >= 40) {
              const party = playerEntity?.getPartyMembers?.() || (playerEntity ? [playerEntity] : []);
              const blessingDef = DataLoader.getInstance().getStatusEffect('fortunes_blessing');
              if (blessingDef) {
                for (const member of party) {
                  if (member.state !== 'dead' && member.state !== 'downed') {
                    member.applyStatusEffect(blessingDef);
                  }
                }
              }
            }
          }
        }
      }
    }

    const maxRolls = Math.min(maxAttempts, availableLockpicks);
    let rollsAttempted = 0;
    let lockpicksConsumed = 0;
    let totalExpGained = 0;
    let leveledUp = false;

    let recipient: any = playerEntity ?? null;
    if (recipient && (recipient.state === 'downed' || recipient.state === 'dead')) {
      const members = typeof recipient.getPartyMembers === 'function' ? recipient.getPartyMembers() : [];
      recipient = members[0] || recipient;
    }
    const atOutpost = recipient && typeof recipient.isAtOutpost === 'function' ? recipient.isAtOutpost() : false;

    for (let rollIndex = 1; rollIndex <= maxRolls; rollIndex++) {
      rollsAttempted = rollIndex;
      const currentLevel = memberProgression.getProficiencyLevel('lockpicking');
      const thUnlocked = typeof memberProgression.isClassUnlocked === 'function' && memberProgression.isClassUnlocked('treasure_hunter');
      const thLevel = thUnlocked ? (typeof memberProgression.getClassLevel === 'function' ? memberProgression.getClassLevel('treasure_hunter') : 0) : 0;
      const thPerk = CraftingSystem.getTreasureHunterPerkPercent(thLevel);
      const thCfg = DataLoader.getInstance().getLuckConfig()?.treasureHunter;
      const pickmasterDivisor = thCfg?.pickmasterDivisor ?? 2;
      const pickmasterBonus = (thPerk / pickmasterDivisor) / 100;
      const baseRate = this.calculateSuccessRate(currentLevel, pickmasterBonus);
      const successRate = Math.max(minSuccessRate, Math.min(LockpickingSystem.MAX_SUCCESS_RATE, baseRate - penalty));
      const roll = rng();

      if (roll < successRate) {
        if (isLockedBoxItem) {
          const consumedFromBag = playerEntity && typeof playerEntity.consumeCarriedConsumable === 'function'
            ? playerEntity.consumeCarriedConsumable('locked_box', 1)
            : false;
          if (!consumedFromBag) {
            gameState.consumeItem('locked_box', 1);
          }
        }

        const expResult = memberProgression.addProficiencyExp('lockpicking', successExp);
        totalExpGained += successExp;
        if (expResult.leveledUp) leveledUp = true;

        if (memberProgression.isClassUnlocked('locksmith')) {
          memberProgression.addClassExp('locksmith', successExp);
        }

        if (thUnlocked) {
          const luckCfg = DataLoader.getInstance().getLuckConfig();
          const pickExp = luckCfg.treasureHunter?.expPerSuccessfulPick ?? 35;
          memberProgression.addClassExp('treasure_hunter', pickExp);
          if (grantLoot) {
            const openExp = luckCfg.treasureHunter?.expPerLockedBoxOpened ?? 25;
            memberProgression.addClassExp('treasure_hunter', openExp);
          }
        }

        if (onBeforeSuccessLoot) {
          onBeforeSuccessLoot();
        }

        const rewards: LockedBoxReward[] = [];
        let treasureSenseProcced = false;

        if (grantLoot) {
          for (let lr = 0; lr < lootRolls; lr++) {
            rewards.push(...this.rollLockedBoxLoot(rng));
          }
          if (thUnlocked && thPerk > 0) {
            if (lRng() < (thPerk / 100)) {
              treasureSenseProcced = true;
              rewards.push(...this.rollLockedBoxLoot(rng));
            }
          }

          const dataLoader = DataLoader.getInstance();
          const researchSystem = ResearchSystem.getInstance();

          for (const reward of rewards) {
            if (reward.type === 'research_points') {
              gameState.addResearchPoints(reward.count);
            } else if (reward.type === 'resource') {
              if (recipient) {
                if (atOutpost) {
                  if (reward.id === 'ore') gameState.addOre(reward.count);
                  else if (reward.id === 'wood') gameState.addWood(reward.count);
                  else gameState.addItem(reward.id, reward.count);
                } else {
                  recipient.addItem(reward.id, reward.count);
                }
              } else {
                if (reward.id === 'ore') gameState.addOre(reward.count);
                else if (reward.id === 'wood') gameState.addWood(reward.count);
                else gameState.addItem(reward.id, reward.count);
              }
            } else if (reward.type === 'item') {
              if (reward.id.startsWith('book_') && playerEntity) {
                const bookDef = dataLoader.getSkillBook(reward.id);
                if (bookDef) {
                  researchSystem.consumeSkillBook(bookDef, playerEntity);
                } else if (recipient) {
                  recipient.addItem(reward.id, reward.count);
                } else {
                  gameState.addItem(reward.id, reward.count);
                }
              } else if (recipient) {
                if (atOutpost && GameState.isDepositedMaterial(reward.id)) {
                  gameState.addItem(reward.id, reward.count);
                } else {
                  recipient.addItem(reward.id, reward.count);
                }
              } else {
                gameState.addItem(reward.id, reward.count);
              }
            }
          }

          if (isLockedBoxItem) {
            const rarityData = dataLoader.getGearRarityData();
            if (rarityData && rarityData.drops && rarityData.drops.lockedBox) {
              const rRng = recipeDropRng ?? this.recipeDropRng;
              let effectiveFloor = gameState.getDungeonFloorCount();
              if (effectiveFloor <= 0 || atOutpost) {
                effectiveFloor = gameState.getLastDungeonFloorVisited() || 1;
              }
              const region = dataLoader.getRegionForFloor(effectiveFloor);
              const band = dataLoader.getBandForRegion(region.id);

              for (const boxDrop of rarityData.drops.lockedBox) {
                if (rRng() < boxDrop.chance) {
                  const pool = dataLoader.getGearPiecesForRarity(boxDrop.rarity, band);
                  if (pool.length > 0) {
                    const picked = pool[Math.floor(rRng() * pool.length)];
                    const scrollId = 'gear_recipe_' + picked.id;
                    if (recipient) {
                      recipient.addItem(scrollId, 1);
                    } else {
                      gameState.addItem(scrollId, 1);
                    }
                    const rDef = dataLoader.getGearRarity(boxDrop.rarity);
                    const rName = rDef?.name || 'Uncommon';
                    const rColour = rDef?.colour || '#22c55e';
                    const dropMsg = `📜 ${rName} recipe: ${picked.name}!`;
                    if (playerEntity && typeof playerEntity.scene?.createFloatingText === 'function') {
                      playerEntity.scene.createFloatingText(playerEntity.x, playerEntity.y - 75, dropMsg, rColour);
                    }
                    const hud = (playerEntity?.scene as any)?.hud || (globalThis as any).activeHUD;
                    if (hud && typeof hud.showToast === 'function') {
                      hud.showToast(dropMsg, 'success', 3500, rColour);
                    }
                  }
                }
              }
            }
          }
        }

        const newLvl = memberProgression.getProficiencyLevel('lockpicking');
        const rewardSummary = rewards.map((r) => `${r.name} x${r.count}`).join(', ');
        const pickMsg = lockpicksConsumed > 0
          ? ` (${lockpicksConsumed} lockpick${lockpicksConsumed === 1 ? '' : 's'} broke)`
          : ' (Lockpick survived intact)';
        const foundPart = grantLoot && rewardSummary ? ` Found: ${rewardSummary}.` : '';
        const msg = `✨ Success! ${memberName} picked the ${targetLabel} on roll ${rollsAttempted} (+${totalExpGained} Lockpicking EXP)!${foundPart}${pickMsg}`;
        console.log(`[Lockpicking] ${msg}`);

        return {
          success: true,
          expGained: totalExpGained,
          rewards,
          message: msg,
          memberName,
          newLevel: newLvl,
          leveledUp,
          rollsAttempted,
          lockpicksConsumed,
          boxBroken: false,
          boxPreserved: false,
          treasureSenseProcced
        };
      } else {
        const locksmithPerks = CraftingSystem.getCrafterPerks(memberProgression, 'lockpicking');
        let pickSaved = false;
        if (locksmithPerks.savePickChance > 0) {
          const saveRoll = rng();
          if (saveRoll < locksmithPerks.savePickChance / 100) {
            pickSaved = true;
          }
        }

        if (!pickSaved && !cantBreakPick) {
          consumeOnePick();
          lockpicksConsumed++;
        }

        const expResult = memberProgression.addProficiencyExp('lockpicking', failExp);
        totalExpGained += failExp;
        if (expResult.leveledUp) leveledUp = true;
      }
    }

    if (breakOnThreeFails && maxRolls === 3) {
      if (isLockedBoxItem) {
        const consumedFromBag = playerEntity && typeof playerEntity.consumeCarriedConsumable === 'function'
          ? playerEntity.consumeCarriedConsumable('locked_box', 1)
          : false;
        if (!consumedFromBag) {
          gameState.consumeItem('locked_box', 1);
        }
        if (recipient) {
          if (atOutpost) {
            gameState.addItem('broken_lockbox', 1);
          } else {
            recipient.addItem('broken_lockbox', 1);
          }
        } else {
          gameState.addItem('broken_lockbox', 1);
        }
      }

      const bonusExp = fullBreakExp - totalExpGained;
      if (bonusExp > 0) {
        const bonusResult = memberProgression.addProficiencyExp('lockpicking', bonusExp);
        totalExpGained += bonusExp;
        if (bonusResult.leveledUp) leveledUp = true;
      }

      const newLvl = memberProgression.getProficiencyLevel('lockpicking');
      const msg = isLockedBoxItem
        ? `💥 Lockpicking failed! All 3 lockpicks broke and the lock jammed. Converted to Broken Lockbox. ${memberName} gained +${totalExpGained} Lockpicking EXP (doubled gamble bonus)!`
        : `💥 Lockpicking failed! All 3 lockpicks broke and the ${targetLabel} jammed! ${memberName} gained +${totalExpGained} Lockpicking EXP!`;
      console.log(`[Lockpicking] ${msg}`);

      return {
        success: false,
        expGained: totalExpGained,
        rewards: [],
        message: msg,
        memberName,
        newLevel: newLvl,
        leveledUp,
        rollsAttempted,
        lockpicksConsumed,
        boxBroken: true,
        boxPreserved: false
      };
    } else {
      const newLvl = memberProgression.getProficiencyLevel('lockpicking');
      const msg = `⚠️ Lockpicking attempt stopped! Spent ${lockpicksConsumed} lockpick${lockpicksConsumed === 1 ? '' : 's'} without opening the ${targetLabel}. ${memberName} gained +${totalExpGained} Lockpicking EXP.`;
      console.log(`[Lockpicking] ${msg}`);

      return {
        success: false,
        expGained: totalExpGained,
        rewards: [],
        message: msg,
        memberName,
        newLevel: newLvl,
        leveledUp,
        rollsAttempted,
        lockpicksConsumed,
        boxBroken: false,
        boxPreserved: true
      };
    }
  }
}
