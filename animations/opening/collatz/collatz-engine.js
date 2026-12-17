/**
 * Collatz Conjecture Cosmic Opening Animation Engine (WebGL + Three.js)
 *
 * Shots:
 *   1 (0.0s – 6.45s): Deep space + TypeScript collatz() code block + typing "// Wait, will it work?" + pause
 *   2 (6.45s – 18.4s): Ulam spiral grid of positive integers, accelerating reverse-Collatz absorption
 *                      (1 -> 2 -> 4 -> 8 -> 16 -> 5,32 ...), brightness encoding subtree weight,
 *                      camera pulling far back to reveal a chaotic cosmic network
 *   3 (18.4s – 20.0s): Freeze frame (RAF halted), background blur, portal title & navigation links
 *
 * Performance & Memory Hygiene:
 *   - Strict device check: cores < 4 or deviceMemory < 4GB (or no WebGL) -> skip Three.js entirely,
 *     jump directly to Shot 3 using pre-rendered fallback background image.
 *   - Only 5 GPU draw calls total (sky nebula, stars, spiral/tree points, curved tree edges, early labels).
 *   - Total geometry + texture VRAM ~3 MB; zero post-processing FBOs; zero per-frame JS allocations.
 *   - RAF loop stops completely once frozen in Shot 3 (0% steady-state CPU/GPU).
 */

const THREE_CDN_PRIMARY = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js';
const THREE_CDN_FALLBACK = 'https://unpkg.com/three@0.170.0/build/three.module.min.js';

const DEFAULT_TIMING = {
  codeFadeIn: 0.35,
  cursorAppear: 1.5,
  insertLine: 1.9,
  typeStart: 2.15,
  typeEnd: 4.05,
  pauseEnd: 5.75,
  shot1OutEnd: 6.45,
  shot2Start: 6.45,
  shot2End: 18.4,
  totalDuration: 20.0,
};

const COMMENT_TEXT = '// Wait, will it work?';

// Iconic early Collatz nodes to label during close-up Genesis phase
const LABELED_NUMBERS = [1, 2, 4, 8, 16, 5, 32, 10, 3, 20, 64, 6];

/**
 * Diagnose device capability according to strict budget:
 * hardwareConcurrency < 4 OR deviceMemory < 4GB OR no WebGL -> low-performance fallback.
 */
export function diagnoseDevice(options = {}) {
  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const cores = typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
    ? navigator.hardwareConcurrency
    : null;
  const memory = typeof navigator !== 'undefined' && typeof navigator.deviceMemory === 'number'
    ? navigator.deviceMemory
    : null;

  if (options.forceLowPerf || (params && params.get('lowperf') === '1')) {
    return { lowPerf: true, reason: 'forced-lowperf', cores, memory };
  }

  const forceWebGL = Boolean(options.forceWebGL || (params && params.get('webgl') === '1'));

  if (!forceWebGL) {
    if (cores !== null && cores < 4) {
      return { lowPerf: true, reason: `low-cores(${cores})`, cores, memory };
    }
    if (memory !== null && memory < 4) {
      return { lowPerf: true, reason: `low-memory(${memory}GB)`, cores, memory };
    }
  }

  // Probe WebGL support cleanly without leaking a context
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false })
      || probeCanvas.getContext('webgl', { failIfMajorPerformanceCaveat: false });
    if (!gl) {
      return { lowPerf: true, reason: 'no-webgl', cores, memory };
    }
    const loseExt = gl.getExtension('WEBGL_lose_context');
    if (loseExt) loseExt.loseContext();
  } catch (_) {
    return { lowPerf: true, reason: 'webgl-probe-error', cores, memory };
  }

  return { lowPerf: false, reason: 'ok', cores, memory };
}

/**
 * Ulam square spiral coordinate for positive integer n >= 1.
 * 1 -> (0,0), 2 -> (1,0), 3 -> (1,1), 4 -> (0,1), 5 -> (-1,1) ...
 */
function ulamCoord(n, out) {
  if (n === 1) {
    out[0] = 0;
    out[1] = 0;
    return;
  }
  const k = Math.ceil((Math.sqrt(n) - 1) * 0.5);
  const t = 2 * k;
  let m = (2 * k + 1) * (2 * k + 1);
  if (n >= m - t) {
    out[0] = k - (m - n);
    out[1] = -k;
    return;
  }
  m -= t;
  if (n >= m - t) {
    out[0] = -k;
    out[1] = -k + (m - n);
    return;
  }
  m -= t;
  if (n >= m - t) {
    out[0] = -k + (m - n);
    out[1] = k;
    return;
  }
  out[0] = k;
  out[1] = k - (m - n - t);
}

/**
 * Deterministic lightweight hash in [-1, 1] for organic 3D z-relief.
 */
function hash1(n) {
  let x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return (x - Math.floor(x)) * 2.0 - 1.0;
}

/**
 * Build compact GPU-ready TypedArrays for the Ulam spiral & reverse-Collatz tree.
 * All temporary BFS buffers are released as soon as this function returns.
 */
