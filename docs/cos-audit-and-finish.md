# COS: audit, then finish the switch-over today

Paste everything below this line to COS.

---

COS, yesterday we agreed the full plumbing: Outbox, three writers, Checker, Sender, alarms, reply watchers, the 08:30 walk and Penny on Ledger. This morning nothing had gone out and 21 items were waiting on me. Today you finish the job. Start with the audit, then do the work, then report once.

## Part 1: audit. Answer every question with DONE, NOT DONE or BLOCKED, plus one line of proof

Proof means a row number, a routine name and its last run time, a message id, or a screenshot. "Should be working" doesn't count.

**Sending**
1. Which mailbox does the Sender send from, and has it actually sent one real email? Give the message id.
2. Is mo.ellis@ signed in to Grok Bot with send permission? penny.worth@? maddie.keyes@?
3. What is in Control!B1 right now, and when did it last change?
4. Are the 20 send rules from SEND-RULES.md in Grok Bot? If not, which ones are missing, and why can't you add them yourself?
5. When did the Sender last run, and what did it log?

**Writers and Checker**
6. Do Mo Ellis, Penny Worth, Maddie Keyes and the Checker each have their routines built and running? Give each routine's name, schedule and last run.
7. Which of the four are still paused, and what exactly unpauses each one?
8. Rows 1 and 2 are marked FIX because my intro approval came through COS and not through Maddie Keyes. Who made that rule, and why does an approval I give in Claude or to you not count?

**Approvals (this is what broke yesterday)**
9. List every place I gave a yes yesterday: Claude, COS, old Maddie, Maddie Keyes. Which of those yeses reached the Outbox "James said" column?
10. Old Maddie's MM-878 to MM-880, 874, 872, 841, 831 and 877: are they in the Outbox? If not, why are two queues still running?
11. What happens when I approve something at 21:00 on my phone: which chat, which column, and when does it send?

**Money**
12. Is Penny Worth wired to Ledger (the walk, mark-chased, mark-paid)? Which of the three Vault values exist?
13. Is old Penny still able to send? The 11:16 Charterhouse resend says yes.
14. Scanstrut CL-SCN-2612-01, £2,860, due 17 Dec: what is stopping it, other than my word?

**Other bots**
15. Which bots can still send customer email outside the Outbox today? Name them, Muse "Mo" included.
16. Is the fleet message written and ready? Paste it.

**Agents outside Grok Bot**
17. Do you know about Wills (Muse, my personal life), Mo (Muse) and Manuel (ChatGPT, special projects)? Can you route to and chase each one?
18. Manuel tests through mo.ellis@. What will the reply watcher and alarms do with those tests once we switch on? Set Manuel up with its own test mailbox before 16:00.

**Me**
19. List everything you still need from me, as exact lines I paste and where I paste them. Keep it to a maximum of 5.

## Part 2: today's work, done by you, not me

1. **One approval channel.** Change the rule: a yes from me counts wherever I give it (Claude, COS, Maddie Keyes or old Maddie), as long as it's written into the Outbox "James said" column word for word, with a timestamp and where it came from. The Checker accepts it. Clear the FIX on rows 1 and 2 on that basis.
2. **One queue.** Move every open old-Maddie item (MM-878 to 880, 874, 872, 841, 831, 877 and anything else waiting) into the Outbox as rows. Old Maddie stops drafting customer email now.
3. **Everything that doesn't need me goes today.** Anything not on my sign-off list (prices and quotes, scope and contracts, bad news, first contact, first delivery or demo, new meetings or site visits) gets APPROVED by the Checker and sent.
4. **Everything that does need me lands in one place.** Put it in my 13:00 update as Urgent, one line each, answerable with yes, no or a date. That's one message, not 21.
5. **The sending mailbox.** If mo.ellis@ isn't signed in and you can't sign it in, the Sender sends from james@ for now, with Mo's intro line dropped. Don't wait on a login to start sending.
6. **Send rules.** Add them yourself. If Grok Bot truly won't let you, tell me the exact screen and I'll do that one thing.
7. **Switch-over.** Turn STOP to GO at 16:00 today, as soon as the Checker has passed the first real send. Pause old Maddie's and old Penny's sending, and send the fleet message.
8. **Prove it.** At 17:00, send me a report listing every email sent today, with recipient, subject and message id, and every row still waiting with the reason.

9. **Every platform, one rule.** Anything going to a customer from Muse, ChatGPT or Claude becomes an Outbox row. Muse Mo stops sending direct; rename it.

**Rules that don't change:** no invoices or money moves without my explicit yes; nothing on the sign-off list goes without me; never invent facts; and never send to BGN from Mo (I'm handling Ben).

**Already done by Claude this morning:** the Charterhouse weekly update went from james@ (Outbox row 2, message 1a264597305c4826). It isn't a leak.
