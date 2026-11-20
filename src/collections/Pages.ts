import type { CollectionConfig } from 'payload'
import { pathField, seoFields, legacyFields, legacyImage, publicRead, htmlBody } from '../fields/common'
import { revalidateDoc } from '../hooks/revalidate'

export const Pages: CollectionConfig = {
  slug: 'pages',
  admin: { useAsTitle: 'title', defaultColumns: ['title', 'kind', 'path', '_status'], group: 'Site' },
  access: publicRead,
  versions: { drafts: true, maxPerDoc: 5 },
  hooks: { afterChange: [revalidateDoc] },
  fields: [
    { name: 'title', type: 'text', required: true },
    pathField(),
    { name: 'kind', type: 'select', required: true, defaultValue: 'page', index: true,
      options: ['page', 'press', 'cartoon', 'top-product', 'landing', 'livetv'] },
    { name: 'publishedAt', type: 'date', index: true },
    legacyImage('image'),
    { name: 'imageUpload', type: 'upload', relationTo: 'media' },
    htmlBody,
    { name: 'content', type: 'richText' },
    { name: 'extra', type: 'json', admin: { description: 'Type-specific values carried over from the old site.' } },
    seoFields,
    ...legacyFields('legacyNid'),
  ],
}
