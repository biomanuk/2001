# Grok Bot 2.0: build plan on self-hosted Temporal

**Goal:** customer emails, invoices and chases go out without James chasing them. Bots write. Fixed code moves the work. James only answers his sign-off list, in plain words, from anywhere.

**Why Temporal:** it's free and open source (MIT licence: the zip James was sent). Each workflow is a fixed script that can't drift. It waits days for James's yes without losing its place, retries failures on its own, and records every step, so "done" is proven. The plumbing steps cost no AI tokens.

---

## 1. The shape

```
 Grok Bot · Claude · ChatGPT · Muse          (they think and write)
            │  MCP tools, or a row in the Outbox sheet
            ▼
 ┌─────────────── Clementine Hub ───────────────┐
 │ Temporal server (from the zip) + Postgres    │
 │ Workers in TypeScript:                       │
 │   CustomerEmail · MoneyCycle · JamesUpdate   │
 │ The ONLY holder of the Gmail send keys       │
 └──────────────────────────────────────────────┘
            │                     │
            ▼                     ▼
       Gmail (send)        Ledger (who owes what)
            │
            ▼
        Customers  ──replies──▶ back into the Hub
```

- **Temporal server:** built from the zip (`go build ./cmd/server`) or the matching official release. It runs on the Mac mini with its own Postgres database (the tables are in the zip's `schema/postgresql`). Temporal's web UI shows every workflow and every step.
- **Hub workers:** a new repo, `clementine-hub`, in TypeScript (the same language as Ledger).
- **The way in, two doors:**
  - An **MCP server** with a handful of tools (`queue_email`, `approve`, `whats_waiting`, `money_status`) for any agent that supports MCP.
  - The **Outbox sheet**, kept as is. Bots that can't use MCP write a row, and the Hub picks it up within a minute.
- **Gmail:** only the Hub can send, from mo.ellis@, penny.worth@ and james@. Bots lose their own customer-send rights, which ends sending outside the system for good.
- **Your yes:** a Telegram message with buttons (Yes, No, Change), or plain words to any agent. Both reach the waiting workflow as a "signal" and are logged word for word.

## 2. The three workflows

**A. CustomerEmail**, one per email:
1. Fixed checks, in code:
   - the recipient is in Client Records
   - the sender is allowed for that customer
   - nothing addressed to "Hi James"
   - attachments exist
   - no fact appears that isn't in the record
2. Sign-off check: is it a price, scope, bad news, first contact, first delivery, a new meeting or money? Rules first. A small AI call judges only the unclear ones.
3. If it needs James: it waits for his signal. It reminds him in his next update and escalates to Urgent at the "must go by" time.
4. Send through Gmail, record the message id, and update the Outbox row to SENT.
5. Watch for the reply and hand it to the right writer.

**B. MoneyCycle**, every day at 08:30:
1. Calls Ledger's `walk` (already built and tested).
2. For each invoice due a step that day (invoice, reminder, chase, second chase), starts a CustomerEmail with Penny's text.
3. After the send, calls `mark-sent` or `mark-chased` in Ledger. At 14 days, it puts a call on James's Urgent list.
4. Marks an invoice paid only with proof. Never moves money, never files anything.

**C. JamesUpdate**, at 09:00, 13:00 and 16:30:
- Builds Urgent / Waiting / Info from whatever is actually waiting, and sends it by Telegram and email.
- Each item takes a one-word answer.
- The 16:30 update adds three numbers: minutes from yes to sent, items waiting on James, and sends outside the Hub (should always be 0).

## 3. Build order

| Day | What | Done when |
|---|---|---|
| 1 | Temporal server and Postgres on the Mac mini; Temporal UI up; `clementine-hub` repo | The UI shows a test workflow finishing |
| 2 | CustomerEmail with the fixed checks and Gmail send; Outbox sheet read and write | A real email to James's own address goes through the full path, with its message id in the sheet |
| 3 | Approvals: Telegram buttons, plain-English yes, MCP `approve` | James taps Yes on his phone, and the email sends within a minute |
| 4 | **Go live for the 8 customers.** Old Maddie and the bots lose customer-send rights. | Every customer email that day has a message id in the Outbox |
| 5–6 | MoneyCycle linked to Ledger (needs the Mac mini Ledger switch-on finished) | Tomorrow's invoices and chases appear by themselves at 08:30 |
| 7 | JamesUpdate three times a day, plus reply watching | James gets three updates and nothing else |
| Later | Move the Hub to a small always-on server; add Wills's home deadlines to the update | The Mac mini can sleep without stopping sending |

## 4. What James does

1. Sign in to Google once for each mailbox the Hub sends from: three clicks.
2. Create a Telegram bot with BotFather and give its token through the Vault, never in chat. Or skip this and use email-only approvals.
3. On day 4, say "go".

Claude builds and tests everything else, and COS gets told the new rules. COS stops routing sends and starts reading the Hub's numbers.

## 5. Risks

- **The Mac mini is a single point of failure.** The Hub sends a heartbeat. If it stops, James gets a text. Move to a small server once it's proven.
- **Grok Bot's MCP support for calling out is unconfirmed.** The Outbox sheet door works either way.
- **Gmail sending limits:** fine at this volume.
- **Someone has to own the code.** Claude does. Every change is a pull request with tests, and the Temporal UI shows what ran.

## 6. What it replaces

The four-chat go lines, the GO codes, STOP-only-James, old Maddie's queue, the Grok Bot send rules as the main guard, and the bots' own routines for sending and chasing. The bots stay as writers and thinkers.
