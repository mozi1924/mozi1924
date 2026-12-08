/* tslint:disable */
/* eslint-disable */

/**
 * Precompiled `.mtkcache` asset cache handle held in WASM linear memory.
 *
 * Atlas texture PNGs stay compressed inside the container and are read on demand
 * via `read_texture_png()` for asynchronous browser `createImageBitmap` decoding.
 */
export class WasmAssetCache {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Parses a `.mtkcache` file from a browser `Uint8Array` (e.g. CDN fetch or user upload).
     */
    static from_bytes(bytes: Uint8Array | number[]): WasmAssetCache;
    /**
     * Returns manifest, texture chunk names, and atlas chunk descriptors as JSON.
     */
    metadata_json(): string;
    /**
     * Reads raw compressed PNG bytes for an atlas texture chunk without decoding in WASM.
     */
    read_texture_png(chunk_id: string): Uint8Array;
    /**
     * Returns all bundled atlas texture chunk identifiers.
     */
    texture_names(): string[];
}

/**
 * Explicit meshing and culling configuration for `WasmScenePackage` and `WasmSaveWorld`.
 */
export class WasmMesherConfig {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Creates a new configuration with Web/Three.js defaults (`YUpRightHanded`, AO/fluids/CTM/anim enabled).
     */
    constructor();
    /**
     * Coordinate system: `"y_up"` (default), `"z_up"`, or `"minecraft"`.
     */
    coordinate_system: string;
    enable_alternate_blocks: boolean;
    enable_animated_textures: boolean;
    enable_ao: boolean;
    enable_ctm: boolean;
    enable_greedy_meshing: boolean;
    enable_random_offsets: boolean;
    exclude_hidden_volume: boolean;
    /**
     * Glass cull mode: `"group"` (default), `"same_block"`, or `"none"`.
     */
    glass_cull_mode: string;
    /**
     * Leaves cull mode: `"fancy"` (default), `"fast"`, `"single_face"`, or `"none"`.
     */
    leaves_cull_mode: string;
    mesh_fluids: boolean;
    origin_centered: boolean;
    smooth_biome_blend: boolean;
    /**
     * Unknown block strategy: `"fallback_cube"` (default) or `"ignore_as_air"`.
     */
    unknown_block_strategy: string;
    /**
     * Vertex welding mode for Web/Three.js: `"per_vertex"` (default) or `"none"`.
     */
    weld_mode: string;
}

/**
 * Single atlas-chunk mesh batch with aligned `PerVertex` buffers for Three.js / WebGPU.
 */
export class WasmRenderBatch {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    anim_frame_sizes_len(): number;
    /**
     * Optional per-vertex `[frame_width, frame_height, 0]` (3 floats per vertex).
     */
    anim_frame_sizes_ptr(): number;
    anim_timings_len(): number;
    /**
     * Optional per-vertex `[total_frames, frametime, interpolate]` (3 floats per vertex).
     */
    anim_timings_ptr(): number;
    colors_len(): number;
    /**
     * Linear `[tint_r, tint_g, tint_b, ao]` attributes, 4 floats per vertex.
     */
    colors_ptr(): number;
    indices_len(): number;
    indices_ptr(): number;
    normals_len(): number;
    normals_ptr(): number;
    positions_len(): number;
    positions_ptr(): number;
    tint_weights_len(): number;
    /**
     * `[base_tint_factor, overlay_tint_factor]` weights, 2 floats per vertex.
     */
    tint_weights_ptr(): number;
    uv_transforms_len(): number;
    /**
     * Greedy-mesh atlas UV window `[u_min, v_min, u_size, v_size]` (4 floats per vertex; `[1, 1, 0, 0]` = direct UV).
     */
    uv_transforms_ptr(): number;
    uvs_len(): number;
    uvs_ptr(): number;
    readonly albedo_chunk_id: string | undefined;
    readonly aux_chunk_id: string | undefined;
    readonly chunk_id: number;
    readonly has_animation: boolean;
    readonly is_animated: boolean;
    readonly normal_chunk_id: string | undefined;
    readonly orm_chunk_id: string | undefined;
    readonly overlay_chunk_id: string | undefined;
    readonly triangle_count: number;
    readonly vertex_count: number;
}

