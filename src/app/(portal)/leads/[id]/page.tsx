"use client"

import { use, useId, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { Flag, Phone, StickyNote, UserRound } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { StatusPill } from "@/components/admin/status-pill"
import { DetailBackLink, DetailCard } from "@/components/admin/detail-page-shell"
import { NotFoundCard } from "@/components/admin/not-found-card"
import { RejectionDialog } from "@/components/admin/rejection-dialog"
import { formatDateTime } from "@/components/admin/dashboard/dashboard-utils"
import { CrmComingSoon, CrmNoAccess, CrmPageHeader } from "@/components/admin/crm/crm-page-header"
import { DeliveryPill, LoadError, PreferredTimeCell, TierTag } from "@/components/admin/crm/lead-cells"
import { CHANNEL_LABEL, crmCan, isForbiddenError, leadCity, leadProgress, leadSubject, OBJECT_ID } from "@/components/admin/crm/crm-utils"
import type { AdminLead, AdminLeadActivity, AdminLeadNote } from "@/lib/crm/admin-types"
import { useCrmFeature } from "@/lib/crm/demo-mode"
import { useAdminSession } from "@/lib/admin-session"
import { getApiErrorCode, getApiErrorMessage } from "@/lib/api-error"
import { ROUTES } from "@/lib/routes"
import {
  useAddAdminLeadNoteMutation,
  useAssignAdminLeadMutation,
  useGetCrmAssigneesQuery,
  useFlagLeadMutation,
  useGetAdminLeadQuery,
  usePatchAdminLeadMutation,
} from "@/store/api/adminCrmApi"

const NOTE_MAX = 1000
const FLAG_MAX = 500

export default function LeadDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const role = useAdminSession((s) => s.adminUser?.role)
  const { available } = useCrmFeature("adminLeadDetail")

  return (
    <div className="space-y-4">
      <CrmPageHeader />
      <DetailBackLink href={ROUTES.leads} label="All leads" />
      {!crmCan(role, "leads") ? (
        <CrmNoAccess />
      ) : !available ? (
        <CrmComingSoon endpoint="E2" />
      ) : !OBJECT_ID.test(id) ? (
        <NotFoundCard label="Lead" id={id} />
      ) : (
        <LeadDetail id={id} />
      )}
    </div>
  )
}

/** E2 — GET /admin/leads/{id}, plus E3 / E4 / E5 / E10 actions. */
function LeadDetail({ id }: { id: string }) {
  const { data, isLoading, isError, error, refetch } = useGetAdminLeadQuery(id)

  if (getApiErrorCode(error) === "NOT_FOUND") return <NotFoundCard label="Lead" id={id} />
  if (isError && isForbiddenError(error)) return <CrmNoAccess />
  if (isLoading) return <div className="h-64 animate-pulse bg-brand-tertiary/60" aria-busy="true" aria-label="Loading lead" />
  if (isError || !data) return <LoadError what="this lead" message={getApiErrorMessage(error)} onRetry={() => refetch()} />

  const { lead, activities, adminNotes } = data
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-4">
        <LeadSummary lead={lead} />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <PartyCard title="Buyer" person={lead.buyer} href={lead.buyer ? ROUTES.userDetail(lead.buyer._id) : undefined} />
          <PartyCard
            title="Seller"
            person={lead.seller}
            tier={lead.seller.tier}
            href={ROUTES.userDetail(lead.seller._id)}
          />
          <SubjectCard lead={lead} />
        </div>
        <Timeline activities={activities} />
      </div>
      <div className="min-w-0 space-y-4">
        <AdminActions lead={lead} />
        <AdminNotes leadId={lead._id} notes={adminNotes} />
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-[11px] font-semibold uppercase tracking-wide text-brand-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-sm text-brand-secondary">{children}</dd>
    </div>
  )
}

