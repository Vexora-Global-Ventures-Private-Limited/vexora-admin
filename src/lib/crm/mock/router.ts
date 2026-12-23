// In-browser stand-in for the admin CRM endpoints (CRM-API-SPEC-FOR-AMAAN.md
// §7, Part E). Same routes, params, shapes, role rules and error envelope as
// the spec, so screens built on it work unchanged against the real API.

import type { AdminRole } from "@/lib/admin-session"
import {
  LEAD_CHANNELS,
  type AdminLead,
  type AdminLeadSeller,
  type BreakdownGroupBy,
  type BreakdownRow,
  type DuplicateGroup,
  type LeadChannel,
  type SpamSignal,
} from "@/lib/crm/admin-types"
import { loadMockDb, nextId, saveMockDb, type MockDb, type MockLead } from "./db"

export type MockAdminContext = { id: string; name: string; role: AdminRole }
export type MockResponse = { status: number; body: unknown }

const API = "/api/v1/admin"
const OBJECT_ID = /^[a-f0-9]{24}$/i
const HOUR = 3_600_000
/** Spam signal: a buyer contacting more than this many sellers within 1 hour (E9). */
const SPAM_THRESHOLD = 3

const ROLES = {
  read: ["super_admin", "ops", "moderator"],
  write: ["super_admin", "ops"],
  queue: ["super_admin", "ops"],
  reports: ["super_admin", "ops", "finance"],
  quality: ["super_admin", "moderator"],
} satisfies Record<string, AdminRole[]>

/** True for the request paths this stand-in owns. */
export function isCrmMockPath(path: string) {
  return /^\/api\/v1\/admin\/(leads(\/|$)|crm\/)/.test(path)
}

// ── helpers ─────────────────────────────────────────────────────────────────
const ok = (data: unknown, status = 200): MockResponse => ({ status, body: { data } })
function fail(status: number, code: string, message: string, details?: Record<string, unknown>): MockResponse {
  return { status, body: { error: { code, message, ...(details ? { details } : {}) } } }
}
const invalid = (field: string, reason: string, message = "Some of the details sent aren't valid.", extra?: Record<string, unknown>) =>
  fail(422, "VALIDATION_ERROR", message, { field, reason, ...extra })
const forbidden = () => fail(403, "FORBIDDEN", "Your admin role can't do this.")
const notFound = () => fail(404, "NOT_FOUND", "Lead not found.")

class Invalid extends Error {
  constructor(public response: MockResponse) {
    super("invalid")
  }
}

function str(v: unknown): string | undefined {
  if (v == null) return undefined
  const s = String(v).trim()
  return s === "" ? undefined : s
}

function parseDateParam(field: string, raw: unknown): number | undefined {
  const s = str(raw)
  if (!s) return undefined
  const t = Date.parse(s)
  if (Number.isNaN(t)) throw new Invalid(invalid(field, "invalid_date"))
  return t
}

function parseBoolParam(field: string, raw: unknown): boolean | undefined {
  const s = str(raw)
  if (!s) return undefined
  if (s === "true") return true
  if (s === "false") return false
  throw new Invalid(invalid(field, "must_be_true_or_false"))
}

function parsePaging(params: Record<string, unknown>) {
  const pageRaw = str(params.page)
  const limitRaw = str(params.limit)
  const page = pageRaw == null ? 1 : Number(pageRaw)
  const limit = limitRaw == null ? 25 : Number(limitRaw)
  if (!Number.isInteger(page) || page < 1) throw new Invalid(invalid("page", "must_be_positive_integer"))
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Invalid(invalid("limit", "must_be_1_to_100"))
  return { page, limit }
}

function ts(iso: string | null | undefined) {
  return iso ? new Date(iso).getTime() : NaN
}

function canSeeMobile(role: AdminRole) {
  return role === "super_admin" || role === "ops"
}

function sellerOut(seller: AdminLeadSeller, role: AdminRole): AdminLeadSeller {
  return { ...seller, mobile: canSeeMobile(role) ? seller.mobile : null }
}

