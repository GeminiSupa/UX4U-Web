# Writing for other websites from UX4U

Posts in the dashboard lists every website: UX4U, MindEase and Vakeel Diary. "Write a post" asks which one first.

## Switch it on

Do these in order. Nothing changes for visitors until you publish something. You can switch on one website now and the other later.

1. **Databases.** In each Supabase project, open the SQL editor and run its file once:

   | Supabase project | File |
   |---|---|
   | UX4U | `supabase/sites.sql` in this project |
   | MindEase | `supabase/migrations/content_from_ux4u.sql` in the MindEase project |
   | Vakeel Diary | `supabase/migrations/20261229_ux4u_articles.sql` in the Vakeel Diary project |

2. **Two keys, one for each website.** Run this twice. Each run prints a new random key:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```

   Add each key in two hosting settings, for Production:

   | Key | On the website, as | On UX4U, as |
   |---|---|---|
   | First | MindEase: `CONTENT_API_KEY` | `MINDEASE_CONTENT_KEY` |
   | Second | Vakeel Diary: `CONTENT_API_KEY` | `VAKEELDIARY_CONTENT_KEY` |

   Keep them out of chat, email and git. To change one, replace it in both places and deploy both.
3. **Deploy MindEase and Vakeel Diary**, then **UX4U**.
4. Open Posts and choose the website. If something is missing, a yellow note says what.

## Good to know

- A draft stays in UX4U until it is published or scheduled.
- If the website cannot be reached, the post is kept in UX4U with the reason under its title. Press the button again to retry.
- A key can only add, change and delete articles that came from UX4U. It cannot reach clients, sessions, cases, or articles written in the MindEase admin.
- Anyone with edit rights for Posts can publish to every website listed there.
- Articles that are part of a website's code are not listed here, and their web addresses cannot be reused.
- Uploaded pictures stay in the UX4U storage, so keep that Supabase project running.
- Growth Autopilot writes for UX4U only.
- Vakeel Diary shows the summary as the quick answer at the top, so an article needs one. Its cover must be uploaded in UX4U.
- A scheduled article comes out on Vakeel Diary up to about ten minutes after its time. Anything published by hand is there at once.

## Adding another website

1. Give the site its own `/api/content/posts` route. Copy the one in MindEase: `GET` checks the connection, `POST` saves, `DELETE` removes.
2. Add the site to `src/lib/content-sites.ts`, its key to `connection()` in `src/lib/site-posts.ts`, and its writing style to `SITE_BRANDS` in `src/lib/ai-actions.ts`.
3. Give it a new key. Never share one key between two sites.
