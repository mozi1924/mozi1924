import type { TextureBank } from './textures';
import {
  clamp01,
  createIsoProjector,
  drawQuad,
  drawRoundedRect,
  drawTexturedIsoCube,
  lerp,
  smoothstep,
} from './isoDraw';

interface VoxelBlock {
  x: number;
  y: number;
  z: number;
  kind: 'grass' | 'oak' | 'stone' | 'craft' | 'diamond';
  ao: number;
}

const BASE_TERRAIN: VoxelBlock[] = [
  { x: 0, y: 0, z: 0, kind: 'stone', ao: 0.78 },
  { x: 1, y: 0, z: 0, kind: 'stone', ao: 0.8 },
  { x: 2, y: 0, z: 0, kind: 'stone', ao: 0.85 },
  { x: 3, y: 0, z: 0, kind: 'grass', ao: 0.92 },
  { x: 0, y: 0, z: 1, kind: 'stone', ao: 0.8 },
  { x: 1, y: 0, z: 1, kind: 'grass', ao: 0.9 },
  { x: 2, y: 0, z: 1, kind: 'grass', ao: 0.94 },
  { x: 3, y: 0, z: 1, kind: 'grass', ao: 0.95 },
  { x: 0, y: 0, z: 2, kind: 'grass', ao: 0.9 },
  { x: 1, y: 0, z: 2, kind: 'grass', ao: 0.94 },
  { x: 2, y: 0, z: 2, kind: 'oak', ao: 0.96 },
  { x: 3, y: 0, z: 2, kind: 'grass', ao: 0.97 },
  { x: 0, y: 0, z: 3, kind: 'grass', ao: 0.95 },
  { x: 1, y: 0, z: 3, kind: 'grass', ao: 0.96 },
  { x: 2, y: 0, z: 3, kind: 'grass', ao: 0.98 },
  { x: 3, y: 0, z: 3, kind: 'grass', ao: 1.0 },
  { x: 0, y: 1, z: 0, kind: 'grass', ao: 0.95 },
  { x: 1, y: 1, z: 0, kind: 'grass', ao: 0.92 },
  { x: 2, y: 1, z: 0, kind: 'oak', ao: 0.96 },
  { x: 0, y: 1, z: 1, kind: 'grass', ao: 0.96 },
  { x: 1, y: 1, z: 1, kind: 'craft', ao: 1.0 },
  { x: 0, y: 2, z: 0, kind: 'oak', ao: 0.98 },
];

const DELTA_BLOCKS: VoxelBlock[] = [
  { x: 2, y: 1, z: 2, kind: 'diamond', ao: 1.0 },
  { x: 1, y: 2, z: 0, kind: 'diamond', ao: 1.0 },
];

function drawVoxel(
  ctx: CanvasRenderingContext2D,
  proj: ReturnType<typeof createIsoProjector>,
  b: VoxelBlock,
  textures: TextureBank,
  scaleFactor = 1,
  aoActive = true,
): void {
  const ao = aoActive ? b.ao : 1.0;
  const s = scaleFactor;
  const offset = (1 - s) * 0.5;
  if (b.kind === 'grass') {
    drawTexturedIsoCube(
      ctx,
      proj,
      b.x + offset,
      b.y,
      b.z + offset,
      s,
      textures.grass_block_top,
      textures.grass_block_side,
      textures.grass_block_side,
      { topTint: [132, 198, 96], aoShade: ao },
    );
  } else if (b.kind === 'oak') {
    drawTexturedIsoCube(
      ctx,
      proj,
      b.x + offset,
      b.y,
      b.z + offset,
      s,
      textures.oak_planks,
      textures.oak_planks,
      textures.oak_planks,
      { aoShade: ao },
    );
  } else if (b.kind === 'craft') {
    drawTexturedIsoCube(
      ctx,
      proj,
      b.x + offset,
      b.y,
      b.z + offset,
      s,
      textures.crafting_table_top,
      textures.crafting_table_front,
      textures.crafting_table_side,
      { aoShade: ao },
    );
  } else if (b.kind === 'diamond') {
    drawTexturedIsoCube(
      ctx,
      proj,
      b.x + offset,
      b.y,
      b.z + offset,
      s,
      textures.diamond_ore,
      textures.diamond_ore,
      textures.diamond_ore,
      { aoShade: ao },
    );
  } else {
    drawTexturedIsoCube(
      ctx,
      proj,
      b.x + offset,
      b.y,
      b.z + offset,
      s,
      textures.stone_bricks,
      textures.stone_bricks,
      textures.stone_bricks,
      { aoShade: ao },
    );
  }
}

