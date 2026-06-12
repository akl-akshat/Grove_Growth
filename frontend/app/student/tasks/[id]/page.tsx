"use client";

import { use, useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import {
  useTaskById,
  useEnrollmentForTask,
  useEnrollInTask,
  useSubmissionForEnrollment,
  useCampaignAccess,
} from "@/hooks/useSupabase";

// ── Task Image Slideshow ──────────────────────────────────────────

function TaskSlideshow({ images, title }: { images: string[]; title: string }) {
  const [current, setCurrent] = useState(0);
  const [paused, setPaused]   = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const go = useCallback((idx: number) => {
    setCurrent((idx + images.length) % images.length);
  }, [images.length]);

  // Auto-advance every 4 s unless paused
  useEffect(() => {
    if (paused || images.length <= 1) return;
    timerRef.current = setInterval(() => setCurrent((c) => (c + 1) % images.length), 4000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [paused, images.length]);

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft")  go(current - 1);
      if (e.key === "ArrowRight") go(current + 1);
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [current, go]);

  return (
    <div
      className="relative w-full h-60 overflow-hidden bg-black group/slide"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Slides */}
      {images.map((src, idx) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={idx}
          src={src}
          alt={`${title} — image ${idx + 1}`}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ${
            idx === current ? "opacity-100 z-10" : "opacity-0 z-0"
          }`}
          onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
        />
      ))}

      {/* Gradient overlay at bottom for dots */}
      <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/60 to-transparent z-20" />

      {/* Prev / Next arrows */}
      <button
        type="button"
        onClick={() => { go(current - 1); setPaused(true); }}
        className="absolute left-3 top-1/2 -translate-y-1/2 z-30 w-9 h-9 rounded-full bg-black/50 border border-white/10 flex items-center justify-center text-white opacity-0 group-hover/slide:opacity-100 transition-opacity hover:bg-black/70"
        aria-label="Previous image"
      >
        <span className="material-symbols-outlined text-lg">chevron_left</span>
      </button>
      <button
        type="button"
        onClick={() => { go(current + 1); setPaused(true); }}
        className="absolute right-3 top-1/2 -translate-y-1/2 z-30 w-9 h-9 rounded-full bg-black/50 border border-white/10 flex items-center justify-center text-white opacity-0 group-hover/slide:opacity-100 transition-opacity hover:bg-black/70"
        aria-label="Next image"
      >
        <span className="material-symbols-outlined text-lg">chevron_right</span>
      </button>

      {/* Dot indicators */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5">
        {images.map((_, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => { setCurrent(idx); setPaused(true); }}
            className={`rounded-full transition-all ${
              idx === current
                ? "w-4 h-1.5 bg-primary"
                : "w-1.5 h-1.5 bg-white/40 hover:bg-white/70"
            }`}
            aria-label={`Go to image ${idx + 1}`}
          />
        ))}
      </div>

      {/* Image counter */}
      <div className="absolute top-3 right-3 z-30 bg-black/50 border border-white/10 rounded-full px-2.5 py-0.5 text-[10px] font-bold text-white/70 font-label">
        {current + 1} / {images.length}
      </div>
    </div>
  );
}

// ── Helpers ──────────────────────────────────────────────────────

const STATUS_CONFIG: Record<string, { label: string; pill: string }> = {
  ACTIVE: { label: "Active", pill: "bg-primary/10 text-primary border border-primary/20" },
  CLOSED: { label: "Closed", pill: "bg-white/5 text-slate-500 border border-white/5" },
  DRAFT:  { label: "Draft",  pill: "bg-orange-500/10 text-orange-500 border border-orange-500/20" },
};

const SUBMISSION_LABELS: Record<string, string> = {
  FILE: "Video / File Upload",
  URL: "Public URL",
  FORM: "In-App Form",
};

function formatDeadline(deadline: string | null): { text: string; note: string; color: string } {
  if (!deadline) return { text: "No deadline", note: "Open", color: "text-slate-500" };
  const d = new Date(deadline);
  const now = new Date();
  const diff = Math.ceil((d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  const text = d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

  if (diff < 0) return { text, note: "Finished", color: "text-slate-500" };
  if (diff <= 7) return { text, note: `${diff} Days Left`, color: "text-rose-400" };
  if (diff <= 30) return { text, note: `${diff} Days Left`, color: "text-amber-400" };
  return { text, note: "Upcoming", color: "text-primary" };
}

// ── Progress steps ───────────────────────────────────────────────
// submissionStatus: null | 'PENDING' | 'APPROVED' | 'REJECTED'

function getSteps(enrollmentStatus: string | null, submissionStatus: string | null) {
  const enrolled  = !!enrollmentStatus;
  const submitted = enrolled && !!submissionStatus;
  const approved  = submissionStatus === "APPROVED";
  const completed = enrollmentStatus === "COMPLETED" || approved;

  return [
    { num: "1", label: "Accept Task",    done: enrolled },
    { num: "2", label: "Submit Proof",   done: submitted },
    { num: "3", label: "Await Approval", done: completed, inProgress: submitted && !completed },
    { num: "4", label: "Earn Rewards",   done: completed },
  ];
}

// ── Page ─────────────────────────────────────────────────────────

export default function TaskDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  const { data: task, isLoading, error } = useTaskById(id);
  const { data: enrollment }             = useEnrollmentForTask(id);
  const enrollMutation                   = useEnrollInTask();
  const [enrollError, setEnrollError]    = useState<string | null>(null);

  // Fetch the submission for this enrollment (if any) — polls every 30s
  const { data: submission } = useSubmissionForEnrollment(enrollment?.id);

  // Campaign access check (runs after task loads; returns true for OPEN campaigns via RPC)
  const campaignId = task?.campaign_id;
  const { data: hasAccess, isLoading: accessLoading } = useCampaignAccess(campaignId);

  // Derived state
  const isEnrolled        = !!enrollment;
  const enrollmentStatus  = enrollment?.status ?? null;
  const submissionStatus  = submission?.status ?? null; // null | PENDING | APPROVED | REJECTED
  const steps             = getSteps(enrollmentStatus, submissionStatus);

  // ── Loading state ──
  if (isLoading) {
    return (
      <main className="p-6 lg:p-12 pb-24">
        <div className="flex flex-col items-center justify-center py-24 gap-4">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <span className="text-slate-500 text-sm">Loading task details...</span>
        </div>
      </main>
    );
  }

  // ── Error state ──
  if (error || !task) {
    return (
      <main className="p-6 lg:p-12 pb-24">
        <div className="flex flex-col items-center justify-center py-24 gap-4">
          <span className="material-symbols-outlined text-4xl text-slate-600">error</span>
          <p className="text-slate-400 text-lg">{error ? "Failed to load task." : "Task not found."}</p>
          <Link
            href="/student/tasks"
            className="text-primary text-sm font-label uppercase tracking-widest hover:brightness-125 transition-all"
          >
            ← Back to Tasks
          </Link>
        </div>
      </main>
    );
  }

  // ── Selective access gate ──
  if (!accessLoading && hasAccess === false) {
    return (
      <main className="p-6 lg:p-12 pb-24">
        <div className="flex items-center gap-2 text-[#94a3b8] text-sm mb-8 font-label">
          <Link href="/student/tasks" className="hover:text-primary transition-colors">Campaign Tasks</Link>
          <span className="material-symbols-outlined text-sm">chevron_right</span>
          <span className="text-[#f5f6f8]">{task.title}</span>
        </div>
        <div className="max-w-lg mx-auto bg-[#141414] border border-violet-500/20 rounded-2xl p-10 text-center">
          <div className="w-16 h-16 rounded-full bg-violet-500/10 border border-violet-500/20 flex items-center justify-center mx-auto mb-5">
            <span className="material-symbols-outlined text-violet-400 text-3xl">lock</span>
          </div>
          <h2 className="font-accent text-xl font-bold uppercase tracking-tight mb-2">Access Restricted</h2>
          <p className="text-slate-400 text-sm mb-6">
            This task belongs to a selective ambassador program. You must be accepted into the program to access its tasks.
          </p>
          <Link
            href={`/student/programs/${campaignId}`}
            className="inline-flex items-center gap-2 bg-primary text-black font-bold px-6 py-3 rounded-xl text-sm hover:brightness-110 transition-all shadow-[0_0_15px_rgba(204,255,0,0.15)]"
          >
            <span className="material-symbols-outlined text-base">how_to_reg</span>
            View Program &amp; Apply
          </Link>
        </div>
      </main>
    );
  }

  // ── Derived values ──
  const st = STATUS_CONFIG[task.status] ?? STATUS_CONFIG.DRAFT;
  const dl = formatDeadline(task.deadline);
  const subLabel = SUBMISSION_LABELS[task.submission_type] ?? task.submission_type;
  const enrolled = task.enrollment_count ?? 0;
  const maxCap = task.max_capacity;
  const capacityText = maxCap ? `${enrolled} / ${maxCap} Enrolled` : "Unlimited";
  const capacityPct = maxCap ? (enrolled / maxCap) * 100 : 0;

  return (
    <main className="p-6 lg:p-12 pb-24">
      {/* ── BREADCRUMB ── */}
      <div className="flex items-center gap-2 text-[#94a3b8] text-sm mb-8 font-label">
        <Link href="/student/tasks" className="hover:text-primary transition-colors">Campaign Tasks</Link>
        <span className="material-symbols-outlined text-sm">chevron_right</span>
        <span className="text-[#f5f6f8]">{task.title}</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 max-w-7xl">

        {/* ── LEFT / MAIN ── */}
        <div className="lg:col-span-8 space-y-6">

          {/* ── Title Card (slideshow + metadata) ── */}
          <div className="bg-[#161616] rounded-2xl border border-[#222222] overflow-hidden">
            {/* Image area */}
            {(() => {
              const slides = (task.image_urls ?? []).filter(Boolean);
              if (slides.length === 0 && task.image_url) slides.push(task.image_url);

              if (slides.length === 0)
                return <div className="w-full h-12 bg-gradient-to-r from-primary/10 via-primary/5 to-transparent" />;
              if (slides.length === 1)
                return (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={slides[0]} alt={task.title} className="w-full h-52 object-cover"
                    onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
                );
              return <TaskSlideshow images={slides} title={task.title} />;
            })()}

            {/* Title + badges */}
            <div className="p-8">
              <div className="flex flex-wrap items-start gap-4 mb-6">
                <span className={`px-3 py-1 rounded-full text-[10px] font-label font-bold uppercase tracking-widest ${st.pill}`}>
                  {st.label}
                </span>
                <span className="bg-[#1a1a1a] text-[#94a3b8] border border-[#222222] px-3 py-1 rounded-full text-[10px] font-label font-bold uppercase tracking-widest">
                  {subLabel}
                </span>
                {isEnrolled && (
                  <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-3 py-1 rounded-full text-[10px] font-label font-bold uppercase tracking-widest">
                    Enrolled
                  </span>
                )}
                {submissionStatus === "PENDING" && (
                  <span className="bg-amber-500/10 text-amber-400 border border-amber-500/20 px-3 py-1 rounded-full text-[10px] font-label font-bold uppercase tracking-widest flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse inline-block" />
                    Under Verification
                  </span>
                )}
                {submissionStatus === "APPROVED" && (
                  <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-3 py-1 rounded-full text-[10px] font-label font-bold uppercase tracking-widest flex items-center gap-1">
                    <span className="material-symbols-outlined text-[12px]">verified</span>
                    Approved
                  </span>
                )}
                {submissionStatus === "REJECTED" && (
                  <span className="bg-rose-500/10 text-rose-400 border border-rose-500/20 px-3 py-1 rounded-full text-[10px] font-label font-bold uppercase tracking-widest">
                    Rejected — Resubmit
                  </span>
                )}
              </div>
              <h1 className="font-accent text-3xl lg:text-4xl font-black tracking-tight uppercase leading-tight mb-2">
                {task.title}
              </h1>
              <p className="text-[#94a3b8] text-lg">
                {task.campaign?.title ?? "Unknown Campaign"}
              </p>
            </div>
          </div>


          {/* Progress Steps */}
          <div className="bg-[#161616] rounded-2xl p-8 border border-[#222222]">
            <h3 className="font-accent text-sm uppercase tracking-widest text-[#94a3b8] mb-6">Task Progress</h3>
            <div className="flex items-center gap-0">
              {steps.map((step, i) => (
                <div key={step.num} className="flex items-center flex-1">
                  <div className="flex flex-col items-center">
                    <div className={`size-9 rounded-full flex items-center justify-center font-black text-sm border-2 transition-all ${
                      step.done
                        ? "bg-primary border-primary text-black shadow-[0_0_10px_rgba(204,255,0,0.4)]"
                        : (step as any).inProgress
                        ? "bg-amber-500/10 border-amber-500 text-amber-400 animate-pulse"
                        : "bg-[#1a1a1a] border-[#333333] text-[#94a3b8]"
                    }`}>
                      {step.done
                        ? <span className="material-symbols-outlined text-sm">check</span>
                        : (step as any).inProgress
                        ? <span className="material-symbols-outlined text-sm">hourglass_top</span>
                        : step.num}
                    </div>
                    <span className="text-[9px] font-label uppercase tracking-tighter text-center mt-2 text-[#94a3b8] max-w-[64px] leading-tight">{step.label}</span>
                  </div>
                  {i < steps.length - 1 && (
                    <div className={`flex-1 h-px mx-2 ${step.done ? "bg-primary/40" : "bg-[#222222]"}`} />
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Description */}
          <div className="bg-[#161616] rounded-2xl p-8 border border-[#222222]">
            <h3 className="font-accent text-sm uppercase tracking-widest text-[#94a3b8] mb-4">About This Task</h3>
            <p className="text-[#f5f6f8] leading-relaxed text-base">{task.description ?? "No description provided."}</p>
          </div>
        </div>

        {/* ── RIGHT SIDEBAR ── */}
        <div className="lg:col-span-4 space-y-6">

          {/* Reward Card */}
          <div className="rounded-2xl overflow-hidden border border-primary/20">
            <div className="bg-primary/10 px-6 pt-5 pb-3">
              <p className="font-label text-[10px] uppercase tracking-widest text-primary/70">Estimated Reward</p>
              <p className="font-accent text-4xl font-black text-primary leading-none mt-1 tabular-nums">
                {task.points_reward} <span className="text-xl opacity-60">PTS</span>
              </p>
            </div>
            <div className="grid grid-cols-2 divide-x divide-[#222222] bg-[#161616]">
              <div className="px-5 py-4 flex flex-col items-center gap-1">
                <span className="material-symbols-outlined text-primary text-xl">database</span>
                <p className="font-accent text-xl font-black text-white leading-none tabular-nums">{task.points_reward}</p>
                <p className="font-label text-[10px] uppercase tracking-widest text-slate-500">Pts (spendable)</p>
              </div>
              <div className="px-5 py-4 flex flex-col items-center gap-1">
                <span className="material-symbols-outlined text-primary text-xl">military_tech</span>
                <p className="font-accent text-xl font-black text-white leading-none tabular-nums">{task.xp_reward}</p>
                <p className="font-label text-[10px] uppercase tracking-widest text-slate-500">XP (rank)</p>
              </div>
            </div>
            <div className="bg-[#111111] px-5 py-2.5">
              <p className="text-[9px] font-label text-slate-600 uppercase tracking-widest text-center">XP never decreases · spending won&apos;t affect your rank</p>
            </div>
          </div>

          {/* Meta Info */}
          <div className="bg-[#161616] rounded-2xl p-6 border border-[#222222] space-y-5">
            {[
              { icon: "schedule",    label: "Deadline",        val: dl.text, extra: dl.note, extraColor: dl.color },
              { icon: "upload_file", label: "Submission Type", val: subLabel },
              { icon: "group",       label: "Spots",           val: capacityText, pct: maxCap ? capacityPct : undefined },
            ].map((m) => (
              <div key={m.label} className="flex items-start gap-4">
                <div className="size-10 rounded-xl bg-[#0a0a0a] border border-[#222222] flex items-center justify-center flex-shrink-0">
                  <span className="material-symbols-outlined text-primary">{m.icon}</span>
                </div>
                <div className="flex-1">
                  <p className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8]">{m.label}</p>
                  <p className="font-bold text-sm">{m.val}</p>
                  {m.extra && <p className={`text-[10px] font-bold uppercase ${m.extraColor}`}>{m.extra}</p>}
                  {m.pct !== undefined && (
                    <div className="mt-2 h-1 w-full bg-[#222222] rounded-full overflow-hidden">
                      <div className="h-full bg-primary" style={{ width: `${Math.min(m.pct, 100)}%` }} />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* ── CTA / Status Block ── */}
          <div className="space-y-3">

            {/* ── 1. Task fully completed & approved ── */}
            {enrollmentStatus === "COMPLETED" ? (
              <div className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-5 flex flex-col items-center gap-2 text-center shadow-[0_0_20px_rgba(16,185,129,0.1)]">
                <div className="size-12 rounded-full bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center">
                  <span className="material-symbols-outlined text-emerald-400 text-2xl">task_alt</span>
                </div>
                <p className="font-bold text-emerald-400 text-base uppercase tracking-wider">Submission Completed</p>
                <p className="text-emerald-600 text-xs font-label">Your submission was approved and rewards have been credited to your account.</p>
              </div>

            /* ── 2. Submitted & awaiting admin review ── */
            ) : submissionStatus === "PENDING" ? (
              <div className="w-full bg-amber-500/10 border border-amber-500/30 rounded-xl p-5 flex flex-col items-center gap-3 text-center">
                <div className="size-12 rounded-full bg-amber-500/20 border border-amber-500/30 flex items-center justify-center">
                  <span className="material-symbols-outlined text-amber-400 text-2xl animate-pulse">hourglass_top</span>
                </div>
                <div>
                  <p className="font-bold text-amber-400 text-base uppercase tracking-wider">Under Verification</p>
                  <p className="text-amber-600/80 text-xs font-label mt-1">
                    Your proof is being reviewed by the admin. You&apos;ll receive a notification once it&apos;s processed.
                  </p>
                </div>
                {/* Subtle resubmit affordance for edge-cases */}
                <Link
                  href={`/student/submit/${task.id}`}
                  className="text-[10px] font-label uppercase tracking-widest text-slate-500 hover:text-amber-400 transition-colors"
                >
                  Replace Submission →
                </Link>
              </div>

            /* ── 3. Submission rejected — prompt to resubmit ── */
            ) : submissionStatus === "REJECTED" ? (
              <div className="space-y-3">
                <div className="w-full bg-rose-500/10 border border-rose-500/30 rounded-xl p-5 flex flex-col items-center gap-2 text-center">
                  <div className="size-12 rounded-full bg-rose-500/20 border border-rose-500/30 flex items-center justify-center">
                    <span className="material-symbols-outlined text-rose-400 text-2xl">cancel</span>
                  </div>
                  <p className="font-bold text-rose-400 text-base uppercase tracking-wider">Submission Rejected</p>
                  {submission?.review_notes && (
                    <p className="text-rose-400/70 text-xs font-label bg-rose-500/5 border border-rose-500/10 rounded-lg px-3 py-2 w-full text-left">
                      <span className="font-bold block mb-0.5">Admin note:</span>
                      {submission.review_notes}
                    </p>
                  )}
                </div>
                <Link
                  href={`/student/submit/${task.id}`}
                  className="w-full bg-primary text-black font-bold py-4 rounded-xl uppercase tracking-tight hover:brightness-110 transition-all block text-center shadow-[0_0_15px_rgba(204,255,0,0.15)] flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined">upload</span>
                  Resubmit Proof
                </Link>
              </div>

            /* ── 4. Enrolled — no submission yet ── */
            ) : isEnrolled ? (
              <Link
                href={`/student/submit/${task.id}`}
                className="w-full bg-primary text-black font-bold py-4 rounded-xl uppercase tracking-tight hover:brightness-110 transition-all block text-center shadow-[0_0_15px_rgba(204,255,0,0.15)] flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined">upload</span>
                Submit Proof
              </Link>

            /* ── 5. Not enrolled — task closed ── */
            ) : task.status !== "ACTIVE" ? (
              <button
                disabled
                className="w-full bg-[#1a1a1a] text-[#94a3b8] font-bold py-4 rounded-xl uppercase tracking-tight border border-[#222222] cursor-not-allowed opacity-60"
              >
                Task {task.status === "CLOSED" ? "Closed" : "Not Active"}
              </button>

            /* ── 6. Not enrolled — task full ── */
            ) : maxCap && enrolled >= maxCap ? (
              <button
                disabled
                className="w-full bg-[#1a1a1a] text-rose-400 font-bold py-4 rounded-xl uppercase tracking-tight border border-rose-500/20 cursor-not-allowed opacity-80"
              >
                <span className="material-symbols-outlined text-base align-middle mr-1">block</span>
                Task Full — No Spots Left
              </button>

            /* ── 7. Not enrolled — can enroll ── */
            ) : (
              <>
                <button
                  onClick={() => {
                    setEnrollError(null);
                    enrollMutation.mutate(id, {
                      onError: (err) => setEnrollError(err instanceof Error ? err.message : "Failed to enroll"),
                    });
                  }}
                  disabled={enrollMutation.isPending}
                  className="w-full bg-primary text-black font-bold py-4 rounded-xl uppercase tracking-tight hover:brightness-110 transition-all shadow-[0_0_15px_rgba(204,255,0,0.15)] flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {enrollMutation.isPending ? (
                    <>
                      <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                      Enrolling...
                    </>
                  ) : (
                    <>
                      <span className="material-symbols-outlined">how_to_reg</span>
                      Enroll Now
                    </>
                  )}
                </button>
                {enrollError && (
                  <p className="text-rose-400 text-xs text-center font-label">{enrollError}</p>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
