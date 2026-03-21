"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const adminNavItems = [
  { href: "/admin/dashboard", icon: "dashboard", label: "Dashboard" },
  { href: "/admin/campaigns", icon: "campaign", label: "Campaigns" },
  { href: "/admin/colleges", icon: "group_work", label: "Brand Family" },
  { href: "/admin/monitoring", icon: "monitoring", label: "Monitoring" },
  { href: "/admin/notifications", icon: "notifications", label: "Notifications" },
];

export default function AdminSidebar() {
  const pathname = usePathname();

  return (
    <>
      <nav className="fixed left-0 top-0 h-screen w-64 z-40 bg-[#080808] border-r border-[#222222] flex flex-col py-8 px-4 hidden md:flex">
        {/* Logo area */}
        <div className="mb-12 px-4">
          <h1 className="text-primary font-black italic text-xl tracking-tighter">Blueprint Admin</h1>
          <p className="font-label uppercase tracking-[0.2em] text-[0.6rem] text-slate-500 mt-1">Elite Management</p>
        </div>

        {/* Links */}
        <div className="flex-1 space-y-2">
          {adminNavItems.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-4 py-3 transition-all duration-300",
                  isActive
                    ? "text-primary border-r-2 border-primary bg-[#121212] font-bold"
                    : "text-slate-500 hover:text-white hover:bg-[#1a1a1a] hover:translate-x-1"
                )}
              >
                <span className="material-symbols-outlined">{item.icon}</span>
                <span className="font-label uppercase tracking-[0.2em] text-[0.75rem]">{item.label}</span>
              </Link>
            );
          })}
        </div>

        {/* Profile Footer */}
        <div className="mt-auto pt-8 border-t border-[#222222]">
          <div className="flex items-center gap-4 px-4 py-3 text-slate-400 hover:text-primary transition-colors cursor-pointer group">
            <div className="w-10 h-10 rounded-full border border-[#222222] group-hover:border-primary overflow-hidden bg-[#1a1a1a] flex items-center justify-center">
              <span className="material-symbols-outlined text-xl">admin_panel_settings</span>
            </div>
            <div>
              <p className="font-label uppercase tracking-[0.1em] text-[0.7rem] font-bold">Admin Profile</p>
              <p className="text-[0.65rem] text-slate-600">Superuser</p>
            </div>
            <span className="material-symbols-outlined ml-auto text-sm">settings</span>
          </div>
        </div>
      </nav>

      {/* Mobile nav (placeholder for now, matching student style roughly) */}
      <nav className="fixed bottom-0 left-0 w-full z-50 bg-[#080808]/90 backdrop-blur-xl border-t border-[#222222] flex items-center justify-around py-3 px-4 md:hidden">
        {adminNavItems.slice(0, 5).map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-0.5 transition-colors",
                isActive ? "text-primary" : "text-slate-500"
              )}
            >
              <span className="material-symbols-outlined text-xl">{item.icon}</span>
              <span className="text-[9px] uppercase font-bold tracking-wider font-label">
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
