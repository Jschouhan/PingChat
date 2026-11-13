# Supabase authentication setup

The app uses one browser Supabase client with persisted sessions and PKCE. The client returns OAuth and email links to `/auth`; password recovery returns to `/reset-password`. Google and GitHub must use Supabase as their OAuth callback intermediary.

## Supabase URL Configuration

In **Authentication → URL Configuration**, set:

- **Site URL:** `https://myping-psi.vercel.app`
- **Redirect URLs:**
  - `https://myping-psi.vercel.app/auth`
  - `https://myping-psi.vercel.app/reset-password`
  - `http://localhost:2548/**`
  - For previews, add a narrowly scoped Vercel glob such as `https://*-<your-team-slug>.vercel.app/**`, or list each preview URL exactly. Replace the placeholder with the actual Vercel team/account slug. Do not allow all `*.vercel.app` origins.

The app's preview policy is stricter than a broad Supabase glob. Set `VITE_AUTH_DEPLOYMENT_ENV=preview` for Vercel Preview builds and `VITE_AUTH_APPROVED_ORIGINS` to comma-separated exact preview origins that should be usable (for example, the stable preview deployment URL). Unapproved or unknown origins fall back to the canonical production origin. Production builds use `https://myping-psi.vercel.app` regardless of the request host. Redeploy after changing Vite environment variables.

Vercel environment values:

- **Production:** `VITE_AUTH_DEPLOYMENT_ENV=production`; no approved-origin list is needed.
- **Preview:** `VITE_AUTH_DEPLOYMENT_ENV=preview` and exact approved origins in `VITE_AUTH_APPROVED_ORIGINS`.
- **Development:** `VITE_AUTH_DEPLOYMENT_ENV=development`; local Vite origin is `http://localhost:2548`.

## OAuth provider settings

In **Authentication → Providers**, enable Google and GitHub and enter each provider's OAuth client ID and secret in the Supabase dashboard. Do not put provider secrets in this repository or any `VITE_` variable. In each provider's developer console, set its authorized callback/redirect URI to the Supabase callback URL shown on that provider's Supabase settings page. For this project that endpoint has the form:

`https://uhcpzauugjeljbsxkbuz.supabase.co/auth/v1/callback`

The provider callback remains the Supabase endpoint; the app URL (`/auth`) is only the post-auth redirect requested from Supabase. Confirm the exact callback displayed by the project dashboard before saving provider settings.

## Verification notes

The browser Supabase client is configured for PKCE. Supabase JS detects the returned authorization code when it initializes on `/auth`, exchanges it for a session, and persists that session. Do not add a second exchange handler to the same page. Check that the app's Vercel environment has the correct Supabase URL and publishable key and that the published build has the expected redirect policy.

Supabase dashboard and third-party OAuth provider settings cannot be changed by this code change. The dashboard steps above remain manual unless separately applied by a project administrator.
