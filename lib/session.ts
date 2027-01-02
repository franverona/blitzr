import { cookies, headers } from 'next/headers'
import { authConfig, SESSION_COOKIE, verifySession } from './auth'
import { isLoopbackHost } from './localHost'

/** Whether this request may see the owner's data: loopback never needs a session. */
export async function hasAccess(): Promise<boolean> {
  if (isLoopbackHost((await headers()).get('host'))) return true
  const config = authConfig()
  return (
    config !== null && verifySession((await cookies()).get(SESSION_COOKIE)?.value, config.secret)
  )
}
