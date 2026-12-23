"use client"

import { Suspense, useId, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { DataTable, type DataTableColumn } from "@/components/admin/data-table"
import { useSetUrlParams } from "@/components/admin/url-state"
import { formatDate, formatDateTime, istDayEnd, istDayStart, istToday } from "@/components/admin/dashboard/dashboard-utils"
import { CrmComingSoon, CrmNoAccess, CrmPageHeader } from "@/components/admin/crm/crm-page-header"
import { LoadError, TierTag } from "@/components/admin/crm/lead-cells"
import { CHANNEL_LABEL, crmCan, isForbiddenError } from "@/components/admin/crm/crm-utils"
import type { BreakdownGroupBy, BreakdownRow, DuplicateGroup, SpamSignal, UndeliveredSellerRow } from "@/lib/crm/admin-types"
import { useCrmFeature } from "@/lib/crm/demo-mode"
import { useAdminSession } from "@/lib/admin-session"
import { getApiErrorMessage } from "@/lib/api-error"
import { ROUTES } from "@/lib/routes"
import { useGetBreakdownReportQuery, useGetDuplicatesQuery, useGetUndeliveredReportQuery } from "@/store/api/adminCrmApi"

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

export default function LeadReportsPage() {
  return (
    <div className="space-y-4">
      <CrmPageHeader />
      <Suspense fallback={null}>
        <ReportTabs />
      </Suspense>
    </div>
  )
}

function ReportTabs() {
  const role = useAdminSession((s) => s.adminUser?.role)
  const searchParams = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const tabs = [
    { value: "undelivered", label: "Undelivered", show: crmCan(role, "reports") },
    { value: "breakdown", label: "Breakdown", show: crmCan(role, "reports") },
    { value: "duplicates", label: "Duplicates & spam", show: crmCan(role, "quality") },
  ].filter((t) => t.show)

  if (tabs.length === 0) return <CrmNoAccess />
  const requested = searchParams.get("tab")
  const tab = tabs.some((t) => t.value === requested) ? requested! : tabs[0].value

  return (
    <Tabs value={tab} onValueChange={(v) => router.replace(`${pathname}?tab=${v}`, { scroll: false })} className="space-y-4">
      <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1 sm:w-auto">
        {tabs.map((t) => (
          <TabsTrigger key={t.value} value={t.value}>
            {t.label}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="undelivered">{tab === "undelivered" && <UndeliveredTab />}</TabsContent>
      <TabsContent value="breakdown">{tab === "breakdown" && <BreakdownTab />}</TabsContent>
      <TabsContent value="duplicates">{tab === "duplicates" && <DuplicatesTab />}</TabsContent>
    </Tabs>
  )
}

// ── shared date range (IST days, kept in the URL) ───────────────────────────
function useDateRange() {
  const searchParams = useSearchParams()
  const fromDate = searchParams.get("from") ?? ""
  const toDate = searchParams.get("to") ?? ""
  const ok = (!fromDate || DATE_RE.test(fromDate)) && (!toDate || DATE_RE.test(toDate)) && (!fromDate || !toDate || fromDate <= toDate)
  return {
    fromDate,
    toDate,
    from: ok && fromDate ? istDayStart(fromDate) : undefined,
    to: ok && toDate ? istDayEnd(toDate) : undefined,
  }
}

function DateRangeForm({ fromDate, toDate }: { fromDate: string; toDate: string }) {
  const setParams = useSetUrlParams()
  const ids = useId()
  const today = istToday()
  const [draftFrom, setDraftFrom] = useState(fromDate)
  const [draftTo, setDraftTo] = useState(toDate)
  const [seen, setSeen] = useState(`${fromDate}|${toDate}`)
  if (`${fromDate}|${toDate}` !== seen) {
    setSeen(`${fromDate}|${toDate}`)
    setDraftFrom(fromDate)
    setDraftTo(toDate)
  }
  const error = draftFrom && draftTo && draftFrom > draftTo ? "“From” must be on or before “To”." : null
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!error) setParams({ from: draftFrom, to: draftTo })
      }}
    >
      <div>
        <label htmlFor={`${ids}-from`} className="block text-[10px] font-semibold uppercase tracking-wide text-brand-muted-foreground">
          From
        </label>
        <Input id={`${ids}-from`} type="date" value={draftFrom} max={draftTo || today} onChange={(e) => setDraftFrom(e.target.value)} className="h-8 w-40" aria-invalid={!!error} />
      </div>
      <div>
        <label htmlFor={`${ids}-to`} className="block text-[10px] font-semibold uppercase tracking-wide text-brand-muted-foreground">
          To
        </label>
        <Input id={`${ids}-to`} type="date" value={draftTo} min={draftFrom || undefined} max={today} onChange={(e) => setDraftTo(e.target.value)} className="h-8 w-40" aria-invalid={!!error} />
      </div>
      <Button type="submit" size="sm" disabled={!!error}>
        Apply dates
      </Button>
      {(fromDate || toDate) && (
        <Button type="button" size="sm" variant="ghost" onClick={() => setParams({ from: undefined, to: undefined })}>
          All time
        </Button>
      )}
      {error && (
        <p className="w-full text-xs font-semibold text-red-600" role="alert">
          {error}
        </p>
      )}
    </form>
  )
}

