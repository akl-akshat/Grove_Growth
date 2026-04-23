"use client";

/**
 * /student/quick-tasks — ⚡ Quick Tasks Section
 *
 * Shows only active, non-expired quick tasks with a live countdown timer.
 * Enrollment → submission goes through the same flow as regular tasks.
 * Polls every 15 seconds (React Query refetchInterval) so the list stays fresh.
 */

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useQuickTasks, useCurrentUser, useEnrollInTask } from "@/hooks/useSupabase";
import type { QuickTask } from "@/types/api";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";

// ─── Helpers ─────────────────────────────────────────────────────

function formatDuration(minutes: number): string {
  if (minutes < 60)  return `${minutes} min`;
  if (minutes === 60) return "1 hour";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function formatCountdown(totalSeconds: number): { text: string; urgent: boolean } {
  if (totalSeconds <= 0) return { text: "Expired", urgent: true };
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const urgent = totalSeconds < 600; // < 10 min
  if (h > 0) return { text: `${h}h ${m}m ${s}s`, urgent };
  if (m > 0) return { text: `${m}m ${s}s`, urgent };
  return { text: `${s}s`, urgent: true };
}

const SUBMISSION_LABELS: Record<string, { label: string; icon: string }> = {
  FILE: { label: "File Upload", icon: "upload_file" },
  URL:  { label: "Public URL",  icon: "link" },
  FORM: { label: "In-App Form", icon: "quiz" },
};

const DURATION_COLOR: Record<number, string> = {
  15:  "from-rose-500/20 to-rose-500/5 border-rose-500/30",
  30:  "from-orange-500/20 to-orange-500/5 border-orange-500/30",
  60:  "from-amber-500/20 to-amber-500/5 border-amber-500/30",
  120: "from-primary/20 to-primary/5 border-primary/30",
  240: "from-sky-400/20 to-sky-400/5 border-sky-400/30",
};
function durationGradient(minutes: number): string {
  // Find nearest bracket
  const brackets = [15, 30, 60, 120, 240];
  const nearest = brackets.reduce((a, b) => Math.abs(b - minutes) < Math.abs(a - minutes) ? b : a);
  return DURATION_COLOR[nearest] ?? "from-primary/20 to-primary/5 border-primary/30";
}

// ─── Live Countdown ───────────────────────────────────────────────

function LiveCountdown({ serverSeconds, expiresAt }: { serverSeconds: number; expiresAt: string }) {
  // Derive local seconds remaining from expiresAt so it counts down even
  // between refetches without drifting from the server value.
  const computeSeconds = useCallback(() =>
    Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000)), [expiresAt]);

  const [secs, setSecs] = useState(computeSeconds);

  useEffect(() => {
    setSecs(computeSeconds());
    const id = setInterval(() => setSecs(computeSeconds()), 1000);
    return () => clearInterval(id);
  }, [computeSeconds, expiresAt]);

  const { text, urgent } = formatCountdown(secs);

  return (
    <div className={`flex items-center gap-2 tabular-nums font-mono font-black text-xl transition-colors ${
      urgent ? "text-rose-400 animate-pulse" : secs < 1800 ? "text-orange-400" : "text-primary"
    }`}>
      <span className={`material-symbols-outlined text-[20px] ${urgent ? "text-rose-400" : "text-primary"}`}>
        {secs <= 0 ? "timer_off" : "timer"}
      </span>
      {text}
    </div>
  );
}

// ─── Progress Ring ─────────────────────────────────────────────────

function ProgressRing({ percent, urgent }: { percent: number; urgent: boolean }) {
  const r = 22;
  const circ = 2 * Math.PI * r;
  const dash = circ * (1 - Math.min(percent, 1));
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" className="rotate-[-90deg]">
      <circle cx="28" cy="28" r={r} fill="none" stroke="#ffffff08" strokeWidth="4" />
      <circle
        cx="28" cy="28" r={r} fill="none"
        stroke={urgent ? "#f87171" : percent < 0.5 ? "#fb923c" : "#ccff00"}
        strokeWidth="4"
        strokeDasharray={circ}
        strokeDashoffset={dash}
        strokeLinecap="round"
        style={{ transition: "stroke-dashoffset 1s linear, stroke 0.5s" }}
      />
    </svg>
  );
}