function adminName(db: MockDb, admin: MockAdminContext, id: string | null) {
  if (!id) return null
  if (id === admin.id) return { _id: id, name: admin.name }
  const a = db.admins.find((x) => x._id === id)
  return a ? { _id: a._id, name: a.name } : { _id: id, name: "Admin" }
}

function leadOut(db: MockDb, lead: MockLead, admin: MockAdminContext, now: number, withOverdue = false): AdminLead {
  const mobileOk = canSeeMobile(admin.role)
  return {
    ...lead,
    buyer: lead.buyer ? { ...lead.buyer, mobile: mobileOk ? lead.buyer.mobile : null } : null,
    seller: sellerOut(lead.seller, admin.role),
    adminAssignee: adminName(db, admin, lead.adminAssigneeId),
    ...(withOverdue ? { overdue: isOverdue(lead, now) } : {}),
  }
}

function isOverdue(lead: MockLead, now: number) {
  return !lead.handledAt && !!lead.preferredTime && ts(lead.preferredTime) < now
}

function isWon(lead: MockLead) {
  // Mercury has no won/lost split — "closed" counts as won here (see report).
  return lead.stage ? lead.stage.type === "won" : lead.mercuryStatus === "closed"
}

function findLead(db: MockDb, id: string): MockLead | MockResponse {
  if (!OBJECT_ID.test(id)) return invalid("id", "invalid_id")
  return db.leads.find((l) => l._id === id) ?? notFound()
}

