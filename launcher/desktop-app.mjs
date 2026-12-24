import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const PORT = Number(process.env.ADMIN_PORT) || 3001;
const HEALTH_URL = `http://127.0.0.1:${PORT}/api/health`;
const TARGET_URL = `http://localhost:${PORT}/?desktop=1#v2`;
const SPLASH_HTML_PATH = path.join(__dirname, 'splash.html');
const APP_ICON_SVG_PATH = path.join(PROJECT_ROOT, 'assets', 'app-icon.svg');
const LOGS_DIR = path.join(PROJECT_ROOT, 'logs');
const LOG_FILE_PATH = path.join(LOGS_DIR, 'desktop-studio.log');
const PROFILE_DIR = path.join(PROJECT_ROOT, 'cache', 'desktop_app_profile');
const SERVER_ENTRY = fs.existsSync(path.join(PROJECT_ROOT, 'src', 'server.js'))
  ? path.join(PROJECT_ROOT, 'src', 'server.js')
  : path.join(PROJECT_ROOT, 'server.js');
const BOOT_TIMEOUT_MS = 20000;

function appendLog(text) {
  try {
    fs.mkdirSync(LOGS_DIR, { recursive: true });
    fs.appendFileSync(LOG_FILE_PATH, text, 'utf-8');
  } catch {
    // ignore log disk write failure
  }
}

function appendLogLine(line) {
  appendLog(`[${new Date().toISOString()}] ${line}\n`);
}

