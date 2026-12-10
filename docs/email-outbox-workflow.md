# Email outbox: how it would work

10 December 2026. A proposal from James for COS to check. Nothing here has been built.

**COS: please read this and answer the questions at the end. Change nothing. Do not message other bots about it yet.**

## The idea in three lines

1. Every outgoing email is one row in one Google Sheet, from the moment someone decides it should exist.
2. Bots write and check the email. James approves the few that need him.
3. Grok Bot's event triggers do the sending and the chasing. Nothing depends on a bot remembering.
4. Maddie phones James for the ones that need his yes.

## Why

Emails get lost today because they live inside a chat. The chat moves on and the email is forgotten. A row in a sheet does not scroll away, and a trigger fires whether or not anyone remembers.

## The Grok Bot features this uses

| Feature | Its job here |
|---|---|
| Gmail trigger | A customer email arriving wakes Mo for that client, so replies start without anyone sweeping inboxes |
| Webhook or bot-to-bot trigger | A row becoming APPROVED fires the send routine at once |
| Time trigger | The safety sweep, the weekly updates, the invoice dates and the daily alarm check |
| Calling, from James's linked number | Maddie rings James for the daily sign-off call and on any deadline day |
| Lock Screen widget | Shows how many rows are waiting on James |
| Usage breakdown | Shows what each trigger costs, so polling can be replaced by events |

## The flow

```
   Mo, Penny or Maddie
          |
          |  adds a row: who to, which mailbox, full text,
          |  must-go-by time, needs James? (yes / no)
          v
   +-------------+
   |   DRAFTED   |
   +-------------+
          |
          |  the checker reads it
          |  (numbers match the client record, sounds like us,
          |   right recipient, attachments present)
          v
      passed? ----- no -----> +---------+
          |                   |   FIX   |  back to the author,
          | yes               +---------+  who corrects the row
          v
    needs James?
          |
     +----+-----------------------------+
     | no                               | yes
     |                                  v
     |                        +---------------------+
     |                        |  WAITING FOR JAMES  |
     |                        +---------------------+
     |                                  |
     |                 Maddie brings it to James:
     |                 a card, and the daily sign-off call
     |                                  |
     |              +-------------------+------------------+
     |              |                   |                  |
     |        "yes to 14"         "change it"            "no"
     |              |                   |                  |
     |              |                   v                  v
     |              |               +-------+         +--------+
     |              |               |  FIX  |         | CLOSED |
     |              |               +-------+         +--------+
     v              v
   +-------------------+
   |     APPROVED      |
   +-------------------+
          |
          |  THE SEND ROUTINE (fired by a trigger, not by a chat)
          |  fixed instruction: send this row exactly as written
          v
   +-------------------+
   |       SENT        |  Gmail id and time written into the row
   +-------------------+
```

## Who does what

