"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { toast } from "sonner"
import { FlaskConical, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { demoAllowed, useCrmDemo, useCrmDemoStore } from "@/lib/crm/demo-mode"
import { resetMockDb } from "@/lib/crm/mock"
import { useAdminSession } from "@/lib/admin-session"
import { ROUTES } from "@/lib/routes"
import { baseApi } from "@/store/api/baseApi"
import { useAppDispatch } from "@/store/hooks"
import { cn } from "@/lib/utils"
import { crmCan } from "./crm-utils"

const CRM_TAGS = ["CrmLeads", "CrmLead", "CrmReports", "Dashboard"] as const

/** Demo-mode switch + "Reset demo data". Renders nothing in production builds. */
export function CrmDemoSwitch() {
  const enabled = useCrmDemo()
  const setEnabled = useCrmDemoStore((s) => s.setEnabled)
  const dispatch = useAppDispatch()
  if (!demoAllowed) return null

  const refresh = () => dispatch(baseApi.util.invalidateTags([...CRM_TAGS]))

  return (
    <div className="flex flex-wrap items-center gap-2 border border-dashed border-brand-primary/60 bg-brand-primary/5 px-3 py-1.5 text-xs">
      <FlaskConical className="h-3.5 w-3.5 text-brand-primary-dark" aria-hidden />
      <label className="flex cursor-pointer items-center gap-2 font-semibold text-brand-secondary">
        Demo mode
        <Switch
          checked={enabled}
          onCheckedChange={(v) => {
            setEnabled(v)
            refresh()
          }}
          aria-describedby="crm-demo-hint"
        />
      </label>
      <span id="crm-demo-hint" className="text-brand-muted-foreground">
        {enabled ? "Sample data in this browser only. Nothing is sent to the server." : "Local builds only."}
      </span>
      {enabled && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-6 gap-1 px-2 text-xs"
          onClick={() => {
            resetMockDb()
            refresh()
            toast.success("Demo data reset.")
          }}
        >
          <RotateCcw className="h-3 w-3" /> Reset demo data
        </Button>
      )}
    </div>
  )
}

/** Sub-navigation shared by the Leads pages, filtered by role. */
export function CrmPageHeader() {
  const role = useAdminSession((s) => s.adminUser?.role)
  const pathname = usePathname()
  const tabs = [
    { href: ROUTES.leads, label: "All leads", show: crmCan(role, "leads"), active: pathname === ROUTES.leads || /^\/leads\/[a-f0-9]{24}/i.test(pathname) },
    { href: ROUTES.leadsCallbackQueue, label: "Callback queue", show: crmCan(role, "queue"), active: pathname.startsWith(ROUTES.leadsCallbackQueue) },
    { href: ROUTES.leadsReports, label: "Reports", show: crmCan(role, "reports") || crmCan(role, "quality"), active: pathname.startsWith(ROUTES.leadsReports) },
  ].filter((t) => t.show)

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <nav aria-label="Leads sections" className="flex flex-wrap gap-1">
        {tabs.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            aria-current={t.active ? "page" : undefined}
            className={cn(
              "px-3 py-1.5 text-sm font-semibold transition-colors",
              t.active ? "bg-brand-secondary text-brand-tertiary" : "text-brand-secondary/70 hover:bg-brand-tertiary hover:text-brand-secondary",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      <CrmDemoSwitch />
    </div>
  )
}

/** Shown instead of calling an endpoint that isn't live while demo mode is off. */
export function CrmComingSoon({ endpoint = "E1" }: { endpoint?: string }) {
  return (
    <div className="border border-brand-border bg-card p-8 text-center text-sm">
      <p className="font-semibold text-brand-secondary">Coming soon</p>
      <p className="mt-1 text-brand-muted-foreground">
        The backend for this isn&apos;t live yet (CRM spec §7 {endpoint}).
        {demoAllowed ? " Turn on demo mode to preview." : ""}
      </p>
    </div>
  )
}

export function CrmNoAccess({ children }: { children?: React.ReactNode }) {
  return (
    <div className="border border-brand-border bg-card p-8 text-center text-sm text-brand-muted-foreground">
      {children ?? "Your admin role doesn't have access to this page."}
    </div>
  )
}
