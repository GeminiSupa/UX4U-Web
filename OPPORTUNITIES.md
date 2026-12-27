# Opportunities: find people who want to hire

Dashboard > Customers > Opportunities. It finds public posts by people looking for someone to build what you sell, scores each from 0 to 100, and alerts the team about the strong ones.

## Turn it on

1. Run `supabase/opportunities.sql` once in the Supabase SQL editor.
2. Check that `KIE_API_KEY` and `CRON_SECRET` are in the UX4U hosting settings for Production, then deploy.
3. Open Opportunities and press **Check now**.

It then checks itself twice a day. Change that, the places, the phrases and the alert score in **Search settings**.

## Where posts come from

| Place | How |
|---|---|
| Reddit, LinkedIn | AI web search of posts everyone can see. No account is used |
| Bluesky | Its open search |
| Facebook, X, WhatsApp, anything else | You add them: share or paste a post you saw |

Facebook groups and most of X are only visible after signing in. The tool does not get around that: it breaks their rules and can get your accounts closed.

## Share a post from your phone

- **Android:** install the desk (open the dashboard in Chrome, then Add to Home screen). In Facebook, LinkedIn or X, press Share and choose **UX4U Desk**. If only the link arrives, copy the words of the post in too. If you installed the desk before this was added, it can take a day or two to appear, or install it again.
- **iPhone:** copy the post and paste it under **Add a post you saw**.

## Good to know

- One check used about 10 kie.ai credits when this was built. Twice a day is about 20 a day.
- Nothing is ever posted or sent for you. Read each suggested reply, correct it, then send it yourself.
- Posts older than 45 days are left out.
