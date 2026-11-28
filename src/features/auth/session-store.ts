import { useSyncExternalStore } from "react";

import {
  getAuthEpoch,
  invalidateAuthSession,
  isApiError,
  onAuthFailure as registerApiAuthFailure,
  refreshSession,
  tokenStore,
} from "@/lib/api";

import { fetchMe, logout } from "./api/auth.api";
import type { SessionUser } from "./schemas/auth.schema";

/*
 * The session lives outside React, so the router's `beforeLoad` guards can
 * read it synchronously and components subscribe with useSyncExternalStore
 * (no context provider, no re-render of the whole tree on change).
 */
let user: SessionUser | null = null;
let hydrating: Promise<void> | null = null;
const listeners = new Set<() => void>();
const authFailureListeners = new Set<() => void>();

function applyUser(next: SessionUser | null) {
  user = next;
  listeners.forEach((listener) => {
    listener();
  });
}

function setUser(next: SessionUser | null) {
  invalidateAuthSession();
  hydrating = null;
  applyUser(next);
}

registerApiAuthFailure(() => {
  invalidateAuthSession();
  hydrating = null;
  applyUser(null);
  authFailureListeners.forEach((listener) => {
    listener();
  });
});

/**
 * Restores the session after a page reload from the tab-scoped refresh
 * token. Safe to call on every navigation: concurrent callers share one
 * promise and a signed-in session returns immediately.
 */
function hydrate(): Promise<void> {
  if (user || !tokenStore.getRefresh()) return Promise.resolve();
  if (hydrating) return hydrating;

  const epoch = getAuthEpoch();
  const promise = (async () => {
    try {
      const refreshed = await refreshSession();
      if (!refreshed || epoch !== getAuthEpoch()) return;
      const me = await fetchMe();
      if (epoch !== getAuthEpoch()) return;
      applyUser(me);
    } catch (error) {
      if (epoch !== getAuthEpoch()) return;
      if (isApiError(error) && (error.status === 401 || error.status === 403)) {
        tokenStore.clear();
      }
      applyUser(null);
    }
  })().finally(() => {
    if (hydrating === promise) {
      hydrating = null;
    }
  });

  hydrating = promise;
  return promise;
}

export const sessionStore = {
  get: () => user,
  isAuthenticated: () => user !== null,
  hydrate,
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  onAuthFailure: (listener: () => void) => {
    authFailureListeners.add(listener);
    return () => {
      authFailureListeners.delete(listener);
    };
  },
  /** After a successful login, or when the user edits their own profile. */
  setUser,
  async signOut() {
    invalidateAuthSession();
    hydrating = null;
    const refreshToken = tokenStore.getRefresh();
    tokenStore.clear();
    applyUser(null);
    if (refreshToken) {
      // Best effort: the session is already gone locally.
      await logout(refreshToken).catch(() => undefined);
    }
  },
};

export function useSession() {
  return useSyncExternalStore(sessionStore.subscribe, sessionStore.get);
}
