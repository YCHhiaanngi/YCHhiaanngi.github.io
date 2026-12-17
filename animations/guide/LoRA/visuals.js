/**
 * LoRA 论文精读与官方复现仓库同步图解渲染引擎
 * 严格承袭 nanoGPT-modern 视觉语法与双主题体系（Neon 工程流程图 / Whiteboard 白板风格）：
 *   1. 数据张量 (Data)    = 矩形 + SVG 大括号标出活跃维度；与当前算子无关的 B, T 维收为 3D 堆叠厚度
 *   2. 线性映射 (Mapping) = 严格水平左→右梯形（等维微束腰冻结 W₀ / 压缩梯形 A / 扩张梯形 B），窄端外向标注防穿模
 *   3. 连接箭头 (Action)  = 每条箭头标中文动作词，描边色 (halo) 严格跟随当前画布底色
 *   4. 四维联动 (Sync)    = 切换子阶段时同步高亮：论文原文分句 + 官方仓库源码行 + SVG 动态过渡 + 字幕
 */

(function () {
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const THEME_STORAGE_KEY = 'paper-guide-theme';

  // ==========================================================================
  // 双主题视觉配置表（与 nanoGPT-modern Token 完全对齐）
  // ==========================================================================
  const THEMES = {
    neon: {
      mode: 'neon',
      halo: '#090f1c',
      rx: 3,
      strokeScale: 1.0,
      shapeFilter: 'url(#neon-glow)',
      lineFilter: null,
      showJunctionDots: true,

      stackFill: '#121b2f',
      stackFillAlt: '#17233b',
      stackStroke: '#334155',
      cardFill: '#0e1729',
      circleFill: '#0c1424',
      circleStroke: '#334155',
      axisStroke: '#334155',
      cellBorder: '#090f1c',
      highlightStroke: '#f8fafc',

      braceLine: '#64748b',
      braceText: '#cbd5e1',
      braceSub: '#94a3b8',
      thicknessLine: '#64748b',
      thicknessText: '#94a3b8',
      textMain: '#eef4ff',
      textSub: '#94a3b8',
      textMuted: '#64748b',
      mutedLine: '#475569',

      markers: {
        slate: '#94a3b8',
        blue: '#38bdf8',
        green: '#34d399',
        purple: '#a78bfa',
        amber: '#fbbf24',
        cyan: '#22d3ee',
        red: '#fb7185'
      },

      tone: {
        neutral: { fill: '#121b2e', stroke: '#64748b', text: '#e2e8f0', sub: '#94a3b8', dim: '#cbd5e1', solid: '#475569' },
        blue:    { fill: '#0f223d', stroke: '#38bdf8', text: '#bae6fd', sub: '#7dd3fc', dim: '#7dd3fc', solid: '#0284c7' },
        purple:  { fill: '#1d1438', stroke: '#a78bfa', text: '#ddd6fe', sub: '#c4b5fd', dim: '#c4b5fd', solid: '#7c3aed' },
        green:   { fill: '#0b2922', stroke: '#34d399', text: '#a7f3d0', sub: '#6ee7b7', dim: '#6ee7b7', solid: '#059669' },
        cyan:    { fill: '#0a2530', stroke: '#22d3ee', text: '#a5f3fc', sub: '#67e8f9', dim: '#67e8f9', solid: '#0891b2' },
        amber:   { fill: '#2a1d0b', stroke: '#fbbf24', text: '#fde68a', sub: '#fcd34d', dim: '#fcd34d', solid: '#d97706' },
        red:     { fill: '#2c1219', stroke: '#fb7185', text: '#fda4af', sub: '#fb7185', dim: '#fda4af', solid: '#e11d48' },
        indigo:  { fill: '#1a183b', stroke: '#818cf8', text: '#c7d2fe', sub: '#a5b4fc', dim: '#a5b4fc', solid: '#4f46e5' }
      }
    },

    whiteboard: {
      mode: 'whiteboard',
      halo: '#fffef9',
      rx: 6,
      strokeScale: 1.08,
      shapeFilter: null,
      lineFilter: null,
      showJunctionDots: false,

      stackFill: '#f3f0e6',
      stackFillAlt: '#f8f5ec',
      stackStroke: '#a8a29e',
      cardFill: '#faf8f0',
      circleFill: '#fffef9',
      circleStroke: '#a8a29e',
      axisStroke: '#d6d1c4',
      cellBorder: '#fffef9',
      highlightStroke: '#1f242c',

      braceLine: '#6b7280',
      braceText: '#2c3340',
      braceSub: '#6b7280',
      thicknessLine: '#6b7280',
      thicknessText: '#4b5563',
      textMain: '#1f242c',
      textSub: '#4b5563',
      textMuted: '#6b7280',
      mutedLine: '#9ca3af',

      markers: {
        slate: '#4b5563',
        blue: '#1d4ed8',
        green: '#047857',
        purple: '#6d28d9',
        amber: '#c2410c',
        cyan: '#0e7490',
        red: '#dc2626'
      },

      tone: {
        neutral: { fill: '#f8f6ef', stroke: '#4b5563', text: '#1f242c', sub: '#4b5563', dim: '#374151', solid: '#6b7280' },
        blue:    { fill: '#edf4ff', stroke: '#1d4ed8', text: '#1e3a8a', sub: '#3b5998', dim: '#1d4ed8', solid: '#1d4ed8' },
        purple:  { fill: '#f5f0ff', stroke: '#6d28d9', text: '#5b21b6', sub: '#6b5b8c', dim: '#6d28d9', solid: '#6d28d9' },
        green:   { fill: '#eafaf2', stroke: '#047857', text: '#065f46', sub: '#2f6f5b', dim: '#047857', solid: '#047857' },
        cyan:    { fill: '#e8f8fb', stroke: '#0e7490', text: '#155e75', sub: '#3a6f7f', dim: '#0e7490', solid: '#0e7490' },
        amber:   { fill: '#fff5e6', stroke: '#c2410c', text: '#9a3412', sub: '#854d0e', dim: '#b45309', solid: '#c2410c' },
        red:     { fill: '#fef2f2', stroke: '#dc2626', text: '#b91c1c', sub: '#991b1b', dim: '#b91c1c', solid: '#dc2626' },
        indigo:  { fill: '#eef2ff', stroke: '#4f46e5', text: '#3730a3', sub: '#4338ca', dim: '#4f46e5', solid: '#4f46e5' }
      }
    }
  };

  let currentTheme = document.documentElement.getAttribute('data-theme') === 'whiteboard' ? 'whiteboard' : 'neon';
  let currentStep = 0;
  let currentSub = 0;
  let autoPlayTimer = null;
  let replayTimer = null;
  let sceneHandle = null;

  function T() {
    return THEMES[currentTheme] || THEMES.neon;
  }

  function tone(name) {
    return T().tone[name] || T().tone.neutral;
  }

  // DOM 引用
  const elStepNav = document.getElementById('stepNav');
  const elPaperSectionBadge = document.getElementById('paperSectionBadge');
  const elPaperSectionLink = document.getElementById('paperSectionLink');
  const elPaperQuote = document.getElementById('paperQuote');
  const elPaperNote = document.getElementById('paperNote');
  const elAbsPill = document.getElementById('abstractionPill');
  const elCodeTitle = document.getElementById('codeFileTitle');
  const elCodeRange = document.getElementById('codeLineRange');
  const elRepoFileLink = document.getElementById('repoFileLink');
  const elCodeContainer = document.getElementById('codeContainer');
  const elCodeCallout = document.getElementById('codeCalloutText');
  const elStepIndexTag = document.getElementById('stepIndexTag');
  const elStepTitle = document.getElementById('stepTitle');
  const elSubTabs = document.getElementById('substepTabs');
  const elStageCanvas = document.getElementById('stageCanvas');
  const elSubCaption = document.getElementById('substepCaption');
  const elMathContent = document.getElementById('mathContent');
  const elExplainContent = document.getElementById('explainContent');
  const elThemeSwitch = document.getElementById('themeSwitch');
  const btnPrev = document.getElementById('btnPrev');
  const btnNext = document.getElementById('btnNext');
  const btnReplay = document.getElementById('btnReplay');
  const btnAutoPlay = document.getElementById('btnAutoPlay');

  // ==========================================================================
  // 核心 SVG 图元库（与 nanoGPT-modern 视觉语法严格统一）
  // ==========================================================================
  function svgEl(tag, attrs = {}, text = null) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) el.setAttribute(k, String(v));
    }
    if (text !== null) el.textContent = text;
    return el;
  }

  function createRootSvg(w = 880, h = 365) {
    const theme = T();
    const svg = svgEl('svg', { viewBox: `0 0 ${w} ${h}`, role: 'img' });
    const defs = svgEl('defs');

    // Neon 工程微光滤镜（userSpaceOnUse 防止直线零包围盒被裁切）
    const glowFilter = svgEl('filter', {
      id: 'neon-glow', filterUnits: 'userSpaceOnUse',
      x: -40, y: -40, width: w + 80, height: h + 80
    });
    glowFilter.appendChild(svgEl('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: '2.4', result: 'blur' }));
    const comp = svgEl('feComponentTransfer', { in: 'blur', result: 'softBlur' });
    comp.appendChild(svgEl('feFuncA', { type: 'linear', slope: '0.32' }));
    glowFilter.appendChild(comp);
    const merge = svgEl('feMerge');
    merge.appendChild(svgEl('feMergeNode', { in: 'softBlur' }));
    merge.appendChild(svgEl('feMergeNode', { in: 'SourceGraphic' }));
    glowFilter.appendChild(merge);
    defs.appendChild(glowFilter);

    // 主题色箭头 Marker
    Object.entries(theme.markers).forEach(([key, color]) => {
      const m = svgEl('marker', {
        id: `arrow-${key}`, viewBox: '0 0 10 10', refX: 8, refY: 5,
        markerWidth: 6, markerHeight: 6, orient: 'auto-start-reverse'
      });
      m.appendChild(svgEl('path', { d: 'M 0 1 L 10 5 L 0 9 z', fill: color }));
      defs.appendChild(m);
    });

    svg.appendChild(defs);
    return svg;
  }

  function addJunctionDot(parent, cx, cy, color) {
    if (!T().showJunctionDots) return;
    parent.appendChild(svgEl('circle', {
      cx, cy, r: 3.4, fill: T().halo, stroke: color || T().markers.slate, 'stroke-width': 1.8
    }));
  }

  /**
   * 矢量大括号 (Curly Brace) + 维度标签
   */
  function addBrace(parent, x1, y1, x2, y2, side, label, opts = {}) {
    const theme = T();
    const g = svgEl('g', { class: opts.cls || '' });
    const d = opts.depth || 8;
    const color = opts.color || theme.braceLine;
    const textColor = opts.textColor || theme.braceText;
    const fontSize = opts.fontSize || 10.5;
    let pathD = '';
    let tx = 0, ty = 0, anchor = 'middle';

    if (side === 'bottom') {
      const y = y1;
      const mid = (x1 + x2) / 2;
      const r = Math.min(6, Math.max(2, (x2 - x1) / 5));
      pathD = `M ${x1} ${y} Q ${x1} ${y + d / 2} ${x1 + r} ${y + d / 2} `
            + `L ${mid - r} ${y + d / 2} Q ${mid} ${y + d / 2} ${mid} ${y + d} `
            + `Q ${mid} ${y + d / 2} ${mid + r} ${y + d / 2} `
            + `L ${x2 - r} ${y + d / 2} Q ${x2} ${y + d / 2} ${x2} ${y}`;
      tx = mid; ty = y + d + 14; anchor = 'middle';
    } else if (side === 'top') {
      const y = y1;
      const mid = (x1 + x2) / 2;
      const r = Math.min(6, Math.max(2, (x2 - x1) / 5));
      pathD = `M ${x1} ${y} Q ${x1} ${y - d / 2} ${x1 + r} ${y - d / 2} `
            + `L ${mid - r} ${y - d / 2} Q ${mid} ${y - d / 2} ${mid} ${y - d} `
            + `Q ${mid} ${y - d / 2} ${mid + r} ${y - d / 2} `
            + `L ${x2 - r} ${y - d / 2} Q ${x2} ${y - d / 2} ${x2} ${y}`;
      tx = mid; ty = y - d - 6; anchor = 'middle';
    } else if (side === 'left') {
      const x = x1;
      const mid = (y1 + y2) / 2;
      const r = Math.min(6, Math.max(2, (y2 - y1) / 5));
      pathD = `M ${x} ${y1} Q ${x - d / 2} ${y1} ${x - d / 2} ${y1 + r} `
            + `L ${x - d / 2} ${mid - r} Q ${x - d / 2} ${mid} ${x - d} ${mid} `
            + `Q ${x - d / 2} ${mid} ${x - d / 2} ${mid + r} `
            + `L ${x - d / 2} ${y2 - r} Q ${x - d / 2} ${y2} ${x} ${y2}`;
      tx = x - d - 5; ty = mid + 3.5; anchor = 'end';
    } else if (side === 'right') {
      const x = x1;
      const mid = (y1 + y2) / 2;
      const r = Math.min(6, Math.max(2, (y2 - y1) / 5));
      pathD = `M ${x} ${y1} Q ${x + d / 2} ${y1} ${x + d / 2} ${y1 + r} `
            + `L ${x + d / 2} ${mid - r} Q ${x + d / 2} ${mid} ${x + d} ${mid} `
            + `Q ${x + d / 2} ${mid} ${x + d / 2} ${mid + r} `
            + `L ${x + d / 2} ${y2 - r} Q ${x + d / 2} ${y2} ${x} ${y2}`;
      tx = x + d + 5; ty = mid + 3.5; anchor = 'start';
    }

    g.appendChild(svgEl('path', {
      d: pathD, fill: 'none', stroke: color,
      'stroke-width': 1.35 * theme.strokeScale, 'stroke-linecap': 'round',
      filter: theme.lineFilter
    }));

    if (label) {
      const lines = String(label).split('\n');
      lines.forEach((ln, idx) => {
        const yOff = (side === 'left' || side === 'right')
          ? (idx - (lines.length - 1) / 2) * 13
          : (side === 'top' ? (idx - (lines.length - 1)) * 13 : idx * 13);
        g.appendChild(svgEl('text', {
          x: tx, y: ty + yOff, 'text-anchor': anchor,
          'font-size': idx === 0 ? fontSize : fontSize - 0.8,
          'font-weight': idx === 0 ? 700 : 500,
          fill: idx === 0 ? textColor : theme.braceSub,
          class: idx === 0 ? 'svg-mono' : 'svg-label'
        }, ln));
      });
    }

    parent.appendChild(g);
    return g;
  }

  /**
   * 3D 堆叠斜边测厚线（标注 B, T 等与当前算子无关的批/序列厚度）
   */
  function addThicknessMark(parent, x, y, dx, dy, label, opts = {}) {
    const theme = T();
    const g = svgEl('g', { class: opts.cls || '' });
    const ox = -4, oy = -5;
    const x1 = x + ox, y1 = y + oy;
    const x2 = x + dx + ox, y2 = y - dy + oy;
    const lineColor = opts.color || theme.thicknessLine;
    const sw = 1.3 * theme.strokeScale;

    g.appendChild(svgEl('line', { x1, y1, x2, y2, stroke: lineColor, 'stroke-width': sw, filter: theme.lineFilter }));
    g.appendChild(svgEl('line', { x1: x1 - 3, y1: y1 - 3, x2: x1 + 3, y2: y1 + 3, stroke: lineColor, 'stroke-width': sw, filter: theme.lineFilter }));
    g.appendChild(svgEl('line', { x1: x2 - 3, y1: y2 - 3, x2: x2 + 3, y2: y2 + 3, stroke: lineColor, 'stroke-width': sw, filter: theme.lineFilter }));

    const anchor = opts.textAnchor || 'start';
    const tx = anchor === 'end' ? (x2 - 2) : (x2 + 4);
    g.appendChild(svgEl('text', {
      x: tx, y: y2 - 3, 'text-anchor': anchor,
      'font-size': 10, 'font-weight': 700, fill: opts.textColor || theme.thicknessText, class: 'svg-mono'
    }, label));

    parent.appendChild(g);
    return g;
  }

  /**
   * 图元 1：数据张量（矩形 + 可选 3D 堆叠厚度 + 无冲突四周大括号）
   */
  function addDataRect(parent, x, y, w, h, opts = {}) {
    const theme = T();
    const tn = tone(opts.tone || 'blue');
    const g = svgEl('g', { class: opts.cls || '', style: opts.style || '' });
    const layers = opts.stackLayers ?? 0;
    const step = opts.stackStep ?? 5;
    const stackDx = layers * step;
    const stackDy = layers * step;
    const rx = opts.rx ?? theme.rx;

    const backLayers = [];
    for (let i = layers; i >= 1; i--) {
      const r = svgEl('rect', {
        x: x + i * step, y: y - i * step, width: w, height: h, rx,
        fill: opts.stackFill || theme.stackFill,
        stroke: opts.stackStroke || theme.stackStroke,
        'stroke-width': 1.15 * theme.strokeScale,
        filter: theme.lineFilter,
        class: 'svg-smooth'
      });
      g.appendChild(r);
      backLayers.push(r);
    }

    g.appendChild(svgEl('rect', {
      x, y, width: w, height: h, rx,
      fill: opts.fill || tn.fill,
      stroke: opts.stroke || tn.stroke,
      'stroke-width': (opts.sw ?? 1.7) * theme.strokeScale,
      'stroke-dasharray': opts.dash || null,
      filter: theme.shapeFilter,
      class: 'node-shape'
    }));

    if (opts.title) {
      const subLines = opts.sub ? String(opts.sub).split('\n') : [];
      const titleY = subLines.length === 0
        ? y + h / 2 + 4
        : (subLines.length === 1 ? y + h / 2 - 4 : y + h / 2 - 11);
      g.appendChild(svgEl('text', {
        x: x + w / 2,
        y: titleY,
        'text-anchor': 'middle',
        'font-size': opts.titleSize || 12,
        'font-weight': 700,
        fill: opts.titleColor || tn.text,
        class: 'svg-mono'
      }, opts.title));
    }
    if (opts.sub) {
      const subLines = String(opts.sub).split('\n');
      const baseSubY = subLines.length === 1 ? y + h / 2 + 12 : y + h / 2 + 7;
      subLines.forEach((ln, idx) => {
        g.appendChild(svgEl('text', {
          x: x + w / 2, y: baseSubY + idx * 14,
          'text-anchor': 'middle',
          'font-size': opts.subSize || 9.8,
          fill: opts.subColor || tn.sub,
          class: 'svg-label'
        }, ln));
      });
    }

    if (layers > 0 && opts.thicknessLabel) {
      addThicknessMark(g, x, y, stackDx, stackDy, opts.thicknessLabel, {
        color: opts.thicknessColor || theme.thicknessLine,
        textColor: opts.thicknessTextColor || theme.thicknessText,
        textAnchor: opts.thicknessTextAnchor,
        cls: 'svg-smooth'
      });
    }

    const gap = 6;
    if (opts.leftBrace) {
      addBrace(g, x - gap, y, x - gap, y + h, 'left', opts.leftBrace, { color: opts.braceColor, textColor: opts.braceTextColor });
    }
    if (opts.rightBrace) {
      addBrace(g, x + w + stackDx + gap, y - stackDy, x + w + stackDx + gap, y + h - stackDy, 'right', opts.rightBrace, { color: opts.braceColor, textColor: opts.braceTextColor });
    }
    if (opts.bottomBrace) {
      addBrace(g, x, y + h + gap, x + w, y + h + gap, 'bottom', opts.bottomBrace, { color: opts.braceColor, textColor: opts.braceTextColor });
    }
    if (opts.topBrace) {
      const ty = y - stackDy - gap;
      addBrace(g, x + stackDx, ty, x + w + stackDx, ty, 'top', opts.topBrace, { color: opts.braceColor, textColor: opts.braceTextColor });
    }

    g._backLayers = backLayers;
    parent.appendChild(g);
    return g;
  }

  /**
   * 图元 2：线性映射 / 投影张量（严格水平左→右梯形 + 窄端外向维度防穿模）
   */
  function addMappingTrap(parent, x, cy, w, hLeft, hRight, opts = {}) {
    const theme = T();
    const tn = tone(opts.tone || 'purple');
    const g = svgEl('g', { class: opts.cls || '', style: opts.style || '' });
    let pts;
    if (Math.abs(hLeft - hRight) < 2) {
      const pinch = opts.pinch ?? 7;
      const mx = x + w / 2;
      pts = `${x},${cy - hLeft / 2} ${mx},${cy - hLeft / 2 + pinch} ${x + w},${cy - hRight / 2} `
          + `${x + w},${cy + hRight / 2} ${mx},${cy + hLeft / 2 - pinch} ${x},${cy + hLeft / 2}`;
    } else {
      pts = `${x},${cy - hLeft / 2} ${x + w},${cy - hRight / 2} ${x + w},${cy + hRight / 2} ${x},${cy + hLeft / 2}`;
    }

    const poly = svgEl('polygon', {
      points: pts,
      fill: opts.fill || tn.fill,
      stroke: opts.stroke || tn.stroke,
      'stroke-width': (opts.sw ?? 1.8) * theme.strokeScale,
      'stroke-linejoin': 'round',
      'stroke-dasharray': opts.dash || null,
      filter: theme.shapeFilter,
      class: 'node-shape svg-smooth'
    });
    g.appendChild(poly);

    const titleEl = opts.title ? svgEl('text', {
      x: x + w / 2,
      y: cy + (opts.sub ? -3 : 4),
      'text-anchor': 'middle',
      'font-size': opts.titleSize || 11.5,
      'font-weight': 700,
      fill: opts.titleColor || tn.text,
      class: 'svg-mono'
    }, opts.title) : null;
    if (titleEl) g.appendChild(titleEl);

    const subEl = opts.sub ? svgEl('text', {
      x: x + w / 2, y: cy + 12,
      'text-anchor': 'middle',
      'font-size': opts.subSize || 9.5,
      fill: opts.subColor || tn.sub,
      class: 'svg-label'
    }, opts.sub) : null;
    if (subEl) g.appendChild(subEl);

    // 窄端外向标注防穿模
    const dimColor = opts.dimColor || tn.dim;
    const dimSide = opts.dimSide || 'bottom';
    const isExpand = hLeft < hRight - 2;
    const isCompress = hLeft > hRight + 2;
    if (opts.inDim !== undefined) {
      const iy = dimSide === 'top' ? (cy - hLeft / 2 - 7) : (cy + hLeft / 2 + 14);
      const inAnchor = opts.inAnchor || (isExpand ? 'end' : 'start');
      const ix = isExpand ? x : (x + 2);
      g.appendChild(svgEl('text', {
        x: ix, y: iy, 'text-anchor': inAnchor,
        'font-size': 10, 'font-weight': 700, fill: dimColor, class: 'svg-mono'
      }, opts.inDim));
    }
    if (opts.outDim !== undefined) {
      const oy = dimSide === 'top' ? (cy - hRight / 2 - 7) : (cy + hRight / 2 + 14);
      const outAnchor = opts.outAnchor || (isCompress ? 'start' : 'end');
      const ox = isCompress ? (x + w) : (x + w - 2);
      g.appendChild(svgEl('text', {
        x: ox, y: oy, 'text-anchor': outAnchor,
        'font-size': 10, 'font-weight': 700, fill: dimColor, class: 'svg-mono'
      }, opts.outDim));
    }

    g._poly = poly;
    g._title = titleEl;
    g._sub = subEl;
    parent.appendChild(g);
    return g;
  }

  /**
   * 图元 3：带中文动作词的直线箭头（halo 自动匹配画布底色）
   */
  function addActionArrow(parent, x1, y1, x2, y2, action, opts = {}) {
    const theme = T();
    const markerKey = opts.tone || 'slate';
    const color = opts.color || theme.markers[markerKey] || theme.markers.slate;
    const marker = opts.marker || `arrow-${markerKey}`;
    const g = svgEl('g', { class: opts.cls || '' });

    g.appendChild(svgEl('line', {
      x1, y1, x2, y2,
      stroke: color, 'stroke-width': (opts.sw || 1.85) * theme.strokeScale,
      'stroke-dasharray': opts.dash || null,
      'marker-end': `url(#${marker})`,
      filter: theme.lineFilter,
      class: opts.flow ? 'flow-line' : ''
    }));
    if (action) {
      const mx = (x1 + x2) / 2 + (opts.dx || 0);
      const my = (y1 + y2) / 2 + (opts.dy ?? -10);
      g.appendChild(svgEl('text', {
        x: mx, y: my, 'text-anchor': 'middle',
        'font-size': opts.fontSize || 10.5, 'font-weight': 700,
        fill: opts.textColor || color,
        stroke: theme.halo, 'stroke-width': 3.8, 'paint-order': 'stroke',
        class: 'svg-label'
      }, action));
    }
    parent.appendChild(g);
    return g;
  }

  /**
   * 图元 4：带中文动作词的曲线箭头
   */
  function addCurvedActionArrow(parent, d, lx, ly, action, opts = {}) {
    const theme = T();
    const markerKey = opts.tone || 'slate';
    const color = opts.color || theme.markers[markerKey] || theme.markers.slate;
    const marker = opts.marker || `arrow-${markerKey}`;
    const g = svgEl('g', { class: opts.cls || '' });

    g.appendChild(svgEl('path', {
      d, fill: 'none', stroke: color, 'stroke-width': (opts.sw || 1.85) * theme.strokeScale,
      'stroke-dasharray': opts.dash || null,
      'marker-end': `url(#${marker})`,
      filter: theme.lineFilter,
      class: opts.flow ? 'flow-line' : ''
    }));
    if (action) {
      g.appendChild(svgEl('text', {
        x: lx, y: ly, 'text-anchor': 'middle',
        'font-size': opts.fontSize || 10.5, 'font-weight': 700,
        fill: opts.textColor || color,
        stroke: theme.halo, 'stroke-width': 4, 'paint-order': 'stroke',
        class: 'svg-label'
      }, action));
    }
    parent.appendChild(g);
    return g;
  }

  /**
   * 辅助：小胶囊状态徽章
   */
  function addBadge(parent, x, y, w, h, text, toneName = 'blue', opts = {}) {
    const theme = T();
    const tn = tone(toneName);
    const g = svgEl('g', { class: opts.cls || '' });
    g.appendChild(svgEl('rect', {
      x, y, width: w, height: h, rx: opts.rx ?? Math.min(h / 2, 12),
      fill: tn.fill, stroke: tn.stroke,
      'stroke-width': (opts.sw ?? 1.35) * theme.strokeScale,
      'stroke-dasharray': opts.dash || null,
      filter: theme.lineFilter
    }));
    const txt = svgEl('text', {
      x: x + w / 2, y: y + h / 2 + 4,
      'text-anchor': 'middle',
      'font-size': opts.fontSize || 11,
      'font-weight': 700,
      fill: tn.text,
      class: opts.mono ? 'svg-mono' : 'svg-label'
    }, text);
    g.appendChild(txt);
    g._text = txt;
    parent.appendChild(g);
    return g;
  }

  // ==========================================================================
  // 安全单遍 Python 语法高亮（严禁链式正则破坏 HTML 标签）
  // ==========================================================================
  function escapeHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function highlightPython(line) {
    const esc = escapeHtml(line);
    const re = /(#.*$)|('(?:\\.|[^'])*'|"(?:\\.|[^"])*")|\b(def|class|if|else|elif|for|in|return|is|not|and|or|None|True|False)\b|\b(self)\b|\b(\d+(?:\.\d+)?)\b/g;
    return esc.replace(re, (m, cmt, str, kw, selfKw, num) => {
      if (cmt) return `<span class="tok-cmt">${cmt}</span>`;
      if (str) return `<span class="tok-str">${str}</span>`;
      if (kw) return `<span class="tok-kw">${kw}</span>`;
      if (selfKw) return `<span class="tok-self">${selfKw}</span>`;
      if (num) return `<span class="tok-num">${num}</span>`;
      return m;
    });
  }

  // ==========================================================================
  // 8 个步骤的动态 SVG 场景（统一 viewBox 880 × 365，零文字重叠）
  // ==========================================================================

  // ---------- STEP 1: 全量微调瓶颈 vs LoRA 低秩适配总览 ----------
  function buildStep1(container) {
    const theme = T();
    const svg = createRootSvg(880, 365);

    // 区域 1（上半区）：全量微调存储灾难
    const gFull = svgEl('g', { class: 'svg-smooth' });
    gFull.appendChild(svgEl('rect', {
      x: 24, y: 18, width: 832, height: 142, rx: theme.rx + 4,
      fill: theme.cardFill, stroke: tone('red').stroke,
      'stroke-width': 1.3 * theme.strokeScale, 'stroke-dasharray': '5 4',
      filter: theme.lineFilter
    }));
    gFull.appendChild(svgEl('text', {
      x: 40, y: 39, 'font-size': 11.5, 'font-weight': 700, fill: tone('red').text, class: 'svg-label'
    }, '全量微调 (Full Fine-Tuning) · 每任务复制完整 175B 权重'));

    addDataRect(gFull, 44, 52, 98, 68, {
      title: 'Φ₀', sub: 'GPT-3 175B', stackLayers: 2, stackStep: 4,
      tone: 'neutral', bottomBrace: '350 GB'
    });
    addActionArrow(gFull, 156, 88, 236, 88, '全量拷贝更新', { tone: 'red' });

    const tasks = ['Task 1 (SQL)', 'Task 2 (NLI)', 'Task 3 (摘要)'];
    tasks.forEach((tLabel, idx) => {
      const tx = 246 + idx * 148;
      addDataRect(gFull, tx, 52, 126, 74, {
        title: `Φ₀ + ΔΦ${idx + 1}`, titleSize: 11, sub: `${tLabel} · 350GB`, subSize: 9.2,
        tone: 'red'
      });
    });

    addActionArrow(gFull, 676, 88, 718, 88, '累加', { tone: 'red' });
    addDataRect(gFull, 724, 52, 114, 74, {
      title: '1.05 TB', titleSize: 13, sub: 'N 任务 = N×350GB', subSize: 9.2,
      tone: 'red'
    });
    svg.appendChild(gFull);

    // 区域 2（下半区）：LoRA 共享冻结主干 + 极轻旁路
    const gLoraWrap = svgEl('g', { class: 'svg-smooth' });
    gLoraWrap.appendChild(svgEl('rect', {
      x: 24, y: 180, width: 832, height: 168, rx: theme.rx + 4,
      fill: theme.cardFill, stroke: tone('blue').stroke,
      'stroke-width': 1.45 * theme.strokeScale, filter: theme.lineFilter
    }));
    gLoraWrap.appendChild(svgEl('text', {
      x: 40, y: 201, 'font-size': 11.5, 'font-weight': 700, fill: tone('blue').text, class: 'svg-label'
    }, 'LoRA 低秩适配范式 · 冻结共享基座 + 独立可插拔增量（点击模块跳转）'));

    // 冻结主干（可点击跳第 2 步）
    const gFrozen = addDataRect(gLoraWrap, 44, 222, 108, 76, {
      title: 'W₀ ❄️', sub: '冻结共享 1 份', stackLayers: 2, stackStep: 4,
      tone: 'neutral', dash: '5 3', bottomBrace: '350 GB 仅存 1 次',
      cls: 'svg-node-click svg-smooth'
    });
    gFrozen.onclick = () => goToStep(1);

    addActionArrow(gLoraWrap, 166, 268, 236, 268, '注入低秩旁路', { tone: 'purple', flow: true });

    // 低秩旁路容器（可点击跳第 2 步）
    const gBypass = svgEl('g', { class: 'svg-node-click svg-smooth' });
    gBypass.appendChild(svgEl('rect', {
      x: 242, y: 214, width: 222, height: 112, rx: theme.rx + 4,
      fill: tone('purple').fill, stroke: tone('purple').stroke,
      'stroke-width': 1.6 * theme.strokeScale, filter: theme.shapeFilter, class: 'node-shape'
    }));
    gBypass.appendChild(svgEl('text', {
      x: 353, y: 232, 'text-anchor': 'middle', 'font-size': 10.8, 'font-weight': 700,
      fill: tone('purple').text, class: 'svg-label'
    }, '仅训练 A, B (0.01% 参数)'));
    addMappingTrap(gBypass, 256, 276, 76, 56, 18, {
      title: 'A', inDim: 'd', outDim: 'r', tone: 'cyan'
    });
    addActionArrow(gBypass, 336, 276, 368, 276, '低秩', { tone: 'cyan', fontSize: 9.5, dy: -8 });
    addMappingTrap(gBypass, 372, 276, 76, 18, 56, {
      title: 'B', inDim: 'r', outDim: 'd', tone: 'purple'
    });
    gBypass.onclick = () => goToStep(1);
    gLoraWrap.appendChild(gBypass);

    // 导出极轻 Checkpoint 区域
    const gExport = svgEl('g', { class: 'svg-smooth' });
    addActionArrow(gExport, 470, 268, 562, 268, 'lora_state_dict', { tone: 'green', flow: true });

    const ckpts = [
      { label: 'Task 1 · 35 MB', tone: 'blue', y: 218 },
      { label: 'Task 2 · 35 MB', tone: 'green', y: 256 },
      { label: 'Task 3 · 35 MB', tone: 'amber', y: 294 }
    ];
    ckpts.forEach(c => {
      const card = addDataRect(gExport, 568, c.y, 128, 30, {
        title: c.label, titleSize: 10.5, tone: c.tone, cls: 'svg-node-click'
      });
      card.onclick = () => goToStep(4);
    });

    addActionArrow(gExport, 700, 268, 736, 268, '压缩', { tone: 'green', dy: -9 });
    const gRatio = addDataRect(gExport, 742, 224, 98, 88, {
      title: '10,000×', titleSize: 13.5, sub: '单任务仅 35MB', subSize: 9.2,
      tone: 'green', cls: 'svg-node-click'
    });
    gRatio.onclick = () => goToStep(5);
    gLoraWrap.appendChild(gExport);

    svg.appendChild(gLoraWrap);
    container.appendChild(svg);

    return {
      update(sub) {
        if (sub === 0) {
          gFull.style.opacity = '1';
          gLoraWrap.style.opacity = '0.26';
          gExport.style.opacity = '0.25';
          gExport.style.transform = 'translateX(-12px)';
        } else if (sub === 1) {
          gFull.style.opacity = '0.32';
          gLoraWrap.style.opacity = '1';
          gExport.style.opacity = '0.32';
          gExport.style.transform = 'translateX(-10px)';
        } else {
          gFull.style.opacity = '0.30';
          gLoraWrap.style.opacity = '1';
          gExport.style.opacity = '1';
          gExport.style.transform = 'translateX(0px)';
        }
      }
    };
  }

  // ---------- STEP 2: 核心低秩旁路架构 h = W₀x + (α/r)BAx ----------
  function buildStep2(container) {
    const theme = T();
    const svg = createRootSvg(880, 365);

    // 1. 输入张量 x (B=2, T=4, k=768)
    addDataRect(svg, 68, 130, 52, 106, {
      title: 'x', stackLayers: 3, stackStep: 4,
      thicknessLabel: 'B=2, T=4', tone: 'blue',
      leftBrace: 'k=768\n特征维'
    });

    // 2. 分发连线
    const gBranchTop = svgEl('g', { class: 'svg-smooth' });
    addCurvedActionArrow(gBranchTop, 'M 134 162 C 180 162, 186 92, 240 92', 186, 114, '直通主路', { tone: 'slate' });
    addJunctionDot(gBranchTop, 134, 162, theme.markers.slate);

    // 冻结等维微束腰梯形 W₀ (768 → 768)
    addMappingTrap(gBranchTop, 244, 92, 158, 98, 98, {
      title: 'W₀ (❄️ 冻结)', sub: 'requires_grad = False',
      inDim: '768', outDim: '768', tone: 'neutral', dash: '6 4'
    });
    addActionArrow(gBranchTop, 406, 92, 514, 92, '冻结线性投影', { tone: 'slate' });
    addDataRect(gBranchTop, 518, 48, 48, 88, {
      title: 'W₀x', titleSize: 11, stackLayers: 2, stackStep: 4,
      tone: 'neutral', bottomBrace: 'd=768'
    });
    svg.appendChild(gBranchTop);

    // 3. 下路：可训练低秩沙漏旁路 (A: 768→8, z: 8, B: 8→768, ×α/r)
    const gBranchBot = svgEl('g', { class: 'svg-smooth' });
    addCurvedActionArrow(gBranchBot, 'M 134 204 C 176 204, 184 268, 224 268', 176, 250, 'Dropout', { tone: 'cyan', flow: true });
    addJunctionDot(gBranchBot, 134, 204, theme.markers.cyan);

    // 压缩梯形 A (768 → 8)
    addMappingTrap(gBranchBot, 228, 268, 98, 96, 26, {
      title: 'A', sub: '降维 (可训)', inDim: '768', outDim: 'r=8', tone: 'cyan'
    });
    addActionArrow(gBranchBot, 330, 268, 376, 268, '压缩', { tone: 'cyan', flow: true, dy: -9 });

    // 低秩瓶颈数据矩形 z = xAᵀ (r=8)
    addDataRect(gBranchBot, 380, 254, 44, 28, {
      title: 'z', titleSize: 11, stackLayers: 2, stackStep: 4,
      tone: 'cyan', bottomBrace: 'r=8 (低秩瓶颈)'
    });
    addActionArrow(gBranchBot, 434, 268, 480, 268, '升维', { tone: 'purple', flow: true, dy: -9 });

    // 扩张梯形 B (8 → 768)
    addMappingTrap(gBranchBot, 484, 268, 98, 26, 96, {
      title: 'B', sub: '升维 (可训)', inDim: 'r=8', outDim: '768', tone: 'purple'
    });
    addActionArrow(gBranchBot, 586, 268, 616, 268, '缩放', { tone: 'amber', fontSize: 9.5, dy: -9 });

    // 缩放节点 × α/r
    addDataRect(gBranchBot, 620, 248, 56, 40, {
      title: '× α/r', titleSize: 10.5, sub: '× 2.0', subSize: 9.2,
      tone: 'amber'
    });
    svg.appendChild(gBranchBot);

    // 4. 汇合相加 ⊕ → h
    const gMerge = svgEl('g', { class: 'svg-smooth' });
    addCurvedActionArrow(gMerge, 'M 576 92 C 646 92, 686 126, 704 162', 654, 114, '主路输出', { tone: 'slate' });
    addCurvedActionArrow(gMerge, 'M 678 268 C 702 268, 712 232, 712 204', 734, 248, '缩放增量 Δh', { tone: 'purple', flow: true });

    gMerge.appendChild(svgEl('circle', {
      cx: 712, cy: 183, r: 17, fill: tone('green').fill,
      stroke: tone('green').stroke, 'stroke-width': 2 * theme.strokeScale, filter: theme.shapeFilter
    }));
    gMerge.appendChild(svgEl('text', {
      x: 712, y: 189, 'text-anchor': 'middle', 'font-size': 18, 'font-weight': 700, fill: tone('green').text
    }, '+'));

    addActionArrow(gMerge, 731, 183, 768, 183, '相加', { tone: 'green', dy: -10 });

    addDataRect(gMerge, 772, 130, 44, 106, {
      title: 'h', stackLayers: 2, stackStep: 4,
      tone: 'green', rightBrace: 'd=768'
    });
    svg.appendChild(gMerge);

    container.appendChild(svg);

    return {
      update(sub) {
        if (sub === 0) {
          gBranchTop.style.opacity = '1';
          gBranchBot.style.opacity = '0.24';
          gMerge.style.opacity = '0.24';
        } else if (sub === 1) {
          gBranchTop.style.opacity = '0.38';
          gBranchBot.style.opacity = '1';
          gMerge.style.opacity = '0.32';
        } else {
          gBranchTop.style.opacity = '1';
          gBranchBot.style.opacity = '1';
          gMerge.style.opacity = '1';
        }
      }
    };
  }

  // ---------- STEP 3: 非对称初始化与 α/r 缩放稳定律 ----------
  function buildStep3(container) {
    const theme = T();
    const svg = createRootSvg(880, 365);

    const badge = addBadge(svg, 250, 10, 380, 28, '', 'blue');

    // === 视图 A (sub 0 & sub 1): A 随机 + B 全零 → 首步零扰动 & 反向梯度破对称 ===
    const gInit = svgEl('g', { class: 'svg-smooth' });

    // 矩阵 A (r × k) 4x8 随机彩色格子
    addBrace(gInit, 60, 74, 220, 74, 'top', 'k = 768 (输入维)', { textColor: tone('cyan').text });
    addBrace(gInit, 54, 84, 54, 164, 'left', 'r=8');
    const aVals = [
      [0.4, -0.2, 0.7, 0.1, -0.5, 0.3, 0.6, -0.4],
      [-0.3, 0.5, -0.1, 0.8, 0.2, -0.6, 0.1, 0.4],
      [0.6, 0.2, -0.7, 0.3, 0.5, -0.2, -0.4, 0.2],
      [-0.2, -0.5, 0.3, -0.4, 0.6, 0.1, 0.3, -0.7]
    ];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 8; c++) {
        const pos = aVals[r][c] >= 0;
        gInit.appendChild(svgEl('rect', {
          x: 60 + c * 20, y: 84 + r * 20, width: 19, height: 19, rx: 2,
          fill: pos ? tone('cyan').fill : tone('blue').fill,
          stroke: pos ? tone('cyan').stroke : tone('blue').stroke,
          'stroke-width': 1
        }));
      }
    }
    gInit.appendChild(svgEl('text', {
      x: 140, y: 184, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700,
      fill: tone('cyan').text, class: 'svg-mono'
    }, 'A ~ Kaiming / N(0, σ²) ≠ 0'));

    // 矩阵乘号 ×
    gInit.appendChild(svgEl('text', {
      x: 248, y: 132, 'text-anchor': 'middle', 'font-size': 18, 'font-weight': 700, fill: theme.textSub
    }, '×'));

    // 矩阵 B (d × r) 6x4 格子（sub 0 全零，sub 1 更新激活）
    addBrace(gInit, 276, 66, 364, 66, 'top', 'r = 8', { textColor: tone('purple').text });
    addBrace(gInit, 372, 74, 372, 194, 'right', 'd=768');
    const bCells = [];
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 4; c++) {
        const rect = svgEl('rect', {
          x: 276 + c * 22, y: 74 + r * 20, width: 21, height: 19, rx: 2,
          fill: tone('neutral').fill, stroke: tone('amber').stroke, 'stroke-width': 1,
          class: 'svg-smooth'
        });
        const txt = svgEl('text', {
          x: 286.5 + c * 22, y: 87 + r * 20, 'text-anchor': 'middle',
          'font-size': 9.5, 'font-weight': 700, fill: tone('amber').text, class: 'svg-mono svg-smooth'
        }, '0');
        gInit.appendChild(rect);
        gInit.appendChild(txt);
        bCells.push({ rect, txt });
      }
    }
    const bCap = svgEl('text', {
      x: 320, y: 212, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700,
      fill: tone('amber').text, class: 'svg-mono'
    }, 'B = 0 (全零初始化)');
    gInit.appendChild(bCap);

    // 右侧乘积 ΔW = BA
    addActionArrow(gInit, 430, 126, 504, 126, '矩阵相乘', { tone: 'purple' });
    const gDwBox = addDataRect(gInit, 510, 66, 134, 120, {
      title: 'ΔW = BA = 0', titleSize: 12, sub: 't=0 严格零扰动',
      tone: 'green', bottomBrace: 'd × k = 768 × 768'
    });
    const dwTexts = gDwBox.querySelectorAll('text');

    addActionArrow(gInit, 650, 126, 706, 126, '叠加 W₀x', { tone: 'green' });
    const gOutBox = addDataRect(gInit, 712, 74, 130, 104, {
      title: 'h₀ = W₀x', titleSize: 12.5, sub: '完全保留预训练起点',
      tone: 'blue'
    });

    // 底部卡片：sub 0 显示前向结论，sub 1 显示反向梯度破对称对比
    const gFwdNote = svgEl('g', { class: 'svg-smooth' });
    addDataRect(gFwdNote, 60, 240, 782, 92, {
      title: '✓ t = 0 冷启动保障：h = W₀x + (α/r) · 0 · Ax = W₀x',
      titleSize: 13,
      sub: '避免随机 LoRA 噪声在第一步就冲毁预训练权重分布，训练初期 Loss 从基座最优解平滑下降',
      subSize: 11,
      tone: 'green'
    });
    gInit.appendChild(gFwdNote);

    const gBwdNote = svgEl('g', { class: 'svg-smooth' });
    addDataRect(gBwdNote, 60, 236, 424, 102, {
      title: '✓ 非对称 (A≠0, B=0)：梯度立即破对称',
      titleSize: 12,
      sub: 'Step 0: ∇_B = (α/r)(∇_h)(Ax)ᵀ ≠ 0 率先更新 B\nStep 1 起 B ≠ 0，A 与 B 协同演进',
      subSize: 10.4,
      tone: 'purple'
    });
    addActionArrow(gBwdNote, 490, 287, 536, 287, '对比', { tone: 'slate', dy: -8 });
    addDataRect(gBwdNote, 542, 236, 300, 102, {
      title: '✕ 反例 (A=0, B=0)：梯度死锁！',
      titleSize: 12,
      sub: '∇_B ∝ Ax = 0 且 ∇_A ∝ Bᵀ∇_h = 0\n参数永远锁死在零点无法学习',
      subSize: 10.4,
      tone: 'red'
    });
    gInit.appendChild(gBwdNote);
    svg.appendChild(gInit);

    // === 视图 B (sub 2): α/r 缩放稳定律 ===
    const gScale = svgEl('g', { class: 'svg-smooth' });
    addBadge(gScale, 288, 52, 304, 26, '固定超参 α = 16，切换不同秩 r 的等效幅度', 'amber', { fontSize: 11 });

    const rows = [
      { r: 4,  h: 22, scale: '16 / 4 = 4.0',  y: 122, tone: 'cyan',   note: 'r=4 (窄瓶颈)' },
      { r: 8,  h: 36, scale: '16 / 8 = 2.0',  y: 204, tone: 'blue',   note: 'r=8 (中瓶颈)' },
      { r: 16, h: 52, scale: '16 / 16 = 1.0', y: 294, tone: 'purple', note: 'r=16 (宽瓶颈)' }
    ];
    rows.forEach(rw => {
      addMappingTrap(gScale, 68, rw.y, 102, 58, rw.h, {
        title: `A (r=${rw.r})`, titleSize: 10.5, inDim: '768', outDim: `${rw.r}`, tone: rw.tone
      });
      addActionArrow(gScale, 174, rw.y, 218, rw.y, '低秩', { tone: rw.tone, fontSize: 9.5, dy: -8 });
      addMappingTrap(gScale, 222, rw.y, 102, rw.h, 58, {
        title: `B (r=${rw.r})`, titleSize: 10.5, inDim: `${rw.r}`, outDim: '768', tone: rw.tone
      });
      addActionArrow(gScale, 328, rw.y, 384, rw.y, '乘以 α/r', { tone: 'amber', fontSize: 10, dy: -9 });
      addDataRect(gScale, 388, rw.y - 19, 128, 38, {
        title: `× ${rw.scale}`, titleSize: 11, tone: 'amber'
      });
      addActionArrow(gScale, 520, rw.y, 582, rw.y, '归一化幅值', { tone: 'green', fontSize: 10, dy: -9, flow: true });
      addDataRect(gScale, 586, rw.y - 19, 138, 38, {
        title: '‖Δh‖ ≈ 恒定', titleSize: 11, tone: 'green'
      });
    });

    addBrace(gScale, 734, 104, 734, 314, 'right', '幅值稳定\n切 r 免调 LR', {
      color: tone('green').stroke, textColor: tone('green').text
    });
    svg.appendChild(gScale);

    container.appendChild(svg);

    return {
      update(sub) {
        const titles = [
          '① t=0 初始化：A 非零随机、B 全零 → ΔW = BA = 0 零扰动',
          '② 反向传播：A≠0 使 ∇_B 立即非零，打破全零梯度死锁',
          '③ 缩放律 α/r：跨秩切换时保持有效更新幅度一致，免重调 LR'
        ];
        badge._text.textContent = titles[sub];

        if (sub < 2) {
          gInit.style.opacity = '1';
          gInit.style.pointerEvents = 'auto';
          gScale.style.opacity = '0';
          gScale.style.pointerEvents = 'none';

          const isBwd = sub === 1;
          bCells.forEach(({ rect, txt }) => {
            rect.setAttribute('fill', isBwd ? tone('purple').fill : tone('neutral').fill);
            rect.setAttribute('stroke', isBwd ? tone('purple').stroke : tone('amber').stroke);
            txt.setAttribute('fill', isBwd ? tone('purple').text : tone('amber').text);
            txt.textContent = isBwd ? '∇B' : '0';
          });
          bCap.textContent = isBwd ? 'B 收到非零梯度 ∇_B ≠ 0' : 'B = 0 (全零初始化)';
          bCap.setAttribute('fill', isBwd ? tone('purple').text : tone('amber').text);
          if (dwTexts[0]) dwTexts[0].textContent = isBwd ? 'ΔW = BA ≠ 0' : 'ΔW = BA = 0';
          if (dwTexts[1]) dwTexts[1].textContent = isBwd ? 't≥1 有效低秩更新' : 't=0 严格零扰动';

          gFwdNote.style.opacity = isBwd ? '0' : '1';
          gBwdNote.style.opacity = isBwd ? '1' : '0';
          gOutBox.style.opacity = isBwd ? '0.45' : '1';
        } else {
          gInit.style.opacity = '0';
          gInit.style.pointerEvents = 'none';
          gScale.style.opacity = '1';
          gScale.style.pointerEvents = 'auto';
        }
      }
    };
  }

  // ---------- STEP 4: Transformer 注入与 MergedLinear 分组卷积打包 ----------
  function buildStep4(container) {
    const theme = T();
    const svg = createRootSvg(880, 365);

    // 1. 左：输入数据张量 x_norm
    addDataRect(svg, 56, 132, 48, 102, {
      title: 'x', sub: 'LN后', stackLayers: 3, stackStep: 4,
      thicknessLabel: 'B=2, T=4', tone: 'blue',
      leftBrace: '768'
    });
    addActionArrow(svg, 118, 183, 174, 183, '进入打包层', { tone: 'slate' });

    // 2. 中左：GPT-2 c_attn 打包 QKV 权重 (768 → 2304)
    const gPacked = svgEl('g', { class: 'svg-smooth' });
    gPacked.appendChild(svgEl('rect', {
      x: 178, y: 34, width: 112, height: 298, rx: theme.rx + 4,
      fill: theme.cardFill, stroke: theme.axisStroke, 'stroke-width': 1.4, 'stroke-dasharray': '5 3'
    }));
    gPacked.appendChild(svgEl('text', {
      x: 234, y: 24, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700,
      fill: theme.textSub, class: 'svg-mono'
    }, 'c_attn (768 → 2304)'));

    addDataRect(gPacked, 188, 46, 92, 82, {
      title: 'W_q (768)', titleSize: 11, sub: 'LoRA: True ✓', subSize: 9.5, tone: 'blue'
    });
    addDataRect(gPacked, 188, 142, 92, 82, {
      title: 'W_k (768)', titleSize: 11, sub: 'LoRA: False ❄️', subSize: 9.5, tone: 'neutral', dash: '5 3'
    });
    addDataRect(gPacked, 188, 238, 92, 82, {
      title: 'W_v (768)', titleSize: 11, sub: 'LoRA: True ✓', subSize: 9.5, tone: 'purple'
    });
    svg.appendChild(gPacked);

    // 3. 中右：F.conv1d(..., groups=2) 分组卷积并行旁路
    const gConv = svgEl('g', { class: 'svg-smooth' });
    gConv.appendChild(svgEl('rect', {
      x: 350, y: 34, width: 216, height: 298, rx: theme.rx + 4,
      fill: theme.cardFill, stroke: tone('cyan').stroke,
      'stroke-width': 1.45 * theme.strokeScale, 'stroke-dasharray': '6 4'
    }));
    gConv.appendChild(svgEl('text', {
      x: 458, y: 24, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700,
      fill: tone('cyan').text, class: 'svg-mono'
    }, 'F.conv1d(A, B, groups=2)'));

    // Group 0: Q
    addActionArrow(gConv, 292, 87, 346, 87, 'Group 0', { tone: 'blue', fontSize: 9.5, dy: -9 });
    addMappingTrap(gConv, 358, 87, 78, 62, 18, {
      title: 'A_q', inDim: '768', outDim: '8', tone: 'blue'
    });
    addActionArrow(gConv, 439, 87, 468, 87, '低秩', { tone: 'blue', fontSize: 9, dy: -9 });
    addMappingTrap(gConv, 472, 87, 78, 18, 62, {
      title: 'B_q', inDim: '8', outDim: '768', tone: 'blue'
    });

    // Middle K: skipped
    gConv.appendChild(svgEl('line', {
      x1: 364, y1: 183, x2: 548, y2: 183, stroke: theme.mutedLine,
      'stroke-width': 1.4, 'stroke-dasharray': '4 4'
    }));
    addBadge(gConv, 392, 169, 132, 28, 'K 冻结 · 跳过卷积', 'neutral', { fontSize: 10 });

    // Group 1: V
    addActionArrow(gConv, 292, 279, 346, 279, 'Group 1', { tone: 'purple', fontSize: 9.5, dy: -9 });
    addMappingTrap(gConv, 358, 279, 78, 62, 18, {
      title: 'A_v', inDim: '768', outDim: '8', tone: 'purple'
    });
    addActionArrow(gConv, 439, 279, 468, 279, '低秩', { tone: 'purple', fontSize: 9, dy: -9 });
    addMappingTrap(gConv, 472, 279, 78, 18, 62, {
      title: 'B_v', inDim: '8', outDim: '768', tone: 'purple'
    });
    svg.appendChild(gConv);

    // 4. 最右：zero_pad 填零对齐回 2304×768
    const gPad = svgEl('g', { class: 'svg-smooth' });
    addActionArrow(gPad, 570, 183, 660, 183, 'zero_pad 填零', { tone: 'green', flow: true, dy: -10 });

    gPad.appendChild(svgEl('text', {
      x: 726, y: 24, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700,
      fill: tone('green').text, class: 'svg-mono'
    }, 'ΔW_QKV (对齐 c_attn)'));

    addDataRect(gPad, 666, 46, 120, 82, {
      title: 'ΔW_q = B_q A_q', titleSize: 10.5, sub: 'lora_ind = True', subSize: 9.2, tone: 'blue'
    });
    addDataRect(gPad, 666, 142, 120, 82, {
      title: '0 (全零填充)', titleSize: 10.5, sub: 'lora_ind = False', subSize: 9.2, tone: 'neutral', dash: '5 3'
    });
    addDataRect(gPad, 666, 238, 120, 82, {
      title: 'ΔW_v = B_v A_v', titleSize: 10.5, sub: 'lora_ind = True', subSize: 9.2, tone: 'purple'
    });
    addBrace(gPad, 792, 46, 792, 320, 'right', '2304\n3×768', { textColor: tone('green').text });
    svg.appendChild(gPad);

    container.appendChild(svg);

    return {
      update(sub) {
        if (sub === 0) {
          gPacked.style.opacity = '1';
          gConv.style.opacity = '0.24';
          gPad.style.opacity = '0.20';
          gPad.style.transform = 'translateX(-14px)';
        } else if (sub === 1) {
          gPacked.style.opacity = '0.88';
          gConv.style.opacity = '1';
          gPad.style.opacity = '0.28';
          gPad.style.transform = 'translateX(-10px)';
        } else {
          gPacked.style.opacity = '0.88';
          gConv.style.opacity = '1';
          gPad.style.opacity = '1';
          gPad.style.transform = 'translateX(0px)';
        }
      }
    };
  }

  // ---------- STEP 5: 零推理延迟合并与多任务热切换 ----------
  function buildStep5(container) {
    const theme = T();
    const svg = createRootSvg(880, 365);

    const statusBadge = addBadge(svg, 240, 10, 400, 28, '', 'blue');

    // 左：输入张量 x
    addDataRect(svg, 68, 130, 50, 104, {
      title: 'x', stackLayers: 3, stackStep: 4,
      thicknessLabel: 'B=2, T=4', tone: 'blue',
      leftBrace: '768'
    });

    // 训练态双路连线（sub=0 显示）
    const gTrainArrows = svgEl('g', { class: 'svg-smooth' });
    addCurvedActionArrow(gTrainArrows, 'M 134 162 C 184 162, 198 112, 260 112', 194, 126, '主路', { tone: 'slate' });
    addCurvedActionArrow(gTrainArrows, 'M 134 202 C 184 202, 198 268, 250 268', 190, 250, '旁路', { tone: 'purple', flow: true });
    addCurvedActionArrow(gTrainArrows, 'M 474 112 C 556 112, 608 148, 632 172', 562, 124, 'W₀x', { tone: 'slate' });
    addCurvedActionArrow(gTrainArrows, 'M 556 268 C 608 268, 628 228, 636 202', 610, 254, '+(α/r)BAx', { tone: 'purple', flow: true });
    gTrainArrows.appendChild(svgEl('circle', {
      cx: 642, cy: 182, r: 16, fill: tone('purple').fill, stroke: tone('purple').stroke, 'stroke-width': 1.8 * theme.strokeScale
    }));
    gTrainArrows.appendChild(svgEl('text', {
      x: 642, y: 188, 'text-anchor': 'middle', 'font-size': 17, 'font-weight': 700, fill: tone('purple').text
    }, '+'));
    addActionArrow(gTrainArrows, 660, 182, 720, 182, '输出', { tone: 'purple' });
    svg.appendChild(gTrainArrows);

    // 推理合并态单路直通线（sub=1, 2 显示）
    const gInferArrows = svgEl('g', { class: 'svg-smooth' });
    addActionArrow(gInferArrows, 136, 182, 264, 182, '单路 F.linear', { tone: 'green', flow: true });
    addActionArrow(gInferArrows, 480, 182, 720, 182, '零额外算子 (0ms 延迟)', { tone: 'green', flow: true });
    svg.appendChild(gInferArrows);

    // 主矩阵 W₀ → 物理下移并融合为 W_merged
    const gMainW = addMappingTrap(svg, 268, 112, 204, 102, 102, {
      title: 'W₀ (❄️ 冻结)', sub: '768 × 768 主干',
      inDim: '768', outDim: '768', tone: 'neutral', dash: '6 4', cls: 'svg-smooth'
    });

    // 低秩旁路 A₁ → B₁（sub=1 时平滑上滑融进 W₀！）
    const gBypass = svgEl('g', { class: 'svg-smooth' });
    addMappingTrap(gBypass, 254, 268, 102, 76, 22, {
      title: 'A₁', inDim: '768', outDim: '8', tone: 'cyan'
    });
    addActionArrow(gBypass, 360, 268, 412, 268, '× α/r', { tone: 'amber', fontSize: 10, dy: -8 });
    addMappingTrap(gBypass, 416, 268, 102, 22, 76, {
      title: 'B₁', inDim: '8', outDim: '768', tone: 'purple'
    });
    svg.appendChild(gBypass);

    // 多任务热切换动效组（sub=2 显示）
    const gSwap = svgEl('g', { class: 'svg-smooth' });
    addDataRect(gSwap, 168, 286, 152, 54, {
      title: '− ΔW₁ (Task 1 卸载)', titleSize: 10.5, sub: 'weight -= B₁A₁·scale', subSize: 9.2,
      tone: 'red', dash: '5 3'
    });
    addCurvedActionArrow(gSwap, 'M 332 238 C 310 264, 290 276, 272 284', 240, 266, '减去旧任务', { tone: 'red', fontSize: 10 });

    addDataRect(gSwap, 444, 286, 168, 54, {
      title: '+ ΔW₂ (Task 2 挂载)', titleSize: 10.5, sub: 'weight += B₂A₂·scale', subSize: 9.2,
      tone: 'green'
    });
    addCurvedActionArrow(gSwap, 'M 508 284 C 482 264, 446 254, 422 238', 522, 264, '原地注入新任务', { tone: 'green', fontSize: 10, flow: true });
    svg.appendChild(gSwap);

    // 右：输出 h
    addDataRect(svg, 726, 130, 50, 104, {
      title: 'h', stackLayers: 3, stackStep: 4,
      tone: 'green', rightBrace: '768\n结果等价'
    });

    container.appendChild(svg);

    return {
      update(sub) {
        const titles = [
          '① 训练态 (merged=False)：主路 W₀ 与旁路 A₁→B₁ 双路并行',
          '② eval() 原位合并 (merged=True)：旁路融进 W₀，推理零延迟！',
          '③ 多任务热切换：原位 −ΔW₁ + ΔW₂，单份基座秒切百种任务'
        ];
        statusBadge._text.textContent = titles[sub];

        if (sub === 0) {
          gTrainArrows.style.opacity = '1';
          gInferArrows.style.opacity = '0';
          gMainW.style.transform = 'translateY(0px)';
          gMainW._poly.setAttribute('fill', tone('neutral').fill);
          gMainW._poly.setAttribute('stroke', tone('neutral').stroke);
          gMainW._poly.setAttribute('stroke-dasharray', '6 4');
          gMainW._title.textContent = 'W₀ (❄️ 冻结)';
          gMainW._title.setAttribute('fill', tone('neutral').text);
          gMainW._sub.textContent = '768 × 768 主干';

          gBypass.style.opacity = '1';
          gBypass.style.transform = 'translate(0px, 0px)';
          gSwap.style.opacity = '0';
          gSwap.style.transform = 'translateY(14px)';
        } else if (sub === 1) {
          gTrainArrows.style.opacity = '0';
          gInferArrows.style.opacity = '1';
          gMainW.style.transform = 'translateY(70px)';
          gMainW._poly.setAttribute('fill', tone('blue').fill);
          gMainW._poly.setAttribute('stroke', tone('blue').stroke);
          gMainW._poly.removeAttribute('stroke-dasharray');
          gMainW._title.textContent = 'W₀ + (α/r)B₁A₁';
          gMainW._title.setAttribute('fill', tone('blue').text);
          gMainW._sub.textContent = '单一合并矩阵 · 0ms 延迟';

          gBypass.style.opacity = '0';
          gBypass.style.transform = 'translate(0px, -96px)';
          gSwap.style.opacity = '0';
          gSwap.style.transform = 'translateY(14px)';
        } else {
          gTrainArrows.style.opacity = '0';
          gInferArrows.style.opacity = '1';
          gMainW.style.transform = 'translateY(70px)';
          gMainW._poly.setAttribute('fill', tone('green').fill);
          gMainW._poly.setAttribute('stroke', tone('green').stroke);
          gMainW._poly.removeAttribute('stroke-dasharray');
          gMainW._title.textContent = 'W₀ + (α/r)B₂A₂';
          gMainW._title.setAttribute('fill', tone('green').text);
          gMainW._sub.textContent = '热切换至 Task 2 完成';

          gBypass.style.opacity = '0';
          gBypass.style.transform = 'translate(0px, -96px)';
          gSwap.style.opacity = '1';
          gSwap.style.transform = 'translateY(0px)';
        }
      }
    };
  }

  // ---------- STEP 6: 显存 3× 缩减（Adam 状态）与 10,000× 部署存储 ----------
  function buildStep6(container) {
    const theme = T();
    const svg = createRootSvg(880, 365);

    const badge = addBadge(svg, 232, 10, 416, 28, '', 'blue');

    // === 视图 A (sub 0 & 1): GPT-3 175B 训练显存对比柱状剖析 ===
    const gVram = svgEl('g', { class: 'svg-smooth' });

    // 左柱：全量微调 ~1.2 TB
    gVram.appendChild(svgEl('text', {
      x: 230, y: 60, 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 700,
      fill: tone('red').text, class: 'svg-label'
    }, '全量微调 (Full FT) · ~1.2 TB'));

    // 从下往上堆叠 (基线 y = 320, 总高 244)
    addDataRect(gVram, 134, 250, 192, 70, {
      title: 'FP16 模型权重 W₀', titleSize: 11, sub: '2 Bytes/param (350 GB)', subSize: 9.5, tone: 'neutral'
    });
    addDataRect(gVram, 134, 194, 192, 54, {
      title: 'FP16 梯度 Gradients', titleSize: 11, sub: '2 Bytes/param', subSize: 9.5, tone: 'amber'
    });
    addDataRect(gVram, 134, 134, 192, 58, {
      title: 'FP32 主权重副本', titleSize: 11, sub: '4 Bytes/param', subSize: 9.5, tone: 'red'
    });
    addDataRect(gVram, 134, 72, 192, 60, {
      title: 'Adam 动量 m + 方差 v', titleSize: 11, sub: '8 Bytes/param (最大头!)', subSize: 9.5, tone: 'purple'
    });
    addBrace(gVram, 126, 72, 126, 246, 'left', '~75% 优化器\n与梯度开销', {
      color: tone('red').stroke, textColor: tone('red').text
    });

    // 中间动作箭头
    const gArrowMid = addActionArrow(gVram, 344, 196, 488, 196, '冻结 W₀ 释放状态', {
      tone: 'green', flow: true, cls: 'svg-smooth'
    });

    // 右柱：LoRA 训练 ~350 GB
    const gLoraCol = svgEl('g', { class: 'svg-smooth' });
    gLoraCol.appendChild(svgEl('text', {
      x: 598, y: 60, 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 700,
      fill: tone('green').text, class: 'svg-label'
    }, 'LoRA 微调 · ~350 GB (↓ 3×)'));

    // 虚线释放区
    gLoraCol.appendChild(svgEl('rect', {
      x: 502, y: 72, width: 192, height: 164, rx: theme.rx + 2,
      fill: 'none', stroke: tone('green').stroke, 'stroke-width': 1.5, 'stroke-dasharray': '6 4'
    }));
    gLoraCol.appendChild(svgEl('text', {
      x: 598, y: 146, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 700,
      fill: tone('green').text, class: 'svg-label'
    }, '省去 ~850 GB 显存!'));
    gLoraCol.appendChild(svgEl('text', {
      x: 598, y: 168, 'text-anchor': 'middle', 'font-size': 10.2,
      fill: theme.textSub, class: 'svg-label'
    }, 'W₀ 无需梯度、FP32 副本与 Adam 动量'));

    // 极薄的 LoRA 训练态条
    addDataRect(gLoraCol, 502, 238, 192, 10, { tone: 'green', sw: 1.4 });
    addCurvedActionArrow(gLoraCol, 'M 700 243 C 724 243, 728 228, 742 224', 778, 214, 'LoRA A,B + Adam (<1GB)', {
      tone: 'green', fontSize: 10
    });

    // 驻留的 FP16 W₀
    addDataRect(gLoraCol, 502, 250, 192, 70, {
      title: 'FP16 冻结 W₀ ❄️', titleSize: 11, sub: '仍需驻留显存做前向 (350 GB)', subSize: 9.5, tone: 'blue'
    });
    addBrace(gLoraCol, 700, 240, 700, 320, 'right', '总显存\n≈ 350 GB', {
      color: tone('blue').stroke, textColor: tone('blue').text
    });
    gVram.appendChild(gLoraCol);
    svg.appendChild(gVram);

    // === 视图 B (sub 2): 100 个下游任务的部署存储账本 ===
    const gStorage = svgEl('g', { class: 'svg-smooth' });

    // 上轨：Full FT × 100
    gStorage.appendChild(svgEl('rect', {
      x: 42, y: 66, width: 796, height: 112, rx: theme.rx + 4,
      fill: theme.cardFill, stroke: tone('red').stroke, 'stroke-width': 1.3, 'stroke-dasharray': '5 4'
    }));
    gStorage.appendChild(svgEl('text', {
      x: 60, y: 88, 'font-size': 11.5, 'font-weight': 700, fill: tone('red').text, class: 'svg-label'
    }, '全量微调部署 100 个任务：每个任务独立保存完整 350 GB'));
    for (let i = 0; i < 4; i++) {
      addDataRect(gStorage, 62 + i * 116, 102, 98, 56, {
        title: i < 3 ? `任务 ${i + 1}` : '… 任务 100', titleSize: 10.5, sub: '350 GB', tone: 'red'
      });
    }
    addActionArrow(gStorage, 514, 130, 614, 130, '× 100 份总计', { tone: 'red' });
    addDataRect(gStorage, 622, 98, 192, 64, {
      title: '35,000 GB (35 TB)', titleSize: 13.5, sub: '磁盘与冷启 I/O 灾难', tone: 'red'
    });

    // 下轨：LoRA × 100
    gStorage.appendChild(svgEl('rect', {
      x: 42, y: 202, width: 796, height: 132, rx: theme.rx + 4,
      fill: theme.cardFill, stroke: tone('green').stroke, 'stroke-width': 1.5
    }));
    gStorage.appendChild(svgEl('text', {
      x: 60, y: 224, 'font-size': 11.5, 'font-weight': 700, fill: tone('green').text, class: 'svg-label'
    }, 'LoRA 部署 100 个任务：1 份共享基座 + 100 份 35 MB 增量权重'));
    addDataRect(gStorage, 62, 240, 128, 74, {
      title: '共享 W₀ ❄️', titleSize: 12, sub: '350 GB (仅 1 份)', tone: 'blue'
    });
    addActionArrow(gStorage, 196, 277, 262, 277, '外挂 100 份', { tone: 'green', flow: true });
    addDataRect(gStorage, 268, 250, 132, 54, {
      title: 'lora_state_dict', titleSize: 10.8, sub: '100 × 35 MB = 3.5 GB', subSize: 9.2,
      stackLayers: 4, stackStep: 4, thicknessLabel: '×100 任务', tone: 'purple'
    });
    addActionArrow(gStorage, 424, 277, 560, 277, '单任务压缩 10,000×', { tone: 'green', flow: true });
    addDataRect(gStorage, 568, 242, 246, 70, {
      title: '353.5 GB (立省 99%)', titleSize: 13.5, sub: '秒级拉取 · 多租户动态热切换', tone: 'green'
    });

    svg.appendChild(gStorage);
    container.appendChild(svg);

    return {
      update(sub) {
        const titles = [
          '① 全量微调 GPT-3 175B：Adam 优化器状态吃掉 ~75% 显存',
          '② LoRA 冻结 W₀：砍掉梯度与 Adam 状态，训练显存直降 3×！',
          '③ 多任务部署存储：单任务 350GB → 35MB（10,000× 压缩）'
        ];
        badge._text.textContent = titles[sub];

        if (sub < 2) {
          gVram.style.opacity = '1';
          gStorage.style.opacity = '0';
          gArrowMid.style.opacity = sub === 1 ? '1' : '0.25';
          gLoraCol.style.opacity = sub === 1 ? '1' : '0.22';
          gLoraCol.style.transform = sub === 1 ? 'translateX(0px)' : 'translateX(-14px)';
        } else {
          gVram.style.opacity = '0';
          gStorage.style.opacity = '1';
        }
      }
    };
  }

  // ---------- STEP 7: GPT-3 175B 实证（Table 5、Table 6、Grassmann 相似度） ----------
  function buildStep7(container) {
    const theme = T();
    const svg = createRootSvg(880, 365);

    const badge = addBadge(svg, 224, 10, 432, 28, '', 'purple');

    // === 视图 0: Table 5 — 固定 18M 预算，适配不同权重组合 (WikiSQL) ===
    const gTab5 = svgEl('g', { class: 'svg-smooth' });
    gTab5.appendChild(svgEl('text', {
      x: 440, y: 58, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700,
      fill: theme.textSub, class: 'svg-label'
    }, 'GPT-3 175B · 固定 18M 参数预算 · WikiSQL 验证准确率 (%)'));

    // 坐标轴 (y: 68% at 286 → 75% at 86, 即每 1% = 28.5px)
    const baseLineY = 286;
    gTab5.appendChild(svgEl('line', { x1: 86, y1: baseLineY, x2: 816, y2: baseLineY, stroke: theme.axisStroke, 'stroke-width': 1.4 }));
    [69, 71, 73, 75].forEach(v => {
      const gy = baseLineY - (v - 68) * 28;
      gTab5.appendChild(svgEl('line', { x1: 86, y1: gy, x2: 816, y2: gy, stroke: theme.axisStroke, 'stroke-width': 0.8, 'stroke-dasharray': '3 4', opacity: 0.6 }));
      gTab5.appendChild(svgEl('text', { x: 78, y: gy + 4, 'text-anchor': 'end', 'font-size': 10, fill: theme.textMuted, class: 'svg-mono' }, `${v}%`));
    });

    const bars5 = [
      { name: 'W_q', sub: 'r=8', val: 70.4, tone: 'neutral' },
      { name: 'W_k', sub: 'r=8', val: 70.0, tone: 'neutral' },
      { name: 'W_v', sub: 'r=8', val: 73.0, tone: 'cyan' },
      { name: 'W_o', sub: 'r=8', val: 73.2, tone: 'cyan' },
      { name: 'W_q, W_k', sub: 'r=4', val: 71.4, tone: 'blue' },
      { name: 'W_q, W_v ★', sub: 'r=4', val: 73.7, tone: 'purple', star: true },
      { name: 'All 4 ★', sub: 'r=2', val: 73.7, tone: 'green', star: true }
    ];
    bars5.forEach((b, i) => {
      const bx = 104 + i * 100;
      const bh = (b.val - 68) * 28;
      const by = baseLineY - bh;
      const tn = tone(b.tone);
      gTab5.appendChild(svgEl('rect', {
        x: bx, y: by, width: 68, height: bh, rx: theme.rx,
        fill: tn.fill, stroke: tn.stroke, 'stroke-width': (b.star ? 2.2 : 1.5) * theme.strokeScale,
        filter: b.star ? theme.shapeFilter : theme.lineFilter
      }));
      gTab5.appendChild(svgEl('text', {
        x: bx + 34, y: by - 7, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 700,
        fill: tn.text, class: 'svg-mono'
      }, `${b.val.toFixed(1)}%`));
      gTab5.appendChild(svgEl('text', {
        x: bx + 34, y: baseLineY + 16, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700,
        fill: b.star ? tn.text : theme.textMain, class: 'svg-mono'
      }, b.name));
      gTab5.appendChild(svgEl('text', {
        x: bx + 34, y: baseLineY + 30, 'text-anchor': 'middle', 'font-size': 9.8,
        fill: theme.textMuted, class: 'svg-mono'
      }, b.sub));
    });
    addBrace(gTab5, 604, 326, 772, 326, 'bottom', '广铺小秩胜出 (MultiNLI 91.7%)', {
      color: tone('green').stroke, textColor: tone('green').text
    });
    svg.appendChild(gTab5);

    // === 视图 1: Table 6 — 最优秩 r 曲线 ({W_q, W_v}) ===
    const gTab6 = svgEl('g', { class: 'svg-smooth' });
    gTab6.appendChild(svgEl('text', {
      x: 440, y: 58, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700,
      fill: theme.textSub, class: 'svg-label'
    }, 'GPT-3 175B · {W_q, W_v} 不同秩 r 的验证准确率（r = 1 即接近饱和）'));

    const xs6 = [150, 290, 430, 570, 710];
    const rLabels = ['r = 1', 'r = 2', 'r = 4', 'r = 8', 'r = 64'];
    const mnliVals = [91.3, 91.4, 91.3, 91.6, 91.4]; // y: 90..92 -> 146..86
    const sqlVals  = [73.4, 73.3, 73.7, 73.8, 73.5]; // y: 72..75 -> 296..206

    // 高亮 r=1 极低秩带
    gTab6.appendChild(svgEl('rect', {
      x: 112, y: 72, width: 76, height: 236, rx: theme.rx + 2,
      fill: tone('amber').fill, opacity: 0.45, stroke: tone('amber').stroke, 'stroke-dasharray': '4 3'
    }));
    gTab6.appendChild(svgEl('text', {
      x: 150, y: 326, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700,
      fill: tone('amber').text, class: 'svg-label'
    }, '极低秩 r=1 已够用!'));

    // 分隔参考线与 x 轴标签
    gTab6.appendChild(svgEl('line', { x1: 96, y1: 186, x2: 774, y2: 186, stroke: theme.axisStroke, 'stroke-dasharray': '4 4' }));
    xs6.forEach((x, idx) => {
      gTab6.appendChild(svgEl('text', {
        x, y: 302, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700,
        fill: theme.textMain, class: 'svg-mono'
      }, rLabels[idx]));
    });

    // MultiNLI 曲线（上）
    const mnliPts = mnliVals.map((v, i) => [xs6[i], 162 - (v - 90.8) * 65]);
    gTab6.appendChild(svgEl('path', {
      d: mnliPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' '),
      fill: 'none', stroke: tone('green').stroke, 'stroke-width': 2.5 * theme.strokeScale, filter: theme.shapeFilter
    }));
    mnliPts.forEach(([px, py], i) => {
      gTab6.appendChild(svgEl('circle', { cx: px, cy: py, r: 5.5, fill: tone('green').solid, stroke: theme.halo, 'stroke-width': 2 }));
      gTab6.appendChild(svgEl('text', { x: px, y: py - 11, 'text-anchor': 'middle', 'font-size': 10.8, 'font-weight': 700, fill: tone('green').text, class: 'svg-mono' }, `${mnliVals[i]}%`));
    });
    addBadge(gTab6, 756, 108, 92, 26, 'MultiNLI', 'green', { fontSize: 10.5 });

    // WikiSQL 曲线（下）
    const sqlPts = sqlVals.map((v, i) => [xs6[i], 272 - (v - 72.8) * 52]);
    gTab6.appendChild(svgEl('path', {
      d: sqlPts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' '),
      fill: 'none', stroke: tone('blue').stroke, 'stroke-width': 2.5 * theme.strokeScale, filter: theme.shapeFilter
    }));
    sqlPts.forEach(([px, py], i) => {
      gTab6.appendChild(svgEl('circle', { cx: px, cy: py, r: 5.5, fill: tone('blue').solid, stroke: theme.halo, 'stroke-width': 2 }));
      gTab6.appendChild(svgEl('text', { x: px, y: py - 11, 'text-anchor': 'middle', 'font-size': 10.8, 'font-weight': 700, fill: tone('blue').text, class: 'svg-mono' }, `${sqlVals[i]}%`));
    });
    addBadge(gTab6, 756, 224, 92, 26, 'WikiSQL', 'blue', { fontSize: 10.5 });
    svg.appendChild(gTab6);

    // === 视图 2: Grassmann 子空间相似度 φ(A_{r=8}, A_{r=64}, i, j) ===
    const gGrass = svgEl('g', { class: 'svg-smooth' });
    gGrass.appendChild(svgEl('text', {
      x: 230, y: 66, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700,
      fill: tone('purple').text, class: 'svg-mono'
    }, '子空间相似度 φ(A_{r=8}, A_{r=64}, i, j)'));

    const heat = [
      [0.62, 0.56, 0.44, 0.34, 0.25, 0.18],
      [0.48, 0.44, 0.36, 0.28, 0.20, 0.14],
      [0.36, 0.32, 0.28, 0.22, 0.16, 0.11],
      [0.26, 0.23, 0.20, 0.16, 0.12, 0.08],
      [0.18, 0.16, 0.14, 0.11, 0.08, 0.06],
      [0.12, 0.10, 0.09, 0.07, 0.06, 0.04]
    ];
    const cellSz = 36;
    const gx0 = 122, gy0 = 96;
    for (let i = 0; i < 6; i++) {
      gGrass.appendChild(svgEl('text', { x: gx0 - 12, y: gy0 + i * cellSz + 22, 'text-anchor': 'end', 'font-size': 10, fill: theme.textSub, class: 'svg-mono' }, `i=${i + 1}`));
      gGrass.appendChild(svgEl('text', { x: gx0 + i * cellSz + 18, y: gy0 - 8, 'text-anchor': 'middle', 'font-size': 10, fill: theme.textSub, class: 'svg-mono' }, `j=${i + 1}`));
      for (let j = 0; j < 6; j++) {
        const val = heat[i][j];
        const isTop = i === 0 && j === 0;
        gGrass.appendChild(svgEl('rect', {
          x: gx0 + j * cellSz, y: gy0 + i * cellSz, width: cellSz - 2, height: cellSz - 2, rx: 3,
          fill: tone('purple').solid, opacity: (0.12 + val * 1.25).toFixed(2),
          stroke: isTop ? tone('amber').stroke : theme.cellBorder, 'stroke-width': isTop ? 2.2 : 1
        }));
        if (isTop || (i === 5 && j === 5)) {
          gGrass.appendChild(svgEl('text', {
            x: gx0 + j * cellSz + 17, y: gy0 + i * cellSz + 22, 'text-anchor': 'middle',
            'font-size': 9.8, 'font-weight': 700, fill: isTop ? '#ffffff' : theme.textMuted, class: 'svg-mono'
          }, isTop ? '>0.5' : '≈0'));
        }
      }
    }
    addBrace(gGrass, gx0, gy0 + 6 * cellSz + 8, gx0 + 6 * cellSz, gy0 + 6 * cellSz + 8, 'bottom', 'r=64 奇异方向索引 j');
    addBrace(gGrass, gx0 - 34, gy0, gx0 - 34, gy0 + 6 * cellSz, 'left', 'r=8\n索引 i');

    addActionArrow(gGrass, 356, 204, 444, 204, 'SVD 奇异方向比对', { tone: 'purple', flow: true });

    addDataRect(gGrass, 452, 96, 384, 96, {
      title: '① 左上角 Top-1 高度重合 (φ > 0.5)',
      titleSize: 12.2,
      sub: 'r=8 与 r=64 学到的最核心任务方向高度一致\n直接印证下游适应增量具有极低内在秩',
      subSize: 10.4,
      tone: 'green'
    });
    addDataRect(gGrass, 452, 214, 384, 96, {
      title: '② 右下角长尾趋近随机正交 (φ ≈ 0)',
      titleSize: 12.2,
      sub: '高秩 r=64 多出的大量维度主要承载随机噪声\n盲目提高秩 r 无法带来额外下游增益',
      subSize: 10.4,
      tone: 'amber'
    });
    svg.appendChild(gGrass);

    container.appendChild(svg);

    return {
      update(sub) {
        const titles = [
          '① Table 5：固定 18M 预算，适配 W_q + W_v (r=4) 显著胜出',
          '② Table 6：适配 {W_q, W_v} 时极低秩 r=1 即近乎饱和',
          '③ Fig.3 Grassmann 相似度：r=8 与 r=64 共享 Top 奇异方向'
        ];
        badge._text.textContent = titles[sub];
        gTab5.style.opacity = sub === 0 ? '1' : '0';
        gTab6.style.opacity = sub === 1 ? '1' : '0';
        gGrass.style.opacity = sub === 2 ? '1' : '0';
      }
    };
  }

  // ---------- STEP 8: 理论洞察 — ΔW 对 W₀ 潜藏任务方向的 21.5× 放大 ----------
  function buildStep8(container) {
    const theme = T();
    const svg = createRootSvg(880, 365);

    const badge = addBadge(svg, 210, 10, 460, 28, '', 'purple');

    // 左主区：W_q 奇异值谱 (x=64..566, 基线 y=296)
    const baseY = 296;
    svg.appendChild(svgEl('text', {
      x: 312, y: 56, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700,
      fill: theme.textSub, class: 'svg-label'
    }, '预训练权重 W_q (GPT-3 Layer 48) 的奇异方向能量谱'));

    svg.appendChild(svgEl('line', { x1: 60, y1: baseY, x2: 564, y2: baseY, stroke: theme.axisStroke, 'stroke-width': 1.5 }));
    svg.appendChild(svgEl('text', { x: 312, y: 344, 'text-anchor': 'middle', 'font-size': 10.5, fill: theme.textMuted, class: 'svg-label' }, '奇异方向排序（左：通用语言主干 Top 方向  →  右：潜藏细粒度任务方向）'));

    // Top-4 通用语言高能量柱
    const topHeights = [166, 144, 124, 106];
    topHeights.forEach((h, i) => {
      svg.appendChild(svgEl('rect', {
        x: 76 + i * 32, y: baseY - h, width: 24, height: h, rx: theme.rx,
        fill: tone('neutral').fill, stroke: tone('neutral').stroke, 'stroke-width': 1.4
      }));
    });
    addBrace(svg, 76, 114, 196, 114, 'top', 'Top-4 通用主干 (范数 21.67)', {
      color: tone('neutral').stroke, textColor: tone('neutral').text, fontSize: 10
    });

    // 中部衰减谱柱
    const midHeights = [82, 62, 48, 36, 28, 22, 17];
    midHeights.forEach((h, i) => {
      svg.appendChild(svgEl('rect', {
        x: 214 + i * 28, y: baseY - h, width: 20, height: h, rx: 2,
        fill: theme.stackFill, stroke: theme.stackStroke, 'stroke-width': 1
      }));
    });

    // 关键任务子空间位置 (x=426)
    // 底层微弱预训练基座投影 (0.32 -> 14px 高)
    svg.appendChild(svgEl('rect', {
      x: 424, y: baseY - 14, width: 42, height: 14, rx: 2,
      fill: tone('amber').solid, stroke: tone('amber').stroke, 'stroke-width': 1.4
    }));
    svg.appendChild(svgEl('text', {
      x: 445, y: baseY + 16, 'text-anchor': 'middle', 'font-size': 10, 'font-weight': 700,
      fill: tone('amber').text, class: 'svg-mono'
    }, 'ΔW 子空间'));

    // 放大后的 LoRA 脉冲柱（sub=0 隐藏，sub=1/2 强劲拉伸至 168px！）
    const gAmpBar = svgEl('g', { class: 'svg-smooth' });
    gAmpBar.appendChild(svgEl('rect', {
      x: 424, y: baseY - 178, width: 42, height: 162, rx: theme.rx,
      fill: tone('purple').fill, stroke: tone('purple').stroke,
      'stroke-width': 2.1 * theme.strokeScale, filter: theme.shapeFilter
    }));
    gAmpBar.appendChild(svgEl('text', {
      x: 445, y: baseY - 186, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700,
      fill: tone('purple').text, class: 'svg-mono'
    }, '‖ΔW‖ = 6.91'));
    addActionArrow(gAmpBar, 496, baseY - 16, 496, baseY - 172, '21.5× 放大!', {
      tone: 'green', flow: true, dx: 34, dy: 4, fontSize: 11
    });
    svg.appendChild(gAmpBar);

    // 标示微弱原投影 0.32（sub=0 清晰展示）
    const gTinyNote = svgEl('g', { class: 'svg-smooth' });
    addCurvedActionArrow(gTinyNote, 'M 445 242 L 445 276', 445, 232, 'W_q 投影仅 0.32 (但为随机 16×)', {
      tone: 'amber', fontSize: 10
    });
    svg.appendChild(gTinyNote);

    // 尾部更小奇异值
    [11, 8, 6].forEach((h, i) => {
      svg.appendChild(svgEl('rect', {
        x: 482 + i * 24, y: baseY - h, width: 16, height: h, rx: 2,
        fill: theme.stackFill, stroke: theme.stackStroke, 'stroke-width': 0.9, opacity: 0.6
      }));
    });

    // 右侧对照卡 1（sub=0, 1）：Table 7 Frobenius 范数实测表
    const gTab7 = svgEl('g', { class: 'svg-smooth' });
    gTab7.appendChild(svgEl('rect', {
      x: 594, y: 66, width: 256, height: 242, rx: theme.rx + 4,
      fill: theme.cardFill, stroke: tone('blue').stroke, 'stroke-width': 1.4
    }));
    gTab7.appendChild(svgEl('text', {
      x: 722, y: 90, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700,
      fill: tone('blue').text, class: 'svg-mono'
    }, 'Table 7 · Frobenius 范数对比'));

    const metrics = [
      { label: '随机子空间投影', val: '0.02', tone: 'neutral', y: 106 },
      { label: 'Uᵀ W_q Vᵀ (ΔW方向)', val: '0.32', tone: 'amber', y: 152 },
      { label: '‖ΔW_q‖_F (r=4)', val: '6.91', tone: 'purple', y: 198 },
      { label: 'W_q Top-4 通用方向', val: '21.67', tone: 'blue', y: 244 }
    ];
    metrics.forEach(m => {
      addDataRect(gTab7, 610, m.y, 224, 36, {
        title: `${m.label} :  ${m.val}`, titleSize: 10.8, tone: m.tone
      });
    });
    svg.appendChild(gTab7);

    // 右侧对照卡 2（sub=2）：r=4 聚焦放大 vs r=64 分散
    const gCompareR = svgEl('g', { class: 'svg-smooth' });
    gCompareR.appendChild(svgEl('rect', {
      x: 594, y: 66, width: 256, height: 242, rx: theme.rx + 4,
      fill: theme.cardFill, stroke: tone('green').stroke, 'stroke-width': 1.5
    }));
    gCompareR.appendChild(svgEl('text', {
      x: 722, y: 90, 'text-anchor': 'middle', 'font-size': 11.5, 'font-weight': 700,
      fill: tone('green').text, class: 'svg-label'
    }, '不同秩的放大聚焦度对比'));

    addDataRect(gCompareR, 612, 108, 220, 82, {
      title: 'r = 4  →  21.5× 精准放大', titleSize: 12,
      sub: '能量集中撬动 4 个核心任务特征方向\n不干扰 Top 通用语言主干', subSize: 9.8,
      tone: 'green'
    });
    addDataRect(gCompareR, 612, 206, 220, 82, {
      title: 'r = 64  →  仅 ~2× 分散', titleSize: 12,
      sub: '更新能量摊薄到 64 个方向，混入大量\n无关噪声，放大效率显著下降', subSize: 9.8,
      tone: 'amber'
    });
    svg.appendChild(gCompareR);

    container.appendChild(svg);

    return {
      update(sub) {
        const titles = [
          '① 预训练 W_q 谱：通用主干高达 21.67，任务子方向微弱潜藏 (0.32)',
          '② LoRA 核心机制：避开 Top 主干，把潜藏任务方向猛烈放大 21.5×！',
          '③ 小秩聚焦优势：r=4 实现 21.5× 精准放大，远胜 r=64 的 ~2× 分散'
        ];
        badge._text.textContent = titles[sub];

        if (sub === 0) {
          gAmpBar.style.opacity = '0';
          gAmpBar.style.transform = 'translateY(32px)';
          gTinyNote.style.opacity = '1';
          gTab7.style.opacity = '1';
          gCompareR.style.opacity = '0';
        } else if (sub === 1) {
          gAmpBar.style.opacity = '1';
          gAmpBar.style.transform = 'translateY(0px)';
          gTinyNote.style.opacity = '0';
          gTab7.style.opacity = '1';
          gCompareR.style.opacity = '0';
        } else {
          gAmpBar.style.opacity = '1';
          gAmpBar.style.transform = 'translateY(0px)';
          gTinyNote.style.opacity = '0';
          gTab7.style.opacity = '0';
          gCompareR.style.opacity = '1';
        }
      }
    };
  }

  const SCENE_BUILDERS = [
    buildStep1, buildStep2, buildStep3, buildStep4,
    buildStep5, buildStep6, buildStep7, buildStep8
  ];

  // ==========================================================================
  // 双主题切换控制（严格保留当前步骤与子阶段进度）
  // ==========================================================================
  function syncThemeButtons() {
    if (!elThemeSwitch) return;
    elThemeSwitch.querySelectorAll('.theme-opt').forEach(btn => {
      const active = btn.getAttribute('data-theme-target') === currentTheme;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function applyTheme(themeName, persist = true) {
    if (themeName !== 'neon' && themeName !== 'whiteboard') return;
    currentTheme = themeName;
    document.documentElement.setAttribute('data-theme', themeName);
    if (persist) {
      try { localStorage.setItem(THEME_STORAGE_KEY, themeName); } catch (e) {}
    }
    syncThemeButtons();
    elStageCanvas.innerHTML = '';
    sceneHandle = SCENE_BUILDERS[currentStep](elStageCanvas);
    if (sceneHandle && typeof sceneHandle.update === 'function') {
      sceneHandle.update(currentSub);
    }
  }

  if (elThemeSwitch) {
    elThemeSwitch.querySelectorAll('.theme-opt').forEach(btn => {
      btn.onclick = () => applyTheme(btn.getAttribute('data-theme-target'), true);
    });
  }

  // ==========================================================================
  // 交互控制与四维同步渲染（论文原文 + 官方源码 + 动态画布 + 数学公式）
  // ==========================================================================
  function stopAutoPlay() {
    if (autoPlayTimer) { clearInterval(autoPlayTimer); autoPlayTimer = null; }
    if (replayTimer)   { clearTimeout(replayTimer);    replayTimer = null; }
    btnAutoPlay.classList.remove('active');
    btnAutoPlay.textContent = '▶ 自动';
  }

  function startAutoPlay() {
    stopAutoPlay();
    btnAutoPlay.classList.add('active');
    btnAutoPlay.textContent = '❚❚ 暂停';
    autoPlayTimer = setInterval(() => {
      const step = window.GUIDE_STEPS[currentStep];
      if (currentSub + 1 < step.substeps.length) {
        setSubstep(currentSub + 1);
      } else if (currentStep + 1 < window.GUIDE_STEPS.length) {
        goToStep(currentStep + 1, true);
      } else {
        stopAutoPlay();
      }
    }, 2600);
  }

  function renderStepNav() {
    elStepNav.innerHTML = '';
    window.GUIDE_STEPS.forEach((st, idx) => {
      const btn = document.createElement('button');
      btn.className = 'step-tab' + (idx === currentStep ? ' active' : '');
      btn.innerHTML = `
        <span class="num">${idx + 1}</span>
        <span>${st.shortTitle}</span>
        <span class="lvl-dot lvl-${st.level}" title="${st.levelLabel}"></span>
      `;
      btn.onclick = () => { stopAutoPlay(); goToStep(idx); };
      elStepNav.appendChild(btn);
    });
  }

  function renderPaper(step, subIdx) {
    elPaperSectionBadge.textContent = step.paperSection;
    elPaperSectionLink.href = step.paperUrl || window.LORA_META.paperPdfUrl;
    elAbsPill.textContent = step.levelLabel;
    elAbsPill.className = `abstraction-pill ${step.level}`;

    elPaperQuote.innerHTML = step.paperQuote
      .map(seg => {
        const active = Array.isArray(seg.subs) && seg.subs.includes(subIdx);
        return `<span class="q-seg${active ? ' active' : ''}">${escapeHtml(seg.text)}</span>`;
      })
      .join('');

    elPaperNote.innerHTML = step.paperNote;
  }

  function renderCode(step, activeLines) {
    elCodeTitle.textContent = step.codeTitle;
    elCodeRange.textContent = step.lineRange;
    elRepoFileLink.href = step.repoUrl || window.LORA_META.repoUrl;

    const activeSet = new Set(activeLines || []);
    elCodeContainer.innerHTML = `<div class="code-lines">${step.codeLines
      .map(item => {
        const cls = activeSet.size === 0
          ? 'code-line'
          : (activeSet.has(item.ln) ? 'code-line sub-active' : 'code-line dimmed');
        return `<div class="${cls}"><span class="code-ln">${item.ln}</span><span class="code-text">${highlightPython(item.text)}</span></div>`;
      })
      .join('')}</div>`;

    elCodeCallout.innerHTML = step.codeCallout;
  }

  function renderSubstepTabs(step) {
    elSubTabs.innerHTML = '';
    step.substeps.forEach((sub, idx) => {
      const btn = document.createElement('button');
      btn.className = 'substep-btn' + (idx === currentSub ? ' active' : '');
      btn.textContent = sub.label;
      btn.onclick = () => { stopAutoPlay(); setSubstep(idx); };
      elSubTabs.appendChild(btn);
    });
  }

  function typesetMath() {
    if (window.MathJax && typeof window.MathJax.typesetPromise === 'function') {
      const targets = [elMathContent, elExplainContent, elPaperNote, elCodeCallout];
      window.MathJax.typesetClear && window.MathJax.typesetClear(targets);
      window.MathJax.typesetPromise(targets).catch(() => {});
    }
  }

  function setSubstep(subIdx) {
    const step = window.GUIDE_STEPS[currentStep];
    currentSub = Math.max(0, Math.min(subIdx, step.substeps.length - 1));
    const sub = step.substeps[currentSub];

    Array.from(elSubTabs.children).forEach((btn, i) => {
      btn.classList.toggle('active', i === currentSub);
    });

    renderPaper(step, currentSub);
    renderCode(step, sub.activeLines);
    elSubCaption.innerHTML = sub.caption;

    if (sceneHandle && typeof sceneHandle.update === 'function') {
      sceneHandle.update(currentSub);
    }

    if (window.MathJax && typeof window.MathJax.typesetPromise === 'function') {
      window.MathJax.typesetPromise([elPaperNote, elCodeCallout]).catch(() => {});
    }
  }

  function goToStep(stepIdx, keepAuto = false) {
    if (!keepAuto) stopAutoPlay();
    currentStep = Math.max(0, Math.min(stepIdx, window.GUIDE_STEPS.length - 1));
    currentSub = 0;
    const step = window.GUIDE_STEPS[currentStep];

    renderStepNav();
    const activeTab = elStepNav.children[currentStep];
    if (activeTab && activeTab.scrollIntoView) {
      activeTab.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }

    elStepIndexTag.textContent = `${String(currentStep + 1).padStart(2, '0')} / ${String(window.GUIDE_STEPS.length).padStart(2, '0')}`;
    elStepTitle.textContent = step.title;
    btnPrev.disabled = currentStep === 0;
    btnNext.disabled = currentStep === window.GUIDE_STEPS.length - 1;

    renderSubstepTabs(step);
    elMathContent.innerHTML = step.latex;
    elExplainContent.innerHTML = step.explain;

    elStageCanvas.innerHTML = '';
    sceneHandle = SCENE_BUILDERS[currentStep](elStageCanvas);

    setSubstep(0);
    typesetMath();
  }

  function replayCurrentStep() {
    stopAutoPlay();
    const step = window.GUIDE_STEPS[currentStep];
    if (step.substeps.length <= 1) { setSubstep(0); return; }
    setSubstep(0);
    let idx = 1;
    const tick = () => {
      if (idx < step.substeps.length) {
        setSubstep(idx);
        idx++;
        replayTimer = setTimeout(tick, 1450);
      } else {
        replayTimer = null;
      }
    };
    replayTimer = setTimeout(tick, 950);
  }

  btnPrev.onclick = () => goToStep(currentStep - 1);
  btnNext.onclick = () => goToStep(currentStep + 1);
  btnReplay.onclick = () => replayCurrentStep();
  btnAutoPlay.onclick = () => {
    if (autoPlayTimer) stopAutoPlay();
    else startAutoPlay();
  };

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); goToStep(currentStep + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); goToStep(currentStep - 1); }
    else if (e.key === ' ') {
      e.preventDefault();
      stopAutoPlay();
      const step = window.GUIDE_STEPS[currentStep];
      setSubstep((currentSub + 1) % step.substeps.length);
    }
    else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); replayCurrentStep(); }
    else if (e.key === 't' || e.key === 'T') {
      e.preventDefault();
      applyTheme(currentTheme === 'neon' ? 'whiteboard' : 'neon', true);
    }
    else if (e.key >= '1' && e.key <= '8') { goToStep(parseInt(e.key, 10) - 1); }
  });

  const mjScript = document.getElementById('MathJax-script');
  if (mjScript) {
    mjScript.addEventListener('load', () => {
      if (window.MathJax && window.MathJax.startup && window.MathJax.startup.promise) {
        window.MathJax.startup.promise.then(typesetMath);
      } else {
        typesetMath();
      }
    });
  }

  // 支持 URL 查询参数深链 (?step=2&sub=2&theme=whiteboard)
  (function initFromQuery() {
    try {
      const params = new URLSearchParams(window.location.search);
      const tParam = params.get('theme');
      if (tParam === 'neon' || tParam === 'whiteboard') {
        currentTheme = tParam;
        document.documentElement.setAttribute('data-theme', tParam);
      }
      syncThemeButtons();
      const sParam = parseInt(params.get('step') || '1', 10);
      const initStep = Number.isFinite(sParam) ? Math.max(0, Math.min(sParam - 1, window.GUIDE_STEPS.length - 1)) : 0;
      goToStep(initStep);
      const subParam = parseInt(params.get('sub') || '1', 10);
      if (Number.isFinite(subParam) && subParam > 1) {
        setSubstep(subParam - 1);
      }
    } catch (e) {
      syncThemeButtons();
      goToStep(0);
    }
  })();
})();