// ── E7 undelivered ──────────────────────────────────────────────────────────
function UndeliveredTab() {
  const { available } = useCrmFeature("undeliveredReport")
  const role = useAdminSession((s) => s.adminUser?.role)
  const { data, isLoading, isError, error, refetch } = useGetUndeliveredReportQuery(undefined, { skip: !available })
  if (!available) return <CrmComingSoon endpoint="E7" />
  if (isError && isForbiddenError(error)) return <CrmNoAccess />
  if (isError) return <LoadError what="the undelivered report" message={getApiErrorMessage(error)} onRetry={() => refetch()} />

  const rows = data?.sellers ?? []
  const totalWaiting = rows.reduce((a, r) => a + r.waitingLeads, 0)
  const canOpenLeads = crmCan(role, "leads")
  const columns: DataTableColumn<UndeliveredSellerRow>[] = [
    {
      key: "seller",
      header: "Seller",
      render: (r) => (
        <div className="text-xs">
          <Link href={ROUTES.userDetail(r.seller._id)} className="font-semibold text-brand-secondary hover:underline">
            {r.seller.name}
          </Link>
          <TierTag tier={r.seller.tier} />
          {r.seller.mobile && <div className="whitespace-nowrap text-[10px] text-brand-secondary/55">{r.seller.mobile}</div>}
        </div>
      ),
    },
    {
      key: "waiting",
      header: "Leads waiting",
      sortable: true,
      sortValue: (r) => r.waitingLeads,
      render: (r) =>
        canOpenLeads ? (
          <Link href={`${ROUTES.leads}?delivery=undelivered&sellerId=${r.seller._id}`} className="font-semibold text-brand-primary-dark hover:underline">
            {r.waitingLeads}
          </Link>
        ) : (
          <span className="font-semibold text-brand-secondary">{r.waitingLeads}</span>
        ),
    },
    { key: "oldest", header: "Oldest waiting", sortable: true, sortValue: (r) => r.oldestWaitingAt, render: (r) => <span className="whitespace-nowrap text-xs">{formatDateTime(r.oldestWaitingAt)}</span> },
    { key: "lapsed", header: "Membership lapsed", render: (r) => <span className="whitespace-nowrap text-xs">{formatDate(r.lapsedAt)}</span> },
  ]
  return (
    <div className="space-y-3">
      <p className="text-sm text-brand-muted-foreground">
        Sellers whose membership lapsed while buyers kept contacting them. The leads are released when they renew, so these are good renewal calls.
        {data ? ` ${rows.length} seller${rows.length === 1 ? "" : "s"}, ${totalWaiting} lead${totalWaiting === 1 ? "" : "s"} waiting.` : ""}
      </p>
      <DataTable
        ariaLabel="Sellers with waiting leads"
        columns={columns}
        rows={rows}
        rowKey={(r) => r.seller._id}
        loading={isLoading}
        pageSize={20}
        defaultSortKey="waiting"
        defaultSortDirection="desc"
        emptyLabel="No sellers have leads waiting."
      />
    </div>
  )
}

// ── E8 breakdown ────────────────────────────────────────────────────────────
const GROUPS: { value: BreakdownGroupBy; label: string }[] = [
  { value: "listing", label: "Listing / project" },
  { value: "seller", label: "Seller" },
  { value: "channel", label: "Channel" },
  { value: "city", label: "City" },
  { value: "source", label: "Source" },
]

