import type { CollectionConfig } from 'payload'
import { revalidateDoc, revalidateDeleted } from '../hooks/revalidate'
import { pathField, seoFields, legacyFields, openRead, autoPath, slugify, hideFromContributors } from '../fields/common'

export const ExpertCategories: CollectionConfig = {
  slug: 'expert-categories',
  labels: { singular: 'Expert category', plural: 'Expert categories' },
  admin: { useAsTitle: 'name', defaultColumns: ['name', 'path'], group: 'Library', hidden: hideFromContributors },
  access: openRead,
  hooks: { afterChange: [revalidateDoc], afterDelete: [revalidateDeleted], beforeValidate: [autoPath('expert-categories', (d) => (d.name ? `experts/${slugify(d.name)}` : undefined))] },
  fields: [
    { name: 'name', type: 'text', required: true },
    pathField(),
    { name: 'parent', type: 'relationship', relationTo: 'expert-categories', index: true },
    { name: 'weight', type: 'number', defaultValue: 0 },
    { name: 'descriptionHtml', type: 'code', admin: { language: 'html' } },
    seoFields,
    ...legacyFields('legacyTid'),
  ],
}
