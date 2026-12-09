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
      '内核自动计算面在 UV 空间覆盖的像素跨度并按 1:1 网格精准切分。面对 16×512 等纵向动态材质（.mcmeta），自动截断为单帧正方形基底防止面数爆炸，同时双线性插值完整保留骨骼蒙皮权重。',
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
      'Edit Mode 下 30ms 后台监听模态挤出，自动捕获 UV 塌陷的侧面并计算位移与法线点积 E_dot：向外凸起切换 INWARD（顶面边缘内偏 0.1px 采样），向内凹陷切换 OUTWARD（延续相邻面 UV 孤岛并施加 Atlas Safe Padding Clamp 防溢色）。',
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
      '切分后的像素网格支持按 RANDOM / 3D PERLIN / VORONOI CELL 三种噪波批量挤出凹凸起伏并同步修复侧面 UV；面对铁栏杆、树叶等带 Alpha 通道贴图，由 Rust 批量采样透明像素面一键选中并剔除，生成利落的真 3D 镂空轮廓。',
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
      '按 G 进入 Yefira Ghost 幽灵漫游，在游戏里用荧光绿预览框拖出选区并微调三轴 Gizmo；体素数据经本地免端口 ipc:// 或 WebSocket 二进制流（RFC v3.1）直入 Rust 内核，实时完成 6 向遮挡剔除、Smooth AO 与 66Hz 单方块增量更新。',
    highlights: [
      '1:1 复刻 Ghost HUD 与青/绿选区 Gizmo 交互',
      'RFC v3.1 增量流 + xxHash64 指纹 0ms 无损重连',
      '跨 16³ Section 边界 Seam Healing 自动闭合接缝',
    ],
    codeRef: 'yefira GhostModeManager · mtk-sync RFC v3.1',
  },
  {
    id: 'mtkscene-xplat',
    num: '05',
    tag: '.MTKSCENE & CROSS-PLATFORM',
    accent: '#ea7601',
    shortTitle: '场景封装',
    title: 'MTK 场景包与全平台原生引擎',
    subtitle: '单文件轻量交换 · 6 平台零外部依赖',
    description:
      '将庞大的资源包栈与体素世界做 Tree-Shaking 与 Mini-Atlas 裁剪，封装为单一 .mtkscene 二进制容器（MTKP 64B 头部 + Zstd 分块 + memmap2 零拷贝）；同一份文件不仅可在 Blender 间分享，还能直接在下方浏览器 WASM 实验室开箱预览。',
    highlights: [
      '.mtkscene 自包含交换：Mini-Atlas + 实体图集 + 点云',
      'macOS (ARM64/x64) · Windows (x64/ARM64) · Linux 全兼容',
      '原生 ABI3 Wheel，零 Pillow/websockets 依赖 · GPL-3.0',
    ],
    codeRef: 'mtk-package · blender_manifest.toml · mtk-wasm',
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
