// Shapes for the admin CRM (CRM-API-SPEC-FOR-AMAAN.md §7, Part E: E1–E11).
// Shared by the RTK slice (src/store/api/adminCrmApi.ts) and the demo-mode
// stand-in (src/lib/crm/mock), so the stand-in can't drift from what the
// screens read.

export type LeadChannel = "whatsapp" | "call" | "callback" | "site_visit" | "enquiry_form"
export type LeadDelivery = "delivered" | "undelivered"
export type SellerTier = "mercury" | "jupiter" | "venus"
export type MercuryStatus = "new" | "contacted" | "visit_scheduled" | "negotiating" | "closed"
export type StageType = "open" | "won" | "lost"

export const LEAD_CHANNELS: LeadChannel[] = ["whatsapp", "call", "callback", "site_visit", "enquiry_form"]

export type AdminLeadPerson = { _id: string; name: string; mobile: string | null }
export type AdminLeadSeller = AdminLeadPerson & { tier: SellerTier | null }

export type AdminLead = {
  _id: string
  channel: LeadChannel
  delivery: LeadDelivery
  /** Mercury sellers only. */
  mercuryStatus: MercuryStatus | null
  /** Jupiter / Venus sellers only. */
  stage: { _id: string; name: string; type: StageType } | null
  message: string | null
  preferredTime: string | null
  /** Where the enquiry came from (E8 groupBy=source). */
  source: string | null
  createdAt: string
  updatedAt: string
  listing: { _id: string; title: string; city: string; slug: string } | null
  project: { _id: string; name: string; city: string; locality: string } | null
  buyer: AdminLeadPerson | null
  seller: AdminLeadSeller
  adminAssigneeId: string | null
  /** Convenience join; the screens fall back to the id when absent. */
  adminAssignee?: { _id: string; name: string } | null
  adminFollowUpAt: string | null
  handledAt: string | null
  flaggedAt: string | null
  flagReason: string | null
  /** E6 rows only. */
  overdue?: boolean
}

export type LeadActorType = "seller" | "team_member" | "system" | "buyer"

export type AdminLeadActivity = {
  _id: string
  leadId: string
  type: string
  payload: Record<string, unknown>
  actorType: LeadActorType
  actorId: string | null
  /** Display name when the backend joins it. */
  actorName?: string | null
  createdAt: string
}

export type AdminLeadNote = {
  _id: string
  leadId: string
  adminId: string
  admin?: { _id: string; name: string } | null
  note: string
  createdAt: string
}

export type AdminLeadsPage = { leads: AdminLead[]; page: number; limit: number; total: number; hasMore: boolean }

export type AdminLeadSort = "newest" | "oldest" | "preferred_time"

export type AdminLeadFilters = {
  q?: string
  city?: string
  sellerId?: string
  buyerId?: string
  listingId?: string
  projectId?: string
  /** Comma-separated channels. */
  channel?: string
  delivery?: LeadDelivery
  handled?: "true" | "false"
  /** "me" | "unassigned" | admin id */
  adminAssigneeId?: string
  flagged?: "true" | "false"
  from?: string
  to?: string
  sort?: AdminLeadSort
  page?: number
  limit?: number
}

export type AdminLeadDetail = { lead: AdminLead; activities: AdminLeadActivity[]; adminNotes: AdminLeadNote[] }

export type UndeliveredSellerRow = {
  seller: AdminLeadSeller
  waitingLeads: number
  oldestWaitingAt: string
  lapsedAt: string | null
}

export type BreakdownGroupBy = "listing" | "seller" | "channel" | "city" | "source"
export type BreakdownRow = { key: string; label: string; leads: number; delivered: number; won: number }
export type BreakdownReport = { rows: BreakdownRow[]; totals: { leads: number; delivered: number; won: number } }

export type DuplicateGroup = {
  buyer: AdminLeadPerson
  listing: AdminLead["listing"]
  project: AdminLead["project"]
  leads: { _id: string; channel: LeadChannel; createdAt: string; seller: AdminLeadSeller }[]
  firstAt: string
  lastAt: string
}
export type SpamSignal = {
  buyer: AdminLeadPerson
  sellerCount: number
  leadCount: number
  windowStart: string
  windowEnd: string
  leadIds: string[]
}
export type DuplicatesReport = {
  duplicates: DuplicateGroup[]
  spam: SpamSignal[]
  /** N in "buyers contacting more than N sellers in 1 hour". */
  spamThreshold: number
}

export type FlagLeadResult = { lead: AdminLead; abuseReportId: string }

/** Extra fields E11 adds to GET /admin/dashboard → `leads`. */
export type DashboardLeadCounts = { callbackQueue?: number; undeliveredSellers?: number }