function LeadSummary({ lead }: { lead: AdminLead }) {
  return (
    <DetailCard>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-serif text-xl font-bold text-brand-secondary">{leadSubject(lead)}</h2>
          <div className="mt-0.5 text-xs text-brand-secondary/60">
            {CHANNEL_LABEL[lead.channel] ?? lead.channel} · received {formatDateTime(lead.createdAt)}
          </div>
          <div className="mt-1 break-all font-mono text-[10px] text-brand-secondary/40">{lead._id}</div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <DeliveryPill delivery={lead.delivery} />
          {lead.handledAt && <StatusPill tone="success">Handled</StatusPill>}
          {lead.flaggedAt && <StatusPill tone="danger">Flagged</StatusPill>}
        </div>
      </div>
      {lead.message && (
        <blockquote className="mt-4 border-l-2 border-brand-primary/60 bg-brand-tertiary/40 px-3 py-2 text-sm text-brand-secondary">
          {lead.message}
        </blockquote>
      )}
      <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label="Preferred time">
          <PreferredTimeCell lead={lead} />
        </Field>
        <Field label="Seller's status">{leadProgress(lead)}</Field>
        <Field label="Admin follow-up">{lead.adminFollowUpAt ? formatDateTime(lead.adminFollowUpAt) : "—"}</Field>
      </dl>
      {lead.flaggedAt && (
        <p className="mt-4 border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:bg-red-950/30 dark:text-red-200">
          <b>Flagged {formatDateTime(lead.flaggedAt)}:</b> {lead.flagReason ?? "No reason given."}
        </p>
      )}
    </DetailCard>
  )
}

function PartyCard({
  title,
  person,
  tier,
  href,
}: {
  title: string
  person: { _id: string; name: string; mobile: string | null } | null
  tier?: AdminLead["seller"]["tier"]
  href?: string
}) {
  return (
    <section className="bg-card p-4 ring-1 ring-brand-border" aria-label={title}>
      <h3 className="text-[11px] font-semibold uppercase tracking-wide text-brand-muted-foreground">{title}</h3>
      {person ? (
        <div className="mt-2 space-y-1 text-sm">
          <div className="flex items-center gap-1.5 font-semibold text-brand-secondary">
            <UserRound className="h-3.5 w-3.5 shrink-0 text-brand-secondary/50" aria-hidden />
            {href ? (
              <Link href={href} className="hover:underline">
                {person.name}
              </Link>
            ) : (
              person.name
            )}
            {tier !== undefined && <TierTag tier={tier} />}
          </div>
          {person.mobile ? (
            <div className="flex items-center gap-1.5 text-xs text-brand-secondary/70">
              <Phone className="h-3 w-3 shrink-0" aria-hidden /> {person.mobile}
            </div>
          ) : (
            <div className="text-xs text-brand-secondary/45">Mobile hidden for your role</div>
          )}
          <div className="break-all font-mono text-[10px] text-brand-secondary/40">{person._id}</div>
        </div>
      ) : (
        <p className="mt-2 text-sm text-brand-muted-foreground">Not available.</p>
      )}
    </section>
  )
}

function SubjectCard({ lead }: { lead: AdminLead }) {
  return (
    <section className="bg-card p-4 ring-1 ring-brand-border" aria-label={lead.project ? "Project" : "Listing"}>
      <h3 className="text-[11px] font-semibold uppercase tracking-wide text-brand-muted-foreground">{lead.project ? "Project" : "Listing"}</h3>
      <div className="mt-2 space-y-1 text-sm">
        {lead.listing ? (
          <Link href={ROUTES.listingDetail(lead.listing._id)} className="font-semibold text-brand-secondary hover:underline">
            {lead.listing.title}
          </Link>
        ) : (
          <div className="font-semibold text-brand-secondary">{leadSubject(lead)}</div>
        )}
        <div className="text-xs text-brand-secondary/70">
          {[lead.project?.locality, leadCity(lead)].filter(Boolean).join(", ") || "—"}
        </div>
        <div className="break-all font-mono text-[10px] text-brand-secondary/40">{lead.listing?._id ?? lead.project?._id}</div>
      </div>
    </section>
  )
}

