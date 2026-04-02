"use client";

import { useState } from "react";
import {
  useAllRewards,
  useCreateReward,
  useUpdateReward,
  useDeleteReward,
} from "@/hooks/useSupabase";
import type { Reward } from "@/types/api";
import type { CreateRewardInput } from "@/lib/api/queries";

// ─── Constants ───────────────────────────────────────────────────

const ICON_OPTIONS = [
  { value: "redeem",            label: "Gift / Voucher" },
  { value: "headphones",        label: "Headphones" },
  { value: "checkroom",         label: "Clothing / Merch" },
  { value: "confirmation_number", label: "Event Pass" },
  { value: "card_giftcard",     label: "Gift Card" },
  { value: "earbuds",           label: "Earbuds / Electronics" },
  { value: "restaurant",        label: "Food & Dining" },
  { value: "sports_esports",    label: "Gaming" },
  { value: "local_offer",       label: "Discount / Offer" },
  { value: "laptop",            label: "Laptop / Tech" },
];

const CATEGORY_OPTIONS = [
  "Vouchers", "Subscriptions", "Merch", "Experience", "Electronics", "Food", "Gaming", "Other",
];

// ─── Helpers ────────────────────────────────────────────────────

function stockBadge(stock: number): { label: string; class: string } {
  if (stock === 0) return { label: "Out of Stock", class: "bg-slate-500/10 text-slate-400 border-slate-500/20" };
  if (stock <= 3)  return { label: "Low Stock",    class: "bg-rose-500/10 text-rose-400 border-rose-500/20" };
  if (stock <= 10) return { label: "Limited",      class: "bg-orange-500/10 text-orange-400 border-orange-500/20" };
  return             { label: "In Stock",          class: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" };
}

function validate(form: typeof EMPTY_FORM): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.name.trim()) errors.name = "Name is required.";
  if (!form.description.trim()) errors.description = "Description is required.";
  if (!form.cost_points || Number(form.cost_points) <= 0) errors.cost_points = "Must be a positive number.";
  if (form.stock === "" || Number(form.stock) < 0) errors.stock = "Must be 0 or greater.";
  return errors;
}

const EMPTY_FORM = {
  name: "",
  description: "",
  cost_points: "",
  stock: "",
  is_active: true,
  icon: "redeem",
  category: "Vouchers",
};

// ─── Add / Edit Modal ────────────────────────────────────────────

