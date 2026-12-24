import fs from 'node:fs';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function isConfigured(val) {
  return Boolean(val && String(val).trim() !== '' && !String(val).startsWith('your_'));
}

/**
 * Returns YouTube Data API v3 connection status.
 */
export function getYouTubeStatus() {
  const connected =
    isConfigured(process.env.YOUTUBE_CLIENT_ID) &&
    isConfigured(process.env.YOUTUBE_CLIENT_SECRET) &&
    isConfigured(process.env.YOUTUBE_REFRESH_TOKEN);

  return {
    platform: 'youtube',
    connected,
    mode: connected ? 'live' : 'mock',
    label: connected ? 'Bağlı' : 'Token Bekliyor (Simülasyon)',
  };
}

/**
 * Maps YouTube API quota/auth errors into clear Turkish diagnostic messages.
 */
function formatYouTubeError(err) {
  const reason = err?.response?.data?.error?.errors?.[0]?.reason || '';
  const apiMessage = err?.response?.data?.error?.message || err?.message || 'Bilinmeyen hata';

  if (/quotaExceeded|uploadLimitExceeded/i.test(reason) || /quota|limit/i.test(apiMessage)) {
    return `Kota Aşıldı: Günlük YouTube Shorts yükleme/API sınırı doldu (${apiMessage}).`;
  }
  if (/invalid_grant|unauthorized|authError/i.test(reason) || /invalid_grant|token|credential/i.test(apiMessage)) {
    return `Token Geçersiz: YouTube OAuth2 refresh token geçersiz veya süresi dolmuş.`;
  }
  if (/youtubeSignupRequired|forbidden/i.test(reason)) {
    return `Doğrulama Hatası: Kanal doğrulanmamış veya YouTube erişimi eksik (${apiMessage}).`;
  }
  return apiMessage;
}

/**
 * Uploads output/final_video.mp4 to YouTube Shorts via videos.insert (or Simulation mode).
 */
export async function publishYouTubeShort({
  videoPath,
  title,
  description,
  hashtags = '',
  publishAt = null,
  onLog = () => {},
}) {
  const status = getYouTubeStatus();

  if (!status.connected) {
    onLog('[MOCK] YouTube OAuth2 istemcisi hazirlandi');
    await sleep(900);
    onLog(`[MOCK] YouTube Shorts stream baslatildi (kapak: ilk 0.5sn): ${title}`);
    await sleep(1100);
    if (publishAt) {
      onLog(`[MOCK] YouTube Shorts zamanlama ayarlandi (private -> publishAt: ${publishAt})`);
    }
    await sleep(1000);
    const mockId = `yt_mock_${Date.now()}`;
    onLog(`[MOCK] YouTube Shorts yayinlandi (videoId: ${mockId})`);
    return {
      mode: 'mock',
      status: 'YAYINDA (Simülasyon)',
      postId: mockId,
      url: `https://youtube.com/shorts/${mockId}`,
    };
  }

  try {
    const { google } = await import('googleapis');
    const oauth2Client = new google.auth.OAuth2(
      process.env.YOUTUBE_CLIENT_ID.trim(),
      process.env.YOUTUBE_CLIENT_SECRET.trim()
    );
    oauth2Client.setCredentials({
      refresh_token: process.env.YOUTUBE_REFRESH_TOKEN.trim(),
    });

    const youtube = google.youtube({ version: 'v3', auth: oauth2Client });
    const tags = hashtags
      .split(/\s+/)
      .map((t) => t.replace(/^#/, '').trim())
      .filter(Boolean);

    const videoTitle = /#shorts/i.test(title) ? title : `${title} #Shorts`.slice(0, 100);
    const fullDescription = [description, hashtags].filter(Boolean).join('\n\n');

    const statusBody = publishAt
      ? {
          privacyStatus: 'private',
          publishAt,
          selfDeclaredMadeForKids: false,
        }
      : {
          privacyStatus: 'public',
          selfDeclaredMadeForKids: false,
        };

    onLog(`[YouTube] videos.insert yuklemesi baslatiliyor (${videoTitle})...`);
    const res = await youtube.videos.insert({
      part: ['snippet', 'status'],
      requestBody: {
        snippet: {
          title: videoTitle,
          description: fullDescription,
          tags: tags.length > 0 ? tags : ['Shorts', 'Felsefe', 'Psikoloji'],
          categoryId: '22',
        },
        status: statusBody,
      },
      media: {
        mimeType: 'video/mp4',
        body: fs.createReadStream(videoPath),
      },
    });

    const videoId = res.data?.id;
    onLog(`[YouTube] Yukleme basarili! Video ID: ${videoId}`);
    return {
      mode: 'live',
      status: 'YAYINDA',
      postId: videoId,
      url: `https://youtube.com/shorts/${videoId}`,
    };
  } catch (err) {
    throw new Error(formatYouTubeError(err));
  }
}
