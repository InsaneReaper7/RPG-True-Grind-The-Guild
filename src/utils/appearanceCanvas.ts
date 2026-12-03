import type { AppearanceData, CharacterAppearance } from '../types/game.ts';
import { DataLoader } from './DataLoader.ts';
import { getAppearanceTextureKey } from './appearance.ts';

const dataUrlCache = new Map<string, string>();

function findHex(list: Array<{ id: string; hex: string }>, id: string, fallback: string): string {
  return list.find((item) => item.id === id)?.hex ?? fallback;
}

/**
 * Shared bust renderer used by the 28px map token, HUD party portraits, and 96px picker preview.
 * Safe in headless environments (returns immediately if ctx is null/undefined).
 */
export function drawAppearanceBust(
  ctx: CanvasRenderingContext2D | null | undefined,
  size: number,
  appearance: CharacterAppearance,
  appearanceData?: AppearanceData
): void {
  if (!ctx || typeof ctx.beginPath !== 'function') return;
  const data = appearanceData ?? DataLoader.getInstance().getAppearanceData();
  const skinHex = findHex(data.skinTones, appearance.skinTone, '#eac4a6');
  const hairHex = findHex(data.hairColors, appearance.hairColor, '#5a3a22');
  const outfitHex = findHex(data.outfitColors, appearance.outfitColor, '#3b82f6');
  const styleDef = data.hairStyles.find((s) => s.id === appearance.hairStyle);
  const noHair = Boolean(styleDef?.noHair) || appearance.hairStyle === 'bald';

  const cx = size / 2;
  const cy = size / 2;
  const outerR = size * 0.45;
  const ringW = Math.max(1.5, size * 0.075);

  ctx.clearRect(0, 0, size, size);

  // Clip interior to the token circle
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.clip();

  // Shoulders in outfit colour
  ctx.fillStyle = outfitHex;
  ctx.beginPath();
  ctx.ellipse(cx, size * 0.92, size * 0.38, size * 0.30, 0, Math.PI, 0, false);
  ctx.closePath();
  ctx.fill();

  // Subtle neckline shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.beginPath();
  ctx.arc(cx, size * 0.64, size * 0.11, 0, Math.PI);
  ctx.fill();

  // Back hair layer (long / ponytail / braid)
  if (!noHair) {
    ctx.fillStyle = hairHex;
    if (appearance.hairStyle === 'long') {
      ctx.beginPath();
      ctx.roundRect?.(cx - size * 0.25, size * 0.34, size * 0.50, size * 0.44, size * 0.12);
      if (!ctx.roundRect) {
        ctx.rect(cx - size * 0.25, size * 0.34, size * 0.50, size * 0.44);
      }
      ctx.fill();
    } else if (appearance.hairStyle === 'ponytail') {
      ctx.beginPath();
      ctx.ellipse(cx + size * 0.22, size * 0.50, size * 0.10, size * 0.20, -0.25, 0, Math.PI * 2);
      ctx.fill();
    } else if (appearance.hairStyle === 'braid') {
      for (let b = 0; b < 3; b++) {
        ctx.beginPath();
        ctx.arc(cx - size * 0.20, size * (0.48 + b * 0.10), size * 0.065, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (appearance.hairStyle === 'topknot') {
      ctx.beginPath();
      ctx.arc(cx, size * 0.15, size * 0.10, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Head circle in skin tone
  const headY = size * 0.43;
  const headR = size * 0.215;
  ctx.fillStyle = skinHex;
  ctx.beginPath();
  ctx.arc(cx, headY, headR, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = Math.max(1, size * 0.025);
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
  ctx.stroke();

  // Front hair cap
  if (!noHair) {
    ctx.fillStyle = hairHex;
    ctx.beginPath();
    ctx.arc(cx, headY - size * 0.03, headR * 1.04, Math.PI * 1.05, Math.PI * 1.95);
    ctx.quadraticCurveTo(cx, headY - headR * 0.25, cx - headR * 1.02, headY - size * 0.01);
    ctx.closePath();
    ctx.fill();
  }

  // Eyes for readability at 28px and 96px
  ctx.fillStyle = '#1e293b';
  const eyeY = headY + size * 0.03;
  const eyeOffsetX = size * 0.075;
  const eyeR = Math.max(1, size * 0.028);
  ctx.beginPath();
  ctx.arc(cx - eyeOffsetX, eyeY, eyeR, 0, Math.PI * 2);
  ctx.arc(cx + eyeOffsetX, eyeY, eyeR, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Outer ring in outfit colour
  ctx.beginPath();
  ctx.arc(cx, cy, outerR, 0, Math.PI * 2);
  ctx.lineWidth = ringW;
  ctx.strokeStyle = outfitHex;
  ctx.stroke();
}

/**
 * Returns a cached PNG data URL for the given appearance, or '' in headless environments
 * where DOM canvas / 2D context is unavailable.
 */
export function getAppearanceDataUrl(
  appearance: CharacterAppearance,
  size: number = 28,
  appearanceData?: AppearanceData
): string {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return '';
  }
  const cacheKey = `${getAppearanceTextureKey(appearance)}:${size}`;
  const cached = dataUrlCache.get(cacheKey);
  if (cached) return cached;

  try {
    const canvas = document.createElement('canvas') as HTMLCanvasElement;
    if (!canvas || typeof canvas.getContext !== 'function') return '';
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof ctx.beginPath !== 'function') return '';
    drawAppearanceBust(ctx, size, appearance, appearanceData);
    if (typeof canvas.toDataURL !== 'function') return '';
    const url = canvas.toDataURL('image/png');
    if (url) {
      dataUrlCache.set(cacheKey, url);
    }
    return url || '';
  } catch {
    return '';
  }
}
