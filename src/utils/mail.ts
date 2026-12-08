/** Minimal Gmail API reader for the login OTP and the password reset link. No extra packages. */
import { env } from './env';

const API = 'https://gmail.googleapis.com/gmail/v1/users/me';

interface Part {
  body?: { data?: string };
  parts?: Part[];
}

async function accessToken(): Promise<string> {
  const { clientId, clientSecret, refreshToken } = env.gmailApi;
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: 'refresh_token',
    }),
  });
  if (!response.ok) throw new Error(`Gmail token request failed: HTTP ${response.status}`);
  return ((await response.json()) as { access_token: string }).access_token;
}

async function get<T>(path: string, token: string): Promise<T> {
  const response = await fetch(`${API}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error(`Gmail request failed: HTTP ${response.status}`);
  return (await response.json()) as T;
}

async function listIds(to: string, token: string): Promise<string[]> {
  const query = encodeURIComponent(`to:${to} newer_than:1d`);
  const list = await get<{ messages?: { id: string }[] }>(`/messages?q=${query}`, token);
  return (list.messages ?? []).map((m) => m.id);
}

function decode(part: Part): string {
  const own = part.body?.data ? Buffer.from(part.body.data, 'base64url').toString('utf8') : '';
  return [own, ...(part.parts ?? []).map(decode)].join('\n');
}

/** Call before the action that sends the email, so that older emails are ignored. */
export async function seenMail(to: string): Promise<Set<string>> {
  if (env.mailMode !== 'gmail') return new Set();
  return new Set(await listIds(to, await accessToken()));
}

export async function readNewMail(
  to: string,
  seen: Set<string>,
  extract: (body: string) => string | null,
  timeoutMs = 90_000,
): Promise<string> {
  const token = await accessToken();
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    for (const id of await listIds(to, token)) {
      if (seen.has(id)) continue;
      const message = await get<{ payload: Part }>(`/messages/${id}?format=full`, token);
      const value = extract(decode(message.payload));
      if (value) return value;
    }
    await new Promise((done) => setTimeout(done, 3000));
  }
  throw new Error(`No matching email for ${to} within ${timeoutMs / 1000}s`);
}

export function extractOtp(body: string): string | null {
  const text = body.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ');
  return text.match(/(?:otp|code)\D{0,80}?(?<!\d)(\d{4})(?!\d)/i)?.[1] ?? null;
}

export function extractResetLink(body: string): string | null {
  const link = body.match(/https?:\/\/[^\s"'<>]*reset[^\s"'<>]*/i)?.[0];
  return link ? link.replace(/&amp;/g, '&') : null;
}
