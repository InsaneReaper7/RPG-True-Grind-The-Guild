import Phaser from 'phaser';
import type { CharacterAppearance } from '../types/game.ts';
import { getAppearanceTextureKey } from './appearance.ts';
import { drawAppearanceBust } from './appearanceCanvas.ts';

export class TextureGenerator {
  public static ensureAppearanceTexture(
    scene: Phaser.Scene | null | undefined,
    appearance: CharacterAppearance | null | undefined,
    fallbackKey: string = 'player-avatar'
  ): string {
    if (!appearance || !scene?.textures) {
      return fallbackKey;
    }
    const key = getAppearanceTextureKey(appearance);
    try {
      if (scene.textures.exists(key)) {
        return key;
      }
      if (typeof scene.textures.createCanvas !== 'function') {
        return fallbackKey;
      }
      const canvasTex = scene.textures.createCanvas(key, 28, 28);
      const ctx = canvasTex?.getContext?.();
      if (!canvasTex || !ctx || typeof ctx.beginPath !== 'function') {
        if (typeof scene.textures.remove === 'function' && scene.textures.exists(key)) {
          scene.textures.remove(key);
        }
        return fallbackKey;
      }
      drawAppearanceBust(ctx, 28, appearance);
      canvasTex.refresh();
      return key;
    } catch {
      return fallbackKey;
    }
  }
  public static generatePlaceholderTextures(scene: Phaser.Scene, tileSize: number = 32): void {
    // 1. Walkable Tile Texture
    if (!scene.textures.exists('tile-walkable')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x374151, 1); // Dark Slate
      g.fillRect(0, 0, tileSize, tileSize);
      g.lineStyle(1, 0x4b5563, 0.5); // Grid line border
      g.strokeRect(0, 0, tileSize, tileSize);
      g.generateTexture('tile-walkable', tileSize, tileSize);
      g.destroy();
    }

