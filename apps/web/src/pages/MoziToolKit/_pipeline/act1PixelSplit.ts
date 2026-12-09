import type { TextureBank } from './textures';
import type { Act1TextureKey } from './types';
import {
  clamp01,
  createIsoProjector,
  drawQuad,
  drawRoundedRect,
  drawTexturedIsoCube,
  lerp,
  smoothstep,
} from './isoDraw';

function drawBlenderPaneHeader(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  title: string,
  badge: string,
  accent: string,
): void {
  ctx.fillStyle = '#232630';
  ctx.fillRect(x, y, w, 28);
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.fillRect(x, y + 27, w, 1);

  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(x + 10, y + 7, 14, 14, 3);
  ctx.fill();

  ctx.fillStyle = '#e5e7eb';
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(title, x + 31, y + 18);

  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  const bw = ctx.measureText(badge).width;
  ctx.fillText(badge, x + w - bw - 12, y + 18);
}

export function renderAct1PixelSplit(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: number,
  textures: TextureBank,
  textureKey: Act1TextureKey,
): void {
  ctx.fillStyle = '#181a22';
  ctx.fillRect(0, 0, w, h);

  const isPortrait = h > w * 1.02;
  const topH = 28;

  const uvRect = isPortrait
    ? { x: 0, y: 0, w, h: Math.round(h * 0.43) }
    : { x: 0, y: 0, w: Math.round(w * 0.44), h };

  const vpRect = isPortrait
    ? { x: 0, y: uvRect.h + 3, w, h: h - uvRect.h - 3 }
    : { x: uvRect.w + 3, y: 0, w: w - uvRect.w - 3, h };

  // ====== PANE 1: UV / Image Editor ======
  ctx.fillStyle = '#1d1f29';
  ctx.fillRect(uvRect.x, uvRect.y, uvRect.w, uvRect.h);
  drawBlenderPaneHeader(
    ctx,
    uvRect.x,
    uvRect.y,
    uvRect.w,
    'UV Editor',
    textureKey === 'lava_strip' ? '16×320 .mcmeta' : '16×16 px',
    '#3f89fc',
  );

  // Subtle checkerboard grid behind UV space
  const uvSize = Math.min(
    uvRect.w - 56,
    uvRect.h - topH - (isPortrait ? 52 : 78),
    isPortrait ? 170 : 256,
  );
  const uvX = Math.round(uvRect.x + (uvRect.w - uvSize) * 0.5);
  const uvY = Math.round(uvRect.y + topH + (uvRect.h - topH - uvSize - 30) * 0.5);

  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  for (let gx = uvRect.x + 16; gx < uvRect.x + uvRect.w; gx += 24) {
    ctx.beginPath();
    ctx.moveTo(gx, uvRect.y + topH);
    ctx.lineTo(gx, uvRect.y + uvRect.h);
    ctx.stroke();
  }
  for (let gy = uvRect.y + topH + 16; gy < uvRect.y + uvRect.h; gy += 24) {
    ctx.beginPath();
    ctx.moveTo(uvRect.x, gy);
    ctx.lineTo(uvRect.x + uvRect.w, gy);
    ctx.stroke();
  }
  ctx.restore();

  const isLava = textureKey === 'lava_strip';
  const tex =
    textureKey === 'furnace_front_on'
      ? textures.furnace_front_on
      : isLava
        ? textures.lava_still
        : textures.crafting_table_top;

  if (isLava && tex.loaded) {
    const stripW = Math.round(uvSize * 0.36);
    const stripX = Math.round(uvRect.x + (uvRect.w - stripW) * 0.5);
    const stripH = Math.min(uvRect.h - topH - 54, stripW * 2.8);
    const stripY = Math.round(uvRect.y + topH + (uvRect.h - topH - stripH - 22) * 0.5);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const framesShown = Math.min(3, Math.floor(tex.height / 16));
    for (let f = 0; f < framesShown; f++) {
      const fy = stripY + f * stripW;
      if (fy + stripW > stripY + stripH) break;
      ctx.globalAlpha = f === 0 ? 1 : 0.32;
      ctx.drawImage(tex.image, 0, f * 16, 16, 16, stripX, fy, stripW, stripW);
    }
    ctx.restore();

    const clampAppear = smoothstep(0.18, 0.35, p);
    ctx.strokeStyle = `rgba(234, 118, 1, ${0.4 + 0.6 * clampAppear})`;
    ctx.lineWidth = 2;
    ctx.strokeRect(stripX - 1, stripY - 1, stripW + 2, stripW + 2);

    ctx.fillStyle = 'rgba(234, 118, 1, 0.92)';
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('Frame 0 Clamped (16×16)', stripX - 18, stripY - 8);

    drawUvGridAndScan(ctx, stripX, stripY, stripW, p);
  } else {
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (tex.loaded) {
      ctx.drawImage(tex.image, 0, 0, 16, 16, uvX, uvY, uvSize, uvSize);
    } else {
      ctx.fillStyle = '#334155';
      ctx.fillRect(uvX, uvY, uvSize, uvSize);
    }
    ctx.restore();

    drawUvGridAndScan(ctx, uvX, uvY, uvSize, p);
  }

  const boxX = isLava ? Math.round(uvRect.x + (uvRect.w - Math.round(uvSize * 0.36)) * 0.5) : uvX;
  const boxS = isLava ? Math.round(uvSize * 0.36) : uvSize;
  const boxY = isLava
    ? Math.round(uvRect.y + topH + (uvRect.h - topH - Math.min(uvRect.h - topH - 54, boxS * 2.8) - 22) * 0.5)
    : uvY;

  ctx.strokeStyle = 'rgba(255, 160, 40, 0.85)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(boxX, boxY, boxS, boxS);

  // UV status pill
  const scanProg = smoothstep(0.24, 0.78, p);
  const doneRows = Math.round(scanProg * 16);
  const uvPillY = uvRect.y + uvRect.h - 30;
  ctx.fillStyle = 'rgba(13, 16, 26, 0.88)';
  drawRoundedRect(ctx, uvRect.x + 14, uvPillY, uvRect.w - 28, 22, 6);
  ctx.fill();
  ctx.fillStyle = '#93c5fd';
  ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(
    `Grid_X: 16  Grid_Y: 16  |  Faces: ${Math.max(1, doneRows * 16)} / 256`,
    uvRect.x + 24,
    uvPillY + 15,
  );

  // Divider bar
  ctx.fillStyle = '#0c0e14';
  if (isPortrait) {
    ctx.fillRect(0, uvRect.h, w, 3);
  } else {
    ctx.fillRect(uvRect.w, 0, 3, h);
  }

  // ====== PANE 2: 3D Viewport ======
  ctx.fillStyle = '#1b1d26';
  ctx.fillRect(vpRect.x, vpRect.y, vpRect.w, vpRect.h);
  drawBlenderPaneHeader(
    ctx,
    vpRect.x,
    vpRect.y,
    vpRect.w,
    '3D Viewport · Edit Mode',
    'Perspective',
    '#ea7601',
  );

  const cx = vpRect.x + vpRect.w * 0.5;
  const cy = vpRect.y + topH + (vpRect.h - topH) * 0.55;
  const scale = Math.min(vpRect.w * 0.32, (vpRect.h - topH) * 0.34);
  const proj = createIsoProjector(cx, cy, scale);

  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let i = -2; i <= 3; i++) {
    const a = proj.project(i - 0.5, 0, -2.5);
    const b = proj.project(i - 0.5, 0, 3.5);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();

    const c = proj.project(-2.5, 0, i - 0.5);
    const d = proj.project(3.5, 0, i - 0.5);
    ctx.beginPath();
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(d.x, d.y);
    ctx.stroke();
  }
  const ox = proj.project(-1.5, 0, 0.5);
  const ax = proj.project(2.5, 0, 0.5);
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
  ctx.beginPath();
  ctx.moveTo(ox.x, ox.y);
  ctx.lineTo(ax.x, ax.y);
  ctx.stroke();
  const oz = proj.project(0.5, 0, -1.5);
  const az = proj.project(0.5, 0, 2.5);
  ctx.strokeStyle = 'rgba(34, 197, 94, 0.45)';
  ctx.beginPath();
  ctx.moveTo(oz.x, oz.y);
  ctx.lineTo(az.x, az.y);
  ctx.stroke();
  ctx.restore();

  const blockProj = createIsoProjector(cx, cy + scale * 0.35, scale * 1.15);
  const isFurnaceFront = textureKey === 'furnace_front_on';
  const topTex = isFurnaceFront ? textures.furnace_top : tex;
  const frontTex = isFurnaceFront
    ? textures.furnace_front_on
    : isLava
      ? textures.lava_still
      : textures.crafting_table_front;
  const sideTex = isFurnaceFront
    ? textures.furnace_side
    : isLava
      ? textures.lava_still
      : textures.crafting_table_side;

  drawTexturedIsoCube(ctx, blockProj, -0.5, 0, -0.5, 1, topTex, frontTex, sideTex);

  const projectTargetFace = (uNorm: number, vNorm: number, lift = 0) =>
    isFurnaceFront
      ? blockProj.project(-0.5 + uNorm, 1 - vNorm, 0.5 + lift)
      : blockProj.project(-0.5 + uNorm, 1 + lift, -0.5 + vNorm);

  drawQuad(
    ctx,
    [
      projectTargetFace(0, 0),
      projectTargetFace(1, 0),
      projectTargetFace(1, 1),
      projectTargetFace(0, 1),
    ],
    'rgba(234, 118, 1, 0.14)',
    'rgba(255, 165, 50, 0.9)',
    1.6,
  );

  if (scanProg > 0.01) {
    const visibleSteps = scanProg * 16;
    const frac = clamp01(visibleSteps / 16);
    ctx.save();
    for (let u = 0; u <= 16; u++) {
      const t = u / 16;
      const a = projectTargetFace(t, 0);
      const b = projectTargetFace(t, frac);
      ctx.strokeStyle = 'rgba(255, 165, 50, 0.72)';
      ctx.lineWidth = u === 0 || u === 16 ? 1.5 : 0.75;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    for (let v = 0; v <= 16; v++) {
      if (v > visibleSteps) continue;
      const t = v / 16;
      const isFrontier = Math.abs(v - visibleSteps) < 1.05 && scanProg < 0.98;
      const a = projectTargetFace(0, t);
      const b = projectTargetFace(1, t);
      ctx.strokeStyle = isFrontier ? '#60a5fa' : 'rgba(255, 165, 50, 0.72)';
      ctx.lineWidth = isFrontier ? 2.2 : v === 0 || v === 16 ? 1.5 : 0.75;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    if (scanProg < 0.99) {
      const sA = projectTargetFace(0, scanProg, 0.005);
      const sB = projectTargetFace(1, scanProg, 0.005);
      ctx.strokeStyle = '#3f89fc';
      ctx.lineWidth = 3;
      ctx.shadowColor = '#3f89fc';
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.moveTo(sA.x, sA.y);
      ctx.lineTo(sB.x, sB.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Right-click Blender Context Menu animation (0% -> 28%)
  const menuShow = smoothstep(0.03, 0.12, p) * (1 - smoothstep(0.26, 0.36, p));
  if (menuShow > 0.02) {
    const mw = 178;
    const mh = 114;
    const mx = Math.min(vpRect.x + vpRect.w * 0.56, vpRect.x + vpRect.w - mw - 12);
    const my = vpRect.y + topH + 22;
    ctx.save();
    ctx.globalAlpha = menuShow;
    ctx.fillStyle = 'rgba(28, 30, 38, 0.96)';
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, mx, my, mw, mh, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#9ca3af';
    ctx.font = '600 9px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('MoziToolKit · Face Menu', mx + 10, my + 17);

    const clickPulse = smoothstep(0.15, 0.23, p);
    ctx.fillStyle = clickPulse > 0.5 ? '#3f89fc' : 'rgba(63,137,252,0.35)';
    drawRoundedRect(ctx, mx + 6, my + 24, mw - 12, 22, 4);
    ctx.fill();

    const items = [
      'Adaptive Pixel Split',
      'Select Transparent Faces',
      'Auto Extrude Repair',
      'Random Extrude',
    ];
    items.forEach((label, idx) => {
      ctx.fillStyle = idx === 0 ? '#ffffff' : '#9ca3af';
      ctx.font = idx === 0 ? '600 11px sans-serif' : '400 11px sans-serif';
      ctx.fillText(label, mx + 12, my + 39 + idx * 21);
    });

    const curX = lerp(mx + 140, mx + 92, smoothstep(0.06, 0.18, p));
    const curY = lerp(my + 95, my + 36, smoothstep(0.06, 0.18, p));
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(curX, curY);
    ctx.lineTo(curX + 11, curY + 7);
    ctx.lineTo(curX + 5, curY + 8);
    ctx.lineTo(curX + 3, curY + 13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Bottom attribute badge once split finishes
  const badgeAlpha = smoothstep(0.75, 0.92, p);
  if (badgeAlpha > 0.02) {
    const badgeY = vpRect.y + vpRect.h - 36;
    ctx.save();
    ctx.globalAlpha = badgeAlpha;
    ctx.fillStyle = 'rgba(13, 18, 30, 0.9)';
    ctx.strokeStyle = 'rgba(63, 137, 252, 0.45)';
    ctx.lineWidth = 1;
    drawRoundedRect(ctx, vpRect.x + 14, badgeY, vpRect.w - 28, 24, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#93c5fd';
    ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(
      '✓ 256 Quads  |  W(s,t) Bilinear Weights  |  Weld 1e-4',
      vpRect.x + 24,
      badgeY + 16,
    );
    ctx.restore();
  }
}

function drawUvGridAndScan(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  p: number,
): void {
  const scanProg = smoothstep(0.24, 0.78, p);
  if (scanProg <= 0.01) return;

  const step = size / 16;
  const maxRow = scanProg * 16;

  ctx.save();
  ctx.strokeStyle = 'rgba(124, 178, 255, 0.48)';
  ctx.lineWidth = 0.75;
  for (let i = 1; i < 16; i++) {
    ctx.beginPath();
    ctx.moveTo(x + i * step, y);
    ctx.lineTo(x + i * step, y + Math.min(size, maxRow * step));
    ctx.stroke();
  }
  for (let j = 1; j <= Math.floor(maxRow); j++) {
    ctx.beginPath();
    ctx.moveTo(x, y + j * step);
    ctx.lineTo(x + size, y + j * step);
    ctx.stroke();
  }

  if (scanProg < 0.99) {
    const sy = y + scanProg * size;
    const grad = ctx.createLinearGradient(x, sy - 22, x, sy + 4);
    grad.addColorStop(0, 'rgba(63, 137, 252, 0)');
    grad.addColorStop(0.85, 'rgba(63, 137, 252, 0.42)');
    grad.addColorStop(1, 'rgba(147, 197, 253, 0.95)');
    ctx.fillStyle = grad;
    ctx.fillRect(x, Math.max(y, sy - 22), size, Math.min(22, sy - y));

    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#3f89fc';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(x - 4, sy);
    ctx.lineTo(x + size + 4, sy);
    ctx.stroke();
  }
  ctx.restore();
}
