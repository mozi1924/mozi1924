import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  DEFAULT_MESHER_OPTIONS,
  VIEWER_CONFIG,
  defaultHeightRangeForLevel,
} from './config';
import { createMtkPbrMaterial, loadAtlasTexture, type TextureReader } from './material';
import { normalizeSaveFileList } from './saveFs';
import { resolveSkinsInBackground } from './skins';
import type {
  IndexedSaveSource,
  MesherOptions,
  SaveBounds,
  SaveFileEntry,
  SaveInspectInfo,
  SkinRequest,
  ViewerMode,
  ViewerStats,
} from './types';
import init, {
  init_panic_hook,
  version,
  WasmAssetCache,
  WasmMesherConfig,
  WasmSaveWorld,
  WasmScenePackage,
  type InitOutput,
} from './wasm/mtk_wasm.js';

interface ScenePackageManifest {
  voxel_count?: number;
  bounds?: [number, number, number, number, number, number];
  capabilities?: {
    has_dynamic_entities?: boolean;
  };
}

interface CacheManifest {
  fingerprint?: string;
  format_version?: number;
}

interface RegionPlan {
  regions: Array<{ rx: number; rz: number; path: string }>;
  external_chunks: Array<{ cx: number; cz: number; path: string }>;
}

interface SaveLoadSummary {
  voxel_count?: number;
  bounds?: [number, number, number, number, number, number];
}

