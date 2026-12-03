import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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

const domElements: Record<string, any> = {};
const storageMap = new Map<string, string>();
let canvasContextEnabled = true;

function makeCtx(logCalls?: string[]): any {
  return new Proxy(
    {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      globalCompositeOperation: '',
      getImageData: () => ({ data: [0, 0, 0, 0] }),
      createImageData: () => ({ data: [0, 0, 0, 0] })
    },
    {
      get(target, prop) {
        if (prop in target) return (target as any)[prop];
        return (...args: any[]) => {
          if (logCalls) logCalls.push(`${String(prop)}(${args.length})`);
        };
      },
      set(target, prop, value) {
        (target as any)[prop] = value;
        if (logCalls && prop === 'fillStyle') {
          logCalls.push(`fillStyle=${String(value)}`);
        }
        return true;
      }
    }
  );
}

function makeMockEl(tag: string, id: string = ''): any {
  const attrs: Record<string, string> = {};
  const el: any = {
    tagName: tag.toUpperCase(),
    id,
    type: '',
    name: '',
    checked: false,
    title: '',
    disabled: false,
    textContent: '',
    innerText: '',
    value: '',
    width: 0,
    height: 0,
    _innerHTML: '',
    get innerHTML() {
      return el._innerHTML;
    },
    set innerHTML(v: string) {
      el._innerHTML = v;
      if (v === '') el.children = [];
    },
    dataset: {} as Record<string, string>,
    style: { display: '' } as Record<string, any>,
    children: [] as any[],
    parentElement: null as any,
    onclick: null as any,
    oncontextmenu: null as any,
    onchange: null as any,
    classList: {
      _set: new Set<string>(),
      add: (...cs: string[]) => cs.forEach((c) => el.classList._set.add(c)),
      remove: (...cs: string[]) => cs.forEach((c) => el.classList._set.delete(c)),
      toggle: (c: string, force?: boolean) => {
        if (force === true) { el.classList._set.add(c); return true; }
        if (force === false) { el.classList._set.delete(c); return false; }
        if (el.classList._set.has(c)) { el.classList._set.delete(c); return false; }
        el.classList._set.add(c);
        return true;
      },
      contains: (c: string) => el.classList._set.has(c)
    },
    getContext: () => (canvasContextEnabled ? makeCtx() : null),
    toDataURL: () => (canvasContextEnabled ? `data:image/png;base64,MOCK_${el.width}x${el.height}` : ''),
    setAttribute: (k: string, v: string) => { attrs[k] = v; },
    getAttribute: (k: string) => attrs[k] ?? null,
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
    querySelectorAll: (sel: string) => {
      const results: any[] = [];
      const walk = (node: any) => {
        for (const child of node.children || []) {
          if (sel === 'button' && child.tagName === 'BUTTON') results.push(child);
          walk(child);
        }
      };
      walk(el);
      return results;
    },
    querySelector: () => null,
    focus: () => {},
    blur: () => {},
    click: () => {
      if (!el.disabled && typeof el.onclick === 'function') {
        el.onclick({ stopPropagation: () => {} });
      }
    }
  };
  if (id) domElements[id] = el;
  return el;
}

const radioSelections: Record<string, string> = {
  'hero-weapon-kit': 'sword_and_shield',
  'recruit-weapon-kit': 'sword_and_shield'
};

(global as any).window = {
  addEventListener: () => {},
  removeEventListener: () => {},
  location: { href: 'http://localhost' },
  focus: () => {},
  navigator: { userAgent: 'node' },
  localStorage: {
    getItem: (k: string) => storageMap.get(k) ?? null,
    setItem: (k: string, v: string) => { storageMap.set(k, v); },
    removeItem: (k: string) => { storageMap.delete(k); }
  }
};
(globalThis as any).window = (global as any).window;
(globalThis as any).localStorage = (global as any).window.localStorage;

(global as any).document = {
  createElement: (tag: string) => makeMockEl(tag),
  getElementById: (id: string) => {
    if (!domElements[id]) makeMockEl('div', id);
    return domElements[id];
  },
  querySelectorAll: () => [],
  querySelector: (sel: string) => {
    const m = sel.match(/^input\[name="([^"]+)"\]:checked$/);
    if (m) {
      return { value: radioSelections[m[1]] || 'sword_and_shield' };
    }
    return null;
  },
  addEventListener: () => {},
  removeEventListener: () => {},
  documentElement: {},
  body: {}
};
(globalThis as any).document = (global as any).document;
(global as any).Image = class Image {};
(global as any).HTMLCanvasElement = class HTMLCanvasElement {};
(global as any).HTMLVideoElement = class HTMLVideoElement {};

