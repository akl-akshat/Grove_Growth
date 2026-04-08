"use client";

import Link from "next/link";
import { useState, useEffect, useRef, useCallback } from "react";
import { useUserStats, useMyEnrollments, useCurrentUser, useSpinWheel, useLastSpin } from "@/hooks/useSupabase";
import { useQueryClient } from "@tanstack/react-query";
import { uploadVerificationDoc } from "@/lib/api/queries";
import type { SpinResult } from "@/types/api";

// Rank badge colour mapping
const RANK_STYLES: Record<string, { bg: string; text: string; border: string; glow: string }> = {
  Pioneer:   { bg: "bg-slate-700/30",   text: "text-slate-300",  border: "border-slate-500/40", glow: "" },
  Advocate:  { bg: "bg-emerald-900/30", text: "text-emerald-400", border: "border-emerald-500/40", glow: "shadow-[0_0_12px_rgba(52,211,153,0.15)]" },
  Vanguard:  { bg: "bg-blue-900/30",    text: "text-blue-400",   border: "border-blue-500/40",  glow: "shadow-[0_0_12px_rgba(96,165,250,0.15)]" },
  Elite:     { bg: "bg-purple-900/30",  text: "text-purple-400", border: "border-purple-500/40", glow: "shadow-[0_0_12px_rgba(192,132,252,0.15)]" },
  Visionary: { bg: "bg-amber-900/30",   text: "text-amber-400",  border: "border-amber-500/40", glow: "shadow-[0_0_16px_rgba(251,191,36,0.2)]" },
};

// ─── Wheel segment config (mirrors /student/spin) ──────────────────────────
const WHEEL_SEGS = [
  { color: "#a855f7" }, // 1 XP Bonus
  { color: "#22c55e" }, // 2 Points Bonus
  { color: "#1e293b" }, // 3 Better Luck
  { color: "#f59e0b" }, // 4 Voucher
  { color: "#ef4444" }, // 5 Top Voucher
  { color: "#ccff00" }, // 6 Spin Again
];
const SLICE = (2 * Math.PI) / WHEEL_SEGS.length;
const ICONS = ["⚡", "💰", "🍀", "🎟️", "🏆", "🎰"];

function drawMiniWheel(canvas: HTMLCanvasElement, rotation: number, hi: number | null) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const cx = canvas.width / 2, cy = canvas.height / 2, r = cx - 4;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  WHEEL_SEGS.forEach((seg, i) => {
    const sa = rotation + i * SLICE - Math.PI / 2;
    const ea = sa + SLICE;
    const mid = (sa + ea) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, sa, ea);
    ctx.closePath();
    ctx.fillStyle = seg.color;
    if (i === hi) { ctx.shadowColor = seg.color; ctx.shadowBlur = 14; }
    ctx.fill();
    ctx.strokeStyle = "#080808"; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
    const lx = cx + Math.cos(mid) * r * 0.62;
    const ly = cy + Math.sin(mid) * r * 0.62;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(mid + Math.PI / 2);
    ctx.font = "12px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(ICONS[i], 0, 0);
    ctx.restore();
  });
  // Hub
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 16);
  g.addColorStop(0, "#ccff00"); g.addColorStop(1, "#70a800");
  ctx.beginPath(); ctx.arc(cx, cy, 14, 0, 2 * Math.PI);
  ctx.fillStyle = g; ctx.shadowColor = "#ccff00"; ctx.shadowBlur = 10; ctx.fill();
  ctx.font = "bold 10px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillStyle = "#000"; ctx.fillText("⚡", cx, cy);
}

function fmtCD(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
  return [h, m, ss].map((v) => String(v).padStart(2, "0")).join(":");
}
function msUTC() {
  const m = new Date(); m.setUTCHours(24, 0, 0, 0); return m.getTime() - Date.now();
}

