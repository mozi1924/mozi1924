import type { PixelTexture, TextureBank } from './textures';
import { lerp, smoothstep } from './isoDraw';

let tintedGrassTopCache: HTMLCanvasElement | null = null;

function getTintedGrassTop(tex: PixelTexture): HTMLCanvasElement | HTMLImageElement {
  if (tintedGrassTopCache) return tintedGrassTopCache;
  if (typeof document === 'undefined') return tex.image;
  const off = document.createElement('canvas');
  off.width = tex.width;
  off.height = tex.height;
  const octx = off.getContext('2d');
  if (!octx) return tex.image;
  const imgData = octx.createImageData(tex.width, tex.height);
  const dst = imgData.data;
  const src = tex.pixels;
  // Vanilla Minecraft plains grass tint (#79C05A)
  for (let i = 0; i < src.length; i += 4) {
    dst[i] = Math.round((src[i] * 0x79) / 255);
    dst[i + 1] = Math.round((src[i + 1] * 0xc0) / 255);
    dst[i + 2] = Math.round((src[i + 2] * 0x5a) / 255);
    dst[i + 3] = src[i + 3];
  }
  octx.putImageData(imgData, 0, 0);
  tintedGrassTopCache = off;
  return off;
}

/**
 * Renders Act 5: mtk-selector — Standalone Native 3D Minecraft Save Selector.
 * Showcases 3 progressive phases:
 *  Phase 1 (0.00 - 0.36): 3-tier Multi-LOD streaming (LOD-2 distant 64 chunks -> Near 1:1 full model)
 *  Phase 2 (0.36 - 0.74): GPU-side Y-Clip horizontal cross-section + single-slice amber cap revealing cave & ore
 *  Phase 3 (0.74 - 1.00): Yefira-aligned 3-axis solid arrow gizmo + integer-snapped selection commit via JSONL IPC
 */
