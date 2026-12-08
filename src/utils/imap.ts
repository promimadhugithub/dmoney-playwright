/** A very small IMAP reader (no extra packages): log in, search the inbox, fetch a message. */
import net from 'node:net';
import tls from 'node:tls';

export interface ImapOptions {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
}

const quote = (text: string) => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/** Decodes one MIME part body according to its Content-Transfer-Encoding. */
function decodePart(head: string, body: string): string {
  const encoding = head.match(/content-transfer-encoding:\s*([\w-]+)/i)?.[1]?.toLowerCase();
  if (encoding === 'base64') return Buffer.from(body.replace(/\s+/g, ''), 'base64').toString('utf8');
  if (encoding === 'quoted-printable') {
    const bytes = body
      .replace(/=\r?\n/g, '')
      .replace(/=([0-9A-F]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
    return Buffer.from(bytes, 'latin1').toString('utf8');
  }
  return body;
}

/** Turns a raw email into plain readable text (all parts decoded and joined). */
export function readableText(raw: string): string {
  const chunks = raw.split(/\r?\n--[^\r\n]*/);
  return chunks
    .map((chunk) => {
      const split = chunk.search(/\r?\n\r?\n/);
      if (split < 0) return chunk;
      return decodePart(chunk.slice(0, split), chunk.slice(split).trim());
    })
    .join('\n');
}

export class ImapClient {
  private socket!: net.Socket;
  private buffer = '';
  private counter = 0;
  private waiting: (() => void) | null = null;

  constructor(private readonly options: ImapOptions) {}

  async open(): Promise<void> {
    const { host, port, secure } = this.options;
    this.socket = await new Promise<net.Socket>((resolve, reject) => {
      const socket = secure
        ? tls.connect({ host, port, servername: host }, () => resolve(socket))
        : net.connect({ host, port }, () => resolve(socket));
      socket.once('error', reject);
    });
    this.socket.setEncoding('utf8');
    this.socket.on('data', (chunk: string) => {
      this.buffer += chunk;
      this.waiting?.();
    });
    await this.until((text) => /^\* (OK|PREAUTH)/m.test(text));
    this.buffer = '';
    await this.run(`LOGIN ${quote(this.options.user)} ${quote(this.options.password)}`);
    await this.run('SELECT INBOX');
  }

  close(): void {
    this.socket?.destroy();
  }

  /** UIDs of the messages sent to this address in the last 2 days. */
  async search(to: string): Promise<string[]> {
    const since = new Date(Date.now() - 2 * 86_400_000);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const day = `${since.getUTCDate()}-${months[since.getUTCMonth()]}-${since.getUTCFullYear()}`;
    const reply = await this.run(`UID SEARCH SINCE ${day} TO ${quote(to)}`);
    const line = reply.match(/^\* SEARCH([^\r\n]*)/m)?.[1] ?? '';
    return line.trim().split(/\s+/).filter(Boolean);
  }

  async fetchText(uid: string): Promise<string> {
    const reply = await this.run(`UID FETCH ${uid} BODY.PEEK[]`);
    return readableText(reply);
  }

  private async until(done: (text: string) => boolean, timeout = 30_000): Promise<void> {
    const deadline = Date.now() + timeout;
    while (!done(this.buffer)) {
      if (Date.now() > deadline) throw new Error('The mail server did not answer in time');
      await new Promise<void>((resolve) => {
        this.waiting = resolve;
        setTimeout(resolve, 200);
      });
    }
    this.waiting = null;
  }

  /** Sends one command and returns everything the server said until its tagged answer. */
  private async run(command: string): Promise<string> {
    const tag = `A${String(++this.counter).padStart(3, '0')}`;
    this.buffer = '';
    this.socket.write(`${tag} ${command}\r\n`);
    const finished = new RegExp(`^${tag} (OK|NO|BAD)[^\\r\\n]*`, 'm');
    await this.until((text) => finished.test(text));
    const text = this.buffer;
    const status = text.match(finished)![1];
    if (status !== 'OK') {
      const what = command.startsWith('LOGIN') ? 'LOGIN' : command;
      throw new Error(`Mail server refused "${what}": ${text.match(finished)![0]}`);
    }
    return text;
  }
}
