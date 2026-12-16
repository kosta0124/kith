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
import Script from 'next/script'
import Hit from '@/components/Hit'
import Snow from '@/components/Snow'

const GTM = process.env.NEXT_PUBLIC_GTM_ID

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: 'Kids in the House | Parenting tips for all parenting styles', template: '%s | Kids in the House' },
  description: 'The Ultimate Parenting Resource for the modern parent, with 9,000+ videos from 500 experts to help answer all your questions on pregnancy and parenting.',
  openGraph: { siteName: 'Kids in the House', type: 'website' },
  twitter: { card: 'summary_large_image' },
  icons: { icon: '/theme/images/favicon.ico', shortcut: '/theme/images/favicon.ico' },
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main-content">Skip to main content</a>
        <div className="page-top">
          <Header />
          <main id="main-content" className="wrap">{children}</main>
        </div>
        <Footer />
        <Hit />
        <Snow />
        {GTM && <Script id="gtm" strategy="afterInteractive">{`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${GTM}');`}</Script>}
      </body>
    </html>
  )
}
