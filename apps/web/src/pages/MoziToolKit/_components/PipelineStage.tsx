import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  PIPELINE_ACTS,
  type Act1TextureKey,
  type Act3CutoutKey,
  type Act3NoiseMode,
  type StageInteractiveState,
} from '../_pipeline/types';
import { loadTextureBank, type TextureBank } from '../_pipeline/textures';
import { renderAct1PixelSplit } from '../_pipeline/act1PixelSplit';
import { renderAct2SmartExtrude } from '../_pipeline/act2SmartExtrude';
import { renderAct3RandomAlpha } from '../_pipeline/act3RandomAlpha';
import { renderAct4YefiraSync } from '../_pipeline/act4YefiraSync';
import { renderAct5ScenePkg } from '../_pipeline/act5ScenePkg';

const HEADER_OFFSET_PX = 64;

// Weighted scroll budget per act so complex multi-phase acts (02/03/04) step finely per mouse wheel notch
const ACT_WEIGHTS = [1.0, 1.45, 1.45, 1.55, 1.0] as const;
const TOTAL_ACT_WEIGHT = ACT_WEIGHTS.reduce((acc, w) => acc + w, 0);
const ACT_RANGES = ACT_WEIGHTS.reduce<Array<{ start: number; end: number }>>((acc, w) => {
  const start = acc.length === 0 ? 0 : acc[acc.length - 1].end;
  const end = start + w / TOTAL_ACT_WEIGHT;
  acc.push({ start, end });
  return acc;
}, []);

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function resolveActState(globalP: number): { actIdx: number; actProgress: number } {
  const p = clamp01(globalP);
  for (let i = 0; i < ACT_RANGES.length; i++) {
    const { start, end } = ACT_RANGES[i];
    if (p <= end || i === ACT_RANGES.length - 1) {
      const span = Math.max(1e-6, end - start);
      return { actIdx: i, actProgress: clamp01((p - start) / span) };
    }
  }
  return { actIdx: 0, actProgress: 0 };
}

function actProgressToGlobal(actIdx: number, inActP: number): number {
  const idx = Math.max(0, Math.min(ACT_RANGES.length - 1, actIdx));
  const { start, end } = ACT_RANGES[idx];
  return clamp01(start + clamp01(inActP) * (end - start));
}

function drawActFrame(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  actIdx: number,
  progress: number,
  textures: TextureBank,
  interactive: StageInteractiveState,
): void {
  switch (actIdx) {
    case 0:
      renderAct1PixelSplit(ctx, w, h, progress, textures, interactive.act1Texture);
      break;
    case 1:
      renderAct2SmartExtrude(ctx, w, h, progress, textures);
      break;
    case 2:
      renderAct3RandomAlpha(
        ctx,
        w,
        h,
        progress,
        textures,
        interactive.act3Noise,
        interactive.act3Cutout,
      );
      break;
    case 3:
      renderAct4YefiraSync(ctx, w, h, progress, textures);
      break;
    default:
      renderAct5ScenePkg(ctx, w, h, progress, textures);
      break;
  }
}

interface CompactActCardProps {
  actIdx: number;
  textures: TextureBank | null;
  interactive: StageInteractiveState;
  setInteractive: React.Dispatch<React.SetStateAction<StageInteractiveState>>;
  prefersReducedMotion: boolean;
}

