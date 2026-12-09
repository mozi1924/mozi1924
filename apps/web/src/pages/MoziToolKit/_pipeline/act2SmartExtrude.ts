import type { TextureBank } from './textures';
import { samplePixel, shadeColor } from './textures';
import {
  createIsoProjector,
  drawPixelColumnOnTop,
  drawQuad,
  drawRoundedRect,
  lerp,
  smoothstep,
} from './isoDraw';

/**
 * Renders Act 2: Smart Extrude & Side UV Repair (`watcher.py` + `extrude/uv.rs`).
 * Supports both landscape side-by-side and portrait top-to-bottom layouts.
 */
export function renderAct2SmartExtrude(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: number,
  textures: TextureBank,
): void {
  ctx.fillStyle = '#171922';
  ctx.fillRect(0, 0, w, h);

  const isPortrait = h > w * 1.02;
  const tex = textures.furnace_front_on;

  const vpRect = isPortrait
    ? { x: 0, y: 0, w, h: Math.round(h * 0.52) }
    : { x: 0, y: 0, w: Math.round(w * 0.56), h };

  const insRect = isPortrait
    ? { x: 0, y: vpRect.h + 3, w, h: h - vpRect.h - 3 }
    : { x: vpRect.w + 3, y: 0, w: w - vpRect.w - 3, h };

  // ====== PANE 1: Blender 3D Viewport ======
  ctx.fillStyle = '#1c1f2a';
  ctx.fillRect(vpRect.x, vpRect.y, vpRect.w, vpRect.h);

  ctx.fillStyle = '#232630';
  ctx.fillRect(vpRect.x, vpRect.y, vpRect.w, 30);
  ctx.fillStyle = '#e5e7eb';
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('3D Viewport · Edit Mode', vpRect.x + 12, vpRect.y + 19);

  const isOutwardPhase = p >= 0.56;
  const isCollapsedDemo = p < 0.16;
  const modeLabel = isCollapsedDemo
    ? 'Native Extrude (UV Collapsed)'
    : isOutwardPhase
      ? 'SMART → OUTWARD'
      : 'SMART → INWARD';
  const modeColor = isCollapsedDemo ? '#ef4444' : isOutwardPhase ? '#34d399' : '#ea7601';

  const pillW = isCollapsedDemo ? 196 : 146;
  ctx.fillStyle = 'rgba(13, 16, 26, 0.85)';
  ctx.strokeStyle = modeColor;
  ctx.lineWidth = 1;
  drawRoundedRect(ctx, vpRect.x + vpRect.w - pillW - 10, vpRect.y + 5, pillW, 20, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = modeColor;
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(modeLabel, vpRect.x + vpRect.w - pillW - 2, vpRect.y + 19);

  const cx = vpRect.x + vpRect.w * 0.5;
  const cy = vpRect.y + 30 + (vpRect.h - 70) * 0.54;
  const scale = Math.min(vpRect.w * 0.42, (vpRect.h - 70) * 0.48);
  const proj = createIsoProjector(cx, cy, scale);

  const b10 = proj.project(0.5, -0.32, -0.5);
  const b11 = proj.project(0.5, -0.32, 0.5);
  const b01 = proj.project(-0.5, -0.32, 0.5);
  const t00 = proj.project(-0.5, 0, -0.5);
  const t10 = proj.project(0.5, 0, -0.5);
  const t11 = proj.project(0.5, 0, 0.5);
  const t01 = proj.project(-0.5, 0, 0.5);

  drawQuad(ctx, [t01, t11, b11, b01], '#3d424d', 'rgba(0,0,0,0.4)', 1);
  drawQuad(ctx, [t11, t10, b10, b11], '#2d313a', 'rgba(0,0,0,0.4)', 1);
  drawQuad(ctx, [t00, t10, t11, t01], '#474d59');

  const pullAmount =
    p < 0.2
      ? lerp(0.02, 0.22, smoothstep(0.0, 0.16, p))
      : lerp(0.22, 0.24, smoothstep(0.2, 0.35, p));
  const pushAmount = smoothstep(0.58, 0.88, p) * 0.16;

  for (let sum = 0; sum <= 30; sum++) {
    for (let u = 0; u < 16; u++) {
      const v = sum - u;
      if (v < 0 || v >= 16) continue;

      const isUpperMouth = u >= 4 && u <= 11 && v >= 3 && v <= 6;
      const isFireHearth = u >= 4 && u <= 11 && v >= 9 && v <= 13;
      const isFrame = !isUpperMouth && !isFireHearth && u >= 1 && u <= 14 && v >= 1 && v <= 14;

      let height = 0;
      let isSelectedExtrude = false;
      let creaseStroke: string | undefined;

      if (isFrame) {
        height = pullAmount;
        isSelectedExtrude = p >= 0.18 && p < 0.58;
        if (p >= 0.22) {
          creaseStroke = 'rgba(236, 72, 153, 0.55)';
        }
      } else if (isFireHearth) {
        height = -pushAmount;
        isSelectedExtrude = p >= 0.58;
      }

      if (height < -0.001) {
        const cell = 1 / 16;
        const x0 = -0.5 + u * cell;
        const z0 = -0.5 + v * cell;
        const x1 = x0 + cell;
        const z1 = z0 + cell;
        const floorY = height;

        const px = samplePixel(tex, u, v);
        const adj = samplePixel(tex, Math.max(0, u - 1), Math.max(0, v - 1));

        const f00 = proj.project(x0, floorY, z0);
        const f10 = proj.project(x1, floorY, z0);
        const f11 = proj.project(x1, floorY, z1);
        const f01 = proj.project(x0, floorY, z1);

        const r00 = proj.project(x0, 0, z0);
        const r10 = proj.project(x1, 0, z0);
        const r01 = proj.project(x0, 0, z1);

        drawQuad(ctx, [r00, r10, f10, f00], shadeColor(adj.r, adj.g, adj.b, 0.65));
        drawQuad(ctx, [r00, f00, f01, r01], shadeColor(adj.r, adj.g, adj.b, 0.55));
        drawQuad(
          ctx,
          [f00, f10, f11, f01],
          shadeColor(px.r, px.g, px.b, 1.05),
          isSelectedExtrude ? 'rgba(52, 211, 153, 0.85)' : 'rgba(255,255,255,0.08)',
          isSelectedExtrude ? 0.9 : 0.4,
        );
      } else {
        drawPixelColumnOnTop(ctx, proj, tex, u, v, height, {
          baseX: -0.5,
          baseY: 0,
          baseZ: -0.5,
          cubeSize: 1,
          collapsedSideUv: isCollapsedDemo && isFrame,
          wireStroke: 'rgba(0,0,0,0.22)',
          creaseStroke: isFrame && (u === 1 || u === 14 || v === 1 || v === 14) ? creaseStroke : undefined,
          highlightOrange: isSelectedExtrude && (u === 1 || u === 14 || v === 1 || v === 14),
        });
      }
    }
  }

  // E_dot HUD overlay
  const dotVal = isOutwardPhase ? '-1.00' : '+1.00';
  const dotExplain = isCollapsedDemo
    ? '未开启修复: 侧面 UV 跨度 = 0 (条纹撕裂)'
    : isOutwardPhase
      ? 'E_dot < -1e-6 → OUTWARD: 延续邻面 UV 孤岛'
      : 'E_dot ≥ -1e-6 → INWARD: 顶面内缩 0.1px + Crease';

  const hudY = vpRect.y + vpRect.h - 38;
  ctx.fillStyle = 'rgba(11, 14, 24, 0.92)';
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  drawRoundedRect(ctx, vpRect.x + 12, hudY, vpRect.w - 24, 28, 7);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = modeColor;
  ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`E_dot = ${dotVal}`, vpRect.x + 22, hudY + 18);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 10px sans-serif';
  ctx.fillText(dotExplain, vpRect.x + 114, hudY + 18);

  // Divider
  ctx.fillStyle = '#0c0e14';
  if (isPortrait) {
    ctx.fillRect(0, vpRect.h, w, 3);
  } else {
    ctx.fillRect(vpRect.w, 0, 3, h);
  }

  // ====== PANE 2: Live UV Island & Safe Padding Clamp Inspector ======
  ctx.fillStyle = '#141720';
  ctx.fillRect(insRect.x, insRect.y, insRect.w, insRect.h);

  ctx.fillStyle = '#202432';
  ctx.fillRect(insRect.x, insRect.y, insRect.w, 30);
  ctx.fillStyle = '#93c5fd';
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('Side UV Reconstruction Inspector', insRect.x + 12, insRect.y + 19);

  const gridS = isPortrait
    ? Math.min(insRect.w * 0.38, insRect.h - 74, 150)
    : Math.min(insRect.w - 48, insRect.h - 135, 195);
  const gx = isPortrait
    ? insRect.x + 20
    : insRect.x + Math.round((insRect.w - gridS) * 0.5);
  const gy = insRect.y + 52;
  const cellS = gridS / 3;

  const basePx = isOutwardPhase ? 6 : 2;
  const basePy = isOutwardPhase ? 10 : 2;
  for (let dy = 0; dy < 3; dy++) {
    for (let dx = 0; dx < 3; dx++) {
      const sp = samplePixel(tex, basePx + dx, basePy + dy);
      ctx.fillStyle = sp.css;
      ctx.fillRect(gx + dx * cellS, gy + dy * cellS, cellS, cellS);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.strokeRect(gx + dx * cellS, gy + dy * cellS, cellS, cellS);
    }
  }

  const padPx = 5;
  ctx.save();
  ctx.setLineDash([4, 3]);
  ctx.strokeStyle = isOutwardPhase ? '#34d399' : 'rgba(52, 211, 153, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(gx + padPx, gy + padPx, gridS - padPx * 2, gridS - padPx * 2);
  ctx.restore();

  ctx.fillStyle = '#34d399';
  ctx.font = '500 9px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('Atlas Safe Padding Clamp', gx, gy - 7);

  const centerX = gx + cellS;
  const centerY = gy + cellS;
  ctx.strokeStyle = '#fb923c';
  ctx.lineWidth = 2;
  ctx.strokeRect(centerX, centerY, cellS, cellS);

  if (isCollapsedDemo) {
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(centerX, centerY + cellS);
    ctx.lineTo(centerX + cellS, centerY + cellS);
    ctx.stroke();

    ctx.fillStyle = '#fca5a5';
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('Collapsed UV (0px)', centerX - 18, centerY + cellS + 15);
  } else if (!isOutwardPhase) {
    const stripH = Math.max(8, cellS * 0.22);
    ctx.fillStyle = 'rgba(234, 118, 1, 0.42)';
    ctx.strokeStyle = '#ffb347';
    ctx.lineWidth = 2;
    ctx.fillRect(centerX + 2, centerY + cellS - stripH, cellS - 4, stripH);
    ctx.strokeRect(centerX + 2, centerY + cellS - stripH, cellS - 4, stripH);

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(centerX + cellS * 0.5, centerY + cellS - 1);
    ctx.lineTo(centerX + cellS * 0.5, centerY + cellS - stripH - 6);
    ctx.stroke();

    ctx.fillStyle = '#ffb347';
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('0.1 × PixelStep Inward', centerX - 18, centerY + cellS - stripH - 12);
  } else {
    const stripH = Math.max(8, cellS - padPx - 4);
    ctx.fillStyle = 'rgba(52, 211, 153, 0.35)';
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.fillRect(centerX + 2, centerY + cellS, cellS - 4, stripH);
    ctx.strokeRect(centerX + 2, centerY + cellS, cellS - 4, stripH);

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(centerX + cellS * 0.5, centerY + cellS + 2);
    ctx.lineTo(centerX + cellS * 0.5, centerY + cellS + stripH - 4);
    ctx.stroke();

    ctx.fillStyle = '#6ee7b7';
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('Adjacent Island (Clamped)', centerX - 24, gy + gridS + 14);
  }

  // Watcher telemetry box (side-by-side in portrait, below grid in landscape)
  const boxX = isPortrait ? gx + gridS + 16 : insRect.x + 14;
  const boxY = isPortrait ? gy : gy + gridS + 24;
  const boxW = isPortrait ? insRect.x + insRect.w - boxX - 14 : insRect.w - 28;
  const boxH = isPortrait ? gridS : Math.max(54, insRect.y + insRect.h - boxY - 12);

  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  const lines = isPortrait
    ? [
        `poll: 30ms depsgraph`,
        `uv_mode: SMART`,
        `mean_crease: 1.0`,
        `clamp: [min+pad, max-pad]`,
      ]
    : [
        `[watcher.py] poll: 30ms · depsgraph_update_post`,
        `uv_mode: SMART  |  mean_crease: 1.0`,
        `clamp: [min + pad_u, max - pad_u]  (no tile bleed)`,
      ];
  lines.forEach((ln, idx) => {
    const ly = boxY + 20 + idx * 18;
    if (ly < boxY + boxH - 6) {
      ctx.fillText(ln, boxX + 12, ly);
    }
  });
}
