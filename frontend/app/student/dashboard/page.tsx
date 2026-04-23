"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect, useRef, useCallback } from "react";
import {
  useUserStats,
  useMyEnrollments,
  useCurrentUser,
  useSpinWheel,
  useLastSpin,
  useLeaderboard,
  useRewards,
  useTasks,
  useEnrollInTask,
} from "@/hooks/useSupabase";
import { useQueryClient } from "@tanstack/react-query";
import { uploadVerificationDoc } from "@/lib/api/queries";
import type { SpinResult, LeaderboardEntry, Task, Reward } from "@/types/api";
import { RankLadderModal } from "@/components/student/RankLadderModal";

// ─── Rank badge colour mapping ─────────────────────────────────────────────
const RANK_STYLES: Record<string, { bg: string; text: string; border: string; glow: string }> = {
  Pioneer:   { bg: "bg-slate-700/30",   text: "text-slate-300",  border: "border-slate-500/40", glow: "" },
  Advocate:  { bg: "bg-emerald-900/30", text: "text-emerald-400", border: "border-emerald-500/40", glow: "shadow-[0_0_12px_rgba(52,211,153,0.15)]" },
  Vanguard:  { bg: "bg-blue-900/30",    text: "text-blue-400",   border: "border-blue-500/40",  glow: "shadow-[0_0_12px_rgba(96,165,250,0.15)]" },
  Elite:     { bg: "bg-purple-900/30",  text: "text-purple-400", border: "border-purple-500/40", glow: "shadow-[0_0_12px_rgba(192,132,252,0.15)]" },
  Visionary: { bg: "bg-amber-900/30",   text: "text-amber-400",  border: "border-amber-500/40", glow: "shadow-[0_0_16px_rgba(251,191,36,0.2)]" },
};

const RANK_ORDER = ["Pioneer", "Advocate", "Vanguard", "Elite", "Visionary"];

