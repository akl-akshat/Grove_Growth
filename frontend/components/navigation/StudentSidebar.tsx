"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/lib/authStore";

// ── Nav item definitions ─────────────────────────────────────────
const PRIMARY_NAV = [
  { href: "/student/dashboard",    icon: "dashboard",          label: "Dashboard" },
  { href: "/student/tasks",        icon: "task_alt",           label: "Campaigns" },
  { href: "/student/programs",     icon: "workspace_premium",  label: "Programs" },
  { href: "/student/sessions",     icon: "videocam",           label: "Sessions" },
  { href: "/student/rewards",      icon: "redeem",             label: "Market" },
];

const MORE_NAV = [
  { href: "/student/sessions",      icon: "videocam",      label: "Live Sessions" },
  { href: "/student/programs",      icon: "workspace_premium", label: "Programs" },
  { href: "/student/quick-tasks",   icon: "flash_on",      label: "Quick Tasks" },
  { href: "/student/leaderboard",   icon: "leaderboard",   label: "Leaderboard" },
  { href: "/student/spin",          icon: "casino",        label: "Daily Spin" },
  { href: "/student/community",     icon: "group",         label: "Community" },
  { href: "/student/profile",       icon: "person",        label: "Profile" },
  { href: "/student/notifications", icon: "notifications", label: "Notifications" },
  { href: "/student/settings",      icon: "settings",      label: "Settings" },
];

// Full sidebar nav list (desktop only)
const ALL_NAV = [
  ...PRIMARY_NAV,
  { href: "/student/leaderboard",   icon: "leaderboard",   label: "Ranks" },
  { href: "/student/spin",          icon: "casino",        label: "Spin" },
  { href: "/student/community",     icon: "group",         label: "Social" },
  { href: "/student/profile",       icon: "person",        label: "Profile" },
  { href: "/student/notifications", icon: "notifications", label: "Alerts" },
];