/**
 * Collection of per-chunk render batches ready for Three.js consumption.
 */
export class WasmRenderScene {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Moves ownership of batch `index` out to JS without copying geometry buffers.
     */
    take_batch(index: number): WasmRenderBatch;
    readonly batch_count: number;
    readonly total_triangles: number;
    readonly total_vertices: number;
}

/**
 * Interactive save-world session backed by an in-memory `.mtkcache` and browser-fed `.mca` regions.
 */
export class WasmSaveWorld {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Prepares banner & skin dynamic textures and builds (or incrementally updates) the Three.js scene.
     *
     * Takes ownership of `config` when supplied.
     */
    build_render_scene(config?: WasmMesherConfig | null): WasmRenderScene;
    /**
     * Inspects `level.dat` bytes and discovers available dimensions from save-relative file paths.
     */
    static inspect_level(level_dat_bytes: Uint8Array | number[], relative_paths: string[]): string;
    /**
     * Loads caller-supplied `.mca` (and optional `.mcc`) byte blobs for `[min, max]`.
     *
     * - `regions_js`: JS array of `{ rx: number, rz: number, data: Uint8Array }`
     * - `external_chunks_js`: optional/null JS array of `{ cx: number, cz: number, data: Uint8Array }`
     */
    load_regions(regions_js: any, external_chunks_js: any, min_x: number, min_y: number, min_z: number, max_x: number, max_y: number, max_z: number): string;
    /**
     * Creates a new save-world builder bound to a loaded `.mtkcache`.
     */
    constructor(cache: WasmAssetCache);
    /**
     * Lists unresolved player-head skin requests discovered in the loaded selection,
     * including canonical `candidate_urls` for browser `fetch`.
     */
    pending_skin_requests_json(): string;
    /**
     * Returns JSON `{ regions: [{rx, rz, path}], external_chunks: [{cx, cz, path}] }` for `[min, max]`.
     */
    static plan_region_files(dimension: string, min_x: number, min_y: number, min_z: number, max_x: number, max_y: number, max_z: number, relative_paths: string[]): string;
    /**
     * Reads PNG bytes for either a dynamic entity atlas chunk (`dynamic/chunk_<id>.png`) or a static cache chunk.
     */
    read_texture_png(chunk_id: string): Uint8Array;
    /**
     * Registers a browser-fetched player skin PNG for `key` and marks matching skull sections dirty.
     *
     * Returns `false` if the PNG is invalid or matches a known mirror default-skin fallback.
     */
    register_skin_png(key: string, png_bytes: Uint8Array | number[]): boolean;
    /**
     * Lists all active static (`.mtkcache`) and dynamic (`dynamic/chunk_<id>.png`) texture IDs.
     */
    texture_names(): string[];
}

/**
 * Self-contained `.mtkscene` viewer handle backed by in-memory package bytes.
 *
 * Texture PNGs stay compressed inside the container and are decoded asynchronously by
 * the browser via `read_texture_png()` + `Blob` / `createImageBitmap`, keeping WASM
 * linear memory minimal.
 */
export class WasmScenePackage {
    private constructor();
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Reconstructs the sparse voxel world and emits Three.js-ready render batches.
     *
     * Transient `VoxelStorage` / `VoxelWorld` allocations are dropped before returning.
     * Takes ownership of `config` when supplied.
     */
    build_render_scene(config?: WasmMesherConfig | null): WasmRenderScene;
    /**
     * Parses an `.mtkscene` file from a browser `Uint8Array` without touching the filesystem.
     */
    static from_bytes(bytes: Uint8Array | number[]): WasmScenePackage;
    /**
     * Returns manifest, texture chunk names, and atlas chunk descriptors as JSON.
     */
    metadata_json(): string;
    /**
     * Reads raw compressed PNG bytes for an atlas texture chunk without decoding in WASM.
     */
    read_texture_png(chunk_id: string): Uint8Array;
    /**
     * Returns all bundled atlas texture chunk identifiers (e.g. `"atlas/textures/blocks_chunk_001.png"`).
     */
    texture_names(): string[];
}

/**
 * Returns the detected or configured hardware concurrency count.
 */
export function get_hardware_concurrency(): number;

/**
 * Sets panic hook for readable console error stacks in browser devtools.
 */
