// Wording James approves once and the Hub reuses without asking.
// Change these only with James's yes; the git history is the record of that.

export function ackTemplate(firstName: string) {
  return {
    subject: 'Thanks for getting in touch',
    body: `Hi ${firstName},

Thanks for getting in touch with Clementine Labs. I've passed your note to James, who will come back to you personally, usually within a working day.

If anything is urgent in the meantime, just reply to this email.

Best,
Mo Ellis
Operations, Clementine Labs`,
  };
}
