import { baseApi } from "./baseApi"
import type {
  AdminLead,
  AdminLeadDetail,
  AdminLeadFilters,
  AdminLeadNote,
  AdminLeadsPage,
  BreakdownGroupBy,
  BreakdownReport,
  DuplicatesReport,
  FlagLeadResult,
  UndeliveredSellerRow,
} from "@/lib/crm/admin-types"

// Admin CRM — CRM-API-SPEC-FOR-AMAAN.md §7 (Part E). Real routes; while the
// backend doesn't have them yet, CRM demo mode answers them in the browser
// (see baseApi.ts / src/lib/crm/mock). Envelope is { data } as everywhere.

function params(obj: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== ""))
}

type Range = { from?: string; to?: string }

const leadTags = (id: string) => [{ type: "CrmLead" as const, id }, "CrmLeads" as const, "CrmReports" as const, "Dashboard" as const]

export const adminCrmApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    // E1
    getAdminLeads: builder.query<AdminLeadsPage, AdminLeadFilters>({
      query: (f) => ({ url: "/api/v1/admin/leads", params: params(f) }),
      transformResponse: (res: { data: AdminLeadsPage }) => res.data,
      providesTags: ["CrmLeads"],
    }),
    // E2
    getAdminLead: builder.query<AdminLeadDetail, string>({
      query: (id) => ({ url: `/api/v1/admin/leads/${id}` }),
      transformResponse: (res: { data: AdminLeadDetail }) => res.data,
      providesTags: (_r, _e, id) => [{ type: "CrmLead", id }],
    }),
    // E3
    assignAdminLead: builder.mutation<{ lead: AdminLead }, { id: string; adminId: string | null }>({
      query: ({ id, adminId }) => ({ url: `/api/v1/admin/leads/${id}/assign`, method: "POST", body: { adminId } }),
      transformResponse: (res: { data: { lead: AdminLead } }) => res.data,
      invalidatesTags: (_r, _e, { id }) => leadTags(id),
    }),
    // E4
    addAdminLeadNote: builder.mutation<AdminLeadNote, { id: string; note: string }>({
      query: ({ id, note }) => ({ url: `/api/v1/admin/leads/${id}/notes`, method: "POST", body: { note } }),
      transformResponse: (res: { data: AdminLeadNote }) => res.data,
      invalidatesTags: (_r, _e, { id }) => [{ type: "CrmLead", id }],
    }),
    // E5
    patchAdminLead: builder.mutation<{ lead: AdminLead }, { id: string; adminFollowUpAt?: string | null; handled?: boolean }>({
      query: ({ id, ...body }) => ({ url: `/api/v1/admin/leads/${id}`, method: "PATCH", body }),
      transformResponse: (res: { data: { lead: AdminLead } }) => res.data,
      invalidatesTags: (_r, _e, { id }) => leadTags(id),
    }),
    // E6
    getCallbackQueue: builder.query<AdminLeadsPage, { page?: number; limit?: number }>({
      query: (q) => ({ url: "/api/v1/admin/crm/callback-queue", params: params(q) }),
      transformResponse: (res: { data: AdminLeadsPage }) => res.data,
      providesTags: ["CrmLeads"],
    }),
    // E7
    getUndeliveredReport: builder.query<{ sellers: UndeliveredSellerRow[] }, void>({
      query: () => ({ url: "/api/v1/admin/crm/reports/undelivered" }),
      transformResponse: (res: { data: { sellers: UndeliveredSellerRow[] } }) => res.data,
      providesTags: ["CrmReports"],
    }),
    // E8
    getBreakdownReport: builder.query<BreakdownReport, { groupBy: BreakdownGroupBy } & Range>({
      query: (q) => ({ url: "/api/v1/admin/crm/reports/breakdown", params: params(q) }),
      transformResponse: (res: { data: BreakdownReport }) => res.data,
      providesTags: ["CrmReports"],
    }),
    // E9
    getDuplicates: builder.query<DuplicatesReport, Range>({
      query: (q) => ({ url: "/api/v1/admin/crm/duplicates", params: params(q) }),
      transformResponse: (res: { data: DuplicatesReport }) => res.data,
      providesTags: ["CrmReports"],
    }),
    // E10
    // E12
    getCrmAssignees: builder.query<{ _id: string; name: string; email: string; role: string }[], void>({
      query: () => ({ url: "/api/v1/admin/crm/assignees" }),
      transformResponse: (res: { data: { _id: string; name: string; email: string; role: string }[] }) => res.data,
    }),
    flagLead: builder.mutation<FlagLeadResult, { id: string; reason: string }>({
      query: ({ id, reason }) => ({ url: `/api/v1/admin/leads/${id}/flag`, method: "POST", body: { reason } }),
      transformResponse: (res: { data: FlagLeadResult }) => res.data,
      invalidatesTags: (_r, _e, { id }) => [...leadTags(id), "Abuse"],
    }),
  }),
})

export const {
  useGetAdminLeadsQuery,
  useGetAdminLeadQuery,
  useAssignAdminLeadMutation,
  useAddAdminLeadNoteMutation,
  usePatchAdminLeadMutation,
  useGetCallbackQueueQuery,
  useGetUndeliveredReportQuery,
  useGetBreakdownReportQuery,
  useGetDuplicatesQuery,
  useFlagLeadMutation,
  useGetCrmAssigneesQuery,
} = adminCrmApi
