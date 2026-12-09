import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Box,
  Compass,
  ExternalLink,
  FolderOpen,
  Layers,
  Loader2,
  Play,
  RotateCcw,
  ShieldCheck,
  Sliders,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { DEFAULT_MESHER_OPTIONS } from '../_viewer/config';
import { MtkViewerEngine } from '../_viewer/engine';
import {
  collectFromDirectoryHandle,
  collectFromWebkitEntry,
  isIgnoredSavePath,
  type WebkitEntryLike,
} from '../_viewer/saveFs';
import type {
  LeavesCullMode,
  MesherOptions,
  SaveBounds,
  SaveFileEntry,
  ViewerStats,
} from '../_viewer/types';

const INITIAL_STATS: ViewerStats = {
  mode: 'idle',
  wasmVersion: null,
  statusText: '就绪（按需加载 WASM 内核）',
  isBusy: false,
  hasMesh: false,
  voxels: '—',
  boundsText: '—',
  batches: '—',
  triangles: '—',
  openMs: '—',
  meshMs: '—',
  cacheLabel: '未加载',
  saveLabel: '未选择',
  skinsStatus: '—',
  dimensions: [],
  selectedDimension: 'overworld',
  defaultBounds: null,
};

interface BoundsFormState {
  minX: string;
  minY: string;
  minZ: string;
  maxX: string;
  maxY: string;
  maxZ: string;
}

const DEFAULT_BOUNDS_FORM: BoundsFormState = {
  minX: '-64',
  minY: '-64',
  minZ: '-64',
  maxX: '64',
  maxY: '319',
  maxZ: '64',
};

function boundsToForm(b: SaveBounds): BoundsFormState {
  return {
    minX: String(b.minX),
    minY: String(b.minY),
    minZ: String(b.minZ),
    maxX: String(b.maxX),
    maxY: String(b.maxY),
    maxZ: String(b.maxZ),
  };
}

function isMacPlatform(): boolean {
  if (typeof navigator === 'undefined') return false;
  const uaDataPlatform = (
    navigator as unknown as { userAgentData?: { platform?: string } }
  ).userAgentData?.platform;
  const raw = `${uaDataPlatform || ''} ${navigator.platform || ''} ${navigator.userAgent || ''}`;
  return /mac/i.test(raw);
}

