import { redirect } from 'next/navigation'
import { getSettings } from '@/lib/settingsServer'
import { homeHref } from '@/lib/sidebar'

// Not a page: its redirect() under loading.tsx would be a client-side one, after the loading
// skeleton has painted.
export async function GET() {
  redirect(homeHref((await getSettings()).sidebar))
}
