"use client"

import { usePathname } from "next/navigation"
import {
  LayoutDashboard, Users, Wallet, Building2, BadgeCheck,
  Megaphone, SlidersHorizontal, ShieldAlert, Receipt, BarChart3,
  MessageSquareText, UserCog, Inbox,
} from "lucide-react"
import { AdminShell, type AdminNavItem } from "@/components/admin/admin-shell"
import { useAdminGuard } from "@/lib/use-admin-guard"
import { useAdminAuth } from "@/hooks/use-admin-auth"
import { useGetDashboardQuery } from "@/store/api/adminApi"
import type { AdminRole } from "@/lib/admin-session"
import { ROUTES } from "@/lib/routes"

// `roles` mirrors the backend's documented requireRole() guards (06-API.md /
// FRONTEND-ADMIN-INTEGRATION-ROADMAP.md) — moderation queues are
// super_admin + moderator. Screens whose guard isn't documented stay visible
// to every role; their pages already handle a 403 ADMIN_FORBIDDEN. Only
// super_admin exists today, so this matters once ops/finance/moderator do.
const MODERATION_ROLES: AdminRole[] = ["moderator"]

const NAV_ITEMS: AdminNavItem[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, href: ROUTES.dashboard },
  { id: "users", label: "Users", icon: Users, href: ROUTES.users },
  // CRM spec §7 (Part E). Finance only gets the reports, so its link lands there.
  { id: "leads", label: "Leads", icon: Inbox, href: ROUTES.leads, roles: ["ops", "moderator", "finance"] },
  { id: "payment-ops", label: "Payment ops", icon: Wallet, href: ROUTES.paymentOps },
  { id: "listings", label: "Listings", icon: Building2, href: ROUTES.listings, roles: MODERATION_ROLES },
  { id: "kyc", label: "KYC & badges", icon: BadgeCheck, href: ROUTES.kyc },
  { id: "ads", label: "Ad approval", icon: Megaphone, href: ROUTES.ads, roles: MODERATION_ROLES },
  { id: "templates", label: "Templates", icon: MessageSquareText, href: ROUTES.templates },
  { id: "reports", label: "Reports", icon: BarChart3, href: ROUTES.reports },
  { id: "config", label: "Platform config", icon: SlidersHorizontal, href: ROUTES.config },
  { id: "abuse", label: "Abuse queue", icon: ShieldAlert, href: ROUTES.abuse, roles: MODERATION_ROLES },
  { id: "payments", label: "Payments & audit", icon: Receipt, href: ROUTES.payments },
  // super_admin only — reset-2fa is requireRole("super_admin"); an empty
  // roles list hides it from every other role (canSee lets super_admin through).
  { id: "admins", label: "Admins", icon: UserCog, href: ROUTES.admins, roles: [] },
]

function canSee(item: AdminNavItem, role: AdminRole) {
  return role === "super_admin" || !item.roles || item.roles.includes(role)
}

const TOPBAR_SUBTITLE: Record<string, string> = {
  dashboard: "Platform-wide health & pending approvals",
  users: "Search, suspend & reinstate",
  leads: "Platform-wide leads, callback queue & lead reports",
  "payment-ops": "Stuck orders: activate or reject",
  listings: "Approve · reject · extend · remove",
  kyc: "KYC review + Verified / Verified Developer badges",
  ads: "Creative review vs. slot specs",
  templates: "Notification copy per event × channel, versioned",
  reports: "Platform analytics & exportable summaries",
  config: "Live-edit pricing & quotas",
  abuse: "48h SLA resolution queue",
  payments: "Payment log & audit trail",
  admins: "Admin accounts & two-factor recovery",
}

export default function PortalLayout({ children }: { children: React.ReactNode }) {
  const { ready, adminUser, elevated } = useAdminGuard()
  // Revokes the token server-side (POST /admin/auth/logout) and then clears
  // the real accessToken (localStorage), not just the cached adminUser
  // display state — the raw zustand store's logout() alone would leave a
  // bearer token sitting in localStorage after "Sign out".
  const { logout } = useAdminAuth()
  const pathname = usePathname()
  // Real queue depths for the sidebar badges — the same cached query the
  // dashboard reads, polled while the tab is focused. Skipped until the
  // session is elevated so it never fires a request without a token.
  const { data: dashboard } = useGetDashboardQuery(undefined, {
    skip: !ready || !elevated,
    pollingInterval: 60_000,
    skipPollingIfUnfocused: true,
  })

  const matchPath = pathname.startsWith(ROUTES.audit) ? ROUTES.payments : pathname
  const activeItem = NAV_ITEMS.slice().reverse().find((item) => matchPath.startsWith(item.href))
  const badges: Record<string, number> = {
    listings: dashboard?.listings.moderationQueue ?? 0,
    kyc: dashboard?.queues.kyc ?? 0,
    ads: dashboard?.queues.ads ?? 0,
    abuse: dashboard?.abuse.open ?? 0,
  }
  const navWithBadges = NAV_ITEMS.filter((item) => !adminUser || canSee(item, adminUser.role)).map((item) => ({
    ...item,
    href: item.id === "leads" && adminUser?.role === "finance" ? ROUTES.leadsReports : item.href,
    badge: badges[item.id] || undefined,
  }))

  if (!ready || !elevated || !adminUser) return null

  return (
    <AdminShell
      navItems={navWithBadges}
      activeId={activeItem?.id}
      user={adminUser}
      onSignOut={logout}
      topbarTitle={activeItem?.label ?? "Dashboard"}
      topbarSubtitle={activeItem ? TOPBAR_SUBTITLE[activeItem.id] : undefined}
    >
      {children}
    </AdminShell>
  )
}
