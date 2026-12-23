"use client"

import { Suspense, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { DataTable, type DataTableColumn } from "@/components/admin/data-table"
import { parsePage, useSetUrlParams } from "@/components/admin/url-state"
import { formatDateTime } from "@/components/admin/dashboard/dashboard-utils"
import { CrmComingSoon, CrmNoAccess, CrmPageHeader } from "@/components/admin/crm/crm-page-header"
import {
  AssigneeCell,
  ChannelLabel,
  isLeadOverdue,
  LeadSubjectCell,
  LoadError,
  PreferredTimeCell,
  ServerPager,
  TierTag,
} from "@/components/admin/crm/lead-cells"
import { crmCan, isForbiddenError } from "@/components/admin/crm/crm-utils"
import type { AdminLead } from "@/lib/crm/admin-types"
import { useCrmFeature } from "@/lib/crm/demo-mode"
import { useAdminSession } from "@/lib/admin-session"
import { getApiErrorMessage } from "@/lib/api-error"
import { ROUTES } from "@/lib/routes"
import { useGetCallbackQueueQuery, usePatchAdminLeadMutation } from "@/store/api/adminCrmApi"

const PAGE_SIZE = 25

export default function CallbackQueuePage() {
  const role = useAdminSession((s) => s.adminUser?.role)
  const { available } = useCrmFeature("callbackQueue")
  return (
    <div className="space-y-4">
      <CrmPageHeader />
      {!crmCan(role, "queue") ? (
        <CrmNoAccess>The callback queue is for Super Admins and Ops.</CrmNoAccess>
      ) : !available ? (
        <CrmComingSoon endpoint="E6" />
      ) : (
        <Suspense fallback={null}>
          <Queue />
        </Suspense>
      )}
    </div>
  )
}

/**
 * E6 — GET /admin/crm/callback-queue: unhandled callback and site-visit
 * requests, earliest preferred time first. Overdue rows are tinted.
 */
function Queue() {
  const searchParams = useSearchParams()
  const setParams = useSetUrlParams()
  const page = parsePage(searchParams.get("page"))
  const me = useAdminSession((s) => s.adminUser)
  const { data, isLoading, isFetching, isError, error, refetch } = useGetCallbackQueueQuery({ page, limit: PAGE_SIZE })
  const patchFeature = useCrmFeature("adminLeadPatch")
  const [patch] = usePatchAdminLeadMutation()
  const [busyId, setBusyId] = useState<string | null>(null)

  if (isError && isForbiddenError(error)) return <CrmNoAccess />

  const leads = data?.leads ?? []
  const overdueCount = leads.filter((l) => isLeadOverdue(l)).length

  const markHandled = async (lead: AdminLead) => {
    setBusyId(lead._id)
    try {
      await patch({ id: lead._id, handled: true }).unwrap()
      toast.success(`Marked handled: ${lead.buyer?.name ?? "lead"}.`)
    } catch (e) {
      toast.error(getApiErrorMessage(e) ?? "Couldn't mark it handled.")
    } finally {
      setBusyId(null)
    }
  }

  const columns: DataTableColumn<AdminLead>[] = [
    { key: "preferred", header: "Preferred time", render: (l) => <PreferredTimeCell lead={l} /> },
    { key: "channel", header: "Type", render: (l) => <ChannelLabel channel={l.channel} /> },
    {
      key: "buyer",
      header: "Buyer",
      render: (l) => (
        <Link href={ROUTES.leadDetail(l._id)} className="text-xs hover:underline">
          <div className="font-semibold text-brand-secondary">{l.buyer?.name ?? "—"}</div>
          {l.buyer?.mobile && <div className="whitespace-nowrap text-[10px] text-brand-secondary/55">{l.buyer.mobile}</div>}
        </Link>
      ),
    },
    {
      key: "seller",
      header: "Seller",
      render: (l) => (
        <div className="whitespace-nowrap text-xs font-semibold text-brand-secondary">
          {l.seller.name}
          <TierTag tier={l.seller.tier} />
        </div>
      ),
    },
    { key: "subject", header: "Listing / project", render: (l) => <LeadSubjectCell lead={l} /> },
    { key: "received", header: "Received", render: (l) => <span className="whitespace-nowrap text-xs text-brand-secondary/60">{formatDateTime(l.createdAt)}</span> },
    { key: "assignee", header: "Assignee", render: (l) => <AssigneeCell lead={l} meId={me?.id} /> },
    {
      key: "action",
      header: "",
      render: (l) =>
        patchFeature.available ? (
          <Button size="sm" variant="outline" disabled={busyId === l._id} onClick={() => markHandled(l)}>
            {busyId === l._id ? "Saving…" : "Mark handled"}
          </Button>
        ) : null,
    },
  ]

  return (
    <div className="space-y-4">
      <p className="text-sm text-brand-muted-foreground" aria-live="polite">
        {data
          ? `${data.total.toLocaleString("en-IN")} waiting${overdueCount ? ` · ${overdueCount} overdue on this page` : ""}`
          : " "}
        {isFetching && data ? " · updating…" : ""}
      </p>
      {isError ? (
        <LoadError what="the callback queue" message={getApiErrorMessage(error)} onRetry={() => refetch()} />
      ) : (
        <>
          <DataTable
            ariaLabel="Callback and site-visit queue"
            columns={columns}
            rows={leads}
            rowKey={(l) => l._id}
            loading={isLoading}
            pageSize={Math.max(leads.length, 1)}
            rowClassName={(l) => (isLeadOverdue(l) ? "bg-red-50/70 dark:bg-red-950/25" : undefined)}
            emptyLabel="Nothing waiting. Every callback and site-visit request has been handled."
          />
          {data && (
            <ServerPager
              page={page}
              limit={PAGE_SIZE}
              total={data.total}
              hasMore={data.hasMore}
              busy={isFetching}
              onPage={(p) => {
                setParams({ page: p })
                window.scrollTo({ top: 0, behavior: "smooth" })
              }}
              label="Callback queue pagination"
            />
          )}
          <p className="text-[11px] text-brand-muted-foreground">Times are in IST. Open a buyer to see the full lead.</p>
        </>
      )}
    </div>
  )
}
