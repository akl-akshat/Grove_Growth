"use client";

import { use, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useSessionById, useUpdateSession, useCampaignById } from "@/hooks/useSupabase";
import { uploadSessionBanner } from "@/lib/api/sessions";
import type { SessionStatus, SessionVisibility } from "@/types/api";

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

export default function EditSessionPage({
  params,
}: {
  params: Promise<{ id: string; sessionId: string }>;
}) {
  const { id: campaignId, sessionId } = use(params);
  const router = useRouter();
  const { data: session, isLoading } = useSessionById(sessionId);
  const { data: campaign } = useCampaignById(campaignId);
  const updateSession = useUpdateSession();

  const [form, setForm] = useState({
    title:        "",
    description:  "",
    category:     "",
    meeting_link: "",
    start_date:   "",
    start_time:   "",
    end_date:     "",
    end_time:     "",
    visibility:   "CAMPAIGN_ONLY" as SessionVisibility,
    status:       "UPCOMING" as SessionStatus,
  });

  const [bannerFile,    setBannerFile]    = useState<File | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);
  const [uploading,     setUploading]     = useState(false);
  const [error,         setError]         = useState<string | null>(null);

  // Populate form from session data
  useEffect(() => {
    if (!session) return;
    const startDt = new Date(session.start_time);
    const endDt   = new Date(session.end_time);

    const toLocalDate = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const toLocalTime = (d: Date) =>
      `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

    setForm({
      title:        session.title ?? "",
      description:  session.description ?? "",
      category:     session.category ?? "",
      meeting_link: session.meeting_link ?? "",
      start_date:   toLocalDate(startDt),
      start_time:   toLocalTime(startDt),
      end_date:     toLocalDate(endDt),
      end_time:     toLocalTime(endDt),
      visibility:   session.visibility,
      status:       session.status,
    });
    if (session.banner_url) setBannerPreview(session.banner_url);
  }, [session]);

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
      let banner_url: string | undefined = session?.banner_url ?? undefined;
      if (bannerFile) {
        try {
          banner_url = await uploadSessionBanner(bannerFile);
        } catch {
          // Non-fatal
        }
      }

      await updateSession.mutateAsync({
        id: sessionId,
        updates: {
          title:        form.title.trim(),
          description:  form.description.trim() || undefined,
          category:     form.category || undefined,
          meeting_link: form.meeting_link.trim() || undefined,
          banner_url,
          start_time,
          end_time,
          visibility:   form.visibility,
          status:       form.status,
        },
      });

      router.push(`/admin/campaigns/${campaignId}/sessions/${sessionId}`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to update session.");
    } finally {
      setUploading(false);
    }
  }

  const inputClass =
    "w-full bg-[#121212] border border-[#222222] rounded-xl px-4 py-3 text-white placeholder:text-slate-600 focus:outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all text-sm";
  const labelClass = "block text-xs font-label uppercase tracking-widest text-slate-500 mb-2";

  if (isLoading) {
    return (
      <main className="p-6 lg:p-12 min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </main>
    );
  }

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
        <Link href={`/admin/campaigns/${campaignId}/sessions/${sessionId}`} className="hover:text-primary transition-colors truncate max-w-[120px]">
          {session?.title ?? "Session"}
        </Link>
        <span className="material-symbols-outlined text-sm">chevron_right</span>
        <span className="text-[#f5f6f8]">Edit</span>
      </div>

      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
            <span className="material-symbols-outlined text-primary">edit</span>
          </div>
          <h1 className="font-headline text-2xl lg:text-3xl font-black tracking-tight">Edit Session</h1>
        </div>
        <p className="text-slate-500 text-sm">Update session details. Students with registrations will be notified of significant changes.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">

        {/* Banner */}
        <div className="bg-[#121212] border border-[#222222] rounded-2xl overflow-hidden">
          {bannerPreview ? (
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={bannerPreview} alt="Banner preview" className="w-full h-48 object-cover" />
              <label className="absolute bottom-3 right-3 flex items-center gap-1.5 bg-black/70 text-white px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer hover:bg-black/90 transition-colors">
                <span className="material-symbols-outlined text-[14px]">upload</span>
                Change
                <input type="file" accept="image/*" className="hidden" onChange={handleBannerChange} />
              </label>
            </div>
          ) : (
            <label className="flex flex-col items-center justify-center h-40 cursor-pointer hover:bg-white/[0.02] transition-colors border-b border-dashed border-[#222222]">
              <span className="material-symbols-outlined text-3xl text-slate-600 mb-2">image</span>
              <span className="text-slate-500 text-sm font-medium">Click to upload banner image</span>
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
          <input type="text" value={form.title} onChange={(e) => set("title", e.target.value)} className={inputClass} required />
        </div>

        {/* Description */}
        <div>
          <label className={labelClass}>Description</label>
          <textarea value={form.description} onChange={(e) => set("description", e.target.value)} className={`${inputClass} resize-none`} rows={4} />
        </div>

        {/* Category + Visibility + Status */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelClass}>Category</label>
            <div className="relative">
              <select value={form.category} onChange={(e) => set("category", e.target.value)} className={`${inputClass} appearance-none pr-10`}>
                <option value="">Select category</option>
                {SESSION_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none text-sm">expand_more</span>
            </div>
          </div>
          <div>
            <label className={labelClass}>Visibility</label>
            <div className="relative">
              <select value={form.visibility} onChange={(e) => set("visibility", e.target.value)} className={`${inputClass} appearance-none pr-10`}>
                <option value="CAMPAIGN_ONLY">Campaign Only</option>
                <option value="PUBLIC">Public</option>
              </select>
              <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none text-sm">expand_more</span>
            </div>
          </div>
          <div>
            <label className={labelClass}>Status</label>
            <div className="relative">
              <select value={form.status} onChange={(e) => set("status", e.target.value)} className={`${inputClass} appearance-none pr-10`}>
                <option value="UPCOMING">Upcoming</option>
                <option value="LIVE">Live</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </select>
              <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none text-sm">expand_more</span>
            </div>
          </div>
        </div>

        {/* Meeting Link */}
        <div>
          <label className={labelClass}>Google Meet Link</label>
          <div className="relative">
            <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 text-sm">video_call</span>
            <input type="url" value={form.meeting_link} onChange={(e) => set("meeting_link", e.target.value)} className={`${inputClass} pl-11`} placeholder="https://meet.google.com/xxx-xxxx-xxx" />
          </div>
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
            disabled={updateSession.isPending || uploading}
            className="flex items-center gap-2 bg-primary text-black px-7 py-3 rounded-xl font-bold hover:brightness-110 transition-all shadow-[0_0_15px_rgba(204,255,0,0.2)] disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {(updateSession.isPending || uploading) ? (
              <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
            ) : (
              <span className="material-symbols-outlined text-[18px]">save</span>
            )}
            {uploading ? "Uploading..." : updateSession.isPending ? "Saving..." : "Save Changes"}
          </button>
          <Link href={`/admin/campaigns/${campaignId}/sessions/${sessionId}`} className="px-6 py-3 rounded-xl font-bold text-slate-400 hover:text-white hover:bg-[#222222] transition-colors">
            Cancel
          </Link>
        </div>
      </form>
    </main>
  );
}
