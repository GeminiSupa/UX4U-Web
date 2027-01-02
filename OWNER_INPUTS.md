# Owner inputs

| # | Input | Status |
| --- | --- | --- |
| 1 | Domain | Done — www.ux4u.site (ux4u.site redirects to www). Add it in Google Search Console and submit https://www.ux4u.site/sitemap.xml |
| 2 | Author + date for journal posts | Empty (`POST_BYLINES`) |
| 3 | Response-time line | Done — within one working day |
| 4 | WhatsApp | Done — 0349 0554719 (`923490554719`) |
| 5 | Social profile URLs | Empty |
| 6 | Per-project challenge / result / quote | Empty (case studies stay noindex until filled) |
| 7 | Team photos / profile URLs | Upload in Dashboard → Team |
| 8 | Work order | Done — peptides after RestroManage, Vakeel Diary, UniMondo |
| 9 | Enable Vercel Web Analytics in the Vercel project dashboard | Required for live visit charts |
| 10 | Company registration number / full legal name | Done — UX4U (Private) Limited, SECP 0368503, FBR K719132, I-16/3 Islamabad (`src/lib/site.ts`). Street address and directors' CNICs are deliberately not published |
| 11 | Lawyer review of Terms + Privacy | Recommended before heavy product marketing |
| 12 | Run `supabase/users.sql`, then `supabase/growth.sql` in the Supabase SQL editor | Needed for people & access, editor, analytics, tasks, chat, trends |
| 13 | Vercel env: `KIE_API_KEY`, optional `KIE_MODEL` | Needed for AI writer and trend watch |
| 14 | Vercel env: `CRON_SECRET` (long random string) | Needed for daily reminders and the Monday trend report |
| 15 | Vercel env: `SMTP_USER` (`info@ux4u.site`) and `SMTP_PASS` (that mailbox's password), then redeploy. Or `RESEND_API_KEY` + `RESEND_FROM` on a domain verified in Resend. Optional: `APP_URL` | Needed to reply from the dashboard and for email alerts; without them alerts are in-app only |
| 16 | Update the Privacy page to mention first-party analytics (paths, referrer, device, country; no IPs) | Recommended before collecting visits |
| 17 | Run `supabase/workspace.sql` in the Supabase SQL editor (after growth.sql) | Needed for projects, task steps, review/approval, points and weekly updates |
| 18 | Run `supabase/feed.sql` in the Supabase SQL editor (after workspace.sql) | Needed for the team feed and phone notifications |
| 19 | Vercel env: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (generate with `npx web-push generate-vapid-keys`) | Needed for phone push notifications; without them alerts stay in-app/email |
| 20 | Run `supabase/careers.sql` in the Supabase SQL editor (after storage.sql) | Needed for the careers page, job posts and CV uploads (private `cvs` bucket) |
| 21 | Check the "Why UX4U" points and hiring steps on `/careers` (`src/app/careers/page.tsx`) | Keep them true; edit before posting the first job |
| 22 | Update the Privacy page to cover job applications (CVs kept up to 12 months, deletion on request) | Recommended before collecting CVs |
| 23 | Run `supabase/inbox.sql` in the Supabase SQL editor (after users.sql) | Needed for read, star and done on inquiries, to keep sent replies, and to show customers' answers from the mailbox |
| 24 | Run `supabase/opportunities.sql` in the Supabase SQL editor (after users.sql) | Needed for Opportunities, which finds posts by people who want to hire. See OPPORTUNITIES.md |
| 25 | Run `supabase/sales.sql` in the Supabase SQL editor (after users.sql and growth.sql) | Needed for the Sales rep, which finds companies and writes to them. See SALES_REP.md |
| 26 | A second domain with its own mailbox, then Vercel env `OUTREACH_SMTP_USER` and `OUTREACH_SMTP_PASS`. First ask the mail provider if emails to companies that did not write first are allowed | Needed for the Sales rep to send. Finding and writing work without it |
| 27 | Update the Privacy page to cover business contacts taken from company websites (what is kept, why, for how long, how to be removed) | Needed before the Sales rep writes to anyone |
| 28 | Run `supabase/crm.sql` in the Supabase SQL editor (last, after all the other files) | Needed to see every email to the studio mailbox in the Inbox, and for applicant history, interviews, lead stages and the links between them. See FLOWS.md |
| 29 | Vercel env: `SMTP_USER` and `SMTP_PASS` for the studio mailbox (also `IMAP_HOST` if it is not Private Email) | Needed to bring emails into the Inbox. The same two values already send email, so they may be set |
| 30 | Update the Privacy page: emails people send to the studio address are also kept in the dashboard | Recommended before turning on row 28 |
| 31 | Run `supabase/autopilot.sql` and then `supabase/crm.sql` again in the Supabase SQL editor, **before** the version of 1 January 2027 goes live. Both are safe to run again | Growth Autopilot and its emails stop with a message until the first is run. The second stops the same customer being saved twice |
| 32 | Run `supabase/outreach.sql` in the Supabase SQL editor (safe to run again) | Needed to save Current POS and the Contacted switch in Leads |
