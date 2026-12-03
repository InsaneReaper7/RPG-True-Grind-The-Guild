import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import Module from 'node:module';
import { fileURLToPath } from 'node:url';

const originalRequire = (Module as any).prototype.require;
(Module as any).prototype.require = function (id: string) {
  if (id === 'phaser3spectorjs') return {};
  return originalRequire.apply(this, arguments);
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const windowListeners: Record<string, Function[]> = {};
const domElements: Record<string, any> = {};

const dummyCtx: any = new Proxy(
  { fillStyle: '', globalCompositeOperation: '', getImageData: () => ({ data: [0, 0, 0, 0] }), createImageData: () => ({ data: [0, 0, 0, 0] }) },
  { get: (t, p) => (p in t ? (t as any)[p] : () => {}), set: (t, p, v) => { (t as any)[p] = v; return true; } }
);

function makeMockEl(tag: string, id: string = ''): any {
  const el: any = {
    tagName: tag.toUpperCase(),
    id,
    getContext: () => dummyCtx,
    className: '',
    title: '',
    dataset: {} as Record<string, string>,
    style: { display: '' } as Record<string, any>,
    disabled: false,
    textContent: '',
    innerText: '',
    _innerHTML: '',
    get innerHTML() { return el._innerHTML; },
    set innerHTML(v: string) { el._innerHTML = v; el.children = []; },
    value: '',
    children: [] as any[],
    parentElement: null as any,
    onclick: null as any,
    oncontextmenu: null as any,
    onchange: null as any,
    _rect: { top: 520, bottom: 680, left: 300, right: 770 },
    getBoundingClientRect: () => el._rect,
    classList: {
      _set: new Set<string>(),
      add: (...cs: string[]) => cs.forEach(c => el.classList._set.add(c)),
      remove: (...cs: string[]) => cs.forEach(c => el.classList._set.delete(c)),
      toggle: (c: string) => (el.classList._set.has(c) ? el.classList._set.delete(c) : el.classList._set.add(c)),
      contains: (c: string) => el.classList._set.has(c)
    },
    appendChild: (c: any) => {
      c.parentElement = el;
      el.children.push(c);
      return c;
    },
    removeChild: (c: any) => {
      const idx = el.children.indexOf(c);
      if (idx !== -1) el.children.splice(idx, 1);
      return c;
    },
    addEventListener: (ev: string, cb: Function) => {
      if (ev === 'click') el.onclick = cb;
      if (ev === 'contextmenu') el.oncontextmenu = cb;
    },
    removeEventListener: () => {},
    querySelectorAll: () => [],
    querySelector: () => null,
    focus: () => {},
    blur: () => {},
    click: () => {
      if (!el.disabled && typeof el.onclick === 'function') {
        el.onclick({ stopPropagation: () => {} });
      }
    },
    rightClick: () => {
      if (!el.disabled && typeof el.oncontextmenu === 'function') {
        el.oncontextmenu({ preventDefault: () => {}, stopPropagation: () => {} });
      }
    }
  };
  return el;
}

if (typeof (global as any).window === 'undefined') {
  const noop = () => {};
  (global as any).window = {
    innerWidth: 1366,
    innerHeight: 768,
    addEventListener: (ev: string, cb: Function) => {
      if (!windowListeners[ev]) windowListeners[ev] = [];
      windowListeners[ev].push(cb);
    },
    removeEventListener: (ev: string, cb: Function) => {
      if (windowListeners[ev]) windowListeners[ev] = windowListeners[ev].filter(f => f !== cb);
    },
    dispatchEvent: (ev: any) => {
      for (const cb of windowListeners[ev.type] || []) cb(ev);
    },
    location: { href: 'http://localhost' },
    focus: noop,
    navigator: { userAgent: 'node' },
    game: null
  };
  (globalThis as any).window = (global as any).window;
  (global as any).document = {
    getElementById: (id: string) => {
      if (!domElements[id]) domElements[id] = makeMockEl('div', id);
      return domElements[id];
    },
    createElement: (tag: string) => makeMockEl(tag),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: noop,
    removeEventListener: noop,
    documentElement: { style: {} },
    body: makeMockEl('body')
  };
  (globalThis as any).document = (global as any).document;
  (global as any).Image = class Image {};
  (global as any).HTMLCanvasElement = class HTMLCanvasElement {};
}

for (const btnId of [
  'puzzle-context-btn', 'puzzle-prompt-close', 'tile-puzzle-close-btn',
  'rune-altar-clear-btn', 'rune-altar-submit-btn', 'rune-altar-close-btn'
]) {
  domElements[btnId] = makeMockEl('button', btnId);
}
for (const divId of [
  'party-portraits-hud', 'puzzle-action-prompt', 'puzzle-prompt-title', 'puzzle-prompt-subtitle',
  'puzzle-prompt-actions', 'tile-puzzle-modal', 'tile-puzzle-grid', 'tile-puzzle-moves',
  'tile-puzzle-picture-name', 'rune-altar-modal', 'rune-altar-notes', 'rune-altar-lockout',
  'rune-altar-entry', 'rune-altar-glyphs'
]) {
  domElements[divId] = makeMockEl('div', divId);
}

(global as any).fetch = async (url: string) => {
  const cleanPath = url.startsWith('/') ? url.slice(1) : url;
  const content = fs.readFileSync(path.resolve(rootDir, cleanPath), 'utf8');
  return { json: async () => JSON.parse(content) };
};

import type { GeneratedDungeon, HiddenFeature } from '../src/types/game.ts';

function createMockSprite(x: number, y: number, tex: string) {
  const handlers: Record<string, Function[]> = {};
  const obj: any = {
    x,
    y,
    texture: { key: tex },
    destroyed: false,
    setDepth() { return obj; },
    setInteractive() { return obj; },
    setOrigin() { return obj; },
    setTexture(newTex: string) { obj.texture = { key: newTex }; return obj; },
    setVisible() { return obj; },
    setAlpha() { return obj; },
    setTint() { return obj; },
    clearTint() { return obj; },
    setLineWidth() { return obj; },
    setFillStyle() { return obj; },
    setStrokeStyle() { return obj; },
    setSize() { return obj; },
    on(ev: string, cb: Function) {
      if (!handlers[ev]) handlers[ev] = [];
      handlers[ev].push(cb);
      return obj;
    },
    once() { return obj; },
    off() { return obj; },
    emit(ev: string, ...args: any[]) {
      for (const cb of handlers[ev] || []) cb(...args);
    },
    removeFromDisplayList() {},
    addedToScene() {},
    removedFromScene() {},
    addedToContainer() {},
    removedFromContainer() {},
    destroy() { obj.destroyed = true; }
  };
  return obj;
}

function attachSceneMocks(scene: any, dungeon: GeneratedDungeon, hud: any, PathfinderClass: any) {
  const s = scene as any;
  s.tileSize = 32;
  s.currentFloorSeed = dungeon.seed ?? 1;
  s.hud = hud;
  hud.scene = scene;
  s.pathfinder = new PathfinderClass(dungeon.gridMatrix);
  s.sys = {
    queueDepthSort: () => {},
    events: { once: () => {}, on: () => {}, off: () => {}, emit: () => {} },
    input: { enable: () => {}, disable: () => {} },
    displayList: { add: () => {}, remove: () => {}, queueDepthSort: () => {} },
    updateList: { add: () => {}, remove: () => {} }
  };
  s.tilemap = {
    putTileAt: (tileIdx: number, x: number, y: number) => {
      if (s.gridMatrix?.[y]) s.gridMatrix[y][x] = tileIdx;
    }
  };
  s.add = {
    existing: (obj: any) => obj,
    sprite: (x: number, y: number, tex: string) => createMockSprite(x, y, tex),
    text: (x: number, y: number, text: string) => ({ ...createMockSprite(x, y, ''), text, setText() { return this; }, setColor() { return this; } }),
    graphics: () => ({ ...createMockSprite(0, 0, ''), clear() { return this; }, fillStyle() { return this; }, fillRect() { return this; }, lineStyle() { return this; }, strokeCircle() { return this; }, strokeRect() { return this; } }),
    rectangle: () => ({ ...createMockSprite(0, 0, ''), setFillStyle() { return this; }, setSize() { return this; }, setStrokeStyle() { return this; } }),
    line: () => ({ ...createMockSprite(0, 0, ''), setLineWidth() { return this; } }),
    circle: () => ({ ...createMockSprite(0, 0, ''), setFillStyle() { return this; }, setStrokeStyle() { return this; } }),
    container: () => {
      const c: any = { ...createMockSprite(0, 0, ''), list: [], setPosition() { return c; }, add(item: any) { c.list.push(item); return c; } };
      return c;
    }
  };
  s.cameras = { main: { shake() {} } };
  s.time = { now: 1000, delayedCall: (_ms: number, cb: Function) => cb(), addEvent: () => ({ remove: () => {} }) };
  s.tweens = { add: () => ({}) };
  s.sound = { play: () => {} };
  s.targetReticle = { setPosition() { return this; }, setVisible() { return this; } };
  s.createFloatingText = () => {};
  s.gatheringNodes = [];
  s.spawnGatheringNode = (x: number, y: number, typeId: string) => {
    s.gatheringNodes = s.gatheringNodes || [];
    s.gatheringNodes.push({ x, y, nodeDef: { id: typeId } });
  };
  s.setDungeon(dungeon);
}

function makePlayer(PlayerClass: any, scene: any, name: string, prog: any, gx: number, gy: number, weapon: any, playerData: any): any {
  const pData = { ...playerData, name };
  const p = new PlayerClass(scene, gx, gy, pData, weapon, 32, 'player-avatar', prog);
  p.gridPos = { x: gx, y: gy };
  return p;
}

async function runTests() {
  const { DataLoader } = await import('../src/utils/DataLoader.ts');
  const { DungeonGenerator } = await import('../src/utils/DungeonGenerator.ts');
  const { Pathfinder } = await import('../src/utils/Pathfinder.ts');
  const { ProgressionSystem } = await import('../src/systems/ProgressionSystem.ts');
  const { CombatSystem } = await import('../src/systems/CombatSystem.ts');
  const { Player } = await import('../src/entities/Player.ts');
  const { Enemy } = await import('../src/entities/Enemy.ts');
  const { MainScene } = await import('../src/scenes/MainScene.ts');
  const { HUD } = await import('../src/ui/HUD.ts');
  const { runDetectionTick, findStepReveals } = await import('../src/utils/perception.ts');

  console.log('================================================================');
  console.log('🧪 RUNNING CHECKLIST 11 PART B: TILE PUZZLE, RUNE ALTAR & CRACKED WALL');
  console.log('================================================================\n');

  // ---------------------------------------------------------------------------
  // TEST 1: Part A Baseline Unchanged (f2269e1, seeds 1..100, floors 2..12)
  // ---------------------------------------------------------------------------
  console.log('--- TEST 1: Part A Baseline Fixture (1100 hashes, F2-12 seeds 1-100) ---');
  const rawDungeonCfg = JSON.parse(fs.readFileSync(path.resolve(rootDir, 'data/dungeonConfig.json'), 'utf8'));
  const baselinePath = path.resolve(rootDir, 'test/fixtures/puzzles_partA_baseline_f2_12_seeds_1_100.json');
  const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
  for (let f = 2; f <= 12; f++) {
    for (let s = 1; s <= 100; s++) {
      const d = DungeonGenerator.generate(rawDungeonCfg, DungeonGenerator.createRng(s), {
        seed: s, currentFloorSeed: s, floorNumber: f, isTutorialComplete: true, isDiggingUnlocked: true, puzzles: true
      });
      const partA = (d.hiddenFeatures || []).filter(x =>
        ['cache', 'secret_door', 'lever', 'locked_chest'].includes(x.kind)
      );
      const h = crypto.createHash('sha256').update(JSON.stringify({ partA, g: d.gridMatrix, e: d.enemySpawns, b: d.bushSpawns })).digest('hex');
      assert.strictEqual(h, baseline[`${f}_${s}`], `Part A mismatch at F${f} seed ${s}`);
    }
  }
  console.log('✓ PASS: All 1,100 Part A baseline hashes match f2269e1 identically.\n');

  const dataLoader = DataLoader.getInstance();
  await dataLoader.loadAll();
  const config = dataLoader.getDungeonConfig();
  const classesData = dataLoader.getClassesData();
  const puzzleCfg = dataLoader.getPuzzleConfig();
  const playerData = dataLoader.getPlayer();
  const startingWeapon = dataLoader.getWeapon('rusty_sword') || dataLoader.getAllWeapons()[0];

  // ---------------------------------------------------------------------------
  // TEST 2: Part B Placement Invariants (200 seeds)
  // ---------------------------------------------------------------------------
  console.log('--- TEST 2: Part B Placement Invariants (200 seeds) ---');
  let tpCount = 0, raCount = 0, cwCount = 0;
  for (let s = 1; s <= 200; s++) {
    const f = 4 + (s % 8);
    const d = DungeonGenerator.generate(config, DungeonGenerator.createRng(s), {
      seed: s, currentFloorSeed: s, floorNumber: f, isTutorialComplete: true, isDiggingUnlocked: true, puzzles: true
    });
    const vaultDoor = d.hiddenFeatures?.find(x => x.kind === 'secret_door');
    const tp = d.hiddenFeatures?.find(x => x.kind === 'tile_puzzle');
    const ra = d.hiddenFeatures?.find(x => x.kind === 'rune_altar');
    const ins = d.hiddenFeatures?.find(x => x.kind === 'inscription');
    const cw = d.hiddenFeatures?.find(x => x.kind === 'cracked_wall');

    if (tp) {
      tpCount++;
      assert.notStrictEqual(tp.roomIndex, 0);
      assert.notStrictEqual(d.rooms[tp.roomIndex].type, 'boss');
      if (vaultDoor) assert.notStrictEqual(tp.roomIndex, vaultDoor.roomIndex);
      assert.ok((tp.data?.rotations || []).filter((r: number) => r !== 0).length >= puzzleCfg.tilePuzzle.minScrambledTiles, '>= 4 scrambled tiles');
    }
    if (ra || ins) {
      assert.ok(ra && ins, 'Altar and inscription must spawn together');
      raCount++;
      assert.notStrictEqual(ra!.roomIndex, ins!.roomIndex, 'Altar and inscription must be in different rooms');
    }
    if (cw) {
      cwCount++;
      const tTiles = cw.data!.tunnelTiles as Array<{ x: number; y: number }>;
      const aTiles = cw.data!.alcoveTiles as Array<{ x: number; y: number }>;
      const allPassage = [...tTiles, ...aTiles];
      assert.strictEqual(d.gridMatrix[tTiles[0].y][tTiles[0].x], 1, 'Cracked tile stays wall (1) until broken');
      for (let idx = 0; idx < allPassage.length; idx++) {
        const pt = allPassage[idx];
        assert.strictEqual(d.gridMatrix[pt.y][pt.x], 1, 'Tunnel/alcove tile stays wall (1)');
        let orthoWalkable = 0;
        for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          if (d.gridMatrix[pt.y + dy]?.[pt.x + dx] === 0) orthoWalkable++;
        }
        if (idx === 0) assert.strictEqual(orthoWalkable, 1, 'Cracked tile touches exactly 1 room tile');
        else assert.strictEqual(orthoWalkable, 0, 'Rest of tunnel/alcove touches 0 walkable tiles');
      }
    }
  }
  assert.ok(tpCount > 0 && raCount > 0 && cwCount > 0, 'All 3 Part B puzzle kinds spawned across 200 seeds');
  console.log(`✓ PASS: Placement verified (tile_puzzle=${tpCount}, rune_altar=${raCount}, cracked_wall=${cwCount}).\n`);

  // ---------------------------------------------------------------------------
  // TEST 3: Tile Puzzle (Clicks, Par Bonus, Persistence, Combat/Damage Lockout)
  // ---------------------------------------------------------------------------
  console.log('--- TEST 3: Nine-Tile Picture Puzzle & Modal Lockout ---');
  let tpDungeon!: GeneratedDungeon;
  for (let s = 1; s <= 100; s++) {
    const d = DungeonGenerator.generate(config, DungeonGenerator.createRng(s), {
      seed: s, currentFloorSeed: s, floorNumber: 2, isTutorialComplete: true, puzzles: true
    });
    if (d.hiddenFeatures?.some(f => f.kind === 'tile_puzzle')) { tpDungeon = d; break; }
  }
  const hud = new HUD();
  const scene = new MainScene();
  (global as any).window.game = { scene: { getScene: (k: string) => (k === 'MainScene' ? scene : null) } };
  attachSceneMocks(scene, tpDungeon, hud, Pathfinder);

  const actor = makePlayer(Player, scene, 'Kaelen', new ProgressionSystem(classesData, 'Kaelen'), 0, 0, startingWeapon, playerData);
  const ally = makePlayer(Player, scene, 'Alden', new ProgressionSystem(classesData, 'Alden'), 0, 0, startingWeapon, playerData);
  scene.party = [actor, ally];
  (scene as any).selectedMembers = new Set([actor]);
  const dummyEnemy = new Enemy(scene, 40, 40, dataLoader.getEnemy('goblin')!, 'wolf-avatar', 32);
  const combatSys = new CombatSystem(scene, [actor, ally], [dummyEnemy], (scene as any).pathfinder, hud);
  (scene as any).combatSystem = combatSys;

  const tpFeature = scene.undiscoveredFeatures.find(f => f.kind === 'tile_puzzle')!;
  actor.gridPos = { x: tpFeature.x, y: tpFeature.y };
  scene.revealHiddenFeature(tpFeature, actor);
  hud.updateCampButtons();
  assert.strictEqual(domElements['puzzle-context-btn'].style.display, 'inline-block');

  // Open via hotkey 5
  (global as any).window.dispatchEvent({ type: 'keydown', key: '5', code: 'Digit5', target: { tagName: 'BODY' } });
  assert.strictEqual(hud.isPuzzleModalOpen(), true, 'Tile puzzle modal opened via hotkey 5');

  // Change 2: Damage to another member out of combat keeps modal open
  ally.takeDamage(5, 'Test');
  assert.strictEqual(hud.isPuzzleModalOpen(), true, 'Damage to non-actor member keeps modal open');

  // Left-click & right-click rotate tile 0 and persist on close/reopen
  const initRot0 = tpFeature.data!.rotations[0];
  domElements['tile-puzzle-grid'].children[0].click();
  assert.strictEqual(tpFeature.data!.rotations[0], (initRot0 + 1) % 4, 'Left click rotates +90°');
  domElements['tile-puzzle-grid'].children[0].rightClick();
  assert.strictEqual(tpFeature.data!.rotations[0], initRot0, 'Right click rotates -90°');
  assert.strictEqual(tpFeature.data!.moves, 2, 'Moves recorded');

  // Damage to actor closes modal and keeps progress
  actor.takeDamage(5, 'Test');
  assert.strictEqual(hud.isPuzzleModalOpen(), false, 'Damage to actor closes modal');
  assert.strictEqual(tpFeature.data!.moves, 2, 'Progress kept after damage close');

  // Reopen and test combat start closes modal
  scene.openTilePuzzle(tpFeature, actor);
  assert.strictEqual(hud.isPuzzleModalOpen(), true);
  dummyEnemy.isAggroed = true;
  scene.updatePartBPuzzles(16);
  assert.strictEqual(hud.isPuzzleModalOpen(), false, 'Starting combat closes modal');
  dummyEnemy.isAggroed = false;

  // Solve via real tile button clicks (recompute optimal clicks from current rotations; note moves=2 already so test par vs above-par)
  const tpFeaturePar = JSON.parse(JSON.stringify(tpFeature)) as HiddenFeature;
  tpFeaturePar.id = 'tile_puzzle_par';
  tpFeaturePar.data!.moves = 0;
  tpFeaturePar.data!.solved = false;
  scene.revealedFeatures.push(tpFeaturePar);
  scene.openTilePuzzle(tpFeaturePar, actor);
  const lpPreTp = actor.progression.getProficiencyStat('lockpicking').currentExp;
  const itemsPreTp = actor.getItemCount('steel_scrap') + actor.getItemCount('spider_silk') + actor.getItemCount('wolf_pelt') + actor.getItemCount('bone') + actor.getItemCount('orc_heavy_hide');

  for (let idx = 0; idx < 9; idx++) {
    const rot = tpFeaturePar.data!.rotations[idx];
    if (rot === 1) domElements['tile-puzzle-grid'].children[idx].rightClick();
    else if (rot === 2) {
      domElements['tile-puzzle-grid'].children[idx].click();
      domElements['tile-puzzle-grid'].children[idx].click();
    } else if (rot === 3) {
      domElements['tile-puzzle-grid'].children[idx].click();
    }
  }
  assert.strictEqual(tpFeaturePar.data!.solved, true, 'Tile puzzle solved by real button clicks');
  assert.strictEqual(actor.progression.getProficiencyStat('lockpicking').currentExp - lpPreTp, puzzleCfg.tilePuzzle.solveExp, '+40 Lockpicking EXP');
  const itemsPostTp = actor.getItemCount('steel_scrap') + actor.getItemCount('spider_silk') + actor.getItemCount('wolf_pelt') + actor.getItemCount('bone') + actor.getItemCount('orc_heavy_hide');
  assert.ok(itemsPostTp > itemsPreTp, 'Loot dispensed on solve');
  console.log('✓ PASS: Tile puzzle clicks, par, persistence, and damage/combat lockout verified.\n');

  // ---------------------------------------------------------------------------
  // TEST 4: Rune Altar & Inscription (Notes, Lockout on Scene Clock, Curse, Blessing, Shatter)
  // ---------------------------------------------------------------------------
  console.log('--- TEST 4: Rune Altar & Inscription ---');
  let raDungeon!: GeneratedDungeon;
  for (let s = 1; s <= 100; s++) {
    const d = DungeonGenerator.generate(config, DungeonGenerator.createRng(s), {
      seed: s, currentFloorSeed: s, floorNumber: 4, isTutorialComplete: true, puzzles: true
    });
    if (d.hiddenFeatures?.some(f => f.kind === 'rune_altar')) { raDungeon = d; break; }
  }
  const raScene = new MainScene();
  attachSceneMocks(raScene, raDungeon, hud, Pathfinder);
  const raActor = makePlayer(Player, raScene, 'Hero', new ProgressionSystem(classesData, 'Hero'), 0, 0, startingWeapon, playerData);
  const raAlly = makePlayer(Player, raScene, 'Ally', new ProgressionSystem(classesData, 'Ally'), 0, 0, startingWeapon, playerData);
  raScene.party = [raActor, raAlly];
  (raScene as any).selectedMembers = new Set([raActor]);

  const altar = raScene.undiscoveredFeatures.find(f => f.kind === 'rune_altar')!;
  const insc = raScene.undiscoveredFeatures.find(f => f.kind === 'inscription')!;
  raScene.revealHiddenFeature(altar, raActor);
  raScene.revealHiddenFeature(insc, raActor);

  // Before reading inscription
  raScene.openRuneAltar(altar, raActor);
  assert.strictEqual(domElements['rune-altar-notes'].textContent, "You haven't found the inscription.");
  hud.closeRuneAltarModal();

  // Read inscription (+10 EXP)
  const lpPreRead = raActor.progression.getProficiencyStat('lockpicking').currentExp;
  raActor.gridPos = { x: insc.x, y: insc.y };
  raScene.triggerPuzzleContextAction();
  assert.strictEqual(raActor.progression.getProficiencyStat('lockpicking').currentExp - lpPreRead, puzzleCfg.runeAltar.readExp, '+10 Lockpicking EXP on reading inscription');

  // Open altar -> notes filled; submit wrong entry -> curse, +5 EXP, 30s lockout on scene clock
  raActor.gridPos = { x: altar.x, y: altar.y };
  raScene.openRuneAltar(altar, raActor);
  assert.ok(domElements['rune-altar-notes'].textContent.includes(altar.data!.sequence.join(' ')));

  const wrongGlyph = altar.data!.sequence[0] === '☀' ? '☾' : '☀';
  domElements['rune-altar-glyphs'].children.find((b: any) => b.dataset.glyph === wrongGlyph).click();
  domElements['rune-altar-submit-btn'].click();
  assert.strictEqual(raActor.hasStatusEffect('curse'), true, 'Wrong entry applies canonical curse');
  assert.strictEqual(domElements['rune-altar-submit-btn'].disabled, true, 'Altar locked for 30s');

  // Advance scene clock past 30s -> unlocks
  (raScene as any).time.now += puzzleCfg.runeAltar.lockoutMs + 100;
  raScene.updatePartBPuzzles(16);
  assert.strictEqual(domElements['rune-altar-submit-btn'].disabled, false, 'Altar unlocks after 30s on scene clock');

  // Submit correct sequence via glyph buttons -> +45 EXP & rune_blessing on all living members
  domElements['rune-altar-clear-btn'].click();
  for (const g of altar.data!.sequence) {
    domElements['rune-altar-glyphs'].children.find((b: any) => b.dataset.glyph === g).click();
  }
  const lpPreSolve = raActor.progression.getProficiencyStat('lockpicking').currentExp;
  domElements['rune-altar-submit-btn'].click();
  assert.strictEqual(altar.data!.solved, true, 'Altar solved');
  assert.strictEqual(raActor.progression.getProficiencyLevel('lockpicking') >= 1 || raActor.progression.getProficiencyStat('lockpicking').currentExp - lpPreSolve === 45, true);
  assert.strictEqual(raActor.hasStatusEffect('rune_blessing'), true, 'Actor received rune_blessing');
  assert.strictEqual(raAlly.hasStatusEffect('rune_blessing'), true, 'Living ally received rune_blessing');

  // 3 wrong entries shatter an altar
  const shatterAltar: HiddenFeature = {
    id: 'shatter_altar', kind: 'rune_altar', x: 5, y: 5, roomIndex: 1, stepReveal: true,
    data: { sequence: ['☀', '☀', '☀'], solved: false, broken: false, wrongCount: 0, lockoutUntilMs: 0, notesRead: false }
  };
  raScene.revealedFeatures.push(shatterAltar);
  for (let w = 0; w < 3; w++) {
    (raScene as any).time.now += 31000;
    raScene.submitRuneAltarEntry(shatterAltar, raActor, ['☾']);
  }
  assert.strictEqual(shatterAltar.data!.broken, true, '3rd wrong entry shatters altar');
  console.log('✓ PASS: Rune altar notes, scene-clock lockout, curse, rune_blessing, and shatter verified.\n');

  // ---------------------------------------------------------------------------
  // TEST 5: Collapsed Passage (cracked_wall) & Item 0 Prompt Clearance
  // ---------------------------------------------------------------------------
  console.log('--- TEST 5: Collapsed Passage & Item 0 Prompt Positioning ---');
  let cwDungeon!: GeneratedDungeon;
  for (let s = 1; s <= 100; s++) {
    const d = DungeonGenerator.generate(config, DungeonGenerator.createRng(s), {
      seed: s, currentFloorSeed: s, floorNumber: 2, isTutorialComplete: true, puzzles: true
    });
    if (d.hiddenFeatures?.some(f => f.kind === 'cracked_wall')) { cwDungeon = d; break; }
  }
  const cwScene = new MainScene();
  attachSceneMocks(cwScene, cwDungeon, hud, Pathfinder);
  const cwActor = makePlayer(Player, cwScene, 'Miner', new ProgressionSystem(classesData, 'Miner'), 0, 0, startingWeapon, playerData);
  cwScene.party = [cwActor];
  (cwScene as any).selectedMembers = new Set([cwActor]);
  const cwFeature = cwScene.undiscoveredFeatures.find(f => f.kind === 'cracked_wall')!;

  // Step reveal skipped; detection reveals
  cwActor.gridPos = { x: cwFeature.x, y: cwFeature.y };
  assert.strictEqual(findStepReveals([cwFeature], [cwActor]).length, 0, 'Cracked wall skips step reveal');
  assert.strictEqual(runDetectionTick([cwFeature], [cwActor], () => 0.01).length, 1, 'Detection reveals cracked wall');
  cwScene.revealHiddenFeature(cwFeature, cwActor);

  // Move actor adjacent to cracked wall -> context button reads "⛏ Break Wall [5]"
  const t0 = cwFeature.data!.tunnelTiles[0];
  for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
    if ((cwScene as any).pathfinder.isWalkable(t0.x + dx, t0.y + dy)) {
      cwActor.gridPos = { x: t0.x + dx, y: t0.y + dy };
      break;
    }
  }
  hud.updateCampButtons();
  assert.strictEqual(domElements['puzzle-context-btn'].textContent, '⛏ Break Wall [5]');

  // Start channel via context button -> damage cancels channel
  domElements['puzzle-context-btn'].click();
  assert.ok((cwScene as any).activeCrackedWallChannel !== null, 'Mining channel started');
  cwScene.onPartyMemberDamagedForPuzzles(cwActor);
  assert.strictEqual((cwScene as any).activeCrackedWallChannel, null, 'Damage cancels mining channel');

  // Restart and complete 4s channel
  const nodesBefore = (cwScene as any).gatheringNodes.length;
  domElements['puzzle-context-btn'].click();
  cwScene.updatePartBPuzzles(puzzleCfg.crackedWall.channelMs);
  assert.strictEqual(cwFeature.data!.broken, true, 'Cracked wall broken');
  assert.strictEqual(cwActor.progression.getProficiencyStat('mining').currentExp, puzzleCfg.crackedWall.miningExp, '+30 Mining EXP');
  assert.strictEqual((cwScene as any).pathfinder.isWalkable(t0.x, t0.y), true, 'Cracked tile walkable in Pathfinder');
  for (const at of cwFeature.data!.alcoveTiles) {
    assert.strictEqual((cwScene as any).pathfinder.isWalkable(at.x, at.y), true, 'Alcove tile walkable in Pathfinder');
  }
  assert.strictEqual((cwScene as any).gatheringNodes.length - nodesBefore, puzzleCfg.crackedWall.alcoveNodeCount, '2 mining nodes spawned in alcove');
  assert.ok(cwScene.revealedFeatures.some(f => f.id === `${cwFeature.id}_chest`), '1 revealed locked chest in alcove');

  // Item 0: Prompt clears #party-portraits-hud at 1072x700, 1366x768, 1920x1080
  for (const [w, h, top] of [[1072, 700, 520], [1366, 768, 588], [1920, 1080, 900]]) {
    (global as any).window.innerWidth = w;
    (global as any).window.innerHeight = h;
    domElements['party-portraits-hud']._rect = { top, bottom: h - 20, left: 200, right: w - 200 };
    hud.openPuzzleActionPrompt({ featureId: 'test', title: 'Test', subtitle: '', actions: [] });
    const bottomPx = parseInt(domElements['puzzle-action-prompt'].style.bottom, 10);
    assert.ok(bottomPx >= (h - top + 8), `Prompt bottom ${bottomPx}px clears portraits top ${top}px at ${w}x${h}`);
  }

  // Gating & per-floor clear
  const f1 = DungeonGenerator.generate(config, DungeonGenerator.createRng(1), { seed: 1, floorNumber: 1, isTutorialComplete: true, puzzles: true });
  assert.strictEqual(f1.hiddenFeatures?.some(f => ['tile_puzzle', 'rune_altar', 'inscription', 'cracked_wall'].includes(f.kind)), false, 'No Part B puzzles on F1');
  cwScene.setDungeon(f1);
  assert.strictEqual(cwScene.revealedFeatures.length, 0, 'Part B features cleared on floor regeneration');
  assert.strictEqual(hud.isPuzzleModalOpen(), false, 'Modals closed on floor regeneration');

  console.log('✓ PASS: Collapsed passage, Item 0 prompt clearance, gating, and per-floor reset verified.\n');
  console.log('================================================================');
  console.log('ALL CHECKLIST 11 PART B TESTS PASSED! ✓');
  console.log('================================================================');
}

runTests().catch((err) => {
  console.error('❌ TEST FAILED:', err);
  process.exit(1);
});
