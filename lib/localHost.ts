const LOOPBACK_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]'])

function hostname(host: string | null): string | null {
  if (!host) return null
  try {
    return new URL(`http://${host}`).hostname
  } catch {
    return null
  }
}

/**
 * Whether a request's Host header names this machine. Binding to 127.0.0.1 keeps the
 * network out, but a site whose DNS is rebound to 127.0.0.1 still reaches the server
 * with its own name as Host (and a matching Origin, so Next's CSRF check passes).
 */
export function isLoopbackHost(host: string | null): boolean {
  const name = hostname(host)
  return name !== null && LOOPBACK_HOSTNAMES.has(name)
}

/** `BLITZR_ALLOWED_HOSTS`: hostnames (no port) served besides loopback, each behind the login. */
export function allowedHosts(env: Record<string, string | undefined> = process.env): Set<string> {
  return new Set(
    (env.BLITZR_ALLOWED_HOSTS ?? '')
      .split(',')
      .map((h) => hostname(h.trim()))
      .filter((h): h is string => h !== null && !LOOPBACK_HOSTNAMES.has(h)),
  )
}

export function isAllowedHost(
  host: string | null,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const name = hostname(host)
  return name !== null && (LOOPBACK_HOSTNAMES.has(name) || allowedHosts(env).has(name))
}
