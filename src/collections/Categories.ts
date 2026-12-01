import type { CollectionConfig } from 'payload'
import { pathField, seoFields, legacyFields, legacyImage, openRead } from '../fields/common'
import { revalidateDoc } from '../hooks/revalidate'

export const Categories: CollectionConfig = {
  slug: 'categories',
  labels: { singular: 'Topic', plural: 'Topics' },
  admin: { useAsTitle: 'name', defaultColumns: ['name', 'path', 'level'], group: 'Library' },
  access: openRead,
  hooks: { afterChange: [revalidateDoc] },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'shortName', type: 'text' },
    pathField(),
    { name: 'parent', type: 'relationship', relationTo: 'categories', index: true },
    { name: 'level', type: 'number', index: true, admin: { description: '0 = age group, 1 = topic, 2 = subtopic' } },
    { name: 'weight', type: 'number', defaultValue: 0, index: true },
    { name: 'descriptionHtml', type: 'code', label: 'Intro (HTML)', admin: { language: 'html' } },
    legacyImage('image', 'Header image'),
    legacyImage('icon', undefined, true),
    { name: 'imageUpload', type: 'upload', relationTo: 'media' },
    { name: 'cta', type: 'text' },
    { name: 'featuredVideos', type: 'relationship', relationTo: 'videos', hasMany: true },
    { name: 'featuredPlaylist', type: 'relationship', relationTo: 'playlists' },
    { name: 'hotLinks', type: 'array', fields: [{ name: 'title', type: 'text' }, { name: 'url', type: 'text' }] },
    seoFields,
    ...legacyFields('legacyTid'),
  ],
}
