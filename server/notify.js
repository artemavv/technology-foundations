// Telegram notifications for the admin. Configured with environment variables, none of which is
// in the repository:
//   TELEGRAM_BOT_TOKEN   the bot's token (from @BotFather)
//   TELEGRAM_CHAT_ID     the chat the messages go to (the admin's own chat with the bot)
//   PF_SITE_URL          optional, e.g. https://howitbegan.wiki.gd: adds a link to the approval page
//   TELEGRAM_API         optional, replaces https://api.telegram.org (for tests)
// Without the first two nothing is sent. Sending is best effort: it never delays or fails the
// request that triggered it, and an error is logged without the token.
const TIMEOUT_MS = 5000

// `nickname` and `login` are visitor input: they go into a plain-text message (no parse_mode),
// on one line each.
const oneLine = (s) => String(s).replace(/\s+/g, ' ').trim().slice(0, 80)

export function notifyNewRegistration({ login, nickname, waiting }) {
  const site = process.env.PF_SITE_URL?.replace(/\/+$/, '')
  const text = [
    `New registration: ${oneLine(nickname ?? login)} (login ${oneLine(login)})`,
    `${waiting} ${waiting === 1 ? 'account is' : 'accounts are'} waiting for approval.`,
    site && `${site}/users.html`,
  ]
    .filter(Boolean)
    .join('\n')
  void sendTelegram(text)
}

export async function sendTelegram(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN
  const chat = process.env.TELEGRAM_CHAT_ID
  if (!token || !chat) return false
  try {
    const res = await fetch(`${process.env.TELEGRAM_API ?? 'https://api.telegram.org'}/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!res.ok) console.warn(`telegram: sendMessage answered ${res.status}`)
    return res.ok
  } catch (e) {
    console.warn(`telegram: ${e.name}${e.cause?.code ? ` (${e.cause.code})` : ''}`) // the message of a fetch error may hold the URL, token included
    return false
  }
}
