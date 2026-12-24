import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const APP_NAME = 'Tasa Defteri Stüdyo';
const DESKTOP_SCRIPT = path.join(PROJECT_ROOT, 'launcher', 'desktop-app.mjs');
const ICON_ICO = path.join(PROJECT_ROOT, 'assets', 'app-icon.ico');
const ICON_PNG = path.join(PROJECT_ROOT, 'assets', 'app-icon.png');
const VBS_LAUNCHER = path.join(PROJECT_ROOT, 'launcher', 'launch-hidden.vbs');

function getWindowsDesktopDir() {
  try {
    const out = execFileSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', "[Environment]::GetFolderPath('Desktop')"],
      { encoding: 'utf-8', windowsHide: true }
    ).trim();
    if (out && fs.existsSync(out)) return out;
  } catch {
    // fallback below
  }
  return path.join(os.homedir(), 'Desktop');
}

function installWindows(dryRun) {
  const desktopDir = getWindowsDesktopDir();
  const shortcutPath = path.join(desktopDir, `${APP_NAME}.lnk`);
  const nodeExe = process.execPath;

  if (dryRun) {
    return {
      ok: true,
      mode: 'dry-run',
      platform: 'win32',
      shortcutPath,
      vbsPath: VBS_LAUNCHER,
      iconPath: ICON_ICO,
      iconExists: fs.existsSync(ICON_ICO),
      launcherExists: fs.existsSync(DESKTOP_SCRIPT),
    };
  }

  // Hidden VBScript wrapper so double-clicking Desktop icon shows ZERO black CMD window
  const escVbs = (s) => String(s).replace(/"/g, '""');
  const vbsContent = [
    'Set WshShell = CreateObject("WScript.Shell")',
    `WshShell.CurrentDirectory = "${escVbs(PROJECT_ROOT)}"`,
    `WshShell.Run """${escVbs(nodeExe)}"" ""${escVbs(DESKTOP_SCRIPT)}""", 0, False`,
    '',
  ].join('\r\n');
  fs.writeFileSync(VBS_LAUNCHER, vbsContent, 'utf-8');

  const escPs = (s) => String(s).replace(/'/g, "''");
  const psScript = [
    '$WshShell = New-Object -ComObject WScript.Shell',
    `$Shortcut = $WshShell.CreateShortcut('${escPs(shortcutPath)}')`,
    `$Shortcut.TargetPath = 'wscript.exe'`,
    `$Shortcut.Arguments = '//nologo "${escPs(VBS_LAUNCHER)}"'`,
    `$Shortcut.WorkingDirectory = '${escPs(PROJECT_ROOT)}'`,
    `$Shortcut.IconLocation = '${escPs(ICON_ICO)},0'`,
    `$Shortcut.Description = 'Tasa Defteri Stüdyo — CapCut İnfografik & Base Track Motoru (V4.1)'`,
    '$Shortcut.Save()',
  ].join('; ');

  execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
    stdio: 'pipe',
    windowsHide: true,
  });

  if (!fs.existsSync(shortcutPath)) {
    throw new Error(`Kısayol oluşturulamadı: ${shortcutPath}`);
  }

  return {
    ok: true,
    platform: 'win32',
    shortcutPath,
    vbsPath: VBS_LAUNCHER,
    iconPath: ICON_ICO,
  };
}

function installMacOS(dryRun) {
  const desktopDir = path.join(os.homedir(), 'Desktop');
  const appBundle = path.join(desktopDir, `${APP_NAME}.app`);
  const macosDir = path.join(appBundle, 'Contents', 'MacOS');
  const resDir = path.join(appBundle, 'Contents', 'Resources');
  const launchScript = path.join(macosDir, 'launch');

  if (dryRun) {
    return {
      ok: true,
      mode: 'dry-run',
      platform: 'darwin',
      shortcutPath: appBundle,
      iconPath: ICON_PNG,
      iconExists: fs.existsSync(ICON_PNG),
      launcherExists: fs.existsSync(DESKTOP_SCRIPT),
    };
  }

  fs.mkdirSync(macosDir, { recursive: true });
  fs.mkdirSync(resDir, { recursive: true });
  if (fs.existsSync(ICON_PNG)) {
    fs.copyFileSync(ICON_PNG, path.join(resDir, 'app-icon.png'));
  }

  const plist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key><string>${APP_NAME}</string>
  <key>CFBundleExecutable</key><string>launch</string>
  <key>CFBundleIdentifier</key><string>com.tasadefteri.studio</string>
  <key>CFBundleVersion</key><string>4.1.0</string>
  <key>CFBundlePackageType</key><string>APPL</string>
</dict>
</plist>
`;
  fs.writeFileSync(path.join(appBundle, 'Contents', 'Info.plist'), plist, 'utf-8');
  const sh = `#!/bin/bash\ncd "${PROJECT_ROOT}"\n"${process.execPath}" "${DESKTOP_SCRIPT}" >/dev/null 2>&1 &\n`;
  fs.writeFileSync(launchScript, sh, 'utf-8');
  fs.chmodSync(launchScript, 0o755);

  return { ok: true, platform: 'darwin', shortcutPath: appBundle, iconPath: ICON_PNG };
}

function installLinux(dryRun) {
  const desktopDir = path.join(os.homedir(), 'Desktop');
  const desktopFile = path.join(desktopDir, `${APP_NAME}.desktop`);

  if (dryRun) {
    return {
      ok: true,
      mode: 'dry-run',
      platform: 'linux',
      shortcutPath: desktopFile,
      iconPath: ICON_PNG,
      iconExists: fs.existsSync(ICON_PNG),
      launcherExists: fs.existsSync(DESKTOP_SCRIPT),
    };
  }

  fs.mkdirSync(desktopDir, { recursive: true });
  const content = [
    '[Desktop Entry]',
    'Type=Application',
    `Name=${APP_NAME}`,
    'Comment=Tasa Defteri Stüdyo — CapCut İnfografik & Base Track Motoru (V4.1)',
    `Exec="${process.execPath}" "${DESKTOP_SCRIPT}"`,
    `Path=${PROJECT_ROOT}`,
    `Icon=${ICON_PNG}`,
    'Terminal=false',
    'Categories=AudioVideo;Video;Graphics;',
    '',
  ].join('\n');
  fs.writeFileSync(desktopFile, content, 'utf-8');
  fs.chmodSync(desktopFile, 0o755);

  return { ok: true, platform: 'linux', shortcutPath: desktopFile, iconPath: ICON_PNG };
}

function main() {
  const dryRun = process.argv.includes('--dry-run');
  let result;
  if (process.platform === 'win32') {
    result = installWindows(dryRun);
  } else if (process.platform === 'darwin') {
    result = installMacOS(dryRun);
  } else {
    result = installLinux(dryRun);
  }

  if (dryRun) {
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.ok ? 0 : 1);
  }

  console.log(`\n✅ Masaüstü kısayolu başarıyla oluşturuldu!`);
  console.log(`   Platform : ${result.platform}`);
  console.log(`   Kısayol  : ${result.shortcutPath}`);
  console.log(`   İkon     : ${result.iconPath}`);
  console.log(`\nArtık masaüstündeki "${APP_NAME}" ikonuna çift tıklayarak Stüdyo'yu doğrudan açabilirsiniz.\n`);
}

main();