export class MtkViewerEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly container: HTMLElement;
  private readonly onStatsChange: (stats: ViewerStats) => void;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly worldGroup: THREE.Group;
  private readonly resizeObserver: ResizeObserver;
  private animStartMs = performance.now();

  private wasmModule: InitOutput | null = null;
  private wasmInitPromise: Promise<InitOutput> | null = null;
  private wasmPanicHooked = false;

  private activeScenePkg: WasmScenePackage | null = null;
  private activeCache: WasmAssetCache | null = null;
  private activeSaveWorld: WasmSaveWorld | null = null;
  private indexedSaveSource: IndexedSaveSource | null = null;
  private activeMode: ViewerMode = 'idle';

  private mesherOptions: MesherOptions = { ...DEFAULT_MESHER_OPTIONS };
  private activeAnimationUniforms: Array<{ value: number }> = [];
  private fetchedSkinCache = new Map<string, Uint8Array | null>();
  private sceneRadius = 50;
  private sceneCenter = new THREE.Vector3(0, 16, 0);

  private rafId = 0;
  private isPaused = false;
  private isDisposed = false;
  private skinFetchGeneration = 0;
  private lastViewportWidth = 0;
  private lastViewportHeight = 0;
  private lastViewportDpr = 0;

  private stats: ViewerStats = {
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

  constructor(
    canvas: HTMLCanvasElement,
    container: HTMLElement,
    onStatsChange: (stats: ViewerStats) => void,
  ) {
    this.canvas = canvas;
    this.container = container;
    this.onStatsChange = onStatsChange;

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = VIEWER_CONFIG.scene.exposure;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(VIEWER_CONFIG.scene.backgroundColor);
    this.scene.fog = new THREE.FogExp2(
      VIEWER_CONFIG.scene.backgroundColor,
      VIEWER_CONFIG.scene.fogDensity,
    );

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 2000);
    this.camera.position.set(48, 42, 64);

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;

    this.scene.add(new THREE.HemisphereLight(0xdff0ff, 0x3b4438, 1.05));

    this.sunLight = new THREE.DirectionalLight(0xfff6e5, this.mesherOptions.sunIntensity);
    this.sunLight.position.set(80, 140, 60);
    this.scene.add(this.sunLight);

    const fillLight = new THREE.DirectionalLight(0x9bc4ff, 0.45);
    fillLight.position.set(-70, 40, -60);
    this.scene.add(fillLight);

    this.worldGroup = new THREE.Group();
    this.scene.add(this.worldGroup);

    this.resizeObserver = new ResizeObserver(() => this.resizeViewport());
    this.resizeObserver.observe(this.container);
    this.resizeViewport();
    this.emitStats();
    this.startLoop();
  }

  private emitStats(patch?: Partial<ViewerStats>): void {
    if (patch) {
      this.stats = { ...this.stats, ...patch };
    }
    this.onStatsChange(this.stats);
  }

  public getStats(): ViewerStats {
    return this.stats;
  }

  public resizeViewport(): void {
    if (this.isDisposed) return;
    const rect = this.container.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (
      w === this.lastViewportWidth &&
      h === this.lastViewportHeight &&
      dpr === this.lastViewportDpr
    ) {
      return;
    }
    this.lastViewportWidth = w;
    this.lastViewportHeight = h;
    this.lastViewportDpr = dpr;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  private tick = (): void => {
    if (this.isDisposed || this.isPaused) {
      this.rafId = 0;
      return;
    }
    const elapsed = (performance.now() - this.animStartMs) * 0.001;
    const animEnabled = this.mesherOptions.enableAnimatedTextures;
    for (const u of this.activeAnimationUniforms) {
      u.value = animEnabled ? elapsed : 0.0;
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.rafId = requestAnimationFrame(this.tick);
  };

  private startLoop(): void {
    if (!this.rafId && !this.isPaused && !this.isDisposed) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  public setPaused(paused: boolean): void {
    if (this.isDisposed || this.isPaused === paused) return;
    this.isPaused = paused;
    if (paused) {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
    } else {
      this.startLoop();
    }
  }

  public async ensureWasm(): Promise<InitOutput> {
    if (this.wasmModule) return this.wasmModule;
    if (!this.wasmInitPromise) {
      this.emitStats({
        isBusy: true,
        statusText: '正在初始化 libmtk WASM 内核…',
      });
      this.wasmInitPromise = init({
        module_or_path: '/mtk-assets/wasm/mtk_wasm_bg.wasm',
      })
        .then((mod) => {
          if (!this.wasmPanicHooked) {
            init_panic_hook();
            this.wasmPanicHooked = true;
          }
          this.wasmModule = mod;
          this.emitStats({
            wasmVersion: version(),
            statusText: `WASM v${version()} 就绪`,
            isBusy: false,
          });
          return mod;
        })
        .catch((err) => {
          this.wasmInitPromise = null;
          this.emitStats({
            isBusy: false,
            statusText: `WASM 初始化失败: ${err instanceof Error ? err.message : String(err)}`,
          });
          throw err;
        });
    }
    return this.wasmInitPromise;
  }

  private activeTextureReader(): TextureReader | null {
    if (this.activeMode === 'save' && this.activeSaveWorld) return this.activeSaveWorld;
    if (this.activeMode === 'scene' && this.activeScenePkg) return this.activeScenePkg;
    return null;
  }

  private clearWorld(): void {
    this.activeAnimationUniforms = [];
    while (this.worldGroup.children.length > 0) {
      const child = this.worldGroup.children[0];
      this.worldGroup.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        for (const m of mats) {
          const texList = (m.userData?.mtkTextures as THREE.Texture[] | undefined) || [];
          for (const tex of texList) {
            tex.dispose();
          }
          m.dispose();
        }
      }
    }
  }

  public fitCameraToWorld(): void {
    const box = new THREE.Box3().setFromObject(this.worldGroup);
    if (box.isEmpty()) return;
    const sphere = new THREE.Sphere();
    box.getBoundingSphere(sphere);
    this.sceneCenter.copy(sphere.center);
    this.sceneRadius = Math.max(sphere.radius, 8);
    this.controls.target.copy(this.sceneCenter);
    this.camera.position.set(
      this.sceneCenter.x + this.sceneRadius * 1.15,
      this.sceneCenter.y + this.sceneRadius * 0.72,
      this.sceneCenter.z + this.sceneRadius * 1.15,
    );
    this.camera.near = Math.max(0.1, this.sceneRadius * 0.002);
    this.camera.far = Math.max(1000, this.sceneRadius * 12);
    this.camera.updateProjectionMatrix();
    this.controls.update();
  }

  private buildMesherConfig(): WasmMesherConfig {
    const cfg = new WasmMesherConfig();
    cfg.enable_ao = this.mesherOptions.enableAo;
    cfg.mesh_fluids = this.mesherOptions.meshFluids;
    cfg.enable_ctm = this.mesherOptions.enableCtm;
    cfg.enable_animated_textures = this.mesherOptions.enableAnimatedTextures;
    cfg.enable_greedy_meshing = this.mesherOptions.enableGreedyMeshing;
    cfg.leaves_cull_mode = this.mesherOptions.leavesCullMode;
    return cfg;
  }

  public async rebuildActiveScene({ refitCamera = false } = {}): Promise<void> {
    const source = this.activeTextureReader();
    if (!source || !this.wasmModule || this.isDisposed) return;

    this.emitStats({ isBusy: true, statusText: '正在构建网格…' });

    const t0 = performance.now();
    const renderScene =
      this.activeMode === 'save' && this.activeSaveWorld
        ? this.activeSaveWorld.build_render_scene(this.buildMesherConfig())
        : this.activeScenePkg!.build_render_scene(this.buildMesherConfig());
    const meshMs = performance.now() - t0;

    try {
      this.clearWorld();

      const batchCount = renderScene.batch_count;
      const totalTris = renderScene.total_triangles;

      const texCache = new Map<string, THREE.Texture | null>();
      const getTex = async (
        chunkId: string | undefined,
        opts: { srgb: boolean; isAnimated: boolean },
      ): Promise<THREE.Texture | null> => {
        if (!chunkId) return null;
        if (!texCache.has(chunkId)) {
          texCache.set(chunkId, await loadAtlasTexture(source, chunkId, opts));
        }
        return texCache.get(chunkId) ?? null;
      };

      for (let i = 0; i < batchCount; i++) {
        const batch = renderScene.take_batch(i);
        try {
          const geom = new THREE.BufferGeometry();
          const mem = this.wasmModule.memory.buffer;

          // Slice once out of WASM linear memory so `batch.free()` and future memory growth stay safe.
          geom.setAttribute(
            'position',
            new THREE.BufferAttribute(
              new Float32Array(mem, batch.positions_ptr(), batch.positions_len()).slice(),
              3,
            ),
          );
          geom.setAttribute(
            'normal',
            new THREE.BufferAttribute(
              new Float32Array(mem, batch.normals_ptr(), batch.normals_len()).slice(),
              3,
            ),
          );
          geom.setAttribute(
            'uv',
            new THREE.BufferAttribute(
              new Float32Array(mem, batch.uvs_ptr(), batch.uvs_len()).slice(),
              2,
            ),
          );
          geom.setAttribute(
            'mtkColor',
            new THREE.BufferAttribute(
              new Float32Array(mem, batch.colors_ptr(), batch.colors_len()).slice(),
              4,
            ),
          );
          geom.setAttribute(
            'mtkTintWeights',
            new THREE.BufferAttribute(
              new Float32Array(mem, batch.tint_weights_ptr(), batch.tint_weights_len()).slice(),
              2,
            ),
          );
          geom.setAttribute(
            'mtkUvTransform',
            new THREE.BufferAttribute(
              new Float32Array(mem, batch.uv_transforms_ptr(), batch.uv_transforms_len()).slice(),
              4,
            ),
          );
          geom.setIndex(
            new THREE.BufferAttribute(
              new Uint32Array(mem, batch.indices_ptr(), batch.indices_len()).slice(),
              1,
            ),
          );

          const hasAnimAttrs = batch.has_animation;
          if (hasAnimAttrs) {
            geom.setAttribute(
              'mtkAnimTiming',
              new THREE.BufferAttribute(
                new Float32Array(mem, batch.anim_timings_ptr(), batch.anim_timings_len()).slice(),
                3,
              ),
            );
            geom.setAttribute(
              'mtkAnimFrameSize',
              new THREE.BufferAttribute(
                new Float32Array(
                  mem,
                  batch.anim_frame_sizes_ptr(),
                  batch.anim_frame_sizes_len(),
                ).slice(),
                3,
              ),
            );
          }

          const isAnimated = batch.is_animated;
          const [albedoTex, overlayTex, normalTex, ormTex, auxTex] = await Promise.all([
            getTex(batch.albedo_chunk_id, { srgb: true, isAnimated }),
            getTex(batch.overlay_chunk_id, { srgb: true, isAnimated }),
            getTex(batch.normal_chunk_id, { srgb: false, isAnimated }),
            getTex(batch.orm_chunk_id, { srgb: false, isAnimated }),
            getTex(batch.aux_chunk_id, { srgb: false, isAnimated }),
          ]);

          if (this.isDisposed) return;

          const mat = createMtkPbrMaterial({
            albedoTex,
            overlayTex,
            normalTex,
            ormTex,
            auxTex,
            isAnimated,
            hasAnimAttrs,
            materialConfig: VIEWER_CONFIG.material,
            animationUniforms: this.activeAnimationUniforms,
          });

          const mesh = new THREE.Mesh(geom, mat);
          mesh.renderOrder = isAnimated ? 1 : 0;
          this.worldGroup.add(mesh);
        } finally {
          batch.free();
        }
      }

      if (refitCamera) this.fitCameraToWorld();

      this.emitStats({
        isBusy: false,
        hasMesh: batchCount > 0,
        batches: String(batchCount),
        triangles: totalTris.toLocaleString(),
        meshMs: `${meshMs.toFixed(1)} ms`,
        statusText: batchCount > 0 ? '渲染就绪' : '选区内无可见几何体',
      });
    } finally {
      renderScene.free();
    }
  }

  public async loadDemoScene(): Promise<void> {
    await this.ensureWasm();
    this.emitStats({ isBusy: true, statusText: '正在获取内置示例场景…' });
    const resp = await fetch('/mtk-assets/demo.mtkscene');
    if (!resp.ok) {
      this.emitStats({ isBusy: false, statusText: `示例场景下载失败: HTTP ${resp.status}` });
      throw new Error(`HTTP ${resp.status} for demo.mtkscene`);
    }
    const bytes = new Uint8Array(await resp.arrayBuffer());
    await this.loadSceneBytes(bytes, 'demo.mtkscene');
  }

  public async loadSceneBytes(bytes: Uint8Array, label: string): Promise<void> {
    await this.ensureWasm();
    this.skinFetchGeneration += 1;
    this.emitStats({ isBusy: true, statusText: `解析 ${label}…` });

    if (this.activeScenePkg) {
      this.activeScenePkg.free();
      this.activeScenePkg = null;
    }

    const t0 = performance.now();
    this.activeScenePkg = WasmScenePackage.from_bytes(bytes);
    const openMs = performance.now() - t0;
    this.activeMode = 'scene';

    const meta = JSON.parse(this.activeScenePkg.metadata_json()) as {
      manifest?: ScenePackageManifest;
    };
    const mf = meta.manifest || {};
    this.emitStats({
      mode: 'scene',
      voxels: (mf.voxel_count ?? 0).toLocaleString(),
      boundsText: mf.bounds ? `${mf.bounds[3]}×${mf.bounds[4]}×${mf.bounds[5]}` : '—',
      openMs: `${openMs.toFixed(1)} ms`,
      skinsStatus: mf.capabilities?.has_dynamic_entities ? '已内嵌' : '0',
    });

    await this.rebuildActiveScene({ refitCamera: true });
  }

  public async loadCacheBytes(
    bytes: Uint8Array,
    label: string,
    { autoLoadIndexedSave = true }: { autoLoadIndexedSave?: boolean } = {},
  ): Promise<void> {
    await this.ensureWasm();
    this.skinFetchGeneration += 1;
    this.emitStats({ isBusy: true, statusText: `加载缓存 ${label}…` });

    if (this.activeSaveWorld) {
      this.activeSaveWorld.free();
      this.activeSaveWorld = null;
    }
    if (this.activeCache) {
      this.activeCache.free();
      this.activeCache = null;
    }

    const t0 = performance.now();
    this.activeCache = WasmAssetCache.from_bytes(bytes);
    const openMs = performance.now() - t0;

    const meta = JSON.parse(this.activeCache.metadata_json()) as {
      manifest?: CacheManifest;
    };
    const mf = meta.manifest || {};
    const cacheLabel = `${mf.fingerprint ? mf.fingerprint.slice(0, 14) : label} (v${mf.format_version ?? '?'})`;

    this.emitStats({
      cacheLabel,
      openMs: `${openMs.toFixed(1)} ms`,
      isBusy: false,
    });

    if (autoLoadIndexedSave && this.indexedSaveSource && this.stats.defaultBounds) {
      await this.executeSaveSelection(
        this.stats.selectedDimension || 'overworld',
        this.stats.defaultBounds,
        { refitCamera: true },
      );
    } else if (!this.indexedSaveSource) {
      this.emitStats({ statusText: '缓存已就绪，请选择存档目录' });
    }
  }

  public async ensureDefaultCache(
    onProgress?: (loadedBytes: number, totalBytes: number | null) => void,
  ): Promise<void> {
    if (this.activeCache) return;
    await this.ensureWasm();

    this.emitStats({
      isBusy: true,
      statusText: '正在获取默认资产缓存 (MC 26.2 + SPBR)…',
    });

    let resp: Response;
    try {
      resp = await fetch(VIEWER_CONFIG.defaultAssetCacheUrl);
    } catch {
      this.emitStats({
        isBusy: false,
        statusText: '默认资产缓存下载失败（离线或网络不可达）',
      });
      throw new Error(
        '无法连接资产缓存服务器（可能处于离线状态、网络受限或资源尚未上传），请检查网络后重试，或直接将本地 .mtkcache 拖入视口。',
      );
    }

    if (!resp.ok) {
      this.emitStats({
        isBusy: false,
        statusText: `默认资产缓存暂未就绪 (HTTP ${resp.status})`,
      });
      throw new Error(
        `默认资产缓存暂未就绪或不可用 (HTTP ${resp.status})，请稍后重试，或直接将本地 .mtkcache 拖入视口。`,
      );
    }

    const lenHeader = resp.headers.get('Content-Length');
    const parsedTotal = lenHeader ? Number.parseInt(lenHeader, 10) : NaN;
    const totalBytes = Number.isFinite(parsedTotal) && parsedTotal > 0 ? parsedTotal : null;

    let bytes: Uint8Array;
    if (resp.body) {
      const reader = resp.body.getReader();
      const chunks: Uint8Array[] = [];
      let loadedBytes = 0;
      let lastEmitMs = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value && value.byteLength > 0) {
          chunks.push(value);
          loadedBytes += value.byteLength;
          const now = performance.now();
          if (now - lastEmitMs >= 120) {
            lastEmitMs = now;
            onProgress?.(loadedBytes, totalBytes);
            const loadedMb = (loadedBytes / (1024 * 1024)).toFixed(1);
            const progressText = totalBytes
              ? `正在下载默认资产缓存 ${loadedMb} / ${(totalBytes / (1024 * 1024)).toFixed(1)} MB (${Math.min(100, Math.round((loadedBytes / totalBytes) * 100))}%)…`
              : `正在下载默认资产缓存 ${loadedMb} MB…`;
            this.emitStats({ isBusy: true, statusText: progressText });
          }
        }
      }

      onProgress?.(loadedBytes, totalBytes ?? loadedBytes);
      bytes = new Uint8Array(loadedBytes);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
    } else {
      const buf = new Uint8Array(await resp.arrayBuffer());
      onProgress?.(buf.byteLength, totalBytes ?? buf.byteLength);
      bytes = buf;
    }

    await this.loadCacheBytes(bytes, 'default-26.2-spbr-v21.mtkcache', {
      autoLoadIndexedSave: false,
    });
  }

  public async indexSaveEntries(
    entries: SaveFileEntry[],
    folderLabel: string,
  ): Promise<SaveBounds> {
    await this.ensureWasm();
    this.skinFetchGeneration += 1;
    this.emitStats({ isBusy: true, statusText: `索引存档 ${folderLabel}…` });

    const normalized = normalizeSaveFileList(entries);
    const levelBytes = await normalized.readFile('level.dat');
    const inspect = JSON.parse(
      WasmSaveWorld.inspect_level(levelBytes, normalized.relPaths),
    ) as SaveInspectInfo;

    this.indexedSaveSource = {
      rootName: folderLabel || inspect.level.level_name,
      relPaths: normalized.relPaths,
      readFile: normalized.readFile,
      inspect,
    };

    const [sx, , sz] = inspect.level.spawn || [0, 64, 0];
    const r = VIEWER_CONFIG.selection.defaultRadius;
    const { minY, maxY } = defaultHeightRangeForLevel(inspect.level);
    const defaultBounds: SaveBounds = {
      minX: sx - r,
      minY,
      minZ: sz - r,
      maxX: sx + r,
      maxY,
      maxZ: sz + r,
    };

    const dims = inspect.dimensions.length > 0 ? inspect.dimensions : ['overworld'];
    const selectedDimension = dims[0];

    this.emitStats({
      saveLabel: `${inspect.level.level_name} (${inspect.level.version_name})`,
      dimensions: dims,
      selectedDimension,
      defaultBounds,
      isBusy: false,
    });

    if (this.activeCache) {
      await this.executeSaveSelection(selectedDimension, defaultBounds, {
        refitCamera: true,
      });
    } else {
      this.emitStats({
        statusText: `存档已索引 (${inspect.level.level_name})，待确认 EULA 后加载默认资产缓存`,
      });
    }

    return defaultBounds;
  }

  public computeSpawnBounds(): SaveBounds | null {
    const level = this.indexedSaveSource?.inspect?.level;
    if (!level) return null;
    const [sx, , sz] = level.spawn || [0, 64, 0];
    const r = VIEWER_CONFIG.selection.defaultRadius;
    const { minY, maxY } = defaultHeightRangeForLevel(level);
    return {
      minX: sx - r,
      minY,
      minZ: sz - r,
      maxX: sx + r,
      maxY,
      maxZ: sz + r,
    };
  }

  public async executeSaveSelection(
    dimension: string,
    bounds: SaveBounds,
    { refitCamera = true } = {},
  ): Promise<void> {
    if (!this.activeCache || !this.indexedSaveSource) return;
    await this.ensureWasm();

    const gen = ++this.skinFetchGeneration;
    this.emitStats({
      isBusy: true,
      selectedDimension: dimension,
      statusText: '规划并读取区块…',
    });

    const t0 = performance.now();
    if (!this.activeSaveWorld) {
      this.activeSaveWorld = new WasmSaveWorld(this.activeCache);
    }

    const plan = JSON.parse(
      WasmSaveWorld.plan_region_files(
        dimension,
        bounds.minX,
        bounds.minY,
        bounds.minZ,
        bounds.maxX,
        bounds.maxY,
        bounds.maxZ,
        this.indexedSaveSource.relPaths,
      ),
    ) as RegionPlan;

    const source = this.indexedSaveSource;
    const regionBlobs = await Promise.all(
      plan.regions.map(async (r) => ({
        rx: r.rx,
        rz: r.rz,
        data: await source.readFile(r.path),
      })),
    );
    const extBlobs = await Promise.all(
      plan.external_chunks.map(async (c) => ({
        cx: c.cx,
        cz: c.cz,
        data: await source.readFile(c.path),
      })),
    );

    for (const [key, bytes] of this.fetchedSkinCache.entries()) {
      if (bytes) {
        this.activeSaveWorld.register_skin_png(key, bytes);
      }
    }

    const summary = JSON.parse(
      this.activeSaveWorld.load_regions(
        regionBlobs,
        extBlobs,
        bounds.minX,
        bounds.minY,
        bounds.minZ,
        bounds.maxX,
        bounds.maxY,
        bounds.maxZ,
      ),
    ) as SaveLoadSummary;
    const openMs = performance.now() - t0;

    this.activeMode = 'save';
    this.emitStats({
      mode: 'save',
      voxels: (summary.voxel_count ?? 0).toLocaleString(),
      boundsText: summary.bounds
        ? `${summary.bounds[3]}×${summary.bounds[4]}×${summary.bounds[5]}`
        : '—',
      openMs: `${openMs.toFixed(1)} ms`,
    });

    await this.rebuildActiveScene({ refitCamera });

    if (!this.activeSaveWorld || this.isDisposed) return;

    const pending = JSON.parse(
      this.activeSaveWorld.pending_skin_requests_json(),
    ) as SkinRequest[];

    if (pending.length === 0) {
      this.emitStats({ skinsStatus: '0 (无需拉取)' });
    } else if (!this.mesherOptions.allowNetworkSkins) {
      this.emitStats({ skinsStatus: `0/${pending.length} (已禁用联网)` });
    } else {
      const saveWorld = this.activeSaveWorld;
      void resolveSkinsInBackground({
        saveWorld,
        pending,
        skinCache: this.fetchedSkinCache,
        skinConfig: VIEWER_CONFIG.skins,
        isCurrent: () =>
          !this.isDisposed &&
          gen === this.skinFetchGeneration &&
          this.activeMode === 'save' &&
          Boolean(this.activeSaveWorld),
        onProgress: ({ resolved, completed, total, done }) => {
          this.emitStats({
            skinsStatus: done
              ? `${resolved}/${total} 已加载`
              : `${resolved}/${completed} (共 ${total})`,
          });
        },
      }).then((resolved) => {
        if (
          !this.isDisposed &&
          resolved > 0 &&
          gen === this.skinFetchGeneration &&
          this.activeMode === 'save'
        ) {
          return this.rebuildActiveScene({ refitCamera: false });
        }
        return undefined;
      });
    }
  }

  public async updateMesherOptions(next: Partial<MesherOptions>): Promise<void> {
    const prev = this.mesherOptions;
    this.mesherOptions = { ...prev, ...next };

    if (typeof next.sunIntensity === 'number') {
      this.sunLight.intensity = next.sunIntensity;
    }

    const rebuildNeeded =
      prev.enableAo !== this.mesherOptions.enableAo ||
      prev.meshFluids !== this.mesherOptions.meshFluids ||
      prev.enableCtm !== this.mesherOptions.enableCtm ||
      prev.enableAnimatedTextures !== this.mesherOptions.enableAnimatedTextures ||
      prev.enableGreedyMeshing !== this.mesherOptions.enableGreedyMeshing ||
      prev.leavesCullMode !== this.mesherOptions.leavesCullMode;

    if (rebuildNeeded && this.activeTextureReader()) {
      await this.rebuildActiveScene({ refitCamera: false });
    }
  }

  public hasCache(): boolean {
    return Boolean(this.activeCache);
  }

  public isSaveReady(): boolean {
    return Boolean(this.activeCache && this.indexedSaveSource);
  }

  public hasIndexedSave(): boolean {
    return Boolean(this.indexedSaveSource);
  }

  public dispose(): void {
    this.isDisposed = true;
    this.skinFetchGeneration += 1;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.resizeObserver.disconnect();
    this.clearWorld();
    this.controls.dispose();
    this.renderer.dispose();

    if (this.activeScenePkg) {
      this.activeScenePkg.free();
      this.activeScenePkg = null;
    }
    if (this.activeSaveWorld) {
      this.activeSaveWorld.free();
      this.activeSaveWorld = null;
    }
    if (this.activeCache) {
      this.activeCache.free();
      this.activeCache = null;
    }
  }
}
