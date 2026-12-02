'use client'
import { useEffect } from 'react'
import { usePathname } from 'next/navigation'

/** Sends one small "this page was viewed" report per page, and tells the first page of a visit where it came from. */
export const report = (data: Record<string, unknown>) => {
  try {
    const body = JSON.stringify(data)
    if (!(navigator.sendBeacon && navigator.sendBeacon('/hit', body))) fetch('/hit', { method: 'POST', body, keepalive: true }).catch(() => {})
  } catch { /* statistics must never break a page */ }
}

export default function Hit() {
  const pathname = usePathname()
  useEffect(() => {
    const data: Record<string, unknown> = { p: pathname }
    try {
      if (!sessionStorage.getItem('kith-visit')) {
        sessionStorage.setItem('kith-visit', '1')
        data.r = document.referrer ? new URL(document.referrer).hostname : ''
      }
    } catch { /* private mode: count the view without the visit */ }
    report(data)
  }, [pathname])
  return null
}
