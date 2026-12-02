import type { CollectionConfig } from 'payload'
import { pathField, seoFields, legacyFields, legacyImage, openRead, autoPath, slugify, hideFromContributors } from '../fields/common'
import { revalidateDoc, revalidateDeleted } from '../hooks/revalidate'

export const Categories: CollectionConfig = {
  slug: 'categories',
  labels: { singular: 'Topic', plural: 'Topics' },
  admin: { useAsTitle: 'name', defaultColumns: ['name', 'path', 'level'], group: 'Library', hidden: hideFromContributors },
  access: openRead,
  // a new topic sits under its parent: {parent address}/{name}; its level follows the parent
  hooks: { afterChange: [revalidateDoc], afterDelete: [revalidateDeleted], beforeValidate: [autoPath('categories', async (d, req) => {
    if (!d.name) return undefined
    const pid = d.parent && typeof d.parent === 'object' ? d.parent.id : d.parent
    if (!pid) return slugify(d.name)
    try { const par: any = await req.payload.findByID({ collection: 'categories', id: pid, depth: 0, req }); return par?.path ? `${par.path}/${slugify(d.name)}` : undefined } catch { return undefined }
  }), async ({ data, req, operation }) => {
    if (data && operation === 'create' && data.level == null) {
      const pid = data.parent && typeof data.parent === 'object' ? (data.parent as any).id : data.parent
      if (!pid) data.level = 0
      else { try { data.level = (((await req.payload.findByID({ collection: 'categories', id: pid, depth: 0, req })) as any).level ?? 0) + 1 } catch { /* leave empty */ } }
    }
    return data
  }] },
  fields: [
    { name: 'name', type: 'text', required: true },
    { name: 'shortName', type: 'text' },
    pathField(),
    { name: 'parent', type: 'relationship', relationTo: 'categories', index: true },
    { name: 'level', type: 'number', index: true, admin: { description: '0 = age group, 1 = topic, 2 = subtopic. Leave empty on a new topic: it follows the parent.' } },
    { name: 'weight', type: 'number', defaultValue: 0, index: true },
    { name: 'descriptionHtml', type: 'code', label: 'Intro (HTML)', admin: { language: 'html' } },
    legacyImage('image', 'Header image'),
    legacyImage('icon', undefined, true),
    { name: 'imageUpload', type: 'upload', relationTo: 'media' },
    { name: 'cta', type: 'text' },
    { name: 'featuredVideos', type: 'relationship', relationTo: 'videos', hasMany: true },
    { name: 'featuredPlaylist', type: 'relationship', relationTo: 'playlists' },
    { name: 'hotLinks', type: 'array', fields: [{ name: 'title', type: 'text' }, { name: 'url', type: 'text' }] },
    seoFields,
    ...legacyFields('legacyTid'),
  ],
}
