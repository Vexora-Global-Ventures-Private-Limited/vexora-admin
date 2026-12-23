"use client"

import { Suspense, useEffect, useId, useState } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { ChevronDown, Search } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { DataTable, type DataTableColumn } from "@/components/admin/data-table"
import { FilterBar } from "@/components/admin/filter-bar"
import { parsePage, useSetUrlParams } from "@/components/admin/url-state"
import { formatDateTime, istDayEnd, istDayStart, istToday } from "@/components/admin/dashboard/dashboard-utils"
import { CrmComingSoon, CrmNoAccess, CrmPageHeader } from "@/components/admin/crm/crm-page-header"
import {
  AssigneeCell,
  ChannelLabel,
  DeliveryPill,
  LeadStatePills,
  LeadSubjectCell,
  LoadError,
  PreferredTimeCell,
  ServerPager,
  TierTag,
} from "@/components/admin/crm/lead-cells"
import { CHANNEL_LABEL, CITIES, crmCan, isForbiddenError, OBJECT_ID } from "@/components/admin/crm/crm-utils"
import { LEAD_CHANNELS, type AdminLead, type AdminLeadSort, type LeadChannel } from "@/lib/crm/admin-types"
import { useCrmFeature } from "@/lib/crm/demo-mode"
import { useAdminSession } from "@/lib/admin-session"
import { getApiErrorMessage } from "@/lib/api-error"
import { ROUTES } from "@/lib/routes"
import { useGetAdminLeadsQuery } from "@/store/api/adminCrmApi"

const PAGE_SIZE = 25
const SEARCH_MAX = 100
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const SORTS: { value: AdminLeadSort; label: string }[] = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "preferred_time", label: "Preferred time" },
]

export default function LeadsPage() {
  return (
    <Suspense fallback={null}>
      <LeadsGate />
    </Suspense>
  )
}

