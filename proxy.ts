import { NextResponse, type NextRequest } from 'next/server'
import {
  authConfig,
  SESSION_COOKIE,
  SESSION_MAX_AGE_S,
  signSession,
  verifyPassword,
  verifySession,
  type AuthConfig,
} from '@/lib/auth'
import { isAllowedHost, isLoopbackHost } from '@/lib/localHost'
import { homeHref, parseSidebarLayout } from '@/lib/sidebar'

const isDev = process.env.NODE_ENV === 'development'

// Injected script would reach every Server Action, so only Next's own (nonced) scripts and what
// they load run; 'wasm-unsafe-eval' is Stockfish. Styles stay inline: react-chessboard sets style
// attributes, which a nonce can't cover. chess.com's CDN serves avatars and move sounds (fetched,
// to decode them ahead of the first move). No upgrade-insecure-requests: it would send
// http://127.0.0.1's own requests to https.
function contentSecurityPolicy(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    'media-src https://images.chesscomfiles.com',
    "connect-src 'self' https://images.chesscomfiles.com",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    // A framed page could be clicked into deleting a game: its requests carry our own Origin.
    "frame-ancestors 'none'",
  ].join('; ')
}

function redirect(request: NextRequest, path: string): NextResponse {
  return NextResponse.redirect(new URL(path, request.url), 303)
}

// Without a session, an allowed host serves only these: the login page and its assets, and the
// Stockfish build (a public npm file, no user data), so post-deploy can check the deploy has it.
function isPublic(request: NextRequest): boolean {
  const { pathname } = request.nextUrl
  return (
    request.method === 'GET' &&
    !request.headers.has('next-action') &&
    (pathname === '/login' ||
      pathname === '/icon.svg' ||
      pathname.startsWith('/_next/static/') ||
      pathname.startsWith('/stockfish/'))
  )
}

// The proxy handles login and logout itself: a Server Action can't be exempted from the session
// check, since its POST can go to any path with any action's id.
async function login(request: NextRequest, config: AuthConfig): Promise<NextResponse> {
  const password = (await request.formData().catch(() => null))?.get('password')
  if (typeof password !== 'string' || !verifyPassword(password, config)) {
    return redirect(request, '/login?error=1')
  }
  const response = redirect(request, '/')
  response.cookies.set(SESSION_COOKIE, signSession(config.secret), {
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_MAX_AGE_S,
  })
  return response
}

function sameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get('origin')
  try {
    return origin !== null && new URL(origin).host === request.headers.get('host')
  } catch {
    return false
  }
}

/** Null lets the request through; loopback never needs a session. */
async function authGate(request: NextRequest): Promise<NextResponse | null> {
  if (isLoopbackHost(request.headers.get('host'))) return null
  // Fail closed: a deploy missing an auth var is locked, not public.
  const config = authConfig()
  if (!config) return new NextResponse('Forbidden', { status: 403 })

  const { pathname } = request.nextUrl
  const isForm = request.method === 'POST' && !request.headers.has('next-action')
  if (isForm && (pathname === '/login' || pathname === '/logout')) {
    if (!sameOrigin(request)) return new NextResponse('Forbidden', { status: 403 })
    if (pathname === '/login') return login(request, config)
    const response = redirect(request, '/login')
    response.cookies.set(SESSION_COOKIE, '', { secure: true, path: '/', maxAge: 0 })
    return response
  }

  const signedIn = verifySession(request.cookies.get(SESSION_COOKIE)?.value, config.secret)
  if (signedIn) return pathname === '/login' ? redirect(request, '/') : null
  if (isPublic(request)) return null
  // A redirect would reach the action's client as a page it can't use.
  if (request.headers.has('next-action') || request.method !== 'GET') {
    return new NextResponse('Unauthorized', { status: 401 })
  }
  return redirect(request, '/login')
}

// No matcher: the JS chunks name the Server Actions, so they need the check too.
export async function proxy(request: NextRequest) {
  if (!isAllowedHost(request.headers.get('host'))) {
    return new NextResponse('Forbidden', { status: 403 })
  }
  const denied = await authGate(request)
  if (denied) return denied
  // Here, not in a page: a page's redirect() under the root loading.tsx is a client-side one, after
  // the loading skeleton has painted.
  if (request.nextUrl.pathname === '/') {
    const layout = parseSidebarLayout(request.cookies.get('blitzr-sidebar')?.value)
    return NextResponse.redirect(new URL(homeHref(layout), request.url))
  }
  // Next reads the nonce from the request's CSP header and puts it on its scripts.
  const csp = contentSecurityPolicy(btoa(crypto.randomUUID()))
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('Content-Security-Policy', csp)
  const response = NextResponse.next({ request: { headers: requestHeaders } })
  response.headers.set('Content-Security-Policy', csp)
  return response
}
