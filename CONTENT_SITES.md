# Writing for other websites from UX4U

Journal in the dashboard has one tab per website. MindEase is the first.

## Switch on MindEase

Do these in order. Nothing changes for visitors until step 5.

1. **MindEase database.** In the MindEase Supabase project, open the SQL editor and run `supabase/migrations/content_from_ux4u.sql` from the MindEase project.
2. **UX4U database.** In the UX4U Supabase project, run `supabase/sites.sql` from this project.
3. **One shared key.** Make a random key of 64 characters:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   Add the same value in both hosting settings, for Production:

   | Website | Name |
   |---|---|
   | MindEase | `CONTENT_API_KEY` |
   | UX4U | `MINDEASE_CONTENT_KEY` |

   Keep it out of chat, email and git. To change it, replace it in both places and deploy both.
4. **Deploy MindEase.**
5. **Deploy UX4U.**
6. Open Journal > MindEase. If something is missing, a yellow note says what.

## Good to know

- A draft stays in UX4U until it is published or scheduled.
- If MindEase cannot be reached, the post is kept in UX4U with the reason under its title. Press the button again to retry.
- The key can only add, change and delete articles that came from UX4U. It cannot reach clients, sessions or articles written in the MindEase admin.
- Anyone with edit rights for Journal can publish to every website listed there.
- Articles that are part of the MindEase code are not listed here, and their web addresses cannot be reused.
- Uploaded pictures stay in the UX4U storage, so keep that Supabase project running.
- Growth Autopilot writes for UX4U only.

## Adding another website

1. Give the site its own `/api/content/posts` route. Copy the one in MindEase: `GET` checks the connection, `POST` saves, `DELETE` removes.
2. Add the site to `src/lib/content-sites.ts`, its key to `connection()` in `src/lib/site-posts.ts`, and its writing style to `SITE_BRANDS` in `src/lib/ai-actions.ts`.
3. Give it a new key. Never share one key between two sites.
