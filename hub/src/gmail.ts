// The only code in the business that sends customer email.
// One Google sign-in (refresh token) per desk mailbox, kept in the Hub's env only.
// HUB_MAIL=live sends for real. Anything else is a dry run that sends nothing.

export interface OutgoingMail {
  desk: string;
  to: string[];
  cc: string[];
  subject: string;
  body: string;
  attachment?: { filename: string; base64: string; mime: string };
}

export interface Mailer {
  send(m: OutgoingMail): Promise<{ id: string; dryRun: boolean }>;
}

const DESK_ADDRESS: Record<string, string | undefined> = {
  mo: process.env.MAIL_MO,          // e.g. mo.ellis@...
  maddie: process.env.MAIL_MADDIE,
  penny: process.env.MAIL_PENNY,
  james: process.env.MAIL_JAMES,
};

function b64url(s: string | Buffer): string {
  return Buffer.from(s).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeHeader(s: string): string {
  return /^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s).toString('base64')}?=`;
}

export function buildMime(from: string, m: OutgoingMail): string {
  const head = [
    `From: ${from}`,
    `To: ${m.to.join(', ')}`,
    ...(m.cc.length ? [`Cc: ${m.cc.join(', ')}`] : []),
    `Subject: ${encodeHeader(m.subject)}`,
    'MIME-Version: 1.0',
  ];
  if (!m.attachment) {
    return [...head, 'Content-Type: text/plain; charset="UTF-8"', 'Content-Transfer-Encoding: base64', '', Buffer.from(m.body).toString('base64')].join('\r\n');
  }
  const b = `hub-${Math.random().toString(36).slice(2)}`;
  return [
    ...head,
    `Content-Type: multipart/mixed; boundary="${b}"`,
    '',
    `--${b}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: base64',
    '',
    Buffer.from(m.body).toString('base64'),
    `--${b}`,
    `Content-Type: ${m.attachment.mime}; name="${m.attachment.filename}"`,
    `Content-Disposition: attachment; filename="${m.attachment.filename}"`,
    'Content-Transfer-Encoding: base64',
    '',
    m.attachment.base64,
    `--${b}--`,
  ].join('\r\n');
}

export class GmailMailer implements Mailer {
  async send(m: OutgoingMail) {
    const from = DESK_ADDRESS[m.desk];
    const refresh = process.env[`GMAIL_${m.desk.toUpperCase()}_REFRESH_TOKEN`];
    if (process.env.HUB_MAIL !== 'live') {
      return { id: `dry-${Date.now().toString(36)}`, dryRun: true };
    }
    if (!from || !refresh) throw new Error(`Mailbox for desk "${m.desk}" is not signed in.`);
    const tok = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.GMAIL_CLIENT_ID ?? '',
        client_secret: process.env.GMAIL_CLIENT_SECRET ?? '',
        refresh_token: refresh,
        grant_type: 'refresh_token',
      }),
    });
    if (!tok.ok) throw new Error(`Google sign-in failed for ${m.desk}: ${tok.status}`);
    const { access_token } = (await tok.json()) as { access_token: string };
    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: { authorization: `Bearer ${access_token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ raw: b64url(buildMime(from, m)) }),
    });
    if (!res.ok) throw new Error(`Gmail refused the send: ${res.status} ${await res.text()}`);
    const { id } = (await res.json()) as { id: string };
    return { id, dryRun: false };
  }
}
