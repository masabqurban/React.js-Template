import {
  queryOptions,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { z } from "zod";

import { sessionStore } from "@/features/auth";
import { dashboardKeys } from "@/features/dashboard";
import { api, dataEnvelope, paginatedEnvelope } from "@/lib/api";

import {
  userSchema,
  type User,
  type UserFormValues,
  type UsersSearch,
} from "../schemas/user.schema";

export const USERS_PAGE_SIZE = 10;

/** Query keys in one place, so invalidation can target exactly the right data. */
export const userKeys = {
  all: ["users"] as const,
  lists: () => [...userKeys.all, "list"] as const,
  list: (search: UsersSearch) => [...userKeys.lists(), search] as const,
  detail: (id: string) => [...userKeys.all, "detail", id] as const,
};

/** `GET /users?page&pageSize&q&role&status` */
export function usersQueryOptions(
  search: UsersSearch,
  pageSize = USERS_PAGE_SIZE,
) {
  return queryOptions({
    queryKey: [...userKeys.list(search), pageSize],
    queryFn: ({ signal }) =>
      api.get("/users", {
        schema: paginatedEnvelope(userSchema),
        query: { ...search, page: search.page ?? 1, pageSize },
        signal,
      }),
  });
}

/** `GET /users/:id` */
export function userQueryOptions(id: string) {
  return queryOptions({
    queryKey: userKeys.detail(id),
    queryFn: async ({ signal }) =>
      (
        await api.get(`/users/${encodeURIComponent(id)}`, {
          schema: dataEnvelope(userSchema),
          signal,
        })
      ).data,
  });
}

export function useCreateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (values: UserFormValues) =>
      (
        await api.post("/users", {
          schema: dataEnvelope(userSchema),
          body: values,
        })
      ).data,
    onSuccess: async (user) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: userKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: dashboardKeys.summary() }),
      ]);
      toast.success(`${user.name} was added.`);
    },
  });
}

export function useUpdateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      id,
      values,
    }: {
      id: string;
      values: UserFormValues;
    }) =>
      (
        await api.patch(`/users/${encodeURIComponent(id)}`, {
          schema: dataEnvelope(userSchema),
          body: values,
        })
      ).data,
    onSuccess: async (user) => {
      // Write the fresh record straight into the detail cache, then refresh lists.
      queryClient.setQueryData(userKeys.detail(user.id), user);
      if (user.id === sessionStore.get()?.id) {
        sessionStore.setUser({
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
        });
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: userKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: dashboardKeys.summary() }),
      ]);
      toast.success("Changes saved.");
    },
  });
}

export function useDeleteUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (user: User) =>
      api.delete(`/users/${encodeURIComponent(user.id)}`, {
        schema: z.undefined(),
      }),
    onSuccess: async (_data, user) => {
      // Remove the detail query when no screen is actively observing it; a
      // mounted detail view removes it after navigating away so Suspense
      // doesn't refetch the deleted record and flash a 404.
      const detailQuery = queryClient.getQueryCache().find({
        queryKey: userKeys.detail(user.id),
        exact: true,
      });
      if (detailQuery?.getObserversCount() === 0) {
        queryClient.removeQueries({
          queryKey: userKeys.detail(user.id),
          exact: true,
        });
      } else {
        void queryClient.invalidateQueries({
          queryKey: userKeys.detail(user.id),
          exact: true,
          refetchType: "none",
        });
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: userKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: dashboardKeys.summary() }),
      ]);
      toast.success(`${user.name} was deleted.`);
    },
    onError: (error) => {
      toast.error(error.message);
    },
  });
}
