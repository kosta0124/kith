import type { CollectionConfig } from 'payload'
import { pathField, seoFields, legacyFields, openRead } from '../fields/common'

export const ExpertCategories: CollectionConfig = {
  slug: 'expert-categories',
  labels: { singular: 'Expert category', plural: 'Expert categories' },
  admin: { useAsTitle: 'name', defaultColumns: ['name', 'path'], group: 'Library' },
  access: openRead,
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
