# Putting the new Kids in the House site online

The site is one Next.js + Payload app. It needs three services: GitHub (code), Supabase (Postgres database)
and Vercel (hosting). Video stays where it is, in the `kith` S3 bucket behind CloudFront.

## 1. Code on GitHub
1. Create a private repository, for example `kidsinthehouse-site`.
2. Push this project to it (Claude can do this once GitHub is connected in claude.ai settings).

## 2. Database on Supabase
1. Create a Supabase organization on the **Pro** plan and a project in a US West region. Save the database
   password it shows you. When creating the project, turn the **Data API off** (the site talks to Postgres
   directly and never uses Supabase's REST or GraphQL endpoints). On an existing project: Project Settings →
   Data API → disable.
2. Click **Connect** at the top of the project. You need two connection strings from that dialog
   (replace `[YOUR-PASSWORD]` in each):
   - **Session pooler** (port 5432) – used once, to load the content.
   - **Transaction pooler** (port 6543) – used by the live site on Vercel.
3. In the GitHub repository: Settings → Secrets and variables → Actions → New secret
   `DATABASE_URL` = the **Session pooler** string.
4. Actions tab → "Seed database" → Run workflow → type `LOAD`. It loads `seed/kith-seed.sql.gz`
   (9,414 videos, 3,139 posts, 526 experts, 18,289 redirects …) and refuses to run twice.
5. Daily backups are included on Pro (kept 7 days): Database → Backups.

## 3. Hosting on Vercel
1. New Project → import the GitHub repository. Vercel reads `vercel.json`, so the framework and build command are already set.
2. Environment variables (see `.env.example`):
   - `DATABASE_URL` – the Supabase **Transaction pooler** connection string
   - `PAYLOAD_SECRET` – a long random string (keep it secret; do not change it later)
   - `NEXT_PUBLIC_SITE_URL` – the address the site is served from (the Vercel preview URL first, later `https://www.kidsinthehouse.com`)
   - `NEXT_PUBLIC_VIDEO_CDN` – `https://d1kw3mr4aru3di.cloudfront.net`
   - `NEXT_PUBLIC_LEGACY_FILES` – `https://www.kidsinthehouse.com/sites/default/files` until the files are copied to S3 (step 5)
   - `NEXT_PUBLIC_DISQUS_SHORTNAME` – `kidsinthehouse`; `NEXT_PUBLIC_GTM_ID` – `GTM-KDC9QR` when ready to count visits
   - `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` – for image uploads from the admin (step 4)
3. Deploy. Open `/admin` and create the first account: it becomes the administrator.
4. In the Vercel project: Settings → Billing → Spend Management, set a monthly limit (for example $50) so unexpected traffic cannot run up the bill.

## 4. Image uploads (S3)
Create a bucket (or a folder in an existing one) for admin uploads and an IAM user limited to it with
`s3:PutObject`, `s3:GetObject`, `s3:DeleteObject`, `s3:ListBucket`. Put its keys in the four `S3_*` variables.
Files go from the editor's browser straight to S3, so the bucket also needs a CORS rule allowing `PUT` from the
site's address (`https://www.kidsinthehouse.com` and the Vercel preview address).

## 5. Old images (before the old server is switched off)
Images from the old site are still loaded from `www.kidsinthehouse.com/sites/default/files`.
Copy that folder to S3 from the old server, for example:
`aws s3 sync sites/default/files s3://kith/legacy-files/ --exclude "styles/*" --exclude "css/*" --exclude "js/*"`
then put CloudFront in front of it and set `NEXT_PUBLIC_LEGACY_FILES` to that address. Do the same for the theme
images (`sites/all/themes/kith/images`) and set `NEXT_PUBLIC_LEGACY_THEME`.

## 6. Go live
1. Check the preview site: pages, video playback, search, `/admin`.
2. Check CloudFront allows the new site's address to load the video streams (CORS on the `kith` bucket/distribution).
3. Add `www.kidsinthehouse.com` to the Vercel project, set `NEXT_PUBLIC_SITE_URL` to it and redeploy.
4. Freeze publishing on the old site, re-run the import if content changed (see below), switch DNS to Vercel.
5. Submit `https://www.kidsinthehouse.com/sitemap.xml` in Google Search Console. Switch off the failing
   Authorize.Net renewal job on the old site.

## Refreshing content from a newer Drupal backup
Load the backup into a local MariaDB database named `drupal`, then in this project:
`KITH_IMPORT=1 npx payload run src/import/run.ts` (into an empty Postgres), then
`npx payload run src/import/classify.ts`, `npx payload run src/import/classify2.ts`, `npm run seed:make`.

## Not built yet
- Member sign-up and the paid tier (Stripe) – planned after launch.
- Automatic encoding of newly uploaded videos (S3 upload → MediaConvert → `source/{id}/`): today a new video
  needs its files placed in the bucket by hand and its folder name typed into the video's "videoId" field.
- Newsletter sign-up block (needs the email provider's details).
