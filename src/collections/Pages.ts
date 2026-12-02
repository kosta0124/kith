import type { CollectionConfig } from 'payload'
import { pathField, seoFields, legacyFields, legacyImage, publicRead, htmlBody, autoPath, slugify, hideFromContributors } from '../fields/common'
import { revalidateDoc, revalidateDeleted } from '../hooks/revalidate'

export const Pages: CollectionConfig = {
  slug: 'pages',
  admin: { useAsTitle: 'title', defaultColumns: ['title', 'kind', 'path', '_status'], group: 'Site', hidden: hideFromContributors },
  access: publicRead,
  versions: { drafts: true, maxPerDoc: 5 },
  // a new page gets its address from its kind and title: cartoon/{title}, press/{title}, top-products/{title}...
  hooks: { afterChange: [revalidateDoc], afterDelete: [revalidateDeleted], beforeValidate: [autoPath('pages', (d) => {
    if (!d.title) return undefined
    const prefix = ({ cartoon: 'cartoon/', press: 'press/', 'top-product': 'top-products/', livetv: 'livetv/' } as Record<string, string>)[d.kind] ?? ''
    return prefix + slugify(d.title)
  })] },
  fields: [
    { name: 'title', type: 'text', required: true },
    pathField(),
    { name: 'kind', type: 'select', required: true, defaultValue: 'page', index: true,
      options: ['page', 'press', 'cartoon', 'top-product', 'landing', 'livetv'] },
    { name: 'publishedAt', type: 'date', index: true },
    legacyImage('image', 'Image (old site)'),
    { name: 'imageUpload', type: 'upload', relationTo: 'media', label: 'Image' },
    htmlBody,
    { name: 'content', type: 'richText' },
    { name: 'extra', type: 'json', admin: { description: 'Type-specific values carried over from the old site.' } },
    seoFields,
    ...legacyFields('legacyNid'),
  ],
}
