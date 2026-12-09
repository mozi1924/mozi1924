import type { TextureBank } from './textures';
import { drawRoundedRect, lerp, smoothstep } from './isoDraw';

const RAW_ITEMS = [
  { label: 'Minecraft JAR', size: '39 MB' },
  { label: 'PBR Packs', size: '180 MB' },
  { label: 'Anvil .mca', size: '420 MB' },
  { label: '1,400+ Models', size: 'Pruned' },
];

const CHUNKS = [
  { id: 'MTKP', desc: '64B Header + Zstd TOC', color: '#3f89fc' },
  { id: 'ATLS', desc: 'Cropped Mini-Atlas', color: '#ea7601' },
  { id: 'MODL', desc: 'Tree-Shaken Models', color: '#a855f7' },
  { id: 'VOXL', desc: 'Sparse Voxel + Entities', color: '#00ffcc' },
];

const TARGETS = [
  { title: 'Blender 4.2 – 5.0+ LTS', desc: 'Zero-Copy DNA 裸指针直写', color: '#ea7601' },
  { title: 'Browser WASM', desc: '零上传本地实时解析预览', color: '#3f89fc' },
  { title: 'Studio / 跨机协作', desc: 'memmap2 单文件即开即用', color: '#00ffcc' },
];

/**
 * Renders Act 5: .mtkscene Self-Contained Binary Interchange Package.
 * Dedicated exclusively to .mtkscene packaging & Tree-Shaking (supports portrait & landscape).
 */
