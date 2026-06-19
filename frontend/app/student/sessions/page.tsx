"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useStudentSessions, useMyApplications } from "@/hooks/useSupabase";
import { deriveSessionStatus } from "@/lib/api/sessions";
import type { Session } from "@/types/api";

// ── Helpers ──────────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<string, { label: string; pill: string; dot?: string }> = {
  UPCOMING:  { label: "Upcoming",  pill: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  LIVE:      { label: "Live Now",  pill: "bg-primary/10 text-primary border-primary/20", dot: "bg-primary" },
  COMPLETED: { label: "Completed", pill: "bg-white/5 text-slate-500 border-white/5" },
  CANCELLED: { label: "Cancelled", pill: "bg-rose-500/10 text-rose-400 border-rose-500/20" },
};

const CATEGORY_ICONS: Record<string, string> = {
  "Orientation":          "school",
  "Workshop":             "build",
  "Q&A / Doubt Clearing": "help",
  "Success Story":        "star",
  "Program Briefing":     "description",
  "Webinar":              "live_tv",
  "Networking":           "hub",
  "Other":                "videocam",
};

function formatSessionTime(startTime: string, endTime: string) {
  const start = new Date(startTime);
  const end   = new Date(endTime);
  const date  = start.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const timeRange = `${start.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })} – ${end.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}`;
  return { date, timeRange };
}

// ── Session Card ──────────────────────────────────────────────────────────────

