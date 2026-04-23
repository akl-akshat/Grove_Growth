"use client";

/**
 * /student/spin — Dynamic Spin The Wheel
 *
 * Loads the admin-configured 6-slot wheel from wheel_config.
 * Falls back to hardcoded segments when no config is saved yet.
 * Server decides the winner (100% server-side via student_spin_wheel() RPC).
 * Animation lands on the EXACT slot the server chose — no mismatch possible.
 * 1 spin per 24 hours (resets midnight UTC). SPIN_AGAIN grants a free re-spin.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useSpinWheel, useLastSpin, useCurrentUser, useWheelConfig } from "@/hooks/useSupabase";
import type { SpinResult, WheelSlot } from "@/types/api";

// ─── Default segments (when no admin config exists) ───────────────────────────

const DEFAULT_SEGMENTS: WheelSlot[] = [
  { slot: 0, type: "XP_BONUS",      label: "XP\nBonus",     icon: "⚡", color: "#a855f7", probability: 25, xp_amount: 100 },
  { slot: 1, type: "POINTS_BONUS",  label: "Points\nBonus", icon: "💰", color: "#22c55e", probability: 20, points_amount: 50 },
  { slot: 2, type: "BETTER_LUCK",   label: "Better\nLuck",  icon: "🍀", color: "#1e293b", probability: 20 },
  { slot: 3, type: "SPIN_AGAIN",    label: "Spin\nAgain",   icon: "🎰", color: "#ccff00", probability: 20 },
  { slot: 4, type: "VOUCHER",       label: "Mystery\nGift",  icon: "🎟️", color: "#f59e0b", probability: 10 },
  { slot: 5, type: "VOUCHER",       label: "Grand\nPrize",  icon: "🏆", color: "#ef4444", probability: 5  },
];

// ─── Generic display labels (no amounts, no reward names) ────────────────────
// Up to 6 unique names for VOUCHER slots so multiple vouchers look distinct
const VOUCHER_WHEEL_NAMES = [
  "Mystery\nGift",
  "Grand\nPrize",
  "Special\nReward",
  "Top\nPrize",
  "Mega\nGift",
  "Jackpot",
];

function getWheelDisplayLabel(slot: WheelSlot, voucherIndex: number): string {
  switch (slot.type) {
    case "XP_BONUS":     return "XP\nBonus";
    case "POINTS_BONUS": return "Points\nBonus";
    case "BETTER_LUCK":  return "Better\nLuck";
    case "SPIN_AGAIN":   return "Spin\nAgain";
    case "VOUCHER":      return VOUCHER_WHEEL_NAMES[voucherIndex] ?? "Gift\nPrize";
    default:             return "Prize";
  }
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function msUntilMidnightUTC() {
  const m = new Date();
  m.setUTCHours(24, 0, 0, 0);
  return m.getTime() - Date.now();
}
function fmtCountdown(ms: number) {
  const s  = Math.max(0, Math.floor(ms / 1000));
  const h  = Math.floor(s / 3600);
  const m  = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return [h, m, ss].map(v => String(v).padStart(2, "0")).join(":");
}

function segmentTextColor(hex: string): string {
  // Quick luminance check so text is always readable
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.55 ? "#000" : "#fff";
}

// ─── Canvas draw ──────────────────────────────────────────────────────────────

function drawWheel(
  canvas: HTMLCanvasElement,
  segments: WheelSlot[],
  rotation: number,
  highlightIdx: number | null,
) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const r  = cx - 6;
  const n  = segments.length;
  const slice = (2 * Math.PI) / n;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Outer glow ring
  ctx.save();
  ctx.shadowColor = "#ccff00";
  ctx.shadowBlur  = 20;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 5, 0, 2 * Math.PI);
  ctx.strokeStyle = "rgba(204,255,0,0.12)";
  ctx.lineWidth   = 3;
  ctx.stroke();
  ctx.restore();

  segments.forEach((seg, i) => {
    const sa  = rotation + i * slice - Math.PI / 2;
    const ea  = sa + slice;
    const mid = (sa + ea) / 2;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, sa, ea);
    ctx.closePath();
    ctx.fillStyle = seg.color;
    if (i === highlightIdx) { ctx.shadowColor = seg.color; ctx.shadowBlur = 18; }
    ctx.fill();
    ctx.strokeStyle = "#080808";
    ctx.lineWidth   = 2;
    ctx.stroke();
    ctx.restore();

    const lr = r * 0.62;
    const lx = cx + Math.cos(mid) * lr;
    const ly = cy + Math.sin(mid) * lr;
    const tc = segmentTextColor(seg.color);

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(mid + Math.PI / 2);
    ctx.font = "18px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(seg.icon, 0, -20);
    ctx.font      = "bold 10px 'Inter', sans-serif";
    ctx.fillStyle = tc;
    seg.label.split("\n").forEach((line, li, arr) => {
      ctx.fillText(line, 0, li * 13 - (arr.length - 1) * 6.5);
    });
    ctx.restore();
  });

  // Hub
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 26);
  g.addColorStop(0, "#ccff00");
  g.addColorStop(1, "#70a800");
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, 2 * Math.PI);
  ctx.fillStyle   = g;
  ctx.shadowColor = "#ccff00";
  ctx.shadowBlur  = 14;
  ctx.fill();
  ctx.font          = "bold 15px sans-serif";
  ctx.textAlign     = "center";
  ctx.textBaseline  = "middle";
  ctx.fillStyle     = "#000";
  ctx.fillText("⚡", cx, cy);
}

// ─── Prize Modal ──────────────────────────────────────────────────────────────

function PrizeModal({
  result, segment, onClose, onSpinAgain,
}: {
  result: SpinResult;
  segment: WheelSlot;
  onClose: () => void;
  onSpinAgain?: () => void;
}) {
  const isLoss    = result.slot_type === "BETTER_LUCK";
  const isVoucher = result.slot_type === "VOUCHER";
  const isRepin   = result.free_spin;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="bg-[#161616] border rounded-3xl p-8 max-w-sm w-full text-center shadow-2xl animate-in zoom-in-95 duration-200"
        style={{ borderColor: `${segment.color}40` }}
      >
        {/* Icon */}
        <div
          className="w-20 h-20 rounded-2xl mx-auto flex items-center justify-center text-4xl mb-5 border-2"
          style={{
            background:   `${segment.color}15`,
            borderColor:  `${segment.color}40`,
            boxShadow:    `0 0 24px ${segment.color}30`,
          }}
        >
          {segment.icon}
        </div>

        <p className="font-label text-[10px] uppercase tracking-widest mb-1" style={{ color: segment.color }}>
          {isLoss ? "Oh no…" : "Congratulations!"}
        </p>
        <h2 className="font-headline text-2xl font-black mb-2 leading-tight">{result.prize_label}</h2>
        <p className="text-slate-400 text-sm mb-5">{result.message}</p>

        {/* Rewards earned */}
        {(result.points_won > 0 || result.xp_won > 0) && (
          <div className="flex justify-center gap-3 mb-5">
            {result.points_won > 0 && (
              <div className="bg-green-500/10 border border-green-500/20 rounded-xl px-4 py-2">
                <p className="text-green-400 font-black text-xl">+{result.points_won}</p>
                <p className="text-green-400/50 text-[9px] font-label uppercase tracking-widest">Points</p>
              </div>
            )}
            {result.xp_won > 0 && (
              <div className="bg-violet-500/10 border border-violet-500/20 rounded-xl px-4 py-2">
                <p className="text-violet-400 font-black text-xl">+{result.xp_won}</p>
                <p className="text-violet-400/50 text-[9px] font-label uppercase tracking-widest">XP</p>
              </div>
            )}
          </div>
        )}

        {/* Voucher info — COUPON: show code + expiry immediately */}
        {isVoucher && result.coupon_code && (() => {
          const exp = result.coupon_expires_at;
          const daysLeft = exp
            ? Math.ceil((new Date(exp).getTime() - Date.now()) / 86_400_000)
            : null;
          const expiryUrgent = daysLeft !== null && daysLeft <= 7;
          return (
            <div className="mb-5 text-left">
              <div className="flex items-center gap-2 text-primary mb-2">
                <span className="material-symbols-outlined text-base">confirmation_number</span>
                <p className="font-bold text-sm">Your coupon code — use it now!</p>
              </div>
              <div className="relative bg-black/40 border border-primary/30 rounded-xl px-4 py-3 flex items-center gap-3 mb-2">
                <p className="font-mono font-black text-primary text-lg tracking-widest flex-1 break-all select-all">
                  {result.coupon_code}
                </p>
                <button
                  onClick={() => navigator.clipboard.writeText(result.coupon_code!)}
                  className="text-primary/60 hover:text-primary transition-colors flex-shrink-0"
                  title="Copy code"
                >
                  <span className="material-symbols-outlined text-xl">content_copy</span>
                </button>
              </div>
              {exp ? (
                <div className={`flex items-center gap-1.5 text-[11px] font-label px-2 py-1 rounded-lg ${
                  expiryUrgent
                    ? "bg-amber-500/10 border border-amber-500/20 text-amber-400"
                    : "bg-slate-800/50 text-slate-500"
                }`}>
                  <span className="material-symbols-outlined text-[13px]">
                    {expiryUrgent ? "warning" : "schedule"}
                  </span>
                  {expiryUrgent
                    ? `Expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"} — use it soon!`
                    : `Valid until ${new Date(exp).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`
                  }
                </div>
              ) : (
                <p className="text-slate-500 text-[10px] font-label">
                  Also visible in My Redemptions → FULFILLED tab.
                </p>
              )}
            </div>
          );
        })()}

        {/* Voucher info — MANUAL or coupon fallback: pending admin */}
        {isVoucher && result.redemption_id && !result.coupon_code && (
          <div className="flex items-start gap-3 bg-primary/10 border border-primary/20 rounded-xl px-4 py-3 text-left mb-5">
            <span className="material-symbols-outlined text-primary text-xl flex-shrink-0 mt-0.5">check_circle</span>
            <div>
              <p className="text-primary font-bold text-sm leading-tight">Redemption auto-submitted!</p>
              <p className="text-slate-400 text-[11px] mt-0.5">
                Your voucher has been sent to an admin for approval.{" "}
                <span className="text-primary/80">No points deducted.</span>{" "}
                You'll be notified once approved.
              </p>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2">
          {isRepin && onSpinAgain && (
            <button
              id="spin-again-btn"
              onClick={() => { onClose(); setTimeout(onSpinAgain, 250); }}
              className="w-full py-3 rounded-xl font-bold text-sm uppercase tracking-widest transition-all hover:brightness-110"
              style={{ background: segment.color, color: segmentTextColor(segment.color) }}
            >
              🎰 Spin Again Now!
            </button>
          )}
          <button
            id="prize-close-btn"
            onClick={onClose}
            className="w-full py-3 rounded-xl font-bold text-sm uppercase tracking-widest bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white transition-all"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function SpinPage() {
  const { data: currentUser }                 = useCurrentUser();
  const { data: lastSpin, refetch: refetchLS } = useLastSpin();
  const { data: wheelConfig }                 = useWheelConfig();
  const spinMutation                          = useSpinWheel();

  // Use admin config if available, otherwise fall back to defaults
  const segments: WheelSlot[] = (wheelConfig?.slots && wheelConfig.slots.length === 6)
    ? wheelConfig.slots
    : DEFAULT_SEGMENTS;

  // Build display-safe segments: no amounts, no reward names, unique voucher labels
  const displaySegments: WheelSlot[] = (() => {
    let vi = 0;
    return segments.map(seg => ({
      ...seg,
      label: getWheelDisplayLabel(seg, seg.type === "VOUCHER" ? vi++ : 0),
    }));
  })();

  const canvasRef    = useRef<HTMLCanvasElement>(null);
  const rotRef       = useRef(0);
  const animRef      = useRef<number | null>(null);
  const segsRef      = useRef(displaySegments);           // canvas always uses display labels
  useEffect(() => { segsRef.current = displaySegments; }, [JSON.stringify(displaySegments)]);

  const [isSpinning,   setIsSpinning]   = useState(false);
  const [highlightIdx, setHighlightIdx] = useState<number | null>(null);
  const [prizeResult,  setPrizeResult]  = useState<SpinResult | null>(null);
  const [winSegment,   setWinSegment]   = useState<WheelSlot | null>(null);
  const [showModal,    setShowModal]    = useState(false);
  const [countdown,    setCountdown]    = useState("");
  const [errToast,     setErrToast]     = useState<string | null>(null);

  // Countdown ticker
  useEffect(() => {
    const tick = () =>
      setCountdown(lastSpin && !lastSpin.free_spin ? fmtCountdown(msUntilMidnightUTC()) : "");
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [lastSpin]);

  // Redraw wheel whenever segments or rotation changes — always use display-safe labels
  useEffect(() => {
    if (canvasRef.current) drawWheel(canvasRef.current, displaySegments, rotRef.current, highlightIdx);
  });

  useEffect(() => () => { if (animRef.current) cancelAnimationFrame(animRef.current); }, []);

  // ── Animation ────────────────────────────────────────────────────────────────
  // The needle is fixed at the top (angle = -π/2).
  // Segment i's midpoint is drawn at: rotation + i*slice + slice/2 - π/2
  // For the needle to hit segment targetIdx, we need:
  //   rotation + targetIdx*slice + slice/2 - π/2 ≡ -π/2  (mod 2π)
  //   => rotation ≡ -targetIdx*slice - slice/2          (mod 2π)

  const animateSpin = useCallback((targetIdx: number, segs: WheelSlot[], onDone: () => void) => {
    const n     = segs.length;
    const slice = (2 * Math.PI) / n;
    const start = rotRef.current;

    const targetMid  = targetIdx * slice + slice / 2;
    const normalised = ((-targetMid) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
    const extraSpins = (5 + Math.floor(Math.random() * 4)) * 2 * Math.PI;
    const total      = Math.ceil(start / (2 * Math.PI)) * 2 * Math.PI + extraSpins + normalised;
    const duration   = 5000;
    const t0         = performance.now();

    function frame(now: number) {
      const t     = Math.min((now - t0) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 4);
      rotRef.current = start + (total - start) * eased;
      if (canvasRef.current) drawWheel(canvasRef.current, segsRef.current, rotRef.current, null);
      if (t < 1) {
        animRef.current = requestAnimationFrame(frame);
      } else {
        rotRef.current = total;
        if (canvasRef.current) drawWheel(canvasRef.current, segsRef.current, total, targetIdx);
        onDone();
      }
    }
    animRef.current = requestAnimationFrame(frame);
  }, []);

  // ── Spin handler ─────────────────────────────────────────────────────────────

  const handleSpin = useCallback(async () => {
    if (isSpinning) return;
    if (lastSpin && !lastSpin.free_spin) {
      setErrToast("You've already spun today! Come back tomorrow.");
      setTimeout(() => setErrToast(null), 4000);
      return;
    }
    setIsSpinning(true);
    setHighlightIdx(null);

    let res: SpinResult | null = null;
    let err: string | null = null;
    try { res = await spinMutation.mutateAsync(); }
    catch (e: unknown) { err = e instanceof Error ? e.message : "Spin failed."; }

    if (err || !res) {
      setIsSpinning(false);
      setErrToast(err ?? "Spin failed. Please try again.");
      setTimeout(() => setErrToast(null), 5000);
      return;
    }

    const winner   = res;
    // slot_index is 0-based directly matching the segments array
    const slotIdx  = winner.slot_index;
    const winSeg   = segsRef.current[slotIdx] ?? segsRef.current[0];

    animateSpin(slotIdx, segsRef.current, () => {
      setHighlightIdx(slotIdx);
      setIsSpinning(false);
      setPrizeResult(winner);
      setWinSegment(winSeg);
      setShowModal(true);
      refetchLS();
    });
  }, [isSpinning, lastSpin, spinMutation, animateSpin, refetchLS]);

  const canSpin     = !isSpinning && (!lastSpin || lastSpin.free_spin);
  const alreadySpun = !!lastSpin && !lastSpin.free_spin;
  const freeSpin    = !!lastSpin?.free_spin;

  return (
    <div className="min-h-screen bg-[#080808] text-[#f5f6f8] font-body">
      <main className="p-4 lg:p-8 min-w-0">

        {/* ── HEADER ── */}
        <header className="mb-8">
          <span className="font-label uppercase tracking-[0.3em] text-primary text-xs mb-2 block">
            Daily Fortune
          </span>
          <h1 className="font-headline text-4xl lg:text-5xl font-black tracking-tighter leading-none mb-2">
            SPIN THE <span className="italic text-primary">WHEEL.</span>
          </h1>
          <p className="text-slate-500 text-sm">
            One spin per day. Six prizes. Resets at midnight UTC.
          </p>
        </header>

        <div className="bento-grid">

          {/* ── WHEEL CARD — 7 cols ── */}
          <div className="col-span-12 lg:col-span-7 bg-[#161616] rounded-xl p-8 flex flex-col items-center gap-6">

            {/* Status badge */}
            {freeSpin ? (
              <div className="flex items-center gap-2 bg-primary/10 border border-primary/20 rounded-full px-4 py-1.5 animate-pulse">
                <span className="material-symbols-outlined text-primary text-sm">casino</span>
                <span className="font-label text-[10px] uppercase tracking-widest text-primary font-bold">
                  Free Spin Ready!
                </span>
              </div>
            ) : alreadySpun ? (
              <div className="flex items-center gap-2 bg-[#1a1a1a] border border-[#333] rounded-full px-4 py-1.5">
                <span className="material-symbols-outlined text-slate-500 text-sm">schedule</span>
                <span className="font-label text-[10px] uppercase tracking-widest text-slate-500 tabular-nums">
                  Next spin in {countdown}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-2 bg-primary/5 border border-primary/10 rounded-full px-4 py-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                <span className="font-label text-[10px] uppercase tracking-widest text-primary/60">
                  Ready to spin
                </span>
              </div>
            )}

            {/* Wheel + needle */}
            <div className="relative flex flex-col items-center">
              {/* Needle — fixed at top, wheel rotates beneath */}
              <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center">
                <div
                  className="w-4 h-9"
                  style={{
                    background: "linear-gradient(180deg, #ccff00, #70a800)",
                    clipPath:   "polygon(50% 100%, 0% 0%, 100% 0%)",
                    filter:     "drop-shadow(0 0 6px #ccff00aa)",
                  }}
                />
                <div className="w-4 h-4 rounded-full bg-primary border-2 border-[#161616] -mt-0.5 shadow-[0_0_8px_rgba(204,255,0,0.5)]" />
              </div>

              <canvas
                ref={canvasRef}
                id="spin-wheel-canvas"
                width={300}
                height={300}
                className="rounded-full mt-4 w-full max-w-[300px] h-auto"
              />
            </div>

            {/* Spin button */}
            <button
              id="spin-btn"
              onClick={handleSpin}
              disabled={!canSpin}
              className={`w-full md:w-auto px-10 py-4 rounded-xl font-headline font-black text-lg uppercase tracking-tight transition-all duration-300 ${
                canSpin
                  ? "bg-primary text-black hover:brightness-110 shadow-[0_0_24px_rgba(204,255,0,0.3)] hover:scale-105 active:scale-95"
                  : "bg-[#1a1a1a] text-slate-600 border border-[#333] cursor-not-allowed"
              }`}
            >
              {isSpinning ? (
                <span className="flex items-center gap-3">
                  <span className="w-5 h-5 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  Spinning…
                </span>
              ) : freeSpin    ? "🎰 Spin Again — Free!"
                : alreadySpun ? `⏳ ${countdown}`
                : "🎡 Spin the Wheel"}
            </button>

            {alreadySpun && !freeSpin && lastSpin?.prize_label && (
              <p className="text-slate-600 text-xs font-label">
                Today's result:{" "}
                <span className="text-primary font-bold">{lastSpin.prize_label}</span>
              </p>
            )}
          </div>

          {/* ── RIGHT PANEL — 5 cols ── */}
          <div className="col-span-12 lg:col-span-5 flex flex-col gap-4">

            {/* Stats */}
            <div className="bg-[#161616] rounded-xl p-6 grid grid-cols-2 gap-4">
              <div>
                <p className="font-label text-[9px] uppercase tracking-widest text-slate-500 mb-1">Your Points</p>
                <p className="font-headline font-black text-2xl text-white">
                  {(currentUser?.cached_points ?? 0).toLocaleString()}
                </p>
                <p className="text-[9px] text-slate-600 font-label uppercase tracking-wider">Spendable</p>
              </div>
              <div>
                <p className="font-label text-[9px] uppercase tracking-widest text-slate-500 mb-1">Your XP</p>
                <p className="font-headline font-black text-2xl text-primary">
                  {(currentUser?.cached_xp ?? 0).toLocaleString()}
                </p>
                <p className="text-[9px] text-slate-600 font-label uppercase tracking-wider">Never decreases</p>
              </div>
            </div>

            {/* How it works — replaces the removed prize-list panel */}
            <div className="bg-[#161616] rounded-xl p-6 flex-1">
              <h3 className="font-accent text-xs uppercase tracking-widest text-white mb-4 flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-base">info</span>
                How It Works
              </h3>
              <div className="space-y-3">
                {[
                  { icon: "schedule",      label: "1 spin per day",         sub: "Resets at midnight UTC" },
                  { icon: "bolt",          label: "XP or Points prizes",     sub: "Instantly credited on win" },
                  { icon: "casino",        label: "Spin Again option",       sub: "Some slots let you retry immediately" },
                  { icon: "card_giftcard", label: "Gift rewards available",  sub: "Win marketplace rewards directly" },
                  { icon: "lock",          label: "Surprise is the fun part",sub: "Prizes and odds are revealed only after you spin" },
                ].map(({ icon, label, sub }) => (
                  <div key={label} className="flex items-start gap-3">
                    <div className="size-8 rounded-lg bg-primary/10 border border-primary/10 flex items-center justify-center flex-shrink-0">
                      <span className="material-symbols-outlined text-primary text-base">{icon}</span>
                    </div>
                    <div>
                      <p className="text-sm font-bold text-white leading-tight">{label}</p>
                      <p className="text-[10px] text-slate-500 font-label">{sub}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Marketplace shortcut */}
            <Link
              href="/student/rewards"
              className="bg-primary/10 border border-primary/20 text-primary p-5 rounded-xl flex items-center justify-between group hover:bg-primary/20 transition-all"
            >
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-xl">redeem</span>
                <div>
                  <p className="font-bold text-sm uppercase tracking-tight">Browse Marketplace</p>
                  <p className="text-[10px] opacity-60 font-label">Spend your points on rewards</p>
                </div>
              </div>
              <span className="material-symbols-outlined group-hover:translate-x-1 transition-transform">
                arrow_forward
              </span>
            </Link>
          </div>
        </div>
      </main>

      {/* ── PRIZE MODAL ── */}
      {showModal && prizeResult && winSegment && (
        <PrizeModal
          result={prizeResult}
          segment={winSegment}
          onClose={() => { setShowModal(false); setPrizeResult(null); setHighlightIdx(null); setWinSegment(null); }}
          onSpinAgain={prizeResult.free_spin ? handleSpin : undefined}
        />
      )}

      {/* ── ERROR TOAST ── */}
      {errToast && (
        <div className="fixed bottom-24 lg:bottom-6 right-4 lg:right-6 left-4 lg:left-auto z-50 flex items-center gap-3 px-5 py-4 rounded-2xl border shadow-2xl max-w-sm animate-in slide-in-from-bottom-4 duration-300 bg-[#0a0f00] border-primary/30 text-primary">
          <span className="material-symbols-outlined text-xl flex-shrink-0">info</span>
          <p className="text-sm font-medium">{errToast}</p>
        </div>
      )}
    </div>
  );
}
