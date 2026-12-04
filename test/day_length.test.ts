// Day length is data-driven (data/clockConfig.json), default 5 real minutes per in-game day,
// with a Debug Panel button that cycles alpha tuning values without saving them.
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const { GameState } = await import('../src/systems/GameState.ts');
const { DataLoader } = await import('../src/utils/DataLoader.ts');

const cfg = JSON.parse(fs.readFileSync(path.join(root, 'data/clockConfig.json'), 'utf8'));
assert.strictEqual(cfg.dayDurationMs, 300000, 'Default day is 5 real minutes');
assert.deepStrictEqual(DataLoader.getInstance().getClockConfig().dayDurationMs, cfg.dayDurationMs, 'DataLoader reads clockConfig.json');

const gs = GameState.getInstance();
assert.strictEqual(gs.getDayDurationMs(), 300000, 'GameState uses the data value');

// The clock advances exactly one day after dayDurationMs of real time, and not before.
const startDay = gs.getCurrentGameDay();
gs.setDayProgressMs(0);
assert.strictEqual(gs.updateClock(299999), false, 'No day change just before 5 minutes');
assert.strictEqual(gs.getCurrentGameDay(), startDay);
assert.strictEqual(gs.updateClock(1), true, 'Day advances at exactly 5 minutes');
assert.strictEqual(gs.getCurrentGameDay(), startDay + 1);
assert.strictEqual(gs.getDayProgressMs(), 0);
// A 60 s tick (the old full day) is now only a fifth of a day.
gs.updateClock(60000);
assert.ok(Math.abs(gs.getDayProgress() - 0.2) < 1e-9, '60 s is 20% of a day');

// Debug cycling walks the option list and wraps; it never touches the saved snapshot.
const seen = [gs.cycleDebugDayDuration(), gs.cycleDebugDayDuration(), gs.cycleDebugDayDuration(), gs.cycleDebugDayDuration(), gs.cycleDebugDayDuration()];
assert.deepStrictEqual(seen, [480000, 600000, 120000, 180000, 300000], 'Debug button cycles 8 → 10 → 2 → 3 → 5 min');
assert.strictEqual(gs.getDayDurationMs(), 300000);
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert.ok(html.includes('id="debug-btn-day-length"'), 'Debug Panel has the day-length button');
console.log('✓ PASS: day length is data-driven (5 min), advances exactly on time, and the debug cycle works.');