// ── timeline ────────────────────────────────────────────────────────────────
function activityText(a: AdminLeadActivity): { label: string; body?: string } {
  const p = a.payload ?? {}
  const s = (k: string) => (typeof p[k] === "string" ? (p[k] as string) : undefined)
  switch (a.type) {
    case "created":
      return { label: "Enquiry received", body: s("channel") ? `via ${CHANNEL_LABEL[s("channel") as AdminLead["channel"]] ?? s("channel")}` : undefined }
    case "status_changed":
    case "stage_changed":
      return { label: "Moved", body: `${humanize(s("from") ?? "?")} → ${humanize(s("to") ?? "?")}` }
    case "note":
      return { label: a.actorType === "seller" || a.actorType === "team_member" ? "Seller note" : "Note", body: s("note") }
    case "call_completed":
      return { label: "Call", body: [s("status"), typeof p.durationSec === "number" ? `${Math.round(p.durationSec / 60)} min` : null].filter(Boolean).join(" · ") }
    case "follow_up_set":
      return { label: "Follow-up set", body: s("followUpAt") ? formatDateTime(s("followUpAt")) : undefined }
    case "released":
      return { label: "Released to seller after renewal" }
    default:
      return { label: humanize(a.type) }
  }
}

function humanize(v: string) {
  const t = v.replace(/_/g, " ")
  return t.charAt(0).toUpperCase() + t.slice(1)
}

function Timeline({ activities }: { activities: AdminLeadActivity[] }) {
  return (
    <DetailCard>
      <h3 className="font-serif text-base font-bold text-brand-secondary">Timeline</h3>
      <p className="mt-0.5 text-xs text-brand-muted-foreground">Seller notes are private to the seller. They&apos;re shown here for dispute checks only.</p>
      {activities.length === 0 ? (
        <p className="mt-3 text-sm text-brand-muted-foreground">No activity yet.</p>
      ) : (
        <ol className="mt-4 space-y-3 border-l border-brand-border pl-4">
          {activities.map((a) => {
            const { label, body } = activityText(a)
            const sellerNote = label === "Seller note"
            return (
              <li key={a._id} className="relative">
                <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-brand-primary" aria-hidden />
                <div className="flex flex-wrap items-baseline gap-x-2 text-xs">
                  <span
                    className={
                      sellerNote
                        ? "bg-amber-100 px-1.5 py-px font-semibold text-amber-900 dark:bg-amber-900/30 dark:text-amber-200"
                        : "font-semibold text-brand-secondary"
                    }
                  >
                    {label}
                  </span>
                  <span className="text-brand-secondary/55">
                    {a.actorName ?? humanize(a.actorType)} · {formatDateTime(a.createdAt)}
                  </span>
                </div>
                {body && <p className="mt-0.5 whitespace-pre-wrap text-sm text-brand-secondary">{body}</p>}
              </li>
            )
          })}
        </ol>
      )}
    </DetailCard>
  )
}

// ── admin actions ───────────────────────────────────────────────────────────
const IST_OFFSET = "+05:30"

/** ISO → "YYYY-MM-DDTHH:mm" in IST for a datetime-local input. */
function toIstInput(iso: string | null) {
  if (!iso) return ""
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d)
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? ""
  return `${g("year")}-${g("month")}-${g("day")}T${g("hour")}:${g("minute")}`
}

