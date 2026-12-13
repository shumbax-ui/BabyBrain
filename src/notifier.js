// Writes the report to outbox/ and, if configured, sends it to Telegram.
import fs from 'node:fs';
import path from 'node:path';

export async function deliver(text, { outDir, date, fetchImpl = fetch }) {
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, `raport-${date}.txt`), text, 'utf8');
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (token && chat) {
    const res = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: text.slice(0, 4000) })
    });
    if (!res.ok) throw new Error(`Telegram ${res.status}`);
    return 'telegram';
  }
  return 'fisier';
}
