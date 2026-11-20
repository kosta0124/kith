import type { CollectionConfig, Field } from 'payload'
import { pathField, seoFields, legacyFields, legacyImage, publicRead, htmlBody } from '../fields/common'
import { revalidateDoc } from '../hooks/revalidate'

const articleFields: Field[] = [
  { name: 'title', type: 'text', required: true, index: true },
  pathField(),
  { name: 'author', type: 'relationship', relationTo: 'authors', index: true },
  { name: 'otherAuthor', type: 'text', admin: { description: 'Byline to show instead of the author account.' } },
  { name: 'publishedAt', type: 'date', index: true, admin: { position: 'sidebar', date: { pickerAppearance: 'dayAndTime' } } },
  { name: 'primaryCategory', type: 'relationship', relationTo: 'categories', index: true, admin: { description: 'Topic page this post lives on. Required for new posts.' } },
  { name: 'categories', type: 'relationship', relationTo: 'categories', hasMany: true },
  { name: 'topicSource', type: 'select', options: ['editor', 'imported', 'auto'], admin: { position: 'sidebar', description: 'How the topic was assigned.' } },
  legacyImage('image', 'Featured image (old site)'),
  { name: 'imageUpload', type: 'upload', relationTo: 'media', label: 'Featured image' },
  { name: 'summary', type: 'textarea' },
  htmlBody,
  { name: 'content', type: 'richText', label: 'Body' },
  { name: 'expert', type: 'relationship', relationTo: 'experts' },
  { name: 'relatedVideos', type: 'relationship', relationTo: 'videos', hasMany: true },
  { name: 'keywords', type: 'text' },
  { name: 'inSitemap', type: 'checkbox', defaultValue: true, admin: { position: 'sidebar' } },
  seoFields,
  ...legacyFields('legacyNid'),
]

export const Posts: CollectionConfig = {
  slug: 'posts',
  labels: { singular: 'Blog post', plural: 'Blog posts' },
  admin: { useAsTitle: 'title', defaultColumns: ['title', 'author', 'publishedAt', '_status'], group: 'Blog' },
  access: publicRead,
  versions: { drafts: { schedulePublish: true }, maxPerDoc: 10 },
  hooks: { afterChange: [revalidateDoc] },
  fields: articleFields,
}

export const Articles: CollectionConfig = {
  slug: 'articles',
  labels: { singular: 'Article', plural: 'Articles' },
  admin: { useAsTitle: 'title', defaultColumns: ['title', 'path', 'publishedAt', '_status'], group: 'Blog' },
  access: publicRead,
  versions: { drafts: true, maxPerDoc: 5 },
  hooks: { afterChange: [revalidateDoc] },
  fields: articleFields,
}
