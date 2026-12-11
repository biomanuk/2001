// HTTP front door: Live page for James, feed for clementineland.app, MCP for bots,
// Telegram buttons for approvals. Every route needs a key.

import http from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { Hub } from './hub.js';
import { buildMcp } from './mcp.js';
import { livePage } from './livePage.js';

function same(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** HUB_BOT_KEYS="grokbot:longkey1,claude:longkey2" */
function botFor(key: string): string | null {
  for (const pair of (process.env.HUB_BOT_KEYS ?? '').split(',')) {
    const [name, k] = pair.split(':');
    if (name && k && same(k, key)) return name;
  }
  return null;
}

async function body(req: http.IncomingMessage): Promise<any> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? JSON.parse(raw) : {};
}

function send(res: http.ServerResponse, code: number, data: unknown, type = 'application/json') {
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
  res.end(type === 'application/json' ? JSON.stringify(data) : String(data));
}

export function makeServer(hub: Hub) {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://hub');
      const auth = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
      const admin = !!process.env.HUB_ADMIN_TOKEN && (same(auth, process.env.HUB_ADMIN_TOKEN) || same(url.searchParams.get('k') ?? '', process.env.HUB_ADMIN_TOKEN));
      const bot = auth ? botFor(auth) : null;

      if (url.pathname === '/health') return send(res, 200, { ok: true });

      // Telegram: James's buttons and replies. Only his chat counts.
      if (url.pathname === '/telegram' && req.method === 'POST') {
        if (!process.env.TELEGRAM_WEBHOOK_SECRET || !same(String(req.headers['x-telegram-bot-api-secret-token'] ?? ''), process.env.TELEGRAM_WEBHOOK_SECRET)) return send(res, 403, {});
        const u = await body(req);
        const chat = String(u.callback_query?.message?.chat?.id ?? u.message?.chat?.id ?? '');
        if (chat !== process.env.TELEGRAM_JAMES_CHAT_ID) return send(res, 200, {});
        if (u.callback_query?.data) {
          const [v, id] = String(u.callback_query.data).split(':');
          await hub.decide(id, v === 'yes' ? 'yes' : 'no', 'Telegram button');
        } else if (u.message?.text) {
          const quoted = u.message.reply_to_message?.text ?? '';
          const id = /\((M-\d{6}-[A-Z0-9]{4})\)\s*$/.exec(quoted)?.[1] ?? /\b(M-\d{6}-[A-Z0-9]{4})\b/.exec(u.message.text)?.[1];
          if (id) await hub.decide(id, u.message.text, 'Telegram message');
        }
        return send(res, 200, {});
      }

      // Bots: MCP.
      if (url.pathname === '/mcp') {
        if (!bot) return send(res, 401, { error: 'Bot key needed.' });
        const server = buildMcp(hub, bot);
        const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined });
        res.on('close', () => { transport.close(); server.close(); });
        await server.connect(transport);
        return transport.handleRequest(req, res, req.method === 'POST' ? await body(req) : undefined);
      }

      // clementineland.app reads its customer's feed server-side.
      const feed = /^\/api\/client\/([a-z0-9-]+)$/.exec(url.pathname);
      if (feed) {
        if (!process.env.HUB_CLIENT_FEED_KEY || !same(auth, process.env.HUB_CLIENT_FEED_KEY)) return send(res, 401, {});
        const f = await hub.clientFeed(feed[1]);
        return f ? send(res, 200, f) : send(res, 404, {});
      }

      if (!admin && !bot) return send(res, 401, { error: 'Key needed.' });

      if (url.pathname === '/' || url.pathname === '/live') {
        if (!admin) return send(res, 403, {});
        return send(res, 200, livePage(await hub.live()), 'text/html; charset=utf-8');
      }
      if (url.pathname === '/api/live') return send(res, 200, await hub.live());
      if (url.pathname === '/api/waiting') return send(res, 200, await hub.waiting());

      if (req.method === 'POST') {
        const b = await body(req);
        const by = admin ? 'james' : bot!;
        switch (url.pathname) {
          case '/api/email': return send(res, 200, { id: await hub.queueEmail(b, by) });
          case '/api/lead': return send(res, 200, { workflow: await hub.newLead(b) });
          case '/api/inbound': return send(res, 200, { workflow: await hub.inbound(b) });
          case '/api/idea': return send(res, 200, { id: await hub.startIdea({ ...b, owner: by }) });
          case '/api/project': await hub.updateProject(b); return send(res, 200, { ok: true });
        }
        if (admin) {
          // Only James decides, moves stages and keeps or kills ideas.
          if (url.pathname === '/api/decide') { await hub.decide(b.id, b.words, b.channel ?? 'Live page'); return send(res, 200, { ok: true }); }
          if (url.pathname === '/api/ask') { await hub.answerAsk(b.id, b.answer, b.channel ?? 'Live page'); return send(res, 200, { ok: true }); }
          if (url.pathname === '/api/record') { await hub.upsertRecord(b); return send(res, 200, { ok: true }); }
          if (url.pathname === '/api/idea/verdict') { await hub.ideaVerdict(b.id, b.verdict); return send(res, 200, { ok: true }); }
        }
      }
      return send(res, 404, { error: 'Not found.' });
    } catch (err) {
      console.error(err);
      return send(res, 500, { error: (err as Error).message });
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const hub = await Hub.connect();
  const port = Number(process.env.PORT ?? 8080);
  makeServer(hub).listen(port, () => console.log(`Hub on :${port}`));
}
