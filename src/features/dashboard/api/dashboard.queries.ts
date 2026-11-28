import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";

import { usersQueryOptions } from "@/features/users";
import { api, dataEnvelope } from "@/lib/api";

export const dashboardSummarySchema = z.object({
  stats: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      value: z.number(),
      /** Ratio versus the previous period: 0.12 = +12%. */
      change: z.number(),
      unit: z.enum(["count", "currency", "percent"]).default("count"),
    }),
  ),
  suspended: z.number().int().min(0).optional(),
  signups: z.array(
    z.object({ month: z.string(), count: z.number().int().min(0) }),
  ),
});

export type DashboardSummary = z.infer<typeof dashboardSummarySchema>;

/** Query keys in one place, so mutations can invalidate dashboard stats cleanly. */
export const dashboardKeys = {
  all: ["dashboard"] as const,
  summary: () => [...dashboardKeys.all, "summary"] as const,
};

/** `GET /dashboard/summary` */
export function dashboardSummaryQueryOptions() {
  return queryOptions({
    queryKey: dashboardKeys.summary(),
    queryFn: async ({ signal }) =>
      (
        await api.get("/dashboard/summary", {
          schema: dataEnvelope(dashboardSummarySchema),
          signal,
        })
      ).data,
  });
}

/** The five newest users, for the dashboard. */
export const recentUsersQueryOptions = () => usersQueryOptions({}, 5);
