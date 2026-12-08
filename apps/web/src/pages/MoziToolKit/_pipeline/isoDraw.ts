import type { PixelTexture } from './textures';
import { samplePixel, shadeColor } from './textures';

export interface Vec2 {
  x: number;
  y: number;
}

export interface IsoProjector {
  cx: number;
  cy: number;
  scale: number;
  project: (wx: number, wy: number, wz: number) => Vec2;
}

/**
 * Standard right-handed isometric projection where X goes right-down, Z goes left-down, Y goes up.
 */
export function createIsoProjector(cx: number, cy: number, scale: number): IsoProjector {
  const cos30 = 0.8660254;
  const sin30 = 0.5;
  return {
    cx,
    cy,
    scale,
    project(wx: number, wy: number, wz: number): Vec2 {
      return {
        x: cx + (wx - wz) * cos30 * scale,
        y: cy + (wx + wz) * sin30 * scale - wy * scale,
      };
    },
  };
}

export function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function drawQuad(
  ctx: CanvasRenderingContext2D,
  pts: [Vec2, Vec2, Vec2, Vec2],
  fill?: string | CanvasGradient | CanvasPattern,
  stroke?: string,
  lineWidth = 1,
): void {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  ctx.lineTo(pts[1].x, pts[1].y);
  ctx.lineTo(pts[2].x, pts[2].y);
  ctx.lineTo(pts[3].x, pts[3].y);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

/**
 * Draws a pixelated texture onto an isometric quad defined by origin `p0`, U-axis edge `pU`, V-axis edge `pV`.
 * `p0 -> pU` maps texture X [0..16), `p0 -> pV` maps texture Y [0..16).
 */
export function drawTexturedIsoQuad(
  ctx: CanvasRenderingContext2D,
  tex: PixelTexture,
  p0: Vec2,
  pU: Vec2,
  pV: Vec2,
  brightness = 1.0,
  srcYOffset = 0,
  srcH = 16,
  tint?: [number, number, number],
): void {
  if (!tex.loaded) {
    const pUV = { x: pU.x + pV.x - p0.x, y: pU.y + pV.y - p0.y };
    drawQuad(ctx, [p0, pU, pUV, pV], shadeColor(110, 120, 140, brightness));
    return;
  }

  const tw = tex.width;
  const th = Math.min(tex.height - srcYOffset, srcH);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  // Affine transform maps unit square (0..tw, 0..th) onto quad (p0, pU, pV)
  const a = (pU.x - p0.x) / tw;
  const b = (pU.y - p0.y) / tw;
  const c = (pV.x - p0.x) / th;
  const d = (pV.y - p0.y) / th;
  ctx.transform(a, b, c, d, p0.x, p0.y);
  ctx.drawImage(tex.image, 0, srcYOffset, tw, th, 0, 0, tw, th);

  if (brightness < 0.999) {
    ctx.fillStyle = `rgba(4, 6, 14, ${(1 - brightness).toFixed(3)})`;
    ctx.fillRect(0, 0, tw, th);
  }
  if (tint) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = `rgb(${tint[0]},${tint[1]},${tint[2]})`;
    ctx.fillRect(0, 0, tw, th);
  }
  ctx.restore();
}

export function drawTexturedIsoCube(
  ctx: CanvasRenderingContext2D,
  proj: IsoProjector,
  bx: number,
  by: number,
  bz: number,
  size: number,
  topTex: PixelTexture,
  leftTex: PixelTexture,
  rightTex: PixelTexture,
  options?: {
    topTint?: [number, number, number];
    aoShade?: number;
  },
): void {
  const ao = options?.aoShade ?? 1;
  const p010 = proj.project(bx, by + size, bz);
  const p110 = proj.project(bx + size, by + size, bz);
  const p011 = proj.project(bx, by + size, bz + size);
  const p111 = proj.project(bx + size, by + size, bz + size);

  const p001 = proj.project(bx, by, bz + size);
  const p101 = proj.project(bx + size, by, bz + size);
  const p100 = proj.project(bx + size, by, bz);

  // Top face (+Y)
  drawTexturedIsoQuad(ctx, topTex, p010, p110, p011, 1.0 * ao, 0, 16, options?.topTint);
  // Left-front face (+Z)
  drawTexturedIsoQuad(ctx, leftTex, p011, p111, p001, 0.82 * ao);
  // Right-front face (+X)
  drawTexturedIsoQuad(ctx, rightTex, p111, p110, p101, 0.68 * ao);

  // Crisp silhouette subtle edge
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.moveTo(p010.x, p010.y);
  ctx.lineTo(p110.x, p110.y);
  ctx.lineTo(p100.x, p100.y);
  ctx.lineTo(p101.x, p101.y);
  ctx.lineTo(p001.x, p001.y);
  ctx.lineTo(p011.x, p011.y);
  ctx.closePath();
  ctx.stroke();
}

