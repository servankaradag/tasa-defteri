import fetch from 'node-fetch';

const GRAPH_FB_BASE = 'https://graph.facebook.com/v21.0';
const GRAPH_IG_BASE = 'https://graph.instagram.com';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function isConfigured(val) {
  return Boolean(val && String(val).trim() !== '' && !String(val).startsWith('your_'));
}

/**
 * Computes Instagram connection status and remaining days for the 60-day long-lived token.
 */
export function getInstagramStatus() {
  const igUserId = process.env.IG_USER_ID;
  const accessToken = process.env.IG_ACCESS_TOKEN;
  const connected = isConfigured(igUserId) && isConfigured(accessToken);

  if (!connected) {
    return {
      platform: 'instagram',
      connected: false,
      mode: 'mock',
      remainingDays: null,
      label: '60 Günlük Token Yok (Simülasyon)',
    };
  }

  let remainingDays = null;
  const expiresRaw = process.env.IG_TOKEN_EXPIRES_AT;
  if (expiresRaw) {
    const expMs = /^\d+$/.test(expiresRaw.trim())
      ? Number(expiresRaw.trim())
      : Date.parse(expiresRaw);
    if (Number.isFinite(expMs)) {
      remainingDays = Math.max(0, Math.ceil((expMs - Date.now()) / 86400000));
    }
  }

  return {
    platform: 'instagram',
    connected: true,
    mode: 'live',
    remainingDays,
    label:
      remainingDays !== null
        ? `Bağlı (${remainingDays} Gün Kaldı)`
        : 'Bağlı (60 Günlük Token)',
  };
}

/**
 * Refreshes the 60-day long-lived Instagram User Access Token if expiring within 7 days.
 */
export async function refreshLongLivedToken(onLog = () => {}) {
  const token = process.env.IG_ACCESS_TOKEN?.trim();
  if (!isConfigured(token)) return null;

  const status = getInstagramStatus();
  if (status.remainingDays !== null && status.remainingDays > 7) {
    return token;
  }

  if (status.remainingDays === null) {
    return token;
  }

  onLog('[Instagram] 60 gunluk token suresi yaklasiyor, refresh_access_token cagriliyor...');
  const url = new URL(`${GRAPH_IG_BASE}/refresh_access_token`);
  url.searchParams.set('grant_type', 'ig_refresh_token');
  url.searchParams.set('access_token', token);

  const res = await fetch(url.toString());
  const data = await res.json();

  if (!res.ok || data.error) {
    const msg = data?.error?.message || `HTTP ${res.status}`;
    throw new Error(`Token Yenilenemedi: ${msg}`);
  }

  if (data.access_token) {
    process.env.IG_ACCESS_TOKEN = data.access_token;
    const expiresInSec = Number(data.expires_in) || 60 * 24 * 3600;
    process.env.IG_TOKEN_EXPIRES_AT = new Date(Date.now() + expiresInSec * 1000).toISOString();
    onLog('[Instagram] Uzun omurlu kullanici tokeni yenilendi.');
  }

  return process.env.IG_ACCESS_TOKEN;
}

/**
 * Publishes an MP4 Reel to Instagram via the two-step Graph API Container flow (or Simulation mode).
 */
export async function publishInstagramReel({
  videoPath,
  caption,
  issueTempVideoUrl,
  onLog = () => {},
}) {
  const igUserId = process.env.IG_USER_ID?.trim();
  const status = getInstagramStatus();

  if (!status.connected) {
    const { tempUrl } = issueTempVideoUrl(videoPath);
    onLog(`[MOCK] Instagram gecici URL uretildi -> ${tempUrl}`);
    await sleep(900);
    onLog('[MOCK] Instagram Container olusturuldu (media_type: REELS)');
    await sleep(1100);
    onLog('[MOCK] Instagram Container durumu kontrol ediliyor: FINISHED');
    await sleep(1000);
    const mockId = `ig_mock_${Date.now()}`;
    onLog(`[MOCK] Instagram Video yayinlandi (id: ${mockId})`);
    return {
      mode: 'mock',
      status: 'YAYINDA (Simülasyon)',
      postId: mockId,
      url: `https://instagram.com/reel/${mockId}`,
    };
  }

  const accessToken = await refreshLongLivedToken(onLog);

  const publicBaseUrl = process.env.PUBLIC_BASE_URL?.trim();
  if (!publicBaseUrl) {
    throw new Error(
      'PUBLIC_BASE_URL tanimli degil (Meta yerel dosya kabul etmez; HTTPS tunel/domain gerekir).'
    );
  }

  const { tempUrl } = issueTempVideoUrl(videoPath, publicBaseUrl);
  onLog(`[Instagram] Gecici imzali medya URL hazir: ${tempUrl}`);

  // Step 1: Create REELS container with User Access Token (preserves audio/music)
  onLog('[Instagram] Adim 1/3: Reels Container olusturuluyor...');
  const createRes = await fetch(`${GRAPH_FB_BASE}/${encodeURIComponent(igUserId)}/media`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      media_type: 'REELS',
      video_url: tempUrl,
      caption: caption || '',
      share_to_feed: true,
      access_token: accessToken,
    }),
  });

  const createData = await createRes.json();
  if (!createRes.ok || createData.error || !createData.id) {
    const errMsg = createData?.error?.message || `HTTP ${createRes.status}`;
    if (/token|oauth|session|expired/i.test(errMsg)) {
      throw new Error(`Token Geçersiz: ${errMsg}`);
    }
    throw new Error(`Instagram Container Hatasi: ${errMsg}`);
  }

  const containerId = createData.id;
  onLog(`[Instagram] Container olusturuldu (${containerId}). Islenmesi bekleniyor...`);

  // Step 2: Poll container status every 5 seconds until FINISHED
  const maxAttempts = 24;
  let finished = false;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    await sleep(5000);
    const pollUrl = new URL(`${GRAPH_FB_BASE}/${encodeURIComponent(containerId)}`);
    pollUrl.searchParams.set('fields', 'status_code,status');
    pollUrl.searchParams.set('access_token', accessToken);

    const pollRes = await fetch(pollUrl.toString());
    const pollData = await pollRes.json();

    if (!pollRes.ok || pollData.error) {
      throw new Error(pollData?.error?.message || `Durum sorgu hatasi (${pollRes.status})`);
    }

    onLog(`[Instagram] Container durum kontrolu (${attempt}/${maxAttempts}): ${pollData.status_code}`);
    if (pollData.status_code === 'FINISHED') {
      finished = true;
      break;
    }
    if (pollData.status_code === 'ERROR' || pollData.status_code === 'EXPIRED') {
      throw new Error(`Instagram video isleme hatasi: ${pollData.status || pollData.status_code}`);
    }
  }

  if (!finished) {
    throw new Error('Instagram Container zaman asimina ugradi (FINISHED donmedi).');
  }

  // Step 3: Publish container
  onLog('[Instagram] Adim 3/3: Container yayina aliniyor...');
  const pubRes = await fetch(
    `${GRAPH_FB_BASE}/${encodeURIComponent(igUserId)}/media_publish`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        creation_id: containerId,
        access_token: accessToken,
      }),
    }
  );

  const pubData = await pubRes.json();
  if (!pubRes.ok || pubData.error || !pubData.id) {
    throw new Error(pubData?.error?.message || `Yayinlama hatasi (${pubRes.status})`);
  }

  onLog(`[Instagram] Reels yayinlandi! ID: ${pubData.id}`);
  return {
    mode: 'live',
    status: 'YAYINDA',
    postId: pubData.id,
    url: `https://instagram.com/reel/${pubData.id}`,
  };
}
