import type { CollectionConfig } from 'payload'
import { pathField, seoFields, legacyFields, legacyImage, openRead, autoPath, slugify, hideFromContributors } from '../fields/common'
import { revalidateDoc, revalidateDeleted } from '../hooks/revalidate'

export const Playlists: CollectionConfig = {
  slug: 'playlists',
  admin: { useAsTitle: 'title', defaultColumns: ['title', 'path'], group: 'Library', hidden: hideFromContributors },
  access: openRead,
  hooks: { afterChange: [revalidateDoc], afterDelete: [revalidateDeleted], beforeValidate: [autoPath('playlists', (d) => (d.title ? `playlist/${slugify(d.title)}` : undefined))] },
  fields: [
    { name: 'title', type: 'text', required: true },
    pathField(),
    { name: 'descriptionHtml', type: 'code', admin: { language: 'html' } },
    legacyImage('cover', 'Cover (old site)'),
    { name: 'coverUpload', type: 'upload', relationTo: 'media', label: 'Cover' },
    { name: 'videos', type: 'relationship', relationTo: 'videos', hasMany: true },
    { name: 'featured', type: 'checkbox', defaultValue: false, index: true },
    { name: 'publishedAt', type: 'date' },
    seoFields,
    ...legacyFields('legacyNid'),
  ],
}
