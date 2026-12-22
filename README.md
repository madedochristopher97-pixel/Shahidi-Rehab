# Restora Centre for Recovery

Marketing website for Restora Centre for Recovery, an addiction treatment and family support centre on Old Namanga Rd, Kitengela.

- **Phone / WhatsApp:** +254 795 180 704
- **Email:** restoracentreforrecovery@gmail.com
- **Location:** Old Namanga Rd, Kitengela

## Stack

Plain HTML, CSS and JavaScript. No build step.

- **Smooth scroll:** [Lenis](https://github.com/darkroomengineering/lenis) 1.1.20 (`js/vendor/lenis.min.js`)
- **Motion:** [GSAP](https://gsap.com) 3.12.7 + ScrollTrigger (`js/vendor/`), used for one gentle reveal and a slow hero drift
- Motion is disabled for `prefers-reduced-motion`, and content shows normally if scripts fail to load.

## Run locally

```bash
node scripts/dev-server.js
```

Open http://localhost:5173. This small server (no packages needed) copies what Vercel does: the redirects and rewrites in `vercel.json` (`/stories`, `/stories/<slug>`, `/share`) and the functions in `api/`. Without Supabase settings it keeps stories in `.dev-data/` and writes emails to `.dev-data/outbox/` as HTML files instead of sending them, so the whole story flow can be tried offline. To test against real services, put the variables listed under **Recovery stories** in a `.env.local` file (never committed).

`python -m http.server 8080` still works for the plain pages, but not for stories or the visitor counter.

## Structure

```
index.html, about.html, programs.html, admissions.html, sitemap.xml, robots.txt,
resources.html (families, with "Guides from our team"), stories.html,
share-your-story.html, contact.html, privacy.html, terms.html
api/               Vercel functions (stories, review, remove, react, story, visitors)
api/_lib/          Shared code for the functions (not routes)
templates/         story.html, the page each story is rendered into
supabase/          schema.sql for the stories database
scripts/           dev-server.js for local testing
css/style.css      Design tokens and all components
js/main.js         Header, drawer, forms, Lenis, GSAP
js/vendor/         Lenis, GSAP, ScrollTrigger (self-hosted)
fonts/             Cooper BT (headlines) + Plus Jakarta Sans (body); woff2 in use, ttf originals kept
images/            Optimised webp photos, logo + icon SVGs
Assets/Hero/       Original brand logo SVGs and hero photo (source files)
```

## Brand assets

| Use | File |
| --- | --- |
| Header over hero, footer | `images/logo-white.svg` |
| Header on light, mobile menu | `images/logo-blue.svg` |
| Favicon | `images/icon-blue.svg` |
| Spare icon marks | `images/icon-blue.svg`, `images/icon-white.svg` |

The files in `images/` are SVGO-optimised copies of the originals in `Assets/Hero/`.

## Enquiry forms

Forms are delivered by [FormSubmit](https://formsubmit.co) straight to restoracentreforrecovery@gmail.com, set as `FORM_INBOX` in `js/main.js`.

**FormSubmit must be activated once per inbox.** The first submission sends an activation email to `FORM_INBOX`, and nothing is delivered until someone clicks **Activate Form** in it. If `FORM_INBOX` is ever changed, submit one test and activate again.

The form checks FormSubmit's `success` flag, not just the HTTP status, because FormSubmit answers 200 even when it has not delivered (for example before activation). Visitors see a clear success or error message, with the phone number as backup, and each form includes a hidden spam-trap field.

## Recovery stories

`stories.html` (served at **/stories**) is the stories hub, built from the Figma frame `41:2`. The write bar in the hero opens the share form with the visitor's words already in it. Below it is a ring of 12 paintings to hover (a row to swipe on phones and tablets): approved stories fill them newest first, and any painting without a story holds a question or promise from the share form. Under that come a Story of the week and a wall of every approved story with filters and reactions ("This gave me hope", "Me too", "Sending strength"), both hidden until there are stories. `/stories?preview-stories` shows the layout with labelled samples. Each story has its own page at **/stories/<slug>** with share buttons and its own link preview. **/share** is the short link to send to groups; it opens `share-your-story.html` with its own preview image (`images/og-share.jpg`). The old `blog.html` redirects to /stories, and the three articles are now "Guides from our team" on the Families page (`resources.html#guides`).

The home page carousel fills itself from the newest approved stories once there are **3 or more**; until then it stays hidden. `?preview-stories` on the home page still shows the old samples.

### How a story gets published

1. Someone fills in the form at /share. They choose how their name appears (first name and initial, first name only, initials, or anonymous) and can add a photo. A face is never required.
2. The team gets an email at restoracentreforrecovery@gmail.com, **"New story to review"**, with a **Review this story** button. Nothing is published automatically.
3. The review page shows the whole story. Tick **Checked by the Restora team** if you have spoken to the person or know them, then choose **Approve and publish**, **Publish as Story of the week**, or **Decline**. Declining deletes the photo and the person's contact details.
4. On approval the storyteller gets a "Your story is live" email with the link, a WhatsApp share button and a private **remove my story** link. The same review link lets the team take the story down or make it Story of the week later.

The review and remove links are signed, so only someone with the email can use them, and they only act when a button is pressed (email apps that open links automatically cannot approve or delete anything).

Photos are resized in the visitor's browser, which also drops location and camera data, and the server strips that data again. Limits: 3 stories per hour from one internet connection, a hidden spam-trap field, and reactions counted once per person.

### One-time setup

1. **Supabase** (database and photo storage): done. The project is **restora-stories** (`gkwrkxmknhhfjqcpgxzd`, Frankfurt), with the tables and the `story-photos` bucket already in place. To rebuild it elsewhere, create a project at [supabase.com](https://supabase.com), open **SQL Editor**, paste all of `supabase/schema.sql` and run it.
2. In Supabase **Project Settings → API keys**, copy the **Project URL** and a **secret** key (`sb_secret_...`; the older `service_role` key also works). The secret key must never go in the browser or in git.
3. **Resend** (emails): create an account at [resend.com](https://resend.com), add the domain `restorarehabcenter.com`, and add the DNS records it shows in **Vercel → Domains → restorarehabcenter.com → DNS records**. Once it says Verified, create an API key.
4. **Vercel → Settings → Environment Variables**, for Production and Preview:

| Name | Value |
|---|---|
| `SUPABASE_URL` | Project URL from step 2 |
| `SUPABASE_SECRET_KEY` | secret key from step 2 |
| `RESEND_API_KEY` | API key from step 3 |
| `STORIES_SECRET` | optional: any long random text, used to sign review and remove links (otherwise the Supabase key is used) |
| `MODERATOR_EMAIL` | optional: who gets "Story to review" (default restoracentreforrecovery@gmail.com) |
| `MAIL_FROM` | optional: sender (default `Restora Stories <stories@restorarehabcenter.com>`) |
| `SITE_URL` | optional: e.g. `https://www.restorarehabcenter.com`, used in email links |

5. Redeploy, then send a test story from the preview link and approve it from the email.

If Supabase is not set up, the hub's paintings keep their questions and promises, the home carousel stays hidden, and the form tells visitors to send their story on WhatsApp instead. If Resend is not set up, stories are still saved but no email is sent (Vercel's logs say so).

To delete a story by hand, delete its row in Supabase **Table Editor → stories** and its photo in **Storage → story-photos**.

## Email

The site shows and links to restoracentreforrecovery@gmail.com everywhere, so visitors email the Gmail inbox directly. `info@restorarehabcenter.com` is no longer advertised; it still forwards to the same inbox through [ImprovMX](https://improvmx.com) for anyone who has the old address. DNS lives at Vercel, so the mail records are there, not at TrueHost:

| Type | Value | Priority |
|---|---|---|
| MX | `mx1.improvmx.com` | 10 |
| MX | `mx2.improvmx.com` | 20 |
| TXT | `v=spf1 include:spf.improvmx.com ~all` | |

## Visitor counter (footer)

The footer shows how many people visited **today**, in the **past 7 days**, **past 30 days** and **past year**. The numbers are Google Analytics "Users" for the property, read by `api/visitors.js` (a Vercel function) and cached for 15 minutes. Until the setup below is done, or if Google ever fails, the counter stays hidden and the footer looks as it did before. It never shows locally, because the Google settings are only in Vercel.

Google Analytics only records visitors who click **Accept** on the cookie banner, so the real number of visitors is higher. The footer says so in small print.

### One-time setup

1. **Google Cloud:** at [console.cloud.google.com](https://console.cloud.google.com), create a project (any name, e.g. "Restora website"). Under **APIs & Services → Library**, enable **Google Analytics Data API**.
2. **Service account:** under **IAM & Admin → Service accounts**, create one (e.g. `visitor-counter`). Open it, go to **Keys → Add key → Create new key → JSON**. A `.json` file downloads. Keep it private and never commit it.
3. **Give it read access:** in Google Analytics, **Admin → Property access management → +**, add the service account's email (ends in `iam.gserviceaccount.com`) with the **Viewer** role. Untick "Notify new users".
4. **Property ID:** in Google Analytics, **Admin → Property details**. Copy the **Property ID**, which is only digits (e.g. `412345678`). It is not the `G-` or `GTM-` ID.
5. **Vercel:** in the project, open **Settings → Environment Variables** and add both, for Production and Preview:
   - `GA4_PROPERTY_ID`: the digits from step 4
   - `GA_SERVICE_ACCOUNT_KEY`: open the `.json` file from step 2 and paste its entire contents
6. Redeploy (Deployments → ⋯ → Redeploy). Then open `https://www.restorarehabcenter.com/api/visitors`: it should show four numbers. If it shows `{"error":"unavailable"}`, the reason is in Vercel's **Logs** for that function (most often step 3 is missing, or the Data API from step 1 is not enabled).
