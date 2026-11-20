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
- [ ] M6 Deployment hand-off: needs from Konstantin = GitHub, Vercel, Neon accounts + AWS for media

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

## Known gaps / ideas (work through these in order)
1. Better topics for the 1,673 posts sitting in generic `all-parents`: list them in batches of ~300
   (`select id, title from posts where topic_source='auto' and primary_category_id=(select id from categories where path='all-parents') order by id limit 300 offset N`),
   choose a level-1 topic path for each by reading the titles, write id->path TSV, apply with a small payload script
   (keep topicSource='auto'). Off-topic commercial posts can stay in all-parents.
2. Home page blocks still missing: slider, newsletter block, cartoon of the week, press logos. Category CTA links are guesses.
   Design fidelity is from one screenshot (Baby category); logo is text in Oswald.
3. Sitemap: add /articles/topic/* listings? (optional). Search: move to Postgres full-text if `like` is slow at scale.
4. Special layouts: landing pages, livetv (embed code in extra.embed), premium_content (4 nodes not imported),
   playlist ?id= deep link, expert intro video.
5. Payload migrations for production (`npx payload migrate:create`), S3 storage adapter for media uploads
   (@payloadcms/storage-s3), video upload -> MediaConvert pipeline (AWS side; needs Konstantin's AWS access).
6. M6 deployment hand-off doc (DEPLOY.md): GitHub repo, Vercel project, Neon database, env vars, copy of
   /sites/default/files to S3 (then set NEXT_PUBLIC_LEGACY_FILES), public/migrated images to S3, DNS cutover.
7. When 1-6 are in reasonable shape: full re-crawl, then alert Konstantin that the site is functional locally and
   that deployment needs his GitHub/Vercel/Neon accounts (this is the one planned alert).

## Next step
Known-gaps item 1 (first batch of 300 titles), then items 2 and 6.
