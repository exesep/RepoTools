/* ============================================================
   Repotools Terminal
   - Sandbox: shell + virtual filesystem + simulasi pkg/proot-distro
     di browser (tersimpan di localStorage).
   - Real: klien protokol ttyd (WebSocket) ke Termux/Linux asli.
   ============================================================ */

(() => {
  'use strict';

  const app = document.getElementById('terminalApp');
  if (!app) return;

  const host = document.getElementById('termHost');
  const badge = document.getElementById('termBadge');
  const banner = document.getElementById('termBanner');
  const realBtn = document.getElementById('termRealBtn');
  const bannerReal = document.getElementById('termBannerReal');
  const clearBtn = document.getElementById('termClearBtn');
  const closeBtn = document.getElementById('termCloseBtn');
  const statusLeft = document.getElementById('termStatusLeft');
  const statusRight = document.getElementById('termStatusRight');
  const modal = document.getElementById('termModal');
  const connectForm = document.getElementById('termConnectForm');
  const wsUrlInput = document.getElementById('termWsUrl');
  const authTokenInput = document.getElementById('termAuthToken');
  const modalClose = document.getElementById('termModalClose');
  const modalCancel = document.getElementById('termModalCancel');
  const modalError = document.getElementById('termModalError');
  const connectBtn = document.getElementById('termConnectBtn');

  const STORAGE_KEY = 'repotools.terminal.v1';
  const HOME = '/home/u0_a123';

  const C = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
    white: '\x1b[37m',
    bgreen: '\x1b[1;32m',
    bblue: '\x1b[1;34m',
    bcyan: '\x1b[1;36m',
    bred: '\x1b[1;31m',
    byellow: '\x1b[1;33m',
  };

  const PACKAGES = {
    bash: { version: '5.2.26', size: '1.2 MB', desc: 'GNU Bourne Again SHell', base: true },
    coreutils: { version: '9.5', size: '1.8 MB', desc: 'GNU core utilities', base: true },
    git: { version: '2.45.2', size: '9.4 MB', desc: 'Fast, scalable, distributed revision control', cmd: 'git' },
    curl: { version: '8.8.0', size: '2.1 MB', desc: 'Command line tool for transferring data with URL syntax', cmd: 'curl' },
    wget: { version: '1.24.5', size: '1.4 MB', desc: 'Network downloader', cmd: 'wget' },
    python: { version: '3.12.4', size: '24.6 MB', desc: 'Python 3 programming language', cmd: 'python' },
    nodejs: { version: '22.5.1', size: '18.2 MB', desc: 'Node.js JavaScript runtime', cmd: 'node' },
    nano: { version: '8.1', size: '620 KB', desc: 'Small, friendly text editor', cmd: 'nano' },
    vim: { version: '9.1.0500', size: '2.5 MB', desc: 'Vi IMproved text editor', cmd: 'vim' },
    'openssh': { version: '9.7p1', size: '3.6 MB', desc: 'Secure shell client and server', cmd: 'ssh' },
    'proot-distro': { version: '4.17.1', size: '60 KB', desc: 'Manage Linux distributions with proot', cmd: 'proot-distro' },
    'termux-api': { version: '0.51.0', size: '80 KB', desc: 'Termux:API command line tools', cmd: 'termux-battery-status' },
    clang: { version: '18.1.2', size: '62 MB', desc: 'C/C++ compiler (LLVM)', cmd: 'clang' },
    make: { version: '4.4.1', size: '340 KB', desc: 'GNU make build tool', cmd: 'make' },
    ruby: { version: '3.3.3', size: '14.8 MB', desc: 'Ruby programming language', cmd: 'ruby' },
    php: { version: '8.3.8', size: '13.2 MB', desc: 'PHP scripting language', cmd: 'php' },
    golang: { version: '1.22.5', size: '72 MB', desc: 'Go programming language', cmd: 'go' },
    rust: { version: '1.79.0', size: '88 MB', desc: 'Rust programming language', cmd: 'rustc' },
    'openjdk-17': { version: '17.0.11', size: '96 MB', desc: 'OpenJDK 17 runtime and tools', cmd: 'java' },
    sqlite: { version: '3.46.0', size: '1.1 MB', desc: 'SQLite database engine', cmd: 'sqlite3' },
    tmux: { version: '3.4', size: '520 KB', desc: 'Terminal multiplexer', cmd: 'tmux' },
    neofetch: { version: '7.1.0', size: '120 KB', desc: 'Fast system information tool', cmd: 'neofetch' },
    htop: { version: '3.3.0', size: '210 KB', desc: 'Interactive process viewer', cmd: 'htop' },
    zsh: { version: '5.9', size: '2.2 MB', desc: 'Z shell', cmd: 'zsh' },
    fish: { version: '3.7.1', size: '2.8 MB', desc: 'Friendly interactive shell', cmd: 'fish' },
    ffmpeg: { version: '7.0.2', size: '38 MB', desc: 'Multimedia framework', cmd: 'ffmpeg' },
    'tsu': { version: '1.0', size: '120 KB', desc: 'Root shell for Termux (rooted device)', cmd: 'tsu' },
  };

  const DISTROS = {
    alpine: { version: '3.20', size: '3.2 MB' },
    debian: { version: '12 (bookworm)', size: '24 MB' },
    ubuntu: { version: '24.04 LTS', size: '28 MB' },
    archlinux: { version: '2024.06', size: '36 MB' },
    fedora: { version: '40', size: '42 MB' },
    kali: { version: '2024.2', size: '54 MB' },
  };

  const BASE_INSTALLED = ['bash', 'coreutils', 'git', 'curl', 'proot-distro'];

  const DEFAULT_FILES = {
    [`${HOME}/README.md`]: `# Repotools Terminal (sandbox)

Ini terminal sandbox di browser dengan filesystem virtual.
Coba perintah:

  pkg update
  pkg install nodejs
  proot-distro install alpine
  proot-distro login alpine
  init
  neofetch
  help

Untuk shell Termux asli, klik "Termux asli" dan hubungkan ke ttyd.
`,
    [`${HOME}/projects/hello.txt`]: 'Halo dari virtual filesystem Repotools!\n',
    '/etc/motd': 'Repotools sandbox — bukan Termux asli.\n',
    '/root/.profile': '# Profil root untuk distro proot (sandbox)\n',
  };

  const DEFAULT_DIRS = [
    '/', '/tmp', '/etc', '/root', '/usr', '/usr/bin', '/usr/share',
    '/home', HOME, `${HOME}/projects`,
  ];

  let term = null;
  let fitAddon = null;
  let initialized = false;
  let welcomeShown = false;
  let mode = 'sandbox';
  let ws = null;
  let intentionalClose = false;
  let realUrl = '';
  let decoder = null;

  let line = '';
  let cursor = 0;
  let busy = false;
  let proot = null;
  let histIndex = -1;
  let histDraft = '';

  let sandbox = loadSandbox();

  /* ---------------- Persistence ---------------- */

  function defaultSandbox() {
    return {
      cwd: HOME,
      files: { ...DEFAULT_FILES },
      dirs: new Set(DEFAULT_DIRS),
      installed: new Set(BASE_INSTALLED),
      distros: {},
      history: [],
    };
  }

  function loadSandbox() {
    const base = defaultSandbox();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      const data = JSON.parse(raw);
      if (!data || typeof data !== 'object') return base;
      if (data.files && typeof data.files === 'object') {
        for (const [key, value] of Object.entries(data.files)) {
          if (typeof key === 'string' && typeof value === 'string' && value.length < 200000) {
            base.files[key] = value;
          }
        }
      }
      if (Array.isArray(data.dirs)) {
        for (const dir of data.dirs) {
          if (typeof dir === 'string' && dir.startsWith('/')) base.dirs.add(dir);
        }
      }
      if (Array.isArray(data.installed)) {
        base.installed = new Set(data.installed.filter((name) => typeof name === 'string'));
        for (const name of BASE_INSTALLED) base.installed.add(name);
      }
      if (data.distros && typeof data.distros === 'object') {
        for (const [name, info] of Object.entries(data.distros)) {
          if (DISTROS[name] && info && typeof info === 'object') {
            base.distros[name] = {
              pkgs: Array.isArray(info.pkgs) ? info.pkgs.filter((p) => typeof p === 'string') : ['musl', 'busybox', 'apk-tools'],
            };
          }
        }
      }
      if (Array.isArray(data.history)) {
        base.history = data.history.filter((item) => typeof item === 'string').slice(-150);
      }
      if (typeof data.cwd === 'string' && base.dirs.has(data.cwd)) base.cwd = data.cwd;
    } catch { /* data rusak — pakai default */ }
    return base;
  }

  function saveSandbox() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
        cwd: sandbox.cwd,
        files: sandbox.files,
        dirs: [...sandbox.dirs],
        installed: [...sandbox.installed],
        distros: sandbox.distros,
        history: sandbox.history.slice(-150),
      }));
    } catch { /* storage penuh atau diblokir */ }
  }

  /* ---------------- xterm lifecycle ---------------- */

  function loadXtermReady() {
    return typeof window.Terminal === 'function' && window.FitAddon && typeof window.FitAddon.FitAddon === 'function';
  }

  function fit() {
    if (!term || !fitAddon || app.hidden) return;
    try { fitAddon.fit(); } catch { /* abaikan */ }
    if (mode === 'real' && ws && ws.readyState === WebSocket.OPEN) sendResize();
  }

  function initTerminal() {
    if (initialized) return;
    if (!loadXtermReady()) {
      host.innerHTML = '<pre class="term-fallback">Library terminal (xterm) gagal dimuat. Periksa koneksi atau file vendor/xterm.js.</pre>';
      return;
    }

    term = new window.Terminal({
      cursorBlink: true,
      cursorStyle: 'block',
      fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace',
      fontSize: 14,
      lineHeight: 1.15,
      letterSpacing: 0,
      scrollback: 3000,
      convertEol: false,
      allowTransparency: true,
      theme: {
        background: '#05070d',
        foreground: '#e6edf7',
        cursor: '#22d3ee',
        cursorAccent: '#05070d',
        selectionBackground: 'rgba(47, 129, 247, 0.35)',
        black: '#0b1220',
        red: '#f87171',
        green: '#4ade80',
        yellow: '#fbbf24',
        blue: '#60a5fa',
        magenta: '#c084fc',
        cyan: '#22d3ee',
        white: '#e6edf7',
        brightBlack: '#64748b',
        brightRed: '#fca5a5',
        brightGreen: '#86efac',
        brightYellow: '#fde68a',
        brightBlue: '#93c5fd',
        brightMagenta: '#d8b4fe',
        brightCyan: '#67e8f9',
        brightWhite: '#ffffff',
      },
    });

    fitAddon = new window.FitAddon.FitAddon();
    term.loadAddon(fitAddon);
    term.open(host);
    term.onData(handleData);
    term.onResize(() => {
      if (mode === 'real' && ws && ws.readyState === WebSocket.OPEN) sendResize();
    });

    initialized = true;
    decoder = new TextDecoder('utf-8');

    window.addEventListener('resize', () => {
      if (!app.hidden) fit();
    });
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => {
        if (!app.hidden) fit();
      });
      ro.observe(host);
    }
  }

  function open() {
    app.hidden = false;
    document.body.classList.add('terminal-open');
    if (!initialized) initTerminal();
    window.requestAnimationFrame(() => {
      fit();
      window.setTimeout(fit, 80);
      if (term) term.focus();
      if (!welcomeShown && term) {
        welcomeShown = true;
        showWelcome();
      }
    });
  }

  function close() {
    disconnectReal({ silent: true });
    app.hidden = true;
    document.body.classList.remove('terminal-open');
    closeModal();
    if (term) term.blur();
  }

  /* ---------------- Sandbox shell ---------------- */

  function currentCwd() {
    return proot ? proot.cwd : sandbox.cwd;
  }

  function setCwd(path) {
    if (proot) proot.cwd = path;
    else sandbox.cwd = path;
    saveSandbox();
  }

  function normalizePath(input) {
    const parts = String(input || '/').split('/');
    const stack = [];
    for (const part of parts) {
      if (!part || part === '.') continue;
      if (part === '..') stack.pop();
      else stack.push(part);
    }
    return `/${stack.join('/')}`;
  }

  function expandHome(path) {
    if (path === '~') return proot ? '/root' : HOME;
    if (path.startsWith('~/')) return (proot ? '/root' : HOME) + path.slice(1);
    return path;
  }

  function resolvePath(input) {
    if (input === undefined || input === null || input === '') return currentCwd();
    const expanded = expandHome(String(input));
    if (expanded.startsWith('/')) return normalizePath(expanded);
    return normalizePath(`${currentCwd()}/${expanded}`);
  }

  function parentPath(path) {
    if (path === '/') return '/';
    const idx = path.lastIndexOf('/');
    return idx <= 0 ? '/' : path.slice(0, idx);
  }

  function baseName(path) {
    if (path === '/') return '/';
    return path.slice(path.lastIndexOf('/') + 1);
  }

  function ensureDir(path) {
    const normalized = normalizePath(path);
    const parts = normalized.split('/').filter(Boolean);
    let acc = '';
    sandbox.dirs.add('/');
    for (const part of parts) {
      acc += `/${part}`;
      sandbox.dirs.add(acc);
    }
  }

  function shortCwd() {
    const cwd = currentCwd();
    const home = proot ? '/root' : HOME;
    if (cwd === home) return '~';
    if (cwd.startsWith(`${home}/`)) return `~${cwd.slice(home.length)}`;
    return cwd;
  }

  function promptText() {
    if (proot) {
      return `${C.bred}root@repotools${C.reset}:${C.bblue}${shortCwd()}${C.reset}# `;
    }
    return `${C.bgreen}u0_a123@localhost${C.reset}:${C.bblue}${shortCwd()}${C.reset}$ `;
  }

  function writePrompt() {
    if (!term) return;
    term.write(promptText());
    line = '';
    cursor = 0;
    histIndex = -1;
    histDraft = '';
  }

  function redrawLine() {
    if (!term) return;
    term.write(`\r\x1b[K${promptText()}${line}`);
    const back = line.length - cursor;
    if (back > 0) term.write(`\x1b[${back}D`);
  }

  function showWelcome() {
    term.writeln(`${C.bcyan}Repotools Terminal${C.reset} ${C.dim}· Termux-style${C.reset}`);
    term.writeln(`${C.yellow}Mode sandbox:${C.reset} perintah disimulasikan di browser dengan filesystem virtual.`);
    term.writeln(`${C.dim}Bukan shell Termux asli. Untuk pkg/proot-distro nyata, hubungkan ke ttyd lewat tombol "Termux asli".${C.reset}`);
    term.writeln('');
    term.writeln(`Coba: ${C.cyan}help${C.reset}, ${C.cyan}pkg install nodejs${C.reset}, ${C.cyan}init${C.reset}, ${C.cyan}proot-distro install alpine${C.reset}`);
    term.writeln('');
    writePrompt();
  }

  function sleep(ms) {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
  }

  function splitArgs(input) {
    const args = [];
    let current = '';
    let quote = null;
    let has = false;
    for (let i = 0; i < input.length; i += 1) {
      const ch = input[i];
      if (quote) {
        if (ch === quote) { quote = null; continue; }
        if (ch === '\\' && quote === '"' && i + 1 < input.length) {
          i += 1;
          current += input[i];
          continue;
        }
        current += ch;
        has = true;
        continue;
      }
      if (ch === "'" || ch === '"') {
        quote = ch;
        has = true;
        continue;
      }
      if (ch === '\\' && i + 1 < input.length) {
        i += 1;
        current += input[i];
        has = true;
        continue;
      }
      if (/\s/.test(ch)) {
        if (has) {
          args.push(current);
          current = '';
          has = false;
        }
        continue;
      }
      current += ch;
      has = true;
    }
    if (has) args.push(current);
    return args;
  }

  function commandExists(cmd) {
    const base = ['ls', 'cd', 'pwd', 'cat', 'echo', 'touch', 'mkdir', 'rm', 'mv', 'cp', 'head', 'tail', 'grep', 'wc', 'tree', 'date', 'whoami', 'id', 'uname', 'hostname', 'clear', 'history', 'help', 'which', 'env', 'export', 'exit', 'logout', 'init', 'termux-info', 'neofetch', 'pkg', 'apt', 'proot-distro', 'edit', 'less', 'more', 'reboot', 'free', 'df', 'du', 'ps', 'top'];
    if (base.includes(cmd)) {
      if (cmd === 'pkg' || cmd === 'apt') return !proot && sandbox.installed.has('coreutils');
      if (cmd === 'proot-distro') return !proot && sandbox.installed.has('proot-distro');
      return true;
    }
    if (cmd === 'apk') return Boolean(proot);
    if (cmd === 'exit' || cmd === 'logout') return true;
    for (const [pkg, info] of Object.entries(PACKAGES)) {
      if (info.cmd === cmd && sandbox.installed.has(pkg)) return true;
    }
    return false;
  }

  function packageForCommand(cmd) {
    for (const [pkg, info] of Object.entries(PACKAGES)) {
      if (info.cmd === cmd) return pkg;
    }
    return null;
  }

  function listDirEntries(path) {
    const prefix = path === '/' ? '/' : `${path}/`;
    const names = new Set();
    for (const dir of sandbox.dirs) {
      if (dir === path || !dir.startsWith(prefix)) continue;
      const rest = dir.slice(prefix.length);
      if (rest && !rest.includes('/')) names.add(rest);
    }
    for (const file of Object.keys(sandbox.files)) {
      if (!file.startsWith(prefix)) continue;
      const rest = file.slice(prefix.length);
      if (rest && !rest.includes('/')) names.add(rest);
    }
    return [...names].sort((a, b) => a.localeCompare(b));
  }

  function fileSize(path) {
    const content = sandbox.files[path];
    if (typeof content !== 'string') return 0;
    return new TextEncoder().encode(content).length;
  }

  function formatSize(bytes) {
    if (bytes < 1024) return `${bytes}B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}K`;
    return `${(bytes / 1024 / 1024).toFixed(1)}M`;
  }

  function printLines(text) {
    const normalized = String(text || '');
    if (!normalized) return;
    const lines = normalized.split('\n');
    if (lines[lines.length - 1] === '') lines.pop();
    for (const row of lines) term.writeln(row);
  }

  function cmdError(cmd, message) {
    term.writeln(`${C.bold}${cmd}:${C.reset} ${message}`);
  }

  async function runCommand(raw) {
    const tokens = splitArgs(raw);
    if (!tokens.length) return;
    const cmd = tokens[0];
    const args = tokens.slice(1);

    if (proot) {
      await runProotCommand(cmd, args, raw);
      return;
    }

    if (cmd === 'help') return cmdHelp();
    if (cmd === 'clear') { term.clear(); return; }
    if (cmd === 'pwd') { term.writeln(currentCwd()); return; }
    if (cmd === 'whoami') { term.writeln('u0_a123'); return; }
    if (cmd === 'id') { term.writeln('uid=10234(u0_a123) gid=10234(u0_a123) groups=10234(u0_a123)'); return; }
    if (cmd === 'hostname') { term.writeln('localhost'); return; }
    if (cmd === 'date') { term.writeln(new Date().toString()); return; }
    if (cmd === 'env') {
      term.writeln(`USER=u0_a123\nHOME=${HOME}\nPREFIX=/data/data/com.termux/files/usr\nSHELL=/data/data/com.termux/files/usr/bin/bash\nTERM=xterm-256color\nREPOTOOLS_TERMINAL=sandbox`);
      return;
    }
    if (cmd === 'export') return;
    if (cmd === 'history') {
      sandbox.history.forEach((item, idx) => term.writeln(`${String(idx + 1).padStart(4)}  ${item}`));
      return;
    }
    if (cmd === 'uname') return cmdUname(args);
    if (cmd === 'ls') return cmdLs(args);
    if (cmd === 'cd') return cmdCd(args);
    if (cmd === 'cat' || cmd === 'less' || cmd === 'more') return cmdCat(cmd, args);
    if (cmd === 'echo') return cmdEcho(args);
    if (cmd === 'touch') return cmdTouch(cmd, args);
    if (cmd === 'mkdir') { cmdMkdir(cmd, args); saveSandbox(); return; }
    if (cmd === 'rm') { cmdRm(cmd, args); saveSandbox(); return; }
    if (cmd === 'mv') { cmdMv(cmd, args); saveSandbox(); return; }
    if (cmd === 'cp') { cmdCp(cmd, args); saveSandbox(); return; }
    if (cmd === 'head' || cmd === 'tail') return cmdHeadTail(cmd, args);
    if (cmd === 'grep') return cmdGrep(args);
    if (cmd === 'wc') return cmdWc(args);
    if (cmd === 'tree') return cmdTree(args);
    if (cmd === 'which') return cmdWhich(args);
    if (cmd === 'edit') return cmdEdit(args);
    if (cmd === 'termux-info') return cmdTermuxInfo();
    if (cmd === 'init') return cmdInit(args);
    if (cmd === 'neofetch') return cmdNeofetch();
    if (cmd === 'free') { term.writeln('              total        used        free      shared  buff/cache   available\nMem:        8012344     2123456     4210988      123456     1677900     5643210'); return; }
    if (cmd === 'df') { term.writeln('Filesystem      Size  Used Avail Use% Mounted on\n/dev/block/dm-0  118G   42G   71G  38% /data\nsandbox          50M  1.2M   49M   3% /home'); return; }
    if (cmd === 'ps') { term.writeln('  PID TTY          TIME CMD\n 4121 pts/0    00:00:00 bash\n 5120 pts/0    00:00:00 ps'); return; }
    if (cmd === 'top' || cmd === 'htop' || cmd === 'tmux' || cmd === 'nano' || cmd === 'vim' || cmd === 'ssh') {
      if (!commandExists(cmd)) return notFound(cmd);
      term.writeln(`${C.yellow}${cmd}:${C.reset} program interaktif tidak dijalankan di sandbox. Gunakan tombol "Termux asli" (ttyd) untuk pengalaman penuh.`);
      return;
    }
    if (cmd === 'pkg' || cmd === 'apt') return cmdPkg(cmd, args);
    if (cmd === 'proot-distro') {
      if (!sandbox.installed.has('proot-distro')) return notFound(cmd);
      return cmdProotDistro(args);
    }
    if (cmd === 'reboot') { term.writeln(`${C.yellow}reboot:${C.reset} sandbox tidak melakukan reboot perangkat.`); return; }
    if (cmd === 'exit' || cmd === 'logout') {
      term.writeln('logout');
      term.writeln(`${C.dim}Sandbox tetap terbuka. Klik × untuk menutup terminal.${C.reset}`);
      return;
    }

    if (!commandExists(cmd)) return notFound(cmd);

    if (cmd === 'python') { term.writeln(`${C.dim}Python ${PACKAGES.python.version} (sandbox) — eksekusi skrip tidak tersedia di mode simulasi.${C.reset}`); return; }
    if (cmd === 'node') { term.writeln(`${C.dim}Node.js ${PACKAGES.nodejs.version} (sandbox) — eksekusi skrip tidak tersedia di mode simulasi.${C.reset}`); return; }
    if (cmd === 'git') return cmdGit(args);
    if (cmd === 'curl' || cmd === 'wget') {
      term.writeln(`${C.yellow}${cmd}:${C.reset} akses jaringan dinonaktifkan di sandbox. Gunakan Mode Termux asli untuk jaringan nyata.`);
      return;
    }
    if (cmd === 'clang' || cmd === 'make' || cmd === 'ruby' || cmd === 'php' || cmd === 'go' || cmd === 'rustc' || cmd === 'java' || cmd === 'sqlite3' || cmd === 'ffmpeg' || cmd === 'tsu') {
      term.writeln(`${C.dim}${cmd} (${PACKAGES[packageForCommand(cmd)] ? PACKAGES[packageForCommand(cmd)].version : 'sandbox'}) — tersedia sebagai paket simulasi.${C.reset}`);
      return;
    }
    if (cmd === 'neofetch') return cmdNeofetch();
    term.writeln(`${C.dim}${cmd}: belum diimplementasikan di sandbox.${C.reset}`);
  }

  function notFound(cmd) {
    term.writeln(`bash: ${cmd}: command not found`);
    const pkg = packageForCommand(cmd);
    if (pkg && !sandbox.installed.has(pkg)) {
      term.writeln(`${C.dim}Coba: pkg install ${pkg}${C.reset}`);
    }
  }

  function cmdHelp() {
    term.writeln(`${C.bold}Repotools Terminal — sandbox help${C.reset}`);
    term.writeln('');
    term.writeln(`${C.cyan}Paket & distro (simulasi)${C.reset}`);
    term.writeln('  pkg update | upgrade | install <paket> | uninstall <paket> | list-installed | search <kata>');
    term.writeln('  proot-distro list | install <distro> | login <distro> | remove <distro>');
    term.writeln('  init [--reset]        informasi/inisialisasi sandbox   termux-info   neofetch');
    term.writeln('');
    term.writeln(`${C.cyan}File & folder${C.reset}`);
    term.writeln('  ls [-la] [path]   cd [path]   pwd   cat <file>   echo <teks> [> file]   touch <file>');
    term.writeln('  mkdir [-p] <dir>   rm [-rf] <path>   mv <a> <b>   cp [-r] <a> <b>   tree [path]');
    term.writeln('  head/tail [-n N] <file>   grep <pola> <file>   wc [-l] <file>   edit <file>');
    term.writeln('');
    term.writeln(`${C.cyan}Lainnya${C.reset}`);
    term.writeln('  uname -a   whoami   id   date   hostname   which <cmd>   history   clear   exit');
    term.writeln('');
    term.writeln(`${C.dim}Sandbox berjalan di browser. Untuk pkg/proot-distro nyata, hubungkan ttyd lewat tombol "Termux asli".${C.reset}`);
  }

  function cmdUname(args) {
    const all = args.some((arg) => /^-[a-z]*a/.test(arg));
    if (all) term.writeln('Linux localhost 6.1.0-repotools #1 SMP PREEMPT aarch64 Android (sandbox)');
    else if (args.includes('-r')) term.writeln('6.1.0-repotools');
    else if (args.includes('-m')) term.writeln('aarch64');
    else term.writeln('Linux');
  }

  function cmdLs(args) {
    const flags = args.filter((arg) => arg.startsWith('-')).join('');
    const paths = args.filter((arg) => !arg.startsWith('-'));
    const long = flags.includes('l');
    const showAll = flags.includes('a');
    const targets = paths.length ? paths : [currentCwd()];

    for (let index = 0; index < targets.length; index += 1) {
      const target = resolvePath(targets[index]);
      if (index > 0) term.writeln('');
      if (sandbox.files[target] !== undefined) {
        if (long) term.writeln(`-rw-r--r-- 1 u0_a123 u0_a123 ${String(fileSize(target)).padStart(6)} Jan  1 00:00 ${baseName(target)}`);
        else term.writeln(baseName(target));
        continue;
      }
      if (!sandbox.dirs.has(target)) {
        cmdError('ls', `cannot access '${targets[index]}': No such file or directory`);
        continue;
      }
      let names = listDirEntries(target);
      if (!showAll) names = names.filter((name) => !name.startsWith('.'));
      if (showAll) names = ['.', '..', ...names];
      if (!names.length) continue;
      if (long) {
        term.writeln(`total ${names.length * 4}`);
        for (const name of names) {
          const child = target === '/' ? `/${name}` : `${target}/${name}`;
          if (name === '.' || name === '..' || sandbox.dirs.has(child)) {
            term.writeln(`drwxr-xr-x 2 u0_a123 u0_a123     4096 Jan  1 00:00 ${C.bblue}${name}${C.reset}`);
          } else {
            term.writeln(`-rw-r--r-- 1 u0_a123 u0_a123 ${String(fileSize(child)).padStart(6)} Jan  1 00:00 ${name}`);
          }
        }
      } else {
        const colored = names.map((name) => {
          const child = target === '/' ? `/${name}` : `${target}/${name}`;
          if (sandbox.dirs.has(child)) return `${C.bblue}${name}${C.reset}`;
          return name;
        });
        term.writeln(colored.join('  '));
      }
    }
  }

  function cmdCd(args) {
    const target = args[0] ? resolvePath(args[0]) : (proot ? '/root' : HOME);
    if (sandbox.files[target] !== undefined) {
      cmdError('cd', `${args[0]}: Not a directory`);
      return;
    }
    if (!sandbox.dirs.has(target)) {
      cmdError('cd', `${args[0]}: No such file or directory`);
      return;
    }
    setCwd(target);
  }

  function cmdCat(cmd, args) {
    if (!args.length) {
      term.writeln(`${C.dim}(stdin kosong)${C.reset}`);
      return;
    }
    for (const arg of args) {
      const path = resolvePath(arg);
      if (sandbox.dirs.has(path)) {
        cmdError(cmd, `${arg}: Is a directory`);
      } else if (sandbox.files[path] === undefined) {
        cmdError(cmd, `${arg}: No such file or directory`);
      } else {
        printLines(sandbox.files[path]);
      }
    }
  }

  function cmdEcho(args) {
    const redirectIndex = args.findIndex((arg) => arg === '>' || arg === '>>');
    if (redirectIndex === -1) {
      term.writeln(args.join(' '));
      return;
    }
    const text = args.slice(0, redirectIndex).join(' ');
    const op = args[redirectIndex];
    const targetArg = args[redirectIndex + 1];
    if (!targetArg) {
      cmdError('echo', 'syntax error: target file kosong');
      return;
    }
    const path = resolvePath(targetArg);
    if (sandbox.dirs.has(path)) {
      cmdError('echo', `${targetArg}: Is a directory`);
      return;
    }
    if (!sandbox.dirs.has(parentPath(path))) {
      cmdError('echo', `${targetArg}: No such file or directory`);
      return;
    }
    const prev = op === '>>' && sandbox.files[path] !== undefined ? sandbox.files[path] : '';
    const needsNewline = op === '>>' && prev && !prev.endsWith('\n');
    sandbox.files[path] = `${prev}${needsNewline ? '\n' : ''}${text}\n`;
    saveSandbox();
  }

  function cmdTouch(cmd, args) {
    if (!args.length) { cmdError(cmd, 'missing file operand'); return; }
    for (const arg of args) {
      const path = resolvePath(arg);
      if (sandbox.dirs.has(path)) continue;
      if (!sandbox.dirs.has(parentPath(path))) {
        cmdError(cmd, `cannot touch '${arg}': No such file or directory`);
        continue;
      }
      if (sandbox.files[path] === undefined) sandbox.files[path] = '';
    }
    saveSandbox();
  }

  function cmdMkdir(cmd, args) {
    const parents = args.includes('-p');
    const targets = args.filter((arg) => !arg.startsWith('-'));
    if (!targets.length) { cmdError(cmd, 'missing operand'); return; }
    for (const target of targets) {
      const path = resolvePath(target);
      if (sandbox.dirs.has(path)) {
        if (!parents) cmdError(cmd, `cannot create directory '${target}': File exists`);
        continue;
      }
      if (sandbox.files[path] !== undefined) {
        cmdError(cmd, `cannot create directory '${target}': File exists`);
        continue;
      }
      if (!parents && !sandbox.dirs.has(parentPath(path))) {
        cmdError(cmd, `cannot create directory '${target}': No such file or directory`);
        continue;
      }
      ensureDir(path);
    }
  }

  function removeDirRecursive(path) {
    const prefix = path === '/' ? '/' : `${path}/`;
    for (const dir of [...sandbox.dirs]) {
      if (dir === path || dir.startsWith(prefix)) sandbox.dirs.delete(dir);
    }
    for (const file of Object.keys(sandbox.files)) {
      if (file === path || file.startsWith(prefix)) delete sandbox.files[file];
    }
  }

  function cmdRm(cmd, args) {
    const flags = args.filter((arg) => arg.startsWith('-')).join('');
    const recursive = flags.includes('r');
    const force = flags.includes('f');
    const targets = args.filter((arg) => !arg.startsWith('-'));
    if (!targets.length) { if (!force) cmdError(cmd, 'missing operand'); return; }
    for (const target of targets) {
      if (target === '/' || target === '/*') {
        cmdError(cmd, 'refusing to remove root directory (sandbox aman)');
        continue;
      }
      const path = resolvePath(target);
      if (sandbox.files[path] !== undefined) {
        delete sandbox.files[path];
      } else if (sandbox.dirs.has(path)) {
        if (!recursive) { cmdError(cmd, `cannot remove '${target}': Is a directory`); continue; }
        const home = HOME;
        if (path === '/home' || path === HOME || path === home) {
          cmdError(cmd, `cannot remove '${target}': direktori home dilindungi`);
          continue;
        }
        removeDirRecursive(path);
      } else if (!force) {
        cmdError(cmd, `cannot remove '${target}': No such file or directory`);
      }
    }
  }

  function cmdMv(cmd, args) {
    if (args.length < 2) { cmdError(cmd, 'missing destination file operand'); return; }
    const src = resolvePath(args[0]);
    let dest = resolvePath(args[1]);
    if (sandbox.files[src] === undefined && !sandbox.dirs.has(src)) {
      cmdError(cmd, `cannot stat '${args[0]}': No such file or directory`);
      return;
    }
    if (sandbox.dirs.has(dest)) dest = normalizePath(`${dest}/${baseName(src)}`);
    if (!sandbox.dirs.has(parentPath(dest))) {
      cmdError(cmd, `cannot move '${args[0]}' to '${args[1]}': No such file or directory`);
      return;
    }
    if (sandbox.files[src] !== undefined) {
      sandbox.files[dest] = sandbox.files[src];
      delete sandbox.files[src];
    } else {
      const prefix = src === '/' ? '/' : `${src}/`;
      for (const dir of [...sandbox.dirs]) {
        if (dir === src || dir.startsWith(prefix)) sandbox.dirs.add(dest + dir.slice(src.length));
      }
      for (const file of Object.keys(sandbox.files)) {
        if (file.startsWith(prefix)) {
          sandbox.files[`${dest}/${file.slice(prefix.length)}`] = sandbox.files[file];
          delete sandbox.files[file];
        }
      }
      removeDirRecursive(src);
      ensureDir(dest);
    }
  }

  function cmdCp(cmd, args) {
    const recursive = args.includes('-r') || args.includes('-R');
    const items = args.filter((arg) => !arg.startsWith('-'));
    if (items.length < 2) { cmdError(cmd, 'missing destination file operand'); return; }
    const src = resolvePath(items[0]);
    let dest = resolvePath(items[1]);
    if (sandbox.files[src] === undefined && !sandbox.dirs.has(src)) {
      cmdError(cmd, `cannot stat '${items[0]}': No such file or directory`);
      return;
    }
    if (sandbox.dirs.has(src)) {
      if (!recursive) { cmdError(cmd, `-r not specified; omitting directory '${items[0]}'`); return; }
      if (!sandbox.dirs.has(dest)) ensureDir(dest);
      const base = dest === '/' ? '' : dest;
      const prefix = `${src}/`;
      for (const dir of sandbox.dirs) {
        if (dir.startsWith(prefix)) ensureDir(`${base}/${dir.slice(prefix.length)}`);
      }
      for (const [file, content] of Object.entries(sandbox.files)) {
        if (file.startsWith(prefix)) sandbox.files[`${base}/${file.slice(prefix.length)}`] = content;
      }
      return;
    }
    if (sandbox.dirs.has(dest)) dest = normalizePath(`${dest}/${baseName(src)}`);
    if (!sandbox.dirs.has(parentPath(dest))) {
      cmdError(cmd, `cannot create '${items[1]}': No such file or directory`);
      return;
    }
    sandbox.files[dest] = sandbox.files[src];
  }

  function cmdHeadTail(cmd, args) {
    let count = 10;
    const files = [];
    for (let i = 0; i < args.length; i += 1) {
      if (args[i] === '-n' && args[i + 1]) { count = Math.max(1, parseInt(args[i + 1], 10) || 10); i += 1; }
      else if (/^-\d+$/.test(args[i])) { count = parseInt(args[i].slice(1), 10) || 10; }
      else if (!args[i].startsWith('-')) files.push(args[i]);
    }
    if (!files.length) { cmdError(cmd, 'missing file operand'); return; }
    for (const file of files) {
      const path = resolvePath(file);
      if (sandbox.files[path] === undefined) { cmdError(cmd, `${file}: No such file or directory`); continue; }
      const rows = sandbox.files[path].split('\n');
      if (rows[rows.length - 1] === '') rows.pop();
      const slice = cmd === 'head' ? rows.slice(0, count) : rows.slice(-count);
      for (const row of slice) term.writeln(row);
    }
  }

  function cmdGrep(args) {
    const items = args.filter((arg) => !arg.startsWith('-'));
    if (items.length < 2) { cmdError('grep', 'usage: grep <pola> <file>'); return; }
    const pattern = items[0];
    let regex;
    try { regex = new RegExp(pattern); } catch { regex = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); }
    for (const file of items.slice(1)) {
      const path = resolvePath(file);
      if (sandbox.files[path] === undefined) { cmdError('grep', `${file}: No such file or directory`); continue; }
      sandbox.files[path].split('\n').forEach((row, idx) => {
        if (regex.test(row)) term.writeln(`${C.magenta}${file}:${idx + 1}${C.reset}:${row}`);
      });
    }
  }

  function cmdWc(args) {
    const linesOnly = args.includes('-l');
    const files = args.filter((arg) => !arg.startsWith('-'));
    if (!files.length) { cmdError('wc', 'missing file operand'); return; }
    for (const file of files) {
      const path = resolvePath(file);
      if (sandbox.files[path] === undefined) { cmdError('wc', `${file}: No such file or directory`); continue; }
      const content = sandbox.files[path];
      const lines = content ? content.split('\n').length - (content.endsWith('\n') ? 1 : 0) : 0;
      if (linesOnly) term.writeln(`${String(lines).padStart(6)} ${file}`);
      else term.writeln(`${String(lines).padStart(6)} ${String(content.split(/\s+/).filter(Boolean).length).padStart(6)} ${String(fileSize(path)).padStart(6)} ${file}`);
    }
  }

  function printTree(path, prefix, depth) {
    if (depth > 4) return;
    const entries = listDirEntries(path);
    entries.forEach((name, idx) => {
      const last = idx === entries.length - 1;
      const child = path === '/' ? `/${name}` : `${path}/${name}`;
      const isDir = sandbox.dirs.has(child);
      term.writeln(`${prefix}${last ? '└── ' : '├── '}${isDir ? `${C.bblue}${name}/${C.reset}` : name}`);
      if (isDir) printTree(child, prefix + (last ? '    ' : '│   '), depth + 1);
    });
  }

  function cmdTree(args) {
    const start = args[0] ? resolvePath(args[0]) : currentCwd();
    if (!sandbox.dirs.has(start)) { cmdError('tree', `${args[0] || start}: No such directory`); return; }
    term.writeln(`${C.bblue}${start === currentCwd() ? '.' : start}${C.reset}`);
    printTree(start, '', 0);
  }

  function cmdWhich(args) {
    if (!args.length) return;
    for (const cmd of args) {
      if (commandExists(cmd)) term.writeln(`/data/data/com.termux/files/usr/bin/${cmd}`);
    }
  }

  function cmdEdit(args) {
    if (!args.length) { cmdError('edit', 'usage: edit <file>'); return; }
    const path = resolvePath(args[0]);
    if (sandbox.dirs.has(path)) { cmdError('edit', `${args[0]}: Is a directory`); return; }
    const content = sandbox.files[path] === undefined ? '' : sandbox.files[path];
    term.writeln(`${C.dim}Membuka ${path} di BlueCode...${C.reset}`);
    window.dispatchEvent(new CustomEvent('repotools:open-bluecode', { detail: { path, content } }));
  }

  function cmdTermuxInfo() {
    term.writeln(`${C.bold}Termux sandbox (Repotools)${C.reset}`);
    term.writeln('  Mode            : simulasi browser (bukan Termux asli)');
    term.writeln(`  Shell           : bash ${PACKAGES.bash.version} (sandbox)`);
    term.writeln('  Architecture    : aarch64 (emulated)');
    term.writeln('  Home            : ' + HOME);
    term.writeln(`  Installed pkgs  : ${[...sandbox.installed].sort().join(', ')}`);
    term.writeln(`  proot-distro    : ${Object.keys(sandbox.distros).length ? Object.keys(sandbox.distros).join(', ') : 'belum ada distro terpasang'}`);
    term.writeln(`${C.dim}  Shell nyata: tombol "Termux asli" → sambungkan ke ttyd.${C.reset}`);
  }

  async function cmdInit(args) {
    if (args.includes('--reset') || args.includes('reset')) {
      const history = sandbox.history;
      sandbox = defaultSandbox();
      sandbox.history = history;
      proot = null;
      saveSandbox();
      term.writeln(`${C.green}✓${C.reset} Sandbox Repotools direset ke kondisi awal.`);
    }
    term.writeln(`${C.bcyan}Repotools sandbox init${C.reset}`);
    term.writeln(`  ${C.green}✓${C.reset} home directory siap: ${HOME}`);
    term.writeln(`  ${C.green}✓${C.reset} package database: ${sandbox.installed.size} paket terpasang`);
    term.writeln(`  ${C.green}✓${C.reset} filesystem virtual: ${sandbox.dirs.size} folder, ${Object.keys(sandbox.files).length} file`);
    term.writeln(`  ${C.green}✓${C.reset} proot-distro: ${Object.keys(sandbox.distros).length ? Object.keys(sandbox.distros).join(', ') : 'siap (belum ada distro)'}`);
    term.writeln(`  ${C.cyan}ℹ${C.reset} Status tersimpan di localStorage browser.`);
    term.writeln(`  ${C.cyan}ℹ${C.reset} Termux asli punya boot script sendiri (~/.termux/boot/); hubungkan ttyd untuk shell nyata.`);
  }

  function cmdNeofetch() {
    const info = [
      `${C.bold}u0_a123@localhost${C.reset}`,
      '-----------------',
      `OS: Repotools sandbox (browser)`,
      `Host: ${navigator.platform || 'Web'} · ${navigator.userAgent.includes('Android') ? 'Android' : 'Desktop'}`,
      `Shell: bash ${PACKAGES.bash.version}`,
      `Packages: ${sandbox.installed.size} (pkg)`,
      `Terminal: xterm.js`,
      `Distro proot: ${Object.keys(sandbox.distros).length ? Object.keys(sandbox.distros).join(', ') : 'none'}`,
      `Mode: sandbox (simulasi)`,
    ];
    const art = [
      '       .########.',
      '     ##############',
      '    ################',
      '   #####        #####',
      '   ####   >_     ####',
      '   #####        #####',
      '    ################',
      '     ##############',
      '       .########.',
    ];
    const width = Math.max(...art.map((row) => row.length));
    for (let i = 0; i < Math.max(art.length, info.length); i += 1) {
      const raw = (art[i] || '').padEnd(width);
      const left = raw.trim() ? `${C.bcyan}${raw}${C.reset}` : raw;
      const right = info[i] || '';
      term.writeln(`${left}   ${right}`);
    }
  }

  async function progressBar(label, totalMs = 520) {
    const steps = 14;
    for (let i = 0; i <= steps; i += 1) {
      const pct = Math.round((i / steps) * 100);
      const filled = Math.round((i / steps) * 22);
      const bar = `${'#'.repeat(filled)}${'-'.repeat(22 - filled)}`;
      term.write(`\r${label} [${bar}] ${String(pct).padStart(3)}%`);
      await sleep(Math.max(8, Math.floor(totalMs / steps)));
    }
    term.write('\r\x1b[K');
  }

  function pkgVersion(name) {
    return PACKAGES[name] ? PACKAGES[name].version : '1.0';
  }

  async function cmdPkg(cmd, args) {
    const sub = args[0];
    const rest = args.slice(1).filter((arg) => !arg.startsWith('-'));
    if (!sub || sub === 'help' || sub === '--help') {
      term.writeln(`${C.bold}pkg${C.reset} — Termux package manager (sandbox)`);
      term.writeln('  pkg update | upgrade | install <paket…> | uninstall <paket…>');
      term.writeln('  pkg list-installed | list-all | search <kata> | show <paket> | clean');
      return;
    }
    if (sub === 'update' || sub === 'upgrade') {
      term.writeln('Checking availability of current mirror: ok');
      await progressBar('Hit:1 https://packages.termux.dev/apt/termux-main stable InRelease', 360);
      term.writeln('Reading package lists... Done');
      term.writeln('Building dependency tree... Done');
      term.writeln(sub === 'update' ? 'All packages are up to date.' : '0 upgraded, 0 newly installed, 0 to remove and 0 not upgraded.');
      return;
    }
    if (sub === 'install' || sub === 'add') {
      if (!rest.length) { cmdError(cmd, 'install: sebutkan nama paket'); return; }
      for (const name of rest) {
        if (!PACKAGES[name]) {
          term.writeln(`${C.bred}E: Unable to locate package ${name}${C.reset}`);
          continue;
        }
        if (sandbox.installed.has(name)) {
          term.writeln(`${name} is already the newest version (${pkgVersion(name)}).`);
          continue;
        }
        const info = PACKAGES[name];
        term.writeln(`Reading package lists... Done`);
        term.writeln(`The following NEW packages will be installed:\n  ${name}`);
        await sleep(90);
        term.writeln(`Get:1 https://packages.termux.dev/apt/termux-main stable/main aarch64 ${name} aarch64 ${info.version} [${info.size}]`);
        await progressBar(`Fetched ${info.size}`, 420);
        await progressBar(`Unpacking ${name} (${info.version})`, 320);
        term.writeln(`Setting up ${name} (${info.version}) ...`);
        sandbox.installed.add(name);
        saveSandbox();
      }
      term.writeln('Done.');
      return;
    }
    if (sub === 'uninstall' || sub === 'remove' || sub === 'autoremove') {
      if (!rest.length) { cmdError(cmd, `${sub}: sebutkan nama paket`); return; }
      for (const name of rest) {
        if (!PACKAGES[name]) { term.writeln(`${C.bred}E: Unable to locate package ${name}${C.reset}`); continue; }
        if (!sandbox.installed.has(name)) { term.writeln(`Package '${name}' is not installed.`); continue; }
        if (PACKAGES[name].base) { term.writeln(`${C.yellow}${name} adalah paket dasar sandbox dan tidak dihapus.${C.reset}`); continue; }
        sandbox.installed.delete(name);
        term.writeln(`Removing ${name} (${pkgVersion(name)}) ...`);
        term.writeln(`Setting up to remove ${name} ... Done`);
      }
      saveSandbox();
      return;
    }
    if (sub === 'list-installed') {
      const names = [...sandbox.installed].sort();
      term.writeln(`Installed packages (${names.length}):`);
      for (const name of names) term.writeln(`  ${name} ${pkgVersion(name)}${PACKAGES[name] ? ` — ${PACKAGES[name].desc}` : ''}`);
      return;
    }
    if (sub === 'list-all') {
      const names = Object.keys(PACKAGES).sort();
      for (const name of names) term.writeln(`${name}/${pkgVersion(name)} ${PACKAGES[name].size} ${sandbox.installed.has(name) ? '[installed]' : ''}`);
      return;
    }
    if (sub === 'search') {
      const q = rest.join(' ').toLowerCase();
      if (!q) { cmdError(cmd, 'search: butuh kata kunci'); return; }
      const found = Object.entries(PACKAGES).filter(([name, info]) => name.includes(q) || info.desc.toLowerCase().includes(q));
      if (!found.length) { term.writeln('No packages found.'); return; }
      for (const [name, info] of found) term.writeln(`${name}/stable ${info.version} aarch64\n  ${info.desc}${sandbox.installed.has(name) ? ' [installed]' : ''}`);
      return;
    }
    if (sub === 'show') {
      if (!rest[0] || !PACKAGES[rest[0]]) { cmdError(cmd, `show: paket '${rest[0] || ''}' tidak ditemukan`); return; }
      const info = PACKAGES[rest[0]];
      term.writeln(`Package: ${rest[0]}\nVersion: ${info.version}\nArchitecture: aarch64\nSize: ${info.size}\nDescription: ${info.desc}\nInstalled: ${sandbox.installed.has(rest[0]) ? 'yes' : 'no'}`);
      return;
    }
    if (sub === 'clean') { term.writeln('Cleaning package cache... Done'); return; }
    cmdError(cmd, `unknown command '${sub}'`);
  }

  function distroHint() {
    term.writeln(`${C.dim}Gunakan: proot-distro install <distro> lalu proot-distro login <distro>${C.reset}`);
  }

  async function cmdProotDistro(args) {
    const sub = args[0];
    const rest = args.slice(1).filter((arg) => !arg.startsWith('-'));
    if (!sub || sub === 'help' || sub === '--help') {
      term.writeln(`${C.bold}proot-distro${C.reset} — Termux PRoot distribution manager (sandbox)`);
      term.writeln('  proot-distro list');
      term.writeln('  proot-distro install <distro>');
      term.writeln('  proot-distro login <distro>');
      term.writeln('  proot-distro remove <distro>');
      term.writeln('  proot-distro reset <distro>');
      term.writeln('');
      term.writeln('  Distro didukung: ' + Object.keys(DISTROS).join(', '));
      return;
    }
    if (sub === 'list') {
      term.writeln(`${C.bold}Supported distributions:${C.reset}`);
      for (const [name, info] of Object.entries(DISTROS)) {
        const installed = Boolean(sandbox.distros[name]);
        term.writeln(`  ${installed ? `${C.green}*${C.reset}` : ' '} ${name} (${info.version})${installed ? ` ${C.dim}[installed]${C.reset}` : ''}`);
      }
      term.writeln(`${C.dim}* = terpasang di sandbox${C.reset}`);
      return;
    }
    if (sub === 'install') {
      const name = rest[0];
      if (!name) { cmdError('proot-distro', 'install: sebutkan nama distro'); distroHint(); return; }
      if (!DISTROS[name]) { term.writeln(`${C.bred}[!] No such distribution '${name}'${C.reset}`); distroHint(); return; }
      if (sandbox.distros[name]) { term.writeln(`${C.yellow}[!] Distribution '${name}' sudah terpasang.${C.reset}`); return; }
      const info = DISTROS[name];
      term.writeln(`Installing ${name} (${info.version})...`);
      term.writeln(`Downloading ${name} rootfs (${info.size})...`);
      await progressBar(`Download ${name}`, 520);
      term.writeln(`Extracting ${name} rootfs...`);
      await progressBar(`Extract ${name}`, 380);
      sandbox.distros[name] = { pkgs: ['musl', 'busybox', 'alpine-baselayout', 'apk-tools'] };
      ensureDir('/root');
      saveSandbox();
      term.writeln(`${C.green}[✓] ${name} berhasil dipasang.${C.reset} Jalankan: proot-distro login ${name}`);
      return;
    }
    if (sub === 'remove' || sub === 'uninstall') {
      const name = rest[0];
      if (!name || !sandbox.distros[name]) { term.writeln(`${C.yellow}[!] Distro '${name || ''}' tidak terpasang.${C.reset}`); return; }
      delete sandbox.distros[name];
      saveSandbox();
      term.writeln(`[✓] ${name} dihapus.`);
      return;
    }
    if (sub === 'reset') {
      const name = rest[0];
      if (!name || !sandbox.distros[name]) { term.writeln(`${C.yellow}[!] Distro '${name || ''}' tidak terpasang.${C.reset}`); return; }
      sandbox.distros[name] = { pkgs: ['musl', 'busybox', 'alpine-baselayout', 'apk-tools'] };
      saveSandbox();
      term.writeln(`[✓] ${name} direset.`);
      return;
    }
    if (sub === 'login') {
      const name = rest[0];
      if (!name) { cmdError('proot-distro', 'login: sebutkan nama distro'); distroHint(); return; }
      if (!sandbox.distros[name]) {
        term.writeln(`${C.bred}[!] Distribution '${name}' is not installed.${C.reset}`);
        term.writeln(`Install dulu: proot-distro install ${name}`);
        return;
      }
      proot = { distro: name, cwd: '/root' };
      term.writeln(`${C.dim}[*] Menggunakan ${name} (${DISTROS[name].version}) — proot sandbox${C.reset}`);
      term.writeln(`${C.dim}[*] root@repotools:~# (ketik 'exit' untuk kembali ke Termux)${C.reset}`);
      return;
    }
    cmdError('proot-distro', `unknown command '${sub}'`);
  }

  async function runProotCommand(cmd, args, raw) {
    const distro = proot.distro;
    if (cmd === 'exit' || cmd === 'logout') {
      term.writeln('logout');
      proot = null;
      return;
    }
    if (cmd === 'clear') { term.clear(); return; }
    if (cmd === 'help') {
      term.writeln(`${C.bold}proot sandbox (${distro})${C.reset}`);
      term.writeln('  apk update | add <paket> | del <paket> | list | search <kata>');
      term.writeln('  ls, cd, pwd, cat, echo, touch, mkdir, rm, mv, cp, head, tail, grep, wc');
      term.writeln('  uname, whoami, id, date, hostname, which, clear, exit');
      term.writeln(`${C.dim}  pkg dan proot-distro tidak tersedia di dalam proot — ketik exit dulu.${C.reset}`);
      return;
    }
    if (cmd === 'whoami') { term.writeln('root'); return; }
    if (cmd === 'id') { term.writeln('uid=0(root) gid=0(root) groups=0(root)'); return; }
    if (cmd === 'hostname') { term.writeln('localhost'); return; }
    if (cmd === 'pwd') { term.writeln(proot.cwd); return; }
    if (cmd === 'date') { term.writeln(new Date().toString()); return; }
    if (cmd === 'uname') {
      if (args.some((a) => /^-[a-z]*a/.test(a))) term.writeln(`Linux localhost 6.1.0-repotools #1 SMP aarch64 ${distro} (proot sandbox)`);
      else term.writeln('Linux');
      return;
    }
    if (cmd === 'ls') {
      const flags = args.filter((a) => a.startsWith('-')).join('');
      const targets = args.filter((a) => !a.startsWith('-'));
      const target = resolvePath(targets[0] || proot.cwd);
      if (sandbox.files[target] !== undefined) { term.writeln(baseName(target)); return; }
      if (!sandbox.dirs.has(target)) { cmdError('ls', `cannot access '${target}': No such file or directory`); return; }
      const names = listDirEntries(target).filter((n) => flags.includes('a') || !n.startsWith('.'));
      const colored = names.map((name) => sandbox.dirs.has(target === '/' ? `/${name}` : `${target}/${name}`) ? `${C.bblue}${name}${C.reset}` : name);
      if (colored.length) term.writeln(colored.join('  '));
      return;
    }
    if (cmd === 'cd') { cmdCd(args); return; }
    if (cmd === 'cat' || cmd === 'less' || cmd === 'more') { cmdCat(cmd, args); return; }
    if (cmd === 'echo') { cmdEcho(args); return; }
    if (cmd === 'touch') { cmdTouch(cmd, args); return; }
    if (cmd === 'mkdir') { cmdMkdir(cmd, args); saveSandbox(); return; }
    if (cmd === 'rm') { cmdRm(cmd, args); saveSandbox(); return; }
    if (cmd === 'mv') { cmdMv(cmd, args); saveSandbox(); return; }
    if (cmd === 'cp') { cmdCp(cmd, args); saveSandbox(); return; }
    if (cmd === 'head' || cmd === 'tail') { cmdHeadTail(cmd, args); return; }
    if (cmd === 'grep') { cmdGrep(args); return; }
    if (cmd === 'wc') { cmdWc(args); return; }
    if (cmd === 'which') { if (args[0] === 'apk') term.writeln('/sbin/apk'); else cmdWhich(args); return; }
    if (cmd === 'apk') return cmdApk(distro, args);
    if (cmd === 'pkg' || cmd === 'proot-distro') {
      term.writeln(`bash: ${cmd}: command not found`);
      term.writeln(`${C.dim}Kamu sedang di dalam proot (${distro}). Ketik exit untuk kembali ke Termux.${C.reset}`);
      return;
    }
    if (!commandExists(cmd)) return notFound(cmd);
    term.writeln(`${C.dim}${cmd}: dijalankan di proot sandbox (${distro}).${C.reset}`);
  }

  async function cmdApk(distro, args) {
    const sub = args[0];
    const pkgs = args.slice(1).filter((arg) => !arg.startsWith('-'));
    const state = sandbox.distros[distro];
    if (!sub || sub === '--help') {
      term.writeln('apk-tools (sandbox) — apk add <paket> | del <paket> | update | list | search <kata>');
      return;
    }
    if (sub === 'update') {
      term.writeln('fetch https://dl-cdn.alpinelinux.org/alpine/v3.20/main/aarch64/APKINDEX.tar.gz');
      await progressBar('OK: 12 MiB', 300);
      return;
    }
    if (sub === 'add') {
      if (!pkgs.length) { cmdError('apk', 'add: sebutkan paket'); return; }
      for (const name of pkgs) {
        if (state.pkgs.includes(name)) { term.writeln(`(1/1) Installing ${name} (already installed)`); continue; }
        term.writeln(`(1/1) Installing ${name} (sandbox)`);
        await progressBar(`Downloading ${name}`, 280);
        state.pkgs.push(name);
      }
      saveSandbox();
      term.writeln('OK: ' + state.pkgs.length + ' packages installed');
      return;
    }
    if (sub === 'del') {
      for (const name of pkgs) {
        const idx = state.pkgs.indexOf(name);
        if (idx === -1) term.writeln(`apk: No such package: ${name}`);
        else { state.pkgs.splice(idx, 1); term.writeln(`(1/1) Purging ${name}`); }
      }
      saveSandbox();
      return;
    }
    if (sub === 'list') {
      for (const name of state.pkgs) term.writeln(`${name}-1.0-r0`);
      return;
    }
    if (sub === 'search') {
      const q = pkgs.join(' ').toLowerCase();
      if (!q) { cmdError('apk', 'search: butuh kata kunci'); return; }
      const results = state.pkgs.filter((name) => name.includes(q));
      if (!results.length) term.writeln('No results found.');
      else results.forEach((name) => term.writeln(`${name}-1.0-r0`));
      return;
    }
    cmdError('apk', `unknown command '${sub}'`);
  }

  function cmdGit(args) {
    const sub = args[0];
    if (sub === 'status') {
      term.writeln('On branch main');
      term.writeln('nothing to commit, working tree clean (sandbox)');
      term.writeln(`${C.dim}Git sandbox tidak terhubung ke repository nyata. Deploy memakai panel Repotools.${C.reset}`);
      return;
    }
    if (sub === '--version') { term.writeln(`git version ${PACKAGES.git.version}`); return; }
    term.writeln(`${C.dim}git ${args.join(' ')}: simulasi terbatas. Gunakan panel Deploy/BlueCode untuk repo nyata.${C.reset}`);
  }

  /* ---------------- Input handling ---------------- */

  function pushHistory(command) {
    if (!command.trim()) return;
    if (sandbox.history[sandbox.history.length - 1] !== command) sandbox.history.push(command);
    if (sandbox.history.length > 150) sandbox.history = sandbox.history.slice(-150);
    saveSandbox();
  }

  function insertText(text) {
    line = line.slice(0, cursor) + text + line.slice(cursor);
    cursor += text.length;
    redrawLine();
  }

  function backspace() {
    if (cursor <= 0) return;
    line = line.slice(0, cursor - 1) + line.slice(cursor);
    cursor -= 1;
    redrawLine();
  }

  function deleteForward() {
    if (cursor >= line.length) return;
    line = line.slice(0, cursor) + line.slice(cursor + 1);
    redrawLine();
  }

  function moveCursor(delta) {
    const next = Math.max(0, Math.min(line.length, cursor + delta));
    if (next === cursor) return;
    cursor = next;
    term.write(delta > 0 ? `\x1b[${delta}C` : `\x1b[${-delta}D`);
  }

  function historyStep(delta) {
    if (!sandbox.history.length) return;
    if (histIndex === -1 && delta < 0) {
      histDraft = line;
      histIndex = sandbox.history.length - 1;
    } else if (delta < 0) {
      histIndex = Math.max(0, histIndex - 1);
    } else if (delta > 0) {
      if (histIndex === -1) return;
      histIndex += 1;
      if (histIndex >= sandbox.history.length) {
        histIndex = -1;
        line = histDraft;
        cursor = line.length;
        redrawLine();
        return;
      }
    }
    if (histIndex >= 0) {
      line = sandbox.history[histIndex];
      cursor = line.length;
      redrawLine();
    }
  }

  async function submitLine() {
    const raw = line;
    term.write('\r\n');
    busy = true;
    pushHistory(raw);
    try {
      await runCommand(raw);
    } catch (error) {
      term.writeln(`${C.bred}error:${C.reset} ${error && error.message ? error.message : String(error)}`);
    } finally {
      busy = false;
      writePrompt();
    }
  }

  function handleSandboxData(data) {
    if (busy) {
      if (data === '\x03') term.write('^C');
      return;
    }

    let i = 0;
    while (i < data.length) {
      const ch = data[i];

      if (ch === '\x1b') {
        const rest = data.slice(i);
        if (rest.startsWith('\x1b[A')) { historyStep(-1); i += 3; continue; }
        if (rest.startsWith('\x1b[B')) { historyStep(1); i += 3; continue; }
        if (rest.startsWith('\x1b[C')) { moveCursor(1); i += 3; continue; }
        if (rest.startsWith('\x1b[D')) { moveCursor(-1); i += 3; continue; }
        if (rest.startsWith('\x1b[H') || rest.startsWith('\x1bOH') || rest.startsWith('\x1b[1~')) { cursor = 0; redrawLine(); i += rest.startsWith('\x1b[1~') ? 4 : 3; continue; }
        if (rest.startsWith('\x1b[F') || rest.startsWith('\x1bOF') || rest.startsWith('\x1b[4~')) { cursor = line.length; redrawLine(); i += rest.startsWith('\x1b[4~') ? 4 : 3; continue; }
        if (rest.startsWith('\x1b[3~')) { deleteForward(); i += 4; continue; }
        const match = rest.match(/^\x1b\[[0-9;]*[A-Za-z~]/);
        if (match) { i += match[0].length; continue; }
        i += 1;
        continue;
      }

      i += 1;

      if (ch === '\r' || ch === '\n') {
        if (ch === '\n' && i >= 2 && data[i - 2] === '\r') continue;
        submitLine();
        // Sisa data setelah Enter akan diabaikan sampai prompt muncul agar tidak menumpuk.
        return;
      }
      if (ch === '\x7f' || ch === '\b') { backspace(); continue; }
      if (ch === '\x03') {
        term.write(`^C\r\n`);
        line = '';
        cursor = 0;
        writePrompt();
        continue;
      }
      if (ch === '\x0c') {
        term.clear();
        redrawLine();
        continue;
      }
      if (ch === '\x15') {
        line = line.slice(cursor);
        cursor = 0;
        redrawLine();
        continue;
      }
      if (ch === '\x0b') {
        line = line.slice(0, cursor);
        redrawLine();
        continue;
      }
      if (ch === '\x01') { cursor = 0; redrawLine(); continue; }
      if (ch === '\x05') { cursor = line.length; redrawLine(); continue; }
      if (ch === '\x17') {
        let start = cursor;
        while (start > 0 && /\s/.test(line[start - 1])) start -= 1;
        while (start > 0 && !/\s/.test(line[start - 1])) start -= 1;
        line = line.slice(0, start) + line.slice(cursor);
        cursor = start;
        redrawLine();
        continue;
      }
      if (ch === '\t') continue;
      if (ch >= ' ') {
        insertText(ch);
      }
    }
  }

  function handleData(data) {
    if (!term) return;
    if (mode === 'real' && ws && ws.readyState === WebSocket.OPEN) {
      ws.send('0' + data);
      return;
    }
    handleSandboxData(data);
  }

  /* ---------------- Real ttyd connection ---------------- */

  function normalizeWsUrl(raw) {
    let value = String(raw || '').trim();
    if (!value) throw new Error('Masukkan URL ttyd terlebih dahulu.');
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) value = `ws://${value}`;
    let url;
    try { url = new URL(value); } catch { throw new Error('Format URL tidak valid.'); }
    if (url.protocol === 'http:') url.protocol = 'ws:';
    if (url.protocol === 'https:') url.protocol = 'wss:';
    if (url.protocol !== 'ws:' && url.protocol !== 'wss:') {
      throw new Error('URL harus memakai ws://, wss://, http://, atau https://.');
    }
    if (!url.pathname || url.pathname === '/') url.pathname = '/ws';
    if (window.location.protocol === 'https:' && url.protocol === 'ws:' && !isLocalHost(url.hostname)) {
      throw new Error('Halaman HTTPS tidak bisa membuka ws:// ke host non-lokal. Gunakan wss:// (reverse proxy) atau buka Repotools lewat http://localhost.');
    }
    return url.href;
  }

  function isLocalHost(hostname) {
    const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
    return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.endsWith('.localhost');
  }

  function showModalError(message) {
    modalError.textContent = message;
    modalError.hidden = false;
  }

  function clearModalError() {
    modalError.hidden = true;
    modalError.textContent = '';
  }

  function openModal() {
    clearModalError();
    if (!wsUrlInput.value) wsUrlInput.value = 'ws://127.0.0.1:7681/ws';
    modal.hidden = false;
    window.setTimeout(() => wsUrlInput.focus(), 40);
  }

  function closeModal() {
    modal.hidden = true;
    clearModalError();
  }

  function sendResize() {
    if (!ws || ws.readyState !== WebSocket.OPEN || !term) return;
    try {
      ws.send('1' + JSON.stringify({ columns: term.cols, rows: term.rows }));
    } catch { /* abaikan */ }
  }

  function setRealUi(connected) {
    badge.textContent = connected ? 'LIVE' : 'SANDBOX';
    badge.classList.toggle('is-live', connected);
    banner.hidden = connected;
    realBtn.querySelector('span').textContent = connected ? 'Putuskan' : 'Termux asli';
    if (connected) {
      statusLeft.textContent = `termux asli · ${realUrl}`;
      statusRight.textContent = 'tersambung via ttyd WebSocket';
      clearBtn.disabled = false;
    } else {
      statusLeft.textContent = 'sandbox · filesystem browser';
      statusRight.textContent = 'Ctrl+L bersihkan · Ctrl+Shift+V tempel';
      clearBtn.disabled = false;
    }
  }

  function connectReal(rawUrl, authToken) {
    const wsUrl = normalizeWsUrl(rawUrl);
    if (ws && ws.readyState <= 1) {
      intentionalClose = true;
      try { ws.close(); } catch { /* abaikan */ }
      ws = null;
    }

    return new Promise((resolve, reject) => {
      let settled = false;
      let socket;
      try {
        socket = new WebSocket(wsUrl);
      } catch (error) {
        reject(new Error('Tidak bisa membuka WebSocket: ' + (error.message || 'URL tidak valid')));
        return;
      }
      socket.binaryType = 'arraybuffer';
      const connectTimer = window.setTimeout(() => {
        if (settled) return;
        settled = true;
        try { socket.close(); } catch { /* abaikan */ }
        reject(new Error('Waktu koneksi habis. Pastikan ttyd berjalan dan URL/port benar.'));
      }, 8000);

      socket.onopen = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(connectTimer);
        intentionalClose = false;
        ws = socket;
        realUrl = wsUrl;
        mode = 'real';
        banner.hidden = true;
        setRealUi(true);
        try {
          socket.send(JSON.stringify({
            AuthToken: authToken || '',
            columns: term ? term.cols : 80,
            rows: term ? term.rows : 24,
          }));
        } catch { /* abaikan */ }
        if (term) {
          term.reset();
          term.focus();
        }
        closeModal();
        resolve();
      };

      socket.onmessage = (event) => {
        if (socket !== ws) return;
        let text = '';
        if (typeof event.data === 'string') {
          text = event.data;
        } else if (event.data instanceof ArrayBuffer) {
          text = decoder ? decoder.decode(event.data, { stream: false }) : new TextDecoder().decode(event.data);
          // Beberapa server mengirim frame biner dengan byte header ASCII.
        } else {
          return;
        }
        if (!text) return;
        const header = text[0];
        const payload = text.slice(1);
        if (header === '0') {
          if (term) term.write(payload);
        } else if (header === '1') {
          let title = payload;
          if (payload.trim().startsWith('{')) {
            try {
              const info = JSON.parse(payload);
              if (info && typeof info.title === 'string') title = info.title;
            } catch { /* payload judul berupa teks biasa */ }
          }
          title = title.replace(/[\u0000-\u001f]/g, '').trim();
          if (title) statusLeft.textContent = `termux asli · ${title}`;
        } else if (header === '2') {
          /* preferensi server — diabaikan */
        } else if (term) {
          term.write(text);
        }
      };

      socket.onerror = () => {
        if (settled) {
          if (socket === ws && term) term.writeln(`\r\n${C.bred}[Error WebSocket]${C.reset} periksa URL, port, dan apakah ttyd mengizinkan koneksi.`);
        }
      };

      socket.onclose = () => {
        window.clearTimeout(connectTimer);
        if (socket !== ws) {
          if (!settled) {
            settled = true;
            const hint = window.location.protocol === 'https:' && wsUrl.startsWith('ws://')
              ? 'Halaman HTTPS memblokir ws://. Gunakan wss:// atau buka lewat http://localhost.'
              : 'Pastikan ttyd berjalan dengan flag -W, URL benar, dan tidak diblokir firewall.';
            reject(new Error(`Koneksi ditutup sebelum tersambung. ${hint}`));
          }
          return;
        }
        const wasIntentional = intentionalClose;
        intentionalClose = false;
        ws = null;
        mode = 'sandbox';
        proot = null;
        setRealUi(false);
        if (!wasIntentional && term) {
          term.writeln(`\r\n${C.bred}[Koneksi ttyd terputus]${C.reset}${wasIntentional ? '' : ' Kembali ke sandbox.'}`);
          writePrompt();
        }
      };
    });
  }

  function disconnectReal({ silent = false } = {}) {
    if (ws) {
      intentionalClose = true;
      try { ws.close(); } catch { /* abaikan */ }
      ws = null;
    }
    if (mode === 'real') {
      mode = 'sandbox';
      proot = null;
      setRealUi(false);
      if (!silent && term) {
        term.writeln(`\r\n${C.yellow}[Koneksi ttyd diputuskan]${C.reset} Kembali ke sandbox.`);
        writePrompt();
      }
    }
  }

  /* ---------------- Terminal events ---------------- */

  realBtn.addEventListener('click', () => {
    if (mode === 'real') {
      disconnectReal();
      return;
    }
    openModal();
  });

  bannerReal.addEventListener('click', openModal);
  clearBtn.addEventListener('click', () => {
    if (mode === 'real' && ws && ws.readyState === WebSocket.OPEN) {
      ws.send('0\x0c');
      return;
    }
    if (term) {
      term.clear();
      redrawLine();
    }
  });

  closeBtn.addEventListener('click', close);

  modalClose.addEventListener('click', closeModal);
  modalCancel.addEventListener('click', closeModal);
  modal.addEventListener('click', (event) => {
    if (event.target === modal) closeModal();
  });

  connectForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearModalError();
    connectBtn.disabled = true;
    const original = connectBtn.textContent;
    connectBtn.innerHTML = '<span class="spinner"></span><span>Menghubungkan…</span>';
    try {
      await connectReal(wsUrlInput.value, authTokenInput.value);
      authTokenInput.value = '';
    } catch (error) {
      showModalError(error.message || 'Gagal tersambung ke ttyd.');
    } finally {
      connectBtn.disabled = false;
      connectBtn.textContent = original;
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || app.hidden) return;
    if (!modal.hidden) {
      event.preventDefault();
      closeModal();
    } else {
      event.preventDefault();
      close();
    }
  });

  window.addEventListener('repotools:open-terminal', open);
  window.RepotoolsTerminal = {
    open,
    close,
    isOpen: () => !app.hidden,
    mode: () => mode,
  };
})();