function SessionCard({ session }: { session: Session }) {
  const derivedStatus = deriveSessionStatus(session);
  const statusCfg     = STATUS_CONFIG[derivedStatus] ?? STATUS_CONFIG.UPCOMING;
  const { date, timeRange } = formatSessionTime(session.start_time, session.end_time);
  const categoryIcon = CATEGORY_ICONS[session.category ?? ""] ?? "videocam";
  const isLive       = derivedStatus === "LIVE";

  return (
    <Link
      href={`/student/sessions/${session.id}`}
      className={`
        group relative flex flex-col bg-[#141414] border rounded-2xl overflow-hidden
        hover:border-primary/30 hover:shadow-[0_0_20px_rgba(204,255,0,0.08)]
        transition-all duration-300 active:scale-[0.99]
        ${isLive ? "border-primary/20 shadow-[0_0_16px_rgba(204,255,0,0.1)]" : "border-white/5"}
      `}
    >
      {/* Live pulse bar */}
      {isLive && (
        <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-primary to-transparent" />
      )}

      {/* Banner or Gradient Header */}
      {session.banner_url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={session.banner_url}
          alt={session.title}
          className="w-full h-28 object-cover"
          onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
        />
      ) : (
        <div className={`w-full h-20 flex items-center justify-center ${isLive ? "bg-primary/5" : "bg-white/[0.02]"}`}>
          <span className={`material-symbols-outlined text-4xl ${isLive ? "text-primary/40" : "text-slate-700"}`}>
            {categoryIcon}
          </span>
        </div>
      )}

      <div className="flex flex-col flex-1 p-4">
        {/* Status + Category */}
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${statusCfg.pill}`}>
            {statusCfg.dot && (
              <span className={`w-1.5 h-1.5 rounded-full ${statusCfg.dot} ${isLive ? "animate-pulse" : ""}`} />
            )}
            {statusCfg.label}
          </span>
          {session.category && (
            <span className="text-[10px] font-label text-slate-600 uppercase tracking-widest truncate">
              {session.category}
            </span>
          )}
        </div>

        {/* Title */}
        <h3 className={`font-bold text-base leading-tight mb-1 transition-colors group-hover:text-primary ${isLive ? "text-primary" : "text-white"}`}>
          {session.title}
        </h3>

        {/* Campaign */}
        {session.campaign?.title && (
          <p className="text-slate-600 text-xs mb-3 truncate">{session.campaign.title}</p>
        )}

        {/* Description */}
        {session.description && (
          <p className="text-slate-500 text-xs line-clamp-2 mb-3 leading-relaxed">{session.description}</p>
        )}

        {/* Spacer */}
        <div className="mt-auto" />

        {/* Meta footer */}
        <div className="border-t border-white/5 pt-3 mt-2 space-y-1.5">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <span className="material-symbols-outlined text-[13px]">calendar_month</span>
            <span>{date}</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <span className="material-symbols-outlined text-[13px]">schedule</span>
            <span>{timeRange}</span>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              <span className="material-symbols-outlined text-[13px]">group</span>
              <span>{session.registration_count ?? 0} registered</span>
            </div>
            {isLive && (
              <span className="text-[10px] font-bold text-primary uppercase tracking-widest flex items-center gap-1">
                Join Now
                <span className="material-symbols-outlined text-[12px]">arrow_forward</span>
              </span>
            )}
          </div>
        </div>
      </div>
    </Link>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function StudentSessionsPage() {
  const [search, setSearch] = useState("");
  const { data: sessions, isLoading, error } = useStudentSessions();
  const { data: myApplications = [] } = useMyApplications();

  // Build a set of campaign IDs where the student is SELECTED
  const selectedCampaignIds = useMemo(() => {
    return new Set(
      myApplications
        .filter((a) => a.status === "SELECTED")
        .map((a) => a.campaign_id)
    );
  }, [myApplications]);

  // Build a set of campaign IDs where the student has a PENDING or REJECTED application
  // (used to show a gentle "apply first" hint instead of silently hiding)
  const appliedCampaignIds = useMemo(() => {
    return new Set(myApplications.map((a) => a.campaign_id));
  }, [myApplications]);

  // Derive status and group sessions — filtering selective ones for non-selected students
  const { liveSessions, upcomingSessions, completedSessions, filtered } = useMemo(() => {
    // Filter: only keep sessions that the student can access
    // Sessions with no campaign data pass through (shouldn't happen but safe fallback)
    const accessible = (sessions ?? []).filter((s) => {
      const cId = s.campaign_id;
      if (!cId) return true; // no campaign → show (shouldn't happen)
      // If the student is SELECTED for this campaign → always show
      if (selectedCampaignIds.has(cId)) return true;
      // If this session belongs to a selective campaign → hide from non-selected students
      // (DB RLS also enforces this — this is the client-side guard for UX)
      // We detect "selective" by checking if the student has applied but isn't selected
      // OR if we have no application at all for that campaign — in both cases the DB
      // RLS will have already excluded the row, so this filter is a safety net only.
      // We simply never show sessions for campaigns where the student is not SELECTED.
      // Since we don't have campaign_type on Session directly, we use the application list:
      // if a campaign appears in myApplications but user is not SELECTED → hide.
      if (appliedCampaignIds.has(cId) && !selectedCampaignIds.has(cId)) return false;
      // If not in appliedCampaignIds at all, the DB RLS already hid it for selective campaigns.
      return true;
    });

    const all = accessible.map((s) => ({
      ...s,
      _derived: deriveSessionStatus(s),
    }));


    const q = search.toLowerCase();
    const searched = q
      ? all.filter(
          (s) =>
            s.title.toLowerCase().includes(q) ||
            (s.description ?? "").toLowerCase().includes(q) ||
            (s.category ?? "").toLowerCase().includes(q) ||
            (s.campaign?.title ?? "").toLowerCase().includes(q)
        )
      : all;

    return {
      liveSessions:      searched.filter((s) => s._derived === "LIVE"),
      upcomingSessions:  searched.filter((s) => s._derived === "UPCOMING"),
      completedSessions: searched.filter((s) => s._derived === "COMPLETED" || s._derived === "CANCELLED"),
      filtered:          searched,
    };
  }, [sessions, search]);

  return (
    <div className="min-h-dvh bg-[#0a0a0a] text-slate-100 font-display">
      <div className="flex flex-col min-w-0">

        {/* Header */}
        <header className="p-4 lg:p-8 pb-4 lg:pb-6">
          <div className="flex flex-col gap-5">
            <div>
              <h2 className="text-2xl lg:text-4xl font-extrabold text-white tracking-tight">Live Sessions</h2>
              <p className="text-slate-400 mt-1 text-sm">
                Register for upcoming sessions and workshops from your enrolled campaigns.
              </p>
            </div>

            {/* Search */}
            <div className="relative group w-full sm:w-80">
              <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-primary transition-colors">search</span>
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="bg-[#141414] border border-white/5 text-sm rounded-xl pl-12 pr-6 py-3 w-full focus:ring-1 focus:ring-primary focus:border-primary transition-all text-slate-200 outline-none placeholder:text-slate-500"
                placeholder="Search sessions..."
                type="text"
              />
            </div>
          </div>
        </header>

        <section className="px-4 lg:px-8 pb-12 flex flex-col gap-10">

          {/* Loading */}
          {isLoading && (
            <div className="flex flex-col items-center justify-center gap-3 py-24">
              <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              <span className="text-slate-500 text-sm">Loading sessions...</span>
            </div>
          )}

          {/* Error */}
          {error && !isLoading && (
            <div className="bg-rose-500/10 border border-rose-500/20 rounded-2xl p-6 text-center">
              <span className="material-symbols-outlined text-rose-400 text-3xl mb-2 block">error</span>
              <p className="text-rose-400 font-medium">Failed to load sessions.</p>
            </div>
          )}

          {/* Empty */}
          {!isLoading && !error && filtered.length === 0 && (
            <div className="bg-[#141414] border border-white/5 rounded-2xl p-12 text-center flex flex-col items-center">
              <span className="material-symbols-outlined text-slate-600 text-5xl mb-4">videocam_off</span>
              <h3 className="text-lg font-bold text-white mb-1">
                {search ? "No sessions found" : "No sessions available"}
              </h3>
              <p className="text-slate-500 text-sm">
                {search
                  ? "Try a different search term."
                  : "Sessions from your enrolled campaigns will appear here."}
              </p>
              {!search && (
                <Link
                  href="/student/tasks"
                  className="mt-4 text-primary text-sm hover:brightness-125 transition-all"
                >
                  Browse campaigns to enroll →
                </Link>
              )}
            </div>
          )}

          {/* LIVE NOW */}
          {!isLoading && liveSessions.length > 0 && (
            <div>
              <div className="flex items-center gap-3 mb-4">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                  <h3 className="font-headline text-lg font-black text-white">Live Now</h3>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 text-[10px] font-bold">
                  {liveSessions.length} LIVE
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {liveSessions.map((s) => <SessionCard key={s.id} session={s} />)}
              </div>
            </div>
          )}

          {/* UPCOMING */}
          {!isLoading && upcomingSessions.length > 0 && (
            <div>
              <div className="flex items-center gap-3 mb-4">
                <h3 className="font-headline text-lg font-black text-white">Upcoming Sessions</h3>
                <span className="text-[10px] font-label text-slate-600 uppercase tracking-widest">{upcomingSessions.length}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {upcomingSessions.map((s) => <SessionCard key={s.id} session={s} />)}
              </div>
            </div>
          )}

          {/* COMPLETED / CANCELLED */}
          {!isLoading && completedSessions.length > 0 && (
            <div>
              <div className="flex items-center gap-3 mb-4">
                <h3 className="font-headline text-lg font-black text-white opacity-50">Past Sessions</h3>
                <span className="text-[10px] font-label text-slate-600 uppercase tracking-widest">{completedSessions.length}</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 opacity-60">
                {completedSessions.map((s) => <SessionCard key={s.id} session={s} />)}
              </div>
            </div>
          )}

        </section>
      </div>
    </div>
  );
}