function buildCollatzData(maxN = 16000) {
  const CELL = 1.48;
  const SEGMENTS_PER_EDGE = 4;

  // 1. Reverse Collatz BFS from root 1 within [1, maxN]
  const step = new Int16Array(maxN + 1);
  step.fill(-1);
  const parent = new Int32Array(maxN + 1);
  const order = new Int32Array(maxN);
  let orderLen = 0;

  step[1] = 0;
  order[orderLen++] = 1;

  for (let head = 0; head < orderLen; head++) {
    const v = order[head];
    const nextStep = step[v] + 1;

    // Even predecessor: a = 2v (f(a) = a / 2 = v)
    const a = v * 2;
    if (a <= maxN && step[a] === -1) {
      step[a] = nextStep;
      parent[a] = v;
      order[orderLen++] = a;
    }

    // Odd predecessor: b = (v - 1) / 3, requires b > 1 and b odd (f(b) = 3b + 1 = v)
    if ((v - 1) % 3 === 0) {
      const b = (v - 1) / 3;
      if (b > 1 && (b & 1) === 1 && b <= maxN && step[b] === -1) {
        step[b] = nextStep;
        parent[b] = v;
        order[orderLen++] = b;
      }
    }
  }

  const maxStep = step[order[orderLen - 1]];

  // 2. Bottom-up subtree weight and max descendant wave step
  const weight = new Uint32Array(maxN + 1);
  const maxDescStep = new Int16Array(maxN + 1);

  for (let i = orderLen - 1; i >= 0; i--) {
    const u = order[i];
    weight[u] += 1;
    if (maxDescStep[u] < step[u]) {
      maxDescStep[u] = step[u];
    }
    const p = parent[u];
    if (p > 0) {
      weight[p] += weight[u];
      if (maxDescStep[p] < maxDescStep[u]) {
        maxDescStep[p] = maxDescStep[u];
      }
    }
  }

  const logMaxWeight = Math.log(1 + weight[1]);

  // 3. Precompute spiral grid positions & subtly magnetically pulled tree positions
  const gridX = new Float32Array(maxN + 1);
  const gridY = new Float32Array(maxN + 1);
  const treeX = new Float32Array(maxN + 1);
  const treeY = new Float32Array(maxN + 1);
  const treeZ = new Float32Array(maxN + 1);
  const weightNorm = new Float32Array(maxN + 1);

  const tmpCoord = [0, 0];
  for (let n = 1; n <= maxN; n++) {
    ulamCoord(n, tmpCoord);
    const gx = tmpCoord[0] * CELL;
    const gy = tmpCoord[1] * CELL;
    gridX[n] = gx;
    gridY[n] = gy;
    treeX[n] = gx;
    treeY[n] = gy;
    treeZ[n] = 0;

    if (step[n] >= 0) {
      weightNorm[n] = Math.log(1 + weight[n]) / logMaxWeight;
    }
  }

  // Compute absorbed node target positions in BFS order (parent position ready before child)
  for (let i = 0; i < orderLen; i++) {
    const u = order[i];
    const wn = weightNorm[u];
    if (u === 1) {
      treeX[1] = 0;
      treeY[1] = 0;
      treeZ[1] = 6.8;
      continue;
    }
    const p = parent[u];
    const dx = treeX[p] - gridX[u];
    const dy = treeY[p] - gridY[u];
    const dist = Math.hypot(dx, dy);
    // Magnetic pull toward parent: stronger proportionally on local cells, gentle tether on long 3n+1 leaps
    const pull = 0.24 / (1.0 + dist * 0.045);
    treeX[u] = gridX[u] + dx * pull;
    treeY[u] = gridY[u] + dy * pull;
    treeZ[u] = wn * 6.8 - Math.min(step[u], 140) * 0.032 + hash1(u) * 0.55;
  }

  // 4. Pack Points geometry attributes for all 1..maxN integers on the spiral grid
  const pointGridPos = new Float32Array(maxN * 3);
  const pointTreePos = new Float32Array(maxN * 3);
  const pointMeta = new Float32Array(maxN * 4); // birthStep, maxDescStep, weightNorm, isAbsorbed

  for (let n = 1; n <= maxN; n++) {
    const idx3 = (n - 1) * 3;
    const idx4 = (n - 1) * 4;
    pointGridPos[idx3] = gridX[n];
    pointGridPos[idx3 + 1] = gridY[n];
    pointGridPos[idx3 + 2] = 0;

    pointTreePos[idx3] = treeX[n];
    pointTreePos[idx3 + 1] = treeY[n];
    pointTreePos[idx3 + 2] = treeZ[n];

    const isAbs = step[n] >= 0 ? 1.0 : 0.0;
    pointMeta[idx4] = isAbs ? step[n] : 9999.0;
    pointMeta[idx4 + 1] = isAbs ? maxDescStep[n] : 9999.0;
    pointMeta[idx4 + 2] = isAbs ? weightNorm[n] : 0.0;
    pointMeta[idx4 + 3] = isAbs;
  }

  // 5. Pack Curved Bezier LineSegments geometry for all (orderLen - 1) tree edges
  const edgeCount = orderLen - 1;
  const edgeVertCount = edgeCount * SEGMENTS_PER_EDGE * 2;
  const edgePos = new Float32Array(edgeVertCount * 3);
  const edgeMeta = new Float32Array(edgeVertCount * 4); // birthStep, maxDescStep, weightNorm, segT
  const edgeKind = new Float32Array(edgeVertCount);     // 0 = even (n/2), 1 = odd (3n+1)

  let vOffset = 0;
  for (let i = 1; i < orderLen; i++) {
    const u = order[i];
    const p = parent[u];
    const isOddJump = (u & 1) === 1 ? 1.0 : 0.0;

    const x0 = treeX[u];
    const y0 = treeY[u];
    const z0 = treeZ[u];

    const x2 = treeX[p];
    const y2 = treeY[p];
    const z2 = treeZ[p];

    const dx = x2 - x0;
    const dy = y2 - y0;
    const dist = Math.hypot(dx, dy) + 1e-5;
    const nx = -dy / dist;
    const ny = dx / dist;

    // Quadratic Bezier control point: gentle spiral curve for n/2, higher sweeping cosmic arc for 3n+1
    const bendSign = isOddJump > 0.5 ? -1.0 : 1.0;
    const bendMag = Math.min(dist * (isOddJump > 0.5 ? 0.22 : 0.14), isOddJump > 0.5 ? 15.0 : 9.0);
    const archZ = Math.min(dist * (isOddJump > 0.5 ? 0.11 : 0.045), 9.0);

    const cx = (x0 + x2) * 0.5 + nx * bendMag * bendSign;
    const cy = (y0 + y2) * 0.5 + ny * bendMag * bendSign;
    const cz = (z0 + z2) * 0.5 + archZ;

    const bStep = step[u];
    const mDesc = maxDescStep[u];
    const wEdge = weightNorm[u];

    for (let s = 0; s < SEGMENTS_PER_EDGE; s++) {
      const tA = s / SEGMENTS_PER_EDGE;
      const tB = (s + 1) / SEGMENTS_PER_EDGE;

      const invA = 1.0 - tA;
      const ax = invA * invA * x0 + 2 * invA * tA * cx + tA * tA * x2;
      const ay = invA * invA * y0 + 2 * invA * tA * cy + tA * tA * y2;
      const az = invA * invA * z0 + 2 * invA * tA * cz + tA * tA * z2;

      const invB = 1.0 - tB;
      const bx = invB * invB * x0 + 2 * invB * tB * cx + tB * tB * x2;
      const by = invB * invB * y0 + 2 * invB * tB * cy + tB * tB * y2;
      const bz = invB * invB * z0 + 2 * invB * tB * cz + tB * tB * z2;

      const p3 = vOffset * 3;
      const p4 = vOffset * 4;

      edgePos[p3] = ax;
      edgePos[p3 + 1] = ay;
      edgePos[p3 + 2] = az;
      edgeMeta[p4] = bStep;
      edgeMeta[p4 + 1] = mDesc;
      edgeMeta[p4 + 2] = wEdge;
      edgeMeta[p4 + 3] = tA;
      edgeKind[vOffset] = isOddJump;
      vOffset++;

      const q3 = vOffset * 3;
      const q4 = vOffset * 4;
      edgePos[q3] = bx;
      edgePos[q3 + 1] = by;
      edgePos[q3 + 2] = bz;
      edgeMeta[q4] = bStep;
      edgeMeta[q4 + 1] = mDesc;
      edgeMeta[q4 + 2] = wEdge;
      edgeMeta[q4 + 3] = tB;
      edgeKind[vOffset] = isOddJump;
      vOffset++;
    }
  }

  // 6. Early label metadata (only 12 iconic nodes)
  const labels = LABELED_NUMBERS.map((n) => ({
    n,
    gx: gridX[n],
    gy: gridY[n],
    tx: treeX[n],
    ty: treeY[n],
    tz: treeZ[n],
    birthStep: step[n],
    weightNorm: weightNorm[n],
  }));

  // Wave-to-absorbed-count lookup for clean subtle HUD readout (tiny 200-entry array)
  const cumulativeByWave = new Uint32Array(maxStep + 2);
  for (let i = 0; i < orderLen; i++) {
    const s = step[order[i]];
    cumulativeByWave[s]++;
  }
  for (let w = 1; w <= maxStep + 1; w++) {
    cumulativeByWave[w] += cumulativeByWave[w - 1];
  }

  return {
    maxN,
    absorbedCount: orderLen,
    maxStep,
    pointGridPos,
    pointTreePos,
    pointMeta,
    edgePos,
    edgeMeta,
    edgeKind,
    labels,
    cumulativeByWave,
  };
}

