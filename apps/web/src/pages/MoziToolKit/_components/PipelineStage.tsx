import { useCallback, useEffect, useRef, useState } from 'react';
import { PIPELINE_ACTS, type ActSpec } from '../_pipeline/types';
import { loadTextureBank, type TextureBank } from '../_pipeline/textures';
import { renderAct1PixelSplit } from '../_pipeline/act1PixelSplit';
import { renderAct2SmartExtrude } from '../_pipeline/act2SmartExtrude';
import { renderAct3RandomAlpha } from '../_pipeline/act3RandomAlpha';
import { renderAct4YefiraSync } from '../_pipeline/act4YefiraSync';
import { renderAct5ScenePkg } from '../_pipeline/act5ScenePkg';
import Act6NativePlatforms from './Act6NativePlatforms';

const HEADER_OFFSET_PX = 64;

// Weighted scroll budget across 6 acts; last 16% of acts 0..4 crossfade smoothly into the next act
const ACT_WEIGHTS = [1.0, 1.25, 1.25, 1.3, 1.15, 1.2] as const;
const TOTAL_ACT_WEIGHT = ACT_WEIGHTS.reduce((acc, w) => acc + w, 0);
const ACT_RANGES = ACT_WEIGHTS.reduce<Array<{ start: number; end: number }>>((acc, w) => {
  const start = acc.length === 0 ? 0 : acc[acc.length - 1].end;
  const end = start + w / TOTAL_ACT_WEIGHT;
  acc.push({ start, end });
  return acc;
}, []);

const TRANSITION_FRAC = 0.16;
const ENTRY_OFFSET = 0.08;

interface TransitionState {
  primaryIdx: number;
  primaryProgress: number;
  secondaryIdx: number | null;
  secondaryProgress: number;
  blend: number;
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
        const activeSpan = 1 - TRANSITION_FRAC;
        if (rawP <= activeSpan) {
          const u = rawP / activeSpan;
          const primaryProgress = i === 0 ? u : ENTRY_OFFSET + u * (1 - ENTRY_OFFSET);
          return {
            primaryIdx: i,
            primaryProgress,
            secondaryIdx: null,
            secondaryProgress: 0,
            blend: 0,
          };
        }
        const blend = smoothstep01((rawP - activeSpan) / TRANSITION_FRAC);
        return {
          primaryIdx: i,
          primaryProgress: 1,
          secondaryIdx: i + 1,
          secondaryProgress: blend * ENTRY_OFFSET,
          blend,
        };
      }

      return {
        primaryIdx: i,
        primaryProgress: ENTRY_OFFSET + rawP * (1 - ENTRY_OFFSET),
        secondaryIdx: null,
        secondaryProgress: 0,
        blend: 0,
      };
    }
  }

  return {
    primaryIdx: 0,
    primaryProgress: 0,
    secondaryIdx: null,
    secondaryProgress: 0,
    blend: 0,
  };
}

