"use client";

import { use, useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCampaignById,
  useMyApplicationForCampaign,
  useSubmitApplication,
  useUploadResume,
  useProgramLeaderboard,
  useProgramSessions,
  useTasks,
} from "@/hooks/useSupabase";
import { useAuthStore } from "@/lib/authStore";
import { deriveSessionStatus } from "@/lib/api/sessions";
import type { Task } from "@/types/api";
import type { ProgramLeaderboardEntry } from "@/lib/api/rpc";

// ── Tab Config ───────────────────────────────────────────────────────────────

type Tab = "overview" | "tasks" | "sessions" | "leaderboard";

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "overview",     label: "Overview",    icon: "info" },
  { id: "tasks",        label: "Tasks",       icon: "task_alt" },
  { id: "sessions",     label: "Sessions",    icon: "videocam" },
  { id: "leaderboard",  label: "Leaderboard", icon: "leaderboard" },
];

// ── Helpers ──────────────────────────────────────────────────────────────────

const APP_STATUS = {
  PENDING: {
    label: "Application Under Review",
    sub: "Your application has been submitted. We'll notify you once a decision is made.",
    icon: "hourglass_top",
    card: "bg-amber-500/10 border-amber-500/20 text-amber-400",
  },
  SELECTED: {
    label: "You've Been Selected! 🎉",
    sub: "Congratulations! You now have full access to this program's tasks and sessions.",
    icon: "workspace_premium",
    card: "bg-emerald-500/10 border-emerald-500/20 text-emerald-400",
  },
  REJECTED: {
    label: "Application Not Selected",
    sub: "Thank you for applying. Unfortunately you were not selected for this program.",
    icon: "do_not_disturb",
    card: "bg-rose-500/10 border-rose-500/20 text-rose-400",
  },
};

