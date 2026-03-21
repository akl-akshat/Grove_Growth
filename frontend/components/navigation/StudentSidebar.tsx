"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/student/dashboard", icon: "assignment", label: "Tasks" },
  { href: "/student/tasks", icon: "task_alt", label: "Browse" },
  { href: "/student/leaderboard", icon: "leaderboard", label: "Rank" },
  { href: "/student/rewards", icon: "redeem", label: "Shop" },
  { href: "/student/community", icon: "group", label: "Feed" },
  { href: "/student/profile", icon: "person", label: "Me" },
  { href: "/student/notifications", icon: "notifications", label: "Alerts" },
];

export default function StudentSidebar() {
  const pathname = usePathname();

  return (
    <>
      {/* Desktop: Fixed left rail */}
      <nav className="fixed left-0 top-0 h-screen w-20 z-40 bg-[#080808] border-r border-[#222222] flex-col items-center justify-center gap-8 py-8 hidden lg:flex">
        {/* Logo bolt */}
        <div className="mb-auto flex items-center justify-center text-[#ccff00]">
          <span className="material-symbols-outlined text-3xl">bolt</span>
        </div>

        <div className="flex flex-col items-center gap-6 flex-1 justify-center">
          {navItems.map((item) => {
            const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center gap-1 transition-colors group",
                  isActive ? "text-[#ccff00]" : "text-slate-500 hover:text-white"
                )}
              >
                <span
                  className={cn(
                    "material-symbols-outlined text-2xl",
                    isActive && "drop-shadow-[0_0_8px_rgba(204,255,0,0.6)]"
                  )}
                >
                  {item.icon}
                </span>
              </Link>
            );
          })}
        </div>

        {/* Avatar */}
        <div className="mt-auto flex items-center justify-center">
          <div className="w-10 h-10 rounded-full bg-[#ccff00]/20 border border-[#ccff00]/30 flex items-center justify-center overflow-hidden">
            <span className="material-symbols-outlined text-[#ccff00] text-lg">person</span>
          </div>
        </div>
      </nav>

      {/* Mobile: Fixed bottom bar */}
      <nav className="fixed bottom-0 left-0 w-full z-50 bg-[#080808]/90 backdrop-blur-xl border-t border-[#222222] flex items-center justify-around py-3 px-4 lg:hidden">
        {navItems.slice(0, 5).map((item) => {
          const isActive = pathname === item.href || pathname.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-0.5 transition-colors",
                isActive ? "text-[#ccff00]" : "text-slate-500"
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
