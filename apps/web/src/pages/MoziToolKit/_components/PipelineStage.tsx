import { useCallback, useEffect, useRef, useState } from 'react';
import { PIPELINE_ACTS, type ActSpec } from '../_pipeline/types';
import { loadTextureBank, type TextureBank } from '../_pipeline/textures';
import { renderAct1PixelSplit } from '../_pipeline/act1PixelSplit';
import { renderAct2SmartExtrude } from '../_pipeline/act2SmartExtrude';
import { renderAct3RandomAlpha } from '../_pipeline/act3RandomAlpha';
import { renderAct4YefiraSync } from '../_pipeline/act4YefiraSync';
import { renderAct5MtkSelector } from '../_pipeline/act5MtkSelector';

const HEADER_OFFSET_PX = 64;

// Weighted scroll budget across 5 hardcore acts with generous dwell plateaus
const ACT_WEIGHTS = [1.05, 1.25, 1.2, 1.3, 1.35] as const;
const TOTAL_ACT_WEIGHT = ACT_WEIGHTS.reduce((acc, w) => acc + w, 0);
const ACT_RANGES = ACT_WEIGHTS.reduce<Array<{ start: number; end: number }>>((acc, w) => {
  const start = acc.length === 0 ? 0 : acc[acc.length - 1].end;
  const end = start + w / TOTAL_ACT_WEIGHT;
  acc.push({ start, end });
  return acc;
}, []);

// Per-act pacing curve: Active Scrub (74%) -> Dwell Hold Plateau (12%) -> Crossfade (14%)
const ACTIVE_FRAC = 0.74;
const DWELL_FRAC = 0.12;
const TRANSITION_FRAC = 0.14;
const ENTRY_OFFSET = 0.06;

