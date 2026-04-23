"use client";

/**
 * /admin/quick-tasks — ⚡ Quick Task Management
 *
 * Admin creates short-duration sprint tasks that immediately go live.
 * Displays all quick tasks (live + expired) with stats and expiry management.
 */

import { useState, useEffect, useCallback } from "react";
import {
  useAdminQuickTasks,
  useCreateQuickTask,
  useExpireQuickTasks,
} from "@/hooks/useSupabase";
import type { QuickTask } from "@/types/api";

// ─── Constants ───────────────────────────────────────────────────

const DURATION_OPTIONS = [
  { value: 15,  label: "15 minutes",  hint: "Ultra sprint" },
  { value: 30,  label: "30 minutes",  hint: "Quick sprint" },
  { value: 60,  label: "1 hour",      hint: "Standard quick" },
  { value: 120, label: "2 hours",     hint: "Extended quick" },
  { value: 240, label: "4 hours",     hint: "Half-day sprint" },
];

const SUBMISSION_OPTIONS = [
  { value: "URL",  label: "Public URL",  icon: "link",        hint: "Instagram story, YouTube video, social post…" },
  { value: "FILE", label: "File Upload", icon: "upload_file", hint: "Screenshot, document, image…" },
  { value: "FORM", label: "In-App Form", icon: "quiz",        hint: "Answer questions inside the app" },
];

const EMPTY_FORM = {
  title:            "",
  description:      "",
  points_reward:    "50",
  xp_reward:        "75",
  submission_type:  "URL" as "URL" | "FILE" | "FORM",
  duration_minutes: 30,
  max_capacity:     "",
};

// ─── Helpers ─────────────────────────────────────────────────────

function formatDuration(minutes: number): string {
  if (minutes < 60)  return `${minutes} min`;
  if (minutes === 60) return "1 hr";
  return `${(minutes / 60).toFixed(1)}h`;
}

function formatCountdown(totalSeconds: number): { text: string; urgent: boolean } {
  if (totalSeconds <= 0) return { text: "Expired", urgent: true };
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const urgent = totalSeconds < 600;
  if (h > 0) return { text: `${h}h ${m}m`, urgent };
  if (m > 0) return { text: `${m}m ${s}s`, urgent };
  return { text: `${s}s`, urgent: true };
}

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    day: "numeric", month: "short", year: "numeric",
    hour: "2-digit", minute: "2-digit",
  });
}

// ─── Live Countdown (minimal) ─────────────────────────────────────

function InlineCountdown({ expiresAt }: { expiresAt: string }) {
  const compute = () => Math.max(0, Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000));
  const [secs, setSecs] = useState(compute);

  useEffect(() => {
    setSecs(compute());
    const id = setInterval(() => setSecs(compute()), 1000);
    return () => clearInterval(id);
  }, [expiresAt]);

  const { text, urgent } = formatCountdown(secs);
  return (
    <span className={`font-mono font-black tabular-nums ${urgent ? "text-rose-400" : "text-primary"}`}>
      {text}
    </span>
  );
}

// ─── Quick Task Row ───────────────────────────────────────────────

