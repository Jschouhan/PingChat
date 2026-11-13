/** Central redirect policy for Supabase email, recovery and OAuth flows. */
const STORAGE_KEY = "ping:post-auth-redirect";
const PRODUCTION_ORIGIN = "https://myping-psi.vercel.app";
const LOCAL_ORIGIN = "http://localhost:2548";

function approvedOrigins(): Set<string> {
  const configured = import.meta.env["VITE_AUTH_APPROVED_ORIGINS"] ?? "";
  return new Set(
    configured
      .split(",")
      .map((origin: string) => {
        try {
          return new URL(origin.trim()).origin;
        } catch {
          return "";
        }
      })
      .filter(Boolean),
  );
}

/** Resolve only a known app origin. Production builds always return the canonical origin. */
export function getAuthOrigin(browserOrigin?: string): string {
  const candidate = browserOrigin ?? (typeof window !== "undefined" ? window.location.origin : "");
  const approved = approvedOrigins();
  if (import.meta.env.PROD) {
    // Preview builds may use their own origin only when the exact origin was
    // explicitly approved at build time. Production and unknown deployments
    // always use the canonical domain.
    if (import.meta.env["VITE_AUTH_DEPLOYMENT_ENV"] === "preview" && candidate) {
      try {
        const origin = new URL(candidate).origin;
        if (approved.has(origin)) return origin;
      } catch {
        // Fall through to canonical production origin.
      }
    }
    return PRODUCTION_ORIGIN;
  }

  if (candidate) {
    try {
      const url = new URL(candidate);
      if (
        (url.protocol === "http:" &&
          ["localhost", "127.0.0.1"].includes(url.hostname) &&
          url.port === "2548") ||
        approved.has(url.origin)
      ) {
        return url.origin;
      }
    } catch {
      // Fall through to a safe local default during development/SSR.
    }
  }
  return LOCAL_ORIGIN;
}

/** Build an auth link using a validated internal path and the selected app origin. */
export function getAuthRedirect(path: "/auth" | "/reset-password" = "/auth"): string {
  return new URL(path, getAuthOrigin()).toString();
}

/** Accept app-relative paths only; reject protocol-relative, backslash and control-character tricks. */
export function safeAppPath(path: string | null | undefined): string | null {
  if (
    !path ||
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("\\") ||
    Array.from(path).some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)
  ) {
    return null;
  }
  try {
    const parsed = new URL(path, PRODUCTION_ORIGIN);
    return parsed.origin === PRODUCTION_ORIGIN
      ? `${parsed.pathname}${parsed.search}${parsed.hash}`
      : null;
  } catch {
    return null;
  }
}

export function stashPostAuthRedirect(path: string): void {
  try {
    const safePath = safeAppPath(path);
    if (safePath) sessionStorage.setItem(STORAGE_KEY, safePath);
  } catch {
    // Storage unavailable (private mode etc.) — non-fatal.
  }
}

export function takePostAuthRedirect(): string | null {
  try {
    const value = sessionStorage.getItem(STORAGE_KEY);
    if (value) sessionStorage.removeItem(STORAGE_KEY);
    return safeAppPath(value);
  } catch {
    return null;
  }
}

/** Safe user-facing classification while preserving useful detail for developers. */
export function authErrorMessage(error: unknown): string {
  const source = error instanceof Error ? error.message : String(error ?? "");
  const message = source.toLowerCase();
  if (/invalid login credentials/.test(message))
    return "Invalid email or password. Confirm your email if you just signed up.";
  if (/email not confirmed|email_not_confirmed/.test(message))
    return "Confirm your email using the link we sent, then sign in.";
  if (/provider.*(disabled|not enabled)|unsupported provider/.test(message))
    return "This sign-in provider is not enabled. Try email sign-in or contact support.";
  if (/access_denied|user denied|cancelled|canceled/.test(message))
    return "Sign-in was cancelled. You can try again when ready.";
  if (/network|fetch failed|failed to fetch/.test(message))
    return "Could not reach the authentication service. Check your connection and try again.";
  if (/code verifier|pkce|auth code|exchange/.test(message))
    return "The sign-in link could not be verified. Restart sign-in and try again.";
  if (/session/.test(message)) return "Your session could not be restored. Please sign in again.";
  return "Authentication could not be completed. Please try again.";
}

export function logAuthError(context: string, error: unknown): void {
  if (import.meta.env.DEV) {
    const source = error instanceof Error ? error.message : String(error ?? "Unknown error");
    console.warn(`[auth] ${context}: ${source}`);
  }
}
