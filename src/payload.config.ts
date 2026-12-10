import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor, FixedToolbarFeature, HeadingFeature, LinkFeature } from '@payloadcms/richtext-lexical'
import { PasteCleanupFeature } from './fields/pasteCleanup'
import path from 'path'
import { buildConfig } from 'payload'
import { fileURLToPath } from 'url'
import sharp from 'sharp'
import { s3Storage } from '@payloadcms/storage-s3'
import { patientPg, poolOptions } from './lib/pg-pool'

import { Users } from './collections/Users'
import { Media } from './collections/Media'
import { Categories } from './collections/Categories'
import { ExpertCategories } from './collections/ExpertCategories'
import { Experts } from './collections/Experts'
import { Authors } from './collections/Authors'
import { Videos } from './collections/Videos'
import { Posts, Articles } from './collections/Posts'
import { Playlists } from './collections/Playlists'
import { Pages } from './collections/Pages'
import { Redirects } from './collections/Redirects'
import { Members } from './collections/Members'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: { baseDir: path.resolve(dirname) },
    meta: { titleSuffix: ' · Kids in the House' },
    // statistics panel above the collection cards on the dashboard
    components: { beforeDashboard: ['/components/admin/Stats#Stats'] },
  },
  collections: [Videos, Experts, Categories, ExpertCategories, Playlists, Posts, Articles, Authors, Pages, Redirects, Media, Users, Members],
  // The body editor: a toolbar that is always visible (bold, italic, headings, lists, quote, link, picture), like
  // a word processor. Headings start at H2 because the title is the page's H1. Links are plain web addresses.
  // Pasted Google Docs and Word text is cleaned on the way in (PasteCleanupFeature).
  editor: lexicalEditor({
    features: ({ defaultFeatures }) => [
      ...defaultFeatures.filter((f) => !['heading', 'link', 'relationship', 'checklist', 'inlineCode', 'subscript', 'superscript', 'indent'].includes(f.key)),
      HeadingFeature({ enabledHeadingSizes: ['h2', 'h3', 'h4'] }),
      LinkFeature({ enabledCollections: [] }),
      FixedToolbarFeature(),
      PasteCleanupFeature(),
    ],
  }),
  secret: process.env.PAYLOAD_SECRET || '',
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  // see lib/pg-pool.ts: few connections per copy of the site, and a refused connection is retried instead of failing the page
  db: postgresAdapter({ pg: patientPg, pool: poolOptions() }),
  sharp,
  // Uploaded images go to S3 when a bucket is configured (required on Vercel, where local disk is not kept).
  // clientUploads sends files from the browser straight to S3, so Vercel's 4.5 MB request limit does not apply.
  plugins: [
    s3Storage({
      enabled: Boolean(process.env.S3_BUCKET),
      clientUploads: true,
      collections: { media: { prefix: 'uploads' } },
      bucket: process.env.S3_BUCKET || 'unset',
      config: { region: process.env.S3_REGION || 'us-west-1', credentials: { accessKeyId: process.env.S3_ACCESS_KEY_ID || '', secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || '' } },
    }),
  ],
})
