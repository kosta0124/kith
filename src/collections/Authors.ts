import type { CollectionConfig } from 'payload'
import { pathField, legacyFields, legacyImage, openRead } from '../fields/common'

export const Authors: CollectionConfig = {
  slug: 'authors',
  labels: { singular: 'Blog author', plural: 'Blog authors' },
  admin: { useAsTitle: 'name', defaultColumns: ['name', 'path', 'postCount'], group: 'Blog' },
  access: openRead,
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'slug', type: 'text', required: true, unique: true, index: true, admin: { description: 'Used in post addresses: /blogs/{slug}/{post}' } },
    pathField('Author page address, e.g. blogs/jane-doe'),
    legacyImage('photo'),
    { name: 'photoUpload', type: 'upload', relationTo: 'media' },
    { name: 'bioHtml', type: 'code', admin: { language: 'html' } },
    { name: 'tagline', type: 'text', admin: { description: 'One line under the name, e.g. No-Cry Solution Series Author.' } },
    { name: 'website', type: 'text' },
    { name: 'websiteTitle', type: 'text', admin: { description: 'Text of the website link.' } },
    { name: 'social', type: 'json', admin: { description: 'List of social profile addresses, e.g. ["https://twitter.com/name"].' } },
    { name: 'postCount', type: 'number', defaultValue: 0, admin: { readOnly: true } },
    ...legacyFields('legacyUid'),
  ],
}
