"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useTasks, useCampaigns, useCampaignAnalytics, useMyApplicationForCampaign } from "@/hooks/useSupabase";
import type { Task, Campaign } from "@/types/api";
import type { CampaignAnalytics } from "@/lib/api/rpc";
import { FeaturedCampaignCarousel } from "@/components/student/FeaturedCampaignCarousel";

// ── Helpers ──────────────────────────────────────────────────────

const STATUS_CONFIG: Record<string, { label: string; pill: string }> = {
  ACTIVE: { label: "Active", pill: "bg-primary/10 text-primary border border-primary/20" },
  COMPLETED: { label: "Closed", pill: "bg-white/5 text-slate-500 border border-white/5" },
  ARCHIVED: { label: "Archived", pill: "bg-white/5 text-slate-500 border border-white/5" },
  DRAFT: { label: "Draft", pill: "bg-orange-500/10 text-orange-500 border border-orange-500/20" },
};

const SUBMISSION_LABELS: Record<string, { label: string; icon: string }> = {
  FILE: { label: "File Upload", icon: "upload_file" },
  URL: { label: "Public URL", icon: "link" },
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

// ── Task Card Component ──────────────────────────────────────────

function TaskCard({ task }: { task: Task }) {
  const sub = SUBMISSION_LABELS[task.submission_type] ?? { label: task.submission_type, icon: "description" };
  const dl = deadlineInfo(task.deadline);
  const st = STATUS_CONFIG[task.status] ?? STATUS_CONFIG.DRAFT;
  const enrolled = task.enrollment_count ?? 0;
  const maxCap = task.max_capacity ?? 0;
  const capacityPct = maxCap > 0 ? (enrolled / maxCap) * 100 : 0;

  return (
    <Link
      href={`/student/tasks/${task.id}`}
      className="flex flex-col bg-white/[0.02] border border-white/5 rounded-xl p-4 active:scale-[0.99] transition-all hover:bg-white/[0.04] hover:border-white/10 group h-full"
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className={`flex-shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase whitespace-nowrap ${st.pill}`}>
          {st.label}
        </span>
        <div className="text-right flex flex-col">
          <span className={`text-[10px] font-bold uppercase tracking-wider ${dl.color}`}>{dl.note}</span>
        </div>
      </div>

      <h4 className="text-white font-bold text-base leading-tight mb-1.5 group-hover:text-primary transition-colors">{task.title}</h4>
      {task.description && (
        <p className="text-slate-500 text-xs line-clamp-2 mb-4 leading-relaxed">{task.description}</p>
      )}

      {/* Task Skills - only show if there are some and this is independent or we just want them visible on cards too */}
      {Array.isArray((task as any).skills) && ((task as any).skills as string[]).length > 0 && (
        <div className="flex flex-wrap gap-1 mb-4 mt-auto">
          {((task as any).skills as string[]).map((skill: string) => (
            <span key={skill} className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-white/5 text-slate-400 border border-white/5">
              {skill.replace("_", " ")}
            </span>
          ))}
        </div>
      )}

      {/* Spacer to push footer to bottom if no skills */}
      {!((task as any).skills?.length) && <div className="mt-auto" />}

      {/* Footer / Meta */}
      <div className="border-t border-white/5 pt-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 text-primary">
            <span className="material-symbols-outlined text-[14px]">database</span>
            <span className="font-bold text-xs tabular-nums">{task.points_reward} PTS</span>
          </div>
          <div className="flex items-center gap-1 text-primary/70">
            <span className="material-symbols-outlined text-[14px]">military_tech</span>
            <span className="font-bold text-xs tabular-nums">{task.xp_reward} XP</span>
          </div>
        </div>

        <div className="flex items-center gap-1 text-slate-500 text-[11px] font-bold uppercase tracking-wider">
          <span className="material-symbols-outlined text-[13px]">{sub.icon}</span>
          {sub.label}
        </div>
      </div>

      {maxCap > 0 && (
        <div className="mt-3 flex flex-col gap-1">
          <div className="flex justify-between text-[10px] font-bold">
            <span className="text-slate-500 flex items-center gap-1">
              Capacity
            </span>
            <span className="text-slate-400">{enrolled}/{maxCap}</span>
          </div>
          <div className="h-1 w-full bg-white/5 rounded-full overflow-hidden flex-shrink-0">
            <div
              className={`h-full rounded-full transition-all`}
              style={{ width: `${Math.min(capacityPct, 100)}%`, backgroundColor: capacityPct >= 100 ? "#94a3b8" : "#ccff00" }}
            />
          </div>
        </div>
      )}
    </Link>
  );
}

// ── Selective Campaign Gate ───────────────────────────────────────

const APP_STATUS_CONFIG: Record<string, { label: string; icon: string; class: string }> = {
  PENDING:  { label: "Under Review",   icon: "hourglass_top",    class: "bg-amber-500/10 text-amber-400 border-amber-500/20" },
  SELECTED: { label: "Selected! 🎉",   icon: "workspace_premium", class: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" },
  REJECTED: { label: "Not Selected",   icon: "do_not_disturb",   class: "bg-rose-500/10 text-rose-400 border-rose-500/20" },
};

// ── Campaign Accordion Container ─────────────────────────────────

function CampaignGroupCard({
  campaignId,
  campaignTasks,
  campaign,
  analytics,
}: {
  campaignId: string;
  campaignTasks: Task[];
  campaign?: Campaign;
  analytics?: CampaignAnalytics;
}) {
  const [isExpanded, setIsExpanded] = useState(false);

  // Selective program gate
  const isSelective = campaign?.campaign_type === "SELECTIVE";
  const { data: myApp, isLoading: appLoading } = useMyApplicationForCampaign(
    isSelective ? campaignId : undefined
  );
  const appStatus = myApp?.status ?? null;
  const isAccessible = !isSelective || appStatus === "SELECTED";

  const cTitle = campaign?.title ?? campaignTasks[0]?.campaign?.title ?? "Unknown Campaign";
  const cStatus = campaign?.status ?? "ACTIVE";
  const cDesc = campaign?.description ?? "No description available for this campaign.";

  const cSkills = campaign?.skills ?? [];
  const cBonusPoints = campaign?.bonus_points ?? 0;
  const cBonusXp = campaign?.bonus_xp ?? 0;

  const hasBonus = cBonusPoints > 0 || cBonusXp > 0;

  return (
    <div className="bg-[#141414] border border-white/5 rounded-2xl overflow-hidden flex flex-col group/card shadow-xl shadow-black/20 self-start transition-all duration-300 relative">
      {/* Subtle shine effect */}
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/[0.02] to-transparent w-full -translate-x-[100%] group-hover/card:translate-x-[100%] transition-transform duration-1000 ease-in-out pointer-events-none z-0" />

      {/* Campaign Header - Clickable to expand/collapse */}
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className={`w-full text-left relative bg-gradient-to-br from-primary/[0.03] to-transparent hover:from-primary/[0.05] transition-colors z-10 overflow-hidden ${isExpanded ? 'border-b border-white/5' : ''}`}
      >
        {/* Campaign banner image */}
        {campaign?.image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={campaign.image_url}
            alt={cTitle}
            className="w-full h-32 object-cover"
            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
          />
        )}
        <div className="flex flex-col gap-4 p-5 lg:p-6">

          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3 flex-wrap mb-2">
                <h3 className="text-xl lg:text-2xl font-extrabold text-white tracking-tight truncate">{cTitle}</h3>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-widest ${STATUS_CONFIG[cStatus]?.pill ?? STATUS_CONFIG.ACTIVE.pill}`}>
                  {STATUS_CONFIG[cStatus]?.label ?? cStatus}
                </span>
                {isSelective && (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-widest bg-violet-500/10 text-violet-400 border border-violet-500/20 flex items-center gap-1">
                    <span className="material-symbols-outlined text-[12px]">how_to_reg</span>
                    Selective
                  </span>
                )}
              </div>

              <p className="text-slate-400 text-sm leading-relaxed mb-4 line-clamp-2">
                {cDesc}
              </p>

              {/* Campaign Skills */}
              {cSkills.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {cSkills.map((s) => (
                    <span key={s} className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest bg-primary/10 text-primary border border-primary/20">
                      {s.replace("_", " ")}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* Right side: Expand Arrow & Task Count */}
            <div className="flex flex-col items-end gap-3 flex-shrink-0">
              <div className="flex items-center justify-center w-9 h-9 rounded-full bg-white/5 border border-white/5 text-slate-400 group-hover/card:text-primary group-hover/card:bg-primary/10 group-hover/card:border-primary/20 transition-all shadow-sm">
                <span className={`material-symbols-outlined transition-transform duration-300 ${isExpanded ? "rotate-180" : ""}`}>expand_more</span>
              </div>
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">{campaignTasks.length} Task{campaignTasks.length !== 1 ? 's' : ''}</span>
            </div>
          </div>

          {/* ── Engagement strip — always shown when analytics available ── */}
          {analytics && (
            <div className="flex items-center gap-6 mt-2 px-1">
              <div className="flex items-center gap-1.5 text-slate-400">
                <span className="material-symbols-outlined text-primary text-[14px]">group</span>
                <span className="text-xs font-bold text-white">{analytics.total_enrollments.toLocaleString()}</span>
                <span className="text-[10px] text-slate-500 font-label uppercase tracking-wider">enrolled</span>
              </div>
              <div className="w-px h-3 bg-white/10" />
              <div className="flex items-center gap-1.5 text-slate-400">
                <span className="material-symbols-outlined text-emerald-400 text-[14px]">check_circle</span>
                <span className="text-xs font-bold text-emerald-400">{analytics.total_completions.toLocaleString()}</span>
                <span className="text-[10px] text-slate-500 font-label uppercase tracking-wider">completed</span>
              </div>
              <div className="w-px h-3 bg-white/10" />
              <div className="flex items-center gap-2">
                <div className="w-16 h-1 bg-white/10 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${Math.min(analytics.completion_rate ?? 0, 100)}%` }}
                  />
                </div>
                <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                  {(analytics.completion_rate ?? 0).toFixed(0)}% rate
                </span>
              </div>
            </div>
          )}


          {/* Completion Bonus Banner */}
          {hasBonus && (
            <div className="bg-[#0a0a0a]/50 backdrop-blur-sm border border-primary/20 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-lg shadow-primary/5 mt-1 border-dashed">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-[16px] text-amber-400">workspace_premium</span>
                <span className="text-xs font-bold text-slate-300 tracking-wide">Complete all to earn bonus:</span>
              </div>
              <div className="flex items-center gap-4">
                {cBonusPoints > 0 && (
                  <div className="flex items-center gap-1.5 text-primary">
                    <span className="material-symbols-outlined text-[16px]">database</span>
                    <span className="font-extrabold text-sm">+{cBonusPoints} PTS</span>
                  </div>
                )}
                {cBonusXp > 0 && (
                  <div className="flex items-center gap-1.5 text-primary/70">
                    <span className="material-symbols-outlined text-[16px]">military_tech</span>
                    <span className="font-extrabold text-sm">+{cBonusXp} XP</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </button>

      {/* Expandable Task List OR Selective Gate */}
      <div
        className={`transition-[max-height,opacity,margin] duration-300 ease-in-out overflow-hidden z-0 ${isExpanded ? "max-h-[5000px] opacity-100" : "max-h-0 opacity-0"}`}
      >
        {isSelective && !isAccessible ? (
          /* ─ Selective gate: not yet selected ─ */
          <div className="p-6 bg-black/20">
            {!appStatus ? (
              /* Never applied */
              <div className="bg-[#141414] border border-violet-500/20 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center gap-5">
                <div className="flex-1">
                  <p className="font-bold text-white mb-1">Application Required</p>
                  <p className="text-slate-400 text-sm">This is a selective ambassador program. You need to apply and be accepted to access tasks.</p>
                  {campaign?.eligibility_criteria && (
                    <p className="text-slate-500 text-xs mt-2 border-l-2 border-violet-500/30 pl-3">{campaign.eligibility_criteria}</p>
                  )}
                </div>
                <Link
                  href={`/student/programs/${campaignId}`}
                  onClick={(e) => e.stopPropagation()}
                  className="flex-shrink-0 flex items-center gap-2 bg-primary text-black font-bold px-5 py-3 rounded-xl text-sm hover:brightness-110 transition-all shadow-[0_0_15px_rgba(204,255,0,0.15)]"
                >
                  <span className="material-symbols-outlined text-base">how_to_reg</span>
                  Apply Now
                </Link>
              </div>
            ) : (
              /* Applied — show status */
              (() => {
                const st = APP_STATUS_CONFIG[appStatus!] ?? APP_STATUS_CONFIG.PENDING;
                return (
                  <div className={`${st.class} border rounded-2xl p-5 flex items-center gap-4`}>
                    <span className="material-symbols-outlined text-2xl">{st.icon}</span>
                    <div className="flex-1">
                      <p className="font-bold">{st.label}</p>
                      {appStatus === "PENDING" && (
                        <p className="text-sm opacity-80 mt-0.5">Your application is under review. You'll be notified once a decision is made.</p>
                      )}
                      {appStatus === "REJECTED" && (
                        <p className="text-sm opacity-80 mt-0.5">You were not selected for this program this time.</p>
                      )}
                    </div>
                    <Link
                      href={`/student/programs/${campaignId}`}
                      onClick={(e) => e.stopPropagation()}
                      className="text-xs font-bold uppercase tracking-wider opacity-70 hover:opacity-100 transition-opacity"
                    >
                      View →
                    </Link>
                  </div>
                );
              })()
            )}
          </div>
        ) : (
          /* OPEN or SELECTED — show tasks */
          <div className="p-4 bg-black/20 grid grid-cols-1 md:grid-cols-2 gap-3">
            {campaignTasks.map(task => <TaskCard key={task.id} task={task} />)}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────

export default function TaskListPage() {
  const [search, setSearch] = useState("");
  const [campaignFilter, setCampaignFilter] = useState<string | undefined>();

  const { data: tasks, isLoading, error } = useTasks(
    campaignFilter ? { campaign_id: campaignFilter } : undefined
  );
  const { data: campaigns } = useCampaigns("ACTIVE");
  const { data: campaignAnalyticsData } = useCampaignAnalytics();

  const campaignAnalyticsMap = useMemo(() =>
    new Map<string, CampaignAnalytics>(
      (campaignAnalyticsData ?? []).map((ca) => [ca.campaign_id, ca])
    ),
    [campaignAnalyticsData]
  );

  // Client-side search & dropdown filter
  const filtered = useMemo(() => {
    let result = tasks ?? [];

    // Explicit Campaign Filter (fallback if API doesn't filter perfectly)
    if (campaignFilter) {
      result = result.filter(t => t.campaign_id === campaignFilter);
    }

    // Search textual filter
    const lowerSearch = search.toLowerCase();
    if (lowerSearch) {
      result = result.filter(
        (t: Task) =>
          t.title.toLowerCase().includes(lowerSearch) ||
          (t.campaign?.title ?? "").toLowerCase().includes(lowerSearch) ||
          (t.description ?? "").toLowerCase().includes(lowerSearch)
      );
    }

    return result;
  }, [tasks, search, campaignFilter]);

  // Group tasks by campaign (including campaigns with 0 tasks)
  const { campaignGroups, independentTasks } = useMemo(() => {
    const byCamp: Record<string, Task[]> = {};
    
    // Initialize with all active campaigns so they show up even with 0 tasks
    (campaigns ?? []).forEach(c => {
      byCamp[c.id] = [];
    });

    const independent: Task[] = [];

    filtered.forEach(task => {
      if (task.campaign_id) {
        if (!byCamp[task.campaign_id]) byCamp[task.campaign_id] = [];
        byCamp[task.campaign_id].push(task);
      } else {
        independent.push(task);
      }
    });

    // If search filter is active, exclude empty groups unless the campaign matches search
    let groups = Object.entries(byCamp);
    if (search || campaignFilter) {
      groups = groups.filter(([campaignId, campTasks]) => {
        if (campTasks.length > 0) return true;
        const c = campaigns?.find(camp => camp.id === campaignId);
        if (!c) return false;
        if (campaignFilter && c.id !== campaignFilter) return false;
        if (search) {
          const lowerSearch = search.toLowerCase();
          return c.title.toLowerCase().includes(lowerSearch) || (c.description ?? "").toLowerCase().includes(lowerSearch);
        }
        return true;
      });
    }

    return {
      campaignGroups: groups,
      independentTasks: independent
    };
  }, [filtered, campaigns, search, campaignFilter]);

  const featuredCampaigns = useMemo(
    () => (campaigns ?? []).filter((c: Campaign) => c.is_featured && c.status === "ACTIVE"),
    [campaigns]
  );

  return (
    <div className="min-h-dvh bg-[#0a0a0a] text-slate-100 font-display">
      <div className="flex flex-col min-w-0">
        {/* ── HEADER ── */}
        <header className="p-4 lg:p-8 pb-4 lg:pb-6">
          <div className="flex flex-col gap-6">
            <div className="min-w-0">
              <h2 className="text-2xl lg:text-4xl font-extrabold text-white tracking-tight">Campaign Tasks</h2>
              <p className="text-slate-400 mt-1 text-sm lg:text-base">Browse and enroll in open campaigns to earn rewards and XP.</p>
            </div>

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
              {/* Search */}
              <div className="relative group flex-1 sm:flex-none">
                <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-primary transition-colors">search</span>
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="bg-[#141414] border border-white/5 text-sm rounded-xl pl-12 pr-6 py-3 w-full sm:w-64 focus:ring-1 focus:ring-primary focus:border-primary transition-all text-slate-200 outline-none placeholder:text-slate-500"
                  placeholder="Search tasks..."
                  type="text"
                />
              </div>

              {/* Campaign filter dropdown */}
              {campaigns && campaigns.length > 0 && (
                <div className="relative">
                  <select
                    value={campaignFilter ?? ""}
                    onChange={(e) => setCampaignFilter(e.target.value || undefined)}
                    className="appearance-none bg-[#141414] border border-white/5 text-sm rounded-xl pl-4 pr-10 py-3 text-slate-200 outline-none focus:ring-1 focus:ring-primary w-full sm:w-auto"
                  >
                    <option value="">All Campaigns</option>
                    {campaigns.map((c: Campaign) => (
                      <option key={c.id} value={c.id}>{c.title}</option>
                    ))}
                  </select>
                  <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none">expand_more</span>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* ── FEATURED CAMPAIGNS CAROUSEL ── */}
        {featuredCampaigns.length > 0 && (
          <FeaturedCampaignCarousel
            campaigns={featuredCampaigns}
            tasks={tasks ?? []}
            analyticsMap={campaignAnalyticsMap}
          />
        )}

        {/* ── TASK LIST & CAMPAIGNS ── */}
        <section className="px-4 lg:px-8 pb-12 flex flex-col gap-8">

          {/* Loading */}
          {isLoading && (
            <div className="flex flex-col items-center justify-center gap-3 py-24">
              <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              <span className="text-slate-500 text-sm font-medium">Loading campaigns & tasks...</span>
            </div>
          )}

          {/* Error */}
          {error && !isLoading && (
            <div className="bg-rose-500/10 border border-rose-500/20 rounded-2xl p-6 text-center">
              <span className="material-symbols-outlined text-rose-400 text-3xl mb-2">error</span>
              <p className="text-rose-400 font-medium">Failed to load tasks. Please try again.</p>
            </div>
          )}

          {/* Empty */}
          {!isLoading && !error && filtered.length === 0 && (
            <div className="bg-[#141414] border border-white/5 rounded-2xl p-12 text-center flex flex-col items-center">
              <span className="material-symbols-outlined text-slate-600 text-5xl mb-4">search_off</span>
              <h3 className="text-lg font-bold text-white mb-1">No tasks found</h3>
              <p className="text-slate-500">
                {search ? "No tasks match your search criteria." : "There are no open tasks available at the moment."}
              </p>
            </div>
          )}

          {/* Campaign Groups - 2 Column Grid */}
          {!isLoading && campaignGroups.length > 0 && (
            <div className="grid grid-cols-1 2xl:grid-cols-2 gap-6 items-start">
              {campaignGroups.map(([campaignId, campaignTasks]) => {
                const campaign = campaigns?.find((c: Campaign) => c.id === campaignId);
                const analytics = campaignAnalyticsMap.get(campaignId);
                return (
                  <CampaignGroupCard
                    key={campaignId}
                    campaignId={campaignId}
                    campaignTasks={campaignTasks}
                    campaign={campaign}
                    analytics={analytics}
                  />
                );
              })}
            </div>
          )}

          {/* Independent Tasks */}
          {!isLoading && independentTasks.length > 0 && (
            <div className="bg-[#141414] border border-white/5 rounded-2xl overflow-hidden shadow-xl shadow-black/20 mt-4">
              <div className="p-5 lg:p-6 border-b border-white/5 bg-white/[0.02]">
                <h3 className="text-xl font-bold text-white tracking-tight flex items-center gap-2">
                  <span className="material-symbols-outlined text-slate-400 text-2xl">extension</span>
                  Independent Tasks
                </h3>
                <p className="text-slate-400 text-sm mt-1">Single tasks that are not tied to a larger campaign.</p>
              </div>
              <div className="p-4 lg:p-6 bg-black/20">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
                  {independentTasks.map(task => <TaskCard key={task.id} task={task} />)}
                </div>
              </div>
            </div>
          )}

          {/* Bottom Summary */}
          {!isLoading && filtered.length > 0 && (
            <div className="flex items-center justify-between px-2 pt-2">
              <p className="text-slate-500 text-sm font-medium">
                Showing {filtered.length} task{filtered.length !== 1 ? "s" : ""} across {campaignGroups.length} campaign{campaignGroups.length !== 1 ? "s" : ""}
                {independentTasks.length > 0 ? ` and ${independentTasks.length} independent task(s)` : ""}
              </p>
            </div>
          )}

        </section>
      </div>
    </div>
  );
}
