# Sharing posts on Facebook

A live post can go to the website's Facebook Page with its title, summary and link. Each website uses its own Page. You can connect one now and the others later.

## Connect a Page

You need to be able to create content on the Page, with your own Facebook account.

1. **Database.** Run `supabase/social.sql` once in the UX4U Supabase SQL editor. It stops the same post from being shared twice.
2. **App.** At [developers.facebook.com/apps](https://developers.facebook.com/apps), create an app and add the use case for managing a Page.
3. **Short key.** Open the [Graph API Explorer](https://developers.facebook.com/tools/explorer), choose the app, and create a user token with `pages_show_list`, `pages_read_engagement` and `pages_manage_posts`. Choose the Page when Facebook asks.
4. **Long key.** That key stops within hours. Put it in the [Access Token Debugger](https://developers.facebook.com/tools/debug/accesstoken) and choose "Extend Access Token".
5. **Page key.** Back in the Explorer, paste the long key, open `me/accounts` and send it. Find your Page and copy its `id` and `access_token`. A Page key made from a long key has no end date.
6. **Settings.** Add both to the UX4U hosting settings for Production, then deploy:

   | Website | Page id | Page key |
   |---|---|---|
   | UX4U | `UX4U_FACEBOOK_PAGE_ID` | `UX4U_FACEBOOK_PAGE_TOKEN` |
   | MindEase | `MINDEASE_FACEBOOK_PAGE_ID` | `MINDEASE_FACEBOOK_PAGE_TOKEN` |
   | Vakeel Diary | `VAKEELDIARY_FACEBOOK_PAGE_ID` | `VAKEELDIARY_FACEBOOK_PAGE_TOKEN` |

   Keep the key out of chat, email and git: anyone who has it can post on the Page.
7. In the dashboard, open Posts and choose the website. The line at the bottom says "connected to" and the Page's name, or what is missing.

**After the first share, open the Page while signed out.** If the post is missing there, the Facebook app is probably still in development. Switch it to Live, and complete App Review if Facebook asks for it.

## Good to know

- Nothing is shared by itself. Use More > Share on Facebook, or tick up to 5 live posts.
- Deleting a post here does not delete it on Facebook.
- Facebook cancels the key when you change your password or lose access to the Page. The dashboard then asks for a new one.
