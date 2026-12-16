export interface ActSpec {
  id: string;
  num: string;
  tag: string;
  accent: '#3f89fc' | '#ea7601' | '#00e5b8';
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
      '自动测算 UV 像素跨度并按 1:1 网格精准切分；遇到 .mcmeta 纵向动态贴图自动截断为单帧基底，完整继承蒙皮权重。',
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
    subtitle: '凸起与凹陷，自动切换双模式 UV 采样',
    description:
      'Edit Mode 下 30ms 监听模态挤出，自动捕获 UV 塌陷侧面并计算 E_dot：凸起走 INWARD 内缩采样，凹陷走 OUTWARD 邻面延伸。',
    highlights: [
      'E_dot ≥ 0 凸起 → INWARD 顶面边缘 0.1px 内缩',
      'E_dot < 0 凹陷 → OUTWARD 邻面延伸 + Safe Padding',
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
    title: '程序化浮雕与透明面剔除',
    subtitle: '噪波浮雕质感 + 像素级 Alpha 镂空',
    description:
      '支持 RANDOM / PERLIN / CELL 噪波批量挤出并修复侧面 UV；面对铁栏杆与树叶等透明通道贴图，由 Rust 毫秒筛选剔除。',
    highlights: [
      'RANDOM / 3D PERLIN / CELL 三模式程序化高度场',
      'Rust batch_analyze_transparent_faces 毫秒选面',
      'CENTER / ALL_CORNERS / AVERAGE 多采样策略',
    ],
    codeRef: 'mozi.random_extrude · mozi.select_transparent_faces',
  },
  {
    id: 'yefira-sync',
    num: '04',
    tag: 'YEFIRA LIVE SYNC',
    accent: '#00e5b8',
    shortTitle: '实时同步',
    title: 'Yefira 幽灵选区与实时同步',
    subtitle: '游戏内拖拽选区，Blender 视口同步生长',
    description:
      '在游戏内进入 Yefira Ghost 模式拖出选区，体素经 ipc:// 或 WebSocket 二进制流直入 Rust 内核，66Hz 增量同步并内置光影保护。',
    highlights: [
      '1:1 复刻 Ghost HUD 与三轴 Gizmo 选区交互',
      'RFC v3.1 增量流 + Iris / OptiFine 阴影管线保护',
      '跨 16³ Section 边界 Seam Healing + 静态实体同步',
    ],
    codeRef: 'yefira GhostModeManager · mtk-sync RFC v3.1',
  },
  {
    id: 'mtk-selector',
    num: '05',
    tag: 'MTK-SELECTOR · NATIVE 3D SAVE SELECTOR',
    accent: '#ea7601',
    shortTitle: '3D 选区器',
    title: 'mtk-selector 独立原生 3D 选区器',
    subtitle: '无需启动游戏 · 64 区块多级 LOD 与 Y-Clip 地质剖切',
    description:
      '独立 wgpu 侧车进程自动定位玩家最后坐标，以 3 级 Multi-LOD 顺滑浏览 64 区块，零重建实时剖切地下洞穴并回传选区。',
    highlights: [
      '3 级 Multi-LOD 平均色流式渲染，视野拓展至 64 区块',
      'GPU 侧 Y-Clip 水平剖切 + 单层封盖，直视下界与洞穴',
      'Blender SmoothView 导航 + Yefira 1:1 三轴 Gizmo & 256 步撤销',
    ],
    codeRef: 'libmtk_selector · wgpu + egui · JSONL IPC',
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
