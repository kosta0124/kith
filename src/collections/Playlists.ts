import type { CollectionConfig } from 'payload'
import { pathField, seoFields, legacyFields, legacyImage, openRead } from '../fields/common'
import { revalidateDoc } from '../hooks/revalidate'

export const Playlists: CollectionConfig = {
  slug: 'playlists',
  admin: { useAsTitle: 'title', defaultColumns: ['title', 'path'], group: 'Library' },
  access: openRead,
  hooks: { afterChange: [revalidateDoc] },
  fields: [
    { name: 'title', type: 'text', required: true },
    pathField(),
    { name: 'descriptionHtml', type: 'code', admin: { language: 'html' } },
    legacyImage('cover'),
    { name: 'coverUpload', type: 'upload', relationTo: 'media' },
    { name: 'videos', type: 'relationship', relationTo: 'videos', hasMany: true },
    { name: 'featured', type: 'checkbox', defaultValue: false, index: true },
    { name: 'publishedAt', type: 'date' },
    seoFields,
    ...legacyFields('legacyNid'),
  ],
}
