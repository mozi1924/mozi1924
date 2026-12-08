export interface MotionParams {
  dropHeightPx: number;
  rotAngleDeg: number;
  overshoot: number;
  snapSpeed: number;
  textSpeed: number;
  isWideLayout: boolean;
}

export interface WrenchTransform {
  visible: boolean;
  masterScale: number;
  masterY: number;
  masterRotDeg: number;
  jawOpacity: number;
  jawScale: number;
  jawOffsetX: number;
  jawOffsetY: number;
  jawRotDeg: number;
  handleOpacity: number;
  handleScale: number;
  handleOffsetX: number;
  handleOffsetY: number;
  handleRotDeg: number;
  panXUnits: number; // Normalized to scaled stage unit height; shared identically by WebGL & SVG
  centerY: number; // Normalized viewport Y (0..1) of the lockup center
  textCharProgress: number[]; // 0..1 per character of "MoZiToolKit"
  heroActionsRevealed: boolean;
}

export const WORDMARK_TEXT = 'MoZiToolKit';
export const INTRO_TOTAL_DURATION_SEC = 2.2;
export const INTRO_REVEAL_THRESHOLD_SEC = 1.48;

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

function easeOutCubic(x: number): number {
  const t = clamp01(x);
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(x: number): number {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutQuart(x: number): number {
  const t = clamp01(x);
  return 1 - Math.pow(1 - t, 4);
}

function easeOutExpo(x: number): number {
  const t = clamp01(x);
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

/**
 * Hard mechanical travel: fast exponential approach into a crisp, high-frequency CNC detent.
 */
function rigidMechanicalSnap(tRaw: number, overshoot: number): number {
  const t = clamp01(tRaw);
  if (t <= 0) return 0;
  if (t >= 1) return 1;

  const hitT = 0.68;
  if (t < hitT) {
    return easeOutExpo(t / hitT);
  }
  const post = (t - hitT) / (1 - hitT);
  const detent = Math.sin(post * Math.PI * 1.65) * Math.exp(-5.5 * post) * 0.065 * overshoot;
  return 1 + detent;
}

/**
 * Rigid rotational lock: crisp angular drive with tiny sharp mechanical stop ("咔哒卡死").
 */
function rigidRotationLock(tRaw: number, overshoot: number): number {
  const t = clamp01(tRaw);
  if (t <= 0) return 0;
  if (t >= 1) return 1;

  const hitT = 0.66;
  if (t < hitT) {
    const u = t / hitT;
    return 1 - Math.pow(1 - u, 3.6);
  }
  const post = (t - hitT) / (1 - hitT);
  const click = Math.sin(post * Math.PI * 1.5) * Math.exp(-6.2 * post) * 0.08 * overshoot;
  return 1 + click;
}

export function evaluateWrenchMotion(timeSec: number, params: MotionParams): WrenchTransform {
  const tTiltStart = 0.32;
  const tiltDuration = 0.32 / Math.max(params.snapSpeed, 0.25);

  const tHandleStart = Math.max(0.52, tTiltStart + tiltDuration * 0.78); // 0.5696s ≈ 0.57s
  const tJawStart = tHandleStart + 0.045;
  const partDur = 0.34;
  const tBiteImpact = tJawStart + partDur * 0.66;
  const tWrenchSettled = tJawStart + partDur;

  const speed = Math.max(params.textSpeed, 0.3);
  const tPushStart = tWrenchSettled + 0.02;
  const pushDuration = 0.36 / speed;
  const tTextStart = tPushStart + 0.05;
  const charStagger = 0.019 / speed;
  const charDur = 0.14 / speed;
  const tTextEnd = tTextStart + (WORDMARK_TEXT.length - 1) * charStagger + charDur;

  // After wordmark completes (~1.36s), glide logo & wordmark upward so the two action buttons emerge right below the text
  const tLiftStart = tTextEnd + 0.04;
  const liftDuration = 0.46;
  const liftProgress = easeInOutCubic((timeSec - tLiftStart) / liftDuration);
  const startCenterY = 0.50;
  const endCenterY = params.isWideLayout ? 0.43 : 0.37;
  const centerY = startCenterY + (endCenterY - startCenterY) * liftProgress;

  const heroActionsRevealed = timeSec >= INTRO_REVEAL_THRESHOLD_SEC;

  let panXUnits = 0;
  const textCharProgress = new Array<number>(WORDMARK_TEXT.length).fill(0);

  if (params.isWideLayout) {
    const pushT = clamp01((timeSec - tPushStart) / pushDuration);
    panXUnits = -0.395 * easeOutQuart(pushT);

    for (let i = 0; i < WORDMARK_TEXT.length; i++) {
      const start = tTextStart + i * charStagger;
      textCharProgress[i] = easeOutCubic((timeSec - start) / charDur);
    }
  } else {
    for (let i = 0; i < WORDMARK_TEXT.length; i++) {
      const start = tPushStart + i * charStagger;
      textCharProgress[i] = easeOutCubic((timeSec - start) / charDur);
    }
  }

  if (timeSec < tHandleStart) {
    return {
      visible: false,
      masterScale: 1,
      masterY: 0,
      masterRotDeg: 0,
      jawOpacity: 0,
      jawScale: 1,
      jawOffsetX: 0,
      jawOffsetY: 0,
      jawRotDeg: 0,
      handleOpacity: 0,
      handleScale: 1,
      handleOffsetX: 0,
      handleOffsetY: 0,
      handleRotDeg: 0,
      panXUnits,
      centerY,
      textCharProgress,
      heroActionsRevealed,
    };
  }

  // Handle (#BB7907) — rigid solid metal drop & snap
  const hLocal = timeSec - tHandleStart;
  const hOpacity = clamp01(hLocal / 0.032);
  const hScale = 0.95 + 0.05 * easeOutCubic(clamp01(hLocal / 0.08));
  const hRemDrop = 1 - rigidMechanicalSnap(hLocal / partDur, params.overshoot);
  const hRemRot = 1 - rigidRotationLock(hLocal / partDur, params.overshoot);

  const handleOffsetX = -10 * hRemDrop;
  const handleOffsetY = -params.dropHeightPx * 0.90 * hRemDrop;
  const handleRotDeg = -params.rotAngleDeg * 1.15 * hRemRot;

  // Jaw (#3F89FC) — closed hollow back frame snaps onto the handle 45ms later
  const jLocal = Math.max(0, timeSec - tJawStart);
  const jawVisible = timeSec >= tJawStart;
  const jOpacity = jawVisible ? clamp01(jLocal / 0.032) : 0;
  const jScale = jawVisible ? 0.94 + 0.06 * easeOutCubic(clamp01(jLocal / 0.08)) : 0.94;
  const jRemDrop = 1 - rigidMechanicalSnap(jLocal / partDur, params.overshoot * 1.05);
  const jRemRot = 1 - rigidRotationLock(jLocal / partDur, params.overshoot * 1.05);

  const jawOffsetX = 12 * jRemDrop;
  const jawOffsetY = -params.dropHeightPx * 1.12 * jRemDrop;
  const jawRotDeg = params.rotAngleDeg * 1.35 * jRemRot;

  // Tight metallic lock shockwave
  const recoilT = Math.max(0, timeSec - tBiteImpact);
  const recoilEnv = timeSec >= tBiteImpact ? Math.exp(-recoilT * 26.0) * Math.sin(recoilT * 52.0) : 0;
  const masterY = recoilEnv * 2.4 * params.overshoot;
  const masterRotDeg = recoilEnv * -1.4 * params.overshoot;
  const masterScale = 1 + recoilEnv * 0.012 * params.overshoot;

  return {
    visible: true,
    masterScale,
    masterY,
    masterRotDeg,
    jawOpacity: jOpacity,
    jawScale: jScale,
    jawOffsetX,
    jawOffsetY,
    jawRotDeg,
    handleOpacity: hOpacity,
    handleScale: hScale,
    handleOffsetX,
    handleOffsetY,
    handleRotDeg,
    panXUnits,
    centerY,
    textCharProgress,
    heroActionsRevealed,
  };
}
