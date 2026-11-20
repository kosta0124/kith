import type { CollectionConfig } from 'payload'
import { isStaff, loggedIn } from './Users'

export const Media: CollectionConfig = {
  slug: 'media',
  admin: { group: 'Site' },
  access: { read: () => true, create: loggedIn, update: isStaff, delete: isStaff },
  fields: [{ name: 'alt', type: 'text', required: true, admin: { description: 'Describe the image for people who cannot see it.' } }],
  upload: true,
}
