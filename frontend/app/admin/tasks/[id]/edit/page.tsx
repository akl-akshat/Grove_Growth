"use client";

import { useState, useEffect, use } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTaskById, useUpdateTask, useCampaigns, useSkills, useCreateSkill } from "@/hooks/useSupabase";
import DateTimePicker from "@/components/ui/DateTimePicker";
import MultiImageUpload from "@/components/ui/MultiImageUpload";
import ImageUpload from "@/components/ui/ImageUpload";
import type { Campaign, Task } from "@/types/api";

export default function EditTaskPage({ params }: { params: Promise<{ id: string }> }) {
  const router = useRouter();
  const { id } = use(params);

  const { data: task, isLoading: tLoading, error: tError } = useTaskById(id);
  const updateMutation = useUpdateTask();
  const { data: campaigns } = useCampaigns();

  const [campaignId, setCampaignId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [pointsReward, setPointsReward] = useState("");
  const [xpReward, setXpReward] = useState("");
  const [submissionType, setSubmissionType] = useState<"FILE" | "URL" | "FORM">("FILE");
  const [maxCapacity, setMaxCapacity] = useState("");
  const [deadline, setDeadline] = useState<Date | null>(null);
  const [status, setStatus] = useState<"DRAFT" | "ACTIVE" | "ENDED" | "CLOSED">("DRAFT");
  const [skills, setSkills] = useState<string[]>([]);
  const [newSkillStr, setNewSkillStr] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const { data: availableSkills = [], isLoading: loadingSkills } = useSkills();
  const createSkillMut = useCreateSkill();

  useEffect(() => {
    if (task) {
      setCampaignId(task.campaign_id);
      setTitle(task.title);
      setDescription(task.description || "");
      setPointsReward(String(task.points_reward));
      setXpReward(String(task.xp_reward));
      setSubmissionType(task.submission_type as any);
      setMaxCapacity(task.max_capacity ? String(task.max_capacity) : "");
      setDeadline(task.deadline ? new Date(task.deadline) : null);
      setStatus(task.status as any || "DRAFT");
      setSkills(Array.isArray(task.skills) ? task.skills : []);
      setImageUrl(task.image_url || null);
      setImageUrls(Array.isArray(task.image_urls) ? task.image_urls : []);
    }
  }, [task]);

  function handleCreateSkill() {
    if (!newSkillStr.trim()) return;
    const s = newSkillStr.trim().toUpperCase().replace(/\s+/g, "_");
    if (!skills.includes(s)) setSkills((prev) => [...prev, s]);
    createSkillMut.mutate(s);
    setNewSkillStr("");
  }

  // Derive the selected campaign object to enforce deadline constraints
  const selectedCampaign = (campaigns ?? []).find((c: Campaign) => c.id === campaignId);
  const campaignStart = selectedCampaign?.start_date ? new Date(selectedCampaign.start_date) : undefined;
  const campaignEnd   = selectedCampaign?.end_date   ? new Date(selectedCampaign.end_date)   : undefined;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!campaignId) { setError("Please select a campaign."); return; }
    if (!title.trim()) { setError("Title is required."); return; }
    const pts = Number(pointsReward);
    if (!pts || pts <= 0) { setError("Points reward must be a positive number."); return; }
    const xp = xpReward ? Number(xpReward) : pts * 2;
    if (xp <= 0) { setError("XP reward must be a positive number."); return; }

    // Validate deadline is within campaign dates
    if (deadline) {
      if (campaignStart && deadline < campaignStart) {
        setError(`Deadline cannot be before the campaign start date (${campaignStart.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}).`);
        return;
      }
      if (campaignEnd && deadline > campaignEnd) {
        setError(`Deadline cannot be after the campaign end date (${campaignEnd.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}).`);
        return;
      }
    }

    setError(null);

    updateMutation.mutate(
      {
        id,
        updates: {
          campaign_id: campaignId,
          title: title.trim(),
          description: description.trim() || null,
          points_reward: pts,
          xp_reward: xp,
          submission_type: submissionType,
          max_capacity: maxCapacity ? Number(maxCapacity) : null,
          deadline: deadline ? deadline.toISOString() : null,
          status: status as Task["status"],
          skills,
          image_url: imageUrl,
          image_urls: imageUrls,
        }
      },
      {
        onSuccess: () => router.push(`/admin/campaigns/${campaignId}`),
        onError: (err) => setError(err instanceof Error ? err.message : "Failed to update task"),
      }
    );
  }

  // When campaign changes, clear the deadline if it's now out of range
  function handleCampaignChange(id: string) {
    setCampaignId(id);
    const camp = (campaigns ?? []).find((c: Campaign) => c.id === id);
    if (deadline && camp) {
      const start = camp.start_date ? new Date(camp.start_date) : null;
      const end   = camp.end_date   ? new Date(camp.end_date)   : null;
      if ((start && deadline < start) || (end && deadline > end)) {
        setDeadline(null); // reset out-of-range deadline
      }
    }
  }

  if (tLoading) {
    return (
      <main className="p-6 lg:p-12 min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </main>
    );
  }

  if (tError || !task) {
    return (
      <main className="p-6 lg:p-12 min-h-screen flex items-center justify-center">
        <div className="text-center">
          <span className="material-symbols-outlined text-4xl text-slate-600 mb-4 block">error</span>
          <p className="text-slate-400 text-lg">Task not found.</p>
          <button onClick={() => router.back()} className="text-primary text-sm mt-4 block">← Go Back</button>
        </div>
      </main>
    );
  }

  return (
    <main className="p-6 lg:p-12 min-h-screen min-w-0 max-w-3xl mx-auto">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[#94a3b8] text-sm mb-8 font-label">
        <Link href="/admin/campaigns" className="hover:text-primary transition-colors">Campaigns</Link>
        <span className="material-symbols-outlined text-sm">chevron_right</span>
        <Link href={`/admin/campaigns/${campaignId}`} className="hover:text-primary transition-colors truncate max-w-[200px]">{selectedCampaign?.title ?? "Campaign"}</Link>
        <span className="material-symbols-outlined text-sm">chevron_right</span>
        <span className="text-[#f5f6f8]">Edit Task</span>
      </div>

      <div className="mb-10">
        <span className="font-label uppercase tracking-[0.3em] text-primary text-xs mb-3 block">Edit Task</span>
        <h1 className="font-headline text-4xl font-black tracking-tight">{task.title}</h1>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Campaign */}
        <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
          <label className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8] mb-3 block">Campaign *</label>
          <select
            value={campaignId}
            onChange={(e) => handleCampaignChange(e.target.value)}
            className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl p-4 text-[#f5f6f8] focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-sm"
          >
            <option value="">Select a campaign...</option>
            {(campaigns ?? []).map((c: Campaign) => (
              <option key={c.id} value={c.id}>{c.title}</option>
            ))}
          </select>
        </div>

        {/* Title */}
        <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
          <label className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8] mb-3 block">Task Title *</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Unboxing Reel (Instagram)"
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
            placeholder="Describe the task requirements..."
            className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl p-4 text-[#f5f6f8] placeholder:text-[#94a3b8]/50 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-sm resize-none"
          />
        </div>

        {/* Points + XP Reward */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
            <label className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8] mb-1 block">
              Points Reward * <span className="normal-case tracking-normal text-primary/50">(spendable)</span>
            </label>
            <p className="text-[8px] text-slate-600 mb-3 font-label uppercase tracking-widest">What students can spend in the marketplace</p>
            <input
              type="number"
              value={pointsReward}
              onChange={(e) => {
                setPointsReward(e.target.value);
                // Auto-suggest XP = 2× PTS if XP hasn't been manually changed
                if (!xpReward) setXpReward(String(Number(e.target.value) * 2));
              }}
              min="1"
              placeholder="e.g. 100"
              className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl p-4 text-[#f5f6f8] placeholder:text-[#94a3b8]/50 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-sm"
            />
          </div>

          <div className="bg-[#121212] border border-primary/10 rounded-2xl p-6">
            <label className="font-label text-[10px] uppercase tracking-widest text-primary/70 mb-1 block">
              XP Reward * <span className="normal-case tracking-normal text-primary/40">(rank progression)</span>
            </label>
            <p className="text-[8px] text-slate-600 mb-3 font-label uppercase tracking-widest">Used for leaderboard ranking · never decreases</p>
            <input
              type="number"
              value={xpReward}
              onChange={(e) => setXpReward(e.target.value)}
              min="1"
              placeholder={pointsReward ? String(Number(pointsReward) * 2) : "e.g. 200"}
              className="w-full bg-[#0a0a0a] border border-primary/20 rounded-xl p-4 text-[#f5f6f8] placeholder:text-[#94a3b8]/50 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-sm"
            />
          </div>
        </div>

        {/* Submission Type */}
        <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
          <label className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8] mb-3 block">Submission Type *</label>
          <div className="flex gap-2">
            {(["FILE", "URL", "FORM"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setSubmissionType(t)}
                className={`flex-1 px-3 py-2.5 rounded-xl text-sm font-bold border transition-all ${
                  submissionType === t
                    ? "bg-primary/10 text-primary border-primary/20"
                    : "bg-[#0a0a0a] text-[#94a3b8] border-[#222222] hover:border-[#333333]"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        {/* Skills */}
        <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
          <label className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8] mb-1 block">Skills Developed</label>
          <p className="text-[8px] text-slate-600 mb-4 font-label uppercase tracking-widest">Tag which skills this task builds — powers the student Skills Radar</p>
          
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
                    onClick={() =>
                      setSkills(prev =>
                        prev.includes(skill) ? prev.filter(s => s !== skill) : [...prev, skill]
                      )
                    }
                    className={`px-4 py-2 rounded-full text-xs font-bold border transition-all uppercase tracking-wider ${
                      active
                        ? "bg-primary/15 text-primary border-primary/40 shadow-[0_0_10px_rgba(204,255,0,0.2)]"
                        : "bg-[#0a0a0a] text-[#64748b] border-[#222222] hover:border-[#444] hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Create new skill inline */}
          <div className="flex items-center gap-2 max-w-sm mt-2">
            <input
              type="text"
              value={newSkillStr}
              onChange={(e) => setNewSkillStr(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); handleCreateSkill(); } }}
              placeholder="e.g. DATA ANALYSIS"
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

        {/* Capacity + Deadline */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
            <label className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8] mb-3 block">Max Capacity <span className="text-[#94a3b8]/50 normal-case">(leave empty for ∞)</span></label>
            <input
              type="number"
              value={maxCapacity}
              onChange={(e) => setMaxCapacity(e.target.value)}
              min="1"
              placeholder="e.g. 50"
              className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl p-4 text-[#f5f6f8] placeholder:text-[#94a3b8]/50 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-sm"
            />
          </div>

          <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
            <label className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8] mb-1 block">
              Deadline <span className="normal-case tracking-normal text-slate-600">(optional)</span>
            </label>
            {campaignStart || campaignEnd ? (
              <p className="text-[9px] font-label uppercase tracking-widest mb-3 text-primary/60">
                <span className="material-symbols-outlined text-[11px] align-middle mr-1">event_available</span>
                Must be within campaign:
                {campaignStart ? ` From ${campaignStart.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : " No start"}
                {campaignEnd   ? ` – ${campaignEnd.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}` : " – No end"}
              </p>
            ) : (
              <p className="text-[9px] text-slate-600 font-label uppercase tracking-widest mb-3">Leave empty for no deadline</p>
            )}
            <DateTimePicker
              value={deadline}
              onChange={setDeadline}
              minDate={campaignStart}
              maxDate={campaignEnd}
              placeholder="Pick a deadline..."
            />
          </div>
        </div>

        {/* Task Banner Image */}
        <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
          <ImageUpload
            label="Featured Banner Image (optional)"
            value={imageUrl}
            onChange={setImageUrl}
            onClear={() => setImageUrl(null)}
            folder="tasks"
          />
          <p className="text-[9px] font-label uppercase tracking-widest text-slate-600 mt-2">
            Recommended: 1200 × 630 px · JPG / PNG / WEBP · max 5 MB
          </p>
        </div>

        {/* Task Slideshow Images */}
        <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
          <MultiImageUpload
            label="Task Slideshow Images (optional)"
            values={imageUrls}
            onChange={setImageUrls}
            folder="tasks"
          />
          <p className="text-[9px] font-label uppercase tracking-widest text-slate-600 mt-3">
            Upload up to 6 images — students will see a slideshow on the task detail page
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
          <Link
            href={`/admin/campaigns/${campaignId}`}
            className="sm:w-1/3 bg-[#1a1a1a] border border-[#222222] text-[#94a3b8] font-bold py-4 rounded-xl uppercase tracking-tight hover:bg-[#222222] transition-all text-center"
          >
            Cancel
          </Link>
        </div>
      </form>
    </main>
  );
}
