/**
 * Deep-link handoff across the auth flow. The auth gate stores the intended
 * destination in the `redirect` search param; OAuth full-page redirects lose
 * that param, so it is also stashed in sessionStorage before leaving.
 */
const STORAGE_KEY = "ping:post-auth-redirect";

/** Only same-origin app paths produced by our own auth gate are honored. */
export function safeAppPath(path: string | null | undefined): string | null {
  if (path && path.startsWith("/") && !path.startsWith("//")) return path;
  return null;
}

export function stashPostAuthRedirect(path: string): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, path);
  } catch {
    // Storage unavailable (private mode etc.) — non-fatal.
  }
}

export function takePostAuthRedirect(): string | null {
  try {
    const value = sessionStorage.getItem(STORAGE_KEY);
    if (value) sessionStorage.removeItem(STORAGE_KEY);
    return value;
  } catch {
    return null;
  }
}