export default function StudentSidebar() {
  const pathname   = usePathname();
  const router     = useRouter();
  const logoutAction = useAuthStore((s) => s.logout);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Close drawer on route change
  useEffect(() => { setDrawerOpen(false); }, [pathname]);

  // Prevent body scroll when drawer is open
  useEffect(() => {
    if (drawerOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => { document.body.style.overflow = ""; };
  }, [drawerOpen]);

  async function handleLogout() {
    await logoutAction();
    router.push("/login");
  }

  const isMoreActive = MORE_NAV.some(
    (item) => pathname === item.href || pathname.startsWith(item.href + "/")
  );

  return (
    <>
      {/*
        ── DESKTOP SIDEBAR ────────────────────────────────────────
        • Collapsed by default → w-16 (icons only)
        • Expands to w-56 on hover → overlays content (no layout shift)
        • 'group' on the nav enables child group-hover: selectors
      */}
      <nav
        className={cn(
          "group fixed left-0 top-0 h-screen z-50",
          "flex-col py-6 hidden lg:flex",
          "bg-[#080808] border-r border-[#222222]",
          "w-16 hover:w-56",
          "overflow-hidden",
          "transition-[width] duration-250 ease-in-out"
        )}
      >
        {/* ── Logo ── */}
        <div className="mb-8 px-3.5 flex items-center gap-3 overflow-hidden flex-shrink-0 h-9">
          <span className="material-symbols-outlined text-primary text-2xl flex-shrink-0">bolt</span>
          <div className="overflow-hidden w-0 group-hover:w-auto transition-all duration-250 whitespace-nowrap opacity-0 group-hover:opacity-100">
            <p className="text-primary font-black italic text-base leading-none tracking-tighter">Grove Growth</p>
            <p className="text-slate-500 text-[0.5rem] uppercase tracking-[0.2em] font-label mt-0.5">Student Portal</p>
          </div>
        </div>

        {/* ── Nav Links ── */}
        <div className="flex-1 flex flex-col gap-1 px-2">
          {ALL_NAV.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-2.5 py-2.5 rounded-xl transition-all duration-200 relative overflow-hidden",
                  isActive
                    ? "text-primary bg-primary/10 border-r-2 border-primary"
                    : "text-slate-500 hover:text-white hover:bg-white/5"
                )}
              >
                {/* Icon — always visible */}
                <span className="material-symbols-outlined text-[22px] flex-shrink-0 leading-none">
                  {item.icon}
                </span>
                {/* Label — visible only when expanded */}
                <span className="font-label text-[0.7rem] uppercase tracking-[0.15em] whitespace-nowrap overflow-hidden w-0 group-hover:w-auto opacity-0 group-hover:opacity-100 transition-all duration-250">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>

        {/* ── Sidebar Footer — Logout only ── */}
        <div className="mt-auto px-2 border-t border-[#222222] pt-4">
          <button
            onClick={handleLogout}
            className="flex items-center gap-3 px-2.5 py-2.5 rounded-xl w-full text-slate-500 hover:text-red-400 hover:bg-red-500/5 transition-all duration-200 overflow-hidden"
          >
            <span className="material-symbols-outlined text-[22px] flex-shrink-0 leading-none">logout</span>
            <span className="font-label text-[0.7rem] uppercase tracking-[0.15em] whitespace-nowrap overflow-hidden w-0 group-hover:w-auto opacity-0 group-hover:opacity-100 transition-all duration-250">
              Logout
            </span>
          </button>
        </div>
      </nav>

      {/*
        ── MOBILE BOTTOM NAV ───────────────────────────────────────
        4 primary routes + "More" button (5th slot).
        Hidden on lg+ (desktop sidebar takes over).
      */}
      <nav className="fixed bottom-0 left-0 w-full z-50 bg-[#080808]/95 backdrop-blur-xl border-t border-[#222222] flex items-center justify-around px-1 bottom-nav-safe lg:hidden">
        {PRIMARY_NAV.map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-0.5 transition-colors relative min-w-[56px] min-h-[52px] justify-center py-2",
                isActive ? "text-primary" : "text-slate-500"
              )}
            >
              <span className="material-symbols-outlined text-xl leading-none">{item.icon}</span>
              <span className="text-[9px] uppercase font-bold tracking-wider font-label">
                {item.label}
              </span>
              {/* Active indicator dot */}
              {isActive && (
                <span className="absolute top-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-primary" />
              )}
            </Link>
          );
        })}

        {/* More button */}
        <button
          onClick={() => setDrawerOpen(true)}
          className={cn(
            "flex flex-col items-center gap-0.5 transition-colors relative min-w-[56px] min-h-[52px] justify-center py-2",
            isMoreActive ? "text-primary" : "text-slate-500"
          )}
          aria-label="More navigation options"
        >
          <span className="material-symbols-outlined text-xl leading-none">
            {drawerOpen ? "close" : "more_horiz"}
          </span>
          <span className="text-[9px] uppercase font-bold tracking-wider font-label">More</span>
          {isMoreActive && !drawerOpen && (
            <span className="absolute top-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-primary" />
          )}
        </button>
      </nav>

      {/*
        ── MORE DRAWER ─────────────────────────────────────────────
        Slide-up sheet with secondary nav items + logout.
        Dismissible via backdrop tap or drag-down (via CSS).
      */}
      {/* Backdrop */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden animate-in fade-in duration-200"
          onClick={() => setDrawerOpen(false)}
        />
      )}

      {/* Drawer panel */}
      <div
        className={cn(
          "fixed bottom-0 left-0 right-0 z-50 lg:hidden",
          "bg-[#111111] border-t border-[#2a2a2a] rounded-t-3xl",
          "transition-transform duration-300 ease-out",
          drawerOpen ? "translate-y-0" : "translate-y-full"
        )}
        style={{ paddingBottom: "max(env(safe-area-inset-bottom, 0px), 1rem)" }}
      >
        {/* Drag handle */}
        <div className="flex justify-center pt-3 pb-2">
          <div className="w-10 h-1 rounded-full bg-[#333]" />
        </div>

        {/* Drawer header */}
        <div className="px-6 pb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-primary text-sm">bolt</span>
            <span className="font-label text-[0.6rem] uppercase tracking-[0.2em] text-slate-500">
              Grove Growth · Student Portal
            </span>
          </div>
          <button
            onClick={() => setDrawerOpen(false)}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-white hover:bg-white/5 transition-colors"
          >
            <span className="material-symbols-outlined text-base">close</span>
          </button>
        </div>

        {/* Nav grid */}
        <div className="px-4 pb-2 grid grid-cols-3 gap-2">
          {MORE_NAV.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center gap-2 p-4 rounded-2xl transition-all",
                  isActive
                    ? "bg-primary/10 text-primary border border-primary/20"
                    : "bg-[#1a1a1a] text-slate-400 hover:bg-white/5 hover:text-white"
                )}
              >
                <span className="material-symbols-outlined text-2xl leading-none">{item.icon}</span>
                <span className="font-label text-[0.6rem] uppercase tracking-[0.15em] font-bold text-center leading-tight">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>

        {/* Divider */}
        <div className="mx-4 my-3 border-t border-[#2a2a2a]" />

        {/* Logout */}
        <div className="px-4 pb-2">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-4 py-3.5 rounded-2xl text-slate-500 hover:text-red-400 hover:bg-red-500/5 transition-all"
          >
            <span className="material-symbols-outlined text-xl">logout</span>
            <span className="font-label text-sm font-bold uppercase tracking-wider">Sign Out</span>
          </button>
        </div>
      </div>
    </>
  );
}
