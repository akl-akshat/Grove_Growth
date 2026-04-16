"use client";

/**
 * /student/spin — Spin The Wheel
 *
 * Canvas-based wheel matching the site's dark bento aesthetic.
 * 6 weighted segments. Server picks the winner via RPC.
 * 1 spin per 24h. Option 6 grants a free immediate re-spin.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useSpinWheel, useLastSpin, useCurrentUser } from "@/hooks/useSupabase";
import type { SpinResult } from "@/types/api";

// ─── Wheel Config ─────────────────────────────────────────────────────────────

const SEGMENTS = [
  { index: 1, label: "XP\nBonus",      icon: "⚡", color: "#a855f7", textColor: "#fff" },
  { index: 2, label: "Points\nBonus",  icon: "💰", color: "#22c55e", textColor: "#fff" },
  { index: 3, label: "Better\nLuck",   icon: "🍀", color: "#1e293b", textColor: "#64748b" },
  { index: 4, label: "Voucher",        icon: "🎟️", color: "#f59e0b", textColor: "#000" },
  { index: 5, label: "Top\nVoucher",   icon: "🏆", color: "#ef4444", textColor: "#fff" },
  { index: 6, label: "Spin\nAgain!",   icon: "🎰", color: "#ccff00", textColor: "#000" },
];

const SLICE_ANGLE = (2 * Math.PI) / SEGMENTS.length;

function optionToSegIdx(opt: number) { return opt - 1; }

// ─── Canvas draw ──────────────────────────────────────────────────────────────

function drawWheel(canvas: HTMLCanvasElement, rotation: number, highlightIdx: number | null) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const cx = canvas.width / 2;
  const cy = canvas.height / 2;
  const r  = cx - 6;

  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Outer ring glow
  ctx.save();
  ctx.shadowColor = "#ccff00";
  ctx.shadowBlur = 20;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 5, 0, 2 * Math.PI);
  ctx.strokeStyle = "rgba(204,255,0,0.12)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  SEGMENTS.forEach((seg, i) => {
    const sa = rotation + i * SLICE_ANGLE - Math.PI / 2;
    const ea = sa + SLICE_ANGLE;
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
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    const lr = r * 0.62;
    const lx = cx + Math.cos(mid) * lr;
    const ly = cy + Math.sin(mid) * lr;

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(mid + Math.PI / 2);
    ctx.font = "18px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(seg.icon, 0, -20);
    ctx.font = "bold 10px 'Inter', sans-serif";
    ctx.fillStyle = seg.textColor;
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
  ctx.fillStyle = g;
  ctx.shadowColor = "#ccff00";
  ctx.shadowBlur = 14;
  ctx.fill();
  ctx.font = "bold 15px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#000";
  ctx.fillText("⚡", cx, cy);
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function msUntilMidnightUTC() {
  const m = new Date();
  m.setUTCHours(24, 0, 0, 0);
  return m.getTime() - Date.now();
}
function fmtCountdown(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60;
  return [h, m, ss].map((v) => String(v).padStart(2, "0")).join(":");
}

// ─── Prize Modal ──────────────────────────────────────────────────────────────

function PrizeModal({ result, onClose, onSpinAgain }: {
  result: SpinResult;
  onClose: () => void;
  onSpinAgain?: () => void;
}) {
  const seg = SEGMENTS[optionToSegIdx(result.option_index)];
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="bg-[#161616] border rounded-3xl p-8 max-w-sm w-full text-center shadow-2xl animate-in zoom-in-95 duration-200"
        style={{ borderColor: `${seg.color}40` }}
      >
        <div
          className="w-20 h-20 rounded-2xl mx-auto flex items-center justify-center text-4xl mb-5 border-2"
          style={{ background: `${seg.color}15`, borderColor: `${seg.color}40`, boxShadow: `0 0 24px ${seg.color}30` }}
        >
          {seg.icon}
        </div>

        <p className="font-label text-[10px] uppercase tracking-widest mb-1" style={{ color: seg.color }}>
          {result.option_index === 3 ? "Oh no…" : "Congratulations!"}
        </p>
        <h2 className="font-headline text-2xl font-black mb-2 leading-tight">{result.prize_label}</h2>
        <p className="text-slate-400 text-sm mb-4">{result.message}</p>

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

        <div className="flex flex-col gap-2">
          {result.free_spin && onSpinAgain && (
            <button id="spin-again-btn" onClick={() => { onClose(); setTimeout(onSpinAgain, 250); }}
              className="w-full py-3 rounded-xl font-bold text-sm uppercase tracking-widest transition-all hover:brightness-110"
              style={{ background: seg.color, color: "#000" }}>
              🎰 Spin Again Now!
            </button>
          )}
          {(result.option_index === 4 || result.option_index === 5) && (
            <div className="flex items-start gap-3 bg-primary/10 border border-primary/20 rounded-xl px-4 py-3 text-left">
              <span className="material-symbols-outlined text-primary text-xl flex-shrink-0 mt-0.5">check_circle</span>
              <div>
                <p className="text-primary font-bold text-sm leading-tight">Request sent to admin!</p>
                <p className="text-slate-400 text-[11px] mt-0.5">Your voucher has been auto-submitted for approval. <span className="text-primary/80">No points deducted.</span> You&apos;ll be notified once approved.</p>
              </div>
            </div>
          )}
          <button id="prize-close-btn" onClick={onClose}
            className="w-full py-3 rounded-xl font-bold text-sm uppercase tracking-widest bg-white/5 text-slate-400 hover:bg-white/10 hover:text-white transition-all">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function SpinPage() {
  const { data: currentUser } = useCurrentUser();
  const { data: lastSpin, refetch: refetchLastSpin } = useLastSpin();
  const spinMutation = useSpinWheel();

  const canvasRef     = useRef<HTMLCanvasElement>(null);
  const rotRef        = useRef(0);
  const animRef       = useRef<number | null>(null);

  const [isSpinning,   setIsSpinning]   = useState(false);
  const [highlightIdx, setHighlightIdx] = useState<number | null>(null);
  const [prizeResult,  setPrizeResult]  = useState<SpinResult | null>(null);
  const [showModal,    setShowModal]    = useState(false);
  const [countdown,    setCountdown]    = useState("");
  const [errToast,     setErrToast]     = useState<string | null>(null);

  // Countdown ticker
  useEffect(() => {
    const tick = () => setCountdown(lastSpin && !lastSpin.free_spin ? fmtCountdown(msUntilMidnightUTC()) : "");
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [lastSpin]);

  // Redraw on every render (rotation ref changes)
  useEffect(() => {
    if (canvasRef.current) drawWheel(canvasRef.current, rotRef.current, highlightIdx);
  });

  useEffect(() => () => { if (animRef.current) cancelAnimationFrame(animRef.current); }, []);

  const animateSpin = useCallback((targetIdx: number, onDone: () => void) => {
    const start = rotRef.current;
    // The midpoint of segment i is drawn at: rotation + i*SLICE + SLICE/2 - π/2
    // For the needle (at -π/2) to land on that midpoint we need: rotation = -targetMid
    // → normalised is the final rotation angle in [0, 2π) that achieves this.
    const targetMid = targetIdx * SLICE_ANGLE + SLICE_ANGLE / 2;
    const normalised = ((-targetMid) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
    // IMPORTANT: extra spins MUST be a whole integer so they don't add a
    // fractional phase offset on top of `normalised`. A float like 2.73 extra
    // full turns adds 0.73×2π of random drift, landing the needle on the
    // wrong segment. Math.floor() guarantees an exact multiple of 2π.
    const extraSpins = (5 + Math.floor(Math.random() * 4)) * 2 * Math.PI;
    const total = Math.ceil(start / (2 * Math.PI)) * 2 * Math.PI
      + extraSpins
      + normalised;
    const duration = 5000;
    const t0 = performance.now();

    function frame(now: number) {
      const t = Math.min((now - t0) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 4);
      rotRef.current = start + (total - start) * eased;
      if (canvasRef.current) drawWheel(canvasRef.current, rotRef.current, null);
      if (t < 1) { animRef.current = requestAnimationFrame(frame); }
      else { rotRef.current = total; if (canvasRef.current) drawWheel(canvasRef.current, total, targetIdx); onDone(); }
    }
    animRef.current = requestAnimationFrame(frame);
  }, []);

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

    const winner = res;
    animateSpin(optionToSegIdx(winner.option_index), () => {
      setHighlightIdx(optionToSegIdx(winner.option_index));
      setIsSpinning(false);
      setPrizeResult(winner);
      setShowModal(true);
      refetchLastSpin();
    });
  }, [isSpinning, lastSpin, spinMutation, animateSpin, refetchLastSpin]);

  const canSpin    = !isSpinning && (!lastSpin || lastSpin.free_spin);
  const alreadySpun = !!lastSpin && !lastSpin.free_spin;
  const freeSpin   = !!lastSpin?.free_spin;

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
                <span className="font-label text-[10px] uppercase tracking-widest text-primary font-bold">Free Spin Ready!</span>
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
                <span className="font-label text-[10px] uppercase tracking-widest text-primary/60">Ready to spin</span>
              </div>
            )}

            {/* Wheel + needle */}
            <div className="relative flex flex-col items-center">
              {/* Needle */}
              <div className="absolute -top-2 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center">
                <div
                  className="w-4 h-9"
                  style={{
                    background: "linear-gradient(180deg, #ccff00, #70a800)",
                    clipPath: "polygon(50% 100%, 0% 0%, 100% 0%)",
                    filter: "drop-shadow(0 0 6px #ccff00aa)",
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
              ) : freeSpin ? "🎰 Spin Again — Free!"
                : alreadySpun ? `⏳ ${countdown}`
                : "🎡 Spin the Wheel"}
            </button>

            {alreadySpun && !freeSpin && lastSpin?.prize_label && (
              <p className="text-slate-600 text-xs font-label">
                Today&apos;s result: <span className="text-primary font-bold">{lastSpin.prize_label}</span>
              </p>
            )}
          </div>

          {/* ── RIGHT PANEL — 5 cols ── */}
          <div className="col-span-12 lg:col-span-5 flex flex-col gap-4">

            {/* Stats */}
            <div className="bg-[#161616] rounded-xl p-6 grid grid-cols-2 gap-4">
              <div>
                <p className="font-label text-[9px] uppercase tracking-widest text-slate-500 mb-1">Your Points</p>
                <p className="font-headline font-black text-2xl text-white">{(currentUser?.cached_points ?? 0).toLocaleString()}</p>
                <p className="text-[9px] text-slate-600 font-label uppercase tracking-wider">Spendable</p>
              </div>
              <div>
                <p className="font-label text-[9px] uppercase tracking-widest text-slate-500 mb-1">Your XP</p>
                <p className="font-headline font-black text-2xl text-primary">{(currentUser?.cached_xp ?? 0).toLocaleString()}</p>
                <p className="text-[9px] text-slate-600 font-label uppercase tracking-wider">Never decreases</p>
              </div>
            </div>

            {/* How it works */}
            <div className="bg-[#161616] rounded-xl p-6 flex-1">
              <h3 className="font-accent text-sm uppercase tracking-widest text-white mb-4 flex items-center gap-2">
                <span className="material-symbols-outlined text-primary text-base">info</span>
                How It Works
              </h3>
              <div className="space-y-3">
                {[
                  { icon: "schedule",      label: "1 spin per day",            sub: "Resets at midnight UTC" },
                  { icon: "bolt",          label: "XP or Points prizes",        sub: "Instantly credited to your account" },
                  { icon: "casino",        label: "Spin Again option",          sub: "Lucky Option 6 gives a free retry" },
                  { icon: "card_giftcard", label: "Gift vouchers available",    sub: "Win marketplace rewards directly" },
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
              <span className="material-symbols-outlined group-hover:translate-x-1 transition-transform">arrow_forward</span>
            </Link>
          </div>

        </div>
      </main>

      {/* ── PRIZE MODAL ── */}
      {showModal && prizeResult && (
        <PrizeModal
          result={prizeResult}
          onClose={() => { setShowModal(false); setPrizeResult(null); setHighlightIdx(null); }}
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
