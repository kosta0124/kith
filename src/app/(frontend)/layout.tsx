import React from 'react'
import type { Metadata } from 'next'
import '@fontsource/oswald/400.css'
import '@fontsource/oswald/500.css'
import '@fontsource/open-sans/400.css'
import '@fontsource/open-sans/600.css'
import '@fontsource/open-sans/700.css'
import './styles.css'
import { Header, Footer } from '@/components/chrome'
import { SITE } from '@/lib/urls'

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: 'Kids in the House: Expert Parenting & Pregnancy Advice', template: '%s - Kids In The House' },
  description: 'Over 9,000 videos from top parenting experts and parents on pregnancy, babies, toddlers, school-age kids and teens.',
  openGraph: { siteName: 'Kids in the House', type: 'website' },
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main-content">Skip to main content</a>
        <Header />
        <main id="main-content" className="wrap">{children}</main>
        <Footer />
      </body>
    </html>
  )
}
