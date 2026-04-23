"use client";

/**
 * /admin/spin-config — Configurable Spin Wheel
 *
 * Admin configures exactly 6 wheel slots:
 *   • Type: BETTER_LUCK | SPIN_AGAIN | XP_BONUS | POINTS_BONUS | VOUCHER
 *   • Probability: each slot gets a %, all 6 must sum to 100
 *   • VOUCHER: pick a marketplace reward and reserve N units from stock
 *
 * Saving immediately activates the config; students see it on next spin.
 */

import { useState, useEffect } from "react";
import { useWheelConfig, useSaveWheelConfig } from "@/hooks/useSupabase";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import type { WheelSlot, WheelSlotType } from "@/types/api";

// ─── Constants ───────────────────────────────────────────────────────────────

const SLOT_TYPES: { value: WheelSlotType; label: string; icon: string; desc: string }[] = [
  { value: "BETTER_LUCK",   label: "Better Luck Next Time", icon: "😔", desc: "No prize — consolation segment" },
  { value: "SPIN_AGAIN",    label: "Spin Again",            icon: "🎰", desc: "Student gets an immediate free re-spin" },
  { value: "XP_BONUS",      label: "XP Bonus",              icon: "⚡", desc: "Awards a fixed XP amount" },
  { value: "POINTS_BONUS",  label: "Points Bonus",          icon: "💰", desc: "Awards a fixed points amount" },
  { value: "VOUCHER",       label: "Voucher / Reward",      icon: "🎟️", desc: "Auto-redeems a marketplace reward" },
];

const DEFAULT_COLORS = ["#a855f7", "#22c55e", "#1e293b", "#f59e0b", "#ef4444", "#ccff00"];
const DEFAULT_TEXT   = ["#fff",    "#fff",    "#64748b", "#000",    "#fff",    "#000"  ];

const EMPTY_SLOT = (idx: number): WheelSlot => ({
  slot:        idx,
  type:        "BETTER_LUCK",
  label:       "Better Luck",
  icon:        "😔",
  color:       DEFAULT_COLORS[idx],
  probability: idx === 0 ? 100 : 0,
});

// ─── Helpers ─────────────────────────────────────────────────────────────────

function makeLabel(slot: WheelSlot, rewardName?: string): string {
  switch (slot.type) {
    case "BETTER_LUCK":  return "Better Luck";
    case "SPIN_AGAIN":   return "Spin Again!";
    case "XP_BONUS":     return `+${slot.xp_amount ?? 0} XP`;
    case "POINTS_BONUS": return `+${slot.points_amount ?? 0} Pts`;
    case "VOUCHER":      return rewardName ? (rewardName.length > 10 ? rewardName.slice(0, 9) + "…" : rewardName) : "Voucher";
    default:             return "?";
  }
}


// ─── Mini wheel preview (canvas) ─────────────────────────────────────────────

function WheelPreview({ slots }: { slots: WheelSlot[] }) {
  useEffect(() => {
    const canvas = document.getElementById("wheel-preview-canvas") as HTMLCanvasElement | null;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const cx = canvas.width / 2, cy = canvas.height / 2, r = cx - 6;
    const n = slots.length;
    const slice = (2 * Math.PI) / n;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    slots.forEach((seg, i) => {
      const sa = i * slice - Math.PI / 2;
      const ea = sa + slice;
      const mid = (sa + ea) / 2;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, sa, ea);
      ctx.closePath();
      ctx.fillStyle = seg.color;
      ctx.fill();
      ctx.strokeStyle = "#080808";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      const lr = r * 0.62;
      ctx.save();
      ctx.translate(cx + Math.cos(mid) * lr, cy + Math.sin(mid) * lr);
      ctx.rotate(mid + Math.PI / 2);
      ctx.font = "14px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(seg.icon, 0, -14);
      ctx.font = "bold 8px sans-serif";
      ctx.fillStyle = DEFAULT_TEXT[i] ?? "#fff";
      const lbl = seg.label;
      lbl.split("\n").forEach((line, li, arr) => {
        ctx.fillText(line, 0, li * 9 - (arr.length - 1) * 4.5);
      });
      ctx.restore();
    });

    // Hub
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, 2 * Math.PI);
    ctx.fillStyle = "#ccff00";
    ctx.fill();
    ctx.font = "bold 11px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#000";
    ctx.fillText("⚡", cx, cy);
  }, [slots]);

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative">
        {/* Needle */}
        <div className="absolute -top-1 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center">
          <div className="w-3 h-6" style={{
            background: "linear-gradient(180deg,#ccff00,#70a800)",
            clipPath: "polygon(50% 100%,0% 0%,100% 0%)",
            filter: "drop-shadow(0 0 4px #ccff00aa)",
          }} />
          <div className="w-3 h-3 rounded-full bg-primary border border-[#161616] -mt-0.5" />
        </div>
        <canvas id="wheel-preview-canvas" width={200} height={200} className="rounded-full mt-3" />
      </div>
      <p className="text-slate-600 text-[10px] font-label uppercase tracking-widest">Live Preview</p>
    </div>
  );
}

