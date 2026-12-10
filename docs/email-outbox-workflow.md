# Email outbox: how it would work

10 December 2026. A proposal from James for COS to check. Nothing here has been built.

**COS: please read this and answer the questions at the end. Change nothing. Do not message other bots about it yet.**

## The idea in three lines

1. Every outgoing email is one row in one Google Sheet, from the moment someone decides it should exist.
2. Bots write and check the email. James approves the few that need him.
3. A script in the sheet does the sending. No bot presses send.

## Why

Emails get lost today because they live inside a chat. The chat moves on and the email is forgotten. A row in a sheet does not scroll away, and a script does not forget.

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
          |  THE SHEET'S SCRIPT (plain code, no bot)
          |  runs every 5 minutes, sends from the right mailbox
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
| Send, and record the Gmail id | The sheet's script | Code |
| Raise the alarms below | The sheet's script | Code |

## What needs James and what does not

**Goes without James:** weekly updates, replies on an existing thread, meeting times, invoices and reminders on the agreed schedule, the approved acknowledgement to a new enquiry.

**Always waits for James:** any price or quote, scope or contract terms, bad news, first contact beyond the approved acknowledgement.

## The three alarms

These are run by the script, not by a bot.

| Alarm | Fires when | Catches |
|---|---|---|
| Late | A row is past its must-go-by time with no Gmail id | An email that stalled at any step |
| Missing | An email that was expected has no row at all | An email nobody wrote. Needs a second tab listing what is expected: each live customer's weekly update and each invoice date |
| Script stopped | The script has not completed a run in the last hour | The sender itself failing |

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
| Gmail id | Written by the script after sending |
| Sent at | Written by the script |

## Rules that keep it safe

- A row counts as sent only when it has a Gmail id.
- Only the checker can move a row from DRAFTED. Only Maddie, on James's word, can move a row out of WAITING FOR JAMES. Only the script can mark a row SENT.
- If the text of a row changes after it was checked, it goes back to DRAFTED.
- The script sends exactly what is in the row. It changes nothing.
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
7. Can Maddie phone James and hold a two-way spoken conversation, so he can approve rows on a call?
8. What would it cost in usage for the checker to wake once for every email?
9. Is there anything in how email works today that this flow would break?
10. Is there a simpler way to get the same result that stays inside Grok Bot?
