import fs from 'node:fs';
import fetch from 'node-fetch';

const TIKTOK_INIT_URL = 'https://open.tiktokapis.com/v2/post/publish/video/init/';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function isConfigured(val) {
  return Boolean(val && String(val).trim() !== '' && !String(val).startsWith('your_'));
}

/**
 * Returns TikTok Content Posting API v2 connection status.
 */
export function getTikTokStatus() {
  const connected = isConfigured(process.env.TIKTOK_ACCESS_TOKEN);
  return {
    platform: 'tiktok',
    connected,
    mode: connected ? 'live' : 'mock',
    label: connected ? 'Bağlı' : 'Bağlantı Yok (Simülasyon)',
  };
}

/**
 * Uploads MP4 video to TikTok via Content Posting API v2 (/v2/post/publish/video/init/) or Simulation mode.
 */
export async function publishTikTokVideo({
  videoPath,
  title,
  onLog = () => {},
}) {
  const status = getTikTokStatus();

  if (!status.connected) {
    onLog('[MOCK] TikTok /v2/post/publish/video/init/ istegi hazirlandi');
    await sleep(900);
    onLog('[MOCK] TikTok video parcasi yuklendi');
    await sleep(1100);
    onLog('[MOCK] TikTok yayin durumu onaylandi');
    await sleep(1000);
    const mockId = `tt_mock_${Date.now()}`;
    onLog(`[MOCK] TikTok Video yayinlandi (publish_id: ${mockId})`);
    return {
      mode: 'mock',
      status: 'YAYINDA (Simülasyon)',
      postId: mockId,
      url: `https://www.tiktok.com/@tasadefteri/video/${mockId}`,
    };
  }

  const accessToken = process.env.TIKTOK_ACCESS_TOKEN.trim();
  const stat = fs.statSync(videoPath);
  const videoSize = stat.size;

  onLog('[TikTok] /v2/post/publish/video/init/ cagriliyor...');
  const initRes = await fetch(TIKTOK_INIT_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
    },
    body: JSON.stringify({
      post_info: {
        title: String(title || '').slice(0, 150),
        privacy_level: 'PUBLIC_TO_EVERYONE',
        disable_duet: false,
        disable_comment: false,
        disable_stitch: false,
      },
      source_info: {
        source: 'FILE_UPLOAD',
        video_size: videoSize,
        chunk_size: videoSize,
        total_chunk_count: 1,
      },
    }),
  });

  const initData = await initRes.json();
  if (!initRes.ok || (initData.error && initData.error.code !== 'ok')) {
    const code = initData?.error?.code || initRes.status;
    const msg = initData?.error?.message || `HTTP ${initRes.status}`;
    if (/token|auth/i.test(String(code))) {
      throw new Error(`Token Geçersiz: TikTok erişim anahtarı geçersiz (${msg}).`);
    }
    if (/rate|limit|quota/i.test(String(code))) {
      throw new Error(`Kota Aşıldı: TikTok günlük gönderim sınırı (${msg}).`);
    }
    throw new Error(`TikTok Init Hatasi (${code}): ${msg}`);
  }

  const uploadUrl = initData?.data?.upload_url;
  const publishId = initData?.data?.publish_id;
  if (!uploadUrl) {
    throw new Error('TikTok init yanitinda upload_url donmedi.');
  }

  onLog(`[TikTok] Video binary akisi gonderiliyor (${(videoSize / (1024 * 1024)).toFixed(2)} MB)...`);
  const videoBuffer = fs.readFileSync(videoPath);
  const putRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: {
      'Content-Range': `bytes 0-${videoSize - 1}/${videoSize}`,
      'Content-Type': 'video/mp4',
    },
    body: videoBuffer,
  });

  if (!putRes.ok) {
    const errBody = await putRes.text();
    throw new Error(`TikTok Video Upload Hatasi (${putRes.status}): ${errBody}`);
  }

  onLog(`[TikTok] Video yuklemesi tamamlandi! publish_id: ${publishId}`);
  return {
    mode: 'live',
    status: 'YAYINDA',
    postId: publishId,
    url: `https://www.tiktok.com/@tasadefteri`,
  };
}
