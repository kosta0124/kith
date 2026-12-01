import NextLink from 'next/link'
import React from 'react'

/**
 * Site link. Same as the framework's link, but it does not fetch the target page until the visitor points at it or
 * taps it. Pages here carry dozens of links (menus, video grids), and fetching them all on every page view would
 * multiply requests to the host for no visible gain.
 */
export default function Link(props: React.ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={false} {...props} />
}
