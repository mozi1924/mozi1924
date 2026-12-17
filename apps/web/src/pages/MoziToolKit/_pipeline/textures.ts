export interface PixelTexture {
  name: string;
  width: number;
  height: number;
  image: HTMLImageElement;
  pixels: Uint8ClampedArray;
  loaded: boolean;
}

const TEXTURE_PATHS = {
  crafting_table_top: '/mtk-assets/textures/crafting_table_top.png',
  crafting_table_front: '/mtk-assets/textures/crafting_table_front.png',
  crafting_table_side: '/mtk-assets/textures/crafting_table_side.png',
  furnace_front_on: '/mtk-assets/textures/furnace_front_on.png',
  furnace_side: '/mtk-assets/textures/furnace_side.png',
  furnace_top: '/mtk-assets/textures/furnace_top.png',
  stone_bricks: '/mtk-assets/textures/stone_bricks.png',
  iron_bars: '/mtk-assets/textures/iron_bars.png',
  azalea_leaves: '/mtk-assets/textures/azalea_leaves.png',
  grass_block_top: '/mtk-assets/textures/grass_block_top.png',
  grass_block_side: '/mtk-assets/textures/grass_block_side.png',
  grass_block_side_overlay: '/mtk-assets/textures/grass_block_side_overlay.png',
  oak_planks: '/mtk-assets/textures/oak_planks.png',
  diamond_ore: '/mtk-assets/textures/diamond_ore.png',
  lava_still: '/mtk-assets/textures/lava_still.png',
  // Extended textures for mtk-selector, 4-Layer OIT, and PBR/Redstone demos
  ice: '/mtk-assets/textures/ice.png',
  water_still: '/mtk-assets/textures/water_still.png',
  orange_stained_glass: '/mtk-assets/textures/orange_stained_glass.png',
  blue_stained_glass: '/mtk-assets/textures/blue_stained_glass.png',
  deepslate: '/mtk-assets/textures/deepslate.png',
  deepslate_diamond_ore: '/mtk-assets/textures/deepslate_diamond_ore.png',
  copper_block: '/mtk-assets/textures/copper_block.png',
  oxidized_copper: '/mtk-assets/textures/oxidized_copper.png',
  bedrock: '/mtk-assets/textures/bedrock.png',
  redstone_dust: '/mtk-assets/textures/redstone_dust.png',
  dirt: '/mtk-assets/textures/dirt.png',
  stone: '/mtk-assets/textures/stone.png',
  deepslate_top: '/mtk-assets/textures/deepslate_top.png',
} as const;

export type TextureKey = keyof typeof TEXTURE_PATHS;
export type TextureBank = Record<TextureKey, PixelTexture>;

function loadSingleTexture(name: TextureKey, url: string): Promise<PixelTexture> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const w = img.naturalWidth || 16;
      const h = img.naturalHeight || 16;
      const off = document.createElement('canvas');
      off.width = w;
      off.height = h;
      const octx = off.getContext('2d');
      let pixels = new Uint8ClampedArray(w * h * 4);
      if (octx) {
        octx.imageSmoothingEnabled = false;
        octx.drawImage(img, 0, 0);
        pixels = octx.getImageData(0, 0, w, h).data;
      }
      resolve({ name, width: w, height: h, image: img, pixels, loaded: true });
    };
    img.onerror = () => {
      const fallback = new Uint8ClampedArray(16 * 16 * 4);
      for (let i = 0; i < 256; i++) {
        fallback[i * 4] = 128;
        fallback[i * 4 + 1] = 136;
        fallback[i * 4 + 2] = 152;
        fallback[i * 4 + 3] = 255;
      }
      resolve({ name, width: 16, height: 16, image: img, pixels: fallback, loaded: false });
    };
    img.src = url;
  });
}

export async function loadTextureBank(): Promise<TextureBank> {
  const entries = await Promise.all(
    (Object.keys(TEXTURE_PATHS) as TextureKey[]).map(async (key) => [
      key,
      await loadSingleTexture(key, TEXTURE_PATHS[key]),
    ]),
  );
  return Object.fromEntries(entries) as TextureBank;
}

export function samplePixel(
  tex: PixelTexture,
  px: number,
  py: number,
  tint?: [number, number, number],
): { r: number; g: number; b: number; a: number; css: string } {
  const x = ((px % tex.width) + tex.width) % tex.width;
  const y = ((py % tex.height) + tex.height) % tex.height;
  const idx = (y * tex.width + x) * 4;
  let r = tex.pixels[idx] ?? 140;
  let g = tex.pixels[idx + 1] ?? 140;
  let b = tex.pixels[idx + 2] ?? 140;
  const a = (tex.pixels[idx + 3] ?? 255) / 255;
  if (tint) {
    r = Math.round((r * tint[0]) / 255);
    g = Math.round((g * tint[1]) / 255);
    b = Math.round((b * tint[2]) / 255);
  }
  return { r, g, b, a, css: `rgba(${r},${g},${b},${a.toFixed(3)})` };
}

export function shadeColor(
  r: number,
  g: number,
  b: number,
  factor: number,
  a = 1,
): string {
  const cr = Math.max(0, Math.min(255, Math.round(r * factor)));
  const cg = Math.max(0, Math.min(255, Math.round(g * factor)));
  const cb = Math.max(0, Math.min(255, Math.round(b * factor)));
  return `rgba(${cr},${cg},${cb},${a.toFixed(3)})`;
}
