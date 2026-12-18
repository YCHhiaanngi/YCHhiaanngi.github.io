/**
 * Portal Configuration Loader & Lightweight Spec-Compliant TOML Parser
 *
 * Loads ./config.toml at runtime on static hosting (GitHub Pages / local HTTP),
 * and gracefully falls back to embedded defaults when opened over file://.
 */

export const DEFAULT_PORTAL_CONFIG = {
  site: {
    title: 'YCHhiaanngi 个人站点',
    brand: 'YCHhiaanngi',
  },
  home: {
    title: '主页',
    subtitle: '编辑推荐',
    more: {
      label: '查看更多',
      href: '',
    },
  },
  picks: [
    {
      title: 'LoRA 论文精读与官方复现图解',
      tag: 'Paper Guide',
      accent: 'cyan',
      description:
        '结合 arXiv:2106.09685 原文与 microsoft/LoRA 官方源码，以 8 步双同步面板拆解低秩适配的张量维度与零延迟合并原理。',
      meta: 'arXiv:2106.09685 · 8 Steps',
      action: '进入图解',
      href: './animations/guide/LoRA/index.html',
    },
    {
      title: '现代 LLM 张量形状与数据流图解',
      tag: 'Code Review',
      accent: 'violet',
      description:
        '逐行对照 nanoGPT-modern 核心 model.py，可视化 RoPE、GQA、SwiGLU 与残差流在每一步的张量演化。',
      meta: 'model.py · 10 Steps',
      action: '进入图解',
      href: './animations/code-review/nanoGPT-modern/index.html',
    },
  ],
  about: {
    title: '关于我',
    avatar: '',
    affiliation_primary: 'SUSTech · Undergraduate',
    affiliation_secondary: 'CSE.',
    profile: [],
    resume: {
      label: '完整简历',
      href: '',
    },
  },
  friends: {
    title: '友情链接',
    items: [
      {
        title: 'GitHub · YCHhiaanngi',
        subtitle: '开源项目与本站源码仓库',
        href: 'https://github.com/YCHhiaanngi',
      },
    ],
  },
};

/* ============================================================================
   TOML Parser (tables, [[array-of-tables]], strings, multiline strings,
   arrays, booleans, numbers, inline comments)
   ============================================================================ */

