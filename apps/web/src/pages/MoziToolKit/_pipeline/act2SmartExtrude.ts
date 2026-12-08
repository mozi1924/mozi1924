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
 * Phase 1 (0..0.2): Problem comparison (collapsed UV streak vs Auto Extrude Repair ON)
 * Phase 2 (0.2..0.58): Pull outward (E_dot >= 0 -> INWARD mode: 0.1px inward sample + Mean Crease 1.0)
 * Phase 3 (0.58..1.0): Push inward (E_dot < 0 -> OUTWARD mode: adjacent UV island + Atlas Safe Padding Clamp)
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

  const tex = textures.furnace_front_on;
  const splitX = Math.round(w * 0.56);

  // Left: Blender 3D Viewport
  ctx.fillStyle = '#1c1f2a';
  ctx.fillRect(0, 0, splitX, h);

  // Blender Header Bar with Auto Extrude Repair Popover pill
  ctx.fillStyle = '#232630';
  ctx.fillRect(0, 0, splitX, 30);
  ctx.fillStyle = '#e5e7eb';
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('3D Viewport · Edit Mode', 12, 19);

  // Watcher badge
  const isOutwardPhase = p >= 0.56;
  const isCollapsedDemo = p < 0.16;
  const modeLabel = isCollapsedDemo
    ? 'Native Extrude (UV Collapsed)'
    : isOutwardPhase
      ? 'SMART → OUTWARD'
      : 'SMART → INWARD';
  const modeColor = isCollapsedDemo ? '#ef4444' : isOutwardPhase ? '#34d399' : '#ea7601';

  ctx.fillStyle = 'rgba(13, 16, 26, 0.85)';
  ctx.strokeStyle = modeColor;
  ctx.lineWidth = 1;
  drawRoundedRect(ctx, splitX - 208, 5, 196, 20, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = modeColor;
  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(modeLabel, splitX - 198, 19);

  // 3D Isometric block showing top face 16x16 grid of furnace_front_on (rotated flat as relief plate)
  const cx = splitX * 0.5;
  const cy = h * 0.56;
  const scale = Math.min(splitX * 0.44, h * 0.44);
  const proj = createIsoProjector(cx, cy, scale);

  // Outer block base skirt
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

  // Compute per-pixel elevation based on scroll progress:
  // Outer furnace stone frame (u in [2..13], v in [2..5] or border) pulls UP (+Y) in Phase 1..2;
  // Inner hearth (u in [4..11], v in [8..13]) pushes DOWN (-Y) in Phase 3!
  const pullAmount =
    p < 0.2
      ? lerp(0.02, 0.22, smoothstep(0.0, 0.16, p))
      : lerp(0.22, 0.24, smoothstep(0.2, 0.35, p));
  const pushAmount = smoothstep(0.58, 0.88, p) * 0.16;

  // Painter's order: u+v from 0 to 30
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
        // Recessed pixel: render recessed floor + inner wall lip
        const cell = 1 / 16;
        const x0 = -0.5 + u * cell;
        const z0 = -0.5 + v * cell;
        const x1 = x0 + cell;
        const z1 = z0 + cell;
        const floorY = height;

        const px = samplePixel(tex, u, v);
        // Adjacent top stone pixel (for OUTWARD sampling visualization)
        const adj = samplePixel(tex, Math.max(0, u - 1), Math.max(0, v - 1));

        const f00 = proj.project(x0, floorY, z0);
        const f10 = proj.project(x1, floorY, z0);
        const f11 = proj.project(x1, floorY, z1);
        const f01 = proj.project(x0, floorY, z1);

        // Inner visible walls (back-left u=x0 and back-top z=z0)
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

  // Projection vector & E_dot HUD overlay on left bottom
  const dotVal = isOutwardPhase ? '-1.00' : '+1.00';
  const dotExplain = isCollapsedDemo
    ? '未开启修复: 侧面 UV 跨度 = 0 (条纹撕裂)'
    : isOutwardPhase
      ? 'E_dot < -1e-6 (凹陷) → OUTWARD: 延续邻面 UV 孤岛'
      : 'E_dot ≥ -1e-6 (凸起) → INWARD: 顶面内缩 0.1px + Crease 1.0';

  ctx.fillStyle = 'rgba(11, 14, 24, 0.92)';
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  drawRoundedRect(ctx, 12, h - 42, splitX - 24, 30, 7);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = modeColor;
  ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(`E_dot = V·N = ${dotVal}`, 22, h - 23);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 10px sans-serif';
  ctx.fillText(dotExplain, 148, h - 23);

  // Divider
  ctx.fillStyle = '#0c0e14';
  ctx.fillRect(splitX, 0, 3, h);

  // Right Pane: Live UV Island & Safe Padding Clamp Inspector
  const rx = splitX + 3;
  const rw = w - rx;
  ctx.fillStyle = '#141720';
  ctx.fillRect(rx, 0, rw, h);

  ctx.fillStyle = '#202432';
  ctx.fillRect(rx, 0, rw, 30);
  ctx.fillStyle = '#93c5fd';
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('Side UV Reconstruction Inspector', rx + 12, 19);

  // Draw zoomed-in 3x3 pixel neighborhood inside Atlas tile
  const gridS = Math.min(rw - 48, h - 135, 195);
  const gx = rx + Math.round((rw - gridS) * 0.5);
  const gy = 54;
  const cellS = gridS / 3;

  // Render zoomed 3x3 pixels from furnace texture around center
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

  // Safe Padding Clamp border (green dashed outer margin inside Atlas tile)
  const padPx = 5;
  ctx.save();
  ctx.setLineDash([4, 3]);
  ctx.strokeStyle = isOutwardPhase ? '#34d399' : 'rgba(52, 211, 153, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(gx + padPx, gy + padPx, gridS - padPx * 2, gridS - padPx * 2);
  ctx.restore();

  ctx.fillStyle = '#34d399';
  ctx.font = '500 9px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('Atlas Safe Padding Clamp (min+pad .. max-pad)', gx, gy - 7);

  // Center pixel = Top Face, Bottom pixel = Adjacent Face
  const centerX = gx + cellS;
  const centerY = gy + cellS;
  ctx.strokeStyle = '#fb923c';
  ctx.lineWidth = 2;
  ctx.strokeRect(centerX, centerY, cellS, cellS);

  // Visualize the side quad UV strip!
  if (isCollapsedDemo) {
    // Collapsed 0-area line on the edge
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(centerX, centerY + cellS);
    ctx.lineTo(centerX + cellS, centerY + cellS);
    ctx.stroke();

    ctx.fillStyle = '#fca5a5';
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('Collapsed UV Line (0px)', centerX - 18, centerY + cellS + 16);
  } else if (!isOutwardPhase) {
    // INWARD: sample 0.1 * PixelStep INSIDE top face!
    const stripH = Math.max(8, cellS * 0.22);
    ctx.fillStyle = 'rgba(234, 118, 1, 0.42)';
    ctx.strokeStyle = '#ffb347';
    ctx.lineWidth = 2;
    ctx.fillRect(centerX + 2, centerY + cellS - stripH, cellS - 4, stripH);
    ctx.strokeRect(centerX + 2, centerY + cellS - stripH, cellS - 4, stripH);

    // Inward arrow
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
    // OUTWARD: extend across bottom edge into adjacent face pixel, clamped inside Safe Padding!
    const stripH = cellS - padPx - 4;
    ctx.fillStyle = 'rgba(52, 211, 153, 0.35)';
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 2;
    ctx.fillRect(centerX + 2, centerY + cellS, cellS - 4, stripH);
    ctx.strokeRect(centerX + 2, centerY + cellS, cellS - 4, stripH);

    // Outward arrow
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(centerX + cellS * 0.5, centerY + cellS + 2);
    ctx.lineTo(centerX + cellS * 0.5, centerY + cellS + stripH - 4);
    ctx.stroke();

    ctx.fillStyle = '#6ee7b7';
    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('Adjacent UV Island (Clamped)', centerX - 30, gy + gridS + 14);
  }

  // Formula / Watcher telemetry box at bottom right
  const boxY = gy + gridS + 24;
  const boxH = Math.max(54, h - boxY - 12);
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  ctx.strokeStyle = 'rgba(255,255,255,0.08)';
  drawRoundedRect(ctx, rx + 14, boxY, rw - 28, boxH, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  const lines = [
    `[watcher.py] poll: 30ms · depsgraph_update_post`,
    `uv_mode: SMART  |  mean_crease: 1.0`,
    `clamp: [min + pad_u, max - pad_u]  (no tile bleed)`,
  ];
  lines.forEach((ln, idx) => {
    const ly = boxY + 18 + idx * 16;
    if (ly < boxY + boxH - 4) {
      ctx.fillText(ln, rx + 24, ly);
    }
  });
}
