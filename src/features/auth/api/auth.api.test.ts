import { http, HttpResponse } from "msw";

import { invalidateAuthSession, onAuthFailure, tokenStore } from "@/lib/api";
import { server } from "@/mocks/node";

import { login } from "./auth.api";

const BASE = "http://localhost/api/v1";

describe("auth.api", () => {
  afterEach(() => {
    invalidateAuthSession();
    tokenStore.clear();
  });

  it("does not call /auth/refresh or retry POST /auth/login on 401 INVALID_CREDENTIALS", async () => {
    tokenStore.setTokens({
      accessToken: "stale-access",
      refreshToken: "stale-refresh",
    });
    let loginCalls = 0;
    let refreshCalls = 0;
    const failureListener = vi.fn();
    const unsubscribe = onAuthFailure(failureListener);

    server.use(
      http.post(`${BASE}/auth/login`, () => {
        loginCalls += 1;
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
        login({ email: "demo@example.com", password: "wrong" }),
      ).rejects.toMatchObject({
        status: 401,
        code: "INVALID_CREDENTIALS",
      });
      expect(loginCalls).toBe(1);
      expect(refreshCalls).toBe(0);
      expect(failureListener).not.toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  });
});
