"use client";

import { use, useState } from "react";
import Link from "next/link";
import {
  useSessionById,
  useSessionRegistrations,
  useSessionAttendance,
  useSessionAnalytics,
  useUpdateSession,
  useCampaignById,
} from "@/hooks/useSupabase";
import { exportSessionCSV, deriveSessionStatus } from "@/lib/api/sessions";
import type { SessionRegistration, SessionAttendance } from "@/types/api";

const SESSION_STATUS_STYLE: Record<string, string> = {
  UPCOMING:  "bg-blue-500/10 text-blue-400 border-blue-500/20",
  LIVE:      "bg-primary/10 text-primary border-primary/20",
  COMPLETED: "bg-white/5 text-slate-500 border-white/5",
  CANCELLED: "bg-rose-500/10 text-rose-400 border-rose-500/20",
};

const ATTENDANCE_STYLE: Record<string, string> = {
  ATTENDED: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  PARTIAL:  "bg-amber-500/10 text-amber-400 border-amber-500/20",
  ABSENT:   "bg-white/5 text-slate-500 border-white/5",
};

type Tab = "registrations" | "attendance" | "analytics";

function downloadCSV(rows: Record<string, string>[], filename: string) {
  if (rows.length === 0) return;
  const headers = Object.keys(rows[0]);
  const lines = [
    headers.join(","),
    ...rows.map((r) =>
      headers.map((h) => `"${String(r[h] ?? "").replace(/"/g, '""')}"`).join(",")
    ),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href     = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AdminSessionDetailPage({
  params,
}: {
  params: Promise<{ id: string; sessionId: string }>;
}) {
  const { id: campaignId, sessionId } = use(params);
  const [activeTab, setActiveTab] = useState<Tab>("registrations");
  const [exporting, setExporting] = useState(false);

  const { data: session, isLoading: sLoading } = useSessionById(sessionId);
  const { data: campaign } = useCampaignById(campaignId);
  const { data: registrations = [], isLoading: rLoading } = useSessionRegistrations(sessionId);
  const { data: attendance = [],    isLoading: aLoading } = useSessionAttendance(sessionId);
  const { data: analytics,          isLoading: anLoading } = useSessionAnalytics(sessionId);
  const updateSession = useUpdateSession();

  if (sLoading) {
    return (
      <main className="p-6 lg:p-12 min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </main>
    );
  }

  if (!session) {
    return (
      <main className="p-6 lg:p-12 min-h-screen flex items-center justify-center">
        <div className="text-center">
          <span className="material-symbols-outlined text-4xl text-slate-600 mb-4 block">error</span>
          <p className="text-slate-400">Session not found.</p>
          <Link href={`/admin/campaigns/${campaignId}`} className="text-primary text-sm mt-4 block">← Back</Link>
        </div>
      </main>
    );
  }

  const derivedStatus = deriveSessionStatus(session);
  const startDate = new Date(session.start_time);
  const endDate   = new Date(session.end_time);

  async function handleExportCSV() {
    setExporting(true);
    try {
      const rows = await exportSessionCSV(sessionId);
      downloadCSV(rows as unknown as Record<string, string>[], `session_${sessionId}_export.csv`);
    } finally {
      setExporting(false);
    }
  }

  async function handleStatusChange(status: "CANCELLED" | "COMPLETED") {
    await updateSession.mutateAsync({ id: sessionId, updates: { status } });
  }

  const TABS: { key: Tab; label: string; icon: string }[] = [
    { key: "registrations", label: "Registrations", icon: "people" },
    { key: "attendance",    label: "Attendance",    icon: "fact_check" },
    { key: "analytics",     label: "Analytics",     icon: "bar_chart" },
  ];

  return (
    <main className="p-6 lg:p-12 min-h-screen min-w-0">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[#94a3b8] text-sm mb-8 font-label flex-wrap">
        <Link href="/admin/campaigns" className="hover:text-primary transition-colors">Campaigns</Link>
        <span className="material-symbols-outlined text-sm">chevron_right</span>
        <Link href={`/admin/campaigns/${campaignId}`} className="hover:text-primary transition-colors">
          {campaign?.title ?? "Campaign"}
        </Link>
        <span className="material-symbols-outlined text-sm">chevron_right</span>
        <span className="text-[#f5f6f8] truncate max-w-[200px]">{session.title}</span>
      </div>

      {/* Session Header */}
      {session.banner_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={session.banner_url}
          alt={session.title}
          className="w-full h-48 object-cover rounded-2xl mb-6 border border-[#222222]"
          onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
        />
      )}

      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6 mb-8">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 flex-wrap mb-2">
            <h1 className="font-headline text-2xl lg:text-3xl font-black tracking-tight">{session.title}</h1>
            <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border flex items-center gap-1.5 ${SESSION_STATUS_STYLE[derivedStatus] ?? SESSION_STATUS_STYLE.UPCOMING}`}>
              {derivedStatus === "LIVE" && (
                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              )}
              {derivedStatus}
            </span>
          </div>

          {session.category && (
            <p className="text-[11px] font-label text-primary uppercase tracking-widest mb-2">{session.category}</p>
          )}
          {session.description && (
            <p className="text-slate-400 text-sm max-w-2xl mb-3">{session.description}</p>
          )}

          <div className="flex items-center gap-4 flex-wrap text-xs text-slate-500">
            <span className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[14px]">calendar_month</span>
              {startDate.toLocaleDateString("en-US", { weekday: "short", month: "long", day: "numeric", year: "numeric" })}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[14px]">schedule</span>
              {startDate.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })} – {endDate.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
            </span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border bg-white/5 text-slate-400 border-white/10`}>
              {session.visibility}
            </span>
            {session.meeting_link && (
              <a
                href={session.meeting_link}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 text-primary hover:brightness-125 transition-all font-medium"
              >
                <span className="material-symbols-outlined text-[14px]">video_call</span>
                Meeting Link
              </a>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 flex-shrink-0 flex-wrap">
          <button
            onClick={handleExportCSV}
            disabled={exporting}
            className="flex items-center gap-2 bg-[#1a1a1a] border border-[#222222] text-slate-300 px-4 py-2.5 rounded-xl font-bold hover:bg-[#222222] transition-colors text-sm disabled:opacity-50"
          >
            {exporting ? (
              <div className="w-4 h-4 border-2 border-slate-400 border-t-transparent rounded-full animate-spin" />
            ) : (
              <span className="material-symbols-outlined text-[16px]">download</span>
            )}
            Export CSV
          </button>

          {derivedStatus !== "CANCELLED" && derivedStatus !== "COMPLETED" && (
            <button
              onClick={() => handleStatusChange("CANCELLED")}
              disabled={updateSession.isPending}
              className="flex items-center gap-2 bg-rose-500/10 border border-rose-500/20 text-rose-400 px-4 py-2.5 rounded-xl font-bold hover:bg-rose-500/20 transition-colors text-sm disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[16px]">cancel</span>
              Cancel Session
            </button>
          )}

          <Link
            href={`/admin/campaigns/${campaignId}/sessions/${sessionId}/edit`}
            className="flex items-center gap-2 bg-[#222222] text-white px-4 py-2.5 rounded-xl font-bold hover:bg-[#333] transition-colors text-sm"
          >
            <span className="material-symbols-outlined text-[16px]">edit</span>
            Edit
          </Link>
        </div>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[
          { label: "Registrations",    value: analytics?.total_registrations ?? registrations.filter(r => r.status === "REGISTERED").length, icon: "people",       color: "text-blue-400" },
          { label: "Attendees",        value: analytics?.total_attendees     ?? 0,                                                              icon: "fact_check",   color: "text-emerald-400" },
          { label: "Attendance Rate",  value: `${analytics?.attendance_percentage ?? 0}%`,                                                      icon: "percent",      color: "text-primary" },
          { label: "Avg Duration",     value: analytics?.avg_duration_minutes ? `${analytics.avg_duration_minutes}m` : "—",                      icon: "timer",        color: "text-amber-400" },
        ].map((s) => (
          <div key={s.label} className="bg-[#121212] border border-[#222222] rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-2">
              <span className={`material-symbols-outlined text-sm ${s.color}`}>{s.icon}</span>
              <span className="font-label text-[10px] uppercase tracking-widest text-slate-500">{s.label}</span>
            </div>
            <p className="font-headline text-2xl font-black">{s.value}</p>
          </div>
        ))}
      </div>

      {/* Tab Nav */}
      <div className="flex items-center gap-1 mb-6 bg-[#111111] rounded-xl p-1 w-fit border border-white/5">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold transition-all ${
              activeTab === tab.key
                ? "bg-primary text-black shadow-[0_0_12px_rgba(204,255,0,0.3)]"
                : "text-slate-400 hover:text-white hover:bg-white/5"
            }`}
          >
            <span className="material-symbols-outlined text-[16px]">{tab.icon}</span>
            <span className="hidden sm:inline">{tab.label}</span>
          </button>
        ))}
      </div>

      {/* ── REGISTRATIONS TAB ── */}
      {activeTab === "registrations" && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-label text-xs tracking-[0.2em] text-slate-500 uppercase font-bold">Registered Students</h3>
            <span className="font-label text-[0.6rem] text-slate-600 tracking-widest">
              {registrations.filter((r) => r.status === "REGISTERED").length} STUDENTS
            </span>
          </div>

          {rLoading ? (
            <div className="flex justify-center py-12">
              <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
          ) : registrations.length === 0 ? (
            <div className="bg-[#121212] border border-[#222222] rounded-2xl p-10 text-center">
              <span className="material-symbols-outlined text-3xl text-slate-600 mb-3 block">people</span>
              <p className="text-slate-400">No registrations yet.</p>
            </div>
          ) : (
            <div className="bg-[#121212] border border-[#222222] rounded-2xl overflow-hidden">
              <div className="grid grid-cols-[1fr_auto_auto] gap-4 px-5 py-3 border-b border-[#222222] text-[10px] font-label uppercase tracking-widest text-slate-600">
                <span>Student</span>
                <span>Registered At</span>
                <span>Status</span>
              </div>
              {registrations.map((reg: SessionRegistration) => (
                <div
                  key={reg.id}
                  className="grid grid-cols-[1fr_auto_auto] gap-4 items-center px-5 py-3.5 border-b border-[#1a1a1a] last:border-0 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0 text-primary font-black text-xs">
                      {(reg.user?.full_name ?? "?").slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{reg.user?.full_name ?? "Unknown"}</p>
                      <p className="text-xs text-slate-500 truncate">{reg.user?.email ?? ""}</p>
                    </div>
                  </div>
                  <span className="text-xs text-slate-500 whitespace-nowrap">
                    {new Date(reg.registered_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    reg.status === "REGISTERED"
                      ? "bg-primary/10 text-primary border-primary/20"
                      : "bg-white/5 text-slate-500 border-white/5"
                  }`}>
                    {reg.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── ATTENDANCE TAB ── */}
      {activeTab === "attendance" && (
        <div>
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-label text-xs tracking-[0.2em] text-slate-500 uppercase font-bold">Attendance Records</h3>
            <span className="font-label text-[0.6rem] text-slate-600 tracking-widest">
              {attendance.length} RECORDS
            </span>
          </div>

          {aLoading ? (
            <div className="flex justify-center py-12">
              <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
          ) : attendance.length === 0 ? (
            <div className="bg-[#121212] border border-[#222222] rounded-2xl p-10 text-center">
              <span className="material-symbols-outlined text-3xl text-slate-600 mb-3 block">fact_check</span>
              <p className="text-slate-400">No attendance records yet.</p>
              <p className="text-slate-600 text-sm mt-1">Records appear when students click "Join Session".</p>
            </div>
          ) : (
            <div className="bg-[#121212] border border-[#222222] rounded-2xl overflow-hidden">
              <div className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-3 px-5 py-3 border-b border-[#222222] text-[10px] font-label uppercase tracking-widest text-slate-600">
                <span>Student</span>
                <span>Joined</span>
                <span>Left</span>
                <span>Duration</span>
                <span>Status</span>
              </div>
              {attendance.map((att: SessionAttendance) => (
                <div
                  key={att.id}
                  className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-3 items-center px-5 py-3.5 border-b border-[#1a1a1a] last:border-0 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-white/5 border border-white/10 flex items-center justify-center flex-shrink-0 text-slate-400 font-black text-xs">
                      {(att.user?.full_name ?? "?").slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-white truncate">{att.user?.full_name ?? "Unknown"}</p>
                      <p className="text-xs text-slate-500 truncate">{att.user?.email ?? ""}</p>
                    </div>
                  </div>
                  <span className="text-xs text-slate-400 whitespace-nowrap">
                    {att.joined_at ? new Date(att.joined_at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) : "—"}
                  </span>
                  <span className="text-xs text-slate-400 whitespace-nowrap">
                    {att.left_at ? new Date(att.left_at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) : "—"}
                  </span>
                  <span className="text-xs text-slate-400 whitespace-nowrap">
                    {att.duration_minutes ? `${att.duration_minutes}m` : "—"}
                  </span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border whitespace-nowrap ${
                    att.attendance_status
                      ? ATTENDANCE_STYLE[att.attendance_status] ?? "bg-white/5 text-slate-500 border-white/5"
                      : "bg-white/5 text-slate-500 border-white/5"
                  }`}>
                    {att.attendance_status ?? "ABSENT"}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ── ANALYTICS TAB ── */}
      {activeTab === "analytics" && (
        <div>
          <h3 className="font-label text-xs tracking-[0.2em] text-slate-500 uppercase font-bold mb-6">Session Analytics</h3>

          {anLoading ? (
            <div className="flex justify-center py-12">
              <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <div className="space-y-6">
              {/* Funnel */}
              <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
                <p className="text-xs font-label uppercase tracking-widest text-slate-500 mb-5">Participation Funnel</p>
                <div className="space-y-4">
                  {[
                    {
                      label: "Registered",
                      value: analytics?.total_registrations ?? 0,
                      total: analytics?.total_registrations ?? 1,
                      color: "bg-blue-500",
                      textColor: "text-blue-400",
                    },
                    {
                      label: "Attended",
                      value: analytics?.total_attendees ?? 0,
                      total: analytics?.total_registrations ?? 1,
                      color: "bg-primary",
                      textColor: "text-primary",
                    },
                    {
                      label: "Absent",
                      value: (analytics?.total_registrations ?? 0) - (analytics?.total_attendees ?? 0),
                      total: analytics?.total_registrations ?? 1,
                      color: "bg-slate-600",
                      textColor: "text-slate-500",
                    },
                  ].map((row) => (
                    <div key={row.label} className="flex items-center gap-4">
                      <div className="w-24 flex-shrink-0">
                        <p className="text-xs font-label text-slate-500 uppercase tracking-wider">{row.label}</p>
                        <p className={`font-headline text-xl font-black ${row.textColor}`}>{row.value}</p>
                      </div>
                      <div className="flex-1 h-3 bg-white/5 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${row.color} transition-all`}
                          style={{ width: `${row.total > 0 ? Math.min((row.value / row.total) * 100, 100) : 0}%` }}
                        />
                      </div>
                      <div className="w-10 text-right">
                        <span className="text-xs text-slate-500">
                          {row.total > 0 ? `${Math.round((row.value / row.total) * 100)}%` : "—"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Key Metrics Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="bg-[#121212] border border-[#222222] rounded-2xl p-5">
                  <p className="font-label text-[10px] uppercase tracking-widest text-slate-500 mb-2">Attendance Rate</p>
                  <p className="font-headline text-3xl font-black text-primary">{analytics?.attendance_percentage ?? 0}%</p>
                </div>
                <div className="bg-[#121212] border border-[#222222] rounded-2xl p-5">
                  <p className="font-label text-[10px] uppercase tracking-widest text-slate-500 mb-2">Avg Duration</p>
                  <p className="font-headline text-3xl font-black text-amber-400">
                    {analytics?.avg_duration_minutes ? `${analytics.avg_duration_minutes}m` : "—"}
                  </p>
                </div>
                <div className="bg-[#121212] border border-[#222222] rounded-2xl p-5">
                  <p className="font-label text-[10px] uppercase tracking-widest text-slate-500 mb-2">Session Duration</p>
                  <p className="font-headline text-3xl font-black text-blue-400">
                    {Math.round((new Date(session.end_time).getTime() - new Date(session.start_time).getTime()) / 60000)}m
                  </p>
                </div>
              </div>

              {/* Export CTA */}
              <div className="bg-[#0f0f0f] border border-dashed border-[#222222] rounded-2xl p-6 flex items-center justify-between gap-4">
                <div>
                  <p className="font-bold text-white mb-1">Export Full Report</p>
                  <p className="text-slate-500 text-sm">Download all attendance data as a CSV file.</p>
                </div>
                <button
                  onClick={handleExportCSV}
                  disabled={exporting}
                  className="flex items-center gap-2 bg-primary text-black px-5 py-2.5 rounded-xl font-bold hover:brightness-110 transition-all text-sm disabled:opacity-50 flex-shrink-0"
                >
                  {exporting ? (
                    <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <span className="material-symbols-outlined text-[16px]">download</span>
                  )}
                  Export CSV
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