function formatDate(s: string | null | undefined) {
  if (!s) return null;
  return new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// ── Application Form ─────────────────────────────────────────────────────────

interface FormState {
  instagram_profile: string;
  instagram_followers: string;
  linkedin_profile: string;
  linkedin_followers: string;
  portfolio_url: string;
  motivation: string;
  previous_experience: string;
  resume_file: File | null;
}

function ApplicationForm({ campaignId, onSuccess }: { campaignId: string; onSuccess: () => void }) {
  const submitMut    = useSubmitApplication();
  const uploadResume = useUploadResume();

  const [form, setForm] = useState<FormState>({
    instagram_profile: "",
    instagram_followers: "",
    linkedin_profile: "",
    linkedin_followers: "",
    portfolio_url: "",
    motivation: "",
    previous_experience: "",
    resume_file: null,
  });
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  function set(field: keyof FormState, value: string | File | null) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!form.motivation.trim()) {
      setError("Please write your motivation.");
      return;
    }

    try {
      let resume_url: string | undefined;

      if (form.resume_file) {
        setUploading(true);
        resume_url = await uploadResume.mutateAsync({
          campaignId,
          file: form.resume_file,
        });
        setUploading(false);
      }

      await submitMut.mutateAsync({
        campaign_id: campaignId,
        instagram_profile: form.instagram_profile.trim() || undefined,
        instagram_followers: form.instagram_followers ? parseInt(form.instagram_followers) : undefined,
        linkedin_profile: form.linkedin_profile.trim() || undefined,
        linkedin_followers: form.linkedin_followers ? parseInt(form.linkedin_followers) : undefined,
        portfolio_url: form.portfolio_url.trim() || undefined,
        motivation: form.motivation.trim(),
        previous_experience: form.previous_experience.trim() || undefined,
        resume_url,
      });

      onSuccess();
    } catch (err: any) {
      setUploading(false);
      setError(err?.message ?? "Failed to submit application. Please try again.");
    }
  }

  const isLoading = submitMut.isPending || uploading;

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Social Presence */}
      <div className="bg-[#141414] border border-[#222222] rounded-2xl p-6">
        <h3 className="font-label text-[10px] uppercase tracking-widest text-slate-500 mb-4">Social Presence</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="font-label text-xs text-slate-400 mb-1.5 block">Instagram Username</label>
            <input
              value={form.instagram_profile}
              onChange={(e) => set("instagram_profile", e.target.value)}
              placeholder="@yourhandle"
              className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all"
            />
          </div>
          <div>
            <label className="font-label text-xs text-slate-400 mb-1.5 block">Instagram Followers</label>
            <input
              type="number"
              value={form.instagram_followers}
              onChange={(e) => set("instagram_followers", e.target.value)}
              placeholder="e.g. 5000"
              className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all"
            />
          </div>
          <div>
            <label className="font-label text-xs text-slate-400 mb-1.5 block">LinkedIn Profile URL</label>
            <input
              value={form.linkedin_profile}
              onChange={(e) => set("linkedin_profile", e.target.value)}
              placeholder="https://linkedin.com/in/..."
              className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all"
            />
          </div>
          <div>
            <label className="font-label text-xs text-slate-400 mb-1.5 block">LinkedIn Connections</label>
            <input
              type="number"
              value={form.linkedin_followers}
              onChange={(e) => set("linkedin_followers", e.target.value)}
              placeholder="e.g. 500"
              className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all"
            />
          </div>
        </div>
      </div>

      {/* Portfolio + Resume */}
      <div className="bg-[#141414] border border-[#222222] rounded-2xl p-6">
        <h3 className="font-label text-[10px] uppercase tracking-widest text-slate-500 mb-4">Portfolio &amp; Resume</h3>
        <div className="space-y-4">
          <div>
            <label className="font-label text-xs text-slate-400 mb-1.5 block">Portfolio URL</label>
            <input
              value={form.portfolio_url}
              onChange={(e) => set("portfolio_url", e.target.value)}
              placeholder="https://yourportfolio.com"
              className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all"
            />
          </div>
          <div>
            <label className="font-label text-xs text-slate-400 mb-1.5 block">Resume (PDF / DOCX) — optional</label>
            <div className="relative">
              <input
                type="file"
                accept=".pdf,.doc,.docx"
                onChange={(e) => set("resume_file", e.target.files?.[0] ?? null)}
                className="hidden"
                id="resume-upload"
              />
              <label
                htmlFor="resume-upload"
                className="flex items-center gap-3 w-full bg-[#0a0a0a] border border-dashed border-[#333333] rounded-xl px-4 py-3 text-sm text-slate-400 cursor-pointer hover:border-primary/50 hover:text-primary transition-all"
              >
                <span className="material-symbols-outlined text-[18px]">description</span>
                {form.resume_file ? form.resume_file.name : "Click to upload resume"}
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Motivation */}
      <div className="bg-[#141414] border border-[#222222] rounded-2xl p-6">
        <h3 className="font-label text-[10px] uppercase tracking-widest text-slate-500 mb-4">Your Application *</h3>
        <div className="space-y-4">
          <div>
            <label className="font-label text-xs text-slate-400 mb-1.5 block">Why do you want to join this program?</label>
            <textarea
              value={form.motivation}
              onChange={(e) => set("motivation", e.target.value)}
              rows={5}
              required
              placeholder="Tell us about yourself, why you're passionate about this brand, and what makes you a great ambassador..."
              className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all resize-none"
            />
            <p className="text-slate-600 text-xs mt-1 text-right">{form.motivation.length} chars</p>
          </div>
          <div>
            <label className="font-label text-xs text-slate-400 mb-1.5 block">Previous ambassador / brand experience — optional</label>
            <textarea
              value={form.previous_experience}
              onChange={(e) => set("previous_experience", e.target.value)}
              rows={3}
              placeholder="List any past collaborations, brand deals, or campus ambassador roles..."
              className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all resize-none"
            />
          </div>
        </div>
      </div>

      {error && (
        <p className="text-rose-400 text-sm bg-rose-500/5 border border-rose-500/10 rounded-xl px-4 py-3">{error}</p>
      )}

      <button
        type="submit"
        disabled={isLoading}
        className="w-full py-4 rounded-xl bg-primary text-black font-bold uppercase tracking-tight hover:brightness-110 transition-all shadow-[0_0_20px_rgba(204,255,0,0.15)] flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {isLoading ? (
          <>
            <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
            {uploading ? "Uploading resume..." : "Submitting..."}
          </>
        ) : (
          <>
            <span className="material-symbols-outlined">send</span>
            Submit Application
          </>
        )}
      </button>
    </form>
  );
}

// ── TaskCard (reused from tasks page) ────────────────────────────────────────