interface TransitionState {
  primaryIdx: number;
  primaryProgress: number;
  secondaryIdx: number | null;
  secondaryProgress: number;
  blend: number;
  inDwell: boolean;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep01(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

function resolveTransitionState(globalP: number): TransitionState {
  const p = clamp01(globalP);
  const lastIdx = ACT_RANGES.length - 1;

  for (let i = 0; i <= lastIdx; i++) {
    const { start, end } = ACT_RANGES[i];
    if (p <= end || i === lastIdx) {
      const span = Math.max(1e-6, end - start);
      const rawP = clamp01((p - start) / span);

      if (i < lastIdx) {
        if (rawP <= ACTIVE_FRAC) {
          const u = rawP / ACTIVE_FRAC;
          const primaryProgress = i === 0 ? u : ENTRY_OFFSET + u * (1 - ENTRY_OFFSET);
          return {
            primaryIdx: i,
            primaryProgress,
            secondaryIdx: null,
            secondaryProgress: 0,
            blend: 0,
            inDwell: false,
          };
        }
        if (rawP <= ACTIVE_FRAC + DWELL_FRAC) {
          // Deliberate dwell plateau so readers can study the completed frame before advancing
          return {
            primaryIdx: i,
            primaryProgress: 1,
            secondaryIdx: null,
            secondaryProgress: 0,
            blend: 0,
            inDwell: true,
          };
        }
        const blend = smoothstep01((rawP - (ACTIVE_FRAC + DWELL_FRAC)) / TRANSITION_FRAC);
        return {
          primaryIdx: i,
          primaryProgress: 1,
          secondaryIdx: i + 1,
          secondaryProgress: blend * ENTRY_OFFSET,
          blend,
          inDwell: false,
        };
      }

      // Final act: scrub to 1.0 over 86% and hold cleanly at climax for the last 14%
      const finalActive = 0.86;
      const u = clamp01(rawP / finalActive);
      return {
        primaryIdx: i,
        primaryProgress: ENTRY_OFFSET + u * (1 - ENTRY_OFFSET),
        secondaryIdx: null,
        secondaryProgress: 0,
        blend: 0,
        inDwell: rawP > finalActive,
      };
    }
  }

  return {
    primaryIdx: 0,
    primaryProgress: 0,
    secondaryIdx: null,
    secondaryProgress: 0,
    blend: 0,
    inDwell: false,
  };
}

function actProgressToGlobal(actIdx: number, inActP = 0.48): number {
  const idx = Math.max(0, Math.min(ACT_RANGES.length - 1, actIdx));
  const { start, end } = ACT_RANGES[idx];
  const activeRatio = idx < ACT_RANGES.length - 1 ? ACTIVE_FRAC : 0.86;
  return clamp01(start + clamp01(inActP) * activeRatio * (end - start));
}

function drawCanvasAct(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  actIdx: number,
  progress: number,
  textures: TextureBank,
): void {
  switch (actIdx) {
    case 0:
      renderAct1PixelSplit(ctx, w, h, progress, textures, 'furnace_front_on');
      break;
    case 1:
      renderAct2SmartExtrude(ctx, w, h, progress, textures);
      break;
    case 2:
      renderAct3RandomAlpha(ctx, w, h, progress, textures, 'PERLIN', 'iron_bars');
      break;
    case 3:
      renderAct4YefiraSync(ctx, w, h, progress, textures);
      break;
    default:
      renderAct5MtkSelector(ctx, w, h, progress, textures);
      break;
  }
}

function renderToCanvas(
  canvas: HTMLCanvasElement,
  cw: number,
  ch: number,
  dpr: number,
  actIdx: number,
  progress: number,
  textures: TextureBank,
): void {
  const pw = Math.round(cw * dpr);
  const ph = Math.round(ch * dpr);
  if (canvas.width !== pw || canvas.height !== ph) {
    canvas.width = pw;
    canvas.height = ph;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const logicalW = cw < 720 ? (ch > cw ? 480 : 760) : cw;
  const logicalH = cw < 720 ? Math.round(logicalW * (ch / cw)) : ch;

  ctx.save();
  ctx.setTransform((cw / logicalW) * dpr, 0, 0, (ch / logicalH) * dpr, 0, 0);
  drawCanvasAct(ctx, logicalW, logicalH, actIdx, progress, textures);
  ctx.restore();
}

function renderBlendedCanvas(
  mainCanvas: HTMLCanvasElement,
  offscreenA: HTMLCanvasElement,
  offscreenB: HTMLCanvasElement,
  state: TransitionState,
  textures: TextureBank,
): void {
  const rect = mainCanvas.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = Math.max(280, Math.round(rect.width));
  const ch = Math.max(200, Math.round(rect.height));

  if (state.secondaryIdx === null || state.blend <= 0.002) {
    renderToCanvas(mainCanvas, cw, ch, dpr, state.primaryIdx, state.primaryProgress, textures);
    return;
  }

  renderToCanvas(offscreenA, cw, ch, dpr, state.primaryIdx, state.primaryProgress, textures);
  renderToCanvas(offscreenB, cw, ch, dpr, state.secondaryIdx, state.secondaryProgress, textures);

  const pw = Math.round(cw * dpr);
  const ph = Math.round(ch * dpr);
  if (mainCanvas.width !== pw || mainCanvas.height !== ph) {
    mainCanvas.width = pw;
    mainCanvas.height = ph;
  }
  const ctx = mainCanvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.drawImage(offscreenA, 0, 0);
  ctx.globalAlpha = state.blend;
  ctx.drawImage(offscreenB, 0, 0);
  ctx.restore();
}

function NarrativeBlock({ act, progress, inDwell }: { act: ActSpec; progress: number; inDwell: boolean }) {
  return (
    <div className="space-y-2.5 lg:space-y-5">
      <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-[#eceae4]/12">
        <span
          className="mtk-font-mono text-[11px] tracking-[0.18em] uppercase"
          style={{ color: act.accent }}
        >
          ACT {act.num} // {act.tag}
        </span>
        <span className="mtk-font-mono text-[10px] tracking-[0.14em] text-[#eceae4]/45">
          {inDwell ? 'LOCKED · 100%' : `${Math.round(progress * 100)}%`}
        </span>
      </div>

      <div className="space-y-1 lg:space-y-2">
        <h3 className="mtk-font-serif text-xl sm:text-3xl lg:text-[2.15rem] leading-[1.18] font-normal text-[#f2ece1]">
          {act.title}
        </h3>
        <p className="text-xs sm:text-sm font-medium" style={{ color: act.accent }}>
          {act.subtitle}
        </p>
      </div>

      <p className="mtk-prose text-xs sm:text-sm text-[#eceae4]/65 leading-[1.8]">
        {act.description}
      </p>

      <ul className="hidden lg:block space-y-2.5 pt-4 border-t border-[#eceae4]/12">
        {act.highlights.map((pt) => (
          <li key={pt} className="flex items-start gap-2.5 text-xs text-[#eceae4]/78 leading-relaxed">
            <span
              className="w-1.5 h-1.5 mt-1.5 shrink-0"
              style={{ backgroundColor: act.accent }}
            />
            <span>{pt}</span>
          </li>
        ))}
      </ul>

      <div className="hidden lg:block pt-2 mtk-font-mono text-[10px] tracking-[0.12em] text-[#eceae4]/40">
        → {act.codeRef}
      </div>
    </div>
  );
}

export default function PipelineStage() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenARef = useRef<HTMLCanvasElement | null>(null);
  const offscreenBRef = useRef<HTMLCanvasElement | null>(null);

  const [textures, setTextures] = useState<TextureBank | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [reducedActIdx, setReducedActIdx] = useState(0);

  const initialGlobal = actProgressToGlobal(0, 0.42);
  const [globalProgress, setGlobalProgress] = useState(initialGlobal);
  const targetProgressRef = useRef(initialGlobal);
  const currentProgressRef = useRef(initialGlobal);
  const rafRef = useRef<number>(0);
  const lastFrameTimeRef = useRef<number>(0);

  const getOffscreenBuffers = useCallback(() => {
    if (!offscreenARef.current) {
      offscreenARef.current = document.createElement('canvas');
    }
    if (!offscreenBRef.current) {
      offscreenBRef.current = document.createElement('canvas');
    }
    return { a: offscreenARef.current, b: offscreenBRef.current };
  }, []);

  useEffect(() => {
    let alive = true;
    loadTextureBank().then((bank) => {
      if (alive) setTextures(bank);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMotion = () => setPrefersReducedMotion(mqMotion.matches);
    syncMotion();
    mqMotion.addEventListener('change', syncMotion);
    return () => mqMotion.removeEventListener('change', syncMotion);
  }, []);

  const drawCurrentFrame = useCallback(
    (progressVal: number) => {
      const canvas = canvasRef.current;
      if (!canvas || !textures) return;
      const { a, b } = getOffscreenBuffers();
      const state = resolveTransitionState(progressVal);
      renderBlendedCanvas(canvas, a, b, state, textures);
    },
    [textures, getOffscreenBuffers],
  );

  const scheduleAnimation = useCallback(() => {
    if (prefersReducedMotion || !textures || rafRef.current !== 0) return;
    lastFrameTimeRef.current = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTimeRef.current) / 1000));
      lastFrameTimeRef.current = now;

      const diff = targetProgressRef.current - currentProgressRef.current;
      if (Math.abs(diff) > 0.0002) {
        // Weighted dolly damping for silky wheel transitions across expanded 1380dvh track
        currentProgressRef.current += diff * Math.min(1, dt * 7.5);
        setGlobalProgress(currentProgressRef.current);
        drawCurrentFrame(currentProgressRef.current);
        rafRef.current = requestAnimationFrame(step);
      } else {
        currentProgressRef.current = targetProgressRef.current;
        setGlobalProgress(currentProgressRef.current);
        drawCurrentFrame(currentProgressRef.current);
        rafRef.current = 0;
      }
    };

    rafRef.current = requestAnimationFrame(step);
  }, [prefersReducedMotion, textures, drawCurrentFrame]);

  const computeScrollProgress = useCallback(() => {
    const track = trackRef.current;
    const stage = stageRef.current;
    if (!track || !stage) return;
    const rect = track.getBoundingClientRect();
    const stageH = stage.offsetHeight || window.innerHeight - HEADER_OFFSET_PX;
    const scrollable = Math.max(1, rect.height - stageH);
    const p = clamp01((HEADER_OFFSET_PX - rect.top) / scrollable);
    targetProgressRef.current = p;
    scheduleAnimation();
  }, [scheduleAnimation]);

  useEffect(() => {
    if (prefersReducedMotion) return;

    computeScrollProgress();
    const onScroll = () => computeScrollProgress();

    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      document.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', onScroll);
    };
  }, [prefersReducedMotion, computeScrollProgress]);

