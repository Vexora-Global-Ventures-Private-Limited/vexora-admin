// Seeded, localStorage-backed sample data for CRM demo mode. Everything here
// is fictional: names, listings, projects and phone numbers (+91 90000 0XXXX).

import type {
  AdminLead,
  AdminLeadActivity,
  AdminLeadNote,
  AdminLeadPerson,
  AdminLeadSeller,
  LeadChannel,
  MercuryStatus,
  SellerTier,
  StageType,
} from "@/lib/crm/admin-types"
import type { AdminRole } from "@/lib/admin-session"

export const MOCK_DB_KEY = "vxa-crm-mock-v1"

export type MockAdmin = { _id: string; name: string; role: AdminRole }
export type MockSeller = AdminLeadSeller & { lapsedAt: string | null; city: string }
export type MockBuyer = AdminLeadPerson
export type MockListing = { _id: string; title: string; city: string; slug: string; sellerId: string }
export type MockProject = { _id: string; name: string; city: string; locality: string; sellerId: string }
/** Stored lead: the public shape minus the per-request joins. */
export type MockLead = Omit<AdminLead, "adminAssignee" | "overdue">

export type MockDb = {
  version: 1
  seededAt: string
  seq: number
  admins: MockAdmin[]
  sellers: MockSeller[]
  buyers: MockBuyer[]
  listings: MockListing[]
  projects: MockProject[]
  leads: MockLead[]
  activities: AdminLeadActivity[]
  adminNotes: AdminLeadNote[]
  abuseReports: { _id: string; leadId: string; reason: string; createdBy: string; createdAt: string }[]
}

// ── ids ─────────────────────────────────────────────────────────────────────
const KIND = { admin: "a0", seller: "b1", buyer: "c2", listing: "d3", project: "e4", lead: "f5", act: "a6", note: "b7", abuse: "c8", stage: "d9" }
function oid(kind: keyof typeof KIND, n: number) {
  return `${KIND[kind]}${n.toString(16).padStart(22, "0")}`
}
export function nextId(db: MockDb, kind: keyof typeof KIND) {
  db.seq += 1
  return oid(kind, 100000 + db.seq)
}

const phone = (n: number) => `+91 90000 0${String(n).padStart(4, "0")}`

// ── deterministic randomness ────────────────────────────────────────────────
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const HOUR = 3_600_000
const DAY = 24 * HOUR

const STAGES: { name: string; type: StageType }[] = [
  { name: "New", type: "open" },
  { name: "Contacted", type: "open" },
  { name: "Qualified", type: "open" },
  { name: "Visit", type: "open" },
  { name: "Negotiation", type: "open" },
  { name: "Won", type: "won" },
  { name: "Lost", type: "lost" },
]
const MERCURY: MercuryStatus[] = ["new", "contacted", "visit_scheduled", "negotiating", "closed"]

const MESSAGES = [
  "Is this still available? Looking to move in by March.",
  "Please share the final price and maintenance charges.",
  "Can I visit this weekend?",
  "Is the price negotiable? Interested for my parents.",
  "Need parking for two cars. Is that possible?",
  "Looking for a home loan tie-up. Which banks are approved?",
  null,
  "Please call after 6 pm.",
  "Is the society pet friendly?",
  null,
]
const SELLER_NOTES = [
  "Buyer wants a 10% discount. Told them the price is firm for now.",
  "Called twice, no answer. Will try again tomorrow morning.",
  "Visit fixed for Saturday 11 am.",
  "Buyer is comparing with another flat nearby.",
  "Shared floor plan and brochure on WhatsApp.",
]
const ADMIN_NOTE_TEXT = [
  "Buyer called support asking why the seller hasn't replied. Nudged the seller.",
  "Seller's membership lapsed. Good renewal call candidate.",
  "Checked the timeline: seller responded within the hour. No action needed.",
  "Buyer asked for a site visit on Sunday. Passed on to the seller.",
  "Possible duplicate: same buyer enquired twice on the same listing.",
]