    // 2. Obstacle Tile Texture
    if (!scene.textures.exists('tile-obstacle')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x1f2937, 1);
      g.fillRect(0, 0, tileSize, tileSize);
      g.lineStyle(2, 0xd1d5db, 0.4);
      g.strokeRect(2, 2, tileSize - 4, tileSize - 4);
      g.lineBetween(4, 4, tileSize - 4, tileSize - 4);
      g.generateTexture('tile-obstacle', tileSize, tileSize);
      g.destroy();
    }

    // 2b. Milestone 44: Abyssal Depths Biome — Walkable Basalt Floor
    if (!scene.textures.exists('tile-abyssal-walkable')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Deep obsidian / midnight purple basalt base
      g.fillStyle(0x180b29, 1);
      g.fillRect(0, 0, tileSize, tileSize);
      // Dark abyssal void border
      g.lineStyle(1, 0x4c1d95, 0.7);
      g.strokeRect(0, 0, tileSize, tileSize);
      // Glowing void rune etchings & magma-vein fissures
      g.lineStyle(1.5, 0x9333ea, 0.6);
      g.lineBetween(4, tileSize / 2, tileSize / 2, 6);
      g.lineBetween(tileSize / 2, 6, tileSize - 6, tileSize / 2 + 4);
      g.lineBetween(tileSize / 2, tileSize - 6, tileSize - 4, tileSize / 2 + 4);
      // Luminous arcane rune glyph in center
      g.fillStyle(0xa855f7, 0.8);
      g.fillCircle(tileSize / 2, tileSize / 2, 2);
      g.fillStyle(0xec4899, 0.7);
      g.fillCircle(tileSize / 2 - 6, tileSize / 2 + 6, 1.5);
      g.fillCircle(tileSize / 2 + 7, tileSize / 2 - 5, 1.5);
      // Crystalline dust glints
      g.fillStyle(0x38bdf8, 0.8);
      g.fillCircle(8, 8, 1);
      g.fillCircle(tileSize - 8, tileSize - 8, 1);
      g.generateTexture('tile-abyssal-walkable', tileSize, tileSize);
      g.destroy();
    }

    // 2c. Milestone 44: Abyssal Depths Biome — Obsidian & Amethyst Obstacle Wall
    if (!scene.textures.exists('tile-abyssal-obstacle')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Pitch obsidian rock foundation
      g.fillStyle(0x0b0417, 1);
      g.fillRect(0, 0, tileSize, tileSize);
      // Heavy Amethyst crystalline frame
      g.lineStyle(2, 0x7c3aed, 0.85);
      g.strokeRect(2, 2, tileSize - 4, tileSize - 4);
      // Jagged Void crystal spires & facets
      g.fillStyle(0x6b21a8, 0.9);
      g.fillTriangle(3, 3, 12, 3, 3, 12);
      g.fillTriangle(tileSize - 3, tileSize - 3, tileSize - 12, tileSize - 3, tileSize - 3, tileSize - 12);
      // Glowing Amethyst Crystal Cluster in center
      g.fillStyle(0xa855f7, 1);
      g.fillTriangle(tileSize / 2, 5, tileSize / 2 - 6, tileSize / 2 + 4, tileSize / 2 + 6, tileSize / 2 + 4);
      g.fillStyle(0xd8b4fe, 0.9);
      g.fillTriangle(tileSize / 2, 8, tileSize / 2 - 3, tileSize / 2 + 2, tileSize / 2 + 3, tileSize / 2 + 2);
      // Glowing deep crimson/magenta void fissures
      g.lineStyle(1.5, 0xf43f5e, 0.8);
      g.lineBetween(tileSize / 2 - 6, tileSize / 2 + 4, 6, tileSize - 6);
      g.lineBetween(tileSize / 2 + 6, tileSize / 2 + 4, tileSize - 6, tileSize - 6);
      g.lineBetween(4, tileSize / 2, tileSize - 4, tileSize / 2);
      g.generateTexture('tile-abyssal-obstacle', tileSize, tileSize);
      g.destroy();
    }

    // 2d. Milestone 56: Infernal Caldera Biome — Scorched Basalt Floor with Molten Magma Veins
    if (!scene.textures.exists('tile-caldera-walkable')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Dark charred volcanic basalt base
      g.fillStyle(0x1c1917, 1);
      g.fillRect(0, 0, tileSize, tileSize);
      // Smoldering magma border
      g.lineStyle(1, 0x9a3412, 0.7);
      g.strokeRect(0, 0, tileSize, tileSize);
      // Molten lava fissures and glowing thermal cracks
      g.lineStyle(1.5, 0xea580c, 0.85);
      g.lineBetween(3, tileSize / 2 + 2, tileSize / 2 - 2, 5);
      g.lineBetween(tileSize / 2 - 2, 5, tileSize - 5, tileSize / 2 - 3);
      g.lineBetween(tileSize / 2 - 1, tileSize - 5, tileSize - 4, tileSize / 2 + 3);
      // Hot lava vein cores
      g.lineStyle(1, 0xfbbf24, 0.95);
      g.lineBetween(5, tileSize / 2 + 2, tileSize / 2 - 2, 7);
      g.lineBetween(tileSize / 2 - 2, 7, tileSize - 7, tileSize / 2 - 3);
      // Glowing incandescent magma pockets
      g.fillStyle(0xf97316, 0.9);
      g.fillCircle(tileSize / 2, tileSize / 2, 2.5);
      g.fillStyle(0xfacc15, 0.95);
      g.fillCircle(tileSize / 2, tileSize / 2, 1.2);
      g.fillStyle(0xef4444, 0.8);
      g.fillCircle(tileSize / 2 - 7, tileSize / 2 + 5, 1.8);
      g.fillCircle(tileSize / 2 + 6, tileSize / 2 - 6, 1.8);
      // White-hot ember spark glints
      g.fillStyle(0xffedd5, 0.9);
      g.fillCircle(7, 7, 1);
      g.fillCircle(tileSize - 7, tileSize - 7, 1);
      g.generateTexture('tile-caldera-walkable', tileSize, tileSize);
      g.destroy();
    }

    // 2e. Milestone 56: Infernal Caldera Biome — Obsidian & Molten Magma Obstacle Crag
    if (!scene.textures.exists('tile-caldera-obstacle')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Deep soot-black obsidian bedrock foundation
      g.fillStyle(0x0f0d0e, 1);
      g.fillRect(0, 0, tileSize, tileSize);
      // Heavy glowing volcanic rock frame
      g.lineStyle(2, 0xc2410c, 0.9);
      g.strokeRect(2, 2, tileSize - 4, tileSize - 4);
      // Jagged volcanic crag facets
      g.fillStyle(0x451a03, 0.95);
      g.fillTriangle(3, 3, 13, 3, 3, 13);
      g.fillTriangle(tileSize - 3, tileSize - 3, tileSize - 13, tileSize - 3, tileSize - 3, tileSize - 13);
      // Towering central basalt horn & sulfur crystalline spires
      g.fillStyle(0x78350f, 0.9);
      g.fillTriangle(tileSize / 2, 4, tileSize / 2 - 7, tileSize / 2 + 5, tileSize / 2 + 7, tileSize / 2 + 5);
      g.fillStyle(0xb45309, 0.9);
      g.fillTriangle(tileSize / 2, 7, tileSize / 2 - 4, tileSize / 2 + 3, tileSize / 2 + 4, tileSize / 2 + 3);
      // Bright incandescent molten lava rivers slicing through rock
      g.lineStyle(2, 0xdc2626, 0.9);
      g.lineBetween(tileSize / 2 - 5, tileSize / 2 + 5, 5, tileSize - 5);
      g.lineBetween(tileSize / 2 + 5, tileSize / 2 + 5, tileSize - 5, tileSize - 5);
      g.lineBetween(4, tileSize / 2, tileSize - 4, tileSize / 2);
      g.lineStyle(1.2, 0xf97316, 0.95);
      g.lineBetween(tileSize / 2 - 5, tileSize / 2 + 5, 5, tileSize - 5);
      g.lineBetween(tileSize / 2 + 5, tileSize / 2 + 5, tileSize - 5, tileSize - 5);
      g.lineBetween(5, tileSize / 2, tileSize - 5, tileSize / 2);
      // Incandescent brimstone core flare
      g.fillStyle(0xfacc15, 1);
      g.fillCircle(tileSize / 2, tileSize / 2 + 2, 2.5);
      g.fillStyle(0xffedd5, 1);
      g.fillCircle(tileSize / 2, tileSize / 2 + 2, 1.2);
      g.generateTexture('tile-caldera-obstacle', tileSize, tileSize);
      g.destroy();
    }

    // 2f. Third Named Region: Glacial Caverns Biome — Frosted Ice Sheet Floor with Radiant Cyan Veins
    if (!scene.textures.exists('tile-glacial-walkable')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Deep sub-zero glacial slate & packed rime base
      g.fillStyle(0x082f49, 1);
      g.fillRect(0, 0, tileSize, tileSize);
      // Rime frost border
      g.lineStyle(1, 0x0284c7, 0.75);
      g.strokeRect(0, 0, tileSize, tileSize);
      // Glacial ice fissures and frozen thermal cracks
      g.lineStyle(1.5, 0x06b6d4, 0.85);
      g.lineBetween(3, tileSize / 2 - 2, tileSize / 2 + 2, 4);
      g.lineBetween(tileSize / 2 + 2, 4, tileSize - 4, tileSize / 2 + 1);
      g.lineBetween(tileSize / 2, tileSize - 5, tileSize - 5, tileSize / 2 + 2);
      // Radiant crystalline ice fracture cores
      g.lineStyle(1, 0x67e8f9, 0.95);
      g.lineBetween(5, tileSize / 2 - 2, tileSize / 2 + 2, 6);
      g.lineBetween(tileSize / 2 + 2, 6, tileSize - 6, tileSize / 2 + 1);
      // Translucent frozen ice crystal pockets
      g.fillStyle(0x22d3ee, 0.9);
      g.fillCircle(tileSize / 2, tileSize / 2, 2.5);
      g.fillStyle(0xa5f3fc, 0.95);
      g.fillCircle(tileSize / 2, tileSize / 2, 1.2);
      g.fillStyle(0x38bdf8, 0.8);
      g.fillCircle(tileSize / 2 - 6, tileSize / 2 + 5, 1.8);
      g.fillCircle(tileSize / 2 + 6, tileSize / 2 - 6, 1.8);
      // Diamond dust frost glints
      g.fillStyle(0xf0fdf4, 0.95);
      g.fillCircle(6, 6, 1);
      g.fillCircle(tileSize - 6, tileSize - 6, 1);
      g.generateTexture('tile-glacial-walkable', tileSize, tileSize);
      g.destroy();
    }

    // 2g. Third Named Region: Glacial Caverns Biome — Permafrost Bedrock & Translucent Glacial Spire Crag
    if (!scene.textures.exists('tile-glacial-obstacle')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Pitch arctic permafrost bedrock foundation
      g.fillStyle(0x030712, 1);
      g.fillRect(0, 0, tileSize, tileSize);
      // Glacial frost crystalline frame
      g.lineStyle(2, 0x0284c7, 0.9);
      g.strokeRect(2, 2, tileSize - 4, tileSize - 4);
      // Jagged glacial ice crag facets
      g.fillStyle(0x0c4a6e, 0.95);
      g.fillTriangle(3, 3, 13, 3, 3, 13);
      g.fillTriangle(tileSize - 3, tileSize - 3, tileSize - 13, tileSize - 3, tileSize - 3, tileSize - 13);
      // Towering translucent glacial ice spire & crystalline facets
      g.fillStyle(0x0369a1, 0.9);
      g.fillTriangle(tileSize / 2, 4, tileSize / 2 - 7, tileSize / 2 + 5, tileSize / 2 + 7, tileSize / 2 + 5);
      g.fillStyle(0x38bdf8, 0.9);
      g.fillTriangle(tileSize / 2, 7, tileSize / 2 - 4, tileSize / 2 + 3, tileSize / 2 + 4, tileSize / 2 + 3);
      // Radiant sub-zero crystal fissures slicing through rock
      g.lineStyle(2, 0x0891b2, 0.9);
      g.lineBetween(tileSize / 2 - 5, tileSize / 2 + 5, 5, tileSize - 5);
      g.lineBetween(tileSize / 2 + 5, tileSize / 2 + 5, tileSize - 5, tileSize - 5);
      g.lineBetween(4, tileSize / 2, tileSize - 4, tileSize / 2);
      g.lineStyle(1.2, 0x22d3ee, 0.95);
      g.lineBetween(tileSize / 2 - 5, tileSize / 2 + 5, 5, tileSize - 5);
      g.lineBetween(tileSize / 2 + 5, tileSize / 2 + 5, tileSize - 5, tileSize - 5);
      g.lineBetween(5, tileSize / 2, tileSize - 5, tileSize / 2);
      // Diamond glacial core flare
      g.fillStyle(0x67e8f9, 1);
      g.fillCircle(tileSize / 2, tileSize / 2 + 2, 2.5);
      g.fillStyle(0xf0fdf4, 1);
      g.fillCircle(tileSize / 2, tileSize / 2 + 2, 1.2);
      g.generateTexture('tile-glacial-obstacle', tileSize, tileSize);
      g.destroy();
    }

    // 2h. Milestone — Water Terrain Generation: Quad-Biome Procedural Water Textures (3 Seamless Variants per Biome)
    const waterBiomes = [
      {
        baseKey: 'tile-water',
        baseColor: 0x0f2d4a,    // Tranquil deep subterranean azure
        causticColor: 0x163e66, // Subsurface deep azure caustic pool
        causticAlpha: 0.5,
        waveColor1: 0x38bdf8,   // Sky blue wavelet crest
        waveAlpha1: 0.7,
        waveColor2: 0x60a5fa,   // Soft periwinkle ripple shadow
        waveAlpha2: 0.4,
        glintColor1: 0xffffff,
        glintAlpha1: 0.85,
        glintColor2: 0xbae6fd,
        glintAlpha2: 0.5
      },
      {
        baseKey: 'tile-abyssal-water',
        baseColor: 0x0c0418,    // Midnight obsidian-purple void water
        causticColor: 0x270747, // Ambient void purple sheen
        causticAlpha: 0.5,
        waveColor1: 0xc084fc,   // Radiant violet void wavelet
        waveAlpha1: 0.75,
        waveColor2: 0x9333ea,   // Deep magenta void undertone
        waveAlpha2: 0.45,
        glintColor1: 0x38bdf8,  // Cyan spore sparkle
        glintAlpha1: 0.75,
        glintColor2: 0xd8b4fe,
        glintAlpha2: 0.5
      },
      {
        baseKey: 'tile-caldera-water',
        baseColor: 0x221815,    // Dark thermal mineral liquid pool (distinctly non-lava, dark charcoal-umber)
        causticColor: 0x3d251c, // Dark sulfur-mineral subsurface pool
        causticAlpha: 0.5,
        waveColor1: 0xd97706,   // Warm amber steam ripple crest
        waveAlpha1: 0.7,
        waveColor2: 0xb45309,   // Deep warm mineral undertone
        waveAlpha2: 0.4,
        glintColor1: 0xfef08a,  // Steam glint
        glintAlpha1: 0.85,
        glintColor2: 0xffedd5,
        glintAlpha2: 0.5
      },
      {
        baseKey: 'tile-glacial-water',
        baseColor: 0x041b29,    // Deep sub-zero glacial oceanic navy
        causticColor: 0x084259, // Subsurface cyan ice melt sheen
        causticAlpha: 0.5,
        waveColor1: 0x22d3ee,   // Sharp crystalline cyan ice-melt wavelet
        waveAlpha1: 0.8,
        waveColor2: 0x06b6d4,   // Deep radiant cyan undertone
        waveAlpha2: 0.45,
        glintColor1: 0xffffff,  // Diamond frost sparkle
        glintAlpha1: 0.9,
        glintColor2: 0xa5f3fc,
        glintAlpha2: 0.6
      }
    ];

    for (const b of waterBiomes) {
      const variantKeys = [b.baseKey, `${b.baseKey}-1`, `${b.baseKey}-2`];

      for (let v = 0; v < variantKeys.length; v++) {
        const texKey = variantKeys[v];
        if (scene.textures.exists(texKey)) continue;

        const g = scene.make.graphics({ x: 0, y: 0 });

        // Solid liquid base (no border stroke - seamless contiguous pool)
        g.fillStyle(b.baseColor, 1);
        g.fillRect(0, 0, tileSize, tileSize);

        if (v === 0) {
          // Variant 0: Upper-right primary wave, lower-left secondary wave
          g.fillStyle(b.causticColor, b.causticAlpha);
          g.fillEllipse(9, 13, 10, 5);
          g.fillEllipse(23, 23, 10, 5);

          // Primary horizontal wavelets (1px subtle peak, safe margin >= 4px)
          g.lineStyle(1.2, b.waveColor1, b.waveAlpha1);
          g.lineBetween(14, 8, 18, 7);
          g.lineBetween(18, 7, 22, 7);
          g.lineBetween(22, 7, 26, 8);

          g.lineBetween(4, 20, 8, 19);
          g.lineBetween(8, 19, 12, 19);
          g.lineBetween(12, 19, 16, 20);

          // Secondary subtle shadow undertones
          g.lineStyle(1.0, b.waveColor2, b.waveAlpha2);
          g.lineBetween(15, 10, 19, 9);
          g.lineBetween(19, 9, 23, 9);
          g.lineBetween(23, 9, 27, 10);

          g.lineBetween(5, 22, 9, 21);
          g.lineBetween(9, 21, 13, 21);
          g.lineBetween(13, 21, 17, 22);

          // Surface sparkles
          g.fillStyle(b.glintColor1, b.glintAlpha1);
          g.fillRect(20, 6, 1, 1);
          g.fillRect(10, 18, 1, 1);
          g.fillStyle(b.glintColor2, b.glintAlpha2);
          g.fillRect(5, 8, 1, 1);
          g.fillRect(27, 28, 1, 1);
        } else if (v === 1) {
          // Variant 1: Upper-left primary wave, lower-right secondary wave
          g.fillStyle(b.causticColor, b.causticAlpha);
          g.fillEllipse(22, 12, 10, 5);
          g.fillEllipse(10, 24, 10, 5);

          g.lineStyle(1.2, b.waveColor1, b.waveAlpha1);
          g.lineBetween(5, 9, 9, 8);
          g.lineBetween(9, 8, 13, 8);
          g.lineBetween(13, 8, 17, 9);

          g.lineBetween(15, 21, 19, 20);
          g.lineBetween(19, 20, 23, 20);
          g.lineBetween(23, 20, 27, 21);

          g.lineStyle(1.0, b.waveColor2, b.waveAlpha2);
          g.lineBetween(6, 11, 10, 10);
          g.lineBetween(10, 10, 14, 10);
          g.lineBetween(14, 10, 18, 11);

          g.lineBetween(16, 23, 20, 22);
          g.lineBetween(20, 22, 24, 22);
          g.lineBetween(24, 22, 28, 23);

          g.fillStyle(b.glintColor1, b.glintAlpha1);
          g.fillRect(11, 7, 1, 1);
          g.fillRect(21, 19, 1, 1);
          g.fillStyle(b.glintColor2, b.glintAlpha2);
          g.fillRect(26, 8, 1, 1);
          g.fillRect(6, 27, 1, 1);
        } else {
          // Variant 2: Mid-center primary wave, low-spread secondary wave
          g.fillStyle(b.causticColor, b.causticAlpha);
          g.fillEllipse(16, 18, 11, 5);
          g.fillEllipse(24, 8, 8, 4);

          g.lineStyle(1.2, b.waveColor1, b.waveAlpha1);
          g.lineBetween(10, 13, 14, 12);
          g.lineBetween(14, 12, 18, 12);
          g.lineBetween(18, 12, 22, 13);

          g.lineBetween(6, 25, 10, 24);
          g.lineBetween(10, 24, 14, 24);
          g.lineBetween(14, 24, 18, 25);

          g.lineStyle(1.0, b.waveColor2, b.waveAlpha2);
          g.lineBetween(11, 15, 15, 14);
          g.lineBetween(15, 14, 19, 14);
          g.lineBetween(19, 14, 23, 15);

          g.lineBetween(7, 27, 11, 26);
          g.lineBetween(11, 26, 15, 26);
          g.lineBetween(15, 26, 19, 27);

          g.fillStyle(b.glintColor1, b.glintAlpha1);
          g.fillRect(16, 11, 1, 1);
          g.fillRect(12, 23, 1, 1);
          g.fillStyle(b.glintColor2, b.glintAlpha2);
          g.fillRect(25, 14, 1, 1);
          g.fillRect(8, 9, 1, 1);
        }

        g.generateTexture(texKey, tileSize, tileSize);
        g.destroy();
      }
    }

    // 3. Player Avatar Texture (Blue Circle with Sword indicator)
    if (!scene.textures.exists('player-avatar')) {
      const size = 28;
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x3b82f6, 1); // Bright Blue
      g.fillCircle(size / 2, size / 2, size / 2 - 2);
      g.lineStyle(2, 0x60a5fa, 1);
      g.strokeCircle(size / 2, size / 2, size / 2 - 2);
      // Sword icon
      g.lineStyle(2, 0xffffff, 1);
      g.lineBetween(size / 2 - 4, size / 2 + 4, size / 2 + 4, size / 2 - 4);
      g.generateTexture('player-avatar', size, size);
      g.destroy();
    }

    // 3b. Companion Avatar Texture (Purple Circle with Dual Daggers icon)
    if (!scene.textures.exists('companion-avatar')) {
      const size = 28;
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x8b5cf6, 1); // Violet / Purple
      g.fillCircle(size / 2, size / 2, size / 2 - 2);
      g.lineStyle(2, 0xc4b5fd, 1);
      g.strokeCircle(size / 2, size / 2, size / 2 - 2);
      // Dual Dagger crossing icon
      g.lineStyle(2, 0xffffff, 1);
      g.lineBetween(size / 2 - 4, size / 2 + 4, size / 2 + 4, size / 2 - 4);
      g.lineBetween(size / 2 - 4, size / 2 - 4, size / 2 + 4, size / 2 + 4);
      g.generateTexture('companion-avatar', size, size);
      g.destroy();
    }

    // 3c. Merchant Avatar Texture (Amber/Gold Circle with Gold Coin icon)
    if (!scene.textures.exists('merchant-avatar')) {
      const size = 28;
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xd97706, 1); // Amber / Gold
      g.fillCircle(size / 2, size / 2, size / 2 - 2);
      g.lineStyle(2, 0xfde68a, 1);
      g.strokeCircle(size / 2, size / 2, size / 2 - 2);
      // Gold coin centre
      g.fillStyle(0xfef08a, 1);
      g.fillCircle(size / 2, size / 2, 4);
      g.generateTexture('merchant-avatar', size, size);
      g.destroy();
    }

    // 4. Wolf Avatar Texture (Red/Amber Diamond)
    if (!scene.textures.exists('wolf-avatar')) {
      const size = 28;
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xef4444, 1); // Red
      g.beginPath();
      g.moveTo(size / 2, 2);
      g.lineTo(size - 2, size / 2);
      g.lineTo(size / 2, size - 2);
      g.lineTo(2, size / 2);
      g.closePath();
      g.fillPath();
      g.lineStyle(2, 0xfca5a5, 1);
      g.strokePath();
      g.generateTexture('wolf-avatar', size, size);
      g.destroy();
    }

    // Cave Goat Avatar Texture (Milestone 8)
    if (!scene.textures.exists('cave_goat-avatar')) {
      const size = 28;
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xd1d5db, 1);
      g.fillCircle(size / 2, size / 2, size / 2 - 4);
      g.lineStyle(2, 0x9ca3af, 1);
      g.strokeCircle(size / 2, size / 2, size / 2 - 4);
      g.lineStyle(2, 0x78350f, 1);
      g.lineBetween(size / 2 - 4, size / 2 - 4, size / 2 - 8, size / 2 - 10);
      g.lineBetween(size / 2 + 4, size / 2 - 4, size / 2 + 8, size / 2 - 10);
      g.generateTexture('cave_goat-avatar', size, size);
      g.destroy();
    }

    // Crypt Fowl Avatar Texture (Milestone 8)
    if (!scene.textures.exists('crypt_fowl-avatar')) {
      const size = 28;
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xb45309, 1);
      g.fillCircle(size / 2, size / 2, size / 2 - 5);
      g.lineStyle(2, 0xd97706, 1);
      g.strokeCircle(size / 2, size / 2, size / 2 - 5);
      g.fillStyle(0xef4444, 1);
      g.fillCircle(size / 2, size / 2 - 8, 2.5);
      g.fillStyle(0xf59e0b, 1);
      g.fillTriangle(size / 2 + 5, size / 2 - 2, size / 2 + 5, size / 2 + 2, size / 2 + 9, size / 2);
      g.generateTexture('crypt_fowl-avatar', size, size);
      g.destroy();
    }

    // 4b. Goblin Avatar Texture (Green Diamond with pointed ear accents)
    if (!scene.textures.exists('goblin-avatar')) {
      const size = 28;
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x16a34a, 1); // Forest/Goblin Green
      g.beginPath();
      g.moveTo(size / 2, 3);
      g.lineTo(size - 2, size / 2);
      g.lineTo(size / 2, size - 3);
      g.lineTo(2, size / 2);
      g.closePath();
      g.fillPath();
      g.lineStyle(2, 0x86efac, 1);
      g.strokePath();
      // Pointed ear notches
      g.fillStyle(0x4ade80, 1);
      g.fillTriangle(2, size / 2, 0, size / 2 - 4, 4, size / 2 - 2);
      g.fillTriangle(size - 2, size / 2, size, size / 2 - 4, size - 4, size / 2 - 2);
      // Small feral eyes
      g.fillStyle(0xfef08a, 1);
      g.fillCircle(size / 2 - 4, size / 2 - 2, 2);
      g.fillCircle(size / 2 + 4, size / 2 - 2, 2);
      g.generateTexture('goblin-avatar', size, size);
      g.destroy();
    }

    // 4c. Skeleton Avatar Texture (Bone Ivory with Skull & Crossbone accents)
    if (!scene.textures.exists('skeleton-avatar')) {
      const size = 28;
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xe2e8f0, 1); // Bone Ivory
      g.fillCircle(size / 2, size / 2, size / 2 - 3);
      g.lineStyle(2, 0x94a3b8, 1);
      g.strokeCircle(size / 2, size / 2, size / 2 - 3);
      // Dark eye sockets
      g.fillStyle(0x0f172a, 1);
      g.fillCircle(size / 2 - 4, size / 2 - 2, 3);
      g.fillCircle(size / 2 + 4, size / 2 - 2, 3);
      // Nasal cavity / teeth line
      g.lineStyle(2, 0x0f172a, 1);
      g.lineBetween(size / 2 - 3, size / 2 + 5, size / 2 + 3, size / 2 + 5);
      g.generateTexture('skeleton-avatar', size, size);
      g.destroy();
    }

    // 4d. Undead Avatar Texture (Rotting Teal / Decaying Ghoul)
    if (!scene.textures.exists('undead-avatar')) {
      const size = 28;
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x0f766e, 1); // Dark Rot Teal
      g.beginPath();
      g.moveTo(size / 2, 2);
      g.lineTo(size - 3, size / 2);
      g.lineTo(size / 2, size - 2);
      g.lineTo(3, size / 2);
      g.closePath();
      g.fillPath();
      g.lineStyle(2, 0x2dd4bf, 1);
      g.strokePath();
      // Glowing eerie eyes
      g.fillStyle(0xc084fc, 1); // Eerie Violet
      g.fillCircle(size / 2 - 4, size / 2 - 2, 2.5);
      g.fillCircle(size / 2 + 4, size / 2 - 2, 2.5);
      g.generateTexture('undead-avatar', size, size);
      g.destroy();
    }

    // 4e. Slime Avatar Texture (Vibrant emerald gelatinous blob)
    if (!scene.textures.exists('slime-avatar')) {
      const size = 28;
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Gelatinous droplet blob base
      g.fillStyle(0x10b981, 0.85); // Emerald Green
      g.fillEllipse(size / 2, size / 2 + 2, 11, 9);
      g.fillCircle(size / 2, size / 2 - 2, 8);
      g.lineStyle(2, 0x34d399, 1);
      g.strokeEllipse(size / 2, size / 2 + 2, 11, 9);
      // Jelly highlight glints
      g.fillStyle(0xa7f3d0, 0.9);
      g.fillCircle(size / 2 - 4, size / 2 - 4, 3);
      g.fillCircle(size / 2 + 3, size / 2 - 6, 1.5);
      // Jelly core nucleus
      g.fillStyle(0x047857, 0.7);
      g.fillCircle(size / 2 + 1, size / 2 + 1, 3.5);
      g.generateTexture('slime-avatar', size, size);
      g.destroy();
    }

    // 4f. Goblin Archer Avatar Texture (Green Diamond with Hunting Bow)
    if (!scene.textures.exists('goblin_archer-avatar')) {
      const size = 28;
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x15803d, 1); // Darker Ranger Goblin Green
      g.beginPath();
      g.moveTo(size / 2, 3);
      g.lineTo(size - 2, size / 2);
      g.lineTo(size / 2, size - 3);
      g.lineTo(2, size / 2);
      g.closePath();
      g.fillPath();
      g.lineStyle(2, 0x86efac, 1);
      g.strokePath();
      // Pointed ear notches
      g.fillStyle(0x4ade80, 1);
      g.fillTriangle(2, size / 2, 0, size / 2 - 4, 4, size / 2 - 2);
      g.fillTriangle(size - 2, size / 2, size, size / 2 - 4, size - 4, size / 2 - 2);
      // Feral eyes
      g.fillStyle(0xfef08a, 1);
      g.fillCircle(size / 2 - 4, size / 2 - 3, 1.5);
      g.fillCircle(size / 2 + 4, size / 2 - 3, 1.5);
      // Curved wooden hunting bow across chest
      g.lineStyle(2, 0xb45309, 1); // Wood bow
      g.beginPath();
      g.arc(size / 2, size / 2 + 2, 7, Phaser.Math.DegToRad(200), Phaser.Math.DegToRad(340), false);
      g.strokePath();
      // Bowstring
      g.lineStyle(1, 0xfef08a, 0.9);
      g.lineBetween(size / 2 - 6, size / 2 + 2, size / 2 + 6, size / 2 + 2);
      // Arrow shaft
      g.lineStyle(1.5, 0xffffff, 1);
      g.lineBetween(size / 2, size / 2 - 4, size / 2, size / 2 + 5);
      g.generateTexture('goblin_archer-avatar', size, size);
      g.destroy();
    }

    // 4g. Skeleton Archer Avatar Texture (Ivory Skull with Strung Recurve Bow)
    if (!scene.textures.exists('skeleton_archer-avatar')) {
      const size = 28;
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xe2e8f0, 1); // Bone Ivory
      g.fillCircle(size / 2, size / 2, size / 2 - 3);
      g.lineStyle(2, 0x94a3b8, 1);
      g.strokeCircle(size / 2, size / 2, size / 2 - 3);
      // Dark eye sockets
      g.fillStyle(0x0f172a, 1);
      g.fillCircle(size / 2 - 4, size / 2 - 2, 2.5);
      g.fillCircle(size / 2 + 4, size / 2 - 2, 2.5);
      // Archer headband / bone notch
      g.fillStyle(0x78350f, 1);
      g.fillRect(size / 2 - 7, size / 2 - 8, 14, 2.5);
      // Strung Bow
      g.lineStyle(2, 0xd97706, 1);
      g.beginPath();
      g.arc(size / 2 + 2, size / 2 + 2, 6, Phaser.Math.DegToRad(120), Phaser.Math.DegToRad(280), false);
      g.strokePath();
      // Arrow
      g.lineStyle(1.5, 0x38bdf8, 1); // Cyan bone arrow
      g.lineBetween(size / 2 - 6, size / 2 + 2, size / 2 + 6, size / 2 + 2);
      g.generateTexture('skeleton_archer-avatar', size, size);
      g.destroy();
    }

    // 4h. Giant Spider Avatar Texture (Obsidian with Multi-legs and Ruby Eyes)
    if (!scene.textures.exists('spider-avatar')) {
      const size = 28;
      const g = scene.make.graphics({ x: 0, y: 0 });
      // 8 Arachnid legs
      g.lineStyle(2, 0x4c1d95, 1); // Deep violet chitin legs
      // Left legs
      g.lineBetween(size / 2 - 4, size / 2 - 3, 2, size / 2 - 8);
      g.lineBetween(size / 2 - 5, size / 2, 1, size / 2);
      g.lineBetween(size / 2 - 5, size / 2 + 3, 2, size / 2 + 8);
      g.lineBetween(size / 2 - 3, size / 2 + 5, 4, size / 2 + 11);
      // Right legs
      g.lineBetween(size / 2 + 4, size / 2 - 3, size - 2, size / 2 - 8);
      g.lineBetween(size / 2 + 5, size / 2, size - 1, size / 2);
      g.lineBetween(size / 2 + 5, size / 2 + 3, size - 2, size / 2 + 8);
      g.lineBetween(size / 2 + 3, size / 2 + 5, size - 4, size / 2 + 11);
      // Abdomen and Cephalothorax
      g.fillStyle(0x18181b, 1); // Obsidian black body
      g.fillCircle(size / 2, size / 2 + 3, 6);
      g.fillCircle(size / 2, size / 2 - 3, 4);
      g.lineStyle(1.5, 0x7c3aed, 0.8);
      g.strokeCircle(size / 2, size / 2 + 3, 6);
      // Ruby cluster eyes
      g.fillStyle(0xef4444, 1);
      g.fillCircle(size / 2 - 2, size / 2 - 4, 1.2);
      g.fillCircle(size / 2 + 2, size / 2 - 4, 1.2);
      g.fillCircle(size / 2 - 3, size / 2 - 2, 1);
      g.fillCircle(size / 2 + 3, size / 2 - 2, 1);
      g.generateTexture('spider-avatar', size, size);
      g.destroy();
    }

    // 4i. Orc Warrior Avatar Texture (First Elite Tier - Blood Red War Diamond with Tusks & Iron Horns)
    if (!scene.textures.exists('orc_warrior-avatar')) {
      const size = 30;
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Bulky blood-red war diamond
      g.fillStyle(0x991b1b, 1); // Dark Crimson Red
      g.beginPath();
      g.moveTo(size / 2, 2);
      g.lineTo(size - 2, size / 2);
      g.lineTo(size / 2, size - 2);
      g.lineTo(2, size / 2);
      g.closePath();
      g.fillPath();
      // Heavy iron plate border
      g.lineStyle(2.5, 0x374151, 1);
      g.strokePath();
      // Inner war rune
      g.lineStyle(1.5, 0xf59e0b, 1);
      g.lineBetween(size / 2 - 5, size / 2, size / 2 + 5, size / 2);
      g.lineBetween(size / 2, size / 2 - 5, size / 2, size / 2 + 5);
      // Iron Horned Spikes
      g.fillStyle(0x475569, 1);
      g.fillTriangle(size / 2 - 7, 6, size / 2 - 11, 0, size / 2 - 4, 4);
      g.fillTriangle(size / 2 + 7, 6, size / 2 + 11, 0, size / 2 + 4, 4);
      // Ivory war tusks curving upward
      g.fillStyle(0xf8fafc, 1);
      g.fillTriangle(size / 2 - 5, size / 2 + 4, size / 2 - 7, size / 2 - 1, size / 2 - 3, size / 2 + 2);
      g.fillTriangle(size / 2 + 5, size / 2 + 4, size / 2 + 7, size / 2 - 1, size / 2 + 3, size / 2 + 2);
      // Piercing glowing amber eyes
      g.fillStyle(0xfbbf24, 1);
      g.fillCircle(size / 2 - 4, size / 2 - 3, 1.8);
      g.fillCircle(size / 2 + 4, size / 2 - 3, 1.8);
      g.generateTexture('orc_warrior-avatar', size, size);
      g.destroy();
    }

    // 4j. Void Knight Avatar Texture (Milestone 29: First Epic Tier - Obsidian Void Armor with Amethyst Horns & Visor)
    if (!scene.textures.exists('void_knight-avatar')) {
      const size = 30;
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Heavy obsidian armored hexagon
      g.fillStyle(0x2e1065, 1); // Deep Midnight Void Purple
      g.beginPath();
      g.moveTo(size / 2, 2);
      g.lineTo(size - 3, 8);
      g.lineTo(size - 3, size - 8);
      g.lineTo(size / 2, size - 2);
      g.lineTo(3, size - 8);
      g.lineTo(3, 8);
      g.closePath();
      g.fillPath();

      // Royal Amethyst Plate Border
      g.lineStyle(2, 0x9333ea, 1);
      g.strokePath();

      // Amethyst Void Spikes / Pauldrons
      g.fillStyle(0x7e22ce, 1);
      g.fillTriangle(3, 8, 0, 1, 8, 4);
      g.fillTriangle(size - 3, 8, size, 1, size - 8, 4);

      // Inner Dark Visor Faceplate
      g.fillStyle(0x0f0b1e, 1);
      g.fillRoundedRect(size / 2 - 8, size / 2 - 5, 16, 10, 2);

      // Piercing glowing magenta-violet visor eye slits
      g.fillStyle(0xf0abfc, 1);
      g.fillRect(size / 2 - 6, size / 2 - 2, 4, 2);
      g.fillRect(size / 2 + 2, size / 2 - 2, 4, 2);

      // Glowing central Void Rune
      g.lineStyle(1.5, 0xd8b4fe, 1);
      g.lineBetween(size / 2, size / 2 + 4, size / 2, size - 5);
      g.lineBetween(size / 2 - 4, size / 2 + 7, size / 2 + 4, size / 2 + 7);

      g.generateTexture('void_knight-avatar', size, size);
      g.destroy();
    }

    // 4j2. Bone Warden Avatar Texture (Milestone: Area Boss - Skeletal Crypt Knight with Dark Steel Helm, Crown Horns & Glowing Eye Sockets)
    if (!scene.textures.exists('bone_warden-avatar')) {
      const size = 36;
      const g = scene.make.graphics({ x: 0, y: 0 });

      // Outer ancient crypt plate frame (weathered bone/slate)
      g.fillStyle(0x27272a, 1);
      g.beginPath();
      g.moveTo(size / 2, 3);
      g.lineTo(size - 4, 9);
      g.lineTo(size - 3, size - 6);
      g.lineTo(size / 2, size - 2);
      g.lineTo(3, size - 6);
      g.lineTo(4, 9);
      g.closePath();
      g.fillPath();

      // Ancient Silver / Ossuary Border
      g.lineStyle(2, 0xa1a1aa, 1);
      g.strokePath();

      // Skeletal Crown / Horn Crests
      g.fillStyle(0xe4e4e7, 1);
      g.fillTriangle(6, 9, 3, 2, 10, 6);
      g.fillTriangle(size - 6, 9, size - 3, 2, size - 10, 6);
      g.fillTriangle(size / 2 - 3, 4, size / 2, 0, size / 2 + 3, 4);

      // Skull Faceplate (pale bone)
      g.fillStyle(0xd4d4d8, 1);
      g.fillRoundedRect(size / 2 - 8, 10, 16, 12, 3);

      // Sunken Dark Sockets
      g.fillStyle(0x18181b, 1);
      g.fillCircle(size / 2 - 4, 15, 3);
      g.fillCircle(size / 2 + 4, 15, 3);

      // Glowing Cyan Soul Eyes
      g.fillStyle(0x38bdf8, 1);
      g.fillCircle(size / 2 - 4, 15, 1.5);
      g.fillCircle(size / 2 + 4, 15, 1.5);

      // Nasal Cavity & Teeth Grille
      g.fillStyle(0x18181b, 1);
      g.fillTriangle(size / 2 - 1, 19, size / 2, 17, size / 2 + 1, 19);
      g.lineStyle(1, 0x71717a, 1);
      g.lineBetween(size / 2 - 5, 21, size / 2 + 5, 21);
      g.lineBetween(size / 2 - 3, 20, size / 2 - 3, 22);
      g.lineBetween(size / 2, 20, size / 2, 22);
      g.lineBetween(size / 2 + 3, 20, size / 2 + 3, 22);

      // Chestplate Ossuary Inscription / Ribs
      g.lineStyle(1.5, 0xa1a1aa, 1);
      g.lineBetween(size / 2 - 6, 26, size / 2 + 6, 26);
      g.lineBetween(size / 2 - 5, 29, size / 2 + 5, 29);
      g.lineBetween(size / 2 - 3, 32, size / 2 + 3, 32);

      g.generateTexture('bone_warden-avatar', size, size);
      g.destroy();
    }

    // 4k. Abyssal Colossus Avatar Texture (Milestone 34: Boss Tier - Titanic Armored Construct with Molten Fissures & Horned Dread Crest)
    if (!scene.textures.exists('abyssal_colossus-avatar')) {
      const size = 36;
      const g = scene.make.graphics({ x: 0, y: 0 });

      // Outer titanic armor frame (dark obsidian / charcoal)
      g.fillStyle(0x18181b, 1);
      g.beginPath();
      g.moveTo(size / 2, 3);
      g.lineTo(size - 3, 9);
      g.lineTo(size - 2, size - 7);
      g.lineTo(size / 2, size - 2);
      g.lineTo(2, size - 7);
      g.lineTo(3, 9);
      g.closePath();
      g.fillPath();

      // Heavy Blood-Crimson Carapace Border
      g.lineStyle(2.5, 0xdc2626, 1);
      g.strokePath();

      // Twin Molten Magma Horns / Crest Spikes
      g.fillStyle(0x991b1b, 1);
      g.fillTriangle(3, 9, 1, 1, 9, 5);
      g.fillTriangle(size - 3, 9, size - 1, 1, size - 9, 5);
      // Horn flame tips
      g.fillStyle(0xf97316, 1);
      g.fillTriangle(3, 7, 1, 1, 7, 4);
      g.fillTriangle(size - 3, 7, size - 1, 1, size - 7, 4);

      // Heavy Spiked Pauldrons
      g.fillStyle(0x7f1d1d, 1);
      g.fillRect(0, 14, 5, 8);
      g.fillRect(size - 5, 14, 5, 8);

      // Molten magma body fissures
      g.lineStyle(1.5, 0xef4444, 1);
      g.lineBetween(size / 2, 10, size / 2, size - 8);
      g.lineBetween(size / 2 - 7, 18, size / 2 + 7, 18);
      g.lineBetween(size / 2 - 5, 25, size / 2 + 5, 25);

      // Blazing Core / Visor
      g.fillStyle(0x450a0a, 1);
      g.fillRoundedRect(size / 2 - 9, 11, 18, 9, 2);

      // Blazing Fiery Eyes & Heart Core
      g.fillStyle(0xfacc15, 1);
      g.fillRect(size / 2 - 7, 13, 4, 3);
      g.fillRect(size / 2 + 3, 13, 4, 3);

      // Molten white-hot eye pupils
      g.fillStyle(0xffffff, 1);
      g.fillRect(size / 2 - 5, 14, 2, 2);
      g.fillRect(size / 2 + 3, 14, 2, 2);

      // Magma Heart Core
      g.fillStyle(0xf97316, 1);
      g.fillCircle(size / 2, 23, 3);
      g.fillStyle(0xfef08a, 1);
      g.fillCircle(size / 2, 23, 1.5);

      g.generateTexture('abyssal_colossus-avatar', size, size);
      g.destroy();
    }

    // 4l. Glacial Sovereign Avatar Texture (Milestone — Second Boss Enemy: Sub-Zero Crystalline Monarch with Diamond Frost Spikes & Pulsing Cryo Core)
    if (!scene.textures.exists('glacial_sovereign-avatar')) {
      const size = 36;
      const g = scene.make.graphics({ x: 0, y: 0 });

      // Outer crystalline glacial carapace silhouette (deep sub-zero glacial oceanic slate)
      g.fillStyle(0x082f49, 1);
      g.beginPath();
      g.moveTo(size / 2, 2);
      g.lineTo(size - 3, 8);
      g.lineTo(size - 1, size - 8);
      g.lineTo(size / 2, size - 2);
      g.lineTo(1, size - 8);
      g.lineTo(3, 8);
      g.closePath();
      g.fillPath();

      // Sharp Radiant Cyan Rime Frost Border
      g.lineStyle(2.5, 0x06b6d4, 1);
      g.strokePath();

      // Twin Glacial Crystal Crown Horns
      g.fillStyle(0x0284c7, 1);
      g.fillTriangle(3, 8, 1, 0, 9, 4);
      g.fillTriangle(size - 3, 8, size - 1, 0, size - 9, 4);
      // Diamond ice tip accents on horns
      g.fillStyle(0x67e8f9, 1);
      g.fillTriangle(3, 6, 1, 0, 7, 3);
      g.fillTriangle(size - 3, 6, size - 1, 0, size - 7, 3);

      // Crystalline Crown Spire Center
      g.fillStyle(0x38bdf8, 1);
      g.fillTriangle(size / 2 - 3, 4, size / 2, 0, size / 2 + 3, 4);

      // Jagged Glacial Shoulder Spikes
      g.fillStyle(0x0c4a6e, 1);
      g.fillRect(0, 13, 5, 8);
      g.fillRect(size - 5, 13, 5, 8);
      g.fillStyle(0x22d3ee, 1);
      g.fillTriangle(0, 13, 0, 17, -2, 15);
      g.fillTriangle(size, 13, size, 17, size + 2, 15);

      // Sub-zero crystal lattice fissures
      g.lineStyle(1.5, 0x38bdf8, 1);
      g.lineBetween(size / 2, 9, size / 2, size - 7);
      g.lineBetween(size / 2 - 8, 17, size / 2 + 8, 17);
      g.lineBetween(size / 2 - 6, 25, size / 2 + 6, 25);
      // Diagonal crystal branch fissures
      g.lineStyle(1, 0xa5f3fc, 0.9);
      g.lineBetween(size / 2, 17, size / 2 - 5, 21);
      g.lineBetween(size / 2, 17, size / 2 + 5, 21);

      // Frozen Mask / Eye Visor Area (deep sub-zero abyss)
      g.fillStyle(0x031d2e, 1);
      g.fillRoundedRect(size / 2 - 9, 10, 18, 9, 2);

      // Glowing Piercing Frozen Azure Eyes
      g.fillStyle(0x22d3ee, 1);
      g.fillRect(size / 2 - 7, 12, 4, 3);
      g.fillRect(size / 2 + 3, 12, 4, 3);

      // Diamond Frost Eye Core Glints
      g.fillStyle(0xffffff, 1);
      g.fillRect(size / 2 - 5, 13, 2, 2);
      g.fillRect(size / 2 + 3, 13, 2, 2);

      // Pulsing Glacial Heart Crystal Core
      g.fillStyle(0x0284c7, 1);
      g.fillCircle(size / 2, 23, 3.5);
      g.fillStyle(0x06b6d4, 1);
      g.fillCircle(size / 2, 23, 2.5);
      g.fillStyle(0xe0f2fe, 1);
      g.fillCircle(size / 2, 23, 1.2);

      g.generateTexture('glacial_sovereign-avatar', size, size);
      g.destroy();
    }

    // 4m. Elemental Avatar Textures (Milestone: Magical Crafting - 10 Elemental Types)
    const elementalColors: Record<string, { outer: number; inner: number; core: number; ring: number }> = {
      fire_elemental: { outer: 0xc2410c, inner: 0xf97316, core: 0xfef08a, ring: 0xef4444 },
      water_elemental: { outer: 0x0369a1, inner: 0x0284c7, core: 0xe0f2fe, ring: 0x38bdf8 },
      ice_elemental: { outer: 0x0284c7, inner: 0x38bdf8, core: 0xffffff, ring: 0xbae6fd },
      earth_elemental: { outer: 0x78350f, inner: 0xb45309, core: 0xfef08a, ring: 0xd97706 },
      nature_elemental: { outer: 0x14532d, inner: 0x16a34a, core: 0xbef264, ring: 0x4ade80 },
      lightning_elemental: { outer: 0x6d28d9, inner: 0x8b5cf6, core: 0xfef08a, ring: 0x06b6d4 },
      wind_elemental: { outer: 0x0f766e, inner: 0x14b8a6, core: 0xf0fdfa, ring: 0xa7f3d0 },
      holy_elemental: { outer: 0xb45309, inner: 0xeab308, core: 0xffffff, ring: 0xfef08a },
      dark_elemental: { outer: 0x3b0764, inner: 0x7e22ce, core: 0xc084fc, ring: 0xa855f7 },
      arcane_elemental: { outer: 0x4c1d95, inner: 0x7c3aed, core: 0xf5d0fe, ring: 0xc084fc }
    };

    for (const [elKey, colors] of Object.entries(elementalColors)) {
      const texKey = `${elKey}-avatar`;
      if (!scene.textures.exists(texKey)) {
        const size = 30;
        const g = scene.make.graphics({ x: 0, y: 0 });
        const cx = size / 2;
        const cy = size / 2;

        // Outer pulsing energy aura
        g.fillStyle(colors.outer, 0.4);
        g.fillCircle(cx, cy, 13);

        // Radiant energy ring
        g.lineStyle(1.5, colors.ring, 0.8);
        g.strokeCircle(cx, cy, 11);

        // Elemental orb body
        g.fillStyle(colors.inner, 0.9);
        g.fillCircle(cx, cy, 8.5);

        // Bright energetic core
        g.fillStyle(colors.core, 1);
        g.fillCircle(cx, cy, 4.5);

        // Inner spark specular highlight
        g.fillStyle(0xffffff, 0.9);
        g.fillCircle(cx - 2, cy - 2, 1.5);

        // 4 orbiting elemental sparks
        g.fillStyle(colors.core, 0.85);
        g.fillCircle(cx - 9, cy, 1.5);
        g.fillCircle(cx + 9, cy, 1.5);
        g.fillCircle(cx, cy - 9, 1.5);
        g.fillCircle(cx, cy + 9, 1.5);

        g.generateTexture(texKey, size, size);
        g.destroy();
      }
    }

    // 4n. Infernal Caldera Procedural Avatars (Milestone: Band 3 Infernal Caldera)
    // Cinder Hound Avatar
    if (!scene.textures.exists('cinder_hound-avatar')) {
      const size = 28;
      const g = scene.make.graphics({ x: 0, y: 0 });
      const cx = size / 2;
      const cy = size / 2;
      // Charcoal/cinder body silhouette
      g.fillStyle(0x271714, 1);
      g.fillRoundedRect(cx - 9, cy - 6, 18, 12, 4);
      // Head
      g.fillStyle(0x3a1d17, 1);
      g.fillCircle(cx + 6, cy - 4, 5);
      // Fiery ember ears
      g.fillStyle(0xe11d48, 1);
      g.fillTriangle(cx + 5, cy - 9, cx + 8, cy - 10, cx + 7, cy - 4);
      // Glowing molten muzzle & eyes
      g.fillStyle(0xf97316, 1);
      g.fillCircle(cx + 9, cy - 4, 1.8);
      g.fillStyle(0xfef08a, 1);
      g.fillCircle(cx + 6, cy - 6, 1.2);
      // Fiery ember spine/mane
      g.fillStyle(0xf97316, 0.9);
      g.fillTriangle(cx - 6, cy - 9, cx - 3, cy - 6, cx - 8, cy - 5);
      g.fillTriangle(cx - 1, cy - 10, cx + 2, cy - 6, cx - 3, cy - 5);
      // Ember tail
      g.lineStyle(2, 0xe11d48, 0.85);
      g.lineBetween(cx - 9, cy, cx - 13, cy - 4);
      // Glowing sparks
      g.fillStyle(0xfde047, 0.8);
      g.fillCircle(cx - 4, cy + 2, 1);
      g.fillCircle(cx + 3, cy + 1, 1);

      g.generateTexture('cinder_hound-avatar', size, size);
      g.destroy();
    }

    // Magma Brute Avatar
    if (!scene.textures.exists('magma_brute-avatar')) {
      const size = 32;
      const g = scene.make.graphics({ x: 0, y: 0 });
      const cx = size / 2;
      const cy = size / 2;
      // Heavy volcanic rock torso & shoulders
      g.fillStyle(0x1c1917, 1);
      g.fillCircle(cx, cy, 12);
      // Hardened basalt shoulder pauldrons
      g.fillStyle(0x292524, 1);
      g.fillCircle(cx - 10, cy - 4, 5);
      g.fillCircle(cx + 10, cy - 4, 5);
      // Head / brow
      g.fillStyle(0x44403c, 1);
      g.fillRect(cx - 6, cy - 10, 12, 6);
      // Glowing magma fissures
      g.lineStyle(1.5, 0xe11d48, 0.9);
      g.lineBetween(cx - 6, cy - 4, cx, cy + 4);
      g.lineBetween(cx + 6, cy - 4, cx, cy + 4);
      g.lineBetween(cx, cy + 4, cx - 4, cy + 9);
      g.lineBetween(cx, cy + 4, cx + 4, cy + 9);
      // Molten core
      g.fillStyle(0xf97316, 1);
      g.fillCircle(cx, cy, 3);
      g.fillStyle(0xfef08a, 1);
      g.fillCircle(cx, cy, 1.5);
      // Glowing eyes
      g.fillStyle(0xfacc15, 1);
      g.fillCircle(cx - 3, cy - 7, 1.2);
      g.fillCircle(cx + 3, cy - 7, 1.2);

      g.generateTexture('magma_brute-avatar', size, size);
      g.destroy();
    }

    // Ash Wraith Avatar
    if (!scene.textures.exists('ash_wraith-avatar')) {
      const size = 28;
      const g = scene.make.graphics({ x: 0, y: 0 });
      const cx = size / 2;
      const cy = size / 2;
      // Spectral smoky shroud
      g.fillStyle(0x334155, 0.85);
      g.fillCircle(cx, cy - 4, 8);
      // Trailing ash wisps
      g.beginPath();
      g.moveTo(cx - 8, cy - 4);
      g.lineTo(cx - 5, cy + 10);
      g.lineTo(cx, cy + 6);
      g.lineTo(cx + 5, cy + 11);
      g.lineTo(cx + 8, cy - 4);
      g.closePath();
      g.fillPath();
      // Shadowy hood recess
      g.fillStyle(0x0f172a, 0.95);
      g.fillCircle(cx, cy - 5, 5);
      // Sinister glowing eyes (violet/ember)
      g.fillStyle(0xa855f7, 1);
      g.fillCircle(cx - 2.5, cy - 5, 1.2);
      g.fillCircle(cx + 2.5, cy - 5, 1.2);
      // Floating soot flecks
      g.fillStyle(0x94a3b8, 0.6);
      g.fillCircle(cx - 8, cy + 3, 1);
      g.fillCircle(cx + 9, cy + 1, 1);
      g.fillCircle(cx + 7, cy - 8, 1);

      g.generateTexture('ash_wraith-avatar', size, size);
      g.destroy();
    }

    // Obsidian Sentry Avatar
    if (!scene.textures.exists('obsidian_sentry-avatar')) {
      const size = 30;
      const g = scene.make.graphics({ x: 0, y: 0 });
      const cx = size / 2;
      const cy = size / 2;
      // Angular faceted obsidian shield/body
      g.fillStyle(0x0a0a0f, 1);
      g.fillTriangle(cx, cy - 12, cx - 11, cy + 2, cx + 11, cy + 2);
      g.fillTriangle(cx, cy + 12, cx - 11, cy + 2, cx + 11, cy + 2);
      // Beveled facets
      g.lineStyle(1.5, 0x4338ca, 0.7);
      g.lineBetween(cx, cy - 12, cx, cy + 12);
      g.lineBetween(cx - 11, cy + 2, cx + 11, cy + 2);
      // Outer glassy sheen
      g.lineStyle(1, 0x818cf8, 0.8);
      g.strokeTriangle(cx, cy - 12, cx - 11, cy + 2, cx + 11, cy + 2);
      // Fiery central rune eye
      g.fillStyle(0xef4444, 0.9);
      g.fillCircle(cx, cy + 1, 3);
      g.fillStyle(0xfde047, 1);
      g.fillCircle(cx, cy + 1, 1.5);

      g.generateTexture('obsidian_sentry-avatar', size, size);
      g.destroy();
    }

    // Magma Tyrant Avatar
    if (!scene.textures.exists('magma_tyrant-avatar')) {
      const size = 36;
      const g = scene.make.graphics({ x: 0, y: 0 });
      const cx = size / 2;
      const cy = size / 2;
      // Outer radiant heat aura
      g.fillStyle(0xef4444, 0.35);
      g.fillCircle(cx, cy, 16);
      // Titanic molten basalt torso
      g.fillStyle(0x271714, 1);
      g.fillCircle(cx, cy + 2, 12);
      // Basalt shoulder boulders
      g.fillStyle(0x451a03, 1);
      g.fillCircle(cx - 12, cy, 6);
      g.fillCircle(cx + 12, cy, 6);
      // Magma horn crest
      g.fillStyle(0x991b1b, 1);
      g.fillTriangle(cx - 8, cy - 8, cx - 14, cy - 15, cx - 4, cy - 10);
      g.fillTriangle(cx + 8, cy - 8, cx + 14, cy - 15, cx + 4, cy - 10);
      // Blazing crown spires
      g.fillStyle(0xf97316, 1);
      g.fillTriangle(cx, cy - 16, cx - 4, cy - 9, cx + 4, cy - 9);
      // Incandescent molten lava fissures
      g.lineStyle(2, 0xf97316, 1);
      g.lineBetween(cx - 8, cy - 2, cx, cy + 6);
      g.lineBetween(cx + 8, cy - 2, cx, cy + 6);
      g.lineBetween(cx, cy + 6, cx, cy + 12);
      // Blazing core heart
      g.fillStyle(0xfef08a, 1);
      g.fillCircle(cx, cy + 3, 3.5);
      // Fierce glowing eyes
      g.fillStyle(0xffffff, 1);
      g.fillCircle(cx - 4, cy - 5, 1.5);
      g.fillCircle(cx + 4, cy - 5, 1.5);

      g.generateTexture('magma_tyrant-avatar', size, size);
      g.destroy();
    }

    // 4o. Abyssal Depths Expansion Procedural Avatars (Milestone: Abyssal Depths Expansion)
    // Deep Crawler Avatar
    if (!scene.textures.exists('deep_crawler-avatar')) {
      const size = 28;
      const g = scene.make.graphics({ x: 0, y: 0 });
      const cx = size / 2;
      const cy = size / 2;
      // Multi-segmented violet carapace
      g.fillStyle(0x2e1065, 1);
      g.fillEllipse(cx, cy + 2, 14, 10);
      g.fillStyle(0x3b0764, 1);
      g.fillCircle(cx, cy - 3, 5);
      // Spiny legs
      g.lineStyle(1.5, 0x6b21a8, 0.95);
      // Left legs
      g.lineBetween(cx - 5, cy, 2, cy - 6);
      g.lineBetween(cx - 6, cy + 2, 1, cy + 2);
      g.lineBetween(cx - 5, cy + 4, 3, cy + 9);
      // Right legs
      g.lineBetween(cx + 5, cy, size - 2, cy - 6);
      g.lineBetween(cx + 6, cy + 2, size - 1, cy + 2);
      g.lineBetween(cx + 5, cy + 4, size - 3, cy + 9);
      // Barbed mandibles
      g.lineStyle(2, 0xa855f7, 1);
      g.lineBetween(cx - 3, cy - 7, cx - 1, cy - 10);
      g.lineBetween(cx + 3, cy - 7, cx + 1, cy - 10);
      // Glowing cyan cluster eyes
      g.fillStyle(0x06b6d4, 1);
      g.fillCircle(cx - 2, cy - 4, 1.2);
      g.fillCircle(cx + 2, cy - 4, 1.2);
      g.fillStyle(0xa5f3fc, 1);
      g.fillCircle(cx - 1, cy - 2, 0.8);
      g.fillCircle(cx + 1, cy - 2, 0.8);

      g.generateTexture('deep_crawler-avatar', size, size);
      g.destroy();
    }

    // Abyssal Lurker Avatar
    if (!scene.textures.exists('abyssal_lurker-avatar')) {
      const size = 28;
      const g = scene.make.graphics({ x: 0, y: 0 });
      const cx = size / 2;
      const cy = size / 2;
      // Spectral void shroud
      g.fillStyle(0x1e1b4b, 0.9);
      g.fillCircle(cx, cy - 3, 7);
      // Trailing shadow wisps
      g.beginPath();
      g.moveTo(cx - 7, cy - 3);
      g.lineTo(cx - 4, cy + 11);
      g.lineTo(cx, cy + 7);
      g.lineTo(cx + 4, cy + 11);
      g.lineTo(cx + 7, cy - 3);
      g.closePath();
      g.fillStyle(0x312e81, 0.8);
      g.fillPath();
      // Inner planar shadow mantle
      g.fillStyle(0x4338ca, 0.85);
      g.fillCircle(cx, cy - 2, 4.5);
      // Radiant void eye aperture
      g.fillStyle(0xc084fc, 1);
      g.fillCircle(cx, cy - 2, 2.2);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(cx, cy - 2, 1);
      // Ambient void embers
      g.fillStyle(0x818cf8, 0.7);
      g.fillCircle(cx - 6, cy + 4, 1);
      g.fillCircle(cx + 6, cy + 3, 1);

      g.generateTexture('abyssal_lurker-avatar', size, size);
      g.destroy();
    }

    // Void Thrall Avatar
    if (!scene.textures.exists('void_thrall-avatar')) {
      const size = 32;
      const g = scene.make.graphics({ x: 0, y: 0 });
      const cx = size / 2;
      const cy = size / 2;
      // Hulking dark-iron silhouette
      g.fillStyle(0x0f172a, 1);
      g.fillCircle(cx, cy, 11);
      // Heavy iron shoulder plates
      g.fillStyle(0x1e293b, 1);
      g.fillCircle(cx - 9, cy - 3, 4.5);
      g.fillCircle(cx + 9, cy - 3, 4.5);
      // Armored cowl/brow
      g.fillStyle(0x334155, 1);
      g.fillRect(cx - 5, cy - 8, 10, 5);
      // Glowing void shackles / chest fissures
      g.lineStyle(1.5, 0x8b5cf6, 0.9);
      g.lineBetween(cx - 5, cy - 2, cx + 5, cy - 2);
      g.lineBetween(cx - 4, cy + 3, cx + 4, cy + 3);
      g.lineBetween(cx, cy - 2, cx, cy + 7);
      // Piercing cold eyes
      g.fillStyle(0x38bdf8, 1);
      g.fillCircle(cx - 2.5, cy - 5, 1.2);
      g.fillCircle(cx + 2.5, cy - 5, 1.2);

      g.generateTexture('void_thrall-avatar', size, size);
      g.destroy();
    }

    // 4p. Glacial Caverns Procedural Avatars (Milestone: Glacial Caverns)
    // Frostfang Stalker Avatar
    if (!scene.textures.exists('frostfang_stalker-avatar')) {
      const size = 28;
      const g = scene.make.graphics({ x: 0, y: 0 });
      const cx = size / 2;
      const cy = size / 2;
      // Pale arctic wolf body
      g.fillStyle(0x94a3b8, 1);
      g.fillRoundedRect(cx - 9, cy - 6, 18, 12, 4);
      // Head
      g.fillStyle(0xcfd8dc, 1);
      g.fillCircle(cx + 6, cy - 4, 5);
      // Icy ears
      g.fillStyle(0x06b6d4, 1);
      g.fillTriangle(cx + 5, cy - 9, cx + 8, cy - 10, cx + 7, cy - 4);
      // Glowing sub-zero eyes
      g.fillStyle(0x38bdf8, 1);
      g.fillCircle(cx + 8, cy - 5, 1.2);
      // Frozen fangs
      g.fillStyle(0xffffff, 1);
      g.fillTriangle(cx + 8, cy - 2, cx + 11, cy - 2, cx + 9, cy + 1);
      // Rime mane/spine
      g.fillStyle(0x06b6d4, 0.9);
      g.fillTriangle(cx - 6, cy - 9, cx - 3, cy - 6, cx - 8, cy - 5);
      g.fillTriangle(cx - 1, cy - 10, cx + 2, cy - 6, cx - 3, cy - 5);
      // Frost tail
      g.lineStyle(2, 0x06b6d4, 0.85);
      g.lineBetween(cx - 9, cy, cx - 13, cy - 4);

      g.generateTexture('frostfang_stalker-avatar', size, size);
      g.destroy();
    }

    // Glacier Yeti Avatar
    if (!scene.textures.exists('glacier_yeti-avatar')) {
      const size = 34;
      const g = scene.make.graphics({ x: 0, y: 0 });
      const cx = size / 2;
      const cy = size / 2;
      // Heavy furred torso
      g.fillStyle(0xe2e8f0, 1);
      g.fillCircle(cx, cy + 2, 13);
      // Massive shoulders
      g.fillStyle(0xcbd5e1, 1);
      g.fillCircle(cx - 11, cy, 6);
      g.fillCircle(cx + 11, cy, 6);
      // Dark face recess
      g.fillStyle(0x1e293b, 1);
      g.fillCircle(cx, cy - 4, 6);
      // Sub-zero glowing eyes
      g.fillStyle(0x06b6d4, 1);
      g.fillCircle(cx - 2.5, cy - 4, 1.5);
      g.fillCircle(cx + 2.5, cy - 4, 1.5);
      // Frozen icicle horns / crest
      g.fillStyle(0x38bdf8, 1);
      g.fillTriangle(cx - 7, cy - 8, cx - 12, cy - 15, cx - 3, cy - 10);
      g.fillTriangle(cx + 7, cy - 8, cx + 12, cy - 15, cx + 3, cy - 10);

      g.generateTexture('glacier_yeti-avatar', size, size);
      g.destroy();
    }

    // Ice Wraith Avatar
    if (!scene.textures.exists('ice_wraith-avatar')) {
      const size = 28;
      const g = scene.make.graphics({ x: 0, y: 0 });
      const cx = size / 2;
      const cy = size / 2;
      // Spectral frost shroud
      g.fillStyle(0x06b6d4, 0.85);
      g.fillCircle(cx, cy - 4, 8);
      // Trailing sub-zero mist wisps
      g.beginPath();
      g.moveTo(cx - 8, cy - 4);
      g.lineTo(cx - 5, cy + 10);
      g.lineTo(cx, cy + 6);
      g.lineTo(cx + 5, cy + 11);
      g.lineTo(cx + 8, cy - 4);
      g.closePath();
      g.fillPath();
      // Deep frost hood recess
      g.fillStyle(0x083344, 0.95);
      g.fillCircle(cx, cy - 5, 5);
      // Piercing glowing eyes
      g.fillStyle(0xa5f3fc, 1);
      g.fillCircle(cx - 2.5, cy - 5, 1.2);
      g.fillCircle(cx + 2.5, cy - 5, 1.2);
      // Floating frost crystals
      g.fillStyle(0xffffff, 0.9);
      g.fillCircle(cx - 8, cy + 2, 1);
      g.fillCircle(cx + 9, cy, 1);

      g.generateTexture('ice_wraith-avatar', size, size);
      g.destroy();
    }

    // Rime Golem Avatar
    if (!scene.textures.exists('rime_golem-avatar')) {
      const size = 32;
      const g = scene.make.graphics({ x: 0, y: 0 });
      const cx = size / 2;
      const cy = size / 2;
      // Faceted glacial ice monolith body
      g.fillStyle(0x0e7490, 1);
      g.fillTriangle(cx, cy - 12, cx - 11, cy + 4, cx + 11, cy + 4);
      g.fillTriangle(cx, cy + 13, cx - 11, cy + 4, cx + 11, cy + 4);
      // Crystalline fractures
      g.lineStyle(1.5, 0x67e8f9, 0.85);
      g.lineBetween(cx, cy - 12, cx, cy + 13);
      g.lineBetween(cx - 11, cy + 4, cx + 11, cy + 4);
      // Glowing sub-zero crystalline core
      g.fillStyle(0x06b6d4, 1);
      g.fillCircle(cx, cy + 2, 3.5);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(cx, cy + 2, 1.5);

      g.generateTexture('rime_golem-avatar', size, size);
      g.destroy();
    }

    // Frost Troll Avatar
    if (!scene.textures.exists('frost_troll-avatar')) {
      const size = 34;
      const g = scene.make.graphics({ x: 0, y: 0 });
      const cx = size / 2;
      const cy = size / 2;
      // Icy blue troll torso
      g.fillStyle(0x0369a1, 1);
      g.fillCircle(cx, cy + 2, 12);
      // Frozen rock shoulder pauldrons
      g.fillStyle(0x334155, 1);
      g.fillCircle(cx - 11, cy - 2, 5);
      g.fillCircle(cx + 11, cy - 2, 5);
      // Head
      g.fillStyle(0x0284c7, 1);
      g.fillRect(cx - 6, cy - 11, 12, 7);
      // Icicle beard / tusks
      g.fillStyle(0xa5f3fc, 1);
      g.fillTriangle(cx - 5, cy - 4, cx - 3, cy + 2, cx - 1, cy - 4);
      g.fillTriangle(cx + 1, cy - 4, cx + 3, cy + 2, cx + 5, cy - 4);
      // Piercing icy eyes
      g.fillStyle(0x38bdf8, 1);
      g.fillCircle(cx - 3, cy - 8, 1.5);
      g.fillCircle(cx + 3, cy - 8, 1.5);

      g.generateTexture('frost_troll-avatar', size, size);
      g.destroy();
    }

    // 5. Target Selection Reticle
    if (!scene.textures.exists('target-reticle')) {
      const size = 32;
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.lineStyle(2, 0xf59e0b, 0.9);
      g.strokeRect(2, 2, size - 4, size - 4);
      g.generateTexture('target-reticle', size, size);
      g.destroy();
    }

    // 6. Bleed Status Indicator Texture (Red Blood Drop)
    if (!scene.textures.exists('bleed-icon')) {
      const size = 12;
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xd97706, 1); // Darker Amber / Blood Red
      g.fillCircle(size / 2, size / 2 + 2, 4);
      g.beginPath();
      g.moveTo(size / 2, 1);
      g.lineTo(size / 2 - 4, size / 2 + 2);
      g.lineTo(size / 2 + 4, size / 2 + 2);
      g.closePath();
      g.fillPath();
      g.fillStyle(0xd97706, 1);
      g.generateTexture('bleed-icon', size, size);
      g.destroy();
    }

    // 6b. Burn Status Indicator Texture (Orange Flame)
    if (!scene.textures.exists('burn-icon')) {
      const size = 12;
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Outer bright orange flame
      g.fillStyle(0xf97316, 1);
      g.beginPath();
      g.moveTo(size / 2, 0);
      g.lineTo(size - 1, size / 2 + 2);
      g.lineTo(size * 0.75, size);
      g.lineTo(size * 0.25, size);
      g.lineTo(1, size / 2 + 2);
      g.closePath();
      g.fillPath();
      // Inner hot yellow flame tongue
      g.fillStyle(0xfde047, 1);
      g.beginPath();
      g.moveTo(size / 2, 3);
      g.lineTo(size - 3, size / 2 + 3);
      g.lineTo(size / 2, size - 1);
      g.lineTo(3, size / 2 + 3);
      g.closePath();
      g.fillPath();
      g.generateTexture('burn-icon', size, size);
      g.destroy();
    }

    // 6c. Slow Status Indicator Texture (Cyan Snowflake / Ice Crystal)
    if (!scene.textures.exists('slow-icon')) {
      const size = 12;
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.lineStyle(1.5, 0x67e8f9, 1);
      g.lineBetween(size / 2, 1, size / 2, size - 1);
      g.lineBetween(1, size / 2, size - 1, size / 2);
      g.lineBetween(2, 2, size - 2, size - 2);
      g.lineBetween(2, size - 2, size - 2, 2);
      g.fillStyle(0xffffff, 1);
      g.fillCircle(size / 2, size / 2, 1.5);
      g.generateTexture('slow-icon', size, size);
      g.destroy();
    }

    // 6d. Poison Status Indicator Texture (Green Venom Droplet)
    if (!scene.textures.exists('poison-icon')) {
      const size = 12;
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Outer toxic emerald droplet
      g.fillStyle(0x16a34a, 1);
      g.beginPath();
      g.moveTo(size / 2, 0);
      g.lineTo(size - 1, size - 2);
      g.lineTo(1, size - 2);
      g.closePath();
      g.fillPath();
      // Inner bright venom core
      g.fillStyle(0x86efac, 1);
      g.beginPath();
      g.moveTo(size / 2, 2);
      g.lineTo(size / 2 + 2, size - 4);
      g.lineTo(size / 2 - 2, size - 4);
      g.closePath();
      g.fillPath();
      g.generateTexture('poison-icon', size, size);
      g.destroy();
    }

    // 6e. Curse Status Indicator Texture (Deep Violet Cursed Sigil)
    if (!scene.textures.exists('curse-icon')) {
      const size = 12;
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Outer purple diamond sigil
      g.fillStyle(0x7c3aed, 1);
      g.beginPath();
      g.moveTo(size / 2, 0);
      g.lineTo(size - 1, size / 2);
      g.lineTo(size / 2, size - 1);
      g.lineTo(1, size / 2);
      g.closePath();
      g.fillPath();
      // Inner dark cursed core
      g.fillStyle(0x3b0764, 1);
      g.fillCircle(size / 2, size / 2, 2.5);
      // Bright lilac center spark
      g.fillStyle(0xd8b4fe, 1);
      g.fillCircle(size / 2, size / 2, 1);
      g.generateTexture('curse-icon', size, size);
      g.destroy();
    }

    // 6f. Blind Status Indicator Texture (Obscured Eye Sigil)
    if (!scene.textures.exists('blind-icon')) {
      const size = 12;
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Dark purple background circle
      g.fillStyle(0x581c87, 1);
      g.fillCircle(size / 2, size / 2, 5.5);
      // Violet outer eye ellipse
      g.fillStyle(0xa855f7, 1);
      g.fillEllipse(size / 2, size / 2, 8, 5);
      // Black pupil/void
      g.fillStyle(0x000000, 1);
      g.fillCircle(size / 2, size / 2, 2);
      // Crossed slash across eye (blinded)
      g.lineStyle(1.5, 0xef4444, 1);
      g.beginPath();
      g.moveTo(2, 2);
      g.lineTo(size - 2, size - 2);
      g.strokePath();
      g.generateTexture('blind-icon', size, size);
      g.destroy();
    }

    // 7. Outpost Grass Tile
    if (!scene.textures.exists('tile-outpost-grass')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x2d4a22, 1); // Lush green
      g.fillRect(0, 0, tileSize, tileSize);
      g.lineStyle(1, 0x3f6212, 0.4);
      g.strokeRect(0, 0, tileSize, tileSize);
      // Small decorative grass blade dots
      g.fillStyle(0x4ade80, 0.4);
      g.fillRect(8, 8, 2, 4);
      g.fillRect(20, 18, 2, 4);
      g.generateTexture('tile-outpost-grass', tileSize, tileSize);
      g.destroy();
    }

    // 8. Outpost Timber Wood Tile
    if (!scene.textures.exists('tile-outpost-wood')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x5c4033, 1); // Timber brown
      g.fillRect(0, 0, tileSize, tileSize);
      g.lineStyle(1, 0x3e2723, 0.6);
      g.strokeRect(0, 0, tileSize, tileSize);
      g.lineBetween(0, tileSize / 2, tileSize, tileSize / 2);
      g.generateTexture('tile-outpost-wood', tileSize, tileSize);
      g.destroy();
    }

    // 9. Outpost Wall Obstacle Tile
    if (!scene.textures.exists('tile-outpost-wall')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x271c19, 1); // Dark timber wall
      g.fillRect(0, 0, tileSize, tileSize);
      g.lineStyle(2, 0x8d6e63, 0.8);
      g.strokeRect(2, 2, tileSize - 4, tileSize - 4);
      g.lineBetween(4, 4, tileSize - 4, tileSize - 4);
      g.lineBetween(tileSize - 4, 4, 4, tileSize - 4);
      g.generateTexture('tile-outpost-wall', tileSize, tileSize);
      g.destroy();
    }

    // 10. Portal to Outpost (Mystic Purple Swirl in Dungeon)
    if (!scene.textures.exists('portal-to-outpost')) {
      const size = 32;
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xa855f7, 0.85); // Purple core
      g.fillCircle(size / 2, size / 2, 12);
      g.lineStyle(2, 0xe9d5ff, 1);
      g.strokeCircle(size / 2, size / 2, 12);
      g.lineStyle(1.5, 0xd8b4fe, 0.8);
      g.strokeCircle(size / 2, size / 2, 8);
      g.fillStyle(0xffffff, 0.9);
      g.fillCircle(size / 2, size / 2, 4);
      g.generateTexture('portal-to-outpost', size, size);
      g.destroy();
    }

    // 11. Portal to Dungeon (Cyan Beacon in Outpost)
    if (!scene.textures.exists('portal-to-dungeon')) {
      const size = 32;
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x06b6d4, 0.85); // Cyan core
      g.fillCircle(size / 2, size / 2, 12);
      g.lineStyle(2, 0xa5f3fc, 1);
      g.strokeCircle(size / 2, size / 2, 12);
      g.lineStyle(1.5, 0x67e8f9, 0.8);
      g.strokeCircle(size / 2, size / 2, 8);
      g.fillStyle(0xffffff, 0.9);
      g.fillCircle(size / 2, size / 2, 4);
      g.generateTexture('portal-to-dungeon', size, size);
      g.destroy();
    }

    // 11b. Teleporter Crystal (Milestone 40: Radiant Diamond Gem in Dungeon)
    if (!scene.textures.exists('teleporter-crystal')) {
      const size = 32;
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Outer radiant glow aura
      g.fillStyle(0x06b6d4, 0.35);
      g.fillCircle(size / 2, size / 2, 14);
      g.fillStyle(0x3b82f6, 0.45);
      g.fillCircle(size / 2, size / 2, 11);

      // Faceted diamond shape
      g.fillStyle(0x0ea5e9, 0.95);
      g.beginPath();
      g.moveTo(size / 2, 4);
      g.lineTo(size - 6, size / 2);
      g.lineTo(size / 2, size - 4);
      g.lineTo(6, size / 2);
      g.closePath();
      g.fillPath();

      // Top-left facet highlight
      g.fillStyle(0x7dd3fc, 0.85);
      g.beginPath();
      g.moveTo(size / 2, 4);
      g.lineTo(size / 2, size / 2);
      g.lineTo(6, size / 2);
      g.closePath();
      g.fillPath();

      // Core white facet sparkle
      g.fillStyle(0xffffff, 0.9);
      g.beginPath();
      g.moveTo(size / 2, 8);
      g.lineTo(size / 2 + 4, size / 2);
      g.lineTo(size / 2, size / 2 + 4);
      g.lineTo(size / 2 - 4, size / 2);
      g.closePath();
      g.fillPath();

      // Sharp crystalline outline
      g.lineStyle(1.5, 0xe0f2fe, 1);
      g.beginPath();
      g.moveTo(size / 2, 4);
      g.lineTo(size - 6, size / 2);
      g.lineTo(size / 2, size - 4);
      g.lineTo(6, size / 2);
      g.closePath();
      g.strokePath();

      g.generateTexture('teleporter-crystal', size, size);
      g.destroy();
    }

    // 11c. Dungeon Entrance One-Way Portal (Milestone 40: Inward Void Swirl)
    if (!scene.textures.exists('portal-entrance-one-way')) {
      const size = 32;
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Deep obsidian and dark violet vortex ring
      g.fillStyle(0x1e1b4b, 0.9);
      g.fillCircle(size / 2, size / 2, 13);
      g.lineStyle(2, 0x6366f1, 0.9);
      g.strokeCircle(size / 2, size / 2, 12);
      g.lineStyle(1.5, 0x4338ca, 0.7);
      g.strokeCircle(size / 2, size / 2, 8);

      // Downward inward descent arrow
      g.fillStyle(0xa5b4fc, 0.9);
      g.beginPath();
      g.moveTo(size / 2, size / 2 + 5);
      g.lineTo(size / 2 - 5, size / 2 - 3);
      g.lineTo(size / 2 + 5, size / 2 - 3);
      g.closePath();
      g.fillPath();

      g.generateTexture('portal-entrance-one-way', size, size);
      g.destroy();
    }

    // 12. Buildable Wood Floor (Clean timber planks)
    if (!scene.textures.exists('buildable-wood-floor')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x6b4f3b, 1);
      g.fillRect(0, 0, tileSize, tileSize);
      g.lineStyle(1, 0x4a3525, 0.8);
      g.strokeRect(0, 0, tileSize, tileSize);
      g.lineBetween(0, 10, tileSize, 10);
      g.lineBetween(0, 21, tileSize, 21);
      // Small wood grain nails
      g.fillStyle(0x2e1c0c, 0.6);
      g.fillRect(3, 4, 1, 2);
      g.fillRect(tileSize - 4, 4, 1, 2);
      g.fillRect(14, 15, 1, 2);
      g.fillRect(6, 26, 1, 2);
      g.generateTexture('buildable-wood-floor', tileSize, tileSize);
      g.destroy();
    }

    // 13. Buildable Walls (Auto-Orienting Timber Walls)
    // 13a. Single / standalone wall
    if (!scene.textures.exists('buildable-wood-wall-single')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x3e2723, 1);
      g.fillRect(4, 4, tileSize - 8, tileSize - 8);
      g.lineStyle(2, 0x8d6e63, 1);
      g.strokeRect(4, 4, tileSize - 8, tileSize - 8);
      g.fillStyle(0xd7ccc8, 0.9);
      g.fillCircle(tileSize / 2, tileSize / 2, 3);
      g.generateTexture('buildable-wood-wall-single', tileSize, tileSize);
      g.destroy();
    }

    // 13b. Horizontal wall (East-West)
    if (!scene.textures.exists('buildable-wood-wall-h')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x3e2723, 1);
      g.fillRect(0, 6, tileSize, tileSize - 12);
      g.lineStyle(2, 0x8d6e63, 1);
      g.lineBetween(0, 6, tileSize, 6);
      g.lineBetween(0, tileSize - 6, tileSize, tileSize - 6);
      g.lineStyle(1, 0x5d4037, 0.9);
      g.lineBetween(0, tileSize / 2, tileSize, tileSize / 2);
      g.generateTexture('buildable-wood-wall-h', tileSize, tileSize);
      g.destroy();
    }

    // 13c. Vertical wall (North-South)
    if (!scene.textures.exists('buildable-wood-wall-v')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x3e2723, 1);
      g.fillRect(6, 0, tileSize - 12, tileSize);
      g.lineStyle(2, 0x8d6e63, 1);
      g.lineBetween(6, 0, 6, tileSize);
      g.lineBetween(tileSize - 6, 0, tileSize - 6, tileSize);
      g.lineStyle(1, 0x5d4037, 0.9);
      g.lineBetween(tileSize / 2, 0, tileSize / 2, tileSize);
      g.generateTexture('buildable-wood-wall-v', tileSize, tileSize);
      g.destroy();
    }

    // 13d. Corner NW (connects South & East)
    if (!scene.textures.exists('buildable-wood-wall-corner-nw')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x3e2723, 1);
      g.fillRect(6, 6, tileSize - 6, tileSize - 12); // East arm
      g.fillRect(6, 6, tileSize - 12, tileSize - 6); // South arm
      g.lineStyle(2, 0x8d6e63, 1);
      g.strokeRect(6, 6, tileSize - 12, tileSize - 12);
      g.generateTexture('buildable-wood-wall-corner-nw', tileSize, tileSize);
      g.destroy();
    }

    // 13e. Corner NE (connects South & West)
    if (!scene.textures.exists('buildable-wood-wall-corner-ne')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x3e2723, 1);
      g.fillRect(0, 6, tileSize - 6, tileSize - 12); // West arm
      g.fillRect(6, 6, tileSize - 12, tileSize - 6); // South arm
      g.lineStyle(2, 0x8d6e63, 1);
      g.strokeRect(6, 6, tileSize - 12, tileSize - 12);
      g.generateTexture('buildable-wood-wall-corner-ne', tileSize, tileSize);
      g.destroy();
    }

    // 13f. Corner SW (connects North & East)
    if (!scene.textures.exists('buildable-wood-wall-corner-sw')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x3e2723, 1);
      g.fillRect(6, 6, tileSize - 6, tileSize - 12); // East arm
      g.fillRect(6, 0, tileSize - 12, tileSize - 6); // North arm
      g.lineStyle(2, 0x8d6e63, 1);
      g.strokeRect(6, 6, tileSize - 12, tileSize - 12);
      g.generateTexture('buildable-wood-wall-corner-sw', tileSize, tileSize);
      g.destroy();
    }

    // 13g. Corner SE (connects North & West)
    if (!scene.textures.exists('buildable-wood-wall-corner-se')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x3e2723, 1);
      g.fillRect(0, 6, tileSize - 6, tileSize - 12); // West arm
      g.fillRect(6, 0, tileSize - 12, tileSize - 6); // North arm
      g.lineStyle(2, 0x8d6e63, 1);
      g.strokeRect(6, 6, tileSize - 12, tileSize - 12);
      g.generateTexture('buildable-wood-wall-corner-se', tileSize, tileSize);
      g.destroy();
    }

    // 13h. Junction / Cross
    if (!scene.textures.exists('buildable-wood-wall-junction')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x3e2723, 1);
      g.fillRect(0, 6, tileSize, tileSize - 12);
      g.fillRect(6, 0, tileSize - 12, tileSize);
      g.lineStyle(2, 0x8d6e63, 1);
      g.strokeRect(6, 6, tileSize - 12, tileSize - 12);
      g.generateTexture('buildable-wood-wall-junction', tileSize, tileSize);
      g.destroy();
    }

    // 14. Wood Door Horizontal (Passable door in horizontal wall)
    if (!scene.textures.exists('buildable-wood-door-h')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Floor backing
      g.fillStyle(0x6b4f3b, 1);
      g.fillRect(0, 0, tileSize, tileSize);
      // Wall posts on left & right
      g.fillStyle(0x3e2723, 1);
      g.fillRect(0, 4, 6, tileSize - 8);
      g.fillRect(tileSize - 6, 4, 6, tileSize - 8);
      // Door plank
      g.fillStyle(0xb45309, 1); // Warm timber door
      g.fillRect(6, 11, tileSize - 12, 10);
      g.lineStyle(1, 0x78350f, 1);
      g.strokeRect(6, 11, tileSize - 12, 10);
      // Brass handle
      g.fillStyle(0xfef08a, 1);
      g.fillCircle(tileSize / 2 + 4, 16, 2);
      g.generateTexture('buildable-wood-door-h', tileSize, tileSize);
      g.destroy();
    }

    // 15. Wood Door Vertical (Passable door in vertical wall)
    if (!scene.textures.exists('buildable-wood-door-v')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Floor backing
      g.fillStyle(0x6b4f3b, 1);
      g.fillRect(0, 0, tileSize, tileSize);
      // Wall posts top & bottom
      g.fillStyle(0x3e2723, 1);
      g.fillRect(4, 0, tileSize - 8, 6);
      g.fillRect(4, tileSize - 6, tileSize - 8, 6);
      // Door plank
      g.fillStyle(0xb45309, 1);
      g.fillRect(11, 6, 10, tileSize - 12);
      g.lineStyle(1, 0x78350f, 1);
      g.strokeRect(11, 6, 10, tileSize - 12);
      // Brass handle
      g.fillStyle(0xfef08a, 1);
      g.fillCircle(16, tileSize / 2 + 4, 2);
      g.generateTexture('buildable-wood-door-v', tileSize, tileSize);
      g.destroy();
    }

    // 16. Research Station (Crafting Station with Workbench, Spellbook & Flask)
    if (!scene.textures.exists('buildable-research-station')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Heavy oak worktable
      g.fillStyle(0x451a03, 1); // Dark walnut
      g.fillRect(2, 4, tileSize - 4, tileSize - 8);
      g.lineStyle(1, 0x9a3412, 1);
      g.strokeRect(2, 4, tileSize - 4, tileSize - 8);

      // Desk cloth / parchment
      g.fillStyle(0xfef3c7, 0.9);
      g.fillRect(5, 7, 10, 8);

      // Open grimoire / spellbook
      g.fillStyle(0x1e3a8a, 1); // Blue tome
      g.fillRect(6, 18, 9, 7);
      g.fillStyle(0xffffff, 0.8);
      g.lineBetween(10, 18, 10, 24);

      // Glowing alchemy flask (Cyan)
      g.fillStyle(0x06b6d4, 0.95);
      g.fillCircle(tileSize - 8, 12, 4);
      g.fillStyle(0xa5f3fc, 1);
      g.fillCircle(tileSize - 9, 10, 1.5); // highlight
      // Flask neck & cork
      g.fillStyle(0x78350f, 1);
      g.fillRect(tileSize - 9, 6, 2, 3);

      g.generateTexture('buildable-research-station', tileSize, tileSize);
      g.destroy();
    }

    // 17. Guild Bed (Comfortable wooden bed frame, mattress, pillow & guild blanket)
    if (!scene.textures.exists('buildable-bed')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Outer wooden bed frame / headboard
      g.fillStyle(0x3e2723, 1); // Dark walnut wood
      g.fillRect(3, 2, tileSize - 6, tileSize - 4);
      g.lineStyle(1, 0x1b110e, 1);
      g.strokeRect(3, 2, tileSize - 6, tileSize - 4);

      // Headboard plank
      g.fillStyle(0x5c4033, 1);
      g.fillRect(3, 2, tileSize - 6, 5);

      // Mattress / base sheet (Crisp linen cream)
      g.fillStyle(0xf8fafc, 1);
      g.fillRect(5, 7, tileSize - 10, tileSize - 11);

      // Fluffy pillow
      g.fillStyle(0xffffff, 1);
      g.fillRoundedRect(6, 8, tileSize - 12, 6, 2);
      g.lineStyle(1, 0xe2e8f0, 1);
      g.strokeRoundedRect(6, 8, tileSize - 12, 6, 2);

      // Guild blanket / duvet (Rich royal blue with gold trim)
      g.fillStyle(0x1e3a8a, 1);
      g.fillRect(5, 15, tileSize - 10, tileSize - 19);
      // Gold trim on blanket fold
      g.fillStyle(0xf59e0b, 1);
      g.fillRect(5, 15, tileSize - 10, 2);

      g.generateTexture('buildable-bed', tileSize, tileSize);
      g.destroy();
    }

    // 17b. Alchemy Station (Oak bench with brass alembic, emerald vials & mortar)
    if (!scene.textures.exists('buildable-alchemy-station')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Oak workbench
      g.fillStyle(0x451a03, 1);
      g.fillRect(2, 4, tileSize - 4, tileSize - 8);
      g.lineStyle(1, 0x9a3412, 1);
      g.strokeRect(2, 4, tileSize - 4, tileSize - 8);

      // Stone slab work area
      g.fillStyle(0x64748b, 0.9);
      g.fillRect(5, 7, 12, 10);

      // Mortar and pestle (Grey stone with wooden pestle)
      g.fillStyle(0x334155, 1);
      g.fillCircle(10, 20, 4);
      g.fillStyle(0xd97706, 1);
      g.fillRect(11, 16, 2, 6);

      // Brass retort / alembic coil
      g.fillStyle(0xd97706, 1);
      g.fillCircle(tileSize - 9, 10, 4);
      g.fillStyle(0xb45309, 1);
      g.fillRect(tileSize - 11, 6, 4, 3);

      // Bubbling emerald potion flask
      g.fillStyle(0x10b981, 0.95);
      g.fillCircle(tileSize - 9, 21, 4.5);
      g.fillStyle(0x6ee7b7, 1);
      g.fillCircle(tileSize - 10, 19, 1.5);
      // Flask neck & cork
      g.fillStyle(0x78350f, 1);
      g.fillRect(tileSize - 10, 14, 2, 3);

      g.generateTexture('buildable-alchemy-station', tileSize, tileSize);
      g.destroy();
    }

    // 18. Valid Tile Placement Highlight (Soft Green/White frame)
    if (!scene.textures.exists('tile-highlight-valid')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x22c55e, 0.25);
      g.fillRect(0, 0, tileSize, tileSize);
      g.lineStyle(2, 0x86efac, 0.9);
      g.strokeRect(1, 1, tileSize - 2, tileSize - 2);
      g.generateTexture('tile-highlight-valid', tileSize, tileSize);
      g.destroy();
    }

    // 18. Invalid Tile Placement Highlight (Soft Red frame)
    if (!scene.textures.exists('tile-highlight-invalid')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0xef4444, 0.3);
      g.fillRect(0, 0, tileSize, tileSize);
      g.lineStyle(2, 0xfca5a5, 0.9);
      g.strokeRect(1, 1, tileSize - 2, tileSize - 2);
      g.lineBetween(4, 4, tileSize - 4, tileSize - 4);
      g.lineBetween(tileSize - 4, 4, 4, tileSize - 4);
      g.generateTexture('tile-highlight-invalid', tileSize, tileSize);
      g.destroy();
    }

    // 19. Buildable Cooking Station (Hearth, pot, firewood)
    if (!scene.textures.exists('buildable-cooking-station')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Stone hearth table/base
      g.fillStyle(0x374151, 1);
      g.fillRoundedRect(3, 3, tileSize - 6, tileSize - 6, 4);
      g.lineStyle(1.5, 0x1f2937, 1);
      g.strokeRoundedRect(3, 3, tileSize - 6, tileSize - 6, 4);

      // Firebox opening with glowing hearth flames
      g.fillStyle(0x111827, 1);
      g.fillRoundedRect(7, 13, 18, 12, 2);
      g.fillStyle(0xd97706, 0.9); // Warm orange
      g.fillCircle(16, 21, 5);
      g.fillStyle(0xfbbf24, 0.95); // Bright gold flame
      g.fillCircle(16, 20, 3);
      g.fillStyle(0xffedd5, 1); // Flame core
      g.fillCircle(16, 19, 1.5);

      // Firewood logs underneath
      g.fillStyle(0x78350f, 1);
      g.fillRect(8, 23, 16, 2);

      // Cast iron cooking pot on top
      g.fillStyle(0x1f2937, 1);
      g.fillRoundedRect(9, 6, 14, 7, 2);
      // Pot rim and handles
      g.fillStyle(0x111827, 1);
      g.fillRect(7, 7, 2, 2);
      g.fillRect(23, 7, 2, 2);
      // Stew inside pot
      g.fillStyle(0xb45309, 1);
      g.fillEllipse(16, 7, 5, 2);
      // Wooden spoon handle sticking out
      g.lineStyle(1.5, 0xd97706, 1);
      g.lineBetween(18, 7, 22, 3);

      g.generateTexture('buildable-cooking-station', tileSize, tileSize);
      g.destroy();
    }
    // 20. Blacksmithing Station (Forge with anvil and glowing embers)
    if (!scene.textures.exists('buildable-blacksmithing-station')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Stone forge base
      g.fillStyle(0x4b5563, 1);
      g.fillRoundedRect(3, 3, tileSize - 6, tileSize - 6, 4);
      g.lineStyle(1.5, 0x374151, 1);
      g.strokeRoundedRect(3, 3, tileSize - 6, tileSize - 6, 4);

      // Forge opening with glowing embers
      g.fillStyle(0x111827, 1);
      g.fillRoundedRect(5, 14, 14, 12, 2);
      g.fillStyle(0xdc2626, 0.9); // Red-hot embers
      g.fillCircle(12, 22, 4);
      g.fillStyle(0xf97316, 0.95); // Orange glow
      g.fillCircle(12, 21, 2.5);
      g.fillStyle(0xfbbf24, 1); // Hot core
      g.fillCircle(12, 20, 1.2);

      // Anvil on right side
      g.fillStyle(0x1f2937, 1);
      g.fillRect(20, 16, 8, 3); // Anvil top
      g.fillRect(22, 19, 4, 6); // Anvil body
      g.fillRect(20, 25, 8, 2); // Anvil base
      // Anvil horn
      g.fillStyle(0x374151, 1);
      g.fillRect(18, 16, 3, 2);

      // Hammer leaning against anvil
      g.lineStyle(2, 0x78350f, 1);
      g.lineBetween(26, 10, 22, 16);
      g.fillStyle(0x6b7280, 1);
      g.fillRect(20, 15, 5, 3);

      g.generateTexture('buildable-blacksmithing-station', tileSize, tileSize);
      g.destroy();
    }

    // 20b. Armorsmithing Bench (Workbench with leather hide, tailor shears, and cuirass armor stand)
    if (!scene.textures.exists('buildable-armorsmithing-bench')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Sturdy wooden workbench surface
      g.fillStyle(0x78350f, 1);
      g.fillRoundedRect(2, 6, tileSize - 4, tileSize - 10, 3);
      g.lineStyle(1.5, 0x451a03, 1);
      g.strokeRoundedRect(2, 6, tileSize - 4, tileSize - 10, 3);

      // Stretched leather pelt / hide on bench surface
      g.fillStyle(0xb45309, 0.9);
      g.fillRoundedRect(5, 9, 14, 10, 2);
      g.lineStyle(1, 0x92400e, 1);
      g.strokeRoundedRect(5, 9, 14, 10, 2);

      // Tailor shears / needles (steel cross)
      g.lineStyle(1.5, 0x94a3b8, 1);
      g.lineBetween(7, 21, 13, 25);
      g.lineBetween(13, 21, 7, 25);

      // Cuirass / armor mannequin stand on right
      g.fillStyle(0x475569, 1); // Dark steel / hardened leather
      g.fillRoundedRect(20, 8, 9, 12, 2);
      g.lineStyle(1, 0x38bdf8, 0.8); // Decorative trim
      g.lineBetween(22, 11, 27, 11);
      g.lineBetween(24, 11, 24, 18);

      // Bench legs / shadow base
      g.fillStyle(0x292524, 1);
      g.fillRect(3, tileSize - 6, 4, 3);
      g.fillRect(tileSize - 7, tileSize - 6, 4, 3);

      g.generateTexture('buildable-armorsmithing-bench', tileSize, tileSize);
      g.destroy();
    }

    // 20c. Bowyer Station (Workbench with carved bow stave, curved recurve bow, and fletched arrows)
    if (!scene.textures.exists('buildable-bowyer-station')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Sturdy oak workbench top
      g.fillStyle(0x78350f, 1);
      g.fillRoundedRect(2, 6, tileSize - 4, tileSize - 10, 3);
      g.lineStyle(1.5, 0x451a03, 1);
      g.strokeRoundedRect(2, 6, tileSize - 4, tileSize - 10, 3);

      // Carved wooden bow stave on workbench
      g.fillStyle(0xb45309, 1);
      g.fillRoundedRect(5, 10, 15, 4, 1);
      // Bow shaping drawknife / clamp
      g.lineStyle(1.5, 0x94a3b8, 1);
      g.lineBetween(8, 8, 16, 8);

      // Curved recurve bow on right side
      g.lineStyle(2, 0xd97706, 1);
      g.beginPath();
      g.arc(24, 16, 7, -Math.PI / 2, Math.PI / 2, false);
      g.strokePath();

      // White silk bowstring
      g.lineStyle(1, 0xffffff, 0.9);
      g.lineBetween(24, 9, 24, 23);

      // Fletched arrow resting diagonally
      g.lineStyle(1.5, 0x78350f, 1); // Arrow shaft
      g.lineBetween(6, 23, 18, 15);
      g.fillStyle(0x38bdf8, 1); // Cyan arrow fletching
      g.fillTriangle(6, 23, 8, 20, 10, 24);

      // Bench legs / shadow base
      g.fillStyle(0x292524, 1);
      g.fillRect(3, tileSize - 6, 4, 3);
      g.fillRect(tileSize - 7, tileSize - 6, 4, 3);

      g.generateTexture('buildable-bowyer-station', tileSize, tileSize);
      g.destroy();
    }

    // 20d. Magical Weapon Station (Carved enchanting altar with runic inlays and floating catalyst crystal)
    if (!scene.textures.exists('buildable-magical-weapon-station')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Carved obsidian / arcane slate pedestal
      g.fillStyle(0x1e1b4b, 1);
      g.fillRoundedRect(3, 8, tileSize - 6, tileSize - 11, 3);
      g.lineStyle(1.5, 0x6366f1, 1);
      g.strokeRoundedRect(3, 8, tileSize - 6, tileSize - 11, 3);

      // Inlaid gold / glowing runic border
      g.lineStyle(1, 0xa855f7, 0.9);
      g.strokeRect(6, 11, tileSize - 12, tileSize - 17);

      // Open spell tome / runic parchment on station
      g.fillStyle(0xfef3c7, 0.9);
      g.fillRect(8, 14, 7, 9);
      g.fillRect(16, 14, 7, 9);
      g.lineStyle(1, 0x78350f, 0.8);
      g.strokeRect(8, 14, 7, 9);
      g.strokeRect(16, 14, 7, 9);

      // Floating radiant magical catalyst crystal in center
      g.fillStyle(0x06b6d4, 0.9);
      g.beginPath();
      g.moveTo(tileSize / 2, 2);
      g.lineTo(tileSize / 2 + 5, 8);
      g.lineTo(tileSize / 2, 14);
      g.lineTo(tileSize / 2 - 5, 8);
      g.closePath();
      g.fillPath();

      // Crystal highlight facet
      g.fillStyle(0xffffff, 0.85);
      g.beginPath();
      g.moveTo(tileSize / 2, 3);
      g.lineTo(tileSize / 2 + 2, 8);
      g.lineTo(tileSize / 2, 12);
      g.closePath();
      g.fillPath();

      // Stone altar pillar base feet
      g.fillStyle(0x0f172a, 1);
      g.fillRect(4, tileSize - 4, 5, 3);
      g.fillRect(tileSize - 9, tileSize - 4, 5, 3);

      g.generateTexture('buildable-magical-weapon-station', tileSize, tileSize);
      g.destroy();
    }

    // 21. Foraging Bush (Lush with wild herbs and berries)
    if (!scene.textures.exists('foraging-bush')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Base dark green shadow foliage
      g.fillStyle(0x14532d, 0.9);
      g.fillCircle(tileSize / 2, tileSize / 2 + 2, 12);

      // Mid vibrant leafy lobes
      g.fillStyle(0x15803d, 1);
      g.fillCircle(tileSize / 2 - 5, tileSize / 2 - 2, 7);
      g.fillCircle(tileSize / 2 + 5, tileSize / 2 - 2, 7);
      g.fillCircle(tileSize / 2, tileSize / 2 - 6, 8);
      g.fillCircle(tileSize / 2 - 6, tileSize / 2 + 3, 6);
      g.fillCircle(tileSize / 2 + 6, tileSize / 2 + 3, 6);

      // Top highlighted green foliage
      g.fillStyle(0x22c55e, 1);
      g.fillCircle(tileSize / 2 - 2, tileSize / 2 - 4, 5);
      g.fillCircle(tileSize / 2 + 3, tileSize / 2 - 1, 4.5);
      g.fillCircle(tileSize / 2 - 3, tileSize / 2 + 2, 4);

      // Bright wild herb leaves (cyan-tinted mint green)
      g.fillStyle(0x6ee7b7, 1);
      g.fillCircle(12, 10, 2);
      g.fillCircle(20, 11, 2);
      g.fillCircle(15, 17, 2);

      // Small wild berries (bright ruby/gold)
      g.fillStyle(0xf43f5e, 1);
      g.fillCircle(10, 15, 1.5);
      g.fillCircle(22, 16, 1.5);
      g.fillCircle(17, 8, 1.5);
      g.fillStyle(0xfbbf24, 1);
      g.fillCircle(14, 21, 1.5);

      g.generateTexture('foraging-bush', tileSize, tileSize);
      g.destroy();
    }

    // 21. Foraging Bush Depleted (Harvested / leaves stripped)
    if (!scene.textures.exists('foraging-bush-depleted')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Sparsely leafy base in muted sage
      g.fillStyle(0x374151, 0.5);
      g.fillCircle(tileSize / 2, tileSize / 2 + 3, 9);

      g.fillStyle(0x365314, 0.85); // Muted olive green
      g.fillCircle(tileSize / 2 - 3, tileSize / 2 + 1, 6);
      g.fillCircle(tileSize / 2 + 3, tileSize / 2 + 1, 6);
      g.fillCircle(tileSize / 2, tileSize / 2 - 2, 5);

      // Bare twigs/stems
      g.lineStyle(1.5, 0x78350f, 0.9);
      g.lineBetween(16, 24, 16, 12);
      g.lineBetween(16, 18, 10, 14);
      g.lineBetween(16, 16, 22, 12);

      g.generateTexture('foraging-bush-depleted', tileSize, tileSize);
      g.destroy();
    }

    // 22. Woodcutting Tree (Lush tree with timber trunk)
    if (!scene.textures.exists('woodcutting-tree')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Ground shadow
      g.fillStyle(0x14532d, 0.5);
      g.fillEllipse(tileSize / 2, tileSize - 4, 14, 6);

      // Tree trunk
      g.fillStyle(0x78350f, 1);
      g.fillRect(tileSize / 2 - 3, 16, 6, 13);
      g.lineStyle(1, 0x451a03, 0.7);
      g.lineBetween(tileSize / 2, 17, tileSize / 2, 28);

      // Deep canopy shadow
      g.fillStyle(0x166534, 0.95);
      g.fillCircle(tileSize / 2, 12, 11);

      // Mid vibrant canopy layers
      g.fillStyle(0x15803d, 1);
      g.fillCircle(tileSize / 2 - 5, 13, 7);
      g.fillCircle(tileSize / 2 + 5, 13, 7);
      g.fillCircle(tileSize / 2, 7, 8);

      // Top sun-kissed foliage highlights
      g.fillStyle(0x22c55e, 1);
      g.fillCircle(tileSize / 2 - 3, 6, 4.5);
      g.fillCircle(tileSize / 2 + 3, 7, 4);
      g.fillCircle(tileSize / 2, 11, 4);

      g.generateTexture('woodcutting-tree', tileSize, tileSize);
      g.destroy();
    }

    // 23. Woodcutting Tree Depleted (Harvested timber stump)
    if (!scene.textures.exists('woodcutting-tree-depleted')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Ground shadow
      g.fillStyle(0x1f2937, 0.5);
      g.fillEllipse(tileSize / 2, tileSize - 5, 13, 5);

      // Stump base
      g.fillStyle(0x78350f, 1);
      g.fillRect(tileSize / 2 - 4, 19, 8, 8);
      g.lineStyle(1, 0x451a03, 0.8);
      g.lineBetween(tileSize / 2 - 1, 20, tileSize / 2 - 1, 26);

      // Cut top face showing wood rings
      g.fillStyle(0xd97706, 1);
      g.fillEllipse(tileSize / 2, 19, 7.5, 3.5);
      g.lineStyle(1, 0x92400e, 0.9);
      g.strokeEllipse(tileSize / 2, 19, 4.5, 2);

      // Scattered woodchips
      g.fillStyle(0xf59e0b, 0.9);
      g.fillCircle(tileSize / 2 - 7, 24, 1);
      g.fillCircle(tileSize / 2 + 6, 25, 1.2);
      g.fillCircle(tileSize / 2 + 8, 22, 1);

      g.generateTexture('woodcutting-tree-depleted', tileSize, tileSize);
      g.destroy();
    }

    // 24. Mining Rock (Ore vein boulder with visible mineral glints)
    if (!scene.textures.exists('mining-rock')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Base shadow
      g.fillStyle(0x0f172a, 0.6);
      g.fillEllipse(tileSize / 2, tileSize - 4, 14, 6);

      // Rugged stone base
      g.fillStyle(0x475569, 1);
      g.fillCircle(tileSize / 2, tileSize / 2 + 3, 10);
      g.fillCircle(tileSize / 2 - 4, tileSize / 2 + 1, 7);
      g.fillCircle(tileSize / 2 + 4, tileSize / 2 + 2, 8);

      // Highlighted stone facets
      g.fillStyle(0x64748b, 1);
      g.fillCircle(tileSize / 2 - 2, tileSize / 2 - 2, 6);
      g.fillCircle(tileSize / 2 + 3, tileSize / 2 - 1, 5);

      // Embedded raw ore veins (golden amber & iron/silver glints)
      g.fillStyle(0xf59e0b, 1);
      g.fillCircle(tileSize / 2 - 3, tileSize / 2 + 1, 2);
      g.fillCircle(tileSize / 2 + 4, tileSize / 2, 1.8);
      g.fillStyle(0xfbbf24, 1);
      g.fillCircle(tileSize / 2 + 1, tileSize / 2 + 4, 1.5);
      g.fillCircle(tileSize / 2 - 4, tileSize / 2 - 3, 1.5);

      // Metallic sparkle glint
      g.fillStyle(0x38bdf8, 1);
      g.fillCircle(tileSize / 2 + 2, tileSize / 2 - 3, 1.5);

      g.generateTexture('mining-rock', tileSize, tileSize);
      g.destroy();
    }

    // 25. Mining Rock Depleted (Mined rubble & cracked stone fragments)
    if (!scene.textures.exists('mining-rock-depleted')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Ground shadow
      g.fillStyle(0x1e293b, 0.4);
      g.fillEllipse(tileSize / 2, tileSize - 4, 11, 4);

      // Chipped small rubble stones
      g.fillStyle(0x334155, 0.9);
      g.fillCircle(tileSize / 2 - 4, tileSize / 2 + 5, 4);
      g.fillCircle(tileSize / 2 + 3, tileSize / 2 + 6, 3.5);
      g.fillCircle(tileSize / 2, tileSize / 2 + 7, 2.5);

      g.fillStyle(0x475569, 0.85);
      g.fillCircle(tileSize / 2 - 2, tileSize / 2 + 4, 2);
      g.fillCircle(tileSize / 2 + 5, tileSize / 2 + 5, 1.5);

      g.generateTexture('mining-rock-depleted', tileSize, tileSize);
      g.destroy();
    }

    // 26. Dig Spot (Mound of turned earth with subtle glints)
    if (!scene.textures.exists('dig-spot')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Ground shadow
      g.fillStyle(0x1c1917, 0.5);
      g.fillEllipse(tileSize / 2, tileSize - 4, 14, 6);

      // Base soil mound
      g.fillStyle(0x78350f, 1);
      g.fillEllipse(tileSize / 2, tileSize / 2 + 4, 12, 7);

      // Layer of richer turned earth
      g.fillStyle(0x92400e, 1);
      g.fillEllipse(tileSize / 2 - 1, tileSize / 2 + 2, 9, 5);
      g.fillCircle(tileSize / 2 + 2, tileSize / 2 + 3, 4);

      // Soil highlights / clods
      g.fillStyle(0xb45309, 1);
      g.fillCircle(tileSize / 2 - 3, tileSize / 2 + 2, 2.5);
      g.fillCircle(tileSize / 2 + 2, tileSize / 2 + 1, 2);
      g.fillCircle(tileSize / 2, tileSize / 2 + 4, 1.8);

      // Buried curiosity glint / shimmer
      g.fillStyle(0xfde047, 0.95);
      g.fillCircle(tileSize / 2 + 1, tileSize / 2, 1.5);
      g.fillStyle(0xffffff, 0.8);
      g.fillCircle(tileSize / 2 + 2, tileSize / 2 - 1, 1);

      g.generateTexture('dig-spot', tileSize, tileSize);
      g.destroy();
    }

    // 27. Dig Spot Depleted (Excavated pit with spoil heaps)
    if (!scene.textures.exists('dig-spot-depleted')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Outer shadow & disturbed rim
      g.fillStyle(0x1c1917, 0.4);
      g.fillEllipse(tileSize / 2, tileSize - 4, 13, 5);

      // Scattered spoil heap rim
      g.fillStyle(0x78350f, 0.85);
      g.fillEllipse(tileSize / 2, tileSize / 2 + 4, 11, 6);

      // Deep excavated hollow / pit
      g.fillStyle(0x1c1917, 0.95);
      g.fillEllipse(tileSize / 2, tileSize / 2 + 4, 8, 4);

      // Loose pebbles/dirt fragments
      g.fillStyle(0x92400e, 0.9);
      g.fillCircle(tileSize / 2 - 6, tileSize / 2 + 5, 1.5);
      g.fillCircle(tileSize / 2 + 5, tileSize / 2 + 6, 1.8);
      g.fillCircle(tileSize / 2 + 3, tileSize / 2 + 2, 1.2);

      g.generateTexture('dig-spot-depleted', tileSize, tileSize);
      g.destroy();
    }

    // 14. Milestone 31: Revive Icon Texture (Golden halo badge with luminous white resurrection cross)
    if (!scene.textures.exists('revive-icon')) {
      const size = 24;
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Outer golden glow halo
      g.fillStyle(0xf59e0b, 0.4);
      g.fillCircle(size / 2, size / 2, size / 2);
      // Dark slate circular badge
      g.fillStyle(0x0f172a, 0.9);
      g.fillCircle(size / 2, size / 2, size / 2 - 2);
      // Golden border ring
      g.lineStyle(1.5, 0xfacc15, 1);
      g.strokeCircle(size / 2, size / 2, size / 2 - 2);
      // Pure white & gold medical / holy cross
      g.fillStyle(0xffffff, 1);
      // Vertical bar
      g.fillRect(size / 2 - 2, size / 2 - 6, 4, 12);
      // Horizontal bar
      g.fillRect(size / 2 - 6, size / 2 - 2, 12, 4);
      // Golden center pip
      g.fillStyle(0xfacc15, 1);
      g.fillCircle(size / 2, size / 2, 1.5);

      g.generateTexture('revive-icon', size, size);
      g.destroy();
    }

    // 15. Milestone 39: Rare Dungeon Vegetable Node Textures
    if (!scene.textures.exists('vegetable-node')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Earthy mound
      g.fillStyle(0x451a03, 0.85);
      g.fillRoundedRect(3, 8, tileSize - 6, tileSize - 12, 6);
      g.fillStyle(0x78350f, 0.9);
      g.fillRoundedRect(5, 10, tileSize - 10, tileSize - 16, 4);
      // Carrot tips peeking out
      g.fillStyle(0xf97316, 1);
      g.fillTriangle(tileSize / 2 - 5, tileSize / 2 + 5, tileSize / 2 - 1, tileSize / 2 + 5, tileSize / 2 - 3, tileSize / 2 + 10);
      g.fillTriangle(tileSize / 2 + 3, tileSize / 2 + 4, tileSize / 2 + 7, tileSize / 2 + 4, tileSize / 2 + 5, tileSize / 2 + 9);
      // Vibrant leafy greens
      g.fillStyle(0x22c55e, 1);
      g.fillCircle(tileSize / 2 - 3, tileSize / 2 - 1, 4.5);
      g.fillCircle(tileSize / 2 + 4, tileSize / 2 - 2, 4);
      g.fillCircle(tileSize / 2, tileSize / 2 - 5, 5);
      g.fillStyle(0x86efac, 1);
      g.fillCircle(tileSize / 2, tileSize / 2 - 3, 2.5);

      g.generateTexture('vegetable-node', tileSize, tileSize);
      g.destroy();
    }

    if (!scene.textures.exists('vegetable-node-depleted')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x3f2010, 0.6);
      g.fillRoundedRect(4, 10, tileSize - 8, tileSize - 16, 5);
      g.fillStyle(0x291508, 0.7);
      g.fillCircle(tileSize / 2 - 3, tileSize / 2 + 2, 2);
      g.fillCircle(tileSize / 2 + 4, tileSize / 2 + 3, 2);

      g.generateTexture('vegetable-node-depleted', tileSize, tileSize);
      g.destroy();
    }

    // 17. Milestone — Fishing: Fishing Spot & Depleted Textures
    if (!scene.textures.exists('fishing-spot')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Soft translucent water ring
      g.fillStyle(0x0284c7, 0.45);
      g.fillCircle(tileSize / 2, tileSize / 2, tileSize / 2 - 3);

      // Inner swirling concentric ripples
      g.lineStyle(1.5, 0x38bdf8, 0.9);
      g.strokeCircle(tileSize / 2, tileSize / 2, tileSize / 2 - 5);
      g.lineStyle(1, 0x7dd3fc, 0.7);
      g.strokeCircle(tileSize / 2, tileSize / 2, tileSize / 2 - 9);

      // Swimming fish silhouette beneath the ripples
      g.fillStyle(0x075985, 0.85);
      g.fillEllipse(tileSize / 2 + 1, tileSize / 2 + 1, 6, 3);
      g.fillTriangle(
        tileSize / 2 + 6, tileSize / 2 + 1,
        tileSize / 2 + 10, tileSize / 2 - 2,
        tileSize / 2 + 10, tileSize / 2 + 4
      );

      // Luminous surface water sparkles / bubbles
      g.fillStyle(0xffffff, 0.95);
      g.fillCircle(tileSize / 2 - 4, tileSize / 2 - 3, 1.5);
      g.fillStyle(0xbae6fd, 0.85);
      g.fillCircle(tileSize / 2 + 3, tileSize / 2 - 5, 1.2);
      g.fillCircle(tileSize / 2 - 2, tileSize / 2 + 5, 1);

      g.generateTexture('fishing-spot', tileSize, tileSize);
      g.destroy();
    }

    if (!scene.textures.exists('fishing-spot-depleted')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Calm, still water circle with faint dissipated ripple
      g.fillStyle(0x0f172a, 0.35);
      g.fillCircle(tileSize / 2, tileSize / 2, tileSize / 2 - 4);
      g.lineStyle(1, 0x38bdf8, 0.3);
      g.strokeCircle(tileSize / 2, tileSize / 2, tileSize / 2 - 7);
      g.lineStyle(1, 0x64748b, 0.2);
      g.strokeCircle(tileSize / 2, tileSize / 2, tileSize / 2 - 11);

      g.generateTexture('fishing-spot-depleted', tileSize, tileSize);
      g.destroy();
    }

    // 16. Milestone 39: Planting Plot Textures (empty, sprout, ready)
    if (!scene.textures.exists('buildable-planting-plot')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Dark tilled soil bed
      g.fillStyle(0x451a03, 1);
      g.fillRect(1, 1, tileSize - 2, tileSize - 2);
      // Outer clay/wood border
      g.lineStyle(1.5, 0x92400e, 1);
      g.strokeRect(1, 1, tileSize - 2, tileSize - 2);
      // Soil furrows
      g.fillStyle(0x291508, 0.9);
      g.fillRect(4, 6, tileSize - 8, 3);
      g.fillRect(4, 14, tileSize - 8, 3);
      g.fillRect(4, 22, tileSize - 8, 3);

      g.generateTexture('buildable-planting-plot', tileSize, tileSize);
      g.destroy();
    }

    if (!scene.textures.exists('buildable-planting-plot-sprout')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Dark tilled soil bed
      g.fillStyle(0x451a03, 1);
      g.fillRect(1, 1, tileSize - 2, tileSize - 2);
      g.lineStyle(1.5, 0x92400e, 1);
      g.strokeRect(1, 1, tileSize - 2, tileSize - 2);
      // Soil furrows
      g.fillStyle(0x291508, 0.8);
      g.fillRect(4, 6, tileSize - 8, 3);
      g.fillRect(4, 14, tileSize - 8, 3);
      g.fillRect(4, 22, tileSize - 8, 3);
      // Green sprouts
      g.fillStyle(0x4ade80, 1);
      g.fillCircle(tileSize / 2 - 6, tileSize / 2 - 2, 2.5);
      g.fillCircle(tileSize / 2 + 6, tileSize / 2 - 1, 2.5);
      g.fillCircle(tileSize / 2, tileSize / 2 + 5, 3);
      g.fillStyle(0x86efac, 1);
      g.fillCircle(tileSize / 2, tileSize / 2 + 4, 1.5);

      g.generateTexture('buildable-planting-plot-sprout', tileSize, tileSize);
      g.destroy();
    }

    if (!scene.textures.exists('buildable-planting-plot-ready')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Dark tilled soil bed
      g.fillStyle(0x451a03, 1);
      g.fillRect(1, 1, tileSize - 2, tileSize - 2);
      g.lineStyle(1.5, 0x92400e, 1);
      g.strokeRect(1, 1, tileSize - 2, tileSize - 2);
      // Carrots / ripe vegetables
      g.fillStyle(0xf97316, 1);
      g.fillTriangle(tileSize / 2 - 8, tileSize / 2 + 4, tileSize / 2 - 3, tileSize / 2 + 4, tileSize / 2 - 6, tileSize / 2 + 11);
      g.fillTriangle(tileSize / 2 + 3, tileSize / 2 + 3, tileSize / 2 + 8, tileSize / 2 + 3, tileSize / 2 + 6, tileSize / 2 + 10);
      // Lush mature green foliage
      g.fillStyle(0x22c55e, 1);
      g.fillCircle(tileSize / 2 - 6, tileSize / 2 - 2, 4.5);
      g.fillCircle(tileSize / 2 + 6, tileSize / 2 - 3, 4.5);
      g.fillCircle(tileSize / 2, tileSize / 2 - 6, 5);
      g.fillStyle(0xbbf7d0, 1);
      g.fillCircle(tileSize / 2, tileSize / 2 - 4, 2.5);

      g.generateTexture('buildable-planting-plot-ready', tileSize, tileSize);
      g.destroy();
    }

    // 17. Milestone 39: Seed Maker Texture (Wooden contraption with iron funnel hopper)
    if (!scene.textures.exists('buildable-seed-maker')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Wood sturdy base
      g.fillStyle(0x78350f, 1);
      g.fillRect(3, 12, tileSize - 6, tileSize - 15);
      g.lineStyle(1.5, 0x451a03, 1);
      g.strokeRect(3, 12, tileSize - 6, tileSize - 15);
      // Metal hopper / funnel
      g.fillStyle(0x64748b, 1);
      g.fillTriangle(tileSize / 2 - 8, 3, tileSize / 2 + 8, 3, tileSize / 2, 13);
      g.lineStyle(1, 0x334155, 1);
      g.strokeTriangle(tileSize / 2 - 8, 3, tileSize / 2 + 8, 3, tileSize / 2, 13);
      // Seed extraction spout & tray
      g.fillStyle(0xfacc15, 1);
      g.fillCircle(tileSize / 2 - 3, tileSize - 6, 2);
      g.fillCircle(tileSize / 2 + 3, tileSize - 6, 2);

      g.generateTexture('buildable-seed-maker', tileSize, tileSize);
      g.destroy();
    }

    // 18. Milestone 39: Clickable Harvest Icon (Directly reusing Milestone 31 revive-icon visual language)
    if (!scene.textures.exists('harvest-icon')) {
      const size = 24;
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Outer emerald/golden glow halo
      g.fillStyle(0x22c55e, 0.4);
      g.fillCircle(size / 2, size / 2, size / 2);
      // Dark slate circular badge
      g.fillStyle(0x0f172a, 0.9);
      g.fillCircle(size / 2, size / 2, size / 2 - 2);
      // Emerald / golden border ring
      g.lineStyle(1.5, 0x4ade80, 1);
      g.strokeCircle(size / 2, size / 2, size / 2 - 2);
      // Harvest sprout / sickle glyph
      g.fillStyle(0x4ade80, 1);
      g.fillCircle(size / 2 - 2, size / 2, 3.5);
      g.fillCircle(size / 2 + 2, size / 2 - 3, 3);
      g.fillStyle(0xfacc15, 1);
      g.fillCircle(size / 2, size / 2 + 3, 2);

      g.generateTexture('harvest-icon', size, size);
      g.destroy();
    }

    // Campfire (Active camp with warm logs and burning flame)
    if (!scene.textures.exists('campfire')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      // Ground shadow
      g.fillStyle(0x0f172a, 0.6);
      g.fillEllipse(tileSize / 2, tileSize - 4, 14, 6);
      // Outer stone ring
      g.fillStyle(0x64748b, 1);
      const cx = tileSize / 2;
      const cy = tileSize / 2 + 3;
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
        g.fillCircle(cx + Math.cos(a) * 9, cy + Math.sin(a) * 6, 2.5);
      }
      // Charcoal bed
      g.fillStyle(0x1e293b, 1);
      g.fillEllipse(cx, cy, 10, 5);
      // Wood logs
      g.lineStyle(2, 0x78350f, 1);
      g.lineBetween(cx - 7, cy + 2, cx + 7, cy - 2);
      g.lineBetween(cx - 7, cy - 2, cx + 7, cy + 2);
      // Flickering orange & yellow flame
      g.fillStyle(0xf97316, 0.95);
      g.fillTriangle(cx - 5, cy + 1, cx + 5, cy + 1, cx, cy - 8);
      g.fillStyle(0xfacc15, 1);
      g.fillTriangle(cx - 3, cy, cx + 3, cy, cx, cy - 5);
      g.generateTexture('campfire', tileSize, tileSize);
      g.destroy();
    }

    // Campfire Depleted (Cold ashes and stones)
    if (!scene.textures.exists('campfire-depleted')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      const cx = tileSize / 2;
      const cy = tileSize / 2 + 3;
      // Stones
      g.fillStyle(0x475569, 1);
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
        g.fillCircle(cx + Math.cos(a) * 9, cy + Math.sin(a) * 6, 2.5);
      }
      // Ash pile
      g.fillStyle(0x334155, 1);
      g.fillEllipse(cx, cy, 8, 4);
      g.generateTexture('campfire-depleted', tileSize, tileSize);
      g.destroy();
    }

    // --- Milestone 5 Textures: Stations, Tier Blocks, Furniture, Gathering Node ---
    const makeWallFamily = (prefix: string, mainColor: number, strokeColor: number, detailColor: number) => {
      if (!scene.textures.exists(`${prefix}-single`)) {
        const g = scene.make.graphics({ x: 0, y: 0 });
        g.fillStyle(mainColor, 1);
        g.fillRect(4, 4, tileSize - 8, tileSize - 8);
        g.lineStyle(2, strokeColor, 1);
        g.strokeRect(4, 4, tileSize - 8, tileSize - 8);
        g.fillStyle(detailColor, 0.9);
        g.fillCircle(tileSize / 2, tileSize / 2, 3);
        g.generateTexture(`${prefix}-single`, tileSize, tileSize);
        g.destroy();
      }
      if (!scene.textures.exists(`${prefix}-h`)) {
        const g = scene.make.graphics({ x: 0, y: 0 });
        g.fillStyle(mainColor, 1);
        g.fillRect(0, 6, tileSize, tileSize - 12);
        g.lineStyle(2, strokeColor, 1);
        g.lineBetween(0, 6, tileSize, 6);
        g.lineBetween(0, tileSize - 6, tileSize, tileSize - 6);
        g.lineStyle(1, detailColor, 0.9);
        g.lineBetween(0, tileSize / 2, tileSize, tileSize / 2);
        g.generateTexture(`${prefix}-h`, tileSize, tileSize);
        g.destroy();
      }
      if (!scene.textures.exists(`${prefix}-v`)) {
        const g = scene.make.graphics({ x: 0, y: 0 });
        g.fillStyle(mainColor, 1);
        g.fillRect(6, 0, tileSize - 12, tileSize);
        g.lineStyle(2, strokeColor, 1);
        g.lineBetween(6, 0, 6, tileSize);
        g.lineBetween(tileSize - 6, 0, tileSize - 6, tileSize);
        g.lineStyle(1, detailColor, 0.9);
        g.lineBetween(tileSize / 2, 0, tileSize / 2, tileSize);
        g.generateTexture(`${prefix}-v`, tileSize, tileSize);
        g.destroy();
      }
      if (!scene.textures.exists(`${prefix}-corner-nw`)) {
        const g = scene.make.graphics({ x: 0, y: 0 });
        g.fillStyle(mainColor, 1);
        g.fillRect(6, 6, tileSize - 6, tileSize - 12);
        g.fillRect(6, 6, tileSize - 12, tileSize - 6);
        g.lineStyle(2, strokeColor, 1);
        g.strokeRect(6, 6, tileSize - 12, tileSize - 12);
        g.generateTexture(`${prefix}-corner-nw`, tileSize, tileSize);
        g.destroy();
      }
      if (!scene.textures.exists(`${prefix}-corner-ne`)) {
        const g = scene.make.graphics({ x: 0, y: 0 });
        g.fillStyle(mainColor, 1);
        g.fillRect(0, 6, tileSize - 6, tileSize - 12);
        g.fillRect(6, 6, tileSize - 12, tileSize - 6);
        g.lineStyle(2, strokeColor, 1);
        g.strokeRect(6, 6, tileSize - 12, tileSize - 12);
        g.generateTexture(`${prefix}-corner-ne`, tileSize, tileSize);
        g.destroy();
      }
      if (!scene.textures.exists(`${prefix}-corner-sw`)) {
        const g = scene.make.graphics({ x: 0, y: 0 });
        g.fillStyle(mainColor, 1);
        g.fillRect(6, 6, tileSize - 6, tileSize - 12);
        g.fillRect(6, 0, tileSize - 12, tileSize - 6);
        g.lineStyle(2, strokeColor, 1);
        g.strokeRect(6, 6, tileSize - 12, tileSize - 12);
        g.generateTexture(`${prefix}-corner-sw`, tileSize, tileSize);
        g.destroy();
      }
      if (!scene.textures.exists(`${prefix}-corner-se`)) {
        const g = scene.make.graphics({ x: 0, y: 0 });
        g.fillStyle(mainColor, 1);
        g.fillRect(0, 6, tileSize - 6, tileSize - 12);
        g.fillRect(6, 0, tileSize - 12, tileSize - 6);
        g.lineStyle(2, strokeColor, 1);
        g.strokeRect(6, 6, tileSize - 12, tileSize - 12);
        g.generateTexture(`${prefix}-corner-se`, tileSize, tileSize);
        g.destroy();
      }
      if (!scene.textures.exists(`${prefix}-junction`)) {
        const g = scene.make.graphics({ x: 0, y: 0 });
        g.fillStyle(mainColor, 1);
        g.fillRect(0, 6, tileSize, tileSize - 12);
        g.fillRect(6, 0, tileSize - 12, tileSize);
        g.lineStyle(2, strokeColor, 1);
        g.strokeRect(6, 6, tileSize - 12, tileSize - 12);
        g.generateTexture(`${prefix}-junction`, tileSize, tileSize);
        g.destroy();
      }
    };

    const makeDoorFamily = (prefix: string, frameColor: number, panelColor: number) => {
      if (!scene.textures.exists(`${prefix}-h`)) {
        const g = scene.make.graphics({ x: 0, y: 0 });
        g.fillStyle(frameColor, 1);
        g.fillRect(0, 6, tileSize, tileSize - 12);
        g.fillStyle(panelColor, 1);
        g.fillRect(4, 8, tileSize - 8, tileSize - 16);
        g.generateTexture(`${prefix}-h`, tileSize, tileSize);
        g.destroy();
      }
      if (!scene.textures.exists(`${prefix}-v`)) {
        const g = scene.make.graphics({ x: 0, y: 0 });
        g.fillStyle(frameColor, 1);
        g.fillRect(6, 0, tileSize - 12, tileSize);
        g.fillStyle(panelColor, 1);
        g.fillRect(8, 4, tileSize - 16, tileSize - 8);
        g.generateTexture(`${prefix}-v`, tileSize, tileSize);
        g.destroy();
      }
    };

    const makeFloor = (key: string, baseColor: number, lineColor: number) => {
      if (!scene.textures.exists(key)) {
        const g = scene.make.graphics({ x: 0, y: 0 });
        g.fillStyle(baseColor, 1);
        g.fillRect(0, 0, tileSize, tileSize);
        g.lineStyle(1, lineColor, 0.8);
        g.strokeRect(0, 0, tileSize, tileSize);
        g.generateTexture(key, tileSize, tileSize);
        g.destroy();
      }
    };

    // Tier walls
    makeWallFamily('buildable-plank-wall', 0x5c3a1e, 0xa0522d, 0xd7ccc8);
    makeWallFamily('buildable-stone-wall', 0x334155, 0x64748b, 0x94a3b8);
    makeWallFamily('buildable-brick-wall', 0x7c2d12, 0xc2410c, 0xf97316);
    makeWallFamily('buildable-reinforced-wall', 0x1e293b, 0x94a3b8, 0x38bdf8);
    makeWallFamily('buildable-runic-wall', 0x2e1065, 0xa855f7, 0xc084fc);

    // Tier doors
    makeDoorFamily('buildable-plank-door', 0x5c3a1e, 0x8b5a2b);
    makeDoorFamily('buildable-reinforced-door', 0x0f172a, 0x475569);
    makeDoorFamily('buildable-runic-door', 0x3b0764, 0x9333ea);

    // Tier floors
    makeFloor('buildable-plank', 0x8b5a2b, 0x5c3a1e);
    makeFloor('buildable-stone', 0x64748b, 0x475569);
    makeFloor('buildable-brick', 0x9a3412, 0x7c2d12);

    // Stone Outcrop
    if (!scene.textures.exists('stone-outcrop')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x0f172a, 0.6);
      g.fillEllipse(tileSize / 2, tileSize - 4, 15, 6);
      g.fillStyle(0x64748b, 1);
      g.fillCircle(tileSize / 2, tileSize / 2 + 2, 10);
      g.fillCircle(tileSize / 2 - 4, tileSize / 2, 8);
      g.fillCircle(tileSize / 2 + 4, tileSize / 2 + 1, 8);
      g.fillStyle(0x94a3b8, 1);
      g.fillCircle(tileSize / 2 - 2, tileSize / 2 - 2, 6);
      g.fillCircle(tileSize / 2 + 3, tileSize / 2 - 2, 5);
      g.generateTexture('stone-outcrop', tileSize, tileSize);
      g.destroy();
    }
    if (!scene.textures.exists('stone-outcrop-depleted')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x1e293b, 0.4);
      g.fillEllipse(tileSize / 2, tileSize - 4, 11, 4);
      g.fillStyle(0x475569, 0.9);
      g.fillCircle(tileSize / 2 - 4, tileSize / 2 + 5, 4);
      g.fillCircle(tileSize / 2 + 3, tileSize / 2 + 6, 3.5);
      g.generateTexture('stone-outcrop-depleted', tileSize, tileSize);
      g.destroy();
    }

    // Stations
    const makeStation = (key: string, baseColor: number, accentColor: number) => {
      if (!scene.textures.exists(key)) {
        const g = scene.make.graphics({ x: 0, y: 0 });
        g.fillStyle(baseColor, 1);
        g.fillRect(3, 3, tileSize - 6, tileSize - 6);
        g.lineStyle(2, accentColor, 1);
        g.strokeRect(3, 3, tileSize - 6, tileSize - 6);
        g.fillStyle(accentColor, 1);
        g.fillCircle(tileSize / 2, tileSize / 2, 4);
        g.generateTexture(key, tileSize, tileSize);
        g.destroy();
      }
    };
    makeStation('buildable-woodworking-bench', 0x78350f, 0xd97706);
    makeStation('buildable-stonemason-yard', 0x475569, 0x94a3b8);
    makeStation('buildable-animal-pen', 0x78350f, 0x10b981);
    makeStation('buildable-merchant-stall', 0x78350f, 0xfacc15);
    makeStation('buildable-tailors-loom', 0x4c1d95, 0x38bdf8);
    makeStation('buildable-jewelcrafting-bench', 0x0f172a, 0xfacc15);

    // Furniture textures
    const furnitureDefs: [string, number, number][] = [
      ['buildable-wooden-chair', 0x854d0e, 0xa16207],
      ['buildable-wooden-table', 0x713f12, 0xa16207],
      ['buildable-wall-shelf', 0x78350f, 0xb45309],
      ['buildable-wardrobe', 0x451a03, 0x9a3412],
      ['buildable-bookshelf', 0x78350f, 0x38bdf8],
      ['buildable-carved-cabinet', 0x3b1a0e, 0xd97706],
      ['buildable-masterwork-throne', 0x4c1d95, 0xfacc15],
      ['buildable-stone-bench', 0x475569, 0x64748b],
      ['buildable-stone-brazier', 0x334155, 0xf97316],
      ['buildable-stone-planter', 0x475569, 0x22c55e],
      ['buildable-stone-fountain', 0x334155, 0x38bdf8],
      ['buildable-marble-statue', 0xe2e8f0, 0x94a3b8],
      ['buildable-grand-hearth', 0x1e293b, 0xef4444]
    ];
    for (const [key, bColor, aColor] of furnitureDefs) {
      if (!scene.textures.exists(key)) {
        const g = scene.make.graphics({ x: 0, y: 0 });
        g.fillStyle(bColor, 1);
        g.fillRect(4, 4, tileSize - 8, tileSize - 8);
        g.lineStyle(1, aColor, 1);
        g.strokeRect(4, 4, tileSize - 8, tileSize - 8);
        g.fillStyle(aColor, 0.9);
        g.fillCircle(tileSize / 2, tileSize / 2, 3);
        g.generateTexture(key, tileSize, tileSize);
        g.destroy();
      }
    }

    // Checklist 11 Part A: Secret Door, Hidden Lever, Locked Chest textures
    if (!scene.textures.exists('secret-door')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x475569, 1);
      g.fillRect(0, 0, tileSize, tileSize);
      g.fillStyle(0x78350f, 1);
      g.fillRect(4, 2, tileSize - 8, tileSize - 4);
      g.lineStyle(2, 0xfbbf24, 1);
      g.strokeRect(4, 2, tileSize - 8, tileSize - 4);
      g.fillStyle(0xfacc15, 1);
      g.fillCircle(tileSize - 9, tileSize / 2, 2.5);
      g.generateTexture('secret-door', tileSize, tileSize);
      g.destroy();
    }

    if (!scene.textures.exists('hidden-lever')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x475569, 1);
      g.fillRect(8, 20, tileSize - 16, 8);
      g.lineStyle(3, 0xcbd5e1, 1);
      g.lineBetween(tileSize / 2, 20, tileSize / 2 - 6, 8);
      g.fillStyle(0xef4444, 1);
      g.fillCircle(tileSize / 2 - 6, 8, 3);
      g.generateTexture('hidden-lever', tileSize, tileSize);
      g.destroy();
    }

    if (!scene.textures.exists('hidden-lever-pulled')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x475569, 1);
      g.fillRect(8, 20, tileSize - 16, 8);
      g.lineStyle(3, 0x94a3b8, 1);
      g.lineBetween(tileSize / 2, 20, tileSize / 2 + 6, 8);
      g.fillStyle(0x22c55e, 1);
      g.fillCircle(tileSize / 2 + 6, 8, 3);
      g.generateTexture('hidden-lever-pulled', tileSize, tileSize);
      g.destroy();
    }

    if (!scene.textures.exists('locked-chest')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x78350f, 1);
      g.fillRect(4, 8, tileSize - 8, tileSize - 14);
      g.lineStyle(2, 0xf59e0b, 1);
      g.strokeRect(4, 8, tileSize - 8, tileSize - 14);
      g.fillStyle(0xfacc15, 1);
      g.fillRect(tileSize / 2 - 2, 13, 4, 5);
      g.generateTexture('locked-chest', tileSize, tileSize);
      g.destroy();
    }

    if (!scene.textures.exists('locked-chest-open')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x451a03, 1);
      g.fillRect(4, 12, tileSize - 8, tileSize - 18);
      g.lineStyle(2, 0xd97706, 1);
      g.strokeRect(4, 12, tileSize - 8, tileSize - 18);
      g.fillStyle(0x1f2937, 1);
      g.fillRect(6, 13, tileSize - 12, 4);
      g.generateTexture('locked-chest-open', tileSize, tileSize);
      g.destroy();
    }

    if (!scene.textures.exists('locked-chest-jammed')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x3f2e21, 1);
      g.fillRect(4, 8, tileSize - 8, tileSize - 14);
      g.lineStyle(2, 0x991b1b, 1);
      g.strokeRect(4, 8, tileSize - 8, tileSize - 14);
      g.lineStyle(2, 0xef4444, 1);
      g.lineBetween(10, 11, tileSize - 10, tileSize - 11);
      g.lineBetween(tileSize - 10, 11, 10, tileSize - 11);
      g.generateTexture('locked-chest-jammed', tileSize, tileSize);
      g.destroy();
    }

    // Checklist 11 Part B: Tile Puzzle, Rune Altar, Inscription, Cracked Wall textures
    if (!scene.textures.exists('tile-puzzle')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x475569, 1);
      g.fillRect(3, 3, tileSize - 6, tileSize - 6);
      g.lineStyle(2, 0x94a3b8, 1);
      g.strokeRect(3, 3, tileSize - 6, tileSize - 6);
      g.lineStyle(1, 0x1e293b, 1);
      g.lineBetween(12, 4, 12, tileSize - 4);
      g.lineBetween(20, 4, 20, tileSize - 4);
      g.lineBetween(4, 12, tileSize - 4, 12);
      g.lineBetween(4, 20, tileSize - 4, 20);
      g.generateTexture('tile-puzzle', tileSize, tileSize);
      g.destroy();
    }

    if (!scene.textures.exists('tile-puzzle-solved')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x334155, 1);
      g.fillRect(3, 3, tileSize - 6, tileSize - 6);
      g.lineStyle(2, 0xfacc15, 1);
      g.strokeRect(3, 3, tileSize - 6, tileSize - 6);
      g.fillStyle(0x22c55e, 1);
      g.fillCircle(tileSize / 2, tileSize / 2, 5);
      g.generateTexture('tile-puzzle-solved', tileSize, tileSize);
      g.destroy();
    }

    if (!scene.textures.exists('rune-altar')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x312e81, 1);
      g.fillRect(4, 6, tileSize - 8, tileSize - 10);
      g.lineStyle(2, 0xa78bfa, 1);
      g.strokeRect(4, 6, tileSize - 8, tileSize - 10);
      g.fillStyle(0x38bdf8, 1);
      g.fillCircle(tileSize / 2, tileSize / 2, 4);
      g.generateTexture('rune-altar', tileSize, tileSize);
      g.destroy();
    }

    if (!scene.textures.exists('rune-altar-spent')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x1e1b4b, 1);
      g.fillRect(4, 6, tileSize - 8, tileSize - 10);
      g.lineStyle(2, 0x475569, 1);
      g.strokeRect(4, 6, tileSize - 8, tileSize - 10);
      g.fillStyle(0x64748b, 1);
      g.fillCircle(tileSize / 2, tileSize / 2, 3);
      g.generateTexture('rune-altar-spent', tileSize, tileSize);
      g.destroy();
    }

    if (!scene.textures.exists('rune-altar-broken')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x27272a, 1);
      g.fillRect(4, 6, tileSize - 8, tileSize - 10);
      g.lineStyle(2, 0xef4444, 1);
      g.lineBetween(6, 8, tileSize - 6, tileSize - 6);
      g.lineBetween(tileSize - 6, 8, 6, tileSize - 6);
      g.generateTexture('rune-altar-broken', tileSize, tileSize);
      g.destroy();
    }

    if (!scene.textures.exists('rune-inscription')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x334155, 1);
      g.fillRect(6, 4, tileSize - 12, tileSize - 8);
      g.lineStyle(1, 0x38bdf8, 1);
      g.lineBetween(9, 10, tileSize - 9, 10);
      g.lineBetween(9, 16, tileSize - 9, 16);
      g.lineBetween(9, 22, tileSize - 9, 22);
      g.generateTexture('rune-inscription', tileSize, tileSize);
      g.destroy();
    }

    if (!scene.textures.exists('cracked-wall')) {
      const g = scene.make.graphics({ x: 0, y: 0 });
      g.fillStyle(0x475569, 1);
      g.fillRect(0, 0, tileSize, tileSize);
      g.lineStyle(2, 0x0f172a, 1);
      g.lineBetween(6, 4, 15, 14);
      g.lineBetween(15, 14, 11, 22);
      g.lineBetween(11, 22, 22, 29);
      g.lineBetween(15, 14, 26, 10);
      g.generateTexture('cracked-wall', tileSize, tileSize);
      g.destroy();
    }

    TextureGenerator.generateNineTilePictures();
  }

  public static nineTilePictures: Record<string, { name: string; slices: string[] }> | null = null;

  public static generateNineTilePictures(): Record<string, { name: string; slices: string[] }> {
    if (TextureGenerator.nineTilePictures) return TextureGenerator.nineTilePictures;

    const defs: Array<{ id: string; name: string; draw: (ctx: CanvasRenderingContext2D, s: number) => void }> = [
      {
        id: 'guild_crest',
        name: 'Guild Crest',
        draw: (ctx, s) => {
          const g = ctx.createLinearGradient(0, 0, s, s);
          g.addColorStop(0, '#1e293b');
          g.addColorStop(1, '#0f172a');
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, s, s);
          // Shield
          ctx.fillStyle = '#1d4ed8';
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(s * 0.22, s * 0.16);
          ctx.lineTo(s * 0.78, s * 0.16);
          ctx.lineTo(s * 0.74, s * 0.62);
          ctx.lineTo(s * 0.5, s * 0.88);
          ctx.lineTo(s * 0.26, s * 0.62);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Diagonal sword + banner
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(s * 0.28, s * 0.72);
          ctx.lineTo(s * 0.76, s * 0.24);
          ctx.stroke();
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(s * 0.42, s * 0.34, s * 0.16, s * 0.08);
          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(s * 0.35, s * 0.32, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      {
        id: 'sun_mountains',
        name: 'Sun Over Mountains',
        draw: (ctx, s) => {
          const sky = ctx.createLinearGradient(0, 0, s, s);
          sky.addColorStop(0, '#0284c7');
          sky.addColorStop(1, '#7c3aed');
          ctx.fillStyle = sky;
          ctx.fillRect(0, 0, s, s);
          // Off-center sun + rays
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.arc(s * 0.68, s * 0.28, 18, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 3;
          for (let a = 0; a < 7; a++) {
            const ang = (a / 7) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(s * 0.68 + Math.cos(ang) * 22, s * 0.28 + Math.sin(ang) * 22);
            ctx.lineTo(s * 0.68 + Math.cos(ang) * 30, s * 0.28 + Math.sin(ang) * 30);
            ctx.stroke();
          }
          // Asymmetric mountain peaks
          ctx.fillStyle = '#334155';
          ctx.beginPath();
          ctx.moveTo(0, s);
          ctx.lineTo(s * 0.28, s * 0.42);
          ctx.lineTo(s * 0.52, s * 0.74);
          ctx.lineTo(s * 0.78, s * 0.48);
          ctx.lineTo(s, s * 0.8);
          ctx.lineTo(s, s);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#f8fafc';
          ctx.beginPath();
          ctx.moveTo(s * 0.28, s * 0.42);
          ctx.lineTo(s * 0.21, s * 0.56);
          ctx.lineTo(s * 0.35, s * 0.55);
          ctx.closePath();
          ctx.fill();
        }
      },
      {
        id: 'ancient_tree',
        name: 'Ancient Tree',
        draw: (ctx, s) => {
          const bg = ctx.createLinearGradient(0, 0, s, s);
          bg.addColorStop(0, '#064e3b');
          bg.addColorStop(1, '#1e293b');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, s, s);
          // Trunk & roots
          ctx.fillStyle = '#78350f';
          ctx.fillRect(s * 0.43, s * 0.44, s * 0.14, s * 0.46);
          ctx.beginPath();
          ctx.moveTo(s * 0.43, s * 0.84);
          ctx.lineTo(s * 0.24, s * 0.94);
          ctx.lineTo(s * 0.72, s * 0.94);
          ctx.lineTo(s * 0.57, s * 0.84);
          ctx.closePath();
          ctx.fill();
          // Asymmetric canopy
          ctx.fillStyle = '#16a34a';
          ctx.beginPath();
          ctx.arc(s * 0.48, s * 0.34, 26, 0, Math.PI * 2);
          ctx.arc(s * 0.30, s * 0.42, 18, 0, Math.PI * 2);
          ctx.arc(s * 0.68, s * 0.38, 20, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#f59e0b';
          ctx.beginPath();
          ctx.arc(s * 0.64, s * 0.32, 5, 0, Math.PI * 2);
          ctx.arc(s * 0.34, s * 0.40, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      },
      {
        id: 'dragon_head',
        name: "Dragon's Head",
        draw: (ctx, s) => {
          const bg = ctx.createLinearGradient(0, 0, s, s);
          bg.addColorStop(0, '#450a0a');
          bg.addColorStop(1, '#1c1917');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, s, s);
          // Horns & snout facing right
          ctx.fillStyle = '#dc2626';
          ctx.beginPath();
          ctx.moveTo(s * 0.18, s * 0.30);
          ctx.lineTo(s * 0.66, s * 0.28);
          ctx.lineTo(s * 0.88, s * 0.48);
          ctx.lineTo(s * 0.72, s * 0.64);
          ctx.lineTo(s * 0.32, s * 0.72);
          ctx.lineTo(s * 0.16, s * 0.56);
          ctx.closePath();
          ctx.fill();
          // Gold horns
          ctx.fillStyle = '#fbbf24';
          ctx.beginPath();
          ctx.moveTo(s * 0.24, s * 0.30);
          ctx.lineTo(s * 0.10, s * 0.10);
          ctx.lineTo(s * 0.36, s * 0.26);
          ctx.closePath();
          ctx.fill();
          // Eye & flame
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(s * 0.52, s * 0.38, 10, 6);
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.moveTo(s * 0.84, s * 0.54);
          ctx.lineTo(s * 0.96, s * 0.62);
          ctx.lineTo(s * 0.80, s * 0.72);
          ctx.closePath();
          ctx.fill();
        }
      }
    ];

    const result: Record<string, { name: string; slices: string[] }> = {};
    const testCanvas = typeof document !== 'undefined' ? document.createElement?.('canvas') : null;
    const testCtx = testCanvas?.getContext?.('2d') as any;
    const hasDomCanvas = Boolean(
      typeof HTMLCanvasElement !== 'undefined' &&
      testCtx &&
      typeof testCtx.createLinearGradient === 'function' &&
      testCtx.createLinearGradient(0, 0, 1, 1)
    );

    if (!hasDomCanvas) {
      for (const d of defs) {
        result[d.id] = { name: d.name, slices: new Array(9).fill('') };
      }
      TextureGenerator.nineTilePictures = result;
      return result;
    }

    const size = 144;
    const sliceSize = 48;
    const fullCanvas = document.createElement('canvas');
    fullCanvas.width = size;
    fullCanvas.height = size;
    const fullCtx = fullCanvas.getContext?.('2d');
    if (!fullCtx) {
      for (const d of defs) {
        result[d.id] = { name: d.name, slices: new Array(9).fill('') };
      }
      TextureGenerator.nineTilePictures = result;
      return result;
    }

    const sliceCanvas = document.createElement('canvas');
    sliceCanvas.width = sliceSize;
    sliceCanvas.height = sliceSize;
    const sliceCtx = sliceCanvas.getContext('2d')!;

    const rotCanvas = document.createElement('canvas');
    rotCanvas.width = sliceSize;
    rotCanvas.height = sliceSize;
    const rotCtx = rotCanvas.getContext('2d')!;

    for (const def of defs) {
      fullCtx.clearRect(0, 0, size, size);
      def.draw(fullCtx, size);
      // Subtle directional stone-frame bevel per slice so every slice is strictly asymmetric under 90°/180°/270°
      const slices: string[] = [];
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
          sliceCtx.clearRect(0, 0, sliceSize, sliceSize);
          sliceCtx.drawImage(fullCanvas, col * sliceSize, row * sliceSize, sliceSize, sliceSize, 0, 0, sliceSize, sliceSize);
          // Top-left highlight + unique top-right corner notch for orientation clarity
          sliceCtx.fillStyle = 'rgba(255,255,255,0.18)';
          sliceCtx.fillRect(0, 0, sliceSize, 2);
          sliceCtx.fillStyle = 'rgba(0,0,0,0.28)';
          sliceCtx.fillRect(0, sliceSize - 2, sliceSize, 2);
          sliceCtx.fillStyle = 'rgba(251,191,36,0.35)';
          sliceCtx.fillRect(sliceSize - 5, 2, 3, 3);

          // Verify all 4 rotations differ by pixel comparison
          const hashes: string[] = [];
          for (let r = 0; r < 4; r++) {
            rotCtx.save();
            rotCtx.clearRect(0, 0, sliceSize, sliceSize);
            rotCtx.translate(sliceSize / 2, sliceSize / 2);
            rotCtx.rotate((r * Math.PI) / 2);
            rotCtx.drawImage(sliceCanvas, -sliceSize / 2, -sliceSize / 2);
            rotCtx.restore();
            const img = rotCtx.getImageData(0, 0, sliceSize, sliceSize).data;
            let sig = '';
            for (let p = 0; p < img.length; p += 16) {
              sig += String.fromCharCode(65 + (img[p] & 15)) + String.fromCharCode(65 + (img[p + 1] & 15));
            }
            hashes.push(sig);
          }
          if (new Set(hashes).size !== 4) {
            console.error(`[NineTilePicture] Slice (${row},${col}) of ${def.id} failed 4-rotation uniqueness check!`);
          }
          slices.push(sliceCanvas.toDataURL ? sliceCanvas.toDataURL() : '');
        }
      }
      result[def.id] = { name: def.name, slices };
    }

    TextureGenerator.nineTilePictures = result;
    return result;
  }
}

