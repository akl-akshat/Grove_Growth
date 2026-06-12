"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useCampaignById, useTasks, useTaskAnalytics, useSessions, useDeleteSession, useUpdateSession, useCampaignApplications, useReviewApplication, useBulkReviewApplications } from "@/hooks/useSupabase";
import type { Task } from "@/types/api";
import type { Session, CampaignApplication } from "@/types/api";
import type { TaskAnalytics } from "@/lib/api/rpc";
import { deriveSessionStatus } from "@/lib/api/sessions";
import { useAuthStore } from "@/lib/authStore";

const STATUS_STYLES: Record<string, string> = {
  ACTIVE:    "bg-primary/10 text-primary border-primary/20",
  DRAFT:     "bg-orange-500/10 text-orange-500 border-orange-500/20",
  ENDED:     "bg-white/5 text-slate-500 border-white/5",
  CLOSED:    "bg-white/5 text-slate-500 border-white/5",
};

const STATUS_BAR_COLOR: Record<string, string> = {
  ACTIVE: "bg-primary",
  DRAFT:  "bg-orange-500",
  ENDED:  "bg-slate-600",
  CLOSED: "bg-slate-600",
};

const SESSION_STATUS_STYLE: Record<string, string> = {
  UPCOMING:  "bg-blue-500/10 text-blue-400 border-blue-500/20",
  LIVE:      "bg-primary/10 text-primary border-primary/20",
  COMPLETED: "bg-white/5 text-slate-500 border-white/5",
  CANCELLED: "bg-rose-500/10 text-rose-400 border-rose-500/20",
};

const SESSION_STATUS_DOT: Record<string, string> = {
  UPCOMING:  "bg-blue-400",
  LIVE:      "bg-primary",
  COMPLETED: "bg-slate-600",
  CANCELLED: "bg-rose-400",
};

const SUB_ICONS: Record<string, string> = { FILE: "upload_file", URL: "link", FORM: "quiz" };

type Tab = "tasks" | "sessions" | "analytics" | "applications";

// ── Timeline helpers ────────────────────────────────────────────────────────

