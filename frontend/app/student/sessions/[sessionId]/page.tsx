"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  useSessionById,
  useMySessionRegistration,
  useRegisterForSession,
  useCancelSessionRegistration,
  useJoinSession,
} from "@/hooks/useSupabase";
import { deriveSessionStatus } from "@/lib/api/sessions";

const STATUS_CONFIG: Record<string, { label: string; pill: string; dot?: string; bg: string }> = {
  UPCOMING:  { label: "Upcoming",  pill: "bg-blue-500/10 text-blue-400 border-blue-500/20",    bg: "from-blue-500/5" },
  LIVE:      { label: "Live Now",  pill: "bg-primary/10 text-primary border-primary/20",        bg: "from-primary/5", dot: "bg-primary" },
  COMPLETED: { label: "Completed", pill: "bg-white/5 text-slate-500 border-white/5",            bg: "from-white/[0.02]" },
  CANCELLED: { label: "Cancelled", pill: "bg-rose-500/10 text-rose-400 border-rose-500/20",     bg: "from-rose-500/5" },
};

export default function StudentSessionDetailPage({
  params,
}: {
  params: Promise<{ sessionId: string }>;
}) {
  const { sessionId } = use(params);
  const router = useRouter();

  const { data: session, isLoading } = useSessionById(sessionId);
  const { data: myReg, isLoading: regLoading } = useMySessionRegistration(sessionId);
  const registerMutation = useRegisterForSession();
  const cancelMutation   = useCancelSessionRegistration();
  const joinMutation     = useJoinSession();

  const [joinLoading, setJoinLoading] = useState(false);
  const [toast,       setToast]       = useState<{ type: "success" | "error"; msg: string } | null>(null);

  function showToast(type: "success" | "error", msg: string) {
    setToast({ type, msg });
    setTimeout(() => setToast(null), 4000);
  }

  async function handleRegister() {
    try {
      await registerMutation.mutateAsync(sessionId);
      showToast("success", "You're registered! See you at the session.");
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Failed to register.");
    }
  }

  async function handleCancel() {
    try {
      await cancelMutation.mutateAsync(sessionId);
      showToast("success", "Registration cancelled.");
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Failed to cancel registration.");
    }
  }

  async function handleJoin() {
    setJoinLoading(true);
    try {
      const { meeting_link } = await joinMutation.mutateAsync(sessionId);
      if (meeting_link) {
        window.open(meeting_link, "_blank", "noopener,noreferrer");
      } else {
        showToast("error", "No meeting link available for this session yet.");
      }
    } catch (err: unknown) {
      showToast("error", err instanceof Error ? err.message : "Failed to join session.");
    } finally {
      setJoinLoading(false);
    }
  }

  if (isLoading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#0a0a0a]">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-[#0a0a0a]">
        <div className="text-center">
          <span className="material-symbols-outlined text-4xl text-slate-600 mb-4 block">error</span>
          <p className="text-slate-400">Session not found.</p>
          <Link href="/student/sessions" className="text-primary text-sm mt-4 block">← Back to Sessions</Link>
        </div>
      </div>
    );
  }

  const derivedStatus = deriveSessionStatus(session);
  const statusCfg     = STATUS_CONFIG[derivedStatus] ?? STATUS_CONFIG.UPCOMING;
  const startDate     = new Date(session.start_time);
  const endDate       = new Date(session.end_time);
  const durationMins  = Math.round((endDate.getTime() - startDate.getTime()) / 60000);

  const isRegistered  = myReg?.status === "REGISTERED";
  const isLive        = derivedStatus === "LIVE";
  const isUpcoming    = derivedStatus === "UPCOMING";
  const isCancelled   = derivedStatus === "CANCELLED";
  const isCompleted   = derivedStatus === "COMPLETED";

  return (
    <div className="min-h-dvh bg-[#0a0a0a] text-slate-100 font-display">

      {/* Toast */}
      {toast && (
        <div className={`fixed top-20 right-4 z-50 flex items-center gap-3 px-4 py-3 rounded-xl border font-bold text-sm shadow-2xl transition-all animate-in slide-in-from-top-2 ${
          toast.type === "success"
            ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
            : "bg-rose-500/10 border-rose-500/20 text-rose-400"
        }`}>
          <span className="material-symbols-outlined text-[16px]">
            {toast.type === "success" ? "check_circle" : "error"}
          </span>
          {toast.msg}
        </div>
      )}

      <div className="max-w-3xl mx-auto p-4 lg:p-8">

        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-[#94a3b8] text-sm mb-6 font-label flex-wrap">
          <Link href="/student/sessions" className="hover:text-primary transition-colors">Sessions</Link>
          <span className="material-symbols-outlined text-sm">chevron_right</span>
          <span className="text-[#f5f6f8] truncate max-w-[200px]">{session.title}</span>
        </div>

        {/* Banner */}
        {session.banner_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={session.banner_url}
            alt={session.title}
            className="w-full h-52 object-cover rounded-2xl mb-6 border border-white/5"
            onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
          />
        )}

        {/* Hero Card */}
        <div className={`bg-gradient-to-br ${statusCfg.bg} to-transparent border ${isLive ? "border-primary/20" : "border-white/5"} rounded-2xl p-6 mb-6 relative overflow-hidden`}>
          {/* Live glow bar */}
          {isLive && (
            <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-primary to-transparent" />
          )}

          {/* Status + Category */}
          <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
            <span className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold uppercase border ${statusCfg.pill}`}>
              {statusCfg.dot && (
                <span className={`w-2 h-2 rounded-full ${statusCfg.dot} ${isLive ? "animate-pulse" : ""}`} />
              )}
              {statusCfg.label}
            </span>
            {session.category && (
              <span className="px-2.5 py-0.5 rounded-full bg-white/5 text-slate-400 border border-white/10 text-[10px] font-bold uppercase tracking-widest">
                {session.category}
              </span>
            )}
          </div>

          {/* Title */}
          <h1 className="font-headline text-2xl lg:text-3xl font-black tracking-tight text-white mb-2">
            {session.title}
          </h1>

          {/* Campaign */}
          {session.campaign?.title && (
            <p className="text-slate-500 text-sm mb-4 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[13px]">campaign</span>
              {session.campaign.title}
            </p>
          )}

          {/* Description */}
          {session.description && (
            <p className="text-slate-400 text-sm leading-relaxed mb-5">{session.description}</p>
          )}

          {/* Meta Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
            <div className="bg-white/[0.03] border border-white/5 rounded-xl p-3">
              <p className="text-[10px] font-label text-slate-600 uppercase tracking-widest mb-1">Date</p>
              <p className="text-sm font-bold text-white">
                {startDate.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
              </p>
            </div>
            <div className="bg-white/[0.03] border border-white/5 rounded-xl p-3">
              <p className="text-[10px] font-label text-slate-600 uppercase tracking-widest mb-1">Time</p>
              <p className="text-sm font-bold text-white">
                {startDate.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
              </p>
            </div>
            <div className="bg-white/[0.03] border border-white/5 rounded-xl p-3">
              <p className="text-[10px] font-label text-slate-600 uppercase tracking-widest mb-1">Duration</p>
              <p className="text-sm font-bold text-white">{durationMins}m</p>
            </div>
            <div className="bg-white/[0.03] border border-white/5 rounded-xl p-3">
              <p className="text-[10px] font-label text-slate-600 uppercase tracking-widest mb-1">Registered</p>
              <p className="text-sm font-bold text-white">{session.registration_count ?? 0}</p>
            </div>
          </div>

          {/* ── ACTION BUTTONS ── */}
          {!regLoading && !isCancelled && !isCompleted && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              {/* JOIN BUTTON — only when live */}
              {isLive && (
                <button
                  onClick={handleJoin}
                  disabled={joinLoading || joinMutation.isPending}
                  className="flex items-center justify-center gap-2 bg-primary text-black px-7 py-3.5 rounded-xl font-black text-sm hover:brightness-110 transition-all shadow-[0_0_20px_rgba(204,255,0,0.35)] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {joinLoading ? (
                    <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <span className="material-symbols-outlined text-[18px]">video_call</span>
                  )}
                  {joinLoading ? "Joining..." : "Join Session Now"}
                </button>
              )}

              {/* REGISTER / REGISTERED STATE */}
              {isUpcoming && (
                <>
                  {isRegistered ? (
                    <div className="flex items-center gap-3 flex-wrap">
                      <div className="flex items-center gap-2 px-5 py-3 rounded-xl bg-primary/10 border border-primary/20 text-primary font-bold text-sm">
                        <span className="material-symbols-outlined text-[16px]">check_circle</span>
                        Registered
                      </div>
                      <button
                        onClick={handleCancel}
                        disabled={cancelMutation.isPending}
                        className="text-slate-500 hover:text-rose-400 text-sm font-bold transition-colors px-3 py-3"
                      >
                        {cancelMutation.isPending ? "Cancelling..." : "Cancel Registration"}
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={handleRegister}
                      disabled={registerMutation.isPending}
                      className="flex items-center justify-center gap-2 bg-primary text-black px-7 py-3.5 rounded-xl font-black text-sm hover:brightness-110 transition-all shadow-[0_0_20px_rgba(204,255,0,0.25)] disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {registerMutation.isPending ? (
                        <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <span className="material-symbols-outlined text-[18px]">person_add</span>
                      )}
                      {registerMutation.isPending ? "Registering..." : "Register for Session"}
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {/* Cancelled message */}
          {isCancelled && (
            <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/20">
              <span className="material-symbols-outlined text-rose-400 text-sm">cancel</span>
              <p className="text-rose-400 text-sm font-bold">This session has been cancelled.</p>
            </div>
          )}

          {/* Completed message */}
          {isCompleted && (
            <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-white/5 border border-white/10">
              <span className="material-symbols-outlined text-slate-500 text-sm">check_circle</span>
              <p className="text-slate-500 text-sm font-bold">This session has ended.</p>
            </div>
          )}
        </div>

        {/* Platform Info */}
        <div className="bg-[#141414] border border-white/5 rounded-2xl p-5 flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center flex-shrink-0">
            <span className="material-symbols-outlined text-blue-400">video_call</span>
          </div>
          <div className="flex-1">
            <p className="text-sm font-bold text-white">Google Meet</p>
            <p className="text-xs text-slate-500">This session is hosted on Google Meet. A link will be available when the session goes live.</p>
          </div>
          {session.meeting_link && isLive && (
            <a
              href={session.meeting_link}
              target="_blank"
              rel="noopener noreferrer"
              onClick={handleJoin}
              className="text-primary text-xs font-bold hover:brightness-125 transition-all whitespace-nowrap flex items-center gap-1"
            >
              Open Link
              <span className="material-symbols-outlined text-[13px]">open_in_new</span>
            </a>
          )}
        </div>

        {/* Back link */}
        <div className="mt-6 pt-4">
          <Link
            href="/student/sessions"
            className="text-slate-500 hover:text-white text-sm transition-colors flex items-center gap-1"
          >
            <span className="material-symbols-outlined text-[14px]">arrow_back</span>
            Back to All Sessions
          </Link>
        </div>

      </div>
    </div>
  );
}
