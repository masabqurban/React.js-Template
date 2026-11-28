import { http, HttpResponse } from "msw";
import { z } from "zod";

import { api, tokenStore } from "@/lib/api";
import { db } from "@/mocks/db";
import { server } from "@/mocks/node";

import { sessionStore } from "./session-store";

const BASE = "http://localhost/api/v1";

function createGate() {
  let resolve!: () => void;
  const promise = new Promise<void>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe("sessionStore", () => {
  afterEach(async () => {
    await sessionStore.signOut();
  });

  it("hydrates the session from a stored refresh token", async () => {
    tokenStore.setTokens({
      accessToken: "",
      refreshToken: "mock-refresh.usr_0001",
    });

    await sessionStore.hydrate();

    expect(sessionStore.isAuthenticated()).toBe(true);
    expect(sessionStore.get()).toMatchObject({
      id: "usr_0001",
      email: "demo@example.com",
    });
    expect(tokenStore.getAccess()).toMatch(/^mock-access\.usr_0001\./);
  });

  it("preserves tokens when fetchMe fails with a transient 5xx or network error", async () => {
    tokenStore.setTokens({
      accessToken: "",
      refreshToken: "mock-refresh.usr_0001",
    });
    server.use(
      http.get(`${BASE}/me`, () => new HttpResponse(null, { status: 503 })),
    );

    await sessionStore.hydrate();

    expect(sessionStore.isAuthenticated()).toBe(false);
    expect(tokenStore.getRefresh()).toBe("mock-refresh.usr_0001");
    expect(tokenStore.getAccess()).toMatch(/^mock-access\.usr_0001\./);
  });

  it("clears tokens when fetchMe rejects with 403", async () => {
    tokenStore.setTokens({
      accessToken: "",
      refreshToken: "mock-refresh.usr_0001",
    });
    server.use(
      http.get(`${BASE}/me`, () => new HttpResponse(null, { status: 403 })),
    );

    await sessionStore.hydrate();

    expect(sessionStore.isAuthenticated()).toBe(false);
    expect(tokenStore.getAccess()).toBeNull();
    expect(tokenStore.getRefresh()).toBeNull();
  });

  it("does not resurrect a session when signOut is called while hydrate is awaiting fetchMe", async () => {
    tokenStore.setTokens({
      accessToken: "",
      refreshToken: "mock-refresh.usr_0001",
    });
    const meGate = createGate();
    const demo = db.users[0]!;
    server.use(
      http.get(`${BASE}/me`, async () => {
        await meGate.promise;
        return HttpResponse.json({ data: demo });
      }),
    );

    const hydrating = sessionStore.hydrate();
    await vi.waitFor(() => {
      expect(tokenStore.getAccess()).toMatch(/^mock-access\.usr_0001\./);
    });

    await sessionStore.signOut();
    meGate.resolve();
    await hydrating;

    expect(sessionStore.isAuthenticated()).toBe(false);
    expect(sessionStore.get()).toBeNull();
    expect(tokenStore.getAccess()).toBeNull();
    expect(tokenStore.getRefresh()).toBeNull();
  });

  it("does not let a stale hydrate overwrite a newer setUser", async () => {
    tokenStore.setTokens({
      accessToken: "",
      refreshToken: "mock-refresh.usr_0001",
    });
    const meGate = createGate();
    const demo = db.users[0]!;
    const other = db.users[1]!;
    server.use(
      http.get(`${BASE}/me`, async () => {
        await meGate.promise;
        return HttpResponse.json({ data: demo });
      }),
    );

    const hydrating = sessionStore.hydrate();
    await vi.waitFor(() => {
      expect(tokenStore.getAccess()).toMatch(/^mock-access\.usr_0001\./);
    });

    sessionStore.setUser({
      id: other.id,
      name: other.name,
      email: other.email,
      role: other.role,
    });
    meGate.resolve();
    await hydrating;

    expect(sessionStore.get()?.id).toBe(other.id);
  });

  it("transitions sessionStore to null when an authenticated request fails refresh with 401", async () => {
    const demo = db.users[0]!;
    tokenStore.setTokens({
      accessToken: "expired-access",
      refreshToken: "expired-refresh",
    });
    sessionStore.setUser({
      id: demo.id,
      name: demo.name,
      email: demo.email,
      role: demo.role,
    });
    const authFailureSpy = vi.fn();
    const unsubscribe = sessionStore.onAuthFailure(authFailureSpy);

    server.use(
      http.get(
        `${BASE}/protected`,
        () => new HttpResponse(null, { status: 401 }),
      ),
      http.post(
        `${BASE}/auth/refresh`,
        () => new HttpResponse(null, { status: 401 }),
      ),
    );

    try {
      await expect(
        api.get("/protected", { schema: z.object({ ok: z.boolean() }) }),
      ).rejects.toMatchObject({ status: 401 });

      expect(sessionStore.isAuthenticated()).toBe(false);
      expect(sessionStore.get()).toBeNull();
      expect(tokenStore.getAccess()).toBeNull();
      expect(tokenStore.getRefresh()).toBeNull();
      expect(authFailureSpy).toHaveBeenCalledTimes(1);
    } finally {
      unsubscribe();
    }
  });
});
