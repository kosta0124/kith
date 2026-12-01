import { APIError, type CollectionConfig, type Access, type FieldAccess } from 'payload'
import { createHash } from 'crypto'

/**
 * The first account created becomes the administrator. Until that account exists, anyone who can reach /admin could
 * create it, so the first sign-up also needs the one-time setup code (only its SHA-256 is kept here). Once an
 * administrator exists this check never runs again.
 */
const SETUP_CODE_SHA256 = '688df8dd711ac4070410f1312ca2dd06bf6c0be0ac540b4b0848869730fe3353'

export const isStaff: Access = ({ req }) => ['admin', 'editor'].includes((req.user as any)?.role)
export const isAdmin: Access = ({ req }) => (req.user as any)?.role === 'admin'
export const staffField: FieldAccess = ({ req }) => ['admin', 'editor'].includes((req.user as any)?.role)
export const loggedIn: Access = ({ req }) => Boolean(req.user)

export const Users: CollectionConfig = {
  slug: 'users',
  admin: { useAsTitle: 'email', group: 'Site', defaultColumns: ['email', 'name', 'role'] },
  auth: true,
  access: {
    read: ({ req }) => (['admin', 'editor'].includes((req.user as any)?.role) ? true : req.user ? { id: { equals: req.user.id } } : false),
    create: isAdmin,
    update: ({ req }) => ((req.user as any)?.role === 'admin' ? true : req.user ? { id: { equals: req.user.id } } : false),
    delete: isAdmin,
  },
  hooks: {
    // the very first account becomes the administrator
    beforeChange: [async ({ data, operation, req }) => {
      if (operation === 'create') {
        const n = await req.payload.count({ collection: 'users', req })
        if (n.totalDocs === 0) {
          const given = String((data as any).setupCode || '').trim().toLowerCase()
          if (createHash('sha256').update(given).digest('hex') !== SETUP_CODE_SHA256) throw new APIError('The setup code is missing or wrong. The first administrator account needs the one-time setup code.', 403)
          data.role = 'admin'
        }
      }
      ;(data as any).setupCode = null
      return data
    }],
  },
  fields: [
    // a normal (stored) field so the admin form lets you type in it; the hook above always empties it before saving
    { name: 'setupCode', type: 'text', label: 'Setup code', admin: { description: 'One-time code needed to create the first administrator account.', condition: (_data, _sibling, { user }) => !user } },
    { name: 'name', type: 'text' },
    { name: 'role', type: 'select', required: true, defaultValue: 'contributor', saveToJWT: true,
      options: [{ label: 'Administrator', value: 'admin' }, { label: 'Editor', value: 'editor' }, { label: 'Contributor (agency or guest author)', value: 'contributor' }],
      access: { update: ({ req }) => (req.user as any)?.role === 'admin' },
      admin: { description: 'Contributors can write and edit their own blog posts as drafts. Editors and administrators publish.' } },
    { name: 'author', type: 'relationship', relationTo: 'authors', admin: { description: 'Byline used for this person’s blog posts.' } },
  ],
}