const SUBMISSION_LABELS: Record<string, { label: string; icon: string }> = {
  FILE: { label: "File Upload", icon: "upload_file" },
  URL:  { label: "Public URL",  icon: "link" },
  FORM: { label: "In-App Form", icon: "quiz" },
};

function TaskCard({ task }: { task: Task }) {
  const sub = SUBMISSION_LABELS[task.submission_type] ?? { label: task.submission_type, icon: "description" };
  const enrolled = task.enrollment_count ?? 0;
  const maxCap   = task.max_capacity ?? 0;
  const capacityPct = maxCap > 0 ? (enrolled / maxCap) * 100 : 0;

  const dl = task.deadline ? new Date(task.deadline) : null;
  const now = new Date();
  const diff = dl ? Math.ceil((dl.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)) : null;
  const dlText = dl ? dl.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "No deadline";
  const dlColor = diff === null ? "text-slate-500" : diff < 0 ? "text-slate-500" : diff <= 7 ? "text-rose-400" : diff <= 30 ? "text-amber-400" : "text-primary";
  const dlNote  = diff === null ? "Open" : diff < 0 ? "Finished" : `${diff}d Left`;

  const STATUS_PILL: Record<string, string> = {
    ACTIVE:    "bg-primary/10 text-primary border border-primary/20",
    COMPLETED: "bg-white/5 text-slate-500 border border-white/5",
    ARCHIVED:  "bg-white/5 text-slate-500 border border-white/5",
    DRAFT:     "bg-orange-500/10 text-orange-500 border border-orange-500/20",
  };

  return (
    <Link
      href={`/student/tasks/${task.id}`}
      className="flex flex-col bg-white/[0.02] border border-white/5 rounded-xl p-4 active:scale-[0.99] transition-all hover:bg-white/[0.04] hover:border-white/10 group h-full"
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className={`flex-shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase whitespace-nowrap ${STATUS_PILL[task.status] ?? STATUS_PILL.DRAFT}`}>
          {task.status}
        </span>
        <span className={`text-[10px] font-bold uppercase tracking-wider ${dlColor}`}>{dlNote}</span>
      </div>

      <h4 className="text-white font-bold text-base leading-tight mb-1.5 group-hover:text-primary transition-colors">{task.title}</h4>
      {task.description && (
        <p className="text-slate-500 text-xs line-clamp-2 mb-4 leading-relaxed">{task.description}</p>
      )}

      <div className="mt-auto border-t border-white/5 pt-3 flex flex-wrap items-center justify-between gap-2">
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
        <div className="mt-3">
          <div className="flex justify-between text-[10px] font-bold mb-1">
            <span className="text-slate-500">Capacity</span>
            <span className="text-slate-400">{enrolled}/{maxCap}</span>
          </div>
          <div className="h-1 w-full bg-white/5 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${Math.min(capacityPct, 100)}%`, backgroundColor: capacityPct >= 100 ? "#94a3b8" : "#ccff00" }}
            />
          </div>
        </div>
      )}
    </Link>
  );
}

// ── Session Card (lightweight, reused from sessions page) ────────────────────

const SESSION_CATEGORY_ICONS: Record<string, string> = {
  "Orientation": "school", "Workshop": "build", "Q&A / Doubt Clearing": "help",
  "Success Story": "star", "Program Briefing": "description", "Webinar": "live_tv",
  "Networking": "hub", "Other": "videocam",
};