export function renderAct5ScenePkg(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: number,
  textures: TextureBank,
): void {
  ctx.fillStyle = '#12151f';
  ctx.fillRect(0, 0, w, h);

  const rad = ctx.createRadialGradient(w * 0.5, h * 0.48, 20, w * 0.5, h * 0.48, Math.max(w, h) * 0.48);
  rad.addColorStop(0, 'rgba(63, 137, 252, 0.14)');
  rad.addColorStop(0.55, 'rgba(234, 118, 1, 0.06)');
  rad.addColorStop(1, 'rgba(18, 21, 31, 0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);

  const isPortrait = h > w * 1.02;
  const packProg = smoothstep(0.05, 0.48, p);

  if (isPortrait) {
    renderPortraitScenePkg(ctx, w, h, p, packProg, textures);
    return;
  }

  const cardH = 216;
  const footerH = 44;
  const topY = Math.max(24, Math.round((h - cardH - footerH - 24) * 0.5));
  const leftX = Math.max(20, w * 0.045);
  const colW = Math.min(220, w * 0.27);
  const midW = Math.min(265, w * 0.32);
  const midX = (w - midW) * 0.5;
  const rightX = w - leftX - colW;

  // ====== LEFT: Heavy Raw Stack -> Tree-Shaking ======
  ctx.save();
  ctx.fillStyle = 'rgba(22, 26, 39, 0.92)';
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  drawRoundedRect(ctx, leftX, topY, colW, cardH, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('RAW ASSET STACK', leftX + 14, topY + 24);

  RAW_ITEMS.forEach((it, idx) => {
    const iy = topY + 42 + idx * 40;
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    drawRoundedRect(ctx, leftX + 12, iy, colW - 24, 30, 7);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 11px sans-serif';
    ctx.fillText(it.label, leftX + 20, iy + 19);
    ctx.fillStyle = '#64748b';
    ctx.font = '500 9px ui-monospace, SFMono-Regular, Menlo, monospace';
    const sw = ctx.measureText(it.size).width;
    ctx.fillText(it.size, leftX + colW - sw - 20, iy + 19);
  });
  ctx.restore();

  // Animated Compression Beam Left -> Center
  ctx.save();
  const beamY = topY + cardH * 0.5;
  ctx.strokeStyle = `rgba(234, 118, 1, ${0.25 + 0.65 * packProg})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(leftX + colW + 4, beamY);
  ctx.lineTo(midX - 6, beamY);
  ctx.stroke();
  if (packProg > 0.05) {
    const bx = lerp(leftX + colW + 6, midX - 8, (p * 3.2) % 1);
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(bx, beamY, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // ====== CENTER: .mtkscene Binary Container (MTKP) ======
  drawMtkContainerCard(ctx, midX, topY, midW, cardH, p, packProg, textures);

  // ====== RIGHT: 3-Target Fan-out ======
  TARGETS.forEach((tg, idx) => {
    const ty = topY + idx * 75;
    const appear = smoothstep(0.45 + idx * 0.1, 0.65 + idx * 0.1, p);

    ctx.save();
    ctx.strokeStyle = tg.color;
    ctx.globalAlpha = 0.25 + 0.75 * appear;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(midX + midW + 2, beamY);
    ctx.bezierCurveTo(
      midX + midW + 28,
      beamY,
      rightX - 28,
      ty + 32,
      rightX - 4,
      ty + 32,
    );
    ctx.stroke();

    ctx.fillStyle = 'rgba(21, 25, 39, 0.94)';
    ctx.strokeStyle = tg.color;
    ctx.lineWidth = 1.2;
    drawRoundedRect(ctx, rightX, ty, colW, 64, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 12px sans-serif';
    ctx.fillText(tg.title, rightX + 14, ty + 26);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 10px sans-serif';
    ctx.fillText(tg.desc, rightX + 14, ty + 45);
    ctx.restore();
  });

  // ====== BOTTOM: Binary Architecture Specs Strip ======
  const stripY = topY + cardH + 24;
  ctx.save();
  ctx.fillStyle = 'rgba(13, 16, 26, 0.85)';
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  drawRoundedRect(ctx, leftX, stripY, w - leftX * 2, footerH, 10);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#93c5fd';
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    'MTKP 64B HEADER  ·  TREE-SHAKEN MINI-ATLAS  ·  ZSTD CHUNKED  ·  MEMMAP2 ZERO-COPY',
    w * 0.5,
    stripY + 26,
  );
  ctx.textAlign = 'left';
  ctx.restore();
}

function drawMtkContainerCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  p: number,
  packProg: number,
  textures: TextureBank,
): void {
  ctx.save();
  ctx.fillStyle = '#151b2b';
  ctx.strokeStyle = packProg > 0.4 ? '#3f89fc' : 'rgba(63,137,252,0.35)';
  ctx.lineWidth = 1.6;
  drawRoundedRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#7cb2ff';
  ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('scene.mtkscene', x + 14, y + 24);

  ctx.fillStyle = 'rgba(52, 211, 153, 0.16)';
  drawRoundedRect(ctx, x + w - 76, y + 10, 64, 18, 5);
  ctx.fill();
  ctx.fillStyle = '#6ee7b7';
  ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('~1.0 MB', x + w - 68, y + 23);

  const rowStep = (h - 46) / 4;
  CHUNKS.forEach((ch, idx) => {
    const reveal = smoothstep(0.08 + idx * 0.09, 0.25 + idx * 0.09, p);
    const cy = y + 38 + idx * rowStep;
    const rowH = Math.min(34, rowStep - 6);
    ctx.globalAlpha = 0.25 + 0.75 * reveal;
    ctx.fillStyle = 'rgba(10, 14, 24, 0.88)';
    ctx.strokeStyle = ch.color;
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, x + 12, cy, w - 24, rowH, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = ch.color;
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(ch.id, x + 20, cy + rowH * 0.62);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '500 10px sans-serif';
    ctx.fillText(ch.desc, x + 58, cy + rowH * 0.62);

    if (ch.id === 'ATLS') {
      ctx.globalAlpha = 1;
      const miniList = [
        textures.grass_block_top,
        textures.crafting_table_top,
        textures.oak_planks,
        textures.stone_bricks,
      ];
      miniList.forEach((mt, i) => {
        if (mt.loaded) {
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(mt.image, x + w - 82 + i * 15, cy + (rowH - 13) * 0.5, 13, 13);
        }
      });
    }
  });
  ctx.restore();
}

function renderPortraitScenePkg(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: number,
  packProg: number,
  textures: TextureBank,
): void {
  const padX = 20;
  const innerW = w - padX * 2;
  const gap = 22;

  const rawH = Math.min(120, h * 0.21);
  const midH = Math.min(200, h * 0.36);
  const targetH = Math.min(150, h * 0.27);
  const totalH = rawH + midH + targetH + gap * 2;
  const startY = Math.max(16, (h - totalH) * 0.5);

  // Tier 1: RAW ASSET STACK (2x2 compact grid)
  ctx.save();
  ctx.fillStyle = 'rgba(22, 26, 39, 0.92)';
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  drawRoundedRect(ctx, padX, startY, innerW, rawH, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('RAW ASSET STACK (640+ MB)', padX + 14, startY + 20);

  const cellW = (innerW - 32) * 0.5;
  const cellH = Math.max(26, (rawH - 38) * 0.44);
  RAW_ITEMS.forEach((it, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const ix = padX + 12 + col * (cellW + 8);
    const iy = startY + 28 + row * (cellH + 6);
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    drawRoundedRect(ctx, ix, iy, cellW, cellH, 6);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 10px sans-serif';
    ctx.fillText(it.label, ix + 10, iy + cellH * 0.62);
    ctx.fillStyle = '#64748b';
    ctx.font = '500 9px ui-monospace, SFMono-Regular, Menlo, monospace';
    const sw = ctx.measureText(it.size).width;
    ctx.fillText(it.size, ix + cellW - sw - 8, iy + cellH * 0.62);
  });
  ctx.restore();

  // Vertical Beam 1 -> 2
  const midY = startY + rawH + gap;
  ctx.save();
  ctx.strokeStyle = `rgba(234, 118, 1, ${0.35 + 0.6 * packProg})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, startY + rawH + 2);
  ctx.lineTo(w * 0.5, midY - 2);
  ctx.stroke();
  if (packProg > 0.05) {
    const by = lerp(startY + rawH + 4, midY - 4, (p * 3.2) % 1);
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(w * 0.5, by, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Tier 2: .mtkscene Container
  drawMtkContainerCard(ctx, padX, midY, innerW, midH, p, packProg, textures);

  // Vertical Beam 2 -> 3
  const targetY = midY + midH + gap;
  ctx.save();
  ctx.strokeStyle = `rgba(63, 137, 252, ${0.3 + 0.65 * smoothstep(0.45, 0.75, p)})`;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(w * 0.5, midY + midH + 2);
  ctx.lineTo(w * 0.5, targetY - 2);
  ctx.stroke();
  ctx.restore();

  // Tier 3: 3 Interchange Targets stacked vertically
  const rowH = (targetH - 12) / 3;
  TARGETS.forEach((tg, idx) => {
    const ty = targetY + idx * (rowH + 6);
    const appear = smoothstep(0.45 + idx * 0.1, 0.65 + idx * 0.1, p);
    ctx.save();
    ctx.globalAlpha = 0.25 + 0.75 * appear;
    ctx.fillStyle = 'rgba(21, 25, 39, 0.94)';
    ctx.strokeStyle = tg.color;
    ctx.lineWidth = 1.2;
    drawRoundedRect(ctx, padX, ty, innerW, rowH, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 11px sans-serif';
    ctx.fillText(tg.title, padX + 14, ty + rowH * 0.6);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 10px sans-serif';
    const dw = ctx.measureText(tg.desc).width;
    ctx.fillText(tg.desc, padX + innerW - dw - 14, ty + rowH * 0.6);
    ctx.restore();
  });
}
