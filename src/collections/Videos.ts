import type { CollectionConfig } from 'payload'
import { pathField, seoFields, legacyFields, legacyImage, publicRead } from '../fields/common'
import { revalidateDoc } from '../hooks/revalidate'

export const Videos: CollectionConfig = {
  slug: 'videos',
  admin: { useAsTitle: 'title', defaultColumns: ['title', 'expert', 'path', '_status'], group: 'Library' },
  access: publicRead,
  versions: { drafts: true, maxPerDoc: 5 },
  hooks: { afterChange: [revalidateDoc] },
  fields: [
    { name: 'title', type: 'text', required: true, index: true },
    pathField(),
    { name: 'videoId', type: 'text', index: true, admin: { description: 'Folder name of the video in the S3 bucket (source/{id}/index.m3u8).' } },
    { name: 'duration', type: 'number', admin: { description: 'Length in seconds.' } },
    { name: 'expert', type: 'relationship', relationTo: 'experts', index: true },
    { name: 'primaryCategory', type: 'relationship', relationTo: 'categories', index: true },
    { name: 'categories', type: 'relationship', relationTo: 'categories', hasMany: true },
    { name: 'transcript', type: 'textarea' },
    { name: 'keywords', type: 'textarea', admin: { description: 'Comma-separated tags carried over from the old site; used by search.' } },
    legacyImage('thumbnail'),
    { name: 'thumbnailUpload', type: 'upload', relationTo: 'media' },
    { name: 'views', type: 'number', defaultValue: 0, index: true },
    { name: 'likes', type: 'number', defaultValue: 0 },
    { name: 'premium', type: 'checkbox', defaultValue: false },
    { name: 'publishedAt', type: 'date', index: true, admin: { position: 'sidebar' } },
    seoFields,
    ...legacyFields('legacyNid'),
  ],
}
