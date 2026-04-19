"use client";

import { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useCampaigns, useCreateTask, useSkills, useCreateSkill } from "@/hooks/useSupabase";
import { useAuthStore } from "@/lib/authStore";
import DateTimePicker from "@/components/ui/DateTimePicker";
import MultiImageUpload from "@/components/ui/MultiImageUpload";
import type { Campaign } from "@/types/api";

function CreateTaskForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preselectedCampaign = searchParams.get("campaignId") ?? "";
  const createMutation = useCreateTask();
  const { data: campaigns } = useCampaigns();
  const userId = useAuthStore((s) => s.userId);

  const [campaignId, setCampaignId] = useState(preselectedCampaign);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [pointsReward, setPointsReward] = useState("");
  const [xpReward, setXpReward] = useState("");
  const [submissionType, setSubmissionType] = useState<"FILE" | "URL" | "FORM">("FILE");
  const [maxCapacity, setMaxCapacity] = useState("");
  const [deadline, setDeadline] = useState<Date | null>(null);
  const [status, setStatus] = useState<"DRAFT" | "ACTIVE">("DRAFT");
  const [skills, setSkills] = useState<string[]>([]);
  const [newSkillStr, setNewSkillStr] = useState("");
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const { data: availableSkills = [], isLoading: loadingSkills } = useSkills();
  const createSkillMut = useCreateSkill();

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

    createMutation.mutate(
      {
        campaign_id: campaignId,
        title: title.trim(),
        description: description.trim() || null,
        points_reward: pts,
        xp_reward: xp,
        submission_type: submissionType,
        max_capacity: maxCapacity ? Number(maxCapacity) : null,
        deadline: deadline ? deadline.toISOString() : null,
        created_by: userId ?? undefined,
        status,
        skills,
        image_url: imageUrls[0] ?? null,
        image_urls: imageUrls,
      } as Parameters<typeof createMutation.mutate>[0],
      {
        onSuccess: () => router.push(preselectedCampaign ? `/admin/campaigns/${preselectedCampaign}` : "/admin/campaigns"),
        onError: (err) => setError(err instanceof Error ? err.message : "Failed to create task"),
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

  return (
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
        <div className="flex gap-3">
          {(["DRAFT", "ACTIVE"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatus(s)}
              className={`px-5 py-2.5 rounded-xl text-sm font-bold border transition-all ${
                status === s
                  ? s === "ACTIVE"
                    ? "bg-primary/10 text-primary border-primary/20"
                    : "bg-orange-500/10 text-orange-500 border-orange-500/20"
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
          disabled={createMutation.isPending}
          className="flex-1 bg-primary text-black font-bold py-4 rounded-xl uppercase tracking-tight hover:brightness-110 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_0_15px_rgba(204,255,0,0.15)] flex items-center justify-center gap-2"
        >
          {createMutation.isPending ? (
            <>
              <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
              Creating...
            </>
          ) : (
            <>
              <span className="material-symbols-outlined">add_circle</span>
              Create Task
            </>
          )}
        </button>
        <Link
          href={preselectedCampaign ? `/admin/campaigns/${preselectedCampaign}` : "/admin/campaigns"}
          className="sm:w-1/3 bg-[#1a1a1a] border border-[#222222] text-[#94a3b8] font-bold py-4 rounded-xl uppercase tracking-tight hover:bg-[#222222] transition-all text-center"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}

export default function CreateTaskPage() {
  return (
    <main className="p-6 lg:p-12 min-h-screen min-w-0 max-w-3xl mx-auto">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[#94a3b8] text-sm mb-8 font-label">
        <Link href="/admin/campaigns" className="hover:text-primary transition-colors">Campaigns</Link>
        <span className="material-symbols-outlined text-sm">chevron_right</span>
        <span className="text-[#f5f6f8]">Create Task</span>
      </div>

      <div className="mb-10">
        <span className="font-label uppercase tracking-[0.3em] text-primary text-xs mb-3 block">New Task</span>
        <h1 className="font-headline text-4xl font-black tracking-tight">Create Task</h1>
      </div>

      <Suspense fallback={<div className="flex justify-center py-12"><div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>}>
        <CreateTaskForm />
      </Suspense>
    </main>
  );
}
