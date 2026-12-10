import { createServerFeature } from '@payloadcms/richtext-lexical'

// Cleans pasted Google Docs / Word text before it reaches the body editor (see components/admin/PasteCleanup.tsx).
export const PasteCleanupFeature = createServerFeature({
  feature: { ClientFeature: '/components/admin/PasteCleanup#PasteCleanupClient' },
  key: 'pasteCleanup',
})