export function init_panic_hook(): void;

/**
 * Configures the hardware concurrency count (e.g. from `navigator.hardwareConcurrency`).
 */
export function set_hardware_concurrency(count: number): void;

/**
 * Returns `mtk-wasm` version string.
 */
export function version(): string;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_wasmassetcache_free: (a: number, b: number) => void;
    readonly __wbg_wasmmesherconfig_free: (a: number, b: number) => void;
    readonly __wbg_wasmrenderbatch_free: (a: number, b: number) => void;
    readonly __wbg_wasmrenderscene_free: (a: number, b: number) => void;
    readonly __wbg_wasmsaveworld_free: (a: number, b: number) => void;
    readonly __wbg_wasmscenepackage_free: (a: number, b: number) => void;
    readonly get_hardware_concurrency: () => number;
    readonly init_panic_hook: () => void;
    readonly set_hardware_concurrency: (a: number) => void;
    readonly version: (a: number) => void;
    readonly wasmassetcache_from_bytes: (a: number, b: number, c: number) => void;
    readonly wasmassetcache_metadata_json: (a: number, b: number) => void;
    readonly wasmassetcache_read_texture_png: (a: number, b: number, c: number, d: number) => void;
    readonly wasmassetcache_texture_names: (a: number, b: number) => void;
    readonly wasmmesherconfig_coordinate_system: (a: number, b: number) => void;
    readonly wasmmesherconfig_enable_alternate_blocks: (a: number) => number;
    readonly wasmmesherconfig_enable_animated_textures: (a: number) => number;
    readonly wasmmesherconfig_enable_ao: (a: number) => number;
    readonly wasmmesherconfig_enable_ctm: (a: number) => number;
    readonly wasmmesherconfig_enable_greedy_meshing: (a: number) => number;
    readonly wasmmesherconfig_enable_random_offsets: (a: number) => number;
    readonly wasmmesherconfig_exclude_hidden_volume: (a: number) => number;
    readonly wasmmesherconfig_glass_cull_mode: (a: number, b: number) => void;
    readonly wasmmesherconfig_leaves_cull_mode: (a: number, b: number) => void;
    readonly wasmmesherconfig_mesh_fluids: (a: number) => number;
    readonly wasmmesherconfig_new: () => number;
    readonly wasmmesherconfig_origin_centered: (a: number) => number;
    readonly wasmmesherconfig_set_coordinate_system: (a: number, b: number, c: number, d: number) => void;
    readonly wasmmesherconfig_set_enable_alternate_blocks: (a: number, b: number) => void;
    readonly wasmmesherconfig_set_enable_animated_textures: (a: number, b: number) => void;
    readonly wasmmesherconfig_set_enable_ao: (a: number, b: number) => void;
    readonly wasmmesherconfig_set_enable_ctm: (a: number, b: number) => void;
    readonly wasmmesherconfig_set_enable_greedy_meshing: (a: number, b: number) => void;
    readonly wasmmesherconfig_set_enable_random_offsets: (a: number, b: number) => void;
    readonly wasmmesherconfig_set_exclude_hidden_volume: (a: number, b: number) => void;
    readonly wasmmesherconfig_set_glass_cull_mode: (a: number, b: number, c: number, d: number) => void;
    readonly wasmmesherconfig_set_leaves_cull_mode: (a: number, b: number, c: number, d: number) => void;
    readonly wasmmesherconfig_set_mesh_fluids: (a: number, b: number) => void;
    readonly wasmmesherconfig_set_origin_centered: (a: number, b: number) => void;
    readonly wasmmesherconfig_set_smooth_biome_blend: (a: number, b: number) => void;
    readonly wasmmesherconfig_set_unknown_block_strategy: (a: number, b: number, c: number, d: number) => void;
    readonly wasmmesherconfig_set_weld_mode: (a: number, b: number, c: number, d: number) => void;
    readonly wasmmesherconfig_smooth_biome_blend: (a: number) => number;
    readonly wasmmesherconfig_unknown_block_strategy: (a: number, b: number) => void;
    readonly wasmmesherconfig_weld_mode: (a: number, b: number) => void;
    readonly wasmrenderbatch_albedo_chunk_id: (a: number, b: number) => void;
    readonly wasmrenderbatch_anim_frame_sizes_len: (a: number) => number;
    readonly wasmrenderbatch_anim_frame_sizes_ptr: (a: number) => number;
    readonly wasmrenderbatch_anim_timings_len: (a: number) => number;
    readonly wasmrenderbatch_anim_timings_ptr: (a: number) => number;
    readonly wasmrenderbatch_aux_chunk_id: (a: number, b: number) => void;
    readonly wasmrenderbatch_chunk_id: (a: number) => number;
    readonly wasmrenderbatch_colors_len: (a: number) => number;
    readonly wasmrenderbatch_colors_ptr: (a: number) => number;
    readonly wasmrenderbatch_has_animation: (a: number) => number;
    readonly wasmrenderbatch_indices_len: (a: number) => number;
    readonly wasmrenderbatch_indices_ptr: (a: number) => number;
    readonly wasmrenderbatch_is_animated: (a: number) => number;
    readonly wasmrenderbatch_normal_chunk_id: (a: number, b: number) => void;
    readonly wasmrenderbatch_normals_len: (a: number) => number;
    readonly wasmrenderbatch_normals_ptr: (a: number) => number;
    readonly wasmrenderbatch_orm_chunk_id: (a: number, b: number) => void;
    readonly wasmrenderbatch_overlay_chunk_id: (a: number, b: number) => void;
    readonly wasmrenderbatch_positions_len: (a: number) => number;
    readonly wasmrenderbatch_positions_ptr: (a: number) => number;
    readonly wasmrenderbatch_tint_weights_len: (a: number) => number;
    readonly wasmrenderbatch_tint_weights_ptr: (a: number) => number;
    readonly wasmrenderbatch_triangle_count: (a: number) => number;
    readonly wasmrenderbatch_uv_transforms_len: (a: number) => number;
    readonly wasmrenderbatch_uv_transforms_ptr: (a: number) => number;
    readonly wasmrenderbatch_uvs_len: (a: number) => number;
    readonly wasmrenderbatch_uvs_ptr: (a: number) => number;
    readonly wasmrenderbatch_vertex_count: (a: number) => number;
    readonly wasmrenderscene_batch_count: (a: number) => number;
    readonly wasmrenderscene_take_batch: (a: number, b: number, c: number) => void;
    readonly wasmrenderscene_total_triangles: (a: number) => number;
    readonly wasmrenderscene_total_vertices: (a: number) => number;
    readonly wasmsaveworld_build_render_scene: (a: number, b: number, c: number) => void;
    readonly wasmsaveworld_inspect_level: (a: number, b: number, c: number, d: number, e: number) => void;
    readonly wasmsaveworld_load_regions: (a: number, b: number, c: any, d: any, e: number, f: number, g: number, h: number, i: number, j: number) => void;
    readonly wasmsaveworld_new: (a: number, b: number) => void;
    readonly wasmsaveworld_pending_skin_requests_json: (a: number, b: number) => void;
    readonly wasmsaveworld_plan_region_files: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number, i: number, j: number, k: number) => void;
    readonly wasmsaveworld_read_texture_png: (a: number, b: number, c: number, d: number) => void;
    readonly wasmsaveworld_register_skin_png: (a: number, b: number, c: number, d: number, e: number, f: number) => void;
    readonly wasmsaveworld_texture_names: (a: number, b: number) => void;
    readonly wasmscenepackage_build_render_scene: (a: number, b: number, c: number) => void;
    readonly wasmscenepackage_from_bytes: (a: number, b: number, c: number) => void;
    readonly wasmscenepackage_metadata_json: (a: number, b: number) => void;
    readonly wasmscenepackage_read_texture_png: (a: number, b: number, c: number, d: number) => void;
    readonly wasmscenepackage_texture_names: (a: number, b: number) => void;
    readonly __wbindgen_export: (a: number, b: number) => number;
    readonly __wbindgen_export2: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_export3: (a: number, b: number, c: number) => void;
    readonly __wbindgen_export4: (a: number) => void;
    readonly __wbindgen_export5: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_add_to_stack_pointer: (a: number) => number;
    readonly __wbindgen_export6: (a: number) => void;
    readonly __wbindgen_export7: (a: number, b: number) => void;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
