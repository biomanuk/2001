# Clementine operating system: clean design

10 December 2026. Draft for James to approve.

This is a design from a blank sheet. It describes how the business should run. It does not describe the current bot fleet; the last section holds the two side by side.

Lines marked **(my call)** are choices Claude made that James has not yet confirmed.

## Why

James is the only queue for sends and decisions. On 10 December about 20 items across 30 projects were waiting on him, some for more than two weeks. Two invoices went out late because nobody was allowed to send them. Customers go quiet because no one owns a regular update.

The aim is a business where customers are looked after and paid work moves along while James sells, takes calls and checks quality.

## Goals

1. Customers hear from us every week and at every milestone without James writing anything.
2. Invoices go out, get reminded and get chased on fixed dates. Chasing stops when the money lands.
3. A new enquiry is acknowledged fast and James gets a research brief before he calls.
4. James signs off only four things: prices and quotes, scope and contracts, bad news, and first contact.
5. Everything keeps running if James is away for two weeks.
6. The system can be set up again for a customer's business, not only Clementine's.

## Not in this design

- Apricot Intelligence and Spark Motors. They are separate companies and get their own systems later.
- Home and personal admin.
- Cold outreach.
- Which bots to retire. That follows once this design is agreed.

## What would make it a failure

Even if everything technically works, the system has failed if:

- a customer receives a wrong number;
- a customer is left in silence;
- a message sounds like a robot wrote it;
- a bot says something was sent or done when it was not.

## Constraints

- Grok Bot is the platform that runs the bots and their triggers.
- Mo Ellis currently runs on a different platform. See open question 1.
- Usage limits have stopped the fleet three times. The design must wake bots on events, not by frequent polling.
- James reads slowly (ADHD and dyslexia). Everything shown to him is short, answer first, and he can use voice.

## Approaches considered

James asked for the build approach to be Claude's call.

1. **Three desks around one record (chosen).** A few named bots own everything a customer sees. Specialists work behind them. Authority is set by type of message. It is simple to explain, simple to sell to a customer, and matches the three names customers already know.
2. **One bot per customer.** Each customer gets its own owner bot that sends its own mail. It gives deep context per customer but the number of bots grows with every deal, each needs its own rules kept in step, and customers meet a different name each time.
3. **One super-assistant.** A single bot does operations, diary and accounts. It is the simplest to run, but one bot holding every customer's context makes mistakes, and nothing checks its work.

## The design

### 1. One record per relationship

Every lead, tester and customer has exactly one record. It is the only place a fact about them lives.

Each record holds:

- stage;
- people and how they like to be addressed;
- what was promised, with dates;
- agreed price and payment terms, once James has signed them off;
- invoice schedule;
- date of the last message we sent them and the date the next one is due;
- documents and a log of every message sent, with proof of sending.

### 2. Stages

| Stage | Meaning |
|---|---|
| Lead | Someone James needs to stay in contact with |
| Good to test | A lead James has judged worth offering a test **(my call on the meaning)** |
| Tester | We are solving a problem for them so they come on board |
| Live customer | Paid work |
| Our projects | Work to improve our own system |

Only James moves a record between stages.

**Who fills the record.** When a record becomes a tester or live customer, Mo fills in the promises, dates, price, payment terms and invoice schedule from the signed agreement and James's notes. James confirms the price and terms once. After that the record is the source every desk checks against. **(my call)**

### 3. Three desks

Customers deal with three named people. Each signs with their own name from their own mailbox. Nobody writes as James.

| Desk | Face | Owns |
|---|---|---|
| Operations | Mo Ellis | Every tester and live customer: weekly notes, milestone messages, replies, acknowledging new enquiries |
| PA | Maddie Keyes | James: diary, his sign-off queue, the morning note, the voice call |
| Accounts | Penny | Invoices, reminders, chasing, and knowing what has been paid |

### 4. The back room

Customers never see these.

- **Builders** make the work.
- **A researcher** writes the brief on a new lead.
- **A checker** reads every outgoing message before it goes. The author of a message never checks it.

### 5. What sends without James

| Message | Who sends | Needs James |
|---|---|---|
| Acknowledgement of a new enquiry, using wording James approved once | Mo | No |
| Weekly update | Mo | No |
| Milestone or delivery message | Mo | Quality check, with a default (section 9) |
| Replies and logistics on an existing thread | Mo | No |
| Meeting times and diary | Maddie | No |
| Invoice, reminder and chase on the agreed schedule | Penny | No |
| Any price or quote | n/a | Always |
| Scope, terms or contract | n/a | Always |
| Bad news, a delay, an apology | n/a | Always |
| First contact beyond the approved acknowledgement | n/a | Always |

If a routine message would contain a figure, a change of scope or bad news, it stops being routine and goes to James.

### 6. The weekly rhythm

- Every live customer and tester gets a weekly note: what was done, what is next, anything we need from them.
- A milestone gets its own message when it lands.
- Each record has a silence clock. If a live customer or tester has not heard from us in 7 days, Mo is woken. Leads use 14 days and wake Maddie, who puts a nudge in James's morning note. **(my call on both periods)**

### 7. The money cycle

For each invoice on a live customer's schedule:

