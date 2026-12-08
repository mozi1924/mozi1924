import type { TextureBank } from './textures';
import type { Act3CutoutKey, Act3NoiseMode } from './types';
import { samplePixel } from './textures';
import {
  createIsoProjector,
  drawPixelColumnOnTop,
  drawQuad,
  drawRoundedRect,
  smoothstep,
} from './isoDraw';

function hash2d(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function perlinLike(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2d(ix, iy);
  const b = hash2d(ix + 1, iy);
  const c = hash2d(ix, iy + 1);
  const d = hash2d(ix + 1, iy + 1);
  return (a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy;
}

function cellNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let minDist = 99;
  let cellVal = 0.5;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx + hash2d(ix + dx, iy + dy) * 0.85;
      const cy = iy + dy + hash2d(ix + dx + 19, iy + dy + 7) * 0.85;
      const dist = Math.hypot(x - cx, y - cy);
      if (dist < minDist) {
        minDist = dist;
        cellVal = hash2d(ix + dx + 53, iy + dy + 97);
      }
    }
  }
  return cellVal;
}

function getNoiseHeight(u: number, v: number, mode: Act3NoiseMode): number {
  if (mode === 'RANDOM') {
    return 0.03 + hash2d(u, v) * 0.24;
  }
  if (mode === 'PERLIN') {
    const n = perlinLike(u * 0.28 + 1.3, v * 0.28 + 2.1);
    return 0.02 + n * 0.28;
  }
  const c = cellNoise(u * 0.28 + 0.5, v * 0.28 + 0.5);
  return 0.03 + c * 0.25;
}

/**
 * Renders Act 3:
 * First half (0..0.5): Random Extrude on stone_bricks (RANDOM / PERLIN / CELL)
 * Second half (0.5..1.0): Select Transparent Faces & 3D Alpha Cutout (iron_bars / azalea_leaves)
 */