| Step | Who | Bot or code |
|---|---|---|
| Decide an email should exist and write it | Mo (projects), Penny (money), Maddie (James's diary) | Bot |
| Check it | The checker, never the author | Bot |
| Bring sign-off emails to James | Maddie | Bot |
| Approve | James, by saying or typing "yes to" and the row number | Person |
| Send, and record the Gmail id | The send routine, fired by a trigger the moment a row is approved | Trigger |
| Raise the alarms below | An alarm routine on a time trigger, owned by COS | Trigger |

A routine fired by a trigger starts fresh each time with one fixed instruction and one row. It has no conversation, so there is no feed for the email to get lost in.

## The phone

- **Daily sign-off call.** Once each working day Maddie rings James. She reads out each row that is WAITING FOR JAMES: who it is to, the subject and the full text. He says yes, no or change it. A yes marks the row APPROVED and it sends during the call.
- **Deadline-day call.** If a row's must-go-by time is today and James has not answered, Maddie rings without waiting for the daily call.
- **Brain dump by phone.** James can talk through everything on his mind. Maddie splits it into numbered items afterwards and tells him the count.
- If he does not pick up, the row stays waiting, Mo sends the customer an approved holding line, and Maddie tries again.

## What needs James and what does not

**Goes without James:** weekly updates, replies on an existing thread, meeting times, invoices and reminders on the agreed schedule, the approved acknowledgement to a new enquiry.

**Always waits for James:** any price or quote, scope or contract terms, bad news, first contact beyond the approved acknowledgement.

## The three alarms

These are run by a routine on a time trigger, separate from the routine that sends.

| Alarm | Fires when | Catches |
|---|---|---|
| Late | A row is past its must-go-by time with no Gmail id | An email that stalled at any step |
| Missing | An email that was expected has no row at all | An email nobody wrote. Needs a second tab listing what is expected: each live customer's weekly update and each invoice date |
| Sender stopped | A row has sat at APPROVED for more than 15 minutes | The send routine itself failing |

Each alarm reaches James through Maddie.

## The sheet

One row per email. Rows are never deleted.

| Column | Holds |
|---|---|
| No. | Row number James can say aloud, such as 14 |
| Client | Which lead, tester or customer |
| From | maddie@, penny@ or Mo's mailbox |
| To / Cc / Bcc | Addresses |
| Subject | |
| Body | The full text, exactly as it will be sent |
| Attachments | Links to the files |
| Needs James | Yes or no |
| Must go by | Date and time |
| Status | DRAFTED, FIX, WAITING FOR JAMES, APPROVED, SENT or CLOSED |
| Checked by | Which bot passed it, and when |
| Approved by | James, and when and where he said it |
| Gmail id | Written by the send routine after sending |
| Sent at | Written by the send routine |

## Locks, not words

Today every limit is a sentence in a profile, such as "never send". A sentence can be ignored. In this design a bot that must not do something does not hold the tool for it.

| Who | Can read | Can change in the sheet | Holds the Gmail send tool |
|---|---|---|---|
| Mo, Penny, Maddie (as authors) | Their own mailbox, the sheet | Add rows; edit rows that are DRAFTED or FIX | No |
| Checker | The sheet, the client record | Move a row from DRAFTED to FIX, APPROVED or WAITING FOR JAMES | No |
| Maddie (for James) | The sheet | Move a row out of WAITING FOR JAMES, on his word only | No |
| Send routine | Rows that are APPROVED | Mark SENT, write the Gmail id | **Yes, and nothing else** |
| COS | The sheet | Nothing | No |
| James | Everything | The stop switch | n/a |

If Grok Bot cannot give each bot its own set of tools, the lock moves outside it: Gmail sending is disconnected from Grok Bot altogether and the script in the sheet becomes the only thing able to send. In that case the script is not a fallback, it is the design.

## Rules that keep it safe

- A row counts as sent only when it has a Gmail id.
- Only the checker can move a row from DRAFTED. Only Maddie, on James's word, can move a row out of WAITING FOR JAMES. Only the send routine can mark a row SENT.
- If the text of a row changes after it was checked, it goes back to DRAFTED.
- The send routine sends exactly what is in the row. It changes nothing.
- Before any customer email goes through this, 20 test emails are sent to James's own address and every one is checked.

## Fallback if the test shows misses

If the send routine ever fails to send an approved row in testing, the sending step can move to a small script inside the Google Sheet itself. That is plain code on a timer with no bot involved. It is held in reserve, not part of the first build.
- One switch at the top of the sheet stops all sending.

## What this replaces

- Emails held in Maddie's chat or a send queue file.
- A bot using a Gmail send tool.
- James typing a GO in one particular chat. His yes counts wherever he says it, typed or spoken.

## Not covered here

The ITS emails sent by Julie and Jenny stay as they are. Home email is not included.

## Questions for COS

Answer each with yes, no or unknown, and say what you checked.

1. Can Mo, Penny, Maddie and a checker bot all read and write the same Google Sheet from Grok Bot?
2. Are maddie@ and penny@ on Google Workspace under one Clementine Labs account? Does Mo have a mailbox there yet?
3. Which Google account should own the sheet and its script?
4. Can something wake a bot when a row changes, or must the bot that changed the row send a nudge?
5. Does RULES-LEDGER or any profile forbid this as written? List each rule James would have to change, including the 2 December pause and "never send without a GO".
6. Where do attachments live today, and can a row point to them?
7. Can Maddie phone James and hold a two-way spoken conversation, so he can approve rows on a call? Can she do it on a schedule and on a trigger?
11. Which triggers exist today for our account: Gmail (per mailbox?), webhook, time? Can a change to a Google Sheet row fire one, or must the bot that changed the row fire it?
12. Does Grok Bot ask for approval each time a routine sends an email from Gmail? If so, can that be switched off for this routine only?
13. Can the Lock Screen widget show a number taken from the sheet?
14. **Can each bot be given its own set of tools and connectors**, so a bot that must never send has no Gmail send tool at all? Or is every connector shared by every bot on the account?
15. Do the bots act on Google Sheets as one shared Google account or as separate ones? This decides whether the sheet can lock columns per bot.
8. What would it cost in usage for the checker to wake once for every email?
9. Is there anything in how email works today that this flow would break?
10. Is there a simpler way to get the same result that stays inside Grok Bot?
