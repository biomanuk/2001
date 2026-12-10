# The plan: will this work on Grok Bot?

COS: James wants your honest view on whether Grok Bot can do this. Read it, answer the questions at the end, and say plainly where it will not work. **Change nothing. Do not brief or message any other bot about it yet.**

## The brief

James's words: invoices and client emails are not going out, drafts get missed because he does not give the GO, and he does not want to go to his inbox to send things.

The target: Grok Bot does 80% of client work without James. He does 20% at most.

## Why patching will not do it

Today 52 of 70 profiles say "Maddie sends on James's GO". Every email waits in a chat feed for one person, with no deadline. A log of emails in a sheet does not change that. Maddie would still send when she remembers, and James would still be the gate.

So this is new plumbing, not a list on the side.

## What changes

1. **The GO gate goes.** A checked email sends by default. Only four kinds wait for James: prices and quotes, scope and contracts, bad news, first contact.
2. **Every email is one row in one outbox sheet.** Statuses only move forward: DRAFTED, FIX, WAITING FOR JAMES, APPROVED, SENT, CLOSED.
3. **Writers cannot send.** Mo Ellis (Operations), Maddie Keyes (PA) and Penny Worth (Accounts) write rows. None of them has a send tool.
4. **A separate checker** checks every row against the client record before it can be approved. Nobody checks their own work.
5. **One dedicated sender.** It has no chat and no other job. On a timer it sends every APPROVED row from the right mailbox and writes the Gmail id back to the row.
6. **Facts come from the client record.** Price, payment terms, invoice contact, update day. If the record is empty, no email is written and the gap goes to James.
7. **James signs off by voice.** Maddie notifies him ("3 rows waiting"), he opens a voice call with her in the app, she reads each row and marks it yes, change or no.
8. **Deadlines.** Every row waiting for James has a must-go-by time. If it is getting close, the customer gets the approved holding line and James gets chased.
9. **Three alarms.** A row is late. A scheduled email is missing. The sender has stopped (an APPROVED row with no Gmail id after one hour).
10. **Fresh bots.** About 24 bots built new with short, clean profiles. The old ones are switched off as work moves over, not rewritten.

## How it gets switched on

The whole system is built alongside the current one. Customers then move across one at a time, starting with Charterhouse. The 2 Dec freeze stays on for everything that has not moved. ITS is left alone.

## What we already took from your answers

- Maddie cannot phone James, so sign-off is an in-app voice call that he starts.
- A script in the sheet doing the sending is dropped, because it skips Grok Bot's safety checks.
- A sheet row change cannot fire a trigger, so the sender runs on a timer.

## Questions

Answer each with yes, no or partly, and one line of why.

1. **Can a bot be created with no Gmail send tool at all?** Not a profile line saying "never send", an actual missing tool. If not, what is the closest real lock?
2. **Can one bot be the only one able to send from mo@, maddie@ and penny@?** Or does each mailbox need its own sender?
3. **Can a routine send an APPROVED row without an approval card every time?** You said a saved send rule can cover it. Would one rule like "send any row marked APPROVED in the outbox sheet" hold, or will Auto-review keep blocking?
4. **When Auto-review blocks a send, can the routine write that back to the row** so the alarm picks it up, and not leave a card that expires in 30 minutes?
5. **Can the sheet be locked so only the checker and Maddie can set APPROVED?** If all bots share James's Google connection, what stops a writer approving its own row?
6. **How often can the sender routine run?** Every 15 minutes in working hours is the aim.
7. **Can Maddie send James a notification on a schedule** saying how many rows are waiting?
8. **In a voice call, can Maddie read rows from the sheet and update their status as James speaks?**
9. **Can new bots be created and old ones switched off without losing the old ones' files and history?**
10. **Is Mo able to run in Grok Bot with his own mailbox**, and how long to set up?
11. **What would this cost in usage** compared with today, roughly?
12. **Where will this break that we have not thought of?**

## What we need back

One line at the top: **works**, **works with changes** (list them), or **does not work** (say why). Then the twelve answers. Please ask the Grok Bot platform Expert to check questions 1 to 5 and say that it has.
