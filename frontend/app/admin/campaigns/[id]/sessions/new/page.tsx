"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useCampaignById, useCreateSession } from "@/hooks/useSupabase";
import { uploadSessionBanner } from "@/lib/api/sessions";

const SESSION_CATEGORIES = [
  "Orientation",
  "Workshop",
  "Q&A / Doubt Clearing",
  "Success Story",
  "Program Briefing",
  "Webinar",
  "Networking",
  "Other",
];

export default function NewSessionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: campaignId } = use(params);
  const router = useRouter();
  const { data: campaign } = useCampaignById(campaignId);
  const createSession = useCreateSession();

  const [form, setForm] = useState({
    title: "",
    description: "",
    category: "",
    meeting_link: "",
    start_date: "",
    start_time: "",
    end_date: "",
    end_time: "",
    visibility: "CAMPAIGN_ONLY" as "PUBLIC" | "CAMPAIGN_ONLY",
  });

  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function set(field: string, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  function handleBannerChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBannerFile(file);
    setBannerPreview(URL.createObjectURL(file));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!form.title.trim()) { setError("Title is required."); return; }
    if (!form.start_date || !form.start_time) { setError("Start date and time are required."); return; }
    if (!form.end_date || !form.end_time) { setError("End date and time are required."); return; }

    const start_time = new Date(`${form.start_date}T${form.start_time}`).toISOString();
    const end_time   = new Date(`${form.end_date}T${form.end_time}`).toISOString();

    if (new Date(end_time) <= new Date(start_time)) {
      setError("End time must be after start time.");
      return;
    }

    setUploading(true);
    try {
      let banner_url: string | undefined;
      if (bannerFile) {
        try {
          banner_url = await uploadSessionBanner(bannerFile);
        } catch {
          // Non-fatal — proceed without banner
        }
      }

      await createSession.mutateAsync({
        campaign_id: campaignId,
        title:       form.title.trim(),
        description: form.description.trim() || undefined,
        category:    form.category || undefined,
        meeting_link: form.meeting_link.trim() || undefined,
        banner_url,
        start_time,
        end_time,
        visibility: form.visibility,
        status: "UPCOMING",
      });

      router.push(`/admin/campaigns/${campaignId}?tab=sessions`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to create session.");
    } finally {
      setUploading(false);
    }
  }

  const inputClass =
    "w-full bg-[#121212] border border-[#222222] rounded-xl px-4 py-3 text-white placeholder:text-slate-600 focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all text-sm";
  const labelClass = "block text-xs font-label uppercase tracking-widest text-slate-500 mb-2";

  return (
    <main className="p-6 lg:p-12 min-h-screen min-w-0 max-w-3xl">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[#94a3b8] text-sm mb-8 font-label flex-wrap">
        <Link href="/admin/campaigns" className="hover:text-primary transition-colors">Campaigns</Link>
        <span className="material-symbols-outlined text-sm">chevron_right</span>
        <Link href={`/admin/campaigns/${campaignId}`} className="hover:text-primary transition-colors">
          {campaign?.title ?? "Campaign"}
        </Link>
        <span className="material-symbols-outlined text-sm">chevron_right</span>
        <span className="text-[#f5f6f8]">New Session</span>
      </div>

      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
            <span className="material-symbols-outlined text-primary">videocam</span>
          </div>
          <h1 className="font-headline text-2xl lg:text-3xl font-black tracking-tight">Create Live Session</h1>
        </div>
        <p className="text-slate-500 text-sm">
          Schedule a new live session for <span className="text-white font-bold">{campaign?.title}</span>. 
          Enrolled students will be notified automatically.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">

        {/* Banner Image */}
        <div className="bg-[#121212] border border-[#222222] rounded-2xl overflow-hidden">
          {bannerPreview ? (
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={bannerPreview} alt="Banner preview" className="w-full h-48 object-cover" />
              <button
                type="button"
                onClick={() => { setBannerFile(null); setBannerPreview(null); }}
                className="absolute top-3 right-3 w-8 h-8 flex items-center justify-center bg-black/60 rounded-lg text-white hover:bg-black/80 transition-colors"
              >
                <span className="material-symbols-outlined text-[16px]">close</span>
              </button>
            </div>
          ) : (
            <label className="flex flex-col items-center justify-center h-40 cursor-pointer hover:bg-white/[0.02] transition-colors border-b border-dashed border-[#222222]">
              <span className="material-symbols-outlined text-3xl text-slate-600 mb-2">image</span>
              <span className="text-slate-500 text-sm font-medium">Click to upload banner image</span>
              <span className="text-slate-600 text-xs mt-1">PNG, JPG, WebP — recommended 1200×400</span>
              <input type="file" accept="image/*" className="hidden" onChange={handleBannerChange} />
            </label>
          )}
          <div className="p-4">
            <p className="text-[10px] font-label text-slate-600 uppercase tracking-widest">Banner Image (optional)</p>
          </div>
        </div>

        {/* Title */}
        <div>
          <label className={labelClass}>Session Title *</label>
          <input
            type="text"
            value={form.title}
            onChange={(e) => set("title", e.target.value)}
            className={inputClass}
            placeholder="e.g. Google Ambassador Orientation Session"
            required
          />
        </div>

        {/* Description */}
        <div>
          <label className={labelClass}>Description</label>
          <textarea
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
            className={`${inputClass} resize-none`}
            rows={4}
            placeholder="What will students learn in this session? Add agenda, speaker info, etc."
          />
        </div>

        {/* Category + Visibility */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelClass}>Category</label>
            <div className="relative">
              <select
                value={form.category}
                onChange={(e) => set("category", e.target.value)}
                className={`${inputClass} appearance-none pr-10`}
              >
                <option value="">Select category</option>
                {SESSION_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none text-sm">expand_more</span>
            </div>
          </div>

          <div>
            <label className={labelClass}>Visibility</label>
            <div className="relative">
              <select
                value={form.visibility}
                onChange={(e) => set("visibility", e.target.value as "PUBLIC" | "CAMPAIGN_ONLY")}
                className={`${inputClass} appearance-none pr-10`}
              >
                <option value="CAMPAIGN_ONLY">Campaign Only — enrolled students</option>
                <option value="PUBLIC">Public — all students</option>
              </select>
              <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none text-sm">expand_more</span>
            </div>
          </div>
        </div>

        {/* Google Meet Link */}
        <div>
          <label className={labelClass}>Google Meet Link</label>
          <div className="relative">
            <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 text-sm">video_call</span>
            <input
              type="url"
              value={form.meeting_link}
              onChange={(e) => set("meeting_link", e.target.value)}
              className={`${inputClass} pl-11`}
              placeholder="https://meet.google.com/xxx-xxxx-xxx"
            />
          </div>
          <p className="text-[10px] text-slate-600 mt-1.5 ml-1">Students will be redirected here when they click "Join Session".</p>
        </div>

        {/* Date & Time */}
        <div className="bg-[#121212] border border-[#222222] rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <span className="material-symbols-outlined text-primary text-sm">schedule</span>
            <span className="text-xs font-label uppercase tracking-widest text-slate-500">Session Schedule</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Start Date *</label>
              <input type="date" value={form.start_date} onChange={(e) => set("start_date", e.target.value)} className={inputClass} required />
            </div>
            <div>
              <label className={labelClass}>Start Time *</label>
              <input type="time" value={form.start_time} onChange={(e) => set("start_time", e.target.value)} className={inputClass} required />
            </div>
            <div>
              <label className={labelClass}>End Date *</label>
              <input type="date" value={form.end_date} onChange={(e) => set("end_date", e.target.value)} className={inputClass} required />
            </div>
            <div>
              <label className={labelClass}>End Time *</label>
              <input type="time" value={form.end_time} onChange={(e) => set("end_time", e.target.value)} className={inputClass} required />
            </div>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl px-4 py-3 flex items-center gap-3">
            <span className="material-symbols-outlined text-rose-400 text-sm">error</span>
            <p className="text-rose-400 text-sm">{error}</p>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center gap-3 pt-2">
          <button
            type="submit"
            disabled={createSession.isPending || uploading}
            className="flex items-center gap-2 bg-primary text-black px-7 py-3 rounded-xl font-bold hover:brightness-110 transition-all shadow-[0_0_15px_rgba(204,255,0,0.2)] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {(createSession.isPending || uploading) ? (
              <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
            ) : (
              <span className="material-symbols-outlined text-[18px]">add_circle</span>
            )}
            {uploading ? "Uploading..." : createSession.isPending ? "Creating..." : "Create Session"}
          </button>
          <Link
            href={`/admin/campaigns/${campaignId}`}
            className="px-6 py-3 rounded-xl font-bold text-slate-400 hover:text-white hover:bg-[#222222] transition-colors"
          >
            Cancel
          </Link>
        </div>
      </form>
    </main>
  );
}