// ─── Compact Spin Widget ───────────────────────────────────────────────────
function SpinWidget() {
  const { data: lastSpin, refetch } = useLastSpin();
  const spinMutation = useSpinWheel();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rotRef    = useRef(0);
  const animRef   = useRef<number | null>(null);

  const [spinning,     setSpinning]    = useState(false);
  const [hi,           setHi]          = useState<number | null>(null);
  const [prize,        setPrize]       = useState<SpinResult | null>(null);
  const [showPrize,    setShowPrize]   = useState(false);
  const [countdown,    setCountdown]   = useState("");
  const [errMsg,       setErrMsg]      = useState<string | null>(null);

  useEffect(() => {
    const tick = () => setCountdown(lastSpin && !lastSpin.free_spin ? fmtCD(msUTC()) : "");
    tick(); const id = setInterval(tick, 1000); return () => clearInterval(id);
  }, [lastSpin]);

  useEffect(() => {
    if (canvasRef.current) drawMiniWheel(canvasRef.current, rotRef.current, hi);
  });

  useEffect(() => () => { if (animRef.current) cancelAnimationFrame(animRef.current); }, []);

  const animateSpin = useCallback((idx: number, done: () => void) => {
    const start = rotRef.current;
    // Same fix as spin page: extra spins must be an integer to avoid
    // fractional phase drift that misaligns the needle.
    const targetMid = idx * SLICE + SLICE / 2;
    const norm = ((-targetMid) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
    const extraSpins = (5 + Math.floor(Math.random() * 4)) * 2 * Math.PI;
    const total = Math.ceil(start / (2 * Math.PI)) * 2 * Math.PI + extraSpins + norm;
    const t0 = performance.now(), dur = 5000;
    function frame(now: number) {
      const t = Math.min((now - t0) / dur, 1);
      rotRef.current = start + (total - start) * (1 - Math.pow(1 - t, 4));
      if (canvasRef.current) drawMiniWheel(canvasRef.current, rotRef.current, null);
      if (t < 1) { animRef.current = requestAnimationFrame(frame); }
      else { rotRef.current = total; if (canvasRef.current) drawMiniWheel(canvasRef.current, total, idx); done(); }
    }
    animRef.current = requestAnimationFrame(frame);
  }, []);

  const handleSpin = useCallback(async () => {
    if (spinning) return;
    if (lastSpin && !lastSpin.free_spin) {
      setErrMsg("Already spun today!"); setTimeout(() => setErrMsg(null), 3000); return;
    }
    setSpinning(true); setHi(null);
    let res: SpinResult | null = null;
    let err: string | null = null;
    try { res = await spinMutation.mutateAsync(); }
    catch (e: unknown) { err = e instanceof Error ? e.message : "Spin failed."; }
    if (err || !res) {
      setSpinning(false); setErrMsg(err ?? "Spin failed."); setTimeout(() => setErrMsg(null), 4000); return;
    }
    const winner = res;
    animateSpin(winner.option_index - 1, () => {
      setHi(winner.option_index - 1); setSpinning(false);
      setPrize(winner); setShowPrize(true); refetch();
    });
  }, [spinning, lastSpin, spinMutation, animateSpin, refetch]);

  const canSpin    = !spinning && (!lastSpin || !!lastSpin.free_spin);
  const alreadySpun = !!lastSpin && !lastSpin.free_spin;
  const freeSpin   = !!lastSpin?.free_spin;

  return (
    <div className="col-span-12 lg:col-span-4 bg-[#161616] rounded-xl p-6 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h4 className="font-accent text-lg uppercase tracking-wider flex items-center gap-2">
          <span className="material-symbols-outlined text-primary text-base">casino</span>
          Daily Spin
        </h4>
        {freeSpin && (
          <span className="text-[9px] font-label uppercase tracking-widest text-primary bg-primary/10 border border-primary/20 px-2 py-1 rounded-full animate-pulse">
            Free!
          </span>
        )}
      </div>

      {/* Mini wheel */}
      <div className="relative flex justify-center">
        <div className="absolute -top-1 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center">
          <div className="w-3 h-6" style={{ background: "linear-gradient(180deg,#ccff00,#70a800)", clipPath: "polygon(50% 100%,0% 0%,100% 0%)", filter: "drop-shadow(0 0 4px #ccff00aa)" }} />
          <div className="w-3 h-3 rounded-full bg-primary border-2 border-[#161616] -mt-0.5" />
        </div>
        <canvas ref={canvasRef} id="dashboard-spin-canvas" width={180} height={180} className="rounded-full mt-3" />
      </div>

      {/* Button */}
      <button id="dashboard-spin-btn" onClick={handleSpin} disabled={!canSpin}
        className={`w-full py-3 rounded-xl font-bold text-sm uppercase tracking-widest transition-all ${
          canSpin
            ? "bg-primary text-black hover:brightness-110 shadow-[0_0_16px_rgba(204,255,0,0.25)] hover:scale-[1.02] active:scale-95"
            : "bg-[#1a1a1a] text-slate-600 border border-[#333] cursor-not-allowed"
        }`}>
        {spinning ? (
          <span className="flex items-center justify-center gap-2">
            <span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
            Spinning…
          </span>
        ) : freeSpin ? "🎰 Free Spin!"
          : alreadySpun ? `⏳ ${countdown}`
          : "🎡 Spin the Wheel"}
      </button>

      {alreadySpun && !freeSpin && lastSpin?.prize_label && (
        <p className="text-slate-600 text-[10px] font-label text-center">
          Today: <span className="text-primary font-bold">{lastSpin.prize_label}</span>
        </p>
      )}
      {errMsg && <p className="text-rose-400 text-[10px] font-label text-center">{errMsg}</p>}

      {/* Prize reveal (inline) */}
      {showPrize && prize && (
        <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 text-center animate-in zoom-in-95 duration-200">
          <p className="font-black text-white text-base mb-1">{prize.prize_label}</p>
          {prize.points_won > 0 && <p className="text-green-400 text-sm font-bold">+{prize.points_won} pts</p>}
          {prize.xp_won > 0 && <p className="text-violet-400 text-sm font-bold">+{prize.xp_won} XP</p>}
          {prize.option_index === 3 && <p className="text-slate-500 text-xs">Better luck tomorrow!</p>}
          {(prize.option_index === 4 || prize.option_index === 5) && (
            <div className="flex items-center gap-2 bg-primary/10 border border-primary/20 rounded-lg px-3 py-2 mt-2 text-left">
              <span className="material-symbols-outlined text-primary text-base flex-shrink-0">check_circle</span>
              <p className="text-primary text-[10px] font-bold leading-tight">Admin notified — voucher auto-submitted, no points deducted.</p>
            </div>
          )}
          <div className="flex gap-2 mt-3">
            {prize.free_spin && (
              <button onClick={() => { setShowPrize(false); setPrize(null); setHi(null); setTimeout(handleSpin, 200); }}
                className="flex-1 py-2 rounded-lg bg-primary text-black text-xs font-bold">Spin Again!</button>
            )}
            <button onClick={() => { setShowPrize(false); setPrize(null); setHi(null); }}
              className="flex-1 py-2 rounded-lg bg-white/5 text-slate-400 text-xs font-bold hover:bg-white/10 transition-all">Close</button>
          </div>
        </div>
      )}

      <Link href="/student/spin" className="text-[10px] font-label uppercase tracking-widest text-slate-600 hover:text-primary transition-colors text-center">
        Open full spin page →
      </Link>
    </div>
  );
}

export default function StudentDashboard() {
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();
  const { data: stats, isLoading } = useUserStats();
  const { data: enrollments } = useMyEnrollments();
  const [isUploading, setIsUploading] = useState(false);

  // Derived
  const name         = stats?.full_name?.split(" ")[0] ?? "Champ";
  const totalPts     = stats?.cached_points ?? 0;
  const totalXP      = stats?.cached_xp ?? stats?.level?.current_xp ?? 0;
  const rankName     = stats?.level?.rank_name ?? "Pioneer";
  const nextRank     = stats?.level?.next_rank_name ?? null;
  const xpToNext     = stats?.level?.xp_to_next ?? 0;
  const levelProgress = stats?.level?.progress_pct ?? 0;
  const rank         = stats?.rank?.rank ?? 0;
  const percentile   = stats?.rank?.percentile ?? 0;
  const tasksEnrolled  = stats?.tasks_enrolled ?? 0;
  const tasksCompleted = stats?.tasks_completed ?? 0;
  const streakDays   = stats?.streak_days ?? 0;
  const badgeCount   = stats?.badge_count ?? 0;
  const pendingSubs  = stats?.pending_submissions ?? 0;

  const rankStyle = RANK_STYLES[rankName] ?? RANK_STYLES.Pioneer;

  // Active enrollments
  const activeEnrollments = (enrollments ?? []).filter((e) => e.status === "ENROLLED").slice(0, 3);

  if (isLoading) {
    return (
      <main className="p-4 lg:p-8 flex items-center justify-center min-h-[60vh]">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </main>
    );
  }

  return (
    <main className="p-4 lg:p-8 min-w-0">

        {/* ── ALERTS / BANNERS ── */}
        {user?.verification_status === "REJECTED" && (
          <div className="mb-8 bg-[#1a0a0a] border border-[#d53d18]/50 rounded-xl p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex gap-4 items-start">
              <span className="material-symbols-outlined text-[#d53d18] mt-1">warning</span>
              <div>
                <h3 className="text-white font-bold text-lg leading-tight">Verification Rejected</h3>
                <p className="text-[#d53d18] text-sm mt-1 max-w-xl">
                  There was an issue with your submitted identity or college document, and your verification request was rejected. Please re-upload a clear, valid document to get verified.
                </p>
              </div>
            </div>
            <div>
              <label className="bg-[#d53d18] hover:bg-[#ff4e22] text-white font-bold text-sm px-6 py-3 rounded-lg cursor-pointer transition-colors whitespace-nowrap disabled:opacity-50 inline-flex items-center gap-2">
                {isUploading ? (
                  <>
                    <span className="material-symbols-outlined animate-spin text-[18px]">progress_activity</span>
                    Uploading...
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined text-[18px]">upload</span>
                    Re-upload Document
                  </>
                )}
                <input
                  type="file"
                  className="hidden"
                  accept="image/*,application/pdf"
                  disabled={isUploading}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file || !user?.id) return;
                    setIsUploading(true);
                    try {
                      await uploadVerificationDoc(user.id, file);
                      queryClient.invalidateQueries({ queryKey: ["current_user"] });
                      alert("Document uploaded successfully! Your status is back to Pending.");
                    } catch (err: any) {
                      alert(`Upload failed: ${err.message}`);
                    } finally {
                      setIsUploading(false);
                    }
                  }}
                />
              </label>
            </div>
          </div>
        )}

        {/* ── HEADER ── */}
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <h1 className="font-accent text-4xl lg:text-6xl tracking-tight leading-none mb-2">
              WELCOME BACK,<br />
              <span className="text-primary uppercase">{name}!</span>
            </h1>
            <p className="text-slate-400 text-lg">
              {percentile > 0 ? `You're in the top ${Math.round(percentile)}% this week. Keep crushing it.` : "Start completing tasks to climb the leaderboard!"}
            </p>
          </div>

          {/* ── DUAL STAT CARDS: Points + XP ── */}
          <div className="flex gap-3">
            {/* Spendable Points */}
            <div className="bg-[#161616] border border-white/5 p-5 rounded-xl flex items-center gap-4 min-w-[150px]">
              <div className="bg-primary/10 p-2.5 rounded-lg">
                <span className="material-symbols-outlined text-primary text-2xl">database</span>
              </div>
              <div>
                <p className="text-slate-500 uppercase text-[10px] tracking-widest font-bold">Points</p>
                <p className="font-accent text-3xl text-white leading-none">{totalPts.toLocaleString()}</p>
                <p className="text-slate-600 text-[9px] tracking-widest uppercase">Spendable</p>
              </div>
            </div>

            {/* XP (rank progression — never decreases) */}
            <div className="bg-primary p-5 rounded-xl flex items-center gap-4 min-w-[150px] shadow-[0_0_30px_rgba(217,255,0,0.15)]">
              <div className="bg-black/10 p-2.5 rounded-lg">
                <span className="material-symbols-outlined text-black text-2xl">military_tech</span>
              </div>
              <div>
                <p className="text-black font-bold uppercase text-[10px] tracking-widest opacity-70">Total XP</p>
                <p className="text-black font-accent text-3xl leading-none">{totalXP.toLocaleString()}</p>
                <p className="text-black/50 text-[9px] tracking-widest uppercase">Never decreases</p>
              </div>
            </div>
          </div>
        </header>

        {/* ── BENTO GRID ── */}
        <div className="bento-grid">

          {/* Rank & XP Progress — 8 col */}
          <div className="col-span-12 lg:col-span-8 bg-[#161616] rounded-xl p-8 flex flex-col justify-between">
            <div className="flex justify-between items-start mb-6">
              <div>
                {/* Rank badge pill */}
                <div className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full border mb-3 ${rankStyle.bg} ${rankStyle.border} ${rankStyle.glow}`}>
                  <span className={`material-symbols-outlined text-base ${rankStyle.text}`}>military_tech</span>
                  <span className={`font-accent text-sm uppercase tracking-widest ${rankStyle.text}`}>{rankName}</span>
                </div>
                <h3 className="font-accent text-3xl uppercase leading-none mb-1 text-white">
                  {totalXP.toLocaleString()} XP
                </h3>
                <p className="text-slate-500 font-medium">
                  {nextRank
                    ? `${xpToNext.toLocaleString()} XP until ${nextRank}`
                    : "Max rank achieved! 🏆"}
                </p>
              </div>
              <div className="font-accent text-primary text-4xl">{Math.round(levelProgress)}%</div>
            </div>
            <div className="w-full h-4 bg-white/5 rounded-full overflow-hidden">
              <div
                className="h-full bg-primary shadow-[0_0_15px_rgba(217,255,0,0.5)] transition-all duration-700"
                style={{ width: `${levelProgress}%` }}
              />
            </div>
            <p className="text-slate-600 text-xs mt-2 font-label uppercase tracking-widest">
              XP rank · only task completions build your rank
            </p>
          </div>

          {/* Quick Stats — 4 col */}
          <div className="col-span-12 lg:col-span-4 grid grid-cols-2 gap-4">
            <div className="bg-[#161616] rounded-xl p-5 flex flex-col justify-between">
              <span className="material-symbols-outlined text-primary text-xl mb-2">leaderboard</span>
              <p className="font-accent text-2xl">{rank > 0 ? `#${rank}` : "—"}</p>
              <p className="text-slate-500 text-[10px] uppercase tracking-widest font-label">Rank</p>
            </div>
            <div className="bg-[#161616] rounded-xl p-5 flex flex-col justify-between">
              <span className="material-symbols-outlined text-primary text-xl mb-2">local_fire_department</span>
              <p className="font-accent text-2xl">{streakDays}</p>
              <p className="text-slate-500 text-[10px] uppercase tracking-widest font-label">Streak</p>
            </div>
            <div className="bg-[#161616] rounded-xl p-5 flex flex-col justify-between">
              <span className="material-symbols-outlined text-primary text-xl mb-2">task_alt</span>
              <p className="font-accent text-2xl">{tasksCompleted}/{tasksEnrolled}</p>
              <p className="text-slate-500 text-[10px] uppercase tracking-widest font-label">Tasks</p>
            </div>
            <div className="bg-[#161616] rounded-xl p-5 flex flex-col justify-between">
              <span className="material-symbols-outlined text-primary text-xl mb-2">workspace_premium</span>
              <p className="font-accent text-2xl">{badgeCount}</p>
              <p className="text-slate-500 text-[10px] uppercase tracking-widest font-label">Badges</p>
            </div>
          </div>

          {/* Ongoing Tasks — 8 col */}
          <div className="col-span-12 lg:col-span-8 bg-[#161616] rounded-xl p-6">
            <div className="flex items-center justify-between mb-6">
              <h4 className="font-accent text-xl uppercase tracking-wider flex items-center gap-2">
                <span className="size-2 bg-primary rounded-full animate-pulse inline-block" />
                Ongoing Tasks
              </h4>
              <span className="text-xs text-slate-500 font-bold uppercase">{activeEnrollments.length} Active</span>
            </div>
            {activeEnrollments.length === 0 ? (
              <div className="text-center py-6">
                <p className="text-slate-500 text-sm">No active tasks.</p>
                <Link href="/student/tasks" className="text-primary text-xs mt-2 inline-block">Browse Tasks →</Link>
              </div>
            ) : (
              <div className="space-y-3">
                {activeEnrollments.map((enrollment) => (
                  <Link
                    key={enrollment.id}
                    href={`/student/tasks/${enrollment.task_id}`}
                    className="bg-white/[0.03] p-4 rounded-lg flex items-center justify-between hover:bg-white/[0.05] transition-colors cursor-pointer group block"
                  >
                    <div className="flex items-center gap-4">
                      <div className="size-10 rounded bg-[#0a0a0a] flex items-center justify-center text-primary border border-white/5">
                        <span className="material-symbols-outlined">task</span>
                      </div>
                      <div>
                        <p className="font-bold text-sm">{enrollment.task?.title ?? "Task"}</p>
                        <p className="text-xs text-slate-500">Earn +{enrollment.task?.points_reward ?? 0} PTS & XP</p>
                      </div>
                    </div>
                    <span className="material-symbols-outlined opacity-0 group-hover:opacity-100 transition-opacity">chevron_right</span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* ── SPIN WIDGET — 4 col ── */}
          <SpinWidget />

          {/* Quick Actions */}
          <div className="col-span-12 flex flex-col sm:flex-row gap-4">
            {pendingSubs > 0 && (
              <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded-xl flex items-center gap-4">
                <span className="material-symbols-outlined text-amber-400 text-xl">pending_actions</span>
                <div className="flex-1">
                  <p className="font-bold text-sm text-amber-400">{pendingSubs} Pending Submission{pendingSubs !== 1 ? "s" : ""}</p>
                  <p className="text-[#94a3b8] text-xs">Waiting for admin review</p>
                </div>
              </div>
            )}
            <Link href="/student/leaderboard" className="flex-1 bg-primary/10 hover:bg-primary/20 border border-primary/20 text-primary p-5 rounded-xl flex items-center justify-between group transition-all">
              <div className="flex items-center gap-4">
                <span className="material-symbols-outlined text-2xl">leaderboard</span>
                <div>
                  <span className="font-bold uppercase tracking-tight block">View Leaderboard</span>
                  {rank > 0 && <span className="text-xs opacity-70">You&apos;re ranked #{rank} by XP</span>}
                </div>
              </div>
              <span className="material-symbols-outlined group-hover:translate-x-1 transition-transform">arrow_forward</span>
            </Link>
            <Link href="/student/tasks" className="flex-1 bg-white/5 hover:bg-white/10 text-white p-5 rounded-xl flex items-center justify-between group transition-all border border-transparent">
              <div className="flex items-center gap-4">
                <span className="material-symbols-outlined text-primary text-2xl">assignment</span>
                <span className="font-bold uppercase tracking-tight">Browse Tasks</span>
              </div>
              <span className="material-symbols-outlined group-hover:translate-x-1 transition-transform">arrow_forward</span>
            </Link>
          </div>
        </div>
      </main>
  );
}
