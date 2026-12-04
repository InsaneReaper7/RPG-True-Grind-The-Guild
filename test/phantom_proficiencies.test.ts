// Bug (owner, 2026-12-03): the Debug Panel listed every weapon ID (steel_longsword, frost_katana, ...)
// as its own "Level 0" skill. Weapons don't have their own levels: they train their shared proficiency
// (longswords, katana, ...). The entries were created by UI reads (Knowledge Base) through
// getProficiencyStat, which creates on read. They must not be created, saved, or reloaded.
import assert from 'node:assert';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
const { ProgressionSystem } = await import('../src/systems/ProgressionSystem.ts');

const p = new ProgressionSystem(undefined, 'Tester');
const defaults = new Set(p.getAllProficiencyStats().keys());
assert.ok(defaults.has('longswords') && defaults.has('katana'), 'Weapon families are real proficiencies');
assert.ok(!defaults.has('steel_longsword') && !defaults.has('frost_katana'), 'Weapon item IDs are not proficiencies');

// Read-only lookups never create entries
assert.strictEqual(p.peekProficiencyStat('steel_longsword'), undefined);
assert.ok(!p.getAllProficiencyStats().has('steel_longsword'), 'peek does not create');

// An entry created by a legacy read is dropped from the save...
p.getProficiencyStat('frost_katana');
p.addProficiencyExp('katana', 10);
const snap = p.getSnapshotData ? p.getSnapshotData() : (p as any).getSnapshot();
assert.ok(!('frost_katana' in snap.proficiencies), 'Untouched non-default entries are not saved');
assert.ok('katana' in snap.proficiencies && 'longswords' in snap.proficiencies, 'Real proficiencies are saved, even at 0');

// ...and an old save that already holds them loads clean, keeping anything with progress.
const p2 = new ProgressionSystem(undefined, 'Tester2');
p2.loadSnapshotData({ ...snap, proficiencies: { ...snap.proficiencies, steel_spear: { level: 0, currentExp: 0 }, void_halberd: 0, poison_resistance_test: { level: 0, currentExp: 5 } } });
const ids = new Set(p2.getAllProficiencyStats().keys());
assert.ok(!ids.has('steel_spear') && !ids.has('void_halberd'), 'Phantom entries from old saves are dropped');
assert.ok(ids.has('poison_resistance_test'), 'An entry with any EXP is kept');
assert.strictEqual(p2.getProficiencyStat('katana').currentExp, 10, 'Real progress is unchanged');
console.log('✓ PASS: weapon item IDs never become phantom proficiencies; old saves are cleaned.');
