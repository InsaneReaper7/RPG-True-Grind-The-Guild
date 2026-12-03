import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import Module from 'node:module';
import { fileURLToPath } from 'node:url';

// Intercept phaser3spectorjs if Phaser probes for it in Node
const originalRequire = (Module as any).prototype.require;
(Module as any).prototype.require = function (id: string) {
  if (id === 'phaser3spectorjs') return {};
  return originalRequire.apply(this, arguments);
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

// DOM + Window mocks for Phaser + HUD in Node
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
    style: {} as Record<string, any>,
    disabled: false,
    textContent: '',
    innerText: '',
    innerHTML: '',
    value: '',
    children: [] as any[],
    parentElement: null as any,
    onclick: null as any,
    onchange: null as any,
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
    }
  };
  return el;
}

if (typeof (global as any).window === 'undefined') {
  const noop = () => {};
  const dummyCtx: any = new Proxy(
    { fillStyle: '', globalCompositeOperation: '', getImageData: () => ({ data: [0, 0, 0, 0] }), createImageData: () => ({ data: [0, 0, 0, 0] }) },
    { get: (t, p) => (p in t ? (t as any)[p] : noop), set: (t, p, v) => { (t as any)[p] = v; return true; } }
  );
  (global as any).window = {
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

// Pre-register puzzle DOM elements with button tag
domElements['puzzle-context-btn'] = makeMockEl('button', 'puzzle-context-btn');
domElements['puzzle-action-prompt'] = makeMockEl('div', 'puzzle-action-prompt');
domElements['puzzle-prompt-title'] = makeMockEl('span', 'puzzle-prompt-title');
domElements['puzzle-prompt-subtitle'] = makeMockEl('div', 'puzzle-prompt-subtitle');
domElements['puzzle-prompt-actions'] = makeMockEl('div', 'puzzle-prompt-actions');
domElements['puzzle-prompt-close'] = makeMockEl('button', 'puzzle-prompt-close');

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
  s.tweens = { add: () => ({}) };
  s.sound = { play: () => {} };
  s.targetReticle = { setPosition() { return this; }, setVisible() { return this; } };
  s.cameras = { main: { shake() {} } };
  s.time = { now: 1000, delayedCall: (_ms: number, cb: Function) => cb(), addEvent: () => ({ remove: () => {} }) };
  s.createFloatingText = () => {};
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
  const { runDetectionTick, findStepReveals, computeDetectionChance } = await import('../src/utils/perception.ts');

  console.log('================================================================');
  console.log('🧪 RUNNING CHECKLIST 11 PART A: PUZZLES, VAULTS, LEVERS & CHESTS');
  console.log('================================================================\n');

  const dataLoader = DataLoader.getInstance();
  await dataLoader.loadAll();
  const config = dataLoader.getDungeonConfig();
  const classesData = dataLoader.getClassesData();
  const puzzleCfg = dataLoader.getPuzzleConfig();
  const playerData = dataLoader.getPlayer();
  const startingWeapon = dataLoader.getWeapon('rusty_sword') || dataLoader.getAllWeapons()[0];

  assert.ok(puzzleCfg.vault.minFloor === 3, 'puzzleConfig.json loaded');

  // ---------------------------------------------------------------------------
  // TEST 1: Determinism (puzzles: true vs puzzles: false) + Seal Check + Empty Doorways
  // ---------------------------------------------------------------------------
  console.log('--- TEST 1: Determinism, Seal Check & Empty Doorways (200 seeds) ---');
  let vaultsFound = 0;
  for (let seed = 1; seed <= 50; seed++) {
    const off = DungeonGenerator.generate(config, DungeonGenerator.createRng(seed), {
      seed, currentFloorSeed: seed, floorNumber: 3, isTutorialComplete: true, isDiggingUnlocked: true,
      grove: { staffObtained: false, misses: 5 }, puzzles: false
    });
    const on = DungeonGenerator.generate(config, DungeonGenerator.createRng(seed), {
      seed, currentFloorSeed: seed, floorNumber: 3, isTutorialComplete: true, isDiggingUnlocked: true,
      grove: { staffObtained: false, misses: 5 }, puzzles: true
    });

    assert.deepStrictEqual(on.hiddenCaches, off.hiddenCaches, `Seed ${seed}: hiddenCaches must match puzzles:false`);
    const offDigs = off.bushSpawns.filter(b => b.nodeTypeId === 'dig_spot');
    const onDigs = on.bushSpawns.filter(b => b.nodeTypeId === 'dig_spot');
    assert.deepStrictEqual(onDigs, offDigs, `Seed ${seed}: dig spots must match puzzles:false`);

    const door = on.hiddenFeatures?.find(f => f.kind === 'secret_door');
    if (!door) {
      const hOff = crypto.createHash('sha256').update(JSON.stringify({ g: off.gridMatrix, e: off.enemySpawns, b: off.bushSpawns })).digest('hex');
      const hOn = crypto.createHash('sha256').update(JSON.stringify({ g: on.gridMatrix, e: on.enemySpawns, b: on.bushSpawns })).digest('hex');
      assert.strictEqual(hOn, hOff, `Seed ${seed}: no-vault floor must be hash-identical`);
    } else {
      vaultsFound++;
    }
  }
  assert.ok(vaultsFound > 0, 'At least 1 vault generated across seeds 1..50 on floor 3');

  // 200 seeds: doorway tiles must never hold spawns/nodes/dig spots/caches/portal/crystal, and seal check must keep all other rooms reachable
  for (let seed = 1; seed <= 200; seed++) {
    const floorNumber = 3 + (seed % 8);
    const d = DungeonGenerator.generate(config, DungeonGenerator.createRng(seed), {
      seed, currentFloorSeed: seed, floorNumber, isTutorialComplete: true, isDiggingUnlocked: true, puzzles: true
    });
    const door = d.hiddenFeatures?.find(f => f.kind === 'secret_door');
    if (door) {
      const doorSet = new Set((door.tiles || []).map(t => `${t.x},${t.y}`));
      for (const dt of door.tiles || []) {
        assert.strictEqual(d.gridMatrix[dt.y][dt.x], 1, `Seed ${seed}: closed door tile must be unwalkable (1)`);
      }
      for (const e of d.enemySpawns) assert.ok(!doorSet.has(`${e.x},${e.y}`), `Seed ${seed}: enemy on doorway`);
      for (const b of d.bushSpawns) assert.ok(!doorSet.has(`${b.x},${b.y}`), `Seed ${seed}: node/dig_spot on doorway`);
      for (const c of d.hiddenCaches || []) assert.ok(!doorSet.has(`${c.x},${c.y}`), `Seed ${seed}: cache on doorway`);
      assert.ok(!doorSet.has(`${d.portalPos.x},${d.portalPos.y}`), 'Portal not on doorway');
      assert.ok(!doorSet.has(`${d.crystalPos.x},${d.crystalPos.y}`), 'Crystal not on doorway');

      // Verify Pathfinder reaches crystal and every non-vault room from portal
      const pf = new Pathfinder(d.gridMatrix);
      assert.ok(pf.isWalkable(d.crystalPos.x, d.crystalPos.y));
      const visited = new Set<string>([`${d.portalPos.x},${d.portalPos.y}`]);
      const q = [d.portalPos];
      while (q.length > 0) {
        const cur = q.shift()!;
        for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          const nx = cur.x + dx, ny = cur.y + dy;
          const k = `${nx},${ny}`;
          if (!visited.has(k) && pf.isWalkable(nx, ny)) {
            visited.add(k);
            q.push({ x: nx, y: ny });
          }
        }
      }
      assert.ok(visited.has(`${d.crystalPos.x},${d.crystalPos.y}`), `Seed ${seed}: crystal reachable`);
      for (const r of d.rooms) {
        if (r.id === door.roomIndex) continue;
        let hasTile = false;
        for (let y = r.y; y < r.y + r.height && !hasTile; y++) {
          for (let x = r.x; x < r.x + r.width; x++) {
            if (visited.has(`${x},${y}`)) { hasTile = true; break; }
          }
        }
        assert.ok(hasTile, `Seed ${seed}: room ${r.id} reachable with vault sealed`);
      }
    }
  }

  // Config where no room qualifies (entrance + crystal + hiddenCache occupy all 3 rooms) -> 0 vaults
  const tinyConfig = { ...config, roomCount: { min: 2, max: 2 } };
  const tinyDungeon = DungeonGenerator.generate(tinyConfig, DungeonGenerator.createRng(2), {
    seed: 2, floorNumber: 3, isTutorialComplete: true, isDiggingUnlocked: true, puzzles: true
  });
  assert.ok((tinyDungeon.hiddenCaches?.length ?? 0) >= 1, 'Tiny dungeon has cache in remaining room');
  assert.strictEqual(tinyDungeon.hiddenFeatures?.some(f => f.kind === 'secret_door'), false, 'No vault when no room qualifies');
  console.log(`✓ PASS: Determinism, seal check, and empty doorway invariants verified (${vaultsFound} vaults in F3 seeds 1..50).\n`);

  // ---------------------------------------------------------------------------
  // TEST 2: Secret Doors, Detection, Step Opt-Out & Picking via HUD / Hotkey 5
  // ---------------------------------------------------------------------------
  console.log('--- TEST 2: Secret Doors, Detection, HUD Context Button & Hotkey 5 ---');
  let vaultSeed = 1;
  let vaultDungeon!: GeneratedDungeon;
  for (let s = 1; s <= 100; s++) {
    const d = DungeonGenerator.generate(config, DungeonGenerator.createRng(s), {
      seed: s, currentFloorSeed: s, floorNumber: 3, isTutorialComplete: true, isDiggingUnlocked: true, puzzles: true
    });
    if (d.hiddenFeatures?.some(f => f.kind === 'secret_door')) {
      vaultSeed = s;
      vaultDungeon = d;
      break;
    }
  }
  assert.ok(vaultDungeon, 'Found a seed with a vault on F3');

  const hud = new HUD();
  const scene = new MainScene();
  (global as any).window.game = { scene: { getScene: (k: string) => (k === 'MainScene' ? scene : null) } };
  attachSceneMocks(scene, vaultDungeon, hud, Pathfinder);

  const actorProg = new ProgressionSystem(classesData, 'Kaelen');
  const otherProg = new ProgressionSystem(classesData, 'Alden');
  const actor = makePlayer(Player, scene, 'Kaelen', actorProg, vaultDungeon.portalPos.x, vaultDungeon.portalPos.y, startingWeapon, playerData);
  const other = makePlayer(Player, scene, 'Alden', otherProg, vaultDungeon.portalPos.x, vaultDungeon.portalPos.y, startingWeapon, playerData);
  scene.party = [actor, other];
  (scene as any).selectedMembers = new Set([actor]);

  const doorFeature = scene.undiscoveredFeatures.find(f => f.kind === 'secret_door')!;
  assert.ok(doorFeature && doorFeature.tiles && doorFeature.tiles.length > 0);
  const doorTile = doorFeature.tiles![0];

  // Unwalkable for pathfinder
  assert.strictEqual((scene as any).pathfinder.isWalkable(doorTile.x, doorTile.y), false, 'Closed door unwalkable for Pathfinder');

  // Step reveal opt-out
  actor.gridPos = { x: doorTile.x, y: doorTile.y };
  assert.strictEqual(findStepReveals([doorFeature], [actor]).length, 0, 'Secret door must not reveal by stepping');

  // Detection formula from nearest door tile
  actor.gridPos = { x: doorTile.x + 1, y: doorTile.y };
  assert.strictEqual(computeDetectionChance(0), 0.05);
  assert.strictEqual(runDetectionTick([doorFeature], [actor], () => 0.049).length, 1, 'Roll < 0.05 reveals door');
  assert.strictEqual(runDetectionTick([doorFeature], [actor], () => 0.051).length, 0, 'Roll >= 0.05 does not reveal');

  // Reveal all door tiles via revealHiddenFeature
  const percBefore = actor.progression.getProficiencyStat('perception').currentExp;
  scene.revealHiddenFeature(doorFeature, actor);
  assert.ok(scene.revealedFeatures.some(f => f.id === doorFeature.id), 'Door moved to revealedFeatures');
  assert.strictEqual(actor.progression.getProficiencyStat('perception').currentExp - percBefore, puzzleCfg.perceptionExpOnReveal.secret_door, 'Perception EXP +15');

  // Change 7 & 9: Other member has lockpicks, actor has 0 -> context button disabled with Blacksmith hint
  other.addItem('lockpick', 3);
  hud.updateCampButtons();
  assert.strictEqual(domElements['puzzle-context-btn'].style.display, 'inline-block');
  assert.strictEqual(domElements['puzzle-context-btn'].disabled, true, 'Context button disabled when actor has 0 picks');
  assert.strictEqual(domElements['puzzle-context-btn'].title, 'Craft Lockpicks at the Blacksmith');

  // Give actor 2 lockpicks, force fail then succeed via context button & hotkey 5
  actor.addItem('lockpick', 2);
  hud.updateCampButtons();
  assert.strictEqual(domElements['puzzle-context-btn'].disabled, false);
  assert.ok(domElements['puzzle-context-btn'].textContent.includes('(2 picks)'));

  // Force 2 fails (roll 0.99 >= 0.10): door does NOT break
  scene.puzzleInteractionRng = () => 0.99;
  const lpBefore = actor.progression.getProficiencyStat('lockpicking').currentExp;
  domElements['puzzle-context-btn'].click();
  assert.strictEqual(scene.isVaultClosed(doorFeature.id), true, 'Door remains closed after fail');
  assert.strictEqual(actor.getItemCount('lockpick'), 0, 'Both picks broken');
  assert.strictEqual(actor.progression.getProficiencyStat('lockpicking').currentExp - lpBefore, puzzleCfg.lockpickExp.fail * 2, '+5 EXP per fail');

  // Give 1 pick and force success via hotkey '5'
  actor.addItem('lockpick', 1);
  // Rate at Lv0 is 0.25 - 0.15 = 0.10. Roll 0.09 succeeds, roll 0.11 fails.
  let rolls = [0.50, 0.09]; // first is luckRng? Let's use constant 0.09 so luckRng doesn't interfere and pick succeeds
  scene.puzzleInteractionRng = () => 0.09;
  const lpBeforeWin = actor.progression.getProficiencyStat('lockpicking').currentExp;
  (global as any).window.dispatchEvent({ type: 'keydown', key: '5', code: 'Digit5', target: { tagName: 'BODY' } });
  assert.strictEqual(scene.isVaultClosed(doorFeature.id), false, 'Hotkey 5 opened all vault door tiles');
  for (const dt of doorFeature.tiles!) {
    assert.strictEqual((scene as any).pathfinder.isWalkable(dt.x, dt.y), true, 'Opened door tile walkable in Pathfinder');
  }
  // 10 + 40 = 50 -> Levels Lockpicking from Lv0 to Lv1 (0/54)
  assert.strictEqual(actor.progression.getProficiencyLevel('lockpicking'), 1, 'Leveled to Lockpicking Lv1 from +40 EXP');
  assert.strictEqual(actor.progression.getProficiencyStat('lockpicking').currentExp, 0, 'Exact 50/50 EXP rollover');
  console.log('✓ PASS: Secret door detection, step opt-out, actor-only picks, context button, and hotkey 5 verified.\n');

  // ---------------------------------------------------------------------------
  // TEST 3: Hidden Lever (different room, single-use, 0 EXP if already open)
  // ---------------------------------------------------------------------------
  console.log('--- TEST 3: Hidden Lever ---');
  const leverDungeon = DungeonGenerator.generate(config, DungeonGenerator.createRng(vaultSeed), {
    seed: vaultSeed, currentFloorSeed: vaultSeed, floorNumber: 3, isTutorialComplete: true, isDiggingUnlocked: true, puzzles: true
  });
  const sceneLever = new MainScene();
  attachSceneMocks(sceneLever, leverDungeon, hud, Pathfinder);
  const leverActor = makePlayer(Player, sceneLever, 'Kaelen', new ProgressionSystem(classesData, 'Kaelen'), 0, 0, startingWeapon, playerData);
  sceneLever.party = [leverActor];
  (sceneLever as any).selectedMembers = new Set([leverActor]);

  const lever = sceneLever.undiscoveredFeatures.find(f => f.kind === 'lever')!;
  const sDoor = sceneLever.undiscoveredFeatures.find(f => f.kind === 'secret_door')!;
  assert.ok(lever && sDoor, 'Vault has lever');
  assert.notStrictEqual(lever.roomIndex, sDoor.roomIndex, 'Lever is in a different room from vault');

  // Step onto lever to reveal
  leverActor.gridPos = { x: lever.x, y: lever.y };
  sceneLever.checkCacheStepping();
  assert.ok(sceneLever.revealedFeatures.some(f => f.id === lever.id), 'Lever revealed by stepping');

  // Click lever to open prompt, then click Pull Lever button
  sceneLever.openFeatureActionPrompt(lever);
  const pullBtn = domElements['puzzle-prompt-actions'].children.find((b: any) => b.dataset.puzzleAction === 'pull');
  assert.ok(pullBtn, 'Prompt has Pull Lever button');
  const lpPreLever = leverActor.progression.getProficiencyStat('lockpicking').currentExp;
  pullBtn.click();
  assert.strictEqual(sceneLever.isVaultClosed(sDoor.id), false, 'Pulling lever opened vault');
  assert.strictEqual(leverActor.progression.getProficiencyStat('lockpicking').currentExp - lpPreLever, puzzleCfg.lockpickExp.lever, '+20 EXP');

  // Second pull does nothing and gives 0 EXP
  const lpAfterLever = leverActor.progression.getProficiencyStat('lockpicking').currentExp;
  sceneLever.pullLever(lever, leverActor);
  assert.strictEqual(leverActor.progression.getProficiencyStat('lockpicking').currentExp, lpAfterLever, 'Second pull grants 0 EXP');
  console.log('✓ PASS: Hidden lever opens vault, grants +20 EXP once, and ignores second pull.\n');

  // ---------------------------------------------------------------------------
  // TEST 4: Vault Contents (Region Elite Rule) & Enemy Inert Isolation (10s)
  // ---------------------------------------------------------------------------
  console.log('--- TEST 4: Vault Contents (No Crypts Orc) & Enemy Inert Isolation ---');
  // Change 3: Crypts F3 vault must have NO orc_warrior
  const cryptVaultEnemies = vaultDungeon.enemySpawns.filter(e => e.vaultFeatureId === 'vault_door');
  for (const e of cryptVaultEnemies) {
    assert.notStrictEqual(e.enemyId, 'orc_warrior', 'Crypts F3 vault must NOT contain orc_warrior');
  }
  const vaultChest = vaultDungeon.hiddenFeatures?.find(f => f.id === 'vault_chest');
  assert.ok(vaultChest && vaultChest.data?.tier === 'sturdy' && vaultChest.data?.trapped === false, 'Vault has Sturdy non-trapped chest');

  // Abyss F6+ vault has 1 region elite
  let abyssDungeon: GeneratedDungeon | null = null;
  for (let s = 1; s <= 100; s++) {
    const d = DungeonGenerator.generate(config, DungeonGenerator.createRng(s), {
      seed: s, currentFloorSeed: s, floorNumber: 6, isTutorialComplete: true, isDiggingUnlocked: true, puzzles: true
    });
    const door = d.hiddenFeatures?.find(f => f.kind === 'secret_door');
    if (door && d.rooms[door.roomIndex].type !== 'gathering') {
      abyssDungeon = d;
      break;
    }
  }
  assert.ok(abyssDungeon, 'Found Abyss F6 combat vault');
  const abyssRegion = dataLoader.getRegionForFloor(6);
  const abyssVaultEnemies = abyssDungeon!.enemySpawns.filter(e => e.vaultFeatureId === 'vault_door');
  const eliteCount = abyssVaultEnemies.filter(e => e.enemyId === abyssRegion.eliteEnemyId).length;
  assert.strictEqual(eliteCount, 1, 'Abyss F6+ combat vault has exactly 1 region elite');

  // Change 5: Real CombatSystem update for 10s outside closed door draws 0 aggro; after open, draws aggro
  const combatScene = new MainScene();
  attachSceneMocks(combatScene, abyssDungeon!, hud, Pathfinder);
  const abyssDoor = combatScene.undiscoveredFeatures.find(f => f.kind === 'secret_door')!;
  const dTile = abyssDoor.tiles![0];
  const hero = makePlayer(Player, combatScene, 'Hero', new ProgressionSystem(classesData, 'Hero'), dTile.x, dTile.y, startingWeapon, playerData);
  // Place hero 1 tile outside closed door
  const outsideOffsets = [[1,0],[-1,0],[0,1],[0,-1]];
  for (const [ox, oy] of outsideOffsets) {
    if ((combatScene as any).pathfinder.isWalkable(dTile.x + ox, dTile.y + oy)) {
      hero.gridPos = { x: dTile.x + ox, y: dTile.y + oy };
      hero.x = hero.gridPos.x * 32 + 16;
      hero.y = hero.gridPos.y * 32 + 16;
      break;
    }
  }
  combatScene.party = [hero];

  const vaultSpawn = abyssVaultEnemies[0];
  const eDef = dataLoader.getEnemy(vaultSpawn.enemyId)!;
  const vaultEnemy = new Enemy(combatScene, dTile.x, dTile.y, eDef, 'wolf-avatar', 32);
  vaultEnemy.vaultFeatureId = 'vault_door';
  combatScene.enemies = [vaultEnemy];

  const combatSys = new CombatSystem(combatScene, [hero], [vaultEnemy], (combatScene as any).pathfinder, hud);
  (combatScene as any).combatSystem = combatSys;
  for (let tick = 0; tick < 20; tick++) {
    combatSys.update(tick * 500, 500);
  }
  assert.strictEqual(vaultEnemy.isAggroed, false, 'Vault enemy must stay unaggroed for 10s while vault is closed');

  combatScene.openVaultDoors(abyssDoor.id);
  combatSys.update(10500, 500);
  assert.strictEqual(vaultEnemy.isAggroed, true, 'Vault enemy aggros normally after door opens');
  console.log('✓ PASS: Crypts/Abyss vault contents and 10s closed-door aggro isolation verified.\n');

  // ---------------------------------------------------------------------------
  // TEST 5: Locked & Trapped Chests (Trap fires ONLY on open/failed disarm, NOT failed pick/jam)
  // ---------------------------------------------------------------------------
  console.log('--- TEST 5: Locked Chests, Jamming, Trapped Chests & Blade/Poison Traps ---');
  const chestScene = new MainScene();
  attachSceneMocks(chestScene, vaultDungeon, hud, Pathfinder);
  const chestActor = makePlayer(Player, chestScene, 'Rogue', new ProgressionSystem(classesData, 'Rogue'), 5, 5, startingWeapon, playerData);
  chestScene.party = [chestActor];
  (chestScene as any).selectedMembers = new Set([chestActor]);

  const bladeChest: HiddenFeature = {
    id: 'test_blade_chest',
    kind: 'locked_chest',
    x: 5,
    y: 6,
    roomIndex: 1,
    stepReveal: true,
    data: { tier: 'sturdy', trapped: true, trapType: 'blade', trapSpotted: false, trapDisarmed: false, trapTriggered: false, opened: false, jammed: false }
  };
  chestScene.undiscoveredFeatures = [bladeChest];
  chestScene.puzzleInteractionRng = () => 0.99; // miss trap perception & fail picks
  chestScene.revealHiddenFeature(bladeChest, chestActor);
  assert.strictEqual(bladeChest.data!.trapSpotted, false, 'Trap unspotted on 0.99 roll');

  // Failed 3-pick attempt jams chest and MUST NOT fire trap (Change 6)
  chestActor.addItem('lockpick', 3);
  const hpBeforeJam = chestActor.hp;
  chestScene.pickLockedChest(bladeChest, chestActor);
  assert.strictEqual(bladeChest.data!.jammed, true, 'Chest jammed after 3 failed picks');
  assert.strictEqual(bladeChest.data!.trapTriggered, false, 'Jammed chest NEVER fires trap');
  assert.strictEqual(chestActor.hp, hpBeforeJam, 'No blade damage on jammed chest');

  // Unspotted blade trap fires ON SUCCESSFUL PICK before loot (15% maxHp, unmitigated)
  const bladeChest2: HiddenFeature = {
    id: 'test_blade_chest_2',
    kind: 'locked_chest',
    x: 5,
    y: 6,
    roomIndex: 1,
    stepReveal: true,
    data: { tier: 'masterwork', trapped: true, trapType: 'blade', trapSpotted: false, trapDisarmed: false, trapTriggered: false, opened: false, jammed: false }
  };
  chestScene.revealedFeatures.push(bladeChest2);
  chestActor.addItem('lockpick', 1);
  chestScene.puzzleInteractionRng = () => 0.01; // succeed pick!
  const hpBeforeOpen = chestActor.hp;
  const expectedBladeDmg = Math.max(1, Math.round(chestActor.maxHp * puzzleCfg.trap.bladeDamagePercent));
  const itemsBefore = chestActor.getItemCount('steel_scrap') + chestActor.getItemCount('spider_silk') + chestActor.getItemCount('wolf_pelt') + chestActor.getItemCount('bone') + chestActor.getItemCount('orc_heavy_hide');
  chestScene.pickLockedChest(bladeChest2, chestActor);
  assert.strictEqual(bladeChest2.data!.opened, true, 'Chest opened');
  assert.strictEqual(bladeChest2.data!.trapTriggered, true, 'Blade trap fired on opening');
  assert.ok(Math.abs((hpBeforeOpen - chestActor.hp) - expectedBladeDmg) <= 0.5, `Blade trap dealt 15% maxHp (${expectedBladeDmg})`);
  const itemsAfter = chestActor.getItemCount('steel_scrap') + chestActor.getItemCount('spider_silk') + chestActor.getItemCount('wolf_pelt') + chestActor.getItemCount('bone') + chestActor.getItemCount('orc_heavy_hide');
  assert.ok(itemsAfter > itemsBefore, 'Loot dispensed on chest open');

  // Poison trap + Disarm success & fail
  const poisonChest: HiddenFeature = {
    id: 'test_poison_chest',
    kind: 'locked_chest',
    x: 5,
    y: 6,
    roomIndex: 1,
    stepReveal: true,
    data: { tier: 'simple', trapped: true, trapType: 'poison', trapSpotted: true, trapDisarmed: false, trapTriggered: false, opened: false, jammed: false }
  };
  chestScene.revealedFeatures.push(poisonChest);
  chestActor.addItem('lockpick', 2);
  chestScene.puzzleInteractionRng = () => 0.99; // fail disarm -> fires poison trap immediately
  chestScene.disarmChestTrap(poisonChest, chestActor);
  assert.strictEqual(poisonChest.data!.trapTriggered, true, 'Failed disarm fires poison trap');
  assert.strictEqual(chestActor.hasStatusEffect('poison'), true, 'Poison status applied');

  // Disarm success (+25 EXP)
  const disarmChest: HiddenFeature = {
    id: 'test_disarm_chest',
    kind: 'locked_chest',
    x: 5,
    y: 6,
    roomIndex: 1,
    stepReveal: true,
    data: { tier: 'simple', trapped: true, trapType: 'blade', trapSpotted: true, trapDisarmed: false, trapTriggered: false, opened: false, jammed: false }
  };
  chestScene.revealedFeatures.push(disarmChest);
  chestActor.addItem('lockpick', 1);
  chestScene.puzzleInteractionRng = () => 0.01;
  const lpBeforeDisarm = chestActor.progression.getProficiencyStat('lockpicking').currentExp;
  chestScene.disarmChestTrap(disarmChest, chestActor);
  assert.strictEqual(disarmChest.data!.trapDisarmed, true, 'Trap disarmed');
  assert.strictEqual(chestActor.progression.getProficiencyStat('lockpicking').currentExp - lpBeforeDisarm, puzzleCfg.lockpickExp.disarm, '+25 EXP on disarm');
  console.log('✓ PASS: Locked chests, jamming, blade/poison traps, and disarming verified.\n');

  // ---------------------------------------------------------------------------
  // TEST 6: Gating & Per-Floor State Reset (Change 9)
  // ---------------------------------------------------------------------------
  console.log('--- TEST 6: Gating & Per-Floor State Reset ---');
  const f1 = DungeonGenerator.generate(config, DungeonGenerator.createRng(vaultSeed), {
    seed: vaultSeed, floorNumber: 1, isTutorialComplete: true, puzzles: true
  });
  assert.strictEqual(f1.hiddenFeatures?.some(f => f.kind !== 'cache'), false, 'Floor 1 has no vaults or chests');

  const noTut = DungeonGenerator.generate(config, DungeonGenerator.createRng(vaultSeed), {
    seed: vaultSeed, floorNumber: 5, isTutorialComplete: false, puzzles: true
  });
  assert.strictEqual(noTut.hiddenFeatures?.length, 0, 'Pre-tutorial floor has no hidden features');

  // Regenerate from Floor A (revealed & opened) to Floor B -> zero leftover sprites/features/markers
  const regenScene = new MainScene();
  attachSceneMocks(regenScene, vaultDungeon, hud, Pathfinder);
  const regenDoor = regenScene.undiscoveredFeatures.find(f => f.kind === 'secret_door')!;
  regenScene.revealHiddenFeature(regenDoor, actor);
  regenScene.openVaultDoors(regenDoor.id);
  assert.ok(regenScene.revealedFeatures.length > 0);

  regenScene.setDungeon(f1);
  assert.strictEqual(regenScene.revealedFeatures.length, 0, 'revealedFeatures cleared on floor regeneration');
  assert.strictEqual((regenScene as any).puzzleFeatureSprites.size, 0, 'puzzleFeatureSprites cleared on floor regeneration');
  assert.strictEqual((regenScene as any).puzzleTrapMarkers.size, 0, 'puzzleTrapMarkers cleared on floor regeneration');
  assert.strictEqual((regenScene as any).closedVaultIds.size, 0, 'closedVaultIds cleared on floor regeneration');
  console.log('✓ PASS: Gating and per-floor state reset verified.\n');

  console.log('================================================================');
  console.log('ALL CHECKLIST 11 PART A TESTS PASSED! ✓');
  console.log('================================================================');
}

runTests().catch((err) => {
  console.error('❌ TEST FAILED:', err);
  process.exit(1);
});