export function seedMockDb(now = Date.now()): MockDb {
  const rand = mulberry32(20261220)
  const pick = <T,>(arr: T[]) => arr[Math.floor(rand() * arr.length)]
  const iso = (t: number) => new Date(t).toISOString()

  const db: MockDb = {
    version: 1,
    seededAt: iso(now),
    seq: 0,
    admins: [
      { _id: oid("admin", 1), name: "Priya K.", role: "ops" },
      { _id: oid("admin", 2), name: "Arjun S.", role: "ops" },
      { _id: oid("admin", 3), name: "Meera T.", role: "moderator" },
      { _id: oid("admin", 4), name: "Vikram B.", role: "super_admin" },
    ],
    sellers: [],
    buyers: [],
    listings: [],
    projects: [],
    leads: [],
    activities: [],
    adminNotes: [],
    abuseReports: [],
  }

  const sellerDefs: [string, SellerTier, string, number | null][] = [
    ["Kavita R.", "mercury", "Pune", null],
    ["Sanjay P.", "jupiter", "Mumbai", null],
    ["Neha D.", "venus", "Bengaluru", null],
    ["Imran K.", "mercury", "Thane", 12],
    ["Lakshmi V.", "jupiter", "Hyderabad", 5],
    ["Deepak J.", "mercury", "Pune", null],
    ["Farah A.", "venus", "Mumbai", null],
    ["Gaurav N.", "jupiter", "Bengaluru", 2],
  ]
  sellerDefs.forEach(([name, tier, city, lapsedDaysAgo], i) => {
    db.sellers.push({
      _id: oid("seller", i + 1),
      name,
      tier,
      city,
      mobile: phone(1100 + i),
      lapsedAt: lapsedDaysAgo == null ? null : iso(now - lapsedDaysAgo * DAY),
    })
  })
  const S = db.sellers

  const listingDefs: [string, string, number][] = [
    ["2 BHK in Baner", "Pune", 0],
    ["3 BHK in Kothrud", "Pune", 0],
    ["1 BHK in Andheri West", "Mumbai", 1],
    ["2 BHK sea-view flat in Bandra", "Mumbai", 1],
    ["Office space in Powai", "Mumbai", 1],
    ["2 BHK in Ghodbunder Road", "Thane", 3],
    ["Shop in Naupada", "Thane", 3],
    ["3 BHK in Gachibowli", "Hyderabad", 4],
    ["Villa plot in Kompally", "Hyderabad", 4],
    ["2 BHK in Wakad", "Pune", 5],
    ["Studio in Hinjewadi", "Pune", 5],
    ["3 BHK in Whitefield", "Bengaluru", 7],
    ["2 BHK in HSR Layout", "Bengaluru", 7],
  ]
  listingDefs.forEach(([title, city, si], i) => {
    db.listings.push({
      _id: oid("listing", i + 1),
      title,
      city,
      slug: title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""),
      sellerId: S[si]._id,
    })
  })
  const projectDefs: [string, string, string, number][] = [
    ["Sunrise Greens (demo)", "Bengaluru", "Sarjapur Road", 2],
    ["Lakeview Towers (demo)", "Bengaluru", "Hebbal", 2],
    ["Harbour Heights (demo)", "Mumbai", "Chembur", 6],
  ]
  projectDefs.forEach(([name, city, locality, si], i) => {
    db.projects.push({ _id: oid("project", i + 1), name, city, locality, sellerId: S[si]._id })
  })

  const buyerNames = [
    "Rohan M.", "Ananya S.", "Karthik R.", "Pooja N.", "Aditya G.", "Sneha P.", "Rahul S.", "Divya K.",
    "Siddharth T.", "Ishita B.", "Manish L.", "Ritika J.", "Varun H.", "Shreya C.", "Nikhil A.", "Tanvi D.",
    "Harsh V.", "Kavya I.", "Amit Y.", "Swati O.", "Yash E.", "Anjali F.", "Prakash U.", "Megha W.",
  ]
  buyerNames.forEach((name, i) => db.buyers.push({ _id: oid("buyer", i + 1), name, mobile: phone(2100 + i) }))
  const spammer: MockBuyer = { _id: oid("buyer", 99), name: "Test U.", mobile: phone(2999) }
  db.buyers.push(spammer)

  const channels: LeadChannel[] = ["whatsapp", "call", "callback", "site_visit", "enquiry_form"]
  let leadN = 0
  let actN = 0

  function addActivity(lead: MockLead, type: string, at: number, actorType: AdminLeadActivity["actorType"], payload: Record<string, unknown> = {}) {
    actN += 1
    const seller = S.find((s) => s._id === lead.seller._id)!
    db.activities.push({
      _id: oid("act", actN),
      leadId: lead._id,
      type,
      payload,
      actorType,
      actorId: actorType === "seller" ? seller._id : actorType === "buyer" ? (lead.buyer?._id ?? null) : null,
      actorName: actorType === "seller" ? seller.name : actorType === "buyer" ? (lead.buyer?.name ?? null) : "Vexora",
      createdAt: iso(at),
    })
  }

  function makeLead(opts: {
    at: number
    buyer: MockBuyer
    listing?: MockListing
    project?: MockProject
    channel: LeadChannel
    source?: string
  }): MockLead {
    leadN += 1
    const sellerId = opts.listing?.sellerId ?? opts.project!.sellerId
    const seller = S.find((s) => s._id === sellerId)!
    const lapsed = seller.lapsedAt ? new Date(seller.lapsedAt).getTime() : null
    const delivered = lapsed == null || opts.at < lapsed
    const wantsTime = opts.channel === "callback" || opts.channel === "site_visit"
    let preferredTime: number | null = null
    if (wantsTime) {
      // Some due soon, some in the past (→ overdue if nobody handled them).
      const offset = opts.channel === "callback" ? (2 + Math.floor(rand() * 30)) * HOUR : (1 + Math.floor(rand() * 4)) * DAY
      preferredTime = opts.at + offset
      // Round to the half hour like the website's time picker.
      preferredTime = Math.round(preferredTime / (30 * 60_000)) * 30 * 60_000
    }
    const isMercury = seller.tier === "mercury"
    const age = now - opts.at
    // Older delivered leads have moved further along.
    const progress = delivered ? Math.min(6, Math.floor((age / DAY / 6) * rand() * 3)) : 0
    const stageIdx = progress
    const lead: MockLead = {
      _id: oid("lead", leadN),
      channel: opts.channel,
      delivery: delivered ? "delivered" : "undelivered",
      mercuryStatus: isMercury ? MERCURY[Math.min(4, stageIdx)] : null,
      stage: isMercury
        ? null
        : { _id: `${KIND.stage}${seller._id.slice(-6)}${String(stageIdx).padStart(16, "0")}`, name: STAGES[stageIdx].name, type: STAGES[stageIdx].type },
      message: pick(MESSAGES),
      preferredTime: preferredTime == null ? null : iso(preferredTime),
      source: opts.source ?? (opts.project ? "project_page" : pick(["listing_page", "listing_page", "search", "featured_ad"])),
      createdAt: iso(opts.at),
      updatedAt: iso(opts.at),
      listing: opts.listing ? { _id: opts.listing._id, title: opts.listing.title, city: opts.listing.city, slug: opts.listing.slug } : null,
      project: opts.project ? { _id: opts.project._id, name: opts.project.name, city: opts.project.city, locality: opts.project.locality } : null,
      buyer: { ...opts.buyer },
      seller: { _id: seller._id, name: seller.name, tier: seller.tier, mobile: seller.mobile },
      adminAssigneeId: null,
      adminFollowUpAt: null,
      handledAt: null,
      flaggedAt: null,
      flagReason: null,
    }
    addActivity(lead, "created", opts.at, "buyer", { channel: opts.channel })
    if (delivered && progress > 0) {
      let t = opts.at + (1 + rand() * 5) * HOUR
      for (let s = 1; s <= progress && t < now; s++) {
        if (isMercury) addActivity(lead, "status_changed", t, "seller", { from: MERCURY[Math.min(4, s - 1)], to: MERCURY[Math.min(4, s)] })
        else addActivity(lead, "stage_changed", t, "seller", { from: STAGES[s - 1].name, to: STAGES[s].name })
        if (rand() < 0.35) addActivity(lead, "note", Math.min(now - 60_000, t + 20 * 60_000), "seller", { note: pick(SELLER_NOTES) })
        t += (4 + rand() * 30) * HOUR
      }
      lead.updatedAt = iso(Math.min(now - 60_000, t))
    }
    db.leads.push(lead)
    return lead
  }

  // 52 regular leads over the last ~45 days, weighted towards recent ones.
  for (let i = 0; i < 52; i++) {
    const at = now - Math.floor(Math.pow(rand(), 1.6) * 45 * DAY) - 20 * 60_000
    const buyer = db.buyers[Math.floor(rand() * buyerNames.length)]
    const useProject = rand() < 0.18
    const channel = i % 5 === 0 ? "callback" : i % 7 === 0 ? "site_visit" : pick(channels)
    makeLead({ at, buyer, channel, ...(useProject ? { project: pick(db.projects) } : { listing: pick(db.listings) }) })
  }
  // Make sure the callback queue has a few due in the next day.
  for (let i = 0; i < 4; i++) {
    const at = now - (2 + i * 3) * HOUR
    const l = makeLead({ at, buyer: db.buyers[i + 3], listing: db.listings[(i * 3) % db.listings.length], channel: i % 2 ? "site_visit" : "callback" })
    l.preferredTime = iso(Math.round((now + (3 + i * 5) * HOUR) / (30 * 60_000)) * 30 * 60_000)
  }

  // Duplicates: same buyer + same listing within 24 h.
  for (const [bi, li, gapH] of [[0, 0, 3], [5, 3, 9], [11, 7, 20]] as const) {
    const at = now - (4 + bi) * DAY
    makeLead({ at, buyer: db.buyers[bi], listing: db.listings[li], channel: "enquiry_form" })
    makeLead({ at: at + gapH * HOUR, buyer: db.buyers[bi], listing: db.listings[li], channel: "whatsapp" })
  }

  // Spam signal: one buyer contacting 5 different sellers inside 40 minutes.
  const spamAt = now - 26 * HOUR
  const spamListings = [db.listings[0], db.listings[2], db.listings[5], db.listings[7], db.listings[11]]
  const spamLeads = spamListings.map((listing, i) =>
    makeLead({ at: spamAt + i * 9 * 60_000, buyer: spammer, listing, channel: "enquiry_form", source: "search" }),
  )
  spamLeads.forEach((l) => (l.message = "Best price? Reply fast."))

  // Handled: most past-due callbacks / visits; the rest show as overdue.
  const timed = db.leads.filter((l) => l.preferredTime && new Date(l.preferredTime).getTime() < now)
  timed.forEach((l, i) => {
    if (i % 5 !== 1) l.handledAt = iso(Math.min(now - 30 * 60_000, new Date(l.preferredTime!).getTime() + 2 * HOUR))
  })

  // Admin assignment and follow-ups.
  const recent = [...db.leads].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  recent.slice(0, 30).forEach((l, i) => {
    if (i % 3 === 0) l.adminAssigneeId = db.admins[0]._id
    else if (i % 5 === 0) l.adminAssigneeId = db.admins[1]._id
    if (i % 6 === 0) l.adminFollowUpAt = iso(now + (i - 10) * 6 * HOUR)
  })

  // Flagged: the first spam lead, plus two others.
  const flag = (l: MockLead, reason: string, at: number) => {
    l.flaggedAt = iso(at)
    l.flagReason = reason
    db.abuseReports.push({ _id: oid("abuse", db.abuseReports.length + 1), leadId: l._id, reason, createdBy: db.admins[2]._id, createdAt: iso(at) })
  }
  flag(spamLeads[0], "Same message sent to many sellers within an hour.", spamAt + 3 * HOUR)
  flag(recent[8], "Buyer used abusive language with the seller on the call.", now - 2 * DAY)
  flag(recent[17], "Message asks for payment outside the platform.", now - 6 * DAY)

  // Admin notes.
  recent.slice(0, 20).forEach((l, i) => {
    if (i % 4 !== 1) return
    const admin = db.admins[i % 3]
    db.adminNotes.push({
      _id: oid("note", db.adminNotes.length + 1),
      leadId: l._id,
      adminId: admin._id,
      admin: { _id: admin._id, name: admin.name },
      note: ADMIN_NOTE_TEXT[db.adminNotes.length % ADMIN_NOTE_TEXT.length],
      createdAt: iso(Math.min(now - 10 * 60_000, new Date(l.createdAt).getTime() + 5 * HOUR)),
    })
  })

  db.seq = actN + leadN
  return db
}

// ── persistence ─────────────────────────────────────────────────────────────
let cache: MockDb | null = null

export function loadMockDb(): MockDb {
  if (cache) return cache
  if (typeof window !== "undefined") {
    try {
      const raw = window.localStorage.getItem(MOCK_DB_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as MockDb
        if (parsed?.version === 1 && Array.isArray(parsed.leads)) {
          cache = parsed
          return cache
        }
      }
    } catch {
      // Corrupt or unreadable — fall through to a fresh seed.
    }
  }
  cache = seedMockDb()
  saveMockDb(cache)
  return cache
}

export function saveMockDb(db: MockDb) {
  cache = db
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(MOCK_DB_KEY, JSON.stringify(db))
  } catch {
    // Storage full / disabled — keep working in memory.
  }
}

/** Throws the demo data away and re-seeds it relative to now. */
export function resetMockDb() {
  cache = null
  if (typeof window !== "undefined") window.localStorage.removeItem(MOCK_DB_KEY)
  return loadMockDb()
}

/** Demo admins the assign dropdown can offer (there's no admin-list endpoint). */
export function getMockAdmins(): MockAdmin[] {
  return loadMockDb().admins
}
