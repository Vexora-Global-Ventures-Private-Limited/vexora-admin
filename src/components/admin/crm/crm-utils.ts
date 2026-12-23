import type { AdminRole } from "@/lib/admin-session"
import type { AdminLead, LeadChannel, MercuryStatus, SellerTier } from "@/lib/crm/admin-types"
import { getApiErrorCode } from "@/lib/api-error"

export const CHANNEL_LABEL: Record<LeadChannel, string> = {
  whatsapp: "WhatsApp",
  call: "Call",
  callback: "Callback",
  site_visit: "Site visit",
  enquiry_form: "Enquiry form",
}

export const TIER_NAME: Record<SellerTier, string> = { mercury: "Mercury", jupiter: "Jupiter", venus: "Venus" }

export const MERCURY_STATUS_LABEL: Record<MercuryStatus, string> = {
  new: "New",
  contacted: "Contacted",
  visit_scheduled: "Visit scheduled",
  negotiating: "Negotiating",
  closed: "Closed",
}

export const CITIES = ["Pune", "Mumbai", "Bengaluru", "Thane", "Hyderabad"]

/** Who can do what (CRM spec §7 route table). super_admin can do everything. */
export const CRM_ROLES = {
  leads: ["super_admin", "ops", "moderator"],
  notes: ["super_admin", "ops", "moderator"],
  manage: ["super_admin", "ops"], // assign, follow-up, handled
  queue: ["super_admin", "ops"],
  reports: ["super_admin", "ops", "finance"],
  quality: ["super_admin", "moderator"], // duplicates, flag
} satisfies Record<string, AdminRole[]>

export type CrmPermission = keyof typeof CRM_ROLES

export function crmCan(role: AdminRole | undefined, perm: CrmPermission) {
  return !!role && (CRM_ROLES[perm] as AdminRole[]).includes(role)
}

export function isForbiddenError(error: unknown) {
  const code = getApiErrorCode(error)
  return code === "FORBIDDEN" || code === "ADMIN_FORBIDDEN"
}

export function leadSubject(lead: Pick<AdminLead, "listing" | "project">) {
  if (lead.listing) return lead.listing.title
  if (lead.project) return lead.project.name
  return "—"
}

export function leadCity(lead: Pick<AdminLead, "listing" | "project">) {
  return lead.listing?.city ?? lead.project?.city ?? null
}

export function leadProgress(lead: Pick<AdminLead, "mercuryStatus" | "stage">) {
  if (lead.stage) return lead.stage.name
  if (lead.mercuryStatus) return MERCURY_STATUS_LABEL[lead.mercuryStatus] ?? lead.mercuryStatus
  return "—"
}

export const OBJECT_ID = /^[a-f0-9]{24}$/i