function firstExisting(candidates) {
  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export async function findAppBrowser() {
  const platform = process.platform;
  if (platform === 'win32') {
    const pf = process.env.ProgramFiles || 'C:\\Program Files';
    const pfx86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const localApp = process.env.LOCALAPPDATA || '';
    const found = firstExisting([
      path.join(pfx86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(localApp, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pfx86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(localApp, 'Google', 'Chrome', 'Application', 'chrome.exe'),
      path.join(pf, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
      path.join(localApp, 'BraveSoftware', 'Brave-Browser', 'Application', 'brave.exe'),
    ]);
    if (found) return { executable: found, source: 'system' };
  } else if (platform === 'darwin') {
    const found = firstExisting([
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ]);
    if (found) return { executable: found, source: 'system' };
  } else {
    for (const bin of ['google-chrome', 'microsoft-edge', 'chromium', 'chromium-browser', 'brave-browser']) {
      try {
        const resolved = execFileSync('which', [bin], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
        if (resolved && fs.existsSync(resolved)) {
          return { executable: resolved, source: 'system' };
        }
      } catch {
        // try next
      }
    }
  }

  // Fallback: Playwright bundled Chromium (zero extra install!)
  try {
    const pw = await import('playwright');
    const pwPath = pw.chromium?.executablePath?.();
    if (pwPath && fs.existsSync(pwPath)) {
      return { executable: pwPath, source: 'playwright' };
    }
  } catch {
    // ignore
  }

  return null;
}

function checkTcpPortOpen(port, host = '127.0.0.1', timeoutMs = 800) {
  return new Promise((resolve) => {
    const socket = net.createConnection({ port, host });
    let settled = false;
    const finish = (isOpen) => {
      if (settled) return;
      settled = true;
      try {
        socket.destroy();
      } catch {
        // ignore
      }
      resolve(isOpen);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

function getPortOwnerInfo(port) {
  try {
    if (process.platform === 'win32') {
      const cmd =
        `$c = Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1; ` +
        `if ($c) { $p = Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue; ` +
        `@{ pid = $c.OwningProcess; name = $p.ProcessName } | ConvertTo-Json -Compress }`;
      const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], {
        encoding: 'utf-8',
        windowsHide: true,
        timeout: 3000,
      }).trim();
      if (out) {
        const parsed = JSON.parse(out);
        if (parsed?.pid) return { pid: parsed.pid, name: parsed.name || 'unknown' };
      }
    } else {
      const out = execFileSync('lsof', ['-iTCP:' + port, '-sTCP:LISTEN', '-n', '-P', '-Fp', '-Fc'], {
        encoding: 'utf-8',
        timeout: 2000,
      });
      const pidMatch = out.match(/^p(\d+)/m);
      const cmdMatch = out.match(/^c(.+)/m);
      if (pidMatch) return { pid: Number(pidMatch[1]), name: cmdMatch ? cmdMatch[1] : 'unknown' };
    }
  } catch {
    // best-effort diagnostics
  }
  return null;
}

async function checkHealth(timeoutMs = 1200) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(HEALTH_URL, { signal: controller.signal });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    return data?.ok ? data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function checkLegacyTasaStudio(timeoutMs = 1200) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/`, { signal: controller.signal });
    if (!res.ok) return false;
    const html = await res.text();
    return /Tasa Defteri/i.test(html);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

function readTailLogs(maxChars = 6000) {
  try {
    if (!fs.existsSync(LOG_FILE_PATH)) return '';
    const txt = fs.readFileSync(LOG_FILE_PATH, 'utf-8');
    return txt.length > maxChars ? txt.slice(-maxChars) : txt;
  } catch (err) {
    return `Log okuma hatası: ${err.message}`;
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const isDryRun = args.has('--dry-run');
  const isNoGui = args.has('--no-gui');

  const browserInfo = await findAppBrowser();
  if (isDryRun) {
    const summary = {
      ok: Boolean(browserInfo && fs.existsSync(SPLASH_HTML_PATH) && fs.existsSync(SERVER_ENTRY)),
      mode: 'dry-run',
      platform: process.platform,
      port: PORT,
      targetUrl: TARGET_URL,
      nodeExecPath: process.execPath,
      projectRoot: PROJECT_ROOT,
      serverEntry: SERVER_ENTRY,
      browser: browserInfo,
      splashExists: fs.existsSync(SPLASH_HTML_PATH),
      iconSvgExists: fs.existsSync(APP_ICON_SVG_PATH),
      serverEntryExists: fs.existsSync(SERVER_ENTRY),
      profileDir: PROFILE_DIR,
      logFile: LOG_FILE_PATH,
    };
    console.log(JSON.stringify(summary, null, 2));
    process.exit(summary.ok ? 0 : 1);
  }

  if (!isNoGui && !browserInfo) {
    console.error('[Tasa Defteri Launcher] Uygun Chromium/Edge/Chrome tarayıcısı bulunamadı.');
    process.exit(1);
  }

  fs.mkdirSync(LOGS_DIR, { recursive: true });
  fs.mkdirSync(PROFILE_DIR, { recursive: true });

  const state = {
    state: 'booting', // booting | ready | error
    step: 1,
    message: `Port ${PORT} kontrol ediliyor...`,
    error: null,
    targetUrl: TARGET_URL,
  };

  let serverProc = null;
  let spawnedByLauncher = false;
  let browserProc = null;
  let shuttingDown = false;
  let bootRunId = 0;

  function killOwnedServer() {
    if (!spawnedByLauncher || !serverProc || serverProc.killed) return;
    try {
      serverProc.kill();
    } catch {
      // ignore
    }
    serverProc = null;
    spawnedByLauncher = false;
  }

  function shutdownAll(exitCode = 0) {
    if (shuttingDown) return;
    shuttingDown = true;
    killOwnedServer();
    try {
      splashServer.close();
    } catch {
      // ignore
    }
    if (browserProc && !browserProc.killed) {
      try {
        browserProc.kill();
      } catch {
        // ignore
      }
    }
    setTimeout(() => process.exit(exitCode), 150);
  }

  async function bootEngine() {
    const runId = ++bootRunId;
    state.state = 'booting';
    state.step = 1;
    state.message = `Port ${PORT} kontrol ediliyor...`;
    state.error = null;

    appendLog(`\n===== [Tasa Defteri Stüdyo] Başlatma: ${new Date().toISOString()} =====\n`);
    appendLogLine(`[Launcher] cwd=${PROJECT_ROOT} node=${process.execPath} server=${SERVER_ENTRY}`);

    // 1) Check if Port 3001 already has a live Tasa Defteri server or a conflicting process
    const existing = await checkHealth(1200);
    if (runId !== bootRunId) return;
    if (existing) {
      const owner = getPortOwnerInfo(PORT);
      appendLogLine(
        `[Launcher] Aktif Tasa Defteri sunucusu zaten calisiyor (rev=${existing.rev || 'V4.1'}, pid=${owner?.pid || '?'}), dogrudan baglaniliyor.`
      );
      spawnedByLauncher = false;
      state.step = 3;
      state.message = `Aktif motor bulundu (${existing.rev || 'V4.1'}), bağlanılıyor...`;
      await new Promise((r) => setTimeout(r, 180));
      if (runId !== bootRunId) return;
      state.state = 'ready';
      state.message = 'Hazır! Stüdyo açılıyor...';
      return;
    }

    const portInUse = await checkTcpPortOpen(PORT, '127.0.0.1', 800);
    if (runId !== bootRunId) return;
    if (portInUse) {
      const owner = getPortOwnerInfo(PORT);
      const isLegacyTasa = await checkLegacyTasaStudio(1200);
      if (runId !== bootRunId) return;
      if (isLegacyTasa) {
        appendLogLine(
          `[Launcher] Port ${PORT} uzerinde mevcut bir Tasa Defteri sunucusu bulundu (PID=${owner?.pid || '?'}, surec=${owner?.name || '?'}). Yeniden baslatmadan baglaniliyor.`
        );
        spawnedByLauncher = false;
        state.step = 3;
        state.message = 'Mevcut Tasa Defteri motoruna bağlanılıyor...';
        await new Promise((r) => setTimeout(r, 180));
        if (runId !== bootRunId) return;
        state.state = 'ready';
        state.message = 'Hazır! Stüdyo açılıyor...';
        return;
      }

      const ownerText = owner ? `PID: ${owner.pid} (${owner.name})` : 'bilinmeyen süreç';
      const errMsg = `Port ${PORT} başka bir uygulama tarafından tutuluyor (${ownerText}). Lütfen ilgili uygulamayı kapatıp "Yeniden Dene" butonuna tıklayın.`;
      appendLogLine(`[Launcher] PORT CAKISMASI: ${errMsg}`);
      state.state = 'error';
      state.step = 1;
      state.error = errMsg;
      return;
    }

    // 2) Verify server entry exists & spawn directly with process.execPath (never npm)
    if (!fs.existsSync(SERVER_ENTRY)) {
      const errMsg = `Sunucu dosyası bulunamadı: ${SERVER_ENTRY}`;
      appendLogLine(`[Launcher] HATA: ${errMsg}`);
      state.state = 'error';
      state.step = 2;
      state.error = errMsg;
      return;
    }

    state.step = 2;
    state.message = 'Render motoru başlatılıyor...';
    killOwnedServer();

    let earlyFailure = null;
    let lastErrorLine = '';

    try {
      serverProc = spawn(process.execPath, [SERVER_ENTRY], {
        cwd: PROJECT_ROOT,
        env: { ...process.env, ADMIN_PORT: String(PORT) },
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
      spawnedByLauncher = true;
      appendLogLine(`[Launcher] Sunucu sureci baslatildi (PID=${serverProc.pid})`);

      serverProc.stdout?.on('data', (chunk) => {
        const text = chunk.toString('utf-8');
        appendLog(text);
      });

      serverProc.stderr?.on('data', (chunk) => {
        const text = chunk.toString('utf-8');
        appendLog(`[STDERR] ${text}`);
        const lines = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        if (lines.length > 0) {
          lastErrorLine = lines[lines.length - 1];
        }
      });

      serverProc.on('error', (err) => {
        earlyFailure = `Sunucu başlatma hatası: ${err.message}`;
        appendLogLine(`[Launcher] ERROR: ${err.stack || err.message}`);
      });

      serverProc.on('exit', (code, signal) => {
        if (!earlyFailure) {
          const detail = lastErrorLine ? ` — ${lastErrorLine}` : '';
          earlyFailure = `Render motoru erken sonlandı (kod: ${code ?? 'null'}, sinyal: ${signal || 'yok'})${detail}`;
        }
        appendLogLine(`[Launcher] EXIT: code=${code} signal=${signal || 'none'}`);
      });
    } catch (err) {
      const errMsg = `Node sunucu süreci başlatılamadı: ${err.message}`;
      appendLogLine(`[Launcher] SPAWN CATCH: ${err.stack || err.message}`);
      state.state = 'error';
      state.step = 2;
      state.error = errMsg;
      return;
    }

    // 3) Poll /api/health until ready — abort immediately if child crashes/exits
    const startedAt = Date.now();
    while (Date.now() - startedAt < BOOT_TIMEOUT_MS) {
      if (runId !== bootRunId || shuttingDown) return;
      if (earlyFailure) {
        state.state = 'error';
        state.step = 2;
        state.error = earlyFailure;
        return;
      }

      const health = await checkHealth(900);
      if (runId !== bootRunId || shuttingDown) return;
      if (health) {
        const elapsedMs = Date.now() - startedAt;
        appendLogLine(`[Launcher] /api/health 200 OK (${elapsedMs}ms, rev=${health.rev || 'V4.1'}) -> Stüdyo açılıyor.`);
        state.step = 3;
        state.message = 'Stüdyo hazırlanıyor...';
        await new Promise((r) => setTimeout(r, 180));
        if (runId !== bootRunId || shuttingDown) return;
        state.state = 'ready';
        state.message = 'Hazır! Stüdyo açılıyor...';
        return;
      }
      await new Promise((r) => setTimeout(r, 200));
    }

    const owner = getPortOwnerInfo(PORT);
    const extra = owner
      ? ` (Port ${PORT} sahibi: PID ${owner.pid} / ${owner.name})`
      : lastErrorLine
        ? ` — Son hata: ${lastErrorLine}`
        : '';
    const timeoutMsg = `Sunucu ${Math.round(BOOT_TIMEOUT_MS / 1000)} saniye içinde yanıt vermedi (Port ${PORT})${extra}`;
    appendLogLine(`[Launcher] TIMEOUT: ${timeoutMsg}`);
    state.state = 'error';
    state.step = 2;
    state.error = timeoutMsg;
  }

  const splashServer = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    if (urlPath === '/' || urlPath === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      fs.createReadStream(SPLASH_HTML_PATH).pipe(res);
      return;
    }
    if (urlPath === '/assets/app-icon.svg') {
      res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
      fs.createReadStream(APP_ICON_SVG_PATH).pipe(res);
      return;
    }
    if (urlPath === '/api/splash-status') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(state));
      return;
    }
    if (urlPath === '/api/splash-logs') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify({ ok: true, logFile: LOG_FILE_PATH, logs: readTailLogs() }));
      return;
    }
    if (urlPath === '/api/splash-retry' && req.method === 'POST') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true }));
      bootEngine();
      return;
    }
    if (urlPath === '/api/splash-quit' && req.method === 'POST') {
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ ok: true }));
      shutdownAll(0);
      return;
    }
    res.writeHead(404);
    res.end('Not Found');
  });

  await new Promise((resolve) => splashServer.listen(0, '127.0.0.1', resolve));
  const splashPort = splashServer.address().port;
  const splashUrl = `http://127.0.0.1:${splashPort}/`;

  if (isNoGui) {
    // Headless live verification mode: boots real server.js via launcher & verifies splash transition
    await bootEngine();
    console.log(JSON.stringify({ splashUrl, state, logTail: readTailLogs(1200) }, null, 2));
    const ok = state.state === 'ready';
    shutdownAll(ok ? 0 : 1);
    return;
  }

  const browserLaunchTime = Date.now();
  const browserArgs = [
    `--app=${splashUrl}`,
    '--window-size=1480,920',
    `--user-data-dir=${PROFILE_DIR}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-features=Translate',
  ];

  browserProc = spawn(browserInfo.executable, browserArgs, {
    cwd: PROJECT_ROOT,
    stdio: 'ignore',
    windowsHide: false,
  });

  browserProc.on('exit', () => {
    const aliveMs = Date.now() - browserLaunchTime;
    if (aliveMs > 2000 || state.state !== 'ready') {
      shutdownAll(0);
    } else {
      try {
        splashServer.close();
      } catch {
        // ignore
      }
      process.exit(0);
    }
  });

  process.on('SIGINT', () => shutdownAll(0));
  process.on('SIGTERM', () => shutdownAll(0));

  // Kick off engine check & startup immediately while splash screen is visible
  bootEngine();
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isDirectRun) {
  main().catch((err) => {
    appendLogLine(`[Launcher FATAL] ${err.stack || err.message}`);
    console.error('[Tasa Defteri Launcher Error]', err);
    process.exit(1);
  });
}
