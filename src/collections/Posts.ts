import type { CollectionConfig, Field, Where } from 'payload'
import { pathField, seoFields, legacyFields, legacyImage, publicRead, htmlBody, isLegacy, hideFromContributors } from '../fields/common'
import { revalidateDoc, revalidateDeleted } from '../hooks/revalidate'
import { isStaff, loggedIn, staffField } from './Users'

/** Plain text of a rich-text body. */
const richText = (n: any): string => (!n ? '' : typeof n.text === 'string' ? n.text : (n.root?.children || n.children || []).map(richText).join(' '))
const plain = (html: string) => html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&#160;/g, ' ').replace(/\s+/g, ' ').trim()
/** Keeps the automatic excerpt in step with the body. */
const setExcerpt = ({ data }: any) => {
  if (data && (data.bodyHtml !== undefined || data.content !== undefined)) {
    // whole body as plain text: search reads this, whichever of the two body fields was used
    const text = [plain(data.bodyHtml || ''), richText(data.content).replace(/\s+/g, ' ').trim()].filter(Boolean).join(' ')
    data.excerpt = text.slice(0, 320) || null
    data.searchText = text.slice(0, 200000) || null
  }
  return data
}
/** On Vercel pictures can only be uploaded once the S3 bucket is configured; until then a post may be published without one. */
const uploadsOff = () => Boolean(process.env.VERCEL && !process.env.S3_BUCKET)
const isNew = (data: any) => !data?.legacyNid
const publishing = (data: any) => data?._status === 'published'
const need = (label: string, ok: (v: any, d: any) => boolean) => (value: any, { data }: any) => (!isNew(data) || !publishing(data) || ok(value, data) ? true : `${label} is required before a post can be published.`)

const articleFields: Field[] = [
  // the short form: title, picture, body, topic, search listing. Everything else is under "More options".
  { name: 'title', type: 'text', required: true, index: true },
  legacyImage('image', 'Featured image (old site)'),
  { name: 'imageUpload', type: 'upload', relationTo: 'media', label: 'Featured image', admin: { description: 'Needed before a post can be published (except while image uploads are not yet switched on for the site).' }, validate: need('A featured image', (v, d) => Boolean(v || d?.image) || uploadsOff()) as any },
  htmlBody,
  { name: 'content', type: 'richText', label: 'Body', admin: { description: 'Write or paste the article. Select text to format it or to add a link.' } },
  { name: 'primaryCategory', type: 'relationship', relationTo: 'categories', index: true, label: 'Topic', validate: need('A topic', (v) => Boolean(v)) as any, admin: { description: 'Topic page this post lives on. Needed before a post can be published.' } },
  seoFields,
  { type: 'collapsible', label: 'More options', admin: { initCollapsed: true }, fields: [
    { name: 'author', type: 'relationship', relationTo: 'authors', index: true, admin: { description: 'Leave empty to use your own byline.' } },
    { name: 'otherAuthor', type: 'text', admin: { description: 'Byline to show instead of the author account.' } },
    { name: 'categories', type: 'relationship', relationTo: 'categories', hasMany: true, label: 'More topics' },
    { name: 'summary', type: 'textarea', admin: { description: 'Optional short introduction shown in lists. When empty, the opening of the body is used.' } },
    { name: 'excerpt', type: 'textarea', admin: { readOnly: true, description: 'Filled in automatically from the body each time the post is saved.', condition: (data) => Boolean(data?.excerpt) } },
    { name: 'expert', type: 'relationship', relationTo: 'experts' },
    { name: 'relatedVideos', type: 'relationship', relationTo: 'videos', hasMany: true },
    { name: 'keywords', type: 'text' },
  ] },
  { name: 'searchText', type: 'textarea', admin: { hidden: true } },
  pathField('Page address without the leading slash. Leave empty on a new post: it is created from the author and title.', false),
  { name: 'publishedAt', type: 'date', index: true, admin: { position: 'sidebar', date: { pickerAppearance: 'dayAndTime' } } },
  { name: 'topicSource', type: 'select', options: ['editor', 'imported', 'auto'], admin: { position: 'sidebar', description: 'How the topic was assigned.', condition: (data) => Boolean(data?.topicSource) || isLegacy(data) } },
  { name: 'inSitemap', type: 'checkbox', defaultValue: true, admin: { position: 'sidebar' } },
  { name: 'createdBy', type: 'relationship', relationTo: 'users', admin: { position: 'sidebar', readOnly: true, condition: (data) => Boolean(data?.createdBy) } },
  ...legacyFields('legacyNid'),
]

export const Posts: CollectionConfig = {
  slug: 'posts',
  labels: { singular: 'Blog post', plural: 'Blog posts' },
  admin: { useAsTitle: 'title', defaultColumns: ['title', 'author', 'publishedAt', '_status'], group: 'Blog', components: { beforeListTable: ['/components/admin/ImportArticle#ImportArticle'] } },
  access: {
    ...publicRead,
    // a contributor sees published posts and their own drafts, not other writers' drafts
    read: ({ req }) => (isStaff({ req } as any) ? true : req.user ? ({ or: [{ _status: { equals: 'published' } }, { createdBy: { equals: req.user.id } }] } as Where) : { _status: { equals: 'published' } }),
    create: loggedIn,
    // contributors edit only their own posts, and only editors or administrators can publish
    // (the admin asks this with _status "published" to decide whether to show the Publish button, so contributors
    // only get Save Draft instead of a Publish button that quietly saves a draft)
    update: ({ req, data }) => (isStaff({ req } as any) ? true : !req.user || (data as any)?._status === 'published' ? false : { createdBy: { equals: req.user.id } }),
    delete: isStaff,
  },
  versions: { drafts: { schedulePublish: true }, maxPerDoc: 10 },
  hooks: {
    afterChange: [revalidateDoc], afterDelete: [revalidateDeleted],
    beforeChange: [setExcerpt, ({ data, req, operation, originalDoc }) => {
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
        const base = `blogs/${slug}/${String(data.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90)}`
        // two posts with the same title must not collide: the second becomes ...-2
        let path = base
        for (let n = 2; n < 50; n++) {
          const hit = await req.payload.find({ collection: 'posts', where: { path: { equals: path } }, limit: 1, depth: 0, draft: true, req })
          if (!hit.totalDocs) break
          path = `${base}-${n}`
        }
        data.path = path
      }
      return data
    }],
  },
  fields: [
    // An imported article (Blog posts → Import article) shows its QA report above the form (staff only).
    { name: 'importReportView', type: 'ui', admin: { components: { Field: '/components/admin/ImportReport#ImportReport' }, condition: (data) => Boolean(data?.importReport) } },
    { name: 'importReport', type: 'json', access: { read: staffField, create: staffField, update: staffField }, admin: { hidden: true } },
    ...articleFields,
  ],
}

export const Articles: CollectionConfig = {
  slug: 'articles',
  labels: { singular: 'Article', plural: 'Articles' },
  admin: { useAsTitle: 'title', defaultColumns: ['title', 'path', 'publishedAt', '_status'], group: 'Blog', hidden: hideFromContributors },
  access: publicRead,
  versions: { drafts: true, maxPerDoc: 5 },
  hooks: { afterChange: [revalidateDoc], afterDelete: [revalidateDeleted], beforeChange: [setExcerpt] },
  fields: articleFields,
}