function actProgressToGlobal(actIdx: number, inActP = 0.48): number {
  const idx = Math.max(0, Math.min(ACT_RANGES.length - 1, actIdx));
  const { start, end } = ACT_RANGES[idx];
  const activeRatio = idx < ACT_RANGES.length - 1 ? 1 - TRANSITION_FRAC : 1;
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
      renderAct5ScenePkg(ctx, w, h, progress, textures);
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

  // Use a balanced virtual stage on narrow screens (480px portrait / 760px landscape)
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
  // Act 6 (idx 5) renders via Act6NativePlatforms DOM/SVG overlay
  if (state.primaryIdx >= 5) return;

  const rect = mainCanvas.getBoundingClientRect();
  if (rect.width < 10 || rect.height < 10) return;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = Math.max(280, Math.round(rect.width));
  const ch = Math.max(200, Math.round(rect.height));

  // When transitioning from Act 5 (idx 4) to Act 6 (idx 5), draw Act 5 cleanly underneath
  if (state.secondaryIdx === null || state.secondaryIdx >= 5 || state.blend <= 0.002) {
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

function NarrativeBlock({ act }: { act: ActSpec }) {
  return (
    <div className="space-y-1.5 lg:space-y-4">
      <div
        className="text-[11px] font-mono tracking-[0.14em] uppercase"
        style={{ color: act.accent }}
      >
        ACT {act.num} · {act.tag}
      </div>

      <div className="space-y-0.5 lg:space-y-1">
        <h3 className="text-lg sm:text-2xl lg:text-3xl font-bold text-white tracking-tight">
          {act.title}
        </h3>
        <p className="text-xs sm:text-sm font-medium" style={{ color: act.accent }}>
          {act.subtitle}
        </p>
      </div>

      <p className="text-xs sm:text-sm text-gray-400 leading-relaxed">
        {act.description}
      </p>

      <ul className="hidden lg:block space-y-2 pt-2">
        {act.highlights.map((pt) => (
          <li key={pt} className="flex items-start gap-2.5 text-sm text-gray-300">
            <span
              className="w-1.5 h-1.5 rounded-full mt-2 shrink-0"
              style={{ backgroundColor: act.accent }}
            />
            <span>{pt}</span>
          </li>
        ))}
      </ul>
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

  const initialGlobal = actProgressToGlobal(0, 0.45);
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
      if (Math.abs(diff) > 0.00025) {
        currentProgressRef.current += diff * Math.min(1, dt * 10);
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
        if (!canvas || reducedActIdx >= 5) return;
        const { a, b } = getOffscreenBuffers();
        renderBlendedCanvas(
          canvas,
          a,
          b,
          {
            primaryIdx: reducedActIdx,
            primaryProgress: 0.78,
            secondaryIdx: null,
            secondaryProgress: 0,
            blend: 0,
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
      if (prefersReducedMotion) {
        setReducedActIdx(actIdx);
        return;
      }
      const track = trackRef.current;
      const stage = stageRef.current;
      if (!track || !stage) return;

      const desiredGlobal = actProgressToGlobal(actIdx, 0.52);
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
        primaryProgress: 0.78,
        secondaryIdx: null,
        secondaryProgress: 0,
        blend: 0,
      }
    : resolveTransitionState(globalProgress);

  const primaryAct = PIPELINE_ACTS[transition.primaryIdx];
  const secondaryAct =
    transition.secondaryIdx !== null ? PIPELINE_ACTS[transition.secondaryIdx] : null;
  const isCrossfading = secondaryAct !== null && transition.blend > 0.002;

  const showAct6 = transition.primaryIdx === 5 || (isCrossfading && transition.secondaryIdx === 5);
  const act6Progress =
    transition.primaryIdx === 5 ? transition.primaryProgress : transition.secondaryProgress;
  const act6Opacity = transition.primaryIdx === 5 ? 1 : transition.blend;
  const activeVisualAct =
    isCrossfading && transition.blend >= 0.5 && secondaryAct ? secondaryAct : primaryAct;

  return (
    <div ref={trackRef} className="mtk-pipeline-track relative w-full">
      <div
        ref={stageRef}
        className={
          prefersReducedMotion
            ? 'relative w-full min-h-[540px] flex flex-col bg-[#0d0f17] border-t border-white/5'
            : 'sticky top-16 h-[calc(100dvh-4rem)] w-full flex flex-col bg-[#0d0f17] border-t border-white/5 overflow-clip'
        }
      >
        {/* Minimal Embedded Chapter Rail */}
        <div className="border-b border-white/5 bg-[#0d0f17]/95 backdrop-blur-md">
          <nav
            aria-label="核心管线章节导航"
            className="max-w-[1440px] mx-auto px-3 sm:px-8 lg:px-12 py-2 flex items-center gap-1 sm:gap-2 overflow-x-auto mtk-no-scrollbar"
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
                  className="relative shrink-0 px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer hover:bg-white/[0.04]"
                  style={{
                    color: isDominant ? '#ffffff' : 'rgba(156, 163, 175, 0.85)',
                    backgroundColor:
                      weight > 0.05
                        ? `rgba(255, 255, 255, ${(0.08 * weight).toFixed(3)})`
                        : undefined,
                  }}
                >
                  <span
                    className="font-mono mr-1.5"
                    style={{
                      color: weight > 0.15 ? act.accent : 'rgba(156, 163, 175, 0.65)',
                    }}
                  >
                    {act.num}
                  </span>
                  <span>{act.shortTitle}</span>
                  {weight > 0.02 && (
                    <span
                      className="absolute left-2.5 right-2.5 bottom-0.5 h-[2px] rounded-full origin-left"
                      style={{
                        opacity: weight,
                        background: `linear-gradient(90deg, ${act.accent} ${Math.round(
                          tabProgress * 100,
                        )}%, rgba(255,255,255,0.12) ${Math.round(tabProgress * 100)}%)`,
                      }}
                    />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Embedded Split Stage: Narrative + Visual Viewport */}
        <div className="flex-1 min-h-0 w-full max-w-[1440px] mx-auto grid grid-cols-1 grid-rows-[auto_1fr] lg:grid-cols-12 lg:grid-rows-1">
          {/* Narrative Column (scroll-linked crossfade, zero ellipsis truncation) */}
          <div className="lg:col-span-4 px-4 py-3 sm:px-8 sm:py-5 lg:px-12 lg:py-10 flex items-center min-h-0">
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
                <NarrativeBlock act={primaryAct} />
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
                    <NarrativeBlock act={secondaryAct} />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Live Viewport (Canvas for Acts 1–5 + SVG/DOM Stage for Act 6) */}
          <div className="lg:col-span-8 relative min-h-[240px] bg-[#12151f] border-t lg:border-t-0 lg:border-l border-white/5 overflow-clip">
            <canvas
              ref={canvasRef}
              className="block w-full h-full"
              aria-label={`${activeVisualAct.title} 工作流实时演示`}
            />

            {showAct6 && (
              <Act6NativePlatforms
                progress={act6Progress}
                prefersReducedMotion={prefersReducedMotion}
                opacity={act6Opacity}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
