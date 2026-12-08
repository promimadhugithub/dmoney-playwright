/** Reads the login OTP and the password reset link from the Gmail inbox (IMAP + app password). */
import { env } from './env';
import { ImapClient } from './imap';

async function connect(): Promise<ImapClient> {
  const client = new ImapClient({
    host: process.env.IMAP_HOST || 'imap.gmail.com',
    port: Number(process.env.IMAP_PORT || 993),
    secure: process.env.IMAP_SECURE !== 'false',
    user: env.gmailAddress,
    password: env.gmailAppPassword,
  });
  await client.open();
  return client;
}

/** Call before the action that sends the email, so that older emails are ignored. */
export async function seenMail(to: string): Promise<Set<string>> {
  if (env.mailMode !== 'gmail') return new Set();
  const client = await connect();
  try {
    return new Set(await client.search(to));
  } finally {
    client.close();
  }
}

/** The newest email (not in `seen`) from which `extract` finds a value; returns its id and the value. */
export async function readNewestMail(
  to: string,
  seen: Set<string>,
  extract: (body: string) => string | null,
  timeoutMs = 90_000,
): Promise<{ id: string; value: string }> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const client = await connect();
    try {
      const fresh = (await client.search(to)).filter((id) => !seen.has(id)).sort((a, b) => Number(b) - Number(a));
      for (const id of fresh) {
        const value = extract(await client.fetchText(id));
        if (value) return { id, value };
      }
    } finally {
      client.close();
    }
    await new Promise((done) => setTimeout(done, 3000));
  }
  throw new Error(`No matching email for ${to} within ${timeoutMs / 1000}s`);
}

export async function readNewMail(
  to: string,
  seen: Set<string>,
  extract: (body: string) => string | null,
  timeoutMs = 90_000,
): Promise<string> {
  return (await readNewestMail(to, seen, extract, timeoutMs)).value;
}

export function extractOtp(body: string): string | null {
  const text = body.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ');
  return text.match(/(?:otp|code)\D{0,80}?(?<!\d)(\d{4})(?!\d)/i)?.[1] ?? null;
}

export function extractResetLink(body: string): string | null {
  const link = body.match(/https?:\/\/[^\s"'<>]*reset[^\s"'<>]*/i)?.[0];
  return link ? link.replace(/&amp;/g, '&') : null;
}
