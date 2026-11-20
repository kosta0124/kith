import type { CollectionConfig, Access, FieldAccess } from 'payload'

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
    beforeChange: [async ({ data, operation, req }) => { if (operation === 'create') { const n = await req.payload.count({ collection: 'users', req }); if (n.totalDocs === 0) data.role = 'admin' } return data }],
  },
  fields: [
    { name: 'name', type: 'text' },
    { name: 'role', type: 'select', required: true, defaultValue: 'contributor', saveToJWT: true,
      options: [{ label: 'Administrator', value: 'admin' }, { label: 'Editor', value: 'editor' }, { label: 'Contributor (agency or guest author)', value: 'contributor' }],
      access: { update: ({ req }) => (req.user as any)?.role === 'admin' },
      admin: { description: 'Contributors can write and edit their own blog posts as drafts. Editors and administrators publish.' } },
    { name: 'author', type: 'relationship', relationTo: 'authors', admin: { description: 'Byline used for this person’s blog posts.' } },
  ],
}
