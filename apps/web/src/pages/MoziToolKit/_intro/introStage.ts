import {
  evaluateWrenchMotion,
  INTRO_TOTAL_DURATION_SEC,
  WORDMARK_TEXT,
} from './easing';
import { FRAGMENT_SHADER_SOURCE, VERTEX_SHADER_SOURCE } from './shader';

// Hand-tuned user preset from web-logo-intro
const INTRO_PRESET = {
  dendriteScale: 1.25,
  warpStrength: 1.15,
  snapSpeed: 1.0,
  edgeSharpness: 0.006,
  meniscus: true,
  dropHeightPx: 72,
  rotAngleDeg: 28,
  overshoot: 0.5,
  silhouette: false,
  textSpeed: 1.0,
} as const;

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Failed to allocate WebGL shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? 'Unknown shader compile error';
    gl.deleteShader(shader);
    throw new Error(log);
  }
  return shader;
}

function createProgram(gl: WebGL2RenderingContext): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SOURCE);
  const program = gl.createProgram();
  if (!program) throw new Error('Failed to allocate WebGL program');
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) ?? 'Unknown program link error';
    gl.deleteProgram(program);
    throw new Error(log);
  }
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  return program;
}

export interface IntroController {
  replay: () => void;
  destroy: () => void;
}