export function renderAct5MtkSelector(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  p: number,
  textures: TextureBank,
): void {
  // Matte obsidian industrial viewport backdrop
  ctx.fillStyle = '#0d0e12';
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural survey grid
  ctx.save();
  ctx.strokeStyle = 'rgba(236, 234, 228, 0.045)';
  ctx.lineWidth = 1;
  const gridStep = 36;
  for (let x = gridStep; x < w; x += gridStep) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = gridStep; y < h; y += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.restore();

  const isPortrait = h > w * 1.05;
  const lodUpgrade = smoothstep(0.06, 0.34, p);
  const clipSweep = smoothstep(0.38, 0.72, p);
  const gizmoLock = smoothstep(0.74, 0.94, p);

  // Isometric voxel chunk cutaway coordinates
  const gridN = 8;
  const maxLayer = 5;
  const tileW = isPortrait ? Math.min(20, w * 0.042) : Math.min(26, w * 0.032, h * 0.052);
  const tileH = tileW * 0.5;
  const blockH = tileH * 0.96;

  const cx = w * 0.5;
  const baseY = isPortrait ? h * 0.58 : h * 0.65;

  // Dynamic Y-Clip height in layers (5 = full surface, down to 2.2 = underground deepslate cavern exposed)
  const yClipWorld = Math.round(lerp(64, 24, clipSweep));
  const visibleLayers = Math.max(2, Math.round(lerp(maxLayer, 2.6, clipSweep)));

  // Frustum ring indicator for LOD-2 -> Near upgrade
  ctx.save();
  const ringR = lerp(tileW * 9.5, tileW * 5.8, lodUpgrade);
  ctx.strokeStyle = `rgba(63, 137, 252, ${(0.34 - 0.16 * clipSweep).toFixed(3)})`;
  ctx.setLineDash([4, 5]);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.ellipse(cx, baseY - tileH * 1.8, ringR, ringR * 0.52, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Draw isometric terrain slice back-to-front
  const nearRadius = lerp(1.5, 6.2, lodUpgrade);
  const centerIdx = (gridN - 1) * 0.5;

  for (let gx = 0; gx < gridN; gx++) {
    for (let gz = 0; gz < gridN; gz++) {
      const distFromFocus = Math.hypot(gx - centerIdx, gz - centerIdx);
      const isNear = distFromFocus <= nearRadius;
      const isRiver = Math.abs(gx - gz) <= 1 && gx >= 2 && gx <= 6;
      const isCave = gx >= 2 && gx <= 5 && gz >= 2 && gz <= 5;
      const isOre = (gx === 2 && gz === 4) || (gx === 5 && gz === 3) || (gx === 4 && gz === 5);

      const sx = cx + (gx - gz) * tileW;
      const sy = baseY + (gx + gz) * tileH - gridN * tileH * 0.52;

      for (let ly = 0; ly < visibleLayers; ly++) {
        // Carve hollow cave pocket when Y-Clip exposes subterranean chamber
        if (clipSweep > 0.15 && isCave && ly === 1 && !(gx === 2 || gz === 2)) {
          continue;
        }
        // Slight mountain bump on back corner when not clipped
        if (ly === maxLayer - 1 && gx > 3 && gz > 3 && clipSweep < 0.08) {
          continue;
        }

        const px = sx;
        const py = sy - ly * blockH;
        const isCapTop = ly === visibleLayers - 1 && clipSweep > 0.12;

        // Choose face tones calibrated for LOD-2 flat average vs Near rich textures
        let topCol = isNear ? '#67a94d' : '#4f7a44';
        let leftCol = isNear ? '#6d543e' : '#534438';
        let rightCol = isNear ? '#4f3c2c' : '#3d332a';

        if (ly === 0) {
          topCol = '#2a2d36';
          leftCol = '#1e2028';
          rightCol = '#15171d';
        } else if (ly === 1) {
          topCol = isOre ? '#2fdcc8' : '#4a4e58';
          leftCol = isOre ? '#3b7376' : '#3a3e47';
          rightCol = isOre ? '#275257' : '#2c2f37';
        } else if (ly === 2) {
          topCol = '#6c717a';
          leftCol = '#535861';
          rightCol = '#3f434b';
        } else if (isRiver) {
          topCol = isNear ? 'rgba(154, 214, 255, 0.86)' : '#467ab0';
          leftCol = 'rgba(46, 110, 194, 0.82)';
          rightCol = 'rgba(32, 82, 152, 0.82)';
        }

        // GPU Y-Clip Single-Slice Cap Layer highlight!
        if (isCapTop) {
          topCol = isOre ? '#00e5b8' : isCave ? '#ea7601' : '#c86416';
        }

        // Top Diamond
        ctx.beginPath();
        ctx.moveTo(px, py - tileH);
        ctx.lineTo(px + tileW, py);
        ctx.lineTo(px, py + tileH);
        ctx.lineTo(px - tileW, py);
        ctx.closePath();
        ctx.fillStyle = topCol;
        ctx.fill();
        ctx.strokeStyle = isNear ? 'rgba(13,14,18,0.42)' : 'rgba(236,234,228,0.08)';
        ctx.lineWidth = 0.85;
        ctx.stroke();

        // Pixelated micro-texture inlay on Near focus tiles
        if (isNear && !isCapTop && ly >= 2 && textures.grass_block_top.loaded) {
          ctx.save();
          ctx.globalAlpha = isRiver ? 0.28 : 0.22;
          ctx.fillStyle = isRiver ? '#d9f2ff' : '#9fe07d';
          ctx.fillRect(px - tileW * 0.28, py - tileH * 0.2, tileW * 0.18, tileH * 0.18);
          ctx.fillRect(px + tileW * 0.12, py + tileH * 0.05, tileW * 0.16, tileH * 0.16);
          ctx.restore();
        }

        // Left Face
        ctx.beginPath();
        ctx.moveTo(px - tileW, py);
        ctx.lineTo(px, py + tileH);
        ctx.lineTo(px, py + tileH + blockH);
        ctx.lineTo(px - tileW, py + blockH);
        ctx.closePath();
        ctx.fillStyle = leftCol;
        ctx.fill();

        // Right Face
        ctx.beginPath();
        ctx.moveTo(px + tileW, py);
        ctx.lineTo(px, py + tileH);
        ctx.lineTo(px, py + tileH + blockH);
        ctx.lineTo(px + tileW, py + blockH);
        ctx.closePath();
        ctx.fillStyle = rightCol;
        ctx.fill();

        // Diamond ore glints on exposed cavern walls
        if (isOre && ly === 1) {
          ctx.fillStyle = '#00e5b8';
          ctx.fillRect(px - tileW * 0.55, py + tileH * 0.55, 3.5, 3.5);
          ctx.fillRect(px + tileW * 0.35, py + tileH * 0.72, 3.5, 3.5);
        }
      }
    }
  }

  // Horizontal Y-Clip Laser Plane
  if (clipSweep > 0.04) {
    const planeY = baseY - (visibleLayers - 0.5) * blockH;
    ctx.save();
    ctx.strokeStyle = `rgba(234, 118, 1, ${(0.85 * Math.min(1, clipSweep * 2)).toFixed(3)})`;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(w * 0.08, planeY);
    ctx.lineTo(w * 0.92, planeY);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#ea7601';
    ctx.font = '700 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText(`Y-CLIP CAP // Y = ${yClipWorld}`, w * 0.08, planeY - 7);
    ctx.restore();
  }

  // Phase 3: Yefira-Aligned Selection Box + 3-Axis Solid Arrow Gizmo
  if (gizmoLock > 0.02) {
    const boxW = tileW * 6.2;
    const boxH = tileH * 6.8;
    const boxX = cx - boxW * 0.5;
    const boxY = baseY - visibleLayers * blockH - tileH * 1.4;

    ctx.save();
    ctx.globalAlpha = gizmoLock;
    ctx.strokeStyle = '#00e5b8';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    // Corner ticks
    const tick = 8;
    ctx.strokeStyle = '#f2ece1';
    ctx.lineWidth = 2;
    // Top-left & Bottom-right brackets
    ctx.beginPath();
    ctx.moveTo(boxX - 2, boxY + tick);
    ctx.lineTo(boxX - 2, boxY - 2);
    ctx.lineTo(boxX + tick, boxY - 2);
    ctx.moveTo(boxX + boxW - tick, boxY + boxH + 2);
    ctx.lineTo(boxX + boxW + 2, boxY + boxH + 2);
    ctx.lineTo(boxX + boxW + 2, boxY + boxH - tick);
    ctx.stroke();

    // 3-Axis Solid Gizmo at Right Edge
    const gx0 = boxX + boxW;
    const gy0 = boxY + boxH * 0.48;
    const axisLen = isPortrait ? 34 : 48;

    // X Axis (Amber/Red)
    ctx.strokeStyle = '#ea7601';
    ctx.fillStyle = '#ea7601';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(gx0, gy0);
    ctx.lineTo(gx0 + axisLen, gy0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(gx0 + axisLen + 7, gy0);
    ctx.lineTo(gx0 + axisLen - 2, gy0 - 4.5);
    ctx.lineTo(gx0 + axisLen - 2, gy0 + 4.5);
    ctx.closePath();
    ctx.fill();

    // Y Axis (Cyan/Green)
    ctx.strokeStyle = '#00e5b8';
    ctx.fillStyle = '#00e5b8';
    ctx.beginPath();
    ctx.moveTo(gx0, gy0);
    ctx.lineTo(gx0, gy0 - axisLen);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(gx0, gy0 - axisLen - 7);
    ctx.lineTo(gx0 - 4.5, gy0 - axisLen + 2);
    ctx.lineTo(gx0 + 4.5, gy0 - axisLen + 2);
    ctx.closePath();
    ctx.fill();

    // Z Axis (Blueprint Blue)
    ctx.strokeStyle = '#3f89fc';
    ctx.fillStyle = '#3f89fc';
    ctx.beginPath();
    ctx.moveTo(gx0, gy0);
    ctx.lineTo(gx0 - axisLen * 0.65, gy0 + axisLen * 0.55);
    ctx.stroke();

    ctx.fillStyle = '#0d0e12';
    ctx.fillRect(boxX, boxY - 22, 206, 18);
    ctx.strokeStyle = 'rgba(0,229,184,0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX, boxY - 22, 206, 18);
    ctx.fillStyle = '#00e5b8';
    ctx.font = '700 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillText('POS1 → POS2 // JSONL IPC APPLY', boxX + 8, boxY - 10);
    ctx.restore();
  }

  // Top-Left Industrial Telemetry Plate (Endfield Style)
  ctx.save();
  const pad = isPortrait ? 14 : 22;
  const hudW = isPortrait ? Math.min(240, w - pad * 2) : 268;
  const hudH = 74;
  ctx.fillStyle = 'rgba(13, 14, 18, 0.86)';
  ctx.fillRect(pad, pad, hudW, hudH);
  ctx.strokeStyle = 'rgba(236, 234, 228, 0.18)';
  ctx.lineWidth = 1;
  ctx.strokeRect(pad, pad, hudW, hudH);

  // Accent bar
  ctx.fillStyle = gizmoLock > 0.5 ? '#00e5b8' : clipSweep > 0.2 ? '#ea7601' : '#3f89fc';
  ctx.fillRect(pad, pad, 3, hudH);

  ctx.fillStyle = '#f2ece1';
  ctx.font = '700 10.5px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('MTK-SELECTOR // WGPU SIDECAR', pad + 12, pad + 20);

  const phaseLabel =
    gizmoLock > 0.4
      ? 'STAGE 03: YEFIRA GIZMO LOCK & APPLY'
      : clipSweep > 0.12
        ? `STAGE 02: GPU Y-CLIP CAP (Y=${yClipWorld})`
        : 'STAGE 01: 3-TIER MULTI-LOD (64 CHUNKS)';

  ctx.fillStyle = gizmoLock > 0.4 ? '#00e5b8' : clipSweep > 0.12 ? '#ea7601' : '#7cb2ff';
  ctx.font = '600 9.5px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText(phaseLabel, pad + 12, pad + 40);

  ctx.fillStyle = 'rgba(236, 234, 228, 0.55)';
  ctx.font = '500 9px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillText('SMOOTHVIEW · AUTO-DEPTH · 256 UNDO', pad + 12, pad + 58);
  ctx.restore();

  // Bottom-Right Live Texture Specimen Strip
  if (!isPortrait && textures.deepslate_diamond_ore.loaded) {
    const stripW = 148;
    const stripH = 38;
    const sx = w - stripW - pad;
    const sy = h - stripH - pad;
    ctx.save();
    ctx.fillStyle = 'rgba(13, 14, 18, 0.84)';
    ctx.fillRect(sx, sy, stripW, stripH);
    ctx.strokeStyle = 'rgba(236, 234, 228, 0.16)';
    ctx.strokeRect(sx, sy, stripW, stripH);
    ctx.imageSmoothingEnabled = false;
    const keys: Array<keyof TextureBank> = ['grass_block_top', 'ice', 'deepslate_diamond_ore', 'bedrock'];
    keys.forEach((k, idx) => {
      const tex = textures[k];
      if (tex?.loaded) {
        const src = k === 'grass_block_top' ? getTintedGrassTop(tex) : tex.image;
        ctx.drawImage(src, 0, 0, tex.width, tex.width, sx + 10 + idx * 33, sy + 7, 24, 24);
      }
    });
    ctx.restore();
  }
}