function RewardModal({
  mode,
  initial,
  onClose,
}: {
  mode: "add" | "edit";
  initial?: Reward;
  onClose: () => void;
}) {
  const [form, setForm] = useState(
    initial
      ? {
          name: initial.name,
          description: initial.description ?? "",
          cost_points: String(initial.cost_points ?? ""),
          stock: String(initial.stock),
          is_active: initial.is_active,
          icon: initial.icon ?? "redeem",
          category: initial.category ?? "Vouchers",
        }
      : EMPTY_FORM
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [toast, setToast] = useState<string | null>(null);

  const createMutation = useCreateReward();
  const updateMutation = useUpdateReward();
  const isLoading = createMutation.isPending || updateMutation.isPending;

  const set = (field: string, value: string | boolean) =>
    setForm((f) => ({ ...f, [field]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate(form);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setErrors({});

    const payload: CreateRewardInput = {
      name: form.name,
      description: form.description,
      cost_points: Number(form.cost_points),
      stock: Number(form.stock),
      is_active: form.is_active,
      icon: form.icon,
      category: form.category,
    };

    try {
      if (mode === "add") {
        await createMutation.mutateAsync(payload);
        setToast("Reward added successfully!");
        setForm(EMPTY_FORM);
      } else if (initial) {
        await updateMutation.mutateAsync({ id: initial.id, updates: payload });
        setToast("Reward updated successfully!");
      }
      setTimeout(() => { setToast(null); onClose(); }, 1200);
    } catch (err) {
      setErrors({ _global: err instanceof Error ? err.message : "Failed. Try again." });
    }
  };

  const Field = ({
    id, label, type = "text", placeholder, field, hint,
  }: {
    id: string; label: string; type?: string;
    placeholder?: string; field: string; hint?: string;
  }) => (
    <div>
      <label htmlFor={id} className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
        {label}
      </label>
      <input
        id={id}
        type={type}
        placeholder={placeholder}
        value={form[field as keyof typeof form] as string}
        onChange={(e) => set(field, e.target.value)}
        className={`w-full bg-[#0d0d0d] border rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 outline-none transition-all
          focus:ring-1 focus:ring-primary focus:border-primary
          ${errors[field] ? "border-rose-500/60" : "border-[#2a2a2a]"}`}
        min={type === "number" ? (field === "stock" ? "0" : "1") : undefined}
        step={type === "number" ? "1" : undefined}
      />
      {errors[field] && <p className="text-rose-400 text-xs mt-1">{errors[field]}</p>}
      {hint && !errors[field] && <p className="text-slate-600 text-xs mt-1">{hint}</p>}
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-[#111111] border border-[#2a2a2a] rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="flex items-center justify-between px-8 py-6 border-b border-[#222222]">
          <div>
            <h3 className="font-headline text-xl font-black">
              {mode === "add" ? "Add New Reward" : "Edit Reward"}
            </h3>
            <p className="text-slate-500 text-sm mt-0.5">
              {mode === "add" ? "Create a new reward for the marketplace." : "Update this reward's details."}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-[#1a1a1a] flex items-center justify-center text-slate-400 hover:text-white hover:bg-[#222222] transition-colors"
          >
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        {/* Success toast inside modal */}
        {toast && (
          <div className="mx-8 mt-4 flex items-center gap-2 px-4 py-3 rounded-xl bg-primary/10 border border-primary/20 text-primary text-sm font-medium">
            <span className="material-symbols-outlined text-base">check_circle</span>
            {toast}
          </div>
        )}

        {errors._global && (
          <div className="mx-8 mt-4 flex items-center gap-2 px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm">
            <span className="material-symbols-outlined text-base">error</span>
            {errors._global}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="px-8 py-6 space-y-5 overflow-y-auto max-h-[70vh]">
          <Field id="rew-name" label="Reward Name *" field="name" placeholder="e.g. Amazon Voucher ₹500" />
          
          <div>
            <label htmlFor="rew-desc" className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
              Description *
            </label>
            <textarea
              id="rew-desc"
              rows={3}
              placeholder="Describe this reward..."
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              className={`w-full bg-[#0d0d0d] border rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 outline-none resize-none transition-all
                focus:ring-1 focus:ring-primary focus:border-primary
                ${errors.description ? "border-rose-500/60" : "border-[#2a2a2a]"}`}
            />
            {errors.description && <p className="text-rose-400 text-xs mt-1">{errors.description}</p>}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Field id="rew-pts" label="Points Cost *" type="number" field="cost_points" placeholder="500" hint="Must be > 0" />
            <Field id="rew-stock" label="Stock / Inventory *" type="number" field="stock" placeholder="50" hint="0 = Out of Stock" />
          </div>

          <div className="grid grid-cols-2 gap-4">
            {/* Icon picker */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Icon</label>
              <select
                id="rew-icon"
                value={form.icon}
                onChange={(e) => set("icon", e.target.value)}
                className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-3 text-sm text-white outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
              >
                {ICON_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>

            {/* Category picker */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Category</label>
              <select
                id="rew-cat"
                value={form.category}
                onChange={(e) => set("category", e.target.value)}
                className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-3 text-sm text-white outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
              >
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Preview */}
          <div className="p-4 rounded-2xl bg-[#0d0d0d] border border-[#222222] flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
              <span className="material-symbols-outlined text-primary text-2xl">{form.icon || "redeem"}</span>
            </div>
            <div className="min-w-0">
              <p className="font-bold text-white text-sm truncate">{form.name || "Reward Name"}</p>
              <p className="text-xs text-slate-500">
                {form.category} · {form.cost_points ? `${Number(form.cost_points).toLocaleString()} pts` : "—"} · Stock: {form.stock || 0}
              </p>
            </div>
          </div>

          {/* Status toggle */}
          <div className="flex items-center justify-between p-4 bg-[#0d0d0d] rounded-xl border border-[#222222]">
            <div>
              <p className="text-sm font-bold text-slate-200">Status</p>
              <p className="text-xs text-slate-600">Inactive rewards won't appear in the student marketplace.</p>
            </div>
            <button
              type="button"
              onClick={() => set("is_active", !form.is_active)}
              className={`relative w-12 h-6 rounded-full transition-colors ${form.is_active ? "bg-primary" : "bg-[#333333]"}`}
            >
              <span
                className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${form.is_active ? "left-6" : "left-0.5"}`}
              />
            </button>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-3 pt-2 border-t border-[#222222]">
            <button
              type="submit"
              id="submit-reward-btn"
              disabled={isLoading}
              className="flex-1 flex items-center justify-center gap-2 bg-primary text-black font-bold px-6 py-3 rounded-xl hover:brightness-110 transition-all shadow-[0_0_15px_rgba(204,255,0,0.15)] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
              ) : (
                <span className="material-symbols-outlined text-[18px]">
                  {mode === "add" ? "add_circle" : "save"}
                </span>
              )}
              {isLoading ? "Saving…" : mode === "add" ? "Add Reward" : "Save Changes"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-6 py-3 rounded-xl border border-[#2a2a2a] text-slate-400 hover:text-white hover:border-[#333333] font-medium text-sm transition-all"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Delete Confirm Modal ─────────────────────────────────────────

function DeleteModal({ reward, onClose }: { reward: Reward; onClose: () => void }) {
  const deleteMutation = useDeleteReward();

  const handleDelete = async () => {
    await deleteMutation.mutateAsync(reward.id);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-sm bg-[#111111] border border-rose-500/20 rounded-2xl p-8 shadow-2xl animate-in zoom-in-95 duration-200">
        <div className="w-12 h-12 rounded-xl bg-rose-500/10 flex items-center justify-center mb-4">
          <span className="material-symbols-outlined text-rose-400 text-2xl">delete_forever</span>
        </div>
        <h3 className="font-headline text-xl font-black mb-1">Delete Reward?</h3>
        <p className="text-slate-400 text-sm mb-6">
          <span className="text-white font-bold">"{reward.name}"</span> will be permanently deleted. Students with pending redemptions for this reward may be affected.
        </p>
        <div className="flex gap-3">
          <button
            onClick={handleDelete}
            disabled={deleteMutation.isPending}
            className="flex-1 flex items-center justify-center gap-2 bg-rose-500 text-white font-bold px-4 py-3 rounded-xl hover:bg-rose-600 transition-colors disabled:opacity-60"
          >
            {deleteMutation.isPending
              ? <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              : <span className="material-symbols-outlined text-[18px]">delete</span>
            }
            {deleteMutation.isPending ? "Deleting…" : "Yes, Delete"}
          </button>
          <button
            onClick={onClose}
            className="flex-1 px-4 py-3 rounded-xl border border-[#2a2a2a] text-slate-400 hover:text-white font-medium text-sm transition-all"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Reward Table Row ─────────────────────────────────────────────

function RewardRow({
  reward,
  onEdit,
  onDelete,
  onToggle,
  isToggling,
}: {
  reward: Reward;
  onEdit: () => void;
  onDelete: () => void;
  onToggle: () => void;
  isToggling: boolean;
}) {
  const { label: stockLabel, class: stockClass } = stockBadge(reward.stock);
  const costPts = reward.cost_points;

  return (
    <tr className="group hover:bg-white/[0.02] transition-colors border-l-4 border-l-transparent hover:border-l-primary">
      {/* Icon + Name */}
      <td className="px-6 py-4">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
            <span className="material-symbols-outlined text-primary text-lg">{reward.icon ?? "redeem"}</span>
          </div>
          <div className="min-w-0">
            <p className="font-bold text-white text-sm group-hover:text-primary transition-colors truncate">{reward.name}</p>
            <p className="text-xs text-slate-500 truncate max-w-[200px]">{reward.category ?? "—"}</p>
          </div>
        </div>
      </td>

      {/* Points Cost */}
      <td className="px-6 py-4">
        <div className="flex items-center gap-1.5 text-primary whitespace-nowrap">
          <span className="material-symbols-outlined text-[16px]">workspace_premium</span>
          <span className="font-bold text-sm">{costPts?.toLocaleString()} pts</span>
        </div>
      </td>

      {/* Stock */}
      <td className="px-6 py-4">
        <div className="flex flex-col gap-1">
          <span className={`text-xs font-bold px-2.5 py-1 rounded-full border w-fit ${stockClass}`}>
            {stockLabel}
          </span>
          <span className="text-[10px] text-slate-600 font-label">{reward.stock} remaining</span>
        </div>
      </td>

      {/* Status */}
      <td className="px-6 py-4">
        <div className="flex items-center gap-2">
          <button
            onClick={onToggle}
            disabled={isToggling}
            title={reward.is_active ? "Click to deactivate" : "Click to activate"}
            className={`relative w-10 h-5 rounded-full transition-colors ${reward.is_active ? "bg-primary" : "bg-[#333333]"} disabled:opacity-50`}
          >
            <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${reward.is_active ? "left-5" : "left-0.5"}`} />
          </button>
          <span className={`text-xs font-bold ${reward.is_active ? "text-primary" : "text-slate-500"}`}>
            {reward.is_active ? "Active" : "Inactive"}
          </span>
        </div>
      </td>

      {/* Created */}
      <td className="px-6 py-4">
        <span className="text-sm text-slate-500 whitespace-nowrap">
          {new Date(reward.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
        </span>
      </td>

      {/* Actions */}
      <td className="px-6 py-4">
        <div className="flex items-center gap-2">
          <button
            id={`edit-reward-${reward.id}`}
            onClick={onEdit}
            className="w-8 h-8 rounded-lg bg-[#1a1a1a] border border-[#2a2a2a] flex items-center justify-center text-slate-400 hover:text-primary hover:border-primary/30 transition-all"
            title="Edit"
          >
            <span className="material-symbols-outlined text-[16px]">edit</span>
          </button>
          <button
            id={`delete-reward-${reward.id}`}
            onClick={onDelete}
            className="w-8 h-8 rounded-lg bg-[#1a1a1a] border border-[#2a2a2a] flex items-center justify-center text-slate-400 hover:text-rose-400 hover:border-rose-500/30 transition-all"
            title="Delete"
          >
            <span className="material-symbols-outlined text-[16px]">delete</span>
          </button>
        </div>
      </td>
    </tr>
  );
}

// ─── Main Page ────────────────────────────────────────────────────

export default function AdminRewardsPage() {
  const { data: rewards = [], isLoading } = useAllRewards();
  const updateMutation = useUpdateReward();

  const [modal, setModal] = useState<
    | { type: "add" }
    | { type: "edit"; reward: Reward }
    | { type: "delete"; reward: Reward }
    | null
  >(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const filtered = rewards.filter((r) => {
    const matchSearch =
      !search ||
      r.name.toLowerCase().includes(search.toLowerCase()) ||
      (r.category ?? "").toLowerCase().includes(search.toLowerCase());
    const matchStatus =
      statusFilter === "all" ||
      (statusFilter === "active" && r.is_active) ||
      (statusFilter === "inactive" && !r.is_active);
    return matchSearch && matchStatus;
  });

  const handleToggle = async (reward: Reward) => {
    setTogglingId(reward.id);
    try {
      await updateMutation.mutateAsync({
        id: reward.id,
        updates: { is_active: !reward.is_active },
      });
    } finally {
      setTogglingId(null);
    }
  };

  const activeCount = rewards.filter((r) => r.is_active).length;
  const outOfStockCount = rewards.filter((r) => r.stock === 0).length;

  return (
    <main className="min-h-screen min-w-0">
      {/* ═══ HEADER ═══ */}
      <header className="p-8 lg:p-12">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div>
            <span className="font-label text-xs uppercase tracking-[0.3em] text-primary mb-2 block">Admin Panel</span>
            <h2 className="text-3xl lg:text-4xl font-extrabold text-white tracking-tight">Rewards Management</h2>
            <p className="text-slate-400 mt-1 text-lg">Create, edit, and manage the student rewards marketplace.</p>
          </div>
          <button
            id="add-reward-btn"
            onClick={() => setModal({ type: "add" })}
            className="flex items-center gap-2 bg-primary text-black px-6 py-3 rounded-xl font-bold hover:brightness-110 transition-all shadow-[0_0_15px_rgba(204,255,0,0.2)] whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[20px]">add_circle</span>
            Add Reward
          </button>
        </div>

        {/* ─ Stats strip ─ */}
        <div className="mt-8 grid grid-cols-3 gap-4">
          {[
            { label: "Total Rewards", value: rewards.length, icon: "redeem", color: "text-primary" },
            { label: "Active",         value: activeCount,       icon: "check_circle", color: "text-emerald-400" },
            { label: "Out of Stock",   value: outOfStockCount,   icon: "inventory_2",  color: "text-rose-400" },
          ].map((s) => (
            <div key={s.label} className="bg-[#121212] border border-[#222222] rounded-2xl p-5 flex items-center gap-4">
              <span className={`material-symbols-outlined text-2xl ${s.color}`}>{s.icon}</span>
              <div>
                <p className="font-headline text-2xl font-black">{s.value}</p>
                <p className="font-label text-[10px] uppercase tracking-widest text-slate-500">{s.label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* ─ Filters ─ */}
        <div className="mt-6 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="relative flex-1 max-w-xs">
            <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 text-lg">search</span>
            <input
              className="w-full bg-[#141414] border border-[#222222] text-sm rounded-xl pl-11 pr-4 py-2.5 text-slate-200 placeholder:text-slate-600 outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
              placeholder="Search rewards…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-1 bg-[#141414] border border-[#222222] rounded-xl p-1">
            {(["all", "active", "inactive"] as const).map((k) => (
              <button
                key={k}
                onClick={() => setStatusFilter(k)}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-widest transition-all ${
                  statusFilter === k
                    ? "bg-primary text-black shadow-sm"
                    : "text-slate-500 hover:text-white"
                }`}
              >
                {k}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* ═══ TABLE ═══ */}
      <section className="px-8 lg:px-12 pb-12">
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <div className="bg-[#0d0d0d] border border-[#1e1e1e] rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[900px]">
                <thead>
                  <tr className="border-b border-[#1e1e1e] bg-white/[0.02]">
                    {["Reward", "Points Cost", "Stock", "Status", "Created", "Actions"].map((h) => (
                      <th key={h} className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1a1a1a]">
                  {filtered.map((reward) => (
                    <RewardRow
                      key={reward.id}
                      reward={reward}
                      onEdit={() => setModal({ type: "edit", reward })}
                      onDelete={() => setModal({ type: "delete", reward })}
                      onToggle={() => handleToggle(reward)}
                      isToggling={togglingId === reward.id}
                    />
                  ))}
                </tbody>
              </table>
            </div>

            {filtered.length === 0 && (
              <div className="text-center py-20">
                <span className="material-symbols-outlined text-4xl text-slate-700 mb-3 block">redeem</span>
                <p className="text-slate-500 text-sm">
                  {search ? "No rewards match your search." : "No rewards yet. Click \"Add Reward\" to create the first one."}
                </p>
              </div>
            )}
          </div>
        )}

        {filtered.length > 0 && (
          <p className="text-slate-600 text-xs font-label mt-3 text-right">
            Showing {filtered.length} of {rewards.length} rewards
          </p>
        )}
      </section>

      {/* ═══ MODALS ═══ */}
      {modal?.type === "add" && (
        <RewardModal mode="add" onClose={() => setModal(null)} />
      )}
      {modal?.type === "edit" && (
        <RewardModal mode="edit" initial={modal.reward} onClose={() => setModal(null)} />
      )}
      {modal?.type === "delete" && (
        <DeleteModal reward={modal.reward} onClose={() => setModal(null)} />
      )}
    </main>
  );
}