export function mountMtkIntro(heroEl: HTMLElement): IntroController | null {
  const canvas = heroEl.querySelector<HTMLCanvasElement>('#mtk-intro-canvas');
  const wrenchSvg = heroEl.querySelector<SVGSVGElement>('#mtk-wrench-svg');
  const wrenchMaster = heroEl.querySelector<SVGGElement>('#mtk-wrench-master');
  const wrenchJaw = heroEl.querySelector<SVGGElement>('#mtk-wrench-jaw');
  const wrenchHandle = heroEl.querySelector<SVGGElement>('#mtk-wrench-handle');
  const wordmarkOverlay = heroEl.querySelector<HTMLDivElement>('#mtk-wordmark-overlay');
  const actionsWrap = heroEl.querySelector<HTMLDivElement>('#mtk-hero-actions');
  const replayBtn = heroEl.querySelector<HTMLButtonElement>('#mtk-intro-replay');

  if (
    !canvas ||
    !wrenchSvg ||
    !wrenchMaster ||
    !wrenchJaw ||
    !wrenchHandle ||
    !wordmarkOverlay
  ) {
    return null;
  }

  // Populate wordmark spans cleanly
  wordmarkOverlay.replaceChildren();
  const wordmarkChars = Array.from(WORDMARK_TEXT).map((ch) => {
    const span = document.createElement('span');
    span.className = 'mtk-wordmark-char';
    span.textContent = ch;
    wordmarkOverlay.appendChild(span);
    return span;
  });

  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  const layoutForeground = (
    stageCssWidth: number,
    stageCssHeight: number,
    isWideLayout: boolean,
    unitPx: number,
    panXUnits: number,
    centerY: number,
  ) => {
    const wrenchPx = Math.round(unitPx * (isWideLayout ? 0.42 : 0.36));
    const panPx = panXUnits * unitPx;
    const centerYPx = centerY * stageCssHeight;

    wrenchSvg.style.width = `${wrenchPx}px`;
    wrenchSvg.style.height = `${wrenchPx}px`;
    wrenchSvg.style.translate = `${(stageCssWidth * 0.5 + panPx - wrenchPx * 0.5).toFixed(2)}px ${(centerYPx - wrenchPx * 0.5).toFixed(2)}px`;

    if (isWideLayout) {
      const fontSizePx = unitPx * 0.092;
      const wordmarkLeftPx = stageCssWidth * 0.5 + panPx + unitPx * 0.255;
      wordmarkOverlay.style.fontSize = `${fontSizePx.toFixed(2)}px`;
      wordmarkOverlay.style.translate = `${wordmarkLeftPx.toFixed(2)}px ${centerYPx.toFixed(2)}px`;
      wordmarkOverlay.style.transform = 'translateY(-50%)';

      if (actionsWrap) {
        const actionsTopPx = centerYPx + fontSizePx * 0.88;
        const maxW = Math.max(240, stageCssWidth - wordmarkLeftPx - 24);
        actionsWrap.style.top = '0px';
        actionsWrap.style.left = '0px';
        actionsWrap.style.width = 'auto';
        actionsWrap.style.maxWidth = `${maxW.toFixed(0)}px`;
        actionsWrap.style.translate = `${wordmarkLeftPx.toFixed(2)}px ${actionsTopPx.toFixed(2)}px`;
        actionsWrap.dataset.layout = 'wide';
      }
    } else {
      const fontSizePx = Math.max(26, Math.min(44, stageCssWidth * 0.09));
      const wordmarkTopPx = centerYPx + wrenchPx * 0.5 + 20;
      wordmarkOverlay.style.fontSize = `${fontSizePx.toFixed(2)}px`;
      wordmarkOverlay.style.translate = `${(stageCssWidth * 0.5).toFixed(2)}px ${wordmarkTopPx.toFixed(2)}px`;
      wordmarkOverlay.style.transform = 'translate(-50%, 0)';

      if (actionsWrap) {
        const actionsTopPx = wordmarkTopPx + fontSizePx + 24;
        actionsWrap.style.top = '0px';
        actionsWrap.style.left = '0px';
        actionsWrap.style.width = '100%';
        actionsWrap.style.maxWidth = 'none';
        actionsWrap.style.translate = `0px ${actionsTopPx.toFixed(2)}px`;
        actionsWrap.dataset.layout = 'compact';
      }
    }
  };

  if (!gl) {
    const rect = heroEl.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth || 1280);
    const h = Math.max(1, rect.height || window.innerHeight || 720);
    const aspect = w / h;
    const isWideLayout = w >= 720 && aspect >= 1.05;
    const unitScale = isWideLayout ? Math.min(1, aspect / 1.75) : Math.min(1, aspect / 0.85);
    layoutForeground(w, h, isWideLayout, h * unitScale, isWideLayout ? -0.395 : 0, isWideLayout ? 0.43 : 0.37);
    wrenchSvg.style.opacity = '1';
    for (const span of wordmarkChars) {
      span.style.opacity = '1';
      span.style.transform = 'none';
    }
    heroEl.dataset.introFallback = 'true';
    heroEl.dataset.introState = 'revealed';
    return null;
  }

  const program = createProgram(gl);
  gl.useProgram(program);

  const quad = new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

  const posLoc = gl.getAttribLocation(program, 'a_position');
  gl.enableVertexAttribArray(posLoc);
  gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

  const uniforms = {
    time: gl.getUniformLocation(program, 'u_time'),
    aspect: gl.getUniformLocation(program, 'u_aspect'),
    unitScale: gl.getUniformLocation(program, 'u_unitScale'),
    centerY: gl.getUniformLocation(program, 'u_centerY'),
    panX: gl.getUniformLocation(program, 'u_panX'),
    dendriteScale: gl.getUniformLocation(program, 'u_dendriteScale'),
    warpStrength: gl.getUniformLocation(program, 'u_warpStrength'),
    snapSpeed: gl.getUniformLocation(program, 'u_snapSpeed'),
    edgeSharpness: gl.getUniformLocation(program, 'u_edgeSharpness'),
    meniscus: gl.getUniformLocation(program, 'u_meniscus'),
  };

  let stageCssWidth = heroEl.clientWidth || window.innerWidth || 1280;
  let stageCssHeight = heroEl.clientHeight || window.innerHeight || 720;
  let currentTime = reducedMotionQuery.matches ? INTRO_TOTAL_DURATION_SEC : 0;
  let isPlaying = !reducedMotionQuery.matches;
  let lastTimestamp = performance.now();
  let rafId = 0;
  let isDisposed = false;
  let isOffscreen = false;

  const setRevealState = (revealed: boolean) => {
    heroEl.dataset.introState = revealed ? 'revealed' : 'playing';
  };

  setRevealState(reducedMotionQuery.matches);

  const resizeCanvas = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = heroEl.getBoundingClientRect();
    stageCssWidth = Math.max(1, rect.width);
    stageCssHeight = Math.max(1, rect.height);
    const w = Math.max(1, Math.round(stageCssWidth * dpr));
    const h = Math.max(1, Math.round(stageCssHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, w, h);
  };

  const renderFrame = (t: number) => {
    const clampedT = Math.min(t, INTRO_TOTAL_DURATION_SEC);
    const aspect = stageCssWidth / Math.max(1, stageCssHeight);
    const isWideLayout = stageCssWidth >= 720 && aspect >= 1.05;
    const unitScale = isWideLayout
      ? Math.min(1, aspect / 1.75)
      : Math.min(1, aspect / 0.85);
    const unitPx = stageCssHeight * unitScale;

    const motion = evaluateWrenchMotion(clampedT, {
      dropHeightPx: INTRO_PRESET.dropHeightPx,
      rotAngleDeg: INTRO_PRESET.rotAngleDeg,
      overshoot: INTRO_PRESET.overshoot,
      snapSpeed: INTRO_PRESET.snapSpeed,
      textSpeed: INTRO_PRESET.textSpeed,
      isWideLayout,
    });

    gl.useProgram(program);
    gl.uniform1f(uniforms.time, clampedT);
    gl.uniform1f(uniforms.aspect, aspect);
    gl.uniform1f(uniforms.unitScale, unitScale);
    gl.uniform1f(uniforms.centerY, motion.centerY);
    gl.uniform1f(uniforms.panX, motion.panXUnits);
    gl.uniform1f(uniforms.dendriteScale, INTRO_PRESET.dendriteScale);
    gl.uniform1f(uniforms.warpStrength, INTRO_PRESET.warpStrength);
    gl.uniform1f(uniforms.snapSpeed, INTRO_PRESET.snapSpeed);
    gl.uniform1f(uniforms.edgeSharpness, INTRO_PRESET.edgeSharpness);
    gl.uniform1f(uniforms.meniscus, INTRO_PRESET.meniscus ? 1.0 : 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    layoutForeground(
      stageCssWidth,
      stageCssHeight,
      isWideLayout,
      unitPx,
      motion.panXUnits,
      motion.centerY,
    );
    wrenchSvg.style.opacity = motion.visible ? '1' : '0';

    if (motion.visible) {
      const s = 0.82 * motion.masterScale;
      wrenchMaster.setAttribute(
        'transform',
        `translate(128, ${(128 + motion.masterY).toFixed(3)}) rotate(${motion.masterRotDeg.toFixed(3)}) scale(${s.toFixed(4)}) translate(-138, -126)`,
      );
      wrenchJaw.setAttribute('opacity', motion.jawOpacity.toFixed(4));
      wrenchJaw.setAttribute(
        'transform',
        `translate(${(128 + motion.jawOffsetX).toFixed(3)}, ${(96 + motion.jawOffsetY).toFixed(3)}) rotate(${motion.jawRotDeg.toFixed(3)}) scale(${motion.jawScale.toFixed(4)}) translate(-128, -96)`,
      );
      wrenchHandle.setAttribute('opacity', motion.handleOpacity.toFixed(4));
      wrenchHandle.setAttribute(
        'transform',
        `translate(${(124 + motion.handleOffsetX).toFixed(3)}, ${(130 + motion.handleOffsetY).toFixed(3)}) rotate(${motion.handleRotDeg.toFixed(3)}) scale(${motion.handleScale.toFixed(4)}) translate(-124, -130)`,
      );
    }

    const liftPx = Math.max(10, unitPx * 0.042);
    for (let i = 0; i < wordmarkChars.length; i++) {
      const p = motion.textCharProgress[i] ?? 0;
      const charEl = wordmarkChars[i];
      charEl.style.opacity = p.toFixed(4);
      charEl.style.transform = `translateY(${((1 - p) * liftPx).toFixed(2)}px)`;
    }

    if (motion.heroActionsRevealed) {
      setRevealState(true);
    }
  };

  const stopLoop = () => {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  };

  const tick = (now: number) => {
    if (isDisposed || !isPlaying || isOffscreen || document.hidden) {
      rafId = 0;
      return;
    }

    const dt = Math.min((now - lastTimestamp) / 1000, 0.05);
    lastTimestamp = now;
    currentTime += dt;

    if (currentTime >= INTRO_TOTAL_DURATION_SEC) {
      currentTime = INTRO_TOTAL_DURATION_SEC;
      isPlaying = false;
      renderFrame(currentTime);
      rafId = 0;
      return;
    }

    renderFrame(currentTime);
    rafId = requestAnimationFrame(tick);
  };

  const startLoop = () => {
    if (!rafId && isPlaying && !isOffscreen && !document.hidden && !isDisposed) {
      lastTimestamp = performance.now();
      rafId = requestAnimationFrame(tick);
    }
  };

  const replay = () => {
    if (isDisposed) return;
    currentTime = reducedMotionQuery.matches ? INTRO_TOTAL_DURATION_SEC : 0;
    setRevealState(reducedMotionQuery.matches);
    isPlaying = !reducedMotionQuery.matches;
    renderFrame(currentTime);
    if (isPlaying) {
      startLoop();
    }
  };

  const handleVisibilityChange = () => {
    if (!document.hidden) {
      startLoop();
    } else {
      stopLoop();
    }
  };
  document.addEventListener('visibilitychange', handleVisibilityChange);

  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        isOffscreen = !entry.isIntersecting;
        if (isOffscreen) {
          stopLoop();
        } else {
          startLoop();
        }
      }
    },
    { threshold: 0.02 },
  );
  intersectionObserver.observe(heroEl);

  const resizeObserver = new ResizeObserver(() => {
    resizeCanvas();
    renderFrame(currentTime);
  });
  resizeObserver.observe(heroEl);

  const handleReplayClick = () => replay();
  replayBtn?.addEventListener('click', handleReplayClick);

  resizeCanvas();
  renderFrame(currentTime);
  // Reveal WebGL canvas smoothly over the #38303f placeholder once frame 0 is painted
  requestAnimationFrame(() => {
    if (!isDisposed) {
      heroEl.dataset.introReady = 'true';
    }
  });
  if (isPlaying) {
    startLoop();
  }

  return {
    replay,
    destroy: () => {
      isDisposed = true;
      stopLoop();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      intersectionObserver.disconnect();
      resizeObserver.disconnect();
      replayBtn?.removeEventListener('click', handleReplayClick);
      gl.deleteBuffer(vbo);
      gl.deleteProgram(program);
    },
  };
}
