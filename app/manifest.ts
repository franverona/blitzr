import type { MetadataRoute } from 'next'
import { getLocale } from '@/lib/i18n/locale'
import { getStrings } from '@/lib/i18n/strings'
import { THEME_BACKGROUND } from '@/lib/theme'

// Public without a login (proxy.ts), since browsers fetch it without cookies: no user data here.
export default function manifest(): MetadataRoute.Manifest {
  const { title, description } = getStrings().metadata
  return {
    id: '/',
    name: title,
    short_name: title,
    description,
    lang: getLocale(),
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: THEME_BACKGROUND.dark,
    theme_color: THEME_BACKGROUND.dark,
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
  }
}