export function parseTOML(source) {
  const input = String(source || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const len = input.length;
  let pos = 0;

  const root = {};
  let current = root;

  function peek(offset = 0) {
    return input[pos + offset];
  }

  function skipHorizontalSpace() {
    while (pos < len && (input[pos] === ' ' || input[pos] === '\t')) {
      pos++;
    }
  }

  function skipWhitespaceAndComments() {
    while (pos < len) {
      const ch = input[pos];
      if (ch === ' ' || ch === '\t' || ch === '\n') {
        pos++;
      } else if (ch === '#') {
        while (pos < len && input[pos] !== '\n') pos++;
      } else {
        break;
      }
    }
  }

  function skipToEndOfLine() {
    skipHorizontalSpace();
    if (input[pos] === '#') {
      while (pos < len && input[pos] !== '\n') pos++;
    }
    if (input[pos] === '\n') pos++;
  }

  function parseBasicString(multiline) {
    if (multiline) {
      pos += 3;
      if (input[pos] === '\n') pos++;
    } else {
      pos += 1;
    }
    let out = '';
    while (pos < len) {
      if (multiline && input.startsWith('"""', pos)) {
        pos += 3;
        return out;
      }
      if (!multiline && input[pos] === '"') {
        pos += 1;
        return out;
      }
      if (input[pos] === '\\') {
        pos++;
        const esc = input[pos];
        if (multiline && (esc === '\n' || esc === ' ' || esc === '\t')) {
          while (pos < len && (input[pos] === ' ' || input[pos] === '\t' || input[pos] === '\n')) {
            pos++;
          }
          continue;
        }
        pos++;
        switch (esc) {
          case 'b': out += '\b'; break;
          case 't': out += '\t'; break;
          case 'n': out += '\n'; break;
          case 'f': out += '\f'; break;
          case 'r': out += '\r'; break;
          case '"': out += '"'; break;
          case '\\': out += '\\'; break;
          case 'u': {
            const hex = input.slice(pos, pos + 4);
            pos += 4;
            out += String.fromCharCode(parseInt(hex, 16));
            break;
          }
          case 'U': {
            const hex = input.slice(pos, pos + 8);
            pos += 8;
            out += String.fromCodePoint(parseInt(hex, 16));
            break;
          }
          default:
            out += esc || '';
        }
      } else {
        out += input[pos++];
      }
    }
    return out;
  }

  function parseLiteralString(multiline) {
    if (multiline) {
      pos += 3;
      if (input[pos] === '\n') pos++;
    } else {
      pos += 1;
    }
    let out = '';
    while (pos < len) {
      if (multiline && input.startsWith("'''", pos)) {
        pos += 3;
        return out;
      }
      if (!multiline && input[pos] === "'") {
        pos += 1;
        return out;
      }
      out += input[pos++];
    }
    return out;
  }

  function parseKeySegment() {
    skipHorizontalSpace();
    if (input[pos] === '"') return parseBasicString(false);
    if (input[pos] === "'") return parseLiteralString(false);
    const start = pos;
    while (pos < len && /[A-Za-z0-9_-]/.test(input[pos])) {
      pos++;
    }
    return input.slice(start, pos);
  }

  function parseKeyPath() {
    const segments = [];
    while (pos < len) {
      const seg = parseKeySegment();
      if (!seg) break;
      segments.push(seg);
      skipHorizontalSpace();
      if (input[pos] === '.') {
        pos++;
      } else {
        break;
      }
    }
    return segments;
  }

  function parseArray() {
    pos++; // skip '['
    const arr = [];
    while (pos < len) {
      skipWhitespaceAndComments();
      if (input[pos] === ']') {
        pos++;
        return arr;
      }
      arr.push(parseValue());
      skipWhitespaceAndComments();
      if (input[pos] === ',') {
        pos++;
      } else if (input[pos] === ']') {
        pos++;
        return arr;
      } else {
        break;
      }
    }
    return arr;
  }

  function parseInlineTable() {
    pos++; // skip '{'
    const obj = {};
    while (pos < len) {
      skipHorizontalSpace();
      if (input[pos] === '}') {
        pos++;
        return obj;
      }
      const keyPath = parseKeyPath();
      skipHorizontalSpace();
      if (input[pos] === '=') pos++;
      skipHorizontalSpace();
      const val = parseValue();
      setNestedValue(obj, keyPath, val);
      skipHorizontalSpace();
      if (input[pos] === ',') {
        pos++;
      } else if (input[pos] === '}') {
        pos++;
        return obj;
      } else {
        break;
      }
    }
    return obj;
  }

  function parseValue() {
    skipHorizontalSpace();
    if (input.startsWith('"""', pos)) return parseBasicString(true);
    if (input.startsWith("'''", pos)) return parseLiteralString(true);
    if (input[pos] === '"') return parseBasicString(false);
    if (input[pos] === "'") return parseLiteralString(false);
    if (input[pos] === '[') return parseArray();
    if (input[pos] === '{') return parseInlineTable();

    const start = pos;
    while (pos < len && !/[\n,#}\]]/.test(input[pos])) {
      pos++;
    }
    const raw = input.slice(start, pos).trim();
    if (raw === 'true') return true;
    if (raw === 'false') return false;
    if (/^[+-]?\d[\d_]*(\.\d[\d_]*)?([eE][+-]?\d[\d_]*)?$/.test(raw)) {
      const cleaned = raw.replace(/_/g, '');
      const num = Number(cleaned);
      if (!Number.isNaN(num)) return num;
    }
    return raw;
  }

  function ensureObject(target, key) {
    if (Array.isArray(target[key])) {
      return target[key][target[key].length - 1];
    }
    if (!target[key] || typeof target[key] !== 'object') {
      target[key] = {};
    }
    return target[key];
  }

  function setNestedValue(target, path, value) {
    if (!path.length) return;
    let node = target;
    for (let i = 0; i < path.length - 1; i++) {
      node = ensureObject(node, path[i]);
    }
    node[path[path.length - 1]] = value;
  }

  function resolveTable(path, isArrayTable) {
    let node = root;
    for (let i = 0; i < path.length - 1; i++) {
      node = ensureObject(node, path[i]);
    }
    const last = path[path.length - 1];
    if (isArrayTable) {
      if (!Array.isArray(node[last])) {
        node[last] = [];
      }
      const item = {};
      node[last].push(item);
      return item;
    }
    return ensureObject(node, last);
  }

  while (pos < len) {
    skipWhitespaceAndComments();
    if (pos >= len) break;

    if (input[pos] === '[') {
      const isArrayTable = peek(1) === '[';
      pos += isArrayTable ? 2 : 1;
      const keyPath = parseKeyPath();
      skipHorizontalSpace();
      if (isArrayTable && input.startsWith(']]', pos)) {
        pos += 2;
      } else if (!isArrayTable && input[pos] === ']') {
        pos += 1;
      }
      if (keyPath.length) {
        current = resolveTable(keyPath, isArrayTable);
      }
      skipToEndOfLine();
      continue;
    }

    const keyPath = parseKeyPath();
    skipHorizontalSpace();
    if (input[pos] === '=') {
      pos++;
      const val = parseValue();
      setNestedValue(current, keyPath, val);
    }
    skipToEndOfLine();
  }

  return root;
}

/* ============================================================================
   Config Normalization & Loading
   ============================================================================ */

function isSafeUrl(url) {
  if (typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('#') || trimmed.startsWith('/') || trimmed.startsWith('./') || trimmed.startsWith('../')) {
    return true;
  }
  try {
    const parsed = new URL(trimmed, window.location.href);
    return ['http:', 'https:', 'mailto:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}

function isExternalUrl(url) {
  return typeof url === 'string' && /^https?:\/\//i.test(url.trim());
}

function mergePortalConfig(parsed) {
  const base = DEFAULT_PORTAL_CONFIG;
  const site = { ...base.site, ...(parsed.site || {}) };
  const homeRaw = parsed.home || {};
  const home = {
    title: homeRaw.title || base.home.title,
    subtitle: homeRaw.subtitle ?? base.home.subtitle,
    more: {
      label: homeRaw.more?.label || base.home.more.label,
      href: typeof homeRaw.more?.href === 'string' ? homeRaw.more.href.trim() : base.home.more.href,
    },
  };

  // Support both top-level [[picks]] and [[home.picks]]
  const rawPicks = Array.isArray(parsed.picks)
    ? parsed.picks
    : Array.isArray(homeRaw.picks)
      ? homeRaw.picks
      : base.picks;

  const picks = rawPicks
    .filter((item) => item && typeof item === 'object' && item.title)
    .map((item) => ({
      title: String(item.title),
      tag: item.tag ? String(item.tag) : '',
      accent: ['cyan', 'violet', 'gold', 'emerald'].includes(item.accent) ? item.accent : 'cyan',
      description: item.description ? String(item.description) : '',
      meta: item.meta ? String(item.meta) : '',
      action: item.action ? String(item.action) : '查看详情',
      href: typeof item.href === 'string' ? item.href.trim() : '',
      cover: typeof item.cover === 'string' ? item.cover.trim() : '',
      external: typeof item.external === 'boolean' ? item.external : isExternalUrl(item.href),
    }));

  const aboutRaw = parsed.about || {};
  let profile = [];
  if (Array.isArray(aboutRaw.profile)) {
    profile = aboutRaw.profile.map((p) => String(p).trim()).filter(Boolean);
  } else if (typeof aboutRaw.profile === 'string' && aboutRaw.profile.trim()) {
    profile = aboutRaw.profile
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
  }

  const about = {
    title: aboutRaw.title || base.about.title,
    avatar: typeof aboutRaw.avatar === 'string' ? aboutRaw.avatar.trim() : base.about.avatar,
    affiliation_primary:
      aboutRaw.affiliation_primary ?? base.about.affiliation_primary,
    affiliation_secondary:
      aboutRaw.affiliation_secondary ?? base.about.affiliation_secondary,
    profile,
    resume: {
      label: aboutRaw.resume?.label || base.about.resume.label,
      href: typeof aboutRaw.resume?.href === 'string' ? aboutRaw.resume.href.trim() : base.about.resume.href,
    },
  };

  // Support [[friends.items]] or top-level [[friends]]
  const friendsSection = Array.isArray(parsed.friends) ? {} : (parsed.friends || {});
  const rawFriends = Array.isArray(parsed.friends)
    ? parsed.friends
    : Array.isArray(friendsSection.items)
      ? friendsSection.items
      : base.friends.items;

  const friends = {
    title: friendsSection.title || base.friends.title,
    items: rawFriends
      .filter((item) => item && typeof item === 'object' && item.title)
      .map((item) => ({
        title: String(item.title),
        subtitle: item.subtitle ? String(item.subtitle) : '',
        href: typeof item.href === 'string' ? item.href.trim() : '',
      })),
  };

  return { site, home, picks, about, friends };
}

export async function loadPortalConfig(configUrl = './config.toml') {
  try {
    const res = await fetch(configUrl, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    if (!text.trim()) return DEFAULT_PORTAL_CONFIG;
    return mergePortalConfig(parseTOML(text));
  } catch (err) {
    console.warn('[Portal] Falling back to embedded config:', err?.message || err);
    return DEFAULT_PORTAL_CONFIG;
  }
}

/* ============================================================================
   DOM Rendering Helpers
   ============================================================================ */

let toastTimer = null;

function showPortalToast(message) {
  let toast = document.getElementById('portalToast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'portalToast';
    toast.className = 'portal-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    document.body.appendChild(toast);
  }
  toast.textContent = message;
  toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.remove('is-visible');
  }, 2600);
}

function configureCornerAction(anchorEl, { label, href, emptyHint }) {
  if (!anchorEl) return;
  const textEl = anchorEl.querySelector('.corner-action-label');
  if (textEl) textEl.textContent = label;

  if (isSafeUrl(href)) {
    anchorEl.href = href;
    anchorEl.dataset.configured = 'true';
    if (isExternalUrl(href)) {
      anchorEl.target = '_blank';
      anchorEl.rel = 'noopener noreferrer';
    } else {
      anchorEl.removeAttribute('target');
      anchorEl.removeAttribute('rel');
    }
  } else {
    anchorEl.href = '#';
    anchorEl.dataset.configured = 'false';
    anchorEl.removeAttribute('target');
    anchorEl.removeAttribute('rel');
  }

  anchorEl.onclick = (e) => {
    if (anchorEl.dataset.configured !== 'true') {
      e.preventDefault();
      showPortalToast(emptyHint);
    }
  };
}

export function renderPortalFromConfig(config) {
  // Home section header
  const homeTitleEl = document.getElementById('homeTitle');
  const homeSubEl = document.getElementById('homeSubtitle');
  if (homeTitleEl) homeTitleEl.textContent = config.home.title;
  if (homeSubEl) homeSubEl.textContent = config.home.subtitle || '编辑推荐';

  // Editor's Picks grid (2~4 items evenly distributed horizontally)
  const picksGrid = document.getElementById('picksGrid');
  if (picksGrid) {
    picksGrid.innerHTML = '';
    const picks = config.picks;
    const cols = Math.min(Math.max(picks.length, 1), 4);
    picksGrid.style.setProperty('--picks-cols', String(cols));
    picksGrid.dataset.count = String(picks.length);

    if (picks.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'picks-empty';
      empty.textContent = '暂无推荐内容，可在 config.toml 中添加 [[picks]] 条目。';
      picksGrid.appendChild(empty);
    } else {
      picks.forEach((item, index) => {
        const card = document.createElement('a');
        card.className = `pick-card accent-${item.accent}`;

        if (isSafeUrl(item.href)) {
          card.href = item.href;
          if (item.external) {
            card.target = '_blank';
            card.rel = 'noopener noreferrer';
          }
        } else {
          card.href = '#';
          card.addEventListener('click', (e) => {
            e.preventDefault();
            showPortalToast('该推荐条目暂未设置链接');
          });
        }

        // Optional cover banner
        if (item.cover && isSafeUrl(item.cover)) {
          const coverWrap = document.createElement('div');
          coverWrap.className = 'pick-cover';
          const img = document.createElement('img');
          img.src = item.cover;
          img.alt = item.title;
          img.loading = 'lazy';
          img.addEventListener('error', () => coverWrap.remove());
          coverWrap.appendChild(img);
          card.appendChild(coverWrap);
        }

        const body = document.createElement('div');
        body.className = 'pick-body';

        const topRow = document.createElement('div');
        topRow.className = 'pick-top';

        if (item.tag) {
          const tag = document.createElement('span');
          tag.className = `pick-tag accent-${item.accent}`;
          tag.textContent = item.tag;
          topRow.appendChild(tag);
        }

        const idxEl = document.createElement('span');
        idxEl.className = 'pick-index';
        idxEl.textContent = String(index + 1).padStart(2, '0');
        topRow.appendChild(idxEl);

        body.appendChild(topRow);

        const title = document.createElement('h3');
        title.className = 'pick-title';
        title.textContent = item.title;
        body.appendChild(title);

        if (item.description) {
          const desc = document.createElement('p');
          desc.className = 'pick-desc';
          desc.textContent = item.description;
          body.appendChild(desc);
        }

        const footer = document.createElement('div');
        footer.className = 'pick-footer';

        const meta = document.createElement('span');
        meta.className = 'pick-meta';
        meta.textContent = item.meta;

        const action = document.createElement('span');
        action.className = 'pick-action';
        action.textContent = `${item.action} →`;

        footer.appendChild(meta);
        footer.appendChild(action);

        card.appendChild(body);
        card.appendChild(footer);
        picksGrid.appendChild(card);
      });
    }
  }

  // Home "查看更多" corner action
  configureCornerAction(document.getElementById('homeMoreBtn'), {
    label: config.home.more.label,
    href: config.home.more.href,
    emptyHint: '更多内容归档暂未配置，可在 config.toml 的 [home.more] 中设置链接',
  });

  // About section
  const aboutTitleEl = document.getElementById('aboutTitle');
  if (aboutTitleEl) aboutTitleEl.textContent = config.about.title;

  const avatarContainer = document.getElementById('aboutAvatar');
  if (avatarContainer) {
    avatarContainer.innerHTML = '';
    const renderAvatarFallback = () => {
      avatarContainer.innerHTML = '';
      const placeholder = document.createElement('div');
      placeholder.className = 'avatar-placeholder';
      placeholder.setAttribute('aria-hidden', 'true');
      const monogram = document.createElement('span');
      monogram.className = 'avatar-monogram';
      monogram.textContent = (config.site.brand || 'Y').slice(0, 1).toUpperCase();
      placeholder.appendChild(monogram);
      avatarContainer.appendChild(placeholder);
    };

    if (config.about.avatar && isSafeUrl(config.about.avatar)) {
      const img = document.createElement('img');
      img.className = 'avatar-img';
      img.src = config.about.avatar;
      img.alt = `${config.site.brand} 头像`;
      img.addEventListener('error', renderAvatarFallback);
      avatarContainer.appendChild(img);
    } else {
      renderAvatarFallback();
    }
  }

  const affPrimary = document.getElementById('aboutAffPrimary');
  const affSecondary = document.getElementById('aboutAffSecondary');
  if (affPrimary) affPrimary.textContent = config.about.affiliation_primary;
  if (affSecondary) {
    affSecondary.textContent = config.about.affiliation_secondary;
    affSecondary.hidden = !config.about.affiliation_secondary;
  }

  // Profile panel (intentionally kept blank when config.about.profile is empty)
  const profileContent = document.getElementById('aboutProfileContent');
  if (profileContent) {
    profileContent.innerHTML = '';
    config.about.profile.forEach((paragraph) => {
      const p = document.createElement('p');
      p.textContent = paragraph;
      profileContent.appendChild(p);
    });
  }

  // About "完整简历" corner action
  configureCornerAction(document.getElementById('aboutResumeBtn'), {
    label: config.about.resume.label,
    href: config.about.resume.href,
    emptyHint: '完整简历暂未配置，可在 config.toml 的 [about.resume] 中设置链接',
  });

  // Friends section
  const friendsTitleEl = document.getElementById('friendsTitle');
  if (friendsTitleEl) friendsTitleEl.textContent = config.friends.title;

  const friendsGrid = document.getElementById('friendsGrid');
  if (friendsGrid) {
    friendsGrid.innerHTML = '';
    config.friends.items.forEach((item) => {
      const link = document.createElement('a');
      link.className = 'friend-card';
      link.href = isSafeUrl(item.href) ? item.href : '#';
      if (isExternalUrl(item.href)) {
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
      }

      const info = document.createElement('div');
      const title = document.createElement('div');
      title.className = 'friend-title';
      title.textContent = item.title;
      info.appendChild(title);

      if (item.subtitle) {
        const sub = document.createElement('div');
        sub.className = 'friend-sub';
        sub.textContent = item.subtitle;
        info.appendChild(sub);
      }

      const ext = document.createElement('span');
      ext.className = 'friend-ext';
      ext.setAttribute('aria-hidden', 'true');
      ext.textContent = '↗';

      link.appendChild(info);
      link.appendChild(ext);
      friendsGrid.appendChild(link);
    });
  }
}
