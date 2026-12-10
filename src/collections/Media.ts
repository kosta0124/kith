import { readFile, writeFile } from 'node:fs/promises'
import { APIError, type CollectionConfig } from 'payload'
import sharp from 'sharp'
import { isStaff, loggedIn } from './Users'

export const Media: CollectionConfig = {
  slug: 'media',
  admin: { group: 'Site' },
  access: { read: () => true, create: loggedIn, update: isStaff, delete: isStaff },
  hooks: {
    // no alt text typed: make one from the file name ("first-safe-phone_for-kids.jpg" -> "First safe phone for kids")
    beforeValidate: [({ data, req }) => {
      if (data && !String(data.alt || '').trim()) {
        const name = String(req.file?.name || data.filename || '').replace(/\.[a-z0-9]+$/i, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim()
        if (name) data.alt = name.charAt(0).toUpperCase() + name.slice(1)
      }
      return data
    }],
    // On Vercel files cannot be kept on the server's own disk. Until the S3 upload bucket is configured, say so
    // plainly instead of failing with a technical error.
    beforeOperation: [async ({ operation, args, req }) => {
      if (operation === 'create' && process.env.VERCEL && !process.env.S3_BUCKET) throw new APIError('Image uploads are not switched on yet: the S3 upload bucket has not been set up for this site.', 503, undefined, true)
      // pictures are saved as JPEG, which has no transparency: put see-through pictures (logos) on white first
      const f = req.file as any
      if (f && /^image\/(png|webp|gif|avif|tiff)/.test(String(f.mimetype))) {
        try {
          const src = f.tempFilePath ? await readFile(f.tempFilePath) : f.data
          const meta = await sharp(src).metadata()
          if (meta.hasAlpha && !((meta.pages || 1) > 1)) {
            const flat = await sharp(src).flatten({ background: '#ffffff' }).png().toBuffer()
            if (f.tempFilePath) await writeFile(f.tempFilePath, flat); else f.data = flat
            f.size = flat.length
          }
        } catch { /* not a picture sharp can read: leave it as it is */ }
      }
      return args
    }],
  },
  fields: [{ name: 'alt', type: 'text', admin: { description: 'Describe the picture for people who cannot see it. Left empty, it is made from the file name.' } }],
  // Pictures are made web-ready on upload: at most 1200 pixels wide (the size search engines and social sites use
  // for a post's picture), saved as a JPEG of about 100-250 KB. Smaller pictures are not enlarged.
  upload: {
    mimeTypes: ['image/*'],
    resizeOptions: { width: 1200, withoutEnlargement: true },
    formatOptions: { format: 'jpeg', options: { quality: 82, mozjpeg: true } },
  },
}
