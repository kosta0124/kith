# KITH rebuild — build log and resume notes

Owner: Konstantin. He asked (20 Nov 2026) for a continuous build with a 30-minute wake-up loop
(`send_later`), and to be alerted ONLY on a major block or when the site is fully functional.
Plan doc: https://claude.ai/artifact/F9m2j97iUJkchcMBRb6QmR (Claude Doc id 72990694-d5d5-4596-9c8f-f98dcea455b4).

## Environment (cloud workspace)
- Project: /home/claude/kith/site (Next.js 16 + Payload 3.94 + Postgres). Node 22 on PATH.
- Start both databases: `/home/claude/kith/start-dbs.sh`
  - MariaDB db `drupal` = Drupal 7 source (loaded from /home/claude/kith/dump/db.sql.gz; reload with
    `zcat db.sql.gz | mariadb drupal` if /var/lib/mysql is lost).
  - Postgres db `kith` (user kith / pass kith, 127.0.0.1:5432) = new site.
- Bucket listing: /home/claude/kith/bucket/ (bucket_ids.txt = video folders under s3://kith/source/).
- Shell cannot reach the public web (proxy allowlist: npm, pip, GitHub only). Use WebFetch for the live site.
- No GitHub account linked yet -> code lives only here. Commit locally with git often.
- Background processes die a few minutes after a turn ends: restart DBs / dev server each wake-up.

## Decisions already made (do not re-ask)
- Stack: Next.js + Payload CMS + Postgres, host on Vercel + Neon; video stays on S3/CloudFront.
- Video: play `https://d1kw3mr4aru3di.cloudfront.net/source/{13-digit id}/index.m3u8` (HLS, 270/360/540/720p);
  thumbs `source/{id}/thumb_270p_0.jpg`. ID = Drupal field_video_source. 9,404/9,410 ids have folders.
- Not migrated: user accounts, member playlists, forum, ads. Blog links stay followed, unchanged.
- Launch scope: content site first; sign-up/premium (Stripe) later (phase 8).
- Look: same look, not pixel-perfect. Category page reference screenshot: /mnt/user-data/uploads/77fcea28-image.png
- Blog visibility: topic on every post, posts on topic pages, related posts on video/expert pages,
  month + author archives, all posts in sitemap, required topic + image + description for new posts.
- URLs: every sitemap URL keeps its path; carry over 16,709 node redirects.
- Images: keep legacy file paths (public://...) as strings; front end prefixes NEXT_PUBLIC_LEGACY_FILES
  (live site now, S3/CloudFront later). New uploads use the Payload media collection.

## Milestones
- [x] M0 Scaffold project, Postgres, restart script
- [x] M1 Content model (collections) + types generated
- [x] M2 Import scripts (src/import/run.ts; rerun = truncate tables first): categories, expert categories, experts, authors, videos, posts, articles,
       staff playlists, pages (page/press/cartoon/top_products/landing/livetv), redirects, SEO meta
- [~] M3 Front end (first pass done, see log): layout/nav/footer, home, category, video (HLS player), expert + directory,
       blog index/post/month/author, playlists, search, static pages, sitemap.xml, robots.txt, redirects
- [x] M4 Blog visibility features (first pass; topic quality still to improve) (topic classification of posts, related blocks)
- [x] M5 Verification (first full pass done, re-run before hand-off): crawl all 14,389 sitemap paths + redirects against local build; fix gaps
- [x] M6 Deployment hand-off kit written (DEPLOY.md); actual deployment blocked on: needs from Konstantin = GitHub, Vercel, Neon accounts + AWS for media

## Log
- 2026-11-20: M0 done. create-payload-app needs a TTY, so the project was copied from the
  payload repo template `templates/with-postgres` at tag v3.94.1.

- 2026-11-20: M1+M2 done. Imported: 603 topics, 100 expert categories, 526 experts, 194 authors,
  9,414 videos, 3,139 posts, 339 articles, 56 staff playlists, 272 pages, 18,288 redirects.
  69 inline base64 images extracted to public/migrated/blog (git-ignored, 46 MB; must go to S3 at deploy).
  Import command: `KITH_IMPORT=1 npx payload run src/import/run.ts -- <steps>`.

- 2026-11-20: M3 first pass done and tested on `next dev` (all return 200 / correct redirects):
  home, category (age group directory + topic video grids), video page (HLS player, transcript, expert box,
  related videos + related articles, VideoObject JSON-LD), blog post (BlogPosting JSON-LD), blog index with
  ?page=N (proxy.ts rewrites to /page/N), month archives /articles/YYYY/MM, author pages, expert pages,
  experts index / A-Z / category, playlists, generic pages + indexes (press, cartoons, top-products, livetv),
  search, sitemap.xml (+ /sitemap/{name}-{n}.xml), robots.txt, redirects (308 from redirects table,
  /node/N and /taxonomy/term/N lookups, /forum/* -> /forum notice, /users/* -> /).
  Files: src/lib/{urls,data,sitemap}.ts, src/components/{ui,chrome,VideoPlayer}.tsx,
  src/app/(frontend)/{layout,page,styles.css,[...slug]/page,search/page}, src/proxy.ts.

- 2026-11-20 (wake-up 1): production build passes (`npm run build`; `npx next start -p 3000`).
  M5 crawl: all 14,388 old sitemap paths checked with scripts/crawl.mjs -> 13,074 x 200, 1,243 member playlists
  -> 308 to /playlists, 2 login/register -> 301 to /, 68 x 404 that are unpublished in Drupal (stale sitemap rows; correct).
  1,500 random legacy redirects -> 1,495 x 308 (5 were node/N sources, fixed since); 400 targets followed -> all 200.
  Note: Next sends the Location header twice on the first uncached 308 (identical values; harmless).
  M4: src/import/classify.ts filed the 2,620 untagged posts (topicSource='auto'): ~950 got a specific topic or age
  group, 1,673 fell back to the generic `all-parents` group (keyword scoring is deliberately conservative).
  Added /articles/topic/{category path} listings (paginated) + link from topic pages + blog sidebar.
  Roles: users.role admin/editor/contributor (first registered user becomes admin). Contributors create posts
  (forced to draft, edit only their own); only staff edit other collections. New posts need topic + image +
  50-char search description to publish; address auto-generated as blogs/{author slug}/{title}. Tested via REST.
  Disqus (click to load, identifier node/{nid}) and optional GTM (NEXT_PUBLIC_GTM_ID) added. .env.example written.
  Schema changes are pushed in dev by `npx payload run src/import/noop.ts`; production will need payload migrations.
  Test users were deleted again: the users table is empty so Konstantin's first sign-up at /admin becomes admin.

- 2026-11-20 (wake-up 2): second-pass topics (src/import/classify2.ts, title keywords) refiled 1,416 of the 1,673
  generic posts into broad topics; 257 stay in generic all-parents. Home page: cartoon + press blocks added.
  Deployment kit: src/migrations (initial), scripts/make-seed.sh -> seed/kith-seed.sql.gz (33 MB, restore tested,
  `payload migrate` is then a no-op), .github/workflows/seed-database.yml, `npm run ci`, S3 upload adapter
  (enabled when S3_BUCKET is set; NOT tested against real S3), DEPLOY.md, public/migrated now committed.
  Final re-crawl of 14,388 old sitemap paths: 13,074 x 200, 1,244 x 308 (member playlists), 2 x 301, 68 x 404
  (unpublished in Drupal). Konstantin was ALERTED after this wake-up: site works locally, deployment needs his
  GitHub / Neon / Vercel accounts. A zip of the project was sent to him (kidsinthehouse-site.zip).

## Waiting on Konstantin
- DONE 2026-12-01 (seen 18:31Z, initialized true): **Create the administrator account** (found 2026-12-01 12:25Z: /api/users/init said no account exists, so anyone
  reaching /admin could have made themselves administrator). Closed the same hour: the first account now needs a
  one-time setup code (SHA-256 in src/collections/Users.ts; the code itself is in /home/claude/kith/.first-admin-code
  in the workspace, NOT in the repo, and was given to him in chat). He goes to /admin, enters email, password and the
  code. After that the check never runs again.
GitHub connected to claude.ai (then: add_repo with push access and push this repo), Neon + Vercel accounts,
optional: saved copies of live pages for visual matching. Do NOT message him again about this.

## Known gaps / ideas (low-risk polish while waiting; keep wake-ups short)
1. Special layouts: livetv pages (extra.embed HTML), landing pages, playlist ?id= deep link, expert intro video.
2. 257 posts still generic; `premium_content` (4 nodes) not imported; newsletter block needs provider details.
3. Search: Postgres full-text index if `like` gets slow. Sitemap: /articles/topic/* listings (optional).
4. Video upload -> MediaConvert pipeline (needs AWS access); sign-up + Stripe premium (phase 8).
5. Re-run make-seed.sh after any data change so seed/kith-seed.sql.gz stays current.

## Next step
If nothing new from Konstantin: one small item from the polish list per wake-up, rebuild, spot-check, commit,
re-arm the wake-up. If he has connected GitHub or sent accounts/files: follow DEPLOY.md with him.
- 2026-11-21 (wake-up 3): live TV / product embed HTML and expert intro video rendered; build + spot checks pass. GitHub still not linked.
- 2026-11-21 (wake-up 4): search moved to Postgres full-text (GIN indexes videos_fts_idx / posts_fts_idx, migration
  20261121_010000_search_index, websearch_to_tsquery, ranked). Seed regenerated. LOOP PAUSED after this wake-up:
  everything left needs Konstantin (GitHub/Neon/Vercel accounts, AWS access, saved pages for the look). No wake-up is
  scheduled. When he replies: run /home/claude/kith/start-dbs.sh, read this file, continue from "Waiting on Konstantin".
- 2026-11-23: Konstantin said the live category pages work again; checked /baby, /baby/sleep, /baby/sleep/naps-and-schedules
  via WebFetch and rebuilt CategoryPage to match: age group = intro + photo + 3 buttons + directory; topic = one section per
  subtopic (3 most-watched videos + "See All (N)") + Related Articles + sidebar; subtopic = player + all videos (60/page) + sidebar.
  Old address {category}/articles now works (paginated); /articles/topic/* redirects there. Video cards show expert role line.
  He questioned Vercel ("isn't it serverless?"): hosting choice is OPEN again (Vercel vs one small AWS server behind CloudFront).
  The app runs either way (`next start`). Wait for his answer before writing more deployment material. Loop still paused.
- 2026-11-24: Konstantin DECIDED: host on Vercel (+ Neon). Added vercel.json (build = npm run ci), S3 uploads now
  client-side (clientUploads, enabled only when S3_BUCKET is set; importMap regenerated), DEPLOY.md updated (CORS, spend cap).
  Still waiting on him: connect GitHub in claude.ai settings + empty private repo, Neon account, Vercel account.
  When GitHub is linked: add_repo (push access) -> push this repo -> walk him through DEPLOY.md steps 2-3.
- 2026-11-24: Konstantin chose SUPABASE (Pro, $25/mo) over Neon for the database. DEPLOY.md section 2 rewritten:
  Data API off, Session pooler string for the seed workflow, Transaction pooler string for Vercel. Untested against
  real Supabase (workspace has no outside network): verify on the first preview deploy that Payload works through the
  transaction pooler; fall back to the Session pooler string if it does not.
- 2026-11-30: GitHub linked. Repo https://github.com/kosta0124/KITH (private). Pushed branch `main` (local branch renamed
  master -> main, origin set). From now on: commit + `git push origin main`. Next with Konstantin: Supabase project
  (Pro, Data API off) -> GitHub secret DATABASE_URL (Session pooler) -> run "Seed database" workflow -> Vercel import
  with env vars (Transaction pooler) -> check preview. PROGRESS.md change below is not pushed yet (push with next commit).
- 2026-11-30: LIVE PREVIEW at https://kith-iota.vercel.app (Vercel + Supabase, seed loaded via GitHub Action, green).
  Checked via WebFetch: home, video page, /baby/sleep, /articles?page=3, old /video/... redirect, sitemap.xml all work.
  Not verifiable from here: actual HLS playback in a browser (CloudFront CORS for the new origin), search (robots-disallowed
  for fetch), /admin. Asked Konstantin to: create the admin account at /admin immediately, press play on a video in Chrome,
  try search, and send feedback on the look. Remaining before go-live: S3 upload bucket + env vars, copy old
  /sites/default/files + theme images to S3, visual fixes from his feedback, domain switch (DEPLOY.md step 6).

## Phase 8: backend and membership (asked by Konstantin 2026-12-01 20:34 PT) - THE CURRENT MAIN JOB
His words, condensed: very simple article submission (title, image, WYSIWYG body, links, basic SEO: meta title and
description); easy video upload that adds the file to S3, transcribes, transcodes, categorises, tags, assigns expert;
admin dashboard with stats (traffic, video views, post views, "everything a site admin would want to know"); new
visitors watch 3 videos free with no ads, then are asked to register: name, email, status (parent / expert /
educator / contributor), if parent how many kids and their ages, topics of interest; database stores interests;
recommendation engine and a personalised home page with video recommendations after login; tiers chosen at sign-up:
Free (unlimited videos, ad supported), Premium $5/month (no ads, text chat with a Kids in the House AI agent that
recommends experts or specific videos, limited by token use), Premium+ $20/month (text/audio/video agent, much higher
token limits). Do not store conversations; do update notes in the database with interests and topics, and track which
videos each member watched.
His answers the same evening: member login = email and password; AI agent = text first, voice/video decided later;
video upload = his own AWS account (S3 + AWS transcoding + transcription; he adds an AWS access key in Vercel, I tell
him the exact permissions); ads = "will add VAST network later" (video ads through a VAST tag in the player: build the
hook, leave it empty). Payments = Stripe (decided earlier). Old members are not carried over (decided earlier).
My assumptions, told to him: only the player is gated after 3 free videos (page text and transcript stay public for
search engines); the 3 free videos are counted per browser; traffic stats are counted by the site itself.
Build order: (1) simple article form; (2) view counts + admin dashboard; (3) members: metering, sign-up form,
profile, watch history, recommendations, personal home page; (4) Stripe plans; (5) video upload pipeline (needs his
AWS key); (6) AI agent (needs a model API key from him). Steps 1-3 need nothing from him.
Status:
- Step 1 DONE 2026-12-02 04:45Z: post form is Title, Featured image, Body, Topic, Search listing (title, description,
  keywords), then a closed "More options" box (author, byline, more topics, summary, expert, related videos, keywords).
  Body editor has a fixed toolbar: add (picture, rule), text style (normal, H2-H4, lists, quote), align, bold, italic,
  underline, strikethrough, link. Links are plain web addresses (internal-document links are off because the public
  page has no converter for them). Tested in headless Chrome (uitest/article.py, article2.py): bold, link, heading,
  picture, publish; public page shows <a href> without nofollow, H2, the search title and description.
  Config: lexicalEditor features in payload.config.ts; after changing editor features run
  `npx payload generate:importmap`.
- Step 2 DONE 2026-12-02 05:00Z (first version): the site counts its own traffic. Table kith_stats (day, what, key, n;
  migration 20261202_050000_stats; what = view | play | ref). Every page sends one small report to POST /hit
  (components/Hit.tsx in the layout; the player reports a play with the S3 video id); lib/stats.ts collects reports in
  memory and writes them in one statement every 3 s (waitUntil), skips robots by user agent, and adds plays to
  videos.views and to the latest saved version so an admin save does not put an old number back. Days are Pacific
  time. Admin dashboard panel (components/admin/Stats.tsx, beforeDashboard, admins and editors only): page views,
  video plays and visits for today / yesterday / 7 / 30 days, 30-day chart, most played videos, most viewed video
  pages, most read posts, most viewed pages, where visits came from, content totals and drafts waiting.
  Tested locally in headless Chrome (uitest/stats.py): browsing 5 pages from a Google referrer and one play gave
  5 views, 1 visit from google.com, 1 play, shown on the dashboard. /hit ignores robots, bad addresses and bad JSON.
  Not yet: sign-ups and members by plan (come with step 3-4), watch time, search terms, countries/devices.
- Step 3, first part DONE 2026-12-02 06:00Z:
  * Members collection (collections/Members.ts; tables members, members_numbers, members_rels, kith_watch; migration
    20261202_060000_members, written by hand from a scratch database because `payload migrate:create` cannot run
    here: the newest .json beside the migrations is a data file, not a schema snapshot. Method: add the collection,
    push the schema into an empty scratch database with NODE_ENV=development, pg_dump -s the new tables, write
    idempotent SQL, test with the tsx harness).
  * Member sign-in is separate from the admin login: own signed HttpOnly cookie kith_member (HMAC with
    PAYLOAD_SECRET, 30 days) plus a readable hint cookie kith_m; passwords hashed with scrypt (lib/member-auth.ts).
    Endpoints /api/member/signup | login | logout | me (app/(payload)/api/member/[action]/route.ts): same-origin
    check, input validated, a member cannot set their own plan or change email, REST /api/members is staff only.
  * Pages /join (email, password, name, parent/expert/educator/contributor, expecting, number of children and ages,
    interests = age groups with their topics, plan: Free selectable, Premium and Premium+ shown as "available soon"),
    /login, /account (profile, change password, recently watched, log out). Header shows "Login | Join free" or
    "My account" (staff still log in at /admin).
  * 3 free videos: VideoPlayer.mayPlay counts distinct videos in the browser (localStorage kith-free); the 4th shows
    "You have watched your 3 free videos" with Create account / Log in; members are not limited. Only the player is
    gated. Members' plays are recorded in kith_watch through /hit.
  * Admin: Members list and edit screen (plan can be changed by an admin, "Set a new password" box), members tile on
    the statistics panel (total, new in 24 h / 7 / 30 days, Premium, Premium+).
  * Tested locally (uitest/member.py, members-admin.py and curl): 3 plays then the message, sign-up returns to the
    video, member plays freely, history on the account page, logout brings the limit back; bad email, short
    password, duplicate email, cross-site post, forged cookie, self-chosen plan all refused or ignored.
  * NOT DONE YET: email verification and "forgot password" (need a mail service: his action later; until then an
    admin can set a new password), sign-up abuse protection beyond the same-origin check, account deletion by the
    member, recommendations and the personal home page (next), Stripe plans (step 4).
  * I did not create any member on the preview (creating accounts there is his to do).
- Step 3, second part DONE 2026-12-02 07:00Z: recommendations and the personal home page.
  lib/recommend.ts homeFor(memberId) builds rows with a readable reason, in this order: "Because you watched
  {topic}" (topics of the last videos, two at most), "While you are expecting", "For your baby / toddler /
  preschooler / school-age child / teen" (from the children's ages: under 1, 1-2, 3-4, 5-12, 13+), "More on
  {topic}" (interests chosen at sign-up, four at most), "From {age group}" (group interests), and always "Popular
  with parents". Each row: four videos, a daily-changing pick from the 40 most watched of that topic (cached lists),
  never a watched video, never the same video twice. Endpoint GET /api/member/home; components/member/ForYou.tsx
  shows the rows at the top of the home page for signed-in members only (visitors get the same static home page);
  login and sign-up now land on the home page unless they came from a video.
  Tested locally (curl + uitest/foryou.py): rows match the profile, change after watching, watched videos drop out.
  Thumbnails cannot load in the workspace (no route to the video CDN); check them on the preview when signed in.
- Step 4 CODE DONE 2026-12-02 08:05Z, waiting for his Stripe keys to go live:
  lib/billing.ts (stripe SDK 23.2.0): checkoutUrl (Checkout Session, mode subscription; uses STRIPE_PRICE_PREMIUM /
  STRIPE_PRICE_PREMIUM_PLUS when set, otherwise an inline monthly price of $5 / $20), portalUrl (billing portal),
  applyEvent (checkout.session.completed and customer.subscription.created/updated/deleted change the member's
  plan; active, trialing and past_due keep the plan, anything else or "deleted" returns to free; an event older
  than the last one applied to that member is ignored). Webhook POST /api/stripe/webhook verifies the signature.
  Endpoints /api/member/checkout, /api/member/portal, /api/member/plans. Members got plan_status,
  stripe_customer_id, stripe_subscription_id, stripe_event_at (migration 20261202_080000_billing).
  Paid plans are ON only when STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET are set; otherwise the pages say
  "available soon" and the webhook answers 503. /join lets the visitor pick a paid plan (account is created first,
  then Stripe's checkout); /account shows Choose Premium / Premium+ or "Change card, switch plan or cancel".
  Tested locally with a fake key and signed test events (13 cases: bad signature, paid checkout, plan switch,
  late/duplicate events, failed card, cancellation, unknown member, lookup by customer id, unpaid checkout, member
  cannot set own plan). NOT tested: the real calls to Stripe (checkout and portal pages) - needs his test keys; he
  must make the test payment himself (I do not make payments).
  HIS STEPS (told 2026-12-02): in Stripe test mode copy the secret key into Vercel as STRIPE_SECRET_KEY; add a
  webhook endpoint https://kith-iota.vercel.app/api/stripe/webhook for the four events above and copy its signing
  secret into Vercel as STRIPE_WEBHOOK_SECRET; switch on the customer portal in Stripe; redeploy.
  Still to build for plans: "no ads" for paid members and the VAST hook for free members (with step 6 the chat).
- Step 5 CODE DONE 2026-12-02 09:10Z, waiting for his AWS key and role:
  lib/video-pipeline.ts: begin (reserve a 13-digit video id, presigned PUT to s3://kith/incoming/{id}/file),
  start (MediaConvert job: HLS index.m3u8 + index_{720,540,360,270}p, MP4 index_{res}p.mp4, two stills; Transcribe
  job en-US to transcripts/{id}.json), advance (polled from the admin page: when transcoding is done copy a still to
  thumb_270p_0.jpg and set videoId and duration on the video draft; when the transcript is done save it and
  suggest topic and tags from the 20 most similar published videos; only empty fields are filled). State in
  kith_video_jobs (migration 20261202_090000_video_jobs). Endpoints /api/video-pipeline/begin|start|status (staff
  only). Admin: "Video file" box on the video page (components/admin/VideoUpload.tsx, a ui field).
  ON when S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY and MEDIACONVERT_ROLE_ARN are set (S3_REGION, VIDEO_BUCKET
  default kith). VIDEO_PIPELINE_FAKE=1 = stand-in for AWS used in local tests (uitest/vupload.py): upload,
  progress, done, fields filled, suggested topic "How to get your baby to sleep?" for a sleep transcript.
  NOT TESTED AGAINST REAL AWS: the MediaConvert job settings, Transcribe call, presigned upload and CORS. Expect to
  adjust jobSettings() on the first real upload. Expert is still chosen by the editor (no automatic match).
  His steps are in docs/aws-video-upload-setup.md (sent to him 2026-12-02): MediaConvert role, IAM user + policy,
  bucket CORS, env vars in Vercel. Setting S3_BUCKET also switches on picture uploads (prefix uploads/); how those
  are served (CloudFront path) must be checked on the first real upload.
- Step 6 CODE DONE 2026-12-02 10:10Z (text guide), waiting for his model API key:
  lib/guide.ts (@anthropic-ai/sdk 1.16.0, Messages API with a manual tool loop, 5 steps at most): tools
  search_videos (full-text search over title, tags and transcript, weighted by views), search_experts (name, job,
  expert category) and save_note (appends a dated line to members.notes, 2,000 characters kept). The system prompt
  carries the member's profile, interests, last watched titles and notes; rules: recommend only what the tools
  returned, as links to this site; not a doctor; emergencies -> call local emergency number; stay on parenting.
  Conversations are NOT stored: the browser sends the current conversation (16 turns at most) with each question.
  Monthly allowance per member in kith_ai_usage (migration 20261202_100000_ai_usage): AI_TOKENS_PREMIUM default
  300,000, AI_TOKENS_PREMIUM_PLUS default 3,000,000 (MY DEFAULTS, his to decide). Model: AI_MODEL / AI_MODEL_PLUS,
  default claude-haiku-5-5. ON when ANTHROPIC_API_KEY is set; GUIDE_FAKE=1 = stand-in model for local tests.
  Endpoints POST /api/member/chat, GET /api/member/guide. Page /guide (members; free members see the upsell);
  header shows "Ask the guide" for signed-in members. Tested with the stand-in (curl + uitest/guide.py): free
  member refused, premium answered with links and cards, use counted, notes saved, allowance enforced.
  NOT TESTED with the real model (no key). Voice/video for Premium+ is not built (he said decide later).
- DONE 2026-12-02 11:10Z, the parts that needed nothing from him:
  * Ads hook: lib/vast.ts, a small VAST client (wrappers up to 4 deep, MP4 linear ads, impression / start /
    quartiles / complete / skip / click pings, skip offset, click-through). The player shows one pre-roll to
    signed-in FREE members only; visitors (their 3 free videos) and paid members get none; no ad or no answer in 4 s
    = the video just starts. ON when NEXT_PUBLIC_VAST_TAG is set (a build-time value: redeploy after setting).
    Tested locally with a test tag, wrapper and ad file (uitest/ads.py, uitest/vast/): all pings arrived.
    If his network needs Google IMA or VPAID, this client is not enough: swap in the IMA SDK then.
  * Readable plan cookie kith_p (free | premium | premium_plus), set at login/sign-up and refreshed whenever the
    member's data is read, so the player knows without asking the server.
  * Members can delete their own account from /account (password needed; refused while a paid plan is running).
  * /premium is now a "Membership plans" page (Free, Premium $5, Premium+ $20) behind the Premium tab; the old
    Drupal premium page is no longer shown.
- DONE 2026-12-02 12:15Z: sign-up guards (a hidden "website" box: when filled, the answer is ok and nothing is
  created; 5 sign-ups per address per hour per running copy), expert match on upload (expertIn in
  video-pipeline.ts: the name before the comma of exactly one expert appears in the title, the file name or the
  first 400 characters of the transcript; sets the expert when empty; tested: title, file name, no name, last name
  only), canonical address on /premium. No keys had been added on the preview at 12:00Z (plans paid: false, guide
  on: false, uploads 503).
- DONE 2026-12-02 13:10Z: phone check of the member pages (uitest/phone.py at 390 px: join, login, premium, guide,
  account, member home: no sideways scroll). FOUND: the header links (Login, Join free, My account, Ask the guide)
  were hidden on phones, so a phone visitor had no way to log in except through the video message. Fixed: on phones
  the member links show in a small row above the logo (About Us and Support stay in the footer). No keys on the
  preview at 13:02Z.
- 2026-12-02 14:04Z: health check only, nothing pushed. 16 pages answer 200, /hit 204, no keys on the preview yet
  (plans paid: false, guide on: false, uploads 503), no new content.
- STILL OPEN in Phase 8: "forgot password" + email verification (mail service), voice/video agent for Premium+
  (he said later), a how-to for him (written to the project as a doc on 2026-12-02). Everything else waits for his keys:
  STRIPE_SECRET_KEY + STRIPE_WEBHOOK_SECRET, AWS key + MEDIACONVERT_ROLE_ARN (+ S3_BUCKET, S3_REGION),
  ANTHROPIC_API_KEY, NEXT_PUBLIC_VAST_TAG. When a key appears: test that feature for real and fix what the
  stand-in could not show.

## Improvement loop (hourly, started 2026-11-30 at Konstantin's request)
His words: "go to https://kith-iota.vercel.app/ and test all functionality, create self improvement loop that wakes up
every hour and checks for design, functionality, features compared to kidsinthehouse.com and fixes all issues".

Each wake-up (keep it to one or two backlog items, then re-arm the next hourly send_later before ending):
1. `bash /home/claude/kith/start-dbs.sh`; `cd /home/claude/kith/site && git pull --rebase origin main`.
2. Take the top open item below. Compare live vs preview in the built-in browser (tools `mcp__remote-devices__Claude_Browser__*`,
   available only while his desktop app is open; otherwise WebFetch and same-origin checks are not possible, so work from
   `public/theme/css/*.css`, which holds the old theme's real rules).
3. Fix, `npm run build` (push ONLY if the build passes), commit with the attribution lines, `git push origin main`,
   wait ~90s, verify on https://kith-iota.vercel.app.
4. Tick the item here, add anything new that was found, commit this file.
5. Message Konstantin only for: a major block, a decision that is his, or when the backlog is empty.

How to get files from the old site: add URLs to `theme-assets.txt` and push; the GitHub workflow "Fetch theme assets"
copies them into `public/theme/` (then `git pull`). CSS url() references are followed automatically. Fonts must be local
(the old server sends no CORS headers); images may be hot-linked but local is better.
How to read live styles: in the browser, `getComputedStyle` on the live element; or grep `public/theme/css/global.css`.

### Done
- [x] Video playback: MP4 renditions found server-side from each folder's index.m3u8 (src/lib/video.ts), quality menu;
      verified playing 720p on the preview. HLS stays as fallback (needs CloudFront CORS, not required now).
- [x] Disqus comments on by default (shortname kidsinthehouse).
- [x] Header: real logo, sprite tabs 134x31 with red active tab, age nav arrows, search field/button; page frame
      backgrounds (body_bg, page_bg, page_bg_bottom); footer with toy image, link row, social icons.
- [x] Home page rebuilt to the live layout: baby hero + search, sizzle reel + Live TV tiles, trending grid, 4 featured
      experts, Happening in The House (6 posts) + ambassadors + newsletter (Mailchimp form), cartoon of the week,
      ask-a-question, blog-by-age box, about block with YouTube, press logos.
- [x] Video page: expert box in the right sidebar, "Transcription:" box, 602px player.
- [x] Automatic `excerpt` on posts/articles (migration 20261130_230000_excerpts + beforeChange hook): 2,999 of 3,139
      posts had no summary, so blog cards showed no text.
- [x] Excerpt migration confirmed on Supabase: all 20 cards on /articles show text.
- [x] Home hero no longer overflows at 375px.
- [x] Functional sweep (30 URLs): all main pages 200; forum/user redirects OK; sitemap/robots OK; /admin loads.

- [x] Blog index and post page matched to live (wake-up 2, 2026-12-01 00:05Z): paper banner with a daily-rotating post
      from the archive, "Latest Posts" rows, "KITH Voices" blogger boxes (data: voices() in data.ts), article search box,
      post page with red 18px title, floated image, share links, "Filed under" topic links, blogger bio panel,
      "Other Bloggers You May Like" and "Latest Articles" panels.
- [x] Paragraph breaks: old bodies relied on Drupal's line-break filter. Ported as src/lib/autop.ts and applied at render
      to imported posts/articles/pages (legacyNid set), except the 124 nodes stored in raw/code formats (list in file).
- [x] New posts written in the rich-text "Body" field were not shown on the site at all (only bodyHtml was rendered).
      PostPage now renders `content` with the Lexical RichText component.

- [x] Topic pages matched to live (wake-up 3, 2026-12-01 01:05Z): grey subtopic boxes with red "See All (N)" button and
      the editors' featured videos first (categories_rels.featuredVideos, 491 categories), paper "Recent Blog Posts" block
      with posts from the same topic, download plate, "Listen or Watch" playlist block (no category has a featured
      playlist in the data, so a featured staff playlist is picked per category: sidePlaylist()).
- [x] Subtopic pages: player floated left with title and description beside it, then a 50-per-page video list
      (thumb, red title, expert, description excerpt) instead of the card grid.

- [x] Playlists corrected (migration 20261201_010000_playlists, tested on a prod-shaped copy): the first import chose
      playlists by author role, which missed 34 curated ones (Must See First Year/Toddler/Preschooler/Elementary/Sleep...,
      topic playlists; all have covers) and let in 15 personal queues/tests ("Favorites", "asdfasdfa"...). Now 75
      playlists (67 with covers); the 15 redirect to /playlists. Import rule fixed in src/import/run.ts (cover image or
      staff, minus junk titles; step is now idempotent).
- [x] /playlists rebuilt as the live "board": cover, title, first three videos, featured experts (playlistBoard()).
- [x] "Listen or Watch" block now shows the playlist for the page's age group (baby -> Must See First Year Videos...).

- [x] Expert pages matched to live (wake-up 4, 2026-12-01 02:06Z): paper bio box with CSS-only "Read more", red name,
      "My Videos / My Articles" tabs (CSS radio tabs, 100 titles per page), topics line (expertTopics()), related experts,
      books/resources; expert-category navigation replaces the age navigation on all expert pages
      (`body:has(.expert-context)`).
- [x] /experts and /experts/{category}: brick wall with polaroid cards (120 per page, paginated), handprints and sign
      decorations, specialty directory kept in a white box under the wall.

- [x] Playlist page (wake-up 5, 2026-12-01 03:08Z): PlaylistPlayer client component (player + black list beside it,
      click to switch, auto-advance; verified playing and advancing on the preview). Files for each video come from
      the new route /video-files/{videoId} (cached a week). "Other Playlists You May Like" row.
- [x] Top Products: landing page with the red banner and the five group tiles; group pages
      (/top-products/baby-products ...) with the old product layouts 0-6. Group + layout per product added to
      pages.extra by migration 20261201_030000_product_groups (import updated for future runs: layout, groupTid).
      "Buy Now" is hidden when it pointed at the old /checkout (Baby Care 101, $29.99): selling it returns with Stripe.
- [x] Cartoons: chalkboard page, 12 per page, About Jerry King panel. It was empty because an empty old page stored at
      /cartoons shadowed the listing; listing routes are now decided before stored pages.

- [x] Live TV (wake-up 6, 2026-12-01 04:10Z): index with the banner and 4-column episode grid
      (/livetv/previous-episodes redirects to /livetv); episode page with the red title, embed, "Appearing on the show"
      polaroids, host, books and products, sponsors, media partners, and comments in the right column. Guests/books/
      sponsors were not in the first import: added to pages.extra by migration 20261201_040000_livetv_guests (76 guests
      over 12 episodes; 36 guest bio links point at old nodes that were never published pages, so those are unlinked).
- [x] Press: logo + title table with "News & Media" / "Releases" tabs and the quote sidebar (quotes stored in
      src/content/press-quotes.json, taken from the old site's own blocks); logos and the release flag added by
      migration 20261201_043000_press_logos.
- [x] 404 page: src/app/(frontend)/not-found.tsx with search, age tiles and section links.

- [x] Phone layout (wake-up 7, 2026-12-01 05:11Z): the live site shows no menu at all on phones and scrolls sideways,
      so this is better than live rather than a copy: logo + menu button (CSS checkbox, closed on navigation by
      Tabs.tsx) opening the tabs and age groups, search under the logo. Checked 19 page types at 375px in an iframe
      sweep: no sideways overflow.
- [x] Performance: measured home at 20 ms first byte / 0.3 s load from cache. Link prefetching switched off through
      src/components/Link.tsx (each page view was firing ~30 background page fetches); /theme and /migrated now
      cache for 30 days in the browser.

- [x] About page (wake-up 8, 2026-12-01 06:12Z): AboutPage component (banner, "What is Kidsinthehouse?" panel, the two
      read-more texts cut out of the stored body and shown as sections, expert quotes from
      src/content/about-quotes.json with photo/name/title looked up from experts, tweets as plain links, awards).
- [x] Press item page: source link + date, title, image linked to the source, body, source logo.
- [x] Line-break filter now also applied to expert bios/books/resources and author bios
      (autopHtml()); 51 expert bios relied on blank-line paragraphs. Not applied to category descriptions: live prints those raw inside one paragraph.

- [x] Video page second look: breadcrumb without the current title, Comment button + like count under the player,
      boxed "Related Videos" under the transcript, expert box with the live border, newsletter plate and the age
      group's playlist in the sidebar (premium banner and Watch Later come back with sign-up).

- [x] Wake-up 9 (2026-12-01 07:13Z): experts wall cards show the old short line (new field experts.cardTitle,
      migration 20261201_070000_expert_cards, 516 experts) and follow the editors' order; home page featured experts and
      the Top Videos board also follow the old editors' queues. The orders live in src/content/queues.json (old node
      ids from Drupal nodequeue: expert_directory, featured_experts, editorial_playlists): not editable in the admin yet.
      Favicon added.

- [x] Link and image health sweep on the preview (2026-12-01 07:30Z): 206 of 1,234 internal links sampled from 19 page
      types, none broken; all 18 site-hosted images load.

- [x] Search (wake-up 10, 2026-12-01 08:15Z): results page rebuilt like live ("Parenting Resources on ...", result
      count, All / Videos / Articles filters, 20 ranked rows per page with paging, experts as polaroids on the right).
      Blog search now reads whole posts (index posts_fts2_idx, migration 20261201_080000_post_body_search) and title
      matches rank first; experts match on name, job title or card line. Old /search/site/{words} addresses redirect.

- [x] Blogger pages (wake-up 11, 2026-12-01 09:16Z): profile panel (photo, name, tagline, company link, social links,
      biography), 10 posts per page, "Other Bloggers" and "Latest Articles" sidebar. The first import read the wrong
      profile fields: only 62 of 194 authors had a biography. Migration 20261201_090000_blogger_profiles adds
      authors.tagline / websiteTitle / social and fills them plus bios (178 with a bio, 106 taglines, 72 with social
      links). Import fixed for future runs. Taglines also show in the blogger boxes.
- [x] Rich-text "Body" now renders on pages as well as posts and articles.

- [x] SEO parity audit (wake-up 12, 2026-12-01 10:18Z), 24 addresses of every page type, live vs preview:
      titles now end "| Kids in the House" as on live; home title/description/keywords match live; expert titles are
      "Name Job title | ..."; blogger titles "Name's blog | ..."; About description fixed (was leftover markup);
      entities such as &reg; decoded in descriptions; privacy-policy is noindex (the only page marked so on live);
      one BreadcrumbList per video page; product group pages added to the sitemap. Custom titles/descriptions from
      the old metatags already matched. The preview host (*.vercel.app) now sends X-Robots-Tag: noindex so it cannot
      compete with the real site; canonicals already pointed at www.kidsinthehouse.com. /theme and /video-files no
      longer pass through the request proxy (fewer function calls).

- [x] Regression crawl (wake-up 13, 2026-12-01 11:20Z): all 14,388 old sitemap addresses against the current build:
      13,093 answer 200 (19 more than the first crawl: +34 restored playlists, -15 test playlists that now redirect),
      1,225 member playlists redirect to /playlists, 2 redirect home, 68 are 404 (the same unpublished ones). No address
      that worked before fails now. Results in /home/claude/kith/crawl/results3.tsv.
- [x] Accessibility sweep of 19 page types (alt text, form labels, empty links/buttons, one h1, duplicate ids): only
      finding was picture-only links without a name beside a text link to the same place; now hidden from screen readers.

- [x] Wake-up 14 (2026-12-01 12:22Z): first-administrator sign-up gated by a one-time setup code (tested locally:
      no code 403, wrong code 403, right code creates the admin, later sign-ups 403). Basic security headers added
      (nosniff, referrer policy, frame options). Public API checked: anonymous users can read published content only;
      create/update/users/media are refused.

- [x] Wake-up 15 (2026-12-01 13:23Z): tested publishing end to end on a local copy with a throw-away editor account
      (a rich-text post and two videos through the same API the admin screens use; all removed afterwards).
      Worked: post page, blog index, topic and author listings, sitemap, title search, plain dofollow links.
      Fixed: (1) DRAFTS WERE PUBLIC on the site: pages read content with full access, so a draft video had a working
      address and appeared in its topic list. All public reads now use `overrideAccess: false` (PUBLIC in data.ts);
      draft address is 404 and it is not listed. No drafts existed on the preview, so nothing leaked. (2) Search did
      not read the body of posts written in the rich-text editor: new column search_text kept on every save
      (migration 20261201_130000_search_text, index posts_fts3_idx). (3) New videos needed a hand-typed address: now
      built from topic + title (with -2, -3 if taken); publish date set on first publish; primary topic is added to
      the topic list automatically.

- [x] Wake-up 16 (2026-12-01 14:25Z): agency/editor workflow tested on a local copy with throw-away accounts
      (all removed): a contributor's "publish" is saved as a draft; drafts are not public; a contributor cannot edit
      other people's posts, delete posts, or see other users; an editor cannot publish without topic, featured image
      and a 50+ character search description; a published post shows on its page and the blog index immediately; a
      contributor's later edits to a published post stay a draft until an editor publishes; unpublishing gives 404.
      Fixed: two posts with the same title by the same author collided ("Value must be unique"); the second now
      gets -2, -3.

- [x] Wake-up 17 (2026-12-01 15:27Z): health check only, nothing to fix. All 221 header and footer links answer 200;
      none of the 100 expert category walls is empty; support/terms/affiliate/site-maps/premium pages render.
      Administrator account still not created (api/users/init: initialized false).

- [x] Wake-up 18 (2026-12-01 16:28Z): image upload tested locally (upload, attach to a post and to an expert, view,
      delete; anonymous upload refused). Fixed: list cards only read the old-site image field, so a NEW post, video
      or expert with an uploaded image showed no picture in lists (blog index, home, topic sidebar, experts wall,
      search, related experts, cartoons). Selects now include the upload fields.

- [x] Wake-up 19 (2026-12-01 17:28Z): uploaded covers on new playlists and uploaded photos on new blog authors are
      now read by the Top Videos board, the playlist blocks and the blogger boxes (mediaUrls() in data.ts).

- [x] 2026-12-01 17:35Z, reported by Konstantin: the Setup code box on the first-administrator form could not be
      typed in. Cause: it was a `virtual` field and the admin renders those read-only (I had only tested the API).
      Now a normal stored field (users.setup_code, migration 20261201_173000_setup_code_field), always saved empty.
      Lesson: check admin form fields in the browser (disabled attribute), not only through the API.
      Also added a "Login" link in the header (to /admin) at his request; member login/sign-up is still phase 8.

- [x] Wake-up 20 (2026-12-01 18:31Z): the administrator account now exists on the preview (api/users/init: initialized
      true; created by Konstantin, the setup code is spent). Admin screens tested in a real browser for the first time:
      headless Chrome + Playwright in the workspace against the local copy (scripts in /home/claude/kith/uitest, outside
      the repo; throw-away admin, all test content removed). Every create form and list opened; a video and a blog post
      with an uploaded picture published by clicking through the screens; both appeared on the site.
      Fixed: (1) new-document forms showed old-site-only boxes (old image path, old HTML body, Legacy Nid, Topic
      Source, empty locked Excerpt / Created By); they now show only on content from the old site or when filled
      (isLegacy in fields/common.ts). (2) A video first saved as a draft without a topic never got an address, so
      Publish failed with "Path: This field is required"; the address is now made on any save once a topic is chosen.
      (3) The description typed for an uploaded picture is used as its alt text on the post. (4) The Search listing
      description says that new posts and videos need 50+ characters to publish (videos need it too: it is the text
      shown under the player).
      Notes: to restart the local site kill `next-server` (pkill -f "next start" does not stop it). Console errors in
      the workspace browser for gravatar.com and cdn.jsdelivr.net (HTML code editor) are the workspace network only.

- [x] Wake-up 21 (2026-12-01 19:33Z): contributor role and the remaining forms clicked through in headless Chrome on
      the local copy (uitest/roles.py, contrib2.py, contrib3.py, toast.py; all test content and accounts removed).
      Worked: admin creates a contributor on the Users screen; contributor writes a post; cannot open other people's
      posts for editing; an edit to their own published post stays a draft; redirect form.
      Fixed: (1) Expert, playlist, page, author, topic and expert-category forms could not be saved without a
      hand-typed Path. The address is now filled in when left empty (autoPath in fields/common.ts):
      expert/parenting-advice-from-{name}, playlist/{title}, blogs/{author}, {parent topic}/{name}, experts/{name},
      and pages by kind (cartoon/, press/, top-products/, livetv/, or just the title). Author slug comes from the name;
      topic level follows the parent. (2) A contributor had a Publish button that quietly saved a draft while the
      screen said "Published". Contributors now only get Save Draft (update access refuses _status published for
      non-staff; the hook that forces draft stays as a second guard). (3) Contributors could read other writers'
      drafts and draft videos/pages through the admin; they now see published content plus their own drafts.
      (4) Contributors' menu is now only Blog posts, Media and Users (their own account); the other sections are
      hidden from them (admin.hidden).
      Known: publishing a post without a featured image shows only a short pop-up ("The following field is invalid:
      Featured image"), the field itself is not marked red (Payload upload fields do not show the error).

- [x] Wake-up 22 (2026-12-01 20:35Z): preview healthy; no new content there yet (public API shows no post, video,
      page or upload without an old-site id). Editor role clicked through on the local copy (uitest/editor.py, pl2.py;
      everything removed afterwards): admin creates an editor on the Users screen; the editor sees every section, sees
      users but cannot add one or change their own role, publishes a post with an uploaded picture and a video, and
      builds a playlist with three videos and a cover, which shows on its page and on the Top Videos board.
      Fixed: on Vercel an upload without the S3 bucket would fail with a technical error; the Media form now says
      "Image uploads are not switched on yet: the S3 upload bucket has not been set up for this site." (Media.ts
      beforeOperation, only when VERCEL is set and S3_BUCKET is not; tested locally with VERCEL=1).
      Test-script note: in a many-item picker type into `#field-x input`; clicking the control can hit a chosen item.

- [x] Wake-up 23 (2026-12-01 21:36Z): LOAD PROBLEM FOUND AND PARTLY FIXED. A random sample of 40 sitemap pages
      requested at the same moment on the preview gave 8-17 answers of 500 (each page is fine alone). Cause, read from
      a temporary key-protected endpoint (/api/kith-diag, header x-diag-key, key in /home/claude/kith/.diag-key, NOT
      in the repo): Supabase pooler error "EMAXCONN max client connections reached, limit: 200". Vercel starts many
      copies of the site in a burst (more than 50 for 80 pages), each opened up to 10 connections, and frozen copies
      never closed idle ones. While the limit was full, uncached pages failed and two deploys failed too (payload
      migrate could not connect); both recovered once connections drained (a few minutes).
      Preview facts: transaction pooler (port 6543), functions in iad1, Fluid on, database max_connections 60,
      about 15-17 database connections ever in use by the site (pooler pool size).
      Fixed (src/lib/pg-pool.ts, used by payload.config.ts): attachDatabasePool from @vercel/functions closes idle
      connections before a copy is frozen; 2 connections per copy on Vercel (DB_POOL_MAX overrides), idle 3 s;
      refused connections retried with growing pauses (about 13 s in total) instead of failing the page.
      Measured after the fix, uncached random pages at once: 40 -> 40 ok (median 0.9-3.2 s), 80 -> 80 ok (median 1.5 s,
      max 5.3 s). STILL FAILING: 150 at once -> 4 ok, the rest 500 after about 30 s (pages wait for a connection past
      the 25 s limit; the database side is the bottleneck, each uncached page runs 15-28 queries).
      Tried and rejected: 3 per copy (80 ok, 150 failed), 4 per copy (80 failed: limit of 200 reached), 10 per copy.
      Also: vercel.json ignoreCommand skips the build when a commit only changes .md files (every deploy empties the
      page cache); src/instrumentation.ts keeps recent server errors in memory, but the diagnostics endpoint runs as
      a separate function on Vercel so it does not see page errors (always 0 there) - fix or remove.
      Load-test note: start bursts with `(async()=>{window.__res=...})()` and poll; a timed-out browser script keeps
      running, and overlapping bursts took the preview down for uncached pages for a few minutes.

- [x] Wake-up 24 (2026-12-01 22:37Z): LOAD, second step: fewer queries per uncached page (logged with
      `alter database kith set log_statement='all'` locally, reset afterwards). (1) resolvePath: one UNION query over
      all content tables, then the document by id (was a count + select per table: 14 queries). (2) list(): the total
      is only counted when a page number or `total: true` is passed. (3) Lists shared by every page of a topic or
      expert are cached with tag "listings": topVideosIn, topVideosBy, recentPostsIn (+ latestPosts); pages drop their
      own document with without(). Video page 27 -> 4-13 queries, post page 15 -> 4-10. Checked: 70 pages of every
      type (redirects, 404, paged, upper-case address) render byte-identical before and after (/tmp/cmp.txt method:
      capture from the old build, rebuild, capture, diff without scripts).
      Preview after deploy, uncached random pages at once: 40 ok (cold start, median 2.8 s), 80 ok (median 1.0 s,
      max 2.5 s), 150 ok (median 1.25 s, max 2.6 s), 300 ok (median 1.4 s, max 2.5 s). Before today: 8-17 of 40
      failed; after step one: 150 failed.

- [x] Wake-up 25 (2026-12-01 23:39Z): topic pages: subtopicTops() in data.ts gets each subtopic's three most
      watched videos and its video count in two queries for the whole page (was four per subtopic); 45 -> about 23
      queries. All 97 topic pages plus 27 other pages render identical before and after. Removed /api/kith-diag and
      src/instrumentation.ts (key file deleted; both are in git history at 53fa3b0 if needed again).
      Preview after deploy: 40 random uncached pages at once ok, 60 topic pages at once ok (median 1.1 s, max 1.7 s),
      150 random at once ok (median 1.2 s, max 2.6 s).
      Local note: to re-measure an already rendered page, stop the server and delete .next/server/route-cache.

- [x] Wake-up 26 (2026-12-02 00:41Z): preview healthy, no new content there. Tested the lists cached in wake-up 24
      against publishing (local copy, throw-away admin, removed): a new post appears in "Related articles" on other
      pages of its topic at once, unpublishing removes it. FOUND: deleting a post left it in the cached lists (links
      to a 404 for up to an hour), because nothing refreshed the caches on delete. Fixed: afterDelete hook
      (revalidateDeleted in hooks/revalidate.ts) on videos, posts, articles, experts, topics, playlists, pages,
      authors and expert categories; authors and expert categories also got the after-save refresh they lacked.
      Retested: publish -> listed, unpublish -> gone and page 404, republish -> back, delete -> gone and page 404.

- [x] Wake-up 27 (2026-12-02 01:43Z): visual and content check of ten page types on the preview after the data
      changes (video, topic, subtopic, post, blog index, expert, experts wall, playlists, author, search): all render,
      no broken images, related lists filled. FOUND: with uploads off on the preview (no S3 bucket yet) a new blog
      post could not be published at all, because a featured image is required and the old-site image box is hidden
      on new posts (I had told Konstantin posts without a new picture were fine: wrong for posts). Fixed: while
      VERCEL is set and S3_BUCKET is not, a post may be published without a picture (uploadsOff in Posts.ts); the
      rule returns by itself once the bucket is configured. Tested locally in the three cases.

- [x] Wake-up 28 (2026-12-02 02:44Z): health check only, nothing to fix and nothing pushed. Thirteen main pages
      answer 200; no new content on the preview; page caching checked on five pages (first request MISS in
      0.4-1.4 s, then HIT in about 50 ms; an immediate second request can still be a MISS because the cache write
      lands a moment later).

- [x] Wake-up 29 (2026-12-02 03:46Z): page weight of a video page measured on the preview: about 540 KB without
      the cross-site images, 290 KB of it fonts, first byte 79 ms. Franklin Gothic Book and Medium were served as
      WOFF only; added WOFF2 copies (converted with fontTools, 73 -> 56 KB and 68 -> 54 KB) and listed them first in
      @font-face, WOFF stays as fallback. Open Sans 600 is used (two rules), kept.
      Verified in a clean headless Chrome (uitest/fonts.py): pages download only the WOFF2 files. (The built-in
      browser pane also listed fragm.woff once; that was its own session cache, not the site.)
      PROCESS SLIP: I pushed this after checking only that the build log said "Compiled", and the local build had in
      fact not finished (server would not start: missing preview-props.json). Vercel's own build passed, so nothing
      broke, but the gate is the exit code: `npm run build > /tmp/build.log 2>&1; echo "exit $?"` must print 0,
      and the local server must answer 200, before any push.

### Backlog (top first)
- [ ] PHASE 8 (see the section above the improvement loop): continue with the next unfinished step each wake-up.
- [ ] LOAD, optional: subtopic pages run about 17-19 queries and expert pages 12 (fine); consider 503 + Retry-After
      when the pool queue is long; re-run the 40/80/150 bursts (one at a time, polled) after any change to data.ts or
      lib/pg-pool.ts. To see database errors on the preview again, restore /api/kith-diag from commit 53fa3b0.
- [ ] A short how-to for Konstantin and agencies (create account, write, publish) once uploads work on the preview.
- [ ] Make the editors' orderings (src/content/queues.json) editable in the admin if Konstantin wants to change them.
- [ ] The other 13 pages that held server-side code are mostly old premium/checkout pages (premium, go-premium-to-view,
      baby-care-101, promo, give-as-a-gift-premium...): review with sign-up (phase 8).
- [ ] Live TV index lacks the old "Sign up for Premium $4.99/m" button on purpose (returns with Stripe).
- [ ] Premium tab currently goes to the old /premium page: decide content while sign-up is off (phase 8, Stripe).
- [ ] Sizzle reel on the home page streams from content.jwplatform.com (JW Player account). Copy it to S3 before that
      account is closed.
- [ ] Content published on the old site after the database backup (about 17 Nov) is missing on the preview, e.g.
      /blogs/kidsinthehouse2/signs-your-toddlers-nursery-rhyme-routine-needs-a-refresh. Needs a fresh backup + delta
      import at go-live (his action: new Wodby backup just before the switch).
- [ ] Performance, remaining: content images still load at full size from the old server (/sites/default/files);
      move them to S3/CloudFront with sized variants at go-live.
- [ ] Util links "Login | Create new account" and Watch Later / like buttons: come back with sign-up (phase 8).

### 8 Dec 2026: Supabase warning `rls_disabled_in_public` (Konstantin forwarded the email)
- Cause: Payload creates plain tables in `public`; Supabase's Data API can serve such tables unless Row-Level Security is on. The site never uses that API or its anon key (it connects as the owning role through the pooler, which Row-Level Security does not limit).
- Fix (b11b217): `scripts/lock-tables.mjs` runs on every deploy after `payload migrate` (see `ci` in package.json): Row-Level Security on for every table in `public`, no policies; `anon` and `authenticated` lose their rights on tables and sequences, also for tables created later. The deploy fails if any table is left with Row-Level Security off, so new tables from future migrations are covered.
- Proof on the live database (5bd43a3, workflow "Check table locks", read-only, run by hand from Actions): 43 tables, 0 with Row-Level Security off, 0 policies, 0 rights left for anon/authenticated, 0 views. Preview healthy after the deploy (pages, search, API, /hit all answer; /api/users and /api/members still 403 for visitors).
- Local test with stand-in `anon`/`authenticated` roles: before = the API role could read posts and videos; after = permission denied; with rights given back, Row-Level Security alone returns 0 rows and deletes 0.
- Not done, his to decide in the Supabase dashboard: switch the Data API off altogether (the site does not need it).
- Hourly loop: the scheduled task armed on 2 Dec 18:11Z for 19:12Z shows as paused at 18:14Z and never fired. Not re-armed (a pause is his call); asked him on 8 Dec.

### 10 Dec 2026: blog post form as simple as the old Drupal one (Konstantin recorded his Drupal routine)
- His routine: paste the article from a Google Doc, delete the title and the AI screenshot from the body, remove empty lines, resize the picture to 1000 px in Photos and save as JPEG, upload it, tick a category, add tags, save.
- New site, tested with a Google-Docs-style paste: headings, lists, bold, italics and links already survived. Problems found: the doc's title landed in the body as a heading, the pasted screenshot opened an upload window, headings came in bold, links underlined, empty lines kept.
- Fix: `PasteCleanupFeature` (src/fields/pasteCleanup.ts + src/components/admin/PasteCleanup.tsx) cleans HTML pastes before the editor sees them: first H1 → Title box when empty (dropped when it repeats the title), pictures left out with a notice, Google wrapper/empty lines/bold-in-headings/link underline removed, H1→H2, H5/H6→H4. Copy-paste inside the editor and plain text are untouched.
- Pictures (Media): resized on upload to at most 1200 px wide and saved as JPEG (quality 82); see-through pictures are put on white first; alt text optional, made from the file name when empty (migration 20261210_120000_media_alt_optional drops NOT NULL). Tested: 2400×1350 transparent PNG → 1200×675 JPEG, 78 KB, white background, alt "First safe phone for kids".
- Picture uploads on the preview still need the S3 keys.

### 10 Dec 2026: "Import an article" (Konstantin: publish from an attached file, with QA and a cinematic picture)
- His choices: draft for one-click review; OpenAI GPT Image for pictures; the check changes formatting only and lists everything else; one picture per post.
- Blog posts list → "Import an article" box (editors/admins): drop a .docx (converted in the browser, pictures left out so Vercel's 4.5 MB limit never bites), an HTML/text file, or paste a Google Doc link shared as "anyone with the link" (exported as .docx on the server).
- Steps (`/api/article-import/start|review|picture`, maxDuration 300): start = clean (lib/clean-html.ts, shared with paste clean-up: title out of the body, bold subtitles → H2, pictures out) and save a draft with `importReport`; review = check every link and read each linked page's title/description, then Claude (IMPORT_MODEL, default claude-sonnet-5-5) decides heading levels by block number (text never rewritten), topic from the site's list, tags, 140–160 character description, problems, picture prompt/alt/file name; picture = OpenAI images API (OPENAI_IMAGE_MODEL, default gpt-image-2.6-sunburst, 1536×1024, high) → Media (resized to 1200 px JPEG) → featured image.
- Import report panel above the post (ui field, staff-only json `import_report`, migration 20261210_150000): needs-attention list, changes, links table with checks, picture description with "Make a new picture". Not in the public API (tested).
- Tested locally with IMPORT_FAKE=1 (stand-ins for Claude and OpenAI): Word file with a bold title, an embedded screenshot, five bold subtitles, a bulleted list and three links → draft with title, five H2s, list, links, topic, description, keywords and picture; published fine; wrong file and non-Doc link give plain messages; paste clean-up unchanged.
- jsdom pinned to 26.1.0: jsdom 31 needs Node 22.22+ and crashed the import route on Vercel (500 on load).
- Not yet run against the real services: needs ANTHROPIC_API_KEY, OPENAI_API_KEY and the S3 keys in Vercel. Google Doc link fetching also untested (the workspace cannot reach Google).

### 15 Dec 2026: seasonal snow (Konstantin liked the CSS snow on another site)
- `components/Snow.tsx` + styles: CSS-only flakes (no canvas), fall/sway via `translate`, crystals spin via `rotate`; per-flake CSS variables; negative delays so it is already snowing on load. 170 flakes on desktop, 110 on tablets, 60 on phones; ~12% six-armed crystals (inline SVG). White core with an ice-blue rim so flakes show on the white page.
- Shows 1 Dec–6 Jan by the visitor's date; `NEXT_PUBLIC_SNOW=on|off` overrides. Hidden for prefers-reduced-motion and in print. "Snow off / Snow on" button bottom-left, remembered per browser. Fades out while any video plays. Flakes are made in the browser, so cached pages are unchanged.
- Tested locally: 61 fps headless without GPU, clicks pass through, off button persists, phone count 60, reduced motion shows nothing.

### 15 Dec 2026 (later): idle snow, larger site on wide screens (Konstantin)
- Snow now waits for 15 s without mouse, keyboard, scroll or touch, fades in over 2 s, and fades out (0.5 s) at the next movement; animations pause while hidden; flakes are only made the first time it shows. Still hidden while a video plays.
- Desktop scale: the 1040px design is zoomed (CSS `zoom` on .page-top and .site-footer, not on the snow) in 5% steps from 1.1× at 1184px windows to 1.75× from 1860px (capped at 1.5× from 1600px on 15 Dec); background images scale with it; the experts-wall decorations are hidden when scaled. Checked 8 pages at 1024–2560px: no sideways scroll. Phones and tablets unchanged.
- Note: video thumbnails are 270p images, so they look softer when scaled up.
- 15 Dec, later: desktop scaling removed again. Konstantin's Chrome is zoomed (~175%) on kith-iota.vercel.app, so the CSS zoom stacked on top; the size he wants (his "slide 2") is the normal 1040px design at his browser zoom.