// ── E1 filters ──────────────────────────────────────────────────────────────
function filterLeads(db: MockDb, params: Record<string, unknown>, admin: MockAdminContext) {
  const q = str(params.q)?.toLowerCase()
  if (q && q.length > 100) throw new Invalid(invalid("q", "too_long"))
  const city = str(params.city)?.toLowerCase()
  const idFilter = (field: string) => {
    const v = str(params[field])
    if (v && !OBJECT_ID.test(v)) throw new Invalid(invalid(field, "invalid_id"))
    return v
  }
  const sellerId = idFilter("sellerId")
  const buyerId = idFilter("buyerId")
  const listingId = idFilter("listingId")
  const projectId = idFilter("projectId")
  const channelRaw = str(params.channel)
  const channels = channelRaw?.split(",").map((c) => c.trim()).filter(Boolean)
  if (channels) {
    const bad = channels.filter((c) => !LEAD_CHANNELS.includes(c as LeadChannel))
    if (bad.length) throw new Invalid(invalid("channel", "unknown_channel", undefined, { allowed: LEAD_CHANNELS }))
  }
  const delivery = str(params.delivery)
  if (delivery && delivery !== "delivered" && delivery !== "undelivered") throw new Invalid(invalid("delivery", "must_be_delivered_or_undelivered"))
  const handled = parseBoolParam("handled", params.handled)
  const flagged = parseBoolParam("flagged", params.flagged)
  const assignee = str(params.adminAssigneeId)
  if (assignee && assignee !== "me" && assignee !== "unassigned" && !OBJECT_ID.test(assignee)) {
    throw new Invalid(invalid("adminAssigneeId", "must_be_me_unassigned_or_id"))
  }
  const from = parseDateParam("from", params.from)
  const to = parseDateParam("to", params.to)
  if (from != null && to != null && from > to) throw new Invalid(invalid("from", "after_to", "“From” must be on or before “To”."))
  const sort = str(params.sort) ?? "newest"
  if (!["newest", "oldest", "preferred_time"].includes(sort)) throw new Invalid(invalid("sort", "unknown_sort"))

  const rows = db.leads.filter((l) => {
    if (q) {
      const hay = [
        l._id,
        l.buyer?.name,
        l.buyer?.mobile?.replace(/\D/g, "").slice(-4),
        l.seller.name,
        l.seller.mobile?.replace(/\D/g, "").slice(-4),
        l.listing?.title,
        l.project?.name,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
      if (!hay.includes(q)) return false
    }
    if (city && (l.listing?.city ?? l.project?.city ?? "").toLowerCase() !== city) return false
    if (sellerId && l.seller._id !== sellerId) return false
    if (buyerId && l.buyer?._id !== buyerId) return false
    if (listingId && l.listing?._id !== listingId) return false
    if (projectId && l.project?._id !== projectId) return false
    if (channels && !channels.includes(l.channel)) return false
    if (delivery && l.delivery !== delivery) return false
    if (handled != null && !!l.handledAt !== handled) return false
    if (flagged != null && !!l.flaggedAt !== flagged) return false
    if (assignee === "me" && l.adminAssigneeId !== admin.id) return false
    if (assignee === "unassigned" && l.adminAssigneeId) return false
    if (assignee && OBJECT_ID.test(assignee) && l.adminAssigneeId !== assignee) return false
    const created = ts(l.createdAt)
    if (from != null && created < from) return false
    if (to != null && created > to) return false
    return true
  })

  rows.sort((a, b) => {
    if (sort === "oldest") return a.createdAt.localeCompare(b.createdAt)
    if (sort === "preferred_time") {
      // Leads without a preferred time go last, newest first among them.
      if (!a.preferredTime && !b.preferredTime) return b.createdAt.localeCompare(a.createdAt)
      if (!a.preferredTime) return 1
      if (!b.preferredTime) return -1
      return a.preferredTime.localeCompare(b.preferredTime)
    }
    return b.createdAt.localeCompare(a.createdAt)
  })
  return rows
}

function paged(db: MockDb, rows: MockLead[], params: Record<string, unknown>, admin: MockAdminContext, withOverdue = false) {
  const { page, limit } = parsePaging(params)
  const now = Date.now()
  const start = (page - 1) * limit
  return {
    leads: rows.slice(start, start + limit).map((l) => leadOut(db, l, admin, now, withOverdue)),
    page,
    limit,
    total: rows.length,
    hasMore: start + limit < rows.length,
  }
}

// ── reports ─────────────────────────────────────────────────────────────────
function inRange(l: MockLead, from?: number, to?: number) {
  const t = ts(l.createdAt)
  return (from == null || t >= from) && (to == null || t <= to)
}

function undeliveredReport(db: MockDb, admin: MockAdminContext) {
  const bySeller = new Map<string, MockLead[]>()
  for (const l of db.leads) {
    if (l.delivery !== "undelivered") continue
    bySeller.set(l.seller._id, [...(bySeller.get(l.seller._id) ?? []), l])
  }
  const sellers = [...bySeller.entries()].map(([sellerId, leads]) => {
    const s = db.sellers.find((x) => x._id === sellerId)!
    return {
      seller: sellerOut({ _id: s._id, name: s.name, tier: s.tier, mobile: s.mobile }, admin.role),
      waitingLeads: leads.length,
      oldestWaitingAt: leads.map((l) => l.createdAt).sort()[0],
      lapsedAt: s.lapsedAt,
    }
  })
  sellers.sort((a, b) => b.waitingLeads - a.waitingLeads || a.oldestWaitingAt.localeCompare(b.oldestWaitingAt))
  return { sellers }
}

const CHANNEL_LABEL: Record<LeadChannel, string> = {
  whatsapp: "WhatsApp",
  call: "Call",
  callback: "Callback",
  site_visit: "Site visit",
  enquiry_form: "Enquiry form",
}
const SOURCE_LABEL: Record<string, string> = {
  listing_page: "Listing page",
  project_page: "Project page",
  search: "Search results",
  featured_ad: "Featured ad",
}

function breakdownReport(db: MockDb, params: Record<string, unknown>) {
  const groupBy = str(params.groupBy) as BreakdownGroupBy | undefined
  if (!groupBy) throw new Invalid(invalid("groupBy", "required"))
  if (!["listing", "seller", "channel", "city", "source"].includes(groupBy)) throw new Invalid(invalid("groupBy", "unknown_group"))
  const from = parseDateParam("from", params.from)
  const to = parseDateParam("to", params.to)
  if (from != null && to != null && from > to) throw new Invalid(invalid("from", "after_to", "“From” must be on or before “To”."))

  const keyOf = (l: MockLead): [string, string] => {
    switch (groupBy) {
      case "listing":
        return l.listing ? [l.listing._id, l.listing.title] : [l.project!._id, `${l.project!.name} (project)`]
      case "seller":
        return [l.seller._id, l.seller.name]
      case "channel":
        return [l.channel, CHANNEL_LABEL[l.channel]]
      case "city": {
        const c = l.listing?.city ?? l.project?.city ?? "Unknown"
        return [c.toLowerCase(), c]
      }
      case "source":
        return [l.source ?? "unknown", SOURCE_LABEL[l.source ?? ""] ?? "Unknown"]
    }
  }
  const map = new Map<string, BreakdownRow>()
  const totals = { leads: 0, delivered: 0, won: 0 }
  for (const l of db.leads) {
    if (!inRange(l, from, to)) continue
    const [key, label] = keyOf(l)
    const row = map.get(key) ?? { key, label, leads: 0, delivered: 0, won: 0 }
    row.leads += 1
    totals.leads += 1
    if (l.delivery === "delivered") {
      row.delivered += 1
      totals.delivered += 1
    }
    if (isWon(l)) {
      row.won += 1
      totals.won += 1
    }
    map.set(key, row)
  }
  const rows = [...map.values()].sort((a, b) => b.leads - a.leads || a.label.localeCompare(b.label))
  return { rows, totals }
}

function duplicatesReport(db: MockDb, params: Record<string, unknown>, admin: MockAdminContext) {
  const from = parseDateParam("from", params.from)
  const to = parseDateParam("to", params.to)
  if (from != null && to != null && from > to) throw new Invalid(invalid("from", "after_to", "“From” must be on or before “To”."))
  const leads = db.leads.filter((l) => l.buyer && inRange(l, from, to)).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const mobileOk = canSeeMobile(admin.role)
  const buyerOut = (b: NonNullable<MockLead["buyer"]>) => ({ ...b, mobile: mobileOk ? b.mobile : null })

  // Same buyer + same listing/project, each lead within 24 h of the previous one.
  const groups = new Map<string, MockLead[][]>()
  for (const l of leads) {
    const key = `${l.buyer!._id}|${l.listing?._id ?? l.project?._id}`
    const chains = groups.get(key) ?? []
    const last = chains[chains.length - 1]
    if (last && ts(l.createdAt) - ts(last[last.length - 1].createdAt) <= 24 * HOUR) last.push(l)
    else chains.push([l])
    groups.set(key, chains)
  }
  const duplicates: DuplicateGroup[] = [...groups.values()]
    .flat()
    .filter((chain) => chain.length > 1)
    .map((chain) => ({
      buyer: buyerOut(chain[0].buyer!),
      listing: chain[0].listing,
      project: chain[0].project,
      leads: chain.map((l) => ({ _id: l._id, channel: l.channel, createdAt: l.createdAt, seller: sellerOut(l.seller, admin.role) })),
      firstAt: chain[0].createdAt,
      lastAt: chain[chain.length - 1].createdAt,
    }))
    .sort((a, b) => b.lastAt.localeCompare(a.lastAt))

  // Buyers contacting more than N distinct sellers inside any 1-hour window.
  const byBuyer = new Map<string, MockLead[]>()
  for (const l of leads) byBuyer.set(l.buyer!._id, [...(byBuyer.get(l.buyer!._id) ?? []), l])
  const spam: SpamSignal[] = []
  for (const list of byBuyer.values()) {
    let best: MockLead[] = []
    for (let i = 0; i < list.length; i++) {
      const windowLeads = list.filter((l) => ts(l.createdAt) >= ts(list[i].createdAt) && ts(l.createdAt) < ts(list[i].createdAt) + HOUR)
      if (new Set(windowLeads.map((l) => l.seller._id)).size > new Set(best.map((l) => l.seller._id)).size) best = windowLeads
    }
    const sellerCount = new Set(best.map((l) => l.seller._id)).size
    if (sellerCount > SPAM_THRESHOLD) {
      spam.push({
        buyer: buyerOut(best[0].buyer!),
        sellerCount,
        leadCount: best.length,
        windowStart: best[0].createdAt,
        windowEnd: best[best.length - 1].createdAt,
        leadIds: best.map((l) => l._id),
      })
    }
  }
  return { duplicates, spam, spamThreshold: SPAM_THRESHOLD }
}

/** E11 — the two counts the dashboard gains. */
export function mockDashboardLeadCounts() {
  const db = loadMockDb()
  const callbackQueue = db.leads.filter((l) => (l.channel === "callback" || l.channel === "site_visit") && !l.handledAt).length
  const undeliveredSellers = new Set(db.leads.filter((l) => l.delivery === "undelivered").map((l) => l.seller._id)).size
  return { callbackQueue, undeliveredSellers }
}

// ── router ──────────────────────────────────────────────────────────────────
export function handleCrmMock(
  method: string,
  url: string,
  params: Record<string, unknown> | undefined,
  body: unknown,
  admin: MockAdminContext | null,
): MockResponse {
  if (!admin) return fail(401, "UNAUTHENTICATED", "Sign in again.")
  const parsed = new URL(url, "http://mock.local")
  const query: Record<string, unknown> = { ...Object.fromEntries(parsed.searchParams), ...(params ?? {}) }
  const path = parsed.pathname.replace(/\/+$/, "")
  const m = method.toUpperCase()
  const role = admin.role
  const allow = (roles: AdminRole[]) => roles.includes(role)
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>
  const db = loadMockDb()
  const now = Date.now()

  try {
    // E12 — who a lead can be assigned to (ops can't call GET /admin/admins)
    if (path === `${API}/crm/assignees` && m === "GET") {
      if (!allow(ROLES.write)) return forbidden()
      return ok(
        db.admins
          .filter((a) => (ROLES.write as AdminRole[]).includes(a.role))
          .map((a) => ({ _id: a._id, name: a.name, email: `${a.name.split(" ")[0].toLowerCase()}@vxp-demo.example`, role: a.role })),
      )
    }
    // E1
    if (path === `${API}/leads` && m === "GET") {
      if (!allow(ROLES.read)) return forbidden()
      return ok(paged(db, filterLeads(db, query, admin), query, admin))
    }
    // E6
    if (path === `${API}/crm/callback-queue` && m === "GET") {
      if (!allow(ROLES.queue)) return forbidden()
      const rows = filterLeads(db, { ...query, channel: "callback,site_visit", handled: "false", sort: "preferred_time" }, admin)
      return ok(paged(db, rows, query, admin, true))
    }
    // E7
    if (path === `${API}/crm/reports/undelivered` && m === "GET") {
      if (!allow(ROLES.reports)) return forbidden()
      return ok(undeliveredReport(db, admin))
    }
    // E8
    if (path === `${API}/crm/reports/breakdown` && m === "GET") {
      if (!allow(ROLES.reports)) return forbidden()
      return ok(breakdownReport(db, query))
    }
    // E9
    if (path === `${API}/crm/duplicates` && m === "GET") {
      if (!allow(ROLES.quality)) return forbidden()
      return ok(duplicatesReport(db, query, admin))
    }

    const one = path.match(/^\/api\/v1\/admin\/leads\/([^/]+)(?:\/(assign|notes|flag))?$/)
    if (one) {
      const [, id, action] = one
      // E2
      if (!action && m === "GET") {
        if (!allow(ROLES.read)) return forbidden()
        const lead = findLead(db, id)
        if ("status" in lead) return lead
        const activities = db.activities.filter((a) => a.leadId === id).sort((x, y) => x.createdAt.localeCompare(y.createdAt))
        const adminNotes = db.adminNotes.filter((n) => n.leadId === id).sort((x, y) => y.createdAt.localeCompare(x.createdAt))
        return ok({ lead: leadOut(db, lead, admin, now, true), activities, adminNotes })
      }
      // E5
      if (!action && m === "PATCH") {
        if (!allow(ROLES.write)) return forbidden()
        const lead = findLead(db, id)
        if ("status" in lead) return lead
        const hasFollow = "adminFollowUpAt" in b
        const hasHandled = "handled" in b
        if (!hasFollow && !hasHandled) return invalid("body", "nothing_to_update", "Send adminFollowUpAt or handled.")
        if (hasHandled && typeof b.handled !== "boolean") return invalid("handled", "must_be_boolean")
        let follow: string | null | undefined
        if (hasFollow) {
          if (b.adminFollowUpAt === null) follow = null
          else if (typeof b.adminFollowUpAt === "string" && !Number.isNaN(Date.parse(b.adminFollowUpAt))) follow = new Date(b.adminFollowUpAt).toISOString()
          else return invalid("adminFollowUpAt", "invalid_date")
        }
        if (follow !== undefined) lead.adminFollowUpAt = follow
        if (hasHandled) lead.handledAt = b.handled ? (lead.handledAt ?? new Date(now).toISOString()) : null
        lead.updatedAt = new Date(now).toISOString()
        saveMockDb(db)
        return ok({ lead: leadOut(db, lead, admin, now, true) })
      }
      // E3
      if (action === "assign" && m === "POST") {
        if (!allow(ROLES.write)) return forbidden()
        const lead = findLead(db, id)
        if ("status" in lead) return lead
        if (!("adminId" in b)) return invalid("adminId", "required")
        const adminId = b.adminId
        if (adminId !== null) {
          if (typeof adminId !== "string" || !OBJECT_ID.test(adminId)) return invalid("adminId", "invalid_id")
          const known = adminId === admin.id || db.admins.some((a) => a._id === adminId)
          if (!known) return invalid("adminId", "unknown_admin", "No admin with that id.")
        }
        lead.adminAssigneeId = (adminId as string | null) ?? null
        lead.updatedAt = new Date(now).toISOString()
        saveMockDb(db)
        return ok({ lead: leadOut(db, lead, admin, now, true) })
      }
      // E4
      if (action === "notes" && m === "POST") {
        if (!allow(ROLES.read)) return forbidden()
        const lead = findLead(db, id)
        if ("status" in lead) return lead
        if (typeof b.note !== "string") return invalid("note", "required")
        const note = b.note.trim()
        if (!note) return invalid("note", "empty", "Write a note first.")
        if (note.length > 1000) return invalid("note", "too_long", "Notes can be up to 1,000 characters.", { max: 1000 })
        const row = {
          _id: nextId(db, "note"),
          leadId: id,
          adminId: admin.id,
          admin: { _id: admin.id, name: admin.name },
          note,
          createdAt: new Date(now).toISOString(),
        }
        db.adminNotes.push(row)
        saveMockDb(db)
        return ok(row, 201)
      }
      // E10
      if (action === "flag" && m === "POST") {
        if (!allow(ROLES.quality)) return forbidden()
        const lead = findLead(db, id)
        if ("status" in lead) return lead
        if (typeof b.reason !== "string") return invalid("reason", "required")
        const reason = b.reason.trim()
        if (!reason) return invalid("reason", "empty", "Give a reason.")
        if (reason.length > 500) return invalid("reason", "too_long", "Reasons can be up to 500 characters.", { max: 500 })
        lead.flaggedAt = new Date(now).toISOString()
        lead.flagReason = reason
        lead.updatedAt = lead.flaggedAt
        const abuseReportId = nextId(db, "abuse")
        db.abuseReports.push({ _id: abuseReportId, leadId: id, reason, createdBy: admin.id, createdAt: lead.flaggedAt })
        saveMockDb(db)
        return ok({ lead: leadOut(db, lead, admin, now, true), abuseReportId }, 201)
      }
    }
    return fail(404, "NOT_FOUND", `No demo route for ${m} ${path}.`)
  } catch (e) {
    if (e instanceof Invalid) return e.response
    throw e
  }
}
