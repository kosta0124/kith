import type { Field, CollectionConfig } from 'payload'

/** URL path without leading slash, e.g. "baby/sleep/co-sleeping". Unique per collection. */
export const pathField = (description?: string): Field => ({
  name: 'path',
  type: 'text',
  required: true,
  unique: true,
  index: true,
  admin: {
    position: 'sidebar',
    description: description ?? 'Page address without the leading slash. Changing it breaks existing links.',
  },
})

export const seoFields: Field = {
  name: 'seo',
  type: 'group',
  label: 'Search listing',
  fields: [
    { name: 'title', type: 'text', admin: { description: 'Title shown in search results. Leave empty to use the page title.' } },
    { name: 'description', type: 'textarea', admin: { description: 'One or two sentences shown under the title in search results.' } },
    { name: 'keywords', type: 'text' },
  ],
}

export const legacyFields = (idName = 'legacyId'): Field[] => [
  { name: idName, type: 'number', index: true, admin: { position: 'sidebar', readOnly: true, description: 'ID in the old Drupal site.' } },
]

/** Legacy image: path under the old files directory (e.g. "video-thumbnails/abc.jpg"). */
export const legacyImage = (name: string, label?: string): Field => ({
  name,
  type: 'text',
  label: label ?? name,
  admin: { description: 'Path of an image carried over from the old site. Use the upload field for new images.' },
})

export const publicRead: CollectionConfig['access'] = {
  read: ({ req }) => {
    if (req.user) return true
    return { _status: { equals: 'published' } }
  },
}
export const openRead: CollectionConfig['access'] = { read: () => true }

export const htmlBody: Field = {
  name: 'bodyHtml',
  type: 'code',
  label: 'Body (HTML carried over from the old site)',
  admin: { language: 'html', description: 'Shown when the rich-text body below is empty.' },
}