(global as any).fetch = async (url: string) => {
  const cleanPath = url.startsWith('/') ? url.slice(1) : url;
  const content = fs.readFileSync(path.join(rootDir, cleanPath), 'utf8');
  return {
    json: async () => JSON.parse(content)
  };
};

// Pre-register creation modal elements before HUD construction
[
  'new-game-modal',
  'new-game-hero-name',
  'new-game-appearance-picker',
  'confirm-new-game-btn',
  'summon-recruit-modal',
  'recruit-name-input',
  'recruit-appearance-picker',
  'confirm-summon-recruit-btn',
  'summon-fourth-modal',
  'fourth-name-input',
  'fourth-appearance-picker',
  'confirm-summon-fourth-btn',
  'party-portraits-hud'
].forEach((id) => makeMockEl('div', id));

for (let i = 0; i < 4; i++) {
  makeMockEl('div', `party-portrait-${i}`);
  makeMockEl('div', `party-portrait-name-${i}`);
  makeMockEl('div', `party-portrait-avatar-${i}`);
  makeMockEl('div', `party-portrait-hp-bar-${i}`);
  makeMockEl('div', `party-portrait-crit-bar-${i}`);
  makeMockEl('div', `party-portrait-energy-bar-${i}`);
  makeMockEl('div', `party-portrait-status-${i}`);
  makeMockEl('div', `party-portrait-hotkey-${i}`);
}

const { DataLoader } = await import('../src/utils/DataLoader.ts');
const { GameState } = await import('../src/systems/GameState.ts');
const { HUD } = await import('../src/ui/HUD.ts');
const { Player } = await import('../src/entities/Player.ts');
const { ProgressionSystem } = await import('../src/systems/ProgressionSystem.ts');
const { TextureGenerator } = await import('../src/utils/TextureGenerator.ts');
const { EventLog } = await import('../src/systems/EventLog.ts');
const { createPassiveRng } = await import('../src/utils/rng.ts');
const {
  resolveAppearance,
  getAppearanceRoleForCharacterId,
  getAppearanceTextureKey,
  isFixedAppearanceRole
} = await import('../src/utils/appearance.ts');
const { drawAppearanceBust, getAppearanceDataUrl } = await import('../src/utils/appearanceCanvas.ts');
const { renderAppearancePicker } = await import('../src/ui/appearancePicker.ts');

const dataLoader = DataLoader.getInstance();
await dataLoader.loadAll();
const appearanceData = dataLoader.getAppearanceData();

function findPickerButton(container: any, field: string, id: string): any {
  const buttons = container.querySelectorAll('button');
  return buttons.find((b: any) => b.dataset?.appearanceField === field && b.dataset?.appearanceId === id);
}

function findRandomizeButton(container: any): any {
  const buttons = container.querySelectorAll('button');
  return buttons.find((b: any) => b.className === 'appearance-randomize-btn');
}

function createMockTextureScene() {
  const texturesMap = new Map<string, any>();
  const graphicsOps: string[] = [];
  const scene: any = {
    time: { now: 1000 },
    textures: {
      exists: (key: string) => texturesMap.has(key),
      createCanvas: (key: string, w: number, h: number) => {
        const ctx = makeCtx();
        const tex = { key, w, h, getContext: () => ctx, refresh: () => {} };
        texturesMap.set(key, tex);
        return tex;
      },
      remove: (key: string) => texturesMap.delete(key)
    },
    make: {
      graphics: () => new Proxy({}, {
        get(_t, prop) {
          if (prop === 'generateTexture') {
            return (key: string) => {
              graphicsOps.push(key);
              texturesMap.set(key, { key });
            };
          }
          return () => {};
        }
      })
    },
    add: {
      existing: (obj: any) => obj,
      sprite: (x: number, y: number, key: string) => {
        const s: any = { x, y, texture: { key }, parentContainer: null };
        return new Proxy(s, {
          get(t, prop) {
            if (prop in t) return t[prop];
            if (prop === 'setTexture') return (k: string) => { t.texture = { key: k }; return s; };
            return () => s;
          }
        });
      },
      graphics: () => {
        const g: any = { parentContainer: null };
        return new Proxy(g, {
          get(t, prop) {
            if (prop in t) return t[prop];
            return () => g;
          }
        });
      },
      text: () => {
        const txt: any = { parentContainer: null };
        return new Proxy(txt, {
          get(t, prop) {
            if (prop in t) return t[prop];
            return () => txt;
          }
        });
      },
      container: () => {
        const c: any = { parentContainer: null };
        return new Proxy(c, {
          get(t, prop) {
            if (prop in t) return t[prop];
            return () => c;
          }
        });
      }
    },
    sys: { settings: { active: true }, queueDepthSort: () => {}, displayList: { queueDepthSort: () => {} } },
    events: { on: () => {}, off: () => {} }
  };
  return { scene, texturesMap };
}