/**
 * Draws a single extruded 1x1 pixel prism on a 16x16 face (used in Act 1, Act 2, Act 3).
 * `u, v` are in [0, 15], `h` is height offset along +Y (or negative for indentation).
 */
export function drawPixelColumnOnTop(
  ctx: CanvasRenderingContext2D,
  proj: IsoProjector,
  tex: PixelTexture,
  u: number,
  v: number,
  h: number,
  opts?: {
    baseX?: number;
    baseY?: number;
    baseZ?: number;
    cubeSize?: number;
    collapsedSideUv?: boolean;
    sideTex?: PixelTexture;
    sidePixel?: [number, number];
    wireStroke?: string;
    creaseStroke?: string;
    highlightOrange?: boolean;
  },
): void {
  const s = opts?.cubeSize ?? 1;
  const cell = s / 16;
  const x0 = (opts?.baseX ?? 0) + u * cell;
  const z0 = (opts?.baseZ ?? 0) + v * cell;
  const x1 = x0 + cell;
  const z1 = z0 + cell;
  const yBase = opts?.baseY ?? 0;
  const yTop = yBase + h;

  const px = samplePixel(tex, u, v);
  if (px.a < 0.05) return;

  const t00 = proj.project(x0, yTop, z0);
  const t10 = proj.project(x1, yTop, z0);
  const t11 = proj.project(x1, yTop, z1);
  const t01 = proj.project(x0, yTop, z1);

  if (h > 0.001) {
    const b10 = proj.project(x1, yBase, z0);
    const b11 = proj.project(x1, yBase, z1);
    const b01 = proj.project(x0, yBase, z1);

    let sideR = px.r;
    let sideG = px.g;
    let sideB = px.b;
    if (opts?.sideTex && opts.sidePixel) {
      const sp = samplePixel(opts.sideTex, opts.sidePixel[0], opts.sidePixel[1]);
      sideR = sp.r;
      sideG = sp.g;
      sideB = sp.b;
    }

    if (opts?.collapsedSideUv) {
      // Simulate ugly stretched collapsed UV artifact
      const gradL = ctx.createLinearGradient(t01.x, t01.y, b01.x, b01.y);
      gradL.addColorStop(0, shadeColor(sideR, sideG, sideB, 0.85));
      gradL.addColorStop(0.5, 'rgba(255, 70, 180, 0.55)');
      gradL.addColorStop(1, shadeColor(sideR * 0.4, sideG * 0.4, sideB * 0.4, 0.8));
      drawQuad(ctx, [t01, t11, b11, b01], gradL);
      drawQuad(ctx, [t11, t10, b10, b11], gradL);
    } else {
      drawQuad(ctx, [t01, t11, b11, b01], shadeColor(sideR, sideG, sideB, 0.78), opts?.wireStroke, 0.4);
      drawQuad(ctx, [t11, t10, b10, b11], shadeColor(sideR, sideG, sideB, 0.62), opts?.wireStroke, 0.4);
    }
  }

  drawQuad(ctx, [t00, t10, t11, t01], shadeColor(px.r, px.g, px.b, 1.0), opts?.wireStroke, 0.45);

  if (opts?.highlightOrange) {
    drawQuad(ctx, [t00, t10, t11, t01], 'rgba(234, 118, 1, 0.32)', 'rgba(255, 166, 64, 0.9)', 0.9);
  }

  if (opts?.creaseStroke) {
    ctx.strokeStyle = opts.creaseStroke;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(t00.x, t00.y);
    ctx.lineTo(t10.x, t10.y);
    ctx.lineTo(t11.x, t11.y);
    ctx.lineTo(t01.x, t01.y);
    ctx.closePath();
    ctx.stroke();
  }
}

export function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
