import type { Field, CollectionConfig, Access } from 'payload'

const staff: Access = ({ req }) => ['admin', 'editor'].includes((req.user as any)?.role)
const staffWrite = { create: staff, update: staff, delete: staff }

/** URL path without leading slash, e.g. "baby/sleep/co-sleeping". Unique per collection. */
export const pathField = (description?: string, required = true): Field => ({
  name: 'path',
  type: 'text',
  required,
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
    { name: 'description', type: 'textarea', validate: ((v: any, { data }: any) => (data?.legacyNid || data?._status !== 'published' || !('primaryCategory' in (data || {})) || (v && String(v).trim().length >= 50) ? true : 'Write a search description of at least 50 characters before publishing.')) as any, admin: { description: 'One or two sentences shown under the title in search results. A new blog post or video needs at least 50 characters here before it can be published.' } },
    { name: 'keywords', type: 'text' },
  ],
}

/** True for content carried over from the old site. Fields that only matter there stay off the form of a new document. */
export const isLegacy = (data: any) => Boolean(data?.legacyNid ?? data?.legacyTid ?? data?.legacyUid ?? data?.legacyId)

export const legacyFields = (idName = 'legacyId'): Field[] => [
  { name: idName, type: 'number', index: true, admin: { position: 'sidebar', readOnly: true, description: 'ID in the old Drupal site.', condition: (data) => data?.[idName] != null } },
]

/** Legacy image: path under the old files directory (e.g. "video-thumbnails/abc.jpg"). */
export const legacyImage = (name: string, label?: string, always = false): Field => ({
  name,
  type: 'text',
  label: label ?? name,
  admin: {
    description: 'Path of an image carried over from the old site. Use the upload field for new images.',
    // only shown on content from the old site (or when it holds a value); new documents use the upload field
    ...(always ? {} : { condition: (data: any, sibling: any) => Boolean(sibling?.[name]) || isLegacy(data) }),
  },
})

export const publicRead: CollectionConfig['access'] = {
  ...staffWrite,
  read: ({ req }) => {
    if (req.user) return true
    return { _status: { equals: 'published' } }
  },
}
export const openRead: CollectionConfig['access'] = { ...staffWrite, read: () => true }

export const htmlBody: Field = {
  name: 'bodyHtml',
  type: 'code',
  label: 'Body (HTML carried over from the old site)',
  admin: { language: 'html', description: 'Shown when the rich-text body below is empty.', condition: (data) => Boolean(data?.bodyHtml) || isLegacy(data) },
}
