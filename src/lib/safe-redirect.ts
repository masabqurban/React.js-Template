const DUMMY_ORIGIN = "http://localhost";

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

/**
 * Only allow same-origin non-login paths after sign-in, so `?redirect=` can't
 * be used to send users to another site (open redirect) or loop on `/login`.
 */
export function safeRedirectPath(
  value: string | undefined,
  fallback = "/",
): string {
  if (
    !value ||
    hasControlChar(value) ||
    value.includes("\\") ||
    !value.startsWith("/") ||
    value.startsWith("//")
  ) {
    return fallback;
  }

  let url: URL;
  try {
    url = new URL(value, DUMMY_ORIGIN);
  } catch {
    return fallback;
  }

  if (url.origin !== DUMMY_ORIGIN) return fallback;
  if (url.pathname === "/login" || url.pathname.startsWith("/login/")) {
    return fallback;
  }

  return `${url.pathname}${url.search}${url.hash}`;
}