// ─── Quick Task Card ──────────────────────────────────────────────

function QuickTaskCard({ task, currentUserId }: { task: QuickTask; currentUserId: string | null }) {
  const enrollMutation = useEnrollInTask();
  const qc = useQueryClient();
  const [enrolling,   setEnrolling]   = useState(false);
  const [enrolled,    setEnrolled]    = useState(task.is_enrolled    ?? false);
  const [submitted,   setSubmitted]   = useState(task.has_submitted  ?? false);
  const [error,       setError]       = useState<string | null>(null);

  const computeSecsRemaining = () =>
    Math.max(0, Math.floor((new Date(task.quick_expires_at).getTime() - Date.now()) / 1000));

  const totalSecs     = task.duration_minutes * 60;
  const secsRemaining = computeSecsRemaining();
  const pctRemaining  = secsRemaining / totalSecs;
  const urgent        = secsRemaining < 600;

  const maxCap    = task.max_capacity;
  const enrolled_n = task.enrollment_count ?? 0;
  const full      = maxCap !== null && enrolled_n >= maxCap;
  const sub       = SUBMISSION_LABELS[task.submission_type] ?? { label: task.submission_type, icon: "description" };
  const grad      = durationGradient(task.duration_minutes);

  const handleEnroll = async () => {
    if (enrolled || enrolling || full) return;
    setEnrolling(true);
    setError(null);
    try {
      await enrollMutation.mutateAsync(task.id);
      setEnrolled(true);
      qc.invalidateQueries({ queryKey: queryKeys.quickTasks });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enrolment failed.");
    } finally {
      setEnrolling(false);
    }
  };

  return (
    <div className={`relative bg-gradient-to-br ${grad} border rounded-3xl p-6 flex flex-col gap-5 overflow-hidden group hover:scale-[1.02] transition-transform`}>
      {/* Background pulse glow when urgent */}
      {urgent && !submitted && (
        <div className="absolute inset-0 rounded-3xl bg-rose-500/5 animate-pulse pointer-events-none" />
      )}

      {/* "Already submitted" overlay banner */}
      {submitted && (
        <div className="absolute top-4 right-4 flex items-center gap-1.5 bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-[10px] font-label font-bold uppercase tracking-widest px-3 py-1.5 rounded-full">
          <span className="material-symbols-outlined text-[13px]">check_circle</span>
          Submitted
        </div>
      )}

      {/* Top row: progress ring + duration badge */}
      <div className="flex items-start justify-between gap-3">
        <div className="relative flex-shrink-0">
          <ProgressRing percent={pctRemaining} urgent={urgent && !submitted} />
          <span className="absolute inset-0 flex items-center justify-center text-[10px] font-black text-white rotate-90">
            {Math.round(pctRemaining * 100)}%
          </span>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <span className="flex items-center gap-1 text-[10px] font-label font-bold uppercase tracking-widest text-primary bg-primary/10 border border-primary/20 px-2.5 py-1 rounded-full">
            <span className="material-symbols-outlined text-[12px]">flash_on</span>
            Quick Task
          </span>
          <span className="text-[10px] font-label text-slate-500 uppercase tracking-widest">
            {formatDuration(task.duration_minutes)} window
          </span>
        </div>
      </div>

      {/* Countdown */}
      <div>
        <p className="text-slate-500 text-[10px] uppercase tracking-widest font-label mb-1">Time Remaining</p>
        <LiveCountdown serverSeconds={secsRemaining} expiresAt={task.quick_expires_at} />
      </div>

      {/* Title + Description */}
      <div className="flex-1">
        <h3 className="font-headline text-xl font-black text-white leading-tight mb-1.5 group-hover:text-primary transition-colors">
          {task.title}
        </h3>
        {task.description && (
          <p className="text-slate-500 text-sm line-clamp-2 leading-relaxed">{task.description}</p>
        )}
      </div>

      {/* Rewards strip */}
      <div className="flex items-center gap-4 py-3 border-y border-white/5">
        <div className="flex items-center gap-1.5 text-primary">
          <span className="material-symbols-outlined text-[16px]">database</span>
          <span className="font-black text-base">{task.points_reward.toLocaleString()}</span>
          <span className="text-xs font-label text-slate-500">PTS</span>
        </div>
        <div className="w-px h-5 bg-white/10" />
        <div className="flex items-center gap-1.5 text-primary/70">
          <span className="material-symbols-outlined text-[16px]">military_tech</span>
          <span className="font-black text-base">{task.xp_reward.toLocaleString()}</span>
          <span className="text-xs font-label text-slate-500">XP</span>
        </div>
        <div className="ml-auto flex items-center gap-1 text-slate-500 text-xs font-label">
          <span className="material-symbols-outlined text-[14px]">{sub.icon}</span>
          {sub.label}
        </div>
      </div>

      {/* Capacity */}
      {maxCap && (
        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between text-[10px] font-bold text-slate-500">
            <span>Capacity</span>
            <span className={enrolled_n >= maxCap * 0.8 ? "text-rose-400" : "text-slate-400"}>
              {enrolled_n}/{maxCap}
            </span>
          </div>
          <div className="h-1 bg-white/10 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${Math.min((enrolled_n / maxCap) * 100, 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Error */}
      {error && <p className="text-rose-400 text-xs">{error}</p>}

      {/* ─── CTA — four mutually-exclusive states ─── */}

      {/* STATE 1: Already submitted — locked, no action */}
      {submitted && (
        <div className="flex items-center justify-center gap-2 w-full py-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-bold text-sm cursor-default">
          <span className="material-symbols-outlined text-[18px]">check_circle</span>
          Submitted — Awaiting Review
        </div>
      )}

      {/* STATE 2: Enrolled but not yet submitted → go submit */}
      {!submitted && enrolled && (
        <Link
          href={`/student/tasks/${task.id}`}
          className="flex items-center justify-center gap-2 w-full py-3.5 rounded-xl bg-primary text-black font-bold hover:brightness-110 transition-all shadow-[0_0_20px_rgba(204,255,0,0.2)]"
        >
          <span className="material-symbols-outlined text-[18px]">task_alt</span>
          Enrolled — Submit Now
        </Link>
      )}

      {/* STATE 3: Full capacity */}
      {!submitted && !enrolled && full && (
        <button disabled className="w-full py-3.5 rounded-xl bg-slate-800 text-slate-500 font-bold cursor-not-allowed text-sm">
          Full ({enrolled_n}/{maxCap})
        </button>
      )}

      {/* STATE 4: Not enrolled, not full → enroll */}
      {!submitted && !enrolled && !full && (
        <button
          id={`quick-enroll-${task.id}`}
          onClick={handleEnroll}
          disabled={enrolling}
          className={`flex items-center justify-center gap-2 w-full py-3.5 rounded-xl font-bold transition-all text-sm ${
            urgent
              ? "bg-rose-500 text-white hover:bg-rose-600 animate-pulse shadow-[0_0_20px_rgba(248,113,113,0.3)]"
              : "bg-primary/20 border border-primary/30 text-primary hover:bg-primary/30"
          }`}
        >
          {enrolling
            ? <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
            : <span className="material-symbols-outlined text-[18px]">flash_on</span>
          }
          {enrolling ? "Enrolling…" : urgent ? "Enroll Fast!" : "Enroll & Submit"}
        </button>
      )}
    </div>
  );
}


// ─── Empty state ──────────────────────────────────────────────────

function NoQuickTasks() {
  return (
    <div className="flex flex-col items-center justify-center py-24 text-center">
      <div className="w-20 h-20 rounded-3xl bg-[#141414] border border-[#222] flex items-center justify-center mb-6">
        <span className="material-symbols-outlined text-4xl text-slate-700">flash_off</span>
      </div>
      <h3 className="font-headline text-2xl font-bold text-slate-400 mb-2">No Quick Tasks Live</h3>
      <p className="text-slate-600 text-sm max-w-xs">
        Quick tasks are short-duration sprints posted by admins. Check back soon — they go live without warning!
      </p>
      <div className="mt-6 flex items-center gap-2 text-slate-600 text-xs">
        <span className="material-symbols-outlined text-[14px]">notifications</span>
        You'll get a notification the moment one launches.
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────

export default function QuickTasksPage() {
  const { data: quickTasks = [], isLoading, isRefetching } = useQuickTasks();
  const { data: currentUser } = useCurrentUser();

  const activeTasks = quickTasks.filter((t) => t.seconds_remaining > 0);

  return (
    <div className="min-h-screen bg-[#080808] text-[#f5f6f8] font-body">
      <main className="p-6 lg:p-12 pb-28 lg:pb-12">

        {/* ── Header ── */}
        <header className="mb-10">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <span className="flex items-center gap-1.5 bg-primary/10 border border-primary/20 text-primary text-xs font-label font-bold uppercase tracking-widest px-3 py-1 rounded-full">
                  <span className="material-symbols-outlined text-[14px]">flash_on</span>
                  Live Now
                </span>
                {activeTasks.length > 0 && (
                  <span className="w-2 h-2 rounded-full bg-primary animate-ping" />
                )}
              </div>
              <h1 className="font-headline text-4xl lg:text-5xl font-black tracking-tighter leading-none mb-3">
                QUICK <span className="italic text-primary">TASKS.</span>
              </h1>
              <p className="text-slate-400 text-lg max-w-xl">
                Sprint tasks with a short window — enroll, complete, and submit before the clock runs out.
              </p>
            </div>
            {isRefetching && (
              <div className="flex items-center gap-2 text-slate-600 text-xs mt-2">
                <span className="w-3 h-3 border border-slate-600 border-t-transparent rounded-full animate-spin" />
                Syncing…
              </div>
            )}
          </div>

          {/* Stats bar */}
          {!isLoading && activeTasks.length > 0 && (
            <div className="flex items-center gap-6 mt-6 py-4 border-y border-[#1a1a1a]">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
                <span className="text-white font-bold">{activeTasks.length}</span>
                <span className="text-slate-500 text-sm font-label">task{activeTasks.length !== 1 ? "s" : ""} live</span>
              </div>
              <div className="w-px h-4 bg-white/10" />
              <div className="flex items-center gap-2 text-primary">
                <span className="material-symbols-outlined text-[14px]">database</span>
                <span className="font-bold">{activeTasks.reduce((a, t) => a + t.points_reward, 0).toLocaleString()} pts</span>
                <span className="text-slate-500 text-sm font-label">available</span>
              </div>
              <div className="w-px h-4 bg-white/10" />
              <div className="flex items-center gap-2 text-primary/70">
                <span className="material-symbols-outlined text-[14px]">military_tech</span>
                <span className="font-bold">{activeTasks.reduce((a, t) => a + t.xp_reward, 0).toLocaleString()} XP</span>
                <span className="text-slate-500 text-sm font-label">available</span>
              </div>
            </div>
          )}
        </header>

        {/* ── Content ── */}
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-32 gap-4">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-slate-600 text-sm font-label">Checking for live tasks…</p>
          </div>
        ) : activeTasks.length === 0 ? (
          <NoQuickTasks />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {activeTasks.map((task) => (
              <QuickTaskCard key={task.id} task={task} currentUserId={currentUser?.id ?? null} />
            ))}
          </div>
        )}

        {/* ── How it works ── */}
        <div className="mt-16 grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { icon: "flash_on",    title: "Short Window",      desc: "Each quick task has a strict time limit — 15 min to 4 hours." },
            { icon: "task_alt",    title: "Same Submission",    desc: "Enroll and submit just like any regular task. Same review process." },
            { icon: "workspace_premium", title: "Points + XP", desc: "Earn both points and XP on approval — often higher reward for the urgency." },
          ].map((item) => (
            <div key={item.title} className="bg-[#121212] border border-[#1e1e1e] rounded-2xl p-6 flex flex-col gap-3">
              <span className="material-symbols-outlined text-primary text-2xl">{item.icon}</span>
              <h4 className="font-headline font-black text-white">{item.title}</h4>
              <p className="text-slate-500 text-sm">{item.desc}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