console.log('=== CHECKLIST 12: CHARACTER APPEARANCE TESTS ===\n');

// ---------------------------------------------------------------------------
// 1. New game: clicking skin, hair style, hair colour, outfit, then confirm
// ---------------------------------------------------------------------------
console.log('1. Testing New Game modal picker -> Hero appearance + texture + portrait...');
const hud = new HUD();
const { scene: texScene, texturesMap } = createMockTextureScene();
TextureGenerator.generatePlaceholderTextures(texScene, 32);

hud.openNewGameModal();
const heroPicker = domElements['new-game-appearance-picker'];
assert.ok(heroPicker.children.length > 0, 'New Game picker should mount');

findPickerButton(heroPicker, 'skinTone', 'deep').click();
findPickerButton(heroPicker, 'hairStyle', 'braid').click();
findPickerButton(heroPicker, 'hairColor', 'azure').click();
findPickerButton(heroPicker, 'outfitColor', 'crimson').click();

domElements['new-game-hero-name'].value = 'Aldric';
domElements['confirm-new-game-btn'].click();

const partyAfterNewGame = GameState.getInstance().getPartySnapshots();
assert.equal(partyAfterNewGame[0].name, 'Aldric');
assert.deepEqual(partyAfterNewGame[0].appearance, {
  skinTone: 'deep',
  hairStyle: 'braid',
  hairColor: 'azure',
  outfitColor: 'crimson'
});
const expectedHeroKey = 'avatar-deep-braid-azure-crimson';
assert.equal(partyAfterNewGame[0].avatarTextureKey, expectedHeroKey);

const ensuredHeroKey = TextureGenerator.ensureAppearanceTexture(texScene, partyAfterNewGame[0].appearance!, 'player-avatar');
assert.equal(ensuredHeroKey, expectedHeroKey);
assert.ok(texturesMap.has(expectedHeroKey), 'ensureAppearanceTexture should register derived texture');
// Calling again reuses the existing texture
assert.equal(TextureGenerator.ensureAppearanceTexture(texScene, partyAfterNewGame[0].appearance!, 'player-avatar'), expectedHeroKey);

const heroPlayer = new Player(texScene, 1, 1, dataLoader.getPlayer(), dataLoader.getWeapon('short_swords')!, 32, ensuredHeroKey, new ProgressionSystem(dataLoader.getClassesData(), 'Aldric'));
heroPlayer.restoreFromSnapshot(partyAfterNewGame[0], 1000);
hud.updatePartyPortraits([heroPlayer], new Set([0]), 0);
const heroPortraitEl = domElements['party-portrait-avatar-0'];
assert.ok(heroPortraitEl.innerHTML.includes('<img src="data:image/png;base64,'), 'Hero portrait should render bust data URL');
assert.equal(heroPortraitEl.dataset.appearanceKey, expectedHeroKey);
console.log('✓ PASS: New Game picker applies Hero appearance, texture key, and portrait.\n');

