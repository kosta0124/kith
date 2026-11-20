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
- [ ] M1 Content model (collections) + types generated
- [ ] M2 Import scripts: categories, expert categories, experts, authors, videos, posts, articles,
       staff playlists, pages (page/press/cartoon/top_products/landing/livetv), redirects, SEO meta
- [ ] M3 Front end: layout/nav/footer, home, category, video (HLS player), expert + directory,
       blog index/post/month/author, playlists, search, static pages, sitemap.xml, robots.txt, redirects
- [ ] M4 Blog visibility features (topic classification of posts, related blocks)
- [ ] M5 Verification: crawl all 14,389 sitemap paths + redirects against local build; fix gaps
- [ ] M6 Deployment hand-off: needs from Konstantin = GitHub, Vercel, Neon accounts + AWS for media

## Log
- 2026-11-20: M0 done. create-payload-app needs a TTY, so the project was copied from the
  payload repo template `templates/with-postgres` at tag v3.94.1.

## Next step
Start M1: write collections in src/collections, wire payload.config.ts, run `npx payload generate:types`.
