export type ViewerMode = 'idle' | 'scene' | 'save';

export type LeavesCullMode = 'fancy' | 'fast' | 'single_face' | 'none';

export interface MesherOptions {
  enableAo: boolean;
  meshFluids: boolean;
  enableCtm: boolean;
  enableAnimatedTextures: boolean;
  enableGreedyMeshing: boolean;
  allowNetworkSkins: boolean;
  leavesCullMode: LeavesCullMode;
  sunIntensity: number;
}

export interface SaveBounds {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

export interface SaveLevelInfo {
  level_name: string;
  version_name: string;
  data_version?: number;
  is_pre_flattening?: boolean;
  spawn?: [number, number, number];
}

export interface SaveInspectInfo {
  level: SaveLevelInfo;
  dimensions: string[];
}

export interface IndexedSaveSource {
  rootName: string;
  relPaths: string[];
  readFile: (relPath: string) => Promise<Uint8Array>;
  inspect: SaveInspectInfo;
}

export type SaveFileEntry = readonly [string, () => Promise<Uint8Array>];

export interface SkinRequest {
  key: string;
  skin_url?: string;
  uuid?: string;
  name?: string;
  candidate_urls?: string[];
}

export interface ViewerStats {
  mode: ViewerMode;
  wasmVersion: string | null;
  statusText: string;
  isBusy: boolean;
  hasMesh: boolean;
  voxels: string;
  boundsText: string;
  batches: string;
  triangles: string;
  openMs: string;
  meshMs: string;
  cacheLabel: string;
  saveLabel: string;
  skinsStatus: string;
  dimensions: string[];
  selectedDimension: string;
  defaultBounds: SaveBounds | null;
}

export interface ViewerStateCallbacks {
  onStateChange: (stats: ViewerStats) => void;
}