function AdminActions({ lead }: { lead: AdminLead }) {
  const me = useAdminSession((s) => s.adminUser)
  const role = me?.role
  const assignFeature = useCrmFeature("adminAssign")
  const assigneesFeature = useCrmFeature("assignees")
  const patchFeature = useCrmFeature("adminLeadPatch")
  const flagFeature = useCrmFeature("flag")
  const canManage = crmCan(role, "manage")
  const canFlag = crmCan(role, "quality")
  const ids = useId()

  const [assign, assignState] = useAssignAdminLeadMutation()
  // E12: the admins a lead can go to. Until it's live: "Me" and "Unassigned" only.
  const { data: assignees = [] } = useGetCrmAssigneesQuery(undefined, {
    skip: !assigneesFeature.available || !crmCan(role, "manage"),
  })
  const [patch, patchState] = usePatchAdminLeadMutation()
  const [flag, flagState] = useFlagLeadMutation()

  const [followUp, setFollowUp] = useState(toIstInput(lead.adminFollowUpAt))
  const [seenFollow, setSeenFollow] = useState(lead.adminFollowUpAt)
  if (lead.adminFollowUpAt !== seenFollow) {
    setSeenFollow(lead.adminFollowUpAt)
    setFollowUp(toIstInput(lead.adminFollowUpAt))
  }
  const [flagOpen, setFlagOpen] = useState(false)
  const [flagReason, setFlagReason] = useState("")

  if (!canManage && !canFlag) return null

  const others = assignees.filter((a) => a._id !== me?.id)
  const currentValue = lead.adminAssigneeId ?? "none"
  const knownIds = new Set(["none", me?.id, ...others.map((a) => a._id)])

  const run = async (p: Promise<unknown>, done: string) => {
    try {
      await p
      toast.success(done)
      return true
    } catch (e) {
      toast.error(getApiErrorMessage(e) ?? "That didn't work. Please try again.")
      return false
    }
  }

  return (
    <DetailCard>
      <h3 className="font-serif text-base font-bold text-brand-secondary">Admin actions</h3>
      <p className="mt-0.5 text-xs text-brand-muted-foreground">Internal only. The buyer and seller never see these.</p>

      {canManage && (
        <div className="mt-4 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor={`${ids}-assign`} className="block text-[11px] font-semibold uppercase tracking-wide text-brand-muted-foreground">
              Assigned to
            </label>
            {assignFeature.available ? (
              <Select
                value={currentValue}
                disabled={assignState.isLoading}
                onValueChange={(v) => {
                  if (v === currentValue) return
                  run(assign({ id: lead._id, adminId: v === "none" ? null : v }).unwrap(), v === "none" ? "Lead unassigned." : "Lead assigned.")
                }}
              >
                <SelectTrigger id={`${ids}-assign`} size="sm" className="w-full bg-card">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Unassigned</SelectItem>
                  {me && <SelectItem value={me.id}>Me ({me.name})</SelectItem>}
                  {others.map((a) => (
                    <SelectItem key={a._id} value={a._id}>
                      {a.name} · {a.role.replace("_", " ")}
                    </SelectItem>
                  ))}
                  {!knownIds.has(currentValue) && (
                    <SelectItem value={currentValue}>{lead.adminAssignee?.name ?? `Admin …${currentValue.slice(-6)}`}</SelectItem>
                  )}
                </SelectContent>
              </Select>
            ) : (
              <p className="text-xs text-brand-muted-foreground">Coming soon (CRM spec §7 E3).</p>
            )}
          </div>

          <form
            className="space-y-1.5"
            onSubmit={(e) => {
              e.preventDefault()
              if (!followUp) return
              run(patch({ id: lead._id, adminFollowUpAt: `${followUp}:00.000${IST_OFFSET}` }).unwrap(), "Follow-up saved.")
            }}
          >
            <label htmlFor={`${ids}-follow`} className="block text-[11px] font-semibold uppercase tracking-wide text-brand-muted-foreground">
              Follow-up (IST)
            </label>
            {patchFeature.available ? (
              <div className="flex flex-wrap gap-2">
                <Input id={`${ids}-follow`} type="datetime-local" value={followUp} onChange={(e) => setFollowUp(e.target.value)} className="h-8 min-w-0 flex-1" />
                <Button type="submit" size="sm" disabled={!followUp || patchState.isLoading || followUp === toIstInput(lead.adminFollowUpAt)}>
                  Save
                </Button>
                {lead.adminFollowUpAt && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={patchState.isLoading}
                    onClick={() => run(patch({ id: lead._id, adminFollowUpAt: null }).unwrap(), "Follow-up cleared.")}
                  >
                    Clear
                  </Button>
                )}
              </div>
            ) : (
              <p className="text-xs text-brand-muted-foreground">Coming soon (CRM spec §7 E5).</p>
            )}
          </form>

          {patchFeature.available && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-brand-muted-foreground">Callback / visit</div>
              {lead.handledAt ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-brand-secondary">Handled {formatDateTime(lead.handledAt)}</span>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={patchState.isLoading}
                    onClick={() => run(patch({ id: lead._id, handled: false }).unwrap(), "Marked as not handled.")}
                  >
                    Undo
                  </Button>
                </div>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full"
                  disabled={patchState.isLoading}
                  onClick={() => run(patch({ id: lead._id, handled: true }).unwrap(), "Marked as handled.")}
                >
                  Mark handled
                </Button>
              )}
            </div>
          )}
        </div>
      )}

      {canFlag && (
        <div className="mt-4 space-y-1.5 border-t border-brand-border pt-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-brand-muted-foreground">Quality</div>
          {!flagFeature.available ? (
            <p className="text-xs text-brand-muted-foreground">Coming soon (CRM spec §7 E10).</p>
          ) : lead.flaggedAt ? (
            <p className="text-xs text-brand-secondary">Flagged as spam. An abuse report was opened for it.</p>
          ) : (
            <Button size="sm" variant="outline" className="w-full gap-1.5 text-red-700" onClick={() => setFlagOpen(true)}>
              <Flag className="h-3.5 w-3.5" /> Flag as spam
            </Button>
          )}
        </div>
      )}

      <RejectionDialog
        open={flagOpen}
        onOpenChange={setFlagOpen}
        title="Flag this lead as spam?"
        description="This marks the lead as flagged and opens an abuse report linked to it."
        reason={flagReason}
        onReasonChange={setFlagReason}
        maxLength={FLAG_MAX}
        placeholder="What's wrong with this lead?"
        isSubmitting={flagState.isLoading}
        confirmLabel="Flag lead"
        onConfirm={async () => {
          const okDone = await run(flag({ id: lead._id, reason: flagReason.trim() }).unwrap(), "Lead flagged and abuse report opened.")
          if (okDone) {
            setFlagOpen(false)
            setFlagReason("")
          }
        }}
      />
    </DetailCard>
  )
}

