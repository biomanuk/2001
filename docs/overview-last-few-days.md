# What we've worked on: overview

Covers roughly 9 to 12 Dec 2026. Repository `biomanuk/2001`, branch `claude/ecstatic-albattani-re2bwe`.

## In one paragraph

We tried to fix "work done but never sent" three times. The first was Grok Bot 2.0, an Outbox, Checker and Sender built inside Grok Bot. The second was the Hub, the same idea as standalone software. The third was Clementine OS, a fresh build on Cloudflare with Jev making the decisions. Each got the approval and sending side right. None of them reads your inboxes or meetings, so none of them carries client continuity, which is the real problem. On 12 Dec we stopped building and drew blueprints of everything so you can decide what you actually want.

## Timeline

### Grok Bot 2.0 (10 to 11 Dec)

- **Plan.** Every customer email becomes one row in an Outbox sheet. Writers (Mo Ellis, Maddie Keyes, Penny Worth) can't send. A separate Checker checks each row against the Client Records sheet, and one Sender sends.
- **Your sign-off list.** You only see prices, scope, bad news, first contact, meetings, money and filings.
- **Briefs for COS.** We wrote `plan-for-cos.md`, `email-outbox-workflow.md`, `cos-audit-and-finish.md`, `cos-grokbot-2.md` and `penny-one-brain-for-cos.md` (Penny working from Ledger).
- **Pictures.** `plumbing-flow.html` shows before, now and target. `grokbot-2-vision.html` is the vision page.
- **Result on 11 Dec.** It was built but switched off: STOP on, writers paused. Your yes in Claude or to COS was never recorded, and the old Maddie queue still wanted GO codes. 21 items were waiting on you and the new system had sent nothing. Only the Claude stopgap was sending, from james@.

### The Hub (`hub/`)

- The Grok Bot 2.0 design rebuilt as standalone software using Temporal workflows.
- 28 tests pass.
- **Never deployed.**

### The router (`router/`)

- A Cloudflare Worker meant to pick the right brain (Claude, Jev and others) for each job.
- **Tests failing. Never deployed.**

### Clementine OS (`os/`), 11 to 12 Dec

- **Brief.** "Start again", solve all 10 problems, use Jev as the decision model, build and deploy on Cloudflare.
- **What it is.** One Cloudflare Worker and one database, with your 21 clients and leads loaded.
- **The new idea: earned autonomy.** Routine email types start by asking you. After about 10 clean GOs, with Jev at least 90% sure, that type goes on autopilot. One No or edit puts it back to asking. Prices, scope, bad news, first contact, meetings and money always ask.
- **Gates.** Every email goes through hard rules, then Jev, then the trust level.
- **What runs on a timer.** Penny's invoice reminders and chases, a sweep for customers who've gone quiet, briefs at 09:00, 13:00 and 16:30, lead scoring, idea trials with end dates, and checks on agent "done" claims (using Orchard's run states).
- **Bots.** They connect over MCP. They can hand in work but can't send or approve.
- **Tests.** 21 end-to-end tests and 8 unit tests pass, against fake services.
- **Design.** Redesigned for phone: a calm Today page, a clementine-segment month meter, lists folded away.
- **Deploying.** The first Cloudflare token was saved in the wrong format. You made a new "Workers + D1 Edit" token, and a fresh session deployed it. **It's live, and you're using it.**

### The realisation (12 Dec)

- You said it looks like a web portal with nothing in it, and that you're being asked to type things in by hand when the information already exists.
- You were right. It answers "should this email go?" but not "where is each client, who owes what, what's slipping?" It never reads email or meetings, so it has nothing to work from.
- A continuity rebuild was briefed (read every inbox, pull promises out of meetings, keep a living page per client). It was then **put on hold**, because the pattern was building instead of solving.

### Blueprints (12 Dec)

- `docs/blueprints.html` has four separate diagrams: Grok Bot before, Grok Bot 2.0, Clementine OS, and Orchard plus the other builds.
- Artifact: https://claude.ai/artifact/5NUq9nd6NHvMDGit1GR4w4
- **Key finding.** Julie at ITS already does what you want (jobs tracked by status, chases, one-line yes/no questions), but for Rob's business, not yours.

## Where things stand

| Piece | State |
|---|---|
| Grok Bot 2.0 | Built, switched off, approvals not wired |
| Hub | 28 tests pass, never deployed |
| Router | Tests failing, never deployed |
| Clementine OS | Live on Cloudflare, but empty: no inbox or meeting feed, Gmail and Telegram not connected, mail in dry run |
| Ledger | Running. Penny not wired to it |
| Julie at ITS | Running for Rob, working well |
| Process Lantern / Orchard | Built and verified, launch blocked at 72% |

## Open decisions for you

1. What you actually want, using the blueprints and the "what a fix has to do" test in `top-10-problems.md`.
2. Whether to point a Julie-style PA at your own clients, rather than building another system.
3. Which of the existing pieces to keep, connect or switch off.
