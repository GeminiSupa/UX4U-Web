# Sales rep: find companies, write to them, handle their answers

Dashboard > Customers > Sales rep. You describe who should buy. It finds matching companies, reads each website, writes a first email and follow-ups, sends them in the company's office hours, and reads the answers.

**Sending is off until an owner turns it on.** Finding and writing work without it, so you can judge the emails first.

## Turn it on

### 1. Try it without sending

1. Run `supabase/sales.sql` once in the Supabase SQL editor.
2. Check that `KIE_API_KEY`, `CRON_SECRET` and `APP_URL` are in the hosting settings for Production, then deploy. `APP_URL` is used in the unsubscribe link.
3. Open **Setup**, press **Read my website**, and correct what it wrote. Emails may only claim what is under **Proof**, so keep that part true. Name a client only if they agreed.
4. Make a campaign, press **Find and write now**, and read what it wrote under **Needs approval**.

### 2. Connect a separate mailbox

Do not use info@ux4u.site. If people mark first emails as spam, your normal mail to customers suffers too.

1. Buy a second domain that is clearly yours, and create a real person's mailbox on it, such as `omer@…`.
2. Point that domain's website to www.ux4u.site, so anyone who checks finds you.
3. Add the SPF, DKIM and DMARC records that the mail provider gives you. Without them Gmail and Outlook send you to spam or refuse you.
4. **Ask the mail provider if business emails to companies that did not write to you first are allowed.** Many limit this and can close the mailbox. For Namecheap Private Email this was not confirmed when this was built.
5. Add these to the hosting settings and deploy:

| Name | Value |
|---|---|
| `OUTREACH_SMTP_USER` | The full address |
| `OUTREACH_SMTP_PASS` | That mailbox's password |
| `OUTREACH_SMTP_HOST`, `OUTREACH_SMTP_PORT` | Only if it is not Namecheap (default `mail.privateemail.com`, 465) |
| `OUTREACH_IMAP_HOST`, `OUTREACH_IMAP_PORT` | Only if incoming mail uses another host (default: the same host, 993) |

For more mailboxes, add the same names ending in `_2` to `_5`. They use the first one's hosts and ports unless you set others.

### 3. Send

1. In **Setup**, press **Send me a test** and check that it does not land in spam.
2. Fill in who signs, their role and a postal address that can receive mail. US law requires the address.
3. Turn sending on. Leave campaigns on **A person approves each company** for the first weeks.

## Who gets an email

- Only addresses the company shows on its own website. It never guesses an address.
- Never a company that already wrote to you, is marked "do not contact" in Leads, asked to stop, says it does not want offers, or blocks robots.
- One company is never on two campaigns.

| Company's country | What happens |
|---|---|
| USA, Pakistan, France, Ireland, Estonia | Can be sent by autopilot |
| Germany, Austria, Switzerland, Italy, Spain, Poland, Denmark, Greece, Czechia, Slovakia, Lithuania, Romania, Bulgaria, Cyprus, Turkey, China, Russia, Belarus, South Korea | Left out. Email there usually needs permission first |
| Everywhere else, or not known | A person must approve it |

This is a careful default, not legal advice. Ask a lawyer before writing to many companies in one country. The lists are in `src/lib/sales/shared.ts`.

## What keeps the emails honest

- A fact about a company is used only if its exact words are on that company's page.
- Numbers, links and names that are not in your facts are flagged. A second AI reading looks for claims you cannot back up.
- Autopilot sends only emails with no flags. The rest wait for you.

A check can still miss something. Read a few autopilot emails every week.

## Answers

- "Stop", "no thanks" and the unsubscribe link end all emails to that whole company at once.
- Out-of-office replies move the follow-up. Interested companies are added to Leads, and the team is alerted.
- The rep suggests an answer and a person sends it. An owner can let it send simple answers by itself, at most 2 for each company. Those say that an AI assistant wrote them. Prices, contracts, legal questions and complaints always wait for a person.

## Limits

- A new mailbox starts at 5 emails a day and grows by 2 a day, up to your limit (20 unless you change it).
- Sending turns itself off when too many addresses do not exist: at least 3, and more than 5% of the last 30 days. Look at the campaign before turning it on again.
- **Companies a day to read with AI** (30 unless you change it) controls what you spend. In two tests when this was built, one search with 5 or 6 companies read used 10 to 13 kie.ai credits. About half of the companies ended with emails, because many websites show only a contact form.
- It runs every hour. **Run now** does the same at once.
- An email cut off while sending is marked "unknown" and never sent twice.
- Open rates are not measured. The hidden image that needs makes spam more likely, and the numbers are wrong anyway.

## Good to know

- The unsubscribe link now opens a page with a button. Before, a mail scanner that opened the link could unsubscribe someone by mistake. This also applies to Growth Autopilot.
- Growth Autopilot still emails only leads that opted in. The Sales rep uses the country table above instead.
- Do not set `SALES_LAB`. It is for tests on this computer, and does nothing on the live site.
- Run the rule tests with `npm test`.
