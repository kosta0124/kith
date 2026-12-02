import { NextResponse, type NextRequest } from 'next/server'

/** Keeps old-style ?page=N listing addresses working by mapping them to cacheable /page/N paths. */
export function proxy(req: NextRequest) {
  const res = route(req)
  // the preview address must not compete with the real site in search engines
  if ((req.headers.get('host') || '').endsWith('.vercel.app')) res.headers.set('X-Robots-Tag', 'noindex, follow')
  return res
}

function route(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl
  if (/^\/(users?|kith-register|feedback)(\/|$)/.test(pathname)) return NextResponse.redirect(new URL('/', req.url), 301)
  if (/^\/(forum|forums|topic)\/.+/.test(pathname)) return NextResponse.redirect(new URL('/forum', req.url), 301)
  const page = searchParams.get('page')
  if (page && /^\d+$/.test(page) && Number(page) > 0 && pathname !== '/' && !pathname.startsWith('/search')) {
    const url = req.nextUrl.clone()
    url.pathname = `${pathname.replace(/\/$/, '')}/page/${page}`
    url.searchParams.delete('page')
    return NextResponse.rewrite(url)
  }
  return NextResponse.next()
}
export const config = { matcher: ['/((?!api|admin|_next|migrated|theme|video-files|hit$|favicon.ico|sitemap|robots.txt).*)'] }
