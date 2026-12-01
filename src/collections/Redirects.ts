import type { CollectionConfig } from 'payload'
import { openRead, hideFromContributors } from '../fields/common'

export const Redirects: CollectionConfig = {
  slug: 'redirects',
  admin: { useAsTitle: 'from', defaultColumns: ['from', 'to'], group: 'Site', hidden: hideFromContributors },
  access: openRead,
  fields: [
    { name: 'from', type: 'text', required: true, unique: true, index: true, admin: { description: 'Old address without the leading slash.' } },
    { name: 'to', type: 'text', required: true, admin: { description: 'New address without the leading slash, or a full URL.' } },
    { name: 'source', type: 'select', options: ['drupal', 'forum', 'member', 'manual'], defaultValue: 'manual' },
  ],
}
