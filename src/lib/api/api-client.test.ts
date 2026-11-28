import { http, HttpResponse } from "msw";
import { z } from "zod";

import { server } from "@/mocks/node";

import {
  invalidateAuthSession,
  onAuthFailure,
  publicApi,
  refreshSession,
} from "./api-client";
import { tokenStore } from "./token-store";

const BASE = "http://localhost/api/v1";

function createGate() {
  let resolve!: () => void;
  const promise = new Promise<void>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe("refreshSession", () => {
  afterEach(() => {
    invalidateAuthSession();
    tokenStore.clear();
  });

  it("clears tokens and notifies onAuthFailure when no refresh token exists", async () => {
    tokenStore.setTokens({ accessToken: "stale-access", refreshToken: "" });
    const failureListener = vi.fn();
    const unsubscribe = onAuthFailure(failureListener);

    try {
      await expect(refreshSession()).resolves.toBe(false);
      expect(tokenStore.getAccess()).toBeNull();
      expect(tokenStore.getRefresh()).toBeNull();
      expect(failureListener).toHaveBeenCalledTimes(1);
    } finally {
      unsubscribe();
    }
  });

  it.each([401, 403])(
    "clears tokens and notifies onAuthFailure on HTTP %i",
    async (status) => {
      tokenStore.setTokens({
        accessToken: "old-access",
        refreshToken: "old-refresh",
      });
      const failureListener = vi.fn();
      const unsubscribe = onAuthFailure(failureListener);
      server.use(
        http.post(
          `${BASE}/auth/refresh`,
          () => new HttpResponse(null, { status }),
        ),
      );

      try {
        await expect(refreshSession()).resolves.toBe(false);
        expect(tokenStore.getAccess()).toBeNull();
        expect(tokenStore.getRefresh()).toBeNull();
        expect(failureListener).toHaveBeenCalledTimes(1);
      } finally {
        unsubscribe();
      }
    },
  );

  it("preserves tokens and does not fire onAuthFailure on 5xx errors", async () => {
    tokenStore.setTokens({
      accessToken: "keep-access",
      refreshToken: "keep-refresh",
    });
    const failureListener = vi.fn();
    const unsubscribe = onAuthFailure(failureListener);
    server.use(
      http.post(
        `${BASE}/auth/refresh`,
        () => new HttpResponse(null, { status: 503 }),
      ),
    );

    try {
      await expect(refreshSession()).resolves.toBe(false);
      expect(tokenStore.getAccess()).toBe("keep-access");
      expect(tokenStore.getRefresh()).toBe("keep-refresh");
      expect(failureListener).not.toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  });

  it("preserves tokens and does not fire onAuthFailure on network errors", async () => {
    tokenStore.setTokens({
      accessToken: "keep-access",
      refreshToken: "keep-refresh",
    });
    const failureListener = vi.fn();
    const unsubscribe = onAuthFailure(failureListener);
    server.use(http.post(`${BASE}/auth/refresh`, () => HttpResponse.error()));

    try {
      await expect(refreshSession()).resolves.toBe(false);
      expect(tokenStore.getAccess()).toBe("keep-access");
      expect(tokenStore.getRefresh()).toBe("keep-refresh");
      expect(failureListener).not.toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  });

  it("ignores stale in-flight refresh success after invalidateAuthSession", async () => {
    tokenStore.setTokens({
      accessToken: "old-access",
      refreshToken: "old-refresh",
    });
    const gate = createGate();
    server.use(
      http.post(`${BASE}/auth/refresh`, async () => {
        await gate.promise;
        return HttpResponse.json({
          data: { accessToken: "resurrected", refreshToken: "resurrected-ref" },
        });
      }),
    );

    const pending = refreshSession();
    invalidateAuthSession();
    tokenStore.clear();
    gate.resolve();

    await expect(pending).resolves.toBe(false);
    expect(tokenStore.getAccess()).toBeNull();
    expect(tokenStore.getRefresh()).toBeNull();
  });

  it("ignores stale in-flight 401 failure after session replacement", async () => {
    tokenStore.setTokens({
      accessToken: "old-access",
      refreshToken: "old-refresh",
    });
    const failureListener = vi.fn();
    const unsubscribe = onAuthFailure(failureListener);
    const gate = createGate();
    server.use(
      http.post(`${BASE}/auth/refresh`, async () => {
        await gate.promise;
        return new HttpResponse(null, { status: 401 });
      }),
    );

    try {
      const pending = refreshSession();
      invalidateAuthSession();
      tokenStore.setTokens({
        accessToken: "new-access",
        refreshToken: "new-refresh",
      });
      gate.resolve();

      await expect(pending).resolves.toBe(false);
      expect(tokenStore.getAccess()).toBe("new-access");
      expect(tokenStore.getRefresh()).toBe("new-refresh");
      expect(failureListener).not.toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  });
});

describe("publicApi", () => {
  afterEach(() => {
    invalidateAuthSession();
    tokenStore.clear();
  });

  it("does not call /auth/refresh or retry on 401", async () => {
    tokenStore.setTokens({
      accessToken: "stale-access",
      refreshToken: "stale-refresh",
    });
    let endpointCalls = 0;
    let refreshCalls = 0;
    const failureListener = vi.fn();
    const unsubscribe = onAuthFailure(failureListener);

    server.use(
      http.post(`${BASE}/auth/login`, () => {
        endpointCalls += 1;
        return HttpResponse.json(
          {
            error: {
              code: "INVALID_CREDENTIALS",
              message: "Incorrect email or password.",
            },
          },
          { status: 401 },
        );
      }),
      http.post(`${BASE}/auth/refresh`, () => {
        refreshCalls += 1;
        return HttpResponse.json({
          data: { accessToken: "new-access", refreshToken: "new-refresh" },
        });
      }),
    );

    try {
      await expect(
        publicApi.post("/auth/login", {
          schema: z.object({ ok: z.boolean() }),
          body: { email: "demo@example.com", password: "wrong" },
        }),
      ).rejects.toMatchObject({
        status: 401,
        code: "INVALID_CREDENTIALS",
      });
      expect(endpointCalls).toBe(1);
      expect(refreshCalls).toBe(0);
      expect(failureListener).not.toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  });
});
