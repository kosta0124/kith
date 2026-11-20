import type { CollectionConfig, Field } from 'payload'
import { pathField, seoFields, legacyFields, legacyImage, publicRead, htmlBody } from '../fields/common'
import { revalidateDoc } from '../hooks/revalidate'
import { isStaff, loggedIn } from './Users'

const isNew = (data: any) => !data?.legacyNid
const publishing = (data: any) => data?._status === 'published'
const need = (label: string, ok: (v: any, d: any) => boolean) => (value: any, { data }: any) => (!isNew(data) || !publishing(data) || ok(value, data) ? true : `${label} is required before a post can be published.`)

const articleFields: Field[] = [
  { name: 'title', type: 'text', required: true, index: true },
  pathField('Page address without the leading slash. Leave empty on a new post: it is created from the author and title.', false),
  { name: 'author', type: 'relationship', relationTo: 'authors', index: true },
  { name: 'otherAuthor', type: 'text', admin: { description: 'Byline to show instead of the author account.' } },
  { name: 'publishedAt', type: 'date', index: true, admin: { position: 'sidebar', date: { pickerAppearance: 'dayAndTime' } } },
  { name: 'primaryCategory', type: 'relationship', relationTo: 'categories', index: true, validate: need('A topic', (v) => Boolean(v)) as any, admin: { description: 'Topic page this post lives on. Required for new posts.' } },
  { name: 'categories', type: 'relationship', relationTo: 'categories', hasMany: true },
  { name: 'topicSource', type: 'select', options: ['editor', 'imported', 'auto'], admin: { position: 'sidebar', description: 'How the topic was assigned.' } },
  legacyImage('image', 'Featured image (old site)'),
  { name: 'imageUpload', type: 'upload', relationTo: 'media', label: 'Featured image', validate: need('A featured image', (v, d) => Boolean(v || d?.image)) as any },
  { name: 'summary', type: 'textarea' },
  htmlBody,
  { name: 'content', type: 'richText', label: 'Body' },
  { name: 'expert', type: 'relationship', relationTo: 'experts' },
  { name: 'relatedVideos', type: 'relationship', relationTo: 'videos', hasMany: true },
  { name: 'keywords', type: 'text' },
  { name: 'inSitemap', type: 'checkbox', defaultValue: true, admin: { position: 'sidebar' } },
  seoFields,
  { name: 'createdBy', type: 'relationship', relationTo: 'users', admin: { position: 'sidebar', readOnly: true } },
  ...legacyFields('legacyNid'),
]

export const Posts: CollectionConfig = {
  slug: 'posts',
  labels: { singular: 'Blog post', plural: 'Blog posts' },
  admin: { useAsTitle: 'title', defaultColumns: ['title', 'author', 'publishedAt', '_status'], group: 'Blog' },
  access: {
    ...publicRead,
    create: loggedIn,
    // contributors edit only their own posts, and only editors or administrators can publish
    update: ({ req }) => (isStaff({ req } as any) ? true : req.user ? { createdBy: { equals: req.user.id } } : false),
    delete: isStaff,
  },
  versions: { drafts: { schedulePublish: true }, maxPerDoc: 10 },
  hooks: {
    afterChange: [revalidateDoc],
    beforeChange: [({ data, req, operation, originalDoc }) => {
      const staff = ['admin', 'editor'].includes((req.user as any)?.role)
      if (operation === 'create' && req.user) { data.createdBy = req.user.id; if (!data.author && (req.user as any).author) data.author = (req.user as any).author }
      if (req.user && !staff && data._status === 'published' && originalDoc?._status !== 'published') data._status = 'draft'
      if (data._status === 'published' && !data.publishedAt) data.publishedAt = new Date().toISOString()
      return data
    }],
    // new posts get their address from the author and the title: /blogs/{author}/{title}
    beforeValidate: [async ({ data, req, operation }) => {
      if (!data || operation !== 'create') return data
      if (!data.author && (req.user as any)?.author) data.author = typeof (req.user as any).author === 'object' ? (req.user as any).author.id : (req.user as any).author
      if (!data.path && data.title) {
        let slug = 'kidsinthehouse'
        if (data.author) { try { slug = ((await req.payload.findByID({ collection: 'authors', id: data.author, depth: 0, req })) as any).slug || slug } catch { /* keep default */ } }
        data.path = `blogs/${slug}/${String(data.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90)}`
      }
      return data
    }],
  },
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
