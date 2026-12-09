export interface ActSpec {
  id: string;
  num: string;
  tag: string;
  accent: '#3f89fc' | '#ea7601' | '#00ffcc';
  shortTitle: string;
  title: string;
  subtitle: string;
  description: string;
  highlights: string[];
  codeRef: string;
}

export const PIPELINE_ACTS: ActSpec[] = [
  {
    id: 'pixel-split',
    num: '01',
    tag: 'ADAPTIVE PIXEL SPLIT',
    accent: '#3f89fc',
    shortTitle: '像素切分',
    title: '自适应像素切分',
    subtitle: '1 个面 = 1 个像素，绝不盲目细分',
    description:
      '自动计算面在 UV 空间覆盖的像素跨度并按 1:1 网格精准切分；遇到 .mcmeta 纵向动态材质自动截断为单帧基底，并完整继承蒙皮权重。',
    highlights: [
      'UV 跨度感知 · 1px = 1 Face 确定性拓扑',
      '纵向动态长条图单帧截断防爆（16×512 → 16×16）',
      '骨骼权重 W(s,t)、顶点色、Seam/Crease 全继承',
    ],
    codeRef: 'mozi.adaptive_pixel_split · mtk-core::subdivide',
  },
  {
    id: 'smart-extrude',
    num: '02',
    tag: 'SMART EXTRUDE & UV REPAIR',
    accent: '#ea7601',
    shortTitle: '智能挤出',
    title: '智能挤出与侧面 UV 修复',
    subtitle: '拉出与推入，自动切换两种 UV 采样几何',
    description:
      'Edit Mode 下 30ms 监听模态挤出，自动捕获 UV 塌陷侧面并计算 E_dot：凸起切换 INWARD 内偏采样，凹陷切换 OUTWARD 邻面延伸与防溢色钳制。',
    highlights: [
      'E_dot ≥ 0 凸起 → INWARD 顶面边缘 0.1px 内缩采样',
      'E_dot < 0 凹陷 → OUTWARD 邻面延伸 + Safe Padding Clamp',
      '外轮廓自动赋予 Mean Crease = 1.0，细分不塌角',
    ],
    codeRef: 'mozi.auto_extrude_repair · watcher.py · extrude/uv.rs',
  },
  {
    id: 'random-alpha',
    num: '03',
    tag: 'RANDOM EXTRUDE & ALPHA CUTOUT',
    accent: '#3f89fc',
    shortTitle: '浮雕镂空',
    title: '随机挤出与透明面剔除',
    subtitle: '批量浮雕质感 + 像素级 Alpha 镂空',
    description:
      '像素网格支持 RANDOM / PERLIN / CELL 噪波批量挤出并修复侧面 UV；面对铁栏杆、树叶等透明通道贴图，由 Rust 批量筛选剔除生成利落 3D 轮廓。',
    highlights: [
      'RANDOM / 3D PERLIN / CELL 三模式程序化高度挤出',
      'Rust batch_analyze_transparent_faces 毫秒级选透明面',
      'CENTER / ALL_CORNERS / AVERAGE 多采样策略',
    ],
    codeRef: 'mozi.random_extrude · mozi.select_transparent_faces',
  },
  {
    id: 'yefira-sync',
    num: '04',
    tag: 'YEFIRA LIVE SYNC',
    accent: '#00ffcc',
    shortTitle: '实时同步',
    title: 'Yefira 幽灵选区与实时同步',
    subtitle: '游戏内拖拽选区，Blender 视口同步生长',
    description:
      '进入 Yefira Ghost 模式拖出选区并微调三轴 Gizmo，体素经 ipc:// 或 WebSocket 二进制流直入 Rust 内核，实时完成遮挡剔除与 66Hz 增量更新。',
    highlights: [
      '1:1 复刻 Ghost HUD 与青/绿选区 Gizmo 交互',
      'RFC v3.1 增量流 + xxHash64 指纹 0ms 无损重连',
      '跨 16³ Section 边界 Seam Healing 自动闭合接缝',
    ],
    codeRef: 'yefira GhostModeManager · mtk-sync RFC v3.1',
  },
  {
    id: 'mtkscene-pkg',
    num: '05',
    tag: '.MTKSCENE INTERCHANGE',
    accent: '#ea7601',
    shortTitle: '场景包',
    title: '.mtkscene 自包含场景交换包',
    subtitle: 'Tree-Shaking 裁剪 · 单文件跨端流转',
    description:
      '将庞大的资源包栈与区块数据做 Tree-Shaking 与 Mini-Atlas 裁剪，封装为单文件 .mtkscene 二进制容器，支持 Blender 间分发与浏览器 WASM 即时预览。',
    highlights: [
      'MTKP 64B 头部 + Zstd 分块 + memmap2 零拷贝读取',
      '按需裁剪 Mini-Atlas 与实体图集，体积压缩至 ~1 MB',
      '同一文件直通 Blender 场景与下方 WASM 预览器',
    ],
    codeRef: 'mtk-package · MTKP v1 · mtk-wasm',
  },
  {
    id: 'native-platforms',
    num: '06',
    tag: 'CROSS-PLATFORM NATIVE ENGINE',
    accent: '#3f89fc',
    shortTitle: '全平台',
    title: '全平台原生 Rust 引擎',
    subtitle: 'x86_64 & ARM64 双架构原生编译 · 零外部依赖',
    description:
      '底层计算引擎 libmozitoolkit 编译为原生 ABI3 Wheel 随扩展内置，零 Pillow/websockets 依赖，开箱即跑于 macOS、Windows 与 Linux 全平台。',
    highlights: [
      'macOS (Apple Silicon ARM64 / Intel x86_64) 原生支持',
      'Windows (AMD64 x86_64 / ARM64) & Linux (x86_64 / aarch64)',
      'Blender 4.2 – 5.0+ LTS 开箱即用 · GPL-3.0 开源',
    ],
    codeRef: 'libmozitoolkit · ABI3 Wheels · GPL-3.0-or-later',
  },
];

export type Act1TextureKey = 'crafting_table_top' | 'furnace_front_on' | 'lava_strip';
export type Act3NoiseMode = 'RANDOM' | 'PERLIN' | 'CELL';
export type Act3CutoutKey = 'iron_bars' | 'azalea_leaves';

export interface StageInteractiveState {
  act1Texture: Act1TextureKey;
  act3Noise: Act3NoiseMode;
  act3Cutout: Act3CutoutKey;
}
