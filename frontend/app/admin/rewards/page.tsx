"use client";

import { useState } from "react";
import {
  useAllRewards,
  useCreateReward,
  useUpdateReward,
  useDeleteReward,
  useUploadCoupons,
  useSetAllCouponExpiry,
  useUpdateCouponExpiry,
  useCouponStats,
  useRewardCoupons,
  useAllRedemptions,
  useProcessRedemption,
} from "@/hooks/useSupabase";
import type { Reward, RedemptionRequest, RewardCoupon } from "@/types/api";
import type { CreateRewardInput } from "@/lib/api/queries";

// ─── Constants ───────────────────────────────────────────────────

const ICON_OPTIONS = [
  { value: "redeem",              label: "Gift / Voucher" },
  { value: "headphones",          label: "Headphones" },
  { value: "checkroom",           label: "Clothing / Merch" },
  { value: "confirmation_number", label: "Event Pass" },
  { value: "card_giftcard",       label: "Gift Card" },
  { value: "earbuds",             label: "Earbuds / Electronics" },
  { value: "restaurant",          label: "Food & Dining" },
  { value: "sports_esports",      label: "Gaming" },
  { value: "local_offer",         label: "Discount / Offer" },
  { value: "laptop",              label: "Laptop / Tech" },
];

const CATEGORY_OPTIONS = [
  "Vouchers", "Subscriptions", "Merch", "Experience", "Electronics", "Food", "Gaming", "Other",
];

const DEFAULT_COUPON_CATEGORIES = new Set(["Vouchers", "Subscriptions", "Gaming"]);

const TODAY = new Date().toISOString().slice(0, 10);

// ─── Helpers ─────────────────────────────────────────────────────

function isCouponExpired(expiresAt: string | null): boolean {
  if (!expiresAt) return false;
  return expiresAt < TODAY;
}

function formatDate(d: string | null | undefined): string {
  if (!d) return "—";
  return new Date(d + "T00:00:00").toLocaleDateString("en-IN", {
    day: "numeric", month: "short", year: "numeric",
  });
}

function stockBadge(stock: number): { label: string; cls: string } {
  if (stock === 0) return { label: "Out of Stock", cls: "bg-slate-500/10 text-slate-400 border-slate-500/20" };
  if (stock <= 3)  return { label: "Low Stock",    cls: "bg-rose-500/10 text-rose-400 border-rose-500/20" };
  if (stock <= 10) return { label: "Limited",      cls: "bg-orange-500/10 text-orange-400 border-orange-500/20" };
  return             { label: "In Stock",          cls: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" };
}

function fulfillmentBadge(type: "COUPON" | "MANUAL"): { label: string; cls: string } {
  if (type === "COUPON") return { label: "Instant Code", cls: "bg-primary/10 text-primary border-primary/20" };
  return { label: "Manual Ship", cls: "bg-sky-400/10 text-sky-400 border-sky-400/20" };
}

function redemptionStatusBadge(status: string): { label: string; cls: string; icon: string } {
  if (status === "FULFILLED") return { label: "Fulfilled",  icon: "check_circle", cls: "text-emerald-400 bg-emerald-400/10 border-emerald-400/20" };
  if (status === "CANCELLED") return { label: "Cancelled",  icon: "cancel",       cls: "text-rose-400 bg-rose-400/10 border-rose-400/20" };
  return                             { label: "Pending",    icon: "pending",      cls: "text-amber-400 bg-amber-400/10 border-amber-400/20" };
}

function parseCouponCodes(raw: string): string[] {
  return raw
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

// ─── Validation ──────────────────────────────────────────────────

const EMPTY_FORM = {
  name:              "",
  description:       "",
  cost_points:       "",
  stock:             "",
  is_active:         true,
  icon:              "redeem",
  category:          "Vouchers",
  fulfillment_type:  "COUPON" as "COUPON" | "MANUAL",
  coupon_codes:      "",
  coupon_expiry:     "",  // DATE string for initial coupon batch
};

function validate(form: typeof EMPTY_FORM): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.name.trim())            errors.name        = "Name is required.";
  if (!form.description.trim())     errors.description = "Description is required.";
  if (!form.cost_points || Number(form.cost_points) <= 0) errors.cost_points = "Must be a positive number.";
  if (form.fulfillment_type === "MANUAL" && (form.stock === "" || Number(form.stock) < 0))
    errors.stock = "Must be 0 or greater.";
  if (form.fulfillment_type === "COUPON") {
    if (!form.coupon_codes.trim())  errors.coupon_codes  = "At least one coupon code is required.";
    if (!form.coupon_expiry)        errors.coupon_expiry = "Expiry date is required for coupon rewards.";
    if (form.coupon_expiry && form.coupon_expiry < TODAY)
      errors.coupon_expiry = "Expiry date cannot be in the past.";
  }
  return errors;
}

// ─── CouponStatsChip ─────────────────────────────────────────────

function CouponStatsChip({ rewardId }: { rewardId: string }) {
  const { data, isLoading } = useCouponStats(rewardId);
  if (isLoading) return <span className="text-slate-600 text-xs">…</span>;
  if (!data)     return null;
  return (
    <span className="text-[10px] font-label font-bold text-slate-500">
      <span className="text-primary">{data.available}</span>/{data.total} available
      {data.expired > 0 && <span className="text-rose-400 ml-1">· {data.expired} expired</span>}
    </span>
  );
}

// ─── CouponCodeRow ────────────────────────────────────────────────
// Each row shows the code, its status, its expiry, and an inline edit button.

