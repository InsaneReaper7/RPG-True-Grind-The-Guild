// Director fix: the puzzle overlays carry .custom-modal (for the input guard) but are full-screen
// backdrops, so the base class's translate(-50%,-50%) / 580px box must be undone or they render off-screen.
import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const rule = html.match(/#tile-puzzle-modal,\s*#rune-altar-modal\s*\{[^}]*\}/)?.[0] ?? '';
assert.ok(rule, 'Puzzle overlay override rule exists');
for (const decl of ['top: 0', 'left: 0', 'transform: none', 'width: auto', 'max-width: none', 'max-height: none']) {
  assert.ok(rule.includes(decl), `Puzzle overlays override .custom-modal geometry: ${decl}`);
}
for (const id of ['tile-puzzle-modal', 'rune-altar-modal']) {
  const tag = html.match(new RegExp(`<div id="${id}"[^>]*>`))?.[0] ?? '';
  assert.ok(/class="custom-modal"/.test(tag), `${id} keeps .custom-modal for the input guard`);
  assert.ok(/inset: 0/.test(tag) && /position: fixed/.test(tag), `${id} is a fixed full-screen backdrop`);
}
console.log('✓ PASS: puzzle overlays fill the screen instead of inheriting the centred .custom-modal box.');