export function renderAct3RandomAlpha(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: number,
  textures: TextureBank,
  noiseMode: Act3NoiseMode,
  cutoutKey: Act3CutoutKey,
): void {
  ctx.fillStyle = '#171922';
  ctx.fillRect(0, 0, w, h);

  const stageBlend = smoothstep(0.46, 0.54, p);

  // Left half panel: Random Extrude (stays visible with dim when transitioning)
  // Right half panel: Select Transparent Faces
  // Or even cleaner: Side-by-side dual stage where left highlights in 0..0.5 and right highlights in 0.5..1.0!
  const splitX = Math.round(w * 0.5);

  // ====== LEFT: mozi.random_extrude ======
  const leftActive = 1 - stageBlend * 0.45;
  ctx.save();
  ctx.fillStyle = '#1b1e29';
  ctx.fillRect(0, 0, splitX, h);

  ctx.fillStyle = '#232630';
  ctx.fillRect(0, 0, splitX, 30);
  ctx.fillStyle = '#93c5fd';
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('mozi.random_extrude', 12, 19);

  ctx.fillStyle = 'rgba(63,137,252,0.18)';
  ctx.strokeStyle = 'rgba(63,137,252,0.45)';
  drawRoundedRect(ctx, splitX - 118, 5, 106, 20, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#93c5fd';
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`MODE: ${noiseMode}`, splitX - 110, 19);

  const leftGrow = smoothstep(0.06, 0.42, p);
  const cxL = splitX * 0.5;
  const cyL = h * 0.56;
  const scaleL = Math.min(splitX * 0.46, h * 0.42);
  const projL = createIsoProjector(cxL, cyL, scaleL);

  const brickTex = textures.stone_bricks;
  for (let sum = 0; sum <= 30; sum++) {
    for (let u = 0; u < 16; u++) {
      const v = sum - u;
      if (v < 0 || v >= 16) continue;
      const targetH = getNoiseHeight(u, v, noiseMode) * leftGrow;
      drawPixelColumnOnTop(ctx, projL, brickTex, u, v, targetH, {
        baseX: -0.5,
        baseY: 0,
        baseZ: -0.5,
        cubeSize: 1,
        wireStroke: 'rgba(0,0,0,0.2)',
      });
    }
  }

  ctx.fillStyle = `rgba(13,16,26,${0.86 * leftActive})`;
  drawRoundedRect(ctx, 14, h - 38, splitX - 28, 24, 6);
  ctx.fill();
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    `256 faces extruded · Side UV auto-repaired · Crease 1.0`,
    24,
    h - 22,
  );
  if (stageBlend > 0.05) {
    ctx.fillStyle = `rgba(13, 15, 23, ${stageBlend * 0.48})`;
    ctx.fillRect(0, 30, splitX, h - 30);
  }
  ctx.restore();

  // Divider
  ctx.fillStyle = '#0c0e14';
  ctx.fillRect(splitX, 0, 3, h);

  // ====== RIGHT: mozi.select_transparent_faces ======
  const rx = splitX + 3;
  const rw = w - rx;
  ctx.save();
  ctx.fillStyle = '#1b1e29';
  ctx.fillRect(rx, 0, rw, h);

  ctx.fillStyle = '#232630';
  ctx.fillRect(rx, 0, rw, 30);
  ctx.fillStyle = '#ffb347';
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('mozi.select_transparent_faces', rx + 12, 19);

  // Sub-timeline inside 0.48..1.0:
  // 0.48..0.64: scan & select transparent faces in bright orange
  // 0.64..0.78: delete transparent faces (dissolve/pop)
  // 0.78..1.0: extrude solid cutout silhouette to crisp 3D thickness
  const selectProg = smoothstep(0.48, 0.65, p);
  const deleteProg = smoothstep(0.66, 0.80, p);
  const extrudeCutout = smoothstep(0.80, 0.96, p) * 0.14;

  const cutTex = cutoutKey === 'azalea_leaves' ? textures.azalea_leaves : textures.iron_bars;
  const cxR = rx + rw * 0.5;
  const cyR = h * 0.56;
  const scaleR = Math.min(rw * 0.46, h * 0.42);
  const projR = createIsoProjector(cxR, cyR, scaleR);

  let transparentCount = 0;
  let opaqueCount = 0;

  for (let sum = 0; sum <= 30; sum++) {
    for (let u = 0; u < 16; u++) {
      const v = sum - u;
      if (v < 0 || v >= 16) continue;
      const px = samplePixel(cutTex, u, v);
      const isTransparent = px.a <= 0.05;
      if (isTransparent) transparentCount++;
      else opaqueCount++;

      const cell = 1 / 16;
      const x0 = -0.5 + u * cell;
      const z0 = -0.5 + v * cell;
      const x1 = x0 + cell;
      const z1 = z0 + cell;

      if (isTransparent) {
        if (deleteProg >= 0.99) continue;
        // Fade/lift out transparent pixels as they are deleted
        const lift = deleteProg * 0.18;
        const alpha = 1 - deleteProg;
        const f00 = projR.project(x0, lift, z0);
        const f10 = projR.project(x1, lift, z0);
        const f11 = projR.project(x1, lift, z1);
        const f01 = projR.project(x0, lift, z1);

        const scanned = (u + v) / 30 <= selectProg;
        if (scanned) {
          drawQuad(
            ctx,
            [f00, f10, f11, f01],
            `rgba(234, 118, 1, ${(0.45 * alpha).toFixed(3)})`,
            `rgba(255, 179, 71, ${(0.95 * alpha).toFixed(3)})`,
            1.1,
          );
        } else {
          // Unselected transparent checkerboard hint
          const checker = (u + v) % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.02)';
          drawQuad(ctx, [f00, f10, f11, f01], checker, 'rgba(255,255,255,0.08)', 0.5);
        }
      } else {
        drawPixelColumnOnTop(ctx, projR, cutTex, u, v, extrudeCutout, {
          baseX: -0.5,
          baseY: 0,
          baseZ: -0.5,
          cubeSize: 1,
          wireStroke: 'rgba(0,0,0,0.22)',
        });
      }
    }
  }

  // Status readout bottom right
  const stepLabel =
    p < 0.48
      ? '等待扫描 Alpha 通道 (<= 0.01)...'
      : p < 0.68
        ? `Rust 批量采样选中 ${transparentCount} 个透明像素面`
        : `已剔除透明面 · 保留 ${opaqueCount} 个实体 3D 像素`;

  ctx.fillStyle = 'rgba(13,16,26,0.9)';
  ctx.strokeStyle = p >= 0.48 ? 'rgba(234, 118, 1, 0.4)' : 'rgba(255,255,255,0.08)';
  drawRoundedRect(ctx, rx + 14, h - 38, rw - 28, 24, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = p >= 0.48 ? '#ffd08a' : '#94a3b8';
  ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(stepLabel, rx + 24, h - 22);

  if (stageBlend < 0.95) {
    ctx.fillStyle = `rgba(13, 15, 23, ${(1 - stageBlend) * 0.45})`;
    ctx.fillRect(rx, 30, rw, h - 30);
  }
  ctx.restore();
}