function CampaignTimeline({ campaign, tasks }: { campaign: { start_date: string | null; end_date: string | null }; tasks: Task[] }) {
  const start = campaign.start_date ? new Date(campaign.start_date) : null;
  const end   = campaign.end_date   ? new Date(campaign.end_date)   : null;

  if (!start) {
    return (
      <div className="bg-[#121212] border border-[#222222] rounded-2xl p-8 text-center">
        <span className="material-symbols-outlined text-3xl text-slate-600 mb-2 block">calendar_today</span>
        <p className="text-slate-500 text-sm">No start date set for this campaign.</p>
        <p className="text-slate-600 text-xs mt-1">Edit the campaign to add dates and unlock the timeline view.</p>
      </div>
    );
  }

  const now = new Date();
  const lastDeadline = tasks
    .map((t) => t.deadline ? new Date(t.deadline) : null)
    .filter(Boolean) as Date[];

  const effectiveEnd = end
    ?? (lastDeadline.length > 0
        ? new Date(Math.max(...lastDeadline.map((d) => d.getTime())) + 86400000)
        : new Date(start.getTime() + 60 * 86400000));

  const totalMs = effectiveEnd.getTime() - start.getTime();

  function pct(date: Date) {
    return Math.min(100, Math.max(0, ((date.getTime() - start!.getTime()) / totalMs) * 100));
  }

  const nowPct = pct(now);
  const dayCount = Math.ceil(totalMs / 86400000);

  const tickCount = Math.min(7, dayCount + 1);
  const ticks = Array.from({ length: tickCount }, (_, i) => {
    const d = new Date(start.getTime() + (i / (tickCount - 1)) * totalMs);
    return { date: d, pct: (i / (tickCount - 1)) * 100 };
  });

  return (
    <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6 overflow-x-auto">
      <div className="flex items-center gap-6 mb-6 flex-wrap">
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-primary" />
          <span className="text-[10px] font-label uppercase tracking-widest text-slate-500">Active Task</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-orange-500" />
          <span className="text-[10px] font-label uppercase tracking-widest text-slate-500">Draft Task</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-slate-600" />
          <span className="text-[10px] font-label uppercase tracking-widest text-slate-500">Closed / Ended</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-0.5 h-4 bg-rose-400" />
          <span className="text-[10px] font-label uppercase tracking-widest text-slate-500">Today</span>
        </div>
      </div>

      <div className="relative min-w-[600px]">
        <div className="relative h-2 bg-white/5 rounded-full mb-6">
          <div className="absolute inset-0 rounded-full bg-white/5" />
          {nowPct >= 0 && nowPct <= 100 && (
            <div
              className="absolute top-1/2 -translate-y-1/2 w-0.5 h-6 bg-rose-400 shadow-[0_0_8px_rgba(248,113,113,0.6)] z-10"
              style={{ left: `${nowPct}%` }}
            />
          )}
        </div>

        <div className="relative h-5 mb-4">
          {ticks.map((t, i) => (
            <div
              key={i}
              className="absolute flex flex-col items-center"
              style={{ left: `${t.pct}%`, transform: "translateX(-50%)" }}
            >
              <div className="w-px h-2 bg-white/10 mb-1" />
              <span className="text-[9px] font-label text-slate-600 whitespace-nowrap">
                {t.date.toLocaleDateString("en-US", { month: "short", day: "numeric" })}
              </span>
            </div>
          ))}
        </div>

        {tasks.length === 0 ? (
          <p className="text-slate-600 text-sm text-center py-4">No tasks to show on the timeline yet.</p>
        ) : (
          <div className="space-y-3">
            {tasks.map((task) => {
              const deadlineDate = task.deadline ? new Date(task.deadline) : null;
              const barEnd = deadlineDate ?? effectiveEnd;
              const barLeftPct  = 0;
              const barWidthPct = pct(barEnd);
              const barColor    = STATUS_BAR_COLOR[task.status] ?? "bg-slate-600";
              const isPast      = deadlineDate ? deadlineDate < now : false;

              return (
                <div key={task.id} className="flex items-center gap-4">
                  <div className="w-40 flex-shrink-0 text-right pr-3">
                    <p className="text-xs font-bold text-white truncate">{task.title}</p>
                    <p className="text-[9px] font-label text-slate-600 uppercase tracking-widest">
                      {deadlineDate
                        ? `Due ${deadlineDate.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
                        : "No deadline"}
                    </p>
                  </div>

                  <div className="relative flex-1 h-7 bg-white/[0.03] rounded-lg overflow-hidden border border-white/5">
                    <div
                      className={`absolute top-0 h-full rounded-lg transition-all ${barColor} ${isPast ? "opacity-40" : "opacity-80"}`}
                      style={{ left: `${barLeftPct}%`, width: `${barWidthPct}%` }}
                    />
                    {nowPct >= 0 && nowPct <= 100 && (
                      <div
                        className="absolute top-0 h-full w-px bg-rose-400/70 z-10"
                        style={{ left: `${nowPct}%` }}
                      />
                    )}
                    {deadlineDate && (
                      <div
                        className="absolute top-0 h-full w-0.5 bg-white/30 z-10"
                        style={{ left: `${pct(deadlineDate)}%` }}
                      />
                    )}
                    {barWidthPct > 12 && (
                      <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[9px] font-black uppercase tracking-widest text-black/80">
                        {task.status}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="flex justify-between mt-6 pt-4 border-t border-white/5 text-[10px] font-label text-slate-600 uppercase tracking-widest">
        <span>
          Start: {start.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
        </span>
        <span>
          {end
            ? `End: ${end.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
            : "Open-ended campaign"}
        </span>
      </div>
    </div>
  );
}

// ── Session Card (Admin) ───────────────────────────────────────────────────────

function AdminSessionCard({ session, campaignId }: { session: Session; campaignId: string }) {
  const derivedStatus = deriveSessionStatus(session);
  const deleteSession = useDeleteSession();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const startDate = new Date(session.start_time);
  const endDate   = new Date(session.end_time);

  const handleDelete = async () => {
    if (!confirmDelete) { setConfirmDelete(true); return; }
    await deleteSession.mutateAsync(session.id);
    setConfirmDelete(false);
  };

  return (
    <div className="bg-[#121212] border border-[#222222] rounded-2xl p-5 hover:border-[#333333] transition-all">
      <div className="flex items-start gap-4">
        {/* Icon */}
        <div className="w-10 h-10 rounded-xl bg-primary/5 border border-primary/20 flex items-center justify-center flex-shrink-0 mt-0.5">
          <span className="material-symbols-outlined text-primary text-sm">videocam</span>
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-1">
            <p className="font-bold text-white truncate">{session.title}</p>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border flex items-center gap-1 ${SESSION_STATUS_STYLE[derivedStatus] ?? SESSION_STATUS_STYLE.UPCOMING}`}>
              {derivedStatus === "LIVE" && (
                <span className={`w-1.5 h-1.5 rounded-full ${SESSION_STATUS_DOT[derivedStatus]} animate-pulse`} />
              )}
              {derivedStatus}
            </span>
          </div>

          {session.category && (
            <p className="text-[10px] font-label text-slate-500 uppercase tracking-widest mb-1">{session.category}</p>
          )}

          <div className="flex items-center gap-4 flex-wrap text-xs text-slate-500 mt-2">
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[13px]">calendar_month</span>
              {startDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
            </span>
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[13px]">schedule</span>
              {startDate.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })} – {endDate.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
            </span>
            <span className="flex items-center gap-1">
              <span className="material-symbols-outlined text-[13px]">group</span>
              {session.registration_count ?? 0} registered
            </span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border bg-white/5 text-slate-400 border-white/10`}>
              {session.visibility}
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 flex-shrink-0">
          <Link
            href={`/admin/campaigns/${campaignId}/sessions/${session.id}`}
            className="flex items-center justify-center p-2 rounded-lg text-slate-400 hover:text-primary hover:bg-primary/10 transition-colors"
            title="View Details"
          >
            <span className="material-symbols-outlined text-[18px]">bar_chart</span>
          </Link>
          <Link
            href={`/admin/campaigns/${campaignId}/sessions/${session.id}/edit`}
            className="flex items-center justify-center p-2 rounded-lg text-slate-400 hover:text-white hover:bg-[#222222] transition-colors"
            title="Edit Session"
          >
            <span className="material-symbols-outlined text-[18px]">edit</span>
          </Link>
          <button
            onClick={handleDelete}
            disabled={deleteSession.isPending}
            className={`flex items-center justify-center p-2 rounded-lg transition-colors ${
              confirmDelete
                ? "text-rose-400 bg-rose-500/10 hover:bg-rose-500/20"
                : "text-slate-500 hover:text-rose-400 hover:bg-rose-500/10"
            }`}
            title={confirmDelete ? "Click again to confirm delete" : "Delete Session"}
          >
            <span className="material-symbols-outlined text-[18px]">
              {confirmDelete ? "warning" : "delete"}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Page ────────────────────────────────────────────────────────────────────

export default function CampaignDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [activeTab, setActiveTab] = useState<Tab>("tasks");

  const { data: campaign, isLoading: cLoading, error } = useCampaignById(id);
  const { data: allTasks, isLoading: tLoading } = useTasks({ campaign_id: id });
  const { data: sessions, isLoading: sLoading } = useSessions(id);

  const tasks = allTasks ?? [];
  const { data: taskAnalyticsRaw } = useTaskAnalytics(id);
  const taskAnalyticsMap = new Map<string, TaskAnalytics>(
    (taskAnalyticsRaw ?? []).map((ta) => [ta.task_id, ta])
  );

  const totalEnrolled = taskAnalyticsRaw
    ? taskAnalyticsRaw.reduce((sum, ta) => sum + (ta.total_enrollments ?? 0), 0)
    : 0;
  const totalCompleted = taskAnalyticsRaw
    ? taskAnalyticsRaw.reduce((sum, ta) => sum + (ta.total_completions ?? 0), 0)
    : 0;
  const campaignRate = totalEnrolled > 0
    ? Math.round((totalCompleted / totalEnrolled) * 100)
    : 0;

  const sessionList = sessions ?? [];

  if (cLoading || tLoading) {
    return (
      <main className="p-6 lg:p-12 min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </main>
    );
  }

  if (error || !campaign) {
    return (
      <main className="p-6 lg:p-12 min-h-screen flex items-center justify-center">
        <div className="text-center">
          <span className="material-symbols-outlined text-4xl text-slate-600 mb-4 block">error</span>
          <p className="text-slate-400 text-lg">Campaign not found.</p>
          <Link href="/admin/campaigns" className="text-primary text-sm mt-4 block">← Back to Campaigns</Link>
        </div>
      </main>
    );
  }

  const TABS: { key: Tab; label: string; icon: string; count?: number }[] = [
    { key: "tasks",    label: "Tasks",        icon: "task",     count: tasks.length },
    { key: "sessions", label: "Live Sessions", icon: "videocam", count: sessionList.length },
    { key: "analytics",label: "Analytics",     icon: "bar_chart" },
    ...(campaign.campaign_type === "SELECTIVE"
      ? [{ key: "applications" as Tab, label: "Applicants", icon: "how_to_reg" }]
      : []),
  ];

  return (
    <main className="p-6 lg:p-12 min-h-screen min-w-0">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[#94a3b8] text-sm mb-8 font-label">
        <Link href="/admin/campaigns" className="hover:text-primary transition-colors">Campaigns</Link>
        <span className="material-symbols-outlined text-sm">chevron_right</span>
        <span className="text-[#f5f6f8]">{campaign.title}</span>
      </div>

      {/* Campaign Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-10">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <h1 className="font-headline text-3xl lg:text-4xl font-black tracking-tight">{campaign.title}</h1>
            <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${STATUS_STYLES[campaign.status] ?? STATUS_STYLES.DRAFT}`}>
              {campaign.status}
            </span>
            {campaign.campaign_type === "SELECTIVE" && (
          <span className="ml-3 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-violet-500/10 text-violet-400 border border-violet-500/20 flex items-center gap-1">
            <span className="material-symbols-outlined text-[12px]">how_to_reg</span>
            Selective Program
          </span>
        )}
      </div>
          {campaign.brand_name && <p className="text-slate-400">{campaign.brand_name}</p>}
          {campaign.description && <p className="text-slate-500 mt-2 max-w-2xl">{campaign.description}</p>}

          {(campaign.start_date || campaign.end_date) && (
            <div className="flex items-center gap-2 mt-3 text-xs font-label text-slate-500">
              <span className="material-symbols-outlined text-sm text-slate-600">calendar_month</span>
              {campaign.start_date && (
                <span>{new Date(campaign.start_date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
              )}
              {campaign.start_date && campaign.end_date && <span>→</span>}
              {campaign.end_date && (
                <span>{new Date(campaign.end_date).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</span>
              )}
              {!campaign.end_date && <span className="text-slate-600">Open-ended</span>}
            </div>
          )}
        </div>
        <div className="flex items-center gap-3 flex-shrink-0">
          <Link
            href={`/admin/campaigns/${id}/edit`}
            className="flex items-center gap-2 bg-[#222222] text-[#f5f6f8] px-5 py-3 rounded-xl font-bold hover:bg-[#333] transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[20px]">edit</span>
            <span className="hidden sm:inline">Edit</span>
          </Link>
          {activeTab === "tasks" && (
            <Link
              href={`/admin/tasks/new?campaignId=${id}`}
              className="flex items-center gap-2 bg-primary text-black px-6 py-3 rounded-xl font-bold hover:brightness-110 transition-all shadow-[0_0_15px_rgba(204,255,0,0.2)] whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[20px]">add_circle</span>
              Add Task
            </Link>
          )}
          {activeTab === "sessions" && (
            <Link
              href={`/admin/campaigns/${id}/sessions/new`}
              className="flex items-center gap-2 bg-primary text-black px-6 py-3 rounded-xl font-bold hover:brightness-110 transition-all shadow-[0_0_15px_rgba(204,255,0,0.2)] whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[20px]">add_circle</span>
              Add Session
            </Link>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 mb-10">
        {[
          { label: "Total Tasks",    value: tasks.length,                                          icon: "task",       color: "text-primary" },
          { label: "Active",         value: tasks.filter((t: Task) => t.status === "ACTIVE").length, icon: "play_circle", color: "text-primary" },
          { label: "Draft",          value: tasks.filter((t: Task) => t.status === "DRAFT").length,  icon: "edit_note",   color: "text-orange-500" },
          { label: "Sessions",       value: sessionList.length,                                     icon: "videocam",    color: "text-blue-400" },
          { label: "Total Enrolled", value: totalEnrolled,                                          icon: "group",       color: "text-amber-400" },
          { label: "Completion Rate",value: campaignRate,                                            icon: "check_circle",color: "text-emerald-400", suffix: "%" },
        ].map((s) => (
          <div key={s.label} className="bg-[#121212] border border-[#222222] rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-2">
              <span className={`material-symbols-outlined text-sm ${s.color ?? "text-primary"}`}>{s.icon}</span>
              <span className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8]">{s.label}</span>
            </div>
            <p className="font-headline text-2xl font-black">
              {s.value}{(s as { suffix?: string }).suffix ?? ""}
            </p>
          </div>
        ))}
      </div>

      {/* ── Tab Navigation ── */}
      <div className="flex items-center gap-1 mb-8 bg-[#111111] rounded-xl p-1 w-fit border border-white/5">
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
            {tab.count !== undefined && (
              <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                activeTab === tab.key ? "bg-black/20 text-black" : "bg-white/10 text-slate-400"
              }`}>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ── TASKS TAB ── */}
      {activeTab === "tasks" && (
        <>
          {/* Timeline */}
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-4">
              <span className="material-symbols-outlined text-primary text-sm">timeline</span>
              <h3 className="font-label text-xs tracking-[0.2em] text-slate-500 uppercase font-bold">Task Timeline</h3>
            </div>
            <CampaignTimeline campaign={campaign} tasks={tasks} />
          </div>

          {/* Task List */}
          <div className="mb-6 flex items-center justify-between">
            <h3 className="font-label text-xs tracking-[0.2em] text-slate-500 uppercase font-bold">Tasks in this Campaign</h3>
            <span className="font-label text-[0.6rem] text-slate-600 tracking-widest">{tasks.length} TASKS</span>
          </div>

          {tasks.length === 0 ? (
            <div className="bg-[#121212] border border-[#222222] rounded-2xl p-12 text-center">
              <span className="material-symbols-outlined text-3xl text-slate-600 mb-3 block">playlist_add</span>
              <p className="text-slate-400">No tasks yet.</p>
              <Link href={`/admin/tasks/new?campaignId=${id}`} className="text-primary text-sm mt-2 inline-block hover:brightness-125">Add your first task →</Link>
            </div>
          ) : (
            <div className="space-y-3">
              {tasks.map((task: Task) => {
                const enrolled = task.enrollment_count ?? 0;
                const maxCap   = task.max_capacity;
                const ta = taskAnalyticsMap.get(task.id);
                const completions = ta?.total_completions ?? 0;
                const pending = ta?.pending_submissions ?? 0;
                const completionRate = ta?.completion_rate ?? 0;
                const crColor = completionRate >= 70 ? "text-emerald-400" : completionRate >= 40 ? "text-amber-400" : "text-slate-500";

                return (
                  <div key={task.id} className="bg-[#121212] border border-[#222222] rounded-2xl p-5 flex items-center gap-4 hover:border-[#333333] transition-all">
                    <div className="size-10 rounded-xl bg-primary/5 border border-primary/20 flex items-center justify-center flex-shrink-0">
                      <span className="material-symbols-outlined text-primary text-sm">{SUB_ICONS[task.submission_type] ?? "help"}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-white truncate">{task.title}</p>
                      <p className="text-slate-500 text-xs truncate">{task.description ?? ""}</p>
                    </div>

                    <div className="hidden md:flex items-center gap-5 flex-shrink-0">
                      <div className="text-center">
                        <p className="font-headline font-bold text-white text-sm">{enrolled.toLocaleString()}</p>
                        <p className="font-label text-[9px] uppercase tracking-wider text-slate-500">Enrolled</p>
                      </div>
                      <div className="text-center">
                        <p className={`font-headline font-bold text-sm ${completions > 0 ? "text-emerald-400" : "text-slate-600"}`}>
                          {completions.toLocaleString()}
                        </p>
                        <p className="font-label text-[9px] uppercase tracking-wider text-slate-500">Done</p>
                      </div>
                      {pending > 0 && (
                        <div className="text-center">
                          <p className="font-headline font-bold text-amber-400 text-sm">{pending.toLocaleString()}</p>
                          <p className="font-label text-[9px] uppercase tracking-wider text-slate-500">Pending</p>
                        </div>
                      )}
                      {enrolled > 0 && (
                        <div className="text-center">
                          <p className={`font-headline font-bold text-sm ${crColor}`}>{completionRate.toFixed(0)}%</p>
                          <p className="font-label text-[9px] uppercase tracking-wider text-slate-500">Rate</p>
                        </div>
                      )}
                    </div>

                    <div className="hidden sm:flex items-center gap-4 flex-shrink-0 text-sm">
                      {task.deadline && (
                        <span className="text-slate-400 text-xs flex items-center gap-1">
                          <span className="material-symbols-outlined text-xs leading-none">schedule</span>
                          {new Date(task.deadline).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                        </span>
                      )}
                      <span className="text-primary font-bold">{task.points_reward} PTS + XP</span>
                      <span className="text-slate-400 text-xs">{maxCap ? `${enrolled}/${maxCap}` : "∞"}</span>
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase border ${STATUS_STYLES[task.status] ?? STATUS_STYLES.DRAFT}`}>
                        {task.status}
                      </span>
                      <Link
                        href={`/admin/tasks/${task.id}/edit`}
                        className="flex items-center justify-center p-2 rounded-lg text-slate-400 hover:text-white hover:bg-[#222222] transition-colors"
                        title="Edit Task"
                      >
                        <span className="material-symbols-outlined text-[18px]">edit</span>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* ── SESSIONS TAB ── */}
      {activeTab === "sessions" && (
        <>
          <div className="mb-6 flex items-center justify-between">
            <h3 className="font-label text-xs tracking-[0.2em] text-slate-500 uppercase font-bold">Live Sessions</h3>
            <span className="font-label text-[0.6rem] text-slate-600 tracking-widest">{sessionList.length} SESSIONS</span>
          </div>

          {sLoading ? (
            <div className="flex justify-center py-12">
              <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
          ) : sessionList.length === 0 ? (
            <div className="bg-[#121212] border border-[#222222] rounded-2xl p-12 text-center">
              <span className="material-symbols-outlined text-3xl text-slate-600 mb-3 block">videocam_off</span>
              <p className="text-slate-400">No sessions yet.</p>
              <p className="text-slate-600 text-sm mt-1 mb-4">Create your first live session for this campaign.</p>
              <Link
                href={`/admin/campaigns/${id}/sessions/new`}
                className="inline-flex items-center gap-2 bg-primary text-black px-5 py-2.5 rounded-xl font-bold hover:brightness-110 transition-all text-sm"
              >
                <span className="material-symbols-outlined text-[18px]">add_circle</span>
                Create Session
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {sessionList.map((session: Session) => (
                <AdminSessionCard key={session.id} session={session} campaignId={id} />
              ))}
            </div>
          )}
        </>
      )}

      {/* ── ANALYTICS TAB ── */}
      {activeTab === "analytics" && (
        <>
          <div className="mb-6">
            <h3 className="font-label text-xs tracking-[0.2em] text-slate-500 uppercase font-bold mb-6">Campaign Analytics</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
              {[
                { label: "Total Enrolled", value: totalEnrolled, icon: "group", color: "text-amber-400" },
                { label: "Total Completed", value: totalCompleted, icon: "check_circle", color: "text-emerald-400" },
                { label: "Completion Rate", value: `${campaignRate}%`, icon: "trending_up", color: "text-primary" },
              ].map((s) => (
                <div key={s.label} className="bg-[#121212] border border-[#222222] rounded-2xl p-6 flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center">
                    <span className={`material-symbols-outlined text-2xl ${s.color}`}>{s.icon}</span>
                  </div>
                  <div>
                    <p className="font-headline text-2xl font-black">{s.value}</p>
                    <p className="font-label text-[10px] uppercase tracking-widest text-slate-500">{s.label}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Per-task analytics */}
            <h3 className="font-label text-xs tracking-[0.2em] text-slate-500 uppercase font-bold mb-4">Task Breakdown</h3>
            {tasks.length === 0 ? (
              <div className="bg-[#121212] border border-[#222222] rounded-2xl p-8 text-center">
                <p className="text-slate-500 text-sm">No tasks in this campaign yet.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {tasks.map((task: Task) => {
                  const ta = taskAnalyticsMap.get(task.id);
                  const cr = ta?.completion_rate ?? 0;
                  const crColor = cr >= 70 ? "bg-emerald-500" : cr >= 40 ? "bg-amber-500" : "bg-slate-600";
                  return (
                    <div key={task.id} className="bg-[#121212] border border-[#222222] rounded-xl p-4 flex items-center gap-4">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-white truncate">{task.title}</p>
                        <div className="flex items-center gap-3 mt-1">
                          <div className="h-1.5 w-32 bg-white/10 rounded-full overflow-hidden">
                            <div className={`h-full rounded-full ${crColor}`} style={{ width: `${Math.min(cr, 100)}%` }} />
                          </div>
                          <span className="text-[11px] text-slate-500">{cr.toFixed(0)}% rate</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-5 flex-shrink-0 text-center">
                        <div>
                          <p className="text-sm font-bold text-white">{ta?.total_enrollments ?? 0}</p>
                          <p className="text-[9px] font-label text-slate-600 uppercase tracking-wider">Enrolled</p>
                        </div>
                        <div>
                          <p className="text-sm font-bold text-emerald-400">{ta?.total_completions ?? 0}</p>
                          <p className="text-[9px] font-label text-slate-600 uppercase tracking-wider">Done</p>
                        </div>
                        <div>
                          <p className="text-sm font-bold text-amber-400">{ta?.pending_submissions ?? 0}</p>
                          <p className="text-[9px] font-label text-slate-600 uppercase tracking-wider">Pending</p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
      {/* ── APPLICATIONS TAB (SELECTIVE only) ── */}
      {activeTab === "applications" && campaign.campaign_type === "SELECTIVE" && (
        <ApplicationsTab campaignId={id} />
      )}
    </main>
  );
}

// ── Applications Tab Component ──────────────────────────────────────────

const APP_STATUS_STYLE: Record<string, string> = {
  PENDING:  "bg-amber-500/10 text-amber-400 border-amber-500/20",
  SELECTED: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
  REJECTED: "bg-rose-500/10 text-rose-400 border-rose-500/20",
};

function ApplicationsTab({ campaignId }: { campaignId: string }) {
  const { data: applications = [], isLoading } = useCampaignApplications(campaignId);
  const reviewMut      = useReviewApplication();
  const bulkReviewMut  = useBulkReviewApplications();
  const adminId        = useAuthStore((s) => s.userId);

  const [search, setSearch]           = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "PENDING" | "SELECTED" | "REJECTED">("ALL");
  const [selected, setSelected]       = useState<Set<string>>(new Set());
  const [viewApp, setViewApp]         = useState<CampaignApplication | null>(null);

  const filtered = applications.filter((a) => {
    const matchStatus = statusFilter === "ALL" || a.status === statusFilter;
    const q = search.toLowerCase();
    const matchSearch = !q ||
      (a.full_name ?? "").toLowerCase().includes(q) ||
      (a.email ?? "").toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  const pending  = applications.filter((a) => a.status === "PENDING").length;
  const selected_ = applications.filter((a) => a.status === "SELECTED").length;
  const rejected = applications.filter((a) => a.status === "REJECTED").length;

  function toggleSelect(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function toggleAll() {
    if (selected.size === filtered.length) {
      setSelected(new Set());
    } else {
      setSelected(new Set(filtered.map((a) => a.id)));
    }
  }

  function handleBulkAction(action: "SELECTED" | "REJECTED") {
    if (selected.size === 0) return;
    bulkReviewMut.mutate(
      { applicationIds: Array.from(selected), action, campaignId },
      { onSuccess: () => setSelected(new Set()) }
    );
  }

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: "Total",    value: applications.length, icon: "group",        color: "text-slate-400" },
          { label: "Pending",  value: pending,             icon: "hourglass_top", color: "text-amber-400" },
          { label: "Selected", value: selected_,           icon: "check_circle",  color: "text-emerald-400" },
          { label: "Rejected", value: rejected,            icon: "cancel",        color: "text-rose-400" },
        ].map((s) => (
          <div key={s.label} className="bg-[#121212] border border-[#222222] rounded-2xl p-4 flex items-center gap-3">
            <span className={`material-symbols-outlined ${s.color}`}>{s.icon}</span>
            <div>
              <p className="font-headline text-xl font-black">{s.value}</p>
              <p className="font-label text-[10px] uppercase tracking-widest text-slate-500">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Search + Filter + Bulk Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1">
          <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-500">search</span>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or email..."
            className="w-full bg-[#141414] border border-white/5 text-sm rounded-xl pl-12 pr-4 py-3 text-slate-200 placeholder:text-slate-500 outline-none focus:ring-1 focus:ring-primary"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
          className="appearance-none bg-[#141414] border border-white/5 text-sm rounded-xl px-4 py-3 text-slate-200 outline-none focus:ring-1 focus:ring-primary"
        >
          <option value="ALL">All Status</option>
          <option value="PENDING">Pending</option>
          <option value="SELECTED">Selected</option>
          <option value="REJECTED">Rejected</option>
        </select>
        {selected.size > 0 && (
          <div className="flex gap-2">
            <button
              onClick={() => handleBulkAction("SELECTED")}
              disabled={bulkReviewMut.isPending}
              className="px-4 py-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-sm font-bold hover:bg-emerald-500/20 transition-all disabled:opacity-50"
            >
              Accept ({selected.size})
            </button>
            <button
              onClick={() => handleBulkAction("REJECTED")}
              disabled={bulkReviewMut.isPending}
              className="px-4 py-2 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20 text-sm font-bold hover:bg-rose-500/20 transition-all disabled:opacity-50"
            >
              Reject ({selected.size})
            </button>
          </div>
        )}
      </div>

      {/* Applications Table */}
      {filtered.length === 0 ? (
        <div className="bg-[#121212] border border-[#222222] rounded-2xl p-12 text-center">
          <span className="material-symbols-outlined text-3xl text-slate-600 mb-3 block">inbox</span>
          <p className="text-slate-400">{applications.length === 0 ? "No applications yet." : "No applications match your filters."}</p>
        </div>
      ) : (
        <div className="bg-[#121212] border border-[#222222] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="border-b border-white/5 bg-white/[0.02]">
                  <th className="px-4 py-4">
                    <input
                      type="checkbox"
                      checked={selected.size === filtered.length && filtered.length > 0}
                      onChange={toggleAll}
                      className="rounded border-[#333] bg-[#0a0a0a] accent-primary"
                    />
                  </th>
                  <th className="px-4 py-4 text-xs font-bold uppercase tracking-widest text-slate-500">Applicant</th>
                  <th className="px-4 py-4 text-xs font-bold uppercase tracking-widest text-slate-500">Social</th>
                  <th className="px-4 py-4 text-xs font-bold uppercase tracking-widest text-slate-500">Applied</th>
                  <th className="px-4 py-4 text-xs font-bold uppercase tracking-widest text-slate-500">Status</th>
                  <th className="px-4 py-4 text-xs font-bold uppercase tracking-widest text-slate-500">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filtered.map((app) => (
                  <tr key={app.id} className="group hover:bg-white/[0.02] transition-colors">
                    <td className="px-4 py-4">
                      <input
                        type="checkbox"
                        checked={selected.has(app.id)}
                        onChange={() => toggleSelect(app.id)}
                        className="rounded border-[#333] bg-[#0a0a0a] accent-primary"
                      />
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-3">
                        {app.avatar_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={app.avatar_url} alt={app.full_name} className="w-8 h-8 rounded-full object-cover" />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center">
                            <span className="material-symbols-outlined text-primary text-sm">person</span>
                          </div>
                        )}
                        <div>
                          <p className="font-bold text-white text-sm">{app.full_name ?? "Unknown"}</p>
                          <p className="text-slate-500 text-xs">{app.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex flex-col gap-0.5 text-xs text-slate-400">
                        {app.instagram_profile && (
                          <span>{app.instagram_profile} <span className="text-slate-600">· {app.instagram_followers?.toLocaleString()} followers</span></span>
                        )}
                        {app.linkedin_profile && (
                          <span className="text-blue-400">LinkedIn</span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      <span className="text-slate-400 text-xs">
                        {new Date(app.applied_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase border ${APP_STATUS_STYLE[app.status] ?? APP_STATUS_STYLE.PENDING}`}>
                        {app.status}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => setViewApp(app)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-white hover:bg-white/5 transition-colors"
                          title="View details"
                        >
                          <span className="material-symbols-outlined text-[16px]">visibility</span>
                        </button>
                        {app.status === "PENDING" && (
                          <>
                            <button
                              onClick={() => reviewMut.mutate({ applicationId: app.id, action: "SELECTED", campaignId })}
                              disabled={reviewMut.isPending}
                              className="px-3 py-1 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 text-xs font-bold hover:bg-emerald-500/20 transition-all disabled:opacity-50"
                            >
                              Accept
                            </button>
                            <button
                              onClick={() => reviewMut.mutate({ applicationId: app.id, action: "REJECTED", campaignId })}
                              disabled={reviewMut.isPending}
                              className="px-3 py-1 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20 text-xs font-bold hover:bg-rose-500/20 transition-all disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Application Detail Modal */}
      {viewApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={() => setViewApp(null)}>
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
          <div
            className="relative bg-[#141414] border border-[#222222] rounded-2xl p-6 max-w-lg w-full max-h-[80vh] overflow-y-auto shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-6">
              <h3 className="font-headline text-xl font-bold">Application Details</h3>
              <button onClick={() => setViewApp(null)} className="text-slate-500 hover:text-white transition-colors">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                {viewApp.avatar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={viewApp.avatar_url} alt={viewApp.full_name} className="w-12 h-12 rounded-full object-cover" />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center">
                    <span className="material-symbols-outlined text-primary">person</span>
                  </div>
                )}
                <div>
                  <p className="font-bold text-white">{viewApp.full_name}</p>
                  <p className="text-slate-400 text-sm">{viewApp.email}</p>
                </div>
                <span className={`ml-auto px-2.5 py-1 rounded-full text-[10px] font-bold uppercase border ${APP_STATUS_STYLE[viewApp.status] ?? APP_STATUS_STYLE.PENDING}`}>
                  {viewApp.status}
                </span>
              </div>

              {[
                { label: "Instagram", value: viewApp.instagram_profile ? `${viewApp.instagram_profile} (${viewApp.instagram_followers?.toLocaleString() ?? "?"} followers)` : null },
                { label: "LinkedIn", value: viewApp.linkedin_profile ?? null },
                { label: "Portfolio", value: viewApp.portfolio_url ?? null },
                { label: "Previous Experience", value: viewApp.previous_experience ?? null },
              ].filter(f => f.value).map((f) => (
                <div key={f.label}>
                  <p className="font-label text-[10px] uppercase tracking-widest text-slate-500 mb-1">{f.label}</p>
                  <p className="text-slate-200 text-sm">{f.value}</p>
                </div>
              ))}

              <div>
                <p className="font-label text-[10px] uppercase tracking-widest text-slate-500 mb-1">Motivation</p>
                <p className="text-slate-200 text-sm leading-relaxed bg-white/[0.03] rounded-xl p-3 border border-white/5">{viewApp.motivation}</p>
              </div>

              {viewApp.resume_url && (
                <a
                  href={viewApp.resume_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 text-primary text-sm font-bold hover:brightness-125 transition-all"
                >
                  <span className="material-symbols-outlined text-[16px]">description</span>
                  View Resume
                </a>
              )}

              {viewApp.status === "PENDING" && (
                <div className="flex gap-3 pt-2">
                  <button
                    onClick={() => { reviewMut.mutate({ applicationId: viewApp.id, action: "SELECTED", campaignId }); setViewApp(null); }}
                    disabled={reviewMut.isPending}
                    className="flex-1 py-3 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold hover:bg-emerald-500/20 transition-all disabled:opacity-50"
                  >
                    Accept
                  </button>
                  <button
                    onClick={() => { reviewMut.mutate({ applicationId: viewApp.id, action: "REJECTED", campaignId }); setViewApp(null); }}
                    disabled={reviewMut.isPending}
                    className="flex-1 py-3 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20 font-bold hover:bg-rose-500/20 transition-all disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
