import type { TextureBank } from './textures';
import { drawRoundedRect, lerp, smoothstep } from './isoDraw';

const PLATFORMS = [
  { name: 'macOS ARM64', sub: 'Apple Silicon' },
  { name: 'macOS x64', sub: 'Intel' },
  { name: 'Windows x64', sub: 'AMD64' },
  { name: 'Windows ARM64', sub: 'Snapdragon' },
  { name: 'Linux x64', sub: 'manylinux' },
  { name: 'Linux ARM64', sub: 'aarch64' },
];

/**
 * Renders Act 5: .mtkscene Binary Interchange Package + Tree-Shaking Mini-Atlas + 6-Platform Native Engine.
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

  // Subtle radial glow behind center container
  const rad = ctx.createRadialGradient(w * 0.5, h * 0.42, 20, w * 0.5, h * 0.42, w * 0.45);
  rad.addColorStop(0, 'rgba(63, 137, 252, 0.14)');
  rad.addColorStop(0.6, 'rgba(234, 118, 1, 0.06)');
  rad.addColorStop(1, 'rgba(18, 21, 31, 0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);

  const packProg = smoothstep(0.05, 0.48, p);

  const totalContentH = 194 + 34 + 84;
  const topY = Math.max(24, Math.round((h - totalContentH) * 0.48));
  const colW = Math.min(220, w * 0.27);
  const leftX = Math.max(18, w * 0.05);
  const midW = Math.min(250, w * 0.31);
  const midX = (w - midW) * 0.5;
  const rightX = w - leftX - colW;

  // ====== LEFT: Heavy Raw Stack -> Tree-Shaking ======
  ctx.save();
  ctx.fillStyle = 'rgba(22, 26, 39, 0.92)';
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  drawRoundedRect(ctx, leftX, topY, colW, 180, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('RAW ASSET STACK', leftX + 14, topY + 22);

  const rawItems = [
    { label: 'Minecraft 26.2 JAR', size: '39 MB' },
    { label: 'PBR Resource Packs', size: '180 MB' },
    { label: 'Anvil .mca Region', size: '420 MB' },
    { label: '1,400+ Block Models', size: 'Tree-Shaked' },
  ];
  rawItems.forEach((it, idx) => {
    const iy = topY + 38 + idx * 32;
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    drawRoundedRect(ctx, leftX + 12, iy, colW - 24, 24, 6);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 10px sans-serif';
    ctx.fillText(it.label, leftX + 20, iy + 15);
    ctx.fillStyle = '#64748b';
    ctx.font = '500 9px ui-monospace, SFMono-Regular, Menlo, monospace';
    const sw = ctx.measureText(it.size).width;
    ctx.fillText(it.size, leftX + colW - sw - 18, iy + 15);
  });
  ctx.restore();

  // Animated Compression Beams Left -> Center
  ctx.save();
  const beamY = topY + 90;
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
    ctx.arc(bx, beamY, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // ====== CENTER: .mtkscene Binary Container (MTKP) ======
  ctx.save();
  ctx.fillStyle = '#151b2b';
  ctx.strokeStyle = packProg > 0.4 ? '#3f89fc' : 'rgba(63,137,252,0.35)';
  ctx.lineWidth = 1.6;
  drawRoundedRect(ctx, midX, topY - 6, midW, 194, 14);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#7cb2ff';
  ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('scene.mtkscene', midX + 14, topY + 18);

  ctx.fillStyle = 'rgba(52, 211, 153, 0.16)';
  drawRoundedRect(ctx, midX + midW - 76, topY + 3, 64, 18, 5);
  ctx.fill();
  ctx.fillStyle = '#6ee7b7';
  ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('~1.0 MB', midX + midW - 68, topY + 15);

  const chunks = [
    { id: 'MTKP', desc: '64B Header + Zstd TOC', color: '#3f89fc' },
    { id: 'ATLS', desc: 'Cropped Mini-Atlas', color: '#ea7601' },
    { id: 'MODL', desc: 'Tree-Shaken Models', color: '#a855f7' },
    { id: 'VOXL', desc: 'Sparse Voxel + Entities', color: '#00ffcc' },
  ];

  chunks.forEach((ch, idx) => {
    const reveal = smoothstep(0.08 + idx * 0.09, 0.25 + idx * 0.09, p);
    const cy = topY + 32 + idx * 36;
    ctx.globalAlpha = 0.25 + 0.75 * reveal;
    ctx.fillStyle = 'rgba(10, 14, 24, 0.88)';
    ctx.strokeStyle = ch.color;
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, midX + 12, cy, midW - 24, 28, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = ch.color;
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(ch.id, midX + 20, cy + 17);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '500 10px sans-serif';
    ctx.fillText(ch.desc, midX + 60, cy + 17);
  });

  // Mini-atlas preview strip of real textures inside ATLS chunk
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
      ctx.drawImage(mt.image, midX + midW - 84 + i * 16, topY + 72, 14, 14);
    }
  });
  ctx.restore();

  // ====== RIGHT: 3-Target Fan-out ======
  const targets = [
    { title: 'Blender 4.2 – 5.0+ LTS', desc: 'Zero-Copy DNA 裸指针直写', color: '#ea7601' },
    { title: 'Browser WASM (libmtk)', desc: '下方实验室零上传即时预览', color: '#3f89fc' },
    { title: 'Studio / 跨机协作', desc: 'memmap2 零拷贝即开即用', color: '#00ffcc' },
  ];

  targets.forEach((tg, idx) => {
    const ty = topY + idx * 62;
    const appear = smoothstep(0.45 + idx * 0.1, 0.65 + idx * 0.1, p);

    ctx.save();
    // Connecting line from center .mtkscene to each target
    ctx.strokeStyle = tg.color;
    ctx.globalAlpha = 0.25 + 0.75 * appear;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(midX + midW + 2, topY + 90);
    ctx.bezierCurveTo(
      midX + midW + 28,
      topY + 90,
      rightX - 28,
      ty + 25,
      rightX - 4,
      ty + 25,
    );
    ctx.stroke();

    ctx.fillStyle = 'rgba(21, 25, 39, 0.94)';
    ctx.strokeStyle = tg.color;
    ctx.lineWidth = 1.2;
    drawRoundedRect(ctx, rightX, ty, colW, 50, 10);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 11px sans-serif';
    ctx.fillText(tg.title, rightX + 12, ty + 21);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 10px sans-serif';
    ctx.fillText(tg.desc, rightX + 12, ty + 38);
    ctx.restore();
  });

  // ====== BOTTOM: Cross-Platform 6 ABI3 Native Targets ======
  const platY = Math.max(topY + 216, h - 102);
  ctx.save();
  ctx.fillStyle = 'rgba(13, 16, 26, 0.85)';
  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  drawRoundedRect(ctx, leftX, platY, w - leftX * 2, 82, 12);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    'CROSS-PLATFORM ABI3 NATIVE WHEELS · ZERO EXTERNAL PYTHON DEPS · GPL-3.0-OR-LATER',
    leftX + 16,
    platY + 21,
  );

  const chipGap = 8;
  const innerW = w - leftX * 2 - 32;
  const chipW = (innerW - chipGap * 5) / 6;
  PLATFORMS.forEach((pl, idx) => {
    const lit = smoothstep(0.62 + idx * 0.05, 0.78 + idx * 0.05, p);
    const cx = leftX + 16 + idx * (chipW + chipGap);
    const cy = platY + 32;
    ctx.fillStyle = lit > 0.5 ? 'rgba(63, 137, 252, 0.14)' : 'rgba(255,255,255,0.03)';
    ctx.strokeStyle = lit > 0.5 ? 'rgba(63, 137, 252, 0.55)' : 'rgba(255,255,255,0.1)';
    drawRoundedRect(ctx, cx, cy, chipW, 38, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = lit > 0.5 ? '#ffffff' : '#94a3b8';
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(pl.name, cx + 8, cy + 16);

    ctx.fillStyle = lit > 0.5 ? '#7cb2ff' : '#64748b';
    ctx.font = '500 9px sans-serif';
    ctx.fillText(pl.sub, cx + 8, cy + 30);
  });
  ctx.restore();
}
