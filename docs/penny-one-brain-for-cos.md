# Penny Worth works from Ledger

COS: this replaces Penny Worth's sheet ledger. Do it once James has put three values in the Vault: the Ledger address, the Access service token, and the bot key. Until then, change nothing.

## What changes

Penny Worth keeps no books of her own. Ledger is her memory. The dashboard James looks at and the Penny he talks to read the same rows.

- Every call to Ledger carries the Access service token headers and the header `x-jots-bot-key`. All three come from the Vault. Never write them in a profile, a file or a message.
- Old Penny's invoice files are loaded into Ledger once, checked, and then old Penny is paused. Never deleted.

## Penny Worth's morning routine, 08:30 on working days

1. Call `GET /api/jots/walk`. It lists what is due today.
2. For each action:
   - `issue`: call `POST /api/jots/send-package` with `{kind:"invoice", id}`. Put the recipient, subject, body and PDF it returns into an outbox row. After the sender sends it, call `POST /api/jots/mark-sent` with the Gmail id.
   - `reminder`, `chase`, `second_chase`: the action says `needsPaymentCheck`. Ask James in the 09:00 update whether it has landed. Only on his "no" write the outbox row. After it is sent, call `POST /api/jots/mark-chased` with the step and the Gmail id.
   - `call`: put it on James's Urgent list. Then call `POST /api/jots/mark-chased` with step `call`.
3. Anything under `blocked`: put the exact gap on James's Urgent list, every morning until it is filled.
4. Put `totals` in each of James's three updates as one line: owed, overdue, due this week.

## Paid

`POST /api/jots/mark-paid` with `{id, proof}`. Proof is the bank line, or James's own typed words. A customer saying they will pay is not proof.

## Loading the live invoices, once

For each live invoice in old Penny's files (Charterhouse, Scanstrut, AUKG, SMV): create it in Ledger with the same number, amount, dates and customer email, and its true status. Then list them back to James side by side, old file against Ledger, before pausing old Penny. If Ledger offers no way to set the invoice number, stop and tell James.

## Unchanged

Penny Worth never sends email herself, never pays or moves money, and never files with HMRC or Companies House without James's explicit yes for that filing.

## Report back

One line each: Ledger reachable with the Vault values; invoices loaded and matched; first walk result; old Penny paused.