// ── admin notes ─────────────────────────────────────────────────────────────
function AdminNotes({ leadId, notes }: { leadId: string; notes: AdminLeadNote[] }) {
  const me = useAdminSession((s) => s.adminUser)
  const canWrite = crmCan(me?.role, "notes")
  const notesFeature = useCrmFeature("adminNotes")
  const [addNote, addState] = useAddAdminLeadNoteMutation()
  const [text, setText] = useState("")
  const ids = useId()
  const trimmed = text.trim()

  return (
    <DetailCard>
      <h3 className="flex items-center gap-1.5 font-serif text-base font-bold text-brand-secondary">
        <StickyNote className="h-4 w-4 text-brand-primary-dark" aria-hidden /> Admin notes
      </h3>
      <p className="mt-0.5 text-xs text-brand-muted-foreground">Never shown to the buyer or the seller.</p>

      {canWrite &&
        (notesFeature.available ? (
          <form
            className="mt-3 space-y-2"
            onSubmit={async (e) => {
              e.preventDefault()
              if (!trimmed) return
              try {
                await addNote({ id: leadId, note: trimmed }).unwrap()
                setText("")
                toast.success("Note added.")
              } catch (err) {
                toast.error(getApiErrorMessage(err) ?? "Couldn't add the note.")
              }
            }}
          >
            <label htmlFor={`${ids}-note`} className="sr-only">
              New admin note
            </label>
            <Textarea
              id={`${ids}-note`}
              rows={3}
              value={text}
              maxLength={NOTE_MAX}
              onChange={(e) => setText(e.target.value)}
              placeholder="Add a note for other admins…"
              disabled={addState.isLoading}
            />
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-brand-muted-foreground">
                {text.length}/{NOTE_MAX}
              </span>
              <Button type="submit" size="sm" disabled={!trimmed || addState.isLoading}>
                {addState.isLoading ? "Adding…" : "Add note"}
              </Button>
            </div>
          </form>
        ) : (
          <p className="mt-3 text-xs text-brand-muted-foreground">Adding notes is coming soon (CRM spec §7 E4).</p>
        ))}

      {notes.length === 0 ? (
        <p className="mt-3 text-sm text-brand-muted-foreground">No admin notes yet.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {notes.map((n) => (
            <li key={n._id} className="bg-brand-tertiary/40 p-3">
              <p className="whitespace-pre-wrap text-sm text-brand-secondary">{n.note}</p>
              <div className="mt-1 text-[10px] text-brand-secondary/55">
                {n.adminId === me?.id ? "You" : (n.admin?.name ?? `Admin …${n.adminId.slice(-6)}`)} · {formatDateTime(n.createdAt)}
              </div>
            </li>
          ))}
        </ul>
      )}
    </DetailCard>
  )
}