/**
 * Dynamically load Three.js ES module (only invoked on capable devices).
 */
async function loadThree() {
  if (typeof window !== 'undefined' && window.__THREE_MODULE__) {
    return window.__THREE_MODULE__;
  }
  try {
    return await import(THREE_CDN_PRIMARY);
  } catch (_) {
    return await import(THREE_CDN_FALLBACK);
  }
}

/**
 * Create a single compact 512x128 CanvasTexture atlas for the 12 early Collatz numbers.
 */
function createLabelAtlasTexture(THREE, labels) {
  const cols = 4;
  const rows = 3;
  const cellW = 128;
  const cellH = 42;
  const canvas = document.createElement('canvas');
  canvas.width = cols * cellW;
  canvas.height = rows * cellH;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 24px "JetBrains Mono", "SF Mono", ui-monospace, Menlo, monospace';

  labels.forEach((item, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const cx = col * cellW + cellW * 0.5;
    const cy = row * cellH + cellH * 0.5;

    ctx.shadowColor = item.n === 1 ? 'rgba(255, 224, 130, 0.95)' : 'rgba(56, 189, 248, 0.9)';
    ctx.shadowBlur = 10;
    ctx.fillStyle = item.n === 1 ? '#fff7d6' : '#e0f2fe';
    ctx.fillText(String(item.n), cx, cy);
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return { texture, cols, rows };
}

/**
 * Build the HTML skeleton inside the mount container.
 */
function buildStageDOM(container, config) {
  const linksHtml = config.links
    .map((item) => {
      const attrs = item.external ? ' target="_blank" rel="noopener noreferrer"' : '';
      const dataTarget = item.sectionId ? ` data-portal-target="${item.sectionId}"` : '';
      return `<a class="co-nav-link" href="${item.href}"${attrs}${dataTarget}>
        <span class="co-nav-link-glow" aria-hidden="true"></span>
        <span class="co-nav-link-text">${item.label}</span>
      </a>`;
    })
    .join('');

  container.innerHTML = `
    <div class="co-stage" data-phase="init">
      <div class="co-visual-layer">
        <canvas class="co-canvas" aria-hidden="true"></canvas>
        <div class="co-fallback-bg" aria-hidden="true"></div>
        <div class="co-vignette" aria-hidden="true"></div>
      </div>

      <!-- Shot 1: Centered TypeScript Code Block -->
      <div class="co-shot1" aria-label="Collatz TypeScript Code">
        <div class="co-code-card">
          <div class="co-code-bar">
            <span class="co-code-dots" aria-hidden="true">
              <i></i><i></i><i></i>
            </span>
            <span class="co-code-filename">collatz.ts</span>
            <span class="co-code-lang">TypeScript</span>
          </div>
          <pre class="co-code-pre"><code class="co-code-body"><span class="co-code-line co-comment-row"><span class="co-line-no">1</span><span class="co-comment-text"></span><span class="co-cursor" aria-hidden="true"></span></span><span class="co-code-line"><span class="co-line-no" data-base="1">1</span><span class="co-inline-cursor" aria-hidden="true"></span><span class="tok-kw">function</span> <span class="tok-fn">collatz</span>(<span class="tok-param">n</span>: <span class="tok-type">number</span>): <span class="tok-type">boolean</span> {</span>
<span class="co-code-line"><span class="co-line-no" data-base="2">2</span>    <span class="tok-kw">while</span> (<span class="tok-param">n</span> !== <span class="tok-num">1</span>) {</span>
<span class="co-code-line"><span class="co-line-no" data-base="3">3</span>        <span class="tok-kw">if</span> (<span class="tok-param">n</span> % <span class="tok-num">2</span> === <span class="tok-num">0</span>) <span class="tok-param">n</span> = <span class="tok-param">n</span> / <span class="tok-num">2</span>;</span>
<span class="co-code-line"><span class="co-line-no" data-base="4">4</span>        <span class="tok-kw">else</span> <span class="tok-param">n</span> = <span class="tok-param">n</span> * <span class="tok-num">3</span> + <span class="tok-num">1</span>;</span>
<span class="co-code-line"><span class="co-line-no" data-base="5">5</span>    }</span>
<span class="co-code-line"><span class="co-line-no" data-base="6">6</span>    <span class="tok-kw">return</span> <span class="tok-num">true</span>;</span>
<span class="co-code-line"><span class="co-line-no" data-base="7">7</span>}</span></code></pre>
        </div>
      </div>

      <!-- Shot 2: Subtle Telemetry HUD -->
      <div class="co-hud" aria-hidden="true">
        <span class="co-hud-pill"><span class="co-hud-dot"></span>COLLATZ SPIRAL · <span class="co-hud-step">STEP 000</span> · <span class="co-hud-nodes">NODES 0,000</span></span>
      </div>

      <!-- Shot 3: Blurred Backdrop Hero Title & Links -->
      <div class="co-shot3" role="region" aria-label="站点入口">
        <div class="co-hero-inner">
          <div class="co-hero-eyebrow">3n + 1 · ORDER EMERGING FROM CHAOS</div>
          <h1 class="co-hero-title">${config.title}</h1>
          <nav class="co-hero-nav" aria-label="主导航">
            ${linksHtml}
          </nav>
          ${config.showScrollCue ? '<button type="button" class="co-scroll-cue" aria-label="向下浏览作品集"><span>探索站点内容</span><span class="co-scroll-arrow" aria-hidden="true">↓</span></button>' : ''}
        </div>
      </div>

      <!-- Skip Prompt (Shots 1 & 2) -->
      <button type="button" class="co-skip-btn" aria-label="跳过开场动画">
        <span>按任意键跳过</span>
        <kbd>ANY KEY</kbd>
      </button>

      <!-- Subtle Replay Control (Shot 3, hidden when degraded to low-perf) -->
      <button type="button" class="co-replay-btn" title="重播开场动画" aria-label="重播开场动画">
        <span aria-hidden="true">↺</span>
        <span>重播开场</span>
      </button>
    </div>
  `;

  return {
    stage: container.querySelector('.co-stage'),
    visualLayer: container.querySelector('.co-visual-layer'),
    canvas: container.querySelector('.co-canvas'),
    fallbackBg: container.querySelector('.co-fallback-bg'),
    shot1: container.querySelector('.co-shot1'),
    commentRow: container.querySelector('.co-comment-row'),
    commentText: container.querySelector('.co-comment-text'),
    commentCursor: container.querySelector('.co-cursor'),
    inlineCursor: container.querySelector('.co-inline-cursor'),
    lineNos: Array.from(container.querySelectorAll('.co-line-no[data-base]')),
    hud: container.querySelector('.co-hud'),
    hudStep: container.querySelector('.co-hud-step'),
    hudNodes: container.querySelector('.co-hud-nodes'),
    shot3: container.querySelector('.co-shot3'),
    skipBtn: container.querySelector('.co-skip-btn'),
    replayBtn: container.querySelector('.co-replay-btn'),
    scrollCue: container.querySelector('.co-scroll-cue'),
    navLinks: Array.from(container.querySelectorAll('.co-nav-link')),
  };
}

/**
 * Smoothstep helper
 */
function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Compute continuous wave progress for Shot 2 elapsed seconds.
 * Hand-crafted slow genesis (1 -> 2 -> 4 -> 8 -> 16 -> 5,32) then exponential acceleration.
 */
function computeWaveProgress(t, maxStep) {
  if (t < DEFAULT_TIMING.shot2Start) return -1.0;

  // Hand-paced early genesis milestones so 1, 2, 4, 8, 16, (5 & 32) are unmistakable
  const milestones = [
    [6.45, 0.0],
    [7.15, 1.0],
    [7.75, 2.0],
    [8.25, 3.0],
    [8.68, 4.0],
    [9.05, 5.0],
  ];

  if (t <= milestones[milestones.length - 1][0]) {
    for (let i = 0; i < milestones.length - 1; i++) {
      const [t0, w0] = milestones[i];
      const [t1, w1] = milestones[i + 1];
      if (t <= t1) {
        const u = (t - t0) / (t1 - t0);
        // Quick snap at the beginning of each interval, brief settle before next beat
        const eased = 1.0 - Math.pow(1.0 - u, 2.4);
        return w0 + (w1 - w0) * eased;
      }
    }
  }

  // Smooth C1-continuous acceleration from wave 5 up to maxStep + 2
  const p = Math.max(0, Math.min(1, (t - 9.05) / (DEFAULT_TIMING.shot2End - 9.05)));
  const targetMax = maxStep + 2.0;
  return 5.0 + 24.0 * p + (targetMax - 29.0) * Math.pow(p, 2.85);
}

export class CollatzOpening {
  constructor(container, userOptions = {}) {
    if (!container) {
      throw new Error('CollatzOpening requires a valid mount container');
    }

    const defaultFallback = new URL('./fallback-bg.jpg', import.meta.url).href;

    this.config = {
      title: 'YCHhiaanngi 个人站点',
      fallbackImageUrl: defaultFallback,
      links: [
        { label: '主页', href: '#home', sectionId: 'home' },
        { label: '关于', href: '#about', sectionId: 'about' },
        { label: '友情链接', href: '#friends', sectionId: 'friends' },
      ],
      showScrollCue: false,
      skipToShot3: false,
      forceLowPerf: false,
      forceWebGL: false,
      maxN: 16000,
      onEnterShot3: null,
      onReplay: null,
      onNavigate: null,
      ...userOptions,
    };

    this.container = container;
    this.dom = buildStageDOM(container, this.config);
    this.dom.fallbackBg.style.backgroundImage = `url("${this.config.fallbackImageUrl}")`;

    this.THREE = null;
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.collatzData = null;
    this.uniforms = null;
    this.disposables = [];

    this.isLowPerf = false;
    this.isRunning = false;
    this.isFrozen = false;
    this.isDisposed = false;
    this.rafId = 0;

    this.elapsed = 0;
    this.lastFrameTime = 0;
    this.lastTypedCount = -1;
    this.lineInserted = false;
    this.lastHudStep = -1;

    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onResize = this._handleResize.bind(this);
    this._onVisibility = this._handleVisibility.bind(this);
    this._tick = this._animate.bind(this);

    this._bindEvents();
  }

  _bindEvents() {
    window.addEventListener('keydown', this._onKeyDown, { passive: true });
    window.addEventListener('resize', this._onResize, { passive: true });
    document.addEventListener('visibilitychange', this._onVisibility);

    this.dom.skipBtn.addEventListener('click', () => this.skip());
    this.dom.replayBtn.addEventListener('click', () => this.replay());

    if (this.dom.scrollCue) {
      this.dom.scrollCue.addEventListener('click', () => {
        if (typeof this.config.onNavigate === 'function') {
          this.config.onNavigate('home');
        }
      });
    }

    this.dom.navLinks.forEach((link) => {
      link.addEventListener('click', (ev) => {
        const target = link.getAttribute('data-portal-target');
        if (target && typeof this.config.onNavigate === 'function') {
          ev.preventDefault();
          this.config.onNavigate(target, link);
        }
      });
    });
  }

  async start() {
    if (this.isDisposed) return;

    const diag = diagnoseDevice({
      forceLowPerf: this.config.forceLowPerf,
      forceWebGL: this.config.forceWebGL,
    });
    this.diagnostics = diag;

    // Low performance device: skip Three.js completely and jump directly to Shot 3 with pre-stored image
    if (diag.lowPerf) {
      this.isLowPerf = true;
      this._activateLowPerfFallback(diag.reason);
      return;
    }

    // Load Three.js dynamically; degrade gracefully if offline/blocked
    try {
      this.THREE = await loadThree();
      this._initThreeScene();
    } catch (err) {
      console.warn('[CollatzOpening] WebGL/Three.js unavailable, falling back to static backdrop:', err);
      this.isLowPerf = true;
      this._activateLowPerfFallback('three-load-failed');
      return;
    }

    if (this.isDisposed) return;

    if (this.config.skipToShot3) {
      this.skip();
      return;
    }

    this._startTimeline();
  }

  _activateLowPerfFallback(reason) {
    this.isFrozen = true;
    this.isRunning = false;
    this.dom.stage.dataset.mode = 'fallback';
    this.dom.stage.dataset.fallbackReason = reason;
    this.dom.stage.dataset.phase = 'shot3';
    this.dom.replayBtn.hidden = true;
    if (typeof this.config.onEnterShot3 === 'function') {
      this.config.onEnterShot3({ lowPerf: true, skipped: true, reason });
    }
  }

  _initThreeScene() {
    const THREE = this.THREE;
    const canvas = this.dom.canvas;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: dpr <= 1.0,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'default',
      preserveDrawingBuffer: false,
    });
    renderer.setPixelRatio(dpr);
    renderer.setSize(width, height, false);
    renderer.setClearColor(0x03050d, 1);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.5, 900);
    camera.position.set(0, 0, 12.5);
    camera.lookAt(0, 0, 0);
    this.camera = camera;

    // Build mathematical Collatz spiral data
    const data = buildCollatzData(this.config.maxN);
    this.collatzData = data;

    // Shared uniform state (mutated in-place every frame, zero allocations)
    const uniforms = {
      uTime: { value: 0 },
      uWave: { value: -1.0 },
      uGridAlpha: { value: 0.0 },
      uPixelRatio: { value: dpr },
      uLabelAlpha: { value: 0.0 },
      uResolution: { value: new THREE.Vector2(width * dpr, height * dpr) },
    };
    this.uniforms = uniforms;

    // 1. Deep-Space Procedural Cosmic Nebula Backdrop (1 fullscreen triangle, zero textures)
    const skyGeo = new THREE.BufferGeometry();
    skyGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)
    );
    const skyMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTime: uniforms.uTime,
        uResolution: uniforms.uResolution,
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = position.xy * 0.5 + 0.5;
          gl_Position = vec4(position.xy, 0.9999, 1.0);
        }
      `,
      fragmentShader: `
        precision mediump float;
        uniform float uTime;
        uniform vec2 uResolution;
        varying vec2 vUv;

        void main() {
          vec2 uv = vUv;
          float aspect = uResolution.x / max(uResolution.y, 1.0);
          vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

          vec3 col = vec3(0.011, 0.018, 0.048);

          // Subtle drifting deep-space nebula clouds
          vec2 c1 = vec2(-0.28 + sin(uTime * 0.05) * 0.04, 0.18);
          vec2 c2 = vec2(0.32, -0.22 + cos(uTime * 0.04) * 0.04);
          vec2 c3 = vec2(0.0, 0.0);

          float d1 = exp(-dot(p - c1, p - c1) * 3.2);
          float d2 = exp(-dot(p - c2, p - c2) * 3.8);
          float d3 = exp(-dot(p - c3, p - c3) * 2.2);

          col += vec3(0.032, 0.072, 0.155) * d1 * 0.65;
          col += vec3(0.068, 0.032, 0.140) * d2 * 0.55;
          col += vec3(0.015, 0.052, 0.095) * d3 * 0.55;

          // Subtle radial deep-space edge falloff
          float vig = clamp(1.0 - dot(p, p) * 0.42, 0.35, 1.0);
          gl_FragColor = vec4(col * vig, 1.0);
        }
      `,
    });
    const skyMesh = new THREE.Mesh(skyGeo, skyMat);
    skyMesh.frustumCulled = false;
    skyMesh.renderOrder = -10;
    scene.add(skyMesh);
    this.disposables.push(skyGeo, skyMat);

    // 2. Deep-Space 3D Starfield (1,500 twinkling stars)
    const starCount = 1500;
    const starPos = new Float32Array(starCount * 3);
    const starMeta = new Float32Array(starCount * 3); // size, phase, tint
    for (let i = 0; i < starCount; i++) {
      // Distribute in a wide spherical shell around the scene
      const r = 160 + Math.random() * 340;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
      starPos[i * 3 + 2] = r * Math.cos(phi) - 80;

      starMeta[i * 3] = 0.8 + Math.pow(Math.random(), 2.6) * 2.8;
      starMeta[i * 3 + 1] = Math.random() * 6.2831;
      starMeta[i * 3 + 2] = Math.random();
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('aStarMeta', new THREE.BufferAttribute(starMeta, 3));
    const starMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: uniforms.uTime,
        uPixelRatio: uniforms.uPixelRatio,
      },
      vertexShader: `
        attribute vec3 aStarMeta;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vAlpha;
        varying float vTint;

        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          float twinkle = 0.68 + 0.32 * sin(uTime * (0.9 + aStarMeta.z * 1.4) + aStarMeta.y);
          vAlpha = twinkle * (0.35 + aStarMeta.x * 0.18);
          vTint = aStarMeta.z;
          gl_PointSize = clamp(aStarMeta.x * uPixelRatio * (260.0 / max(-mvPosition.z, 30.0)), 1.0, 5.5);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        precision mediump float;
        varying float vAlpha;
        varying float vTint;

        void main() {
          vec2 c = gl_PointCoord - 0.5;
          float r2 = dot(c, c);
          if (r2 > 0.25) discard;
          float glow = exp(-r2 * 18.0);
          vec3 cool = vec3(0.68, 0.84, 1.0);
          vec3 warm = vec3(1.0, 0.93, 0.80);
          vec3 violet = vec3(0.76, 0.72, 1.0);
          vec3 color = vTint < 0.5
            ? mix(cool, warm, vTint * 2.0)
            : mix(warm, violet, (vTint - 0.5) * 2.0);
          gl_FragColor = vec4(color, glow * vAlpha);
        }
      `,
    });
    const starPoints = new THREE.Points(starGeo, starMat);
    starPoints.renderOrder = -5;
    scene.add(starPoints);
    this.starPoints = starPoints;
    this.disposables.push(starGeo, starMat);

    // 3. Curved Collatz Tree Edges (single LineSegments draw call)
    const edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute('position', new THREE.BufferAttribute(data.edgePos, 3));
    edgeGeo.setAttribute('aEdgeMeta', new THREE.BufferAttribute(data.edgeMeta, 4));
    edgeGeo.setAttribute('aEdgeKind', new THREE.BufferAttribute(data.edgeKind, 1));

    const edgeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uWave: uniforms.uWave,
        uGridAlpha: uniforms.uGridAlpha,
      },
      vertexShader: `
        attribute vec4 aEdgeMeta; // birthStep, maxDescStep, weightNorm, segT
        attribute float aEdgeKind; // 0 = even (n/2), 1 = odd (3n+1)
        uniform float uWave;
        uniform float uGridAlpha;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          float birth = aEdgeMeta.x;
          float maxDesc = aEdgeMeta.y;
          float finalWeight = aEdgeMeta.z;
          float segT = aEdgeMeta.w;

          float dt = uWave - birth;
          // Edge shoots smoothly from child (segT=0) to parent (segT=1) during absorption
          float reveal = smoothstep(segT * 0.72, segT * 0.72 + 0.28, dt);

          // Live brightness grows as subtree accumulates descendants
          float growth = smoothstep(birth, max(birth + 1.5, maxDesc), uWave);
          float liveWeight = mix(0.06, finalWeight, growth);

          // Absorption pulse flash traveling along edge
          float pulse = exp(-pow((dt - segT * 0.65 - 0.12) * 3.8, 2.0)) * step(0.0, dt);

          // Color palette driven by subtree weight + subtle odd/even harmonic hue
          vec3 colLightEven = vec3(0.24, 0.42, 0.96);
          vec3 colLightOdd  = vec3(0.56, 0.28, 0.96);
          vec3 colLeaf = mix(colLightEven, colLightOdd, aEdgeKind * 0.85);
          vec3 colMid  = vec3(0.14, 0.84, 0.96);
          vec3 colCore = vec3(1.00, 0.92, 0.70);

          vec3 baseCol = liveWeight < 0.55
            ? mix(colLeaf, colMid, liveWeight / 0.55)
            : mix(colMid, colCore, (liveWeight - 0.55) / 0.45);

          vColor = baseCol + vec3(0.55, 0.85, 1.0) * pulse * 0.65;

          float weightAlpha = 0.085 + pow(liveWeight, 1.45) * 0.78;
          vAlpha = reveal * uGridAlpha * (weightAlpha + pulse * 0.48);

          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        precision mediump float;
        varying vec3 vColor;
        varying float vAlpha;

        void main() {
          if (vAlpha <= 0.004) discard;
          gl_FragColor = vec4(vColor, vAlpha);
        }
      `,
    });
    const edgeLines = new THREE.LineSegments(edgeGeo, edgeMat);
    edgeLines.frustumCulled = false;
    edgeLines.renderOrder = 1;
    scene.add(edgeLines);
    this.disposables.push(edgeGeo, edgeMat);

    // 4. Positive Integer Ulam Spiral Grid & Absorbed Collatz Nodes (single Points draw call)
    const nodeGeo = new THREE.BufferGeometry();
    nodeGeo.setAttribute('position', new THREE.BufferAttribute(data.pointGridPos, 3));
    nodeGeo.setAttribute('aTreePos', new THREE.BufferAttribute(data.pointTreePos, 3));
    nodeGeo.setAttribute('aMeta', new THREE.BufferAttribute(data.pointMeta, 4));

    const nodeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uWave: uniforms.uWave,
        uGridAlpha: uniforms.uGridAlpha,
        uPixelRatio: uniforms.uPixelRatio,
        uTime: uniforms.uTime,
      },
      vertexShader: `
        attribute vec3 aTreePos;
        attribute vec4 aMeta; // birthStep, maxDescStep, weightNorm, isAbsorbed
        uniform float uWave;
        uniform float uGridAlpha;
        uniform float uPixelRatio;
        uniform float uTime;

        varying vec3 vColor;
        varying float vAlpha;
        varying float vCoreSharpness;

        float easeOutBack(float x) {
          float c1 = 1.70158;
          float c3 = c1 + 1.0;
          return 1.0 + c3 * pow(x - 1.0, 3.0) + c1 * pow(x - 1.0, 2.0);
        }

        void main() {
          float birth = aMeta.x;
          float maxDesc = aMeta.y;
          float finalWeight = aMeta.z;
          float isAbs = aMeta.w;

          float dt = uWave - birth;
          float snapped = isAbs * step(0.0, dt);
          float snapT = clamp(dt * 1.15, 0.0, 1.0);
          float snapEase = snapped > 0.5 ? easeOutBack(snapT) : 0.0;

          // Magnetic pull from Ulam spiral grid cell onto the Collatz tree
          vec3 pos = mix(position, aTreePos, snapEase);

          vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
          float distCam = max(-mvPos.z, 2.0);

          // Radial spiral reveal so outer grid softly appears as Shot 2 opens
          float radialDist = length(position.xy);
          float gridReveal = smoothstep(0.0, 1.0, uGridAlpha * 1.6 - radialDist * 0.0045);

          if (snapped < 0.5) {
            // Unabsorbed integer resting quietly on the Ulam spiral lattice
            float subtleBreath = 0.85 + 0.15 * sin(uTime * 1.6 + radialDist * 0.25);
            vColor = vec3(0.42, 0.62, 0.94);
            vAlpha = gridReveal * 0.22 * subtleBreath;
            vCoreSharpness = 14.0;
            gl_PointSize = clamp((38.0 / distCam) * uPixelRatio, 1.4, 7.5);
          } else {
            // Absorbed node: brightness & size reflect live subtree weight
            float growth = smoothstep(birth, max(birth + 1.5, maxDesc), uWave);
            float liveWeight = mix(0.08, finalWeight, growth);
            float flash = exp(-dt * 2.4) * 1.25;

            vec3 colLeaf = vec3(0.40, 0.54, 1.0);
            vec3 colMid  = vec3(0.18, 0.88, 0.98);
            vec3 colCore = vec3(1.00, 0.94, 0.72);

            vec3 baseCol = liveWeight < 0.55
              ? mix(colLeaf, colMid, liveWeight / 0.55)
              : mix(colMid, colCore, (liveWeight - 0.55) / 0.45);

            vColor = baseCol + vec3(0.65, 0.92, 1.0) * flash;
            vAlpha = uGridAlpha * (0.28 + pow(liveWeight, 1.1) * 0.72 + flash * 0.55);
            vCoreSharpness = mix(10.0, 6.0, liveWeight);

            float worldSize = (0.48 + pow(liveWeight, 1.5) * 2.45 + flash * 0.85);
            gl_PointSize = clamp((worldSize * 155.0 / distCam) * uPixelRatio, 2.2, 46.0);
          }

          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        precision mediump float;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vCoreSharpness;

        void main() {
          if (vAlpha <= 0.004) discard;
          vec2 c = gl_PointCoord - 0.5;
          float r2 = dot(c, c);
          if (r2 > 0.25) discard;
          // Soft Gaussian halo + crisp bright core
          float halo = exp(-r2 * vCoreSharpness);
          float core = exp(-r2 * 44.0) * 0.85;
          float intensity = clamp(halo + core, 0.0, 1.35);
          gl_FragColor = vec4(vColor * (1.0 + core * 0.4), intensity * vAlpha);
        }
      `,
    });
    const nodePoints = new THREE.Points(nodeGeo, nodeMat);
    nodePoints.frustumCulled = false;
    nodePoints.renderOrder = 2;
    scene.add(nodePoints);
    this.disposables.push(nodeGeo, nodeMat);

    // 5. Early Iconic Node Labels (1, 2, 4, 8, 16, 5, 32, 10, 3, 20, 64, 6) in 1 single draw call
    const atlas = createLabelAtlasTexture(THREE, data.labels);
    this.disposables.push(atlas.texture);

    const labelCount = data.labels.length;
    const labelPos = new Float32Array(labelCount * 6 * 3);
    const labelCorner = new Float32Array(labelCount * 6 * 2);
    const labelUv = new Float32Array(labelCount * 6 * 2);
    const labelBirth = new Float32Array(labelCount * 6);

    const corners = [
      [-1, -1], [1, -1], [1, 1],
      [-1, -1], [1, 1], [-1, 1],
    ];
    const uvCorners = [
      [0, 0], [1, 0], [1, 1],
      [0, 0], [1, 1], [0, 1],
    ];

    data.labels.forEach((item, idx) => {
      const col = idx % atlas.cols;
      const row = Math.floor(idx / atlas.cols);
      const u0 = col / atlas.cols;
      const u1 = (col + 1) / atlas.cols;
      // CanvasTexture flips Y by default, so row 0 is top (v near 1)
      const v1 = 1.0 - row / atlas.rows;
      const v0 = 1.0 - (row + 1) / atlas.rows;

      for (let k = 0; k < 6; k++) {
        const vi = idx * 6 + k;
        labelPos[vi * 3] = item.tx;
        labelPos[vi * 3 + 1] = item.ty + 0.56;
        labelPos[vi * 3 + 2] = item.tz + 0.2;

        labelCorner[vi * 2] = corners[k][0];
        labelCorner[vi * 2 + 1] = corners[k][1];

        labelUv[vi * 2] = uvCorners[k][0] === 0 ? u0 : u1;
        labelUv[vi * 2 + 1] = uvCorners[k][1] === 0 ? v0 : v1;

        labelBirth[vi] = item.birthStep;
      }
    });

    const labelGeo = new THREE.BufferGeometry();
    labelGeo.setAttribute('position', new THREE.BufferAttribute(labelPos, 3));
    labelGeo.setAttribute('aCorner', new THREE.BufferAttribute(labelCorner, 2));
    labelGeo.setAttribute('uv', new THREE.BufferAttribute(labelUv, 2));
    labelGeo.setAttribute('aBirth', new THREE.BufferAttribute(labelBirth, 1));

    const labelMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uMap: { value: atlas.texture },
        uWave: uniforms.uWave,
        uLabelAlpha: uniforms.uLabelAlpha,
      },
      vertexShader: `
        attribute vec2 aCorner;
        attribute float aBirth;
        uniform float uWave;
        uniform float uLabelAlpha;
        varying vec2 vUv;
        varying float vAlpha;

        void main() {
          vUv = uv;
          float dt = uWave - aBirth;
          float appear = smoothstep(0.0, 0.35, dt);
          vAlpha = appear * uLabelAlpha;

          // Billboard quad in view space
          vec4 mvCenter = modelViewMatrix * vec4(position, 1.0);
          vec2 size = vec2(0.95, 0.32);
          mvCenter.xy += aCorner * size;
          gl_Position = projectionMatrix * mvCenter;
        }
      `,
      fragmentShader: `
        precision mediump float;
        uniform sampler2D uMap;
        varying vec2 vUv;
        varying float vAlpha;

        void main() {
          if (vAlpha <= 0.01) discard;
          vec4 tex = texture2D(uMap, vUv);
          gl_FragColor = vec4(tex.rgb, tex.a * vAlpha);
        }
      `,
    });

    const labelMesh = new THREE.Mesh(labelGeo, labelMat);
    labelMesh.frustumCulled = false;
    labelMesh.renderOrder = 5;
    scene.add(labelMesh);
    this.disposables.push(labelGeo, labelMat);
  }

  _startTimeline() {
    this.elapsed = 0;
    this.isFrozen = false;
    this.isRunning = true;
    this.lastTypedCount = -1;
    this.lineInserted = false;
    this.lastHudStep = -1;

    // Reset Shot 1 typing DOM
    this.dom.commentRow.classList.remove('is-open');
    this.dom.commentText.textContent = '';
    this.dom.commentCursor.classList.remove('is-visible', 'is-blinking');
    this.dom.inlineCursor.classList.remove('is-visible');
    this.dom.lineNos.forEach((el) => {
      el.textContent = el.getAttribute('data-base');
    });

    this.dom.stage.dataset.mode = 'webgl';
    this.dom.stage.dataset.phase = 'shot1';
    this.dom.shot1.style.opacity = '';
    this.dom.shot1.style.transform = '';
    this.dom.shot1.style.filter = '';

    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame(this._tick);
  }

  _updateShot1DOM(t) {
    // Appear code card smoothly
    if (t >= DEFAULT_TIMING.codeFadeIn && this.dom.stage.dataset.phase === 'shot1') {
      this.dom.shot1.classList.add('is-visible');
    }

    // Cursor appears at start of line 1 before opening comment line
    if (t >= DEFAULT_TIMING.cursorAppear && t < DEFAULT_TIMING.insertLine) {
      this.dom.inlineCursor.classList.add('is-visible');
    } else {
      this.dom.inlineCursor.classList.remove('is-visible');
    }

    // Open new line above `function collatz(...)`
    if (t >= DEFAULT_TIMING.insertLine && !this.lineInserted) {
      this.lineInserted = true;
      this.dom.commentRow.classList.add('is-open');
      this.dom.commentCursor.classList.add('is-visible');
      this.dom.lineNos.forEach((el) => {
        const base = Number(el.getAttribute('data-base'));
        el.textContent = String(base + 1);
      });
    }

    // Type "// Wait, will it work?" with natural cadence (slight hesitation after comma)
    if (t >= DEFAULT_TIMING.typeStart && t <= DEFAULT_TIMING.typeEnd + 0.1) {
      const rawP = Math.max(0, Math.min(1, (t - DEFAULT_TIMING.typeStart) / (DEFAULT_TIMING.typeEnd - DEFAULT_TIMING.typeStart)));
      // Slight natural pause around index 7 ("// Wait,")
      const adjP = rawP < 0.36
        ? rawP * 1.08
        : rawP < 0.48
          ? 0.388
          : 0.388 + ((rawP - 0.48) / 0.52) * 0.612;
      const count = Math.min(COMMENT_TEXT.length, Math.floor(adjP * (COMMENT_TEXT.length + 0.4)));
      if (count !== this.lastTypedCount) {
        this.lastTypedCount = count;
        this.dom.commentText.textContent = COMMENT_TEXT.slice(0, count);
      }
      this.dom.commentCursor.classList.remove('is-blinking');
    } else if (t > DEFAULT_TIMING.typeEnd + 0.1) {
      if (this.lastTypedCount !== COMMENT_TEXT.length) {
        this.lastTypedCount = COMMENT_TEXT.length;
        this.dom.commentText.textContent = COMMENT_TEXT;
      }
      // Pause with calm blinking cursor
      this.dom.commentCursor.classList.add('is-blinking');
    }

    // Dissolve Shot 1 smoothly into Shot 2
    if (t >= DEFAULT_TIMING.pauseEnd) {
      const fadeOut = smoothstep(DEFAULT_TIMING.pauseEnd, DEFAULT_TIMING.shot1OutEnd, t);
      this.dom.shot1.style.opacity = String(1 - fadeOut);
      this.dom.shot1.style.transform = `scale(${(1 - fadeOut * 0.08).toFixed(4)}) translateY(${(-fadeOut * 14).toFixed(2)}px)`;
      this.dom.shot1.style.filter = `blur(${(fadeOut * 8).toFixed(2)}px)`;
    }
  }

  _updateSceneAtTime(t) {
    if (!this.renderer || !this.uniforms) return;

    this.uniforms.uTime.value = t;

    // Gentle starfield drift
    if (this.starPoints) {
      this.starPoints.rotation.z = t * 0.008;
      this.starPoints.rotation.y = t * 0.005;
    }

    // Spiral grid fades in as Shot 1 exits
    const gridAlpha = smoothstep(DEFAULT_TIMING.pauseEnd + 0.05, DEFAULT_TIMING.shot2Start + 0.65, t);
    this.uniforms.uGridAlpha.value = gridAlpha;

    // Compute wave progress
    const wave = computeWaveProgress(t, this.collatzData.maxStep);
    this.uniforms.uWave.value = wave;

    // Camera choreography:
    // Shot 1: calm cosmic hold
    // Shot 2A (6.45s - 9.4s): close-up on center (1, 2, 4, 8, 16, 5, 32)
    // Shot 2B-C (9.4s - 18.4s): accelerating majestic pullback & subtle 3D tilt revealing chaotic network
    const zoomP = smoothstep(8.2, DEFAULT_TIMING.shot2End, t);
    const zoomCurve = Math.pow(zoomP, 1.95);

    const camZ = 11.5 + zoomCurve * 150.0;
    const camY = -Math.pow(zoomP, 1.7) * 48.0 + Math.sin(t * 0.35) * (0.28 * (1 - zoomP));
    const camX = Math.sin(zoomP * Math.PI * 0.72) * 18.0 + Math.cos(t * 0.28) * (0.22 * (1 - zoomP));

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(0, zoomCurve * 2.5, 0);

    // Early node labels visible during close-up, fade smoothly out during pullback
    const labelFadeIn = smoothstep(DEFAULT_TIMING.shot2Start - 0.1, DEFAULT_TIMING.shot2Start + 0.3, t);
    const labelFadeOut = 1.0 - smoothstep(10.8, 13.0, t);
    this.uniforms.uLabelAlpha.value = labelFadeIn * labelFadeOut;

    // Update subtle HUD telemetry in Shot 2 (only on integer step changes)
    if (t >= DEFAULT_TIMING.shot2Start && t < DEFAULT_TIMING.shot2End) {
      if (this.dom.stage.dataset.phase !== 'shot2') {
        this.dom.stage.dataset.phase = 'shot2';
      }
      const intStep = Math.max(0, Math.min(this.collatzData.maxStep, Math.floor(wave)));
      if (intStep !== this.lastHudStep) {
        this.lastHudStep = intStep;
        const count = this.collatzData.cumulativeByWave[intStep] || 1;
        this.dom.hudStep.textContent = `STEP ${String(intStep).padStart(3, '0')}`;
        this.dom.hudNodes.textContent = `NODES ${count.toLocaleString('en-US')}`;
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  _animate(now) {
    if (!this.isRunning || this.isFrozen || this.isDisposed) return;

    const dt = Math.min((now - this.lastFrameTime) * 0.001, 0.05);
    this.lastFrameTime = now;
    this.elapsed += dt;

    if (this.elapsed <= DEFAULT_TIMING.shot1OutEnd + 0.1) {
      this._updateShot1DOM(this.elapsed);
    }

    if (this.elapsed >= DEFAULT_TIMING.shot2End) {
      this._enterShot3(false);
      return;
    }

    this._updateSceneAtTime(this.elapsed);
    this.rafId = requestAnimationFrame(this._tick);
  }

  _enterShot3(skipped) {
    if (this.isFrozen && this.dom.stage.dataset.phase === 'shot3') return;

    this.isFrozen = true;
    this.isRunning = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }

    // Render one clean final chaotic-network frame and freeze (0% CPU/GPU thereafter)
    this.elapsed = DEFAULT_TIMING.shot2End;
    if (this.renderer && this.uniforms) {
      this._updateSceneAtTime(DEFAULT_TIMING.shot2End);
    }

    this.dom.stage.dataset.phase = 'shot3';
    this.dom.replayBtn.hidden = this.isLowPerf;

    if (typeof this.config.onEnterShot3 === 'function') {
      this.config.onEnterShot3({ lowPerf: this.isLowPerf, skipped });
    }
  }

  skip() {
    if (this.isDisposed || this.isFrozen) return;
    this._enterShot3(true);
  }

  replay() {
    if (this.isDisposed || this.isLowPerf || !this.renderer) return;
    if (typeof this.config.onReplay === 'function') {
      this.config.onReplay();
    }
    this._startTimeline();
  }

  _handleKeyDown(ev) {
    if (this.isDisposed || this.isFrozen) return;
    // Allow browser refresh / devtools keys without hijacking
    if (ev.key === 'F5' || ev.key === 'F12') return;
    if (ev.metaKey || ev.ctrlKey || ev.altKey) return;
    this.skip();
  }

  _handleVisibility() {
    if (document.hidden) {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
    } else if (this.isRunning && !this.isFrozen && !this.isDisposed) {
      this.lastFrameTime = performance.now();
      this.rafId = requestAnimationFrame(this._tick);
    }
  }

  _handleResize() {
    if (this.isDisposed || !this.renderer || !this.camera) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height, false);
    if (this.uniforms) {
      this.uniforms.uPixelRatio.value = dpr;
      this.uniforms.uResolution.value.set(width * dpr, height * dpr);
    }

    // Re-render single static frame if currently frozen in Shot 3 so canvas never clears on resize
    if (this.isFrozen) {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    if (this.isDisposed) return;
    this.isDisposed = true;
    this.isRunning = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }

    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('resize', this._onResize);
    document.removeEventListener('visibilitychange', this._onVisibility);

    this.disposables.forEach((item) => {
      if (item && typeof item.dispose === 'function') {
        item.dispose();
      }
    });
    this.disposables = [];

    if (this.renderer) {
      this.renderer.dispose();
      this.renderer = null;
    }
    this.scene = null;
    this.camera = null;
    this.collatzData = null;
  }
}
