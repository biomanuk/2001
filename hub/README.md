# Clementine Hub (Grok Bot 2.0)

The rigid frame around the bots. Bots think and write; the Hub decides what happens, remembers everything, and is the only thing that sends customer email.

## The parts

| Part | What it is | File |
|---|---|---|
| Memory | One database for the whole business: every lead, tester, live customer, finished project, idea, email and decision | `db/schema.sql` |
| Rules | Sign-off list, hard stops, money checks, plain-English yes. Code, not prompts | `src/rules.ts` |
| Brain | Claude writes notes, judges unclear emails, sorts inbound mail, briefs leads. Only where judgement is needed | `src/brain.ts` |
| Workflows | Customer email, weekly rhythm, money cycle, lead intake, ideas, James's updates. Durable on Temporal | `src/workflows.ts` |
| Sender | Gmail, one sign-in per desk. Dry run until `HUB_MAIL=live` | `src/gmail.ts` |
| Money | Ledger's walk, send-package and marks. Penny's books stay in Ledger | `src/ledger.ts` |
| Front door | Live page, clementineland.app feed, MCP for bots, Telegram buttons | `src/server.ts`, `src/mcp.ts` |

## Who can do what

- **Bots** (Grok Bot, Claude, ChatGPT, Muse) connect over MCP with their own key. They can queue emails, add leads, update projects, propose ideas, read Live, and relay James's exact words. They cannot send, approve, change a stage, or keep or kill an idea.
- **James**, using the Live page or Telegram, approves, answers asks, moves stages, and keeps or kills ideas. A yes counts wherever he says it, and the words and the place are kept.
- **clementineland.app** reads one customer's feed: their projects, what's finished, and their updates. Prices and internal notes are never in it.

## Run it locally

You need Postgres and a Temporal server.

```bash
npm ci
npm test            # 28 tests: rules, plus the full flow against a real Temporal server
npm run seed        # loads the records
npm run schedules   # 08:30 money, hourly contact sweep, 09:00 / 13:00 / 16:30 updates
npm run worker
npm run server
```

## Put it on the cloud server

1. Rent a small server, around £5 to £8 a month.
2. Copy `deploy/env.example` to `deploy/.env` and fill it in.
3. Run `docker compose up -d` in `deploy/`.
4. Join the server to Tailscale so it can reach Ledger on the Mac mini.

The compose file has not been run on a server yet.

## Not done yet

- **Reply watching.** Nothing reads the mailboxes for replies yet. Inbound mail enters through `/api/inbound` or a bot; Gmail polling is next.
- **People and emails.** These still need loading from the Client Records sheet, and James should confirm the seeded stages.
- **Google sign-in.** Each desk mailbox needs one before `HUB_MAIL=live`.
- **Telegram.** The yes buttons need a Telegram bot token. Without one, approvals go through the Live page.
- **Grok Bot over MCP.** Grok Bot's MCP support is unconfirmed. Until it is, Grok Bot can call the HTTP routes with its key.