// ---------------------------------------------------------------------------
// 2. Kaelen and Barris: summon screens + renamed recruits open on role default
// ---------------------------------------------------------------------------
console.log('2. Testing Kaelen & Barris summon modals + renamed recruit role defaults...');
let summonedThirdArgs: any[] = [];
let summonedFourthArgs: any[] = [];
(global as any).window.__summonThirdPartyMember = (kitId: string, name: string, appearance: any) => {
  summonedThirdArgs = [kitId, name, appearance];
  const snap = GameState.getInstance().createBlankRecruitSnapshot(name, 'companion_2', kitId, undefined, appearance);
  GameState.getInstance().savePartySnapshot([
    ...GameState.getInstance().getPartySnapshots().map((s: any) => ({ getSnapshot: () => s }) as any),
    { getSnapshot: () => snap } as any
  ], 1000);
};
(global as any).window.__summonFourthPartyMember = (name: string, appearance: any) => {
  summonedFourthArgs = [name, appearance];
  const snap = GameState.getInstance().createFourthMemberRecruitSnapshot(dataLoader.getFourthMemberRecruitDef(), name, appearance);
  GameState.getInstance().savePartySnapshot([
    ...GameState.getInstance().getPartySnapshots().map((s: any) => ({ getSnapshot: () => s }) as any),
    { getSnapshot: () => snap } as any
  ], 1000);
};

// Kaelen
hud.openRecruitModal();
const kaelenPicker = domElements['recruit-appearance-picker'];
// Should open on kaelen default (tan, long, black, violet)
assert.ok(findPickerButton(kaelenPicker, 'skinTone', 'tan').classList.contains('selected'));
assert.ok(findPickerButton(kaelenPicker, 'hairStyle', 'long').classList.contains('selected'));
assert.ok(findPickerButton(kaelenPicker, 'hairColor', 'black').classList.contains('selected'));
assert.ok(findPickerButton(kaelenPicker, 'outfitColor', 'violet').classList.contains('selected'));

domElements['recruit-name-input'].value = 'Vance';
findPickerButton(kaelenPicker, 'skinTone', 'porcelain').click();
findPickerButton(kaelenPicker, 'hairStyle', 'cropped').click();
findPickerButton(kaelenPicker, 'hairColor', 'blonde').click();
findPickerButton(kaelenPicker, 'outfitColor', 'teal').click();
domElements['confirm-summon-recruit-btn'].click();

assert.equal(summonedThirdArgs[1], 'Vance');
assert.deepEqual(summonedThirdArgs[2], {
  skinTone: 'porcelain',
  hairStyle: 'cropped',
  hairColor: 'blonde',
  outfitColor: 'teal'
});
const kaelenSnap = GameState.getInstance().getPartySnapshots().find((s: any) => s.id === 'companion_2')!;
assert.deepEqual(kaelenSnap.appearance, summonedThirdArgs[2]);

// Barris
hud.openSummonFourthModal();
const barrisPicker = domElements['fourth-appearance-picker'];
// Should open on barris default (fair, topknot, ash, slate)
assert.ok(findPickerButton(barrisPicker, 'skinTone', 'fair').classList.contains('selected'));
assert.ok(findPickerButton(barrisPicker, 'hairStyle', 'topknot').classList.contains('selected'));
assert.ok(findPickerButton(barrisPicker, 'hairColor', 'ash').classList.contains('selected'));
assert.ok(findPickerButton(barrisPicker, 'outfitColor', 'slate').classList.contains('selected'));

domElements['fourth-name-input'].value = 'Lyra';
findPickerButton(barrisPicker, 'skinTone', 'brown').click();
findPickerButton(barrisPicker, 'hairStyle', 'ponytail').click();
findPickerButton(barrisPicker, 'hairColor', 'white').click();
findPickerButton(barrisPicker, 'outfitColor', 'rose').click();
domElements['confirm-summon-fourth-btn'].click();

assert.equal(summonedFourthArgs[0], 'Lyra');
assert.deepEqual(summonedFourthArgs[1], {
  skinTone: 'brown',
  hairStyle: 'ponytail',
  hairColor: 'white',
  outfitColor: 'rose'
});
const barrisSnap = GameState.getInstance().getPartySnapshots().find((s: any) => s.id === 'companion_3')!;
assert.deepEqual(barrisSnap.appearance, summonedFourthArgs[1]);
console.log('✓ PASS: Kaelen & Barris summon screens open on role defaults and apply custom appearances.\n');

// ---------------------------------------------------------------------------
// 3. Valerie: fixed look from data, no picker, overrides tampered snapshot
// ---------------------------------------------------------------------------
console.log('3. Testing Valerie fixed role & snapshot override...');
assert.equal(isFixedAppearanceRole('valerie'), true);
assert.equal(getAppearanceRoleForCharacterId('companion_1'), 'valerie');
const valerieSnap = GameState.getInstance().getPartySnapshots().find((s: any) => s.id === 'companion_1')!;
assert.deepEqual(valerieSnap.appearance, appearanceData.defaults.valerie);

