"use client";

import { useRouter } from "next/navigation";
import AdminSidebar from "@/components/navigation/AdminSidebar";
import RouteGuard from "@/components/auth/RouteGuard";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  return (
    <RouteGuard requiredRole="ADMIN">
    <div className="min-h-screen bg-[#080808] text-[#f5f6f8] font-body selection:bg-primary selection:text-black">
      <AdminSidebar />

      {/* TopAppBar */}
      <header className="fixed top-0 left-0 right-0 z-30 bg-[#080808]/90 backdrop-blur-xl border-b border-[#222222] shadow-[0_0_20px_rgba(204,255,0,0.05)] md:pl-16 h-14 flex items-center justify-between px-6">
        <div className="flex items-center gap-4">
          <span className="font-headline font-bold tracking-tight text-slate-300 text-sm">
            Workspace / <span className="text-primary">Overview</span>
          </span>
        </div>
        <div className="flex items-center gap-6">
          <div className="hidden lg:flex items-center bg-[#1a1a1a] px-4 py-1.5 rounded-full border border-[#222222] focus-within:border-primary transition-all">
            <span className="material-symbols-outlined text-slate-500 text-sm leading-none">search</span>
            <input
              className="bg-transparent border-none focus:ring-0 text-xs w-40 text-white placeholder:text-slate-500 outline-none ml-2"
              placeholder="Search ambassadors..."
              type="text"
            />
          </div>
          <div className="flex items-center gap-3">
            {/* Notifications — routes to /admin/notifications */}
            <button
              onClick={() => router.push("/admin/notifications")}
              title="Notifications"
              className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-primary hover:bg-white/5 transition-colors"
            >
              <span className="material-symbols-outlined text-xl leading-none">notifications</span>
            </button>
            {/* Settings — routes to /admin/settings */}
            <button
              onClick={() => router.push("/admin/settings")}
              title="Settings"
              className="w-8 h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-primary hover:bg-white/5 transition-colors"
            >
              <span className="material-symbols-outlined text-xl leading-none">settings</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main content */}
      <div className="md:pl-16 pt-14 pb-20 md:pb-0 min-w-0">
        {children}
      </div>
    </div>
    </RouteGuard>
  );
}
