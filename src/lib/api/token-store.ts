import type { Tokens } from "./schemas";

/**
 * The access token lives in memory only (never localStorage), so an XSS bug
 * can't read a long-lived credential from storage. The refresh token is kept
 * in sessionStorage: scoped to the tab and cleared when it closes, so a page
 * reload can restore the session.
 *
 * Duplicate-tab caveat: browsers copy `sessionStorage` when a user duplicates
 * a tab. With single-use rotating refresh tokens on the server, both tabs
 * start with the same refresh token; whichever tab refreshes second triggers
 * reuse detection and revokes the token family (signing out the session).
 *
 * Recommended migration path: move refresh tokens to an API-managed
 * `httpOnly; Secure; SameSite=Lax` cookie (with `credentials: "include"` on
 * auth requests and appropriate CSRF protection), and drop `sessionStorage`
 * from `tokenStore` entirely.
 */
const REFRESH_KEY = "auth:refresh-token";

let accessToken: string | null = null;

function readRefresh(): string | null {
  try {
    return sessionStorage.getItem(REFRESH_KEY);
  } catch {
    return null;
  }
}

function writeRefresh(token: string | null) {
  try {
    if (token) sessionStorage.setItem(REFRESH_KEY, token);
    else sessionStorage.removeItem(REFRESH_KEY);
  } catch {
    // Storage blocked (private mode): the session lasts until reload.
  }
}

export const tokenStore = {
  getAccess: () => accessToken,
  getRefresh: readRefresh,
  setTokens: (tokens: Tokens) => {
    accessToken = tokens.accessToken;
    writeRefresh(tokens.refreshToken);
  },
  clear: () => {
    accessToken = null;
    writeRefresh(null);
  },
};
