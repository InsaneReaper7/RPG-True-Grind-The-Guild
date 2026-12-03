import type { AppearanceData, CharacterAppearance } from '../types/game.ts';
import { DataLoader } from '../utils/DataLoader.ts';
import { randomizeAppearance } from '../utils/appearance.ts';
import { drawAppearanceBust } from '../utils/appearanceCanvas.ts';
import { createPassiveRng } from '../utils/rng.ts';

export interface AppearancePickerOptions {
  rng?: () => number;
  appearanceData?: AppearanceData;
  seed?: number;
}

/**
 * Pure render function that mounts the character appearance picker into `container`.
 * Renders a live 96px bust preview, four labelled option rows, and a seeded Randomize button.
 */
export function renderAppearancePicker(
  container: HTMLElement,
  appearance: CharacterAppearance,
  onChange: (next: CharacterAppearance) => void,
  options?: AppearancePickerOptions
): void {
  const data = options?.appearanceData ?? DataLoader.getInstance().getAppearanceData();
  const rng = options?.rng ?? createPassiveRng(options?.seed ?? 0x5a17c3d1);

  let current: CharacterAppearance = { ...appearance };
  container.innerHTML = '';

  const root = document.createElement('div');
  root.className = 'appearance-picker';

  const previewCol = document.createElement('div');
  previewCol.className = 'appearance-preview-col';

  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  canvas.className = 'appearance-preview-canvas';
  previewCol.appendChild(canvas);

  const randomBtn = document.createElement('button');
  randomBtn.type = 'button';
  randomBtn.className = 'appearance-randomize-btn';
  randomBtn.textContent = '🎲 Randomize';
  previewCol.appendChild(randomBtn);

  const controlsCol = document.createElement('div');
  controlsCol.className = 'appearance-controls-col';

  const swatchButtons: Array<{ field: keyof CharacterAppearance; id: string; btn: HTMLButtonElement }> = [];
  let hairColorRowEl: HTMLDivElement | null = null;

  const isBaldSelected = (): boolean => {
    const def = data.hairStyles.find((s) => s.id === current.hairStyle);
    return Boolean(def?.noHair) || current.hairStyle === 'bald';
  };

  const syncUi = (): void => {
    const bald = isBaldSelected();
    try {
      const ctx = typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
      drawAppearanceBust(ctx, 96, current, data);
    } catch {
      // Headless environment without canvas 2D context
    }
    if (hairColorRowEl) {
      hairColorRowEl.classList.toggle('is-disabled', bald);
    }
    for (const item of swatchButtons) {
      const active = current[item.field] === item.id;
      item.btn.classList.toggle('selected', active);
      item.btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      if (item.field === 'hairColor') {
        item.btn.disabled = bald;
      }
    }
  };

  const addSwatchRow = (
    labelText: string,
    field: 'skinTone' | 'hairColor' | 'outfitColor',
    items: Array<{ id: string; name: string; hex: string }>
  ): HTMLDivElement => {
    const row = document.createElement('div');
    row.className = 'appearance-row';
    row.dataset.appearanceRow = field;

    const label = document.createElement('span');
    label.className = 'appearance-row-label';
    label.textContent = labelText;
    row.appendChild(label);

    const list = document.createElement('div');
    list.className = 'appearance-options';
    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'appearance-swatch-btn';
      btn.style.backgroundColor = item.hex;
      btn.title = item.name;
      btn.setAttribute('aria-label', item.name);
      btn.dataset.appearanceField = field;
      btn.dataset.appearanceId = item.id;
      btn.onclick = () => {
        if (btn.disabled) return;
        current = { ...current, [field]: item.id };
        onChange({ ...current });
        syncUi();
      };
      swatchButtons.push({ field, id: item.id, btn });
      list.appendChild(btn);
    }
    row.appendChild(list);
    controlsCol.appendChild(row);
    return row;
  };

  const addStyleRow = (): void => {
    const row = document.createElement('div');
    row.className = 'appearance-row';
    row.dataset.appearanceRow = 'hairStyle';

    const label = document.createElement('span');
    label.className = 'appearance-row-label';
    label.textContent = 'Hair';
    row.appendChild(label);

    const list = document.createElement('div');
    list.className = 'appearance-options';
    for (const style of data.hairStyles) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'appearance-style-btn';
      btn.textContent = style.name;
      btn.title = style.name;
      btn.dataset.appearanceField = 'hairStyle';
      btn.dataset.appearanceId = style.id;
      btn.onclick = () => {
        current = { ...current, hairStyle: style.id };
        onChange({ ...current });
        syncUi();
      };
      swatchButtons.push({ field: 'hairStyle', id: style.id, btn });
      list.appendChild(btn);
    }
    row.appendChild(list);
    controlsCol.appendChild(row);
  };

  addSwatchRow('Skin', 'skinTone', data.skinTones);
  addStyleRow();
  hairColorRowEl = addSwatchRow('Hair colour', 'hairColor', data.hairColors);
  addSwatchRow('Outfit', 'outfitColor', data.outfitColors);

  randomBtn.onclick = () => {
    current = randomizeAppearance(rng, data);
    onChange({ ...current });
    syncUi();
  };

  root.appendChild(previewCol);
  root.appendChild(controlsCol);
  container.appendChild(root);

  syncUi();
}
