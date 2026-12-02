import type { CollectionConfig } from 'payload'
import { revalidateDoc, revalidateDeleted } from '../hooks/revalidate'
import { pathField, legacyFields, legacyImage, openRead, autoPath, slugify, hideFromContributors } from '../fields/common'

export const Authors: CollectionConfig = {
  slug: 'authors',
  labels: { singular: 'Blog author', plural: 'Blog authors' },
  admin: { useAsTitle: 'name', defaultColumns: ['name', 'path', 'postCount'], group: 'Blog', hidden: hideFromContributors },
  access: openRead,
  // name -> slug -> address, so a new author only needs a name
  hooks: { afterChange: [revalidateDoc], afterDelete: [revalidateDeleted], beforeValidate: [({ data, originalDoc }) => { if (data && !data.slug && !originalDoc?.slug && data.name) data.slug = slugify(data.name); return data }, autoPath('authors', (d) => (d.slug ? `blogs/${d.slug}` : undefined))] },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'slug', type: 'text', required: true, unique: true, index: true, admin: { description: 'Used in post addresses: /blogs/{slug}/{post}. Leave empty on a new author: it is made from the name.' } },
    pathField('Author page address, e.g. blogs/jane-doe. Leave empty on a new author.'),
    legacyImage('photo', 'Photo (old site)'),
    { name: 'photoUpload', type: 'upload', relationTo: 'media', label: 'Photo' },
    { name: 'bioHtml', type: 'code', admin: { language: 'html' } },
    { name: 'tagline', type: 'text', admin: { description: 'One line under the name, e.g. No-Cry Solution Series Author.' } },
    { name: 'website', type: 'text' },
    { name: 'websiteTitle', type: 'text', admin: { description: 'Text of the website link.' } },
    { name: 'social', type: 'json', admin: { description: 'List of social profile addresses, e.g. ["https://twitter.com/name"].' } },
    { name: 'postCount', type: 'number', defaultValue: 0, admin: { readOnly: true } },
    ...legacyFields('legacyUid'),
  ],
}
