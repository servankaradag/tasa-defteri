import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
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
const SERVER_ENTRY = path.join(PROJECT_ROOT, 'src', 'server.js');
const BOOT_TIMEOUT_MS = 15000;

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

  const browserInfo = await findAppBrowser();
  if (isDryRun) {
    const summary = {
      ok: Boolean(browserInfo && fs.existsSync(SPLASH_HTML_PATH) && fs.existsSync(SERVER_ENTRY)),
      mode: 'dry-run',
      platform: process.platform,
      port: PORT,
      targetUrl: TARGET_URL,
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

  if (!browserInfo) {
    console.error('[Tasa Defteri Launcher] Uygun Chromium/Edge/Chrome tarayıcısı bulunamadı.');
    process.exit(1);
  }

  fs.mkdirSync(LOGS_DIR, { recursive: true });
  fs.mkdirSync(PROFILE_DIR, { recursive: true });

  const state = {
    state: 'booting', // booting | ready | error
    step: 1,
    message: 'Port 3001 kontrol ediliyor...',
    error: null,
    targetUrl: TARGET_URL,
  };

  let serverProc = null;
  let spawnedByLauncher = false;
  let browserProc = null;
  let logStream = null;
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
      if (logStream) logStream.end();
    } catch {
      // ignore
    }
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

    // 1) Single-instance guard: check if server is already live
    const existing = await checkHealth(1200);
    if (runId !== bootRunId) return;
    if (existing) {
      spawnedByLauncher = false;
      state.step = 3;
      state.message = `Aktif motor bulundu (${existing.rev || 'V4.1'}), bağlanılıyor...`;
      await new Promise((r) => setTimeout(r, 220));
      if (runId !== bootRunId) return;
      state.state = 'ready';
      state.message = 'Hazır! Stüdyo açılıyor...';
      return;
    }

    // 2) Spawn server.js silently and pipe logs to logs/desktop-studio.log
    state.step = 2;
    state.message = 'Render motoru başlatılıyor...';
    killOwnedServer();

    try {
      if (logStream) {
        try { logStream.end(); } catch {}
      }
      logStream = fs.createWriteStream(LOG_FILE_PATH, { flags: 'a' });
      logStream.write(`\n===== [Tasa Defteri Stüdyo] Başlatma: ${new Date().toISOString()} =====\n`);
    } catch {
      logStream = null;
    }

    let earlyExitCode = null;
    try {
      serverProc = spawn(process.execPath, [SERVER_ENTRY], {
        cwd: PROJECT_ROOT,
        env: { ...process.env, ADMIN_PORT: String(PORT) },
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
      spawnedByLauncher = true;

      if (logStream) {
        serverProc.stdout?.pipe(logStream, { end: false });
        serverProc.stderr?.pipe(logStream, { end: false });
      }

      serverProc.on('exit', (code) => {
        earlyExitCode = code ?? 1;
        if (logStream) {
          try {
            logStream.write(`\n[Launcher] Sunucu süreci sonlandı (code=${earlyExitCode}).\n`);
          } catch {}
        }
      });

      serverProc.on('error', (err) => {
        earlyExitCode = 1;
        if (logStream) {
          try {
            logStream.write(`\n[Launcher] Sunucu başlatma hatası: ${err.message}\n`);
          } catch {}
        }
      });
    } catch (err) {
      state.state = 'error';
      state.step = 2;
      state.error = `Node sunucu süreci başlatılamadı: ${err.message}`;
      return;
    }

    // 3) Wait for /api/health up to 15 seconds
    const startedAt = Date.now();
    while (Date.now() - startedAt < BOOT_TIMEOUT_MS) {
      if (runId !== bootRunId || shuttingDown) return;
      if (earlyExitCode !== null) {
        state.state = 'error';
        state.step = 2;
        state.error = `Render motoru beklenmedik şekilde kapandı (kod: ${earlyExitCode}). Detaylar için "Logları Gör" butonuna tıklayın.`;
        return;
      }

      const health = await checkHealth(900);
      if (runId !== bootRunId || shuttingDown) return;
      if (health) {
        state.step = 3;
        state.message = 'Stüdyo hazırlanıyor...';
        await new Promise((r) => setTimeout(r, 200));
        if (runId !== bootRunId || shuttingDown) return;
        state.state = 'ready';
        state.message = 'Hazır! Stüdyo açılıyor...';
        return;
      }
      await new Promise((r) => setTimeout(r, 300));
    }

    state.state = 'error';
    state.step = 2;
    state.error = `Sunucu 15 saniye içinde yanıt vermedi (Port ${PORT}). Port başka bir uygulama tarafından kullanılıyor olabilir.`;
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
    // If browser stayed open long enough to be the real window (not delegated to existing instance),
    // cleanly shut down the Node server we spawned so zero orphan processes remain.
    const aliveMs = Date.now() - browserLaunchTime;
    if (aliveMs > 2000 || state.state !== 'ready') {
      shutdownAll(0);
    } else {
      // Rare case where browser delegated immediately to an existing app window
      try { splashServer.close(); } catch {}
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
    console.error('[Tasa Defteri Launcher Error]', err);
    process.exit(1);
  });
}