function pct(n: number, d: number) {
  return d ? `${Math.round((n / d) * 100)}%` : "—"
}

function BreakdownTab() {
  const { available } = useCrmFeature("breakdownReport")
  const searchParams = useSearchParams()
  const setParams = useSetUrlParams()
  const groupParam = searchParams.get("groupBy") as BreakdownGroupBy | null
  const groupBy = GROUPS.some((g) => g.value === groupParam) ? groupParam! : "listing"
  const range = useDateRange()
  const { data, isLoading, isFetching, isError, error, refetch } = useGetBreakdownReportQuery(
    { groupBy, from: range.from, to: range.to },
    { skip: !available },
  )
  if (!available) return <CrmComingSoon endpoint="E8" />
  if (isError && isForbiddenError(error)) return <CrmNoAccess />

  const rows = data?.rows ?? []
  const max = Math.max(1, ...rows.map((r) => r.leads))
  const groupLabel = GROUPS.find((g) => g.value === groupBy)!.label
  const columns: DataTableColumn<BreakdownRow>[] = [
    {
      key: "label",
      header: groupLabel,
      sortable: true,
      sortValue: (r) => r.label,
      render: (r) => <span className="text-xs font-semibold text-brand-secondary">{groupBy === "channel" ? (CHANNEL_LABEL[r.key as keyof typeof CHANNEL_LABEL] ?? r.label) : r.label}</span>,
    },
    {
      key: "leads",
      header: "Leads",
      sortable: true,
      sortValue: (r) => r.leads,
      render: (r) => (
        <div className="flex min-w-[120px] items-center gap-2">
          <span className="w-8 text-right text-xs font-semibold tabular-nums text-brand-secondary">{r.leads}</span>
          <span className="h-1.5 flex-1 bg-brand-tertiary" aria-hidden>
            <span className="block h-full bg-brand-primary" style={{ width: `${(r.leads / max) * 100}%` }} />
          </span>
        </div>
      ),
    },
    { key: "delivered", header: "Delivered", sortable: true, sortValue: (r) => r.delivered, render: (r) => <span className="text-xs tabular-nums">{r.delivered} <span className="text-brand-secondary/50">({pct(r.delivered, r.leads)})</span></span> },
    { key: "won", header: "Won", sortable: true, sortValue: (r) => r.won, render: (r) => <span className="text-xs tabular-nums">{r.won} <span className="text-brand-secondary/50">({pct(r.won, r.leads)})</span></span> },
  ]

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <span className="block text-[10px] font-semibold uppercase tracking-wide text-brand-muted-foreground">Group by</span>
          <Select value={groupBy} onValueChange={(v) => setParams({ groupBy: v === "listing" ? undefined : v })}>
            <SelectTrigger size="sm" className="w-[168px] bg-card" aria-label="Group by">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {GROUPS.map((g) => (
                <SelectItem key={g.value} value={g.value}>
                  {g.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <DateRangeForm fromDate={range.fromDate} toDate={range.toDate} />
      </div>
      {isError ? (
        <LoadError what="the breakdown" message={getApiErrorMessage(error)} onRetry={() => refetch()} />
      ) : (
        <>
          {data && (
            <dl className="grid grid-cols-3 gap-3 sm:max-w-md">
              {[
                { label: "Leads", value: data.totals.leads },
                { label: "Delivered", value: data.totals.delivered },
                { label: "Won", value: data.totals.won },
              ].map((t) => (
                <div key={t.label} className="flex flex-col-reverse bg-card p-3 ring-1 ring-brand-border">
                  <dt className="text-[10px] uppercase tracking-wide text-brand-secondary/55">{t.label}</dt>
                  <dd className="font-serif text-xl font-bold text-brand-secondary">{t.value.toLocaleString("en-IN")}</dd>
                </div>
              ))}
            </dl>
          )}
          <DataTable
            ariaLabel={`Leads by ${groupLabel.toLowerCase()}`}
            columns={columns}
            rows={rows}
            rowKey={(r) => r.key}
            loading={isLoading || (isFetching && !data)}
            pageSize={25}
            defaultSortKey="leads"
            defaultSortDirection="desc"
            emptyLabel="No leads in this period."
          />
          <p className="text-[11px] text-brand-muted-foreground">
            Dates are IST days of when the lead arrived. “Won” counts Jupiter / Venus leads in a Won stage and Mercury leads marked Closed.
          </p>
        </>
      )}
    </div>
  )
}

// ── E9 duplicates & spam ────────────────────────────────────────────────────
function DuplicatesTab() {
  const { available } = useCrmFeature("duplicates")
  const range = useDateRange()
  const { data, isLoading, isError, error, refetch } = useGetDuplicatesQuery({ from: range.from, to: range.to }, { skip: !available })
  if (!available) return <CrmComingSoon endpoint="E9" />
  if (isError && isForbiddenError(error)) return <CrmNoAccess />

  const dupColumns: DataTableColumn<DuplicateGroup>[] = [
    {
      key: "buyer",
      header: "Buyer",
      render: (g) => (
        <div className="text-xs">
          <div className="font-semibold text-brand-secondary">{g.buyer.name}</div>
          {g.buyer.mobile && <div className="text-[10px] text-brand-secondary/55">{g.buyer.mobile}</div>}
        </div>
      ),
    },
    { key: "subject", header: "Listing / project", render: (g) => <span className="text-xs">{g.listing?.title ?? g.project?.name ?? "—"}</span> },
    {
      key: "leads",
      header: "Leads",
      render: (g) => (
        <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-xs">
          {g.leads.map((l) => (
            <Link key={l._id} href={ROUTES.leadDetail(l._id)} className="whitespace-nowrap text-brand-primary-dark hover:underline">
              {CHANNEL_LABEL[l.channel] ?? l.channel} · {formatDateTime(l.createdAt)}
            </Link>
          ))}
        </div>
      ),
    },
  ]
  const spamColumns: DataTableColumn<SpamSignal>[] = [
    {
      key: "buyer",
      header: "Buyer",
      render: (s) => (
        <div className="text-xs">
          <div className="font-semibold text-brand-secondary">{s.buyer.name}</div>
          {s.buyer.mobile && <div className="text-[10px] text-brand-secondary/55">{s.buyer.mobile}</div>}
        </div>
      ),
    },
    { key: "sellers", header: "Sellers contacted", render: (s) => <span className="text-xs font-semibold text-red-700 dark:text-red-400">{s.sellerCount}</span> },
    { key: "count", header: "Leads", render: (s) => <span className="text-xs">{s.leadCount}</span> },
    { key: "window", header: "Between", render: (s) => <span className="whitespace-nowrap text-xs">{formatDateTime(s.windowStart)} – {formatDateTime(s.windowEnd).replace(/^.*?, /, "")}</span> },
    {
      key: "open",
      header: "",
      render: (s) => (
        <Link href={`${ROUTES.leadDetail(s.leadIds[0])}`} className="text-xs font-semibold text-brand-primary-dark hover:underline">
          Review first lead
        </Link>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <DateRangeForm fromDate={range.fromDate} toDate={range.toDate} />
      {isError ? (
        <LoadError what="duplicate checks" message={getApiErrorMessage(error)} onRetry={() => refetch()} />
      ) : (
        <>
          <section className="space-y-2" aria-labelledby="dup-heading">
            <h2 id="dup-heading" className="font-serif text-base font-bold text-brand-secondary">
              Duplicates {data ? `(${data.duplicates.length})` : ""}
            </h2>
            <p className="text-xs text-brand-muted-foreground">The same buyer contacting the same listing or project more than once within 24 hours.</p>
            <DataTable
              ariaLabel="Duplicate leads"
              columns={dupColumns}
              rows={data?.duplicates ?? []}
              rowKey={(g) => g.leads.map((l) => l._id).join("-")}
              loading={isLoading}
              pageSize={10}
              emptyLabel="No duplicates in this period."
            />
          </section>
          <section className="space-y-2" aria-labelledby="spam-heading">
            <h2 id="spam-heading" className="font-serif text-base font-bold text-brand-secondary">
              Possible spam {data ? `(${data.spam.length})` : ""}
            </h2>
            <p className="text-xs text-brand-muted-foreground">
              Buyers who contacted more than {data?.spamThreshold ?? "N"} different sellers within one hour. Open a lead to flag it.
            </p>
            <DataTable
              ariaLabel="Possible spam buyers"
              columns={spamColumns}
              rows={data?.spam ?? []}
              rowKey={(s) => `${s.buyer._id}-${s.windowStart}`}
              loading={isLoading}
              pageSize={10}
              emptyLabel="No spam signals in this period."
            />
          </section>
        </>
      )}
    </div>
  )
}
