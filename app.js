/* ============================================================
   Repotools — deploy file/folder ke GitHub lewat browser.
   Semua request langsung ke api.github.com (tanpa backend).
   ============================================================ */

(() => {
  'use strict';

  // GitHub Pages tidak bisa mengirim X-Frame-Options/frame-ancestors.
  // Keluar dari frame untuk mencegah clickjacking; sembunyikan UI jika diblokir.
  if (window.top !== window.self) {
    document.documentElement.style.visibility = 'hidden';
    try {
      window.top.location.href = window.location.href;
    } catch { /* frame lintas-origin: UI tetap tersembunyi */ }
  }

  const API = 'https://api.github.com';
  const MAX_FILE_SIZE = 95 * 1024 * 1024; // batas aman GitHub blob API: 100 MB
  const MAX_TREE_ENTRIES = 100000;
  const UPLOAD_CONCURRENCY = 3;
  const DEFAULT_IGNORES = '.git, node_modules, .DS_Store, Thumbs.db';
  const STORAGE = {
    repo: 'repotools.repo',
    bluecode: 'repotools.bluecode.v1',
  };
  const LEGACY_STORAGE = {
    repo: 'repodrop.repo',
    bluecode: 'repodrop.bluecode.v1',
  };
  // Kunci lama. Token PAT tidak boleh disimpan permanen; dibersihkan saat boot.
  const LEGACY_PAT_KEYS = ['repodrop.token', 'repodrop.remember', 'repotools.token', 'repotools.remember'];
  const BC_MAX_FILE = 300 * 1024;
  const BC_TAB_SIZE = 2;
  const BC_LANGUAGES = {
    html: 'HTML', htm: 'HTML', css: 'CSS', scss: 'SCSS', sass: 'Sass', less: 'Less',
    js: 'JavaScript', mjs: 'JavaScript', cjs: 'JavaScript', jsx: 'React JSX',
    ts: 'TypeScript', tsx: 'React TSX', json: 'JSON', md: 'Markdown', markdown: 'Markdown',
    py: 'Python', php: 'PHP', rb: 'Ruby', go: 'Go', rs: 'Rust', java: 'Java',
    c: 'C', h: 'C', cpp: 'C++', hpp: 'C++', cs: 'C#', sh: 'Shell', bash: 'Shell',
    yml: 'YAML', yaml: 'YAML', xml: 'XML', svg: 'SVG', sql: 'SQL', toml: 'TOML',
    ini: 'INI', env: 'ENV', txt: 'Plain text', gitignore: 'Git ignore',
  };
  const BC_MIME = {
    html: 'text/html', htm: 'text/html', css: 'text/css', scss: 'text/x-scss',
    js: 'text/javascript', mjs: 'text/javascript', cjs: 'text/javascript',
    jsx: 'text/javascript', ts: 'text/typescript', tsx: 'text/typescript',
    json: 'application/json', md: 'text/markdown', markdown: 'text/markdown',
    svg: 'image/svg+xml', xml: 'application/xml', txt: 'text/plain',
  };
  const BC_TEMPLATES = {
    index: [
      'index.html',
      `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Halo dari BlueCode</title>
  <link rel="stylesheet" href="style.css" />
</head>
<body>
  <main class="card">
    <p class="eyebrow">BlueCode × Repotools</p>
    <h1>Halo, GitHub! 👋</h1>
    <p>Halaman ini dibuat langsung dari browser.</p>
    <button id="tombol">Klik aku</button>
    <p class="status" id="status">Tombol belum diklik.</p>
  </main>
  <script src="app.js"></script>
</body>
</html>
`,
    ],
    css: [
      'style.css',
      `:root {
  color-scheme: dark;
  --bg: #05070d;
  --panel: #0d1624;
  --blue: #2f81f7;
  --cyan: #22d3ee;
  --text: #e6edf7;
  --muted: #93a2b7;
}

* { box-sizing: border-box; }

body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px;
  color: var(--text);
  font-family: system-ui, sans-serif;
  background:
    radial-gradient(circle at 50% 0%, rgba(47, 129, 247, 0.22), transparent 55%),
    var(--bg);
}

.card {
  width: min(540px, 100%);
  padding: 36px;
  border: 1px solid rgba(148, 163, 184, 0.18);
  border-radius: 22px;
  background: linear-gradient(180deg, rgba(20, 32, 50, 0.92), rgba(9, 14, 22, 0.96));
  box-shadow: 0 28px 70px rgba(0, 0, 0, 0.45);
}

.eyebrow {
  margin: 0;
  color: var(--cyan);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

h1 {
  margin: 10px 0 8px;
  font-size: clamp(32px, 7vw, 48px);
  letter-spacing: -0.04em;
}

p { color: var(--muted); line-height: 1.65; }

button {
  margin-top: 12px;
  padding: 11px 18px;
  border: 1px solid rgba(121, 192, 255, 0.4);
  border-radius: 10px;
  color: #fff;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
  background: linear-gradient(180deg, #2f81f7, #1f6feb);
}

button:hover { filter: brightness(1.12); }

.status { font-size: 14px; }
`,
    ],
    js: [
      'app.js',
      `'use strict';

const tombol = document.getElementById('tombol');
const status = document.getElementById('status');
let klik = 0;

tombol.addEventListener('click', () => {
  klik += 1;
  status.textContent = \`Tombol diklik \${klik} kali.\`;
  tombol.textContent = \`Klik lagi (\${klik})\`;
});
`,
    ],
    readme: [
      'README.md',
      `# Halo dari BlueCode

Halaman contoh ini dibuat dengan **BlueCode**, editor kode di browser.

## Isi

- \`index.html\` — struktur halaman
- \`style.css\` — tema biru dan hitam
- \`app.js\` — interaksi tombol

Klik **Kirim ke Deploy** di BlueCode, lalu deploy ke repository GitHub lewat Repotools.
`,
    ],
  };

  const $ = (id) => document.getElementById(id);

  /* ---------------- DOM ---------------- */

  const repoUrlInput = $('repoUrl');
  const tokenInput = $('token');
  const toggleTokenBtn = $('toggleToken');
  const connectForm = $('connectForm');
  const connectBtn = $('connectBtn');
  const connectStatus = $('connectStatus');
  const modeAccountBtn = $('modeAccountBtn');
  const modeGuestBtn = $('modeGuestBtn');
  const modeTabs = document.querySelector('.mode-tabs');
  const accountPane = $('accountPane');
  const guestPane = $('guestPane');
  const authSignedOut = $('authSignedOut');
  const loginForm = $('loginForm');
  const loginTokenInput = $('loginToken');
  const toggleLoginTokenBtn = $('toggleLoginToken');
  const loginBtn = $('loginBtn');
  const loginStatus = $('loginStatus');
  const skipToGuestBtn = $('skipToGuestBtn');
  const accountSignedIn = $('accountSignedIn');
  const accountAvatar = $('accountAvatar');
  const accountName = $('accountName');
  const accountLogin = $('accountLogin');
  const logoutBtn = $('logoutBtn');
  const repoSearchInput = $('repoSearch');
  const reloadReposBtn = $('reloadReposBtn');
  const repoPickerNote = $('repoPickerNote');
  const repoList = $('repoList');
  const loadMoreReposBtn = $('loadMoreReposBtn');
  const guestFallbackBtn = $('guestFallbackBtn');
  const guestNote = $('guestNote');
  const guestTokenNote = $('guestTokenNote');
  const guestClearTokenBtn = $('guestClearTokenBtn');
  const repoConnected = $('repoConnected');
  const repoAvatar = $('repoAvatar');
  const repoName = $('repoName');
  const repoVisibility = $('repoVisibility');
  const repoSub = $('repoSub');
  const repoLink = $('repoLink');
  const changeRepoBtn = $('changeRepoBtn');
  const connectCard = document.querySelector('.card-connect');
  const filesCard = document.querySelector('.card-files');
  const commitCard = document.querySelector('.card-commit');

  const dropzone = $('dropzone');
  const dropTitle = $('dropTitle');
  const pickFolderBtn = $('pickFolderBtn');
  const pickFilesBtn = $('pickFilesBtn');
  const folderInput = $('folderInput');
  const fileInput = $('fileInput');
  const targetDirInput = $('targetDir');
  const ignorePatternsInput = $('ignorePatterns');
  const fileCountPill = $('fileCountPill');
  const fileListWrap = $('fileListWrap');
  const fileSummary = $('fileSummary');
  const selectAllBtn = $('selectAllBtn');
  const clearFilesBtn = $('clearFilesBtn');
  const fileList = $('fileList');

  const branchSelect = $('branchSelect');
  const commitMessage = $('commitMessage');
  const deployBtn = $('deployBtn');
  const successPanel = $('successPanel');
  const successFileCount = $('successFileCount');
  const successRepoName = $('successRepoName');
  const successSha = $('successSha');
  const successBranch = $('successBranch');
  const successLink = $('successLink');
  const failurePanel = $('failurePanel');
  const failureTitle = $('failureTitle');
  const failureSummary = $('failureSummary');
  const failureSteps = $('failureSteps');
  const failureTech = $('failureTech');
  const retryDeployBtn = $('retryDeployBtn');
  const copyErrorBtn = $('copyErrorBtn');
  const dismissErrorBtn = $('dismissErrorBtn');
  const progressPanel = $('progressPanel');
  const progressPercent = $('progressPercent');
  const progressTrack = $('progressTrack');
  const progressFill = $('progressFill');
  const deployLog = $('deployLog');
  const deploySteps = $('deploySteps');

  const securityBanner = $('securityBanner');
  const securityHttpsLink = $('securityHttpsLink');


  const helpBtn = $('helpBtn');
  const helpDialog = $('helpDialog');
  const closeHelpBtn = $('closeHelpBtn');
  const closeHelpBtn2 = $('closeHelpBtn2');
  const toasts = $('toasts');

  const pageMain = document.querySelector('main');
  const pageHeader = document.querySelector('.site-header');
  const openBlueCodeBtn = $('openBlueCodeBtn');
  const openTerminalBtn = $('openTerminalBtn');
  const bluecodeApp = $('bluecodeApp');
  const bcCloseBtn = $('bcCloseBtn');
  const bcExplorerToggle = $('bcExplorerToggle');
  const bcSidebar = $('bcSidebar');
  const bcNewFileBtn = $('bcNewFileBtn');
  const bcImportBtn = $('bcImportBtn');
  const bcImportInput = $('bcImportInput');
  const bcTree = $('bcTree');
  const bcFileCount = $('bcFileCount');
  const bcDemoBtn = $('bcDemoBtn');
  const bcTabs = $('bcTabs');
  const bcTabNewBtn = $('bcTabNewBtn');
  const bcWelcome = $('bcWelcome');
  const bcWelcomeNewBtn = $('bcWelcomeNewBtn');
  const bcWelcomeDemoBtn = $('bcWelcomeDemoBtn');
  const bcEditorPane = $('bcEditorPane');
  const bcBreadcrumb = $('bcBreadcrumb');
  const bcFileLang = $('bcFileLang');
  const bcGutter = $('bcGutter');
  const bcEditor = $('bcEditor');
  const bcLanguageLabel = $('bcLanguage');
  const bcCursor = $('bcCursor');
  const bcSaveStatus = $('bcSaveStatus');
  const bcSize = $('bcSize');
  const bcSendBtn = $('bcSendBtn');
  const bcSendCount = $('bcSendCount');
  const bcDialog = $('bcDialog');
  const bcDialogForm = $('bcDialogForm');
  const bcDialogTitle = $('bcDialogTitle');
  const bcDialogHint = $('bcDialogHint');
  const bcDialogField = $('bcDialogField');
  const bcDialogInput = $('bcDialogInput');
  const bcDialogError = $('bcDialogError');
  const bcDialogClose = $('bcDialogClose');
  const bcDialogCancel = $('bcDialogCancel');
  const bcDialogOk = $('bcDialogOk');

  const CONNECT_BTN_HTML = connectBtn.innerHTML;
  const LOGIN_BTN_HTML = loginBtn.innerHTML;
  const DEPLOY_BTN_HTML = deployBtn.innerHTML;

  const FILE_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5"/></svg>';
  const REMOVE_ICON = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  const BC_FILE_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="M14 3v5h5"/></svg>';
  const BC_FOLDER_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5h4l2 2.5h7A2.5 2.5 0 0 1 21 10v7.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-10Z"/></svg>';
  const BC_CHEVRON_ICON = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
  const BC_EDIT_ICON = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17Z"/><path d="m13.5 6.5 4 4"/></svg>';
  const BC_TRASH_ICON = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16"/><path d="M9 7V5h6v2"/><path d="M6 7l1 13h10l1-13"/></svg>';
  const BC_CLOSE_ICON = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>';

  const TOAST_ICONS = {
    success: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg>',
    error: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5V13"/><path d="M12 16.5h.01"/></svg>',
    warn: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 2.8 20h18.4L12 3Z"/><path d="M12 9.5v4"/><path d="M12 17h.01"/></svg>',
    info: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 7.5h.01"/></svg>',
  };

  const numberFormat = new Intl.NumberFormat('id-ID');
  const sizeFormat = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
  const timeFormat = new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' });
  const clockFormat = new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });

  /* ---------------- State ---------------- */

  const state = {
    connected: false,
    connecting: false,
    deploying: false,
    reading: false,
    repo: null,
    branches: [],
    token: '',
    user: null,
    loginToken: '',
    pendingToken: '',
    guestUseLoginToken: true,
    repos: [],
    reposPage: 0,
    reposHasMore: false,
    reposLoading: false,
    mode: 'account',
    files: [],
    nextId: 1,
    messageTouched: false,
    currentStep: null,
  };

  const bc = {
    loaded: false,
    files: new Map(),
    open: [],
    active: null,
    collapsed: new Set(),
    saveTimer: 0,
    dialogMode: 'new',
    dialogPath: '',
  };

  let dragDepth = 0;
  const globCache = new Map();

  /* ============================================================
     Helpers
     ============================================================ */

  function storageGet(key) {
    try { return window.localStorage.getItem(key); } catch { return null; }
  }

  function storageSet(key, value) {
    try { window.localStorage.setItem(key, value); } catch { /* storage bisa diblokir */ }
  }

  function storageRemove(key) {
    try { window.localStorage.removeItem(key); } catch { /* abaikan */ }
  }

  function purgeLegacyTokenStorage() {
    let found = false;
    const stores = [];
    try { stores.push(window.localStorage); } catch { /* diblokir */ }
    try { stores.push(window.sessionStorage); } catch { /* diblokir */ }
    for (const store of stores) {
      for (const key of LEGACY_PAT_KEYS) {
        try {
          if (store.getItem(key) !== null) found = true;
          store.removeItem(key);
        } catch { /* abaikan */ }
      }
    }
    return found;
  }

  function migrateLegacyStorage() {
    if (!storageGet(STORAGE.repo)) {
      const legacyRepo = storageGet(LEGACY_STORAGE.repo);
      if (legacyRepo) storageSet(STORAGE.repo, legacyRepo);
    }
  }

  function safeGitHubHref(value, fallback = 'https://github.com') {
    if (!value) return fallback;
    try {
      const url = new URL(String(value), 'https://github.com');
      if (url.protocol === 'https:' && url.hostname === 'github.com') return url.href;
    } catch { /* URL tidak valid */ }
    return fallback;
  }

  function safeAvatarUrl(value) {
    if (!value) return '';
    try {
      const url = new URL(String(value), 'https://avatars.githubusercontent.com');
      if (url.protocol === 'https:' && url.hostname === 'avatars.githubusercontent.com') return url.href;
    } catch { /* URL tidak valid */ }
    return '';
  }

  function isLocalHostname(hostname) {
    const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
    return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.localhost');
  }

  function isIpHostname(hostname) {
    const host = String(hostname || '').replace(/^\[|\]$/g, '');
    return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(':');
  }

  function isInsecureOrigin() {
    return window.location.protocol === 'http:' && !isLocalHostname(window.location.hostname);
  }

  function setupSecurityBanner() {
    if (!securityBanner) return;

    const insecure = isInsecureOrigin();
    document.body.classList.toggle('insecure-origin', insecure);
    if (!insecure) {
      securityBanner.hidden = true;
      return;
    }

    securityBanner.hidden = false;

    // GitHub Pages selalu punya HTTPS — pindahkan pengguna otomatis.
    const httpsUrl = new URL(window.location.href);
    httpsUrl.protocol = 'https:';
    if (/\.github\.io$/i.test(window.location.hostname)) {
      window.location.replace(httpsUrl.href);
      return;
    }

    // IP LAN biasanya belum punya sertifikat HTTPS: arahkan ke panduan, bukan ke URL yang mati.
    if (isIpHostname(window.location.hostname)) {
      securityHttpsLink.href = 'https://docs.github.com/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https';
      securityHttpsLink.target = '_blank';
      securityHttpsLink.rel = 'noopener noreferrer';
      securityHttpsLink.textContent = 'Cara memakai HTTPS ↗';
    } else {
      securityHttpsLink.href = httpsUrl.href;
    }
  }

  function safeDecode(value) {
    try { return decodeURIComponent(value); } catch { return value; }
  }

  function escapeRegExp(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function cleanRelativePath(raw) {
    return String(raw || '')
      .replace(/\\/g, '/')
      .split('/')
      .filter((segment) => segment && segment !== '.' && segment !== '..')
      .join('/');
  }

  function joinRepoPath(target, path) {
    if (!target) return path;
    return `${target}/${path}`;
  }

  function formatNumber(value) {
    return numberFormat.format(value);
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
    if (bytes < 1024) return `${formatNumber(bytes)} B`;
    const units = ['KB', 'MB', 'GB'];
    let value = bytes / 1024;
    let index = 0;
    while (value >= 1024 && index < units.length - 1) {
      value /= 1024;
      index += 1;
    }
    return `${sizeFormat.format(value)} ${units[index]}`;
  }

  function stampNow() {
    return timeFormat.format(new Date());
  }

  function parseRepoInput(rawValue) {
    let value = String(rawValue || '').trim();
    if (!value) throw new Error('Link repository masih kosong.');

    value = value
      .replace(/^ssh:\/\/git@github\.com\//i, '')
      .replace(/^git@github\.com:/i, '')
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .replace(/^github\.com\//i, '');

    let branchHint = null;
    const treeMatch = value.match(/\/tree\/([^?#/]+)/i);
    if (treeMatch) {
      branchHint = safeDecode(treeMatch[1]);
      value = value.slice(0, treeMatch.index);
    }

    value = value.split(/[?#]/)[0].replace(/\/+$/, '');
    const parts = value.split('/').filter(Boolean);
    if (parts.length < 2) {
      throw new Error('Format link belum benar. Contoh: https://github.com/username/repository');
    }

    const owner = parts[0].replace(/^@/, '');
    const name = parts[1].replace(/\.git$/i, '');

    if (!/^[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?$/.test(owner)) {
      throw new Error('Nama pemilik repository (owner) tidak valid.');
    }
    if (!/^[A-Za-z0-9._-]+$/.test(name) || name === '.' || name === '..') {
      throw new Error('Nama repository tidak valid.');
    }

    return { owner, name, branchHint };
  }

  function setInputVisibility(input, button, show) {
    if (!input || !button) return;
    input.type = show ? 'text' : 'password';
    button.setAttribute('aria-label', show ? 'Sembunyikan token' : 'Tampilkan token');
    button.title = show ? 'Sembunyikan token' : 'Tampilkan token';
    const eye = button.querySelector('.ico-eye');
    const eyeOff = button.querySelector('.ico-eye-off');
    if (eye) eye.hidden = show;
    if (eyeOff) eyeOff.hidden = !show;
  }

  function setTokenVisibility(show) {
    setInputVisibility(tokenInput, toggleTokenBtn, show);
  }

  function setLoginTokenVisibility(show) {
    setInputVisibility(loginTokenInput, toggleLoginTokenBtn, show);
  }

  function effectiveGuestToken() {
    return tokenInput.value.trim() || state.pendingToken;
  }

  function getIgnorePatterns() {
    return ignorePatternsInput.value
      .split(/[,\n]/)
      .map((pattern) => pattern.trim())
      .filter(Boolean);
  }

  function globToRegExp(glob) {
    if (globCache.has(glob)) return globCache.get(glob);
    let source = '^';
    for (let i = 0; i < glob.length; i += 1) {
      const char = glob[i];
      if (char === '*') {
        if (glob[i + 1] === '*') {
          source += '.*';
          i += 1;
          if (glob[i + 1] === '/') i += 1;
        } else {
          source += '[^/]*';
        }
      } else if (char === '?') {
        source += '[^/]';
      } else {
        source += escapeRegExp(char);
      }
    }
    source += '$';
    const regex = new RegExp(source, 'i');
    globCache.set(glob, regex);
    return regex;
  }

  function isIgnored(path, patterns) {
    if (!patterns.length) return false;
    const segments = path.split('/');
    return patterns.some((rawPattern) => {
      const pattern = rawPattern
        .replace(/\\/g, '/')
        .replace(/^\.\//, '')
        .replace(/^\/+/, '')
        .replace(/\/+$/, '');
      if (!pattern) return false;
      if (pattern.includes('/')) return globToRegExp(pattern).test(path);
      return segments.some((segment) => globToRegExp(pattern).test(segment));
    });
  }

  function encodeRefPath(ref) {
    const slashIndex = ref.indexOf('/');
    if (slashIndex === -1) return encodeURIComponent(ref);
    const prefix = ref.slice(0, slashIndex);
    const name = ref.slice(slashIndex + 1);
    return `${prefix}/${encodeURIComponent(name)}`;
  }

  /* ============================================================
     GitHub API
     ============================================================ */

  async function github(path, { method = 'GET', body, token } = {}) {
    const headers = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body !== undefined) headers['Content-Type'] = 'application/json';

    let response;
    try {
      response = await fetch(`${API}${path}`, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (cause) {
      const networkError = new Error('Tidak bisa menghubungi GitHub. Periksa koneksi internet lalu coba lagi.', { cause });
      networkError.code = 'NETWORK';
      throw networkError;
    }

    if (!response.ok) {
      let data = null;
      try { data = await response.json(); } catch { /* respons bukan JSON */ }
      const apiError = new Error(friendlyApiError(response, data));
      apiError.status = response.status;
      apiError.details = data;
      apiError.requestId = response.headers.get('x-github-request-id') || '';
      apiError.rateLimitRemaining = response.headers.get('x-ratelimit-remaining');
      apiError.rateLimitReset = response.headers.get('x-ratelimit-reset');
      throw apiError;
    }

    if (response.status === 204) return null;
    const text = await response.text();
    if (!text) return null;
    try { return JSON.parse(text); } catch { return null; }
  }

  function friendlyApiError(response, data) {
    const status = response.status;
    const message = data && typeof data.message === 'string' ? data.message : '';
    const remaining = response.headers.get('x-ratelimit-remaining');
    const reset = response.headers.get('x-ratelimit-reset');

    if (status === 401) {
      return 'Token tidak valid atau sudah kedaluwarsa. Periksa kembali token GitHub kamu.';
    }

    if (status === 403 || status === 429) {
      if (remaining === '0' && reset) {
        const resetTime = clockFormat.format(new Date(Number(reset) * 1000));
        return `Rate limit API GitHub habis. Coba lagi sekitar pukul ${resetTime}.`;
      }
      if (/secondary rate limit|abuse detection/i.test(message)) {
        return 'GitHub sedang membatasi permintaan (secondary rate limit). Tunggu 1–2 menit lalu coba lagi.';
      }
      if (/not accessible/i.test(message)) {
        return 'Token tidak punya izin tulis ke repository ini. Classic token butuh scope "repo"; fine-grained token butuh "Contents: Read and write".';
      }
      return message || 'Akses ke GitHub ditolak. Pastikan token punya izin yang cukup.';
    }

    if (status === 404) {
      return 'Repository atau resource tidak ditemukan. Pastikan link benar dan token punya akses ke repo.';
    }

    if (status === 409) {
      return /empty/i.test(message) ? 'Repository masih kosong.' : (message || 'Terjadi konflik pada repository.');
    }

    if (status === 422) {
      return `GitHub menolak permintaan: ${message || 'validasi gagal.'}`;
    }

    if (status >= 500) {
      return 'Server GitHub sedang bermasalah. Coba lagi beberapa saat lagi.';
    }

    return message || `Permintaan gagal (HTTP ${status}).`;
  }

  async function fetchBranches(owner, name, token) {
    const branches = [];
    for (let page = 1; page <= 3; page += 1) {
      let data;
      try {
        data = await github(
          `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/branches?per_page=100&page=${page}`,
          { token }
        );
      } catch (error) {
        if (error.status === 409) return [];
        throw error;
      }
      if (!Array.isArray(data)) break;
      for (const branch of data) {
        if (branch && branch.name) branches.push({ name: branch.name });
      }
      if (data.length < 100) break;
    }
    return branches;
  }

  /* ============================================================
     Toasts, status, dialogs
     ============================================================ */

  function toast(message, tone = 'info', duration = 4600) {
    if (!message) return;
    const node = document.createElement('div');
    node.className = `toast ${tone}`;
    if (tone === 'error') node.setAttribute('role', 'alert');
    const iconWrap = document.createElement('span');
    iconWrap.className = 'toast-icon';
    iconWrap.setAttribute('aria-hidden', 'true');
    iconWrap.innerHTML = TOAST_ICONS[tone] || TOAST_ICONS.info;
    const text = document.createElement('span');
    text.textContent = message;
    node.append(iconWrap, text);
    toasts.append(node);

    let removed = false;
    const remove = () => {
      if (removed) return;
      removed = true;
      node.classList.add('hide');
      window.setTimeout(() => node.remove(), 220);
    };

    node.addEventListener('click', remove);
    window.setTimeout(remove, duration);

    while (toasts.children.length > 4) {
      toasts.firstElementChild.remove();
    }
  }

  function clearConnectStatus() {
    connectStatus.hidden = true;
    connectStatus.textContent = '';
  }

  function showConnectError(message) {
    connectStatus.textContent = message;
    connectStatus.hidden = false;
  }

  function openHelp() {
    if (typeof helpDialog.showModal === 'function') {
      helpDialog.showModal();
    } else {
      helpDialog.setAttribute('open', '');
    }
  }

  function closeHelp() {
    if (typeof helpDialog.close === 'function') {
      helpDialog.close();
    } else {
      helpDialog.removeAttribute('open');
    }
  }

  /* ============================================================
     Connect / login / Mode 2 / guest fallback
     ============================================================ */

  const DEFAULT_GUEST_NOTE = 'Tempel link repo dan token. Cocok untuk repo yang tidak muncul di daftar akun.';

  function makeEl(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function setConnecting(loading) {
    state.connecting = loading;
    connectBtn.disabled = loading;
    connectBtn.innerHTML = loading
      ? '<span class="spinner"></span><span>Menghubungkan…</span>'
      : CONNECT_BTN_HTML;
    connectForm.setAttribute('aria-busy', loading ? 'true' : 'false');
    updateDeployState();
  }

  function setLoginBusy(busy) {
    loginBtn.disabled = busy;
    loginBtn.innerHTML = busy
      ? '<span class="spinner"></span><span>Memeriksa akun…</span>'
      : LOGIN_BTN_HTML;
    loginForm.setAttribute('aria-busy', busy ? 'true' : 'false');
    loginTokenInput.disabled = busy;
  }

  function clearLoginStatus() {
    loginStatus.hidden = true;
    loginStatus.textContent = '';
  }

  function showLoginError(message) {
    loginStatus.textContent = message;
    loginStatus.hidden = false;
  }

  function setGuestNote(text) {
    if (!guestNote) return;
    const desc = guestNote.querySelector('span');
    if (desc) desc.textContent = text || DEFAULT_GUEST_NOTE;
    guestNote.classList.toggle('is-warn', Boolean(text));
  }

  function updateGuestTokenNote() {
    if (!guestTokenNote) return;
    const hasPending = Boolean(state.pendingToken) && !tokenInput.value.trim();
    guestTokenNote.hidden = !hasPending;
    tokenInput.placeholder = hasPending
      ? 'Token login dipakai otomatis'
      : 'ghp_… / github_pat_…';
  }

  function setMode(mode, { focus = false, resetNote = true } = {}) {
    if (state.connected) return;
    state.mode = mode === 'guest' ? 'guest' : 'account';
    const isAccount = state.mode === 'account';

    modeAccountBtn.classList.toggle('is-active', isAccount);
    modeGuestBtn.classList.toggle('is-active', !isAccount);
    modeAccountBtn.setAttribute('aria-selected', String(isAccount));
    modeGuestBtn.setAttribute('aria-selected', String(!isAccount));
    accountPane.hidden = !isAccount;
    guestPane.hidden = isAccount;

    if (isAccount) {
      if (focus) {
        if (state.user) {
          repoSearchInput.focus();
        } else {
          loginTokenInput.focus();
        }
      }
    } else {
      if (resetNote) setGuestNote('');
      if (state.guestUseLoginToken && state.loginToken && !tokenInput.value.trim()) state.pendingToken = state.loginToken;
      updateGuestTokenNote();
      if (focus) repoUrlInput.focus();
    }
  }

  function enterGuestMode(reason, { silent = false, focus = true } = {}) {
    if (state.connected) return;
    setMode('guest', { focus: false, resetNote: false });
    setGuestNote(reason || DEFAULT_GUEST_NOTE);
    if (state.guestUseLoginToken && state.loginToken) {
      state.pendingToken = state.loginToken;
      tokenInput.value = '';
      updateGuestTokenNote();
    }
    if (!silent && reason) toast(reason, 'warn', 8200);
    if (focus) {
      window.setTimeout(() => {
        if (!state.connected && state.mode === 'guest') repoUrlInput.focus();
      }, 80);
    }
  }

  function renderAccount() {
    const user = state.user;
    if (!user) return;
    accountName.textContent = user.name || user.login;
    accountLogin.textContent = `@${user.login}`;
    if (user.avatar) {
      accountAvatar.src = user.avatar;
      accountAvatar.alt = `Avatar ${user.login}`;
      accountAvatar.hidden = false;
      delete accountAvatar.dataset.fallback;
    } else {
      accountAvatar.src = 'icons/icon-192.png';
      accountAvatar.alt = '';
      accountAvatar.dataset.fallback = '1';
    }
    authSignedOut.hidden = true;
    accountSignedIn.hidden = false;
  }

  function resetAccountView() {
    state.user = null;
    state.loginToken = '';
    state.pendingToken = '';
    state.guestUseLoginToken = true;
    state.repos = [];
    state.reposPage = 0;
    state.reposHasMore = false;
    state.reposLoading = false;
    authSignedOut.hidden = false;
    accountSignedIn.hidden = true;
    accountAvatar.removeAttribute('src');
    accountAvatar.alt = '';
    accountName.textContent = '—';
    accountLogin.textContent = '@—';
    repoList.innerHTML = '';
    repoSearchInput.value = '';
    repoPickerNote.textContent = 'Memuat repository…';
    loadMoreReposBtn.hidden = true;
    loginTokenInput.value = '';
    setLoginTokenVisibility(false);
    clearLoginStatus();
    updateGuestTokenNote();
  }

  function normalizeRepo(repo) {
    if (!repo || !repo.name) return null;
    const owner = (repo.owner && repo.owner.login) || (repo.full_name ? repo.full_name.split('/')[0] : '');
    if (!owner) return null;
    return {
      id: repo.id || `${owner}/${repo.name}`,
      owner,
      name: repo.name,
      fullName: repo.full_name || `${owner}/${repo.name}`,
      description: typeof repo.description === 'string' ? repo.description : '',
      private: Boolean(repo.private),
      url: safeGitHubHref(repo.html_url, `https://github.com/${owner}/${repo.name}`),
      defaultBranch: repo.default_branch || 'main',
      updatedAt: repo.updated_at || '',
      canPush: repo.permissions ? Boolean(repo.permissions.push) : null,
    };
  }

  const REPO_ICON = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4.5A2.5 2.5 0 0 1 7.5 2h9A2.5 2.5 0 0 1 19 4.5v15l-7-3.5-7 3.5v-15Z"/></svg>';
  const LOCK_ICON = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>';

  function repoMatchesQuery(repo, query) {
    if (!query) return true;
    return repo.fullName.toLowerCase().includes(query)
      || repo.description.toLowerCase().includes(query);
  }

  function renderRepoList() {
    const query = repoSearchInput.value.trim().toLowerCase();
    const visible = state.repos.filter((repo) => repoMatchesQuery(repo, query));
    repoList.innerHTML = '';

    if (!state.repos.length) {
      repoPickerNote.textContent = state.reposLoading ? 'Memuat repository…' : 'Tidak ada repository di akun ini.';
      loadMoreReposBtn.hidden = true;
      return;
    }

    repoPickerNote.textContent = query
      ? `${formatNumber(visible.length)} dari ${formatNumber(state.repos.length)} repository cocok`
      : `${formatNumber(state.repos.length)} repository ditemukan`;

    if (!visible.length) {
      const empty = makeEl('li', 'repo-empty', `Tidak ada repo yang cocok dengan “${repoSearchInput.value.trim()}”.`);
      repoList.append(empty);
      loadMoreReposBtn.hidden = true;
      return;
    }

    const fragment = document.createDocumentFragment();
    for (const repo of visible) {
      const li = makeEl('li', 'repo-item');
      const btn = makeEl('button', 'repo-item-btn');
      btn.type = 'button';
      btn.dataset.repoOwner = repo.owner;
      btn.dataset.repoName = repo.name;

      const icon = makeEl('span', 'repo-item-icon');
      icon.innerHTML = REPO_ICON;

      const main = makeEl('span', 'repo-item-main');
      const nameLine = makeEl('span', 'repo-item-name');
      nameLine.append(makeEl('span', 'repo-item-owner', `${repo.owner}/`), makeEl('strong', '', repo.name));
      const metaParts = [];
      if (repo.description) metaParts.push(repo.description);
      if (repo.updatedAt) {
        const updated = new Date(repo.updatedAt);
        if (!Number.isNaN(updated.getTime())) metaParts.push(`Diperbarui ${timeFormat.format(updated)}`);
      }
      main.append(nameLine, makeEl('span', 'repo-item-desc', metaParts.join(' · ') || 'Repository GitHub'));

      const tags = makeEl('span', 'repo-item-tags');
      const vis = makeEl('span', `repo-chip${repo.private ? ' is-private' : ''}`);
      if (repo.private) vis.innerHTML = `${LOCK_ICON}<span>Private</span>`;
      else vis.textContent = 'Public';
      tags.append(vis);
      if (repo.canPush === false) {
        const ro = makeEl('span', 'repo-chip is-warn', 'read-only');
        tags.append(ro);
      }

      const go = makeEl('span', 'repo-item-go', '→');
      go.setAttribute('aria-hidden', 'true');
      btn.append(icon, main, tags, go);
      li.append(btn);
      fragment.append(li);
    }
    repoList.append(fragment);
    loadMoreReposBtn.hidden = !state.reposHasMore;
  }

  async function loadRepos({ reset = false, silent = false } = {}) {
    if (!state.loginToken || state.reposLoading) return;
    const token = state.loginToken;
    const page = reset ? 1 : state.reposPage + 1;
    state.reposLoading = true;
    reloadReposBtn.disabled = true;
    loadMoreReposBtn.disabled = true;
    if (reset) {
      state.repos = [];
      state.reposPage = 0;
      state.reposHasMore = false;
      repoList.innerHTML = '';
      repoPickerNote.textContent = 'Memuat repository…';
      loadMoreReposBtn.hidden = true;
    }

    try {
      const data = await github(
        `/user/repos?per_page=100&page=${page}&sort=updated&affiliation=owner,collaborator,organization_member&visibility=all`,
        { token }
      );
      if (state.loginToken !== token) return;
      if (!Array.isArray(data)) throw new Error('Respons daftar repository tidak valid.');

      const mapped = data.map(normalizeRepo).filter(Boolean);
      if (reset) {
        state.repos = mapped;
      } else {
        const seen = new Set(state.repos.map((repo) => repo.id));
        for (const repo of mapped) {
          if (!seen.has(repo.id)) {
            seen.add(repo.id);
            state.repos.push(repo);
          }
        }
      }
      state.reposPage = page;
      state.reposHasMore = data.length === 100;
      renderRepoList();

      if (reset && !state.repos.length) {
        enterGuestMode('Akun GitHub ini belum punya repository yang bisa dipilih. Masuk ke guest mode: tempel link repo, token login tetap dipakai.', { silent });
      }
    } catch (error) {
      console.error(error);
      if (state.loginToken !== token) return;
      if (reset) {
        repoPickerNote.textContent = 'Daftar repository gagal dimuat.';
        repoList.innerHTML = '';
        loadMoreReposBtn.hidden = true;
        enterGuestMode(`Pemilihan repo dari akun gagal: ${error.message || 'tidak bisa memuat daftar repository.'} Kamu otomatis masuk guest mode — tempel link repo, token login tetap dipakai.`, { silent });
      } else if (!silent) {
        toast(error.message || 'Gagal memuat repository.', 'error');
      }
    } finally {
      if (state.loginToken === token) {
        state.reposLoading = false;
        reloadReposBtn.disabled = false;
        loadMoreReposBtn.disabled = false;
        if (state.reposHasMore) loadMoreReposBtn.hidden = false;
        if (state.user && state.mode === 'account' && state.repos.length) renderRepoList();
      }
    }
  }

  async function loginWithToken() {
    if (state.reposLoading || state.connecting || state.deploying) return;
    clearLoginStatus();

    if (isInsecureOrigin()) {
      showLoginError('Koneksi ini belum aman (HTTP). Buka versi HTTPS sebelum memasukkan token GitHub.');
      securityBanner.hidden = false;
      securityBanner.scrollIntoView({ behavior: 'smooth', block: 'start' });
      securityHttpsLink.focus({ preventScroll: true });
      return;
    }

    const token = loginTokenInput.value.trim();
    if (!token) {
      showLoginError('Masukkan personal access token GitHub terlebih dahulu.');
      loginTokenInput.focus();
      return;
    }

    setLoginBusy(true);
    let user;
    try {
      user = await github('/user', { token });
    } catch (error) {
      console.error(error);
      showLoginError(error.message || 'Gagal masuk ke GitHub.');
      loginTokenInput.focus();
      setLoginBusy(false);
      return;
    }

    state.user = {
      login: user.login,
      name: typeof user.name === 'string' && user.name.trim() ? user.name.trim() : user.login,
      avatar: safeAvatarUrl(user.avatar_url),
    };
    state.loginToken = token;
    state.guestUseLoginToken = true;
    loginTokenInput.value = '';
    setLoginTokenVisibility(false);
    setLoginBusy(false);
    renderAccount();
    setMode('account');
    toast(`Masuk sebagai @${state.user.login}. Memuat repository…`, 'success', 3600);
    await loadRepos({ reset: true });
  }

  async function selectRepoFromList(owner, name) {
    if (state.connecting || state.deploying || !state.loginToken) return;
    clearLoginStatus();
    repoList.classList.add('is-busy');
    try {
      await connectToRepo(owner, name, state.loginToken, null, {
        urlValue: `https://github.com/${owner}/${name}`,
      });
    } catch (error) {
      console.error(error);
      showLoginError(error.message || `Gagal memilih ${owner}/${name}.`);
      enterGuestMode(
        `Memilih ${owner}/${name} gagal: ${error.message || 'tidak bisa terhubung.'} Kamu otomatis masuk guest mode — tempel link repo, token login tetap dipakai.`,
        { silent: false }
      );
    } finally {
      repoList.classList.remove('is-busy');
    }
  }

  function logoutAccount() {
    if (state.deploying) {
      toast('Tunggu deploy selesai sebelum keluar dari akun.', 'warn');
      return;
    }
    if (state.connecting || state.reposLoading) return;
    if (state.connected) disconnectRepo({ silent: true });
    resetAccountView();
    setMode('account');
    toast('Keluar dari akun GitHub. Token dihapus dari memori.', 'info');
    loginTokenInput.focus();
  }

  async function connectToRepo(owner, name, token, branchHint = null, { urlValue = '' } = {}) {
    const repo = await github(
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`,
      { token }
    );
    const resolvedOwner = (repo.owner && repo.owner.login) || owner;
    const resolvedName = repo.name || name;
    const branches = await fetchBranches(resolvedOwner, resolvedName, token);

    state.repo = {
      owner: resolvedOwner,
      name: resolvedName,
      fullName: repo.full_name || `${resolvedOwner}/${resolvedName}`,
      url: safeGitHubHref(repo.html_url, `https://github.com/${resolvedOwner}/${resolvedName}`),
      private: Boolean(repo.private),
      defaultBranch: repo.default_branch || 'main',
      avatar: safeAvatarUrl(repo.owner && repo.owner.avatar_url),
      canPush: repo.permissions ? Boolean(repo.permissions.push) : null,
    };
    state.branches = branches;
    state.connected = true;
    state.token = token;

    const persistedUrl = urlValue
      || repoUrlInput.value.trim()
      || `https://github.com/${resolvedOwner}/${resolvedName}`;
    repoUrlInput.value = persistedUrl;
    storageSet(STORAGE.repo, persistedUrl);

    // Token tidak disimpan di DOM/localStorage setelah koneksi berhasil.
    tokenInput.value = '';
    state.pendingToken = '';
    setTokenVisibility(false);
    updateGuestTokenNote();

    renderConnected();
    populateBranches(branchHint);
    hideSuccess();
    progressPanel.hidden = true;
    refreshAutoMessage();
    updateDeployState();

    if (state.repo.canPush === false) {
      toast('Terhubung, tetapi token tampaknya tidak punya izin tulis. Deploy bisa gagal.', 'warn', 6800);
    } else {
      toast(`Terhubung ke ${state.repo.fullName}${state.mode === 'guest' ? ' (guest mode)' : ''}.`, 'success');
    }

    if (
      branchHint &&
      state.branches.length > 0 &&
      !state.branches.some((branch) => branch.name === branchHint)
    ) {
      toast(`Branch "${branchHint}" tidak ditemukan, memakai branch default.`, 'warn', 5600);
    }
    return state.repo;
  }

  async function connectRepo() {
    if (state.connecting || state.deploying) return;
    clearConnectStatus();

    if (isInsecureOrigin()) {
      showConnectError('Koneksi ini belum aman (HTTP). Buka versi HTTPS sebelum memasukkan token GitHub.');
      securityBanner.hidden = false;
      securityBanner.scrollIntoView({ behavior: 'smooth', block: 'start' });
      securityHttpsLink.focus({ preventScroll: true });
      return;
    }

    if (!repoUrlInput.value.trim()) {
      showConnectError('Masukkan link repository terlebih dahulu.');
      repoUrlInput.focus();
      return;
    }
    if (!effectiveGuestToken()) {
      showConnectError('Masukkan personal access token GitHub.');
      tokenInput.focus();
      return;
    }

    let parsed;
    try {
      parsed = parseRepoInput(repoUrlInput.value);
    } catch (error) {
      showConnectError(error.message);
      repoUrlInput.focus();
      return;
    }

    const token = effectiveGuestToken();
    setConnecting(true);

    try {
      await connectToRepo(parsed.owner, parsed.name, token, parsed.branchHint);
    } catch (error) {
      console.error(error);
      showConnectError(error.message || 'Gagal terhubung ke repository.');
    } finally {
      setConnecting(false);
      updateDeployState();
    }
  }

  function renderConnected() {
    const repo = state.repo;
    if (!repo) return;

    modeTabs.hidden = true;
    accountPane.hidden = true;
    guestPane.hidden = true;
    repoConnected.hidden = false;
    repoName.textContent = repo.fullName;
    repoVisibility.textContent = repo.private ? 'Private' : 'Public';
    repoVisibility.classList.toggle('is-private', repo.private);
    repoLink.href = safeGitHubHref(repo.url, 'https://github.com');

    if (repo.avatar) {
      repoAvatar.src = repo.avatar;
      repoAvatar.alt = `Avatar ${repo.owner}`;
      repoAvatar.hidden = false;
    } else {
      repoAvatar.removeAttribute('src');
      repoAvatar.alt = '';
      repoAvatar.hidden = true;
    }

    const branchCount = state.branches.length;
    repoSub.textContent = branchCount
      ? `${repo.defaultBranch} · ${formatNumber(branchCount)} branch`
      : `Repository kosong · ${repo.defaultBranch} akan dibuat`;
  }

  function disconnectRepo({ silent = false } = {}) {
    if (state.deploying) return;
    state.connected = false;
    state.repo = null;
    state.branches = [];
    state.token = '';
    state.pendingToken = '';
    repoConnected.hidden = true;
    modeTabs.hidden = false;
    repoAvatar.removeAttribute('src');
    tokenInput.value = '';
    setTokenVisibility(false);
    hideSuccess();
    progressPanel.hidden = true;
    resetProgress();
    resetBranchSelect();
    clearConnectStatus();
    setGuestNote('');
    updateGuestTokenNote();
    setMode(state.mode, { focus: false, resetNote: false });
    updateDeployState();
    if (!silent) {
      toast('Repository diputuskan. Token deploy dihapus dari memori.', 'info');
      if (state.mode === 'account' && state.user) repoSearchInput.focus();
      else repoUrlInput.focus();
    }
  }

  function resetBranchSelect() {
    branchSelect.innerHTML = '';
    const option = document.createElement('option');
    option.textContent = 'Hubungkan repo dulu';
    branchSelect.append(option);
    branchSelect.disabled = true;
  }

  function populateBranches(preferredBranch) {
    branchSelect.innerHTML = '';
    if (!state.connected || !state.repo) {
      resetBranchSelect();
      return;
    }

    if (!state.branches.length) {
      const option = document.createElement('option');
      option.value = state.repo.defaultBranch;
      option.textContent = `${state.repo.defaultBranch} (branch baru)`;
      branchSelect.append(option);
    } else {
      const defaultBranch = state.repo.defaultBranch;
      const names = state.branches.map((branch) => branch.name);
      const ordered = [...names].sort((a, b) => {
        if (a === defaultBranch) return -1;
        if (b === defaultBranch) return 1;
        return a.localeCompare(b);
      });

      for (const branchName of ordered) {
        const option = document.createElement('option');
        option.value = branchName;
        option.textContent = branchName === defaultBranch ? `${branchName} (default)` : branchName;
        branchSelect.append(option);
      }

      const wanted = preferredBranch && names.includes(preferredBranch) ? preferredBranch : defaultBranch;
      if (names.includes(wanted)) branchSelect.value = wanted;
    }

    branchSelect.disabled = false;
  }

  /* ============================================================
     File collection
     ============================================================ */

  function setReading(reading) {
    state.reading = reading;
    dropzone.classList.toggle('is-reading', reading);
    dropzone.setAttribute('aria-busy', reading ? 'true' : 'false');
    dropTitle.textContent = reading ? 'Membaca file…' : 'Tarik folder atau file ke sini';
    pickFolderBtn.disabled = reading;
    pickFilesBtn.disabled = reading;
  }

  function readDirectoryEntries(reader) {
    return new Promise((resolve) => {
      const allEntries = [];
      const readBatch = () => {
        reader.readEntries(
          (batch) => {
            if (!batch.length) {
              resolve(allEntries);
              return;
            }
            allEntries.push(...batch);
            readBatch();
          },
          () => resolve(allEntries)
        );
      };
      readBatch();
    });
  }

  function readEntry(entry, prefix = '') {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    return new Promise((resolve) => {
      if (entry.isFile) {
        entry.file(
          (file) => resolve([{ file, path }]),
          () => resolve([])
        );
        return;
      }

      if (!entry.isDirectory) {
        resolve([]);
        return;
      }

      if (isIgnored(path, getIgnorePatterns())) {
        resolve([]);
        return;
      }

      readDirectoryEntries(entry.createReader())
        .then((children) => Promise.all(children.map((child) => readEntry(child, path))))
        .then((groups) => resolve(groups.flat()))
        .catch(() => resolve([]));
    });
  }

  async function collectDroppedEntries(event) {
    const dataTransfer = event.dataTransfer;
    if (!dataTransfer) return [];

    const items = Array.from(dataTransfer.items || []);
    const entries = [];

    for (const item of items) {
      if (item.kind !== 'file') continue;
      try {
        const getEntry = item.webkitGetAsEntry || item.getAsEntry;
        if (typeof getEntry === 'function') {
          const entry = getEntry.call(item);
          if (entry) entries.push(entry);
        }
      } catch {
        /* gunakan fallback files */
      }
    }

    if (entries.length) {
      setReading(true);
      try {
        const results = await Promise.allSettled(entries.map((entry) => readEntry(entry)));
        return results.flatMap((result) => (result.status === 'fulfilled' ? result.value : []));
      } finally {
        setReading(false);
      }
    }

    return Array.from(dataTransfer.files || []).map((file) => ({ file, path: file.name }));
  }

  async function handleDrop(event) {
    event.preventDefault();
    dragDepth = 0;
    dropzone.classList.remove('is-drag');
    if (state.deploying || state.reading) return;

    let entries = [];
    try {
      entries = await collectDroppedEntries(event);
    } catch (error) {
      console.error(error);
      toast('Gagal membaca file yang di-drop.', 'error');
      return;
    }

    if (!entries.length) {
      toast('Tidak ada file yang bisa dibaca dari drop.', 'error');
      return;
    }

    await addFileEntries(entries);
  }

  async function addFileEntries(entries) {
    if (state.deploying || !Array.isArray(entries) || entries.length === 0) return;

    const patterns = getIgnorePatterns();
    const indexByPath = new Map(state.files.map((file, index) => [file.path, index]));
    let added = 0;
    let updated = 0;
    let ignored = 0;
    let oversized = 0;
    let invalid = 0;
    const oversizedExamples = [];

    for (const entry of entries) {
      const file = entry && entry.file;
      if (!file) continue;

      const path = cleanRelativePath(entry.path || file.name);
      if (!path) {
        invalid += 1;
        continue;
      }
      if (isIgnored(path, patterns)) {
        ignored += 1;
        continue;
      }
      if (file.size > MAX_FILE_SIZE) {
        oversized += 1;
        if (oversizedExamples.length < 2) {
          oversizedExamples.push(`${path} (${formatBytes(file.size)})`);
        }
        continue;
      }

      if (indexByPath.has(path)) {
        const index = indexByPath.get(path);
        const previous = state.files[index];
        state.files[index] = {
          id: previous.id,
          file,
          path,
          size: file.size,
          included: previous.included,
        };
        updated += 1;
      } else {
        indexByPath.set(path, state.files.length);
        state.files.push({
          id: state.nextId,
          file,
          path,
          size: file.size,
          included: true,
        });
        state.nextId += 1;
        added += 1;
      }
    }

    if (added || updated) {
      state.files.sort((a, b) => a.path.localeCompare(b.path, 'id', { numeric: true, sensitivity: 'base' }));
      hideSuccess();
      renderFiles();
      refreshAutoMessage();
      updateDeployState();
    }

    const parts = [];
    if (added) parts.push(`${formatNumber(added)} file ditambahkan`);
    if (updated) parts.push(`${formatNumber(updated)} file diperbarui`);
    if (ignored) parts.push(`${formatNumber(ignored)} diabaikan`);
    if (invalid) parts.push(`${formatNumber(invalid)} path tidak valid`);
    if (oversized) parts.push(`${formatNumber(oversized)} terlalu besar`);

    if (!parts.length) {
      toast('Tidak ada file baru yang bisa ditambahkan.', 'info');
      return;
    }

    let message = parts.join(' · ');
    if (oversizedExamples.length) {
      message += ` — ${oversizedExamples.join(', ')} (maks. 95 MB/file)`;
    }

    const tone = oversized ? 'warn' : (added || updated ? 'success' : 'info');
    toast(message, tone, 5600);
  }

  async function handleInputFiles(input, fromFolder) {
    const files = Array.from(input.files || []);
    input.value = '';
    if (!files.length) return;

    const entries = files.map((file) => ({
      file,
      path: fromFolder ? (file.webkitRelativePath || file.name) : file.name,
    }));

    await addFileEntries(entries);
  }

  /* ============================================================
     File list rendering
     ============================================================ */

  function renderFiles() {
    const total = state.files.length;
    const included = state.files.filter((file) => file.included);
    const totalBytes = included.reduce((sum, file) => sum + file.size, 0);

    fileCountPill.hidden = total === 0;
    fileListWrap.hidden = total === 0;
    fileCountPill.textContent = `${formatNumber(total)} file`;

    if (!total) {
      fileList.innerHTML = '';
      fileSummary.textContent = '0 file';
      selectAllBtn.textContent = 'Pilih semua';
      return;
    }

    fileSummary.textContent = `${formatNumber(total)} file · ${formatBytes(totalBytes)}${
      included.length !== total ? ` · ${formatNumber(included.length)} dipilih` : ''
    }`;
    selectAllBtn.textContent = included.length === total ? 'Batalkan semua' : 'Pilih semua';

    const fragment = document.createDocumentFragment();

    for (const file of state.files) {
      const row = document.createElement('li');
      row.className = `file-row${file.included ? '' : ' excluded'}`;

      const main = document.createElement('label');
      main.className = 'file-main';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = file.included;
      checkbox.dataset.id = String(file.id);
      checkbox.setAttribute('aria-label', `Sertakan ${file.path}`);

      const icon = document.createElement('span');
      icon.className = 'file-icon';
      icon.innerHTML = FILE_ICON;

      const pathNode = document.createElement('span');
      pathNode.className = 'file-path';
      const slashIndex = file.path.lastIndexOf('/');
      if (slashIndex > -1) {
        const dir = document.createElement('span');
        dir.className = 'dir';
        dir.textContent = file.path.slice(0, slashIndex + 1);
        pathNode.append(dir, document.createTextNode(file.path.slice(slashIndex + 1)));
      } else {
        pathNode.textContent = file.path;
      }
      pathNode.title = file.path;

      main.append(checkbox, icon, pathNode);

      const size = document.createElement('span');
      size.className = 'file-size';
      size.textContent = formatBytes(file.size);

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'file-remove';
      removeBtn.dataset.removeId = String(file.id);
      removeBtn.setAttribute('aria-label', `Hapus ${file.path} dari daftar`);
      removeBtn.title = 'Hapus dari daftar';
      removeBtn.innerHTML = REMOVE_ICON;

      row.append(main, size, removeBtn);
      fragment.append(row);
    }

    fileList.replaceChildren(fragment);
  }

  function updateFileSummaryOnly() {
    const total = state.files.length;
    const included = state.files.filter((file) => file.included);
    const totalBytes = included.reduce((sum, file) => sum + file.size, 0);
    fileSummary.textContent = `${formatNumber(total)} file · ${formatBytes(totalBytes)}${
      included.length !== total ? ` · ${formatNumber(included.length)} dipilih` : ''
    }`;
    fileCountPill.textContent = `${formatNumber(total)} file`;
    selectAllBtn.textContent = included.length === total ? 'Batalkan semua' : 'Pilih semua';
  }

  function refreshAutoMessage() {
    if (state.messageTouched) return;
    const count = state.files.filter((file) => file.included).length;
    commitMessage.value = count
      ? `chore: deploy ${formatNumber(count)} file via Repotools\n\n${stampNow()}`
      : '';
  }

  function hideSuccess() {
    successPanel.hidden = true;
    failurePanel.hidden = true;
  }

  /* ============================================================
     Deploy failure diagnosis
     ============================================================ */

  const STEP_LABELS = {
    prepare: 'Membaca branch tujuan',
    blobs: 'Upload file',
    tree: 'Menyusun tree',
    commit: 'Membuat commit',
    ref: 'Memperbarui branch',
  };

  function formatResetTime(value) {
    const seconds = Number(value);
    if (!Number.isFinite(seconds) || seconds <= 0) return '';
    try {
      return clockFormat.format(new Date(seconds * 1000));
    } catch {
      return '';
    }
  }

  function buildFailureTechnical(error, context) {
    const status = Number(error.status) || 0;
    const lines = [
      `Waktu: ${timeFormat.format(new Date())}`,
      `Repository: ${context.repo || '-'}`,
      `Branch: ${context.branch || '-'}`,
      `Tahap: ${STEP_LABELS[context.step] || context.step || 'Persiapan'}`,
    ];
    if (context.fileCount) lines.push(`File: ${formatNumber(context.fileCount)}`);
    lines.push(`HTTP: ${status || '-'}`);
    lines.push(`Pesan: ${error.message || 'Tanpa pesan error'}`);
    if (error.details && error.details.message && error.details.message !== error.message) {
      lines.push(`Respons GitHub: ${error.details.message}`);
    }
    if (error.details && error.details.documentation_url) {
      lines.push(`Dokumentasi: ${error.details.documentation_url}`);
    }
    if (error.requestId) lines.push(`Request ID: ${error.requestId}`);
    if (error.rateLimitRemaining !== undefined && error.rateLimitRemaining !== null) {
      lines.push(`Rate limit tersisa: ${error.rateLimitRemaining}`);
    }
    lines.push(`Browser: ${navigator.userAgent}`);
    return lines.join('\n');
  }

  function diagnoseDeployError(error, context = {}) {
    const status = Number(error.status) || 0;
    const message = error.message || 'Deploy gagal tanpa pesan error.';
    const lower = message.toLowerCase();
    const atRef = context.step === 'ref';
    const resetTime = formatResetTime(error.rateLimitReset);
    let title = 'Deploy gagal — ini masalahnya';
    let summary = message;
    let steps = [];

    if (error.code === 'NETWORK' || lower.includes('tidak bisa menghubungi github')) {
      title = 'Deploy gagal — koneksi ke GitHub terputus';
      summary = 'Browser tidak bisa menghubungi api.github.com. Deploy dihentikan sebelum branch diubah.';
      steps = [
        'Pastikan internet stabil. Jika memakai VPN, proxy, atau pemblokir iklan, matikan sementara lalu coba lagi.',
        'Buka githubstatus.com untuk memastikan GitHub tidak sedang gangguan.',
        'Klik “Coba lagi”. File yang sudah terlanjur di-upload sebagai blob tidak mengubah isi branch.',
      ];
    } else if (status === 401) {
      title = 'Deploy gagal — token GitHub ditolak';
      summary = 'GitHub menolak token yang dipakai (HTTP 401). Token mungkin salah, sudah kedaluwarsa, atau dicabut.';
      steps = [
        'Buka GitHub → Settings → Developer settings → Tokens, lalu buat token baru.',
        'Classic token: centang scope “repo”. Fine-grained token: beri izin “Contents: Read and write” untuk repository ini.',
        'Tempel token baru di kolom token, klik “Hubungkan repository”, lalu klik “Coba lagi”.',
      ];
    } else if (status === 403 || status === 429) {
      const limited = status === 429 || error.rateLimitRemaining === '0' || lower.includes('rate limit');
      if (limited) {
        title = 'Deploy gagal — batas permintaan GitHub habis';
        summary = resetTime
          ? `Terlalu banyak permintaan ke API GitHub. Kuota akan pulih sekitar pukul ${resetTime}.`
          : 'Terlalu banyak permintaan ke API GitHub dalam waktu singkat.';
        steps = [
          resetTime
            ? `Tunggu sampai sekitar pukul ${resetTime}, lalu klik “Coba lagi”.`
            : 'Tunggu sekitar 1 jam sampai kuota API GitHub pulih, lalu klik “Coba lagi”.',
          'Jangan menekan deploy berulang kali selama menunggu — itu memperpanjang pembatasan.',
          'Untuk deploy ratusan file, gunakan token GitHub agar kuota lebih besar (5.000 permintaan/jam).',
        ];
      } else {
        title = 'Deploy gagal — token tidak punya izin menulis';
        summary = 'GitHub menolak akses tulis (HTTP 403). Token biasanya hanya punya akses baca, atau branch tujuan dilindungi.';
        steps = [
          'Classic token: centang scope “repo”. Fine-grained token: beri izin “Contents: Read and write” untuk repository ini.',
          'Jika repository milik organisasi, buka pengaturan token lalu authorize token untuk organisasi tersebut (SSO).',
          atRef
            ? 'Branch tujuan kemungkinan dilindungi (protected). Gunakan branch lain yang tidak dilindungi, atau longgarkan aturan branch di GitHub.'
            : 'Jika branch tujuan dilindungi, gunakan branch lain yang tidak dilindungi.',
          'Perbaiki izin token di halaman login/Mode 2, hubungkan ulang repository, lalu klik “Coba lagi”.',
        ];
      }
    } else if (status === 404) {
      title = 'Deploy gagal — repository atau branch tidak ditemukan';
      summary = 'GitHub mengembalikan 404. Link bisa salah, repository sudah dihapus/di-rename, atau token tidak punya akses.';
      steps = [
        'Periksa lagi link repository: formatnya harus https://github.com/username/repository.',
        'Pastikan token punya akses ke repo ini. Untuk repo privat, token wajib diberi akses ke repo tersebut.',
        'Jika repo milik organisasi, authorize token untuk organisasi itu (SSO).',
        'Muat ulang halaman, hubungkan ulang repository, pilih branch yang ada, lalu klik “Coba lagi”.',
      ];
    } else if (status === 409) {
      if (/empty/i.test(message)) {
        title = 'Deploy gagal — repository masih kosong';
        summary = 'GitHub menganggap repository belum punya commit. Repotools sudah menyiapkan commit pertama, tetapi prosesnya terhenti.';
        steps = [
          'Pastikan token punya izin “Contents: Read and write”.',
          'Muat ulang halaman lalu hubungkan ulang repository.',
          'Klik “Coba lagi” — Repotools akan membuat branch pertama beserta commit-nya.',
        ];
      } else {
        title = 'Deploy gagal — branch berubah saat deploy';
        summary = 'Terjadi konflik (HTTP 409). Biasanya ada commit lain yang masuk ke branch yang sama saat proses deploy berjalan.';
        steps = [
          'Buka repository di GitHub dan cek commit terbaru pada branch tujuan.',
          'Klik “Coba lagi” agar Repotools membaca commit terbaru dan menyusun ulang perubahan.',
          'Jika branch dilindungi, gunakan branch lain atau longgarkan aturan branch.',
        ];
      }
    } else if (status === 422) {
      title = 'Deploy gagal — GitHub menolak data deploy';
      summary = message;
      steps = [
        'Baca pesan validasi di bagian “Detail teknis” untuk tahu aturan mana yang dilanggar.',
        atRef
          ? 'Jika gagal saat memperbarui branch, branch mungkin dilindungi atau berubah. Muat ulang halaman lalu coba branch lain.'
          : 'Periksa path dan nama file: hindari karakter kontrol, path ganda, atau nama yang bentrok.',
        'Pastikan setiap file di bawah 95 MB dan jumlah file di bawah 100.000.',
        'Klik “Coba lagi”. Jika tetap gagal, salin detail error dan periksa pengaturan branch di GitHub.',
      ];
    } else if (status === 413) {
      title = 'Deploy gagal — file terlalu besar untuk GitHub';
      summary = 'GitHub menolak ukuran file atau payload (HTTP 413). Satu file tidak boleh melebihi 100 MB.';
      steps = [
        'Hapus file yang lebih besar dari 95 MB dari daftar deploy, atau kompres ukurannya terlebih dahulu.',
        'Untuk file besar yang memang perlu disimpan, gunakan Git LFS di luar Repotools.',
        'Klik “Coba lagi” setelah file besar dihapus dari daftar.',
      ];
    } else if (status >= 500) {
      title = 'Deploy gagal — server GitHub bermasalah';
      summary = `GitHub mengembalikan error server (HTTP ${status}). Ini bukan masalah pada file atau token kamu.`;
      steps = [
        'Buka githubstatus.com dan tunggu sampai layanan GitHub kembali normal.',
        'Klik “Coba lagi” beberapa saat lagi.',
        atRef
          ? 'Karena gagal di tahap terakhir, cek branch di GitHub terlebih dahulu — bisa jadi commit sebenarnya sudah masuk.'
          : 'Branch belum diubah karena Repotools baru memindahkan branch di tahap terakhir.',
      ];
    } else if (lower.startsWith('gagal membaca') || lower.startsWith('pembacaan')) {
      title = 'Deploy gagal — file tidak bisa dibaca';
      summary = message;
      steps = [
        'Pastikan file masih ada di perangkat dan tidak sedang dipindahkan atau dihapus.',
        'Hapus file tersebut dari daftar, lalu tambahkan ulang lewat tombol “Pilih file” atau “Pilih folder”.',
        'Jika file berasal dari folder cloud, unduh dulu ke perangkat lalu coba lagi.',
      ];
    } else {
      title = 'Deploy gagal — ini masalahnya';
      summary = message;
      steps = [
        'Buka “Detail teknis” di bawah untuk melihat pesan lengkap dari GitHub.',
        'Periksa koneksi internet dan pastikan token masih punya izin “Contents: Read and write”.',
        'Muat ulang halaman, hubungkan ulang repository, lalu klik “Coba lagi”.',
      ];
    }

    if (
      atRef &&
      error.code !== 'NETWORK' &&
      status < 500 &&
      ![401, 403, 404, 413, 422, 429].includes(status) &&
      !steps.some((step) => /dilindungi|protected/i.test(step))
    ) {
      steps.push('Jika branch tujuan dilindungi, gunakan branch lain atau longgarkan aturan branch di GitHub.');
    }

    return { title, summary, steps };
  }

  function showFailure(error, context) {
    const diagnosis = diagnoseDeployError(error, context);
    failureTitle.textContent = diagnosis.title;
    failureSummary.textContent = diagnosis.summary;
    failureSteps.replaceChildren(
      ...diagnosis.steps.map((step) => {
        const item = document.createElement('li');
        item.textContent = step;
        return item;
      })
    );
    failureTech.textContent = buildFailureTechnical(error, context);
    failurePanel.hidden = false;
    failurePanel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    return diagnosis;
  }

  function copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      return navigator.clipboard.writeText(text).then(() => true).catch(() => legacyCopyText(text));
    }
    return Promise.resolve(legacyCopyText(text));
  }

  function legacyCopyText(text) {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.append(area);
    area.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch { /* clipboard diblokir */ }
    area.remove();
    return copied;
  }

  function failureDetailsText() {
    const steps = [...failureSteps.querySelectorAll('li')].map((item, index) => `${index + 1}. ${item.textContent}`);
    return [
      failureTitle.textContent,
      failureSummary.textContent,
      '',
      'Cara memperbaiki:',
      ...steps,
      '',
      'Detail teknis:',
      failureTech.textContent,
    ].join('\n');
  }

  /* ============================================================
     BlueCode editor
     ============================================================ */

  function bcExt(path) {
    const base = path.slice(path.lastIndexOf('/') + 1);
    if (base.startsWith('.') && base.indexOf('.', 1) === -1) return base.slice(1).toLowerCase();
    const index = base.lastIndexOf('.');
    return index > 0 ? base.slice(index + 1).toLowerCase() : '';
  }

  function bcLanguage(path) {
    return BC_LANGUAGES[bcExt(path)] || 'Plain text';
  }

  function bcMime(path) {
    return BC_MIME[bcExt(path)] || 'text/plain';
  }

  function bcBaseName(path) {
    return path.slice(path.lastIndexOf('/') + 1);
  }

  function bcByteSize(content) {
    return new Blob([content]).size;
  }

  function bcNormalizePath(raw) {
    const value = String(raw || '').trim().replace(/\\/g, '/');
    if (!value) throw new Error('Nama file masih kosong.');
    if (/\/$/.test(value)) throw new Error('Path harus diakhiri nama file, bukan folder.');
    const path = value.replace(/\/+/g, '/').replace(/^\/+/, '').replace(/\/+$/, '');
    if (!path) throw new Error('Nama file masih kosong.');
    if (path.length > 180) throw new Error('Path terlalu panjang. Maksimum 180 karakter.');
    if (/[\u0000-\u001f\u007f]/.test(path)) throw new Error('Path mengandung karakter yang tidak didukung.');
    const parts = path.split('/');
    for (const part of parts) {
      if (!part || part === '.' || part === '..') throw new Error('Path tidak valid. Jangan gunakan “..” atau garis miring ganda.');
      if (part === '.git') throw new Error('Folder .git tidak boleh dipakai di editor.');
      if (/[. ]$/.test(part)) throw new Error('Nama file/folder tidak boleh diakhiri titik atau spasi.');
    }
    return path;
  }

  function bcSetDialogError(message) {
    bcDialogError.textContent = message;
    bcDialogError.hidden = false;
    bcDialogInput.setAttribute('aria-invalid', 'true');
  }

  function bcClearDialogError() {
    bcDialogError.hidden = true;
    bcDialogError.textContent = '';
    bcDialogInput.removeAttribute('aria-invalid');
  }

  function bcEnsureLoaded() {
    if (bc.loaded) return;
    bc.loaded = true;

    const raw = storageGet(STORAGE.bluecode) || storageGet(LEGACY_STORAGE.bluecode);
    if (!raw) return;
    try {
      const data = JSON.parse(raw);
      if (!data || !Array.isArray(data.files)) return;
      for (const item of data.files) {
        if (!item || typeof item.path !== 'string' || typeof item.content !== 'string') continue;
        let path;
        try { path = bcNormalizePath(item.path); } catch { continue; }
        if (item.content.length > BC_MAX_FILE * 2) continue;
        bc.files.set(path, { path, content: item.content });
      }
      if (Array.isArray(data.open)) {
        bc.open = data.open.filter((path) => typeof path === 'string' && bc.files.has(path));
      }
      bc.active = typeof data.active === 'string' && bc.files.has(data.active)
        ? data.active
        : (bc.open[0] || null);
      if (!bc.active && bc.files.size) {
        bc.active = [...bc.files.keys()].sort((a, b) => a.localeCompare(b, 'id', { numeric: true }))[0];
      }
      if (bc.active && !bc.open.includes(bc.active)) bc.open.push(bc.active);
    } catch {
      /* data draft rusak — mulai dari kosong */
    }
  }

  function bcSaveNow() {
    if (bc.saveTimer) {
      window.clearTimeout(bc.saveTimer);
      bc.saveTimer = 0;
    }
    const payload = {
      version: 1,
      files: [...bc.files.values()].map((file) => ({ path: file.path, content: file.content })),
      open: [...bc.open],
      active: bc.active,
    };
    try {
      window.localStorage.setItem(STORAGE.bluecode, JSON.stringify(payload));
      bc.saveWarned = false;
      bcSaveStatus.textContent = 'Tersimpan otomatis';
    } catch {
      bcSaveStatus.textContent = 'Gagal autosave';
      if (!bc.saveWarned) {
        bc.saveWarned = true;
        toast('Draft BlueCode gagal disimpan — penyimpanan browser penuh. Salin kode penting lalu hapus file lain.', 'warn', 7600);
      }
    }
  }

  function bcQueueSave() {
    bcSaveStatus.textContent = 'Menyimpan…';
    if (bc.saveTimer) window.clearTimeout(bc.saveTimer);
    bc.saveTimer = window.setTimeout(() => {
      bc.saveTimer = 0;
      bcSaveNow();
    }, 350);
  }

  function bcUpdateSendState() {
    const count = bc.files.size;
    const totalBytes = [...bc.files.values()].reduce((sum, file) => sum + bcByteSize(file.content), 0);
    bcSendCount.textContent = formatNumber(count);
    bcSendBtn.disabled = count === 0;
    bcSendBtn.title = count
      ? `Kirim ${formatNumber(count)} file ke daftar deploy Repotools`
      : 'Buat minimal satu file dulu';
    bcFileCount.textContent = count
      ? `${formatNumber(count)} file · ${formatBytes(totalBytes)}`
      : '0 file';
  }

  function bcUpdateGutter() {
    const lines = bcEditor.value.split('\n').length;
    bcGutter.textContent = Array.from({ length: lines }, (_, index) => index + 1).join('\n');
    bcGutter.style.width = `${Math.max(44, String(lines).length * 9 + 23)}px`;
    bcGutter.scrollTop = bcEditor.scrollTop;
  }

  function bcUpdateCursor() {
    if (!bc.active) {
      bcCursor.textContent = 'Baris 1, Kolom 1';
      return;
    }
    const position = bcEditor.selectionStart;
    const before = bcEditor.value.slice(0, position);
    const lastBreak = before.lastIndexOf('\n');
    const line = before.split('\n').length;
    const column = position - lastBreak;
    bcCursor.textContent = `Baris ${formatNumber(line)}, Kolom ${formatNumber(column)}`;
  }

  function bcUpdateSize() {
    bcSize.textContent = formatBytes(bcByteSize(bcEditor.value));
  }

  function bcUpdateEditorMeta() {
    if (!bc.active) return;
    const language = bcLanguage(bc.active);
    bcBreadcrumb.textContent = bc.active;
    bcBreadcrumb.title = bc.active;
    bcFileLang.textContent = language;
    bcLanguageLabel.textContent = language;
    bcUpdateGutter();
    bcUpdateCursor();
    bcUpdateSize();
  }

  function bcShowEditor() {
    const file = bc.active ? bc.files.get(bc.active) : null;
    if (!file) {
      bcEditorPane.hidden = true;
      bcWelcome.hidden = false;
      bcBreadcrumb.textContent = '—';
      bcFileLang.textContent = 'Plain text';
      bcLanguageLabel.textContent = 'Plain text';
      bcSize.textContent = '0 B';
      bcCursor.textContent = 'Baris 1, Kolom 1';
      return;
    }

    bcWelcome.hidden = true;
    bcEditorPane.hidden = false;
    if (bcEditor.dataset.path !== file.path) {
      bcEditor.value = file.content;
      bcEditor.dataset.path = file.path;
      bcEditor.scrollTop = 0;
      bcEditor.scrollLeft = 0;
      bcGutter.scrollTop = 0;
    }
    bcUpdateEditorMeta();
  }

  function bcRenderTabs() {
    bcTabs.replaceChildren();
    if (!bc.open.length) {
      const empty = document.createElement('span');
      empty.className = 'bc-tabs-empty';
      empty.textContent = 'Belum ada file terbuka';
      bcTabs.append(empty);
      return;
    }

    for (const path of bc.open) {
      if (!bc.files.has(path)) continue;
      const tab = document.createElement('div');
      tab.className = `bc-tab${bc.active === path ? ' is-active' : ''}`;

      const main = document.createElement('button');
      main.type = 'button';
      main.className = 'bc-tab-main';
      main.dataset.openTabPath = path;
      main.setAttribute('role', 'tab');
      main.setAttribute('aria-selected', bc.active === path ? 'true' : 'false');
      main.title = path;

      const icon = document.createElement('span');
      icon.className = 'bc-tab-icon';
      icon.innerHTML = BC_FILE_ICON;
      const name = document.createElement('span');
      name.className = 'bc-tab-name';
      name.textContent = bcBaseName(path);
      main.append(icon, name);

      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'bc-tab-close';
      close.dataset.closeTabPath = path;
      close.setAttribute('aria-label', `Tutup tab ${path}`);
      close.title = 'Tutup tab';
      close.innerHTML = BC_CLOSE_ICON;

      tab.append(main, close);
      bcTabs.append(tab);
    }
  }

  function bcRenderTree() {
    bcTree.replaceChildren();
    if (!bc.files.size) {
      const empty = document.createElement('p');
      empty.className = 'bc-tree-empty';
      empty.textContent = 'Belum ada file. Klik + untuk membuat file pertama.';
      bcTree.append(empty);
      return;
    }

    const root = { folders: new Map(), files: [] };
    for (const path of [...bc.files.keys()].sort((a, b) => a.localeCompare(b, 'id', { numeric: true }))) {
      const parts = path.split('/');
      let node = root;
      for (let index = 0; index < parts.length - 1; index += 1) {
        const name = parts[index];
        const folderPath = parts.slice(0, index + 1).join('/');
        if (!node.folders.has(name)) {
          node.folders.set(name, { name, path: folderPath, folders: new Map(), files: [] });
        }
        node = node.folders.get(name);
      }
      node.files.push({ name: parts[parts.length - 1], path });
    }

    const fragment = document.createDocumentFragment();
    bcRenderTreeNode(root, fragment, 0);
    bcTree.append(fragment);
  }

  function bcRenderTreeNode(node, container, depth) {
    const folders = [...node.folders.values()].sort((a, b) => a.name.localeCompare(b.name, 'id', { numeric: true }));
    for (const folder of folders) {
      const collapsed = bc.collapsed.has(folder.path);
      const wrap = document.createElement('div');
      wrap.className = `bc-tree-folder${collapsed ? ' is-collapsed' : ''}`;

      const row = document.createElement('div');
      row.className = 'bc-tree-row bc-folder-row';
      row.style.setProperty('--depth', String(depth));

      const main = document.createElement('button');
      main.type = 'button';
      main.className = 'bc-tree-main';
      main.dataset.folderPath = folder.path;
      main.setAttribute('role', 'treeitem');
      main.setAttribute('aria-expanded', String(!collapsed));
      main.title = folder.path;

      const chevron = document.createElement('span');
      chevron.className = 'bc-chevron';
      chevron.innerHTML = BC_CHEVRON_ICON;
      const icon = document.createElement('span');
      icon.className = 'bc-tree-icon bc-folder-icon';
      icon.innerHTML = BC_FOLDER_ICON;
      const name = document.createElement('span');
      name.className = 'bc-tree-name';
      name.textContent = folder.name;

      main.append(chevron, icon, name);
      row.append(main);
      wrap.append(row);

      if (!collapsed) {
        const children = document.createElement('div');
        children.className = 'bc-tree-children';
        bcRenderTreeNode(folder, children, depth + 1);
        wrap.append(children);
      }
      container.append(wrap);
    }

    for (const file of node.files.sort((a, b) => a.name.localeCompare(b.name, 'id', { numeric: true }))) {
      const row = document.createElement('div');
      row.className = `bc-tree-row bc-file-row${bc.active === file.path ? ' is-active' : ''}`;
      row.style.setProperty('--depth', String(depth));

      const main = document.createElement('button');
      main.type = 'button';
      main.className = 'bc-tree-main';
      main.dataset.openPath = file.path;
      main.setAttribute('role', 'treeitem');
      main.title = file.path;
      main.setAttribute('aria-current', bc.active === file.path ? 'true' : 'false');

      const spacer = document.createElement('span');
      spacer.className = 'bc-tree-spacer';
      const icon = document.createElement('span');
      icon.className = 'bc-tree-icon';
      icon.innerHTML = BC_FILE_ICON;
      const name = document.createElement('span');
      name.className = 'bc-tree-name';
      name.textContent = file.name;

      main.append(spacer, icon, name);

      const actions = document.createElement('div');
      actions.className = 'bc-tree-actions';

      const renameBtn = document.createElement('button');
      renameBtn.type = 'button';
      renameBtn.className = 'bc-tree-action';
      renameBtn.dataset.renamePath = file.path;
      renameBtn.setAttribute('aria-label', `Ganti nama ${file.path}`);
      renameBtn.title = 'Ganti nama / pindahkan';
      renameBtn.innerHTML = BC_EDIT_ICON;

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'bc-tree-action danger';
      deleteBtn.dataset.deletePath = file.path;
      deleteBtn.setAttribute('aria-label', `Hapus ${file.path}`);
      deleteBtn.title = 'Hapus file';
      deleteBtn.innerHTML = BC_TRASH_ICON;

      actions.append(renameBtn, deleteBtn);
      row.append(main, actions);
      container.append(row);
    }
  }

  function bcRenderAll() {
    bcRenderTree();
    bcRenderTabs();
    bcShowEditor();
    bcUpdateSendState();
  }

  function bcOpenFile(path, { focus = true, persist = true } = {}) {
    if (!bc.files.has(path)) return;
    if (!bc.open.includes(path)) bc.open.push(path);
    bc.active = path;
    bcRenderTree();
    bcRenderTabs();
    bcShowEditor();
    if (window.matchMedia('(max-width: 860px)').matches) {
      bcSidebar.classList.remove('is-open');
    }
    if (focus) window.requestAnimationFrame(() => bcEditor.focus());
    if (persist) bcQueueSave();
  }

  function bcCloseTab(path) {
    bc.open = bc.open.filter((item) => item !== path);
    if (bc.active === path) {
      bc.active = bc.open.length ? bc.open[bc.open.length - 1] : null;
    }
    bcRenderAll();
    bcQueueSave();
  }

  function bcOpenDialog(mode, targetPath = '') {
    bcEnsureLoaded();
    bc.dialogMode = mode;
    bc.dialogPath = targetPath;
    bcClearDialogError();
    bcDialogField.hidden = false;
    bcDialogOk.classList.remove('is-danger');
    bcDialogInput.value = targetPath;

    if (mode === 'rename') {
      bcDialogTitle.textContent = 'Ganti nama / pindahkan file';
      bcDialogHint.textContent = 'Ubah path atau nama file. Isi file tetap aman.';
      bcDialogInput.placeholder = 'src/app.js';
      bcDialogOk.textContent = 'Simpan nama';
    } else if (mode === 'delete') {
      bcDialogTitle.textContent = 'Hapus file?';
      bcDialogHint.textContent = `“${targetPath}” akan dihapus dari BlueCode. File yang sudah dikirim ke daftar deploy tidak ikut terhapus.`;
      bcDialogField.hidden = true;
      bcDialogOk.textContent = 'Hapus file';
      bcDialogOk.classList.add('is-danger');
    } else {
      bcDialogTitle.textContent = 'File baru';
      bcDialogHint.textContent = 'Gunakan path seperti src/app.js. Folder dibuat otomatis.';
      bcDialogInput.placeholder = 'src/app.js';
      bcDialogInput.value = '';
      bcDialogOk.textContent = 'Buat file';
    }

    bcDialog.hidden = false;
    if (mode === 'delete') {
      window.requestAnimationFrame(() => bcDialogOk.focus());
    } else {
      window.requestAnimationFrame(() => {
        bcDialogInput.focus();
        bcDialogInput.select();
      });
    }
  }

  function bcCloseDialog() {
    const wasOpen = !bcDialog.hidden;
    bcDialog.hidden = true;
    bcClearDialogError();
    bcDialogOk.classList.remove('is-danger');
    if (wasOpen && !bluecodeApp.hidden) {
      window.requestAnimationFrame(() => {
        if (bc.active) bcEditor.focus();
        else bcNewFileBtn.focus();
      });
    }
  }

  function bcPathConflict(path) {
    const lower = path.toLowerCase();
    for (const existing of bc.files.keys()) {
      if (existing === bc.dialogPath) continue;
      const existingLower = existing.toLowerCase();
      if (existingLower === lower) return { kind: 'same', path: existing };
      if (existingLower.startsWith(`${lower}/`) || lower.startsWith(`${existingLower}/`)) {
        return { kind: 'blocked', path: existing };
      }
    }
    return null;
  }

  function bcSubmitDialog() {
    if (bc.dialogMode === 'delete') {
      const file = bc.files.get(bc.dialogPath);
      if (file) {
        bc.files.delete(file.path);
        bc.open = bc.open.filter((path) => path !== file.path);
        if (bc.active === file.path) bc.active = bc.open.length ? bc.open[bc.open.length - 1] : null;
        bcSaveNow();
        bcRenderAll();
        toast(`“${file.path}” dihapus dari BlueCode.`, 'info');
      }
      bcCloseDialog();
      return;
    }

    let path;
    try {
      path = bcNormalizePath(bcDialogInput.value);
    } catch (error) {
      bcSetDialogError(error.message);
      return;
    }

    const conflict = bcPathConflict(path);
    if (conflict) {
      bcSetDialogError(
        conflict.kind === 'same'
          ? `File “${conflict.path}” sudah ada. Pakai path lain atau buka file tersebut.`
          : `Path bertabrakan dengan file “${conflict.path}”. Satu path tidak bisa menjadi file sekaligus folder.`
      );
      return;
    }

    if (bc.dialogMode === 'rename') {
      const file = bc.files.get(bc.dialogPath);
      if (!file) {
        bcSetDialogError('File asal tidak ditemukan. Tutup dialog lalu pilih file lagi.');
        return;
      }
      if (path !== file.path) {
        bc.files.delete(file.path);
        bc.files.set(path, { path, content: file.content });
        bc.open = bc.open.map((item) => (item === file.path ? path : item));
        if (bc.active === file.path) bc.active = path;
        bcEditor.dataset.path = '';
      }
      bcSaveNow();
      bcRenderAll();
      bcCloseDialog();
      toast('Nama file diperbarui.', 'success', 3000);
      return;
    }

    if (bc.files.has(path)) {
      bcSetDialogError(`File “${path}” sudah ada.`);
      return;
    }
    bc.files.set(path, { path, content: '' });
    bc.active = path;
    if (!bc.open.includes(path)) bc.open.push(path);
    bcEditor.dataset.path = '';
    bcSaveNow();
    bcRenderAll();
    bcCloseDialog();
    toast(`File “${path}” dibuat. Mulai ketik kodenya.`, 'success', 4200);
    window.requestAnimationFrame(() => bcEditor.focus());
  }

  function bcLoadDemo() {
    const demo = Object.values(BC_TEMPLATES).map(([path, content]) => ({ path, content }));
    const conflicts = demo.filter((item) => bc.files.has(item.path));
    if (conflicts.length) {
      const approved = window.confirm(
        `Contoh akan menimpa ${conflicts.length} file yang sudah ada (${conflicts.map((item) => item.path).join(', ')}). Lanjutkan?`
      );
      if (!approved) return;
    }
    for (const item of demo) {
      bc.files.set(item.path, { path: item.path, content: item.content });
    }
    bc.collapsed.clear();
    bc.open = [...new Set(['index.html', ...bc.open])].filter((path) => bc.files.has(path));
    bc.active = 'index.html';
    bcEditor.dataset.path = '';
    bcSaveNow();
    bcRenderAll();
    toast('Contoh BlueCode dimuat. Edit sesukamu lalu kirim ke Deploy.', 'success', 5400);
    window.requestAnimationFrame(() => bcEditor.focus());
  }

  async function bcImportFiles(fileList) {
    bcEnsureLoaded();
    const files = Array.from(fileList || []);
    let added = 0;
    let skipped = 0;
    let tooLarge = 0;
    let failed = 0;
    let firstPath = '';

    for (const file of files) {
      if (file.size > BC_MAX_FILE) {
        tooLarge += 1;
        continue;
      }
      let path;
      try { path = bcNormalizePath(file.name); } catch {
        skipped += 1;
        continue;
      }
      if (bc.files.has(path)) {
        skipped += 1;
        continue;
      }
      let content;
      try { content = await file.text(); } catch {
        failed += 1;
        continue;
      }
      bc.files.set(path, { path, content });
      if (!firstPath) firstPath = path;
      added += 1;
    }

    if (added) {
      if (firstPath) bcOpenFile(firstPath, { focus: false });
      bcSaveNow();
      bcRenderAll();
    }

    const parts = [];
    if (added) parts.push(`${formatNumber(added)} file diimpor`);
    if (skipped) parts.push(`${formatNumber(skipped)} dilewati (nama sama/tidak valid)`);
    if (tooLarge) parts.push(`${formatNumber(tooLarge)} terlalu besar (maks. 300 KB)`);
    if (failed) parts.push(`${formatNumber(failed)} gagal dibaca`);
    toast(parts.length ? parts.join(' · ') : 'Tidak ada file yang bisa diimpor.', added ? 'success' : 'warn', 6000);
  }

  function bcOpen() {
    bcEnsureLoaded();
    bluecodeApp.hidden = false;
    document.body.classList.add('bc-open');
    bcSidebar.classList.remove('is-open');
    pageMain.inert = true;
    pageHeader.inert = true;
    bcRenderAll();
    if (bc.active) {
      window.requestAnimationFrame(() => bcEditor.focus());
    }
  }

  function bcClose({ restoreFocus = true } = {}) {
    if (!bluecodeApp.hidden) {
      bcSaveNow();
      bluecodeApp.hidden = true;
      document.body.classList.remove('bc-open');
      bcSidebar.classList.remove('is-open');
      pageMain.inert = false;
      pageHeader.inert = false;
      bcCloseDialog();
    }
    if (restoreFocus) {
      window.requestAnimationFrame(() => openBlueCodeBtn.focus({ preventScroll: true }));
    }
  }

  function bcSendToDeploy() {
    bcEnsureLoaded();
    if (state.deploying) {
      toast('Deploy sedang berjalan. Tunggu selesai sebelum mengirim file baru dari BlueCode.', 'warn', 5600);
      return;
    }
    if (!bc.files.size) {
      toast('BlueCode masih kosong. Buat file dulu sebelum dikirim.', 'info');
      bcOpenDialog('new');
      return;
    }

    const entries = [...bc.files.values()].map((file) => {
      const name = bcBaseName(file.path);
      return {
        file: new File([file.content], name, { type: bcMime(file.path), lastModified: Date.now() }),
        path: file.path,
      };
    });
    const total = entries.length;

    addFileEntries(entries);
    bcClose({ restoreFocus: false });

    window.setTimeout(() => {
      const target = state.connected ? filesCard : connectCard;
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (!state.connected) {
        toast(`${formatNumber(total)} file BlueCode masuk daftar. Hubungkan repository untuk deploy.`, 'info', 6200);
      }
    }, 160);
  }

  /* ============================================================
     Deploy state
     ============================================================ */

  function updateDeployState() {
    const hasSelected = state.files.some((file) => file.included);
    const ready = state.connected && Boolean(state.token);
    deployBtn.disabled = state.deploying || !ready || !hasSelected;
    if (!state.deploying) {
      branchSelect.disabled = !ready;
    }
    deployBtn.title = state.deploying
      ? 'Deploy sedang berjalan'
      : !ready
        ? 'Hubungkan repository terlebih dahulu'
        : !hasSelected
          ? 'Pilih minimal satu file'
          : '';
    retryDeployBtn.disabled = state.deploying || !ready || !hasSelected;
    retryDeployBtn.title = state.deploying
      ? 'Deploy sedang berjalan'
      : !ready
        ? 'Hubungkan repository terlebih dahulu'
        : !hasSelected
          ? 'Pilih minimal satu file'
          : 'Ulangi deploy dengan pengaturan yang sama';
  }

  function setDeployingUI(active) {
    connectCard.inert = active;
    filesCard.inert = active;
    commitCard.setAttribute('aria-busy', active ? 'true' : 'false');
    commitMessage.disabled = active;
    branchSelect.disabled = active || !state.connected || !state.token;
    deployBtn.disabled = true;
    deployBtn.innerHTML = active
      ? '<span class="spinner"></span><span>Men-deploy…</span>'
      : DEPLOY_BTN_HTML;
    document.body.classList.toggle('is-deploying', active);
  }

  function setProgress(value) {
    const percent = Math.max(0, Math.min(100, Math.round(value)));
    progressFill.style.width = `${percent}%`;
    progressPercent.textContent = `${percent}%`;
    progressTrack.setAttribute('aria-valuenow', String(percent));
  }

  function setStep(step, status, note) {
    const item = deploySteps.querySelector(`[data-step="${step}"]`);
    if (!item) return;
    item.classList.remove('is-active', 'is-done', 'is-error');
    if (status === 'active') {
      item.classList.add('is-active');
      state.currentStep = step;
    } else if (status === 'done') {
      item.classList.add('is-done');
    } else if (status === 'error') {
      item.classList.add('is-error');
    }
    if (note !== undefined) {
      const noteElement = item.querySelector('.step-note');
      if (noteElement) noteElement.textContent = note;
    }
  }

  function resetProgress() {
    setProgress(0);
    state.currentStep = null;
    for (const item of deploySteps.querySelectorAll('li')) {
      item.classList.remove('is-active', 'is-done', 'is-error');
      const note = item.querySelector('.step-note');
      if (note) note.textContent = '';
    }
    deployLog.innerHTML = '';
  }

  function logLine(message, tone = '') {
    const line = document.createElement('div');
    line.className = `log-line${tone ? ` ${tone}` : ''}`;
    const time = document.createElement('span');
    time.className = 'log-time';
    time.textContent = clockFormat.format(new Date());
    const text = document.createElement('span');
    text.textContent = message;
    line.append(time, text);
    deployLog.append(line);
    deployLog.scrollTop = deployLog.scrollHeight;
  }

  /* ============================================================
     Deploy flow
     ============================================================ */

  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const commaIndex = result.indexOf(',');
        if (commaIndex === -1) {
          reject(new Error(`Gagal membaca "${file.name}".`));
          return;
        }
        resolve(result.slice(commaIndex + 1));
      };
      reader.onerror = () => reject(new Error(`Gagal membaca "${file.name}".`));
      reader.onabort = () => reject(new Error(`Pembacaan "${file.name}" dibatalkan.`));
      reader.readAsDataURL(file);
    });
  }

  async function deploy() {
    if (state.deploying || !state.connected || !state.repo) return;

    const token = state.token;
    if (!token) {
      toast('Sesi token di memori sudah kosong. Hubungkan ulang repository.', 'error');
      return;
    }

    const branch = branchSelect.value;
    if (!branch) {
      toast('Pilih branch tujuan terlebih dahulu.', 'error');
      return;
    }

    const selectedFiles = state.files.filter((file) => file.included);
    if (!selectedFiles.length) {
      toast('Pilih minimal satu file untuk di-deploy.', 'error');
      return;
    }

    if (selectedFiles.length > MAX_TREE_ENTRIES) {
      toast(`Terlalu banyak file (${formatNumber(selectedFiles.length)}). Maksimum 100.000 file per commit.`, 'error', 7000);
      return;
    }

    const targetDir = cleanRelativePath(targetDirInput.value.trim());
    if (targetDirInput.value.trim() && !targetDir) {
      toast('Folder tujuan tidak valid. Gunakan path sederhana seperti "public/assets".', 'error', 6000);
      return;
    }

    const entries = selectedFiles.map((file) => ({
      file: file.file,
      path: file.path,
      effectivePath: joinRepoPath(targetDir, file.path),
    }));

    const duplicateCheck = new Set();
    for (const entry of entries) {
      if (duplicateCheck.has(entry.effectivePath)) {
        toast(`Path duplikat terdeteksi: ${entry.effectivePath}`, 'error');
        return;
      }
      duplicateCheck.add(entry.effectivePath);
    }

    const message = (commitMessage.value.trim() || `Deploy ${formatNumber(selectedFiles.length)} file via Repotools`).slice(0, 4000);
    const firstCommit = state.branches.length === 0;
    const repo = state.repo;
    const apiBase = `/repos/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}`;
    const blobTotal = entries.length;

    state.deploying = true;
    setDeployingUI(true);
    hideSuccess();
    progressPanel.hidden = false;
    resetProgress();
    setStep('prepare', 'active');
    setProgress(2);
    logLine(`Memulai deploy ${formatNumber(blobTotal)} file ke ${repo.fullName}@${branch}.`);

    try {
      /* 1. Baca branch / commit terakhir */
      let headSha = null;
      let baseTreeSha = null;

      try {
        const ref = await github(`${apiBase}/git/ref/${encodeRefPath(`heads/${branch}`)}`, { token });
        headSha = ref.object.sha;
        logLine(`Branch ${branch} ditemukan (${headSha.slice(0, 7)}).`);
        const headCommit = await github(`${apiBase}/git/commits/${headSha}`, { token });
        baseTreeSha = headCommit.tree.sha;
      } catch (error) {
        if ((error.status === 404 || error.status === 409) && firstCommit) {
          logLine('Repository masih kosong — commit pertama akan dibuat.', 'warn');
        } else if (error.status === 404 || error.status === 409) {
          const branchError = new Error(`Branch "${branch}" tidak ditemukan atau tidak bisa diakses. Muat ulang halaman lalu pilih branch lagi.`);
          branchError.status = error.status;
          throw branchError;
        } else {
          throw error;
        }
      }

      setStep('prepare', 'done', headSha ? headSha.slice(0, 7) : 'baru');
      setProgress(5);

      /* 2. Upload blob (dengan concurrency terbatas) */
      setStep('blobs', 'active', `0/${formatNumber(blobTotal)}`);
      logLine(`Meng-upload ${formatNumber(blobTotal)} file…`);

      const treeEntries = new Array(blobTotal);
      let completed = 0;
      let cursor = 0;
      let firstUploadError = null;

      const worker = async () => {
        while (!firstUploadError) {
          const index = cursor;
          cursor += 1;
          if (index >= blobTotal) return;

          const entry = entries[index];
          try {
            const content = await fileToBase64(entry.file);
            const blob = await github(`${apiBase}/git/blobs`, {
              method: 'POST',
              token,
              body: { content, encoding: 'base64' },
            });
            treeEntries[index] = {
              path: entry.effectivePath,
              mode: '100644',
              type: 'blob',
              sha: blob.sha,
            };
            completed += 1;
            setProgress(5 + Math.round((completed / blobTotal) * 79));
            setStep('blobs', 'active', `${formatNumber(completed)}/${formatNumber(blobTotal)}`);
          } catch (error) {
            if (!firstUploadError) {
              const wrapped = new Error(`Gagal upload "${entry.effectivePath}": ${error.message}`);
              wrapped.status = error.status;
              firstUploadError = wrapped;
            }
            return;
          }
        }
      };

      const workers = Array.from(
        { length: Math.min(UPLOAD_CONCURRENCY, blobTotal) },
        () => worker()
      );
      await Promise.allSettled(workers);
      if (firstUploadError) throw firstUploadError;
      if (treeEntries.some((entry) => !entry)) {
        throw new Error('Tidak semua file berhasil di-upload. Coba lagi.');
      }

      setStep('blobs', 'done', `${formatNumber(blobTotal)}/${formatNumber(blobTotal)}`);
      setProgress(84);
      logLine(`${formatNumber(blobTotal)} file berhasil di-upload sebagai blob.`);

      /* 3. Buat tree */
      setStep('tree', 'active');
      logLine('Membuat tree baru…');
      const treePayload = { tree: treeEntries };
      if (baseTreeSha) treePayload.base_tree = baseTreeSha;
      const tree = await github(`${apiBase}/git/trees`, {
        method: 'POST',
        token,
        body: treePayload,
      });
      setStep('tree', 'done', tree.sha.slice(0, 7));
      setProgress(88);
      logLine(`Tree ${tree.sha.slice(0, 7)} dibuat.`);

      /* 4. Buat commit */
      setStep('commit', 'active');
      const commitPayload = { message, tree: tree.sha };
      if (headSha) commitPayload.parents = [headSha];
      const commit = await github(`${apiBase}/git/commits`, {
        method: 'POST',
        token,
        body: commitPayload,
      });
      setStep('commit', 'done', commit.sha.slice(0, 7));
      setProgress(93);
      logLine(`Commit ${commit.sha.slice(0, 7)} dibuat.`);

      /* 5. Update / buat ref branch */
      setStep('ref', 'active');
      if (headSha) {
        await github(`${apiBase}/git/refs/${encodeRefPath(`heads/${branch}`)}`, {
          method: 'PATCH',
          token,
          body: { sha: commit.sha, force: false },
        });
      } else {
        await github(`${apiBase}/git/refs`, {
          method: 'POST',
          token,
          body: { ref: `refs/heads/${branch}`, sha: commit.sha },
        });
      }
      setStep('ref', 'done');
      setProgress(100);
      logLine(`File berhasil masuk ke repository — ${formatNumber(blobTotal)} file di branch ${branch}.`, 'success');

      successFileCount.textContent = `${formatNumber(blobTotal)} file`;
      successRepoName.textContent = repo.fullName;
      successSha.textContent = commit.sha.slice(0, 7);
      successBranch.textContent = branch;
      successLink.href = safeGitHubHref(commit.html_url, repo.url);
      successPanel.hidden = false;
      toast(`File berhasil masuk ke ${repo.fullName}!`, 'success', 6500);

      if (firstCommit) {
        try {
          const branches = await fetchBranches(repo.owner, repo.name, token);
          state.branches = branches;
          populateBranches(branch);
        } catch {
          /* branch tetap bisa dipakai walau refresh gagal */
        }
      }

      refreshAutoMessage();
    } catch (error) {
      console.error(error);
      if (state.currentStep) setStep(state.currentStep, 'error');
      const context = {
        step: state.currentStep,
        repo: repo.fullName,
        branch,
        fileCount: blobTotal,
      };
      const diagnosis = showFailure(error, context);
      logLine(`Masalah: ${diagnosis.summary}`, 'error');
      for (const step of diagnosis.steps) logLine(`Perbaikan: ${step}`, 'error');
      toast('Deploy gagal — lihat “Masalah” dan “Cara memperbaiki” di panel error.', 'error', 7200);
    } finally {
      state.deploying = false;
      setDeployingUI(false);
      updateDeployState();
    }
  }

  /* ============================================================
     Event listeners
     ============================================================ */

  function clearDragHighlight() {
    dragDepth = 0;
    dropzone.classList.remove('is-drag');
  }

  dropzone.addEventListener('click', (event) => {
    if (event.target.closest('button, input')) return;
    if (state.deploying || state.reading) return;
    folderInput.click();
  });

  dropzone.addEventListener('dragenter', (event) => {
    event.preventDefault();
    if (state.deploying || state.reading) return;
    dragDepth += 1;
    dropzone.classList.add('is-drag');
  });

  dropzone.addEventListener('dragover', (event) => {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  });

  dropzone.addEventListener('dragleave', (event) => {
    event.preventDefault();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dropzone.classList.remove('is-drag');
  });

  dropzone.addEventListener('drop', handleDrop);
  window.addEventListener('dragend', clearDragHighlight);
  window.addEventListener('dragover', (event) => event.preventDefault());
  window.addEventListener('drop', (event) => event.preventDefault());

  pickFolderBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    if (!state.deploying && !state.reading) folderInput.click();
  });

  pickFilesBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    if (!state.deploying && !state.reading) fileInput.click();
  });

  folderInput.addEventListener('change', () => handleInputFiles(folderInput, true));
  fileInput.addEventListener('change', () => handleInputFiles(fileInput, false));

  fileList.addEventListener('change', (event) => {
    const checkbox = event.target.closest('input[type="checkbox"][data-id]');
    if (!checkbox) return;
    const id = Number(checkbox.dataset.id);
    const file = state.files.find((item) => item.id === id);
    if (!file) return;
    file.included = checkbox.checked;
    const row = checkbox.closest('.file-row');
    if (row) row.classList.toggle('excluded', !file.included);
    hideSuccess();
    updateFileSummaryOnly();
    refreshAutoMessage();
    updateDeployState();
  });

  fileList.addEventListener('click', (event) => {
    const removeBtn = event.target.closest('[data-remove-id]');
    if (!removeBtn) return;
    const id = Number(removeBtn.dataset.removeId);
    state.files = state.files.filter((file) => file.id !== id);
    hideSuccess();
    renderFiles();
    refreshAutoMessage();
    updateDeployState();
  });

  selectAllBtn.addEventListener('click', () => {
    if (!state.files.length) return;
    const allSelected = state.files.every((file) => file.included);
    for (const file of state.files) file.included = !allSelected;
    hideSuccess();
    renderFiles();
    refreshAutoMessage();
    updateDeployState();
  });

  clearFilesBtn.addEventListener('click', () => {
    if (!state.files.length) return;
    const approved = window.confirm('Hapus semua file dari daftar? File di perangkat tidak akan terhapus.');
    if (!approved) return;
    state.files = [];
    hideSuccess();
    renderFiles();
    refreshAutoMessage();
    updateDeployState();
    toast('Semua file dihapus dari daftar.', 'info');
  });

  targetDirInput.addEventListener('blur', () => {
    const cleaned = cleanRelativePath(targetDirInput.value.trim());
    targetDirInput.value = cleaned;
  });

  ignorePatternsInput.addEventListener('change', () => {
    globCache.clear();
  });

  commitMessage.addEventListener('input', () => {
    state.messageTouched = commitMessage.value.trim().length > 0;
    hideSuccess();
  });

  branchSelect.addEventListener('change', hideSuccess);

  connectBtn.addEventListener('click', connectRepo);
  connectForm.addEventListener('submit', (event) => {
    event.preventDefault();
  });

  repoUrlInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      connectRepo();
    }
  });

  tokenInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      connectRepo();
    }
  });

  toggleTokenBtn.addEventListener('click', () => {
    setTokenVisibility(tokenInput.type === 'password');
  });

  modeAccountBtn.addEventListener('click', () => setMode('account', { focus: true }));
  modeGuestBtn.addEventListener('click', () => setMode('guest', { focus: true, resetNote: true }));

  loginForm.addEventListener('submit', (event) => {
    event.preventDefault();
    loginWithToken();
  });

  toggleLoginTokenBtn.addEventListener('click', () => {
    setLoginTokenVisibility(loginTokenInput.type === 'password');
  });

  loginTokenInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      loginWithToken();
    }
  });

  skipToGuestBtn.addEventListener('click', () => {
    enterGuestMode('Mode 2 aktif. Tempel link repository dan token untuk terhubung.', { silent: true, focus: true });
  });

  logoutBtn.addEventListener('click', logoutAccount);
  repoSearchInput.addEventListener('input', renderRepoList);
  reloadReposBtn.addEventListener('click', () => loadRepos({ reset: true }));
  loadMoreReposBtn.addEventListener('click', () => loadRepos({ reset: false }));

  guestFallbackBtn.addEventListener('click', () => {
    enterGuestMode('Mode 2 aktif. Repo yang tidak muncul di daftar bisa dihubungkan lewat link di bawah.', { silent: true, focus: true });
  });

  guestClearTokenBtn.addEventListener('click', () => {
    state.pendingToken = '';
    state.guestUseLoginToken = false;
    tokenInput.value = '';
    updateGuestTokenNote();
    toast('Token dari login dihapus dari Mode 2. Masukkan token lain jika perlu.', 'info');
    tokenInput.focus();
  });

  repoList.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-repo-owner]');
    if (!btn) return;
    selectRepoFromList(btn.dataset.repoOwner, btn.dataset.repoName);
  });

  accountAvatar.addEventListener('error', () => {
    if (accountAvatar.dataset.fallback) {
      accountAvatar.hidden = true;
      return;
    }
    accountAvatar.dataset.fallback = '1';
    accountAvatar.src = 'icons/icon-192.png';
  });

  changeRepoBtn.addEventListener('click', () => disconnectRepo());
  deployBtn.addEventListener('click', deploy);

  retryDeployBtn.addEventListener('click', () => {
    if (state.deploying) return;
    hideSuccess();
    deploy();
  });

  copyErrorBtn.addEventListener('click', async () => {
    const copied = await copyText(failureDetailsText());
    toast(
      copied ? 'Detail error disalin ke clipboard.' : 'Clipboard diblokir browser. Buka “Detail teknis” lalu salin manual.',
      copied ? 'success' : 'warn'
    );
  });

  dismissErrorBtn.addEventListener('click', () => {
    failurePanel.hidden = true;
  });

  helpBtn.addEventListener('click', openHelp);
  closeHelpBtn.addEventListener('click', closeHelp);
  closeHelpBtn2.addEventListener('click', closeHelp);

  openBlueCodeBtn.addEventListener('click', bcOpen);
  openTerminalBtn.addEventListener('click', () => {
    if (window.RepotoolsTerminal && typeof window.RepotoolsTerminal.open === 'function') {
      window.RepotoolsTerminal.open();
    } else {
      toast('Terminal belum siap. Muat ulang halaman lalu coba lagi.', 'error');
    }
  });

  window.addEventListener('repotools:open-bluecode', (event) => {
    const detail = event && event.detail ? event.detail : {};
    bcEnsureLoaded();
    bcOpen();
    if (typeof detail.path === 'string' && detail.path.trim()) {
      let path;
      try { path = bcNormalizePath(detail.path.trim()); } catch { path = null; }
      if (path) {
        if (!bc.files.has(path)) {
          bc.files.set(path, { path, content: typeof detail.content === 'string' ? detail.content : '' });
          bcSaveNow();
        }
        bcOpenFile(path);
      }
    }
  });
  bcCloseBtn.addEventListener('click', () => bcClose());
  bcExplorerToggle.addEventListener('click', () => bcSidebar.classList.toggle('is-open'));
  bcNewFileBtn.addEventListener('click', () => bcOpenDialog('new'));
  bcTabNewBtn.addEventListener('click', () => bcOpenDialog('new'));
  bcWelcomeNewBtn.addEventListener('click', () => bcOpenDialog('new'));
  bcDemoBtn.addEventListener('click', bcLoadDemo);
  bcWelcomeDemoBtn.addEventListener('click', bcLoadDemo);
  bcSendBtn.addEventListener('click', bcSendToDeploy);
  bcImportBtn.addEventListener('click', () => bcImportInput.click());
  bcImportInput.addEventListener('change', async () => {
    const files = bcImportInput.files;
    await bcImportFiles(files);
    bcImportInput.value = '';
  });

  bcTree.addEventListener('click', (event) => {
    const renameBtn = event.target.closest('[data-rename-path]');
    if (renameBtn) {
      bcOpenDialog('rename', renameBtn.dataset.renamePath);
      return;
    }
    const deleteBtn = event.target.closest('[data-delete-path]');
    if (deleteBtn) {
      bcOpenDialog('delete', deleteBtn.dataset.deletePath);
      return;
    }
    const folder = event.target.closest('[data-folder-path]');
    if (folder) {
      const path = folder.dataset.folderPath;
      if (bc.collapsed.has(path)) bc.collapsed.delete(path);
      else bc.collapsed.add(path);
      bcRenderTree();
      return;
    }
    const file = event.target.closest('[data-open-path]');
    if (file) bcOpenFile(file.dataset.openPath);
  });

  bcTabs.addEventListener('click', (event) => {
    const closeBtn = event.target.closest('[data-close-tab-path]');
    if (closeBtn) {
      bcCloseTab(closeBtn.dataset.closeTabPath);
      return;
    }
    const tab = event.target.closest('[data-open-tab-path]');
    if (tab) bcOpenFile(tab.dataset.openTabPath);
  });

  bcEditor.addEventListener('input', () => {
    if (!bc.active) return;
    const file = bc.files.get(bc.active);
    if (!file) return;
    file.content = bcEditor.value;
    bcUpdateGutter();
    bcUpdateCursor();
    bcUpdateSize();
    bcUpdateSendState();
    bcQueueSave();
  });

  bcEditor.addEventListener('keyup', bcUpdateCursor);
  bcEditor.addEventListener('click', bcUpdateCursor);
  bcEditor.addEventListener('select', bcUpdateCursor);
  bcEditor.addEventListener('scroll', () => {
    bcGutter.scrollTop = bcEditor.scrollTop;
  });

  bcEditor.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      bcSaveNow();
      toast('Draft BlueCode disimpan di browser.', 'success', 2400);
      return;
    }

    if (event.key === 'Tab') {
      event.preventDefault();
      const indent = ' '.repeat(BC_TAB_SIZE);
      bcEditor.setRangeText(indent, bcEditor.selectionStart, bcEditor.selectionEnd, 'end');
      bcEditor.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }

    if (event.key === 'Enter' && bcEditor.selectionStart === bcEditor.selectionEnd) {
      const value = bcEditor.value;
      const start = bcEditor.selectionStart;
      const lineStart = value.lastIndexOf('\n', start - 1) + 1;
      const line = value.slice(lineStart, start);
      const indentMatch = line.match(/^[ \t]*/);
      const indent = indentMatch ? indentMatch[0] : '';
      const previous = value[start - 1];
      const next = value[start];
      let insert = `\n${indent}`;
      let caret = start + insert.length;

      if (previous === '{' && next === '}') {
        insert = `\n${indent}${' '.repeat(BC_TAB_SIZE)}\n${indent}`;
        caret = start + 1 + indent.length + BC_TAB_SIZE;
      } else if (previous === '{' || previous === '[') {
        insert += ' '.repeat(BC_TAB_SIZE);
        caret = start + insert.length;
      } else {
        event.preventDefault();
        bcEditor.setRangeText(insert, start, start, 'end');
        bcEditor.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }

      event.preventDefault();
      bcEditor.setRangeText(insert, start, start, 'end');
      bcEditor.setSelectionRange(caret, caret);
      bcEditor.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });

  bcDialogForm.addEventListener('submit', (event) => {
    event.preventDefault();
    bcSubmitDialog();
  });
  bcDialogClose.addEventListener('click', bcCloseDialog);
  bcDialogCancel.addEventListener('click', bcCloseDialog);
  bcDialog.addEventListener('click', (event) => {
    if (event.target === bcDialog) bcCloseDialog();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !bluecodeApp.hidden && !bcDialog.hidden) {
      event.preventDefault();
      bcCloseDialog();
    }
  });

  helpDialog.addEventListener('click', (event) => {
    if (event.target !== helpDialog) return;
    const rect = helpDialog.getBoundingClientRect();
    const inside =
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom;
    if (!inside) closeHelp();
  });

  repoAvatar.addEventListener('error', () => {
    repoAvatar.hidden = true;
  });

  window.addEventListener('beforeunload', (event) => {
    if (state.deploying) {
      event.preventDefault();
      event.returnValue = '';
    }
  });

  /* ============================================================
     Boot
     ============================================================ */

  (function init() {
    setupSecurityBanner();

    const removedLegacyToken = purgeLegacyTokenStorage();
    migrateLegacyStorage();

    repoUrlInput.value = storageGet(STORAGE.repo) || '';
    tokenInput.value = '';
    setTokenVisibility(false);
    loginTokenInput.value = '';
    setLoginTokenVisibility(false);
    resetAccountView();
    ignorePatternsInput.value = DEFAULT_IGNORES;
    resetBranchSelect();
    setProgress(0);
    refreshAutoMessage();
    updateDeployState();
    setMode('account');

    if (removedLegacyToken) {
      toast('Token lama di localStorage/sessionStorage telah dihapus. Masukkan ulang token; Repotools tidak menyimpan PAT secara permanen.', 'warn', 7600);
    }

    const openTarget = new URLSearchParams(window.location.search).get('open');
    if (openTarget === 'terminal') {
      window.setTimeout(() => {
        if (window.RepotoolsTerminal && typeof window.RepotoolsTerminal.open === 'function') {
          window.RepotoolsTerminal.open();
        }
      }, 260);
    } else if (openTarget === 'bluecode') {
      window.setTimeout(() => bcOpen(), 260);
    }
  })();
})();