function CouponCodeRow({ coupon, rewardId }: { coupon: RewardCoupon; rewardId: string }) {
  const expired = isCouponExpired(coupon.expires_at);
  const [editing,    setEditing]    = useState(false);
  const [dateValue,  setDateValue]  = useState(coupon.expires_at ?? "");
  const [saveError,  setSaveError]  = useState<string | null>(null);
  const updateExpiry = useUpdateCouponExpiry();

  // Sync local state if coupon prop updates (after refetch)
  const handleEdit = () => {
    setDateValue(coupon.expires_at ?? "");
    setSaveError(null);
    setEditing(true);
  };

  const handleSave = async () => {
    setSaveError(null);
    if (dateValue && dateValue < TODAY) {
      setSaveError("Cannot set a past date.");
      return;
    }
    try {
      await updateExpiry.mutateAsync({
        couponId:  coupon.id,
        rewardId,
        expiresAt: dateValue || null,
      });
      setEditing(false);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Update failed.");
    }
  };

  return (
    <div className={`flex flex-col gap-1.5 px-4 py-3 rounded-xl border transition-all ${
      coupon.is_used
        ? "bg-slate-900/40 border-[#1a1a1a]"
        : expired
        ? "bg-rose-500/5 border-rose-500/15"
        : "bg-[#0d0d0d] border-[#222]"
    }`}>
      <div className="flex items-center gap-3 text-xs">
        {/* Status dot */}
        <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
          coupon.is_used ? "bg-slate-600" : expired ? "bg-rose-400" : "bg-primary"
        }`} />

        {/* Code */}
        <span className={`font-mono flex-1 truncate font-bold ${
          coupon.is_used ? "text-slate-600" : expired ? "text-rose-400/70" : "text-white"
        }`}>{coupon.code}</span>

        {/* Status label */}
        <span className={`flex-shrink-0 ${
          coupon.is_used ? "text-slate-600" : expired ? "text-rose-400" : "text-primary"
        }`}>
          {coupon.is_used ? "Used" : expired ? "Expired" : "Available"}
        </span>

        {/* Expiry + edit (unused codes only) */}
        {!coupon.is_used && !editing && (
          <>
            <span className={`flex-shrink-0 ${
              expired ? "text-rose-400" : "text-slate-500"
            }`}>
              {coupon.expires_at ? `Exp: ${formatDate(coupon.expires_at)}` : "No expiry"}
            </span>
            <button
              onClick={handleEdit}
              title="Edit expiry date"
              className="flex-shrink-0 w-6 h-6 rounded-lg flex items-center justify-center text-slate-600 hover:text-primary hover:bg-primary/10 transition-all"
            >
              <span className="material-symbols-outlined text-[14px]">edit_calendar</span>
            </button>
          </>
        )}

        {/* Used: just show date, no edit */}
        {coupon.is_used && (
          <span className="flex-shrink-0 text-slate-600">
            {coupon.expires_at ? `Exp: ${formatDate(coupon.expires_at)}` : "No expiry"}
          </span>
        )}
      </div>

      {/* Inline edit row */}
      {editing && (
        <div className="flex items-center gap-2 pt-1 pl-4">
          <input
            type="date"
            value={dateValue}
            min={TODAY}
            onChange={(e) => setDateValue(e.target.value)}
            className="flex-1 bg-[#0a0a0a] border border-primary/30 rounded-lg px-3 py-1.5 text-xs text-white outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
          />
          <button
            onClick={handleSave}
            disabled={updateExpiry.isPending}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-primary text-black text-xs font-bold hover:brightness-110 transition-all disabled:opacity-60"
          >
            {updateExpiry.isPending
              ? <span className="w-3 h-3 border-2 border-black border-t-transparent rounded-full animate-spin" />
              : <span className="material-symbols-outlined text-[13px]">check</span>
            }
            Save
          </button>
          <button
            onClick={() => { setEditing(false); setSaveError(null); }}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#333] text-slate-400 text-xs font-bold hover:text-white transition-all"
          >
            <span className="material-symbols-outlined text-[13px]">close</span>
            Cancel
          </button>
        </div>
      )}

      {/* Error message */}
      {saveError && (
        <p className="text-rose-400 text-[11px] pl-4">{saveError}</p>
      )}
    </div>
  );
}

// ─── Manage Coupons Modal ─────────────────────────────────────────

function ManageCouponsModal({ reward, onClose }: { reward: Reward; onClose: () => void }) {
  const [codes,          setCodes]  = useState("");
  const [expiresAt,  setExpiresAt]  = useState("");
  const [newGlobalExpiry, setNewGlobalExpiry] = useState("");
  const [result,        setResult]  = useState<{ inserted: number; skipped_duplicates: number; expires_at: string } | null>(null);
  const [updateResult,  setUpdateResult] = useState<{ updated: number } | null>(null);

  const uploadMutation        = useUploadCoupons();
  const setExpiry             = useSetAllCouponExpiry();
  const { data: stats, refetch: refetchStats } = useCouponStats(reward.id);
  const { data: coupons = [], refetch: refetchList } = useRewardCoupons(reward.id);

  const parsedCodes = parseCouponCodes(codes);

  const handleUpload = async () => {
    if (parsedCodes.length === 0) return;
    if (!expiresAt) { alert("Expiry date is required."); return; }
    if (expiresAt < TODAY) { alert("Expiry date cannot be in the past."); return; }
    try {
      const res = await uploadMutation.mutateAsync({ rewardId: reward.id, codes: parsedCodes, expiresAt });
      setResult(res);
      setCodes("");
      setExpiresAt("");
      refetchStats();
      refetchList();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Upload failed");
    }
  };

  const handleSetAllExpiry = async () => {
    if (!newGlobalExpiry) { alert("Please choose a new expiry date."); return; }
    if (newGlobalExpiry < TODAY) { alert("Expiry date cannot be in the past."); return; }
    if (!confirm(`Set expiry to ${formatDate(newGlobalExpiry)} for ALL unused codes? This cannot be undone.`)) return;
    try {
      const res = await setExpiry.mutateAsync({ rewardId: reward.id, expiresAt: newGlobalExpiry });
      setUpdateResult(res);
      setNewGlobalExpiry("");
      refetchStats();
      refetchList();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update expiry");
    }
  };

  // Split coupons into sections
  const unusedValid   = coupons.filter((c) => !c.is_used && !isCouponExpired(c.expires_at));
  const expiredUnused = coupons.filter((c) => !c.is_used && isCouponExpired(c.expires_at));
  const used          = coupons.filter((c) => c.is_used);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-2xl bg-[#111111] border border-[#2a2a2a] rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-8 py-5 border-b border-[#222222] flex-shrink-0">
          <div>
            <h3 className="font-headline text-xl font-black">Manage Coupon Codes</h3>
            <p className="text-slate-500 text-sm mt-0.5 truncate max-w-sm">{reward.name}</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg bg-[#1a1a1a] flex items-center justify-center text-slate-400 hover:text-white transition-colors">
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        <div className="overflow-y-auto flex-1 px-8 py-6 space-y-6">

          {/* ── Stats ── */}
          {stats && (
            <div className="grid grid-cols-4 gap-3">
              {[
                { label: "Total",     value: stats.total,     color: "text-white" },
                { label: "Available", value: stats.available, color: "text-primary" },
                { label: "Expired",   value: stats.expired,   color: "text-rose-400" },
                { label: "Used",      value: stats.used,      color: "text-slate-400" },
              ].map((s) => (
                <div key={s.label} className="bg-[#0d0d0d] border border-[#222] rounded-xl p-4 text-center">
                  <p className={`font-headline text-2xl font-black ${s.color}`}>{s.value}</p>
                  <p className="text-slate-600 text-[10px] uppercase tracking-widest font-label">{s.label}</p>
                </div>
              ))}
            </div>
          )}

          {/* ── Set / Update Global Expiry ── */}
          <div className="p-5 bg-sky-400/5 border border-sky-400/15 rounded-2xl">
            <p className="text-sky-400 text-xs font-bold uppercase tracking-widest mb-3 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[14px]">update</span>
              Update Expiry for All Unused Codes
            </p>
            <div className="flex gap-3 items-end">
              <div className="flex-1">
                <label className="block text-xs font-bold text-slate-400 mb-1.5 uppercase tracking-widest">New Expiry Date</label>
                <input
                  id="global-expiry-input"
                  type="date"
                  value={newGlobalExpiry}
                  onChange={(e) => setNewGlobalExpiry(e.target.value)}
                  min={TODAY}
                  className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:ring-1 focus:ring-sky-400 focus:border-sky-400 transition-all"
                />
              </div>
              <button
                id="set-global-expiry-btn"
                onClick={handleSetAllExpiry}
                disabled={!newGlobalExpiry || setExpiry.isPending}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-400/10 border border-sky-400/20 text-sky-400 font-bold text-sm hover:bg-sky-400/20 transition-all disabled:opacity-50 whitespace-nowrap"
              >
                {setExpiry.isPending
                  ? <span className="w-4 h-4 border-2 border-sky-400 border-t-transparent rounded-full animate-spin" />
                  : <span className="material-symbols-outlined text-[16px]">update</span>
                }
                Apply to All
              </button>
            </div>
            {updateResult && (
              <p className="mt-2 text-sky-400 text-xs">
                ✓ Updated {updateResult.updated} unused code{updateResult.updated !== 1 ? "s" : ""}.
              </p>
            )}
          </div>

          {/* ── Upload New Codes ── */}
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-1.5">
              <span className="material-symbols-outlined text-[14px]">upload</span>
              Upload New Codes
            </p>
            <div className="space-y-3">
              {/* Expiry for this batch */}
              <div>
                <label htmlFor="batch-expiry-input" className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-1.5">
                  Expiry Date for This Batch <span className="text-rose-400">*</span>
                </label>
                <input
                  id="batch-expiry-input"
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  min={TODAY}
                  className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
                />
              </div>

              {/* Codes textarea */}
              <div>
                <label htmlFor="batch-codes-textarea" className="block text-xs font-bold text-slate-400 uppercase tracking-widest mb-1.5">
                  Coupon Codes <span className="text-rose-400">*</span>
                </label>
                <textarea
                  id="batch-codes-textarea"
                  rows={5}
                  value={codes}
                  onChange={(e) => setCodes(e.target.value)}
                  placeholder={"One per line or comma-separated:\n\nAMAZON-1234-ABCD\nAMAZON-5678-EFGH"}
                  className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-700 outline-none resize-none font-mono transition-all focus:ring-1 focus:ring-primary focus:border-primary"
                />
                {parsedCodes.length > 0 && (
                  <p className="text-primary text-xs mt-1">
                    ✓ {parsedCodes.length} code{parsedCodes.length !== 1 ? "s" : ""} detected
                    {expiresAt && <span className="text-slate-400"> · Expires: {formatDate(expiresAt)}</span>}
                  </p>
                )}
              </div>

              {/* Success feedback */}
              {result && (
                <div className="flex items-center gap-3 px-4 py-3 rounded-xl bg-primary/10 border border-primary/20 text-primary text-sm">
                  <span className="material-symbols-outlined text-base">check_circle</span>
                  <span>
                    <strong>{result.inserted} code{result.inserted !== 1 ? "s" : ""} uploaded</strong> · expire{result.inserted !== 1 ? "" : "s"} {formatDate(result.expires_at)}.
                    {result.skipped_duplicates > 0 && (
                      <span className="text-slate-400 ml-2">({result.skipped_duplicates} skipped — duplicates)</span>
                    )}
                  </span>
                </div>
              )}

              <button
                id="upload-coupons-btn"
                onClick={handleUpload}
                disabled={uploadMutation.isPending || parsedCodes.length === 0 || !expiresAt}
                className="w-full flex items-center justify-center gap-2 bg-primary text-black font-bold px-6 py-3 rounded-xl hover:brightness-110 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {uploadMutation.isPending
                  ? <span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  : <span className="material-symbols-outlined text-[18px]">upload</span>
                }
                {uploadMutation.isPending ? "Uploading…" : "Upload Codes"}
              </button>
            </div>
          </div>

          {/* ── Coupon Code List ── */}
          {coupons.length > 0 && (
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-3">Code Inventory</p>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {/* Available codes */}
                {unusedValid.length > 0 && (
                  <>
                    <p className="text-[10px] font-label uppercase tracking-widest text-primary mb-1">Available ({unusedValid.length})</p>
                    {unusedValid.map((c) => <CouponCodeRow key={c.id} coupon={c} rewardId={reward.id} />)}
                  </>
                )}
                {/* Expired unused codes */}
                {expiredUnused.length > 0 && (
                  <>
                    <p className="text-[10px] font-label uppercase tracking-widest text-rose-400 mt-3 mb-1">Expired — Unused ({expiredUnused.length})</p>
                    {expiredUnused.map((c) => <CouponCodeRow key={c.id} coupon={c} rewardId={reward.id} />)}
                  </>
                )}
                {/* Used codes */}
                {used.length > 0 && (
                  <>
                    <p className="text-[10px] font-label uppercase tracking-widest text-slate-600 mt-3 mb-1">Used ({used.length})</p>
                    {used.map((c) => <CouponCodeRow key={c.id} coupon={c} rewardId={reward.id} />)}
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-8 py-4 border-t border-[#222] flex-shrink-0">
          <button onClick={onClose} className="w-full px-6 py-3 rounded-xl border border-[#2a2a2a] text-slate-400 hover:text-white font-medium text-sm transition-all">
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Add / Edit Reward Modal ──────────────────────────────────────

function RewardModal({ mode, initial, onClose }: { mode: "add" | "edit"; initial?: Reward; onClose: () => void }) {
  const [form, setForm] = useState(
    initial
      ? {
          name:             initial.name,
          description:      initial.description ?? "",
          cost_points:      String(initial.cost_points ?? ""),
          stock:            String(initial.stock),
          is_active:        initial.is_active,
          icon:             initial.icon ?? "redeem",
          category:         initial.category ?? "Vouchers",
          fulfillment_type: initial.fulfillment_type ?? "MANUAL",
          coupon_codes:     "",
          coupon_expiry:    "",
        }
      : EMPTY_FORM
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [toast, setToast]   = useState<string | null>(null);

  const createMutation = useCreateReward();
  const updateMutation = useUpdateReward();
  const isLoading = createMutation.isPending || updateMutation.isPending;

  const set = (field: string, value: string | boolean) =>
    setForm((f) => ({ ...f, [field]: value }));

  const handleCategoryChange = (cat: string) => {
    const ft = DEFAULT_COUPON_CATEGORIES.has(cat) ? "COUPON" : "MANUAL";
    setForm((f) => ({ ...f, category: cat, fulfillment_type: ft }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate(form);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setErrors({});

    const payload: CreateRewardInput = {
      name:              form.name,
      description:       form.description,
      cost_points:       Number(form.cost_points),
      stock:             form.fulfillment_type === "COUPON" ? 0 : Number(form.stock),
      is_active:         form.is_active,
      icon:              form.icon,
      category:          form.category,
      fulfillment_type:  form.fulfillment_type,
      initial_coupon_codes:
        form.fulfillment_type === "COUPON" && mode === "add"
          ? parseCouponCodes(form.coupon_codes)
          : undefined,
      coupon_expiry_date: form.fulfillment_type === "COUPON" ? form.coupon_expiry : undefined,
    };

    try {
      if (mode === "add") {
        await createMutation.mutateAsync(payload);
        const codeCount = parseCouponCodes(form.coupon_codes).length;
        setToast(
          form.fulfillment_type === "COUPON"
            ? `Reward created with ${codeCount} code${codeCount !== 1 ? "s" : ""}, expiring ${formatDate(form.coupon_expiry)}!`
            : "Reward added successfully!"
        );
        setForm(EMPTY_FORM);
      } else if (initial) {
        const { initial_coupon_codes, coupon_expiry_date, ...updatePayload } = payload;
        await updateMutation.mutateAsync({ id: initial.id, updates: updatePayload });
        setToast("Reward updated successfully!");
      }
      setTimeout(() => { setToast(null); onClose(); }, 1400);
    } catch (err) {
      setErrors({ _global: err instanceof Error ? err.message : "Failed. Try again." });
    }
  };

  const parsedCodes = parseCouponCodes(form.coupon_codes);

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
              {mode === "add" ? "Fill in the details below." : "Update this reward's details."}
            </p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg bg-[#1a1a1a] flex items-center justify-center text-slate-400 hover:text-white transition-colors">
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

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

        <form onSubmit={handleSubmit} className="px-8 py-6 space-y-5 overflow-y-auto max-h-[76vh]">
          {/* Name */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Reward Name *</label>
            <input id="rew-name" type="text" value={form.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Amazon Voucher ₹500"
              className={`w-full bg-[#0d0d0d] border rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 outline-none transition-all focus:ring-1 focus:ring-primary focus:border-primary ${errors.name ? "border-rose-500/60" : "border-[#2a2a2a]"}`} />
            {errors.name && <p className="text-rose-400 text-xs mt-1">{errors.name}</p>}
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Description *</label>
            <textarea id="rew-desc" rows={3} value={form.description} onChange={(e) => set("description", e.target.value)} placeholder="Describe this reward..."
              className={`w-full bg-[#0d0d0d] border rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 outline-none resize-none transition-all focus:ring-1 focus:ring-primary focus:border-primary ${errors.description ? "border-rose-500/60" : "border-[#2a2a2a]"}`} />
            {errors.description && <p className="text-rose-400 text-xs mt-1">{errors.description}</p>}
          </div>

          {/* Category + Icon */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Category</label>
              <select id="rew-cat" value={form.category} onChange={(e) => handleCategoryChange(e.target.value)}
                className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-3 text-sm text-white outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all">
                {CATEGORY_OPTIONS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Icon</label>
              <select id="rew-icon" value={form.icon} onChange={(e) => set("icon", e.target.value)}
                className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-3 text-sm text-white outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all">
                {ICON_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            </div>
          </div>

          {/* Fulfillment Type */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Fulfillment Type</label>
            <div className="grid grid-cols-2 gap-3">
              {(["COUPON", "MANUAL"] as const).map((ft) => (
                <button key={ft} type="button" id={`ft-${ft.toLowerCase()}`} onClick={() => set("fulfillment_type", ft)}
                  className={`flex flex-col items-start gap-1 p-4 rounded-xl border text-left transition-all ${
                    form.fulfillment_type === ft
                      ? ft === "COUPON"
                        ? "border-primary/60 bg-primary/10 text-primary"
                        : "border-sky-400/60 bg-sky-400/10 text-sky-400"
                      : "border-[#2a2a2a] bg-[#0d0d0d] text-slate-400 hover:border-[#444]"
                  }`}>
                  <span className="material-symbols-outlined text-lg">{ft === "COUPON" ? "flash_on" : "local_shipping"}</span>
                  <span className="font-bold text-sm">{ft === "COUPON" ? "Instant Code" : "Manual Ship"}</span>
                  <span className="text-[11px] opacity-70">{ft === "COUPON" ? "Auto-deliver code on redeem" : "Admin reviews & ships"}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Points cost + Stock */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Points Cost *</label>
              <input id="rew-pts" type="number" value={form.cost_points} onChange={(e) => set("cost_points", e.target.value)} placeholder="500" min="1"
                className={`w-full bg-[#0d0d0d] border rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 outline-none transition-all focus:ring-1 focus:ring-primary focus:border-primary ${errors.cost_points ? "border-rose-500/60" : "border-[#2a2a2a]"}`} />
              {errors.cost_points && <p className="text-rose-400 text-xs mt-1">{errors.cost_points}</p>}
            </div>
            {form.fulfillment_type === "MANUAL" ? (
              <div>
                <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Stock *</label>
                <input id="rew-stock" type="number" value={form.stock} onChange={(e) => set("stock", e.target.value)} placeholder="50" min="0"
                  className={`w-full bg-[#0d0d0d] border rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 outline-none transition-all focus:ring-1 focus:ring-primary focus:border-primary ${errors.stock ? "border-rose-500/60" : "border-[#2a2a2a]"}`} />
                {errors.stock && <p className="text-rose-400 text-xs mt-1">{errors.stock}</p>}
              </div>
            ) : (
              <div>
                <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Stock</label>
                <div className="bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-3 text-slate-600 text-sm">Auto (from codes)</div>
                <p className="text-slate-600 text-xs mt-1">Stock = number of valid codes</p>
              </div>
            )}
          </div>

          {/* COUPON-specific fields (create mode) */}
          {form.fulfillment_type === "COUPON" && mode === "add" && (
            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5 space-y-4">
              <p className="text-primary text-xs font-bold uppercase tracking-widest flex items-center gap-1.5">
                <span className="material-symbols-outlined text-[14px]">confirmation_number</span>
                Coupon Setup
              </p>

              {/* Expiry date for these codes */}
              <div>
                <label htmlFor="rew-expiry" className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
                  Coupon Expiry Date <span className="text-rose-400">*</span>
                </label>
                <input
                  id="rew-expiry"
                  type="date"
                  value={form.coupon_expiry}
                  onChange={(e) => set("coupon_expiry", e.target.value)}
                  min={TODAY}
                  className={`w-full bg-[#0d0d0d] border rounded-xl px-4 py-3 text-sm text-white outline-none transition-all focus:ring-1 focus:ring-primary focus:border-primary ${errors.coupon_expiry ? "border-rose-500/60" : "border-[#2a2a2a]"}`}
                />
                {errors.coupon_expiry
                  ? <p className="text-rose-400 text-xs mt-1">{errors.coupon_expiry}</p>
                  : form.coupon_expiry && <p className="text-slate-500 text-xs mt-1">All codes in this batch expire on {formatDate(form.coupon_expiry)}</p>
                }
              </div>

              {/* Codes */}
              <div>
                <label htmlFor="rew-codes" className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
                  Coupon Codes <span className="text-rose-400">*</span>
                </label>
                <textarea
                  id="rew-codes"
                  rows={6}
                  value={form.coupon_codes}
                  onChange={(e) => set("coupon_codes", e.target.value)}
                  placeholder={"One per line or comma-separated:\n\nAMAZON-1234-ABCD\nAMAZON-5678-EFGH\nAMAZON-9012-IJKL"}
                  className={`w-full bg-[#0d0d0d] border rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-700 outline-none resize-none font-mono transition-all focus:ring-1 focus:ring-primary focus:border-primary ${errors.coupon_codes ? "border-rose-500/60" : "border-[#2a2a2a]"}`}
                />
                {parsedCodes.length > 0
                  ? <p className="text-primary text-xs mt-1">✓ {parsedCodes.length} code{parsedCodes.length !== 1 ? "s" : ""} detected</p>
                  : errors.coupon_codes && <p className="text-rose-400 text-xs mt-1">{errors.coupon_codes}</p>
                }
              </div>

              <p className="text-slate-600 text-xs">
                ℹ️ You can upload more codes later and change expiry dates anytime via the <strong className="text-slate-400">Codes</strong> button on the reward row.
              </p>
            </div>
          )}

          {/* Edit mode COUPON note */}
          {form.fulfillment_type === "COUPON" && mode === "edit" && (
            <div className="p-4 bg-primary/5 border border-primary/15 rounded-xl text-primary/80 text-xs">
              <span className="material-symbols-outlined text-[14px] align-middle mr-1">info</span>
              To manage coupon codes or change expiry dates, close this dialog and click the{" "}
              <strong>Codes</strong> button on the reward row.
            </div>
          )}

          {/* Preview */}
          <div className="p-4 rounded-2xl bg-[#0d0d0d] border border-[#222222] flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
              <span className="material-symbols-outlined text-primary text-2xl">{form.icon || "redeem"}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-bold text-white text-sm truncate">{form.name || "Reward Name"}</p>
              <p className="text-xs text-slate-500">
                {form.category} · {form.cost_points ? `${Number(form.cost_points).toLocaleString()} pts` : "—"} ·{" "}
                {form.fulfillment_type === "COUPON"
                  ? `${parsedCodes.length} codes · exp ${form.coupon_expiry ? formatDate(form.coupon_expiry) : "?"}`
                  : `Stock: ${form.stock || 0}`}
              </p>
            </div>
            <span className={`text-[10px] font-label font-bold uppercase tracking-widest px-2.5 py-1 rounded-full border ${fulfillmentBadge(form.fulfillment_type).cls}`}>
              {fulfillmentBadge(form.fulfillment_type).label}
            </span>
          </div>

          {/* Active toggle */}
          <div className="flex items-center justify-between p-4 bg-[#0d0d0d] rounded-xl border border-[#222222]">
            <div>
              <p className="text-sm font-bold text-slate-200">Status</p>
              <p className="text-xs text-slate-600">Inactive rewards won't appear in the marketplace.</p>
            </div>
            <button type="button" onClick={() => set("is_active", !form.is_active)}
              className={`relative w-12 h-6 rounded-full transition-colors ${form.is_active ? "bg-primary" : "bg-[#333333]"}`}>
              <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${form.is_active ? "left-6" : "left-0.5"}`} />
            </button>
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-2 border-t border-[#222222]">
            <button type="submit" id="submit-reward-btn" disabled={isLoading}
              className="flex-1 flex items-center justify-center gap-2 bg-primary text-black font-bold px-6 py-3 rounded-xl hover:brightness-110 transition-all shadow-[0_0_15px_rgba(204,255,0,0.15)] disabled:opacity-60">
              {isLoading
                ? <span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                : <span className="material-symbols-outlined text-[18px]">{mode === "add" ? "add_circle" : "save"}</span>
              }
              {isLoading ? "Saving…" : mode === "add" ? "Add Reward" : "Save Changes"}
            </button>
            <button type="button" onClick={onClose} className="px-6 py-3 rounded-xl border border-[#2a2a2a] text-slate-400 hover:text-white font-medium text-sm transition-all">
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Delete Modal ─────────────────────────────────────────────────

function DeleteModal({ reward, onClose }: { reward: Reward; onClose: () => void }) {
  const deleteMutation = useDeleteReward();
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-sm bg-[#111111] border border-rose-500/20 rounded-2xl p-8 shadow-2xl animate-in zoom-in-95 duration-200">
        <div className="w-12 h-12 rounded-xl bg-rose-500/10 flex items-center justify-center mb-4">
          <span className="material-symbols-outlined text-rose-400 text-2xl">delete_forever</span>
        </div>
        <h3 className="font-headline text-xl font-black mb-1">Delete Reward?</h3>
        <p className="text-slate-400 text-sm mb-6">
          <span className="text-white font-bold">"{reward.name}"</span> will be permanently deleted along with all its coupon codes.
        </p>
        <div className="flex gap-3">
          <button onClick={() => deleteMutation.mutateAsync(reward.id).then(onClose)} disabled={deleteMutation.isPending}
            className="flex-1 flex items-center justify-center gap-2 bg-rose-500 text-white font-bold px-4 py-3 rounded-xl hover:bg-rose-600 transition-colors disabled:opacity-60">
            {deleteMutation.isPending
              ? <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              : <span className="material-symbols-outlined text-[18px]">delete</span>}
            {deleteMutation.isPending ? "Deleting…" : "Yes, Delete"}
          </button>
          <button onClick={onClose} className="flex-1 px-4 py-3 rounded-xl border border-[#2a2a2a] text-slate-400 hover:text-white font-medium text-sm transition-all">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Process Redemption Modal ─────────────────────────────────────

function ProcessModal({ redemption, action, onClose }: { redemption: RedemptionRequest; action: "APPROVE" | "REJECT"; onClose: () => void }) {
  const [deliveryDate, setDeliveryDate] = useState("");
  const [adminNotes, setAdminNotes]     = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const processMutation = useProcessRedemption();

  const isManual = redemption.reward?.fulfillment_type === "MANUAL";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (action === "APPROVE" && isManual && !deliveryDate) { alert("Delivery date is required."); return; }
    if (action === "REJECT" && !rejectReason.trim()) { alert("Please provide a rejection reason."); return; }
    try {
      await processMutation.mutateAsync({
        redemptionId:    redemption.id,
        action,
        deliveryDate:    action === "APPROVE" && isManual ? deliveryDate : null,
        adminNotes:      action === "APPROVE" ? adminNotes || null : null,
        rejectionReason: action === "REJECT"  ? rejectReason : null,
      });
      onClose();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Action failed.");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
      <div className={`w-full max-w-md bg-[#111111] border rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 ${action === "APPROVE" ? "border-primary/30" : "border-rose-500/30"}`}>
        <div className="flex items-center justify-between px-8 py-6 border-b border-[#222222]">
          <div>
            <h3 className="font-headline text-xl font-black">{action === "APPROVE" ? "Approve Request" : "Reject Request"}</h3>
            <p className="text-slate-500 text-sm mt-0.5 truncate max-w-[260px]">
              {redemption.user?.full_name} · {redemption.reward?.name}
            </p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg bg-[#1a1a1a] flex items-center justify-center text-slate-400 hover:text-white transition-colors">
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-8 py-6 space-y-5">
          <div className="flex items-center gap-3 p-4 bg-[#0d0d0d] border border-[#222] rounded-xl">
            <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
              <span className="material-symbols-outlined text-primary text-lg">{redemption.reward?.icon ?? "redeem"}</span>
            </div>
            <div>
              <p className="font-bold text-white text-sm">{redemption.reward?.name}</p>
              <p className="text-slate-500 text-xs">
                {redemption.points_spent.toLocaleString()} pts ·{" "}
                {redemption.reward?.fulfillment_type === "COUPON" ? "Coupon" : "Manual Fulfilment"}
              </p>
            </div>
          </div>

          {action === "APPROVE" && (
            <>
              {isManual && (
                <div>
                  <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
                    Expected Delivery Date <span className="text-rose-400">*</span>
                  </label>
                  <input id="delivery-date-input" type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)}
                    min={TODAY} required
                    className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-3 text-sm text-white outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all" />
                </div>
              )}
              {!isManual && (
                <div className="p-4 bg-primary/5 border border-primary/15 rounded-xl text-primary text-sm">
                  <span className="material-symbols-outlined text-[16px] align-middle mr-1">flash_on</span>
                  This is a coupon reward — the code was delivered automatically. Approval updates the record only.
                </div>
              )}
              <div>
                <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
                  Admin Notes <span className="text-slate-600 normal-case tracking-normal">(optional)</span>
                </label>
                <textarea id="admin-notes-input" rows={2} value={adminNotes} onChange={(e) => setAdminNotes(e.target.value)}
                  placeholder="e.g. Will ship within 3 business days..."
                  className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 outline-none resize-none focus:ring-1 focus:ring-primary focus:border-primary transition-all" />
              </div>
            </>
          )}

          {action === "REJECT" && (
            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">
                Rejection Reason <span className="text-rose-400">*</span>
              </label>
              <textarea id="reject-reason-input" rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g. Out of stock at vendor. Points will be refunded." required
                className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 outline-none resize-none focus:ring-1 focus:ring-rose-500 focus:border-rose-500 transition-all" />
              <p className="text-slate-600 text-xs mt-1">{redemption.points_spent.toLocaleString()} pts will be refunded.</p>
            </div>
          )}

          <div className="flex gap-3 pt-2 border-t border-[#222222]">
            <button type="submit" id={`process-${action.toLowerCase()}-btn`} disabled={processMutation.isPending}
              className={`flex-1 flex items-center justify-center gap-2 font-bold px-6 py-3 rounded-xl transition-all disabled:opacity-60 ${
                action === "APPROVE"
                  ? "bg-primary text-black hover:brightness-110 shadow-[0_0_15px_rgba(204,255,0,0.15)]"
                  : "bg-rose-500 text-white hover:bg-rose-600"
              }`}>
              {processMutation.isPending
                ? <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                : <span className="material-symbols-outlined text-[18px]">{action === "APPROVE" ? "check_circle" : "cancel"}</span>}
              {processMutation.isPending ? "Processing…" : action === "APPROVE" ? "Confirm Approval" : "Reject Request"}
            </button>
            <button type="button" onClick={onClose} className="px-6 py-3 rounded-xl border border-[#2a2a2a] text-slate-400 hover:text-white font-medium text-sm transition-all">Cancel</button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Reward Table Row ─────────────────────────────────────────────

function RewardRow({ reward, onEdit, onDelete, onToggle, onManageCoupons, isToggling }: {
  reward: Reward; onEdit: () => void; onDelete: () => void; onToggle: () => void;
  onManageCoupons: () => void; isToggling: boolean;
}) {
  const { label: stockLabel, cls: stockCls } = stockBadge(reward.stock);
  const fb = fulfillmentBadge(reward.fulfillment_type);

  return (
    <tr className="group hover:bg-white/[0.02] transition-colors border-l-4 border-l-transparent hover:border-l-primary">
      <td className="px-6 py-4">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
            <span className="material-symbols-outlined text-primary text-lg">{reward.icon ?? "redeem"}</span>
          </div>
          <div className="min-w-0">
            <p className="font-bold text-white text-sm group-hover:text-primary transition-colors truncate">{reward.name}</p>
            <div className="flex items-center gap-2 mt-0.5">
              <p className="text-xs text-slate-500 truncate max-w-[120px]">{reward.category ?? "—"}</p>
              <span className={`text-[9px] font-label font-bold uppercase tracking-widest px-2 py-0.5 rounded-full border ${fb.cls}`}>{fb.label}</span>
            </div>
            {reward.fulfillment_type === "COUPON" && <CouponStatsChip rewardId={reward.id} />}
          </div>
        </div>
      </td>
      <td className="px-6 py-4">
        <div className="flex items-center gap-1.5 text-primary whitespace-nowrap">
          <span className="material-symbols-outlined text-[16px]">workspace_premium</span>
          <span className="font-bold text-sm">{reward.cost_points?.toLocaleString()} pts</span>
        </div>
      </td>
      <td className="px-6 py-4">
        <div className="flex flex-col gap-1">
          <span className={`text-xs font-bold px-2.5 py-1 rounded-full border w-fit ${stockCls}`}>{stockLabel}</span>
          <span className="text-[10px] text-slate-600 font-label">{reward.stock} remaining</span>
        </div>
      </td>
      <td className="px-6 py-4">
        <div className="flex items-center gap-2">
          <button onClick={onToggle} disabled={isToggling} title={reward.is_active ? "Click to deactivate" : "Click to activate"}
            className={`relative w-10 h-5 rounded-full transition-colors ${reward.is_active ? "bg-primary" : "bg-[#333333]"} disabled:opacity-50`}>
            <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all ${reward.is_active ? "left-5" : "left-0.5"}`} />
          </button>
          <span className={`text-xs font-bold ${reward.is_active ? "text-primary" : "text-slate-500"}`}>
            {reward.is_active ? "Active" : "Inactive"}
          </span>
        </div>
      </td>
      <td className="px-6 py-4">
        <div className="flex items-center gap-2">
          {reward.fulfillment_type === "COUPON" && (
            <button id={`manage-codes-${reward.id}`} onClick={onManageCoupons}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/20 text-primary text-xs font-bold hover:bg-primary/20 transition-all">
              <span className="material-symbols-outlined text-[14px]">confirmation_number</span>Codes
            </button>
          )}
          <button id={`edit-reward-${reward.id}`} onClick={onEdit}
            className="w-8 h-8 rounded-lg bg-[#1a1a1a] border border-[#2a2a2a] flex items-center justify-center text-slate-400 hover:text-primary hover:border-primary/30 transition-all">
            <span className="material-symbols-outlined text-[16px]">edit</span>
          </button>
          <button id={`delete-reward-${reward.id}`} onClick={onDelete}
            className="w-8 h-8 rounded-lg bg-[#1a1a1a] border border-[#2a2a2a] flex items-center justify-center text-slate-400 hover:text-rose-400 hover:border-rose-500/30 transition-all">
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
  const { data: allRedemptions = [], isLoading: redemptionsLoading } = useAllRedemptions();
  const updateMutation = useUpdateReward();

  const [activeTab, setActiveTab] = useState<"rewards" | "redemptions">("rewards");
  const [modal, setModal] = useState<
    | { type: "add" }
    | { type: "edit";  reward: Reward }
    | { type: "delete"; reward: Reward }
    | { type: "manage-coupons"; reward: Reward }
    | { type: "process"; redemption: RedemptionRequest; action: "APPROVE" | "REJECT" }
    | null
  >(null);
  const [search, setSearch]                     = useState("");
  const [statusFilter, setStatusFilter]         = useState<"all" | "active" | "inactive">("all");
  const [redemptionFilter, setRedemptionFilter] = useState<"all" | "PENDING" | "FULFILLED" | "CANCELLED">("PENDING");
  const [togglingId, setTogglingId]             = useState<string | null>(null);

  const filteredRewards = rewards.filter((r) => {
    const matchSearch = !search || r.name.toLowerCase().includes(search.toLowerCase()) || (r.category ?? "").toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "all" || (statusFilter === "active" && r.is_active) || (statusFilter === "inactive" && !r.is_active);
    return matchSearch && matchStatus;
  });

  const filteredRedemptions = allRedemptions.filter((r) =>
    redemptionFilter === "all" ? true : r.status === redemptionFilter
  );

  const handleToggle = async (reward: Reward) => {
    setTogglingId(reward.id);
    try { await updateMutation.mutateAsync({ id: reward.id, updates: { is_active: !reward.is_active } }); }
    finally { setTogglingId(null); }
  };

  const activeCount     = rewards.filter((r) => r.is_active).length;
  const outOfStockCount = rewards.filter((r) => r.stock === 0).length;
  const pendingRedCount = allRedemptions.filter((r) => r.status === "PENDING").length;

  return (
    <main className="min-h-screen min-w-0">
      {/* ═══ HEADER ═══ */}
      <header className="p-8 lg:p-12">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div>
            <span className="font-label text-xs uppercase tracking-[0.3em] text-primary mb-2 block">Admin Panel</span>
            <h2 className="text-3xl lg:text-4xl font-extrabold text-white tracking-tight">Rewards Management</h2>
            <p className="text-slate-400 mt-1 text-lg">Create, edit, manage rewards and process student redemption requests.</p>
          </div>
          {activeTab === "rewards" && (
            <button id="add-reward-btn" onClick={() => setModal({ type: "add" })}
              className="flex items-center gap-2 bg-primary text-black px-6 py-3 rounded-xl font-bold hover:brightness-110 transition-all shadow-[0_0_15px_rgba(204,255,0,0.2)] whitespace-nowrap">
              <span className="material-symbols-outlined text-[20px]">add_circle</span>
              Add Reward
            </button>
          )}
        </div>

        {/* Stats */}
        <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: "Total Rewards",    value: rewards.length,     icon: "redeem",     color: "text-primary" },
            { label: "Active",           value: activeCount,        icon: "check_circle", color: "text-emerald-400" },
            { label: "Out of Stock",     value: outOfStockCount,    icon: "inventory_2",  color: "text-rose-400" },
            { label: "Pending Requests", value: pendingRedCount,    icon: "pending",      color: "text-amber-400" },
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

        {/* Tabs */}
        <div className="mt-6 flex items-center gap-1 bg-[#141414] border border-[#222222] rounded-xl p-1 w-fit">
          {([
            ["rewards",     "redeem",       "Rewards"],
            ["redemptions", "receipt_long", `Redemptions${pendingRedCount > 0 ? ` (${pendingRedCount})` : ""}`],
          ] as const).map(([tab, icon, label]) => (
            <button key={tab} id={`admin-tab-${tab}`} onClick={() => setActiveTab(tab as "rewards" | "redemptions")}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-lg font-label font-bold text-xs uppercase tracking-widest transition-all ${
                activeTab === tab ? "bg-primary text-black shadow-sm" : "text-slate-500 hover:text-white"
              }`}>
              <span className="material-symbols-outlined text-[16px]">{icon}</span>
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* ═══ REWARDS TAB ═══ */}
      {activeTab === "rewards" && (
        <section className="px-8 lg:px-12 pb-12">
          <div className="mb-6 flex flex-col sm:flex-row items-start sm:items-center gap-4">
            <div className="relative flex-1 max-w-xs">
              <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 text-lg">search</span>
              <input className="w-full bg-[#141414] border border-[#222222] text-sm rounded-xl pl-11 pr-4 py-2.5 text-slate-200 placeholder:text-slate-600 outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
                placeholder="Search rewards…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <div className="flex items-center gap-1 bg-[#141414] border border-[#222222] rounded-xl p-1">
              {(["all", "active", "inactive"] as const).map((k) => (
                <button key={k} onClick={() => setStatusFilter(k)}
                  className={`px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-widest transition-all ${statusFilter === k ? "bg-primary text-black shadow-sm" : "text-slate-500 hover:text-white"}`}>
                  {k}
                </button>
              ))}
            </div>
          </div>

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
                      {["Reward", "Points Cost", "Stock", "Status", "Actions"].map((h) => (
                        <th key={h} className="px-6 py-4 text-[10px] font-bold uppercase tracking-widest text-slate-500">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#1a1a1a]">
                    {filteredRewards.map((reward) => (
                      <RewardRow key={reward.id} reward={reward}
                        onEdit={() => setModal({ type: "edit", reward })}
                        onDelete={() => setModal({ type: "delete", reward })}
                        onToggle={() => handleToggle(reward)}
                        onManageCoupons={() => setModal({ type: "manage-coupons", reward })}
                        isToggling={togglingId === reward.id} />
                    ))}
                  </tbody>
                </table>
              </div>
              {filteredRewards.length === 0 && (
                <div className="text-center py-20">
                  <span className="material-symbols-outlined text-4xl text-slate-700 mb-3 block">redeem</span>
                  <p className="text-slate-500 text-sm">
                    {search ? "No rewards match your search." : "No rewards yet. Click \"Add Reward\" to create the first one."}
                  </p>
                </div>
              )}
            </div>
          )}
          {filteredRewards.length > 0 && (
            <p className="text-slate-600 text-xs font-label mt-3 text-right">
              Showing {filteredRewards.length} of {rewards.length} rewards
            </p>
          )}
        </section>
      )}

      {/* ═══ REDEMPTIONS TAB ═══ */}
      {activeTab === "redemptions" && (
        <section className="px-8 lg:px-12 pb-12">
          <div className="mb-6 flex items-center gap-1 bg-[#141414] border border-[#222222] rounded-xl p-1 w-fit">
            {(["all", "PENDING", "FULFILLED", "CANCELLED"] as const).map((k) => (
              <button key={k} id={`redemption-filter-${k.toLowerCase()}`} onClick={() => setRedemptionFilter(k)}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold uppercase tracking-widest transition-all ${redemptionFilter === k ? "bg-primary text-black shadow-sm" : "text-slate-500 hover:text-white"}`}>
                {k === "all" ? "All" : k.charAt(0) + k.slice(1).toLowerCase()}
              </button>
            ))}
          </div>

          {redemptionsLoading ? (
            <div className="flex items-center justify-center py-20">
              <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
          ) : filteredRedemptions.length === 0 ? (
            <div className="text-center py-20">
              <span className="material-symbols-outlined text-4xl text-slate-700 mb-3 block">receipt_long</span>
              <p className="text-slate-500 text-sm">No {redemptionFilter !== "all" ? redemptionFilter.toLowerCase() : ""} redemption requests.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredRedemptions.map((r) => {
                const { label: sLabel, icon: sIcon, cls: sCls } = redemptionStatusBadge(r.status);
                const isCoupon = r.reward?.fulfillment_type === "COUPON";
                const couponExpired = r.coupon_expires_at ? isCouponExpired(r.coupon_expires_at) : false;

                return (
                  <div key={r.id} className="flex flex-col lg:flex-row lg:items-center gap-4 bg-[#121212] border border-[#222] rounded-2xl p-5">
                    <div className="w-11 h-11 rounded-full bg-[#1a1a1a] border border-[#2a2a2a] flex items-center justify-center flex-shrink-0 text-slate-400 text-sm font-bold uppercase">
                      {r.user?.full_name?.charAt(0) ?? "?"}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-bold text-white text-sm">{r.user?.full_name}</p>
                        <span className="text-slate-600 text-xs">·</span>
                        <p className="text-slate-400 text-xs">{r.user?.email}</p>
                      </div>
                      <p className="text-slate-500 text-xs mt-0.5">
                        <span className="text-white font-semibold">"{r.reward?.name}"</span>
                        {" · "}{r.points_spent > 0 ? `${r.points_spent.toLocaleString()} pts` : "Free"}
                        {" · "}{new Date(r.redeemed_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                      </p>
                      <span className={`inline-flex items-center gap-1 text-[10px] font-label font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border mt-1 ${fulfillmentBadge(r.reward?.fulfillment_type ?? "MANUAL").cls}`}>
                        <span className="material-symbols-outlined text-[11px]">{isCoupon ? "flash_on" : "local_shipping"}</span>
                        {isCoupon ? "Coupon" : "Manual"}
                      </span>
                      {r.coupon_code && (
                        <p className="text-primary text-xs mt-1.5 font-mono">
                          <span className="material-symbols-outlined text-[12px] align-middle mr-1">confirmation_number</span>
                          Code: <span className="font-bold">{r.coupon_code}</span>
                          {r.coupon_expires_at && (
                            <span className={`ml-2 ${couponExpired ? "text-rose-400" : "text-slate-500"}`}>
                              · {couponExpired ? "Expired" : "Exp"}:{" "}
                              {formatDate(r.coupon_expires_at)}
                            </span>
                          )}
                        </p>
                      )}
                      {r.expected_delivery && (
                        <p className="text-sky-400 text-xs mt-1">
                          <span className="material-symbols-outlined text-[12px] align-middle mr-1">local_shipping</span>
                          Est. delivery: {formatDate(r.expected_delivery)}
                          {r.admin_notes && <span className="text-slate-500"> · {r.admin_notes}</span>}
                        </p>
                      )}
                      {r.rejection_reason && (
                        <p className="text-rose-400 text-xs mt-1">Rejected: {r.rejection_reason}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-3 flex-shrink-0">
                      <span className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full border ${sCls}`}>
                        <span className="material-symbols-outlined text-[14px]">{sIcon}</span>
                        {sLabel}
                      </span>
                      {r.status === "PENDING" && (
                        <div className="flex items-center gap-2">
                          <button id={`approve-${r.id}`} onClick={() => setModal({ type: "process", redemption: r, action: "APPROVE" })}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary/10 border border-primary/20 text-primary text-xs font-bold hover:bg-primary/20 transition-all">
                            <span className="material-symbols-outlined text-[14px]">check_circle</span>Approve
                          </button>
                          <button id={`reject-${r.id}`} onClick={() => setModal({ type: "process", redemption: r, action: "REJECT" })}
                            className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-xs font-bold hover:bg-rose-500/20 transition-all">
                            <span className="material-symbols-outlined text-[14px]">cancel</span>Reject
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* ═══ MODALS ═══ */}
      {modal?.type === "add"            && <RewardModal mode="add" onClose={() => setModal(null)} />}
      {modal?.type === "edit"           && <RewardModal mode="edit" initial={modal.reward} onClose={() => setModal(null)} />}
      {modal?.type === "delete"         && <DeleteModal reward={modal.reward} onClose={() => setModal(null)} />}
      {modal?.type === "manage-coupons" && <ManageCouponsModal reward={modal.reward} onClose={() => setModal(null)} />}
      {modal?.type === "process"        && (
        <ProcessModal redemption={modal.redemption} action={modal.action} onClose={() => setModal(null)} />
      )}
    </main>
  );
}
