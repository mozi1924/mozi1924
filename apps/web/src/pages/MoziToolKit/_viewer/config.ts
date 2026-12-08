import type { MesherOptions, SaveLevelInfo } from './types';

export interface ViewerConfig {
  defaultAssetCacheUrl: string;
  scene: {
    backgroundColor: number;
    fogDensity: number;
    sunIntensity: number;
    exposure: number;
  };
  material: {
    defaultRoughness: number;
    staticAlphaTest: number;
    animatedAlphaTest: number;
    emissionStrength: number;
    ticksPerSecond: number;
  };
  selection: {
    defaultRadius: number;
    modernMinY: number;
    modernMaxY: number;
    legacyMinY: number;
    legacyMaxY: number;
    modernWorldDataVersion: number;
  };
  skins: {
    allowNetwork: boolean;
    concurrency: number;
    requestTimeoutMs: number;
  };
}

/**
 * Frontend-owned rendering, selection, and network defaults for the Web 3D viewer.
 * Keeping these parameters explicit prevents hardcoding viewer policy in Rust bindings.
 */
export const VIEWER_CONFIG: ViewerConfig = {
  defaultAssetCacheUrl:
    'https://assets.mozi1924.com/mozitoolkit/assets/default-26.2-spbr-v21.mtkcache',
  scene: {
    backgroundColor: 0x162235,
    fogDensity: 0.0018,
    sunIntensity: 2.4,
    exposure: 1.05,
  },
  material: {
    defaultRoughness: 0.72,
    staticAlphaTest: 0.45,
    animatedAlphaTest: 0.05,
    emissionStrength: 3.5,
    ticksPerSecond: 20.0,
  },
  selection: {
    defaultRadius: 64,
    modernMinY: -64,
    modernMaxY: 319,
    legacyMinY: 0,
    legacyMaxY: 255,
    modernWorldDataVersion: 2844, // 1.18+ (21w37a+) expanded vertical height range
  },
  skins: {
    allowNetwork: true,
    concurrency: 4,
    requestTimeoutMs: 8000,
  },
};

export const DEFAULT_MESHER_OPTIONS: MesherOptions = {
  enableAo: true,
  meshFluids: true,
  enableCtm: true,
  enableAnimatedTextures: true,
  enableGreedyMeshing: true,
  allowNetworkSkins: true,
  leavesCullMode: 'fancy',
  sunIntensity: VIEWER_CONFIG.scene.sunIntensity,
};

/**
 * Derives default vertical bounds from parsed `level.dat` metadata.
 */
export function defaultHeightRangeForLevel(level?: SaveLevelInfo | null): {
  minY: number;
  maxY: number;
} {
  const { modernMinY, modernMaxY, legacyMinY, legacyMaxY, modernWorldDataVersion } =
    VIEWER_CONFIG.selection;
  const dataVer = level?.data_version;
  const isPre118 =
    Boolean(level?.is_pre_flattening) ||
    (typeof dataVer === 'number' &&
      Number.isFinite(dataVer) &&
      dataVer > 0 &&
      dataVer < modernWorldDataVersion);
  return isPre118
    ? { minY: legacyMinY, maxY: legacyMaxY }
    : { minY: modernMinY, maxY: modernMaxY };
}