// ─── Slot Row ─────────────────────────────────────────────────────────────────

interface Reward { id: string; name: string; stock: number; category: string; }

function SlotRow({
  slot, idx, rewards, onChange,
}: {
  slot: WheelSlot;
  idx: number;
  rewards: Reward[];
  onChange: (updated: WheelSlot) => void;
}) {
  const set = (patch: Partial<WheelSlot>) => onChange({ ...slot, ...patch });

  const selectedReward = rewards.find(r => r.id === slot.reward_id);

  const handleTypeChange = (type: WheelSlotType) => {
    const info = SLOT_TYPES.find(t => t.value === type)!;
    set({
      type,
      icon:  info.icon,
      label: makeLabel({ ...slot, type } as WheelSlot),
      reward_id: type === "VOUCHER" ? slot.reward_id : undefined,
      wheel_stock: type === "VOUCHER" ? slot.wheel_stock : undefined,
      xp_amount: type === "XP_BONUS" ? (slot.xp_amount ?? 100) : undefined,
      points_amount: type === "POINTS_BONUS" ? (slot.points_amount ?? 50) : undefined,
    });
  };

  return (
    <div className="bg-[#141414] border border-[#222] rounded-2xl p-5 flex flex-col gap-4">
      {/* ── Header ── */}
      <div className="flex items-center gap-3">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center text-lg flex-shrink-0 border"
          style={{ background: `${slot.color}20`, borderColor: `${slot.color}40` }}
        >
          {slot.icon}
        </div>
        <span className="font-bold text-white text-sm">Slot {idx + 1}</span>
        {/* Color picker */}
        <div className="ml-auto flex items-center gap-2">
          <label className="text-slate-600 text-[10px] uppercase tracking-widest font-label">Color</label>
          <input
            type="color"
            value={slot.color}
            onChange={e => set({ color: e.target.value })}
            className="w-8 h-8 rounded-lg border border-[#333] bg-transparent cursor-pointer p-0.5"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {/* Type */}
        <div className="xl:col-span-2">
          <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">Type</label>
          <select
            value={slot.type}
            onChange={e => handleTypeChange(e.target.value as WheelSlotType)}
            className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-primary transition-colors"
          >
            {SLOT_TYPES.map(t => (
              <option key={t.value} value={t.value}>{t.icon} {t.label}</option>
            ))}
          </select>
        </div>

        {/* Probability */}
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">
            Probability %
          </label>
          <input
            type="number"
            min="0"
            max="100"
            value={slot.probability}
            onChange={e => set({ probability: Math.max(0, Math.min(100, Number(e.target.value))) })}
            className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-primary transition-colors"
          />
        </div>

        {/* XP amount (XP_BONUS only) */}
        {slot.type === "XP_BONUS" && (
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">
              XP Amount
            </label>
            <input
              type="number"
              min="1"
              value={slot.xp_amount ?? ""}
              onChange={e => set({ xp_amount: Number(e.target.value), label: `+${e.target.value} XP` })}
              placeholder="e.g. 100"
              className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-primary transition-colors"
            />
          </div>
        )}

        {/* Points amount (POINTS_BONUS only) */}
        {slot.type === "POINTS_BONUS" && (
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">
              Points Amount
            </label>
            <input
              type="number"
              min="1"
              value={slot.points_amount ?? ""}
              onChange={e => set({ points_amount: Number(e.target.value), label: `+${e.target.value} Pts` })}
              placeholder="e.g. 50"
              className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-primary transition-colors"
            />
          </div>
        )}
      </div>

      {/* VOUCHER extra fields */}
      {slot.type === "VOUCHER" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-[#1e1e1e]">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">
              Choose Reward (from Marketplace)
            </label>
            <select
              value={slot.reward_id ?? ""}
              onChange={e => {
                const rw = rewards.find(r => r.id === e.target.value);
                set({
                  reward_id: e.target.value || undefined,
                  label: rw ? makeLabel({ ...slot, type: "VOUCHER" } as WheelSlot, rw.name) : "Voucher",
                  reward_name: rw?.name,
                });
              }}
              className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-primary transition-colors"
            >
              <option value="">— Select reward —</option>
              {rewards.filter(r => r.stock > 0).map(r => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.stock} in stock)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1.5">
              Units Reserved for Wheel
              {selectedReward && (
                <span className="ml-2 normal-case text-slate-600 font-normal">
                  (max {selectedReward.stock})
                </span>
              )}
            </label>
            <input
              type="number"
              min="1"
              max={selectedReward?.stock ?? 9999}
              value={slot.wheel_stock ?? ""}
              onChange={e => set({ wheel_stock: Number(e.target.value) })}
              placeholder="How many units"
              className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-3 py-2.5 text-sm text-white outline-none focus:border-primary transition-colors"
            />
            {selectedReward && (slot.wheel_stock ?? 0) > selectedReward.stock && (
              <p className="text-rose-400 text-xs mt-1">
                Exceeds available stock ({selectedReward.stock} units)
              </p>
            )}
          </div>

          {selectedReward && (
            <div className="sm:col-span-2 flex items-center gap-2 bg-amber-500/5 border border-amber-500/15 rounded-xl px-4 py-3 text-xs text-amber-400/80">
              <span className="material-symbols-outlined text-[14px] flex-shrink-0">info</span>
              Saving will deduct <strong>{slot.wheel_stock ?? 0}</strong> units from{" "}
              <strong>{selectedReward.name}</strong>'s marketplace stock. Unused units are
              returned when the config is replaced.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Probability Bar ──────────────────────────────────────────────────────────

function ProbabilityBar({ slots }: { slots: WheelSlot[] }) {
  const total = slots.reduce((s, sl) => s + sl.probability, 0);
  const ok    = total === 100;
  return (
    <div className="bg-[#141414] border border-[#222] rounded-2xl p-5">
      <div className="flex items-center justify-between mb-3">
        <span className="font-label text-xs uppercase tracking-widest text-slate-500">
          Total Probability
        </span>
        <span className={`font-black text-2xl tabular-nums ${ok ? "text-primary" : "text-rose-400"}`}>
          {total}%
        </span>
      </div>
      <div className="h-3 bg-[#0d0d0d] rounded-full overflow-hidden flex">
        {slots.map((sl, i) => (
          sl.probability > 0 ? (
            <div
              key={i}
              style={{ width: `${sl.probability}%`, background: sl.color }}
              className="h-full transition-all duration-300"
              title={`${sl.label}: ${sl.probability}%`}
            />
          ) : null
        ))}
      </div>
      <div className="flex flex-wrap gap-2 mt-3">
        {slots.map((sl, i) => (
          <span key={i} className="flex items-center gap-1 text-[10px] font-label font-bold text-slate-500">
            <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: sl.color }} />
            {sl.icon} {sl.probability}%
          </span>
        ))}
      </div>
      {!ok && (
        <p className="text-rose-400 text-xs mt-3 flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[14px]">error</span>
          Must sum to exactly 100% (currently {total}%)
        </p>
      )}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminSpinConfigPage() {
  const { data: existingConfig, isLoading: configLoading } = useWheelConfig();
  const saveMutation = useSaveWheelConfig();

  // Fetch all active rewards for voucher picker
  const { data: rewards = [] } = useQuery<Reward[]>({
    queryKey: ["admin-rewards-for-wheel"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("reward")
        .select("id, name, stock, category")
        .eq("is_active", true)
        .gt("stock", 0)
        .order("name");
      if (error) throw new Error(error.message);
      return (data ?? []) as Reward[];
    },
  });

  const [slots, setSlots] = useState<WheelSlot[]>(() =>
    Array.from({ length: 6 }, (_, i) => EMPTY_SLOT(i))
  );
  const [saved, setSaved] = useState(false);
  const [err,   setErr]   = useState<string | null>(null);

  // Hydrate from existing config when loaded
  useEffect(() => {
    if (existingConfig?.slots && existingConfig.slots.length === 6) {
      setSlots(existingConfig.slots);
    }
  }, [existingConfig]);

  const total = slots.reduce((s, sl) => s + sl.probability, 0);
  const canSave = total === 100 && !saveMutation.isPending;

  const updateSlot = (idx: number, updated: WheelSlot) => {
    setSlots(prev => prev.map((s, i) => i === idx ? updated : s));
    setSaved(false);
    setErr(null);
  };

  const handleSave = async () => {
    setErr(null);
    setSaved(false);
    // Validate voucher slots
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (s.type === "VOUCHER") {
        if (!s.reward_id) { setErr(`Slot ${i + 1}: choose a reward for Voucher type.`); return; }
        if (!s.wheel_stock || s.wheel_stock < 1) { setErr(`Slot ${i + 1}: wheel stock must be at least 1.`); return; }
        const rw = rewards.find(r => r.id === s.reward_id);
        if (rw && s.wheel_stock > rw.stock) { setErr(`Slot ${i + 1}: wheel stock exceeds marketplace stock (${rw.stock}).`); return; }
      }
      if (s.type === "XP_BONUS" && (!s.xp_amount || s.xp_amount < 1)) {
        setErr(`Slot ${i + 1}: enter XP amount.`); return;
      }
      if (s.type === "POINTS_BONUS" && (!s.points_amount || s.points_amount < 1)) {
        setErr(`Slot ${i + 1}: enter Points amount.`); return;
      }
    }
    try {
      await saveMutation.mutateAsync(slots);
      setSaved(true);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed to save config.");
    }
  };

  // Distribute 100% evenly across all 6 slots
  const distributeEvenly = () => {
    const base = Math.floor(100 / 6); // 16
    const rem  = 100 - base * 6;      // remainder = 4
    setSlots(prev => prev.map((s, i) => ({
      ...s,
      probability: base + (i < rem ? 1 : 0),
    })));
  };

  return (
    <main className="min-h-screen min-w-0">
      {/* ── Header ── */}
      <header className="p-8 lg:p-12 pb-4">
        <span className="font-label text-xs uppercase tracking-[0.3em] text-primary mb-2 block">
          Admin Panel
        </span>
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div>
            <h2 className="text-3xl lg:text-4xl font-extrabold text-white tracking-tight flex items-center gap-3">
              <span className="text-3xl">🎡</span>
              Spin Wheel Config
            </h2>
            <p className="text-slate-400 mt-1 text-lg">
              Configure exactly 6 wheel slots. Probabilities must sum to 100%.
            </p>
          </div>
          <div className="flex items-center gap-3 flex-shrink-0">
            <button
              onClick={distributeEvenly}
              className="flex items-center gap-2 px-5 py-3 rounded-xl border border-[#2a2a2a] text-slate-400 hover:text-white font-medium text-sm transition-all"
            >
              <span className="material-symbols-outlined text-[18px]">equalizer</span>
              Distribute Evenly
            </button>
            <button
              id="save-wheel-config-btn"
              onClick={handleSave}
              disabled={!canSave}
              className={`flex items-center gap-2 px-7 py-3 rounded-xl font-bold transition-all ${
                canSave
                  ? "bg-primary text-black hover:brightness-110 shadow-[0_0_20px_rgba(204,255,0,0.2)]"
                  : "bg-[#1a1a1a] text-slate-600 cursor-not-allowed"
              }`}
            >
              {saveMutation.isPending
                ? <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                : <span className="material-symbols-outlined text-[18px]">save</span>
              }
              {saveMutation.isPending ? "Saving…" : "Save & Activate"}
            </button>
          </div>
        </div>

        {/* Status messages */}
        {saved && (
          <div className="mt-4 flex items-center gap-2 px-5 py-3 rounded-xl bg-primary/10 border border-primary/20 text-primary text-sm font-medium">
            <span className="material-symbols-outlined text-[18px]">check_circle</span>
            Wheel configuration saved and activated! Students will see it on their next spin.
          </div>
        )}
        {err && (
          <div className="mt-4 flex items-center gap-2 px-5 py-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm">
            <span className="material-symbols-outlined text-[18px]">error</span>
            {err}
          </div>
        )}
      </header>

      <div className="px-8 lg:px-12 pb-12 flex flex-col xl:flex-row gap-8 items-start">

        {/* ── Left: Slot editor (6 rows) ── */}
        <div className="flex-1 min-w-0 space-y-4">
          {configLoading ? (
            <div className="flex items-center justify-center py-20 gap-3">
              <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              <span className="text-slate-600 text-sm">Loading current config…</span>
            </div>
          ) : (
            slots.map((slot, idx) => (
              <SlotRow
                key={idx}
                slot={slot}
                idx={idx}
                rewards={rewards}
                onChange={(updated) => updateSlot(idx, updated)}
              />
            ))
          )}
        </div>

        {/* ── Right: Preview + probability summary ── */}
        <div className="xl:w-72 flex-shrink-0 space-y-6 xl:sticky xl:top-20">
          <div className="bg-[#141414] border border-[#222] rounded-2xl p-6">
            <WheelPreview slots={slots} />
          </div>
          <ProbabilityBar slots={slots} />

          {/* How it works info box */}
          <div className="bg-[#141414] border border-[#222] rounded-2xl p-5 space-y-3">
            <h4 className="font-headline font-black text-sm text-white flex items-center gap-2">
              <span className="material-symbols-outlined text-primary text-base">info</span>
              How It Works
            </h4>
            {[
              { icon: "percent", text: "Probabilities are server-side weighted — students cannot see or manipulate them." },
              { icon: "inventory_2", text: "Voucher units are deducted from marketplace stock when you save. Unused units are returned when you reconfigure." },
              { icon: "block", text: "If a Voucher slot runs out of stock, its probability is zeroed and redistributed automatically." },
              { icon: "schedule", text: "24h cooldown per student still applies regardless of wheel config." },
            ].map(item => (
              <div key={item.icon} className="flex items-start gap-2 text-xs text-slate-500">
                <span className="material-symbols-outlined text-primary/50 text-[14px] flex-shrink-0 mt-0.5">{item.icon}</span>
                <span>{item.text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
