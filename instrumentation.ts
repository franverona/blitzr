export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs' || process.env.NEXT_PHASE === 'phase-production-build')
    return
  const { siteUsername } = await import('./lib/config')
  let username: string | undefined
  try {
    username = await siteUsername('chesscom')
  } catch (err) {
    // A database error belongs to the first page's error boundary, not server start.
    console.error(err)
    return
  }
  if (!username) return
  // Before the first request: the Today page blocks the event loop long enough to time it out.
  const { fetchPlayerAvatar } = await import('./lib/chesscom/client')
  await fetchPlayerAvatar(username)
}
