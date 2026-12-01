import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { google } from 'googleapis';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../../..');
const DEFAULT_ENV_PATH = path.join(PROJECT_ROOT, '.env');

const YOUTUBE_UPLOAD_SCOPE = ['https://www.googleapis.com/auth/youtube.upload'];

function isConfigured(value) {
  return Boolean(value && String(value).trim() !== '' && !String(value).startsWith('your_'));
}

/**
 * Updates or appends an environment variable in raw .env file content without disturbing other keys.
 */
export function upsertEnvVar(rawContent, key, value) {
  const normalized = rawContent.replace(/\r\n/g, '\n');
  const lines = normalized.length > 0 ? normalized.split('\n') : [];
  const prefix = `${key}=`;
  let updated = false;

  const nextLines = lines.map((line) => {
    if (line.startsWith(prefix)) {
      updated = true;
      return `${key}=${value}`;
    }
    return line;
  });

  if (!updated) {
    if (nextLines.length > 0 && nextLines[nextLines.length - 1] === '') {
      nextLines.splice(nextLines.length - 1, 0, `${key}=${value}`);
    } else {
      nextLines.push(`${key}=${value}`);
    }
  }

  const out = nextLines.join('\n');
  return out.endsWith('\n') ? out : `${out}\n`;
}

async function saveRefreshTokenToEnv(envPath, refreshToken) {
  let raw = '';
  try {
    raw = await fs.readFile(envPath, 'utf-8');
  } catch {
    raw = '';
  }
  const updated = upsertEnvVar(raw, 'YOUTUBE_REFRESH_TOKEN', refreshToken);
  await fs.writeFile(envPath, updated, 'utf-8');
}

function renderStatusPage({ title, message, isError = false }) {
  const accent = isError ? '#ef4444' : '#ffaa00';
  return `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <title>${title}</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #0a0a0b;
      color: #eaeaea;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    }
    .card {
      max-width: 480px;
      padding: 28px 32px;
      background: #131416;
      border: 1px solid ${accent};
      border-radius: 14px;
      text-align: center;
    }
    h1 { font-size: 20px; margin: 0 0 10px; color: ${accent}; }
    p { font-size: 14px; color: #9ca3af; line-height: 1.6; margin: 0; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${title}</h1>
    <p>${message}</p>
  </div>
</body>
</html>`;
}

/**
 * Starts the local OAuth2 callback server, prints the consent URL, captures the authorization code,
 * exchanges it for a refresh_token, and writes YOUTUBE_REFRESH_TOKEN into .env.
 */
export async function authorizeYouTube({
  envPath = DEFAULT_ENV_PATH,
  port = 3002,
  clientId = null,
  clientSecret = null,
  oauthClientFactory = null,
  onReady = null,
} = {}) {
  dotenv.config({ path: envPath });

  const resolvedClientId = (clientId ?? process.env.YOUTUBE_CLIENT_ID)?.trim();
  const resolvedSecret = (clientSecret ?? process.env.YOUTUBE_CLIENT_SECRET)?.trim();

  if (!isConfigured(resolvedClientId) || !isConfigured(resolvedSecret)) {
    throw new Error(
      '.env dosyasinda YOUTUBE_CLIENT_ID ve YOUTUBE_CLIENT_SECRET tanimli olmalidir.'
    );
  }

  let server;
  let actualPort = port;
  let activeRedirectUri = `http://localhost:${port}/oauth2callback`;

  const oauth2Client = oauthClientFactory
    ? oauthClientFactory(resolvedClientId, resolvedSecret, activeRedirectUri)
    : new google.auth.OAuth2(resolvedClientId, resolvedSecret, activeRedirectUri);

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (fn, arg) => {
      if (settled) return;
      settled = true;
      if (server) {
        server.close(() => fn(arg));
      } else {
        fn(arg);
      }
    };

    server = http.createServer(async (req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', `http://localhost:${actualPort}`);
        if (reqUrl.pathname !== '/oauth2callback') {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Not Found');
          return;
        }

        const oauthError = reqUrl.searchParams.get('error');
        if (oauthError) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(
            renderStatusPage({
              title: 'Yetkilendirme Reddedildi',
              message: `Google OAuth hatasi: ${oauthError}`,
              isError: true,
            })
          );
          finish(reject, new Error(`Kullanici yetkilendirmeyi reddetti: ${oauthError}`));
          return;
        }

        const code = reqUrl.searchParams.get('code');
        if (!code) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(
            renderStatusPage({
              title: 'Yetki Kodu Eksik',
              message: 'Geri cagirma URL icinde "code" parametresi bulunamadi.',
              isError: true,
            })
          );
          finish(reject, new Error('OAuth callback icinde code parametresi eksik.'));
          return;
        }

        console.log('\n[YouTube OAuth] Yetki kodu yakalandi, refresh_token aliniyor...');
        const { tokens } = await oauth2Client.getToken({
          code,
          redirect_uri: activeRedirectUri,
        });

        if (!tokens?.refresh_token) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(
            renderStatusPage({
              title: 'Refresh Token Alinamadi',
              message:
                'Google yanitinda refresh_token donmedi. Google hesap izinlerinden uygulamayi kaldirip tekrar deneyin.',
              isError: true,
            })
          );
          finish(
            reject,
            new Error(
              'Google OAuth yanitinda refresh_token donmedi (prompt=consent ile yeniden onay gerekir).'
            )
          );
          return;
        }

        await saveRefreshTokenToEnv(envPath, tokens.refresh_token);

        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          renderStatusPage({
            title: 'YouTube Yetkilendirmesi Başarılı',
            message:
              'Refresh token .env dosyasina kaydedildi. Bu tarayici sekmesini kapatip panele donebilirsiniz.',
          })
        );

        console.log(`[YouTube OAuth] YOUTUBE_REFRESH_TOKEN basariyla .env dosyasina yazildi!`);
        finish(resolve, { refreshToken: tokens.refresh_token, envPath });
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(
          renderStatusPage({
            title: 'Yetkilendirme Hatasi',
            message: err.message,
            isError: true,
          })
        );
        finish(reject, err);
      }
    });

    server.on('error', (err) => {
      finish(reject, new Error(`Geri cagirma sunucusu baslatilamadi: ${err.message}`));
    });

    server.listen(port, () => {
      actualPort = server.address().port;
      activeRedirectUri = `http://localhost:${actualPort}/oauth2callback`;

      const authUrl = oauth2Client.generateAuthUrl({
        access_type: 'offline',
        prompt: 'consent',
        scope: YOUTUBE_UPLOAD_SCOPE,
        redirect_uri: activeRedirectUri,
      });

      console.log('\n=======================================================');
      console.log(' Tasa Defteri — YouTube OAuth2 Yetkilendirme');
      console.log('=======================================================');
      console.log(`Geri cagirma sunucusu dinleniyor: ${activeRedirectUri}`);
      console.log('\nTarayicida acmak icin asagidaki onay URL\'ine tiklayin:\n');
      console.log(authUrl);
      console.log('\nOnay verdikten sonra token otomatik .env dosyasina yazilacaktir...\n');

      if (typeof onReady === 'function') {
        onReady({ port: actualPort, redirectUri: activeRedirectUri, authUrl });
      }
    });
  });
}

const isMain =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isMain) {
  authorizeYouTube().catch((err) => {
    console.error(`\n[YouTube OAuth Hatasi] ${err.message}`);
    process.exitCode = 1;
  });
}
