import Phaser from 'phaser';
import { DataLoader } from '../utils/DataLoader';
import { TextureGenerator } from '../utils/TextureGenerator';
import { Pathfinder } from '../utils/Pathfinder';
import { DungeonGenerator } from '../utils/DungeonGenerator';
import { Player } from '../entities/Player';
import { BeastCompanion } from '../entities/BeastCompanion';
import { Enemy } from '../entities/Enemy';
import { Entity } from '../entities/Entity';
import { CombatSystem } from '../systems/CombatSystem';
import { ProgressionSystem } from '../systems/ProgressionSystem';
import { HUD } from '../ui/HUD';
import { GameState } from '../systems/GameState';
import { ResearchSystem } from '../systems/ResearchSystem';
import { CraftingSystem } from '../systems/CraftingSystem';
import { GridPos, EnemyDef, GeneratedDungeon, DungeonRoom, GatheringNodeDef, CharacterSnapshot, TrainableStat, HiddenFeature, ChestTier } from '../types/game';
import { getAppearanceRoleForCharacterId, getFallbackAvatarKey, resolveAppearance } from '../utils/appearance';
import { HiddenSkillSystem } from '../systems/HiddenSkillSystem';
import { LockpickingSystem } from '../systems/LockpickingSystem';
import { createPassiveRng } from '../utils/rng';
import { TileClaimDebugOverlay } from '../ui/TileClaimDebugOverlay';
import { TutorialSystem } from '../systems/TutorialSystem';
import { isTypingInTextField } from '../utils/inputGuard';
import { runDetectionTick, findStepReveals, findNewlyEnteredRooms, rollNodeBonuses } from '../utils/perception';
import { DungeonCamp } from '../entities/DungeonCamp';
import { EventLog } from '../systems/EventLog';

export interface GatheringNode {
  x: number;
  y: number;
  nodeDef: GatheringNodeDef;
  sprite: Phaser.GameObjects.Sprite;
  label: Phaser.GameObjects.Text;
  isHarvested: boolean;
  respawnTimer?: Phaser.Time.TimerEvent;
  corpseEnemy?: Enemy;
  isSkinned?: boolean;
  isButchered?: boolean;
}

export type ForagingBush = GatheringNode;

export interface ActiveGatherChannel {
  character: Player;
  node: GatheringNode;
  durationMs: number;
  elapsedMs: number;
  barContainer: Phaser.GameObjects.Container;
  barBg: Phaser.GameObjects.Graphics;
  barFill: Phaser.GameObjects.Graphics;
  labelText: Phaser.GameObjects.Text;
}

// Milestone 31: Item-Based Revive Channel
export interface ActiveReviveChannel {
  character: Player; // reviver
  targetAlly: Player; // downed ally being revived
  durationMs: number; // 3000ms
  elapsedMs: number;
  barContainer: Phaser.GameObjects.Container;
  barBg: Phaser.GameObjects.Graphics;
  barFill: Phaser.GameObjects.Graphics;
  labelText: Phaser.GameObjects.Text;
}

// Milestone 8: Taming Channel
export interface ActiveTameChannel {
  character: Player;
  targetEnemy: Enemy;
  durationMs: number;
  elapsedMs: number;
  barContainer: Phaser.GameObjects.Container;
  barBg: Phaser.GameObjects.Graphics;
  barFill: Phaser.GameObjects.Graphics;
  labelText: Phaser.GameObjects.Text;
}

export interface ActiveMoveHighlight {
  dest: GridPos;
  unit?: Player;
  isLeader: boolean;
}

export class MainScene extends Phaser.Scene {
  private mapWidth: number = 48;
  private mapHeight: number = 48;
  private tileSize: number = 32;

  private dungeon!: GeneratedDungeon;
  private tilemap!: Phaser.Tilemaps.Tilemap;
  private pathfinder!: Pathfinder;
  public party: Player[] = [];
  public beastCompanions: BeastCompanion[] = [];
  public get player(): Player {
    return this.party[0];
  }
  private gridMatrix: number[][] = [];
  private enemies: Enemy[] = [];
  private combatSystem!: CombatSystem;
  private progressionSystem!: ProgressionSystem;
  private hud!: HUD;
  private tileClaimOverlay!: TileClaimDebugOverlay;

  // Milestone 16: Floor Timer & Respawn Overhaul
  public debugAutoRespawnEnabled: boolean = false;
  private floorTimerDurationMs: number = 300000;
  private floorTimerRemainingMs: number = 300000;

  // Milestone 34: Boss Encounter
  public bossEncounterAnnounced: boolean = false;

  // Milestone 17: Gathering Channel & Debug Respawn
  public debugGatheringRespawnEnabled: boolean = false;
  public gatheringNodes: GatheringNode[] = [];
  public get foragingBushes(): GatheringNode[] {
    return this.gatheringNodes;
  }
  public set foragingBushes(nodes: GatheringNode[]) {
    this.gatheringNodes = nodes;
  }
  private activeGatherChannels: Map<Player, ActiveGatherChannel> = new Map();
  private activeReviveChannels: Map<Player, ActiveReviveChannel> = new Map();
  public activeTameChannels: Map<Player, ActiveTameChannel> = new Map();
  public selectedTameTarget: Enemy | null = null;

  private portalSprite!: Phaser.GameObjects.Sprite;
  private portalPos: GridPos = { x: 2, y: 2 };
  private crystalSprite!: Phaser.GameObjects.Sprite;
  private crystalPos: GridPos = { x: 0, y: 0 };
  private isTransitioning: boolean = false;
  public isWiping: boolean = false;
  public assignedSeed: number | null = null;
  public currentFloorSeed: number | null = null;
  public bossesDefeatedThisRun: Set<string> = new Set();
  public visitedRoomIndices: Set<number> = new Set();
  public currentCamp: DungeonCamp | null = null;
  public floorCampCreatedCount: number = 0;
  public trailblazerSenseRemainingMs: number = 0;
  public activeCampChannel: {
    character: Player;
    durationMs: number;
    elapsedMs: number;
    barContainer: Phaser.GameObjects.Container;
    barBg: Phaser.GameObjects.Graphics;
    barFill: Phaser.GameObjects.Graphics;
    labelText: Phaser.GameObjects.Text;
    cost: { wood: number; wild_herbs: number };
    inCombatSetup: boolean;
  } | null = null;
  public undiscoveredCaches: { x: number; y: number; roomIndex: number }[] = [];
  public undiscoveredFeatures: HiddenFeature[] = [];
  public revealedFeatures: HiddenFeature[] = [];
  public puzzleInteractionRng: () => number = createPassiveRng(4133);
  private puzzleFeatureSprites: Map<string, Phaser.GameObjects.Sprite[]> = new Map();
  private puzzleTrapMarkers: Map<string, Phaser.GameObjects.Text> = new Map();
  private trapRolledMembers: Map<string, Set<string>> = new Map();
  private closedVaultIds: Set<string> = new Set();
  private activePuzzleModalActor: Player | null = null;
  private activeCrackedWallChannel: {
    feature: HiddenFeature;
    actor: Player;
    elapsedMs: number;
    durationMs: number;
  } | null = null;
  public cacheDetectionRng: () => number = Math.random;
  public cookingLootRng?: () => number;
  private cacheDetectionAccumulatorMs: number = 0;

  private wasdKeys!: {
    W: Phaser.Input.Keyboard.Key;
    A: Phaser.Input.Keyboard.Key;
    S: Phaser.Input.Keyboard.Key;
    D: Phaser.Input.Keyboard.Key;
    SPACE: Phaser.Input.Keyboard.Key;
  };
  private xKey!: Phaser.Input.Keyboard.Key;
  private zKey!: Phaser.Input.Keyboard.Key;
  private cKey!: Phaser.Input.Keyboard.Key;
  private hKey!: Phaser.Input.Keyboard.Key;
  private gKey!: Phaser.Input.Keyboard.Key;
  private fKeys: Phaser.Input.Keyboard.Key[] = [];
  private quickSlotKeys: Phaser.Input.Keyboard.Key[] = [];
  public selectedMembers: Set<Player> = new Set();
  private selectionReticleGraphics!: Phaser.GameObjects.Graphics;

  // Milestone 26: Gathering Mode
  public isGatheringMode: boolean = false;
  private isGatheringDrag: boolean = false;
  private gatherDragStart: { x: number; y: number } | null = null;
  private gatheringMarqueeGraphics!: Phaser.GameObjects.Graphics;
  public currentGatherSelectionHighlights: GatheringNode[] = [];
  public gatheringQueue: GatheringNode[] = [];
  public gatheringQueueWorkers: Set<Player> = new Set();
  public gatheringWorkerNodeAssignments: Map<Player, GatheringNode> = new Map();
  private gatheringArrivalTimers: Map<Player, Phaser.Time.TimerEvent> = new Map();

  // Move Destination Highlights
  public lastMoveDestinationHighlights: GridPos[] = [];
  public activeMoveHighlights: ActiveMoveHighlight[] = [];
  private moveHighlightGraphics!: Phaser.GameObjects.Graphics;
  private moveHighlightTween: Phaser.Tweens.Tween | null = null;
  private moveHighlightTimer: Phaser.Time.TimerEvent | null = null;

  private isCameraLocked: boolean = true;
  private targetReticle!: Phaser.GameObjects.Sprite;

  constructor() {
    super({ key: 'MainScene' });
  }

  public init(data?: { seed?: number; dungeon?: GeneratedDungeon }): void {
    this.resetPerVisitState();
    if (data?.seed !== undefined) {
      this.assignedSeed = data.seed;
    }
    if (data?.dungeon) {
      this.dungeon = data.dungeon;
    }
  }

  public resetPerVisitState(): void {
    this.isWiping = false;
    this.isTransitioning = false;
    this.isCameraLocked = true;
    this.floorTimerRemainingMs = this.floorTimerDurationMs;
    this.bossEncounterAnnounced = false;
    this.enemies = [];
    this.selectedMembers.clear();
    this.clearMoveHighlightTimers();
    this.clearMoveDestinationHighlights();
    this.lastMoveDestinationHighlights = [];
    this.activeMoveHighlights = [];

    // Clean up previous overlay, gathering channels, or timers
    if (this.tileClaimOverlay) {
      this.tileClaimOverlay.destroy();
    }
    for (const channel of this.activeGatherChannels.values()) {
      channel.barContainer?.destroy();
    }
    this.activeGatherChannels.clear();
    for (const channel of this.activeReviveChannels.values()) {
      channel.barContainer?.destroy();
    }
    this.activeReviveChannels.clear();
    if (this.activeTameChannels) {
      for (const channel of this.activeTameChannels.values()) {
        channel.barContainer?.destroy();
      }
      this.activeTameChannels.clear();
    }
    for (const timer of this.gatheringArrivalTimers.values()) {
      timer.remove();
    }
    this.gatheringArrivalTimers.clear();
    for (const node of this.gatheringNodes) {
      if (node.respawnTimer) {
        node.respawnTimer.remove();
      }
    }
    this.gatheringNodes = [];

    this.isGatheringMode = false;
    this.isGatheringDrag = false;
    this.gatherDragStart = null;
    this.currentGatherSelectionHighlights = [];
    this.gatheringQueue = [];
    this.gatheringQueueWorkers.clear();
    this.gatheringWorkerNodeAssignments.clear();

    // Dungeon Camp clean-up on floor change, exit, or visit reset
    this.destroyCamp();
    this.floorCampCreatedCount = 0;
    this.trailblazerSenseRemainingMs = 0;
    if (this.activeCampChannel) {
      this.cancelCampChannel();
    }

    // Perception & Hidden Caches per-floor state reset
    this.visitedRoomIndices.clear();
    this.undiscoveredCaches = [];
    this.cacheDetectionAccumulatorMs = 0;
    this.clearPuzzleState?.();
  }

  public clearPuzzleState(): void {
    this.undiscoveredFeatures = [];
    this.revealedFeatures = [];
    for (const sprites of this.puzzleFeatureSprites.values()) {
      for (const s of sprites) {
        s?.destroy?.();
      }
    }
    this.puzzleFeatureSprites.clear();
    for (const marker of this.puzzleTrapMarkers.values()) {
      marker?.destroy?.();
    }
    this.puzzleTrapMarkers.clear();
    this.trapRolledMembers.clear();
    this.closedVaultIds.clear();
    this.activePuzzleModalActor = null;
    this.activeCrackedWallChannel = null;
    this.hud?.closePuzzleActionPrompt?.();
    this.hud?.closeTilePuzzleModal?.();
    this.hud?.closeRuneAltarModal?.();
  }

  public resetFloorState(): void {
    this.clearPuzzleState();
    this.visitedRoomIndices.clear();
    this.undiscoveredCaches = this.dungeon?.hiddenCaches ? [...this.dungeon.hiddenCaches] : [];
    const baseFeatures = this.dungeon?.hiddenFeatures
      ? this.dungeon.hiddenFeatures.map(f => ({
          ...f,
          tiles: f.tiles ? f.tiles.map(t => ({ ...t })) : undefined,
          data: f.data ? { ...f.data } : undefined
        }))
      : this.undiscoveredCaches.map((c, idx) => ({
          id: `cache_${idx}`,
          kind: 'cache' as const,
          x: c.x,
          y: c.y,
          roomIndex: c.roomIndex,
          stepReveal: true
        }));
    this.undiscoveredFeatures = baseFeatures;
    for (const f of this.undiscoveredFeatures) {
      if (f.kind === 'secret_door' && !f.data?.opened) {
        this.closedVaultIds.add(f.id);
      }
    }
    const seedVal = this.currentFloorSeed || this.dungeon?.seed || 1;
    this.puzzleInteractionRng = createPassiveRng(seedVal * 61 + 4133);
    this.cacheDetectionAccumulatorMs = 0;
    this.checkRoomExploration(true);
  }

  public setDungeon(dungeon: GeneratedDungeon): void {
    this.dungeon = dungeon;
    this.mapWidth = dungeon.width;
    this.mapHeight = dungeon.height;
    this.gridMatrix = dungeon.gridMatrix;
    this.portalPos = dungeon.portalPos;
    this.crystalPos = dungeon.crystalPos;
    this.resetFloorState();
  }

  public setCacheDetectionRng(rng: () => number): void {
    this.cacheDetectionRng = rng;
  }

  public preload(): void {
    // Generate procedural placeholder textures
    TextureGenerator.generatePlaceholderTextures(this, this.tileSize);
  }

