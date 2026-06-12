"use client";

import Link from "next/link";
import { useMyApplications } from "@/hooks/useSupabase";
import type { CampaignApplication } from "@/types/api";

// ── Helpers ──────────────────────────────────────────────────────────────────

const STATUS_STYLE: Record<string, { pill: string; icon: string }> = {
  PENDING:  { pill: "bg-amber-500/10 text-amber-400 border-amber-500/20",   icon: "hourglass_top" },
  SELECTED: { pill: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20", icon: "workspace_premium" },
  REJECTED: { pill: "bg-rose-500/10 text-rose-400 border-rose-500/20",      icon: "do_not_disturb" },
};

const CAMPAIGN_STATUS_STYLE: Record<string, string> = {
  ACTIVE: "bg-primary/10 text-primary border-primary/20",
  ENDED:  "bg-white/5 text-slate-500 border-white/5",
  DRAFT:  "bg-orange-500/10 text-orange-500 border-orange-500/20",
};

function formatDate(s: string | null | undefined) {
  if (!s) return "";
  return new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// ── Program Card ─────────────────────────────────────────────────────────────

function ProgramCard({ app }: { app: CampaignApplication }) {
  const st    = STATUS_STYLE[app.status] ?? STATUS_STYLE.PENDING;
  const cst   = CAMPAIGN_STATUS_STYLE[app.campaign_status ?? "DRAFT"];

  return (
    <Link
      href={`/student/programs/${app.campaign_id}`}
      className="group block bg-[#141414] border border-[#222222] rounded-2xl overflow-hidden hover:border-primary/30 hover:shadow-[0_0_20px_rgba(204,255,0,0.05)] transition-all"
    >
      {/* Banner */}
      <div className="relative h-32 bg-[#0a0a0a] overflow-hidden">
        {app.campaign_image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={app.campaign_image_url}
            alt={app.campaign_title}
            className="absolute inset-0 w-full h-full object-cover opacity-60 group-hover:opacity-80 transition-opacity"
            onError={(e) => ((e.target as HTMLImageElement).style.display = "none")}
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-violet-500/20 via-primary/10 to-transparent" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#141414] via-transparent to-transparent" />
        <div className="absolute top-3 right-3 flex gap-2">
          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase border ${cst}`}>
            {app.campaign_status}
          </span>
          <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase border ${st.pill} flex items-center gap-1`}>
            <span className="material-symbols-outlined text-[12px]">{st.icon}</span>
            {app.status}
          </span>
        </div>
      </div>

      {/* Info */}
      <div className="p-5">
        <h3 className="font-accent text-base font-bold uppercase tracking-tight leading-tight group-hover:text-primary transition-colors">
          {app.campaign_title}
        </h3>
        <p className="text-slate-500 text-xs mt-1">Applied {formatDate(app.applied_at)}</p>
        {app.reviewed_at && app.status !== "PENDING" && (
          <p className="text-slate-600 text-xs mt-0.5">
            {app.status === "SELECTED" ? "Accepted" : "Reviewed"} {formatDate(app.reviewed_at)}
          </p>
        )}
        {app.status === "SELECTED" && (
          <div className="mt-3 flex items-center gap-1 text-primary text-xs font-bold">
            <span className="material-symbols-outlined text-[14px]">task_alt</span>
            Full Access Unlocked
          </div>
        )}
      </div>
    </Link>
  );
}

// ── Section ───────────────────────────────────────────────────────────────────

function Section({
  title,
  icon,
  count,
  apps,
  empty,
}: {
  title: string;
  icon: string;
  count: number;
  apps: CampaignApplication[];
  empty: string;
}) {
  return (
    <section>
      <div className="flex items-center gap-3 mb-4">
        <span className="material-symbols-outlined text-primary">{icon}</span>
        <h2 className="font-accent text-sm uppercase tracking-widest font-bold">{title}</h2>
        <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-400 text-xs font-bold">
          {count}
        </span>
      </div>
      {apps.length === 0 ? (
        <div className="bg-[#141414] border border-[#222222] rounded-2xl p-8 text-center">
          <p className="text-slate-500 text-sm">{empty}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {apps.map((app) => <ProgramCard key={app.id} app={app} />)}
        </div>
      )}
    </section>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function MyProgramsPage() {
  const { data: applications = [], isLoading } = useMyApplications();

  const active    = applications.filter((a) => a.status === "SELECTED" && a.campaign_status === "ACTIVE");
  const pending   = applications.filter((a) => a.status === "PENDING");
  const rejected  = applications.filter((a) => a.status === "REJECTED");
  const completed = applications.filter((a) => a.status === "SELECTED" && a.campaign_status === "ENDED");

  if (isLoading) {
    return (
      <main className="p-6 lg:p-12 pb-24">
        <div className="flex items-center justify-center py-24">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      </main>
    );
  }

  return (
    <main className="p-6 lg:p-12 pb-24">
      {/* Header */}
      <div className="mb-10">
        <div className="flex items-center gap-3 mb-2">
          <span className="material-symbols-outlined text-primary text-2xl">workspace_premium</span>
          <h1 className="font-accent text-3xl lg:text-4xl font-black uppercase tracking-tight">My Programs</h1>
        </div>
        <p className="text-slate-400 text-sm">Your ambassador program applications and active programs.</p>

        {applications.length === 0 && (
          <div className="mt-8 bg-[#141414] border border-[#222222] rounded-2xl p-10 text-center max-w-md">
            <span className="material-symbols-outlined text-3xl text-slate-600 block mb-3">how_to_reg</span>
            <h3 className="font-bold text-slate-300 mb-2">No Applications Yet</h3>
            <p className="text-slate-500 text-sm mb-5">Browse campaigns and apply to selective ambassador programs to get started.</p>
            <Link
              href="/student/tasks"
              className="inline-flex items-center gap-2 bg-primary text-black font-bold px-5 py-2.5 rounded-xl text-sm hover:brightness-110 transition-all"
            >
              <span className="material-symbols-outlined text-base">explore</span>
              Browse Campaigns
            </Link>
          </div>
        )}
      </div>

      {applications.length > 0 && (
        <div className="space-y-10">
          <Section
            title="Active Programs"
            icon="play_circle"
            count={active.length}
            apps={active}
            empty="No active programs yet."
          />
          <Section
            title="Pending Applications"
            icon="hourglass_top"
            count={pending.length}
            apps={pending}
            empty="No pending applications."
          />
          <Section
            title="Completed Programs"
            icon="task_alt"
            count={completed.length}
            apps={completed}
            empty="No completed programs yet."
          />
          <Section
            title="Rejected Applications"
            icon="do_not_disturb"
            count={rejected.length}
            apps={rejected}
            empty="No rejected applications."
          />
        </div>
      )}
    </main>
  );
}
