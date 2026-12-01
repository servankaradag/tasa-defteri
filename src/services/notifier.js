import fetch from 'node-fetch';

function isConfigured(value) {
  return Boolean(value && String(value).trim() !== '' && !String(value).startsWith('your_'));
}

/**
 * Sends a Telegram bot message when TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are configured.
 * Falls back silently to simulation logging if credentials are missing.
 */
export async function sendTelegramMessage(text, { onLog = () => {} } = {}) {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();

  if (!isConfigured(token) || !isConfigured(chatId)) {
    onLog(`[Telegram Simülasyon] ${text}`);
    return { mode: 'mock', sent: false, text };
  }

  try {
    const endpoint = `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
      }),
    });

    if (!res.ok) {
      const body = await res.text();
      onLog(`[Telegram Uyari] Bildirim gonderilemedi (${res.status}): ${body}`);
      return { mode: 'live', sent: false, status: res.status };
    }

    return { mode: 'live', sent: true };
  } catch (err) {
    onLog(`[Telegram Uyari] Baglanti hatasi: ${err.message}`);
    return { mode: 'live', sent: false, error: err.message };
  }
}

export function notifyRenderCompleted(episodeTitle, opts = {}) {
  return sendTelegramMessage(`🎬 ${episodeTitle} videosu üretildi.`, opts);
}

export function notifyPublishSuccess(platform, linkOrId, opts = {}) {
  return sendTelegramMessage(`🚀 ${platform} yayını başarılı: ${linkOrId}`, opts);
}

export function notifyError(errorMessage, opts = {}) {
  return sendTelegramMessage(`⚠️ Dağıtım Hatası: ${errorMessage}`, opts);
}