function drawWireBox(
  ctx: CanvasRenderingContext2D,
  proj: ReturnType<typeof createIsoProjector>,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
  stroke: string,
  fill: string,
  lineWidth = 2,
): void {
  const p000 = proj.project(minX, minY, minZ);
  const p100 = proj.project(maxX, minY, minZ);
  const p101 = proj.project(maxX, minY, maxZ);
  const p001 = proj.project(minX, minY, maxZ);
  const p010 = proj.project(minX, maxY, minZ);
  const p110 = proj.project(maxX, maxY, minZ);
  const p111 = proj.project(maxX, maxY, maxZ);
  const p011 = proj.project(minX, maxY, maxZ);

  drawQuad(ctx, [p010, p110, p111, p011], fill);
  drawQuad(ctx, [p011, p111, p101, p001], fill);
  drawQuad(ctx, [p111, p110, p100, p101], fill);

  ctx.save();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  const edges: [typeof p000, typeof p000][] = [
    [p000, p100],
    [p100, p101],
    [p101, p001],
    [p001, p000],
    [p010, p110],
    [p110, p111],
    [p111, p011],
    [p011, p010],
    [p000, p010],
    [p100, p110],
    [p101, p111],
    [p001, p011],
  ];
  for (const [a, b] of edges) {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawYefiraGizmo(
  ctx: CanvasRenderingContext2D,
  proj: ReturnType<typeof createIsoProjector>,
  wx: number,
  wy: number,
  wz: number,
): void {
  const o = proj.project(wx, wy, wz);
  const ax = proj.project(wx + 0.85, wy, wz);
  const ay = proj.project(wx, wy + 0.85, wz);
  const az = proj.project(wx, wy, wz + 0.85);

  const arrows: Array<{ to: typeof o; color: string }> = [
    { to: ax, color: '#ff3333' },
    { to: ay, color: '#33ff33' },
    { to: az, color: '#3388ff' },
  ];
  ctx.save();
  for (const arr of arrows) {
    ctx.strokeStyle = arr.color;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(o.x, o.y);
    ctx.lineTo(arr.to.x, arr.to.y);
    ctx.stroke();
    ctx.fillStyle = arr.color;
    ctx.beginPath();
    ctx.arc(arr.to.x, arr.to.y, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffcc00';
  ctx.strokeStyle = '#111';
  ctx.lineWidth = 1;
  ctx.fillRect(o.x - 4, o.y - 4, 8, 8);
  ctx.strokeRect(o.x - 4, o.y - 4, 8, 8);
  ctx.restore();
}

/**
 * Renders Act 4: Yefira Ghost Mode Selection -> RFC v3.1 Live Sync -> Blender 5.0+ Viewport.
 * Adapts to portrait vertical stacking on narrow screens.
 */
export function renderAct4YefiraSync(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: number,
  textures: TextureBank,
): void {
  ctx.fillStyle = '#12151f';
  ctx.fillRect(0, 0, w, h);

  const isPortrait = h > w * 1.02;
  const bridgeSize = isPortrait ? 48 : 84;

  const leftRect = isPortrait
    ? { x: 0, y: 0, w, h: Math.round((h - bridgeSize) * 0.5) }
    : { x: 0, y: 0, w: Math.round((w - bridgeSize) * 0.5), h };

  const bridgeRect = isPortrait
    ? { x: 0, y: leftRect.h, w, h: bridgeSize }
    : { x: leftRect.w, y: 0, w: bridgeSize, h };

  const rightRect = isPortrait
    ? { x: 0, y: leftRect.h + bridgeSize, w, h: h - leftRect.h - bridgeSize }
    : { x: leftRect.w + bridgeSize, y: 0, w: w - leftRect.w - bridgeSize, h };

  // ====== PANE 1: MINECRAFT + YEFIRA GHOST MODE ======
  ctx.save();
  const skyGrad = ctx.createLinearGradient(0, leftRect.y, 0, leftRect.y + leftRect.h);
  skyGrad.addColorStop(0, '#101b2e');
  skyGrad.addColorStop(1, '#192234');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(leftRect.x, leftRect.y, leftRect.w, leftRect.h);

  const isoScaleL = Math.min(leftRect.w * 0.13, leftRect.h * 0.13);
  const projL = createIsoProjector(
    leftRect.x + leftRect.w * 0.5,
    leftRect.y + leftRect.h * 0.62,
    isoScaleL,
  );

  const deltaGrow = smoothstep(0.72, 0.9, p);
  const allMcBlocks = [...BASE_TERRAIN, ...(deltaGrow > 0.05 ? DELTA_BLOCKS : [])].sort(
    (a, b) => a.x + a.z - (b.x + b.z) || a.y - b.y,
  );
  for (const blk of allMcBlocks) {
    const isDelta = blk.kind === 'diamond';
    const sc = isDelta ? clamp01(deltaGrow) : 1;
    drawVoxel(ctx, projL, blk, textures, sc, false);
  }

  if (p < 0.12) {
    drawWireBox(ctx, projL, 0, 0, 0, 1, 1, 1, '#00ffee', 'rgba(0, 255, 238, 0.2)', 2.4);
  } else if (p < 0.34) {
    const dragT = smoothstep(0.12, 0.32, p);
    const ex = lerp(1, 4, dragT);
    const ey = lerp(1, 3, dragT);
    const ez = lerp(1, 4, dragT);
    drawWireBox(ctx, projL, 0, 0, 0, ex, ey, ez, '#00ff55', 'rgba(0, 255, 85, 0.22)', 2.6);
    const cStart = projL.project(0.5, 0.5, 0.5);
    const cEnd = projL.project(ex - 0.5, ey - 0.5, ez - 0.5);
    ctx.fillStyle = '#00ff55';
    ctx.beginPath();
    ctx.arc(cStart.x, cStart.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffff55';
    ctx.beginPath();
    ctx.arc(cEnd.x, cEnd.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    drawWireBox(ctx, projL, 0, 0, 0, 4, 3, 4, 'rgba(0,255,255,0.9)', 'rgba(0,255,255,0.14)', 2);
    drawYefiraGizmo(ctx, projL, 4, 3, 4);
    drawYefiraGizmo(ctx, projL, 0, 0, 0);
  }

  ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
  ctx.fillRect(leftRect.x, leftRect.y, leftRect.w, 26);
  ctx.fillStyle = '#00ffcc';
  ctx.fillRect(leftRect.x, leftRect.y + 25, leftRect.w, 1.5);

  ctx.fillStyle = '#00ffff';
  ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('YEFIRA GHOST MODE', leftRect.x + 10, leftRect.y + 17);

  ctx.fillStyle = '#55ff55';
  const statusStr = p > 0.34 ? 'IPC · 1 CLIENT' : 'IPC READY';
  const sw = ctx.measureText(statusStr).width;
  ctx.fillText(statusStr, leftRect.x + leftRect.w - sw - 10, leftRect.y + 17);

  const isDragging = p >= 0.12 && p < 0.34;
  const dimText =
    p < 0.12
      ? 'Hover: (0, 64, 0)'
      : isDragging
        ? `Dragging: ${Math.max(1, Math.round(lerp(1, 4, smoothstep(0.12, 0.32, p))))}×3×4`
        : 'Selection: 4×3×4 (48 blocks)';
  ctx.fillStyle = isDragging ? 'rgba(0, 51, 0, 0.78)' : 'rgba(0, 0, 0, 0.68)';
  ctx.fillRect(leftRect.x + 8, leftRect.y + leftRect.h - 28, 198, 20);
  ctx.fillStyle = isDragging ? '#55ff55' : p < 0.12 ? '#ffff55' : '#55ffff';
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(dimText, leftRect.x + 14, leftRect.y + leftRect.h - 14);
  ctx.restore();

  // ====== CENTER BRIDGE: RFC v3.1 BINARY STREAM ======
  ctx.save();
  ctx.fillStyle = '#0c0f18';
  ctx.fillRect(bridgeRect.x, bridgeRect.y, bridgeRect.w, bridgeRect.h);
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  if (isPortrait) {
    ctx.moveTo(0, bridgeRect.y);
    ctx.lineTo(w, bridgeRect.y);
    ctx.moveTo(0, rightRect.y);
    ctx.lineTo(w, rightRect.y);
  } else {
    ctx.moveTo(bridgeRect.x, 0);
    ctx.lineTo(bridgeRect.x, h);
    ctx.moveTo(rightRect.x, 0);
    ctx.lineTo(rightRect.x, h);
  }
  ctx.stroke();

  const streamActive = smoothstep(0.3, 0.45, p);
  if (isPortrait) {
    const midX = w * 0.5;
    ctx.strokeStyle = `rgba(63, 137, 252, ${0.2 + 0.65 * streamActive})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(midX, bridgeRect.y + 4);
    ctx.lineTo(midX, bridgeRect.y + bridgeRect.h - 4);
    ctx.stroke();
    ctx.setLineDash([]);

    if (streamActive > 0.05) {
      for (let i = 0; i < 2; i++) {
        const t = (p * 4.5 + i * 0.5) % 1;
        const py = lerp(bridgeRect.y + 6, bridgeRect.y + bridgeRect.h - 6, t);
        ctx.fillStyle = p > 0.72 ? '#00ffcc' : '#3f89fc';
        ctx.beginPath();
        ctx.arc(midX, py, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const pillW = 248;
    const pillX = (w - pillW) * 0.5;
    const pillY = bridgeRect.y + 10;
    ctx.fillStyle = '#141a2b';
    ctx.strokeStyle = streamActive > 0.5 ? '#3f89fc' : 'rgba(255,255,255,0.18)';
    drawRoundedRect(ctx, pillX, pillY, pillW, 28, 7);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#7cb2ff';
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(
      `libmtk · ${p > 0.72 ? '66Hz Delta' : 'RFC v3.1'} · xxHash64`,
      w * 0.5,
      pillY + 18,
    );
    ctx.textAlign = 'left';
  } else {
    const lineY = h * 0.5;
    ctx.strokeStyle = `rgba(63, 137, 252, ${0.2 + 0.65 * streamActive})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(bridgeRect.x + 6, lineY);
    ctx.lineTo(rightRect.x - 6, lineY);
    ctx.stroke();
    ctx.setLineDash([]);

    if (streamActive > 0.05) {
      for (let i = 0; i < 3; i++) {
        const t = (p * 4.5 + i * 0.33) % 1;
        const px = lerp(bridgeRect.x + 10, rightRect.x - 10, t);
        ctx.fillStyle = p > 0.72 ? '#00ffcc' : '#3f89fc';
        ctx.shadowColor = p > 0.72 ? '#00ffcc' : '#3f89fc';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(px, lineY, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
    }

    ctx.fillStyle = '#141a2b';
    ctx.strokeStyle = streamActive > 0.5 ? '#3f89fc' : 'rgba(255,255,255,0.18)';
    drawRoundedRect(ctx, bridgeRect.x + 7, lineY - 38, bridgeRect.w - 14, 76, 8);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#7cb2ff';
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('libmtk', bridgeRect.x + bridgeRect.w * 0.5, lineY - 16);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 9px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(p > 0.72 ? '66Hz Delta' : 'RFC v3.1', bridgeRect.x + bridgeRect.w * 0.5, lineY + 4);
    ctx.fillStyle = '#00ffcc';
    ctx.fillText('xxHash64', bridgeRect.x + bridgeRect.w * 0.5, lineY + 22);
    ctx.textAlign = 'left';
  }
  ctx.restore();

  // ====== PANE 2: BLENDER 5.0+ VIEWPORT ======
  ctx.save();
  ctx.fillStyle = '#1b1d26';
  ctx.fillRect(rightRect.x, rightRect.y, rightRect.w, rightRect.h);

  ctx.fillStyle = '#232630';
  ctx.fillRect(rightRect.x, rightRect.y, rightRect.w, 26);
  ctx.fillStyle = '#e5e7eb';
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('Blender 5.0+ · Yefira_World', rightRect.x + 10, rightRect.y + 17);

  ctx.fillStyle = '#ea7601';
  const rBadge = 'Smooth AO · DNA';
  const rw = ctx.measureText(rBadge).width;
  ctx.fillText(rBadge, rightRect.x + rightRect.w - rw - 10, rightRect.y + 17);

  const isoScaleR = Math.min(rightRect.w * 0.13, rightRect.h * 0.13);
  const projR = createIsoProjector(
    rightRect.x + rightRect.w * 0.5,
    rightRect.y + rightRect.h * 0.62,
    isoScaleR,
  );

  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const a = projR.project(i, 0, 0);
    const b = projR.project(i, 0, 4);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    const c = projR.project(0, 0, i);
    const d = projR.project(4, 0, i);
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.stroke();
  }

  const meshProgress = smoothstep(0.36, 0.70, p);
  const sortedBase = [...BASE_TERRAIN].sort((a, b) => a.x + a.z - (b.x + b.z) || a.y - b.y);
  const totalBase = sortedBase.length;
  const visibleCount = Math.floor(meshProgress * totalBase);

  const allBlBlocks = [
    ...sortedBase.slice(0, visibleCount).map((b, i) => ({
      b,
      sc: clamp01(meshProgress * totalBase - i),
      isDelta: false,
    })),
    ...(deltaGrow > 0.05
      ? DELTA_BLOCKS.map((b) => ({ b, sc: clamp01(deltaGrow), isDelta: true }))
      : []),
  ].sort((a, b) => a.b.x + a.b.z - (b.b.x + b.b.z) || a.b.y - b.b.y);

  for (const item of allBlBlocks) {
    drawVoxel(ctx, projR, item.b, textures, item.sc, true);
    if (item.isDelta && deltaGrow < 0.99) {
      drawWireBox(
        ctx,
        projR,
        item.b.x,
        item.b.y,
        item.b.z,
        item.b.x + 1,
        item.b.y + 1,
        item.b.z + 1,
        '#00ffcc',
        'rgba(0,255,204,0.18)',
        1.8,
      );
    }
  }

  const blPillY = rightRect.y + rightRect.h - 32;
  ctx.fillStyle = 'rgba(13,16,26,0.9)';
  drawRoundedRect(ctx, rightRect.x + 8, blPillY, rightRect.w - 16, 22, 6);
  ctx.fill();
  ctx.fillStyle = meshProgress < 0.05 ? '#64748b' : '#93c5fd';
  ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  const blMsg =
    meshProgress < 0.05
      ? '等待 Yefira 选区流推送...'
      : p < 0.72
        ? `0x04 BASELINE_CHUNK · ${visibleCount}/${totalBase} voxels`
        : '✓ 66Hz Delta Sync · Seam Healing Closed';
  ctx.fillText(blMsg, rightRect.x + 16, blPillY + 15);
  ctx.restore();
}
