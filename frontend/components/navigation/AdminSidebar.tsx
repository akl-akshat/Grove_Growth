"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/lib/authStore";

const adminNavItems = [
  { href: "/admin/dashboard",     icon: "dashboard",     label: "Dashboard" },
  { href: "/admin/quick-tasks",   icon: "flash_on",      label: "Quick Tasks" },
  { href: "/admin/spin-config",   icon: "casino",        label: "Spin Wheel" },
  { href: "/admin/campaigns",     icon: "campaign",      label: "Campaigns" },
  { href: "/admin/rewards",       icon: "redeem",        label: "Rewards" },
  { href: "/admin/community",     icon: "forum",         label: "Community" },
  { href: "/admin/colleges",      icon: "group_work",    label: "Brand Family" },
  { href: "/admin/verifications", icon: "verified_user", label: "Student Account Verification" },
  { href: "/admin/submissions",    icon: "fact_check",    label: "Review Submissions" },
  { href: "/admin/notifications", icon: "notifications", label: "Reward Verification", badge: 3 },
];

export default function AdminSidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const logoutAction = useAuthStore((s) => s.logout);

  async function handleLogout() {
    await logoutAction();
    router.push("/login");
  }

  return (
    <>
      {/*
        ── DESKTOP SIDEBAR ─────────────────────────────────────────────────────
        • Collapsed by default → w-16 (icons only)
        • Expands to w-56 on hover → overlays content (no layout shift)
        • 'group' on the nav enables child selectors like group-hover:w-56
        • All transitions on 'width' at 250ms ease
      */}
      <nav
        className={cn(
          "group fixed left-0 top-0 h-screen z-50",
          "flex-col py-8 hidden md:flex",
          "bg-[#080808] border-r border-[#222222]",
          "w-16 hover:w-56",
          "overflow-hidden",
          "transition-[width] duration-250 ease-in-out"
        )}
      >
        {/* ── Logo ── */}
        <div className="mb-10 px-3.5 flex items-center gap-3 overflow-hidden flex-shrink-0 h-9">
          <span className="material-symbols-outlined text-primary text-2xl flex-shrink-0">forest</span>
          {/* Label fades/slides in only when expanded */}
          <div className="overflow-hidden w-0 group-hover:w-auto transition-all duration-250 whitespace-nowrap opacity-0 group-hover:opacity-100">
            <p className="text-primary font-black italic text-base leading-none tracking-tighter">Grove Growth</p>
            <p className="text-slate-500 text-[0.5rem] uppercase tracking-[0.2em] font-label mt-0.5">Admin Console</p>
          </div>
        </div>

        {/* ── Nav Links ── */}
        <div className="flex-1 flex flex-col gap-1 px-2">
          {adminNavItems.map((item) => {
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
                {/* Icon — always visible, fixed width */}
                <span className="material-symbols-outlined text-[22px] flex-shrink-0 leading-none">
                  {item.icon}
                </span>

                {/* Label — only visible when sidebar is wide */}
                <span className="font-label text-[0.7rem] uppercase tracking-[0.15em] whitespace-nowrap overflow-hidden w-0 group-hover:w-auto opacity-0 group-hover:opacity-100 transition-all duration-250">
                  {item.label}
                </span>

                {/* Badge */}
                {item.badge && item.badge > 0 && (
                  <span
                    className={cn(
                      "absolute right-2 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded-full text-[0.5rem] font-black min-w-[16px] text-center",
                      "opacity-0 group-hover:opacity-100 transition-opacity duration-200",
                      isActive ? "bg-primary text-black" : "bg-primary/10 text-primary border border-primary/20"
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </div>

        {/* ── Profile Footer ── */}
        <div className="mt-auto px-2 border-t border-[#222222] pt-4 space-y-1">
          <div className="flex items-center gap-3 px-2 py-2 rounded-xl cursor-pointer hover:bg-white/5 transition-colors overflow-hidden">
            <div className="w-8 h-8 rounded-full border border-[#222222] bg-[#1a1a1a] flex items-center justify-center flex-shrink-0">
              <span className="material-symbols-outlined text-slate-400 text-base leading-none">admin_panel_settings</span>
            </div>
            <div className="overflow-hidden w-0 group-hover:w-auto opacity-0 group-hover:opacity-100 transition-all duration-250 whitespace-nowrap">
              <p className="font-label text-[0.65rem] font-bold text-slate-300 uppercase tracking-wider">Admin User</p>
              <p className="text-[0.55rem] text-slate-600 font-label uppercase">Growth Admin</p>
            </div>
          </div>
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
        ── MOBILE BOTTOM NAV ────────────────────────────────────────────────────
      */}
      <nav className="fixed bottom-0 left-0 w-full z-50 bg-[#080808]/95 backdrop-blur-xl border-t border-[#222222] flex items-center justify-around py-2 px-4 md:hidden">
        {adminNavItems.slice(0, 5).map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-0.5 transition-colors relative p-2",
                isActive ? "text-primary" : "text-slate-500"
              )}
            >
              <span className="material-symbols-outlined text-xl leading-none">{item.icon}</span>
              <span className="text-[8px] uppercase font-bold tracking-wider font-label">
                {item.label}
              </span>
              {item.badge && item.badge > 0 && (
                <span className="absolute top-0.5 right-0 w-4 h-4 rounded-full bg-primary text-black text-[8px] font-black flex items-center justify-center">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