// ─── Wheel segment config ──────────────────────────────────────────────────
const WHEEL_SEGS = [
  { color: "#a855f7" },
  { color: "#22c55e" },
  { color: "#1e293b" },
  { color: "#f59e0b" },
  { color: "#ef4444" },
  { color: "#ccff00" },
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

function fmtRelativeDeadline(deadline: string | null): { label: string; urgency: "ok" | "warn" | "danger" } {
  if (!deadline) return { label: "No deadline", urgency: "ok" };
  const diff = new Date(deadline).getTime() - Date.now();
  const h = diff / 3_600_000;
  if (h < 0) return { label: "Expired", urgency: "danger" };
  if (h < 24) return { label: `${Math.ceil(h)}h left`, urgency: "danger" };
  if (h < 72) return { label: `${Math.floor(h / 24)}d left`, urgency: "warn" };
  return { label: `${Math.floor(h / 24)}d left`, urgency: "ok" };
}

// ═══════════════════════════════════════════════════════════════
// WIDGET: Daily Spin
// ═══════════════════════════════════════════════════════════════
function SpinWidget() {
  const { data: lastSpin, refetch } = useLastSpin();
  const spinMutation = useSpinWheel();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rotRef    = useRef(0);
  const animRef   = useRef<number | null>(null);

  const [spinning,  setSpinning]  = useState(false);
  const [hi,        setHi]        = useState<number | null>(null);
  const [prize,     setPrize]     = useState<SpinResult | null>(null);
  const [showPrize, setShowPrize] = useState(false);
  const [countdown, setCountdown] = useState("");
  const [errMsg,    setErrMsg]    = useState<string | null>(null);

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
    // slot_index is 0-based — directly indexes the segments array
    animateSpin(winner.slot_index, () => {
      setHi(winner.slot_index); setSpinning(false);
      setPrize(winner); setShowPrize(true); refetch();
    });
  }, [spinning, lastSpin, spinMutation, animateSpin, refetch]);

  const canSpin    = !spinning && (!lastSpin || !!lastSpin.free_spin);
  const alreadySpun = !!lastSpin && !lastSpin.free_spin;
  const freeSpin   = !!lastSpin?.free_spin;

  return (
    <div className="col-span-12 lg:col-span-4 bg-[#161616] border border-white/[0.04] rounded-2xl p-6 flex flex-col gap-4 hover:border-white/10 transition-all duration-200">
      <div className="flex items-center justify-between">
        <h4 className="font-accent text-base uppercase tracking-wider flex items-center gap-2">
          <span className="material-symbols-outlined text-primary text-base">casino</span>
          Daily Spin
        </h4>
        {freeSpin && (
          <span className="text-[9px] font-label uppercase tracking-widest text-primary bg-primary/10 border border-primary/20 px-2 py-1 rounded-full animate-pulse">
            Free!
          </span>
        )}
      </div>

      <div className="relative flex justify-center">
        <div className="absolute -top-1 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center">
          <div className="w-3 h-6" style={{ background: "linear-gradient(180deg,#ccff00,#70a800)", clipPath: "polygon(50% 100%,0% 0%,100% 0%)", filter: "drop-shadow(0 0 4px #ccff00aa)" }} />
          <div className="w-3 h-3 rounded-full bg-primary border-2 border-[#161616] -mt-0.5" />
        </div>
        <canvas ref={canvasRef} id="dashboard-spin-canvas" width={180} height={180} className="rounded-full mt-3 w-full max-w-[180px] h-auto" />
      </div>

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

      {showPrize && prize && (
        <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 text-center animate-in zoom-in-95 duration-200">
          <p className="font-black text-white text-base mb-1">{prize.prize_label}</p>
          {prize.points_won > 0 && <p className="text-green-400 text-sm font-bold">+{prize.points_won} pts</p>}
          {prize.xp_won > 0 && <p className="text-violet-400 text-sm font-bold">+{prize.xp_won} XP</p>}
          {prize.slot_type === 'BETTER_LUCK' && <p className="text-slate-500 text-xs">Better luck tomorrow!</p>}
          {prize.slot_type === 'VOUCHER' && prize.redemption_id && (
            <div className="flex items-center gap-2 bg-primary/10 border border-primary/20 rounded-lg px-3 py-2 mt-2 text-left">
              <span className="material-symbols-outlined text-primary text-base flex-shrink-0">check_circle</span>
              <p className="text-primary text-[10px] font-bold leading-tight">Admin notified — voucher auto-submitted.</p>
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

// ═══════════════════════════════════════════════════════════════
// WIDGET: Active Tasks (My Missions)
// ═══════════════════════════════════════════════════════════════
function ActiveTasksWidget() {
  const { data: enrollments } = useMyEnrollments();

  const active = (enrollments ?? [])
    .filter((e) => {
      if (e.status !== "ENROLLED" || !e.task) return false;
      const isExpired = e.task.deadline ? new Date(e.task.deadline).getTime() < Date.now() : false;
      return !isExpired;
    })
    .slice(0, 4);

  return (
    <div className="col-span-12 lg:col-span-5 bg-[#161616] border border-white/[0.04] rounded-2xl p-6 flex flex-col gap-4 hover:border-white/10 transition-all duration-200">
      <div className="flex items-center justify-between">
        <h4 className="font-accent text-base uppercase tracking-wider flex items-center gap-2">
          <span className="material-symbols-outlined text-primary text-base">assignment</span>
          My Missions
        </h4>
        {active.length > 0 && (
          <span className="text-[9px] font-label uppercase tracking-widest text-primary bg-primary/10 border border-primary/20 px-2 py-1 rounded-full">
            {active.length} active
          </span>
        )}
      </div>

      {active.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 py-6 text-center">
          <span className="material-symbols-outlined text-slate-700 text-4xl">inbox</span>
          <p className="text-slate-500 text-sm">No active missions</p>
          <Link href="/student/tasks"
            className="text-xs font-bold text-primary border border-primary/30 px-4 py-2 rounded-lg hover:bg-primary/10 transition-all">
            Browse Tasks →
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-3 flex-1">
          {active.map((e, i) => {
            const task = e.task!;
            const dl = fmtRelativeDeadline(task.deadline ?? null);
            return (
              <Link key={e.id}
                href={`/student/tasks/${task.id}`}
                className="group flex items-center gap-3 bg-white/[0.02] hover:bg-white/[0.05] border border-white/[0.04] hover:border-primary/20 rounded-xl p-3 transition-all duration-200"
                style={{ animationDelay: `${i * 60}ms` }}>
                {/* Type icon */}
                <div className="bg-primary/10 p-2 rounded-lg flex-shrink-0">
                  <span className="material-symbols-outlined text-primary text-base">
                    {task.submission_type === "FILE" ? "upload_file"
                      : task.submission_type === "URL" ? "link"
                      : "edit_note"}
                  </span>
                </div>
                {/* Info */}
                <div className="flex-1 min-w-0">
                  <p className="text-white text-sm font-semibold truncate">{task.title}</p>
                  <p className="text-slate-500 text-[11px] truncate">{task.campaign?.title ?? "Campaign"}</p>
                </div>
                {/* Deadline + reward */}
                <div className="flex flex-col items-end gap-1 flex-shrink-0">
                  <span className={`text-[10px] font-bold uppercase tracking-wide ${
                    dl.urgency === "danger" ? "text-rose-400" :
                    dl.urgency === "warn" ? "text-amber-400" : "text-slate-500"
                  }`}>
                    {dl.urgency === "danger" && <span className="inline-block w-1.5 h-1.5 bg-rose-400 rounded-full mr-1 animate-pulse" />}
                    {dl.label}
                  </span>
                  <span className="text-[10px] text-primary font-bold">+{task.points_reward} pts</span>
                </div>
                {/* Arrow indicator */}
                <span className="material-symbols-outlined text-slate-700 group-hover:text-primary text-base transition-colors flex-shrink-0">chevron_right</span>
              </Link>
            );
          })}
        </ul>
      )}

      <Link href="/student/tasks"
        className="text-[10px] font-label uppercase tracking-widest text-slate-600 hover:text-primary transition-colors text-center">
        View all tasks →
      </Link>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// WIDGET: Leaderboard Podium (Top 3)
// ═══════════════════════════════════════════════════════════════
function LeaderboardPodiumWidget({ currentUserId }: { currentUserId?: string }) {
  const { data: board } = useLeaderboard("all", 3);
  const top3 = ((board as LeaderboardEntry[]) ?? []).slice(0, 3);

  const MEDALS = ["🥇", "🥈", "🥉"];
  const MEDAL_COLORS = [
    "text-amber-400 border-amber-500/30 bg-amber-900/20",
    "text-slate-300 border-slate-500/30 bg-slate-800/30",
    "text-orange-400 border-orange-500/30 bg-orange-900/20",
  ];

  return (
    <div className="col-span-12 lg:col-span-3 hidden lg:flex bg-[#161616] border border-white/[0.04] rounded-2xl p-6 flex-col gap-4 hover:border-white/10 transition-all duration-200">
      <div className="flex items-center justify-between">
        <h4 className="font-accent text-base uppercase tracking-wider flex items-center gap-2">
          <span className="material-symbols-outlined text-primary text-base">leaderboard</span>
          Top Rivals
        </h4>
      </div>

      {top3.length === 0 ? (
        <div className="flex-1 flex items-center justify-center">
          <p className="text-slate-600 text-sm">No data yet</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2 flex-1">
          {top3.map((entry, i) => {
            const isYou = entry.user_id === currentUserId;
            return (
              <li key={entry.user_id}
                className={`flex items-center gap-3 rounded-xl p-3 border transition-all duration-200 ${
                  isYou
                    ? "bg-primary/5 border-primary/20 shadow-[0_0_12px_rgba(204,255,0,0.08)]"
                    : `${MEDAL_COLORS[i]} border`
                }`}>
                <span className="text-xl flex-shrink-0">{MEDALS[i]}</span>
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-bold truncate ${isYou ? "text-primary" : "text-white"}`}>
                    {isYou ? "You" : entry.full_name.split(" ")[0]}
                  </p>
                  <p className="text-slate-500 text-[10px] uppercase tracking-widest">{entry.rank_name}</p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className={`text-sm font-black ${isYou ? "text-primary" : "text-white"}`}>
                    {entry.cached_xp.toLocaleString()}
                  </p>
                  <p className="text-slate-600 text-[9px]">XP</p>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Link href="/student/leaderboard"
        className="text-[10px] font-label uppercase tracking-widest text-slate-600 hover:text-primary transition-colors text-center">
        Full leaderboard →
      </Link>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// WIDGET: Next Reward Unlock
// ═══════════════════════════════════════════════════════════════
function NextRewardWidget({ currentPoints }: { currentPoints: number }) {
  const { data: rewards } = useRewards();

  const available = (rewards as Reward[] | undefined) ?? [];

  // Find the reward with the smallest cost above current points (next unlock),
  // or if user can afford something, show the cheapest they can afford.
  const canAfford = available.filter((r) => r.is_active && r.stock > 0 && r.cost_points <= currentPoints);
  const nextUp    = available
    .filter((r) => r.is_active && r.stock > 0 && r.cost_points > currentPoints)
    .sort((a, b) => a.cost_points - b.cost_points)[0] ?? null;

  const target: Reward | null = nextUp ?? (canAfford.sort((a, b) => b.cost_points - a.cost_points)[0] ?? null);
  const canRedeemTarget = target ? currentPoints >= target.cost_points : false;
  const progress = target ? Math.min(100, Math.round((currentPoints / target.cost_points) * 100)) : 100;
  const needed   = target ? Math.max(0, target.cost_points - currentPoints) : 0;

  const ICON_MAP: Record<string, string> = {
    voucher: "confirmation_number",
    food: "lunch_dining",
    merch: "checkroom",
    cash: "payments",
    experience: "star",
  };
  const iconName = target?.category ? (ICON_MAP[target.category.toLowerCase()] ?? "redeem") : "redeem";

  return (
    <div className="col-span-12 lg:col-span-6 bg-[#161616] border border-white/[0.04] rounded-2xl p-6 flex flex-col gap-5 hover:border-white/10 transition-all duration-200">
      <div className="flex items-center justify-between">
        <h4 className="font-accent text-base uppercase tracking-wider flex items-center gap-2">
          <span className="material-symbols-outlined text-primary text-base">redeem</span>
          Next Unlock
        </h4>
        {canRedeemTarget && (
          <span className="text-[9px] font-label uppercase tracking-widest text-green-400 bg-green-900/20 border border-green-500/30 px-2 py-1 rounded-full animate-pulse">
            Redeemable!
          </span>
        )}
      </div>

      {!target ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-2 py-4 text-center">
          <span className="material-symbols-outlined text-slate-700 text-4xl">inventory_2</span>
          <p className="text-slate-500 text-sm">No rewards available yet</p>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-5">
            {/* Icon */}
            <div className={`w-16 h-16 rounded-2xl flex items-center justify-center flex-shrink-0 ${
              canRedeemTarget
                ? "bg-green-900/30 border border-green-500/30 shadow-[0_0_20px_rgba(34,197,94,0.15)]"
                : "bg-primary/10 border border-primary/20"
            }`}>
              <span className={`material-symbols-outlined text-3xl ${canRedeemTarget ? "text-green-400" : "text-primary"}`}>
                {iconName}
              </span>
            </div>
            {/* Details */}
            <div className="flex-1 min-w-0">
              <p className="text-white font-bold text-base leading-tight mb-0.5">{target.name}</p>
              {target.description && (
                <p className="text-slate-500 text-xs line-clamp-2 mb-1">{target.description}</p>
              )}
              <div className="flex items-center gap-3">
                <span className="text-primary font-black text-sm">{target.cost_points.toLocaleString()} pts</span>
                {!canRedeemTarget && (
                  <span className="text-slate-500 text-xs">need <span className="text-amber-400 font-bold">{needed.toLocaleString()}</span> more</span>
                )}
              </div>
            </div>
          </div>

          {/* Progress bar */}
          <div>
            <div className="flex justify-between text-[10px] font-label uppercase tracking-widest mb-2">
              <span className="text-slate-500">Progress</span>
              <span className={canRedeemTarget ? "text-green-400 font-bold" : "text-primary"}>{progress}%</span>
            </div>
            <div className="h-2.5 bg-white/5 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-700 ${
                  canRedeemTarget
                    ? "bg-green-400 shadow-[0_0_10px_rgba(34,197,94,0.4)]"
                    : "bg-primary shadow-[0_0_10px_rgba(204,255,0,0.3)]"
                }`}
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          {/* CTA */}
          <Link href="/student/rewards"
            className={`w-full py-3 rounded-xl font-bold text-sm uppercase tracking-widest text-center transition-all duration-200 ${
              canRedeemTarget
                ? "bg-green-500 text-black hover:bg-green-400 shadow-[0_0_20px_rgba(34,197,94,0.25)] hover:scale-[1.01] active:scale-95"
                : "bg-white/5 text-slate-400 border border-white/10 hover:bg-white/10"
            }`}>
            {canRedeemTarget ? "🎁 Redeem Now" : "View All Rewards →"}
          </Link>
        </>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// WIDGET: Discover Trending Missions
// ═══════════════════════════════════════════════════════════════
function TrendingTasksWidget() {
  const { data: allTasks }    = useTasks({ status: "ACTIVE" });
  const { data: enrollments } = useMyEnrollments();
  const enrollMutation        = useEnrollInTask();
  const router                = useRouter();

  const [enrollingId, setEnrollingId] = useState<string | null>(null);
  const [enrolled,    setEnrolled]    = useState<Set<string>>(new Set());

  const enrolledTaskIds = new Set((enrollments ?? []).map((e) => e.task_id));

  // Tasks not yet enrolled in, sorted by points_reward desc, top 3
  const trending = ((allTasks as Task[] | undefined) ?? [])
    .filter((t) => !enrolledTaskIds.has(t.id) && !enrolled.has(t.id))
    .sort((a, b) => b.points_reward - a.points_reward)
    .slice(0, 3);

  const handleEnroll = useCallback(async (taskId: string) => {
    setEnrollingId(taskId);
    try {
      await enrollMutation.mutateAsync(taskId);
      // Redirect immediately to the task detail page
      router.push(`/student/tasks/${taskId}`);
    } catch {
      setEnrollingId(null);
    }
  }, [enrollMutation, router]);

  const BOUNTY_COLORS = [
    "border-amber-500/40 bg-amber-900/10 hover:border-amber-400/60 hover:shadow-[0_0_16px_rgba(251,191,36,0.1)]",
    "border-violet-500/40 bg-violet-900/10 hover:border-violet-400/60 hover:shadow-[0_0_16px_rgba(167,139,250,0.1)]",
    "border-primary/30 bg-primary/5 hover:border-primary/50 hover:shadow-[0_0_16px_rgba(204,255,0,0.08)]",
  ];
  const BOUNTY_TEXT = ["text-amber-400", "text-violet-400", "text-primary"];

  return (
    <div className="col-span-12 lg:col-span-6 bg-[#161616] border border-white/[0.04] rounded-2xl p-6 flex flex-col gap-4 hover:border-white/10 transition-all duration-200">
      <div className="flex items-center justify-between">
        <h4 className="font-accent text-base uppercase tracking-wider flex items-center gap-2">
          <span className="material-symbols-outlined text-primary text-base">local_fire_department</span>
          Discover Missions
        </h4>
        <span className="text-[9px] font-label uppercase tracking-widest text-slate-500 border border-white/10 px-2 py-1 rounded-full">
          Top Bounties
        </span>
      </div>

      {trending.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center gap-3 py-6 text-center">
          <span className="material-symbols-outlined text-slate-700 text-4xl">rocket_launch</span>
          <p className="text-slate-500 text-sm">You&apos;re enrolled in everything!</p>
          <Link href="/student/tasks"
            className="text-xs font-bold text-primary border border-primary/30 px-4 py-2 rounded-lg hover:bg-primary/10 transition-all">
            Browse Tasks →
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-3 flex-1">
          {trending.map((task, i) => (
            <li key={task.id}
              className={`group flex items-center gap-3 border rounded-xl p-4 transition-all duration-200 ${BOUNTY_COLORS[i % BOUNTY_COLORS.length]}`}
              style={{ animationDelay: `${i * 80}ms` }}>
              {/* Rank */}
              <div className={`font-black text-xl w-7 text-center flex-shrink-0 ${BOUNTY_TEXT[i % BOUNTY_TEXT.length]}`}>
                #{i + 1}
              </div>
              {/* Info */}
              <div className="flex-1 min-w-0">
                <p className="text-white text-sm font-semibold truncate">{task.title}</p>
                <p className="text-slate-500 text-[11px] truncate">{task.campaign?.title ?? "Campaign"}</p>
              </div>
              {/* Bounty + CTA */}
              <div className="flex flex-col items-end gap-1.5 flex-shrink-0">
                <div className="text-right">
                  <p className={`text-sm font-black ${BOUNTY_TEXT[i % BOUNTY_TEXT.length]}`}>
                    +{task.points_reward}<span className="text-[10px] font-normal ml-0.5">pts</span>
                  </p>
                  <p className="text-slate-600 text-[9px]">+{task.xp_reward} XP</p>
                </div>
                <button
                  onClick={() => handleEnroll(task.id)}
                  disabled={enrollingId === task.id}
                  className="text-[10px] font-bold uppercase tracking-widest px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white border border-white/10 hover:border-white/20 transition-all disabled:opacity-50">
                  {enrollingId === task.id ? (
                    <span className="flex items-center gap-1">
                      <span className="w-2.5 h-2.5 border border-white border-t-transparent rounded-full animate-spin" />
                      Joining…
                    </span>
                  ) : "Accept"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <Link href="/student/tasks"
        className="text-[10px] font-label uppercase tracking-widest text-slate-600 hover:text-primary transition-colors text-center">
        Browse all missions →
      </Link>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// MAIN PAGE
// ═══════════════════════════════════════════════════════════════
export default function StudentDashboard() {
  const queryClient = useQueryClient();
  const { data: user } = useCurrentUser();
  const { data: stats, isLoading } = useUserStats();
  const { data: enrollments } = useMyEnrollments();
  const [isUploading, setIsUploading] = useState(false);
  const [showRankModal, setShowRankModal] = useState(false);

  // Derived stats
  const name          = stats?.full_name?.split(" ")[0] ?? "Champ";
  const totalPts      = stats?.cached_points ?? 0;
  const totalXP       = stats?.cached_xp ?? stats?.level?.current_xp ?? 0;
  const rankName      = stats?.level?.rank_name ?? "Pioneer";
  const nextRank      = stats?.level?.next_rank_name ?? null;
  const xpToNext      = stats?.level?.xp_to_next ?? 0;
  const levelProgress = stats?.level?.progress_pct ?? 0;
  const rank          = stats?.rank?.rank ?? 0;
  const percentile    = stats?.rank?.percentile ?? 0;
  const tasksEnrolled  = stats?.tasks_enrolled ?? 0;
  const tasksCompleted = stats?.tasks_completed ?? 0;
  const streakDays    = stats?.streak_days ?? 0;
  const badgeCount    = stats?.badge_count ?? 0;

  const rankStyle  = RANK_STYLES[rankName] ?? RANK_STYLES.Pioneer;
  const rankIndex  = RANK_ORDER.indexOf(rankName);

  // Active enrollment count for header badge
  const activeCount = (enrollments ?? []).filter((e) => {
    if (e.status !== "ENROLLED" || !e.task) return false;
    const isExpired = e.task.deadline ? new Date(e.task.deadline).getTime() < Date.now() : false;
    return !isExpired;
  }).length;

  if (isLoading) {
    return (
      <main className="p-4 lg:p-8 flex items-center justify-center min-h-dvh">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </main>
    );
  }

  const RANK_DOT_COLORS: Record<string, string> = {
    Pioneer:   "bg-slate-300",
    Advocate:  "bg-emerald-400",
    Vanguard:  "bg-blue-400",
    Elite:     "bg-purple-400",
    Visionary: "bg-amber-400",
  };

  return (
    <main className="p-4 lg:p-8 min-w-0">

      {showRankModal && (
        <RankLadderModal currentXP={totalXP} currentRank={rankName} onClose={() => setShowRankModal(false)} />
      )}

      {/* ── VERIFICATION REJECTED BANNER ── */}
      {user?.verification_status === "REJECTED" && (
        <div className="mb-6 bg-[#1a0a0a] border border-[#d53d18]/50 rounded-xl p-4 lg:p-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex gap-3 items-start">
            <span className="material-symbols-outlined text-[#d53d18] mt-1 flex-shrink-0">warning</span>
            <div>
              <h3 className="text-white font-bold text-base leading-tight">Verification Rejected</h3>
              <p className="text-[#d53d18] text-sm mt-1">
                There was an issue with your document. Please re-upload a clear, valid document.
              </p>
            </div>
          </div>
          <label className="bg-[#d53d18] hover:bg-[#ff4e22] text-white font-bold text-sm px-5 py-2.5 rounded-lg cursor-pointer transition-colors inline-flex items-center gap-2 whitespace-nowrap">
            {isUploading ? (
              <><span className="material-symbols-outlined animate-spin text-[18px]">progress_activity</span>Uploading...</>
            ) : (
              <><span className="material-symbols-outlined text-[18px]">upload</span>Re-upload Document</>
            )}
            <input type="file" className="hidden" accept="image/*,application/pdf" disabled={isUploading}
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
              }} />
          </label>
        </div>
      )}

      {/* ── HEADER ── */}
      <header className="flex flex-col gap-6 mb-8 lg:mb-10">
        {/* Greeting row */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div>
            <h1 className="font-accent text-3xl md:text-5xl lg:text-6xl tracking-tight leading-none mb-2">
              WELCOME BACK,<br />
              <span className="text-primary uppercase">{name}!</span>
            </h1>
            <p className="text-slate-400 text-sm lg:text-base">
              {percentile > 0
                ? `Top ${Math.round(percentile)}% this week · ${rankName} rank`
                : "Start completing tasks to climb the leaderboard!"}
            </p>
          </div>

          {/* Rank journey mini-display — desktop only */}
          <div 
            className="hidden lg:flex items-center gap-2 bg-white/[0.03] hover:bg-white/[0.05] border border-white/[0.06] hover:border-white/10 rounded-2xl px-5 py-3 cursor-pointer transition-colors"
            onClick={() => setShowRankModal(true)}
          >
            {RANK_ORDER.map((r, i) => {
              const rs = RANK_STYLES[r];
              const isPast    = i < rankIndex;
              const isCurrent = i === rankIndex;
              return (
                <div key={r} className="flex items-center gap-2">
                  <div className={`flex flex-col items-center gap-1 transition-all ${isCurrent ? "scale-110" : ""}`}>
                    <span className={`text-[9px] font-label uppercase tracking-widest ${
                      isCurrent ? rs.text : isPast ? "text-slate-400" : "text-slate-700"
                    }`}>{r}</span>
                    <div className={`w-2 h-2 rounded-full border ${
                      isCurrent
                        ? `${RANK_DOT_COLORS[r]} border-transparent ${rs.glow}`
                        : isPast
                        ? "bg-slate-500 border-transparent"
                        : "bg-transparent border-slate-700"
                    }`} />
                  </div>
                  {i < RANK_ORDER.length - 1 && (
                    <div className={`w-6 h-px ${i < rankIndex ? "bg-slate-500" : "bg-slate-800"}`} />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Stat pills row */}
        <div className="flex flex-col sm:flex-row gap-3">
          {/* Points */}
          <div className="flex-1 bg-[#161616] border border-white/[0.04] hover:border-white/10 p-4 lg:p-5 rounded-2xl flex items-center gap-4 transition-all duration-200 hover:-translate-y-0.5">
            <div className="bg-primary/10 p-2.5 rounded-xl flex-shrink-0">
              <span className="material-symbols-outlined text-primary text-2xl">database</span>
            </div>
            <div>
              <p className="text-slate-500 uppercase text-[10px] tracking-widest font-bold">Points</p>
              <p className="font-accent text-3xl text-white leading-none">{totalPts.toLocaleString()}</p>
              <p className="text-slate-600 text-[9px] tracking-widest uppercase">Spendable</p>
            </div>
          </div>

          {/* XP */}
          <div className="flex-1 bg-primary p-4 lg:p-5 rounded-2xl flex items-center gap-4 shadow-[0_0_30px_rgba(217,255,0,0.15)] hover:-translate-y-0.5 transition-all duration-200">
            <div className="bg-black/10 p-2.5 rounded-xl flex-shrink-0">
              <span className="material-symbols-outlined text-black text-2xl">military_tech</span>
            </div>
            <div>
              <p className="text-black font-bold uppercase text-[10px] tracking-widest opacity-70">Total XP</p>
              <p className="text-black font-accent text-3xl leading-none">{totalXP.toLocaleString()}</p>
              <p className="text-black/50 text-[9px] tracking-widest uppercase">Never decreases</p>
            </div>
          </div>

          {/* Active missions counter — desktop only, visible at a glance */}
          {activeCount > 0 && (
            <div className="hidden lg:flex flex-col items-center justify-center bg-[#161616] border border-white/[0.04] hover:border-primary/20 px-6 rounded-2xl transition-all duration-200 hover:-translate-y-0.5 cursor-default min-w-[100px]">
              <span className="font-accent text-3xl text-primary">{activeCount}</span>
              <p className="text-slate-500 text-[10px] uppercase tracking-widest font-label text-center">Active<br />Missions</p>
            </div>
          )}
        </div>
      </header>

      {/* ── BENTO GRID ── */}
      <div className="bento-grid">

        {/* ── ROW 1 ── */}
        {/* XP & Rank Progress — 8 col desktop */}
        <div className="col-span-12 lg:col-span-8 bg-[#161616] border border-white/[0.04] rounded-2xl p-5 lg:p-8 flex flex-col justify-between gap-6 hover:border-white/10 transition-all duration-200 cursor-pointer group" onClick={() => setShowRankModal(true)}>
          <div className="flex justify-between items-start">
            <div>
              <div className={`inline-flex items-center gap-2 px-4 py-1.5 rounded-full border mb-3 ${rankStyle.bg} ${rankStyle.border} ${rankStyle.glow}`}>
                <span className={`material-symbols-outlined text-base ${rankStyle.text}`}>military_tech</span>
                <span className={`font-accent text-sm uppercase tracking-widest ${rankStyle.text}`}>{rankName}</span>
              </div>
              <h3 className="font-accent text-2xl lg:text-3xl uppercase leading-none mb-1 text-white">
                {totalXP.toLocaleString()} XP
              </h3>
              <p className="text-slate-500 font-medium text-sm">
                {nextRank ? `${xpToNext.toLocaleString()} XP until ${nextRank}` : "Max rank achieved! 🏆"}
              </p>
            </div>
            <div className="font-accent text-primary text-3xl lg:text-4xl">{Math.round(levelProgress)}%</div>
          </div>

          {/* XP bar with milestone ticks */}
          <div>
            <div className="relative w-full h-3 lg:h-4 bg-white/5 rounded-full overflow-hidden">
              <div
                className="h-full bg-primary shadow-[0_0_15px_rgba(217,255,0,0.5)] transition-all duration-700"
                style={{ width: `${levelProgress}%` }}
              />
              {/* Milestone markers at 25%, 50%, 75% */}
              {[25, 50, 75].map((pct) => (
                <div key={pct} className="absolute top-0 bottom-0 w-px bg-black/40" style={{ left: `${pct}%` }} />
              ))}
            </div>
            <p className="text-slate-600 text-xs mt-2 font-label uppercase tracking-widest">
              XP rank · only task completions count
            </p>
          </div>

          {/* Mini sub-stats row */}
          <div className="grid grid-cols-4 gap-3">
            {[
              { icon: "leaderboard", label: "Rank", value: rank > 0 ? `#${rank}` : "—" },
              { icon: "local_fire_department", label: "Streak", value: `${streakDays}d` },
              { icon: "task_alt", label: "Ongoing / Completed Tasks", value: `${tasksCompleted}/${tasksEnrolled}` },
              { icon: "workspace_premium", label: "Badges", value: badgeCount },
            ].map((s) => (
              <div key={s.label} className="bg-white/[0.02] rounded-xl p-3 text-center border border-white/[0.04]">
                <span className="material-symbols-outlined text-primary text-lg mb-1 block">{s.icon}</span>
                <p className="font-accent text-lg leading-none text-white">{s.value}</p>
                <p className="text-slate-600 text-[9px] uppercase tracking-widest font-label mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Quick Stats 2×2 — 4 col desktop */}
        <div className="col-span-12 lg:col-span-4 grid grid-cols-2 gap-3 lg:gap-4">
          {[
            { icon: "leaderboard", label: "Rank", value: rank > 0 ? `#${rank}` : "—", color: "text-primary", href: "/student/leaderboard" },
            { icon: "local_fire_department", label: "Streak", value: `${streakDays}d`, color: "text-orange-400", href: null },
            { icon: "task_alt", label: "Ongoing / Completed Tasks", value: `${tasksCompleted}/${tasksEnrolled}`, color: "text-blue-400", href: "/student/tasks" },
            { icon: "workspace_premium", label: "Badges", value: String(badgeCount), color: "text-purple-400", href: "/student/profile" },
          ].map((s) => {
            const Wrapper = s.href ? Link : "div";
            return (
              <Wrapper key={s.label} href={s.href as string} className="bg-[#161616] border border-white/[0.04] rounded-2xl p-4 lg:p-5 flex flex-col justify-between hover:border-white/10 hover:-translate-y-0.5 transition-all duration-200">
                <span className={`material-symbols-outlined text-xl mb-2 ${s.color}`}>{s.icon}</span>
                <p className="font-accent text-2xl text-white">{s.value}</p>
                <p className="text-slate-500 text-[10px] uppercase tracking-widest font-label">{s.label}</p>
              </Wrapper>
            );
          })}
        </div>

        {/* ── ROW 2 ── */}
        <SpinWidget />
        <ActiveTasksWidget />
        <LeaderboardPodiumWidget currentUserId={user?.id} />

        {/* ── ROW 3 ── */}
        <NextRewardWidget currentPoints={totalPts} />
        <TrendingTasksWidget />

      </div>
    </main>
  );
}
