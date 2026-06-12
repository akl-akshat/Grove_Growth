"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import type { Campaign, Task } from "@/types/api";
import type { CampaignAnalytics } from "@/lib/api/rpc";
import { useMyApplicationForCampaign } from "@/hooks/useSupabase";

// ── Helpers ──────────────────────────────────────────────────────

const STATUS_CONFIG: Record<string, { label: string; pill: string }> = {
  ACTIVE:    { label: "Active",   pill: "bg-primary/10 text-primary border border-primary/20" },
  COMPLETED: { label: "Closed",   pill: "bg-white/5 text-slate-500 border border-white/5" },
  ARCHIVED:  { label: "Archived", pill: "bg-white/5 text-slate-500 border border-white/5" },
  DRAFT:     { label: "Draft",    pill: "bg-orange-500/10 text-orange-500 border border-orange-500/20" },
};

const SUBMISSION_LABELS: Record<string, { label: string; icon: string }> = {
  FILE: { label: "File Upload", icon: "upload_file" },
  URL:  { label: "Public URL",  icon: "link" },
  FORM: { label: "In-App Form", icon: "quiz" },
};

function deadlineBadge(deadline: string | null) {
  if (!deadline) return { text: "Open", color: "text-primary" };
  const diff = Math.ceil((new Date(deadline).getTime() - Date.now()) / 86_400_000);
  if (diff < 0)  return { text: "Ended",     color: "text-slate-500" };
  if (diff <= 7) return { text: `${diff}d left`, color: "text-rose-400" };
  return { text: `${diff}d left`, color: "text-amber-400" };
}

// ── Mini Task Row inside expanded panel ──────────────────────────

function MiniTaskRow({ task }: { task: Task }) {
  const sub  = SUBMISSION_LABELS[task.submission_type] ?? { label: task.submission_type, icon: "description" };
  const dl   = deadlineBadge(task.deadline);
  const st   = STATUS_CONFIG[task.status] ?? STATUS_CONFIG.DRAFT;

  return (
    <Link
      href={`/student/tasks/${task.id}`}
      className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/5 hover:border-primary/20 transition-all group"
    >
      <div className="flex-1 min-w-0">
        <p className="text-white text-sm font-bold truncate group-hover:text-primary transition-colors">{task.title}</p>
        <div className="flex items-center gap-2 mt-0.5">
          <span className={`text-[10px] font-bold ${dl.color}`}>{dl.text}</span>
          <span className="text-slate-700 text-[10px]">·</span>
          <span className="text-[10px] text-slate-500 font-medium flex items-center gap-0.5">
            <span className="material-symbols-outlined text-[10px]">{sub.icon}</span>
            {sub.label}
          </span>
        </div>
      </div>
      <div className="flex flex-col items-end gap-0.5 flex-shrink-0">
        <span className="text-primary text-xs font-extrabold tabular-nums">+{task.points_reward} PTS</span>
        <span className="text-primary/60 text-[10px] font-bold tabular-nums">+{task.xp_reward} XP</span>
      </div>
    </Link>
  );
}

// ── Carousel Card ────────────────────────────────────────────────

interface CarouselCardProps {
  campaign: Campaign;
  tasks: Task[];
  analytics?: CampaignAnalytics;
  position: "center" | "left" | "right" | "hidden";
  onClick: () => void;
}

