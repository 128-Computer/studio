import './globals.css'
import Fathom from '../components/Fathom'
import Tooltips from '../components/Tooltips'
import {SITE_URL, pageMeta} from '../lib/site'
import {PREPAINT} from '../lib/prepaint'

export const metadata = {
  metadataBase: new URL(SITE_URL),
  ...pageMeta({}),
  applicationName: '128.computer',
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [{media: '(prefers-color-scheme: dark)', color: '#1c1c1e'}, {media: '(prefers-color-scheme: light)', color: '#f6f6f7'}],
}

export default function RootLayout({children}: {children: React.ReactNode}) {
  // suppressHydrationWarning: the inline script adds data attributes to <html>.
  return <html lang="en" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{__html: PREPAINT}}/></head>
    <body>{children}<Tooltips/><Fathom/></body>
  </html>
}
