import type { CollectionConfig } from 'payload'
import { pathField, seoFields, legacyFields, legacyImage, publicRead, hideFromContributors } from '../fields/common'
import { revalidateDoc, revalidateDeleted } from '../hooks/revalidate'

export const Videos: CollectionConfig = {
  slug: 'videos',
  admin: { useAsTitle: 'title', defaultColumns: ['title', 'expert', 'path', '_status'], group: 'Library', hidden: hideFromContributors },
  access: publicRead,
  versions: { drafts: true, maxPerDoc: 5 },
  hooks: {
    afterChange: [revalidateDoc], afterDelete: [revalidateDeleted],
    // a new video gets its address from its topic and title (baby/sleep/how-to-...), like the old site did
    beforeValidate: [async ({ data, req, operation, originalDoc }) => {
      if (!data) return data
      const cat = data.primaryCategory ?? (Array.isArray(data.categories) ? data.categories[0] : undefined)
      const catId = cat && typeof cat === 'object' ? (cat as any).id : cat
      if (catId && (!Array.isArray(data.categories) || data.categories.length === 0)) data.categories = [catId]
      // also on a later save: a draft saved without a topic has no address yet
      const hasPath = data.path || (operation === 'update' && data.path === undefined && originalDoc?.path)
      if (!hasPath && (data.title || originalDoc?.title) && catId) {
        let base = ''
        try { base = ((await req.payload.findByID({ collection: 'categories', id: catId, depth: 0, req })) as any).path || '' } catch { /* no topic found */ }
        if (base) {
          const slug = String(data.title || originalDoc?.title).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90)
          let path = `${base}/${slug}`
          for (let n = 2; n < 50; n++) {
            const hit = await req.payload.find({ collection: 'videos', where: { path: { equals: path } }, limit: 1, depth: 0, draft: true, req })
            if (!hit.totalDocs) break
            path = `${base}/${slug}-${n}`
          }
          data.path = path
        }
      }
      return data
    }],
    beforeChange: [({ data }) => { if (data._status === 'published' && !data.publishedAt) data.publishedAt = new Date().toISOString(); return data }],
  },
  fields: [
    { name: 'title', type: 'text', required: true, index: true },
    pathField('Page address without the leading slash. Leave empty on a new video and choose a topic: the address is made from the topic and the title. Changing it later breaks existing links.'),
    // upload control: sends the file to S3 and follows the transcoding and transcript (lib/video-pipeline.ts)
    { name: 'videoUpload', type: 'ui', admin: { components: { Field: '/components/admin/VideoUpload#VideoUpload' } } },
    { name: 'videoId', type: 'text', index: true, admin: { description: 'Folder name of the video in the S3 bucket (source/{id}/index.m3u8). Filled in by the upload above.' } },
    { name: 'duration', type: 'number', admin: { description: 'Length in seconds.' } },
    { name: 'expert', type: 'relationship', relationTo: 'experts', index: true },
    { name: 'primaryCategory', type: 'relationship', relationTo: 'categories', index: true },
    { name: 'categories', type: 'relationship', relationTo: 'categories', hasMany: true },
    { name: 'transcript', type: 'textarea' },
    { name: 'keywords', type: 'textarea', admin: { description: 'Comma-separated tags; used by search.' } },
    legacyImage('thumbnail', 'Thumbnail (old site)'),
    { name: 'thumbnailUpload', type: 'upload', relationTo: 'media', label: 'Thumbnail' },
    { name: 'views', type: 'number', defaultValue: 0, index: true },
    { name: 'likes', type: 'number', defaultValue: 0 },
    { name: 'premium', type: 'checkbox', defaultValue: false },
    { name: 'publishedAt', type: 'date', index: true, admin: { position: 'sidebar' } },
    seoFields,
    ...legacyFields('legacyNid'),
  ],
}
