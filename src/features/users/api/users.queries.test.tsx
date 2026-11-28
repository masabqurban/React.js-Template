import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";

import { sessionStore } from "@/features/auth";
import { dashboardKeys } from "@/features/dashboard";
import { createQueryClient, tokenStore } from "@/lib/api";
import { db } from "@/mocks/db";
import { server } from "@/mocks/node";
import { signInAsDemo } from "@/test/utils";

import {
  useCreateUser,
  useDeleteUser,
  useUpdateUser,
  userKeys,
  userQueryOptions,
} from "./users.queries";

function createWrapper() {
  const queryClient = createQueryClient();
  queryClient.setDefaultOptions({
    queries: { staleTime: 30_000, retry: false },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, wrapper };
}

describe("users mutations cache & session sync", () => {
  beforeEach(() => {
    signInAsDemo();
    const demo = db.users[0]!;
    sessionStore.setUser({
      id: demo.id,
      name: demo.name,
      email: demo.email,
      role: demo.role,
    });
  });

  afterEach(() => {
    tokenStore.clear();
    sessionStore.setUser(null);
  });

  it("invalidates user lists and dashboard summary on create", async () => {
    const { queryClient, wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(() => useCreateUser(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        name: "Ada Lovelace",
        email: "ada@example.com",
        role: "editor",
        status: "active",
      });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: userKeys.lists() });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: dashboardKeys.summary(),
    });
  });

  it("syncs sessionStore when updating self and invalidates dashboard summary", async () => {
    const { queryClient, wrapper } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const self = db.users[0]!;
    const { result } = renderHook(() => useUpdateUser(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        id: self.id,
        values: {
          name: "Demo Admin Updated",
          email: self.email,
          role: self.role,
          status: self.status,
        },
      });
    });

    expect(sessionStore.get()?.name).toBe("Demo Admin Updated");
    expect(
      queryClient.getQueryData<{ name: string }>(userKeys.detail(self.id)),
    ).toMatchObject({ name: "Demo Admin Updated" });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: userKeys.lists() });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: dashboardKeys.summary(),
    });
  });

  it("does not overwrite sessionStore when updating another user", async () => {
    const { wrapper } = createWrapper();
    const other = db.users[1]!;
    const { result } = renderHook(() => useUpdateUser(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        id: other.id,
        values: {
          name: "Other Renamed",
          email: other.email,
          role: other.role,
          status: other.status,
        },
      });
    });

    expect(sessionStore.get()?.id).toBe(db.users[0]!.id);
    expect(sessionStore.get()?.name).toBe(db.users[0]!.name);
  });

  it("removes cached user detail when unobserved and invalidates dashboard summary on delete", async () => {
    const { queryClient, wrapper } = createWrapper();
    const target = db.users[1]!;
    queryClient.setQueryData(userKeys.detail(target.id), target);
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(() => useDeleteUser(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync(target);
    });

    await waitFor(() => {
      expect(
        queryClient.getQueryData(userKeys.detail(target.id)),
      ).toBeUndefined();
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: userKeys.lists() });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: dashboardKeys.summary(),
    });
  });

  it("does not trigger a detail refetch when deleting while detail observer is mounted", async () => {
    const { queryClient, wrapper } = createWrapper();
    const target = db.users[1]!;
    queryClient.setQueryData(userKeys.detail(target.id), target);

    const detailGetSpy = vi.fn();
    server.use(
      http.get(`http://localhost/api/v1/users/${target.id}`, () => {
        detailGetSpy();
        return new HttpResponse(null, { status: 404 });
      }),
    );

    const { result } = renderHook(
      () => ({
        detail: useQuery(userQueryOptions(target.id)),
        del: useDeleteUser(),
      }),
      { wrapper },
    );

    await act(async () => {
      await result.current.del.mutateAsync(target);
    });

    expect(detailGetSpy).not.toHaveBeenCalled();
    expect(
      queryClient.getQueryState(userKeys.detail(target.id))?.isInvalidated,
    ).toBe(true);
  });
});