const tamperedValerie = new Player(texScene, 2, 2, dataLoader.getPlayer(), dataLoader.getWeapon('bows')!, 32, 'companion-avatar', new ProgressionSystem(dataLoader.getClassesData(), 'Valerie'));
tamperedValerie.restoreFromSnapshot({
  ...valerieSnap,
  appearance: { skinTone: 'porcelain', hairStyle: 'bald', hairColor: 'azure', outfitColor: 'rose' }
}, 1000);
assert.deepEqual(tamperedValerie.appearance, appearanceData.defaults.valerie, 'Fixed role must ignore tampered snapshot appearance');
console.log('✓ PASS: Valerie uses fixed look from data and ignores snapshot overrides.\n');

// ---------------------------------------------------------------------------
// 4. Bald disables hair colour row and draws no hair; another style re-enables
// ---------------------------------------------------------------------------
console.log('4. Testing bald disables hair-colour row and draws no hair...');
const baldContainer = makeMockEl('div');
let latestAppearance: any = null;
renderAppearancePicker(baldContainer, { ...appearanceData.defaults.hero }, (next) => { latestAppearance = next; }, { seed: 101 });

findPickerButton(baldContainer, 'hairStyle', 'bald').click();
assert.equal(latestAppearance.hairStyle, 'bald');
for (const hc of appearanceData.hairColors) {
  const btn = findPickerButton(baldContainer, 'hairColor', hc.id);
  assert.equal(btn.disabled, true, `Hair colour button ${hc.id} should be disabled when bald is selected`);
}

// Verify drawAppearanceBust does not use hairHex when bald is selected
const baldDrawCalls: string[] = [];
drawAppearanceBust(makeCtx(baldDrawCalls), 96, {
  skinTone: 'fair',
  hairStyle: 'bald',
  hairColor: 'azure', // #2f6fd1 (not used by outfit or skin)
  outfitColor: 'guild_blue'
}, appearanceData);
assert.ok(!baldDrawCalls.includes('fillStyle=#2f6fd1'), 'Bald bust must not draw with hair colour');

const styledDrawCalls: string[] = [];
drawAppearanceBust(makeCtx(styledDrawCalls), 96, {
  skinTone: 'fair',
  hairStyle: 'cropped',
  hairColor: 'azure',
  outfitColor: 'guild_blue'
}, appearanceData);
assert.ok(styledDrawCalls.includes('fillStyle=#2f6fd1'), 'Non-bald bust must draw with hair colour');

findPickerButton(baldContainer, 'hairStyle', 'cropped').click();
for (const hc of appearanceData.hairColors) {
  const btn = findPickerButton(baldContainer, 'hairColor', hc.id);
  assert.equal(btn.disabled, false, `Hair colour button ${hc.id} should re-enable after picking cropped`);
}
console.log('✓ PASS: bald disables hair-colour buttons, draws no hair, and re-enables on another style.\n');

// ---------------------------------------------------------------------------
// 5. Randomize is valid and deterministic for a given seed + click count
// ---------------------------------------------------------------------------
console.log('5. Testing seeded Randomize determinism...');
const randContainerA = makeMockEl('div');
const randContainerB = makeMockEl('div');
let randA: any = null;
let randB: any = null;
renderAppearancePicker(randContainerA, { ...appearanceData.defaults.hero }, (n) => { randA = n; }, { rng: createPassiveRng(424242) });
renderAppearancePicker(randContainerB, { ...appearanceData.defaults.hero }, (n) => { randB = n; }, { rng: createPassiveRng(424242) });

for (let k = 0; k < 4; k++) {
  findRandomizeButton(randContainerA).click();
  findRandomizeButton(randContainerB).click();
}
assert.deepEqual(randA, randB, 'Same seed and click count must yield identical randomized appearance');
assert.ok(appearanceData.skinTones.some((s) => s.id === randA.skinTone));
assert.ok(appearanceData.hairStyles.some((s) => s.id === randA.hairStyle));
assert.ok(appearanceData.hairColors.some((s) => s.id === randA.hairColor));
assert.ok(appearanceData.outfitColors.some((s) => s.id === randA.outfitColor));
console.log('✓ PASS: Randomize produces valid IDs and is deterministic per seed.\n');