  public create(): void {
    const preservedDungeon = this.dungeon;
    this.resetPerVisitState();
    if (preservedDungeon) {
      this.dungeon = preservedDungeon;
    }

    // Milestone 26: Initialize Gathering Mode Graphics and State
    if (this.gatheringMarqueeGraphics) {
      this.gatheringMarqueeGraphics.destroy();
    }
    this.gatheringMarqueeGraphics = this.add.graphics().setDepth(10002);

    // Initialize Move Destination Highlight Graphics
    if (this.moveHighlightGraphics) {
      this.moveHighlightGraphics.destroy();
    }
    this.moveHighlightGraphics = this.add.graphics().setDepth(10002);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.cameras?.main?.stopFollow();
      this.isCameraLocked = true;
      for (const timer of this.gatheringArrivalTimers.values()) {
        timer.remove();
      }
      this.gatheringArrivalTimers.clear();
      this.clearMoveDestinationHighlights();
      if (this.tileClaimOverlay) {
        this.tileClaimOverlay.destroy();
      }
      for (const channel of this.activeGatherChannels.values()) {
        channel.barContainer.destroy();
      }
      this.activeGatherChannels.clear();
      for (const channel of this.activeReviveChannels.values()) {
        channel.barContainer.destroy();
      }
      this.activeReviveChannels.clear();
      for (const channel of this.activeTameChannels.values()) {
        channel.barContainer.destroy();
      }
      this.activeTameChannels.clear();
      for (const node of this.gatheringNodes) {
        if (node.respawnTimer) {
          node.respawnTimer.remove();
        }
      }
      this.gatheringNodes = [];
      this.dungeon = null as any;
      this.assignedSeed = null;
      this.isWiping = false;
      if (this.hud) {
        this.hud.destroy();
      }
      if (this.selectionReticleGraphics) {
        this.selectionReticleGraphics.destroy();
      }
      if (this.gatheringMarqueeGraphics) {
        this.gatheringMarqueeGraphics.destroy();
      }
    });

    const dataLoader = DataLoader.getInstance();
    const playerData = dataLoader.getPlayer();
    const startingWeapon = dataLoader.getWeapon(playerData.startingWeaponId);
    const classesData = dataLoader.getClassesData();

    if (!startingWeapon) {
      throw new Error(`Starting weapon '${playerData.startingWeaponId}' not found in data/weapons.json`);
    }

    // 1. Procedural Dungeon Generation (Milestone 13 / 34)
    const dungeonConfig = dataLoader.getDungeonConfig();
    const floorNumber = GameState.getInstance().incrementDungeonFloorCount();
    EventLog.getInstance().setLocation(floorNumber);
    EventLog.getInstance().add('floor', `Entered dungeon floor ${floorNumber}`, { floorNumber });
    if (!this.dungeon) {
      const seed = this.assignedSeed ?? (Math.floor(Math.random() * 1000000) + 1);
      this.currentFloorSeed = seed;
      const rng = DungeonGenerator.createRng(seed);
      this.dungeon = DungeonGenerator.generate(dungeonConfig, rng, {
        floorNumber,
        currentFloorSeed: seed,
        seed,
        isDiggingUnlocked: GameState.getInstance().isDiggingUnlocked(),
        isTutorialComplete: TutorialSystem.getInstance().getIsCompleted(),
        grove: {
          staffObtained: GameState.getInstance().hasObtainedDruidStaff(),
          misses: GameState.getInstance().getGrovePityCounter()
        }
      });
      this.dungeon.seed = seed;
      GameState.getInstance().applyGroveGenerationResult(this.dungeon);
    } else {
      if (this.assignedSeed !== null && this.assignedSeed !== undefined) {
        this.dungeon.seed = this.assignedSeed;
        this.currentFloorSeed = this.assignedSeed;
      } else if (this.dungeon.seed !== undefined) {
        this.currentFloorSeed = this.dungeon.seed;
      }
    }
    this.mapWidth = this.dungeon.width;
    this.mapHeight = this.dungeon.height;
    this.gridMatrix = this.dungeon.gridMatrix;
    this.portalPos = this.dungeon.portalPos;
    this.crystalPos = this.dungeon.crystalPos;

    // Expose generated dungeon for debug and verification inspection
    (window as any).__lastGeneratedDungeon = this.dungeon;

    // Milestone 44: Dynamically resolve active region for this floor
    const activeRegion = dataLoader.getRegionForFloor(floorNumber);
    (window as any).__lastActiveRegion = activeRegion;

    // 2. Tilemap Creation using Phaser Tilemap API with region textures
    this.tilemap = this.make.tilemap({
      data: this.gridMatrix,
      tileWidth: this.tileSize,
      tileHeight: this.tileSize
    });

    const tilesetWalkable = this.tilemap.addTilesetImage('tile-walkable', activeRegion.walkableTexture, this.tileSize, this.tileSize, 0, 0, 0);
    const tilesetObstacle = this.tilemap.addTilesetImage('tile-obstacle', activeRegion.obstacleTexture, this.tileSize, this.tileSize, 0, 0, 1);
    const waterTextureKey = activeRegion.waterTexture || 'tile-water';
    const tilesetWater0 = this.tilemap.addTilesetImage('tile-water', waterTextureKey, this.tileSize, this.tileSize, 0, 0, 2);
    const tilesetWater1 = this.tilemap.addTilesetImage('tile-water-1', `${waterTextureKey}-1`, this.tileSize, this.tileSize, 0, 0, 3);
    const tilesetWater2 = this.tilemap.addTilesetImage('tile-water-2', `${waterTextureKey}-2`, this.tileSize, this.tileSize, 0, 0, 4);

    const availableTilesets = [tilesetWalkable, tilesetObstacle, tilesetWater0, tilesetWater1, tilesetWater2].filter(Boolean) as Phaser.Tilemaps.Tileset[];
    if (availableTilesets.length > 0) {
      this.tilemap.createLayer(0, availableTilesets, 0, 0);
    }

    // Break up water pool repetition via deterministic coordinate-hash variant selection
    // (Math.imul 32-bit integer arithmetic, zero RNG calls to preserve seed determinism)
    if (this.dungeon?.waterTiles && this.dungeon.waterTiles.length > 0) {
      for (const wt of this.dungeon.waterTiles) {
        const h = (Math.imul(wt.x, 374761393) ^ Math.imul(wt.y, 668265263)) ^ 0x5bf03635;
        const variant = Math.abs(h) % 3;
        this.tilemap.putTileAt?.(2 + variant, wt.x, wt.y, false, 0);
      }
    }

    // 3. Initialize Pathfinder with fresh grid
    this.pathfinder = new Pathfinder(this.gridMatrix);

    // 4. Initialize Systems & HUD
    const partySnapshots = GameState.getInstance().getPartySnapshots();
    const leaderSnap = partySnapshots[0];
    const leaderName = leaderSnap?.name || playerData.name || 'Hero';
    this.progressionSystem = new ProgressionSystem(classesData, leaderName);
    this.hud = new HUD();
    this.hud.scene = this;
    this.hud.setGatheringModeActive(false);
    const hasBossRoom = this.dungeon.rooms.some((r) => r.type === 'boss');
    this.hud.setLocation(`${activeRegion.name} — Floor ${floorNumber}${hasBossRoom ? ' (Boss Chamber)' : ''}`, false, activeRegion.accentColor);
    GameState.getInstance().setSafeZone(false);

    // Announce region entry toast when crossing into a region
    const prevFloor = floorNumber - 1;
    const prevRegion = prevFloor >= 1 ? dataLoader.getRegionForFloor(prevFloor) : null;
    if (!prevRegion || prevRegion.id !== activeRegion.id) {
      this.hud.showToast(`🌌 Entering ${activeRegion.name} (Floor ${floorNumber}) — ${activeRegion.tagline || 'New Biome'}`, 'info', 4000);
    }

    if (this.dungeon.overgrownGrove) {
      this.hud.showToast('🌳 An ancient presence stirs… an Overgrown Grove lies on this floor.', 'info', 4500);
    }

    // Milestone: Tutorial & Onboarding
    const tut = TutorialSystem.getInstance();
    const tutState = GameState.getInstance().getTutorialState();
    tut.loadFromState(tutState.step, tutState.completed, tutState.dismissed);
    this.hud?.renderGuildGuide(tut.getCurrentStep());

    if (tut.getCurrentStep()?.id === 'first_expedition') {
      tut.completeStepId('first_expedition');
    }
    if (tut.getCurrentStep()?.id === 'basic_combat') {
      this.time.delayedCall(1200, () => {
        this.hud?.showToast('🏹 Valerie: "We are in Dungeon Floor 1. Stay in formation! Left-click an enemy to attack. Skills autocast on cooldown. Downed allies carry zero wipe penalty."', 'info', 7500);
      });
    }

    // Milestone 25: Wire HUD party portrait selection handler
    this.hud.setPartySelectionHandler(
      (index: number, multiSelect: boolean) => {
        this.selectMemberByIndex(index, multiSelect);
      },
      () => {
        this.selectAllMembers();
      }
    );

    // Emergency Leader Swap Exception Handler: Allow mid-dungeon leadership reassignment when current leader is downed
    this.hud.setPartyLeaderChangeHandler((newLeaderIdx: number) => {
      this.changePartyLeader(newLeaderIdx);
    });

    // Progression & Skill Discovery Notifications
    this.bindProgressionEvents(this.progressionSystem, leaderName);

    // 5. Spawn Party (Hero & Companions) around dynamic entrance portal
    this.party = [];

    if (partySnapshots.length === 0) {
      const spawnTile = this.findOpenAdjacentTile(this.portalPos);
      const heroRole = getAppearanceRoleForCharacterId(playerData.id || 'hero');
      const heroAppearance = resolveAppearance(undefined, heroRole);
      const heroTextureKey = TextureGenerator.ensureAppearanceTexture(this, heroAppearance, 'player-avatar');
      const hero = new Player(this, spawnTile.x, spawnTile.y, playerData, startingWeapon, this.tileSize, heroTextureKey, this.progressionSystem);
      hero.id = playerData.id || 'hero';
      hero.entityName = playerData.name || 'Hero';
      hero.appearance = heroAppearance;
      this.party.push(hero);
      GameState.getInstance().restoreTo(hero, this.progressionSystem, this.time.now);
    } else {
      const spawnOffsets = [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: 1, y: 1 }
      ];
      const spawnAnchor = this.findBest2x2Anchor(this.portalPos, this.portalPos);
      const claimedSpawn = new Set<string>();

      for (let i = 0; i < partySnapshots.length; i++) {
        const snap = partySnapshots[i];
        const snapWeapon = dataLoader.getWeapon(snap.equippedWeaponId) || startingWeapon;
        const memberProg = (i === 0) ? this.progressionSystem : new ProgressionSystem(classesData, snap.name || `Companion ${i}`);
        if (i > 0) {
          this.bindProgressionEvents(memberProg, snap.name || `Companion ${i}`);
        }
        const memberRole = getAppearanceRoleForCharacterId(snap.id);
        const resolvedAppearance = resolveAppearance(snap.appearance, memberRole);
        snap.appearance = resolvedAppearance;
        const snapAvatar = TextureGenerator.ensureAppearanceTexture(this, resolvedAppearance, getFallbackAvatarKey(memberRole));
        const off = spawnOffsets[i] || { x: i % 2, y: Math.floor(i / 2) };
        let spawnTile = { x: spawnAnchor.x + off.x, y: spawnAnchor.y + off.y };
        if (this.gridMatrix[spawnTile.y]?.[spawnTile.x] !== 0 || claimedSpawn.has(`${spawnTile.x},${spawnTile.y}`)) {
          spawnTile = this.findOpenAdjacentTile(this.portalPos, undefined, claimedSpawn);
        }
        claimedSpawn.add(`${spawnTile.x},${spawnTile.y}`);

        const member = new Player(this, spawnTile.x, spawnTile.y, playerData, snapWeapon, this.tileSize, snapAvatar, memberProg);
        member.restoreFromSnapshot(snap, this.time.now);
        this.party.push(member);
      }
    }

    // Milestone 25: Selection reticle graphics and default full-party selection
    this.selectionReticleGraphics = this.add.graphics().setDepth(15);
    this.selectAllMembers();

    // Reset floor state & check initial room entry (entrance room on arrival)
    this.resetFloorState();

    // Spawn Dungeon Entrance Portal (One-Way Arrival Gate from Outpost, Milestone 40)
    this.portalSprite = this.add.sprite(
      this.portalPos.x * this.tileSize + this.tileSize / 2,
      this.portalPos.y * this.tileSize + this.tileSize / 2,
      'portal-entrance-one-way'
    ).setDepth(2);
    this.portalSprite.setInteractive({ cursor: 'pointer' });

    this.tweens.add({
      targets: this.portalSprite,
      scale: 1.15,
      alpha: 0.85,
      duration: 1200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    this.add.text(
      this.portalPos.x * this.tileSize + this.tileSize / 2,
      this.portalPos.y * this.tileSize - 10,
      'Dungeon Entrance (One-Way)',
      {
        fontSize: '11px',
        color: '#94a3b8',
        fontStyle: 'bold',
        backgroundColor: 'rgba(0,0,0,0.75)',
        padding: { x: 4, y: 2 }
      }
    ).setOrigin(0.5).setDepth(5000);

    this.portalSprite.on('pointerdown', () => {
      this.interactEntrancePortal();
    });

    // Spawn Teleporter Crystal (Milestone 40: Descent & Return Nexus)
    this.crystalSprite = this.add.sprite(
      this.crystalPos.x * this.tileSize + this.tileSize / 2,
      this.crystalPos.y * this.tileSize + this.tileSize / 2,
      'teleporter-crystal'
    ).setDepth(2);
    this.crystalSprite.setInteractive({ cursor: 'pointer' });

    this.tweens.add({
      targets: this.crystalSprite,
      scale: 1.2,
      alpha: 0.9,
      y: this.crystalPos.y * this.tileSize + this.tileSize / 2 - 3,
      duration: 1200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });

    this.add.text(
      this.crystalPos.x * this.tileSize + this.tileSize / 2,
      this.crystalPos.y * this.tileSize - 10,
      '🔮 Teleporter Crystal',
      {
        fontSize: '11px',
        color: '#38bdf8',
        fontStyle: 'bold',
        backgroundColor: 'rgba(0,0,0,0.8)',
        padding: { x: 4, y: 2 }
      }
    ).setOrigin(0.5).setDepth(5000);

    this.crystalSprite.on('pointerdown', () => {
      this.triggerCrystalInteraction();
    });

    if (this.dungeon.overgrownGrove) {
      const treantPos = this.dungeon.overgrownGrove.treantPos;
      this.add.text(
        treantPos.x * this.tileSize + this.tileSize / 2,
        treantPos.y * this.tileSize - 10,
        '🌳 Overgrown Grove',
        {
          fontSize: '11px',
          color: '#4ade80',
          fontStyle: 'bold',
          backgroundColor: 'rgba(0,0,0,0.8)',
          padding: { x: 4, y: 2 }
        }
      ).setOrigin(0.5).setDepth(5000);
    }

    // Expose debug helpers for verification
    (window as any).debugUseEscapeStone = () => this.useEscapeStone();
    (window as any).debugContinueDescent = () => this.executeContinueDescent();
    (window as any).debugReturnToOutpost = () => this.executeTransitionToOutpost();
    (window as any).debugOpenCrystalModal = () => this.openCrystalModal();

    // 5b. Spawn Procedural Enemies
    this.enemies = [];
    for (const espawn of this.dungeon.enemySpawns) {
      const enemyDef = dataLoader.getEnemy(espawn.enemyId);
      if (enemyDef) {
        let finalDef = enemyDef;
        if (enemyDef.tier === 'elemental') {
          const band = this.dungeon.band || 1;
          const bandStats: Record<number, { hp: number; damage: number; attackSpeedMs: number; moveSpeed: number }> = {
            1: { hp: 26, damage: 6, attackSpeedMs: 1300, moveSpeed: 80 },
            2: { hp: 38, damage: 8, attackSpeedMs: 1200, moveSpeed: 80 },
            3: { hp: 52, damage: 11, attackSpeedMs: 1150, moveSpeed: 85 },
            4: { hp: 68, damage: 14, attackSpeedMs: 1100, moveSpeed: 90 }
          };
          const stats = bandStats[band] || bandStats[1];
          finalDef = {
            ...enemyDef,
            hp: stats.hp,
            meleeDamage: stats.damage,
            attackIntervalMs: stats.attackSpeedMs,
            moveSpeed: stats.moveSpeed
          };
        } else if (enemyDef.bandStats) {
          const band = String(this.dungeon.band || 1);
          const stats = enemyDef.bandStats[band] || enemyDef.bandStats['1'];
          if (stats) {
            finalDef = {
              ...enemyDef,
              hp: stats.hp,
              criticalHpMax: stats.criticalHpMax,
              meleeDamage: stats.meleeDamage,
              attackIntervalMs: stats.attackIntervalMs
            };
          }
        }
        const texKey = `${finalDef.id}-avatar`;
        const tex = this.textures.exists(texKey) ? texKey : 'wolf-avatar';
        const enemy = this.spawnEnemyUnit(finalDef, espawn.x, espawn.y, tex);
        enemy.roomIndex = espawn.roomIndex;
        enemy.vaultFeatureId = espawn.vaultFeatureId ?? null;
      }
    }

    // 5c. Spawn Procedural Gathering Nodes (Foraging Bushes, Woodcutting Trees, Mining Rocks)
    this.gatheringNodes = [];
    for (const bspawn of this.dungeon.bushSpawns) {
      const typeId = (bspawn as any).nodeTypeId || 'foraging_bush';
      this.spawnGatheringNode(bspawn.x, bspawn.y, typeId);
    }

    // 5d. Spawn Procedural Fishing Spots on Water Terrain (Milestone — Fishing)
    if (GameState.getInstance().isFishingUnlocked() && this.dungeon.waterTiles && this.dungeon.waterTiles.length > 0) {
      this.spawnWaterFishingSpots();
    }

    // Target Selection Reticle
    this.targetReticle = this.add.sprite(-100, -100, 'target-reticle').setDepth(10000);
    this.targetReticle.setVisible(false);

    // 6. Initialize Combat System
    this.combatSystem = new CombatSystem(
      this,
      this.party,
      this.enemies,
      this.pathfinder,
      this.progressionSystem,
      (deadEnemy) => {
        this.onEnemyDefeated(deadEnemy);
      }
    );

    // Spawn Beast Companions for Beastmaster party members
    this.beastCompanions = [];
    const beastConfig = dataLoader.getBeastCompanionConfig();
    for (const member of this.party) {
      if (member.activeClass === 'beastmaster' && member.companionUid) {
        const animal = GameState.getInstance().tamedAnimals.find((a) => a.uid === member.companionUid);
        if (animal) {
          const species = dataLoader.getEnemy(animal.speciesId);
          if (species) {
            const spawnTile = this.findOpenAdjacentTile(member.gridPos, undefined, undefined, member);
            const beast = new BeastCompanion(
              this,
              spawnTile.x,
              spawnTile.y,
              member,
              animal,
              this.tileSize
            );
            const savedState = GameState.getInstance().getBeastHpState(animal.uid);
            if (savedState) {
              if (savedState.isDowned) {
                beast.hp = beast.maxHp * beastConfig.reviveHpFraction;
              } else {
                beast.hp = Math.min(beast.maxHp, savedState.currentHp);
              }
              beast.updateOverheadUI();
            }
            this.beastCompanions.push(beast);
          }
        }
      }
    }
    this.combatSystem.setBeastCompanions(this.beastCompanions);

    // Milestone 16: Continuous Floor Timer initialization
    this.debugAutoRespawnEnabled = false;
    this.floorTimerDurationMs = (dungeonConfig.floorRespawnTimerSec ?? 300) * 1000;
    this.floorTimerRemainingMs = this.floorTimerDurationMs;

    // 7. Setup Camera Controls
    this.cameras.main.setBounds(0, 0, this.mapWidth * this.tileSize, this.mapHeight * this.tileSize);
    this.cameras.main.startFollow(this.player, true, 0.1, 0.1);

    // 8. Initialize Tile-Claim Debug Overlay (Key [V] to toggle)
    this.tileClaimOverlay = new TileClaimDebugOverlay(this, this.party, this.enemies, this.tileSize);
    (window as any).__tileClaimOverlay = this.tileClaimOverlay;
    (window as any).__toggleTileClaimOverlay = () => this.tileClaimOverlay.toggle();
    (window as any).__scene = this;

    // Input Controls: WASD, Space, X, Z, C, H, G, 1-4
    if (this.input.keyboard) {
      this.wasdKeys = {
        W: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
        A: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
        S: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
        D: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
        SPACE: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE)
      };
      this.xKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.X);
      this.zKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Z);
      this.cKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.C);
      this.hKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.H);
      this.hKey.on('down', (_key?: any, event?: any) => {
        if (isTypingInTextField(event)) return;
        this.hud.applyBandage();
      });
      this.gKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.G);
      this.fKeys = [
        this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F1),
        this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F2),
        this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F3),
        this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F4)
      ];
      this.quickSlotKeys = [
        this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ONE),
        this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.TWO),
        this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.THREE),
        this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.FOUR)
      ];
    }

    // Expose debug helpers on window for browser console testing
    (window as any).GameState = GameState;
    (window as any).__dealDebugDamage = (amount: number = 5) => this.dealDebugDamageToEnemy(amount);
    (window as any).__instantReviveParty = () => this.debugInstantReviveParty();
    (window as any).__triggerPartyWipe = () => this.handlePartyWipe();
    (window as any).__startMakeCamp = () => this.startMakeCamp();
    (window as any).__breakCamp = () => this.breakCamp();
    (window as any).__getCamp = () => this.currentCamp;
    (window as any).__canMakeCamp = () => this.canMakeCamp();
    (window as any).__destroyCamp = () => this.destroyCamp();
    (window as any).__toggleGatheringMode = (force?: boolean) => this.toggleGatheringMode(force);
    (window as any).__startGatheringQueue = (nodes: GatheringNode[]) => this.startGatheringQueue(nodes);
    (window as any).__spawnFishingSpot = (x: number, y: number) => this.spawnGatheringNode(x, y, 'fishing_spot');
    (window as any).__getFishingSpots = () => this.gatheringNodes.filter(n => n.nodeDef.skillId === 'fishing');
    (window as any).__getGatheringQueue = () => ({
      queue: this.gatheringQueue,
      workers: Array.from(this.gatheringQueueWorkers).map(w => w.entityName),
      assignments: Array.from(this.gatheringWorkerNodeAssignments.entries()).map(([w, n]) => ({
        worker: w.entityName,
        node: n.nodeDef.name,
        nodePos: { x: n.x, y: n.y }
      })),
      isModeActive: this.isGatheringMode
    });
    (window as any).__selectMember = (index: number, multiSelect?: boolean) => this.selectMemberByIndex(index, multiSelect);
    (window as any).__selectAllMembers = () => this.selectAllMembers();
    (window as any).__getSelectedMembers = () => this.getSelectedMembers();
    (window as any).__getPartyLeader = () => this.player;
    (window as any).__setPartyLeader = (idxOrName: number | string) => {
      let idx = -1;
      if (typeof idxOrName === 'number') {
        idx = idxOrName;
      } else {
        idx = this.party.findIndex((m) => m.entityName === idxOrName || m.id === idxOrName);
      }
      if (idx === -1) {
        console.warn(`[Debug] No party member found for '${idxOrName}'`);
        return false;
      }
      return this.changePartyLeader(idx);
    };
    (window as any).__getLastMoveDestinationHighlights = () => this.lastMoveDestinationHighlights;
    (window as any).__getCurrentGatherSelectionHighlights = () => this.currentGatherSelectionHighlights;
    (window as any).__grantExp = (statId: string = 'short_swords', amount: number = 25, memberIndex: number = 0) => {
      const targetMember = this.party[memberIndex] || this.party[0];
      return targetMember.progression.addProficiencyExp(statId, amount);
    };
    (window as any).__grantHiddenExp = (skillId: string, amount: number = 25, memberIndex: number = 0) => {
      const targetMember = this.party[memberIndex] || this.party[0];
      return targetMember.progression.addProficiencyExp(skillId, amount);
    };
    (window as any).__setLevel = (statId: string = 'short_swords', targetLevel: number = 10, memberIndex: number = 0) => {
      const targetMember = this.party[memberIndex] || this.party[0];
      const stat = targetMember.progression.getProficiencyStat(statId);
      stat.level = targetLevel;
      stat.currentExp = 0;
      targetMember.recalculateDerivedStats(true);
      targetMember.progression.checkClassUnlocks();
      targetMember.progression.checkDualWieldUnlock();
      console.log(`[Debug] Set '${statId}' to Level ${targetLevel} (0 EXP) on ${targetMember.entityName}`);
    };
    (window as any).__spawnTestCompanion = () => {
      return this.spawnTestCompanion();
    };
    (window as any).__reviveParty = (memberIndex?: number) => {
      if (memberIndex !== undefined) {
        if (this.party[memberIndex]) {
          this.party[memberIndex].revive(this.player);
          console.log(`[Debug] Revived ${this.party[memberIndex].entityName}`);
        }
      } else {
        for (const member of this.party) {
          if (member.state === 'downed') {
            member.revive(this.player);
            console.log(`[Debug] Revived ${member.entityName}`);
          }
        }
      }
    };
    (window as any).__castSkill = (skillId: string, casterIdx: number = 0, targetIdx?: number) => {
      const caster = this.party[casterIdx];
      if (!caster) return false;
      const target = targetIdx !== undefined ? this.party[targetIdx] : undefined;
      return this.combatSystem.castSkill(caster, skillId, target);
    };
    (window as any).__recordActivity = (target: string, count: number = 1, memberIdx: number = 0) => {
      const member = this.party[memberIdx];
      if (!member) return 0;
      return member.progression.recordActivity(target, count);
    };
    (window as any).__triggerRetaliation = (enemyIdx: number = 0, victimIdx: number = 0) => {
      const enemy = this.enemies[enemyIdx];
      const victim = this.party[victimIdx];
      if (enemy && victim) {
        this.combatSystem.triggerRetaliation(enemy, victim);
      }
    };
    (window as any).__respawnEnemies = () => {
      for (const e of this.enemies) {
        e.respawn();
      }
      console.log('[Debug] All test enemies respawned and reset to spawn positions.');
    };
    (window as any).__getFloorTimerState = () => ({
      durationMs: this.floorTimerDurationMs,
      remainingMs: this.floorTimerRemainingMs,
      debugAutoRespawnEnabled: this.debugAutoRespawnEnabled,
      totalEnemies: this.enemies.length,
      livingEnemies: this.enemies.filter((e) => e.state !== 'dead' && e.state !== 'downed').length
    });
    (window as any).__fastForwardFloorTimer = (seconds: number = 60) => this.fastForwardFloorTimer(seconds);
    (window as any).__triggerFloorRespawn = () => this.triggerFloorRespawn();
    (window as any).__toggleAutoRespawn = () => this.toggleDebugAutoRespawn();
    (window as any).__toggleDebugGatheringRespawn = () => this.toggleDebugGatheringRespawn();
    (window as any).GameState = GameState;
    (window as any).DataLoader = DataLoader;
    (window as any).ResearchSystem = ResearchSystem;
    (window as any).DungeonGenerator = DungeonGenerator;
    (window as any).__getGatheringNodes = () => this.gatheringNodes;
    (window as any).__startGatherChannel = (nodeIdx: number = 0, charIdx: number = 0) => {
      const node = this.gatheringNodes[nodeIdx];
      const char = this.party[charIdx];
      if (node && char) {
        return this.startGatherChannel(char, node);
      }
      return false;
    };
    (window as any).__interruptGatherChannel = (charIdx: number = 0, enemyIdx: number = 0) => {
      const char = this.party[charIdx];
      const enemy = this.enemies[enemyIdx];
      if (char) {
        return this.interruptGatherChannel(char, enemy);
      }
      return false;
    };
    // Milestone 31: Revive Channel Window Helpers
    (window as any).__startReviveChannel = (targetIdx: number = 0, reviverIdx: number = 0) => {
      const target = this.party[targetIdx];
      const reviver = this.party[reviverIdx];
      if (target && reviver) {
        return this.startReviveChannel(reviver, target);
      }
      return false;
    };
    (window as any).__interruptReviveChannel = (charIdx: number = 0, enemyIdx: number = 0) => {
      const char = this.party[charIdx];
      const enemy = this.enemies[enemyIdx];
      if (char) {
        return this.interruptReviveChannel(char, enemy);
      }
      return false;
    };
    (window as any).__getActiveReviveChannels = () => this.activeReviveChannels;
    (window as any).__grantItem = (itemId: string, count: number = 1) => GameState.getInstance().addItem(itemId, count);
    (window as any).__getGatheringState = () => ({
      debugGatheringRespawnEnabled: this.debugGatheringRespawnEnabled,
      totalNodes: this.gatheringNodes.length,
      harvestedNodes: this.gatheringNodes.filter((n) => n.isHarvested).length,
      activeChannels: this.activeGatherChannels.size
    });
    (window as any).__defeatEnemy = (enemy: Enemy) => this.defeatEnemy(enemy);
    (window as any).__getRoomEnemies = (roomId?: number) => {
      if (roomId !== undefined) {
        return this.enemies.filter((e) => e.roomIndex === roomId);
      }
      return this.dungeon.rooms.map((r) => ({
        id: r.id,
        type: r.type,
        enemies: this.enemies.filter((e) => e.roomIndex === r.id)
      }));
    };
    (window as any).__testHiddenProc = (skillId: string) => {
      const hiddenDef = DataLoader.getInstance().getHiddenSkill(skillId);
      if (!hiddenDef) {
        console.warn(`[Debug] Unknown hidden skill: ${skillId}`);
        return null;
      }
      const context = {
        equippedWeapon: this.player.equippedWeapon,
        hasShield: true,
        hasMagicProficiency: true,
        inCombat: false,
        isMeleeAttack: true
      };
      const result = HiddenSkillSystem.getInstance().rollProc(hiddenDef, context, this.progressionSystem);
      console.log(`[Debug] Tested proc for '${skillId}':`, result);
      return result;
    };
    (window as any).__spawnEnemy = (enemyId: string, x?: number, y?: number) => {
      const def = DataLoader.getInstance().getEnemy(enemyId);
      if (!def) {
        console.warn(`[Debug] Unknown enemy id: ${enemyId}`);
        return null;
      }
      const spawnX = x ?? 10;
      const spawnY = y ?? 10;
      const textureKey = `${def.id}-avatar`;
      return this.spawnEnemyUnit(def, spawnX, spawnY, this.textures.exists(textureKey) ? textureKey : 'wolf-avatar');
    };

    // Milestone 14 Debug Helpers
    (window as any).__setActiveClass = (classId: string | null = 'vanguard', memberIdx: number = 0) => {
      const targetMember = this.party[memberIdx] || this.party[0];
      if (targetMember) {
        targetMember.setActiveClass(classId);
        targetMember.checkSkillUnlocks();
        this.hud.update(this.player, this.progressionSystem, 0, this.party);
        console.log(`[Debug] Active class set to '${classId}' on ${targetMember.entityName}`);
      }
    };
    (window as any).__grantClassExp = (amount: number = 25, memberIdx: number = 0) => {
      const targetMember = this.party[memberIdx] || this.party[0];
      if (targetMember && targetMember.activeClass) {
        const res = targetMember.progression.addClassExp(targetMember.activeClass, amount);
        targetMember.checkSkillUnlocks();
        this.hud.update(this.player, this.progressionSystem, 0, this.party);
        console.log(`[Debug] Granted ${amount} Class EXP to active class '${targetMember.activeClass}' on ${targetMember.entityName}`);
        return res;
      }
      console.warn(`[Debug] No active class equipped on ${targetMember?.entityName}`);
      return false;
    };
    (window as any).__setClassLevel = (classId: string, level: number, memberIdx: number = 0) => {
      const targetMember = this.party[memberIdx] || this.party[0];
      if (targetMember) {
        targetMember.progression.setClassLevel(classId, level);
        targetMember.progression.checkClassUnlocks();
        targetMember.checkSkillUnlocks();
        this.hud.update(this.player, this.progressionSystem, 0, this.party);
        console.log(`[Debug] Set class '${classId}' to Level ${level} on ${targetMember.entityName}`);
      }
    };
    (window as any).__setupVanguardTestState = (memberIdx: number = 0) => {
      const targetMember = this.party[memberIdx] || this.party[0];
      if (targetMember) {
        const p = targetMember.progression;
        p.getProficiencyStat('short_swords').level = 30;
        p.getProficiencyStat('short_swords').currentExp = 0;
        p.getProficiencyStat('shields').level = 30;
        p.getProficiencyStat('shields').currentExp = 0;
        p.setClassLevel('fencer', 5);
        p.setClassLevel('guardian', 5);
        targetMember.recalculateDerivedStats(true);
        p.checkClassUnlocks();
        targetMember.checkSkillUnlocks();
        this.hud.update(this.player, this.progressionSystem, 0, this.party);
        console.log(`[Debug] Setup Vanguard requirements on ${targetMember.entityName}`);
      }
    };
    (window as any).__setVanguardLevel = (level: number = 40, memberIdx: number = 0) => {
      const targetMember = this.party[memberIdx] || this.party[0];
      if (targetMember) {
        targetMember.progression.setClassLevel('vanguard', level);
        targetMember.setActiveClass('vanguard');
        targetMember.checkSkillUnlocks();
        this.hud.update(this.player, this.progressionSystem, 0, this.party);
        console.log(`[Debug] Set Vanguard to Level ${level} and active on ${targetMember.entityName}`);
      }
    };
    (window as any).__spawnSwarmAround = (memberIdx: number = 0) => {
      const member = this.party[memberIdx] || this.player;
      const mx = member.gridPos.x;
      const my = member.gridPos.y;
      const offsets = [
        { ox: -1, oy: 0, type: 'goblin', tex: 'goblin-avatar' },
        { ox: 1, oy: 0, type: 'skeleton', tex: 'skeleton-avatar' },
        { ox: 0, oy: -1, type: 'undead', tex: 'undead-avatar' },
        { ox: 0, oy: 1, type: 'wolf', tex: 'wolf-avatar' },
        { ox: -1, oy: -1, type: 'goblin', tex: 'goblin-avatar' },
        { ox: 1, oy: -1, type: 'skeleton', tex: 'skeleton-avatar' },
        { ox: -1, oy: 1, type: 'undead', tex: 'undead-avatar' },
        { ox: 1, oy: 1, type: 'wolf', tex: 'wolf-avatar' }
      ];
      const spawned: Enemy[] = [];
      for (const off of offsets) {
        const tx = mx + off.ox;
        const ty = my + off.oy;
        if (tx > 0 && tx < this.mapWidth - 1 && ty > 0 && ty < this.mapHeight - 1 && this.gridMatrix[ty]?.[tx] === 0) {
          const def = DataLoader.getInstance().getEnemy(off.type);
          if (def) {
            const e = this.spawnEnemyUnit(def, tx, ty, off.tex, `${def.name} (Swarm)`);
            spawned.push(e);
          }
        }
      }
      console.log(`[Debug] Spawned ${spawned.length} swarm enemies surrounding ${member.entityName} at (${mx}, ${my})`);
      return spawned;
    };
    console.log('[Debug Tools] Hotkeys: [X] +25 Wpn Exp, [Z] +100 Wpn Exp. Debug Panel (`): +680 Wpn Exp (Lv10 Fencer Gate), Respawn Enemies. Console: __grantExp(id, amt, [idx]), __grantHiddenExp(id, amt, [idx]), __setLevel(id, lv, [idx]), __spawnTestCompanion(), __reviveParty([idx]), __spawnEnemy(id, x, y), __spawnSwarmAround(idx), __respawnEnemies().');

    // Scroll Wheel Zoom
    this.input.on('wheel', (_pointer: Phaser.Input.Pointer, _gameObjects: unknown[], _deltaX: number, deltaY: number) => {
      const currentZoom = this.cameras.main.zoom;
      let newZoom = currentZoom;
      if (deltaY > 0) {
        newZoom = Math.max(0.7, currentZoom - 0.1);
      } else if (deltaY < 0) {
        newZoom = Math.min(2.0, currentZoom + 0.1);
      }
      this.cameras.main.setZoom(newZoom);
    });

    // Pointer Click Interactions (Click-to-Move / Click-to-Engage / Portal / Gathering Mode Drag)
    this.input.on('pointerdown', (pointer: Phaser.Input.Pointer) => {
      if (this.isTransitioning) return;

      const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);

      // Milestone 26: Gathering Mode Drag Marquee Selection
      if (this.isGatheringMode) {
        this.gatherDragStart = { x: worldPoint.x, y: worldPoint.y };
        this.isGatheringDrag = true;
        this.hud?.setGatheringDragActive(true);
        const initialNodes = this.getGatheringNodesInSelection(worldPoint.x, worldPoint.x, worldPoint.y, worldPoint.y);
        this.renderGatheringMarqueeAndHighlights(worldPoint.x, worldPoint.y, 0, 0, initialNodes);
        return;
      }

      const clickedTileX = Math.floor(worldPoint.x / this.tileSize);
      const clickedTileY = Math.floor(worldPoint.y / this.tileSize);

      // Check if entrance portal clicked
      if (clickedTileX === this.portalPos.x && clickedTileY === this.portalPos.y) {
        this.interactEntrancePortal();
        return;
      }

      // Milestone 40: Check if Teleporter Crystal clicked
      if (clickedTileX === this.crystalPos.x && clickedTileY === this.crystalPos.y) {
        this.triggerCrystalInteraction();
        return;
      }

      // Milestone 31: Check if a downed ally's clickable revive icon was clicked
      const clickedDownedAlly = this.party.find((m) => {
        if (m.state !== 'downed') return false;
        const isGridMatch = m.gridPos.x === clickedTileX && m.gridPos.y === clickedTileY;
        const isIconMatch = Math.hypot(m.x - worldPoint.x, (m.y - 24) - worldPoint.y) <= 18;
        const isBodyMatch = Math.abs(m.x - worldPoint.x) <= this.tileSize / 2 + 4 && Math.abs(m.y - worldPoint.y) <= this.tileSize / 2 + 4;
        return isIconMatch || isGridMatch || isBodyMatch;
      });

      if (clickedDownedAlly) {
        this.interactReviveAlly(clickedDownedAlly);
        return;
      }

      // Check if clicking a gathering node (Milestone 10, 13 & 17)
      const clickedNode = this.gatheringNodes.find((n) => {
        const isGridMatch = n.x === clickedTileX && n.y === clickedTileY;
        const dx = Math.abs(n.sprite.x - worldPoint.x);
        const dy = Math.abs(n.sprite.y - worldPoint.y);
        const isPosMatch = dx <= this.tileSize / 2 + 4 && dy <= this.tileSize / 2 + 4;
        return isGridMatch || isPosMatch;
      });

      if (clickedNode) {
        const activeSelected = this.getSelectedMembers().filter(m => m.state !== 'downed' && m.state !== 'dead');
        if (activeSelected.length === 0) return;
        this.interactWithGatheringNode(clickedNode, activeSelected);
        return;
      }

      // Check if an enemy was clicked (via tile grid OR world position bounding box)
      const clickedEnemy = this.enemies.find((e) => {
        if (e.state === 'dead' || e.state === 'downed') return false;
        const isGridMatch = e.gridPos.x === clickedTileX && e.gridPos.y === clickedTileY;
        const dx = Math.abs(e.x - worldPoint.x);
        const dy = Math.abs(e.y - worldPoint.y);
        const isPosMatch = dx <= this.tileSize / 2 + 4 && dy <= this.tileSize / 2 + 4;
        return isGridMatch || isPosMatch;
      });

      if (clickedEnemy) {
        const activeSelected = this.getSelectedMembers().filter(m => m.state !== 'downed' && m.state !== 'dead');
        if (activeSelected.length > 0) {
          for (const m of activeSelected) {
            this.cancelGatherChannel(m);
            this.cancelReviveChannel(m);
            this.cancelTameChannel(m);
          }
          this.engageEnemy(clickedEnemy, activeSelected);
        }
      } else if (this.gridMatrix[clickedTileY]?.[clickedTileX] === 0) {
        // Click-to-Move to empty walkable tile
        const activeSelected = this.getSelectedMembers().filter(m => m.state !== 'downed' && m.state !== 'dead');
        if (activeSelected.length === 0) {
          console.log('[Input] No living members currently selected to move');
          return;
        }

        console.log(`[Input] Clicked Tile: (${clickedTileX}, ${clickedTileY}) for ${activeSelected.length} selected member(s)`);
        for (const member of activeSelected) {
          this.cancelGatherChannel(member);
          this.cancelReviveChannel(member);
          this.cancelTameChannel(member);
          member.clearTarget();
          (member as any).tameTarget = null;
        }

        this.selectedTameTarget = null;
        if (!this.party.some(m => m.targetEntity !== null)) {
          this.targetReticle.setVisible(false);
        }
        if (this.hud) {
          this.hud.updateTameButton(this);
        }

        const claimed = new Set<string>();

        // Pre-reserve unselected living members' current tiles and claimed destinations so moving members do not collide
        for (const other of this.party) {
          if (!activeSelected.includes(other) && other.state !== 'dead') {
            claimed.add(`${other.gridPos.x},${other.gridPos.y}`);
            if (other.claimedDestination) {
              claimed.add(`${other.claimedDestination.x},${other.claimedDestination.y}`);
            }
          }
        }

        this.executePartyConvoyMovement(activeSelected, clickedTileX, clickedTileY, claimed);
      } else if (this.gridMatrix[clickedTileY]?.[clickedTileX] === 2) {
        // Milestone — Water Terrain Generation: Water is an impassable movement obstacle.
        // Clicking water triggers approaching the nearest adjacent walkable tile to interact with the water.
        const activeSelected = this.getSelectedMembers().filter(m => m.state !== 'downed' && m.state !== 'dead');
        if (activeSelected.length > 0) {
          this.interactWithWater({ x: clickedTileX, y: clickedTileY }, activeSelected);
        }
      }
    });

    // Milestone 26: Gathering Mode Drag Marquee PointerMove with Live Node Selection Highlights
    this.input.on('pointermove', (pointer: Phaser.Input.Pointer) => {
      if (this.isGatheringDrag && this.gatherDragStart) {
        const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
        const minX = Math.min(this.gatherDragStart.x, worldPoint.x);
        const maxX = Math.max(this.gatherDragStart.x, worldPoint.x);
        const minY = Math.min(this.gatherDragStart.y, worldPoint.y);
        const maxY = Math.max(this.gatherDragStart.y, worldPoint.y);
        const width = maxX - minX;
        const height = maxY - minY;

        const capturedNodes = this.getGatheringNodesInSelection(minX, maxX, minY, maxY);
        this.renderGatheringMarqueeAndHighlights(minX, minY, width, height, capturedNodes);
      }
    });

    // Milestone 26: Gathering Mode Drag Marquee PointerUp
    this.input.on('pointerup', (pointer: Phaser.Input.Pointer) => {
      if (this.isGatheringDrag && this.gatherDragStart) {
        const worldPoint = this.cameras.main.getWorldPoint(pointer.x, pointer.y);
        const minX = Math.min(this.gatherDragStart.x, worldPoint.x);
        const maxX = Math.max(this.gatherDragStart.x, worldPoint.x);
        const minY = Math.min(this.gatherDragStart.y, worldPoint.y);
        const maxY = Math.max(this.gatherDragStart.y, worldPoint.y);

        const selectedNodes = this.getGatheringNodesInSelection(minX, maxX, minY, maxY);

        this.isGatheringDrag = false;
        this.gatherDragStart = null;
        this.currentGatherSelectionHighlights = [];
        this.gatheringMarqueeGraphics.clear();
        this.hud?.setGatheringDragActive(false);

        if (selectedNodes.length === 0) {
          this.hud?.showToast('No gathering nodes in selected area.', 'info', 2000);
        } else {
          this.startGatheringQueue(selectedNodes);
        }
      }
    });

    // Milestone: Allow marquee drag to start or end over HUD overlays in Gathering Mode
    if (typeof window !== 'undefined') {
      window.addEventListener('pointerdown', (e: PointerEvent) => {
        if (!this.isGatheringMode || this.isGatheringDrag) return;
        const target = e.target as HTMLElement;
        if (!target) return;
        if (target.id === 'gathering-mode-toggle-btn' || target.closest('#gathering-mode-toggle-btn')) {
          return;
        }
        const isOverHud = target.closest('#party-portraits-hud') || target.closest('#quick-bar-hud') || target.closest('.hud-card') || target.closest('#guild-guide-widget');
        if (isOverHud) {
          const canvas = this.game.canvas;
          if (!canvas) return;
          const rect = canvas.getBoundingClientRect();
          const scaleX = canvas.width / rect.width;
          const scaleY = canvas.height / rect.height;
          const canvasX = (e.clientX - rect.left) * scaleX;
          const canvasY = (e.clientY - rect.top) * scaleY;
          const worldPoint = this.cameras.main.getWorldPoint(canvasX, canvasY);

          this.gatherDragStart = { x: worldPoint.x, y: worldPoint.y };
          this.isGatheringDrag = true;
          this.hud?.setGatheringDragActive(true);
          const initialNodes = this.getGatheringNodesInSelection(worldPoint.x, worldPoint.x, worldPoint.y, worldPoint.y);
          this.renderGatheringMarqueeAndHighlights(worldPoint.x, worldPoint.y, 0, 0, initialNodes);
        }
      });

      window.addEventListener('pointerup', (e: PointerEvent) => {
        if (this.isGatheringDrag && this.gatherDragStart) {
          const canvas = this.game.canvas;
          if (!canvas) return;
          const rect = canvas.getBoundingClientRect();
          const scaleX = canvas.width / rect.width;
          const scaleY = canvas.height / rect.height;
          const canvasX = (e.clientX - rect.left) * scaleX;
          const canvasY = (e.clientY - rect.top) * scaleY;
          const worldPoint = this.cameras.main.getWorldPoint(canvasX, canvasY);

          const minX = Math.min(this.gatherDragStart.x, worldPoint.x);
          const maxX = Math.max(this.gatherDragStart.x, worldPoint.x);
          const minY = Math.min(this.gatherDragStart.y, worldPoint.y);
          const maxY = Math.max(this.gatherDragStart.y, worldPoint.y);

          const selectedNodes = this.getGatheringNodesInSelection(minX, maxX, minY, maxY);

          this.isGatheringDrag = false;
          this.gatherDragStart = null;
          this.currentGatherSelectionHighlights = [];
          this.gatheringMarqueeGraphics.clear();
          this.hud?.setGatheringDragActive(false);

          if (selectedNodes.length === 0) {
            this.hud?.showToast('No gathering nodes in selected area.', 'info', 2000);
          } else {
            this.startGatheringQueue(selectedNodes);
          }
        }
      });
    }
  }

  public findBest2x2Anchor(
    targetPos: GridPos,
    preferredNear?: GridPos,
    claimedTiles?: Set<string>,
    excludeUnits?: Player[]
  ): GridPos {
    const isAnchorCandidateValid = (ax: number, ay: number): boolean => {
      if (ax <= 0 || ax + 1 >= this.mapWidth - 1 || ay <= 0 || ay + 1 >= this.mapHeight - 1) return false;
      for (let dy = 0; dy <= 1; dy++) {
        for (let dx = 0; dx <= 1; dx++) {
          const tx = ax + dx;
          const ty = ay + dy;
          if (this.gridMatrix[ty]?.[tx] !== 0) return false;
          if (claimedTiles?.has(`${tx},${ty}`)) return false;
          if (this.enemies.some(e => e.state !== 'dead' && e.state !== 'downed' && e.gridPos.x === tx && e.gridPos.y === ty)) return false;
          if (this.party.some(m => (!excludeUnits || !excludeUnits.includes(m)) && (m.state === 'dead' || m.state === 'downed') && m.gridPos.x === tx && m.gridPos.y === ty)) return false;
        }
      }
      return true;
    };

    const directCandidates: GridPos[] = [
      { x: targetPos.x, y: targetPos.y },
      { x: targetPos.x - 1, y: targetPos.y },
      { x: targetPos.x, y: targetPos.y - 1 },
      { x: targetPos.x - 1, y: targetPos.y - 1 }
    ].filter(a => isAnchorCandidateValid(a.x, a.y));

    const near = preferredNear || targetPos;

    if (directCandidates.length > 0) {
      directCandidates.sort((a, b) => {
        const distA = Math.hypot(a.x - near.x, a.y - near.y);
        const distB = Math.hypot(b.x - near.x, b.y - near.y);
        return distA - distB;
      });
      return directCandidates[0];
    }

    const radialCandidates: GridPos[] = [];
    for (let r = 1; r <= 8; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const ax = targetPos.x + dx;
          const ay = targetPos.y + dy;
          if (isAnchorCandidateValid(ax, ay)) {
            radialCandidates.push({ x: ax, y: ay });
          }
        }
      }
      if (radialCandidates.length > 0) break;
    }

    if (radialCandidates.length > 0) {
      radialCandidates.sort((a, b) => {
        const distA = Math.hypot(a.x - targetPos.x, a.y - targetPos.y) * 2 + Math.hypot(a.x - near.x, a.y - near.y);
        const distB = Math.hypot(b.x - targetPos.x, b.y - targetPos.y) * 2 + Math.hypot(b.x - near.x, b.y - near.y);
        return distA - distB;
      });
      return radialCandidates[0];
    }

    return targetPos;
  }

  public executePartyBlockMovement(
    activeSelected: Player[],
    clickedTileX: number,
    clickedTileY: number,
    claimed: Set<string>
  ): void {
    if (activeSelected.length === 0) return;

    const formationOffsets = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 }
    ];

    if (activeSelected.length === 1) {
      const leader = activeSelected[0];
      let leaderDest: GridPos = { x: clickedTileX, y: clickedTileY };
      if (this.gridMatrix[leaderDest.y]?.[leaderDest.x] !== 0 || claimed.has(`${leaderDest.x},${leaderDest.y}`)) {
        leaderDest = this.findNearestOpenTileForPartyMove({ x: clickedTileX, y: clickedTileY }, leader.gridPos, claimed, leader);
      }
      claimed.add(`${leaderDest.x},${leaderDest.y}`);
      leader.claimedDestination = { ...leaderDest };
      this.showMoveDestinationHighlights([leaderDest], [leader]);

      const unitObs = {
        soft: [],
        hard: this.getEnemyObstacles()
      };
      this.pathfinder.findPath(leader.gridPos, leaderDest, unitObs).then((path) => {
        if (path.length === 0) {
          leader.claimedDestination = null;
          this.clearMoveDestinationHighlights();
          return;
        }
        leader.followPath(path, undefined, leaderDest);
      });
      return;
    }

    const leader = activeSelected[0];

    // 1. Determine destination 2x2 anchor
    const destAnchor = this.findBest2x2Anchor({ x: clickedTileX, y: clickedTileY }, leader.gridPos, claimed, activeSelected);

    // Compute exact destination tiles for each member
    const destTiles: GridPos[] = [];
    for (let i = 0; i < activeSelected.length; i++) {
      const off = formationOffsets[i] || { x: i % 2, y: Math.floor(i / 2) };
      const tile = { x: destAnchor.x + off.x, y: destAnchor.y + off.y };
      destTiles.push(tile);
      claimed.add(`${tile.x},${tile.y}`);
      activeSelected[i].claimedDestination = { ...tile };
    }

    // Destination highlights match actual final positions EXACTLY
    this.showMoveDestinationHighlights(destTiles, activeSelected);

    // 2. Obstacles for 2x2 movement (paths ignore allies entirely, only avoid enemies):
    const unitObs = {
      soft: [],
      hard: this.getEnemyObstacles()
    };

    // 3. Determine start 2x2 anchor
    let startAnchor: GridPos = { x: leader.gridPos.x, y: leader.gridPos.y };
    if (!this.pathfinder.is2x2Walkable(startAnchor.x, startAnchor.y)) {
      startAnchor = this.findBest2x2Anchor(leader.gridPos, leader.gridPos, undefined, activeSelected);
    }

    // 4. Compute single shared 2x2 path for the group
    this.pathfinder.find2x2Path(startAnchor, destAnchor, unitObs).then((anchorPath) => {
      if (anchorPath.length === 0) {
        // Fallback: if 2x2 path is blocked (e.g. 1-tile doorway in player outpost), fall back to 1x1
        this.pathfinder.findPath(leader.gridPos, destTiles[0], unitObs).then((fallbackPath) => {
          if (fallbackPath.length === 0) {
            for (const m of activeSelected) {
              m.claimedDestination = null;
            }
            this.clearMoveDestinationHighlights();
            return;
          }
          // Fallback single-file compression through pinch point
          for (let i = 0; i < activeSelected.length; i++) {
            const unit = activeSelected[i];
            const targetTile = destTiles[i];
            this.pathfinder.findPath(unit.gridPos, targetTile, unitObs).then((uPath) => {
              if (uPath.length > 0) {
                unit.followPath(uPath, undefined, targetTile);
              } else {
                unit.claimedDestination = null;
              }
            });
          }
        });
        return;
      }

      // 5. All positions advance together as a rigid 2x2 block
      // Launch leading-edge units first to vacate tiles before trailing units step into them
      const dirX = anchorPath.length > 1 ? anchorPath[1].x - anchorPath[0].x : 0;
      const dirY = anchorPath.length > 1 ? anchorPath[1].y - anchorPath[0].y : 0;
      const launchOrder = activeSelected.map((_, idx) => idx);
      launchOrder.sort((a, b) => {
        const offA = formationOffsets[a] || { x: a % 2, y: Math.floor(a / 2) };
        const offB = formationOffsets[b] || { x: b % 2, y: Math.floor(b / 2) };
        const scoreA = offA.x * dirX + offA.y * dirY;
        const scoreB = offB.x * dirX + offB.y * dirY;
        return scoreB - scoreA;
      });

      for (const i of launchOrder) {
        const unit = activeSelected[i];
        const off = formationOffsets[i] || { x: i % 2, y: Math.floor(i / 2) };
        const unitPath: GridPos[] = anchorPath.map(p => ({ x: p.x + off.x, y: p.y + off.y }));

        if (unit.gridPos.x === unitPath[0].x && unit.gridPos.y === unitPath[0].y) {
          unit.followPath(unitPath, undefined, destTiles[i]);
        } else {
          // Out of formation (split party / rejoin): route through authentic tile-by-tile pathfinder
          const outOfFormationObs = {
            soft: [],
            hard: unitObs.hard
          };
          this.pathfinder.findPath(unit.gridPos, destTiles[i], outOfFormationObs).then((uPath) => {
            if (uPath.length > 0) {
              unit.followPath(uPath, undefined, destTiles[i]);
            } else {
              // Bottleneck/fallback: try pathfinding to rejoin formation slot at startAnchor
              this.pathfinder.findPath(unit.gridPos, unitPath[0], outOfFormationObs).then((alignPath) => {
                if (alignPath.length > 0) {
                  unit.followPath([...alignPath, ...unitPath.slice(1)], undefined, destTiles[i]);
                } else {
                  unit.claimedDestination = null;
                }
              });
            }
          });
        }
      }
    });
  }

  public executePartyConvoyMovement(
    activeSelected: Player[],
    clickedTileX: number,
    clickedTileY: number,
    claimed: Set<string>
  ): void {
    this.executePartyBlockMovement(activeSelected, clickedTileX, clickedTileY, claimed);
  }

  public getLivingUnits(excludeEntity?: Entity): Entity[] {
    const units: Entity[] = [];
    for (const m of this.party) {
      if (m !== excludeEntity && m.state !== 'dead' && m.state !== 'downed') {
        units.push(m);
      }
    }
    for (const e of this.enemies) {
      if (e !== excludeEntity && e.state !== 'dead' && e.state !== 'downed') {
        units.push(e);
      }
    }
    return units;
  }

  public getFriendlyObstacles(excludeEntity?: Entity): GridPos[] {
    const positions: GridPos[] = [];
    for (const m of this.party) {
      if (m !== excludeEntity && m.state !== 'dead' && m.state !== 'downed') {
        positions.push(m.gridPos);
      }
    }
    return positions;
  }

  public getEnemyObstacles(): GridPos[] {
    const positions: GridPos[] = [];
    for (const e of this.enemies) {
      if (e.state !== 'dead' && e.state !== 'downed') {
        positions.push(e.gridPos);
      }
    }
    return positions;
  }

  public getPartyUnitObstacles(_unit: Entity): { soft: GridPos[]; hard: GridPos[] } {
    return {
      soft: [],
      hard: this.getEnemyObstacles()
    };
  }

  public getDynamicObstacles(excludeEntity?: Entity): GridPos[] {
    return this.getLivingUnits(excludeEntity).map((u) => u.gridPos);
  }

  public isTileOccupied(x: number, y: number, excludeEntity?: Entity): boolean {
    const living = this.getLivingUnits(excludeEntity);
    return living.some((u) => u.gridPos.x === x && u.gridPos.y === y);
  }

  public getUnitAtTile(x: number, y: number, excludeEntity?: Entity): Entity | undefined {
    const living = this.getLivingUnits(excludeEntity);
    return living.find((u) => u.gridPos.x === x && u.gridPos.y === y);
  }

  public isTileClaimed(x: number, y: number, excludeEntity?: Entity): boolean {
    const living = this.getLivingUnits(excludeEntity);
    return living.some((u) => u.claimedDestination !== null && u.claimedDestination.x === x && u.claimedDestination.y === y);
  }

  public findOpenAdjacentTile(center: GridPos, preferredNear?: GridPos, claimedTiles?: Set<string>, excludeEntity?: Entity): GridPos {
    const r1Offsets = [
      { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 },
      { x: 1, y: 1 }, { x: -1, y: 1 }, { x: 1, y: -1 }, { x: -1, y: -1 }
    ];

    const isCandidateOpen = (tx: number, ty: number): boolean => {
      if (tx <= 0 || tx >= this.mapWidth - 1 || ty <= 0 || ty >= this.mapHeight - 1) return false;
      if (this.gridMatrix[ty]?.[tx] !== 0) return false;
      const key = `${tx},${ty}`;
      if (claimedTiles?.has(key)) return false;
      if (this.isTileOccupied(tx, ty, excludeEntity)) return false;
      if (this.isTileClaimed(tx, ty, excludeEntity)) return false;
      return true;
    };

    // 1. Prioritize true adjacent tiles (radius 1)
    const r1Candidates: GridPos[] = [];
    for (const off of r1Offsets) {
      const tx = center.x + off.x;
      const ty = center.y + off.y;
      if (isCandidateOpen(tx, ty)) {
        r1Candidates.push({ x: tx, y: ty });
      }
    }

    if (r1Candidates.length > 0) {
      if (preferredNear) {
        r1Candidates.sort((a, b) => {
          const distA = Math.hypot(a.x - preferredNear.x, a.y - preferredNear.y);
          const distB = Math.hypot(b.x - preferredNear.x, b.y - preferredNear.y);
          return distA - distB;
        });
      }
      return r1Candidates[0];
    }

    // 2. Fallback: Radius 2 only if all 8 adjacent tiles are blocked/occupied
    const r2Offsets = [
      { x: 2, y: 0 }, { x: -2, y: 0 }, { x: 0, y: 2 }, { x: 0, y: -2 },
      { x: 2, y: 1 }, { x: 2, y: -1 }, { x: -2, y: 1 }, { x: -2, y: -1 },
      { x: 1, y: 2 }, { x: -1, y: 2 }, { x: 1, y: -2 }, { x: -1, y: -2 }
    ];
    const r2Candidates: GridPos[] = [];
    for (const off of r2Offsets) {
      const tx = center.x + off.x;
      const ty = center.y + off.y;
      if (isCandidateOpen(tx, ty)) {
        r2Candidates.push({ x: tx, y: ty });
      }
    }

    if (r2Candidates.length > 0) {
      if (preferredNear) {
        r2Candidates.sort((a, b) => {
          const distA = Math.hypot(a.x - preferredNear.x, a.y - preferredNear.y);
          const distB = Math.hypot(b.x - preferredNear.x, b.y - preferredNear.y);
          return distA - distB;
        });
      }
      return r2Candidates[0];
    }

    return center;
  }

  /**
   * Dedicated combat attack positioning: delegates to the unified authoritative
   * CombatSystem claim and positioning calculator to prevent duplicate logic or double-booking.
   */
  public findOpenAttackTileForMember(
    enemy: Enemy,
    member: Player,
    claimedKeys?: Set<string>
  ): GridPos | null {
    if (this.combatSystem) {
      return this.combatSystem.findOpenAttackTileForMember(enemy, member, claimedKeys);
    }
    return null;
  }

  public findNearestOpenTile(targetPos: GridPos, preferredNear?: GridPos, claimedTiles?: Set<string>, excludeEntity?: Entity): GridPos {
    // Check if ideal targetPos is completely open
    if (
      targetPos.x > 0 && targetPos.x < this.mapWidth - 1 &&
      targetPos.y > 0 && targetPos.y < this.mapHeight - 1 &&
      this.gridMatrix[targetPos.y]?.[targetPos.x] === 0
    ) {
      const key = `${targetPos.x},${targetPos.y}`;
      if (!claimedTiles?.has(key) && !this.isTileOccupied(targetPos.x, targetPos.y, excludeEntity) && !this.isTileClaimed(targetPos.x, targetPos.y, excludeEntity)) {
        return { x: targetPos.x, y: targetPos.y };
      }
    }

    // Concentric search around targetPos up to radius 3
    const candidates: GridPos[] = [];
    for (let r = 1; r <= 3; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const tx = targetPos.x + dx;
          const ty = targetPos.y + dy;
          if (
            tx > 0 && tx < this.mapWidth - 1 &&
            ty > 0 && ty < this.mapHeight - 1 &&
            this.gridMatrix[ty]?.[tx] === 0
          ) {
            const key = `${tx},${ty}`;
            if (!claimedTiles?.has(key) && !this.isTileOccupied(tx, ty, excludeEntity) && !this.isTileClaimed(tx, ty, excludeEntity)) {
              candidates.push({ x: tx, y: ty });
            }
          }
        }
      }
      if (candidates.length > 0) break;
    }

    if (candidates.length > 0) {
      const refPoint = preferredNear || targetPos;
      candidates.sort((a, b) => {
        const distA = Math.hypot(a.x - targetPos.x, a.y - targetPos.y) * 2 + Math.hypot(a.x - refPoint.x, a.y - refPoint.y);
        const distB = Math.hypot(b.x - targetPos.x, b.y - targetPos.y) * 2 + Math.hypot(b.x - refPoint.x, b.y - refPoint.y);
        return distA - distB;
      });
      return candidates[0];
    }

    return this.findOpenAdjacentTile(targetPos, preferredNear, claimedTiles, excludeEntity);
  }

  public findNearestOpenTileForPartyMove(
    targetPos: GridPos,
    preferredNear: GridPos,
    claimedTiles: Set<string>,
    companion: Entity
  ): GridPos {
    const isCandidateValid = (tx: number, ty: number): boolean => {
      if (tx <= 0 || tx >= this.mapWidth - 1 || ty <= 0 || ty >= this.mapHeight - 1) return false;
      if (this.gridMatrix[ty]?.[tx] !== 0) return false;
      if (claimedTiles.has(`${tx},${ty}`)) return false;
      if (this.enemies.some(e => e.state !== 'dead' && e.state !== 'downed' && e.gridPos.x === tx && e.gridPos.y === ty)) return false;
      if (this.party.some(m => m !== companion && (m.state === 'dead' || m.state === 'downed') && m.gridPos.x === tx && m.gridPos.y === ty)) return false;
      return true;
    };

    if (isCandidateValid(targetPos.x, targetPos.y)) {
      return targetPos;
    }

    const candidates: GridPos[] = [];
    for (let r = 1; r <= 3; r++) {
      for (let dx = -r; dx <= r; dx++) {
        for (let dy = -r; dy <= r; dy++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const tx = targetPos.x + dx;
          const ty = targetPos.y + dy;
          if (isCandidateValid(tx, ty)) {
            candidates.push({ x: tx, y: ty });
          }
        }
      }
      if (candidates.length > 0) break;
    }

    if (candidates.length > 0) {
      candidates.sort((a, b) => {
        const isSelfA = (a.x === companion.gridPos.x && a.y === companion.gridPos.y) ? 1000 : 0;
        const isSelfB = (b.x === companion.gridPos.x && b.y === companion.gridPos.y) ? 1000 : 0;
        const distA = Math.hypot(a.x - targetPos.x, a.y - targetPos.y) * 2 + Math.hypot(a.x - preferredNear.x, a.y - preferredNear.y) + isSelfA;
        const distB = Math.hypot(b.x - targetPos.x, b.y - targetPos.y) * 2 + Math.hypot(b.x - preferredNear.x, b.y - preferredNear.y) + isSelfB;
        return distA - distB;
      });
      return candidates[0];
    }

    return targetPos;
  }

  public spawnTestCompanion(startingKitId?: string, customName?: string): boolean {
    if (this.party.length >= 4) {
      this.hud.showToast('Party is full (maximum 4 members)', 'warn', 3000);
      return false;
    }
    const dataLoader = DataLoader.getInstance();
    const playerData = dataLoader.getPlayer();
    const classesData = dataLoader.getClassesData();
    const companionIndex = this.party.length;
    const companionId = `companion_${companionIndex}`;
    const recruitDef = dataLoader.getFourthMemberRecruitDef();
    const defaultName = companionIndex === 1 ? 'Valerie' : companionIndex === 2 ? 'Kaelen' : (recruitDef?.name || 'Barris');
    const companionName = GameState.validateCharacterName(customName || defaultName, defaultName);

    // Find adjacent walkable unoccupied tile near leader in 2x2 formation
    const offsets = [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 }
    ];
    let spawnTile: GridPos;
    const off = offsets[companionIndex] || { x: companionIndex % 2, y: Math.floor(companionIndex / 2) };
    const candidateX = this.player.gridPos.x + off.x;
    const candidateY = this.player.gridPos.y + off.y;
    if (this.gridMatrix[candidateY]?.[candidateX] === 0 && !this.isTileOccupied(candidateX, candidateY)) {
      spawnTile = { x: candidateX, y: candidateY };
    } else {
      spawnTile = this.findOpenAdjacentTile(this.player.gridPos);
    }
    const spawnX = spawnTile.x;
    const spawnY = spawnTile.y;

    let snap: CharacterSnapshot;
    if (companionIndex === 1) {
      const valerieProficiencies: Record<string, TrainableStat> = {
        daggers: { level: 10, currentExp: 0 },
        bows: { level: 15, currentExp: 0 },
        construction: { level: 0, currentExp: 0 },
        fist: { level: 0, currentExp: 0 }
      };
      const valerieAppearance = resolveAppearance(undefined, 'valerie');
      snap = {
        id: companionId,
        name: 'Valerie',
        avatarKey: 'companion-avatar',
        avatarTextureKey: 'companion-avatar',
        appearance: valerieAppearance,
        hp: 50,
        criticalHp: 25,
        energy: 100,
        equippedWeaponId: 'bows',
        offhandWeaponId: 'daggers',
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
    } else if (companionIndex === 3) {
      snap = GameState.getInstance().createFourthMemberRecruitSnapshot(recruitDef, companionName);
    } else {
      const kit = startingKitId || (companionIndex === 2 ? 'sword_and_shield' : 'mace');
      snap = GameState.getInstance().createBlankRecruitSnapshot(companionName, companionId, kit);
    }

    const companionProgression = new ProgressionSystem(classesData, companionName);
    this.bindProgressionEvents(companionProgression, companionName);
    const mainWeapon = dataLoader.getWeapon(snap.equippedWeaponId) || dataLoader.getWeapon('daggers')!;
    const companionRole = getAppearanceRoleForCharacterId(companionId);
    const resolvedCompanionAppearance = resolveAppearance(snap.appearance, companionRole);
    snap.appearance = resolvedCompanionAppearance;
    const companionTextureKey = TextureGenerator.ensureAppearanceTexture(this, resolvedCompanionAppearance, getFallbackAvatarKey(companionRole));
    snap.avatarTextureKey = companionTextureKey;
    const companion = new Player(
      this,
      spawnX,
      spawnY,
      playerData,
      mainWeapon,
      this.tileSize,
      companionTextureKey,
      companionProgression
    );
    companion.restoreFromSnapshot(snap, this.time.now);
    companion.id = companionId;
    companion.entityName = companionName;
    companionProgression.ownerName = companionName;
    this.party.push(companion);
    GameState.getInstance().addCompanionToParty(companion, this.time.now);
    this.combatSystem.party = this.party;
    this.tileClaimOverlay?.setParty(this.party);
    if (this.selectedMembers.size === this.party.length - 1) {
      this.selectedMembers.add(companion);
    }
    this.syncSelectionWithHud();
    this.hud.showToast(`👥 ${companionName} joined the party!`, 'success', 3000);
    console.log(`[MainScene] Spawned companion ${companionName} at (${spawnX}, ${spawnY}) with ${mainWeapon.name}`);
    return true;
  }

  public selectMember(member: Player, multiSelect: boolean = false): void {
    if (!this.party.includes(member)) return;

    if (!multiSelect) {
      this.selectedMembers.clear();
      this.selectedMembers.add(member);
    } else {
      if (this.selectedMembers.has(member)) {
        if (this.selectedMembers.size > 1) {
          this.selectedMembers.delete(member);
        }
      } else {
        this.selectedMembers.add(member);
      }
    }
    this.syncSelectionWithHud();
  }

  public selectMemberByIndex(index: number, multiSelect: boolean = false): void {
    const member = this.party[index];
    if (member) {
      this.selectMember(member, multiSelect);
    }
  }

  public selectAllMembers(): void {
    this.selectedMembers.clear();
    for (const m of this.party) {
      this.selectedMembers.add(m);
    }
    this.syncSelectionWithHud();
  }

  public getSelectedMembers(): Player[] {
    return this.party.filter(m => this.selectedMembers.has(m));
  }

  private syncSelectionWithHud(): void {
    const indices: number[] = [];
    for (let i = 0; i < this.party.length; i++) {
      if (this.selectedMembers.has(this.party[i])) {
        indices.push(i);
      }
    }
    this.hud?.setSelectedMemberIndices(indices);
  }

  private bindProgressionEvents(prog: ProgressionSystem, memberName?: string): void {
    const resolvedName = prog.ownerName || memberName || this.player?.entityName || 'Guild Hero';
    prog.ownerName = resolvedName;

    prog.onClassUnlocked((event) => {
      const name = prog.ownerName || event.memberName || memberName || 'Guild Hero';
      console.log(`%c[UNLOCK] ${name} unlocked ${event.classDef.name}!`, 'color: #f59e0b; font-weight: bold; font-size: 14px;');
      this.hud.showClassUnlockModal(event.classDef, name);
    });

    prog.onSkillDiscovered((event) => {
      const name = prog.ownerName || event.memberName || memberName || 'Guild Hero';
      GameState.getInstance().discoverProficiency(event.skillId);
      const skillDef = DataLoader.getInstance().getTrainableStatDef(event.skillId);
      if (skillDef) {
        console.log(`%c[DISCOVERY] ${name} discovered ${skillDef.name}!`, 'color: #34d399; font-weight: bold; font-size: 14px;');
        this.hud.showSkillDiscoveredModal(skillDef, name);
      }
    });
  }

  private interactEntrancePortal(): void {
    console.log('[MainScene] Interacted with Entrance Portal (One-Way)');
    this.hud.showToast('⚠️ The dungeon entrance portal is strictly one-way! Find a Teleporter Crystal or use an Escape Stone to return.', 'warn', 4500);
  }

  private triggerCrystalInteraction(): void {
    if (this.isTransitioning) return;

    for (const member of this.party) {
      member.clearTarget();
    }
    this.targetReticle.setVisible(false);

    const isAdjacent = (pos: GridPos, target: GridPos) =>
      Math.max(Math.abs(pos.x - target.x), Math.abs(pos.y - target.y)) <= 1 &&
      (pos.x !== target.x || pos.y !== target.y);

    const consciousMembers = this.party.filter(
      (m) => m.state !== 'downed' && m.state !== 'dead'
    );

    // If any conscious member is already adjacent to the crystal, open modal immediately
    if (consciousMembers.some((m) => isAdjacent(m.gridPos, this.crystalPos))) {
      this.openCrystalModal();
      return;
    }

    if (consciousMembers.length === 0) {
      console.warn('[MainScene] No conscious party members to interact with Teleporter Crystal.');
      return;
    }

    console.log('[MainScene] Conscious party members moving to Teleporter Crystal...');
    const claimed = new Set<string>();

    for (const member of consciousMembers) {
      const dest = this.findOpenAdjacentTile(this.crystalPos, member.gridPos, claimed, member);
      claimed.add(`${dest.x},${dest.y}`);
      member.claimedDestination = { ...dest };

      const unitObs = this.getPartyUnitObstacles(member);
      this.pathfinder.findPath(member.gridPos, dest, unitObs).then((path) => {
        if (path.length > 0) {
          member.followPath(path, () => {
            this.openCrystalModal();
          });
        } else {
          if (isAdjacent(member.gridPos, this.crystalPos)) {
            this.openCrystalModal();
          } else {
            member.claimedDestination = null;
          }
        }
      });
    }
  }

  public onAreaBossDefeated(bossId: string): void {
    if (!bossId) return;
    this.bossesDefeatedThisRun.add(bossId);
    console.log(`[MainScene] 🏆 Area boss ${bossId} defeated this run! Gate is now unlocked.`);
  }

  public isAreaGateLockedForFloor(floorNumber: number): { isLocked: boolean; bossName: string; bossId: string } | null {
    const gateBosses: Record<number, { bossId: string; bossName: string }> = {
      5: { bossId: 'bone_warden', bossName: 'Bone Warden' },
      10: { bossId: 'abyssal_colossus', bossName: 'Abyssal Colossus' },
      15: { bossId: 'magma_tyrant', bossName: 'Magma Tyrant' },
      20: { bossId: 'glacial_sovereign', bossName: 'Glacial Sovereign' }
    };

    const gate = gateBosses[floorNumber];
    if (!gate) return null;

    const gameState = GameState.getInstance();
    const isEverDefeated = gameState.isAreaBossDefeated(gate.bossId);
    const isDefeatedThisRun = this.bossesDefeatedThisRun.has(gate.bossId);

    const isLocked = !isEverDefeated && !isDefeatedThisRun;
    return {
      isLocked,
      bossName: gate.bossName,
      bossId: gate.bossId
    };
  }

  public openCrystalModal(): void {
    if (this.isTransitioning) return;
    if (this.hud?.isTeleporterCrystalModalOpen()) return;
    const currentFloor = GameState.getInstance().getDungeonFloorCount();
    const currentRegion = DataLoader.getInstance().getRegionForFloor(currentFloor);
    const nextRegion = DataLoader.getInstance().getRegionForFloor(currentFloor + 1);

    const gateLock = this.isAreaGateLockedForFloor(currentFloor) ?? undefined;

    this.hud.showTeleporterCrystalModal(
      currentFloor,
      () => this.executeContinueDescent(),
      () => this.executeTransitionToOutpost(),
      currentRegion.name,
      nextRegion.name !== currentRegion.name ? nextRegion.name : undefined,
      gateLock
    );
  }

  /**
   * Emergency Leader Swap Exception:
   * Reassign party leadership to another living party member mid-dungeon specifically when
   * the current Leader is Downed. In any other situation, swaps remain Outpost-only.
   * Restructures party array so the newly promoted leader is moved to index 0.
   */
  public changePartyLeader(newLeaderIdx: number): boolean {
    if (this.isTransitioning) return false;
    if (newLeaderIdx <= 0 || newLeaderIdx >= this.party.length) return false;

    const currentLeader = this.player;
    const isCurrentLeaderDowned = currentLeader && (currentLeader.state === 'downed' || currentLeader.state === 'dead');
    if (!isCurrentLeaderDowned) {
      this.hud?.showToast('⚠️ Leadership can only be changed at the Outpost unless the current Leader is downed!', 'warn', 3000);
      return false;
    }

    const newLeader = this.party[newLeaderIdx];
    if (!newLeader || newLeader.state === 'downed' || newLeader.state === 'dead') {
      this.hud?.showToast('⚠️ Cannot designate a downed party member as Leader!', 'warn', 3000);
      return false;
    }

    const prevLeader = this.party[0];
    console.log(`[MainScene] Emergency leadership reassignment from ${prevLeader.entityName} to ${newLeader.entityName}`);

    // Reorder party array: move newLeader to index 0
    this.party.splice(newLeaderIdx, 1);
    this.party.unshift(newLeader);

    // Update progression system reference to the new active leader
    this.progressionSystem = this.player.progression;

    // Persist new party order to GameState immediately
    GameState.getInstance().savePartySnapshot(this.party, this.time.now);
    GameState.getInstance().saveSnapshot(this.player, this.progressionSystem, this.time.now);
    GameState.getInstance().saveToDisk();

    // Re-anchor camera follow to the new leader
    if (this.isCameraLocked) {
      this.cameras.main.startFollow(this.player, true, 0.1, 0.1);
    }

    // Refresh HUD selection and view
    this.hud?.setSelectedMemberIndices(this.party.map((_, i) => i));
    this.hud?.update(this.player, this.progressionSystem, this.time.now, this.party);
    this.hud?.renderPartyOverviewModal(true);

    this.hud?.showToast(`👑 ${newLeader.entityName} is now the Party Leader!`, 'success', 3500);
    return true;
  }

  public executeContinueDescent(): void {
    if (this.isTransitioning) return;

    const currentFloor = GameState.getInstance().getDungeonFloorCount();
    const gateLock = this.isAreaGateLockedForFloor(currentFloor);
    if (gateLock?.isLocked) {
      this.hud?.showToast(`The way down is sealed. Defeat the ${gateLock.bossName} to break the seal.`, 'warn', 4000);
      console.warn(`[MainScene] 🔒 Descent blocked: Floor ${currentFloor} requires defeating ${gateLock.bossName}.`);
      return;
    }

    this.isTransitioning = true;
    EventLog.getInstance().add('floor', `Continuing descent from floor ${currentFloor}`, { currentFloor });

    console.log('[MainScene] Continuing descent deeper into dungeon...');
    // Save live party snapshot and player snapshot
    GameState.getInstance().savePartySnapshot(this.party, this.time.now);
    GameState.getInstance().saveSnapshot(this.player, this.progressionSystem, this.time.now);

    // Save live beast companion states before scene restart
    for (const beast of this.beastCompanions) {
      GameState.getInstance().setBeastHpState(beast.tamedAnimal.uid, {
        currentHp: beast.hp,
        isDowned: beast.isDowned || beast.hp <= 0
      });
    }

    // Restart MainScene to generate the next floor
    this.dungeon = null as any;
    this.assignedSeed = null;
    this.scene.restart();
  }

  public executeTransitionToOutpost(): void {
    if (this.isTransitioning) return;
    this.isTransitioning = true;
    EventLog.getInstance().add('floor', `Exited dungeon floor ${GameState.getInstance().getDungeonFloorCount()} -> Returning to Outpost`);

    console.log('[MainScene] Returning from Dungeon -> Transitioning to OutpostScene');
    GameState.getInstance().savePartySnapshot(this.party, this.time.now);
    GameState.getInstance().saveSnapshot(this.player, this.progressionSystem, this.time.now);
    GameState.getInstance().resetDungeonFloorCount();
    GameState.getInstance().saveToDisk();
    TutorialSystem.getInstance().completeStepId('return_outpost');

    this.dungeon = null as any;
    this.assignedSeed = null;
    this.isWiping = false;

    // Switch active scene to OutpostScene
    this.scene.start('OutpostScene', { fromDungeon: true });
  }

  public handlePartyWipe(): void {
    if (this.currentCamp) {
      this.respawnAtCamp();
      return;
    }
    if (this.isWiping || this.isTransitioning) return;
    this.isWiping = true;
    this.isTransitioning = true;
    EventLog.getInstance().add('party', 'Full party wiped in dungeon! Teleporting back to Guild Outpost');

    console.log('%c[Party Wipe] ☠️ FULL PARTY WIPED! Teleporting back to Guild Outpost...', 'color: #ef4444; font-weight: bold; font-size: 14px;');
    if (this.hud) {
      this.hud.showToast('☠️ Party wiped! Returning to Outpost...', 'error', 3500);
    }

    // Disengage enemies and clear highlights
    if (this.enemies) {
      for (const enemy of this.enemies) {
        enemy.targetEntity = null;
        enemy.isAggroed = false;
      }
    }
    this.clearMoveDestinationHighlights();

    const finishWipe = () => {
      // Clean, no-punishment recovery: restore all party members to conscious, working state
      for (const member of this.party) {
        if (member.state === 'downed') {
          member.hp = Math.max(1, Math.floor(member.maxHp * 0.5));
          member.criticalHp = member.maxCriticalHp;
          member.clearDownedState();
        }
      }

      const sceneTime = this.time ? this.time.now : 0;
      // Checkpoint and save state to disk
      GameState.getInstance().savePartySnapshot(this.party, sceneTime);
      GameState.getInstance().saveSnapshot(this.player, this.progressionSystem, sceneTime);
      GameState.getInstance().resetDungeonFloorCount();
      GameState.getInstance().saveToDisk();
      TutorialSystem.getInstance().completeStepId('return_outpost');

      this.dungeon = null as any;
      this.assignedSeed = null;
      this.isWiping = false;

      // Transition back to Guild Outpost safe zone
      if (this.scene && typeof this.scene.start === 'function') {
        this.scene.start('OutpostScene', { fromDungeon: true });
      }
    };

    if (this.time && typeof this.time.delayedCall === 'function') {
      this.time.delayedCall(1200, finishWipe);
    } else {
      finishWipe();
    }
  }


  public isCampExcludedRoom(room: DungeonRoom): boolean {
    const config = DataLoader.getInstance().getCampConfig();
    const excluded = config.excludedRooms ?? ['boss', 'entrance', 'crystal'];
    if (excluded.includes('boss') && room.type === 'boss') return true;
    if (excluded.includes('entrance') && room.id === 0) return true;
    if (excluded.includes('crystal') && this.dungeon && room.id === this.dungeon.crystalRoomIdx) return true;
    return false;
  }

  public getTrailblazerSenseBonusForMember(member: Player): number {
        const perks = CraftingSystem.getSurvivalistPerks(this.party);
    if (perks.trailblazerSenseDetectionPp <= 0) return 0;

    let inRoomWithCamp = false;
    if (this.currentCamp && this.dungeon) {
      const campRoom = this.dungeon.rooms.find(r => this.currentCamp!.x >= r.x && this.currentCamp!.x < r.x + r.width && this.currentCamp!.y >= r.y && this.currentCamp!.y < r.y + r.height);
      if (campRoom) {
        inRoomWithCamp = member.gridPos.x >= campRoom.x && member.gridPos.x < campRoom.x + campRoom.width && member.gridPos.y >= campRoom.y && member.gridPos.y < campRoom.y + campRoom.height;
      }
    }

    const hasLingeringSense = this.trailblazerSenseRemainingMs > 0;
    if (inRoomWithCamp || hasLingeringSense) {
      return perks.trailblazerSenseDetectionPp / 100;
    }
    return 0;
  }

  public isInCampRadius(xOrEntity: number | { gridPos?: { x: number; y: number }; x: number; y: number }, y?: number): boolean {
    if (!this.currentCamp) return false;
    if (typeof xOrEntity === 'number') {
      return this.currentCamp.isInRadius(xOrEntity, y ?? 0);
    }
    if (xOrEntity && xOrEntity.gridPos) {
      return this.currentCamp.isInRadius(xOrEntity.gridPos.x, xOrEntity.gridPos.y);
    }
    if (xOrEntity && typeof xOrEntity.x === 'number') {
      const gx = xOrEntity.x > 50 ? Math.floor(xOrEntity.x / 32) : xOrEntity.x;
      const gy = xOrEntity.y > 50 ? Math.floor(xOrEntity.y / 32) : xOrEntity.y;
      return this.currentCamp.isInRadius(gx, gy);
    }
    return false;
  }

  public canMakeCamp(): { allowed: boolean; reason?: string; cost: { wood: number; wild_herbs: number }; channelMs: number; inCombatSetup: boolean } {
    const campConfig = DataLoader.getInstance().getCampConfig();
    const defaultCost = { wood: 5, wild_herbs: 2 };
    const defaultChannelMs = 5000;

    if (!this.dungeon) {
      return { allowed: false, reason: 'Camp can only be made in the dungeon', cost: defaultCost, channelMs: defaultChannelMs, inCombatSetup: false };
    }

    if (!TutorialSystem.getInstance().getIsCompleted()) {
      return { allowed: false, reason: 'Complete the tutorial before making camp', cost: defaultCost, channelMs: defaultChannelMs, inCombatSetup: false };
    }

    if (this.floorCampCreatedCount > 0 || this.currentCamp) {
      return { allowed: false, reason: 'Only one camp per floor allowed', cost: defaultCost, channelMs: defaultChannelMs, inCombatSetup: false };
    }

    const leader = this.player;
    const leaderRoom = this.dungeon.rooms.find(r => leader.gridPos.x >= r.x && leader.gridPos.x < r.x + r.width && leader.gridPos.y >= r.y && leader.gridPos.y < r.y + r.height);
    if (leaderRoom && this.isCampExcludedRoom(leaderRoom)) {
      return { allowed: false, reason: 'Cannot make camp in boss, entrance, or crystal rooms', cost: defaultCost, channelMs: defaultChannelMs, inCombatSetup: false };
    }

    const inCombat = this.combatSystem ? this.combatSystem.isInCombat() : false;
    const perks = CraftingSystem.getSurvivalistPerks(this.party);
    if (inCombat && !perks.emergencyShelterUnlocked) {
      return { allowed: false, reason: 'Cannot make camp during combat', cost: defaultCost, channelMs: defaultChannelMs, inCombatSetup: false };
    }

    if (!inCombat && leaderRoom && this.enemies) {
      const hasAggroed = this.enemies.some(e =>
        e.state !== 'dead' && e.state !== 'downed' && e.isAggroed &&
        (e.roomIndex === leaderRoom.id || (e.gridPos.x >= leaderRoom.x && e.gridPos.x < leaderRoom.x + leaderRoom.width && e.gridPos.y >= leaderRoom.y && e.gridPos.y < leaderRoom.y + leaderRoom.height))
      );
      if (hasAggroed) {
        return { allowed: false, reason: 'Enemies nearby', cost: defaultCost, channelMs: defaultChannelMs, inCombatSetup: false };
      }
    }

    const baseWood = campConfig.setupCost?.wood ?? 5;
    const baseHerbs = campConfig.setupCost?.wild_herbs ?? 2;
    const discount = perks.quickCampDiscountPercent;
    const costMult = inCombat ? (campConfig.perks?.grandSurvivalistCostMultiplier ?? 2.0) : 1.0;
    const reqWood = Math.max(1, Math.floor(baseWood * (1 - discount) * costMult));
    const reqHerbs = Math.max(1, Math.floor(baseHerbs * (1 - discount) * costMult));
    const cost = { wood: reqWood, wild_herbs: reqHerbs };

    const channelMs = inCombat ? (campConfig.perks?.grandSurvivalistChannelMs ?? 3000) : Math.round(campConfig.setupChannelMs * (1 - discount));

    const carriedWood = this.party.reduce((sum, m) => sum + m.getItemCount('wood'), 0);
    const carriedHerbs = this.party.reduce((sum, m) => sum + m.getItemCount('wild_herbs'), 0);

    if (carriedWood < reqWood && carriedHerbs < reqHerbs) {
      return { allowed: false, reason: `Need ${reqWood} Wood, ${reqHerbs} Wild Herbs`, cost, channelMs, inCombatSetup: inCombat };
    }
    if (carriedWood < reqWood) {
      return { allowed: false, reason: `Need ${reqWood} Wood`, cost, channelMs, inCombatSetup: inCombat };
    }
    if (carriedHerbs < reqHerbs) {
      return { allowed: false, reason: `Need ${reqHerbs} Wild Herbs`, cost, channelMs, inCombatSetup: inCombat };
    }

    return { allowed: true, cost, channelMs, inCombatSetup: inCombat };
  }

  public startMakeCamp(): boolean {
    const check = this.canMakeCamp();
    if (!check.allowed) {
      this.hud?.showToast(`⚠️ ${check.reason || 'Cannot make camp'}`, 'warn', 2500);
      return false;
    }

    const leader = this.player;
    if (this.activeGatherChannels.has(leader)) {
      this.cancelGatherChannel(leader);
    }
    if (this.activeCampChannel) {
      this.cancelCampChannel();
    }

    leader.state = 'channeling';
    leader.claimedDestination = null;
    leader.clearTarget();

    const durationMs = check.channelMs;
    const posX = leader.x;
    const posY = leader.y - 28;

    let barContainer: Phaser.GameObjects.Container;
    let barBg: Phaser.GameObjects.Graphics;
    let barFill: Phaser.GameObjects.Graphics;
    let labelText: Phaser.GameObjects.Text;

    if (this.add) {
      barContainer = this.add.container(posX, posY).setDepth(10001);
      barBg = this.add.graphics();
      barBg.fillStyle(0x111827, 0.85);
      barBg.fillRect(-18, -3, 36, 6);
      barBg.lineStyle(1, 0x374151, 1);
      barBg.strokeRect(-18, -3, 36, 6);

      barFill = this.add.graphics();
      labelText = this.add.text(0, -12, 'Making Camp... 0%', {
        fontSize: '9px',
        fontStyle: 'bold',
        color: '#f97316',
        backgroundColor: 'rgba(0,0,0,0.7)',
        padding: { x: 3, y: 1 }
      }).setOrigin(0.5);

      barContainer.add([barBg, barFill, labelText]);
    } else {
      barContainer = { setPosition: () => {}, destroy: () => {} } as any;
      barBg = { destroy: () => {} } as any;
      barFill = { clear: () => {}, fillStyle: () => {}, fillRect: () => {}, destroy: () => {} } as any;
      labelText = { setText: () => {}, destroy: () => {} } as any;
    }

    this.activeCampChannel = {
      character: leader,
      durationMs,
      elapsedMs: 0,
      barContainer,
      barBg,
      barFill,
      labelText,
      cost: check.cost,
      inCombatSetup: check.inCombatSetup
    };

    console.log(`[Camp] 🏕️ ${leader.entityName} started pitching camp (${durationMs}ms)...`);
    return true;
  }

  public completeMakeCamp(): void {
    if (!this.activeCampChannel) return;
    const { character, cost } = this.activeCampChannel;
    this.activeCampChannel.barContainer.destroy();
    this.activeCampChannel = null;

    if (character.state === 'channeling') {
      character.state = 'idle';
    }

    // Deduct cost from party bags only (leader bag first)
    const members = [character, ...this.party.filter(m => m !== character)];
    let woodNeeded = cost.wood;
    for (const m of members) {
      const have = m.getItemCount('wood');
      const take = Math.min(have, woodNeeded);
      if (take > 0) {
        m.removeItem('wood', take);
        woodNeeded -= take;
      }
      if (woodNeeded <= 0) break;
    }

    let herbsNeeded = cost.wild_herbs;
    for (const m of members) {
      const have = m.getItemCount('wild_herbs');
      const take = Math.min(have, herbsNeeded);
      if (take > 0) {
        m.removeItem('wild_herbs', take);
        herbsNeeded -= take;
      }
      if (herbsNeeded <= 0) break;
    }

    const campConfig = DataLoader.getInstance().getCampConfig();
    const perks = CraftingSystem.getSurvivalistPerks(this.party);
    const radius = (campConfig.campRadiusTiles ?? 3) + perks.trailblazerSenseRadiusBonus;
    const leaderRoom = this.dungeon ? this.dungeon.rooms.find(r => character.gridPos.x >= r.x && character.gridPos.x < r.x + r.width && character.gridPos.y >= r.y && character.gridPos.y < r.y + r.height) : undefined;
    const roomIndex = leaderRoom ? leaderRoom.id : -1;

    const campX = character.gridPos.x;
    const campY = character.gridPos.y;
    const nowTime = this.time ? this.time.now : Date.now();
    this.currentCamp = new DungeonCamp(this, campX, campY, roomIndex, radius, nowTime);
    this.floorCampCreatedCount++;

    // Mark 1x1 tile obstacle
    if (this.gridMatrix && this.gridMatrix[campY]) {
      this.gridMatrix[campY][campX] = 1;
      if (this.pathfinder) {
        this.pathfinder.updateGrid(this.gridMatrix);
      }
    }
    this.hud?.updateCampButtons?.(this);

    // Nudge leader to an adjacent walkable tile if available
    const adjWalkable = [
      { x: campX, y: campY + 1 },
      { x: campX, y: campY - 1 },
      { x: campX + 1, y: campY },
      { x: campX - 1, y: campY }
    ].find(t => t.x > 0 && t.x < this.mapWidth - 1 && t.y > 0 && t.y < this.mapHeight - 1 && this.gridMatrix[t.y]?.[t.x] === 0);

    if (adjWalkable) {
      character.setPosition(adjWalkable.x * this.tileSize + this.tileSize / 2, adjWalkable.y * this.tileSize + this.tileSize / 2);
      character.gridPos = { x: adjWalkable.x, y: adjWalkable.y };
    }

    // Activity: every conscious party member in camp radius records "Dungeon Camp Setup" +1
    for (const member of this.party) {
      if (member.state !== 'downed' && member.state !== 'dead') {
        if (this.currentCamp.isInRadius(member.gridPos.x, member.gridPos.y)) {
          member.progression.recordActivity('Dungeon Camp Setup', 1);
          for (const clsId of ['survivalist', 'trailblazer', 'wilderness_warden', 'grand_survivalist']) {
            if (member.progression.isClassUnlocked(clsId)) {
              member.progression.addClassExp(clsId, campConfig.classExp.onSetup);
            }
          }
        }
      }
    }

    GameState.getInstance().discoverGatheringNode('campfire');
    this.hud?.showToast('🏕️ Camp pitched! Rest and recover.', 'success', 3000);
    this.hud?.updateCampButtons?.(this);
  }

  public cancelCampChannel(): void {
    if (this.activeCampChannel) {
      this.activeCampChannel.barContainer.destroy();
      if (this.activeCampChannel.character.state === 'channeling') {
        this.activeCampChannel.character.state = 'idle';
      }
      this.activeCampChannel = null;
    }
  }

  public breakCamp(): void {
    if (!this.currentCamp) return;
    if (this.combatSystem && this.combatSystem.isInCombat()) {
      this.hud?.showToast('⚠️ Cannot break camp during combat!', 'warn', 2500);
      return;
    }

    const campConfig = DataLoader.getInstance().getCampConfig();
    const nowMs = this.time ? this.time.now : Date.now();
    const stoodSec = this.currentCamp.getStandingDurationSeconds(nowMs);

    if (stoodSec >= (campConfig.minRestSecondsForBuff ?? 20)) {
      const perks = CraftingSystem.getSurvivalistPerks(this.party, (m) => this.currentCamp!.isInRadius(m.gridPos.x, m.gridPos.y));
      const durBonus = perks.wellRestedDurationBonusPercent;
      const statusDef = DataLoader.getInstance().getStatusEffect(campConfig.campRestedStatusId);
      const baseDurationMs = statusDef?.durationMs ?? 60000;
      const finalDurationMs = Math.round(baseDurationMs * (1 + durBonus));

      const campRestedDef: any = {
        id: campConfig.campRestedStatusId,
        name: statusDef?.name || 'Camp Rested',
        durationMs: finalDurationMs,
        tickIntervalMs: statusDef?.tickIntervalMs || 1000,
        damagePerTick: 0,
        bonusDamagePercent: statusDef?.bonusDamagePercent ?? 0.05,
        energyRegenPerSecond: statusDef?.energyRegenPerSecond ?? 0.25,
        color: statusDef?.color || '#38bdf8',
        isHarmful: false
      };

      for (const member of this.party) {
        if (member.state !== 'downed' && member.state !== 'dead') {
          if (this.currentCamp.isInRadius(member.gridPos.x, member.gridPos.y)) {
            member.applyStatusEffect({ ...campRestedDef });
            for (const clsId of ['survivalist', 'trailblazer', 'wilderness_warden', 'grand_survivalist']) {
              if (member.progression.isClassUnlocked(clsId)) {
                member.progression.addClassExp(clsId, campConfig.classExp.onBreakBuff);
              }
            }
          }
        }
      }

      this.trailblazerSenseRemainingMs = campConfig.perks?.wildernessWardenSenseDurationMs ?? 60000;
      this.hud?.showToast('⛺ Camp broken. The party feels rested and alert!', 'success', 3000);
    } else {
      this.hud?.showToast('⛺ Camp broken.', 'info', 2000);
    }

    this.destroyCamp(false);
  }

  public destroyCamp(_isConsumedByRespawn: boolean = false): void {
    if (!this.currentCamp) return;
    const cx = this.currentCamp.x;
    const cy = this.currentCamp.y;
    this.currentCamp.destroy();
    this.currentCamp = null;

    if (this.gridMatrix && this.gridMatrix[cy]?.[cx] === 1) {
      this.gridMatrix[cy][cx] = 0;
      if (this.pathfinder) {
        this.pathfinder.updateGrid(this.gridMatrix);
      }
    }
    this.hud?.updateCampButtons?.(this);
  }

  public respawnAtCamp(): void {
    if (!this.currentCamp) return;

    console.log('%c[Camp Respawn] 🏕️ Party wiped with camp standing! Respawning at campfire...', 'color: #f59e0b; font-weight: bold;');
    if (this.hud) {
      this.hud.showToast("The campfire's embers pull you back… (camp consumed)", 'info', 3500);
    }

    // Disengage enemies, clear targets, reset isAggroed (exactly as wipe does)
    if (this.enemies) {
      for (const enemy of this.enemies) {
        enemy.targetEntity = null;
        enemy.isAggroed = false;
        if ((enemy.state as any) === 'combat') {
          enemy.state = 'idle';
        }
      }
    }
    this.clearMoveDestinationHighlights();

    const campX = this.currentCamp.x;
    const campY = this.currentCamp.y;
    const campConfig = DataLoader.getInstance().getCampConfig();

    // Distinct walkable tiles adjacent to the campfire (ring search 1-2 tiles, never the campfire tile itself)
    const candidateTiles: { x: number; y: number }[] = [];
    for (let r = 1; r <= 3; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const tx = campX + dx;
          const ty = campY + dy;
          if (tx > 0 && tx < this.mapWidth - 1 && ty > 0 && ty < this.mapHeight - 1 && this.gridMatrix[ty]?.[tx] === 0) {
            candidateTiles.push({ x: tx, y: ty });
          }
        }
      }
    }

    const placedTiles = new Set<string>();
    placedTiles.add(`${campX},${campY}`);

    for (const member of this.party) {
      const tile = candidateTiles.find(t => !placedTiles.has(`${t.x},${t.y}`)) || candidateTiles[0] || { x: campX + 1, y: campY };
      placedTiles.add(`${tile.x},${tile.y}`);

      member.hp = Math.max(1, Math.floor(member.maxHp * (campConfig.respawnHpPercent ?? 0.5)));
      member.criticalHp = member.maxCriticalHp;
      member.clearDownedState();
      member.setPosition(tile.x * this.tileSize + this.tileSize / 2, tile.y * this.tileSize + this.tileSize / 2);
      member.gridPos = { x: tile.x, y: tile.y };
      member.claimedDestination = null;
      member.clearTarget();
      member.state = 'idle';
    }

    this.destroyCamp(true);
  }

  public debugInstantReviveParty(): boolean {
    let anyRevived = false;
    for (const member of this.party) {
      if (member.state === 'downed') {
        member.revive(this.player);
        anyRevived = true;
      }
    }
    return anyRevived;
  }

  public useEscapeStone(): boolean {
    if (this.isTransitioning) return false;
    const hasCarriedStone = this.party.some((m) => m.getItemCount('escape_stone') > 0);
    if (!hasCarriedStone) {
      this.hud.showToast('No Escape Stone carried by party! Craft one at the Alchemy Station.', 'warn', 3000);
      return false;
    }

    // Strict in-combat and lingering combat tail check (Milestone 40)
    const partyInCombat = this.party.some((m) => m.inCombat);
    const combatActive = partyInCombat || (this.combatSystem ? this.combatSystem.isInCombat(this.time.now) : false);
    if (combatActive) {
      this.hud.showToast('⚠️ Cannot use Escape Stone while any party member is in combat!', 'warn', 3500);
      return false;
    }

    const consumed = this.player.consumeCarriedConsumable('escape_stone', 1);
    if (!consumed) {
      this.hud.showToast('No Escape Stone carried by party! Craft one at the Alchemy Station.', 'warn', 3000);
      return false;
    }
    this.hud.showToast('🌀 Using Escape Stone! Teleporting party to Outpost...', 'success', 3000);
    this.executeTransitionToOutpost();
    return true;
  }

  public engageEnemy(enemy: Enemy, membersToEngage?: Player[]): void {
    if (enemy.state === 'dead' || enemy.state === 'downed') return;

    // Critter Selection vs Attack (Milestone 8 Part A rule):
    // First click on a critter selects it: it gets the reticle and becomes the tame target; nobody attacks.
    // Second click on the same critter commands the party to attack it (without starting combat or aggroing it).
    if (enemy.enemyData?.tier === 'critter') {
      const allLivingMembers = this.party.filter(m => m.state !== 'downed' && m.state !== 'dead');
      const selectedLiving = this.getSelectedMembers ? this.getSelectedMembers().filter(m => m.state !== 'downed' && m.state !== 'dead') : [];
      const livingMembers = membersToEngage
        ? membersToEngage.filter(m => m.state !== 'downed' && m.state !== 'dead')
        : (selectedLiving.length > 0 ? selectedLiving : allLivingMembers);
      const primaryMember = livingMembers[0] || this.player;

      if (this.selectedTameTarget !== enemy) {
        this.selectedTameTarget = enemy;
        if (primaryMember) {
          (primaryMember as any).tameTarget = enemy;
        }
        if (this.targetReticle) {
          this.targetReticle.setPosition(
            enemy.gridPos.x * this.tileSize + this.tileSize / 2,
            enemy.gridPos.y * this.tileSize + this.tileSize / 2
          );
          this.targetReticle.setVisible(true);
        }
        if (this.hud) {
          this.hud.updateTameButton(this);
        }
        return; // First click selects critter: nobody attacks, no combat started
      }
    } else {
      this.selectedTameTarget = null;
    }

    console.log(`[Input] Engaged Enemy: ${enemy.entityName} at (${enemy.gridPos.x}, ${enemy.gridPos.y})`);

    const allLivingMembers = this.party.filter(m => m.state !== 'downed' && m.state !== 'dead');
    const selectedLiving = this.getSelectedMembers ? this.getSelectedMembers().filter(m => m.state !== 'downed' && m.state !== 'dead') : [];
    const livingMembers = membersToEngage
      ? membersToEngage.filter(m => m.state !== 'downed' && m.state !== 'dead')
      : (selectedLiving.length > 0 ? selectedLiving : allLivingMembers);

    if (livingMembers.length === 0) return;

    this.combatSystem.engageMembers(enemy, livingMembers);

    if (!membersToEngage || livingMembers.includes(this.player)) {
      this.targetReticle.setPosition(
        enemy.gridPos.x * this.tileSize + this.tileSize / 2,
        enemy.gridPos.y * this.tileSize + this.tileSize / 2
      );
      this.targetReticle.setVisible(true);
    }
  }

  public update(time: number, delta: number): void {
    // Party Wipe Check: Full party downed -> teleport back to Outpost with no punishment
    if (!this.isWiping && !this.isTransitioning && this.party.length > 0) {
      const isPartyWiped = this.party.every((m) => m.state === 'downed');
      if (isPartyWiped) {
        this.handlePartyWipe();
        return;
      }
    }

    // Milestone 34: Boss Encounter Room Trigger
    if (!this.bossEncounterAnnounced && this.dungeon && this.dungeon.rooms) {
      const bossRoom = this.dungeon.rooms.find((r) => r.type === 'boss');
      if (bossRoom) {
        const inBossRoom = this.party.some((m) => {
          return m.gridPos.x >= bossRoom.x &&
                 m.gridPos.x < bossRoom.x + bossRoom.width &&
                 m.gridPos.y >= bossRoom.y &&
                 m.gridPos.y < bossRoom.y + bossRoom.height;
        });
        if (inBossRoom) {
          this.bossEncounterAnnounced = true;
          const boss = this.enemies.find((e) => e.enemyData?.tier === 'boss');
          const bossName = boss ? boss.entityName : 'Abyssal Colossus';
          console.log(`%c[Boss Encounter] ☠️ ENTERED BOSS CHAMBER! ${bossName} has awakened!`, 'color: #ef4444; font-size: 14px; font-weight: bold;');
          if (this.hud) {
            this.hud.showToast(`☠️ BOSS ENCOUNTER: ${bossName} has awakened!`, 'warn', 5000);
          }
        }
      }
    }

    // Room exploration check (first entry per room per floor awards +2 Perception EXP to living members inside)
    this.checkRoomExploration();

    // Stepping on hidden cache/feature check (immediate reveal on step)
    this.checkCacheStepping();
    this.checkRevealedChestTrapPerception();
    this.updatePartBPuzzles(delta);

    // Periodic 1000ms hidden cache detection loop (Chebyshev radius 3-4 tiles)
    this.cacheDetectionAccumulatorMs += delta;
    if (this.cacheDetectionAccumulatorMs >= 1000) {
      this.cacheDetectionAccumulatorMs = 0;
      this.checkCacheDetection();
    }

    // Milestone 25: Render in-world selection circles under selected party members
    if (this.selectionReticleGraphics) {
      this.selectionReticleGraphics.clear();
      for (const member of this.party) {
        if (this.selectedMembers.has(member) && member.state !== 'dead') {
          this.selectionReticleGraphics.lineStyle(2, 0x38bdf8, 0.85);
          this.selectionReticleGraphics.strokeCircle(member.x, member.y + 10, 14);
          this.selectionReticleGraphics.lineStyle(1, 0x60a5fa, 0.4);
          this.selectionReticleGraphics.strokeCircle(member.x, member.y + 10, 17);
        }
      }
    }

    if (!isTypingInTextField()) {
      // Milestone 25: Reselect All Party Members [G]
      if (this.gKey && Phaser.Input.Keyboard.JustDown(this.gKey)) {
        this.selectAllMembers();
      }

      // Milestone: Party Selection Keys [F1]..[F4]
      for (let i = 0; i < this.fKeys.length; i++) {
        const key = this.fKeys[i];
        if (key && Phaser.Input.Keyboard.JustDown(key)) {
          const isShift = this.input.keyboard?.checkDown(this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT), 0) ?? false;
          this.selectMemberByIndex(i, isShift);
        }
      }

      // Milestone: Consumable Quick Bar Keys [1]..[4]
      for (let i = 0; i < this.quickSlotKeys.length; i++) {
        const key = this.quickSlotKeys[i];
        if (key && Phaser.Input.Keyboard.JustDown(key)) {
          this.hud?.triggerQuickSlot(i);
        }
      }

      // Debug Grant +25 Weapon EXP [X]
      if (this.xKey && Phaser.Input.Keyboard.JustDown(this.xKey)) {
        this.progressionSystem.addProficiencyExp(this.player.equippedWeapon.id, 25);
      }

      // Debug Grant +100 Weapon EXP [Z]
      if (this.zKey && Phaser.Input.Keyboard.JustDown(this.zKey)) {
        this.progressionSystem.addProficiencyExp(this.player.equippedWeapon.id, 100);
      }

      // Make Camp [C]
      if (this.cKey && Phaser.Input.Keyboard.JustDown(this.cKey)) {
        this.startMakeCamp();
      }

      // WASD Camera Panning
      const panSpeed = 8;
      let panned = false;

      if (this.wasdKeys) {
        if (this.wasdKeys.W.isDown) {
          this.cameras.main.scrollY -= panSpeed;
          panned = true;
        }
        if (this.wasdKeys.S.isDown) {
          this.cameras.main.scrollY += panSpeed;
          panned = true;
        }
        if (this.wasdKeys.A.isDown) {
          this.cameras.main.scrollX -= panSpeed;
          panned = true;
        }
        if (this.wasdKeys.D.isDown) {
          this.cameras.main.scrollX += panSpeed;
          panned = true;
        }

        // Note: Reaching into Phaser's private `_follow` property via (this.cameras.main as any)._follow
        // is an unstable internal API fallback. It is kept as a defensive belt-and-suspenders guard in case
        // isCameraLocked ever gets desynchronized, but may need maintenance if Phaser changes internal follow properties.
        const hasFollowTarget = !!(this.cameras.main as any)._follow;
        if (panned && (this.isCameraLocked || hasFollowTarget)) {
          this.isCameraLocked = false;
          this.cameras.main.stopFollow();
        }

        // Space key re-locks camera onto player
        if (Phaser.Input.Keyboard.JustDown(this.wasdKeys.SPACE)) {
          this.isCameraLocked = true;
          this.cameras.main.startFollow(this.player, true, 0.1, 0.1);
        }
      }
    }

    // Update Clock & Game Day Progress
    GameState.getInstance().updateClock(delta);

    // Update Entities (leading edge units updated first when moving to prevent temporary claim/pos collisions)
    let partyUpdateList = this.party;
    const movingLeader = this.party.find(p => p.isMoving());
    if (movingLeader) {
      const nextTile = movingLeader.getNextPathTile();
      if (nextTile) {
        const dirX = nextTile.x - movingLeader.gridPos.x;
        const dirY = nextTile.y - movingLeader.gridPos.y;
        if (dirX !== 0 || dirY !== 0) {
          partyUpdateList = [...this.party].sort((a, b) => {
            const scoreA = a.gridPos.x * dirX + a.gridPos.y * dirY;
            const scoreB = b.gridPos.x * dirX + b.gridPos.y * dirY;
            return scoreB - scoreA;
          });
        }
      }
    }
    for (const member of partyUpdateList) {
      member.update(time, delta);
    }
    for (const enemy of this.enemies) {
      enemy.update(time, delta);
    }

    this.updateMoveDestinationHighlights();

    // Standing Tile-Claim Debug Overlay update loop (runs after entity updates so state is clean and consistent)
    if (this.tileClaimOverlay) {
      this.tileClaimOverlay.update(time);
    }

    // Update Active Camp Channel
    if (this.activeCampChannel) {
      const { character, durationMs, barContainer, barFill, labelText } = this.activeCampChannel;
      if (character.state !== 'channeling' || character.hp <= 0 || (character.state as any) === 'downed' || (character.state as any) === 'dead') {
        this.cancelCampChannel();
      } else {
        this.activeCampChannel.elapsedMs += delta;
        const pct = Math.min(1, this.activeCampChannel.elapsedMs / durationMs);
        barContainer.setPosition(character.x, character.y - 28);
        barFill.clear();
        barFill.fillStyle(0xf97316, 1);
        const fillW = Math.max(0, Math.floor(34 * pct));
        if (fillW > 0) {
          barFill.fillRect(-17, -2, fillW, 4);
        }
        labelText.setText(`Making Camp... ${Math.floor(pct * 100)}%`);

        if (this.activeCampChannel.elapsedMs >= durationMs) {
          this.completeMakeCamp();
        }
      }
    }

    if (this.trailblazerSenseRemainingMs > 0) {
      this.trailblazerSenseRemainingMs = Math.max(0, this.trailblazerSenseRemainingMs - delta);
    }

    // Milestone 17: Update Active Gathering Channels
    for (const [character, channel] of Array.from(this.activeGatherChannels.entries())) {
      if (character.state !== 'channeling' || character.hp <= 0 || (character.state as any) === 'downed' || (character.state as any) === 'dead') {
        this.cancelGatherChannel(character);
        continue;
      }

      channel.elapsedMs += delta;
      const pct = Math.min(1, channel.elapsedMs / channel.durationMs);

      // Keep progress bar aligned above character
      channel.barContainer.setPosition(character.x, character.y - 28);

      // Redraw fill
      channel.barFill.clear();
      const fillColorHex = channel.node.nodeDef.color || '#34d399';
      const fillColor = Phaser.Display.Color.HexStringToColor(fillColorHex).color;
      channel.barFill.fillStyle(fillColor, 1);
      const fillW = Math.max(0, Math.floor(34 * pct));
      if (fillW > 0) {
        channel.barFill.fillRect(-17, -2, fillW, 4);
      }
      channel.labelText.setText(`${channel.node.nodeDef.actionVerb}... ${Math.floor(pct * 100)}%`);

      if (channel.elapsedMs >= channel.durationMs) {
        this.completeGatherChannel(character, channel);
      }
    }

    // Milestone 31: Update Active Revive Channels
    for (const [character, channel] of Array.from(this.activeReviveChannels.entries())) {
      if (
        character.state !== 'channeling' ||
        character.hp <= 0 ||
        (character.state as any) === 'downed' ||
        (character.state as any) === 'dead' ||
        channel.targetAlly.state !== 'downed'
      ) {
        this.cancelReviveChannel(character);
        continue;
      }

      channel.elapsedMs += delta;
      const pct = Math.min(1, channel.elapsedMs / channel.durationMs);

      // Keep progress bar aligned above reviver
      channel.barContainer.setPosition(character.x, character.y - 28);

      // Redraw fill in golden amber
      channel.barFill.clear();
      channel.barFill.fillStyle(0xfacc15, 1);
      const fillW = Math.max(0, Math.floor(34 * pct));
      if (fillW > 0) {
        channel.barFill.fillRect(-17, -2, fillW, 4);
      }
      channel.labelText.setText(`Reviving... ${Math.floor(pct * 100)}%`);

      if (channel.elapsedMs >= channel.durationMs) {
        this.completeReviveChannel(character, channel);
      }
    }

    // Milestone 8: Update Active Tame Channels
    for (const [character, channel] of Array.from(this.activeTameChannels.entries())) {
      if (
        character.state !== 'channeling' ||
        character.hp <= 0 ||
        (character.state as any) === 'downed' ||
        (character.state as any) === 'dead' ||
        channel.targetEnemy.state === 'dead' ||
        !channel.targetEnemy.active
      ) {
        this.cancelTameChannel(character);
        continue;
      }

      channel.elapsedMs += delta;
      const pct = Math.min(1, channel.elapsedMs / channel.durationMs);

      // Keep progress bar aligned above character
      channel.barContainer.setPosition(character.x, character.y - 28);

      // Redraw fill in emerald green
      channel.barFill.clear();
      channel.barFill.fillStyle(0x10b981, 1);
      const fillW = Math.max(0, Math.floor(34 * pct));
      if (fillW > 0) {
        channel.barFill.fillRect(-17, -2, fillW, 4);
      }
      channel.labelText.setText(`🐾 Taming... ${Math.floor(pct * 100)}%`);

      if (channel.elapsedMs >= channel.durationMs) {
        this.completeTameChannel(character, channel);
      }
    }

    // Update Combat System
    this.combatSystem.update(time, delta);

    // Milestone 16: Continuous Floor Timer Countdown
    this.floorTimerRemainingMs -= delta;
    if (this.floorTimerRemainingMs <= 0) {
      this.repopulateRandomRoom();
      this.floorTimerRemainingMs = this.floorTimerDurationMs;
    }
    if (this.hud) {
      this.hud.updateFloorTimer(this.floorTimerRemainingMs, this.floorTimerDurationMs);
    }

    // Update HUD Overlay
    this.hud.update(this.player, this.progressionSystem, time, this.party);
  }

  // --- PERCEPTION & HIDDEN CACHES DETECTION (Milestone: Perception + Explorer) ---

  public checkRoomExploration(_onArrival: boolean = false): void {
    if (!this.dungeon || !this.dungeon.rooms || this.dungeon.rooms.length === 0) return;
    const newlyEntered = findNewlyEnteredRooms(this.dungeon.rooms, this.visitedRoomIndices, this.party);
    for (const entry of newlyEntered) {
      this.visitedRoomIndices.add(entry.roomIndex);
      EventLog.getInstance().add('room', `Entered room ${entry.roomIndex} (${entry.room?.type || 'room'})`, { roomIndex: entry.roomIndex, roomType: entry.room?.type });
      for (const member of entry.members) {
        member.progression.addProficiencyExp('perception', 2);
      }
    }
  }

  public checkCacheStepping(): void {
    const features = this.undiscoveredFeatures.length > 0
      ? this.undiscoveredFeatures
      : this.undiscoveredCaches.map((c, i) => ({ id: `cache_${i}`, kind: 'cache' as const, ...c, stepReveal: true }));
    if (features.length === 0) return;
    const stepReveals = findStepReveals(features, this.party);
    for (const reveal of stepReveals) {
      this.revealHiddenFeature(reveal.cache as HiddenFeature, reveal.revealer);
    }
  }

  public checkCacheDetection(): void {
    const features = this.undiscoveredFeatures.length > 0
      ? this.undiscoveredFeatures
      : this.undiscoveredCaches.map((c, i) => ({ id: `cache_${i}`, kind: 'cache' as const, ...c, stepReveal: true }));
    if (features.length === 0) return;
    const detectionReveals = runDetectionTick(
      features,
      this.party,
      this.cacheDetectionRng,
      (m) => {
        const base = CraftingSystem.getCrafterPerks(m, 'perception');
        const senseBonus = this.getTrailblazerSenseBonusForMember(m as Player);
        return {
          ...base,
          detectionBonusChance: (base.detectionBonusChance ?? 0) + senseBonus
        };
      }
    );
    for (const reveal of detectionReveals) {
      this.revealHiddenFeature(reveal.cache as HiddenFeature, reveal.revealer);
    }
  }

  public revealHiddenCache(cache: { x: number; y: number; roomIndex: number }, revealer: Player): void {
    const existing = this.undiscoveredFeatures.find(f => f.kind === 'cache' && f.x === cache.x && f.y === cache.y);
    const feature: HiddenFeature = existing || {
      id: `cache_${cache.x}_${cache.y}`,
      kind: 'cache',
      x: cache.x,
      y: cache.y,
      roomIndex: cache.roomIndex,
      stepReveal: true
    };
    this.revealHiddenFeature(feature, revealer);
  }

  public revealHiddenFeature(feature: HiddenFeature, revealer: Player): void {
    const fIdx = this.undiscoveredFeatures.findIndex(f => f.id === feature.id);
    if (fIdx !== -1) {
      this.undiscoveredFeatures.splice(fIdx, 1);
    }
    if (feature.kind === 'cache') {
      const cIdx = this.undiscoveredCaches.findIndex(c => c.x === feature.x && c.y === feature.y);
      if (cIdx !== -1) {
        this.undiscoveredCaches.splice(cIdx, 1);
      }
    }
    if (!this.revealedFeatures.some(f => f.id === feature.id)) {
      this.revealedFeatures.push(feature);
    }

    const kindLabels: Record<string, string> = {
      cache: 'Hidden Cache',
      secret_door: 'Secret Door',
      lever: 'Hidden Lever',
      locked_chest: 'Locked Chest',
      tile_puzzle: 'Nine-Tile Puzzle',
      rune_altar: 'Rune Altar',
      inscription: 'Ancient Inscription',
      cracked_wall: 'Cracked Wall'
    };
    const label = kindLabels[feature.kind] || 'Hidden Feature';
    this.hud?.showToast(`👁️ ${revealer.entityName} spotted a ${label}!`, 'info');
    EventLog.getInstance().add('room', `${revealer.entityName} spotted a ${label} at (${feature.x}, ${feature.y})`, {
      featureId: feature.id,
      kind: feature.kind,
      x: feature.x,
      y: feature.y
    });

    const puzzleCfg = DataLoader.getInstance().getPuzzleConfig();
    const percExp = feature.kind === 'cache'
      ? 10
      : (puzzleCfg.perceptionExpOnReveal[feature.kind] ?? 10);
    revealer.progression.addProficiencyExp('perception', percExp);

    if (revealer.progression.isClassUnlocked('explorer')) {
      revealer.progression.addClassExp('explorer', 15);
    }
    if (revealer.progression.isClassUnlocked('treasure_hunter')) {
      const luckCfg = DataLoader.getInstance().getLuckConfig();
      revealer.progression.addClassExp('treasure_hunter', luckCfg.treasureHunter?.expPerHiddenCacheRevealed ?? 25);
    }

    if (feature.kind === 'cache') {
      this.spawnGatheringNode(feature.x, feature.y, 'hidden_cache');
      return;
    }

    if (feature.kind === 'secret_door') {
      const tiles = feature.tiles && feature.tiles.length > 0 ? feature.tiles : [{ x: feature.x, y: feature.y }];
      const sprites: Phaser.GameObjects.Sprite[] = [];
      if (this.add?.sprite) {
        for (const t of tiles) {
          const sp = this.add.sprite(
            t.x * this.tileSize + this.tileSize / 2,
            t.y * this.tileSize + this.tileSize / 2,
            'secret-door'
          ).setDepth(15).setInteractive({ useHandCursor: true });
          sp.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev?: Phaser.Types.Input.EventData) => {
            ev?.stopPropagation?.();
            this.openFeatureActionPrompt(feature);
          });
          sprites.push(sp);
        }
      }
      this.puzzleFeatureSprites.set(feature.id, sprites);
    } else if (feature.kind === 'lever') {
      if (this.add?.sprite) {
        const tex = feature.data?.pulled ? 'hidden-lever-pulled' : 'hidden-lever';
        const sp = this.add.sprite(
          feature.x * this.tileSize + this.tileSize / 2,
          feature.y * this.tileSize + this.tileSize / 2,
          tex
        ).setDepth(15).setInteractive({ useHandCursor: true });
        sp.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev?: Phaser.Types.Input.EventData) => {
          ev?.stopPropagation?.();
          this.openFeatureActionPrompt(feature);
        });
        this.puzzleFeatureSprites.set(feature.id, [sp]);
      }
    } else if (feature.kind === 'locked_chest') {
      if (this.add?.sprite) {
        const tex = feature.data?.opened
          ? 'locked-chest-open'
          : feature.data?.jammed
            ? 'locked-chest-jammed'
            : 'locked-chest';
        const sp = this.add.sprite(
          feature.x * this.tileSize + this.tileSize / 2,
          feature.y * this.tileSize + this.tileSize / 2,
          tex
        ).setDepth(15).setInteractive({ useHandCursor: true });
        sp.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev?: Phaser.Types.Input.EventData) => {
          ev?.stopPropagation?.();
          this.openFeatureActionPrompt(feature);
        });
        this.puzzleFeatureSprites.set(feature.id, [sp]);
      }
      this.checkChestTrapPerceptionForFeature(feature);
    } else if (feature.kind === 'tile_puzzle' || feature.kind === 'rune_altar' || feature.kind === 'inscription' || feature.kind === 'cracked_wall') {
      if (this.add?.sprite) {
        let tex: string = feature.kind === 'inscription' ? 'rune-inscription' : feature.kind.replace('_', '-');
        if (feature.kind === 'tile_puzzle' && feature.data?.solved) tex = 'tile-puzzle-solved';
        if (feature.kind === 'rune_altar') {
          if (feature.data?.solved) tex = 'rune-altar-spent';
          else if (feature.data?.broken) tex = 'rune-altar-broken';
        }
        const sp = this.add.sprite(
          feature.x * this.tileSize + this.tileSize / 2,
          feature.y * this.tileSize + this.tileSize / 2,
          tex
        ).setDepth(15).setInteractive({ useHandCursor: true });
        sp.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev?: Phaser.Types.Input.EventData) => {
          ev?.stopPropagation?.();
          this.openFeatureActionPrompt(feature);
        });
        this.puzzleFeatureSprites.set(feature.id, [sp]);
      }
    }
  }

  public isVaultClosed(vaultFeatureId: string): boolean {
    return this.closedVaultIds.has(vaultFeatureId);
  }

  public getPuzzleActor(): Player | undefined {
    const selected = this.getSelectedMembers ? this.getSelectedMembers().find(m => m.state !== 'downed' && m.state !== 'dead') : undefined;
    if (selected) return selected;
    const leader = this.party?.[0];
    if (leader && leader.state !== 'downed' && leader.state !== 'dead') return leader;
    return this.party?.find(m => m.state !== 'downed' && m.state !== 'dead');
  }

  private getChebyshevDistToFeature(actor: { gridPos: GridPos }, feature: HiddenFeature): number {
    if (feature.tiles && feature.tiles.length > 0) {
      return Math.min(...feature.tiles.map(t => Math.max(Math.abs(actor.gridPos.x - t.x), Math.abs(actor.gridPos.y - t.y))));
    }
    return Math.max(Math.abs(actor.gridPos.x - feature.x), Math.abs(actor.gridPos.y - feature.y));
  }

  public getActionableNearbyFeature(actor?: Player): HiddenFeature | null {
    const resolved = actor || this.getPuzzleActor();
    if (!resolved) return null;
    for (const f of this.revealedFeatures) {
      if (f.kind === 'secret_door' && f.data?.opened) continue;
      if (f.kind === 'lever' && f.data?.pulled) continue;
      if (f.kind === 'locked_chest' && (f.data?.opened || f.data?.jammed)) continue;
      if (f.kind === 'tile_puzzle' && f.data?.solved) continue;
      if (f.kind === 'rune_altar' && (f.data?.solved || f.data?.broken)) continue;
      if (f.kind === 'cracked_wall' && f.data?.broken) continue;
      if (f.kind === 'cache') continue;
      if (this.getChebyshevDistToFeature(resolved, f) <= 1) {
        return f;
      }
    }
    return null;
  }

  public getPuzzleContextInfo(): {
    feature: HiddenFeature;
    actionType: 'pick_door' | 'pull_lever' | 'disarm_trap' | 'pick_chest' | 'tile_puzzle' | 'rune_altar' | 'inscription' | 'cracked_wall';
    buttonLabel: string;
    disabled: boolean;
    disabledReason?: string;
  } | null {
    const actor = this.getPuzzleActor();
    if (!actor) return null;
    const feature = this.getActionableNearbyFeature(actor);
    if (!feature) return null;
    const picks = actor.getItemCount('lockpick');

    if (feature.kind === 'tile_puzzle') {
      return { feature, actionType: 'tile_puzzle', buttonLabel: '🧩 Solve Puzzle [5]', disabled: false };
    }
    if (feature.kind === 'rune_altar') {
      return { feature, actionType: 'rune_altar', buttonLabel: '🔮 Use Rune Altar [5]', disabled: false };
    }
    if (feature.kind === 'inscription') {
      return { feature, actionType: 'inscription', buttonLabel: '📜 Read Inscription [5]', disabled: false };
    }
    if (feature.kind === 'cracked_wall') {
      return { feature, actionType: 'cracked_wall', buttonLabel: '⛏ Break Wall [5]', disabled: false };
    }

    if (feature.kind === 'lever') {
      return {
        feature,
        actionType: 'pull_lever',
        buttonLabel: '⚙️ Pull Lever [5]',
        disabled: false
      };
    }

    if (feature.kind === 'locked_chest' && feature.data?.trapped && feature.data?.trapSpotted && !feature.data?.trapDisarmed && !feature.data?.trapTriggered) {
      return {
        feature,
        actionType: 'disarm_trap',
        buttonLabel: picks > 0 ? '🛠 Disarm Trap [5]' : '🛠 Disarm Trap (0 picks) [5]',
        disabled: picks <= 0,
        disabledReason: picks <= 0 ? 'Craft Lockpicks at the Blacksmith' : undefined
      };
    }

    return {
      feature,
      actionType: feature.kind === 'secret_door' ? 'pick_door' : 'pick_chest',
      buttonLabel: `🔓 Pick Lock (${picks} picks) [5]`,
      disabled: picks <= 0,
      disabledReason: picks <= 0 ? 'Craft Lockpicks at the Blacksmith' : undefined
    };
  }

  public triggerPuzzleContextAction(): void {
    const actor = this.getPuzzleActor();
    if (!actor) return;
    const info = this.getPuzzleContextInfo();
    if (!info) return;
    if (info.disabled) {
      this.hud?.showToast(info.disabledReason || 'Craft Lockpicks at the Blacksmith', 'warn');
      return;
    }
    if (info.actionType === 'pull_lever') {
      this.pullLever(info.feature, actor);
    } else if (info.actionType === 'disarm_trap') {
      this.disarmChestTrap(info.feature, actor);
    } else if (info.actionType === 'pick_door') {
      this.pickSecretDoor(info.feature, actor);
    } else if (info.actionType === 'pick_chest') {
      this.pickLockedChest(info.feature, actor);
    } else if (info.actionType === 'tile_puzzle') {
      this.openTilePuzzle(info.feature, actor);
    } else if (info.actionType === 'rune_altar') {
      this.openRuneAltar(info.feature, actor);
    } else if (info.actionType === 'inscription') {
      this.readInscription(info.feature, actor);
    } else if (info.actionType === 'cracked_wall') {
      this.startCrackedWallChannel(info.feature, actor);
    }
  }

  public openFeatureActionPrompt(feature: HiddenFeature): void {
    const actor = this.getPuzzleActor();
    if (!actor) return;
    if (this.getChebyshevDistToFeature(actor, feature) > 1) {
      this.hud?.showToast('Move closer (within 1 tile) to interact.', 'info');
      return;
    }
    const picks = actor.getItemCount('lockpick');
    const actions: Array<{ id: string; label: string; disabled?: boolean; title?: string; onClick: () => void }> = [];

    if (feature.kind === 'secret_door') {
      if (feature.data?.opened) return;
      actions.push({
        id: 'pick',
        label: `🔓 Pick Lock (${picks} picks)`,
        disabled: picks <= 0,
        title: picks <= 0 ? 'Craft Lockpicks at the Blacksmith' : undefined,
        onClick: () => {
          this.pickSecretDoor(feature, actor);
          this.hud?.closePuzzleActionPrompt();
        }
      });
      this.hud?.openPuzzleActionPrompt({
        featureId: feature.id,
        title: '🚪 Secret Vault Door',
        subtitle: picks <= 0 ? 'Craft Lockpicks at the Blacksmith' : `Actor: ${actor.entityName}`,
        actions
      });
    } else if (feature.kind === 'lever') {
      actions.push({
        id: 'pull',
        label: '⚙️ Pull Lever',
        onClick: () => {
          this.pullLever(feature, actor);
          this.hud?.closePuzzleActionPrompt();
        }
      });
      this.hud?.openPuzzleActionPrompt({
        featureId: feature.id,
        title: '⚙️ Hidden Lever',
        subtitle: feature.data?.pulled ? 'Already pulled.' : `Actor: ${actor.entityName}`,
        actions
      });
    } else if (feature.kind === 'locked_chest') {
      if (feature.data?.opened || feature.data?.jammed) return;
      const tier = (feature.data?.tier || 'simple') as ChestTier;
      const tierTitle = tier.charAt(0).toUpperCase() + tier.slice(1);
      if (feature.data?.trapped && feature.data?.trapSpotted && !feature.data?.trapDisarmed && !feature.data?.trapTriggered) {
        actions.push({
          id: 'disarm',
          label: '🛠 Disarm Trap',
          disabled: picks <= 0,
          title: picks <= 0 ? 'Craft Lockpicks at the Blacksmith' : undefined,
          onClick: () => {
            this.disarmChestTrap(feature, actor);
            this.openFeatureActionPrompt(feature);
          }
        });
      }
      actions.push({
        id: 'pick',
        label: `🔓 Pick Lock (${picks} picks)`,
        disabled: picks <= 0,
        title: picks <= 0 ? 'Craft Lockpicks at the Blacksmith' : undefined,
        onClick: () => {
          this.pickLockedChest(feature, actor);
          this.hud?.closePuzzleActionPrompt();
        }
      });
      this.hud?.openPuzzleActionPrompt({
        featureId: feature.id,
        title: `🧰 ${tierTitle} Locked Chest`,
        subtitle: picks <= 0 ? 'Craft Lockpicks at the Blacksmith' : `Actor: ${actor.entityName}`,
        actions
      });
    } else if (feature.kind === 'tile_puzzle') {
      if (feature.data?.solved) return;
      actions.push({
        id: 'solve_tile_puzzle',
        label: '🧩 Solve Puzzle',
        onClick: () => {
          this.hud?.closePuzzleActionPrompt();
          this.openTilePuzzle(feature, actor);
        }
      });
      this.hud?.openPuzzleActionPrompt({
        featureId: feature.id,
        title: '🧩 Nine-Tile Stone Tablet',
        subtitle: `Actor: ${actor.entityName}`,
        actions
      });
    } else if (feature.kind === 'inscription') {
      actions.push({
        id: 'read_inscription',
        label: '📜 Read Inscription',
        onClick: () => {
          this.readInscription(feature, actor);
        }
      });
      this.hud?.openPuzzleActionPrompt({
        featureId: feature.id,
        title: '📜 Ancient Inscription',
        subtitle: feature.data?.read
          ? `Sequence: ${(feature.data.sequence || []).join(' ')}`
          : `Actor: ${actor.entityName}`,
        actions
      });
    } else if (feature.kind === 'rune_altar') {
      if (feature.data?.solved || feature.data?.broken) return;
      actions.push({
        id: 'use_rune_altar',
        label: '🔮 Use Rune Altar',
        onClick: () => {
          this.hud?.closePuzzleActionPrompt();
          this.openRuneAltar(feature, actor);
        }
      });
      this.hud?.openPuzzleActionPrompt({
        featureId: feature.id,
        title: '🔮 Ancient Rune Altar',
        subtitle: `Actor: ${actor.entityName}`,
        actions
      });
    } else if (feature.kind === 'cracked_wall') {
      if (feature.data?.broken) return;
      actions.push({
        id: 'break_wall',
        label: '⛏ Break Wall',
        onClick: () => {
          this.hud?.closePuzzleActionPrompt();
          this.startCrackedWallChannel(feature, actor);
        }
      });
      this.hud?.openPuzzleActionPrompt({
        featureId: feature.id,
        title: '⛏ Cracked Wall',
        subtitle: `Actor: ${actor.entityName}`,
        actions
      });
    }
  }

  public updatePartBPuzzles(delta: number): void {
    const inCombat = Boolean(this.combatSystem?.isInCombat?.());

    // Change 2: Close open puzzle modal if combat starts
    if (inCombat && this.hud?.isPuzzleModalOpen?.()) {
      this.hud.closeTilePuzzleModal();
      this.hud.closeRuneAltarModal();
      this.activePuzzleModalActor = null;
      this.hud.showToast('⚔️ Combat started — puzzle closed!', 'warn');
    }

    // Update Rune Altar lockout countdown if modal is open
    const activeAltar = (this.hud as any)?.activeRuneAltarFeature;
    if (activeAltar && this.hud?.isPuzzleModalOpen?.()) {
      this.hud.updateRuneAltarLockoutDisplay(activeAltar, this.time?.now ?? 0);
    }

    // Update Cracked Wall Mining channel
    if (this.activeCrackedWallChannel) {
      if (inCombat) {
        this.activeCrackedWallChannel = null;
        this.hud?.showToast('⛏ Mining interrupted by combat!', 'warn');
        return;
      }
      this.activeCrackedWallChannel.elapsedMs += delta;
      if (this.activeCrackedWallChannel.elapsedMs >= this.activeCrackedWallChannel.durationMs) {
        this.completeCrackedWallChannel();
      }
    }
  }

  public onPartyMemberDamagedForPuzzles(victim: Entity): void {
    // Change 2: Only close modal if THE ACTOR takes damage (other members keep modal open)
    if (this.activePuzzleModalActor && victim === this.activePuzzleModalActor && this.hud?.isPuzzleModalOpen?.()) {
      this.hud.closeTilePuzzleModal();
      this.hud.closeRuneAltarModal();
      this.activePuzzleModalActor = null;
      this.hud.showToast('💥 Interrupted by damage!', 'warn');
    }
    if (this.activeCrackedWallChannel && victim === this.activeCrackedWallChannel.actor) {
      this.activeCrackedWallChannel = null;
      this.hud?.showToast('⛏ Mining interrupted by damage!', 'warn');
    }
  }

  private dispensePuzzleLoot(actor: Player, lootRolls: number, label: string): void {
    const lockSys = LockpickingSystem.getInstance();
    const rewards = [];
    for (let i = 0; i < lootRolls; i++) {
      rewards.push(...lockSys.rollLockedBoxLoot(this.puzzleInteractionRng));
    }

    // Treasure Sense extra roll
    const thUnlocked = actor.progression.isClassUnlocked?.('treasure_hunter');
    const thLevel = thUnlocked ? (actor.progression.getClassLevel?.('treasure_hunter') ?? 0) : 0;
    const thPerk = CraftingSystem.getTreasureHunterPerkPercent(thLevel);
    if (thUnlocked && thPerk > 0 && this.puzzleInteractionRng() < thPerk / 100) {
      rewards.push(...lockSys.rollLockedBoxLoot(this.puzzleInteractionRng));
    }

    const gs = GameState.getInstance();
    const dl = DataLoader.getInstance();
    const rs = ResearchSystem.getInstance();
    for (const r of rewards) {
      if (r.type === 'research_points') {
        gs.addResearchPoints(r.count);
      } else if (r.type === 'item' && r.id.startsWith('book_')) {
        const bookDef = dl.getSkillBook(r.id);
        if (bookDef) rs.consumeSkillBook(bookDef, actor);
        else actor.addItem(r.id, r.count);
      } else {
        actor.addItem(r.id, r.count);
      }
    }

    const summary = rewards.map(r => `${r.name} x${r.count}`).join(', ');
    EventLog.getInstance().add('item', `${actor.entityName} received ${label} rewards: ${summary}`, {
      rewardCount: rewards.length
    });
  }

  public openTilePuzzle(feature: HiddenFeature, actor: Player): void {
    if (feature.data?.solved) return;
    if (this.combatSystem?.isInCombat?.()) {
      this.hud?.showToast('Cannot open puzzle during combat!', 'warn');
      return;
    }
    this.activePuzzleModalActor = actor;
    const pics = TextureGenerator.generateNineTilePictures();
    const pic = pics[feature.data?.pictureId || 'guild_crest'] || pics['guild_crest'];
    this.hud?.openTilePuzzleModal(feature, actor, pic);
  }

  public rotateTilePuzzlePiece(feature: HiddenFeature, actor: Player, index: number, deltaQuarterTurns: number): void {
    if (!feature.data || feature.data.solved) return;
    const rotations: number[] = feature.data.rotations;
    if (!rotations || index < 0 || index >= 9) return;
    rotations[index] = (rotations[index] + deltaQuarterTurns + 4) % 4;
    feature.data.moves = (feature.data.moves ?? 0) + 1;

    const pics = TextureGenerator.generateNineTilePictures();
    const pic = pics[feature.data.pictureId || 'guild_crest'] || pics['guild_crest'];
    this.hud?.renderTilePuzzleGrid(feature, actor, pic);

    if (rotations.every(r => r === 0)) {
      feature.data.solved = true;
      this.activePuzzleModalActor = null;
      this.hud?.closeTilePuzzleModal();

      const sprites = this.puzzleFeatureSprites.get(feature.id);
      if (sprites && sprites[0] && typeof sprites[0].setTexture === 'function') {
        sprites[0].setTexture('tile-puzzle-solved');
      }

      const cfg = DataLoader.getInstance().getPuzzleConfig();
      actor.progression.addProficiencyExp('lockpicking', cfg.tilePuzzle.solveExp);
      const atOrUnderPar = (feature.data.moves ?? 0) <= (feature.data.par ?? 0);
      const rolls = cfg.tilePuzzle.lootRolls + (atOrUnderPar ? cfg.tilePuzzle.parBonusLootRolls : 0);
      this.dispensePuzzleLoot(actor, rolls, 'Nine-Tile Puzzle');

      this.hud?.showToast(`🧩 Puzzle solved in ${feature.data.moves} moves! (+${cfg.tilePuzzle.solveExp} Lockpicking EXP)`, 'success');
      EventLog.getInstance().add('progression', `${actor.entityName} solved Nine-Tile Puzzle in ${feature.data.moves} moves (par ${feature.data.par}) (+${cfg.tilePuzzle.solveExp} Lockpicking EXP)`, {
        featureId: feature.id,
        moves: feature.data.moves,
        par: feature.data.par,
        parBonus: atOrUnderPar
      });
    }
  }

  public readInscription(feature: HiddenFeature, actor: Player): void {
    const seq: string[] = feature.data?.sequence || [];
    const seqStr = seq.join(' ');
    const targetAltarId = feature.data?.targetAltarId;
    const altar = this.revealedFeatures.find(f => f.id === targetAltarId)
      || this.undiscoveredFeatures.find(f => f.id === targetAltarId);
    if (altar) {
      altar.data = altar.data || {};
      altar.data.notesRead = true;
    }
    if (!feature.data?.read) {
      feature.data = feature.data || {};
      feature.data.read = true;
      const cfg = DataLoader.getInstance().getPuzzleConfig();
      actor.progression.addProficiencyExp('lockpicking', cfg.runeAltar.readExp);
    }
    this.hud?.showToast(`📜 The inscription reads: ${seqStr}`, 'info');
    EventLog.getInstance().add('room', `📜 The inscription reads: ${seqStr}`, {
      featureId: feature.id,
      sequence: seq
    });
    this.openFeatureActionPrompt(feature);
  }

  public openRuneAltar(feature: HiddenFeature, actor: Player): void {
    if (feature.data?.solved || feature.data?.broken) return;
    if (this.combatSystem?.isInCombat?.()) {
      this.hud?.showToast('Cannot use Rune Altar during combat!', 'warn');
      return;
    }
    this.activePuzzleModalActor = actor;
    this.hud?.openRuneAltarModal(feature, actor, this.time?.now ?? 0);
  }

  public submitRuneAltarEntry(feature: HiddenFeature, actor: Player, entry: string[]): void {
    if (!feature.data || feature.data.solved || feature.data.broken) return;
    const now = this.time?.now ?? 0;
    if (now < (feature.data.lockoutUntilMs ?? 0)) {
      this.hud?.updateRuneAltarLockoutDisplay(feature, now);
      return;
    }

    const cfg = DataLoader.getInstance().getPuzzleConfig();
    const seq: string[] = feature.data.sequence || [];
    const matches = entry.length === seq.length && entry.every((g, i) => g === seq[i]);

    if (matches) {
      feature.data.solved = true;
      this.activePuzzleModalActor = null;
      this.hud?.closeRuneAltarModal();

      const sprites = this.puzzleFeatureSprites.get(feature.id);
      if (sprites && sprites[0] && typeof sprites[0].setTexture === 'function') {
        sprites[0].setTexture('rune-altar-spent');
      }

      actor.progression.addProficiencyExp('lockpicking', cfg.runeAltar.solveExp);
      this.dispensePuzzleLoot(actor, cfg.runeAltar.lootRolls, 'Rune Altar');

      const blessingDef = DataLoader.getInstance().getStatusEffect(cfg.runeAltar.blessingStatusId);
      if (blessingDef) {
        for (const m of this.party) {
          if (m.state !== 'dead' && m.state !== 'downed') {
            m.applyStatusEffect(blessingDef);
          }
        }
        const companions = (this as any).beastCompanions || [];
        for (const c of companions) {
          if (c.state !== 'dead' && c.state !== 'downed') {
            c.applyStatusEffect(blessingDef);
          }
        }
      }

      this.hud?.showToast(`🔮 Rune Altar activated! Party blessed (+${cfg.runeAltar.solveExp} Lockpicking EXP)`, 'success');
      EventLog.getInstance().add('progression', `${actor.entityName} solved Rune Altar (+${cfg.runeAltar.solveExp} Lockpicking EXP)`, {
        featureId: feature.id
      });
    } else {
      const curseDef = DataLoader.getInstance().getStatusEffect('curse');
      if (curseDef) {
        actor.applyStatusEffect(curseDef);
      }
      actor.progression.addProficiencyExp('lockpicking', cfg.lockpickExp.fail);
      feature.data.wrongCount = (feature.data.wrongCount ?? 0) + 1;

      if (feature.data.wrongCount >= cfg.runeAltar.maxWrong) {
        feature.data.broken = true;
        this.activePuzzleModalActor = null;
        this.hud?.closeRuneAltarModal();
        const sprites = this.puzzleFeatureSprites.get(feature.id);
        if (sprites && sprites[0] && typeof sprites[0].setTexture === 'function') {
          sprites[0].setTexture('rune-altar-broken');
        }
        this.hud?.showToast('💥 The Rune Altar shattered!', 'error');
        EventLog.getInstance().add('room', `${actor.entityName} shattered the Rune Altar after ${feature.data.wrongCount} wrong entries`, {
          featureId: feature.id
        });
      } else {
        feature.data.lockoutUntilMs = now + cfg.runeAltar.lockoutMs;
        this.hud?.updateRuneAltarLockoutDisplay(feature, now);
        this.hud?.showToast(`☠️ Wrong rune sequence! Cursed & locked for ${Math.round(cfg.runeAltar.lockoutMs / 1000)}s.`, 'warn');
        EventLog.getInstance().add('room', `${actor.entityName} failed Rune Altar (${feature.data.wrongCount}/${cfg.runeAltar.maxWrong})`, {
          featureId: feature.id
        });
      }
    }
  }

  public startCrackedWallChannel(feature: HiddenFeature, actor: Player): void {
    if (feature.data?.broken) return;
    if (this.combatSystem?.isInCombat?.()) {
      this.hud?.showToast('Cannot mine wall during combat!', 'warn');
      return;
    }
    const cfg = DataLoader.getInstance().getPuzzleConfig();
    this.activeCrackedWallChannel = {
      feature,
      actor,
      elapsedMs: 0,
      durationMs: cfg.crackedWall.channelMs
    };
    this.hud?.showToast(`⛏ ${actor.entityName} begins mining the cracked wall...`, 'info');
  }

  public completeCrackedWallChannel(): void {
    const ch = this.activeCrackedWallChannel;
    if (!ch) return;
    this.activeCrackedWallChannel = null;
    const { feature, actor } = ch;
    if (feature.data?.broken) return;
    feature.data = feature.data || {};
    feature.data.broken = true;

    const cfg = DataLoader.getInstance().getPuzzleConfig();
    actor.progression.addProficiencyExp('mining', cfg.crackedWall.miningExp);

    const tunnelTiles: GridPos[] = feature.data.tunnelTiles || [];
    const alcoveTiles: GridPos[] = feature.data.alcoveTiles || [];
    for (const t of [...tunnelTiles, ...alcoveTiles]) {
      if (this.gridMatrix?.[t.y]) {
        this.gridMatrix[t.y][t.x] = 0;
      }
      this.tilemap?.putTileAt?.(0, t.x, t.y, false, 0);
    }
    this.pathfinder?.updateGrid(this.gridMatrix);

    const sprites = this.puzzleFeatureSprites.get(feature.id);
    if (sprites) {
      for (const s of sprites) s?.destroy?.();
      this.puzzleFeatureSprites.delete(feature.id);
    }

    // Spawn 2 mining nodes and 1 revealed locked chest in the alcove
    const availableAlcove = [...alcoveTiles];
    const rockTypes = ['mining_rock', 'stone_outcrop'];
    const nodeCount = Math.min(cfg.crackedWall.alcoveNodeCount, availableAlcove.length);
    for (let i = 0; i < nodeCount; i++) {
      const idx = Math.floor(this.puzzleInteractionRng() * availableAlcove.length);
      const pos = availableAlcove.splice(idx, 1)[0];
      const rockId = rockTypes[Math.floor(this.puzzleInteractionRng() * rockTypes.length)];
      this.spawnGatheringNode(pos.x, pos.y, rockId);
    }

    if (availableAlcove.length > 0) {
      const idx = Math.floor(this.puzzleInteractionRng() * availableAlcove.length);
      const cPos = availableAlcove.splice(idx, 1)[0];
      const chestFeature: HiddenFeature = {
        id: `${feature.id}_chest`,
        kind: 'locked_chest',
        x: cPos.x,
        y: cPos.y,
        roomIndex: feature.roomIndex,
        stepReveal: true,
        data: {
          tier: feature.data.chestTier || 'simple',
          trapped: Boolean(feature.data.chestTrapped),
          trapType: feature.data.chestTrapType || null,
          trapSpotted: false,
          trapDisarmed: false,
          trapTriggered: false,
          opened: false,
          jammed: false,
          isVaultChest: false
        }
      };
      this.revealedFeatures.push(chestFeature);
      if (this.add?.sprite) {
        const sp = this.add.sprite(
          cPos.x * this.tileSize + this.tileSize / 2,
          cPos.y * this.tileSize + this.tileSize / 2,
          'locked-chest'
        ).setDepth(15).setInteractive({ useHandCursor: true });
        sp.on('pointerdown', (_p: Phaser.Input.Pointer, _lx: number, _ly: number, ev?: Phaser.Types.Input.EventData) => {
          ev?.stopPropagation?.();
          this.openFeatureActionPrompt(chestFeature);
        });
        this.puzzleFeatureSprites.set(chestFeature.id, [sp]);
      }
      this.checkChestTrapPerceptionForFeature(chestFeature);
    }

    this.hud?.showToast(`⛏ Collapsed passage cleared! (+${cfg.crackedWall.miningExp} Mining EXP)`, 'success');
    EventLog.getInstance().add('progression', `${actor.entityName} broke Cracked Wall (+${cfg.crackedWall.miningExp} Mining EXP)`, {
      featureId: feature.id
    });
  }

  public openVaultDoors(vaultFeatureId: string): void {
    const vaultFeature = this.revealedFeatures.find(f => f.id === vaultFeatureId)
      || this.undiscoveredFeatures.find(f => f.id === vaultFeatureId);
    if (!vaultFeature) return;

    vaultFeature.data = vaultFeature.data || {};
    vaultFeature.data.opened = true;
    this.closedVaultIds.delete(vaultFeatureId);

    const tiles = vaultFeature.tiles && vaultFeature.tiles.length > 0
      ? vaultFeature.tiles
      : [{ x: vaultFeature.x, y: vaultFeature.y }];
    for (const t of tiles) {
      if (this.gridMatrix?.[t.y]) {
        this.gridMatrix[t.y][t.x] = 0;
      }
      this.tilemap?.putTileAt?.(0, t.x, t.y, false, 0);
    }
    this.pathfinder?.updateGrid(this.gridMatrix);

    const sprites = this.puzzleFeatureSprites.get(vaultFeatureId);
    if (sprites) {
      for (const s of sprites) s?.destroy?.();
      this.puzzleFeatureSprites.delete(vaultFeatureId);
    }
  }

  public pickSecretDoor(feature: HiddenFeature, actor: Player): void {
    if (feature.data?.opened) return;
    const cfg = DataLoader.getInstance().getPuzzleConfig();
    const res = LockpickingSystem.getInstance().attemptPuzzleLockpick({
      memberProgression: actor.progression,
      memberName: actor.entityName,
      rng: this.puzzleInteractionRng,
      luckRng: this.puzzleInteractionRng,
      playerEntity: actor,
      penalty: cfg.vault.doorLockPenalty,
      minSuccessRate: 0.05,
      successExp: cfg.lockpickExp.doorSuccess,
      failExp: cfg.lockpickExp.fail,
      maxAttempts: 3,
      breakOnThreeFails: false,
      grantLoot: false,
      actorOnlyPicks: true,
      targetLabel: 'Secret Door'
    });

    if (res.success) {
      this.openVaultDoors(feature.id);
      this.hud?.showToast(`🔓 ${actor.entityName} unlocked the Secret Door! (+${res.expGained} Lockpicking EXP)`, 'success');
      EventLog.getInstance().add('progression', `${actor.entityName} picked Secret Door (+${res.expGained} Lockpicking EXP)`, {
        featureId: feature.id,
        expGained: res.expGained
      });
    } else {
      this.hud?.showToast(res.message, 'warn');
      EventLog.getInstance().add('progression', `${actor.entityName} failed to pick Secret Door (+${res.expGained} Lockpicking EXP)`, {
        featureId: feature.id,
        expGained: res.expGained
      });
    }
  }

  public pullLever(feature: HiddenFeature, actor: Player): void {
    if (feature.data?.pulled) {
      this.hud?.showToast("The lever won't budge.", 'info');
      return;
    }
    feature.data = feature.data || {};
    feature.data.pulled = true;

    const sprites = this.puzzleFeatureSprites.get(feature.id);
    if (sprites && sprites[0] && typeof sprites[0].setTexture === 'function') {
      sprites[0].setTexture('hidden-lever-pulled');
    }

    const targetVaultId = feature.data.targetVaultId as string;
    const wasVaultClosed = Boolean(targetVaultId && this.isVaultClosed(targetVaultId));
    if (targetVaultId && wasVaultClosed) {
      this.openVaultDoors(targetVaultId);
      const cfg = DataLoader.getInstance().getPuzzleConfig();
      actor.progression.addProficiencyExp('lockpicking', cfg.lockpickExp.lever);
      this.hud?.showToast('A grinding sound echoes… the vault is open!', 'success');
      EventLog.getInstance().add('progression', `${actor.entityName} pulled Hidden Lever and opened the vault (+${cfg.lockpickExp.lever} Lockpicking EXP)`, {
        featureId: feature.id,
        expGained: cfg.lockpickExp.lever
      });
    } else {
      this.hud?.showToast('The lever clicks, though the vault is already open.', 'info');
      EventLog.getInstance().add('room', `${actor.entityName} pulled Hidden Lever (vault already open)`, {
        featureId: feature.id
      });
    }
  }

  public checkRevealedChestTrapPerception(): void {
    for (const f of this.revealedFeatures) {
      if (f.kind === 'locked_chest' && f.data?.trapped && !f.data?.trapSpotted && !f.data?.trapDisarmed && !f.data?.trapTriggered && !f.data?.opened && !f.data?.jammed) {
        this.checkChestTrapPerceptionForFeature(f);
      }
    }
  }

  private checkChestTrapPerceptionForFeature(feature: HiddenFeature): void {
    if (!feature.data?.trapped || feature.data?.trapSpotted || feature.data?.trapDisarmed || feature.data?.trapTriggered) return;
    let rolled = this.trapRolledMembers.get(feature.id);
    if (!rolled) {
      rolled = new Set<string>();
      this.trapRolledMembers.set(feature.id, rolled);
    }
    const cfg = DataLoader.getInstance().getPuzzleConfig();
    for (const member of this.party) {
      if (member.state === 'dead' || member.state === 'downed') continue;
      const mKey = member.entityName || String(this.party.indexOf(member));
      if (rolled.has(mKey)) continue;
      const dist = Math.max(Math.abs(member.gridPos.x - feature.x), Math.abs(member.gridPos.y - feature.y));
      if (dist <= 1) {
        rolled.add(mKey);
        const perks = CraftingSystem.getCrafterPerks(member, 'perception');
        const level = member.progression.getProficiencyLevel('perception');
        const chance = Math.min(0.90, 0.05 + 0.01 * level + (perks.detectionBonusChance ?? 0) + (perks.keenSearchBonus ?? 0));
        if (this.puzzleInteractionRng() < chance) {
          feature.data.trapSpotted = true;
          member.progression.addProficiencyExp('perception', cfg.perceptionExpOnReveal.trap);
          this.hud?.showToast(`⚠️ ${member.entityName} spotted a trap on the Locked Chest!`, 'warn');
          EventLog.getInstance().add('room', `${member.entityName} spotted a trap on Locked Chest (+${cfg.perceptionExpOnReveal.trap} Perception EXP)`, {
            featureId: feature.id
          });
          if (this.add?.text) {
            const marker = this.add.text(
              feature.x * this.tileSize + this.tileSize / 2,
              feature.y * this.tileSize - 6,
              '⚠️',
              { fontSize: '14px' }
            ).setOrigin(0.5).setDepth(20);
            this.puzzleTrapMarkers.set(feature.id, marker);
          }
          break;
        }
      }
    }
  }

  public triggerChestTrap(feature: HiddenFeature, actor: Player): void {
    if (!feature.data?.trapped || feature.data?.trapDisarmed || feature.data?.trapTriggered) return;
    feature.data.trapTriggered = true;
    const marker = this.puzzleTrapMarkers.get(feature.id);
    if (marker) {
      marker.destroy?.();
      this.puzzleTrapMarkers.delete(feature.id);
    }

    const cfg = DataLoader.getInstance().getPuzzleConfig();
    const trapType = feature.data.trapType || cfg.trap.types[Math.floor(this.puzzleInteractionRng() * cfg.trap.types.length)] || 'blade';

    if (trapType === 'poison') {
      const poisonDef = DataLoader.getInstance().getStatusEffect('poison');
      if (poisonDef) {
        actor.applyStatusEffect(poisonDef);
      }
      this.hud?.showToast(`☠️ ${actor.entityName} triggered a Poison Trap!`, 'error');
      EventLog.getInstance().add('damage', `${actor.entityName} triggered a Poison Chest Trap`, {
        featureId: feature.id,
        trapType: 'poison'
      });
    } else {
      const dmg = Math.max(1, Math.round(actor.maxHp * cfg.trap.bladeDamagePercent));
      actor.takeDamage(dmg, 'Chest Trap');
      this.hud?.showToast(`💥 ${actor.entityName} triggered a Blade Trap (-${dmg} HP)!`, 'error');
      EventLog.getInstance().add('damage', `${actor.entityName} took ${dmg} damage from Chest Trap (blade)`, {
        featureId: feature.id,
        trapType: 'blade',
        damage: dmg
      });
    }
  }

  public disarmChestTrap(feature: HiddenFeature, actor: Player): void {
    if (!feature.data?.trapped || feature.data?.trapDisarmed || feature.data?.trapTriggered) return;
    const cfg = DataLoader.getInstance().getPuzzleConfig();
    const res = LockpickingSystem.getInstance().attemptPuzzleLockpick({
      memberProgression: actor.progression,
      memberName: actor.entityName,
      rng: this.puzzleInteractionRng,
      luckRng: this.puzzleInteractionRng,
      playerEntity: actor,
      penalty: cfg.trap.disarmPenalty,
      minSuccessRate: 0.05,
      successExp: cfg.lockpickExp.disarm,
      failExp: cfg.lockpickExp.fail,
      maxAttempts: 1,
      breakOnThreeFails: false,
      grantLoot: false,
      actorOnlyPicks: true,
      targetLabel: 'Chest Trap'
    });

    if (res.success) {
      feature.data.trapDisarmed = true;
      const marker = this.puzzleTrapMarkers.get(feature.id);
      if (marker) {
        marker.destroy?.();
        this.puzzleTrapMarkers.delete(feature.id);
      }
      this.hud?.showToast(`🛠 ${actor.entityName} disarmed the Chest Trap! (+${res.expGained} Lockpicking EXP)`, 'success');
      EventLog.getInstance().add('progression', `${actor.entityName} disarmed Chest Trap (+${res.expGained} Lockpicking EXP)`, {
        featureId: feature.id,
        expGained: res.expGained
      });
    } else {
      this.triggerChestTrap(feature, actor);
    }
  }

  public pickLockedChest(feature: HiddenFeature, actor: Player): void {
    if (feature.data?.opened || feature.data?.jammed) return;
    const cfg = DataLoader.getInstance().getPuzzleConfig();
    const tier = (feature.data?.tier || 'simple') as ChestTier;
    const tierCfg = cfg.chest.tiers[tier] || cfg.chest.tiers.simple;
    const bonusRolls = feature.data?.trapped ? cfg.trap.bonusLootRolls : 0;

    const res = LockpickingSystem.getInstance().attemptPuzzleLockpick({
      memberProgression: actor.progression,
      memberName: actor.entityName,
      rng: this.puzzleInteractionRng,
      luckRng: this.puzzleInteractionRng,
      playerEntity: actor,
      penalty: tierCfg.lockPenalty,
      minSuccessRate: 0.05,
      successExp: Math.round(cfg.lockpickExp.chestSuccess * tierCfg.expMultiplier),
      failExp: cfg.lockpickExp.fail,
      fullBreakExp: LockpickingSystem.FULL_BREAK_EXP,
      maxAttempts: 3,
      breakOnThreeFails: true,
      grantLoot: true,
      lootRolls: tierCfg.lootRolls + bonusRolls,
      actorOnlyPicks: true,
      targetLabel: `${tier} Locked Chest`,
      onBeforeSuccessLoot: () => {
        if (feature.data?.trapped && !feature.data?.trapDisarmed && !feature.data?.trapTriggered) {
          this.triggerChestTrap(feature, actor);
        }
      }
    });

    const sprites = this.puzzleFeatureSprites.get(feature.id);
    if (res.success) {
      feature.data = feature.data || {};
      feature.data.opened = true;
      if (sprites && sprites[0] && typeof sprites[0].setTexture === 'function') {
        sprites[0].setTexture('locked-chest-open');
      }
      this.hud?.showToast(res.message, 'success');
      EventLog.getInstance().add('item', `${actor.entityName} opened ${tier} Locked Chest (+${res.expGained} Lockpicking EXP)`, {
        featureId: feature.id,
        tier,
        expGained: res.expGained,
        rewardCount: res.rewards.length
      });
    } else if (res.boxBroken) {
      feature.data = feature.data || {};
      feature.data.jammed = true;
      if (sprites && sprites[0] && typeof sprites[0].setTexture === 'function') {
        sprites[0].setTexture('locked-chest-jammed');
      }
      this.hud?.showToast(res.message, 'error');
      EventLog.getInstance().add('progression', `${actor.entityName} jammed ${tier} Locked Chest (+${res.expGained} Lockpicking EXP)`, {
        featureId: feature.id,
        tier,
        expGained: res.expGained
      });
    } else {
      this.hud?.showToast(res.message, 'warn');
      EventLog.getInstance().add('progression', `${actor.entityName} failed to pick ${tier} Locked Chest (+${res.expGained} Lockpicking EXP)`, {
        featureId: feature.id,
        tier,
        expGained: res.expGained
      });
    }
  }

  /**
   * Milestone 16: Repopulates exactly one random combat-designated room with a fresh set of enemies
   * using Milestone 13 room-population logic (pool & room-type-appropriate enemy counts).
   */
  public repopulateRandomRoom(): DungeonRoom | null {
    if (!this.dungeon || !this.dungeon.rooms || this.dungeon.rooms.length === 0) {
      return null;
    }

    // Restrict repopulation candidates strictly to combat rooms (excluding entrance and pure gathering)
    const combatRooms = this.dungeon.rooms.filter(
      (r) => r.type === 'light_combat' || r.type === 'heavy_combat'
    );
    if (combatRooms.length === 0) {
      console.warn('[Floor Timer] No eligible combat rooms found for repopulation.');
      return null;
    }

    // Pick exactly one random combat room
    const targetRoom = combatRooms[Math.floor(Math.random() * combatRooms.length)];
    const dataLoader = DataLoader.getInstance();
    const dungeonConfig = dataLoader.getDungeonConfig();

    // Strict scoped cleanup: Destroy and remove leftover corpses/units belonging only to this specific room
    const inRoom = this.enemies.filter((e) => e.roomIndex === targetRoom.id);
    for (const enemy of inRoom) {
      if (enemy.corpseNode) {
        const cIdx = this.gatheringNodes.indexOf(enemy.corpseNode);
        if (cIdx !== -1) this.gatheringNodes.splice(cIdx, 1);
        enemy.corpseNode.sprite?.destroy();
        enemy.corpseNode.label?.destroy();
        enemy.corpseNode = null;
      }
      enemy.destroy();
    }

    // Remove from this.enemies in-place
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (this.enemies[i].roomIndex === targetRoom.id) {
        this.enemies.splice(i, 1);
      }
    }

    // Reconstruct interior walkable tiles in targetRoom (leaving 1 tile border from walls where possible)
    const interiorTiles: GridPos[] = [];
    const xStart = targetRoom.width > 3 ? targetRoom.x + 1 : targetRoom.x;
    const xEnd = targetRoom.width > 3 ? targetRoom.x + targetRoom.width - 2 : targetRoom.x + targetRoom.width - 1;
    const yStart = targetRoom.height > 3 ? targetRoom.y + 1 : targetRoom.y;
    const yEnd = targetRoom.height > 3 ? targetRoom.y + targetRoom.height - 2 : targetRoom.y + targetRoom.height - 1;

    for (let y = yStart; y <= yEnd; y++) {
      for (let x = xStart; x <= xEnd; x++) {
        if (this.gridMatrix[y]?.[x] === 0) {
          // Do not spawn on entrance portal or occupied party member tiles
          const onPortal = x === this.portalPos.x && y === this.portalPos.y;
          const onParty = this.party.some((m) => m.gridPos.x === x && m.gridPos.y === y);
          if (!onPortal && !onParty) {
            interiorTiles.push({ x, y });
          }
        }
      }
    }

    // Shuffle interior tiles
    for (let i = interiorTiles.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const temp = interiorTiles[i];
      interiorTiles[i] = interiorTiles[j];
      interiorTiles[j] = temp;
    }

    const roomConfig = dungeonConfig.roomTypes?.[targetRoom.type as keyof typeof dungeonConfig.roomTypes];
    const [minE, maxE] = roomConfig?.enemiesRange ?? (
      targetRoom.type === 'light_combat' ? [1, 2] : targetRoom.type === 'heavy_combat' ? [3, 5] : [1, 2]
    );
    const randCount = Math.floor(Math.random() * (maxE - minE + 1)) + minE;
    const enemyCount = Math.min(interiorTiles.length, randCount);

    const currentFloor = GameState.getInstance().getDungeonFloorCount();
    const currentRegion = dataLoader.getRegionForFloor(currentFloor);

    const regionEnemyPool = currentRegion?.enemyPool && currentRegion.enemyPool.length > 0
      ? currentRegion.enemyPool
      : null;
    const fallbackEnemyPool = dungeonConfig.enemyPool && dungeonConfig.enemyPool.length > 0
      ? dungeonConfig.enemyPool
      : ['wolf', 'goblin', 'skeleton', 'undead'];

    const pickRegularEnemy = (): string => {
      if (regionEnemyPool) {
        const totalWeight = regionEnemyPool.reduce((sum, e) => sum + (e.weight || 1), 0);
        let roll = Math.random() * totalWeight;
        for (const entry of regionEnemyPool) {
          const w = entry.weight || 1;
          if (roll < w) return entry.enemyId;
          roll -= w;
        }
        return regionEnemyPool[0].enemyId;
      }
      return fallbackEnemyPool[Math.floor(Math.random() * fallbackEnemyPool.length)];
    };

    // In Heavy Combat rooms, evaluate rare Epic or Elite champion roll (NEVER Boss)
    let specialEnemyId: string | null = null;
    if (targetRoom.type === 'heavy_combat') {
      const regionEpicId = currentRegion !== undefined ? currentRegion.epicEnemyId : dungeonConfig.epicEnemyId;
      const regionEliteId = currentRegion !== undefined ? currentRegion.eliteEnemyId : dungeonConfig.eliteEnemyId;

      const epicChance = dungeonConfig.epicChance ?? 0.05;
      const eliteChance = dungeonConfig.eliteChance ?? 0.12;
      if (regionEpicId && Math.random() < epicChance) {
        specialEnemyId = regionEpicId;
      } else if (regionEliteId && Math.random() < eliteChance) {
        specialEnemyId = regionEliteId;
      }
    }

    const spawnedEnemies: Enemy[] = [];
    for (let i = 0; i < enemyCount; i++) {
      const enemyId = (i === 0 && specialEnemyId)
        ? specialEnemyId
        : pickRegularEnemy();
      const enemyDef = dataLoader.getEnemy(enemyId);
      if (enemyDef) {
        const texKey = `${enemyDef.id}-avatar`;
        const tex = this.textures.exists(texKey) ? texKey : 'wolf-avatar';
        const tile = interiorTiles[i];
        const newEnemy = this.spawnEnemyUnit(enemyDef, tile.x, tile.y, tex);
        newEnemy.roomIndex = targetRoom.id;
        spawnedEnemies.push(newEnemy);
      }
    }

    this.combatSystem.setEnemies(this.enemies);

    console.log(
      `%c[Floor Timer] ⏳ Floor timer expired! Repopulated Room #${targetRoom.id} (${targetRoom.type}) with ${spawnedEnemies.length} fresh enemies: [${spawnedEnemies.map((e) => e.entityName).join(', ')}]`,
      'color: #ef4444; font-weight: bold;'
    );

    if (this.hud) {
      this.hud.showToast(
        `⚠️ The dungeon stirs... Room ${targetRoom.id} (${targetRoom.type.replace('_', ' ')}) has been repopulated!`,
        'warn',
        4000
      );
    }

    return targetRoom;
  }

  public fastForwardFloorTimer(seconds: number = 60): void {
    this.floorTimerRemainingMs -= seconds * 1000;
    console.log(
      `[Debug] Fast-forwarded floor timer by ${seconds}s. Remaining: ${(Math.max(0, this.floorTimerRemainingMs) / 1000).toFixed(1)}s`
    );
    if (this.floorTimerRemainingMs <= 0) {
      this.repopulateRandomRoom();
      this.floorTimerRemainingMs = this.floorTimerDurationMs;
    }
    if (this.hud) {
      this.hud.updateFloorTimer(this.floorTimerRemainingMs, this.floorTimerDurationMs);
    }
  }

  public triggerFloorRespawn(): void {
    console.log('[Debug] Manually triggered floor respawn.');
    this.repopulateRandomRoom();
    this.floorTimerRemainingMs = this.floorTimerDurationMs;
    if (this.hud) {
      this.hud.updateFloorTimer(this.floorTimerRemainingMs, this.floorTimerDurationMs);
    }
  }

  public toggleDebugAutoRespawn(): boolean {
    this.debugAutoRespawnEnabled = !this.debugAutoRespawnEnabled;
    const label = this.debugAutoRespawnEnabled ? 'ON (3s Respawn)' : 'OFF (Stay Dead)';
    console.log(`%c[Debug Respawn] Per-enemy auto-respawn is now: ${label}`, 'color: #38bdf8; font-weight: bold;');
    if (this.hud) {
      this.hud.showToast(`🔄 Debug Auto-Respawn: ${label}`, this.debugAutoRespawnEnabled ? 'warn' : 'info', 2500);
      this.hud.updateDebugAutoRespawnBtn(this.debugAutoRespawnEnabled);
    }
    return this.debugAutoRespawnEnabled;
  }

  public dealDebugDamageToEnemy(amount: number = 5): boolean {
    let targetEnemy: Enemy | null = null;
    for (const member of this.party) {
      if (member.targetEntity instanceof Enemy && member.targetEntity.state !== 'dead' && member.targetEntity.state !== 'downed') {
        targetEnemy = member.targetEntity;
        break;
      }
    }
    if (!targetEnemy) {
      targetEnemy = this.enemies.find((e) => e.state !== 'dead' && e.state !== 'downed') || null;
    }

    if (targetEnemy) {
      console.log(`[Debug Damage] Dealing ${amount} debug damage to ${targetEnemy.entityName}!`);
      const wasDowned = targetEnemy.takeDamage(amount);
      if (wasDowned) {
        console.log(`[Debug Damage] ${targetEnemy.entityName} was downed by debug hit!`);
        this.onEnemyDefeated(targetEnemy);
      }
      return true;
    }
    return false;
  }

  public onEnemyDefeated(deadEnemy: Enemy): void {
    this.targetReticle.setVisible(false);
    deadEnemy.markDead();
    this.checkAndCreateCorpseGatheringNode(deadEnemy);

    if (TutorialSystem.getInstance().getCurrentStep()?.id === 'basic_combat') {
      TutorialSystem.getInstance().completeStepId('basic_combat');
      this.time.delayedCall(1000, () => {
        this.hud?.showToast('🏹 Valerie: "Enemy defeated! Genuinely cleared rooms are completely safe. Approach an Ore node or Tree and left-click to harvest."', 'info', 7000);
      });
    }

    if (this.debugAutoRespawnEnabled) {
      console.log(`[Combat] ${deadEnemy.entityName} defeated. [DEBUG AUTO-RESPAWN ACTIVE] Respawn scheduled in 3 seconds.`);
      this.time.delayedCall(3000, () => {
        if (this.debugAutoRespawnEnabled && deadEnemy.state === 'dead') {
          deadEnemy.respawn();
        }
      });
    } else {
      console.log(`[Combat] ${deadEnemy.entityName} defeated. Enemy stays dead (floor timer repopulation active).`);
    }
  }

  public defeatEnemy(enemy: Enemy): void {
    enemy.takeDamage(99999);
    this.onEnemyDefeated(enemy);
  }

  public isEnemyAnimalType(enemyId: string): boolean {
    const enemyDef = DataLoader.getInstance().getEnemy(enemyId.toLowerCase());
    return !!enemyDef?.corpseHarvest?.skinning;
  }

  public isEnemyUndeadOrSkeleton(enemyId: string): boolean {
    const id = enemyId.toLowerCase();
    return id.includes('skeleton') || id.includes('undead');
  }

  public isEnemyButcherEligible(enemyId: string): boolean {
    const enemyDef = DataLoader.getInstance().getEnemy(enemyId.toLowerCase());
    return !!enemyDef?.corpseHarvest?.butchering;
  }

  public checkAndCreateCorpseGatheringNode(deadEnemy: Enemy): GatheringNode | null {
    const gameState = GameState.getInstance();
    const enemyId = deadEnemy.enemyData.id.toLowerCase();
    const isAnimal = this.isEnemyAnimalType(enemyId);
    const isButcherEligible = this.isEnemyButcherEligible(enemyId);
    const skinningUnlocked = gameState.isSkinningUnlocked();
    const butcheringUnlocked = gameState.isButcheringUnlocked();

    // Animal type corpses (Wolf, Spider): skin first when Skinning is researched.
    // Bug TG-MJP93X: without Skinning, a corpse with meat can still be butchered directly.
    if (isAnimal) {
      if (skinningUnlocked) {
        return this.spawnCorpseGatheringNode(deadEnemy, 'skinning');
      }
      const hasMeat = !!deadEnemy.enemyData.corpseHarvest?.butchering?.item;
      if (isButcherEligible && hasMeat && butcheringUnlocked) {
        return this.spawnCorpseGatheringNode(deadEnemy, 'butchering');
      }
      console.log(`[Corpse Gathering] Animal corpse (${deadEnemy.entityName}) not harvestable: Skinning research not unlocked.`);
      return null;
    }

    // Non-animal butcher-eligible corpses (Goblin, Goblin Archer, etc.)
    if (isButcherEligible) {
      const hasMeat = !!deadEnemy.enemyData.corpseHarvest?.butchering?.item;
      if (!hasMeat) {
        console.log(`[Corpse Gathering] Corpse (${deadEnemy.entityName}) is eligible but has no meat yield defined.`);
        return null;
      }
      if (!butcheringUnlocked) {
        console.log(`[Corpse Gathering] Corpse (${deadEnemy.entityName}) not harvestable: Butchering research not unlocked.`);
        return null;
      }
      return this.spawnCorpseGatheringNode(deadEnemy, 'butchering');
    }

    return null;
  }

  public spawnCorpseGatheringNode(deadEnemy: Enemy, actionType: 'skinning' | 'butchering'): GatheringNode {
    const isSkinning = actionType === 'skinning';
    const corpseHarvest = deadEnemy.enemyData.corpseHarvest;
    const harvestDef = isSkinning ? corpseHarvest?.skinning : corpseHarvest?.butchering;

    if (!harvestDef || !harvestDef.item) {
      return null as any;
    }

    const resourceId = harvestDef.item;
    const actionVerb = isSkinning ? 'Skinning' : 'Butchering';
    const skillId = isSkinning ? 'skinning' : 'butchering';
    const color = isSkinning ? '#eab308' : '#ef4444';
    const labelText = `${deadEnemy.entityName} Corpse (${actionVerb})`;

    const nodeDef: GatheringNodeDef = {
      id: `corpse_${skillId}_${deadEnemy.enemyData.id}_${Date.now()}_${Math.random()}`,
      name: `${deadEnemy.entityName} Corpse`,
      skillId,
      resourceId,
      yieldCount: harvestDef?.count || 1,
      expGranted: harvestDef?.exp || 15,
      channelDurationMs: 2500,
      respawnTimeMs: 0,
      textureKey: deadEnemy.avatarSprite?.texture?.key || (deadEnemy.enemyData.id === 'spider' ? 'spider-avatar' : 'wolf-avatar'),
      textureDepletedKey: deadEnemy.avatarSprite?.texture?.key || (deadEnemy.enemyData.id === 'spider' ? 'spider-avatar' : 'wolf-avatar'),
      label: labelText,
      depletedLabel: 'Spent Corpse',
      color,
      actionVerb
    };

    const posX = deadEnemy.x;
    const posY = deadEnemy.y;

    const sprite = this.add.sprite(posX, posY, nodeDef.textureKey)
      .setDepth(posY - 1)
      .setAngle(90)
      .setAlpha(0.6)
      .setInteractive({ useHandCursor: true });

    const label = this.add.text(posX, posY - 18, labelText, {
      fontSize: '9px',
      color,
      fontStyle: 'bold',
      backgroundColor: 'rgba(0,0,0,0.7)',
      padding: { x: 3, y: 1 }
    }).setOrigin(0.5).setDepth(5001);

    const node: GatheringNode = {
      x: deadEnemy.gridPos.x,
      y: deadEnemy.gridPos.y,
      nodeDef,
      sprite,
      label,
      isHarvested: false,
      corpseEnemy: deadEnemy,
      isSkinned: isSkinning ? false : true,
      isButchered: false
    };

    deadEnemy.corpseNode = node;

    sprite.on('pointerdown', (_pointer: Phaser.Input.Pointer, _localX: number, _localY: number, event?: Phaser.Types.Input.EventData) => {
      if (this.isGatheringMode) return;
      if (event && event.stopPropagation) event.stopPropagation();
      const activeSelected = this.getSelectedMembers ? this.getSelectedMembers().filter(m => m.state !== 'downed' && m.state !== 'dead') : [];
      this.interactWithGatheringNode(node, activeSelected.length > 0 ? activeSelected : undefined);
    });

    this.gatheringNodes.push(node);
    console.log(`[Corpse Gathering] Spawned ${nodeDef.label} at (${node.x}, ${node.y}).`);
    return node;
  }

  public canSkinCorpse(enemy: Enemy): { canHarvest: boolean; reason?: string } {
    if (enemy.state !== 'dead') {
      return { canHarvest: false, reason: 'Enemy is still alive' };
    }
    if (!GameState.getInstance().isSkinningUnlocked()) {
      return { canHarvest: false, reason: 'Skinning research not unlocked' };
    }
    if (!this.isEnemyAnimalType(enemy.enemyData.id)) {
      return { canHarvest: false, reason: 'Enemy is not an animal (only Wolf and Spider can be skinned)' };
    }
    if (enemy.isSkinned || (enemy.corpseNode && enemy.corpseNode.isSkinned)) {
      return { canHarvest: false, reason: 'Corpse has already been skinned' };
    }
    return { canHarvest: true };
  }

  public canButcherCorpse(enemy: Enemy): { canHarvest: boolean; reason?: string } {
    if (enemy.state !== 'dead') {
      return { canHarvest: false, reason: 'Enemy is still alive' };
    }
    if (!GameState.getInstance().isButcheringUnlocked()) {
      return { canHarvest: false, reason: 'Butchering research not unlocked' };
    }
    if (this.isEnemyUndeadOrSkeleton(enemy.enemyData.id)) {
      return { canHarvest: false, reason: 'Cannot butcher undead or skeletal remains' };
    }
    // Ordering gate: an animal-type corpse must be skinned first, but only once Skinning is researched (TG-MJP93X).
    if (GameState.getInstance().isSkinningUnlocked() && this.isEnemyAnimalType(enemy.enemyData.id) && !enemy.isSkinned && (!enemy.corpseNode || !enemy.corpseNode.isSkinned)) {
      return { canHarvest: false, reason: 'Must skin corpse before butchering' };
    }
    if (enemy.isButchered || (enemy.corpseNode && enemy.corpseNode.isButchered)) {
      return { canHarvest: false, reason: 'Corpse has already been butchered' };
    }
    return { canHarvest: true };
  }

  public attemptSkinCorpse(enemy: Enemy, actor?: Player): { success: boolean; reason?: string } {
    const check = this.canSkinCorpse(enemy);
    if (!check.canHarvest) {
      if (this.hud) {
        this.hud.showToast(`⚠️ Cannot skin: ${check.reason}`, 'warn', 2500);
      }
      return { success: false, reason: check.reason };
    }

    let node = enemy.corpseNode;
    if (!node || node.isHarvested) {
      node = this.spawnCorpseGatheringNode(enemy, 'skinning');
    }

    const resolvedActor = actor || (this.getSelectedMembers ? this.getSelectedMembers().find(m => m.state !== 'downed' && m.state !== 'dead') : undefined) || this.player;
    this.interactWithGatheringNode(node, resolvedActor);
    return { success: true };
  }

  public attemptButcherCorpse(enemy: Enemy, actor?: Player): { success: boolean; reason?: string } {
    const check = this.canButcherCorpse(enemy);
    if (!check.canHarvest) {
      if (this.hud) {
        this.hud.showToast(`⚠️ Cannot butcher: ${check.reason}`, 'warn', 2500);
      }
      return { success: false, reason: check.reason };
    }

    let node = enemy.corpseNode;
    if (!node || node.nodeDef.skillId !== 'butchering' || node.isHarvested) {
      node = this.spawnCorpseGatheringNode(enemy, 'butchering');
    }

    const resolvedActor = actor || (this.getSelectedMembers ? this.getSelectedMembers().find(m => m.state !== 'downed' && m.state !== 'dead') : undefined) || this.player;
    this.interactWithGatheringNode(node, resolvedActor);
    return { success: true };
  }

  public spawnEnemyUnit(enemyData: EnemyDef, x: number, y: number, textureKey: string, customName?: string): Enemy {
    const enemy = new Enemy(this, x, y, enemyData, textureKey, this.tileSize);
    if (customName) enemy.entityName = customName;
    this.enemies.push(enemy);
    enemy.on('pointerdown', (_pointer: Phaser.Input.Pointer, _localX: number, _localY: number, event?: Phaser.Types.Input.EventData) => {
      if (this.isGatheringMode) return;
      if (event && event.stopPropagation) event.stopPropagation();
      if (enemy.state === 'dead') {
        if (enemy.corpseNode && !enemy.corpseNode.isHarvested) {
          const activeSelected = this.getSelectedMembers ? this.getSelectedMembers().filter(m => m.state !== 'downed' && m.state !== 'dead') : [];
          this.interactWithGatheringNode(enemy.corpseNode, activeSelected.length > 0 ? activeSelected : undefined);
        }
        return;
      }
      const activeSelected = this.getSelectedMembers ? this.getSelectedMembers().filter(m => m.state !== 'downed' && m.state !== 'dead') : [];
      if (activeSelected.length > 0) {
        for (const m of activeSelected) {
          this.cancelGatherChannel(m);
        }
        this.engageEnemy(enemy, activeSelected);
      } else {
        this.engageEnemy(enemy);
      }
    });
    return enemy;
  }

  // --- UNIVERSAL GATHERING SYSTEM: FORAGING, WOODCUTTING & MINING (Milestone 17) ---

  public spawnGatheringNode(x: number, y: number, nodeTypeId: string = 'foraging_bush'): GatheringNode {
    const dataLoader = DataLoader.getInstance();
    const config = dataLoader.getGatheringNodesConfig();
    const nodeDef: GatheringNodeDef = config?.nodes?.[nodeTypeId] || dataLoader.getGatheringNode(nodeTypeId) || {
      id: nodeTypeId,
      name: nodeTypeId.includes('tree') ? 'Tree' : nodeTypeId.includes('rock') ? 'Rock Vein' : nodeTypeId.includes('dig') ? 'Dig Spot' : nodeTypeId.includes('vegetable') ? 'Wild Vegetable' : nodeTypeId.includes('fish') ? 'Fishing Spot' : 'Wild Herbs',
      skillId: nodeTypeId.includes('tree') ? 'woodcutting' : nodeTypeId.includes('rock') ? 'mining' : nodeTypeId.includes('dig') ? 'digging' : nodeTypeId.includes('vegetable') ? 'gardening' : nodeTypeId.includes('fish') ? 'fishing' : 'foraging',
      resourceId: nodeTypeId.includes('tree') ? 'wood' : nodeTypeId.includes('rock') ? 'ore' : nodeTypeId.includes('dig') ? 'dirt' : nodeTypeId.includes('vegetable') ? 'carrot' : nodeTypeId.includes('fish') ? 'river_carp' : 'wild_herbs',
      yieldCount: nodeTypeId.includes('tree') ? 2 : 1,
      expGranted: 15,
      channelDurationMs: 2500,
      respawnTimeMs: 15000,
      textureKey: nodeTypeId.includes('tree') ? 'woodcutting-tree' : nodeTypeId.includes('rock') ? 'mining-rock' : nodeTypeId.includes('dig') ? 'dig-spot' : nodeTypeId.includes('vegetable') ? 'vegetable-node' : nodeTypeId.includes('fish') ? 'fishing-spot' : 'foraging-bush',
      textureDepletedKey: nodeTypeId.includes('tree') ? 'woodcutting-tree-depleted' : nodeTypeId.includes('rock') ? 'mining-rock-depleted' : nodeTypeId.includes('dig') ? 'dig-spot-depleted' : nodeTypeId.includes('vegetable') ? 'vegetable-node-depleted' : nodeTypeId.includes('fish') ? 'fishing-spot-depleted' : 'foraging-bush-depleted',
      label: nodeTypeId.includes('tree') ? 'Tree' : nodeTypeId.includes('rock') ? 'Rock Vein' : nodeTypeId.includes('dig') ? 'Dig Spot' : nodeTypeId.includes('vegetable') ? 'Wild Vegetable' : nodeTypeId.includes('fish') ? 'Fishing Spot' : 'Wild Herbs',
      depletedLabel: nodeTypeId.includes('tree') ? 'Stump' : nodeTypeId.includes('rock') ? 'Depleted' : nodeTypeId.includes('dig') ? 'Excavated' : nodeTypeId.includes('vegetable') ? 'Harvested' : nodeTypeId.includes('fish') ? 'Fished Out' : 'Stripped',
      color: nodeTypeId.includes('tree') ? '#f59e0b' : nodeTypeId.includes('rock') ? '#94a3b8' : nodeTypeId.includes('dig') ? '#b45309' : nodeTypeId.includes('vegetable') ? '#22c55e' : nodeTypeId.includes('fish') ? '#38bdf8' : '#34d399',
      actionVerb: nodeTypeId.includes('tree') ? 'Logging' : nodeTypeId.includes('rock') ? 'Mining' : nodeTypeId.includes('dig') ? 'Digging' : nodeTypeId.includes('vegetable') ? 'Gardening' : nodeTypeId.includes('fish') ? 'Fishing' : 'Foraging'
    };

    const posX = x * this.tileSize + this.tileSize / 2;
    const posY = y * this.tileSize + this.tileSize / 2;

    const sprite = this.add.sprite(posX, posY, nodeDef.textureKey)
      .setDepth(posY - 2)
      .setInteractive({ useHandCursor: true });

    const label = this.add.text(posX, posY - 16, nodeDef.label, {
      fontSize: '10px',
      color: nodeDef.color,
      fontStyle: 'bold',
      backgroundColor: 'rgba(0,0,0,0.6)',
      padding: { x: 3, y: 1 }
    }).setOrigin(0.5).setDepth(5000);

    const node: GatheringNode = {
      x,
      y,
      nodeDef,
      sprite,
      label,
      isHarvested: false
    };

    sprite.on('pointerdown', (_pointer: Phaser.Input.Pointer, _localX: number, _localY: number, event?: Phaser.Types.Input.EventData) => {
      if (this.isGatheringMode) return;
      if (event && event.stopPropagation) event.stopPropagation();
      const activeSelected = this.getSelectedMembers ? this.getSelectedMembers().filter(m => m.state !== 'downed' && m.state !== 'dead') : [];
      this.interactWithGatheringNode(node, activeSelected.length > 0 ? activeSelected : undefined);
    });

    this.gatheringNodes.push(node);
    return node;
  }

  public spawnForagingBush(x: number, y: number): GatheringNode {
    return this.spawnGatheringNode(x, y, 'foraging_bush');
  }

  /**
   * Generic check for whether a character can interact with a gathering node.
   * Evaluates depletion, living state, and data-driven requiredToolItemId prerequisite.
   * (Zero skill-name or skillId special casing).
   */
  public canInteractWithGatheringNode(node: GatheringNode, character: Player): { canInteract: boolean; reason?: string } {
    if (node.isHarvested) {
      return { canInteract: false, reason: `${node.nodeDef.name} is depleted` };
    }
    if (character.state === 'downed' || character.state === 'dead') {
      return { canInteract: false, reason: `${character.entityName} is incapacitated` };
    }
    if (node.nodeDef.requiredToolItemId && character.getItemCount(node.nodeDef.requiredToolItemId) <= 0) {
      const toolDef = DataLoader.getInstance().getItem(node.nodeDef.requiredToolItemId);
      const toolName = toolDef?.name || node.nodeDef.requiredToolItemId;
      return { canInteract: false, reason: `${character.entityName} must carry a ${toolName}` };
    }
    return { canInteract: true };
  }

  public interactWithGatheringNode(node: GatheringNode, character?: Player | Player[]): void {
    if (node.isHarvested) {
      this.hud?.showToast(`🌿 ${node.nodeDef.name} is depleted. Stays depleted for remainder of visit.`, 'info', 2000);
      return;
    }

    const candidateActors: Player[] = character
      ? (Array.isArray(character)
          ? character.filter(m => m.state !== 'downed' && m.state !== 'dead')
          : (character.state !== 'downed' && character.state !== 'dead' ? [character] : []))
      : (this.getSelectedMembers ? this.getSelectedMembers().filter(m => m.state !== 'downed' && m.state !== 'dead') : []);

    if (candidateActors.length === 0) {
      if (this.player && this.player.state !== 'downed' && this.player.state !== 'dead') {
        candidateActors.push(this.player);
      } else {
        return;
      }
    }

    // Generic per-character tool requirement enforcement
    const eligibleActors = candidateActors.filter(m => this.canInteractWithGatheringNode(node, m).canInteract);
    if (eligibleActors.length === 0) {
      const primary = candidateActors[0];
      const check = this.canInteractWithGatheringNode(node, primary);
      this.hud?.showToast(`⚠️ ${check.reason || 'Cannot interact with gathering node'}`, 'warn', 2500);
      return;
    }

    const resolvedActors = eligibleActors;

    // Cancel existing gather channels and clear targets ONLY for resolvedActors
    for (const actor of resolvedActors) {
      this.cancelGatherChannel(actor);
      actor.clearTarget();
    }
    if (!this.party.some(m => m.targetEntity !== null)) {
      this.targetReticle?.setVisible(false);
    }

    // Manual single-click override: Release node from background gathering queue and conflicting worker assignments
    const qIdx = this.gatheringQueue.indexOf(node);
    if (qIdx !== -1) {
      this.gatheringQueue.splice(qIdx, 1);
    }
    for (const [worker, assignedNode] of Array.from(this.gatheringWorkerNodeAssignments.entries())) {
      if (assignedNode === node && !resolvedActors.includes(worker)) {
        this.gatheringWorkerNodeAssignments.delete(worker);
        worker.claimedDestination = null;
        if (worker.state === 'moving') {
          worker.stopMovement();
        }
        if (this.activeGatherChannels.has(worker)) {
          this.cancelGatherChannel(worker);
        }
      }
    }

    const claimed = new Set<string>();

    // Pre-reserve unselected living members' current tiles and claimed destinations so moving members do not collide
    for (const other of this.party) {
      if (!resolvedActors.includes(other) && other.state !== 'dead') {
        claimed.add(`${other.gridPos.x},${other.gridPos.y}`);
        if (other.claimedDestination) {
          claimed.add(`${other.claimedDestination.x},${other.claimedDestination.y}`);
        }
      }
    }

    const primaryGatherer = resolvedActors[0];
    const dist = Math.hypot(primaryGatherer.gridPos.x - node.x, primaryGatherer.gridPos.y - node.y);

    if (dist <= 1.5) {
      // Adjacent: start universal channel immediately
      this.startGatherChannel(primaryGatherer, node);
    } else {
      // Find open adjacent tile to node and move there, then channel
      const adjTiles = [
        { x: node.x + 1, y: node.y },
        { x: node.x - 1, y: node.y },
        { x: node.x, y: node.y + 1 },
        { x: node.x, y: node.y - 1 },
        { x: node.x + 1, y: node.y + 1 },
        { x: node.x - 1, y: node.y + 1 },
        { x: node.x + 1, y: node.y - 1 },
        { x: node.x - 1, y: node.y - 1 }
      ].filter(t => t.x > 0 && t.x < this.mapWidth - 1 && t.y > 0 && t.y < this.mapHeight - 1 && this.gridMatrix[t.y]?.[t.x] === 0 && !claimed.has(`${t.x},${t.y}`) && !this.gatheringNodes.some(other => !other.isHarvested && other !== node && other.x === t.x && other.y === t.y));

      adjTiles.sort((a, b) => Math.hypot(a.x - primaryGatherer.gridPos.x, a.y - primaryGatherer.gridPos.y) - Math.hypot(b.x - primaryGatherer.gridPos.x, b.y - primaryGatherer.gridPos.y));

      let targetTile = adjTiles[0];
      if (!targetTile) {
        targetTile = this.findNearestOpenTileForPartyMove({ x: node.x, y: node.y }, primaryGatherer.gridPos, claimed, primaryGatherer);
      }

      if (targetTile) {
        claimed.add(`${targetTile.x},${targetTile.y}`);
        primaryGatherer.claimedDestination = { ...targetTile };

        const unitObs = this.getPartyUnitObstacles(primaryGatherer);
        this.pathfinder.findPath(primaryGatherer.gridPos, targetTile, unitObs).then(async (path) => {
          let resolvedPath = path;
          if (resolvedPath.length === 0) {
            // Bottleneck fallback: living enemies in distant rooms/corridors should not prevent gathering movement
            resolvedPath = await this.pathfinder.findPath(primaryGatherer.gridPos, targetTile, { soft: unitObs.soft, hard: [] });
            if (resolvedPath.length === 0) {
              resolvedPath = await this.pathfinder.findPath(primaryGatherer.gridPos, targetTile);
            }
          }
          if (resolvedPath.length > 0) {
            primaryGatherer.followPath(resolvedPath, () => {
              if (Math.hypot(primaryGatherer.gridPos.x - node.x, primaryGatherer.gridPos.y - node.y) <= 1.5) {
                this.startGatherChannel(primaryGatherer, node);
              }
            });
            const oldTimer = this.gatheringArrivalTimers.get(primaryGatherer);
            if (oldTimer) {
              oldTimer.remove();
              this.gatheringArrivalTimers.delete(primaryGatherer);
            }
            const checkArrival = this.time.addEvent({
              delay: 150,
              loop: true,
              callback: () => {
                if (Math.hypot(primaryGatherer.gridPos.x - node.x, primaryGatherer.gridPos.y - node.y) <= 1.5) {
                  checkArrival.remove();
                  this.gatheringArrivalTimers.delete(primaryGatherer);
                  this.startGatherChannel(primaryGatherer, node);
                } else if (!primaryGatherer.isMoving() && primaryGatherer.state !== 'moving') {
                  checkArrival.remove();
                  this.gatheringArrivalTimers.delete(primaryGatherer);
                }
              }
            });
            this.gatheringArrivalTimers.set(primaryGatherer, checkArrival);

            // Escort companions follow the gatherer's shared path in convoy and spread into formation around the node upon arrival
            if (resolvedActors.length > 1) {
              const formationOffsets = [
                { x: 0, y: 0 },
                { x: 1, y: 0 },
                { x: 0, y: 1 },
                { x: 1, y: 1 }
              ];
              const anchorTile = targetTile;
              for (let i = 1; i < resolvedActors.length; i++) {
                const companion = resolvedActors[i];
                const offset = formationOffsets[i] || { x: i % 2, y: Math.floor(i / 2) };
                const idealPos: GridPos = { x: anchorTile.x + offset.x, y: anchorTile.y + offset.y };
                const compDest = this.findNearestOpenTileForPartyMove(idealPos, companion.gridPos, claimed, companion);
                claimed.add(`${compDest.x},${compDest.y}`);
                companion.claimedDestination = { ...compDest };
                this.pathfinder.findPath(companion.gridPos, compDest, unitObs).then((cPath) => {
                  if (cPath.length > 0) {
                    companion.followPath(cPath, undefined, compDest);
                  } else {
                    companion.claimedDestination = null;
                  }
                });
              }
            }
          } else {
            primaryGatherer.claimedDestination = null;
            for (let i = 1; i < resolvedActors.length; i++) {
              resolvedActors[i].claimedDestination = null;
            }
            this.hud?.showToast(`⚠️ Cannot reach ${node.nodeDef.name} - path is blocked.`, 'warn', 2500);
          }
        });
      }
    }
  }

  public interactWithBush(bush: ForagingBush): void {
    this.interactWithGatheringNode(bush);
  }

  // Milestone — Water Terrain Generation: Adjacent-Tile Interaction & Queries
  public isWater(x: number, y: number): boolean {
    return this.gridMatrix[y]?.[x] === 2;
  }

  public getWaterTiles(): GridPos[] {
    return this.dungeon?.waterTiles || [];
  }

  public interactWithWater(waterTile: GridPos, character?: Player | Player[]): void {
    const activeSelected: Player[] = character
      ? (Array.isArray(character)
          ? character.filter(m => m.state !== 'downed' && m.state !== 'dead')
          : (character.state !== 'downed' && character.state !== 'dead' ? [character] : []))
      : (this.getSelectedMembers ? this.getSelectedMembers().filter(m => m.state !== 'downed' && m.state !== 'dead') : []);

    if (activeSelected.length === 0) return;

    // Milestone — Fishing: Check if an active (unharvested) fishing spot exists at this water tile
    const activeFishingSpot = this.gatheringNodes.find(
      n => !n.isHarvested && n.nodeDef.skillId === 'fishing' && n.x === waterTile.x && n.y === waterTile.y
    );
    if (activeFishingSpot) {
      this.interactWithGatheringNode(activeFishingSpot, activeSelected);
      return;
    }

    for (const member of activeSelected) {
      this.cancelGatherChannel(member);
      this.cancelReviveChannel(member);
      member.clearTarget();
    }

    if (!this.party.some(m => m.targetEntity !== null)) {
      this.targetReticle.setVisible(false);
    }

    // Find open adjacent walkable tiles around the water tile
    const candidateAdj = [
      { x: waterTile.x + 1, y: waterTile.y },
      { x: waterTile.x - 1, y: waterTile.y },
      { x: waterTile.x, y: waterTile.y + 1 },
      { x: waterTile.x, y: waterTile.y - 1 },
      { x: waterTile.x + 1, y: waterTile.y + 1 },
      { x: waterTile.x - 1, y: waterTile.y + 1 },
      { x: waterTile.x + 1, y: waterTile.y - 1 },
      { x: waterTile.x - 1, y: waterTile.y - 1 }
    ].filter(t =>
      t.x > 0 && t.x < this.mapWidth - 1 &&
      t.y > 0 && t.y < this.mapHeight - 1 &&
      this.gridMatrix[t.y]?.[t.x] === 0
    );

    if (candidateAdj.length === 0) {
      this.hud?.showToast('The water cannot be approached safely.', 'warn', 2000);
      return;
    }

    const leader = activeSelected[0];
    candidateAdj.sort((a, b) =>
      Math.hypot(a.x - leader.gridPos.x, a.y - leader.gridPos.y) -
      Math.hypot(b.x - leader.gridPos.x, b.y - leader.gridPos.y)
    );

    const targetDest = candidateAdj[0];
    const claimed = new Set<string>();
    for (const other of this.party) {
      if (!activeSelected.includes(other) && other.state !== 'dead') {
        claimed.add(`${other.gridPos.x},${other.gridPos.y}`);
        if (other.claimedDestination) {
          claimed.add(`${other.claimedDestination.x},${other.claimedDestination.y}`);
        }
      }
    }

    this.executePartyConvoyMovement(activeSelected, targetDest.x, targetDest.y, claimed);
    this.hud?.showToast('The water here looks too deep to cross.', 'info', 2500);
  }

  /**
   * Milestone — Fishing: Automatically populates fishing spots onto procedural water terrain.
   * Every room with water pools receives interactive fishing spot nodes situated on water tiles.
   */
  public spawnWaterFishingSpots(): GatheringNode[] {
    const spawned: GatheringNode[] = [];
    if (!GameState.getInstance().isFishingUnlocked()) return spawned;
    if (!this.dungeon?.waterTiles || this.dungeon.waterTiles.length === 0) return spawned;

    for (let rIdx = 0; rIdx < this.dungeon.rooms.length; rIdx++) {
      const room = this.dungeon.rooms[rIdx];
      const roomWater = this.dungeon.waterTiles.filter(
        t => t.x >= room.x && t.x < room.x + room.width && t.y >= room.y && t.y < room.y + room.height
      );
      if (roomWater.length === 0) continue;

      // Filter water tiles with at least one adjacent walkable floor tile
      const validFishingTiles = roomWater.filter(t => {
        const adjs = [
          { x: t.x + 1, y: t.y }, { x: t.x - 1, y: t.y },
          { x: t.x, y: t.y + 1 }, { x: t.x, y: t.y - 1 },
          { x: t.x + 1, y: t.y + 1 }, { x: t.x - 1, y: t.y + 1 },
          { x: t.x + 1, y: t.y - 1 }, { x: t.x - 1, y: t.y - 1 }
        ];
        return adjs.some(a =>
          a.x > 0 && a.x < this.mapWidth - 1 &&
          a.y > 0 && a.y < this.mapHeight - 1 &&
          this.gridMatrix[a.y]?.[a.x] === 0
        );
      });

      if (validFishingTiles.length === 0) continue;

      // Spawn 1 spot for pools with 2-3 tiles, 2 spots for larger pools >= 4 tiles
      const countToSpawn = Math.min(validFishingTiles.length, roomWater.length >= 4 ? 2 : 1);
      for (let i = 0; i < countToSpawn; i++) {
        const step = Math.floor(validFishingTiles.length / countToSpawn);
        const tile = validFishingTiles[Math.min(i * step, validFishingTiles.length - 1)];
        if (!this.gatheringNodes.some(n => n.x === tile.x && n.y === tile.y)) {
          const node = this.spawnGatheringNode(tile.x, tile.y, 'fishing_spot');
          spawned.push(node);
        }
      }
    }
    return spawned;
  }

  public startGatherChannel(character: Player, node: GatheringNode): boolean {
    const check = this.canInteractWithGatheringNode(node, character);
    if (!check.canInteract) {
      return false;
    }

    // Cancel any existing channel container
    const existingChannel = this.activeGatherChannels.get(character);
    if (existingChannel) {
      existingChannel.barContainer.destroy();
      this.activeGatherChannels.delete(character);
    }

    // Halt movement and combat targets
    character.state = 'channeling';
    character.claimedDestination = null;
    character.clearTarget();

    const durationMs = node.nodeDef.channelDurationMs || 2500;

    // Visual Progress Bar Container positioned above character
    const posX = character.x;
    const posY = character.y - 28;
    const barContainer = this.add.container(posX, posY).setDepth(10001);

    const barBg = this.add.graphics();
    barBg.fillStyle(0x111827, 0.85);
    barBg.fillRect(-18, -3, 36, 6);
    barBg.lineStyle(1, 0x374151, 1);
    barBg.strokeRect(-18, -3, 36, 6);

    const barFill = this.add.graphics();

    const labelText = this.add.text(0, -12, `${node.nodeDef.actionVerb}... 0%`, {
      fontSize: '9px',
      fontStyle: 'bold',
      color: node.nodeDef.color || '#34d399',
      backgroundColor: 'rgba(0,0,0,0.7)',
      padding: { x: 3, y: 1 }
    }).setOrigin(0.5);

    barContainer.add([barBg, barFill, labelText]);

    const channel: ActiveGatherChannel = {
      character,
      node,
      durationMs,
      elapsedMs: 0,
      barContainer,
      barBg,
      barFill,
      labelText
    };

    this.activeGatherChannels.set(character, channel);
    console.log(`[Gathering] ⛏️ ${character.entityName} started channeling ${node.nodeDef.name} (${durationMs}ms)...`);
    return true;
  }

  public completeGatherChannel(character: Player, channel: ActiveGatherChannel): void {
    const timer = this.gatheringArrivalTimers.get(character);
    if (timer) {
      timer.remove();
      this.gatheringArrivalTimers.delete(character);
    }
    channel.barContainer.destroy();
    this.activeGatherChannels.delete(character);

    if (character.state === 'channeling') {
      character.state = 'idle';
    }

    // Edge case 1: Tool was removed mid-channel (e.g. inventory transfer)
    if (channel.node.nodeDef.requiredToolItemId && character.getItemCount(channel.node.nodeDef.requiredToolItemId) <= 0) {
      const toolDef = DataLoader.getInstance().getItem(channel.node.nodeDef.requiredToolItemId);
      const toolName = toolDef?.name || channel.node.nodeDef.requiredToolItemId;
      this.hud?.showToast(`⚠️ Gathering interrupted: ${character.entityName} no longer carries a ${toolName}!`, 'warn', 2500);
      console.warn(`[Gathering] Channel cancelled: ${character.entityName} lost required tool ${channel.node.nodeDef.requiredToolItemId} mid-channel.`);
      if (this.gatheringWorkerNodeAssignments.has(character)) {
        this.gatheringWorkerNodeAssignments.delete(character);
        if (!channel.node.isHarvested && !this.gatheringQueue.includes(channel.node)) {
          this.gatheringQueue.push(channel.node);
        }
        this.processGatheringQueue();
      }
      return;
    }

    const isFromQueue = this.gatheringWorkerNodeAssignments.has(character);
    this.harvestGatheringNode(channel.node, character, undefined, isFromQueue);

    // Milestone 26: Advance Gathering Queue
    if (this.gatheringWorkerNodeAssignments.has(character)) {
      this.gatheringWorkerNodeAssignments.delete(character);

      // Filter remaining unharvested nodes in queue
      const remainingUnclaimed = this.gatheringQueue.filter(n => !n.isHarvested);
      if (remainingUnclaimed.length > 0) {
        this.processGatheringQueue();
      } else if (this.gatheringWorkerNodeAssignments.size === 0) {
        console.log('[Gathering Queue] All nodes harvested! Workers hold position.');
        this.hud?.showToast('🌿 Gathering queue complete!', 'success', 2500);
        if (this.isGatheringMode) {
          this.toggleGatheringMode(false);
        }
      }
      // Section 11.2a: Once the queue is exhausted, members remain wherever they last gathered
      // rather than auto-returning to formation. (character remains idle at current position)
    }
  }

  public harvestGatheringNode(node: GatheringNode, character: Player = this.player, lootRollFn?: () => number, isFromQueue: boolean = false, cookingLootRollFn?: () => number, luckRngFn?: () => number): void {
    if (node.isHarvested) return;

    node.isHarvested = true;
    node.sprite.setTexture(node.nodeDef.textureDepletedKey);
    node.label.setText(node.nodeDef.depletedLabel);
    node.label.setColor('#9ca3af');

    const yieldCount = node.nodeDef.yieldCount || 1;
    const expGranted = node.nodeDef.expGranted || 15;

    let awardedResourceId = node.nodeDef.resourceId;
    let awardedItemName = node.nodeDef.name;
    let awardedCount = yieldCount;


    // Regional vegetable node harvest tables
    if (node.nodeDef.id === 'vegetable_node' || node.nodeDef.resourceId === 'carrot') {
      const currentFloor = GameState.getInstance().getDungeonFloorCount() || 1;
      const region = DataLoader.getInstance().getRegionForFloor(currentFloor);
      const dataLoader = DataLoader.getInstance();
      const nodeDef = node.nodeDef.regionTables ? node.nodeDef : dataLoader.getGatheringNode('vegetable_node');
      const regionTables = nodeDef?.regionTables;
      const vegTable = regionTables?.[region.id] || regionTables?.['crypts'] || [
        { item: 'carrot', weight: 30 },
        { item: 'potato', weight: 25 },
        { item: 'onion', weight: 25 },
        { item: 'garlic', weight: 20 }
      ];

      const totalVegWeight = vegTable.reduce((sum: number, e: { weight: number }) => sum + e.weight, 0);
      const rollVal = (lootRollFn ? lootRollFn() : Math.random()) * totalVegWeight;
      let acc = 0;
      let selectedVeg = vegTable[0].item;
      for (const entry of vegTable) {
        acc += entry.weight;
        if (rollVal <= acc) {
          selectedVeg = entry.item;
          break;
        }
      }
      awardedResourceId = selectedVeg;
      awardedItemName = DataLoader.getInstance().getItem(selectedVeg)?.name || selectedVeg.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      awardedCount = yieldCount;
    }

    // Butchering Premium Cut Roll (Section 2.1: 10% chance)
    if (node.nodeDef.actionVerb === 'Butchering' && node.corpseEnemy) {
      const butchDef = node.corpseEnemy.enemyData?.corpseHarvest?.butchering;
      if (butchDef?.premiumItem && butchDef.premiumChance) {
        const premRoll = lootRollFn ? lootRollFn() : Math.random();
        if (premRoll < butchDef.premiumChance) {
          awardedResourceId = butchDef.premiumItem;
          awardedItemName = DataLoader.getInstance().getItem(awardedResourceId)?.name || butchDef.premiumItem.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
        }
      }
    }
    if (node.nodeDef.lootTable && node.nodeDef.lootTable.length > 0 && node.nodeDef.id !== 'vegetable_node') {
      const totalWeight = node.nodeDef.lootTable.reduce((sum, e) => sum + (e.weight ?? 1), 0);
      const rollVal = (lootRollFn ? lootRollFn() : Math.random()) * totalWeight;
      let acc = 0;
      let selected = node.nodeDef.lootTable[0];
      for (const entry of node.nodeDef.lootTable) {
        acc += (entry.weight ?? 1);
        if (rollVal <= acc) {
          selected = entry;
          break;
        }
      }
      awardedResourceId = selected.itemId || selected.resourceId || node.nodeDef.resourceId;
      awardedItemName = selected.name || awardedResourceId.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
      awardedCount = selected.count ?? (selected.yieldCount ?? yieldCount);
    }

    let bonusDrop: { resourceId: string; itemName: string; count: number } | null = null;

    // Luck Proc & Fortune Trigger on gathering harvest
    const lRng = luckRngFn || (this as any).luckRng || Math.random;
    if (character && character.progression) {
      const luckDef = HiddenSkillSystem.getInstance().getSkillDef('luck');
      if (luckDef) {
        const res = HiddenSkillSystem.getInstance().rollProc(luckDef, { inCombat: false }, character.progression, lRng);
        if (res.procced) {
          const luckCfg = DataLoader.getInstance().getLuckConfig();
          if (lRng() < (luckCfg.fortuneTriggerChance ?? 0.05)) {
            character.progression.recordTrigger('Fortune Trigger', 1);
            if (character.progression.isClassUnlocked('lady_fortune')) {
              character.progression.addClassExp('lady_fortune', luckCfg.ladyFortuneExpPerFortuneTrigger ?? 50);
            }
            awardedCount += 1;
            const msg = `✨ Fortune smiles on ${character.entityName}!`;
            this.createFloatingText(character.x, character.y - 40, msg, '#facc15');
            this.hud?.showToast(msg, 'success', 3500);
            if (character.progression.isClassUnlocked('lady_fortune') && character.progression.getClassLevel('lady_fortune') >= 40) {
              const party = (character as any).getPartyMembers?.() || [character];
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

    if (node.nodeDef.skillId === 'digging') {
      const perks = CraftingSystem.getCrafterPerks(character, 'digging');
      if (perks.bonusYieldChance > 0) {
        const perkRoll = lootRollFn ? lootRollFn() : Math.random();
        if (perkRoll < perks.bonusYieldChance / 100) {
          // Extra roll of its drop
          if (node.nodeDef.lootTable && node.nodeDef.lootTable.length > 0) {
            const totalWeight = node.nodeDef.lootTable.reduce((sum, e) => sum + (e.weight ?? 1), 0);
            const rollVal = (lootRollFn ? lootRollFn() : Math.random()) * totalWeight;
            let acc = 0;
            let selected = node.nodeDef.lootTable[0];
            for (const entry of node.nodeDef.lootTable) {
              acc += (entry.weight ?? 1);
              if (rollVal <= acc) {
                selected = entry;
                break;
              }
            }
            const bonusId = selected.itemId || selected.resourceId || node.nodeDef.resourceId;
            const bonusName = selected.name || bonusId.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
            const bonusCount = selected.count ?? (selected.yieldCount ?? yieldCount);
            bonusDrop = { resourceId: bonusId, itemName: bonusName, count: bonusCount };
          } else if (awardedResourceId) {
            bonusDrop = { resourceId: awardedResourceId, itemName: awardedItemName, count: yieldCount };
          }
        }
      }
      if (character.progression.isClassUnlocked('excavator')) {
        character.progression.addClassExp('excavator', expGranted);
      }
    } else if (node.nodeDef.skillId === 'fishing') {
      const perks = CraftingSystem.getCrafterPerks(character, 'fishing');
      if (perks.bonusYieldChance > 0) {
        const perkRoll = lootRollFn ? lootRollFn() : Math.random();
        if (perkRoll < perks.bonusYieldChance / 100) {
          awardedCount += 1;
        }
      }
      if (character.progression.isClassUnlocked('angler')) {
        character.progression.addClassExp('angler', expGranted);
      }
    }

    // Change 1: Data-driven bonus loot perk extra draw & bonus class EXP
    const { bonusDrop: perkBonusDrop, classExpGrants } = rollNodeBonuses(
      node.nodeDef,
      character,
      lootRollFn || Math.random
    );
    for (const grant of classExpGrants) {
      character.progression.addClassExp(grant.classId, grant.amount);
    }

    // Grant resources exclusively to character personal inventory during runs (Milestone Item Flow Unification)
    if (awardedResourceId && awardedResourceId !== '') {
      const wasEncumbered = character.isEncumbered;
      character.addItem(awardedResourceId, awardedCount);
      if (bonusDrop) {
        character.addItem(bonusDrop.resourceId, bonusDrop.count);
      }
      if (perkBonusDrop) {
        character.addItem(perkBonusDrop.resourceId, perkBonusDrop.count);
      }
      if (!wasEncumbered && character.isEncumbered) {
        this.hud?.showToast(`⚠️ ${character.entityName} is ENCUMBERED (-80% Movement Speed)!`, 'warn', 3000);
      }

      if (isFromQueue && TutorialSystem.getInstance().getCurrentStep()?.id === 'safe_gathering') {
        TutorialSystem.getInstance().completeStepId('safe_gathering');
        this.time.delayedCall(1000, () => {
          this.hud?.showToast('🏹 Valerie: "Great harvest! Monster kills and discoveries earn Research Points (RP), while nodes yield crafting materials. When you are ready, use the portal or Escape Stone [T] to return to base."', 'info', 7500);
        });
      }
    }


    // Vegetable Node Seed Bonus Gated at Gardening Level 1 (awards harvested vegetable's seed)
    let bonusSeeds = 0;
    let bonusSeedItem = 'seeds';
    if (node.nodeDef.id === 'vegetable_node' || node.nodeDef.skillId === 'gardening') {
      const gardeningLevel = character.progression.getProficiencyLevel('gardening');
      if (gardeningLevel >= 1) {
        const seedRoll = lootRollFn ? lootRollFn() : Math.random();
        if (seedRoll < 0.5) {
          bonusSeeds = 1;
          const cropsConfig = DataLoader.getInstance().getCropsConfig();
          if (cropsConfig?.crops) {
            for (const [sId, cDef] of Object.entries(cropsConfig.crops) as [string, any][]) {
              if (cDef.produceId === awardedResourceId) {
                bonusSeedItem = sId;
                break;
              }
            }
          }
          character.addItem(bonusSeedItem, 1);
        }
      }
    }

    // Herbs & Spices Extra Rolls (Section 2.4)
    let extraHerbName: string | null = null;
    let saffronName: string | null = null;
    let cinnamonName: string | null = null;

    const cookingConfig = DataLoader.getInstance().getCookingConfig();
    const cookRng = cookingLootRollFn || this.cookingLootRng || Math.random;

    if (node.nodeDef.skillId === 'foraging') {
      // 8% herb roll (thyme 40, rosemary 35, sage 25)
      const herbRoll = cookRng();
      if (herbRoll < cookingConfig.herbRollChance) {
        const subRoll = cookRng() * 100;
        const herbId = subRoll < 40 ? 'thyme' : subRoll < 75 ? 'rosemary' : 'sage';
        character.addItem(herbId, 1);
        extraHerbName = DataLoader.getInstance().getItem(herbId)?.name || herbId;
      }
      // 1% saffron roll (separate roll)
      const saffronRoll = cookRng();
      if (saffronRoll < cookingConfig.saffronRollChance) {
        character.addItem('saffron', 1);
        saffronName = 'Saffron';
      }
    }

    if (node.nodeDef.skillId === 'woodcutting') {
      // 5% cinnamon roll (separate roll)
      const cinRoll = cookRng();
      if (cinRoll < cookingConfig.cinnamonRollChance) {
        character.addItem('cinnamon', 1);
        cinnamonName = 'Cinnamon Bark';
      }
    }


    // Grant gathering EXP
    character.progression.addProficiencyExp(node.nodeDef.skillId, expGranted);

    // Floating combat/gathering text
    const posX = node.x * this.tileSize + this.tileSize / 2;
    const posY = node.y * this.tileSize + this.tileSize / 2;
    if (awardedResourceId && awardedResourceId !== '') {
      this.createFloatingText(posX, posY - 10, `+${awardedCount} ${awardedItemName}`, node.nodeDef.color);
    }
    if (bonusDrop) {
      this.createFloatingText(posX, posY - 20, `+${bonusDrop.count} ${bonusDrop.itemName} (Bonus)`, '#f59e0b');
    }
    if (perkBonusDrop) {
      this.createFloatingText(posX, posY - 25, `+${perkBonusDrop.count} ${perkBonusDrop.itemName} (Perk Bonus)`, '#facc15');
    }
    if (bonusSeeds > 0) {
      const sName = DataLoader.getInstance().getItem(bonusSeedItem)?.name || 'Seed';
      this.createFloatingText(posX, posY - 30, `+1 ${sName}`, '#22c55e');
    }
    if (extraHerbName) {
      this.createFloatingText(posX, posY - 35, `+1 ${extraHerbName}`, '#34d399');
    }
    if (saffronName) {
      this.createFloatingText(posX, posY - 40, '+1 Saffron (Rare)', '#f43f5e');
    }
    if (cinnamonName) {
      this.createFloatingText(posX, posY - 40, '+1 Cinnamon Bark', '#f59e0b');
    }
    const skillName = DataLoader.getInstance().getTrainableStatDef(node.nodeDef.skillId)?.name || node.nodeDef.skillId;
    this.createFloatingText(posX, posY - 42, `+${expGranted} ${skillName} EXP`, '#60a5fa');

    GameState.getInstance().discoverGatheringNode(node.nodeDef.id);
    GameState.getInstance().discoverProficiency(node.nodeDef.skillId);

    // Bounce animation
    this.tweens.add({
      targets: node.sprite,
      scaleY: 0.8,
      duration: 120,
      yoyo: true,
      ease: 'Quad.easeInOut'
    });

    const actionToast = node.nodeDef.actionVerb === 'Digging'
      ? '⛏️ Dug up'
      : node.nodeDef.actionVerb === 'Skinning'
      ? '🔪 Skinned'
      : node.nodeDef.actionVerb === 'Butchering'
      ? '🥩 Butchered'
      : node.nodeDef.actionVerb === 'Gardening'
      ? '🥕 Harvested'
      : node.nodeDef.actionVerb === 'Fishing'
      ? '🎣 Caught'
      : '🌿 Harvested';

    const bonusToastText = bonusDrop ? ` & Bonus ${bonusDrop.count}x ${bonusDrop.itemName}` : '';
    const seedBonusText = bonusSeeds > 0 ? ' & Seeds' : '';
    if (awardedResourceId && awardedResourceId !== '') {
      console.log(`[Gathering] ${actionToast} ${awardedCount}x ${awardedItemName}${bonusToastText}${seedBonusText}! (+${expGranted} ${skillName} EXP)`);
      this.hud?.showToast(`${actionToast} ${awardedCount > 1 ? `${awardedCount}x ` : ''}${awardedItemName}${bonusToastText}${seedBonusText} (+${expGranted} ${skillName} EXP)`, 'success', 2500);
    } else {
      console.log(`[Gathering] ${actionToast} (+${expGranted} ${skillName} EXP)`);
      this.hud?.showToast(`${actionToast} (+${expGranted} ${skillName} EXP)`, 'info', 2500);
    }

    // Milestone 32: Sequential Order & Dual-Action Handling on Corpses
    if (node.corpseEnemy) {
      const corpseEnemy = node.corpseEnemy;
      if (node.nodeDef.skillId === 'skinning') {
        node.isSkinned = true;
        corpseEnemy.isSkinned = true;

        // Check if eligible for Phase 2: Butchering (e.g. Wolf)
        const isButcherEligible = this.isEnemyButcherEligible(corpseEnemy.enemyData.id);
        const hasMeat = !!corpseEnemy.enemyData.corpseHarvest?.butchering?.item;
        const butcheringUnlocked = GameState.getInstance().isButcheringUnlocked();

        if (isButcherEligible && hasMeat && butcheringUnlocked && !node.isButchered) {
          // Wolf remains active and transitions to Phase 2 (Butchering)!
          node.isHarvested = false;
          const meatDef = corpseEnemy.enemyData.corpseHarvest?.butchering;
          if (!meatDef || !meatDef.item) {
            node.isHarvested = true;
            return;
          }
          const meatResource = meatDef.item;
          node.nodeDef.skillId = 'butchering';
          node.nodeDef.resourceId = meatResource;
          node.nodeDef.actionVerb = 'Butchering';
          node.nodeDef.color = '#ef4444';
          node.nodeDef.name = `${corpseEnemy.entityName} Corpse`;
          node.nodeDef.label = `${corpseEnemy.entityName} Corpse (Butchering)`;
          node.nodeDef.expGranted = meatDef?.exp || 15;
          node.nodeDef.yieldCount = meatDef?.count || 1;
          node.label.setText(node.nodeDef.label);
          node.label.setColor('#ef4444');
          console.log(`[Corpse Gathering] ${corpseEnemy.entityName} skinned! Corpse transitioned to Butchering.`);
          this.hud?.showToast(`🐺 ${corpseEnemy.entityName} skinned! Meat can now be butchered.`, 'info', 2500);
          return;
        } else {
          node.isHarvested = true;
          node.label.setText(node.nodeDef.depletedLabel);
          node.label.setColor('#9ca3af');
          node.sprite.setAlpha(0.25);
          return;
        }
      } else if (node.nodeDef.skillId === 'butchering') {
        node.isButchered = true;
        corpseEnemy.isButchered = true;
        node.isHarvested = true;
        node.label.setText(node.nodeDef.depletedLabel);
        node.label.setColor('#9ca3af');
        node.sprite.setAlpha(0.25);
        console.log(`[Corpse Gathering] ${corpseEnemy.entityName} butchered! Corpse fully spent.`);
        return;
      }
    }

    // REAL GAMEPLAY LIFESPAN: Node stays depleted for remainder of floor visit!
    // DEBUG ONLY: If debugGatheringRespawnEnabled is active, respawn after 15s (non-corpse nodes only)
    if (this.debugGatheringRespawnEnabled && !node.corpseEnemy) {
      console.log(`[Debug Respawn] Gathering node respawn scheduled in 15s for (${node.x}, ${node.y}).`);
      node.respawnTimer = this.time.delayedCall(node.nodeDef.respawnTimeMs || 15000, () => {
        if (this.debugGatheringRespawnEnabled && node.isHarvested) {
          node.isHarvested = false;
          node.sprite.setTexture(node.nodeDef.textureKey);
          node.label.setText(node.nodeDef.label);
          node.label.setColor(node.nodeDef.color);

          this.tweens.add({
            targets: node.sprite,
            scale: 1.15,
            duration: 200,
            yoyo: true,
            ease: 'Back.easeOut'
          });
          console.log(`[Gathering] 🌿 ${node.nodeDef.name} regrew at (${node.x}, ${node.y}) via debug auto-respawn!`);
        }
      });
    } else {
      console.log(`[Gathering] ${node.nodeDef.name} at (${node.x}, ${node.y}) stays depleted for remainder of floor visit.`);
    }
  }

  public harvestBush(bush: ForagingBush): void {
    this.harvestGatheringNode(bush, this.player);
  }

  public interruptGatherChannel(character: Player, attacker?: Enemy): boolean {
    if (this.activeCampChannel && this.activeCampChannel.character === character) {
      this.cancelCampChannel();
      this.createFloatingText(character.x, character.y - 20, 'INTERRUPTED!', '#ef4444');
      this.hud?.showToast('⚠️ Camp setup interrupted!', 'warn', 2500);
      if (attacker && attacker.state !== 'dead' && attacker.state !== 'downed') {
        this.engageEnemy(attacker, [character]);
      }
      return true;
    }

    const channel = this.activeGatherChannels.get(character);
    if (!channel) return false;

    console.log(`%c[Gather Interrupt] 💥 ${character.entityName}'s channel on ${channel.node.nodeDef.name} was INTERRUPTED by enemy attack!`, 'color: #ef4444; font-weight: bold;');

    // 1. Immediately cancel: zero rewards, zero EXP
    // 2. Bar resets to zero and is destroyed
    channel.barContainer.destroy();
    this.activeGatherChannels.delete(character);

    // 3. Node remains unharvested (intact, ready for subsequent attempts)
    channel.node.isHarvested = false;
    channel.node.sprite.setTexture(channel.node.nodeDef.textureKey);
    channel.node.label.setText(channel.node.nodeDef.label);
    channel.node.label.setColor(channel.node.nodeDef.color);

    // Milestone 26: Release worker assignment and return unharvested node back to gatheringQueue
    if (this.gatheringWorkerNodeAssignments.has(character)) {
      const assignedNode = this.gatheringWorkerNodeAssignments.get(character);
      this.gatheringWorkerNodeAssignments.delete(character);
      if (assignedNode && !assignedNode.isHarvested && !this.gatheringQueue.includes(assignedNode)) {
        this.gatheringQueue.unshift(assignedNode);
      }
    }

    // 4. Reset character state
    character.state = 'idle';

    // 5. Floating text & toast
    this.createFloatingText(character.x, character.y - 20, 'INTERRUPTED!', '#ef4444');
    this.hud.showToast(`⚠️ Channel interrupted! Entering combat!`, 'warn', 2500);

    // 6. Immediate combat engagement with attacker
    if (attacker && attacker.state !== 'dead' && attacker.state !== 'downed') {
      this.engageEnemy(attacker, [character]);
    }

    // Milestone 26: Re-process queue so remaining workers continue working without stalling
    this.processGatheringQueue();

    return true;
  }

  public cancelGatherChannel(character: Player): boolean {
    let hadActivity = false;

    const timer = this.gatheringArrivalTimers.get(character);
    if (timer) {
      hadActivity = true;
      timer.remove();
      this.gatheringArrivalTimers.delete(character);
    }

    const channel = this.activeGatherChannels.get(character);
    if (channel) {
      hadActivity = true;
      channel.barContainer.destroy();
      this.activeGatherChannels.delete(character);
      if (character.state === 'channeling') {
        character.state = 'idle';
      }
    }

    // Milestone 26: Release worker assignment and clear claimed destination
    if (this.gatheringWorkerNodeAssignments.has(character)) {
      hadActivity = true;
      const assignedNode = this.gatheringWorkerNodeAssignments.get(character);
      this.gatheringWorkerNodeAssignments.delete(character);
      character.claimedDestination = null;
      if (assignedNode && !assignedNode.isHarvested && !this.gatheringQueue.includes(assignedNode)) {
        this.gatheringQueue.push(assignedNode);
      }
    }
    return hadActivity;
  }

  // =========================================================================
  // Milestone 31: Item-Based Revive Channel Methods
  // =========================================================================

  public findReviveChannelByParticipant(participant: Player): ActiveReviveChannel | undefined {
    for (const channel of this.activeReviveChannels.values()) {
      if (channel.character === participant || channel.targetAlly === participant) {
        return channel;
      }
    }
    return undefined;
  }

  public interactReviveAlly(downedAlly: Player): boolean {
    if (downedAlly.state !== 'downed') {
      return false;
    }

    const hasCarriedRevive = this.party.some((m) => m.getItemCount('revive_potion') > 0);
    if (!hasCarriedRevive) {
      this.createFloatingText(downedAlly.x, downedAlly.y - 12, 'NEED REVIVE POTION!', '#f59e0b');
      this.hud?.showToast('⚠️ No Revive Potion carried! Carry one from base or craft at Alchemy Station.', 'warn', 2500);
      return false;
    }

    // Pick living reviver: active selected member or closest living ally
    const livingSelected = this.getSelectedMembers().filter(m => m.state !== 'downed' && m.state !== 'dead' && m !== downedAlly);
    let reviver: Player | undefined = livingSelected[0];

    if (!reviver) {
      const livingParty = this.party.filter(m => m.state !== 'downed' && m.state !== 'dead' && m !== downedAlly);
      if (livingParty.length === 0) {
        this.hud?.showToast('⚠️ No conscious party members available to revive!', 'error', 2500);
        return false;
      }
      livingParty.sort((a, b) => Math.hypot(a.gridPos.x - downedAlly.gridPos.x, a.gridPos.y - downedAlly.gridPos.y) - Math.hypot(b.gridPos.x - downedAlly.gridPos.x, b.gridPos.y - downedAlly.gridPos.y));
      reviver = livingParty[0];
    }

    const dist = Math.hypot(reviver.gridPos.x - downedAlly.gridPos.x, reviver.gridPos.y - downedAlly.gridPos.y);
    if (dist <= 1.5) {
      return this.startReviveChannel(reviver, downedAlly);
    }

    // Path to open adjacent tile to downedAlly
    const claimed = new Set<string>();
    for (const other of this.party) {
      if (other !== reviver && other.state !== 'dead') {
        claimed.add(`${other.gridPos.x},${other.gridPos.y}`);
        if (other.claimedDestination) {
          claimed.add(`${other.claimedDestination.x},${other.claimedDestination.y}`);
        }
      }
    }

    const adjTiles = [
      { x: downedAlly.gridPos.x + 1, y: downedAlly.gridPos.y },
      { x: downedAlly.gridPos.x - 1, y: downedAlly.gridPos.y },
      { x: downedAlly.gridPos.x, y: downedAlly.gridPos.y + 1 },
      { x: downedAlly.gridPos.x, y: downedAlly.gridPos.y - 1 }
    ].filter(t => t.x > 0 && t.x < this.mapWidth - 1 && t.y > 0 && t.y < this.mapHeight - 1 && this.gridMatrix[t.y]?.[t.x] === 0 && !claimed.has(`${t.x},${t.y}`));

    adjTiles.sort((a, b) => Math.hypot(a.x - reviver!.gridPos.x, a.y - reviver!.gridPos.y) - Math.hypot(b.x - reviver!.gridPos.x, b.y - reviver!.gridPos.y));

    let targetTile = adjTiles[0];
    if (!targetTile) {
      targetTile = this.findNearestOpenTileForPartyMove(downedAlly.gridPos, reviver.gridPos, claimed, reviver);
    }

    if (targetTile) {
      this.cancelGatherChannel(reviver);
      this.cancelReviveChannel(reviver);
      reviver.clearTarget();
      claimed.add(`${targetTile.x},${targetTile.y}`);
      reviver.claimedDestination = { ...targetTile };

      const unitObs = this.getPartyUnitObstacles(reviver);
      this.pathfinder.findPath(reviver.gridPos, targetTile, unitObs).then((path) => {
        if (path.length > 0) {
          reviver!.followPath(path, () => {
            if (downedAlly.state === 'downed' && Math.hypot(reviver!.gridPos.x - downedAlly.gridPos.x, reviver!.gridPos.y - downedAlly.gridPos.y) <= 1.5) {
              this.startReviveChannel(reviver!, downedAlly);
            }
          });

          const checkArrival = this.time.addEvent({
            delay: 150,
            repeat: 40,
            callback: () => {
              if (downedAlly.state !== 'downed') {
                checkArrival.remove();
              } else if (Math.hypot(reviver!.gridPos.x - downedAlly.gridPos.x, reviver!.gridPos.y - downedAlly.gridPos.y) <= 1.5) {
                checkArrival.remove();
                this.startReviveChannel(reviver!, downedAlly);
              } else if (reviver!.state !== 'moving') {
                checkArrival.remove();
              }
            }
          });
        } else {
          reviver!.claimedDestination = null;
        }
      });
      return true;
    }

    return false;
  }

  public startReviveChannel(character: Player, targetAlly: Player): boolean {
    if (targetAlly.state !== 'downed' || character.state === 'downed' || character.state === 'dead') {
      return false;
    }

    const hasCarriedRevive = character.getItemCount('revive_potion') > 0 || this.party.some((m) => m.getItemCount('revive_potion') > 0);
    if (!hasCarriedRevive) {
      this.createFloatingText(targetAlly.x, targetAlly.y - 12, 'NEED REVIVE POTION!', '#f59e0b');
      this.hud?.showToast('⚠️ No Revive Potion carried! Carry one from base or craft at Alchemy Station.', 'warn', 2500);
      return false;
    }

    const existing = this.activeReviveChannels.get(character);
    if (existing) {
      existing.barContainer.destroy();
      this.activeReviveChannels.delete(character);
    }
    this.cancelGatherChannel(character);

    character.state = 'channeling';
    character.claimedDestination = null;
    character.clearTarget();
    character.stopMovement();

    const durationMs = 3000;

    // Visual Progress Bar Container positioned above reviver
    const posX = character.x;
    const posY = character.y - 28;
    const barContainer = this.add.container(posX, posY).setDepth(10001);

    const barBg = this.add.graphics();
    barBg.fillStyle(0x111827, 0.85);
    barBg.fillRect(-18, -3, 36, 6);
    barBg.lineStyle(1, 0x374151, 1);
    barBg.strokeRect(-18, -3, 36, 6);

    const barFill = this.add.graphics();

    const labelText = this.add.text(0, -12, 'Reviving... 0%', {
      fontSize: '9px',
      fontStyle: 'bold',
      color: '#facc15',
      backgroundColor: 'rgba(0,0,0,0.7)',
      padding: { x: 3, y: 1 }
    }).setOrigin(0.5);

    barContainer.add([barBg, barFill, labelText]);

    const channel: ActiveReviveChannel = {
      character,
      targetAlly,
      durationMs,
      elapsedMs: 0,
      barContainer,
      barBg,
      barFill,
      labelText
    };

    this.activeReviveChannels.set(character, channel);
    console.log(`[Revive] 💛 ${character.entityName} started reviving ${targetAlly.entityName} (3000ms)...`);
    this.hud?.showToast(`💛 Reviving ${targetAlly.entityName}... (3s)`, 'info', 2000);
    return true;
  }

  public completeReviveChannel(character: Player, channel: ActiveReviveChannel): void {
    channel.barContainer.destroy();
    this.activeReviveChannels.delete(character);

    if (character.state === 'channeling') {
      character.state = 'idle';
    }

    // Guard: ensure target ally is still downed (did not die / was not externally revived)
    if (channel.targetAlly.state !== 'downed') {
      console.warn(`[Revive] Target ally ${channel.targetAlly.entityName} is no longer downed (state: ${channel.targetAlly.state}). Aborting completion without consuming potion.`);
      return;
    }

    const consumed = character.consumeCarriedConsumable('revive_potion', 1);
    if (!consumed) {
      console.warn('[Revive] No Revive Potion carried in party at completion time!');
      this.hud?.showToast('⚠️ Revive failed: No Revive Potion carried!', 'error');
      return;
    }

    // 2. Revive target ally (increments 'Ally Revived' activity count on character)
    channel.targetAlly.revive(character);

    // 3. Grant +5 Healing Magic EXP to reviver
    if (character.progression) {
      character.progression.addProficiencyExp('healing_magic', 5);
    }

    // 4. Visual & toast feedback
    this.createFloatingText(channel.targetAlly.x, channel.targetAlly.y - 12, 'REVIVED!', '#facc15');
    this.createFloatingText(character.x, character.y - 15, '+5 Healing Magic EXP', '#4ade80');
    this.hud?.showToast(`✨ ${character.entityName} revived ${channel.targetAlly.entityName}! (+5 Healing Magic EXP)`, 'success', 2500);

    // 5. Update HUD
    this.hud?.update(this.player, this.progressionSystem, this.time.now, this.party);
  }

  public interruptReviveChannel(participant: Player, attacker?: Enemy): boolean {
    const channel = this.findReviveChannelByParticipant(participant);
    if (!channel) return false;

    console.log(`%c[Revive Interrupt] 💥 Revive channel on ${channel.targetAlly.entityName} by ${channel.character.entityName} was INTERRUPTED!`, 'color: #ef4444; font-weight: bold;');

    // 1. Destroy progress bar and remove channel
    channel.barContainer.destroy();
    this.activeReviveChannels.delete(channel.character);

    // 2. Reset reviver state
    if (channel.character.state === 'channeling') {
      channel.character.state = 'idle';
    }

    // 3. Revive Potion is NOT consumed!
    // 4. Target ally stays downed (or dead if lethal damage landed)

    // 5. Floating text & toast
    this.createFloatingText(channel.character.x, channel.character.y - 20, 'INTERRUPTED!', '#ef4444');
    this.hud?.showToast('⚠️ Revive interrupted! Entering combat!', 'warn', 2500);

    // 6. Immediate combat engagement with attacker (reusing existing hardened engageEnemy)
    if (attacker && attacker.state !== 'dead' && attacker.state !== 'downed') {
      this.engageEnemy(attacker, [channel.character]);
    }

    return true;
  }

  public cancelReviveChannel(character: Player): boolean {
    const channel = this.activeReviveChannels.get(character);
    if (channel) {
      channel.barContainer.destroy();
      this.activeReviveChannels.delete(character);
      if (character.state === 'channeling') {
        character.state = 'idle';
      }
      return true;
    }
    return false;
  }

  // =========================================================================
  // Milestone 8: Taming System Methods
  // =========================================================================

  public canTameCreature(character: Player, enemy: Enemy): { allowed: boolean; reason?: string; speciesDef?: any } {
    const gs = GameState.getInstance();
    if (!gs.isTamingUnlocked()) {
      return { allowed: false, reason: 'Taming not researched' };
    }
    if (enemy.state === 'dead' || (enemy.state as any) === 'downed') {
      return { allowed: false, reason: 'Creature is dead' };
    }
    const tamingConfig = DataLoader.getInstance().getTamingConfig();
    const speciesDef = tamingConfig.species.find((s) => s.enemyId === enemy.enemyData.id);
    if (!speciesDef) {
      return { allowed: false, reason: 'Creature is not tameable' };
    }
    const dist = Math.hypot(character.gridPos.x - enemy.gridPos.x, character.gridPos.y - enemy.gridPos.y);
    if (dist > 2.05) {
      return { allowed: false, reason: 'Too far away (must be within 2 tiles)', speciesDef };
    }
    if (speciesDef.hpThreshold !== undefined && speciesDef.hpThreshold < 1) {
      const hpPct = enemy.hp / enemy.maxHp;
      if (hpPct > speciesDef.hpThreshold + 0.0001) {
        return { allowed: false, reason: `Enemy HP must be at or below ${Math.round(speciesDef.hpThreshold * 100)}%`, speciesDef };
      }
    }
    const hasItem = gs.getItemCount(speciesDef.tameItem) > 0 || this.party.some((m) => m.getItemCount(speciesDef.tameItem) > 0);
    if (!hasItem) {
      const itemDef = DataLoader.getInstance().getItem(speciesDef.tameItem);
      return { allowed: false, reason: `Requires 1x ${itemDef?.name || speciesDef.tameItem}`, speciesDef };
    }
    if (gs.tamedAnimals.length >= (tamingConfig.rosterCap ?? 12)) {
      return { allowed: false, reason: 'Roster full', speciesDef };
    }
    return { allowed: true, speciesDef };
  }

  public tryTameTarget(actor?: Player): boolean {
    const selectedMembers = this.getSelectedMembers ? this.getSelectedMembers().filter(m => m.state !== 'downed' && m.state !== 'dead') : [];
    const member = actor || (selectedMembers.length > 0 ? selectedMembers[0] : this.player);
    if (!member || member.state === 'downed' || member.state === 'dead') {
      return false;
    }

    let targetEnemy: Enemy | null = null;
    if (member.targetEntity instanceof Enemy) {
      targetEnemy = member.targetEntity;
    } else if ((member as any).tameTarget instanceof Enemy && (member as any).tameTarget.state !== 'dead') {
      targetEnemy = (member as any).tameTarget;
    } else if (this.selectedTameTarget instanceof Enemy && this.selectedTameTarget.state !== 'dead') {
      targetEnemy = this.selectedTameTarget;
    } else {
      for (const m of this.party) {
        if (m.targetEntity instanceof Enemy) {
          targetEnemy = m.targetEntity;
          break;
        } else if ((m as any).tameTarget instanceof Enemy && (m as any).tameTarget.state !== 'dead') {
          targetEnemy = (m as any).tameTarget;
          break;
        }
      }
    }

    if (!targetEnemy) {
      this.hud?.showToast('⚠️ No tameable creature targeted!', 'info', 2000);
      return false;
    }

    const check = this.canTameCreature(member, targetEnemy);
    if (!check.allowed) {
      if (check.reason) {
        this.hud?.showToast(`⚠️ ${check.reason}`, 'warn', 2500);
      }
      return false;
    }

    return this.startTameChannel(member, targetEnemy);
  }

  public startTameChannel(character: Player, targetEnemy: Enemy): boolean {
    const check = this.canTameCreature(character, targetEnemy);
    if (!check.allowed || !check.speciesDef) {
      return false;
    }

    const speciesDef = check.speciesDef;
    const gs = GameState.getInstance();

    // Consume 1 tame item immediately (from character or party stockpile)
    if (character.getItemCount(speciesDef.tameItem) > 0) {
      character.removeItem(speciesDef.tameItem, 1);
    } else if (gs.getItemCount(speciesDef.tameItem) > 0) {
      gs.consumeItem(speciesDef.tameItem, 1);
    } else {
      const memberWithItem = this.party.find(m => m.getItemCount(speciesDef.tameItem) > 0);
      if (memberWithItem) {
        memberWithItem.removeItem(speciesDef.tameItem, 1);
      } else {
        return false;
      }
    }

    this.cancelGatherChannel(character);
    this.cancelReviveChannel(character);
    this.cancelTameChannel(character);

    this.selectedTameTarget = null;
    // Fix #4: Starting a tame stops the whole party attacking that creature
    for (const m of this.party) {
      if (m.targetEntity === targetEnemy) {
        m.clearTarget();
      }
      if ((m as any).tameTarget === targetEnemy) {
        (m as any).tameTarget = null;
      }
    }

    character.state = 'channeling';
    character.claimedDestination = null;
    character.clearTarget();
    character.stopMovement();

    const durationMs = 3000;

    const posX = character.x;
    const posY = character.y - 28;
    const barContainer = this.add.container(posX, posY).setDepth(10001);

    const barBg = this.add.graphics();
    barBg.fillStyle(0x111827, 0.85);
    barBg.fillRect(-18, -3, 36, 6);
    barBg.lineStyle(1, 0x374151, 1);
    barBg.strokeRect(-18, -3, 36, 6);

    const barFill = this.add.graphics();

    const labelText = this.add.text(0, -12, '🐾 Taming... 0%', {
      fontSize: '9px',
      fontStyle: 'bold',
      color: '#10b981',
      backgroundColor: 'rgba(0,0,0,0.7)',
      padding: { x: 3, y: 1 }
    }).setOrigin(0.5);

    barContainer.add([barBg, barFill, labelText]);

    const channel: ActiveTameChannel = {
      character,
      targetEnemy,
      durationMs,
      elapsedMs: 0,
      barContainer,
      barBg,
      barFill,
      labelText
    };

    this.activeTameChannels.set(character, channel);
    console.log(`[Taming] 🐾 ${character.entityName} started taming ${targetEnemy.entityName} (3000ms)...`);
    this.hud?.showToast(`🐾 Taming ${targetEnemy.entityName}... (3s)`, 'info', 2000);
    return true;
  }

  public completeTameChannel(character: Player, channel: ActiveTameChannel): void {
    channel.barContainer.destroy();
    this.activeTameChannels.delete(character);

    if (character.state === 'channeling') {
      character.state = 'idle';
    }

    const tamingConfig = DataLoader.getInstance().getTamingConfig();
    const speciesDef = tamingConfig.species.find((s) => s.enemyId === channel.targetEnemy.enemyData.id);
    if (!speciesDef) return;

    // Attempt EXP (+5)
    character.progression.addProficiencyExp('taming', tamingConfig.expPerAttempt ?? 5);

    // Roll success
    const tamingLv = character.progression.getProficiencyLevel('taming');
    const chance = Math.min(
      tamingConfig.maxChance ?? 0.95,
      speciesDef.baseChance + (tamingConfig.chancePerTamingLevel ?? 0.005) * tamingLv
    );

    const success = GameState.getInstance().rollTaming(chance);
    const creatureName = DataLoader.getInstance().getEnemy(speciesDef.enemyId)?.name ?? speciesDef.enemyId;

    if (success) {
      // Success EXP (+40)
      character.progression.addProficiencyExp('taming', tamingConfig.expPerSuccess ?? 40);

      const gs = GameState.getInstance();
      const existingCount = gs.tamedAnimals.filter((a) => a.speciesId === speciesDef.enemyId).length;
      const defaultName = `${creatureName} #${existingCount + 1}`;
      gs.addTamedAnimal(speciesDef.enemyId, defaultName);

      this.hud?.showToast(`🐾 Tamed a ${creatureName}!`, 'success', 3500);
      this.removeTamedCreature(channel.targetEnemy);
    } else {
      this.hud?.showToast(`The ${creatureName} resists!`, 'warn', 2500);
    }
  }

  public cancelTameChannelOnDamage(victim: Player): boolean {
    const channel = this.activeTameChannels.get(victim);
    if (channel) {
      channel.barContainer.destroy();
      this.activeTameChannels.delete(victim);
      if (victim.state === 'channeling') {
        victim.state = 'idle';
      }
      this.hud?.showToast('⚠️ Taming interrupted by damage!', 'warn', 2000);
      return true;
    }
    return false;
  }

  public cancelTameChannel(character: Player): boolean {
    const channel = this.activeTameChannels.get(character);
    if (channel) {
      channel.barContainer.destroy();
      this.activeTameChannels.delete(character);
      if (character.state === 'channeling') {
        character.state = 'idle';
      }
      return true;
    }
    return false;
  }

  public removeTamedCreature(targetEnemy: Enemy): void {
    if (this.selectedTameTarget === targetEnemy) {
      this.selectedTameTarget = null;
    }
    if (this.targetReticle) {
      this.targetReticle.setVisible(false);
    }
    if (this.combatSystem) {
      this.combatSystem.cleanupRemovedEnemy(targetEnemy);
    }
    for (const m of this.party) {
      if (m.targetEntity === targetEnemy) {
        m.clearTarget();
      }
      if ((m as any).tameTarget === targetEnemy) {
        (m as any).tameTarget = null;
      }
    }
    const idx = this.enemies.indexOf(targetEnemy);
    if (idx !== -1) {
      this.enemies.splice(idx, 1);
    }
    targetEnemy.destroy();
    if (this.hud) {
      this.hud.updateTameButton(this);
    }
  }

  public clearGatheringQueue(cancelActiveChannels: boolean = true): void {
    console.log(`[Gathering Queue] Clearing queue (${this.gatheringQueue.length} nodes, ${this.gatheringWorkerNodeAssignments.size} assignments, ${this.activeGatherChannels.size} active channels)`);
    this.gatheringQueue = [];

    // Clear any moving / assigned worker in gatheringQueueWorkers
    for (const worker of Array.from(this.gatheringQueueWorkers)) {
      worker.claimedDestination = null;
      if (worker.state === 'moving') {
        worker.stopMovement();
      }
    }
    this.gatheringQueueWorkers.clear();

    for (const [worker] of Array.from(this.gatheringWorkerNodeAssignments.entries())) {
      this.gatheringWorkerNodeAssignments.delete(worker);
      worker.claimedDestination = null;
      if (worker.state === 'moving') {
        worker.stopMovement();
      }
      if (cancelActiveChannels && this.activeGatherChannels.has(worker)) {
        this.cancelGatherChannel(worker);
      }
    }
    this.gatheringWorkerNodeAssignments.clear();

    if (cancelActiveChannels) {
      for (const worker of Array.from(this.activeGatherChannels.keys())) {
        this.cancelGatherChannel(worker);
      }
    }
  }

  // --- MOVE DESTINATION HIGHLIGHTS ---

  public showMoveDestinationHighlights(destinations: GridPos[], units?: Player[]): void {
    this.lastMoveDestinationHighlights = destinations.map(d => ({ x: d.x, y: d.y }));
    this.clearMoveHighlightTimers();

    this.activeMoveHighlights = destinations.map((d, i) => {
      const unit = units ? units[i] : (this.party[i] ?? undefined);
      return {
        dest: { x: d.x, y: d.y },
        unit,
        isLeader: unit ? unit === this.player : i === 0
      };
    });

    this.drawMoveHighlights();
  }

  public drawMoveHighlights(): void {
    if (!this.moveHighlightGraphics) return;

    this.moveHighlightGraphics.clear();
    this.moveHighlightGraphics.setAlpha(1);

    if (this.activeMoveHighlights.length === 0) return;

    const ts = this.tileSize;
    for (const h of this.activeMoveHighlights) {
      const dest = h.dest;
      const px = dest.x * ts;
      const py = dest.y * ts;
      const isLeader = h.isLeader;

      // Color palette:
      // Leader: Bright Sky Blue / Cyan (0x38bdf8), fill 0x0284c7
      // Companions: Emerald / Mint (0x34d399), fill 0x059669
      const strokeColor = isLeader ? 0x38bdf8 : 0x34d399;
      const fillColor = isLeader ? 0x0284c7 : 0x059669;

      // 1. Soft glowing fill
      this.moveHighlightGraphics.fillStyle(fillColor, 0.25);
      this.moveHighlightGraphics.fillRect(px + 2, py + 2, ts - 4, ts - 4);

      // 2. Full tile border
      this.moveHighlightGraphics.lineStyle(2, strokeColor, 0.95);
      this.moveHighlightGraphics.strokeRect(px + 2, py + 2, ts - 4, ts - 4);

      // 3. High-contrast corner brackets (white)
      this.moveHighlightGraphics.lineStyle(2, 0xffffff, 0.95);
      const bLen = 5;
      // Top-left
      this.moveHighlightGraphics.lineBetween(px + 2, py + 2, px + 2 + bLen, py + 2);
      this.moveHighlightGraphics.lineBetween(px + 2, py + 2, px + 2, py + 2 + bLen);
      // Top-right
      this.moveHighlightGraphics.lineBetween(px + ts - 2, py + 2, px + ts - 2 - bLen, py + 2);
      this.moveHighlightGraphics.lineBetween(px + ts - 2, py + 2, px + ts - 2, py + 2 + bLen);
      // Bottom-left
      this.moveHighlightGraphics.lineBetween(px + 2, py + ts - 2, px + 2 + bLen, py + ts - 2);
      this.moveHighlightGraphics.lineBetween(px + 2, py + ts - 2, px + 2, py + ts - 2 - bLen);
      // Bottom-right
      this.moveHighlightGraphics.lineBetween(px + ts - 2, py + ts - 2, px + ts - 2 - bLen, py + ts - 2);
      this.moveHighlightGraphics.lineBetween(px + ts - 2, py + ts - 2, px + ts - 2, py + ts - 2 - bLen);

      // 4. Center pip
      this.moveHighlightGraphics.fillStyle(0xffffff, 0.9);
      this.moveHighlightGraphics.fillCircle(px + ts / 2, py + ts / 2, 2.5);
    }
  }

  public updateMoveDestinationHighlights(): void {
    if (this.activeMoveHighlights.length === 0) return;

    let changed = false;
    for (let i = this.activeMoveHighlights.length - 1; i >= 0; i--) {
      const h = this.activeMoveHighlights[i];
      let arrived = false;

      if (h.unit) {
        const u = h.unit;
        const hasActivePath = (typeof u.hasActivePath === 'function' ? u.hasActivePath() : false) || u.isMoving();
        const isInterruptedByCombat = u.inCombat || u.targetEntity !== null || u.state === 'attacking' || u.state === 'chasing';
        const isRetargeted = u.claimedDestination !== null && (u.claimedDestination.x !== h.dest.x || u.claimedDestination.y !== h.dest.y);
        const isStoppedWithoutArriving = !hasActivePath && (u.gridPos.x !== h.dest.x || u.gridPos.y !== h.dest.y);
        const hasArrived = u.gridPos.x === h.dest.x && u.gridPos.y === h.dest.y && !u.isMoving();
        const isDeadOrDowned = u.state === 'downed' || u.state === 'dead';

        if (isDeadOrDowned || hasArrived || isInterruptedByCombat || isRetargeted || isStoppedWithoutArriving) {
          arrived = true;
        }
      } else {
        const unitAtTile = this.party.find(p => p.gridPos.x === h.dest.x && p.gridPos.y === h.dest.y && !p.isMoving());
        const anyPartyMoving = this.party.some(p => {
          const hasPath = (typeof p.hasActivePath === 'function' ? p.hasActivePath() : false) || p.isMoving() || p.claimedDestination !== null;
          return hasPath && !p.inCombat && !p.targetEntity && p.state !== 'attacking' && p.state !== 'chasing';
        });
        if (unitAtTile || !anyPartyMoving) {
          arrived = true;
        }
      }

      if (arrived) {
        this.activeMoveHighlights.splice(i, 1);
        changed = true;
      }
    }

    if (changed) {
      this.drawMoveHighlights();
    }
  }

  public clearMoveDestinationHighlights(): void {
    this.activeMoveHighlights = [];
    this.clearMoveHighlightTimers();
    if (this.moveHighlightGraphics) {
      this.moveHighlightGraphics.clear();
      this.moveHighlightGraphics.setAlpha(1);
    }
  }

  private clearMoveHighlightTimers(): void {
    if (this.moveHighlightTween) {
      this.moveHighlightTween.stop();
      this.moveHighlightTween = null;
    }
    if (this.moveHighlightTimer) {
      this.moveHighlightTimer.remove();
      this.moveHighlightTimer = null;
    }
  }

  // --- MILESTONE 26: GATHERING MODE & PARALLEL QUEUE PROCESSING ---

  /**
   * Fast, zero-drift query for all gathering nodes within selection bounds.
   * Matches the exact criteria used when enqueuing (ignoring harvested and actively channeled nodes).
   */
  public getGatheringNodesInSelection(
    rawMinX: number,
    rawMaxX: number,
    rawMinY: number,
    rawMaxY: number
  ): GatheringNode[] {
    let minX = rawMinX;
    let maxX = rawMaxX;
    let minY = rawMinY;
    let maxY = rawMaxY;

    // If drag was very small (single click or micro-drag), expand by half a tile for forgiving selection
    if (maxX - minX < 6 && maxY - minY < 6) {
      minX -= this.tileSize / 2;
      maxX += this.tileSize / 2;
      minY -= this.tileSize / 2;
      maxY += this.tileSize / 2;
    }

    const tileMinX = Math.floor(minX / this.tileSize);
    const tileMaxX = Math.floor(maxX / this.tileSize);
    const tileMinY = Math.floor(minY / this.tileSize);
    const tileMaxY = Math.floor(maxY / this.tileSize);

    const hasActiveChannels = this.activeGatherChannels.size > 0;
    let activeChanneledNodes: Set<GatheringNode> | null = null;

    const matched: GatheringNode[] = [];
    const nodes = this.gatheringNodes;
    const len = nodes.length;

    for (let i = 0; i < len; i++) {
      const node = nodes[i];
      if (node.isHarvested) continue;

      // Fast integer bounding-box check first (rejects out-of-bounds nodes instantly without heap alloc)
      if (node.x < tileMinX - 1 || node.x > tileMaxX + 1 || node.y < tileMinY - 1 || node.y > tileMaxY + 1) {
        continue;
      }

      const inTile = node.x >= tileMinX && node.x <= tileMaxX && node.y >= tileMinY && node.y <= tileMaxY;
      let inBounds = inTile;
      if (!inBounds) {
        const nodeCenterX = node.x * this.tileSize + this.tileSize / 2;
        const nodeCenterY = node.y * this.tileSize + this.tileSize / 2;
        inBounds = nodeCenterX >= minX && nodeCenterX <= maxX && nodeCenterY >= minY && nodeCenterY <= maxY;
      }

      if (!inBounds) continue;

      if (hasActiveChannels) {
        if (!activeChanneledNodes) {
          activeChanneledNodes = new Set(Array.from(this.activeGatherChannels.values()).map(c => c.node));
        }
        if (activeChanneledNodes.has(node)) continue;
      }

      matched.push(node);
    }

    return matched;
  }

  public renderGatheringMarqueeAndHighlights(
    minX: number,
    minY: number,
    width: number,
    height: number,
    capturedNodes: GatheringNode[]
  ): void {
    this.currentGatherSelectionHighlights = capturedNodes;
    if (!this.gatheringMarqueeGraphics) return;

    this.gatheringMarqueeGraphics.clear();

    // 1. Marquee selection rectangle
    if (width > 0 || height > 0) {
      this.gatheringMarqueeGraphics.fillStyle(0x34d399, 0.2);
      this.gatheringMarqueeGraphics.fillRect(minX, minY, width, height);
      this.gatheringMarqueeGraphics.lineStyle(2, 0x10b981, 0.95);
      this.gatheringMarqueeGraphics.strokeRect(minX, minY, width, height);
    }

    // 2. Highlight each captured node with glowing tile outline, brackets, and sprite ring
    const ts = this.tileSize;
    for (const node of capturedNodes) {
      const nx = node.x * ts;
      const ny = node.y * ts;
      const cx = nx + ts / 2;
      const cy = ny + ts / 2;

      // Soft luminous emerald fill
      this.gatheringMarqueeGraphics.fillStyle(0x10b981, 0.32);
      this.gatheringMarqueeGraphics.fillRect(nx + 1, ny + 1, ts - 2, ts - 2);

      // Bright mint tile border
      this.gatheringMarqueeGraphics.lineStyle(2, 0x6ee7b7, 1);
      this.gatheringMarqueeGraphics.strokeRect(nx + 1, ny + 1, ts - 2, ts - 2);

      // White corner brackets
      this.gatheringMarqueeGraphics.lineStyle(2.5, 0xffffff, 1);
      const bLen = 6;
      // Top-left
      this.gatheringMarqueeGraphics.lineBetween(nx + 1, ny + 1, nx + 1 + bLen, ny + 1);
      this.gatheringMarqueeGraphics.lineBetween(nx + 1, ny + 1, nx + 1, ny + 1 + bLen);
      // Top-right
      this.gatheringMarqueeGraphics.lineBetween(nx + ts - 1, ny + 1, nx + ts - 1 - bLen, ny + 1);
      this.gatheringMarqueeGraphics.lineBetween(nx + ts - 1, ny + 1, nx + ts - 1, ny + ts - 1 + bLen);
      // Bottom-left
      this.gatheringMarqueeGraphics.lineBetween(nx + 1, ny + ts - 1, nx + 1 + bLen, ny + ts - 1);
      this.gatheringMarqueeGraphics.lineBetween(nx + 1, ny + ts - 1, nx + 1, ny + ts - 1 - bLen);
      // Bottom-right
      this.gatheringMarqueeGraphics.lineBetween(nx + ts - 1, ny + ts - 1, nx + ts - 1 - bLen, ny + ts - 1);
      this.gatheringMarqueeGraphics.lineBetween(nx + ts - 1, ny + ts - 1, nx + ts - 1, ny + ts - 1 - bLen);

      // Selection ring around node sprite
      this.gatheringMarqueeGraphics.lineStyle(1.5, 0xa7f3d0, 0.95);
      this.gatheringMarqueeGraphics.strokeCircle(cx, cy, ts / 2 + 2);
    }
  }

  public toggleGatheringMode(forceState?: boolean): boolean {
    this.isGatheringMode = forceState !== undefined ? forceState : !this.isGatheringMode;
    if (!this.isGatheringMode) {
      this.isGatheringDrag = false;
      this.gatherDragStart = null;
      this.currentGatherSelectionHighlights = [];
      this.gatheringMarqueeGraphics?.clear();
      this.hud?.setGatheringDragActive(false);
      this.clearGatheringQueue(true);
      this.hud?.showToast('🌿 Gathering Mode: OFF', 'info', 1500);
      this.hud?.setGatheringModeActive(false);
      console.log('[Gathering Mode] Deactivated');
    } else {
      this.hud?.showToast('🌿 Gathering Mode: ACTIVE — Drag area to queue nodes', 'success', 2500);
      this.hud?.setGatheringModeActive(true);
      console.log('[Gathering Mode] Activated');
    }
    // CRITICAL: selectedMembers is NOT modified or reset!
    return this.isGatheringMode;
  }

  public startGatheringQueue(nodes: GatheringNode[]): void {
    const activeChanneledNodes = new Set(Array.from(this.activeGatherChannels.values()).map(c => c.node));
    const validNodes = Array.from(new Set(nodes)).filter(n => !n.isHarvested && !activeChanneledNodes.has(n));
    if (validNodes.length === 0) return;

    // Respect current Portrait Selection state!
    const activeSelected = this.getSelectedMembers ? this.getSelectedMembers().filter(m => m.state !== 'downed' && m.state !== 'dead') : [];
    const workers = activeSelected.length > 0
      ? activeSelected
      : this.party.filter(m => m.state !== 'downed' && m.state !== 'dead');

    if (workers.length === 0) {
      console.log('[Gathering Queue] No living workers available to gather');
      return;
    }

    // Cancel existing pending arrival timers and clear moving worker claimed destinations for workers taking on the new queue
    for (const worker of workers) {
      const pendingTimer = this.gatheringArrivalTimers.get(worker);
      if (pendingTimer) {
        pendingTimer.remove();
        this.gatheringArrivalTimers.delete(worker);
      }
      if (!this.activeGatherChannels.has(worker) && worker.claimedDestination) {
        worker.claimedDestination = null;
      }
      worker.clearTarget();
    }

    // Edge case 2: Filter out nodes requiring a tool that NO active worker carries, with single summary toast
    const eligibleNodes: GatheringNode[] = [];
    let skippedMissingToolCount = 0;
    let missingToolName = '';

    for (const node of validNodes) {
      if (node.nodeDef.requiredToolItemId) {
        const toolId = node.nodeDef.requiredToolItemId;
        const hasCarrier = workers.some(w => w.getItemCount(toolId) > 0);
        if (!hasCarrier) {
          skippedMissingToolCount++;
          if (!missingToolName) {
            const toolDef = DataLoader.getInstance().getItem(toolId);
            missingToolName = toolDef?.name || toolId;
          }
          continue;
        }
      }
      eligibleNodes.push(node);
    }

    if (skippedMissingToolCount > 0) {
      this.hud?.showToast(`⚠️ Skipped ${skippedMissingToolCount} node(s): No party member is carrying a ${missingToolName}.`, 'warn', 3000);
    }

    if (eligibleNodes.length === 0) {
      return;
    }

    this.gatheringQueue = [...eligibleNodes];
    this.gatheringQueueWorkers = new Set(workers);
    this.gatheringWorkerNodeAssignments.clear();

    console.log(`[Gathering Queue] Started queue with ${this.gatheringQueue.length} nodes for ${workers.length} worker(s): ${workers.map(w => w.entityName).join(', ')}`);
    this.hud?.showToast(`🌿 Queued ${this.gatheringQueue.length} gathering node(s) for ${workers.length} member(s)!`, 'success', 2500);

    this.processGatheringQueue();
  }

  public processGatheringQueue(): void {
    if (this.gatheringQueueWorkers.size === 0) return;

    const claimed = new Set<string>();
    for (const member of this.party) {
      if (member.state !== 'dead') {
        claimed.add(`${member.gridPos.x},${member.gridPos.y}`);
        if (member.claimedDestination) {
          claimed.add(`${member.claimedDestination.x},${member.claimedDestination.y}`);
        }
      }
    }

    for (const worker of Array.from(this.gatheringQueueWorkers)) {
      if (worker.state === 'downed' || worker.state === 'dead' || worker.targetEntity !== null) {
        continue;
      }
      if (this.gatheringWorkerNodeAssignments.has(worker) || this.activeGatherChannels.has(worker)) {
        continue;
      }

      const assignedNodes = new Set(this.gatheringWorkerNodeAssignments.values());
      for (const ch of this.activeGatherChannels.values()) {
        assignedNodes.add(ch.node);
      }
      const availableNodes = this.gatheringQueue.filter(n => {
        if (n.isHarvested || assignedNodes.has(n)) return false;
        if (!this.canInteractWithGatheringNode(n, worker).canInteract) return false;
        return true;
      });

      if (availableNodes.length === 0) {
        continue;
      }

      availableNodes.sort((a, b) => {
        const distA = Math.hypot(a.x - worker.gridPos.x, a.y - worker.gridPos.y);
        const distB = Math.hypot(b.x - worker.gridPos.x, b.y - worker.gridPos.y);
        return distA - distB;
      });

      const targetNode = availableNodes[0];
      const qIdx = this.gatheringQueue.indexOf(targetNode);
      if (qIdx !== -1) {
        this.gatheringQueue.splice(qIdx, 1);
      }
      this.gatheringWorkerNodeAssignments.set(worker, targetNode);

      this.dispatchWorkerToNode(worker, targetNode, claimed);
    }
  }

  public dispatchWorkerToNode(worker: Player, node: GatheringNode, claimed?: Set<string>): void {
    const oldArrivalTimer = this.gatheringArrivalTimers.get(worker);
    if (oldArrivalTimer) {
      oldArrivalTimer.remove();
      this.gatheringArrivalTimers.delete(worker);
    }

    const existingChannel = this.activeGatherChannels.get(worker);
    if (existingChannel) {
      existingChannel.barContainer.destroy();
      this.activeGatherChannels.delete(worker);
      if (worker.state === 'channeling') {
        worker.state = 'idle';
      }
    }
    worker.clearTarget();

    const dist = Math.hypot(worker.gridPos.x - node.x, worker.gridPos.y - node.y);
    if (dist <= 1.5) {
      this.startGatherChannel(worker, node);
      return;
    }

    const claimedTiles = claimed || new Set<string>();
    if (!claimed) {
      for (const member of this.party) {
        if (member !== worker && member.state !== 'dead') {
          claimedTiles.add(`${member.gridPos.x},${member.gridPos.y}`);
          if (member.claimedDestination) {
            claimedTiles.add(`${member.claimedDestination.x},${member.claimedDestination.y}`);
          }
        }
      }
    }

    const adjTiles = [
      { x: node.x + 1, y: node.y },
      { x: node.x - 1, y: node.y },
      { x: node.x, y: node.y + 1 },
      { x: node.x, y: node.y - 1 },
      { x: node.x + 1, y: node.y + 1 },
      { x: node.x - 1, y: node.y + 1 },
      { x: node.x + 1, y: node.y - 1 },
      { x: node.x - 1, y: node.y - 1 }
    ].filter(t => 
      t.x > 0 && t.x < this.mapWidth - 1 && 
      t.y > 0 && t.y < this.mapHeight - 1 && 
      this.gridMatrix[t.y]?.[t.x] === 0 && 
      !claimedTiles.has(`${t.x},${t.y}`) &&
      !this.gatheringNodes.some(other => !other.isHarvested && other !== node && other.x === t.x && other.y === t.y)
    );

    adjTiles.sort((a, b) => Math.hypot(a.x - worker.gridPos.x, a.y - worker.gridPos.y) - Math.hypot(b.x - worker.gridPos.x, b.y - worker.gridPos.y));

    let targetTile = adjTiles[0];
    if (!targetTile) {
      targetTile = this.findNearestOpenTileForPartyMove({ x: node.x, y: node.y }, worker.gridPos, claimedTiles, worker);
    }

    if (targetTile) {
      claimedTiles.add(`${targetTile.x},${targetTile.y}`);
      worker.claimedDestination = { ...targetTile };

      const unitObs = this.getPartyUnitObstacles(worker);
      this.pathfinder.findPath(worker.gridPos, targetTile, unitObs).then(async (path) => {
        let resolvedPath = path;
        if (resolvedPath.length === 0) {
          // Corridor / enemy bottleneck fallback: living enemies in distant corridors
          // should not freeze queue workers from walking toward gather targets
          resolvedPath = await this.pathfinder.findPath(worker.gridPos, targetTile, { soft: unitObs.soft, hard: [] });
          if (resolvedPath.length === 0) {
            resolvedPath = await this.pathfinder.findPath(worker.gridPos, targetTile);
          }
        }
        if (resolvedPath.length > 0) {
          worker.followPath(resolvedPath, () => {
            if (Math.hypot(worker.gridPos.x - node.x, worker.gridPos.y - node.y) <= 1.5) {
              this.startGatherChannel(worker, node);
            } else {
              this.cancelGatherChannel(worker);
            }
          });
          const checkArrival = this.time.addEvent({
            delay: 150,
            loop: true,
            callback: () => {
              if (Math.hypot(worker.gridPos.x - node.x, worker.gridPos.y - node.y) <= 1.5) {
                checkArrival.remove();
                this.gatheringArrivalTimers.delete(worker);
                this.startGatherChannel(worker, node);
              } else if (!worker.isMoving() && worker.state !== 'moving') {
                checkArrival.remove();
                this.gatheringArrivalTimers.delete(worker);
                if (Math.hypot(worker.gridPos.x - node.x, worker.gridPos.y - node.y) > 1.5) {
                  this.cancelGatherChannel(worker);
                }
              }
            }
          });
          this.gatheringArrivalTimers.set(worker, checkArrival);
        } else {
          worker.claimedDestination = null;
          this.gatheringWorkerNodeAssignments.delete(worker);
          if (!node.isHarvested && !this.gatheringQueue.includes(node)) {
            this.gatheringQueue.push(node);
          }
          this.time.delayedCall(500, () => {
            if (this.gatheringQueue.length > 0) {
              this.processGatheringQueue();
            }
          });
        }
      });
    } else {
      worker.claimedDestination = null;
      this.gatheringWorkerNodeAssignments.delete(worker);
      if (!node.isHarvested && !this.gatheringQueue.includes(node)) {
        this.gatheringQueue.push(node);
      }
      this.time.delayedCall(100, () => {
        if (this.gatheringQueue.length > 0) {
          this.processGatheringQueue();
        }
      });
    }
  }

  public toggleDebugGatheringRespawn(): boolean {
    this.debugGatheringRespawnEnabled = !this.debugGatheringRespawnEnabled;
    const label = this.debugGatheringRespawnEnabled ? 'ON (15s Respawn)' : 'OFF (Stay Depleted)';
    console.log(`%c[Debug Respawn] Gathering node auto-respawn is now: ${label}`, 'color: #38bdf8; font-weight: bold;');
    if (this.hud) {
      this.hud.showToast(`🔄 Debug Gathering Respawn: ${label}`, this.debugGatheringRespawnEnabled ? 'warn' : 'info', 2500);
    }
    return this.debugGatheringRespawnEnabled;
  }

  public createFloatingText(x: number, y: number, textString: string, colorHex: string): void {
    const text = this.add.text(x, y, textString, {
      fontSize: '11px',
      color: colorHex,
      fontStyle: 'bold',
      backgroundColor: 'rgba(0,0,0,0.6)',
      padding: { x: 4, y: 2 }
    });
    text.setOrigin(0.5);
    text.setDepth(y + 1000);

    this.tweens.add({
      targets: text,
      y: y - 20,
      alpha: 0,
      duration: 1200,
      onComplete: () => text.destroy()
    });
  }
}