function LeadsGate() {
  const role = useAdminSession((s) => s.adminUser?.role)
  const router = useRouter()
  const { available } = useCrmFeature("adminLeads")
  const isFinance = role === "finance"

  // Finance only gets the reports (CRM spec §1 rule 5).
  useEffect(() => {
    if (isFinance) router.replace(ROUTES.leadsReports)
  }, [isFinance, router])

  if (!crmCan(role, "leads")) {
    return (
      <div className="space-y-4">
        <CrmPageHeader />
        <CrmNoAccess>{isFinance ? "Opening lead reports…" : undefined}</CrmNoAccess>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <CrmPageHeader />
      {available ? <LeadsList /> : <CrmComingSoon endpoint="E1" />}
    </div>
  )
}

/**
 * E1 — GET /admin/leads. Every filter, the sort and the page live in the URL;
 * the server does the filtering and offset paging.
 */
function LeadsList() {
  const searchParams = useSearchParams()
  const setParams = useSetUrlParams()
  const router = useRouter()
  const me = useAdminSession((s) => s.adminUser)
  const ids = useId()

  const qParam = (searchParams.get("q") ?? "").slice(0, SEARCH_MAX)
  const cityParam = searchParams.get("city") ?? ""
  const city = CITIES.includes(cityParam) ? cityParam : undefined
  const channels = (searchParams.get("channel") ?? "")
    .split(",")
    .filter((c): c is LeadChannel => LEAD_CHANNELS.includes(c as LeadChannel))
  const deliveryParam = searchParams.get("delivery")
  const delivery = deliveryParam === "delivered" || deliveryParam === "undelivered" ? deliveryParam : undefined
  const handledParam = searchParams.get("handled")
  const handled = handledParam === "true" || handledParam === "false" ? handledParam : undefined
  const flaggedParam = searchParams.get("flagged")
  const flagged = flaggedParam === "true" || flaggedParam === "false" ? flaggedParam : undefined
  const assigneeParam = searchParams.get("assignee")
  const assignee = assigneeParam === "me" || assigneeParam === "unassigned" ? assigneeParam : undefined
  const sortParam = searchParams.get("sort") as AdminLeadSort | null
  const sort = SORTS.some((s) => s.value === sortParam) ? (sortParam as AdminLeadSort) : "newest"
  const fromDate = searchParams.get("from") ?? ""
  const toDate = searchParams.get("to") ?? ""
  const sellerParam = searchParams.get("sellerId") ?? ""
  const sellerId = OBJECT_ID.test(sellerParam) ? sellerParam : undefined
  const page = parsePage(searchParams.get("page"))
  const today = istToday()

  const [query, setQuery] = useState(qParam)
  const [seenQ, setSeenQ] = useState(qParam)
  if (qParam !== seenQ) {
    setSeenQ(qParam)
    setQuery(qParam)
  }
  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed === qParam) return
    const t = setTimeout(() => setParams({ q: trimmed, page: 1 }), 350)
    return () => clearTimeout(t)
  }, [query, qParam, setParams])

  const [draftFrom, setDraftFrom] = useState(fromDate)
  const [draftTo, setDraftTo] = useState(toDate)
  const [seenDates, setSeenDates] = useState(`${fromDate}|${toDate}`)
  if (`${fromDate}|${toDate}` !== seenDates) {
    setSeenDates(`${fromDate}|${toDate}`)
    setDraftFrom(fromDate)
    setDraftTo(toDate)
  }
  const dateError =
    draftFrom && draftTo && draftFrom > draftTo ? "“From” must be on or before “To”." : null
  const validFrom = DATE_RE.test(fromDate) ? istDayStart(fromDate) : undefined
  const validTo = DATE_RE.test(toDate) ? istDayEnd(toDate) : undefined
  const rangeOk = !fromDate || !toDate || fromDate <= toDate

  const { data, isLoading, isFetching, isError, error, refetch } = useGetAdminLeadsQuery({
    q: qParam || undefined,
    city,
    sellerId,
    channel: channels.length ? channels.join(",") : undefined,
    delivery,
    handled,
    flagged,
    adminAssigneeId: assignee,
    from: rangeOk ? validFrom : undefined,
    to: rangeOk ? validTo : undefined,
    sort,
    page,
    limit: PAGE_SIZE,
  })

  const leads = data?.leads ?? []
  const total = data?.total ?? 0
  const hasFilters = !!(qParam || sellerId || city || channels.length || delivery || handled || flagged || assignee || fromDate || toDate)

  const goToPage = (next: number) => {
    setParams({ page: next })
    window.scrollTo({ top: 0, behavior: "smooth" })
  }
  const toggleChannel = (c: LeadChannel, on: boolean) => {
    const next = on ? [...channels, c] : channels.filter((x) => x !== c)
    setParams({ channel: LEAD_CHANNELS.filter((x) => next.includes(x)).join(","), page: 1 })
  }

  const columns: DataTableColumn<AdminLead>[] = [
    {
      key: "received",
      header: "Received",
      render: (l) => (
        <div className="text-xs">
          <div className="whitespace-nowrap text-brand-secondary">{formatDateTime(l.createdAt)}</div>
          <div className="font-mono text-[10px] text-brand-secondary/40">…{l._id.slice(-8)}</div>
        </div>
      ),
    },
    {
      key: "buyer",
      header: "Buyer",
      render: (l) =>
        l.buyer ? (
          <div className="text-xs">
            <div className="font-semibold text-brand-secondary">{l.buyer.name}</div>
            {l.buyer.mobile && <div className="whitespace-nowrap text-[10px] text-brand-secondary/55">{l.buyer.mobile}</div>}
          </div>
        ) : (
          <span className="text-brand-secondary/40">—</span>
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
    { key: "channel", header: "Channel", render: (l) => <ChannelLabel channel={l.channel} /> },
    { key: "delivery", header: "Delivery", render: (l) => <DeliveryPill delivery={l.delivery} /> },
    { key: "preferred", header: "Preferred time", render: (l) => <PreferredTimeCell lead={l} /> },
    { key: "assignee", header: "Assignee", render: (l) => <AssigneeCell lead={l} meId={me?.id} /> },
    { key: "state", header: "State", render: (l) => <LeadStatePills lead={l} /> },
  ]

  const channelLabel =
    channels.length === 0 ? "All channels" : channels.length === 1 ? CHANNEL_LABEL[channels[0]] : `${channels.length} channels`

  if (isError && isForbiddenError(error)) return <CrmNoAccess />

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative min-w-[220px] max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-secondary/40" aria-hidden />
          <Input
            type="search"
            aria-label="Search leads"
            placeholder="Buyer, seller, listing, last 4 digits or lead id…"
            value={query}
            maxLength={SEARCH_MAX}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select value={sort} onValueChange={(v) => setParams({ sort: v === "newest" ? undefined : v, page: 1 })}>
          <SelectTrigger size="sm" className="w-[168px] bg-card" aria-label="Sort">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SORTS.map((s) => (
              <SelectItem key={s.value} value={s.value}>
                {s.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" className="w-[168px] justify-between bg-card font-normal" aria-label="Channels">
              {channelLabel} <ChevronDown className="h-4 w-4 opacity-50" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {LEAD_CHANNELS.map((c) => (
              <DropdownMenuCheckboxItem
                key={c}
                checked={channels.includes(c)}
                onCheckedChange={(v) => toggleChannel(c, !!v)}
                onSelect={(e) => e.preventDefault()}
              >
                {CHANNEL_LABEL[c]}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <FilterBar
          filters={[
            {
              key: "city",
              label: "Cities",
              value: city ?? "all",
              onChange: (v) => setParams({ city: v, page: 1 }),
              options: CITIES.map((c) => ({ label: c, value: c })),
            },
            {
              key: "delivery",
              label: "Delivery",
              value: delivery ?? "all",
              onChange: (v) => setParams({ delivery: v, page: 1 }),
              options: [
                { label: "Delivered", value: "delivered" },
                { label: "Waiting (seller lapsed)", value: "undelivered" },
              ],
            },
            {
              key: "handled",
              label: "Handling",
              value: handled ?? "all",
              onChange: (v) => setParams({ handled: v, page: 1 }),
              options: [
                { label: "Handled", value: "true" },
                { label: "Not handled", value: "false" },
              ],
            },
            {
              key: "assignee",
              label: "Assignees",
              value: assignee ?? "all",
              onChange: (v) => setParams({ assignee: v, page: 1 }),
              options: [
                { label: "Assigned to me", value: "me" },
                { label: "Unassigned", value: "unassigned" },
              ],
            },
            {
              key: "flagged",
              label: "Flags",
              value: flagged ?? "all",
              onChange: (v) => setParams({ flagged: v, page: 1 }),
              options: [
                { label: "Flagged", value: "true" },
                { label: "Not flagged", value: "false" },
              ],
            },
          ]}
        />
      </div>

      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (dateError) return
          setParams({ from: draftFrom, to: draftTo, page: 1 })
        }}
      >
        <div>
          <label htmlFor={`${ids}-from`} className="block text-[10px] font-semibold uppercase tracking-wide text-brand-muted-foreground">
            Received from
          </label>
          <Input id={`${ids}-from`} type="date" value={draftFrom} max={draftTo || today} onChange={(e) => setDraftFrom(e.target.value)} className="h-8 w-40" aria-invalid={!!dateError} />
        </div>
        <div>
          <label htmlFor={`${ids}-to`} className="block text-[10px] font-semibold uppercase tracking-wide text-brand-muted-foreground">
            To
          </label>
          <Input id={`${ids}-to`} type="date" value={draftTo} min={draftFrom || undefined} max={today} onChange={(e) => setDraftTo(e.target.value)} className="h-8 w-40" aria-invalid={!!dateError} />
        </div>
        <Button type="submit" size="sm" disabled={!!dateError}>
          Apply dates
        </Button>
        <span className="text-xs text-brand-muted-foreground" aria-live="polite">
          {data ? `${total.toLocaleString("en-IN")} lead${total === 1 ? "" : "s"}` : ""}
          {isFetching && data ? " · updating…" : ""}
        </span>
        {hasFilters && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => {
              setQuery("")
              setDraftFrom("")
              setDraftTo("")
              setParams({ q: undefined, sellerId: undefined, city: undefined, channel: undefined, delivery: undefined, handled: undefined, flagged: undefined, assignee: undefined, from: undefined, to: undefined, page: 1 })
            }}
          >
            Clear filters
          </Button>
        )}
      </form>
      {dateError && <p className="text-xs font-semibold text-red-600" role="alert">{dateError}</p>}
      {sellerId && (
        <p className="text-xs text-brand-muted-foreground">
          Showing one seller&apos;s leads.{" "}
          <button type="button" className="font-semibold text-brand-primary-dark underline" onClick={() => setParams({ sellerId: undefined, page: 1 })}>
            Show all sellers
          </button>
        </p>
      )}

      {isError ? (
        <LoadError what="leads" message={getApiErrorMessage(error)} onRetry={() => refetch()} />
      ) : (
        <>
          <DataTable
            ariaLabel="Leads"
            columns={columns}
            rows={leads}
            rowKey={(l) => l._id}
            loading={isLoading}
            pageSize={Math.max(leads.length, 1)}
            onRowClick={(l) => router.push(ROUTES.leadDetail(l._id))}
            rowClassName={(l) => (l.flaggedAt ? "bg-red-50/60 dark:bg-red-950/20" : undefined)}
            emptyLabel={hasFilters ? "No leads match these filters." : "No leads yet."}
          />
          {data && (
            <ServerPager page={page} limit={PAGE_SIZE} total={total} hasMore={data.hasMore} busy={isFetching} onPage={goToPage} label="Leads pagination" />
          )}
          <p className="text-[11px] text-brand-muted-foreground">Times and date filters are in IST. Click a row to open the lead.</p>
        </>
      )}
    </div>
  )
}
