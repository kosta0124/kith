import { APIError, type CollectionConfig } from 'payload'
import { isStaff, loggedIn } from './Users'

export const Media: CollectionConfig = {
  slug: 'media',
  admin: { group: 'Site' },
  access: { read: () => true, create: loggedIn, update: isStaff, delete: isStaff },
  hooks: {
    // On Vercel files cannot be kept on the server's own disk. Until the S3 upload bucket is configured, say so
    // plainly instead of failing with a technical error.
    beforeOperation: [({ operation, args }) => {
      if (operation === 'create' && process.env.VERCEL && !process.env.S3_BUCKET) throw new APIError('Image uploads are not switched on yet: the S3 upload bucket has not been set up for this site.', 503, undefined, true)
      return args
    }],
  },
  fields: [{ name: 'alt', type: 'text', required: true, admin: { description: 'Describe the image for people who cannot see it.' } }],
  upload: true,
}
