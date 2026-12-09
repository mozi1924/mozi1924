import { IconBrandAppleFilled, IconBrandWindowsFilled } from '@tabler/icons-react';

interface Act6NativePlatformsProps {
  progress: number;
  prefersReducedMotion: boolean;
  opacity?: number;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function LinuxTuxIcon({ className, lit }: { className?: string; lit: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
    >
      {/* Stylized Tux penguin silhouette */}
      <path
        d="M12 2.2c-2.55 0-4.3 1.85-4.3 4.5 0 1.25-.75 2.5-1.75 4.05-1 1.5-1.6 3.1-1.3 4.8.3 1.65 1.45 3 3.1 3.65l-.45 1.25c-.2.5.2 1 .75 1h2.35c.5 0 .9-.3 1-.75l.6.1.6-.1c.1.45.5.75 1 .75h2.35c.55 0 .95-.5.75-1l-.45-1.25c1.65-.65 2.8-2 3.1-3.65.3-1.7-.3-3.3-1.3-4.8-1-1.55-1.75-2.8-1.75-4.05 0-2.65-1.75-4.5-4.3-4.5z"
        fill="currentColor"
      />
      <ellipse cx="12" cy="14.3" rx="3.25" ry="4.0" fill="#12151f" opacity="0.72" />
      <circle cx="10.45" cy="5.7" r="0.85" fill="#12151f" />
      <circle cx="13.55" cy="5.7" r="0.85" fill="#12151f" />
      <path
        d="M10.4 7.4h3.2L12 9.25z"
        fill={lit > 0.35 ? '#ffb347' : '#12151f'}
      />
      <ellipse cx="8.9" cy="20.4" rx="2.15" ry="1.05" fill="currentColor" />
      <ellipse cx="15.1" cy="20.4" rx="2.15" ry="1.05" fill="currentColor" />
    </svg>
  );
}

const PLATFORMS = [
  {
    id: 'macos',
    name: 'macOS',
    sub: 'Apple Silicon & Intel',
    accent: '#3f89fc',
    glow: 'rgba(63, 137, 252, 0.28)',
    arches: ['ARM64', 'x86_64'],
    range: [0.14, 0.34] as const,
  },
  {
    id: 'windows',
    name: 'Windows',
    sub: 'AMD64 & Snapdragon',
    accent: '#38bdf8',
    glow: 'rgba(56, 189, 248, 0.26)',
    arches: ['x86_64', 'ARM64'],
    range: [0.38, 0.58] as const,
  },
  {
    id: 'linux',
    name: 'Linux',
    sub: 'manylinux & aarch64',
    accent: '#ea7601',
    glow: 'rgba(234, 118, 1, 0.28)',
    arches: ['x86_64', 'ARM64'],
    range: [0.62, 0.82] as const,
  },
] as const;

export default function Act6NativePlatforms({
  progress,
  prefersReducedMotion,
  opacity = 1,
}: Act6NativePlatformsProps) {
  const p = prefersReducedMotion ? 0.92 : clamp01(progress);

  // Mechanical wrench motion inspired by Hero intro (_intro/easing.ts)
  const snapT = smoothstep(0.0, 0.22, p);
  const rockEnv = p > 0.12 ? Math.sin((p - 0.12) * Math.PI * 3.2) * (1 - p * 0.45) : 0;
  const masterRot = prefersReducedMotion ? 0 : (1 - snapT) * -18 + rockEnv * 9;
  const jawRot = prefersReducedMotion ? 0 : (1 - snapT) * 20 + rockEnv * 4.5;
  const handleRot = prefersReducedMotion ? 0 : (1 - snapT) * -14 - rockEnv * 3.5;

  const archStripLit = smoothstep(0.74, 0.92, p);

  return (
    <div
      className="absolute inset-0 bg-[#12151f] flex flex-col justify-center px-5 py-4 sm:px-8 sm:py-6 lg:px-12 overflow-hidden"
      style={{
        opacity,
        pointerEvents: opacity > 0.2 ? 'auto' : 'none',
      }}
    >
      {/* Subtle radial dual-tone backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 24%, rgba(63, 137, 252, 0.14), transparent 52%), radial-gradient(circle at 50% 80%, rgba(234, 118, 1, 0.08), transparent 55%)',
        }}
      />

      <div className="relative z-10 w-full max-w-3xl mx-auto flex flex-col items-center gap-4 sm:gap-6">
        {/* Top: Animated MoziToolKit Wrench (from Hero.astro geometry) */}
        <div className="flex flex-col items-center gap-2">
          <div className="relative flex items-center justify-center">
            <div
              aria-hidden="true"
              className="absolute w-24 h-24 sm:w-28 sm:h-28 rounded-full blur-2xl"
              style={{
                background:
                  'radial-gradient(circle, rgba(63,137,252,0.34) 0%, rgba(187,121,7,0.22) 55%, transparent 75%)',
                opacity: 0.55 + 0.45 * snapT,
              }}
            />
            <svg
              viewBox="0 0 256 256"
              className="relative w-16 h-16 sm:w-22 sm:h-22 lg:w-24 lg:h-24 drop-shadow-[0_10px_24px_rgba(0,0,0,0.45)]"
              aria-hidden="true"
            >
              <g
                transform={`translate(128, 128) rotate(${masterRot.toFixed(2)}) scale(0.84) translate(-138, -126)`}
              >
                <g transform={`translate(128, 96) rotate(${jawRot.toFixed(2)}) translate(-128, -96)`}>
                  <path
                    d="M132.28,92.58,150.9,74.34a8,8,0,0,1,11.25-.06l37.45,35.38a8,8,0,0,0,11.31,0l3.72-3.72a32,32,0,0,0,0-45.25l-45-42.35a8,8,0,0,0-11.32,0L108.12,68.19L84,92.12,58.34,117.66a8,8,0,0,0,0,11.31L71,141.66a8,8,0,0,0,11.31,0L108,116.4Z"
                    fill="none"
                    stroke="#3f89fc"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="16"
                  />
                </g>
                <g transform={`translate(124, 130) rotate(${handleRot.toFixed(2)}) translate(-124, -130)`}>
                  <path
                    d="M125.66,145.66a8,8,0,0,0,0-11.32L77,85a17,17,0,0,1,0-24h0a17,17,0,0,1,24,0l72.69,73.37a8,8,0,0,1,0,11.32L85,235a17,17,0,0,1-24,0h0a17,17,0,0,1,0-24Z"
                    fill="#bb7907"
                    stroke="#bb7907"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="16"
                  />
                </g>
              </g>
            </svg>
          </div>

          <div className="text-[10px] sm:text-[11px] font-mono tracking-[0.18em] uppercase text-[#93c5fd]">
            libmozitoolkit · ABI3 NATIVE KERNEL
          </div>
        </div>

        {/* Middle: Sequential OS Illumination Cards (macOS -> Windows -> Linux) */}
        <div className="w-full grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-4">
          {PLATFORMS.map((plat) => {
            const lit = smoothstep(plat.range[0], plat.range[1], p);
            const isLit = lit > 0.5;
            const iconScale = prefersReducedMotion ? 1 : 0.94 + 0.08 * lit;

            return (
              <div
                key={plat.id}
                className="relative rounded-xl border px-4 py-3 sm:p-5 flex sm:flex-col items-center sm:text-center justify-between sm:justify-center gap-3 transition-colors"
                style={{
                  backgroundColor: isLit
                    ? 'rgba(21, 27, 43, 0.92)'
                    : 'rgba(17, 21, 33, 0.55)',
                  borderColor: isLit
                    ? `${plat.accent}88`
                    : 'rgba(255, 255, 255, 0.07)',
                  boxShadow: isLit ? `0 12px 32px -12px ${plat.glow}` : undefined,
                  opacity: 0.38 + 0.62 * lit,
                }}
              >
                {/* Left/Top OS SVG Logo */}
                <div className="flex items-center gap-3 sm:flex-col sm:gap-2.5">
                  <div
                    className="relative flex items-center justify-center w-10 h-10 sm:w-14 sm:h-14 rounded-xl"
                    style={{
                      backgroundColor: isLit
                        ? `${plat.accent}1f`
                        : 'rgba(255, 255, 255, 0.03)',
                      color: isLit ? '#ffffff' : 'rgba(148, 163, 184, 0.6)',
                      transform: `scale(${iconScale.toFixed(3)})`,
                    }}
                  >
                    {plat.id === 'macos' && (
                      <IconBrandAppleFilled className="w-6 h-6 sm:w-8 sm:h-8" />
                    )}
                    {plat.id === 'windows' && (
                      <IconBrandWindowsFilled className="w-6 h-6 sm:w-8 sm:h-8" />
                    )}
                    {plat.id === 'linux' && (
                      <LinuxTuxIcon className="w-6 h-6 sm:w-8 sm:h-8" lit={lit} />
                    )}
                  </div>

                  <div className="text-left sm:text-center">
                    <div className="text-sm sm:text-base font-bold text-white leading-tight">
                      {plat.name}
                    </div>
                    <div className="text-[11px] text-gray-400 mt-0.5">
                      {plat.sub}
                    </div>
                  </div>
                </div>

                {/* x86_64 & ARM64 Badges */}
                <div className="flex items-center gap-1.5 shrink-0 sm:mt-1">
                  {plat.arches.map((arch) => (
                    <span
                      key={arch}
                      className="px-2 py-0.5 rounded-md text-[10px] sm:text-[11px] font-mono border"
                      style={{
                        color: isLit ? '#e2e8f0' : '#64748b',
                        borderColor: isLit
                          ? `${plat.accent}55`
                          : 'rgba(255, 255, 255, 0.08)',
                        backgroundColor: isLit
                          ? `${plat.accent}1a`
                          : 'rgba(255, 255, 255, 0.02)',
                      }}
                    >
                      {arch}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom: Dual Architecture & Zero-Dep Emphasis */}
        <div
          className="w-full rounded-xl border border-white/10 bg-[#0d101a]/90 px-4 py-2.5 sm:py-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] font-mono"
          style={{ opacity: 0.45 + 0.55 * archStripLit }}
        >
          <span className="inline-flex items-center gap-1.5 text-white font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-[#3f89fc]" />
            x86_64
          </span>
          <span className="text-white/20">+</span>
          <span className="inline-flex items-center gap-1.5 text-white font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-[#ea7601]" />
            ARM64 (aarch64)
          </span>
          <span className="text-white/20 hidden sm:inline">|</span>
          <span className="text-gray-400">
            零外部 Python 依赖 · Blender 4.2 – 5.0+ LTS · GPL-3.0
          </span>
        </div>
      </div>
    </div>
  );
}
