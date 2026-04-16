"use client";

import { useRouter } from "next/navigation";
import StudentSidebar from "@/components/navigation/StudentSidebar";
import RouteGuard from "@/components/auth/RouteGuard";
import { useCurrentUser } from "@/hooks/useSupabase";

export default function StudentLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { data: profile } = useCurrentUser();

  // Derive initials for avatar
  const initials = profile?.full_name
    ? profile.full_name.split(" ").map((n: string) => n[0]).join("").toUpperCase().slice(0, 2)
    : "S";

  return (
    <RouteGuard requiredRole="STUDENT">
    <div className="min-h-dvh bg-[#080808] text-[#f5f6f8] font-body selection:bg-primary selection:text-black">
      <StudentSidebar />

      {/* ── TopBar ─────────────────────────────────────────────────
          Always offset by the collapsed sidebar icon strip (w-16 = 4rem).
          Sidebar overlays — no layout shift in main content. */}
      <header className="fixed top-0 left-0 right-0 z-30 bg-[#080808]/90 backdrop-blur-xl border-b border-[#222222] shadow-[0_0_20px_rgba(204,255,0,0.05)] lg:pl-16 topbar-safe flex items-end justify-between px-4 sm:px-6 pb-2">
        <div className="flex items-center gap-3">
          {/* Branding / breadcrumb */}
          <span className="material-symbols-outlined text-primary text-xl leading-none lg:hidden">bolt</span>
          <span className="font-headline font-bold tracking-tight text-slate-300 text-sm hidden sm:block">
            Grove Growth / <span className="text-primary">Student Portal</span>
          </span>
        </div>
        <div className="flex items-center gap-3">
          {/* Notifications */}
          <button
            onClick={() => router.push("/student/notifications")}
            title="Notifications"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-primary hover:bg-white/5 transition-colors"
          >
            <span className="material-symbols-outlined text-xl leading-none">notifications</span>
          </button>
          {/* Settings */}
          <button
            onClick={() => router.push("/student/settings")}
            title="Settings"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-400 hover:text-primary hover:bg-white/5 transition-colors"
          >
            <span className="material-symbols-outlined text-xl leading-none">settings</span>
          </button>
          {/* Profile avatar */}
          <button
            onClick={() => router.push("/student/profile")}
            title="My Profile"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center"
          >
            <span className="w-8 h-8 rounded-full border-2 border-primary/40 bg-primary/10 flex items-center justify-center text-primary font-black text-xs hover:border-primary transition-colors">
              {initials}
            </span>
          </button>
        </div>
      </header>

      {/* ── Main content ───────────────────────────────────────────
          lg:pl-16 = always offset by collapsed icon strip width (only at lg+).
          pt-14   = height of the topbar (will expand with safe-area on iOS).
          pb-20/pb-0 = space for mobile bottom nav (only hidden at lg+). */}
      <div className="lg:pl-16 pt-14 pb-20 lg:pb-0 min-w-0">
        {children}
      </div>
    </div>
    </RouteGuard>
  );
}
