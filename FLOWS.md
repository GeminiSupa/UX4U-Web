# How the desk is linked together

Needs `supabase/crm.sql` (run it once, after the other files). Without it everything keeps working as before, without these links.

## Email to the studio mailbox
1. Someone writes to the mailbox set in `SMTP_USER`.
2. The dashboard reads the mailbox when it is opened, every three minutes while it is on screen, and every hour in the background. "Check mail" does it now.
3. The email lands in **Inbox**, next to the contact form messages. One person is one conversation. Someone who applied for a job lands with their application instead.
4. Newsletters, receipts and out-of-office notes go to the **Automatic** tab without an alert. Likely spam goes to **Spam**. Nothing is thrown away.
5. Answers sent from another mail app show in the conversation too, and it no longer counts as waiting.

The mailbox is only ever read. Deleting something in the dashboard does not delete it in the mailbox. Attachments stay in the mailbox and are fetched when someone opens them. The first run brings in the last 30 days.

From a conversation: save the person as a lead, move a CV to Applicants, or add a task.

## Job applications
New → Reviewing → Shortlisted → Interview → Offer → Hired, or Not a fit.

- Changing the stage saves at once, is written in the applicant's history, and tells the others who can see Careers.
- The applicant does **not** hear about it by itself. The matching email is ready to send, and the applicant is marked "Not told yet" until it goes out, or until you press "Told by phone".
- Planning the interview fills the date, place and interviewer into the invitation and tells the interviewer.
- In the list, "Email their stage" writes to several applicants at once.
- Hired: give them dashboard access in one step.

## Customers
A lead comes from the map, the inbox, an opportunity or the Sales rep. The same email address is never saved twice.

New → Contacted → Talking → Proposal sent → Won, or Lost.

- Answering their email, or sending them a text message, moves a new lead to Contacted.
- An interested answer to the Sales rep moves the lead to Talking.
- From Talking on, the Sales rep stops writing to them. Won and Lost are copied to the Sales rep and Opportunities.
- Won: start a work project that stays linked to the customer.
- The lead's page shows every email, opportunity, project, task and text message with that customer.

Automatic changes only move a lead forward. They never undo what someone chose.
