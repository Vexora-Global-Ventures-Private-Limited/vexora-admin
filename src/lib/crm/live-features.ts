/**
 * Which admin CRM endpoints (CRM-API-SPEC-FOR-AMAAN.md §7, Part E) are live on
 * the real backend. Flip an entry to `true` when the backend ships it — from
 * then on the screen calls the real API when demo mode is off, instead of
 * showing "Coming soon". See spec §12.
 */
export const CRM_LIVE = {
  adminLeads: false, // E1 GET /admin/leads
  adminLeadDetail: false, // E2 GET /admin/leads/{id}
  adminAssign: false, // E3 POST /admin/leads/{id}/assign
  adminNotes: false, // E4 POST /admin/leads/{id}/notes
  adminLeadPatch: false, // E5 PATCH /admin/leads/{id}
  callbackQueue: false, // E6 GET /admin/crm/callback-queue
  undeliveredReport: false, // E7 GET /admin/crm/reports/undelivered
  breakdownReport: false, // E8 GET /admin/crm/reports/breakdown
  duplicates: false, // E9 GET /admin/crm/duplicates
  flag: false, // E10 POST /admin/leads/{id}/flag
  dashboardLeadCounts: false, // E11 leads.callbackQueue / leads.undeliveredSellers on GET /admin/dashboard
  assignees: false, // E12 GET /admin/crm/assignees
} satisfies Record<string, boolean>

export type CrmFeature = keyof typeof CRM_LIVE

export function isCrmLive(key: CrmFeature): boolean {
  return CRM_LIVE[key]
}
