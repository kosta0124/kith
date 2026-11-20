import type { CollectionAfterChangeHook } from 'payload'

/** Refresh the cached page for a document after it is saved (skipped during bulk import). */
export const revalidateDoc: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  if (req.context?.skipRevalidate || process.env.KITH_IMPORT === '1') return doc
  try {
    const { revalidatePath, revalidateTag } = await import('next/cache')
    for (const p of new Set([doc?.path, previousDoc?.path].filter(Boolean))) revalidatePath('/' + p)
    revalidateTag('listings', 'max')
  } catch {
    // not running inside Next (CLI scripts)
  }
  return doc
}
