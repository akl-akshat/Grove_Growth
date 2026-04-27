"use client";

import { use } from "react";
import Link from "next/link";
import { useCampaignById, useTasks, useTaskAnalytics } from "@/hooks/useSupabase";
import type { Task } from "@/types/api";
import type { TaskAnalytics } from "@/lib/api/rpc";

const STATUS_STYLES: Record<string, string> = {
  ACTIVE: "bg-primary/10 text-primary border-primary/20",
  DRAFT:  "bg-orange-500/10 text-orange-500 border-orange-500/20",
  ENDED:  "bg-white/5 text-slate-500 border-white/5",
  CLOSED: "bg-white/5 text-slate-500 border-white/5",
};

const STATUS_BAR_COLOR: Record<string, string> = {
  ACTIVE: "bg-primary",
  DRAFT:  "bg-orange-500",
  ENDED:  "bg-slate-600",
  CLOSED: "bg-slate-600",
};

const SUB_ICONS: Record<string, string> = { FILE: "upload_file", URL: "link", FORM: "quiz" };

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
  // If no end date, use 30 days past last task deadline (or 60 days from start)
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

  // Generate tick marks (up to 7 evenly spaced)
  const tickCount = Math.min(7, dayCount + 1);
  const ticks = Array.from({ length: tickCount }, (_, i) => {
    const d = new Date(start.getTime() + (i / (tickCount - 1)) * totalMs);
    return { date: d, pct: (i / (tickCount - 1)) * 100 };
  });

  return (
    <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6 overflow-x-auto">
      {/* Legend */}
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

      {/* Timeline rail */}
      <div className="relative min-w-[600px]">
        {/* Track */}
        <div className="relative h-2 bg-white/5 rounded-full mb-6">
          {/* Campaign fill */}
          <div className="absolute inset-0 rounded-full bg-white/5" />
          {/* "Today" needle */}
          {nowPct >= 0 && nowPct <= 100 && (
            <div
              className="absolute top-1/2 -translate-y-1/2 w-0.5 h-6 bg-rose-400 shadow-[0_0_8px_rgba(248,113,113,0.6)] z-10"
              style={{ left: `${nowPct}%` }}
            />
          )}
        </div>

        {/* Date ticks */}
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

        {/* Task rows */}
        {tasks.length === 0 ? (
          <p className="text-slate-600 text-sm text-center py-4">No tasks to show on the timeline yet.</p>
        ) : (
          <div className="space-y-3">
            {tasks.map((task) => {
              const deadlineDate = task.deadline ? new Date(task.deadline) : null;
              // Task bar spans from campaign start to deadline (or campaign end / effective end if no deadline)
              const barEnd = deadlineDate ?? effectiveEnd;
              const barLeftPct  = 0; // always starts at campaign start
              const barWidthPct = pct(barEnd);
              const barColor    = STATUS_BAR_COLOR[task.status] ?? "bg-slate-600";
              const isPast      = deadlineDate ? deadlineDate < now : false;

              return (
                <div key={task.id} className="flex items-center gap-4">
                  {/* Task label */}
                  <div className="w-40 flex-shrink-0 text-right pr-3">
                    <p className="text-xs font-bold text-white truncate">{task.title}</p>
                    <p className="text-[9px] font-label text-slate-600 uppercase tracking-widest">
                      {deadlineDate
                        ? `Due ${deadlineDate.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
                        : "No deadline"}
                    </p>
                  </div>

                  {/* Bar track */}
                  <div className="relative flex-1 h-7 bg-white/[0.03] rounded-lg overflow-hidden border border-white/5">
                    {/* Task bar */}
                    <div
                      className={`absolute top-0 h-full rounded-lg transition-all ${barColor} ${isPast ? "opacity-40" : "opacity-80"}`}
                      style={{ left: `${barLeftPct}%`, width: `${barWidthPct}%` }}
                    />
                    {/* Today line on bar */}
                    {nowPct >= 0 && nowPct <= 100 && (
                      <div
                        className="absolute top-0 h-full w-px bg-rose-400/70 z-10"
                        style={{ left: `${nowPct}%` }}
                      />
                    )}
                    {/* Deadline marker */}
                    {deadlineDate && (
                      <div
                        className="absolute top-0 h-full w-0.5 bg-white/30 z-10"
                        style={{ left: `${pct(deadlineDate)}%` }}
                      />
                    )}
                    {/* Status pill inside bar */}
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

      {/* Footer */}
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

// ── Page ────────────────────────────────────────────────────────────────────

export default function CampaignDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: campaign, isLoading: cLoading, error } = useCampaignById(id);
  const { data: allTasks, isLoading: tLoading } = useTasks({ campaign_id: id });

  const tasks = allTasks ?? [];
  const { data: taskAnalyticsRaw } = useTaskAnalytics(id);
  const taskAnalyticsMap = new Map<string, TaskAnalytics>(
    (taskAnalyticsRaw ?? []).map((ta) => [ta.task_id, ta])
  );

  // Aggregate campaign-level enrollment/completion totals
  const totalEnrolled = taskAnalyticsRaw
    ? taskAnalyticsRaw.reduce((sum, ta) => sum + (ta.total_enrollments ?? 0), 0)
    : 0;
  const totalCompleted = taskAnalyticsRaw
    ? taskAnalyticsRaw.reduce((sum, ta) => sum + (ta.total_completions ?? 0), 0)
    : 0;
  const campaignRate = totalEnrolled > 0
    ? Math.round((totalCompleted / totalEnrolled) * 100)
    : 0;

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
          </div>
          {campaign.brand_name && <p className="text-slate-400">{campaign.brand_name}</p>}
          {campaign.description && <p className="text-slate-500 mt-2 max-w-2xl">{campaign.description}</p>}

          {/* Campaign date range */}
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
          <Link
            href={`/admin/tasks/new?campaignId=${id}`}
            className="flex items-center gap-2 bg-primary text-black px-6 py-3 rounded-xl font-bold hover:brightness-110 transition-all shadow-[0_0_15px_rgba(204,255,0,0.2)] whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[20px]">add_circle</span>
            Add Task
          </Link>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 mb-10">
        {[
          { label: "Total Tasks",    value: tasks.length,                                          icon: "task",       color: "text-primary" },
          { label: "Active",         value: tasks.filter((t: Task) => t.status === "ACTIVE").length, icon: "play_circle", color: "text-primary" },
          { label: "Draft",          value: tasks.filter((t: Task) => t.status === "DRAFT").length,  icon: "edit_note",   color: "text-orange-500" },
          { label: "Closed",         value: tasks.filter((t: Task) => t.status === "CLOSED").length, icon: "lock",        color: "text-slate-500" },
          { label: "Total Enrolled", value: totalEnrolled,                                          icon: "group",       color: "text-amber-400" },
          { label: "Completion Rate",value: campaignRate,                                            icon: "check_circle",color: "text-emerald-400", suffix: "%" },
        ].map((s) => (
          <div key={s.label} className="bg-[#121212] border border-[#222222] rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-2">
              <span className={`material-symbols-outlined text-sm ${s.color ?? "text-primary"}`}>{s.icon}</span>
              <span className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8]">{s.label}</span>
            </div>
            <p className="font-headline text-2xl font-black">
              {s.value}{(s as any).suffix ?? ""}
            </p>
          </div>
        ))}
      </div>

      {/* ── Timeline ── */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-4">
          <span className="material-symbols-outlined text-primary text-sm">timeline</span>
          <h3 className="font-label text-xs tracking-[0.2em] text-slate-500 uppercase font-bold">Task Timeline</h3>
        </div>
        <CampaignTimeline campaign={campaign} tasks={tasks} />
      </div>

      {/* ── Task List ── */}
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

                {/* Engagement metrics */}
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
    </main>
  );
}