function CarouselCard({ campaign, tasks, analytics, position, onClick }: CarouselCardProps) {
  const [hovered, setHovered] = useState(false);

  const isCenter = position === "center";
  const isHidden = position === "hidden";

  // Expanded = center card AND hovered
  const expanded = isCenter && hovered;

  // Selective campaign hooks
  const isSelective = campaign.campaign_type === "SELECTIVE";
  const { data: myApp } = useMyApplicationForCampaign(isSelective ? campaign.id : undefined);
  const appStatus = myApp?.status ?? null;
  const isAccessible = !isSelective || appStatus === "SELECTED";

  // Position-based transforms & styles
  const posStyles: Record<string, string> = {
    center: "z-30 scale-100 opacity-100",
    left:   "z-20 scale-[0.82] opacity-50 -translate-x-[55%]",
    right:  "z-20 scale-[0.82] opacity-50 translate-x-[55%]",
    hidden: "z-10 scale-[0.65] opacity-0 pointer-events-none",
  };

  return (
    <div
      className={`absolute inset-0 transition-all duration-500 ease-in-out ${posStyles[position]} ${
        isCenter ? "cursor-pointer" : "cursor-pointer"
      }`}
      style={{ transformOrigin: "center center" }}
      onClick={!isCenter ? onClick : undefined}
      onMouseEnter={() => isCenter && setHovered(true)}
      onMouseLeave={() => isCenter && setHovered(false)}
    >
      {/* Card wrapper — expands on hover */}
      <div
        className={`relative h-full rounded-2xl overflow-hidden border transition-all duration-500 ease-in-out ${
          isCenter
            ? expanded
              ? "border-primary/40 shadow-[0_0_40px_rgba(204,255,0,0.15)]"
              : "border-primary/20 shadow-[0_0_25px_rgba(204,255,0,0.08)]"
            : "border-white/10"
        } ${expanded ? "flex flex-row" : "flex flex-col"}`}
        style={{
          width: expanded ? "min(860px, 90vw)" : "100%",
          marginLeft: expanded ? "calc(50% - min(430px, 45vw))" : "0",
          position: expanded ? "absolute" : "relative",
          left: expanded ? "0" : "auto",
          right: expanded ? "0" : "auto",
          zIndex: expanded ? 40 : "auto",
          background: "#111111",
        }}
      >
        {/* Banner image section */}
        <div
          className={`relative flex-shrink-0 overflow-hidden transition-all duration-500 ${
            expanded ? "w-[42%]" : "w-full h-full"
          }`}
        >
          {campaign.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={campaign.image_url}
              alt={campaign.title}
              className="w-full h-full object-cover"
              onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-primary/10 via-[#1a1a1a] to-[#111] flex items-center justify-center">
              <span className="material-symbols-outlined text-primary/20 text-[80px]">campaign</span>
            </div>
          )}

          {/* Gradient overlay at bottom of image */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />

          {/* Title + badge over image */}
          <div className="absolute bottom-0 left-0 right-0 p-4">
            <div className="flex items-center gap-2 mb-1 flex-wrap">
              <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-widest ${STATUS_CONFIG[campaign.status]?.pill ?? ""}`}>
                {STATUS_CONFIG[campaign.status]?.label ?? campaign.status}
              </span>
              {campaign.is_featured && (
                <span className="flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-widest bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  <span className="material-symbols-outlined text-[10px]">star</span>
                  Featured
                </span>
              )}
              {isSelective && (
                <span className="flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-widest bg-violet-500/10 text-violet-400 border border-violet-500/20">
                  <span className="material-symbols-outlined text-[10px]">how_to_reg</span>
                  Selective
                </span>
              )}
            </div>
            <h3 className={`font-extrabold text-white leading-tight drop-shadow-lg ${expanded ? "text-lg" : "text-xl"}`}>
              {campaign.title}
            </h3>
            {campaign.brand_name && !expanded && (
              <p className="text-slate-400 text-xs mt-0.5">{campaign.brand_name}</p>
            )}
          </div>

          {/* Center glow ring for active center card */}
          {isCenter && !expanded && (
            <div className="absolute inset-0 rounded-2xl ring-1 ring-inset ring-primary/10 pointer-events-none" />
          )}
        </div>

        {/* Expanded detail panel */}
        {expanded && (
          <div className="flex-1 flex flex-col overflow-hidden p-5">
            {/* Header */}
            <div className="mb-3">
              <h3 className="text-xl font-extrabold text-white">{campaign.title}</h3>
              {campaign.brand_name && <p className="text-slate-500 text-sm">{campaign.brand_name}</p>}
            </div>

            {/* Description */}
            {campaign.description && (
              <p className="text-slate-400 text-sm leading-relaxed mb-3 line-clamp-3">{campaign.description}</p>
            )}

            {/* Skills */}
            {(campaign.skills ?? []).length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-3">
                {(campaign.skills ?? []).map((s) => (
                  <span key={s} className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-widest bg-primary/10 text-primary border border-primary/20">
                    {s.replace(/_/g, " ")}
                  </span>
                ))}
              </div>
            )}

            {/* Analytics strip */}
            {analytics && (
              <div className="flex items-center gap-4 mb-3 p-2.5 rounded-xl bg-white/[0.03] border border-white/5">
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-primary text-[13px]">group</span>
                  <span className="text-xs font-bold text-white">{analytics.total_enrollments}</span>
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider">enrolled</span>
                </div>
                <div className="w-px h-3 bg-white/10" />
                <div className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-emerald-400 text-[13px]">check_circle</span>
                  <span className="text-xs font-bold text-emerald-400">{analytics.total_completions}</span>
                  <span className="text-[10px] text-slate-500 uppercase tracking-wider">completed</span>
                </div>
                <div className="w-px h-3 bg-white/10" />
                <div className="flex items-center gap-2">
                  <div className="w-14 h-1 bg-white/10 rounded-full overflow-hidden">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(analytics.completion_rate ?? 0, 100)}%` }} />
                  </div>
                  <span className="text-[10px] font-bold text-slate-400">{(analytics.completion_rate ?? 0).toFixed(0)}%</span>
                </div>
              </div>
            )}

            {/* Tasks list or Lock state */}
            <div className="flex-1 overflow-y-auto min-h-0">
              {isSelective && !isAccessible ? (
                <div className="bg-[#141414] border border-violet-500/20 rounded-xl p-4 flex flex-col justify-center h-full text-center">
                  <span className="material-symbols-outlined text-violet-400 text-2xl mb-2">lock</span>
                  <p className="font-bold text-white text-xs mb-1">Application Required</p>
                  <p className="text-slate-500 text-[11px] leading-relaxed">
                    This is a selective ambassador program. You need to apply and be accepted to access tasks.
                  </p>
                  {campaign.eligibility_criteria && (
                    <p className="text-slate-600 text-[10px] mt-2 border-l border-violet-500/30 pl-2 text-left line-clamp-2">
                      {campaign.eligibility_criteria}
                    </p>
                  )}
                </div>
              ) : (
                <>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-2">
                    {tasks.length} Task{tasks.length !== 1 ? "s" : ""}
                  </p>
                  <div className="flex flex-col gap-2">
                    {tasks.length > 0 ? (
                      tasks.map((t) => <MiniTaskRow key={t.id} task={t} />)
                    ) : (
                      <p className="text-slate-600 text-sm italic">No tasks available yet.</p>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* CTA */}
            <div className="mt-3 pt-3 border-t border-white/5">
              {isSelective && !isAccessible ? (
                !appStatus ? (
                  <Link
                    href={`/student/programs/${campaign.id}`}
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-primary text-black text-sm font-bold hover:brightness-110 transition-all shadow-[0_0_12px_rgba(204,255,0,0.15)]"
                  >
                    <span className="material-symbols-outlined text-[16px]">how_to_reg</span>
                    Apply to Program
                  </Link>
                ) : appStatus === "PENDING" ? (
                  <Link
                    href={`/student/programs/${campaign.id}`}
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20 text-sm font-bold hover:bg-amber-500/20 transition-all"
                  >
                    <span className="material-symbols-outlined text-[16px]">hourglass_top</span>
                    Application Under Review
                  </Link>
                ) : (
                  <Link
                    href={`/student/programs/${campaign.id}`}
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20 text-sm font-bold hover:bg-rose-500/20 transition-all"
                  >
                    <span className="material-symbols-outlined text-[16px]">do_not_disturb</span>
                    Application Rejected
                  </Link>
                )
              ) : tasks.length > 0 ? (
                <Link
                  href={`/student/tasks/${tasks[0].id}`}
                  onClick={(e) => e.stopPropagation()}
                  className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-primary text-black text-sm font-bold hover:brightness-110 transition-all shadow-[0_0_12px_rgba(204,255,0,0.15)]"
                >
                  <span className="material-symbols-outlined text-[16px]">play_arrow</span>
                  Open First Task
                </Link>
              ) : (
                <Link
                  href={`/student/programs/${campaign.id}`}
                  onClick={(e) => e.stopPropagation()}
                  className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-white/5 border border-white/10 text-slate-300 text-sm font-bold hover:bg-white/10 transition-all"
                >
                  <span className="material-symbols-outlined text-[16px]">info</span>
                  View Program Details
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main Carousel ─────────────────────────────────────────────────

interface FeaturedCampaignCarouselProps {
  campaigns: Campaign[];
  tasks: Task[];
  analyticsMap: Map<string, CampaignAnalytics>;
}

export function FeaturedCampaignCarousel({ campaigns, tasks, analyticsMap }: FeaturedCampaignCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused,    setIsPaused]    = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const count = campaigns.length;

  const advance = useCallback(() => {
    setActiveIndex((i) => (i + 1) % count);
  }, [count]);

  const retreat = useCallback(() => {
    setActiveIndex((i) => (i - 1 + count) % count);
  }, [count]);

  // Auto-rotate
  useEffect(() => {
    if (isPaused || count <= 1) return;
    intervalRef.current = setInterval(advance, 4000);
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [isPaused, advance, count]);

  if (count === 0) return null;

  // Calculate position label for each card
  function getPosition(idx: number): "center" | "left" | "right" | "hidden" {
    if (idx === activeIndex) return "center";
    const prev = (activeIndex - 1 + count) % count;
    const next = (activeIndex + 1) % count;
    if (idx === prev) return "left";
    if (idx === next) return "right";
    return "hidden";
  }

  return (
    <section className="px-4 lg:px-8 pb-2">
      {/* Section label */}
      <div className="flex items-center gap-2 mb-5">
        <span className="material-symbols-outlined text-amber-400 text-[18px]">star</span>
        <span className="font-label text-xs uppercase tracking-[0.2em] text-amber-400 font-bold">Featured Campaigns</span>
        <div className="flex-1 h-px bg-white/5 ml-2" />
        <span className="text-[10px] text-slate-600 font-label uppercase tracking-widest">{count} campaign{count !== 1 ? "s" : ""}</span>
      </div>

      {/* Carousel stage */}
      <div
        className="relative overflow-visible"
        style={{ height: "400px" }}
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
      >
        {/* Left arrow */}
        {count > 1 && (
          <button
            onClick={retreat}
            className="absolute left-0 top-1/2 -translate-y-1/2 z-50 w-10 h-10 flex items-center justify-center rounded-full bg-black/70 border border-white/10 hover:border-primary/40 hover:text-primary text-slate-400 transition-all -translate-x-3 shadow-xl"
            aria-label="Previous campaign"
          >
            <span className="material-symbols-outlined text-xl">chevron_left</span>
          </button>
        )}

        {/* Cards */}
        <div className="relative w-[60%] mx-auto h-full">
          {campaigns.map((c, idx) => {
            const campaignTasks = tasks.filter((t) => t.campaign_id === c.id);
            return (
              <CarouselCard
                key={c.id}
                campaign={c}
                tasks={campaignTasks}
                analytics={analyticsMap.get(c.id)}
                position={getPosition(idx)}
                onClick={() => setActiveIndex(idx)}
              />
            );
          })}
        </div>

        {/* Right arrow */}
        {count > 1 && (
          <button
            onClick={advance}
            className="absolute right-0 top-1/2 -translate-y-1/2 z-50 w-10 h-10 flex items-center justify-center rounded-full bg-black/70 border border-white/10 hover:border-primary/40 hover:text-primary text-slate-400 transition-all translate-x-3 shadow-xl"
            aria-label="Next campaign"
          >
            <span className="material-symbols-outlined text-xl">chevron_right</span>
          </button>
        )}
      </div>

      {/* Dot indicators */}
      {count > 1 && (
        <div className="flex items-center justify-center gap-2 mt-4">
          {campaigns.map((_, idx) => (
            <button
              key={idx}
              onClick={() => setActiveIndex(idx)}
              className={`rounded-full transition-all duration-300 ${
                idx === activeIndex
                  ? "w-6 h-2 bg-primary shadow-[0_0_6px_rgba(204,255,0,0.5)]"
                  : "w-2 h-2 bg-white/20 hover:bg-white/40"
              }`}
              aria-label={`Go to campaign ${idx + 1}`}
            />
          ))}
        </div>
      )}
    </section>
  );
}