function QuickTaskRow({ task }: { task: QuickTask }) {
  const expired = task.is_expired || task.seconds_remaining <= 0;

  return (
    <div className={`flex flex-col lg:flex-row lg:items-center gap-4 p-5 rounded-2xl border transition-colors ${
      expired ? "bg-[#0e0e0e] border-[#1a1a1a] opacity-60" : "bg-[#121212] border-[#222] hover:border-primary/20"
    }`}>
      {/* Status dot */}
      <div className="flex-shrink-0">
        <span className={`w-2.5 h-2.5 rounded-full block ${
          expired ? "bg-slate-700" : "bg-primary animate-pulse"
        }`} />
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap mb-0.5">
          <p className="font-bold text-white text-sm truncate">{task.title}</p>
          <span className="text-[10px] font-label font-bold text-primary border border-primary/20 bg-primary/5 px-2 py-0.5 rounded-full">
            ⚡ {formatDuration(task.duration_minutes)}
          </span>
        </div>
        {task.description && (
          <p className="text-slate-500 text-xs truncate max-w-md mb-1">{task.description}</p>
        )}
        <p className="text-slate-600 text-[11px]">Launched {formatDateTime(task.created_at)}</p>
      </div>

      {/* Stats */}
      <div className="flex items-center gap-4 flex-shrink-0 text-xs">
        <div className="text-center">
          <p className="font-black text-white text-base">{task.enrollment_count}</p>
          <p className="text-slate-600 uppercase tracking-widest font-label text-[10px]">Enrolled</p>
        </div>
        {task.submission_count !== undefined && (
          <div className="text-center">
            <p className="font-black text-primary text-base">{task.submission_count}</p>
            <p className="text-slate-600 uppercase tracking-widest font-label text-[10px]">Submitted</p>
          </div>
        )}
        <div className="text-center">
          <p className="font-black text-primary text-base">{task.points_reward}</p>
          <p className="text-slate-600 uppercase tracking-widest font-label text-[10px]">PTS</p>
        </div>
        <div className="text-center">
          <p className="font-black text-primary/70 text-base">{task.xp_reward}</p>
          <p className="text-slate-600 uppercase tracking-widest font-label text-[10px]">XP</p>
        </div>
      </div>

      {/* Countdown / status */}
      <div className="flex-shrink-0 min-w-[90px] text-right">
        {expired ? (
          <span className="text-slate-600 text-xs font-bold uppercase tracking-widest">Expired</span>
        ) : (
          <div>
            <p className="text-[10px] text-slate-600 uppercase tracking-widest font-label mb-0.5">Ends in</p>
            <InlineCountdown expiresAt={task.quick_expires_at} />
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Create Modal ─────────────────────────────────────────────────

function CreateQuickTaskModal({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [success, setSuccess] = useState<{
    task_id: string; expires_at: string; duration_minutes: number;
    points_reward: number; xp_reward: number;
  } | null>(null);

  const createMutation = useCreateQuickTask();

  const set = (field: string, value: string | number) =>
    setForm((f) => ({ ...f, [field]: value }));

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (!form.title.trim())                        e.title          = "Title is required.";
    if (!form.points_reward || Number(form.points_reward) < 0) e.points_reward  = "Must be 0 or more.";
    if (!form.xp_reward     || Number(form.xp_reward)     < 0) e.xp_reward      = "Must be 0 or more.";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    try {
      const result = await createMutation.mutateAsync({
        title:            form.title,
        description:      form.description || undefined,
        points_reward:    Number(form.points_reward),
        xp_reward:        Number(form.xp_reward),
        submission_type:  form.submission_type,
        duration_minutes: form.duration_minutes,
        max_capacity:     form.max_capacity ? Number(form.max_capacity) : null,
      });
      setSuccess(result);
    } catch (err) {
      setErrors({ _global: err instanceof Error ? err.message : "Failed to create task." });
    }
  };

  const selectedDur = DURATION_OPTIONS.find((d) => d.value === form.duration_minutes)!;
  const expiresApprox = new Date(Date.now() + form.duration_minutes * 60 * 1000);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-[#111] border border-[#2a2a2a] rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-8 py-6 border-b border-[#222]">
          <div>
            <h3 className="font-headline text-xl font-black flex items-center gap-2">
              <span className="material-symbols-outlined text-primary">flash_on</span>
              Launch Quick Task
            </h3>
            <p className="text-slate-500 text-sm mt-0.5">Goes live immediately — all students notified.</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg bg-[#1a1a1a] flex items-center justify-center text-slate-400 hover:text-white transition-colors">
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        {/* Success state */}
        {success ? (
          <div className="px-8 py-8 flex flex-col items-center text-center gap-5">
            <div className="w-16 h-16 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center">
              <span className="material-symbols-outlined text-primary text-3xl">flash_on</span>
            </div>
            <div>
              <h3 className="font-headline text-2xl font-black text-white mb-1">Task is Live! ⚡</h3>
              <p className="text-slate-400 text-sm">All students have been notified.</p>
            </div>
            <div className="w-full space-y-2 text-left">
              {[
                { label: "Points Reward", value: `${success.points_reward} pts` },
                { label: "XP Reward",     value: `${success.xp_reward} XP`     },
                { label: "Duration",      value: formatDuration(success.duration_minutes) },
                { label: "Expires At",    value: formatDateTime(success.expires_at) },
              ].map((row) => (
                <div key={row.label} className="flex justify-between text-sm py-2 border-b border-[#222]">
                  <span className="text-slate-500">{row.label}</span>
                  <span className="text-white font-bold">{row.value}</span>
                </div>
              ))}
            </div>
            <button
              onClick={onClose}
              className="w-full bg-primary text-black font-bold py-3 rounded-xl hover:brightness-110 transition-all"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="px-8 py-6 space-y-5 overflow-y-auto max-h-[76vh]">
            {errors._global && (
              <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm">
                <span className="material-symbols-outlined text-base">error</span>
                {errors._global}
              </div>
            )}

            {/* Title */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Task Title *</label>
              <input
                id="qt-title"
                type="text"
                value={form.title}
                onChange={(e) => set("title", e.target.value)}
                placeholder="e.g. Post a story about Grove Growth on Instagram"
                className={`w-full bg-[#0d0d0d] border rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all ${errors.title ? "border-rose-500/60" : "border-[#2a2a2a]"}`}
              />
              {errors.title && <p className="text-rose-400 text-xs mt-1">{errors.title}</p>}
            </div>

            {/* Description */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Instructions <span className="normal-case tracking-normal text-slate-600">(optional)</span></label>
              <textarea
                id="qt-desc"
                rows={3}
                value={form.description}
                onChange={(e) => set("description", e.target.value)}
                placeholder="Describe what students need to do, include any specific requirements…"
                className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 outline-none resize-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
              />
            </div>

            {/* Duration */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Time Window *</label>
              <div className="grid grid-cols-5 gap-2">
                {DURATION_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    id={`qt-dur-${opt.value}`}
                    onClick={() => set("duration_minutes", opt.value)}
                    className={`flex flex-col items-center gap-1 p-3 rounded-xl border text-center transition-all ${
                      form.duration_minutes === opt.value
                        ? "border-primary/60 bg-primary/10 text-primary"
                        : "border-[#2a2a2a] bg-[#0d0d0d] text-slate-400 hover:border-[#444]"
                    }`}
                  >
                    <span className="font-black text-sm">{opt.value < 60 ? `${opt.value}m` : `${opt.value / 60}h`}</span>
                    <span className="text-[9px] font-label uppercase tracking-widest opacity-60">{opt.hint}</span>
                  </button>
                ))}
              </div>
              <p className="text-slate-600 text-xs mt-2">
                Task expires at approximately <span className="text-slate-400">{expiresApprox.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}</span>
              </p>
            </div>

            {/* Rewards */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Points *</label>
                <input
                  id="qt-pts"
                  type="number"
                  min="0"
                  value={form.points_reward}
                  onChange={(e) => set("points_reward", e.target.value)}
                  placeholder="50"
                  className={`w-full bg-[#0d0d0d] border rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all ${errors.points_reward ? "border-rose-500/60" : "border-[#2a2a2a]"}`}
                />
                {errors.points_reward && <p className="text-rose-400 text-xs mt-1">{errors.points_reward}</p>}
              </div>
              <div>
                <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">XP *</label>
                <input
                  id="qt-xp"
                  type="number"
                  min="0"
                  value={form.xp_reward}
                  onChange={(e) => set("xp_reward", e.target.value)}
                  placeholder="75"
                  className={`w-full bg-[#0d0d0d] border rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all ${errors.xp_reward ? "border-rose-500/60" : "border-[#2a2a2a]"}`}
                />
                {errors.xp_reward && <p className="text-rose-400 text-xs mt-1">{errors.xp_reward}</p>}
              </div>
            </div>

            {/* Submission type */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Submission Type *</label>
              <div className="grid grid-cols-3 gap-3">
                {SUBMISSION_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    id={`qt-sub-${opt.value.toLowerCase()}`}
                    onClick={() => set("submission_type", opt.value)}
                    className={`flex flex-col items-start gap-1.5 p-4 rounded-xl border text-left transition-all ${
                      form.submission_type === opt.value
                        ? "border-primary/60 bg-primary/10 text-primary"
                        : "border-[#2a2a2a] bg-[#0d0d0d] text-slate-400 hover:border-[#444]"
                    }`}
                  >
                    <span className="material-symbols-outlined text-lg">{opt.icon}</span>
                    <span className="font-bold text-xs">{opt.label}</span>
                    <span className="text-[10px] opacity-60 leading-snug">{opt.hint}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Max capacity */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
                Max Participants <span className="normal-case tracking-normal text-slate-600">(leave blank for unlimited)</span>
              </label>
              <input
                id="qt-cap"
                type="number"
                min="1"
                value={form.max_capacity}
                onChange={(e) => set("max_capacity", e.target.value)}
                placeholder="Unlimited"
                className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
              />
            </div>

            {/* Preview */}
            <div className="p-4 rounded-2xl bg-primary/5 border border-primary/15">
              <p className="text-[10px] font-label font-bold uppercase tracking-widest text-primary mb-3">Preview</p>
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-primary text-2xl">flash_on</span>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-white text-sm truncate">{form.title || "Task Title"}</p>
                  <p className="text-slate-500 text-xs">
                    {selectedDur.label} · {form.points_reward || 0} pts · {form.xp_reward || 0} XP
                    {form.max_capacity ? ` · Max ${form.max_capacity}` : " · Unlimited"}
                  </p>
                </div>
              </div>
            </div>

            {/* Warning */}
            <div className="flex items-start gap-2 p-4 bg-amber-500/5 border border-amber-500/15 rounded-xl text-amber-400/80 text-xs">
              <span className="material-symbols-outlined text-[16px] flex-shrink-0 mt-0.5">warning_amber</span>
              <span>Once created, the task goes <strong>live immediately</strong> and all active students are notified. This cannot be undone.</span>
            </div>

            {/* Submit */}
            <div className="flex gap-3 pt-2 border-t border-[#222]">
              <button
                type="submit"
                id="launch-quick-task-btn"
                disabled={createMutation.isPending}
                className="flex-1 flex items-center justify-center gap-2 bg-primary text-black font-bold px-6 py-3.5 rounded-xl hover:brightness-110 transition-all shadow-[0_0_20px_rgba(204,255,0,0.2)] disabled:opacity-60"
              >
                {createMutation.isPending
                  ? <span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  : <span className="material-symbols-outlined text-[18px]">flash_on</span>
                }
                {createMutation.isPending ? "Launching…" : "Launch Now ⚡"}
              </button>
              <button type="button" onClick={onClose} className="px-6 py-3.5 rounded-xl border border-[#2a2a2a] text-slate-400 hover:text-white font-medium text-sm transition-all">
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────

export default function AdminQuickTasksPage() {
  const { data: allTasks = [], isLoading, isRefetching } = useAdminQuickTasks();
  const expireMutation = useExpireQuickTasks();
  const [showModal, setShowModal] = useState(false);
  const [tab, setTab] = useState<"live" | "all">("live");

  const liveTasks    = allTasks.filter((t) => !t.is_expired && t.seconds_remaining > 0);
  const expiredTasks = allTasks.filter((t) => t.is_expired  || t.seconds_remaining <= 0);

  const displayed = tab === "live" ? liveTasks : allTasks;

  const totalPts  = liveTasks.reduce((a, t) => a + t.points_reward, 0);
  const totalXP   = liveTasks.reduce((a, t) => a + t.xp_reward, 0);
  const totalEnrl = liveTasks.reduce((a, t) => a + t.enrollment_count, 0);

  return (
    <main className="min-h-screen min-w-0">
      {/* ── Header ── */}
      <header className="p-8 lg:p-12">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div>
            <span className="font-label text-xs uppercase tracking-[0.3em] text-primary mb-2 block">Admin Panel</span>
            <h2 className="text-3xl lg:text-4xl font-extrabold text-white tracking-tight flex items-center gap-3">
              <span className="material-symbols-outlined text-primary text-4xl">flash_on</span>
              Quick Tasks
            </h2>
            <p className="text-slate-400 mt-1 text-lg">Create short-duration sprint tasks that go live immediately.</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              id="expire-tasks-btn"
              onClick={() => expireMutation.mutate()}
              disabled={expireMutation.isPending}
              className="flex items-center gap-2 px-5 py-3 rounded-xl border border-[#2a2a2a] text-slate-400 hover:text-white font-medium text-sm transition-all disabled:opacity-50"
            >
              {expireMutation.isPending
                ? <span className="w-4 h-4 border border-slate-400 border-t-transparent rounded-full animate-spin" />
                : <span className="material-symbols-outlined text-[18px]">timer_off</span>
              }
              Close Expired
            </button>
            <button
              id="launch-quick-task-modal-btn"
              onClick={() => setShowModal(true)}
              className="flex items-center gap-2 bg-primary text-black px-6 py-3 rounded-xl font-bold hover:brightness-110 transition-all shadow-[0_0_20px_rgba(204,255,0,0.2)] whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-[20px]">flash_on</span>
              Launch Quick Task
            </button>
          </div>
        </div>

        {/* Stats line */}
        <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: "Live Now",   value: liveTasks.length,    icon: "bolt",        color: "text-primary" },
            { label: "Enrolled",   value: totalEnrl,           icon: "group",       color: "text-sky-400" },
            { label: "Pts Avail",  value: `${totalPts}`,       icon: "database",    color: "text-primary" },
            { label: "XP Avail",   value: `${totalXP}`,        icon: "military_tech", color: "text-primary/70" },
          ].map((s) => (
            <div key={s.label} className="bg-[#121212] border border-[#222] rounded-2xl p-5 flex items-center gap-4">
              <span className={`material-symbols-outlined text-2xl ${s.color}`}>{s.icon}</span>
              <div>
                <p className="font-headline text-2xl font-black">{s.value}</p>
                <p className="font-label text-[10px] uppercase tracking-widest text-slate-500">{s.label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Tabs */}
        <div className="mt-6 flex items-center gap-1 bg-[#141414] border border-[#222] rounded-xl p-1 w-fit">
          {([
            ["live", "bolt",       `Live (${liveTasks.length})`],
            ["all",  "history",    `All (${allTasks.length})`],
          ] as const).map(([t, icon, label]) => (
            <button
              key={t}
              id={`qt-tab-${t}`}
              onClick={() => setTab(t)}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-lg font-label font-bold text-xs uppercase tracking-widest transition-all ${
                tab === t ? "bg-primary text-black shadow-sm" : "text-slate-500 hover:text-white"
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">{icon}</span>
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* ── Task List ── */}
      <section className="px-8 lg:px-12 pb-12">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-20 gap-3">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-slate-600 text-sm">Loading quick tasks…</p>
          </div>
        ) : displayed.length === 0 ? (
          <div className="text-center py-20">
            <span className="material-symbols-outlined text-4xl text-slate-700 mb-3 block">flash_off</span>
            <p className="text-slate-500 text-sm">
              {tab === "live" ? "No live quick tasks right now. Launch one above!" : "No quick tasks created yet."}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {isRefetching && (
              <div className="flex items-center gap-2 text-slate-600 text-xs mb-2">
                <span className="w-3 h-3 border border-slate-600 border-t-transparent rounded-full animate-spin" />
                Refreshing…
              </div>
            )}
            {displayed.map((task) => (
              <QuickTaskRow key={task.id} task={task} />
            ))}
          </div>
        )}
      </section>

      {/* ── Modal ── */}
      {showModal && <CreateQuickTaskModal onClose={() => setShowModal(false)} />}
    </main>
  );
}
