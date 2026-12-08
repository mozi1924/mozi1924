export const VERTEX_SHADER_SOURCE = /* glsl */ `#version 300 es
in vec2 a_position;
out vec2 v_uv;

void main() {
  v_uv = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

export const FRAGMENT_SHADER_SOURCE = /* glsl */ `#version 300 es
precision highp float;

in vec2 v_uv;
out vec4 outColor;

uniform float u_time;
uniform float u_aspect;
uniform float u_unitScale;
uniform float u_centerY;
uniform float u_panX;
uniform float u_dendriteScale;
uniform float u_warpStrength;
uniform float u_snapSpeed;
uniform float u_edgeSharpness;
uniform float u_meniscus;

// Exact brand palette from MoziToolKit/logo.svg
const vec3 COL_INDIGO = vec3(32.0, 31.0, 53.0) / 255.0;     // #201F35 (top / top-left)
const vec3 COL_SLATE = vec3(56.0, 48.0, 63.0) / 255.0;      // #38303F (bottom / bottom-right)
const vec3 COL_MENISCUS = vec3(63.0, 137.0, 252.0) / 255.0; // #3F89FC subtle tension rim

// 2D Simplex noise (Ashima / Gustavson)
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

float snoise(vec2 v) {
  const vec4 C = vec4(
    0.211324865405187,
    0.366025403784439,
    -0.577350269189626,
    0.024390243902439
  );
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod289(i);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    value += amp * snoise(p);
    p = rot * p * 2.03 + vec2(11.3, 7.1);
    amp *= 0.5;
  }
  return value;
}

float easeInOutCubic(float x) {
  return x < 0.5
    ? 4.0 * x * x * x
    : 1.0 - pow(-2.0 * x + 2.0, 3.0) / 2.0;
}

float easeOutCubic(float x) {
  return 1.0 - pow(1.0 - x, 3.0);
}

float easeInOutExpo(float x) {
  if (x <= 0.0) return 0.0;
  if (x >= 1.0) return 1.0;
  return x < 0.5
    ? pow(2.0, 20.0 * x - 10.0) * 0.5
    : (2.0 - pow(2.0, -20.0 * x + 10.0)) * 0.5;
}

void main() {
  // SVG-like coordinates: +x right, +y down, centered at (0.5, u_centerY), scaled by u_unitScale
  vec2 uvSvg = vec2(v_uv.x, 1.0 - v_uv.y);
  vec2 p = (uvSvg - vec2(0.5, u_centerY)) * vec2(u_aspect, 1.0) / max(u_unitScale, 0.2) - vec2(u_panX, 0.0);

  // Phase 1 (0.00s -> 0.32s): Horizontal interface, blue slightly high then migrating downward (2x speed)
  float migrateT = clamp((u_time - 0.02) / 0.28, 0.0, 1.0);
  float levelY = mix(-0.145, 0.0, easeOutCubic(migrateT));

  // Sudden bloom of mingling tendrils as the upper layer surges down
  float mingleBloom = mix(0.32, 1.12, smoothstep(0.03, 0.22, u_time));

  // Phase 2 (0.32s -> 0.64s): Suddenly swing 0 deg -> 45 deg AND pull straight (2x speed)
  float tTiltStart = 0.32;
  float tiltDuration = 0.32 / max(u_snapSpeed, 0.25);
  float tiltRaw = clamp((u_time - tTiltStart) / tiltDuration, 0.0, 1.0);
  float tiltEase = easeInOutExpo(tiltRaw);

  // Crisp damped angular snap right as it locks to 45 deg
  float tiltPost = max(u_time - (tTiltStart + tiltDuration * 0.72), 0.0);
  float angleOvershoot = 0.0;
  if (u_time > tTiltStart + tiltDuration * 0.72) {
    angleOvershoot = sin(tiltPost * 42.0) * exp(-tiltPost * 18.0) * 0.032;
  }

  float theta = mix(0.0, 0.78539816, tiltEase) + angleOvershoot; // 0 -> 45 deg
  vec2 normal = vec2(sin(theta), cos(theta));

  // Offset passes smoothly from levelY at center down to 0 at 45 deg
  float dBase = dot(p, normal) - levelY * (1.0 - tiltEase);

  // Straighten curve lags tilt slightly so branches whip straight as the plane locks to 45 deg
  float straightenRaw = clamp((u_time - (tTiltStart + 0.04)) / (tiltDuration * 0.90), 0.0, 1.0);
  float straightenEase = easeInOutCubic(straightenRaw);
  float warpEnvelope = mingleBloom * (1.0 - straightenEase);

  // 2x faster organic flow along the interface
  float flow = u_time * 0.85;
  vec2 warpCoord = p * 2.55 * u_dendriteScale;

  // Stage 1: macro fluid surge waves
  vec2 q = vec2(
    fbm(warpCoord + vec2(0.0, -flow * 0.55)),
    fbm(warpCoord + vec2(5.2, 1.3 + flow * 0.40))
  );

  // Stage 2: domain-warped curl for dendritic branching tendrils
  vec2 r = vec2(
    fbm(warpCoord * 1.9 + 1.85 * q + vec2(1.7, 9.2) + vec2(flow * 0.20, -flow * 0.28)),
    fbm(warpCoord * 1.9 + 1.85 * q + vec2(8.3, 2.8) - vec2(flow * 0.16, flow * 0.22))
  );

  // Bidirectional ridged filaments so branches interlace cleanly across the seam
  float n1 = snoise(p * 4.2 * u_dendriteScale + 1.45 * r + vec2(0.0, -flow * 0.30));
  float n2 = snoise(p * 9.4 * u_dendriteScale + 1.65 * r + 0.75 * q);

  float dir1 = smoothstep(-0.35, 0.35, r.x) * 2.0 - 1.0;
  float dir2 = smoothstep(-0.35, 0.35, q.y) * 2.0 - 1.0;

  float branchA = pow(clamp(1.0 - abs(n1), 0.0, 1.0), 2.3) * dir1;
  float branchB = pow(clamp(1.0 - abs(n2), 0.0, 1.0), 2.9) * dir2;

  float seamFocus = exp(-dBase * dBase * 1.35);
  float boundaryDisp = (
    0.20 * (q.x * 0.55 + r.y * 0.45) +
    0.24 * branchA +
    0.13 * branchB
  ) * u_warpStrength * warpEnvelope * seamFocus;

  float finalField = dBase + boundaryDisp;

  // Solid flat colors on both sides (#201F35 top/top-left, #38303F bottom/bottom-right)
  float edge = mix(u_edgeSharpness, 0.0018, straightenEase);
  float indigoMask = 1.0 - smoothstep(-edge, edge, finalField);
  vec3 color = mix(COL_SLATE, COL_INDIGO, indigoMask);

  // Optional subtle surface-tension rim strictly along the branching boundary
  float rimPresence = 1.0 - smoothstep(0.75, 1.0, straightenEase);
  float rim = exp(-abs(finalField) * 220.0) * 0.22 * u_meniscus * rimPresence;
  color += COL_MENISCUS * rim;

  outColor = vec4(color, 1.0);
}
`;
