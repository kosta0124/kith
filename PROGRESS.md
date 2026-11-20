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
- [ ] M4 Blog visibility features (topic classification of posts, related blocks)
- [ ] M5 Verification: crawl all 14,389 sitemap paths + redirects against local build; fix gaps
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

## Known gaps / ideas (work through these in order)
1. M5 verification: `npm run build` then `next start`, crawl every path from Drupal xmlsitemap
   (mariadb: select loc from xmlsitemap where access=1 and status=1) + a sample of 2,000 redirects;
   write scripts/crawl.mjs; log non-200s to /tmp/crawl-fail.txt and fix (menu_link entries, aliases with
   capitals or odd characters, `-0` suffixes, premium_content pages, landing pages).
2. M4 blog topics: only 521 of 3,139 posts have a topic. Classify the rest (title + body keywords against
   the 603 topic names; set primaryCategory + topicSource='auto'), then check topic pages list them.
3. Design fidelity: styles were written from the Baby-category screenshot only (shell cannot fetch the
   live CSS). Logo is text in Oswald; theme images live at https://www.kidsinthehouse.com/sites/all/themes/kith/images/.
   Home page still lacks: slider, newsletter block, cartoon of the week, press logos. Category page CTA links are guesses.
4. Admin: create first admin user at /admin (needs Konstantin's email), tidy admin labels, add required
   validation for NEW posts (topic, image, description), contributor role for agencies.
5. Disqus embed on video + post pages (shortname `kidsinthehouse`, identifier `node/{legacyNid}`), GTM container GTM-KDC9QR.
6. Premium/landing/livetv special layouts; playlist ?id= deep links; AMP URLs (?amp) canonical only.
7. Search: switch `like` queries to Postgres full-text index when slow.
8. M6 deployment hand-off doc: GitHub repo, Vercel project, Neon database, env vars, copy of
   /sites/default/files to S3 (then set NEXT_PUBLIC_LEGACY_FILES), public/migrated images to S3, DNS cutover.

## Next step
Item 1 (M5 crawl) with a production build, then item 2.
