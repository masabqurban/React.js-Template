import { apiBaseUrl } from "@/config/env";

import { isApiError } from "./api-error";
import { createHttpClient } from "./http-client";
import { dataEnvelope, tokensSchema } from "./schemas";
import { tokenStore } from "./token-store";

let authEpoch = 0;
let refreshInFlight: Promise<boolean> | null = null;
const authFailureListeners = new Set<() => void>();

function isAuthRejection(error: unknown) {
  return isApiError(error) && (error.status === 401 || error.status === 403);
}

function notifyAuthFailure() {
  authFailureListeners.forEach((listener) => {
    listener();
  });
}

/** Monotonic counter incremented whenever the auth session is explicitly replaced or cleared. */
export function getAuthEpoch() {
  return authEpoch;
}

/** Invalidates any in-flight refresh or hydration from an earlier session generation. */
export function invalidateAuthSession() {
  authEpoch += 1;
  refreshInFlight = null;
}

/** Subscribes to terminal auth failures (401/403 on refresh, or missing refresh token). */
export function onAuthFailure(listener: () => void) {
  authFailureListeners.add(listener);
  return () => {
    authFailureListeners.delete(listener);
  };
}

/**
 * Exchanges the refresh token for new tokens. Single-flight: when several
 * requests hit a 401 at once, they all wait on one refresh call instead of
 * racing (and invalidating each other's refresh tokens).
 *
 * Transient errors (network/timeout/5xx) preserve existing tokens so a brief
 * outage doesn't log the user out; only explicit 401/403 rejections (or a
 * missing refresh token) clear tokens and trigger auth failure listeners.
 */
export function refreshSession(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;

  const epoch = authEpoch;
  const promise = (async () => {
    const refreshToken = tokenStore.getRefresh();
    if (!refreshToken) {
      if (epoch === authEpoch) {
        tokenStore.clear();
        notifyAuthFailure();
      }
      return false;
    }

    try {
      // A separate client without onUnauthorized, so a failing refresh can't recurse.
      const { data } = await publicApi.post("/auth/refresh", {
        schema: dataEnvelope(tokensSchema),
        body: { refreshToken },
      });
      if (epoch !== authEpoch) return false;
      tokenStore.setTokens(data);
      return true;
    } catch (error) {
      if (epoch !== authEpoch) return false;
      if (isAuthRejection(error)) {
        tokenStore.clear();
        notifyAuthFailure();
      }
      return false;
    }
  })().finally(() => {
    if (refreshInFlight === promise) {
      refreshInFlight = null;
    }
  });

  refreshInFlight = promise;
  return promise;
}

/** Unauthenticated client (no Authorization header or 401 refresh retry) for login, logout, and refresh. */
export const publicApi = createHttpClient({ baseUrl: apiBaseUrl });

/** The single client every feature uses to call the API. */
export const api = createHttpClient({
  baseUrl: apiBaseUrl,
  getHeaders: (): Record<string, string> => {
    const token = tokenStore.getAccess();
    return token ? { Authorization: `Bearer ${token}` } : {};
  },
  onUnauthorized: refreshSession,
});
