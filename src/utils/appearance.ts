import type { AppearanceData, AppearanceRole, CharacterAppearance } from '../types/game.ts';
import { DataLoader } from './DataLoader.ts';
import { EventLog } from '../systems/EventLog.ts';

/**
 * Maps a stable character ID to its appearance role.
 * Never depends on party slot index. Unknown IDs fall back to 'hero'.
 */
export function getAppearanceRoleForCharacterId(id?: string | null): AppearanceRole {
  if (id === 'companion_1') return 'valerie';
  if (id === 'companion_2') return 'kaelen';
  if (id === 'companion_3') return 'barris';
  if (id === 'player' || id === 'hero') return 'hero';
  return 'hero';
}

export function isFixedAppearanceRole(role: AppearanceRole, appearanceData?: AppearanceData): boolean {
  const data = appearanceData ?? DataLoader.getInstance().getAppearanceData();
  return Array.isArray(data.fixed) && data.fixed.includes(role);
}

export function getFallbackAvatarKey(role: AppearanceRole): string {
  return role === 'hero' ? 'player-avatar' : 'companion-avatar';
}

export function getAppearanceTextureKey(appearance: CharacterAppearance): string {
  return `avatar-${appearance.skinTone}-${appearance.hairStyle}-${appearance.hairColor}-${appearance.outfitColor}`;
}

/**
 * Resolves a raw/partial appearance against appearance.json for the given role.
 * Fixed roles always return the data default. Unknown IDs fall back to the role
 * default and emit an EventLog warning.
 */
export function resolveAppearance(
  raw: Partial<CharacterAppearance> | null | undefined,
  role: AppearanceRole,
  appearanceData?: AppearanceData,
  onWarn?: (msg: string) => void
): CharacterAppearance {
  const data = appearanceData ?? DataLoader.getInstance().getAppearanceData();
  const roleDefault = data.defaults?.[role] ?? data.defaults.hero;

  if (isFixedAppearanceRole(role, data)) {
    return { ...roleDefault };
  }

  if (!raw || typeof raw !== 'object') {
    return { ...roleDefault };
  }

  const skinSet = new Set(data.skinTones.map((s) => s.id));
  const styleSet = new Set(data.hairStyles.map((s) => s.id));
  const hairColorSet = new Set(data.hairColors.map((s) => s.id));
  const outfitSet = new Set(data.outfitColors.map((s) => s.id));

  const invalidFields: string[] = [];

  const skinTone = typeof raw.skinTone === 'string' && skinSet.has(raw.skinTone)
    ? raw.skinTone
    : (raw.skinTone !== undefined ? (invalidFields.push(`skinTone="${String(raw.skinTone)}"`), roleDefault.skinTone) : roleDefault.skinTone);

  const hairStyle = typeof raw.hairStyle === 'string' && styleSet.has(raw.hairStyle)
    ? raw.hairStyle
    : (raw.hairStyle !== undefined ? (invalidFields.push(`hairStyle="${String(raw.hairStyle)}"`), roleDefault.hairStyle) : roleDefault.hairStyle);

  const hairColor = typeof raw.hairColor === 'string' && hairColorSet.has(raw.hairColor)
    ? raw.hairColor
    : (raw.hairColor !== undefined ? (invalidFields.push(`hairColor="${String(raw.hairColor)}"`), roleDefault.hairColor) : roleDefault.hairColor);

  const outfitColor = typeof raw.outfitColor === 'string' && outfitSet.has(raw.outfitColor)
    ? raw.outfitColor
    : (raw.outfitColor !== undefined ? (invalidFields.push(`outfitColor="${String(raw.outfitColor)}"`), roleDefault.outfitColor) : roleDefault.outfitColor);

  if (invalidFields.length > 0) {
    const warnMsg = `[Appearance] Unknown appearance ID(s) for role "${role}" (${invalidFields.join(', ')}); fell back to role default.`;
    if (onWarn) {
      onWarn(warnMsg);
    } else {
      EventLog.getInstance().add('save', warnMsg);
    }
  }

  return { skinTone, hairStyle, hairColor, outfitColor };
}

/**
 * Picks a valid random appearance using the provided deterministic RNG stream.
 */
export function randomizeAppearance(
  rng: () => number,
  appearanceData?: AppearanceData
): CharacterAppearance {
  const data = appearanceData ?? DataLoader.getInstance().getAppearanceData();
  const pick = <T extends { id: string }>(list: T[]): string => {
    const idx = Math.min(list.length - 1, Math.max(0, Math.floor(rng() * list.length)));
    return list[idx].id;
  };
  return {
    skinTone: pick(data.skinTones),
    hairStyle: pick(data.hairStyles),
    hairColor: pick(data.hairColors),
    outfitColor: pick(data.outfitColors)
  };
}
