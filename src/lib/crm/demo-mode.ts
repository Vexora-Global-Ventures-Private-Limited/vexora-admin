"use client"

import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"
import { isCrmLive, type CrmFeature } from "@/lib/crm/live-features"

/**
 * CRM demo mode (CRM-API-SPEC-FOR-AMAAN.md §12): local development builds
 * only. When on, every admin CRM request (Part E routes) is answered by the
 * in-browser stand-in in src/lib/crm/mock — nothing reaches the real API.
 * In a production build it's always off, whatever localStorage says.
 */
export const demoAllowed = process.env.NODE_ENV !== "production"

type CrmDemoState = {
  enabled: boolean
  setEnabled: (v: boolean) => void
}

export const useCrmDemoStore = create<CrmDemoState>()(
  persist(
    (set) => ({
      enabled: false,
      setEnabled: (v) => set({ enabled: demoAllowed && v }),
    }),
    {
      name: "vxa-crm-demo",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({ enabled: s.enabled }),
    },
  ),
)

/** Non-hook read for the base query. */
export function isCrmDemoOn(): boolean {
  return demoAllowed && useCrmDemoStore.getState().enabled
}

export function useCrmDemo(): boolean {
  const enabled = useCrmDemoStore((s) => s.enabled)
  return demoAllowed && enabled
}

/**
 * Whether a screen may call the endpoint behind `feature`: either the real
 * one is live, or demo mode will answer it. When neither, show "Coming soon".
 */
export function useCrmFeature(feature: CrmFeature) {
  const demo = useCrmDemo()
  const live = isCrmLive(feature)
  return { demo, live, available: demo || live }
}
