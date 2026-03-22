"use client";

import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/authStore";
import { useCurrentUser } from "@/hooks/useSupabase";

export default function StudentSettingsPage() {
  const router = useRouter();
  const { logout, isLoading } = useAuthStore();
  const { data: user } = useCurrentUser();

  async function handleLogout() {
    await logout();
    router.push("/login");
  }

  return (
    <main className="p-6 lg:p-12 min-h-screen min-w-0">

      {/* ── HEADER ── */}
      <div className="mb-10">
        <span className="font-label uppercase tracking-[0.3em] text-primary text-xs mb-3 block">Account</span>
        <h1 className="font-headline text-4xl font-black tracking-tight mb-2">Settings</h1>
        <p className="text-slate-500 text-sm">Manage your account and preferences.</p>
      </div>

      <div className="max-w-2xl space-y-6">

        {/* ── Profile Card ── */}
        <section className="bg-[#121212] border border-[#222222] rounded-2xl p-8">
          <h2 className="font-label text-xs uppercase tracking-[0.2em] text-slate-500 mb-6">Profile Information</h2>
          <div className="flex items-center gap-5 mb-8">
            <div className="w-16 h-16 rounded-full bg-primary/10 border-2 border-primary/30 flex items-center justify-center flex-shrink-0">
              <span className="material-symbols-outlined text-primary text-3xl leading-none">person</span>
            </div>
            <div>
              <p className="font-headline font-black text-xl">{user?.full_name ?? "Student"}</p>
              <p className="text-slate-500 text-sm mt-0.5">{user?.email ?? "—"}</p>
              <span className="mt-2 inline-block px-3 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-label font-bold uppercase tracking-widest">
                Campus Ambassador
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {[
              { label: "Name", value: user?.full_name ?? "—" },
              { label: "Email", value: user?.email ?? "—" },
              { label: "User ID", value: user?.id ?? "—", mono: true },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between py-3 border-t border-[#222222]">
                <div>
                  <p className="font-label text-[10px] uppercase tracking-widest text-slate-500 mb-0.5">{row.label}</p>
                  <p className={`text-sm font-medium ${row.mono ? "font-mono text-slate-400" : ""}`}>{row.value}</p>
                </div>
                {!row.mono && (
                  <button className="text-xs text-primary font-label uppercase tracking-widest hover:brightness-125 transition-all">
                    Edit
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* ── Preferences ── */}
        <section className="bg-[#121212] border border-[#222222] rounded-2xl p-8">
          <h2 className="font-label text-xs uppercase tracking-[0.2em] text-slate-500 mb-6">Notifications</h2>
          <div className="space-y-3">
            {[
              { label: "Campaign updates", on: true },
              { label: "Task deadlines", on: true },
              { label: "Leaderboard changes", on: false },
              { label: "New reward alerts", on: true },
            ].map((pref) => (
              <div key={pref.label} className="flex items-center justify-between py-3 border-t border-[#222222]">
                <p className="text-sm font-medium">{pref.label}</p>
                <div
                  className={`w-10 h-5 rounded-full flex items-center px-0.5 cursor-pointer transition-colors ${pref.on ? "bg-primary" : "bg-[#333333]"}`}
                >
                  <div className={`w-4 h-4 rounded-full bg-black transition-transform ${pref.on ? "translate-x-5" : "translate-x-0"}`} />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── Danger Zone / Logout ── */}
        <section className="bg-[#121212] border border-[#3a1a1a] rounded-2xl p-8">
          <h2 className="font-label text-xs uppercase tracking-[0.2em] text-[#d53d18]/70 mb-4">Danger Zone</h2>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-sm text-white">Sign out of your account</p>
              <p className="text-slate-500 text-xs mt-0.5">You will be redirected to the login page.</p>
            </div>
            <button
              onClick={handleLogout}
              disabled={isLoading}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#d53d18]/10 border border-[#d53d18]/30 text-[#d53d18] text-sm font-bold font-label uppercase tracking-wider hover:bg-[#d53d18]/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span className="material-symbols-outlined text-base leading-none">logout</span>
              {isLoading ? "Signing out..." : "Sign Out"}
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
