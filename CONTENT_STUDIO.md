# Content studio

One place where the marketing side plans, writes, reviews and tracks posts, carousels, reels and blogs for every brand.
Open it at **Dashboard > Team work > Content studio**.

## Switch it on

1. Run `supabase/content.sql` in the UX4U Supabase SQL editor, once, **before** the new version goes live. It is safe to run again.
2. Open **People & access** and check the new "Content studio" level for each person:
   - **View**: write, comment, upload and send for review.
   - **Edit**: also approve, send back, assign, set dates, delete and manage brands.
   - The first run of the SQL copies each member's "Tasks & time" level, so today's team can start at once.
   - A new writer needs only "Content studio: View". They then see no leads, tasks or hours.
3. Open **Content studio > Brands** and add each brand's social accounts and Google Drive folder.

## How a piece moves

| Stage | Meaning | Who moves it on |
| --- | --- | --- |
| Idea | A rough idea, a sample video, or an empty slot for a day | Starts by itself when the writer types |
| Writing | Hook, outline, storyboard, caption | Writer: Send for review |
| Review | Waiting for a yes | Manager: Approve, or Send back with a note |
| Ready | Words are approved and locked. The video or design is made | Whoever posts it: Mark as posted |
| Posted | Live, with links to each post | |

## What was asked for, what was wrong with it, and what was built

| Idea | Problem if built as said | What was built |
| --- | --- | --- |
| A separate area for marketing | Reusing Tasks would mix scripts with timers and points | Its own area, with its own access level |
| Open a brand, see its board: ideas, outline, storyboard, draft | Outline and storyboard are parts of one piece. As columns, cards crawl through steps that do not matter | Five stages on the board. Outline, storyboard and caption are sections inside the piece |
| Give a sample video, write what comes at which minute | A link in a chat means jumping between two apps | The video plays beside the storyboard. Each shot has a time, words and picture. On YouTube, pressing a time plays from there |
| Both of us see and edit the same screen | Two people typing in one box overwrite each other | Every box saves by itself and refreshes every few seconds. It shows who is in which box. If two people change the same box, nothing is lost: the second one chooses which text to keep |
| Comments and sticky notes on the work | Loose stickies lose the thing they are about | Notes stick to a section or a shot, are coloured by person, and are ticked off when done |
| Fill the week's slots, then "done for today" | If the writer's "done" is final, nobody has checked it | "Send for review" is the writer's done. The page says when everything for today is sent |
| Submission tracker and writing streak | A streak rewards quantity and punishes days off | A tracker table, and a quiet calendar of days with work sent. No score, no lost streak |
| Upload a PDF or storyboard, or link Google Drive | Vercel refuses uploads over about 4.5 MB, and videos fill the storage | PDF and pictures up to 25 MB go straight to private storage. Videos stay in Drive as a link |
| Connect Instagram and TikTok and upload from here | See below | A posting kit now, automatic posting later |
| More colourful and organised | Colour on everything means nothing stands out | One colour per type of content, one per stage, one per brand |

### Automatic posting is not built

Instagram, TikTok and YouTube only let an app post after the owner registers it and the company approves it.
TikTok keeps posts from an unapproved app private. Nobody can finish that from code alone.

Until then an approved piece shows a **posting kit**: the caption ready to copy with its length checked for each network,
a button that opens the right upload page, and a box for the link of the live post.

To go further the owner needs: a Meta app with `instagram_content_publish` for a professional Instagram account linked to the
Facebook Page, a TikTok developer app with the Content Posting API, and a Google Cloud project with the YouTube Data API.

## Other screens improved at the same time

- **Home** was one number for a team member. It now starts with "Your day": what is late, due, sent back or waiting for review.
- **Tasks**: filters apply as soon as you choose, and "+ New task" asks only for the basics. The rest is under "More options".
- **Weekly updates**: no more podium of zeros, "How it works" is folded away, and work that was sent back no longer counts as submitted. Content pieces are filled in for you.
- **Work projects**: a project without dates or tasks says so, instead of "— → —" and 0%.

## For developers

- Rules without a server: `src/lib/studio/shared.ts`, tested by `tests/studio-rules.test.mjs`.
- Every text box is saved by the `content_save` SQL function. It only writes when the box still holds the text the writer started from.
- `content_state` returns a whole piece in one request, because open pages ask every four seconds.
- Files are in the private `content-files` bucket. The browser gets a one-time upload address and ten-minute links to read.
