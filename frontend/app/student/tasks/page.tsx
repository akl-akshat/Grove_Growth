"use client";

import { useState } from "react";
import Link from "next/link";
import { useTasks, useCampaigns } from "@/hooks/useSupabase";
import type { Task, Campaign } from "@/types/api";

// ── Helpers ──────────────────────────────────────────────────────

const STATUS_CONFIG: Record<string, { label: string; pill: string }> = {
  ACTIVE:    { label: "Active",    pill: "bg-primary/10 text-primary border border-primary/20" },
  COMPLETED: { label: "Closed",    pill: "bg-white/5 text-slate-500 border border-white/5" },
  ARCHIVED:  { label: "Archived",  pill: "bg-white/5 text-slate-500 border border-white/5" },
  DRAFT:     { label: "Draft",     pill: "bg-orange-500/10 text-orange-500 border border-orange-500/20" },
};

const SUBMISSION_LABELS: Record<string, { label: string; icon: string }> = {
  FILE: { label: "File Upload", icon: "upload_file" },
  URL:  { label: "Public URL",  icon: "link" },
  FORM: { label: "In-App Form", icon: "quiz" },
};

function deadlineInfo(deadline: string | null): { text: string; note: string; color: string } {
  if (!deadline) return { text: "No deadline", note: "Open", color: "text-slate-500" };
  const d = new Date(deadline);
  const now = new Date();
  const diff = Math.ceil((d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  const text = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  if (diff < 0) return { text, note: "Finished", color: "text-slate-500" };
  if (diff <= 7) return { text, note: `${diff}d Left`, color: "text-rose-400" };
  if (diff <= 30) return { text, note: `${diff}d Left`, color: "text-amber-400" };
  return { text, note: "Upcoming", color: "text-primary" };
}

// ── Page ─────────────────────────────────────────────────────────

export default function TaskListPage() {
  const [search, setSearch] = useState("");
  const [campaignFilter, setCampaignFilter] = useState<string | undefined>();

  const { data: tasks, isLoading, error } = useTasks(
    campaignFilter ? { campaign_id: campaignFilter } : undefined
  );
  const { data: campaigns } = useCampaigns("ACTIVE");

  // Client-side search filter
  const filtered = (tasks ?? []).filter(
    (t: Task) =>
      t.title.toLowerCase().includes(search.toLowerCase()) ||
      (t.campaign?.title ?? "").toLowerCase().includes(search.toLowerCase()) ||
      (t.description ?? "").toLowerCase().includes(search.toLowerCase())
  );

  // Show the selected campaign in the summary strip; hide it when "All Campaigns" is active
  const activeCampaign: Campaign | undefined = campaignFilter
    ? campaigns?.find((c: Campaign) => c.id === campaignFilter)
    : undefined;

  return (
    <div className="min-h-dvh bg-[#0a0a0a] text-slate-100 font-display">
      <div className="flex flex-col min-w-0">
        {/* ── HEADER ── */}
        <header className="p-4 lg:p-8">
          <div className="flex flex-col gap-4">
            <div className="min-w-0">
              <h2 className="text-2xl lg:text-4xl font-extrabold text-white tracking-tight">Campaign Tasks</h2>
              <p className="text-slate-400 mt-1 text-sm lg:text-base">Browse and enroll in open campaigns.</p>
            </div>
            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
              {/* Search */}
              <div className="relative group flex-1 sm:flex-none">
                <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-primary transition-colors">search</span>
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="bg-[#141414] border border-white/5 text-sm rounded-xl pl-12 pr-6 py-3 w-full sm:w-64 focus:ring-1 focus:ring-primary focus:border-primary transition-all text-slate-200 outline-none"
                  placeholder="Search tasks..."
                  type="text"
                />
              </div>

              {/* Campaign filter dropdown */}
              {campaigns && campaigns.length > 0 && (
                <select
                  value={campaignFilter ?? ""}
                  onChange={(e) => setCampaignFilter(e.target.value || undefined)}
                  className="bg-[#141414] border border-white/5 text-sm rounded-xl px-4 py-3 text-slate-200 outline-none focus:ring-1 focus:ring-primary w-full sm:w-auto"
                >
                  <option value="">All Campaigns</option>
                  {campaigns.map((c: Campaign) => (
                    <option key={c.id} value={c.id}>{c.title}</option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Campaign Summary Strip */}
          {activeCampaign && (
            <div className="mt-6 p-4 lg:p-6 bg-[#141414] border border-white/5 rounded-2xl flex flex-col md:flex-row items-start md:items-center justify-between gap-4 overflow-hidden">
              <div className="flex items-center gap-3 lg:gap-6 min-w-0">
                <div className="h-10 w-10 lg:h-12 lg:w-12 flex-shrink-0 rounded-xl bg-primary/10 flex items-center justify-center text-primary border border-primary/20">
                  <span className="material-symbols-outlined">rocket_launch</span>
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-bold text-white truncate">{activeCampaign.title}</h3>
                    <span className="flex-shrink-0 px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 text-[10px] font-bold uppercase tracking-wider border border-emerald-500/20">
                      {activeCampaign.status}
                    </span>
                  </div>
                  <p className="text-sm text-slate-400 truncate">
                    {activeCampaign.description ?? "No description"}
                    {activeCampaign.start_date && activeCampaign.end_date
                      ? ` • ${new Date(activeCampaign.start_date).toLocaleDateString("en-US", { month: "short", day: "numeric" })} - ${new Date(activeCampaign.end_date).toLocaleDateString("en-US", { month: "short", day: "numeric" })}`
                      : ""}
                  </p>
                </div>
              </div>
            </div>
          )}
        </header>

        {/* ── TASK LIST ── */}
        <section className="px-4 lg:px-8 pb-8 overflow-hidden">

          {/* ── MOBILE: Card list (hidden on lg+) ── */}
          <div className="lg:hidden flex flex-col gap-3">
            {/* Loading */}
            {isLoading && (
              <div className="flex flex-col items-center gap-3 py-16">
                <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                <span className="text-slate-500 text-sm">Loading tasks...</span>
              </div>
            )}
            {/* Error */}
            {error && !isLoading && (
              <p className="text-center text-rose-400 text-sm py-12">Failed to load tasks. Please try again.</p>
            )}
            {/* Empty */}
            {!isLoading && !error && filtered.length === 0 && (
              <p className="text-center text-slate-500 py-12">
                {search ? "No tasks match your search." : "No tasks available yet."}
              </p>
            )}
            {/* Cards */}
            {!isLoading && filtered.map((task: Task) => {
              const sub = SUBMISSION_LABELS[task.submission_type] ?? { label: task.submission_type, icon: "description" };
              const dl  = deadlineInfo(task.deadline);
              const st  = STATUS_CONFIG[task.status] ?? STATUS_CONFIG.DRAFT;
              const enrolled = task.enrollment_count ?? 0;
              const maxCap   = task.max_capacity ?? 0;
              const capacityPct = maxCap > 0 ? (enrolled / maxCap) * 100 : 0;

              return (
                <Link
                  key={task.id}
                  href={`/student/tasks/${task.id}`}
                  className="block bg-[#141414] border border-white/5 rounded-2xl p-4 active:scale-[0.98] transition-all hover:border-white/10"
                >
                  {/* Top row: campaign + status */}
                  <div className="flex items-center justify-between gap-2 mb-2">
                    {task.campaign?.title ? (
                      <span className="text-[10px] font-bold font-label uppercase tracking-wider text-slate-500 truncate">
                        {task.campaign.title}
                      </span>
                    ) : <span />}
                    <span className={`flex-shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase whitespace-nowrap ${st.pill}`}>
                      {st.label}
                    </span>
                  </div>

                  {/* Title + description */}
                  <h3 className="text-white font-bold text-base leading-tight mb-0.5">{task.title}</h3>
                  {task.description && (
                    <p className="text-slate-500 text-sm line-clamp-2 mb-2">{task.description}</p>
                  )}

                  {/* Skill badges */}
                  {Array.isArray((task as any).skills) && (task as any).skills.length > 0 && (
                    <div className="flex flex-wrap gap-1 mb-3">
                      {((task as any).skills as string[]).map((skill: string) => (
                        <span key={skill} className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-primary/10 text-primary border border-primary/20">
                          {skill.replace("_", " ")}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Divider */}
                  <div className="border-t border-white/5 pt-3 flex items-center justify-between gap-2">
                    {/* Rewards */}
                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1 text-primary">
                        <span className="material-symbols-outlined text-[13px]">database</span>
                        <span className="font-bold text-xs tabular-nums">{task.points_reward} PTS</span>
                      </div>
                      <div className="flex items-center gap-1 text-primary/70">
                        <span className="material-symbols-outlined text-[13px]">military_tech</span>
                        <span className="font-bold text-xs tabular-nums">{task.xp_reward} XP</span>
                      </div>
                    </div>

                    {/* Deadline */}
                    <div className="text-right">
                      <p className="text-slate-300 text-xs">{dl.text}</p>
                      <p className={`text-[10px] font-bold uppercase ${dl.color}`}>{dl.note}</p>
                    </div>
                  </div>

                  {/* Capacity bar (if capped) */}
                  {maxCap > 0 && (
                    <div className="mt-2 flex flex-col gap-1">
                      <div className="flex justify-between text-[10px] font-bold">
                        <span className="text-slate-500 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[11px]">{sub.icon}</span>
                          {sub.label}
                        </span>
                        <span className="text-slate-400">{enrolled}/{maxCap} enrolled</span>
                      </div>
                      <div className="h-1 w-full bg-white/5 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${Math.min(capacityPct, 100)}%`, backgroundColor: capacityPct >= 100 ? "#94a3b8" : "#ccff00" }}
                        />
                      </div>
                    </div>
                  )}
                </Link>
              );
            })}
          </div>

          {/* ── DESKTOP: Table (hidden on mobile) ── */}
          <div className="hidden lg:block">
            <div className="bg-[#141414]/30 border border-white/5 rounded-2xl overflow-hidden backdrop-blur-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[900px]">
                  <thead>
                    <tr className="border-b border-white/5 bg-white/[0.02]">
                      <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-slate-500">Task Title</th>
                      <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-slate-500">Reward</th>
                      <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-slate-500">Submission</th>
                      <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-slate-500">Deadline</th>
                      <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-slate-500">Capacity</th>
                      <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-slate-500">Status</th>
                      <th className="px-6 py-5 text-xs font-bold uppercase tracking-widest text-slate-500 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {/* Loading state */}
                    {isLoading && (
                      <tr>
                        <td colSpan={7} className="px-6 py-16 text-center">
                          <div className="flex flex-col items-center gap-3">
                            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                            <span className="text-slate-500 text-sm">Loading tasks...</span>
                          </div>
                        </td>
                      </tr>
                    )}

                    {/* Error state */}
                    {error && !isLoading && (
                      <tr>
                        <td colSpan={7} className="px-6 py-16 text-center text-rose-400 text-sm">
                          Failed to load tasks. Please try again.
                        </td>
                      </tr>
                    )}

                    {/* Empty state */}
                    {!isLoading && !error && filtered.length === 0 && (
                      <tr>
                        <td colSpan={7} className="px-6 py-16 text-center text-slate-500">
                          {search ? "No tasks match your search." : "No tasks available yet."}
                        </td>
                      </tr>
                    )}

                    {/* Data rows */}
                    {!isLoading && filtered.map((task: Task) => {
                      const sub = SUBMISSION_LABELS[task.submission_type] ?? { label: task.submission_type, icon: "description" };
                      const dl = deadlineInfo(task.deadline);
                      const st = STATUS_CONFIG[task.status] ?? STATUS_CONFIG.DRAFT;
                      const enrolled = task.enrollment_count ?? 0;
                      const maxCap = task.max_capacity ?? 0;
                      const capacityPct = maxCap > 0 ? (enrolled / maxCap) * 100 : 0;

                      return (
                        <tr key={task.id} className="group hover:bg-white/[0.03] transition-colors">
                          <td className="px-6 py-6">
                            <Link href={`/student/tasks/${task.id}`} className="flex flex-col min-w-[200px]">
                              <span className="text-white font-bold text-base group-hover:text-primary transition-colors truncate">{task.title}</span>
                              <span className="text-slate-500 text-sm font-medium max-w-xs truncate">{task.description ?? ""}</span>
                              {/* Skill badges */}
                              {Array.isArray((task as any).skills) && (task as any).skills.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1.5">
                                  {((task as any).skills as string[]).map((skill: string) => (
                                    <span key={skill} className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-primary/8 text-primary border border-primary/20">
                                      {skill.replace("_", " ")}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </Link>
                          </td>
                          <td className="px-6 py-6">
                            <div className="flex flex-col gap-0.5 whitespace-nowrap">
                              <div className="flex items-center gap-1.5 text-primary">
                                <span className="material-symbols-outlined text-[14px]">database</span>
                                <span className="font-bold text-sm tabular-nums">{task.points_reward} PTS</span>
                              </div>
                              <div className="flex items-center gap-1.5 text-primary/70">
                                <span className="material-symbols-outlined text-[14px]">military_tech</span>
                                <span className="font-bold text-sm tabular-nums">{task.xp_reward} XP</span>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-6">
                            <div className="flex items-center gap-2 text-slate-300 whitespace-nowrap">
                              <span className="material-symbols-outlined text-[18px]">{sub.icon}</span>
                              <span className="text-sm">{sub.label}</span>
                            </div>
                          </td>
                          <td className="px-6 py-6">
                            <div className="flex flex-col whitespace-nowrap">
                              <span className="text-slate-200 text-sm">{dl.text}</span>
                              <span className={`text-[10px] ${dl.color} font-bold uppercase`}>{dl.note}</span>
                            </div>
                          </td>
                          <td className="px-6 py-6">
                            {maxCap > 0 ? (
                              <div className="flex flex-col gap-1 w-24">
                                <div className="flex justify-between text-[10px] font-bold">
                                  <span className="text-slate-400">{enrolled}/{maxCap}</span>
                                </div>
                                <div className="h-1 w-full bg-white/5 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-primary"
                                    style={{ width: `${Math.min(capacityPct, 100)}%`, backgroundColor: capacityPct >= 100 ? "#94a3b8" : "#ccff00" }}
                                  />
                                </div>
                              </div>
                            ) : (
                              <span className="text-slate-500 text-sm">Unlimited</span>
                            )}
                          </td>
                          <td className="px-6 py-6">
                            <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase whitespace-nowrap ${st.pill}`}>
                              {st.label}
                            </span>
                          </td>
                          <td className="px-6 py-6 text-right">
                            <Link href={`/student/tasks/${task.id}`}>
                              <button className="p-2 hover:bg-white/10 rounded-lg text-slate-400 transition-colors">
                                <span className="material-symbols-outlined">arrow_forward</span>
                              </button>
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Showing count */}
          {!isLoading && (
            <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-4">
              <p className="text-slate-500 text-sm font-medium">Showing {filtered.length} task{filtered.length !== 1 ? "s" : ""}</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
