import type { CollectionConfig } from 'payload'
import { pathField, seoFields, legacyFields, legacyImage, openRead } from '../fields/common'
import { revalidateDoc } from '../hooks/revalidate'

export const Experts: CollectionConfig = {
  slug: 'experts',
  admin: { useAsTitle: 'name', defaultColumns: ['name', 'jobTitle', 'path'], group: 'Library' },
  access: openRead,
  hooks: { afterChange: [revalidateDoc] },
  fields: [
    { name: 'name', type: 'text', required: true, index: true },
    { name: 'firstName', type: 'text' },
    { name: 'lastName', type: 'text', index: true },
    { name: 'shortName', type: 'text' },
    { name: 'jobTitle', type: 'text' },
    { name: 'cardTitle', type: 'text', admin: { description: 'Short line under the photo on the experts wall, e.g. Pediatrician<br><i>Raising Baby Green</i>. Only <br>, <i> and <b> are kept. Empty: the job title is used.' } },
    pathField(),
    { name: 'kind', type: 'select', options: ['expert', 'parent'], defaultValue: 'expert' },
    { name: 'hidden', type: 'checkbox', defaultValue: false, index: true },
    legacyImage('photo'),
    { name: 'photoUpload', type: 'upload', relationTo: 'media' },
    { name: 'bioHtml', type: 'code', label: 'Biography (HTML)', admin: { language: 'html' } },
    { name: 'booksHtml', type: 'code', label: 'Books (HTML)', admin: { language: 'html' } },
    { name: 'resourcesHtml', type: 'code', label: 'Resources (HTML)', admin: { language: 'html' } },
    { name: 'links', type: 'array', fields: [{ name: 'title', type: 'text' }, { name: 'url', type: 'text' }] },
    { name: 'categories', type: 'relationship', relationTo: 'expert-categories', hasMany: true },
    { name: 'introVideoId', type: 'text' },
    { name: 'videoCount', type: 'number', defaultValue: 0, admin: { readOnly: true } },
    seoFields,
    ...legacyFields('legacyNid'),
  ],
}