1. Penny sends it 8 days before it is due.
2. Penny sends a gentle reminder 1 day before it is due.
3. Penny sends a firm, polite chase 1 day after it is due.
4. A feed from the bank or accounts tells Penny when it is paid. Steps 2 and 3 are cancelled the moment it is.
5. If it is still unpaid 7 days after the chase, it goes to James as a decision. **(my call)**

Penny raises each invoice in the Ledger accounts app she already runs, then sends it. She never sends an invoice whose amount does not match the record.

### 8. A new lead

1. The enquiry arrives and creates a record at stage Lead.
2. Mo sends the approved acknowledgement within one working hour. **(my call on the time)**
3. The researcher writes a one-page brief on the person and company.
4. Maddie puts the brief in James's morning note. James calls or replies himself.

### 9. Decisions and defaults

Anything that needs James goes into one queue, held by Maddie. Each item states:

- the question, in one line;
- what will happen if he does not answer;
- when that will happen.

The default goes ahead at the deadline. The standard deadline is 2 working days. **(my call)**

The four sign-off items in section 5 never take a default. They wait, and Maddie reminds him.

A quality check on finished work is a decision with a default: if the checker has passed it and James has not looked by the deadline, it goes to the customer. **(my call; James may prefer these to wait)**

### 10. The checker

Before any message leaves, the checker confirms:

1. **Numbers.** Every figure, date and name matches the record.
2. **Voice.** It reads like a person at Clementine wrote it, against the brand book's rules for how we sound.
3. **Completeness.** Right recipient, right mailbox, attachments present and current.
4. **Class.** It really is routine, and holds nothing from the always-James list.

A failed check goes back to the author. Nothing is shown to James until it has passed.

### 11. Proof

- A message counts as sent only when the mailbox confirms it and the record holds the message id.
- Once a day the conductor compares everything that was due with everything that was sent. Any gap is chased the same day and appears in the next morning note.

### 12. What wakes a bot

Bots act on events, not on a timer:

- an email arrives in a desk's mailbox;
- a date in a record comes due;
- a piece of work is marked finished;
- James answers a decision;
- a payment lands.

One scheduled job remains: the daily due-versus-sent check, because no event fires for something that failed to happen.

### 13. James's view

- **Morning note from Maddie.** What went out yesterday, what needs him today, any lead going cold.
- **Voice call with Maddie.** He can ask about any customer and she answers from the record.
- **Urgent pings** only when something cannot wait for the next note.
- **One stop switch** that halts all outgoing messages at once.

### 14. Away mode

Nothing changes when James is away. Routine work continues. Defaults fire on their deadlines. The four sign-off items wait for his return, and Mo sends a holding line on any thread they block. **(my call on the holding line)**

### 15. Switching it on

Sending without James starts one message type at a time. **(my call)**

1. **Shadow week.** Bots prepare and check every routine message but James still releases them. This shows whether the checker catches what it should.
2. **Invoices and acknowledgements first.** They have fixed wording and fixed amounts.
3. **Weekly notes and replies next**, once a week of shadow messages needed no corrections.

### 16. ITS

ITS is out of scope and stays as it is. It already runs without James and is the model this design copies. **(my call)**

### 17. Selling it

The first build is for Clementine only. It is kept reusable by one rule: nothing in the design names Clementine's customers or products. A customer's business would get its own records, its own three desks with its own names, and its own sign-off list.

## Left to the builder

- Where the record lives and how bots read and write it.
- Which Grok Bot triggers implement each event in section 12.
- How the stop switch is implemented.
- The exact layout of the morning note, and the channel for the note, pings and voice call (assumed to be Maddie's chat and voice in Grok Bot).
- How the back room is divided into bots.

## Open questions for James

1. **Mo's platform.** Mo runs outside Grok Bot today. Either Mo moves onto Grok Bot, or the record becomes the bridge between the two platforms. Which?
2. **The paid signal.** Which bank or accounts system should tell Penny an invoice has been paid?
3. **Quality checks.** Should finished work go to the customer by default if you have not looked, or always wait for you?
4. **Where enquiries arrive.** Website form, your own inbox, phone, LinkedIn? The acknowledgement can only fire from a known entry point.
5. **The 2 December stop.** Why was all outbound mail stopped, and what would need to be true for you to lift it?
6. **Voice rules.** The checker needs the brand book's "how we sound" section and `JAMES-EMAIL-RULES.md`.

## How this sits against today

| Clean design | Today |
|---|---|
| One record per relationship | Orchard exists and has stages, owners and documents. It has no dates, invoice schedule or sent log |
| Mo owns all customer contact | Mo is copied on every email but sends none. Maddie is the only sender |
| Routine messages send without James | Every non-ITS email needs James's personal GO. A total stop on outbound mail has been in place since 2 December |
| Penny sends invoices on a schedule | Penny is forbidden to send and has no schedule |
| Weekly note to every customer | No bot owns a regular update |
| A checker reads every message | Maddie checks her own drafts. A brand checker exists for designed work |
| Events wake bots | Timed routines and 5-minute polling |
| Decisions take a default | Items wait on James with no deadline |
| A handful of bots | 70 bots |
| ITS | Already runs this way: James is out of the loop and the bots send their own mail |
