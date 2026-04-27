"use client";

import { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useCampaignById, useUpdateCampaign, useSkills, useCreateSkill } from "@/hooks/useSupabase";
import type { Campaign } from "@/types/api";
import DateTimePicker from "@/components/ui/DateTimePicker";
import ImageUpload from "@/components/ui/ImageUpload";

export default function EditCampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const { id } = use(params);
  
  const { data: campaign, isLoading: cLoading } = useCampaignById(id);
  const updateMutation = useUpdateCampaign();

  const { data: availableSkills = [], isLoading: loadingSkills } = useSkills();
  const createSkillMut = useCreateSkill();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [brandName, setBrandName] = useState("");
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [endDate, setEndDate] = useState<Date | null>(null);
  const [status, setStatus] = useState<"DRAFT" | "ACTIVE" | "ENDED" | "CLOSED">("DRAFT");
  const [skills, setSkills] = useState<string[]>([]);
  const [newSkillStr, setNewSkillStr] = useState("");
  const [isFeatured, setIsFeatured] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Pre-fill form when campaign loads
  useEffect(() => {
    if (campaign) {
      setTitle(campaign.title || "");
      setDescription(campaign.description || "");
      setBrandName(campaign.brand_name || "");
      setStartDate(campaign.start_date ? new Date(campaign.start_date) : null);
      setEndDate(campaign.end_date ? new Date(campaign.end_date) : null);
      setStatus(campaign.status as any || "DRAFT");
      setSkills(Array.isArray(campaign.skills) ? campaign.skills : []);
      setIsFeatured(campaign.is_featured ?? false);
      setImageUrl(campaign.image_url ?? null);
    }
  }, [campaign]);

  function handleCreateSkill() {
    if (!newSkillStr.trim()) return;
    const s = newSkillStr.trim().toUpperCase().replace(/\s+/g, "_");
    if (!skills.includes(s)) setSkills((prev) => [...prev, s]);
    createSkillMut.mutate(s);
    setNewSkillStr("");
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) { setError("Title is required."); return; }
    if (!startDate) { setError("Start date is required."); return; }
    setError(null);

    updateMutation.mutate(
      {
        id,
        updates: {
          title: title.trim(),
          description: description.trim() || null,
          brand_name: brandName.trim() || null,
          start_date: startDate.toISOString(),
          end_date: endDate ? endDate.toISOString() : null,
          status: status as Campaign["status"],
          skills,
          is_featured: isFeatured,
          image_url: imageUrl ?? null,
        }
      },
      {
        onSuccess: () => router.push(`/admin/campaigns/${id}`),
        onError: (err) => setError(err instanceof Error ? err.message : "Failed to update campaign"),
      }
    );
  }

  if (cLoading) {
    return (
      <main className="p-6 lg:p-12 min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </main>
    );
  }

  return (
    <main className="p-6 lg:p-12 min-h-screen min-w-0 max-w-3xl mx-auto">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[#94a3b8] text-sm mb-8 font-label overflow-x-auto whitespace-nowrap">
        <Link href="/admin/campaigns" className="hover:text-primary transition-colors">Campaigns</Link>
        <span className="material-symbols-outlined text-sm">chevron_right</span>
        <Link href={`/admin/campaigns/${id}`} className="hover:text-primary transition-colors truncate">{campaign?.title}</Link>
        <span className="material-symbols-outlined text-sm">chevron_right</span>
        <span className="text-[#f5f6f8]">Edit</span>
      </div>

      <div className="mb-10">
        <span className="font-label uppercase tracking-[0.3em] text-primary text-xs mb-3 block">Edit Campaign</span>
        <h1 className="font-headline text-4xl font-black tracking-tight truncate">{campaign?.title}</h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Title */}
        <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
          <label className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8] mb-3 block">Campaign Title *</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Summer Referral Blast"
            className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl p-4 text-[#f5f6f8] placeholder:text-[#94a3b8]/50 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-sm"
          />
        </div>

        {/* Brand Name */}
        <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
          <label className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8] mb-3 block">Brand Name</label>
          <input
            type="text"
            value={brandName}
            onChange={(e) => setBrandName(e.target.value)}
            placeholder="e.g. EcoLife Essentials"
            className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl p-4 text-[#f5f6f8] placeholder:text-[#94a3b8]/50 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-sm"
          />
        </div>

        {/* Description */}
        <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
          <label className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8] mb-3 block">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            placeholder="Describe the campaign goals, expectations, and scope..."
            className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl p-4 text-[#f5f6f8] placeholder:text-[#94a3b8]/50 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-sm resize-none"
          />
        </div>

        {/* Dates */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
            <label className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8] mb-1 block">
              Start Date *
            </label>
            <p className="text-[9px] text-slate-600 font-label uppercase tracking-widest mb-3">When the campaign goes live</p>
            <DateTimePicker
              value={startDate}
              onChange={(d) => {
                setStartDate(d);
                if (endDate && d && endDate < d) setEndDate(null);
              }}
              required
              placeholder="Pick start date & time"
            />
          </div>

          <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
            <label className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8] mb-1 block">
              End Date <span className="normal-case tracking-normal text-slate-600">(optional)</span>
            </label>
            <p className="text-[9px] text-slate-600 font-label uppercase tracking-widest mb-3">Leave empty for open-ended campaigns</p>
            <DateTimePicker
              value={endDate}
              onChange={setEndDate}
              minDate={startDate ?? undefined}
              placeholder="Pick end date & time"
            />
          </div>
        </div>

        {/* Dynamic Skills */}
        <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
          <label className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8] mb-1 block">Skills Available</label>
          <p className="text-[9px] text-slate-600 font-label uppercase tracking-widest mb-4">Tag the skills this campaign focuses on</p>
          
          {loadingSkills ? (
            <p className="text-xs text-[#94a3b8] animate-pulse">Loading skills...</p>
          ) : (
            <div className="flex flex-wrap gap-2 mb-4">
              {availableSkills.map((skill) => {
                const active = skills.includes(skill);
                const label = skill.replace(/_/g, " ");
                return (
                  <button
                    key={skill}
                    type="button"
                    onClick={() => setSkills(prev => prev.includes(skill) ? prev.filter(s => s !== skill) : [...prev, skill])}
                    className={`px-4 py-2 rounded-full text-xs font-bold border transition-all uppercase tracking-wider ${
                      active
                        ? "bg-primary/10 text-primary border-primary/30 shadow-[0_0_10px_rgba(204,255,0,0.15)]"
                        : "bg-[#0a0a0a] text-[#64748b] border-[#222222] hover:border-[#444] hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center gap-2 max-w-sm mt-2">
            <input
              type="text"
              value={newSkillStr}
              onChange={(e) => setNewSkillStr(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleCreateSkill(); } }}
              placeholder="e.g. MARKETING"
              className="flex-1 bg-[#0a0a0a] border border-[#222222] rounded-lg px-3 py-2 text-[#f5f6f8] placeholder:text-[#94a3b8]/50 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-sm uppercase"
            />
            <button
              type="button"
              onClick={handleCreateSkill}
              disabled={!newSkillStr.trim() || createSkillMut.isPending}
              className="bg-[#222] hover:bg-[#333] text-white px-4 py-2 rounded-lg text-xs font-bold transition-colors disabled:opacity-50"
            >
              Add
            </button>
          </div>
        </div>

        {/* Campaign Banner Image */}
        <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
          <ImageUpload
            label="Campaign Banner Image (optional)"
            value={imageUrl}
            onChange={setImageUrl}
            onClear={() => setImageUrl(null)}
            folder="campaigns"
          />
          <p className="text-[9px] font-label uppercase tracking-widest text-slate-600 mt-2">
            Recommended: 1200 × 630 px · JPG / PNG / WEBP · max 5 MB
          </p>
        </div>

        {/* Status */}
        <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
          <label className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8] mb-3 block">Status</label>
          <div className="flex flex-wrap gap-3">
            {(["DRAFT", "ACTIVE", "ENDED", "CLOSED"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatus(s)}
                className={`flex-1 min-w-[80px] px-3 py-2.5 rounded-xl text-xs font-bold border transition-all ${
                  status === s
                    ? "bg-primary/10 text-primary border-primary/20"
                    : "bg-[#0a0a0a] text-[#94a3b8] border-[#222222] hover:border-[#333333]"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>

        {/* Featured Campaign */}
        <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
          <label className="flex items-start gap-4 cursor-pointer select-none">
            <div className="relative mt-0.5">
              <input
                type="checkbox"
                id="edit-is-featured-checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-5 h-5 rounded border border-[#333] bg-[#0a0a0a] peer-checked:bg-primary peer-checked:border-primary transition-all flex items-center justify-center">
                {isFeatured && <span className="material-symbols-outlined text-black text-[14px] font-bold">check</span>}
              </div>
            </div>
            <div>
              <p className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8] mb-1">Featured Campaign</p>
              <p className="text-white text-sm font-semibold">Show in the Featured Carousel</p>
              <p className="text-slate-500 text-xs mt-0.5">
                Featured campaigns appear in the highlighted carousel at the top of the Student Tasks page.
              </p>
            </div>
          </label>
        </div>

        {/* Error */}
        {error && (
          <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-4 flex items-center gap-3">
            <span className="material-symbols-outlined text-rose-400">error</span>
            <p className="text-rose-400 text-sm">{error}</p>
          </div>
        )}

        {/* Submit */}
        <div className="flex flex-col sm:flex-row gap-4 pt-4">
          <button
            type="submit"
            disabled={updateMutation.isPending}
            className="flex-1 bg-primary text-black font-bold py-4 rounded-xl uppercase tracking-tight hover:brightness-110 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_0_15px_rgba(204,255,0,0.15)] flex items-center justify-center gap-2"
          >
            {updateMutation.isPending ? (
              <>
                <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <span className="material-symbols-outlined">save</span>
                Save Changes
              </>
            )}
          </button>
          <Link href={`/admin/campaigns/${id}`} className="sm:w-1/3 bg-[#1a1a1a] border border-[#222222] text-[#94a3b8] font-bold py-4 rounded-xl uppercase tracking-tight hover:bg-[#222222] transition-all text-center">
            Cancel
          </Link>
        </div>
      </form>
    </main>
  );
}
