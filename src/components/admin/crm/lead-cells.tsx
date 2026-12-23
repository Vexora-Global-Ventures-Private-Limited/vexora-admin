"use client"

import { Button } from "@/components/ui/button"
import { StatusPill } from "@/components/admin/status-pill"
import { formatDateTime } from "@/components/admin/dashboard/dashboard-utils"
import type { AdminLead, AdminLeadSeller } from "@/lib/crm/admin-types"
import { CHANNEL_LABEL, leadCity, leadSubject, TIER_NAME } from "./crm-utils"

export function TierTag({ tier }: { tier: AdminLeadSeller["tier"] }) {
  if (!tier) return null
  return (
    <span className="ml-1 inline-block bg-brand-primary/10 px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-brand-primary-dark">
      {TIER_NAME[tier] ?? tier}
    </span>
  )
}

export function DeliveryPill({ delivery }: { delivery: AdminLead["delivery"] }) {
  return delivery === "delivered" ? (
    <StatusPill tone="success">Delivered</StatusPill>
  ) : (
    <StatusPill tone="warning">Waiting (seller lapsed)</StatusPill>
  )
}

export function LeadSubjectCell({ lead }: { lead: Pick<AdminLead, "listing" | "project"> }) {
  const city = leadCity(lead)
  return (
    <div className="max-w-[220px] text-xs">
      <div className="truncate font-semibold text-brand-secondary" title={leadSubject(lead)}>
        {leadSubject(lead)}
      </div>
      <div className="text-[10px] text-brand-secondary/55">
        {lead.project ? "Project · " : ""}
        {city ?? ""}
      </div>
    </div>
  )
}

export function ChannelLabel({ channel }: { channel: AdminLead["channel"] }) {
  return <span className="text-xs text-brand-secondary">{CHANNEL_LABEL[channel] ?? channel}</span>
}

export function isLeadOverdue(lead: Pick<AdminLead, "overdue" | "handledAt" | "preferredTime">) {
  if (typeof lead.overdue === "boolean") return lead.overdue
  return !lead.handledAt && !!lead.preferredTime && new Date(lead.preferredTime).getTime() < Date.now()
}

export function PreferredTimeCell({ lead }: { lead: Pick<AdminLead, "overdue" | "handledAt" | "preferredTime"> }) {
  if (!lead.preferredTime) return <span className="text-brand-secondary/40">—</span>
  const overdue = isLeadOverdue(lead)
  return (
    <div className="text-xs">
      <div className={overdue ? "font-semibold text-red-700 dark:text-red-400" : "text-brand-secondary"}>{formatDateTime(lead.preferredTime)}</div>
      {overdue && <div className="text-[10px] font-semibold uppercase tracking-wide text-red-700 dark:text-red-400">Overdue</div>}
    </div>
  )
}

export function AssigneeCell({ lead, meId }: { lead: Pick<AdminLead, "adminAssigneeId" | "adminAssignee">; meId?: string }) {
  if (!lead.adminAssigneeId) return <span className="text-xs text-brand-secondary/45">Unassigned</span>
  if (lead.adminAssigneeId === meId) return <span className="text-xs font-semibold text-brand-secondary">You</span>
  return <span className="text-xs text-brand-secondary">{lead.adminAssignee?.name ?? `Admin …${lead.adminAssigneeId.slice(-6)}`}</span>
}

export function LeadStatePills({ lead }: { lead: Pick<AdminLead, "handledAt" | "flaggedAt"> }) {
  if (!lead.handledAt && !lead.flaggedAt) return <span className="text-brand-secondary/40">—</span>
  return (
    <div className="flex flex-col gap-0.5">
      {lead.handledAt && <StatusPill tone="success">Handled</StatusPill>}
      {lead.flaggedAt && <StatusPill tone="danger">Flagged</StatusPill>}
    </div>
  )
}

/** Prev / Next for offset-paged admin lists (same look as the Users page). */
export function ServerPager({
  page,
  limit,
  total,
  hasMore,
  busy,
  onPage,
  label,
}: {
  page: number
  limit: number
  total: number
  hasMore: boolean
  busy?: boolean
  onPage: (page: number) => void
  label: string
}) {
  const totalPages = Math.max(1, Math.ceil(total / limit))
  if (totalPages <= 1 && page <= 1) return null
  if (page > totalPages && total > 0) {
    return (
      <div className="text-center text-sm text-brand-muted-foreground">
        Nothing on page {page}.{" "}
        <button type="button" className="font-semibold text-brand-primary-dark underline" onClick={() => onPage(1)}>
          Go to page 1
        </button>
      </div>
    )
  }
  return (
    <nav className="flex flex-wrap items-center justify-between gap-2 text-xs text-brand-muted-foreground" aria-label={label}>
      <span>
        Showing {total === 0 ? 0 : (page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total.toLocaleString("en-IN")}
      </span>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" disabled={page <= 1 || busy} onClick={() => onPage(page - 1)}>
          Prev
        </Button>
        <span className="font-semibold text-brand-secondary">
          Page {page} of {totalPages}
        </span>
        <Button size="sm" variant="outline" disabled={!hasMore || busy} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </nav>
  )
}

export function LoadError({ what, message, onRetry }: { what: string; message?: string; onRetry: () => void }) {
  return (
    <div className="border border-red-200 bg-card p-6 text-center text-sm">
      <p className="font-semibold text-red-700">Couldn&apos;t load {what}.</p>
      <p className="mt-1 text-brand-muted-foreground">{message ?? "Please try again."}</p>
      <Button className="mt-3" variant="outline" size="sm" onClick={onRetry}>
        Retry
      </Button>
    </div>
  )
}
