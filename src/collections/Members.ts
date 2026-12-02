import type { CollectionConfig } from 'payload'
import { isAdmin, isStaff } from './Users'
import { hideFromContributors } from '../fields/common'
import { hashPassword } from '../lib/member-auth'

/**
 * People who sign up on the site: parents, experts, educators, contributors. Not staff accounts (those are Users).
 * Members sign up and sign in through the site's own pages (/join, /login); nothing here is readable by the public.
 */
export const Members: CollectionConfig = {
  slug: 'members',
  admin: { useAsTitle: 'email', group: 'Members', defaultColumns: ['email', 'name', 'role', 'plan', 'createdAt'], hidden: hideFromContributors },
  access: { read: isStaff, create: isAdmin, update: isAdmin, delete: isAdmin },
  hooks: {
    beforeChange: [async ({ data }) => {
      // an administrator can set a new password for a member; it is stored hashed and the box is emptied
      if (data?.newPassword) { data.passwordHash = await hashPassword(String(data.newPassword)); }
      if (data) data.newPassword = null
      if (data?.email) data.email = String(data.email).trim().toLowerCase()
      return data
    }],
  },
  fields: [
    { name: 'email', type: 'text', required: true, unique: true, index: true },
    { name: 'name', type: 'text', required: true },
    { name: 'role', type: 'select', required: true, defaultValue: 'parent', label: 'I am a', options: [{ label: 'Parent', value: 'parent' }, { label: 'Expert', value: 'expert' }, { label: 'Educator', value: 'educator' }, { label: 'Contributor', value: 'contributor' }] },
    { name: 'expecting', type: 'checkbox', defaultValue: false, label: 'Expecting a baby' },
    { name: 'kidsCount', type: 'number', min: 0, max: 20, label: 'Number of children' },
    { name: 'kidsAges', type: 'number', hasMany: true, min: 0, max: 30, label: 'Ages of the children', admin: { description: 'One number per child, in years.' } },
    { name: 'interests', type: 'relationship', relationTo: 'categories', hasMany: true, admin: { description: 'Topics chosen at sign-up; used for recommendations.' } },
    { name: 'plan', type: 'select', required: true, defaultValue: 'free', options: [{ label: 'Free (with ads)', value: 'free' }, { label: 'Premium ($5 a month)', value: 'premium' }, { label: 'Premium+ ($20 a month)', value: 'premium_plus' }] },
    { name: 'planStatus', type: 'text', label: 'Subscription state', admin: { readOnly: true, description: 'From Stripe: active, past_due, canceled... Empty for free members.' } },
    { name: 'stripeCustomerId', type: 'text', index: true, admin: { readOnly: true, position: 'sidebar' } },
    { name: 'stripeSubscriptionId', type: 'text', admin: { readOnly: true, position: 'sidebar' } },
    { name: 'stripeEventAt', type: 'number', admin: { hidden: true } },
    { name: 'notes', type: 'textarea', admin: { description: 'Interests and topics noted by the AI agent. Conversations themselves are not stored.' } },
    { name: 'lastLoginAt', type: 'date', admin: { readOnly: true, position: 'sidebar' } },
    { name: 'newPassword', type: 'text', label: 'Set a new password', admin: { position: 'sidebar', description: 'Type a new password for this member and save. It is stored encrypted and this box is emptied.' } },
    // never sent out by the API (hidden), not even to staff
    { name: 'passwordHash', type: 'text', hidden: true },
  ],
}
