import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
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

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: { baseDir: path.resolve(dirname) },
    meta: { titleSuffix: ' · Kids in the House' },
  },
  collections: [Videos, Experts, Categories, ExpertCategories, Playlists, Posts, Articles, Authors, Pages, Redirects, Media, Users],
  editor: lexicalEditor(),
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