function CompactActCard({
  actIdx,
  textures,
  interactive,
  setInteractive,
  prefersReducedMotion,
}: CompactActCardProps) {
  const act = PIPELINE_ACTS[actIdx];
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [localProgress, setLocalProgress] = useState(prefersReducedMotion ? 0.78 : 0.65);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setLocalProgress((prev) => {
        const next = prev + dt * 0.22;
        return next > 1 ? 0 : next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !textures) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(280, Math.round(rect.width));
    const ch = Math.max(180, Math.round(rect.height));
    if (canvas.width !== cw * dpr || canvas.height !== ch * dpr) {
      canvas.width = cw * dpr;
      canvas.height = ch * dpr;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    // Scale cleanly from a 760px virtual stage on narrow mobile cards to avoid text overlap
    const logicalW = cw < 720 ? 760 : cw;
    const logicalH = cw < 720 ? Math.round(760 * (ch / cw)) : ch;
    ctx.scale((cw / logicalW) * dpr, (ch / logicalH) * dpr);
    drawActFrame(ctx, logicalW, logicalH, actIdx, localProgress, textures, interactive);
    ctx.restore();
  }, [actIdx, localProgress, textures, interactive]);

  return (
    <article className="min-w-0 w-full rounded-2xl border border-white/10 bg-[#141722]/95 overflow-hidden shadow-2xl">
      <div className="p-4 sm:p-5 space-y-3 border-b border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span
            className="px-2.5 py-0.5 rounded-full text-[11px] font-mono border shrink-0"
            style={{
              color: act.accent,
              borderColor: `${act.accent}55`,
              backgroundColor: `${act.accent}1a`,
            }}
          >
            ACT {act.num} · {act.tag}
          </span>
          <span className="text-[10px] sm:text-[11px] font-mono text-gray-500 break-all">
            {act.codeRef}
          </span>
        </div>
        <h3 className="text-xl font-bold text-white">{act.title}</h3>
        <p className="text-sm text-gray-300 leading-relaxed">{act.description}</p>
        <ul className="space-y-1.5 pt-1 text-xs text-gray-400">
          {act.highlights.map((item) => (
            <li key={item} className="flex items-center gap-2">
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: act.accent }}
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="relative aspect-[16/10] bg-[#12151f]">
        <canvas ref={canvasRef} className="block w-full h-full" />
      </div>

      <div className="px-4 py-3 bg-[#10131c] border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 flex-1 min-w-[180px]">
          <button
            type="button"
            onClick={() => setPlaying((v) => !v)}
            aria-label={playing ? '暂停演示动画' : '播放演示动画'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{playing ? '暂停' : '演示'}</span>
          </button>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(localProgress * 100)}
            aria-label={`${act.title} 动画进度`}
            onChange={(e) => {
              setPlaying(false);
              setLocalProgress(Number(e.target.value) / 100);
            }}
            className="w-full accent-[#3f89fc] cursor-pointer"
          />
          <span className="text-[11px] font-mono text-gray-400 w-9 text-right">
            {Math.round(localProgress * 100)}%
          </span>
        </div>

        <ActControls
          actIdx={actIdx}
          interactive={interactive}
          setInteractive={setInteractive}
        />
      </div>
    </article>
  );
}

function ActControls({
  actIdx,
  interactive,
  setInteractive,
}: {
  actIdx: number;
  interactive: StageInteractiveState;
  setInteractive: React.Dispatch<React.SetStateAction<StageInteractiveState>>;
}) {
  if (actIdx === 0) {
    const texOpts: Array<{ key: Act1TextureKey; label: string }> = [
      { key: 'crafting_table_top', label: '工作台顶面' },
      { key: 'furnace_front_on', label: '熔炉正面' },
      { key: 'lava_strip', label: '动态熔岩 .mcmeta' },
    ];
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {texOpts.map((opt) => (
          <button
            key={opt.key}
            type="button"
            onClick={() => setInteractive((s) => ({ ...s, act1Texture: opt.key }))}
            className={`px-2.5 py-1 rounded-md text-[11px] font-mono transition-colors cursor-pointer ${
              interactive.act1Texture === opt.key
                ? 'bg-[#3f89fc] text-white'
                : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
    );
  }

  if (actIdx === 2) {
    const noiseOpts: Act3NoiseMode[] = ['RANDOM', 'PERLIN', 'CELL'];
    const cutoutOpts: Array<{ key: Act3CutoutKey; label: string }> = [
      { key: 'iron_bars', label: '铁栏杆' },
      { key: 'azalea_leaves', label: '杜鹃树叶' },
    ];
    return (
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          {noiseOpts.map((nm) => (
            <button
              key={nm}
              type="button"
              onClick={() => setInteractive((s) => ({ ...s, act3Noise: nm }))}
              className={`px-2 py-1 rounded-md text-[11px] font-mono transition-colors cursor-pointer ${
                interactive.act3Noise === nm
                  ? 'bg-[#3f89fc] text-white'
                  : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white'
              }`}
            >
              {nm}
            </button>
          ))}
        </div>
        <span className="text-white/20">|</span>
        <div className="flex items-center gap-1">
          {cutoutOpts.map((co) => (
            <button
              key={co.key}
              type="button"
              onClick={() => setInteractive((s) => ({ ...s, act3Cutout: co.key }))}
              className={`px-2 py-1 rounded-md text-[11px] font-mono transition-colors cursor-pointer ${
                interactive.act3Cutout === co.key
                  ? 'bg-[#ea7601] text-white'
                  : 'bg-white/5 text-gray-400 hover:bg-white/10 hover:text-white'
              }`}
            >
              {co.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (actIdx === 4) {
    return (
      <a
        href="#wasm-preview"
        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] font-mono bg-[#3f89fc]/20 text-[#7cb2ff] border border-[#3f89fc]/40 hover:bg-[#3f89fc]/30 transition-colors"
      >
        <Sparkles className="w-3 h-3" />
        前往下方 WASM 预览器实操
      </a>
    );
  }

  return null;
}

export default function PipelineStage() {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [textures, setTextures] = useState<TextureBank | null>(null);
  const [isCompactMode, setIsCompactMode] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  // Global scroll progress [0..1] across all 5 acts
  const initialGlobal = actProgressToGlobal(0, 0.45);
  const [globalProgress, setGlobalProgress] = useState(initialGlobal);
  const targetProgressRef = useRef(initialGlobal);
  const currentProgressRef = useRef(initialGlobal);
  const [autoPlay, setAutoPlay] = useState(false);

  const [interactive, setInteractive] = useState<StageInteractiveState>({
    act1Texture: 'crafting_table_top',
    act3Noise: 'PERLIN',
    act3Cutout: 'iron_bars',
  });

  // Load real PrismLauncher Minecraft 26.2 textures once
  useEffect(() => {
    let alive = true;
    loadTextureBank().then((bank) => {
      if (alive) setTextures(bank);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Detect viewport width & reduced-motion preference
  useEffect(() => {
    const mqWidth = window.matchMedia('(max-width: 767px)');
    const mqMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const syncMedia = () => {
      setPrefersReducedMotion(mqMotion.matches);
      setIsCompactMode(mqWidth.matches || mqMotion.matches);
    };
    syncMedia();
    mqWidth.addEventListener('change', syncMedia);
    mqMotion.addEventListener('change', syncMedia);
    return () => {
      mqWidth.removeEventListener('change', syncMedia);
      mqMotion.removeEventListener('change', syncMedia);
    };
  }, []);

  const computeScrollProgress = useCallback(() => {
    const track = trackRef.current;
    const stage = stageRef.current;
    if (!track || !stage) return;
    const rect = track.getBoundingClientRect();
    const stageH = stage.offsetHeight || window.innerHeight - HEADER_OFFSET_PX;
    const scrollable = Math.max(1, rect.height - stageH - HEADER_OFFSET_PX);
    const p = clamp01((HEADER_OFFSET_PX - rect.top) / scrollable);
    targetProgressRef.current = p;
  }, []);

  // Scroll listener (capture: true catches OverlayScrollbars .os-viewport scroll!)
  useEffect(() => {
    if (isCompactMode) return;

    computeScrollProgress();
    const onScroll = () => {
      if (autoPlay) setAutoPlay(false);
      computeScrollProgress();
    };
    const onResize = () => computeScrollProgress();

    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    return () => {
      document.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', onResize);
    };
  }, [isCompactMode, autoPlay, computeScrollProgress]);

  // Smooth rAF interpolation & Canvas render loop
  useEffect(() => {
    if (isCompactMode || !textures) return;

    let raf = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (autoPlay) {
        targetProgressRef.current = (targetProgressRef.current + dt * 0.032) % 1;
        currentProgressRef.current = targetProgressRef.current;
        setGlobalProgress(currentProgressRef.current);
      } else {
        const diff = targetProgressRef.current - currentProgressRef.current;
        if (Math.abs(diff) > 0.0003) {
          currentProgressRef.current += diff * Math.min(1, dt * 8.5);
          setGlobalProgress(currentProgressRef.current);
        } else if (currentProgressRef.current !== targetProgressRef.current) {
          currentProgressRef.current = targetProgressRef.current;
          setGlobalProgress(currentProgressRef.current);
        }
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = canvas.getBoundingClientRect();
        const cw = Math.max(360, Math.round(rect.width));
        const ch = Math.max(260, Math.round(rect.height));
        if (canvas.width !== cw * dpr || canvas.height !== ch * dpr) {
          canvas.width = cw * dpr;
          canvas.height = ch * dpr;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const { actIdx, actProgress: actProg } = resolveActState(currentProgressRef.current);

          ctx.save();
          ctx.scale(dpr, dpr);
          drawActFrame(ctx, cw, ch, actIdx, actProg, textures, interactive);
          ctx.restore();
        }
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [isCompactMode, textures, autoPlay, interactive]);

  const jumpToAct = useCallback((actIdx: number, inActProgress = 0.62) => {
    setAutoPlay(false);
    const track = trackRef.current;
    const stage = stageRef.current;
    if (!track || !stage) return;

    const desiredGlobal = actProgressToGlobal(actIdx, inActProgress);
    const rect = track.getBoundingClientRect();
    const stageH = stage.offsetHeight || window.innerHeight - HEADER_OFFSET_PX;
    const scrollable = Math.max(1, rect.height - stageH - HEADER_OFFSET_PX);
    const desiredTop = HEADER_OFFSET_PX - desiredGlobal * scrollable;
    const deltaY = rect.top - desiredTop;

    const osViewport = document.querySelector('.os-viewport') as HTMLElement | null;
    if (osViewport && osViewport.scrollHeight > osViewport.clientHeight) {
      osViewport.scrollBy({ top: deltaY, behavior: 'smooth' });
    } else {
      window.scrollBy({ top: deltaY, behavior: 'smooth' });
    }
  }, []);

  if (isCompactMode) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        {PIPELINE_ACTS.map((act, idx) => (
          <CompactActCard
            key={act.id}
            actIdx={idx}
            textures={textures}
            interactive={interactive}
            setInteractive={setInteractive}
            prefersReducedMotion={prefersReducedMotion}
          />
        ))}
      </div>
    );
  }

  const totalActs = PIPELINE_ACTS.length;
  const { actIdx: activeActIdx, actProgress } = resolveActState(globalProgress);
  const activeAct = PIPELINE_ACTS[activeActIdx];

  return (
    <div
      ref={trackRef}
      className="relative max-w-7xl mx-auto"
      style={{ height: '1060vh' }}
    >
      <div
        ref={stageRef}
        className="sticky top-[4.25rem] h-[calc(100dvh-5rem)] min-h-[540px] max-h-[820px] flex flex-col justify-between rounded-3xl border border-white/10 bg-[#12151f]/95 backdrop-blur-xl shadow-2xl overflow-hidden"
      >
        {/* Top Apple-style Chapter Rail */}
        <div className="px-4 sm:px-6 py-3 bg-[#171b28]/90 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <nav
            aria-label="核心管线章节导航"
            className="flex flex-wrap items-center gap-1.5"
          >
            {PIPELINE_ACTS.map((act, idx) => {
              const isActive = idx === activeActIdx;
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => jumpToAct(idx)}
                  aria-current={isActive ? 'step' : undefined}
                  className={`relative px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
                    isActive
                      ? 'bg-white/15 text-white shadow-sm'
                      : 'text-gray-400 hover:text-gray-200 hover:bg-white/5'
                  }`}
                >
                  <span
                    className="font-mono mr-1.5"
                    style={{ color: isActive ? act.accent : undefined }}
                  >
                    {act.num}
                  </span>
                  <span>{act.title}</span>
                  {isActive && (
                    <span
                      className="absolute left-3 right-3 bottom-0.5 h-[2px] rounded-full"
                      style={{
                        background: `linear-gradient(90deg, ${act.accent} ${Math.round(
                          actProgress * 100,
                        )}%, rgba(255,255,255,0.12) ${Math.round(actProgress * 100)}%)`,
                      }}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Playback & Prev/Next Controls (WCAG 2.2.2 Pause/Play + Direct Control) */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => jumpToAct(Math.max(0, activeActIdx - 1))}
              disabled={activeActIdx === 0}
              aria-label="上一幕"
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 text-gray-300 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setAutoPlay((v) => !v)}
              aria-label={autoPlay ? '暂停自动推进' : '自动播放演示'}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                autoPlay
                  ? 'bg-[#3f89fc]/20 border-[#3f89fc]/50 text-[#93c5fd]'
                  : 'bg-white/5 border-white/10 text-gray-300 hover:bg-white/10'
              }`}
            >
              {autoPlay ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{autoPlay ? '暂停演示' : '自动演示'}</span>
            </button>
            <button
              type="button"
              onClick={() => jumpToAct(Math.min(totalActs - 1, activeActIdx + 1))}
              disabled={activeActIdx === totalActs - 1}
              aria-label="下一幕"
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 disabled:opacity-30 text-gray-300 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Main Split Stage: Narrative Column + Live Canvas Viewport */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12">
          {/* Narrative Sidebar */}
          <div className="lg:col-span-4 p-6 sm:p-8 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-white/10 bg-gradient-to-b from-[#151926] to-[#11141e]">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono border"
                  style={{
                    color: activeAct.accent,
                    borderColor: `${activeAct.accent}55`,
                    backgroundColor: `${activeAct.accent}1a`,
                  }}
                >
                  ACT {activeAct.num} · {activeAct.tag}
                </span>
                <span className="text-[11px] font-mono text-gray-500">
                  {Math.round(actProgress * 100)}%
                </span>
              </div>

              <div className="space-y-1.5">
                <h3 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
                  {activeAct.title}
                </h3>
                <p className="text-sm font-medium" style={{ color: activeAct.accent }}>
                  {activeAct.subtitle}
                </p>
              </div>

              <p className="text-sm text-gray-300 leading-relaxed">
                {activeAct.description}
              </p>

              <ul className="space-y-2 pt-2">
                {activeAct.highlights.map((pt) => (
                  <li key={pt} className="flex items-start gap-2.5 text-xs sm:text-sm text-gray-300">
                    <span
                      className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0"
                      style={{ backgroundColor: activeAct.accent }}
                    />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-4 mt-4 border-t border-white/10 space-y-3">
              <ActControls
                actIdx={activeActIdx}
                interactive={interactive}
                setInteractive={setInteractive}
              />

              <div className="space-y-1 text-[11px] font-mono">
                <div className="text-gray-400 break-words">{activeAct.codeRef}</div>
                <div className="text-gray-500 flex items-center justify-between">
                  <span>滚轮 / 触控板控制动画演进</span>
                  <span className="text-[#7cb2ff]">继续下滑 ↓</span>
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Scrubbed Canvas Viewport */}
          <div className="lg:col-span-8 flex flex-col bg-[#10131c] min-h-[340px]">
            <div className="relative flex-1 min-h-0">
              <canvas
                ref={canvasRef}
                className="block w-full h-full"
                aria-label={`${activeAct.title} 交互式工作流演示`}
              />
            </div>

            {/* Dedicated Bottom Scrub Strip (zero overlap with Canvas HUD) */}
            <div className="px-4 py-2 bg-[#141825] border-t border-white/10 flex items-center justify-between gap-4 text-[11px] font-mono text-gray-300">
              <span className="text-gray-400 hidden sm:inline">
                实时滚动关键帧 · ACT {activeAct.num} / 05
              </span>
              <div className="flex items-center gap-2.5 ml-auto">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#3f89fc] shrink-0" />
                <span className="text-gray-400">手动微调</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(actProgress * 100)}
                  aria-label="手动微调当前幕动画进度"
                  onChange={(e) => {
                    const p = Number(e.target.value) / 100;
                    jumpToAct(activeActIdx, p);
                  }}
                  className="w-28 sm:w-40 accent-[#3f89fc] cursor-pointer"
                />
                <span className="w-8 text-right text-[#93c5fd]">{Math.round(actProgress * 100)}%</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