export default function MtkWasmViewer() {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<MtkViewerEngine | null>(null);

  const sceneInputRef = useRef<HTMLInputElement | null>(null);
  const saveDirInputRef = useRef<HTMLInputElement | null>(null);

  const [stats, setStats] = useState<ViewerStats>(INITIAL_STATS);
  const [options, setOptions] = useState<MesherOptions>(DEFAULT_MESHER_OPTIONS);
  const [dimension, setDimension] = useState<string>('overworld');
  const [boundsForm, setBoundsForm] = useState<BoundsFormState>(DEFAULT_BOUNDS_FORM);
  const [boundsError, setBoundsError] = useState<string>('');
  const [errorBanner, setErrorBanner] = useState<string>('');
  const [showCompatHint, setShowCompatHint] = useState<boolean>(false);
  const [isDragActive, setIsDragActive] = useState<boolean>(false);

  // Lazy EULA-gated default asset cache confirmation state
  const [pendingEulaSelection, setPendingEulaSelection] = useState<{
    dimension: string;
    bounds: SaveBounds;
  } | null>(null);
  const [eulaDownloadProgress, setEulaDownloadProgress] = useState<{
    loaded: number;
    total: number | null;
  } | null>(null);
  const [eulaError, setEulaError] = useState<string>('');
  const [isDownloadingCache, setIsDownloadingCache] = useState<boolean>(false);

  const syncBoundsFromStats = useCallback((nextStats: ViewerStats) => {
    setStats(nextStats);
    if (nextStats.selectedDimension) {
      setDimension(nextStats.selectedDimension);
    }
    if (nextStats.defaultBounds) {
      setBoundsForm(boundsToForm(nextStats.defaultBounds));
    }
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const viewport = viewportRef.current;
    const shell = shellRef.current;
    if (!canvas || !viewport || !shell) return;

    const engine = new MtkViewerEngine(canvas, viewport, syncBoundsFromStats);
    engineRef.current = engine;

    let isSkippedByVisibility = false;
    let isTabHidden = document.hidden;

    const updatePauseState = () => {
      engine.setPaused(isSkippedByVisibility || isTabHidden);
    };

    const handleVisibilityChange = () => {
      isTabHidden = document.hidden;
      updatePauseState();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          isSkippedByVisibility = !entry.isIntersecting;
          updatePauseState();
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(shell);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      observer.disconnect();
      engine.dispose();
      engineRef.current = null;
    };
  }, [syncBoundsFromStats]);

  const handleLoadDemo = async () => {
    const engine = engineRef.current;
    if (!engine) return;
    setErrorBanner('');
    setShowCompatHint(false);
    try {
      await engine.loadDemoScene();
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : String(err));
    }
  };

  const handleSceneFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !engineRef.current) return;
    setErrorBanner('');
    setShowCompatHint(false);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      await engineRef.current.loadSceneBytes(bytes, file.name);
    } catch (err) {
      setErrorBanner(`场景加载失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const openEulaModalForSelection = useCallback((dim: string, bounds: SaveBounds) => {
    setEulaError('');
    setEulaDownloadProgress(null);
    setPendingEulaSelection({ dimension: dim, bounds });
  }, []);

  const afterSaveIndexed = useCallback(
    (bounds: SaveBounds) => {
      const engine = engineRef.current;
      setBoundsForm(boundsToForm(bounds));
      setBoundsError('');
      setShowCompatHint(false);
      if (engine && !engine.hasCache()) {
        const activeDim = engine.getStats().selectedDimension || 'overworld';
        openEulaModalForSelection(activeDim, bounds);
      }
    },
    [openEulaModalForSelection],
  );

  const handlePickSaveDirCompat = () => {
    setErrorBanner('');
    setShowCompatHint(false);
    saveDirInputRef.current?.click();
  };

  const handlePickSaveDir = async () => {
    setErrorBanner('');
    setShowCompatHint(false);
    // On macOS, Chromium's showDirectoryPicker blocks ~/Library/Application Support (PrismLauncher / official saves).
    // Route macOS directly to <input webkitdirectory> so users aren't trapped by OS system-file restrictions.
    if (isMacPlatform()) {
      saveDirInputRef.current?.click();
      return;
    }

    const pickerWindow = window as Window & {
      showDirectoryPicker?: (opts?: {
        mode?: 'read' | 'readwrite';
      }) => Promise<FileSystemDirectoryHandle>;
    };
    if (typeof pickerWindow.showDirectoryPicker === 'function' && engineRef.current) {
      try {
        const handle = await pickerWindow.showDirectoryPicker({ mode: 'read' });
        const entries = await collectFromDirectoryHandle(handle);
        const bounds = await engineRef.current.indexSaveEntries(entries, handle.name);
        afterSaveIndexed(bounds);
        return;
      } catch (err) {
        const errName = (err as { name?: string })?.name;
        if (errName === 'AbortError') return;
        console.warn('showDirectoryPicker blocked or failed:', err);
        setShowCompatHint(true);
        setErrorBanner(
          '浏览器目录选择器被系统目录限制拦截（常见于启动器数据目录），请点击右侧「兼容模式选目录」或直接将存档文件夹拖入视口。',
        );
        return;
      }
    }
    saveDirInputRef.current?.click();
  };

  const handleSaveDirInputChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0 || !engineRef.current) return;
    setErrorBanner('');
    setShowCompatHint(false);
    try {
      const filtered = files.filter((file) => {
        const rel =
          (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
        return !isIgnoredSavePath(rel);
      });
      if (filtered.length === 0) {
        throw new Error('所选目录中未包含有效的存档文件');
      }
      const firstRel =
        (filtered[0] as File & { webkitRelativePath?: string }).webkitRelativePath || '';
      const folderName = firstRel.split('/')[0] || '存档目录';
      const entries: SaveFileEntry[] = filtered.map((file) => {
        const rel =
          (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
        return [rel, async () => new Uint8Array(await file.arrayBuffer())] as const;
      });
      const bounds = await engineRef.current.indexSaveEntries(entries, folderName);
      afterSaveIndexed(bounds);
    } catch (err) {
      setErrorBanner(`存档读取失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragActive(false);
    const engine = engineRef.current;
    if (!engine) return;
    setErrorBanner('');
    setShowCompatHint(false);

    try {
      const items = Array.from(e.dataTransfer?.items || []);
      const dirEntries: Array<{ name: string; entries: SaveFileEntry[] }> = [];
      let droppedFile: File | null = null;

      for (const item of items) {
        const itemWithEntry = item as DataTransferItem & {
          webkitGetAsEntry?: () => WebkitEntryLike | null;
        };
        const webkitEntry = itemWithEntry.webkitGetAsEntry?.();
        if (webkitEntry?.isDirectory) {
          dirEntries.push({
            name: webkitEntry.name,
            entries: await collectFromWebkitEntry(webkitEntry, ''),
          });
        } else if (item.kind === 'file') {
          const f = item.getAsFile();
          if (f) droppedFile = f;
        }
      }

      if (dirEntries.length > 0) {
        const bounds = await engine.indexSaveEntries(dirEntries[0].entries, dirEntries[0].name);
        afterSaveIndexed(bounds);
        return;
      }

      const file = droppedFile || e.dataTransfer?.files?.[0];
      if (!file) return;
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (file.name.toLowerCase().endsWith('.mtkcache')) {
        setPendingEulaSelection(null);
        await engine.loadCacheBytes(bytes, file.name);
      } else {
        await engine.loadSceneBytes(bytes, file.name);
      }
    } catch (err) {
      setErrorBanner(`拖放加载失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleConfirmEulaAndLoad = async () => {
    const engine = engineRef.current;
    if (!engine || !pendingEulaSelection || isDownloadingCache) return;

    setIsDownloadingCache(true);
    setEulaError('');
    setErrorBanner('');
    setEulaDownloadProgress({ loaded: 0, total: null });

    try {
      await engine.ensureDefaultCache((loaded, total) => {
        setEulaDownloadProgress({ loaded, total });
      });
      const { dimension: targetDim, bounds: targetBounds } = pendingEulaSelection;
      setPendingEulaSelection(null);
      await engine.executeSaveSelection(targetDim, targetBounds, { refitCamera: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setEulaError(msg);
      setErrorBanner(msg);
    } finally {
      setIsDownloadingCache(false);
    }
  };

  const handleApplyBoundsSubmit = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const engine = engineRef.current;
    if (!engine) return;

    const entries = Object.entries(boundsForm) as Array<[keyof BoundsFormState, string]>;
    const parsed: Record<string, number> = {};
    for (const [key, raw] of entries) {
      const trimmed = raw.trim();
      if (!/^-?\d+$/.test(trimmed)) {
        setBoundsError(`坐标字段 ${key} 必须是整数`);
        return;
      }
      parsed[key] = Number.parseInt(trimmed, 10);
    }

    setBoundsError('');
    setErrorBanner('');
    const bounds: SaveBounds = {
      minX: Math.min(parsed.minX, parsed.maxX),
      minY: Math.min(parsed.minY, parsed.maxY),
      minZ: Math.min(parsed.minZ, parsed.maxZ),
      maxX: Math.max(parsed.minX, parsed.maxX),
      maxY: Math.max(parsed.minY, parsed.maxY),
      maxZ: Math.max(parsed.minZ, parsed.maxZ),
    };
    setBoundsForm(boundsToForm(bounds));

    if (!engine.hasCache()) {
      openEulaModalForSelection(dimension, bounds);
      return;
    }

    try {
      await engine.executeSaveSelection(dimension, bounds, { refitCamera: true });
    } catch (err) {
      setErrorBanner(`选区载入失败: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleResetSpawnBounds = () => {
    const b = engineRef.current?.computeSpawnBounds();
    if (b) {
      setBoundsForm(boundsToForm(b));
      setBoundsError('');
    }
  };

  const updateOption = <K extends keyof MesherOptions>(key: K, value: MesherOptions[K]) => {
    setOptions((prev) => {
      const next = { ...prev, [key]: value };
      void engineRef.current?.updateMesherOptions({ [key]: value }).catch((err) => {
        setErrorBanner(`参数更新失败: ${err instanceof Error ? err.message : String(err)}`);
      });
      return next;
    });
  };

  const hasSaveIndexed = stats.dimensions.length > 0;
  const progressPct =
    eulaDownloadProgress?.total && eulaDownloadProgress.total > 0
      ? Math.min(100, Math.round((eulaDownloadProgress.loaded / eulaDownloadProgress.total) * 100))
      : null;

  return (
    <div
      ref={shellRef}
      className="mtk-viewer-shell relative rounded-2xl border border-white/10 bg-[#0d1018]/90 backdrop-blur-xl shadow-2xl overflow-hidden"
    >
      {/* Hidden file inputs */}
      <input
        ref={sceneInputRef}
        type="file"
        accept=".mtkscene"
        className="sr-only"
        onChange={handleSceneFileChange}
      />
      <input
        ref={saveDirInputRef}
        type="file"
        multiple
        // @ts-expect-error webkitdirectory is supported by Chromium/WebKit/Firefox
        webkitdirectory=""
        directory=""
        className="sr-only"
        onChange={handleSaveDirInputChange}
      />

      {/* Top Studio Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-[#121622]">
        <div className="flex items-center gap-3 min-w-0">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#3f89fc]/15 text-[#7cb2ff] text-xs font-mono border border-[#3f89fc]/30">
            <Box className="w-3.5 h-3.5" />
            libmtk-wasm
          </span>
          <span
            aria-live="polite"
            className="text-xs sm:text-sm text-gray-300 truncate flex items-center gap-2"
          >
            {stats.isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin text-[#ea7601]" />}
            {stats.statusText}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleLoadDemo}
            disabled={stats.isBusy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#3f89fc] hover:bg-[#5397ff] disabled:opacity-50 text-white transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            示例场景
          </button>
          <button
            type="button"
            onClick={() => sceneInputRef.current?.click()}
            disabled={stats.isBusy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/5 hover:bg-white/10 text-gray-200 border border-white/10 transition-colors cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            .mtkscene
          </button>
          <button
            type="button"
            onClick={handlePickSaveDir}
            disabled={stats.isBusy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#ea7601]/20 hover:bg-[#ea7601]/30 text-[#ffb347] border border-[#ea7601]/40 transition-colors cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            选择存档目录
          </button>
        </div>
      </div>

      {errorBanner && (
        <div
          role="alert"
          className="px-4 py-2.5 bg-red-500/15 border-b border-red-500/30 text-xs text-red-200 flex flex-wrap items-center justify-between gap-2"
        >
          <span>{errorBanner}</span>
          <div className="flex items-center gap-3 shrink-0">
            {showCompatHint && (
              <button
                type="button"
                onClick={handlePickSaveDirCompat}
                className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white font-medium cursor-pointer"
              >
                兼容模式选目录
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setErrorBanner('');
                setShowCompatHint(false);
              }}
              className="text-red-300 hover:text-white underline cursor-pointer"
            >
              关闭
            </button>
          </div>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px]">
        {/* Left: 3D WebGL Viewport + Drop Zone */}
        <div
          ref={viewportRef}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragActive(true);
          }}
          onDragLeave={() => setIsDragActive(false)}
          onDrop={handleDrop}
          className={`relative h-[460px] sm:h-[540px] lg:h-[600px] overflow-hidden bg-[#162235] select-none transition-shadow ${
            isDragActive ? 'ring-2 ring-inset ring-[#3f89fc]' : ''
          }`}
        >
          <canvas ref={canvasRef} className="absolute inset-0 block w-full h-full outline-none" />

          {/* Empty / Landing Overlay */}
          {!stats.hasMesh && (
            <div className="absolute inset-0 z-10 flex p-4 sm:p-6 overflow-y-auto bg-gradient-to-b from-[#0f1523]/75 via-[#111827]/70 to-[#0d1018]/85 backdrop-blur-[2px]">
              <div className="m-auto max-w-md w-full text-center space-y-4 sm:space-y-5 p-5 sm:p-6 rounded-2xl border border-white/10 bg-[#141926]/90 shadow-2xl">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-[#3f89fc]/15 text-[#3f89fc] border border-[#3f89fc]/30 mx-auto">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-lg font-bold text-white">
                    浏览器本地 Rust + WASM 实时网格化
                  </h3>
                  <p className="text-xs sm:text-sm text-gray-400 leading-relaxed">
                    所有 `.mca` 区块解析、1.21+ 规范面剔除、Smooth AO 与图集材质均在本地浏览器 WASM 内存完成，
                    <span className="text-gray-200 font-medium">零数据上传服务器</span>。
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5 justify-center">
                  <button
                    type="button"
                    onClick={handleLoadDemo}
                    disabled={stats.isBusy}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold bg-[#3f89fc] hover:bg-[#5397ff] text-white shadow-lg shadow-[#3f89fc]/25 transition-all cursor-pointer disabled:opacity-50"
                  >
                    {stats.isBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Play className="w-4 h-4" />
                    )}
                    加载内置示例 (1.5 MB)
                  </button>
                  <button
                    type="button"
                    onClick={handlePickSaveDir}
                    disabled={stats.isBusy}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-white/5 hover:bg-white/10 text-gray-100 border border-white/15 transition-colors cursor-pointer"
                  >
                    <FolderOpen className="w-4 h-4 text-[#ea7601]" />
                    打开本地存档
                  </button>
                </div>

                <div className="space-y-1.5 text-[11px] text-gray-500 leading-relaxed">
                  <p>
                    也支持直接将 Minecraft 存档文件夹或 <code className="text-gray-300">.mtkscene</code> 拖入此处
                  </p>
                  <p className="text-gray-400">
                    macOS 用户若从 <code className="text-gray-300">~/Library/Application Support/PrismLauncher</code> 打开存档，可点击「打开本地存档」或直接拖入世界目录；首次加载存档将在确认 Mojang EULA 后按需获取默认资产缓存（~17.0 MB）。
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Drag Over Hint */}
          {isDragActive && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#3f89fc]/20 backdrop-blur-xs pointer-events-none">
              <div className="px-5 py-3 rounded-xl bg-[#0d1018]/90 border border-[#3f89fc] text-sm font-semibold text-white shadow-xl">
                释放以加载 Minecraft 存档目录 / .mtkscene / .mtkcache
              </div>
            </div>
          )}

          {/* Floating Viewport Controls */}
          {stats.hasMesh && (
            <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
              <span className="px-2.5 py-1 rounded-md bg-black/55 backdrop-blur-md text-[11px] text-gray-300 border border-white/10">
                左键旋转 · 右键平移 · 滚轮缩放
              </span>
              <button
                type="button"
                onClick={() => engineRef.current?.fitCameraToWorld()}
                className="pointer-events-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/65 hover:bg-black/85 backdrop-blur-md text-xs text-white border border-white/15 transition-colors cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5 text-[#3f89fc]" />
                重置视角
              </button>
            </div>
          )}
        </div>

        {/* Right: Inspector & Controls Panel */}
        <aside className="border-t lg:border-t-0 lg:border-l border-white/10 bg-[#10131d] p-4 space-y-5 overflow-y-auto max-h-[600px] custom-scrollbar text-xs">
          {/* Save & Cache Status */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#3f89fc]" />
                本地存档管线 (S2)
              </h4>
              <button
                type="button"
                onClick={handlePickSaveDirCompat}
                disabled={stats.isBusy}
                title="绕过 showDirectoryPicker 系统目录限制（适用于 PrismLauncher 等目录）"
                className="text-[11px] text-[#7cb2ff] hover:text-white underline disabled:opacity-40 cursor-pointer"
              >
                兼容模式选目录
              </button>
            </div>
            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-1.5">
              <div className="flex justify-between gap-2">
                <span className="text-gray-500">资产缓存</span>
                <span className="text-gray-200 font-mono truncate max-w-[180px]" title={stats.cacheLabel}>
                  {stats.cacheLabel}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-gray-500">当前存档</span>
                <span className="text-gray-200 font-mono truncate max-w-[180px]" title={stats.saveLabel}>
                  {stats.saveLabel}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-gray-500">头颅皮肤</span>
                <span className="text-gray-300 font-mono">{stats.skinsStatus}</span>
              </div>
            </div>

            <form onSubmit={handleApplyBoundsSubmit} className="space-y-2.5 pt-1">
              <div>
                <label htmlFor="mtk-save-dim" className="block text-[11px] text-gray-400 mb-1">
                  目标维度
                </label>
                <select
                  id="mtk-save-dim"
                  disabled={!hasSaveIndexed || stats.isBusy}
                  value={dimension}
                  onChange={(e) => setDimension(e.target.value)}
                  className="w-full rounded-lg bg-[#171c2b] border border-white/10 px-2.5 py-1.5 text-gray-200 disabled:opacity-45"
                >
                  {(stats.dimensions.length > 0 ? stats.dimensions : ['overworld']).map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ['minX', 'Min X'],
                    ['minY', 'Min Y'],
                    ['minZ', 'Min Z'],
                    ['maxX', 'Max X'],
                    ['maxY', 'Max Y'],
                    ['maxZ', 'Max Z'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="block">
                    <span className="block text-[10px] text-gray-500 mb-0.5">{label}</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      disabled={!hasSaveIndexed}
                      value={boundsForm[key]}
                      onChange={(e) => {
                        setBoundsError('');
                        setBoundsForm((prev) => ({ ...prev, [key]: e.target.value }));
                      }}
                      className="w-full rounded-md bg-[#171c2b] border border-white/10 px-2 py-1 text-gray-200 font-mono text-[11px] disabled:opacity-45"
                    />
                  </label>
                ))}
              </div>

              {boundsError && <p className="text-[11px] text-red-400">{boundsError}</p>}

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={!hasSaveIndexed || stats.isBusy}
                  onClick={handleResetSpawnBounds}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10 disabled:opacity-40 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  出生点范围
                </button>
                <button
                  type="submit"
                  disabled={!hasSaveIndexed || stats.isBusy}
                  className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#ea7601] hover:bg-[#ff8814] text-white font-medium disabled:opacity-40 cursor-pointer"
                >
                  加载选区
                </button>
              </div>
            </form>
          </section>

          <hr className="border-white/10" />

          {/* Mesher & Shader Options */}
          <section className="space-y-3">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-[#ea7601]" />
              网格化与着色参数
            </h4>

            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['enableAo', 'Smooth AO'],
                  ['meshFluids', '流体网格'],
                  ['enableCtm', 'CTM 连接纹理'],
                  ['enableAnimatedTextures', '动态贴图帧'],
                  ['enableGreedyMeshing', '贪婪网格合并'],
                  ['allowNetworkSkins', '联网头颅皮肤'],
                ] as const
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white/[0.03] border border-white/5 cursor-pointer hover:border-white/15"
                >
                  <input
                    type="checkbox"
                    checked={options[key]}
                    onChange={(e) => updateOption(key, e.target.checked)}
                    className="accent-[#3f89fc] rounded"
                  />
                  <span className="text-gray-200">{label}</span>
                </label>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 items-end">
              <label className="block">
                <span className="block text-[11px] text-gray-400 mb-1">树叶剔除策略</span>
                <select
                  value={options.leavesCullMode}
                  onChange={(e) => updateOption('leavesCullMode', e.target.value as LeavesCullMode)}
                  className="w-full rounded-lg bg-[#171c2b] border border-white/10 px-2 py-1.5 text-gray-200"
                >
                  <option value="fancy">Fancy (原版级)</option>
                  <option value="fast">Fast (实心优化)</option>
                  <option value="single_face">Single Face</option>
                  <option value="none">None (不剔除)</option>
                </select>
              </label>

              <label className="block">
                <span className="flex justify-between text-[11px] text-gray-400 mb-1">
                  <span>主光强度</span>
                  <span className="font-mono text-gray-200">{options.sunIntensity.toFixed(1)}</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={5}
                  step={0.1}
                  value={options.sunIntensity}
                  onChange={(e) => updateOption('sunIntensity', Number(e.target.value))}
                  className="w-full accent-[#ea7601]"
                />
              </label>
            </div>
          </section>

          <hr className="border-white/10" />

          {/* Telemetry */}
          <section className="space-y-2">
            <h4 className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">
              实时遥测
            </h4>
            <div className="grid grid-cols-2 gap-2">
              {[
                ['体素数', stats.voxels],
                ['选区尺寸', stats.boundsText],
                ['图集批次', stats.batches],
                ['三角面数', stats.triangles],
                ['解包耗时', stats.openMs],
                ['网格耗时', stats.meshMs],
              ].map(([label, val]) => (
                <div
                  key={label}
                  className="rounded-lg bg-white/[0.03] border border-white/5 px-2.5 py-2"
                >
                  <div className="text-[10px] text-gray-500">{label}</div>
                  <div className="text-xs font-mono text-gray-100 mt-0.5 truncate">{val}</div>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>

      {/* Mojang EULA Confirmation Modal (Lazy Default Asset Cache Gate) */}
      {pendingEulaSelection && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="mtk-eula-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        >
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#151824] text-white shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#ea7601]/15 border border-[#ea7601]/40 text-[#ffb347] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="mtk-eula-title" className="text-base sm:text-lg font-bold text-white">
                    确认 Minecraft / Mojang EULA
                  </h3>
                  <p className="text-xs text-gray-400">
                    首次读取本地存档需按需获取默认资产缓存（~17.0 MB）
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isDownloadingCache}
                onClick={() => setPendingEulaSelection(null)}
                aria-label="关闭确认窗口"
                className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 disabled:opacity-40 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-xl bg-white/[0.03] border border-white/10 p-4 space-y-2.5 text-xs sm:text-sm text-gray-300 leading-relaxed">
              <p>
                已成功索引存档 <span className="text-white font-medium">{stats.saveLabel}</span>。
                由于浏览器 WASM 引擎未内置原版方块模型与贴图，渲染本地存档需要从资产节点懒加载预烘焙的{' '}
                <strong className="text-[#7cb2ff]">MC 26.2 + SPBR 22.5</strong> 资产缓存（约{' '}
                <strong className="text-white">17.0 MB</strong>），并仅缓存在当前浏览器会话内存中。
              </p>
              <p className="text-xs text-gray-400">
                该缓存包含受 Mojang Studios 版权保护的衍生资源，继续加载即表示您已阅读并同意{' '}
                <a
                  href="https://www.minecraft.net/eula"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#7cb2ff] hover:text-white underline"
                >
                  Minecraft / Mojang EULA
                  <ExternalLink className="w-3 h-3" />
                </a>
                。若您有自备的 <code className="text-gray-200">.mtkcache</code> 文件，也可关闭本弹窗并直接拖入视口。
              </p>
            </div>

            {isDownloadingCache && eulaDownloadProgress && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-gray-300 font-mono">
                  <span className="flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#ea7601]" />
                    正在下载默认资产缓存…
                  </span>
                  <span>
                    {(eulaDownloadProgress.loaded / (1024 * 1024)).toFixed(1)}
                    {eulaDownloadProgress.total
                      ? ` / ${(eulaDownloadProgress.total / (1024 * 1024)).toFixed(1)} MB (${progressPct ?? 0}%)`
                      : ' MB'}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#3f89fc] to-[#ea7601] transition-all duration-150"
                    style={{ width: `${progressPct ?? 35}%` }}
                  />
                </div>
              </div>
            )}

            {eulaError && (
              <div
                role="alert"
                className="rounded-xl bg-red-500/15 border border-red-500/30 px-3.5 py-2.5 text-xs text-red-200 leading-relaxed"
              >
                {eulaError}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-1">
              <button
                type="button"
                disabled={isDownloadingCache}
                onClick={() => setPendingEulaSelection(null)}
                className="px-4 py-2 rounded-xl text-xs sm:text-sm font-medium bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10 disabled:opacity-40 cursor-pointer"
              >
                取消
              </button>
              <button
                type="button"
                disabled={isDownloadingCache}
                onClick={() => void handleConfirmEulaAndLoad()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-[#ea7601] hover:bg-[#ff8814] text-white shadow-lg shadow-[#ea7601]/25 disabled:opacity-50 cursor-pointer"
              >
                {isDownloadingCache && <Loader2 className="w-4 h-4 animate-spin" />}
                {eulaError ? '重试下载并加载' : '同意 EULA 并下载加载 (~17.0 MB)'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