// ---------------------------------------------------------------------------
// 6. Saves: roundtrip, old snapshot without appearance, unknown IDs + warning
// ---------------------------------------------------------------------------
console.log('6. Testing save/load roundtrip, old saves, and unknown ID fallback...');
assert.equal(GameState.getInstance().saveToDisk('test'), true);
const saveKey = Array.from(storageMap.keys())[0];
assert.ok(saveKey, 'Save key must exist in localStorage');
const rawSaved = JSON.parse(storageMap.get(saveKey)!);
const savedHeroApp = { ...rawSaved.snapshot.party[0].appearance };
assert.equal(GameState.getInstance().loadFromDisk(), true);
assert.deepEqual(GameState.getInstance().getPartySnapshots()[0].appearance, savedHeroApp, 'Appearance must survive save/load unchanged');

// Old snapshot with no appearance field
delete rawSaved.snapshot.party[0].appearance;
delete rawSaved.snapshot.party[2].appearance;
storageMap.set(saveKey, JSON.stringify(rawSaved));
assert.equal(GameState.getInstance().loadFromDisk(), true);
assert.deepEqual(GameState.getInstance().getPartySnapshots()[0].appearance, appearanceData.defaults.hero);
assert.deepEqual(GameState.getInstance().getPartySnapshots()[2].appearance, appearanceData.defaults.kaelen);

// Unknown IDs fall back to role default with EventLog warning
EventLog.getInstance().clear();
const unknownResolved = resolveAppearance(
  { skinTone: 'neon_green', hairStyle: 'mohawk_99', hairColor: 'brown', outfitColor: 'guild_blue' },
  'kaelen',
  appearanceData
);
assert.equal(unknownResolved.skinTone, appearanceData.defaults.kaelen.skinTone);
assert.equal(unknownResolved.hairStyle, appearanceData.defaults.kaelen.hairStyle);
assert.ok(
  EventLog.getInstance().getEntries().some((e) => e.msg.includes('[Appearance]') && e.msg.includes('kaelen')),
  'Unknown appearance IDs must log an EventLog warning'
);
console.log('✓ PASS: Saves roundtrip, migrate missing appearance, and warn on unknown IDs.\n');

// ---------------------------------------------------------------------------
// 7. player-avatar / companion-avatar fallbacks + headless no-canvas fallback
// ---------------------------------------------------------------------------
console.log('7. Testing player-avatar / companion-avatar fallbacks and headless no-canvas mode...');
assert.ok(texturesMap.has('player-avatar'), 'player-avatar must still exist');
assert.ok(texturesMap.has('companion-avatar'), 'companion-avatar must still exist');

canvasContextEnabled = false;
const headlessNoCtxUrl = getAppearanceDataUrl({ skinTone: 'deep', hairStyle: 'topknot', hairColor: 'white', outfitColor: 'teal' }, 28);
assert.equal(headlessNoCtxUrl, '', 'getAppearanceDataUrl must return empty string when canvas 2D context is unavailable');

const headlessScene: any = { textures: { exists: () => false } };
assert.equal(TextureGenerator.ensureAppearanceTexture(headlessScene, appearanceData.defaults.hero, 'player-avatar'), 'player-avatar');
assert.equal(TextureGenerator.ensureAppearanceTexture(headlessScene, appearanceData.defaults.kaelen, 'companion-avatar'), 'companion-avatar');

// Portrait keeps role icon when data URL is empty
const fallbackHero = new Player(texScene, 1, 1, dataLoader.getPlayer(), dataLoader.getWeapon('short_swords')!, 32, 'player-avatar', new ProgressionSystem(dataLoader.getClassesData(), 'Hero'));
fallbackHero.appearance = { skinTone: 'deep', hairStyle: 'topknot', hairColor: 'white', outfitColor: 'teal' };
hud.updatePartyPortraits([fallbackHero], new Set([0]), 0);
assert.equal(domElements['party-portrait-avatar-0'].innerText, '👑', 'Portrait must keep role icon when canvas is unavailable');
canvasContextEnabled = true;
console.log('✓ PASS: Fallback textures and headless no-canvas fallback verified.\n');

console.log('🎉 ALL CHECKLIST 12 APPEARANCE TESTS PASSED!');
