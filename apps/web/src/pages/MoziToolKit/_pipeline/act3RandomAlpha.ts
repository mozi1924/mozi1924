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
 * Stacks vertically on portrait mobile viewports.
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

  const isPortrait = h > w * 1.02;
  const stageBlend = smoothstep(0.46, 0.54, p);

  const leftRect = isPortrait
    ? { x: 0, y: 0, w, h: Math.round(h * 0.5) }
    : { x: 0, y: 0, w: Math.round(w * 0.5), h };

  const rightRect = isPortrait
    ? { x: 0, y: leftRect.h + 3, w, h: h - leftRect.h - 3 }
    : { x: leftRect.w + 3, y: 0, w: w - leftRect.w - 3, h };

  // ====== PANE 1: mozi.random_extrude ======
  const leftActive = 1 - stageBlend * 0.45;
  ctx.save();
  ctx.fillStyle = '#1b1e29';
  ctx.fillRect(leftRect.x, leftRect.y, leftRect.w, leftRect.h);

  ctx.fillStyle = '#232630';
  ctx.fillRect(leftRect.x, leftRect.y, leftRect.w, 30);
  ctx.fillStyle = '#93c5fd';
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('mozi.random_extrude', leftRect.x + 12, leftRect.y + 19);

  ctx.fillStyle = 'rgba(63,137,252,0.18)';
  ctx.strokeStyle = 'rgba(63,137,252,0.45)';
  drawRoundedRect(ctx, leftRect.x + leftRect.w - 118, leftRect.y + 5, 106, 20, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#93c5fd';
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`MODE: ${noiseMode}`, leftRect.x + leftRect.w - 110, leftRect.y + 19);

  const leftGrow = smoothstep(0.06, 0.42, p);
  const cxL = leftRect.x + leftRect.w * 0.5;
  const cyL = leftRect.y + 30 + (leftRect.h - 68) * 0.54;
  const scaleL = Math.min(leftRect.w * 0.44, (leftRect.h - 68) * 0.44);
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

  const leftPillY = leftRect.y + leftRect.h - 34;
  ctx.fillStyle = `rgba(13,16,26,${0.86 * leftActive})`;
  drawRoundedRect(ctx, leftRect.x + 14, leftPillY, leftRect.w - 28, 22, 6);
  ctx.fill();
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    `256 faces extruded · Side UV auto-repaired · Crease 1.0`,
    leftRect.x + 24,
    leftPillY + 15,
  );
  if (stageBlend > 0.05) {
    ctx.fillStyle = `rgba(13, 15, 23, ${stageBlend * 0.48})`;
    ctx.fillRect(leftRect.x, leftRect.y + 30, leftRect.w, leftRect.h - 30);
  }
  ctx.restore();

  // Divider
  ctx.fillStyle = '#0c0e14';
  if (isPortrait) {
    ctx.fillRect(0, leftRect.h, w, 3);
  } else {
    ctx.fillRect(leftRect.w, 0, 3, h);
  }

  // ====== PANE 2: mozi.select_transparent_faces ======
  ctx.save();
  ctx.fillStyle = '#1b1e29';
  ctx.fillRect(rightRect.x, rightRect.y, rightRect.w, rightRect.h);

  ctx.fillStyle = '#232630';
  ctx.fillRect(rightRect.x, rightRect.y, rightRect.w, 30);
  ctx.fillStyle = '#ffb347';
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('mozi.select_transparent_faces', rightRect.x + 12, rightRect.y + 19);

  const selectProg = smoothstep(0.48, 0.65, p);
  const deleteProg = smoothstep(0.66, 0.80, p);
  const extrudeCutout = smoothstep(0.80, 0.96, p) * 0.14;

  const cutTex = cutoutKey === 'azalea_leaves' ? textures.azalea_leaves : textures.iron_bars;
  const cxR = rightRect.x + rightRect.w * 0.5;
  const cyR = rightRect.y + 30 + (rightRect.h - 68) * 0.54;
  const scaleR = Math.min(rightRect.w * 0.44, (rightRect.h - 68) * 0.44);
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

  const stepLabel =
    p < 0.48
      ? '等待扫描 Alpha 通道 (<= 0.01)...'
      : p < 0.68
        ? `Rust 批量采样选中 ${transparentCount} 个透明像素面`
        : `已剔除透明面 · 保留 ${opaqueCount} 个实体 3D 像素`;

  const rightPillY = rightRect.y + rightRect.h - 34;
  ctx.fillStyle = 'rgba(13,16,26,0.9)';
  ctx.strokeStyle = p >= 0.48 ? 'rgba(234, 118, 1, 0.4)' : 'rgba(255,255,255,0.08)';
  drawRoundedRect(ctx, rightRect.x + 14, rightPillY, rightRect.w - 28, 22, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = p >= 0.48 ? '#ffd08a' : '#94a3b8';
  ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(stepLabel, rightRect.x + 24, rightPillY + 15);

  if (stageBlend < 0.95) {
    ctx.fillStyle = `rgba(13, 15, 23, ${(1 - stageBlend) * 0.45})`;
    ctx.fillRect(rightRect.x, rightRect.y + 30, rightRect.w, rightRect.h - 30);
  }
  ctx.restore();
}
