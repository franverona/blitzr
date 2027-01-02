---
paths:
  - proxy.ts
  - lib/auth.ts
  - lib/session.ts
  - lib/localHost.ts
  - app/login/**
  - vercel.json
  - .github/workflows/post-deploy.yml
  - lib/dates.ts
  - next.config.ts
---

# Hosting, login and request checks

Setup (Vercel project, Turso, env vars, domain) is in README "Hosting".

- `proxy.ts`: 403 unless `Host` is loopback or in `BLITZR_ALLOWED_HOSTS`; the login for the
  latter; per-request CSP nonce; redirects `/` to the first sidebar section shown (`homeHref()`),
  since a page's `redirect()` under the root `loading.tsx` would only redirect client-side.
- **Locally** Server Actions have no auth: they rely on both servers binding `127.0.0.1` and on
  `proxy.ts` rejecting any other `Host` (DNS rebinding sends a matching `Origin`, which Next's
  CSRF check accepts).
- **Hosted (#568):** a `BLITZR_ALLOWED_HOSTS` host needs the `__Host-blitzr-session` cookie
  (`lib/auth.ts`: HMAC-signed expiry, 30 days, `BLITZR_SESSION_SECRET`) on every request but
  `GET /login`, `/_next/static/*`, `/icon.svg`, the web manifest and its icons (`INSTALL_PATHS`:
  browsers fetch them without cookies, so they hold no user data) and the two engine files
  (`ENGINE_PATHS`, so `post-deploy` can check they shipped); else a page redirects to `/login` and anything else (a `Next-Action`
  POST) gets 401. Missing or malformed auth vars refuse every request there
  (fail closed). Login and logout are plain form POSTs **handled in `proxy.ts`**, never Server
  Actions: an action POST can carry any action's id to any path, so none can be exempted. The
  password is checked as SHA-256 against `BLITZR_AUTH_PASSWORD_HASH` (a slow hash would spend
  Vercel's CPU quota on every guess). CI's "Smoke test (hosted)" covers all of it.
  A public path with no file behind it renders the app's 404, so `app/(app)/layout.tsx` checks the
  session again (`hasAccess()`, `lib/session.ts`), as does the root layout before reading settings.
- **No page can be framed** (`X-Frame-Options: DENY`, `frame-ancestors 'none'`): a framed page's
  clicks would reach Server Actions with Blitzr's own `Origin`. `next.config.ts` also sends
  `X-Content-Type-Options: nosniff` and `Referrer-Policy: same-origin` on every path.
- **CSP** is set per request in `proxy.ts`; scripts need its nonce. A new external sound, script or
  font needs adding there; images already allow any `https:`.
- **Slow steps:** hosted, `logSlow()` (`lib/timing.ts`) logs queries (SQL, never its parameters) and
  `/today` and `/drill` steps over 100 ms as `[slow] …`, in Vercel's runtime logs.
- **Time zone:** every local day and shown date goes through `lib/dates.ts` (`localDay()`,
  `startOfDay()`, `formatDate()`, `daysAgo()`...), in `BLITZR_TIME_ZONE` or, unset, the runtime's
  zone. Hosted that's UTC, hence the variable. `next.config.ts` validates it and inlines it, so
  client components format dates on hydration as the server did. Never read a `Date`'s local
  getters (`getDate()`, `setHours()`) for a day or a shown time.
- `app/layout.tsx` holds only `<html>`/`<body>`, fonts and the theme; the app shell is
  `app/(app)/layout.tsx`, over every page but `/login`.
