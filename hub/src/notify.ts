// How the Hub reaches James. Telegram if a bot token is set, otherwise the log
// (and his 09:00 / 13:00 / 16:30 updates carry everything anyway).

export interface Notifier {
  tellJames(text: string, approve?: { messageId: string }): Promise<void>;
}

export class TelegramNotifier implements Notifier {
  async tellJames(text: string, approve?: { messageId: string }) {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const chat = process.env.TELEGRAM_JAMES_CHAT_ID;
    if (!token || !chat) {
      console.log(`[to James] ${text}`);
      return;
    }
    const reply_markup = approve
      ? { inline_keyboard: [[
          { text: 'Send it', callback_data: `yes:${approve.messageId}` },
          { text: 'No', callback_data: `no:${approve.messageId}` },
        ]] }
      : undefined;
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text, reply_markup }),
    });
    if (!res.ok) throw new Error(`Telegram refused: ${res.status}`);
  }
}