const SESSION_STATUS_CONFIG: Record<string, { label: string; pill: string; dot?: string }> = {
  UPCOMING:  { label: "Upcoming",  pill: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  LIVE:      { label: "Live Now",  pill: "bg-primary/10 text-primary border-primary/20", dot: "bg-primary" },
  COMPLETED: { label: "Completed", pill: "bg-white/5 text-slate-500 border-white/5" },
  CANCELLED: { label: "Cancelled", pill: "bg-rose-500/10 text-rose-400 border-rose-500/20" },
};

function ProgramSessionCard({ session }: { session: any }) {
  const status = deriveSessionStatus(session);
  const cfg = SESSION_STATUS_CONFIG[status] ?? SESSION_STATUS_CONFIG.UPCOMING;
  const isLive = status === "LIVE";
  const icon = SESSION_CATEGORY_ICONS[session.category ?? ""] ?? "videocam";
  const start = new Date(session.start_time);
  const dateStr = start.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const timeStr = start.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

  return (
    <Link
      href={`/student/sessions/${session.id}`}
      className={`group relative flex flex-col bg-[#141414] border rounded-2xl overflow-hidden hover:border-primary/30 hover:shadow-[0_0_20px_rgba(204,255,0,0.08)] transition-all duration-300 active:scale-[0.99] ${isLive ? "border-primary/20 shadow-[0_0_16px_rgba(204,255,0,0.1)]" : "border-white/5"}`}
    >
      {isLive && <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-primary to-transparent" />}
      <div className={`w-full h-20 flex items-center justify-center ${isLive ? "bg-primary/5" : "bg-white/[0.02]"}`}>
        <span className={`material-symbols-outlined text-4xl ${isLive ? "text-primary/40" : "text-slate-700"}`}>{icon}</span>
      </div>
      <div className="flex flex-col flex-1 p-4">
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase border ${cfg.pill}`}>
            {cfg.dot && <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot} ${isLive ? "animate-pulse" : ""}`} />}
            {cfg.label}
          </span>
        </div>
        <h3 className={`font-bold text-base leading-tight mb-3 transition-colors group-hover:text-primary ${isLive ? "text-primary" : "text-white"}`}>
          {session.title}
        </h3>
        <div className="mt-auto border-t border-white/5 pt-3 space-y-1">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <span className="material-symbols-outlined text-[13px]">calendar_month</span>
            <span>{dateStr}</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <span className="material-symbols-outlined text-[13px]">schedule</span>
            <span>{timeStr}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}

// ── Program Leaderboard Tab ──────────────────────────────────────────────────

const PODIUM_CONFIG = [
  { order: "order-2 md:order-1", size: "w-20 h-20", borderColor: "border-slate-500/30", badgeBg: "bg-slate-500", badgeText: "2ND", ptsStyle: "bg-slate-500/10 text-slate-300 border border-slate-500/20", glow: "" },
  { order: "order-1 md:order-2", size: "w-28 h-28", borderColor: "border-primary",       badgeBg: "bg-primary",     badgeText: "★",   ptsStyle: "bg-primary text-black", glow: "border-2 border-primary shadow-[0_0_50px_rgba(204,255,0,0.15)] mb-4" },
  { order: "order-3",            size: "w-20 h-20", borderColor: "border-[#cd7f32]/30",  badgeBg: "bg-[#cd7f32]",   badgeText: "3RD", ptsStyle: "bg-[#cd7f32]/10 text-[#cd7f32] border border-[#cd7f32]/20", glow: "" },
];

function ProgramLeaderboardTab({ campaignId, currentUserId }: { campaignId: string; currentUserId: string | null }) {
  const { data: entries = [], isLoading } = useProgramLeaderboard(campaignId);
  const top3 = entries.slice(0, 3);
  const rest  = entries.slice(3);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (entries.length === 0) {
    return (
      <div className="bg-[#141414] border border-white/5 rounded-2xl p-12 text-center flex flex-col items-center">
        <span className="material-symbols-outlined text-5xl text-slate-600 mb-4">leaderboard</span>
        <h3 className="font-bold text-white mb-1">No Rankings Yet</h3>
        <p className="text-slate-500 text-sm">Complete program tasks to appear on the leaderboard!</p>
      </div>
    );
  }

  return (
    <div className="space-y-10">
      {/* Podium */}
      {top3.length >= 3 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          {[top3[1], top3[0], top3[2]].map((entry, idx) => {
            const p = PODIUM_CONFIG[idx];
            const isYou = entry.user_id === currentUserId;
            return (
              <div
                key={entry.user_id}
                className={`${p.order} bg-[#141414] rounded-2xl p-5 border ${p.glow || "border-[#222222]/30"} flex flex-col items-center justify-center text-center relative overflow-hidden ${isYou ? "ring-2 ring-primary/40" : ""}`}
              >
                <div className={`${p.size} rounded-full border-4 ${p.borderColor} p-1 mb-4 relative flex-shrink-0`}>
                  <div className="w-full h-full rounded-full bg-[#222222] flex items-center justify-center overflow-hidden">
                    <img
                      src={entry.avatar_url || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(entry.full_name)}`}
                      alt="Avatar"
                      className="w-full h-full object-cover"
                      onError={(e) => { e.currentTarget.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(entry.full_name)}`; }}
                    />
                  </div>
                  <div className={`absolute -bottom-1 -right-1 ${p.badgeBg} ${entry.rank === 1 ? "text-black w-8 h-8 border-4 border-[#141414]" : "text-white w-6 h-6 border-2 border-[#141414]"} rounded-full flex items-center justify-center shadow`}>
                    <span className={entry.rank === 1 ? "material-symbols-outlined text-sm" : "text-[9px] font-black italic"}>
                      {entry.rank === 1 ? "star" : p.badgeText}
                    </span>
                  </div>
                </div>
                <h3 className="font-bold text-base tracking-tight truncate max-w-full px-2">
                  {entry.full_name.toUpperCase()}
                </h3>
                {entry.college_name && (
                  <p className="text-[0.6rem] text-slate-500 uppercase tracking-widest mb-3 truncate max-w-full px-2">{entry.college_name}</p>
                )}
                <div className={`${p.ptsStyle} px-4 py-1.5 rounded-xl font-black text-sm`}>
                  {Number(entry.program_xp).toLocaleString()} XP
                </div>
                {isYou && <span className="mt-2 text-[0.5rem] bg-primary text-black font-black px-2 py-0.5 rounded uppercase tracking-widest">YOU</span>}
              </div>
            );
          })}
        </div>
      )}

      {/* Rest */}
      {rest.length > 0 && (
        <div className="bg-[#0c0c0c] rounded-2xl border border-[#222222]/30 overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#222222]/30">
                <th className="py-4 px-5 text-[0.65rem] font-bold font-label tracking-widest text-slate-500 uppercase">Rank</th>
                <th className="py-4 px-5 text-[0.65rem] font-bold font-label tracking-widest text-slate-500 uppercase">Student</th>
                <th className="py-4 px-5 text-[0.65rem] font-bold font-label tracking-widest text-slate-500 uppercase hidden md:table-cell">Tasks Done</th>
                <th className="py-4 px-5 text-[0.65rem] font-bold font-label tracking-widest text-slate-500 uppercase text-right">Program XP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#222222]/10">
              {rest.map((r) => {
                const isYou = r.user_id === currentUserId;
                return (
                  <tr key={r.user_id} className={`group hover:bg-[#121212]/50 transition-all h-16 ${isYou ? "bg-primary/5 border-l-2 border-l-primary" : ""}`}>
                    <td className="py-3 px-5">
                      <span className={`text-xl font-black italic ${isYou ? "text-primary" : "text-slate-600 group-hover:text-primary"} transition-colors`}>
                        {String(r.rank).padStart(2, "0")}
                      </span>
                    </td>
                    <td className="py-3 px-5">
                      <div className="flex items-center gap-3">
                        <div className={`w-9 h-9 rounded-full ${isYou ? "bg-primary/10 border-primary/30" : "bg-[#1a1a1a] border-[#222222]"} border flex items-center justify-center overflow-hidden flex-shrink-0`}>
                          <img
                            src={r.avatar_url || `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(r.full_name)}`}
                            alt="Avatar"
                            className="w-full h-full object-cover"
                            onError={(e) => { e.currentTarget.src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(r.full_name)}`; }}
                          />
                        </div>
                        <div>
                          <span className={`font-bold text-sm tracking-tight ${isYou ? "text-primary" : "group-hover:text-primary"} transition-colors`}>
                            {r.full_name.toUpperCase()}
                          </span>
                          {isYou && <span className="ml-2 text-[0.45rem] bg-primary text-black font-black px-1.5 py-0.5 rounded uppercase">YOU</span>}
                          {r.college_name && <p className="text-[0.6rem] text-slate-500 uppercase tracking-widest">{r.college_name}</p>}
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-5 hidden md:table-cell">
                      <span className="text-sm font-bold text-slate-400">{Number(r.tasks_done)}</span>
                    </td>
                    <td className="py-3 px-5 text-right">
                      <span className={`text-sm font-black ${isYou ? "text-primary" : "group-hover:text-primary"} transition-colors`}>
                        {Number(r.program_xp).toLocaleString()} XP
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ── Main Page ────────────────────────────────────────────────────────────────

export default function ProgramDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const userId  = useAuthStore((s) => s.userId);

  const { data: campaign, isLoading } = useCampaignById(id);
  const { data: myApp, isLoading: appLoading } = useMyApplicationForCampaign(id);
  const [submitted, setSubmitted] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>("overview");

  // Program content (only fetched once selected)
  const appStatus  = myApp?.status ?? null;
  const isSelected = appStatus === "SELECTED";

  const { data: programTasks  = [] } = useTasks(isSelected ? { campaign_id: id } : undefined);
  const { data: programSessions = [] } = useProgramSessions(isSelected ? id : undefined);

  if (isLoading || appLoading) {
    return (
      <main className="p-6 lg:p-12 pb-24">
        <div className="flex items-center justify-center py-24">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      </main>
    );
  }

  if (!campaign) {
    return (
      <main className="p-6 lg:p-12 pb-24">
        <div className="text-center py-24">
          <p className="text-slate-400">Program not found.</p>
          <Link href="/student/programs" className="text-primary text-sm mt-4 inline-block hover:brightness-125 transition-all">
            ← Back to Programs
          </Link>
        </div>
      </main>
    );
  }

  const application = myApp ?? null;
  const statusInfo  = appStatus ? APP_STATUS[appStatus] : null;
  const hasApplied  = !!application;
  const isOpen      = campaign.campaign_type === "OPEN";

  const deadline  = formatDate(campaign.application_deadline);
  const startDate = formatDate(campaign.start_date);
  const endDate   = formatDate(campaign.end_date);

  // Tabs only shown to selected members
  const visibleTabs = isSelected ? TABS : TABS.filter((t) => t.id === "overview");

  return (
    <main className="pb-24">
      {/* ── Hero Banner ── */}
      <div className="relative w-full h-64 lg:h-80 bg-[#0a0a0a] overflow-hidden">
        {campaign.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={campaign.image_url}
            alt={campaign.title}
            className="absolute inset-0 w-full h-full object-cover opacity-60"
            onError={(e) => ((e.target as HTMLImageElement).style.display = "none")}
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-violet-500/20 via-primary/10 to-transparent" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-black/30 to-transparent" />
        <div className="absolute bottom-0 left-0 p-6 lg:p-12">
          <div className="flex items-center gap-2 mb-3">
            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-violet-500/20 text-violet-400 border border-violet-500/30 flex items-center gap-1">
              <span className="material-symbols-outlined text-[12px]">how_to_reg</span>
              Selective Program
            </span>
            <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
              campaign.status === "ACTIVE" ? "bg-primary/10 text-primary border-primary/20" : "bg-white/5 text-slate-400 border-white/10"
            }`}>
              {campaign.status}
            </span>
            {isSelected && (
              <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                <span className="material-symbols-outlined text-[12px]">workspace_premium</span>
                Member
              </span>
            )}
          </div>
          <h1 className="font-accent text-3xl lg:text-5xl font-black uppercase tracking-tight leading-tight">
            {campaign.title}
          </h1>
          {campaign.brand_name && (
            <p className="text-slate-400 mt-1 font-label text-sm uppercase tracking-widest">{campaign.brand_name}</p>
          )}
        </div>

        <Link
          href="/student/programs"
          className="absolute top-6 left-6 flex items-center gap-2 text-white/60 hover:text-white text-sm transition-colors"
        >
          <span className="material-symbols-outlined text-base">arrow_back</span>
          Programs
        </Link>
      </div>

      {/* ── Tab Bar (only for selected members) ── */}
      {isSelected && (
        <div className="px-6 lg:px-12 pt-6 border-b border-white/5">
          <div className="flex items-center gap-1 overflow-x-auto pb-px">
            {visibleTabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-sm font-bold transition-all whitespace-nowrap flex-shrink-0 border-b-2 ${
                  activeTab === tab.id
                    ? "border-primary text-primary bg-primary/5"
                    : "border-transparent text-slate-500 hover:text-slate-300 hover:bg-white/[0.03]"
                }`}
              >
                <span className="material-symbols-outlined text-[16px]">{tab.icon}</span>
                {tab.label}
                {tab.id === "tasks" && programTasks.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-white/10 text-[9px] font-black">{programTasks.length}</span>
                )}
                {tab.id === "sessions" && programSessions.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-white/10 text-[9px] font-black">{programSessions.length}</span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Tab Content ── */}
      <div className="p-6 lg:p-12 max-w-6xl">

        {/* ══ OVERVIEW TAB ══ */}
        {activeTab === "overview" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

            {/* LEFT: Program Info */}
            <div className="lg:col-span-2 space-y-6">

              {/* Application Status Card */}
              {(hasApplied || submitted) && statusInfo && (
                <div className={`rounded-2xl border p-6 ${statusInfo.card}`}>
                  <div className="flex items-center gap-3 mb-2">
                    <span className="material-symbols-outlined text-2xl">{statusInfo.icon}</span>
                    <h2 className="font-bold text-lg">{statusInfo.label}</h2>
                  </div>
                  <p className="text-sm opacity-80">{statusInfo.sub}</p>
                  {isSelected && (
                    <button
                      onClick={() => setActiveTab("tasks")}
                      className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-black bg-primary px-4 py-2 rounded-xl hover:brightness-110 transition-all"
                    >
                      <span className="material-symbols-outlined text-base">task</span>
                      View Program Tasks
                    </button>
                  )}
                </div>
              )}

              {/* Success notice after just submitting */}
              {submitted && !hasApplied && (
                <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-2xl p-6 flex items-center gap-3">
                  <span className="material-symbols-outlined text-2xl">check_circle</span>
                  <div>
                    <p className="font-bold">Application Submitted!</p>
                    <p className="text-sm opacity-80 mt-1">You'll be notified once the admin reviews your application.</p>
                  </div>
                </div>
              )}

              {/* About */}
              <div className="bg-[#141414] border border-[#222222] rounded-2xl p-6">
                <h2 className="font-accent text-sm uppercase tracking-widest text-slate-400 mb-3">About This Program</h2>
                <p className="text-slate-200 leading-relaxed text-sm">
                  {campaign.description ?? "No description provided."}
                </p>
              </div>

              {/* Eligibility */}
              {campaign.eligibility_criteria && (
                <div className="bg-[#141414] border border-[#222222] rounded-2xl p-6">
                  <h2 className="font-accent text-sm uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-2">
                    <span className="material-symbols-outlined text-[16px]">verified_user</span>
                    Eligibility Criteria
                  </h2>
                  <p className="text-slate-200 leading-relaxed text-sm">{campaign.eligibility_criteria}</p>
                </div>
              )}

              {/* Skills */}
              {campaign.skills && campaign.skills.length > 0 && (
                <div className="bg-[#141414] border border-[#222222] rounded-2xl p-6">
                  <h2 className="font-accent text-sm uppercase tracking-widest text-slate-400 mb-4">Skills You'll Gain</h2>
                  <div className="flex flex-wrap gap-2">
                    {campaign.skills.map((skill) => (
                      <span
                        key={skill}
                        className="px-3 py-1 rounded-full bg-primary/10 text-primary border border-primary/20 text-xs font-bold uppercase tracking-wider"
                      >
                        {skill.replace(/_/g, " ")}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {/* Application Form (only if not applied and campaign is active) */}
              {!hasApplied && !submitted && campaign.campaign_type === "SELECTIVE" && campaign.status === "ACTIVE" && (
                <div className="bg-[#141414] border border-[#222222] rounded-2xl p-6">
                  <h2 className="font-accent text-sm uppercase tracking-widest text-slate-400 mb-6 flex items-center gap-2">
                    <span className="material-symbols-outlined text-[16px]">edit_note</span>
                    Apply for This Program
                  </h2>
                  <ApplicationForm campaignId={id} onSuccess={() => setSubmitted(true)} />
                </div>
              )}
            </div>

            {/* RIGHT: Meta Card */}
            <div className="space-y-4">
              <div className="bg-[#141414] border border-[#222222] rounded-2xl p-5 space-y-5">
                {[
                  deadline    && { icon: "event_upcoming", label: "Apply By",       value: deadline },
                  startDate   && { icon: "play_circle",    label: "Program Starts", value: startDate },
                  endDate     && { icon: "stop_circle",    label: "Program Ends",   value: endDate },
                  campaign.max_participants && { icon: "group", label: "Max Spots", value: `${campaign.max_participants} students` },
                ].filter(Boolean).map((m: any) => (
                  <div key={m.label} className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-[#0a0a0a] border border-[#222222] flex items-center justify-center flex-shrink-0">
                      <span className="material-symbols-outlined text-primary text-sm">{m.icon}</span>
                    </div>
                    <div>
                      <p className="font-label text-[10px] uppercase tracking-widest text-slate-500">{m.label}</p>
                      <p className="text-white text-sm font-bold">{m.value}</p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Timeline */}
              <div className="bg-[#141414] border border-[#222222] rounded-2xl p-5">
                <h3 className="font-label text-[10px] uppercase tracking-widest text-slate-500 mb-4">Timeline</h3>
                <ol className="relative border-l border-[#333333] space-y-4 pl-4">
                  {[
                    { label: "Applications Open",  icon: "how_to_reg",   done: true },
                    { label: "Applications Close", icon: "event_busy",   done: !!(deadline), note: deadline ?? "TBD" },
                    { label: "Results Announced",  icon: "campaign",     done: isSelected, note: isSelected ? "You're selected!" : undefined },
                    { label: "Program Starts",     icon: "rocket_launch",done: false, note: startDate ?? "TBD" },
                  ].map((step) => (
                    <li key={step.label} className="relative">
                      <div className={`absolute -left-[18px] w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                        step.done ? "border-primary bg-primary/20" : "border-[#444] bg-[#0a0a0a]"
                      }`}>
                        <span className={`material-symbols-outlined text-[10px] ${step.done ? "text-primary" : "text-slate-600"}`}>
                          {step.done ? "check" : "radio_button_unchecked"}
                        </span>
                      </div>
                      <p className="text-sm text-slate-300 font-bold">{step.label}</p>
                      {(step as any).note && (
                        <p className="text-xs text-slate-500">{(step as any).note}</p>
                      )}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        )}

        {/* ══ TASKS TAB (SELECTED members only) ══ */}
        {activeTab === "tasks" && isSelected && (
          <div>
            <div className="mb-6">
              <h2 className="font-accent text-xl font-bold uppercase tracking-tight">Program Tasks</h2>
              <p className="text-slate-500 text-sm mt-1">Complete tasks to earn XP and climb the program leaderboard.</p>
            </div>
            {programTasks.length === 0 ? (
              <div className="bg-[#141414] border border-white/5 rounded-2xl p-12 text-center flex flex-col items-center">
                <span className="material-symbols-outlined text-5xl text-slate-600 mb-4">task</span>
                <h3 className="font-bold text-white mb-1">No Tasks Yet</h3>
                <p className="text-slate-500 text-sm">Tasks will appear here once the admin adds them to this program.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {programTasks.map((task) => <TaskCard key={task.id} task={task} />)}
              </div>
            )}
          </div>
        )}

        {/* ══ SESSIONS TAB (SELECTED members only) ══ */}
        {activeTab === "sessions" && isSelected && (
          <div>
            <div className="mb-6">
              <h2 className="font-accent text-xl font-bold uppercase tracking-tight">Program Sessions</h2>
              <p className="text-slate-500 text-sm mt-1">Exclusive live sessions and workshops for program members.</p>
            </div>
            {programSessions.length === 0 ? (
              <div className="bg-[#141414] border border-white/5 rounded-2xl p-12 text-center flex flex-col items-center">
                <span className="material-symbols-outlined text-5xl text-slate-600 mb-4">videocam_off</span>
                <h3 className="font-bold text-white mb-1">No Sessions Scheduled</h3>
                <p className="text-slate-500 text-sm">Sessions will appear here once the admin schedules them.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {programSessions.map((s) => <ProgramSessionCard key={s.id} session={s} />)}
              </div>
            )}
          </div>
        )}

        {/* ══ LEADERBOARD TAB (SELECTED members only) ══ */}
        {activeTab === "leaderboard" && isSelected && (
          <div>
            <div className="mb-6">
              <h2 className="font-accent text-xl font-bold uppercase tracking-tight">Program Leaderboard</h2>
              <p className="text-slate-500 text-sm mt-1">Rankings based on XP earned within this program only. Visible to members only.</p>
            </div>
            <ProgramLeaderboardTab campaignId={id} currentUserId={userId ?? null} />
          </div>
        )}

      </div>
    </main>
  );
}