  useEffect(() => {
    if (!textures) return;

    const redraw = () => {
      if (prefersReducedMotion) {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const { a, b } = getOffscreenBuffers();
        renderBlendedCanvas(
          canvas,
          a,
          b,
          {
            primaryIdx: reducedActIdx,
            primaryProgress: 0.82,
            secondaryIdx: null,
            secondaryProgress: 0,
            blend: 0,
            inDwell: true,
          },
          textures,
        );
      } else {
        drawCurrentFrame(currentProgressRef.current);
      }
    };

    redraw();

    const canvas = canvasRef.current;
    if (!canvas || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => redraw());
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [textures, prefersReducedMotion, reducedActIdx, drawCurrentFrame, getOffscreenBuffers]);

  useEffect(() => {
    return () => {
      if (rafRef.current !== 0) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, []);

  const jumpToAct = useCallback(
    (actIdx: number) => {
      const clamped = Math.max(0, Math.min(PIPELINE_ACTS.length - 1, actIdx));
      if (prefersReducedMotion) {
        setReducedActIdx(clamped);
        return;
      }
      const track = trackRef.current;
      const stage = stageRef.current;
      if (!track || !stage) return;

      const desiredGlobal = actProgressToGlobal(clamped, 0.56);
      const rect = track.getBoundingClientRect();
      const stageH = stage.offsetHeight || window.innerHeight - HEADER_OFFSET_PX;
      const scrollable = Math.max(1, rect.height - stageH);
      const desiredTop = HEADER_OFFSET_PX - desiredGlobal * scrollable;
      const deltaY = rect.top - desiredTop;

      const osViewport = document.querySelector('.os-viewport') as HTMLElement | null;
      if (osViewport && osViewport.scrollHeight > osViewport.clientHeight) {
        osViewport.scrollBy({ top: deltaY, behavior: 'smooth' });
      } else {
        window.scrollBy({ top: deltaY, behavior: 'smooth' });
      }
    },
    [prefersReducedMotion],
  );

  const transition: TransitionState = prefersReducedMotion
    ? {
        primaryIdx: reducedActIdx,
        primaryProgress: 0.82,
        secondaryIdx: null,
        secondaryProgress: 0,
        blend: 0,
        inDwell: true,
      }
    : resolveTransitionState(globalProgress);

  const primaryAct = PIPELINE_ACTS[transition.primaryIdx];
  const secondaryAct =
    transition.secondaryIdx !== null ? PIPELINE_ACTS[transition.secondaryIdx] : null;
  const isCrossfading = secondaryAct !== null && transition.blend > 0.002;
  const activeVisualAct =
    isCrossfading && transition.blend >= 0.5 && secondaryAct ? secondaryAct : primaryAct;
  const activeIdx = isCrossfading && transition.blend >= 0.5 && transition.secondaryIdx !== null
    ? transition.secondaryIdx
    : transition.primaryIdx;

  return (
    <div ref={trackRef} className="mtk-pipeline-track relative w-full">
      <div
        ref={stageRef}
        className={
          prefersReducedMotion
            ? 'relative w-full min-h-[560px] flex flex-col bg-[#0d0e12] border-t border-[#eceae4]/12'
            : 'sticky top-16 h-[calc(100dvh-4rem)] w-full flex flex-col bg-[#0d0e12] border-t border-[#eceae4]/12 overflow-clip'
        }
      >
        {/* Sharp Endfield-Style Chapter Index Rail */}
        <div className="border-b border-[#eceae4]/12 bg-[#0d0e12]/95 backdrop-blur-md">
          <div className="max-w-[1440px] mx-auto px-3 sm:px-8 lg:px-12 flex items-center justify-between gap-2">
            <nav
              aria-label="核心管线章节导航"
              className="flex items-center divide-x divide-[#eceae4]/10 overflow-x-auto mtk-no-scrollbar"
            >
              {PIPELINE_ACTS.map((act, idx) => {
                const weight =
                  idx === transition.primaryIdx
                    ? 1 - transition.blend
                    : idx === transition.secondaryIdx
                      ? transition.blend
                      : 0;
                const isDominant = weight >= 0.5;
                const tabProgress =
                  idx === transition.primaryIdx
                    ? transition.primaryProgress
                    : idx === transition.secondaryIdx
                      ? transition.secondaryProgress
                      : 0;

                return (
                  <button
                    key={act.id}
                    type="button"
                    onClick={() => jumpToAct(idx)}
                    aria-current={isDominant ? 'step' : undefined}
                    className="relative shrink-0 px-3 sm:px-4 py-3 text-xs font-medium transition-colors cursor-pointer hover:bg-white/[0.03]"
                    style={{
                      color: isDominant ? '#f2ece1' : 'rgba(236, 234, 228, 0.52)',
                      backgroundColor:
                        weight > 0.05
                          ? `rgba(242, 236, 225, ${(0.06 * weight).toFixed(3)})`
                          : undefined,
                    }}
                  >
                    <span
                      className="mtk-font-mono mr-2 text-[11px]"
                      style={{
                        color: weight > 0.15 ? act.accent : 'rgba(236, 234, 228, 0.4)',
                      }}
                    >
                      {act.num}
                    </span>
                    <span>{act.shortTitle}</span>
                    {weight > 0.02 && (
                      <span
                        className="absolute left-0 right-0 bottom-0 h-[2px] origin-left"
                        style={{
                          opacity: weight,
                          background: `linear-gradient(90deg, ${act.accent} ${Math.round(
                            tabProgress * 100,
                          )}%, rgba(236,234,228,0.12) ${Math.round(tabProgress * 100)}%)`,
                        }}
                      />
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Step Prev/Next Industrial Controls */}
            <div className="hidden md:flex items-center gap-1.5 mtk-font-mono text-[10px] shrink-0">
              <button
                type="button"
                onClick={() => jumpToAct(activeIdx - 1)}
                disabled={activeIdx === 0}
                className="px-2.5 py-1 border border-[#eceae4]/15 text-[#eceae4]/70 hover:border-[#eceae4]/45 hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
                aria-label="上一幕"
              >
                ← PREV
              </button>
              <button
                type="button"
                onClick={() => jumpToAct(activeIdx + 1)}
                disabled={activeIdx === PIPELINE_ACTS.length - 1}
                className="px-2.5 py-1 border border-[#eceae4]/15 text-[#eceae4]/70 hover:border-[#eceae4]/45 hover:text-white disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
                aria-label="下一幕"
              >
                NEXT →
              </button>
            </div>
          </div>
        </div>

        {/* Embedded Split Stage: Narrative + Live Industrial Canvas Viewport */}
        <div className="flex-1 min-h-0 w-full max-w-[1440px] mx-auto grid grid-cols-1 grid-rows-[auto_1fr] lg:grid-cols-12 lg:grid-rows-1">
          {/* Narrative Column */}
          <div className="lg:col-span-4 px-4 py-3.5 sm:px-8 sm:py-5 lg:px-12 lg:py-10 flex items-center min-h-0">
            <div className="relative w-full lg:h-full flex items-center">
              <div
                className="w-full"
                style={{
                  opacity: isCrossfading ? 1 - transition.blend : 1,
                  transform:
                    !prefersReducedMotion && isCrossfading
                      ? `translateY(${(-10 * transition.blend).toFixed(2)}px)`
                      : undefined,
                }}
              >
                <NarrativeBlock
                  act={primaryAct}
                  progress={transition.primaryProgress}
                  inDwell={transition.inDwell}
                />
              </div>

              {isCrossfading && secondaryAct && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 flex items-center pointer-events-none"
                  style={{
                    opacity: transition.blend,
                    transform: prefersReducedMotion
                      ? undefined
                      : `translateY(${(10 * (1 - transition.blend)).toFixed(2)}px)`,
                  }}
                >
                  <div className="w-full">
                    <NarrativeBlock
                      act={secondaryAct}
                      progress={transition.secondaryProgress}
                      inDwell={false}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Live Canvas Viewport (All 5 Acts now render real pixel-accurate industrial stages) */}
          <div className="lg:col-span-8 relative min-h-[240px] bg-[#0d0e12] border-t lg:border-t-0 lg:border-l border-[#eceae4]/12 overflow-clip">
            <canvas
              ref={canvasRef}
              className="block w-full h-full"
              aria-label={`${activeVisualAct.title} 工作流实时演示`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
