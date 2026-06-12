"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCampaignById,
  useMyApplicationForCampaign,
  useSubmitApplication,
  useCampaignAccess,
  useUploadResume,
} from "@/hooks/useSupabase";

// ── Helpers ─────────────────────────────────────────────────────────────────

const APP_STATUS = {
  PENDING: {
    label: "Application Under Review",
    sub: "Your application has been submitted. We'll notify you once a decision is made.",
    icon: "hourglass_top",
    card: "bg-amber-500/10 border-amber-500/20 text-amber-400",
  },
  SELECTED: {
    label: "You've Been Selected! 🎉",
    sub: "Congratulations! You now have full access to this program's tasks and sessions.",
    icon: "workspace_premium",
    card: "bg-emerald-500/10 border-emerald-500/20 text-emerald-400",
  },
  REJECTED: {
    label: "Application Not Selected",
    sub: "Thank you for applying. Unfortunately you were not selected for this program.",
    icon: "do_not_disturb",
    card: "bg-rose-500/10 border-rose-500/20 text-rose-400",
  },
};

function formatDate(s: string | null | undefined) {
  if (!s) return null;
  return new Date(s).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// ── Application Form ─────────────────────────────────────────────────────────

interface FormState {
  instagram_profile: string;
  instagram_followers: string;
  linkedin_profile: string;
  linkedin_followers: string;
  portfolio_url: string;
  motivation: string;
  previous_experience: string;
  resume_file: File | null;
}

function ApplicationForm({ campaignId, onSuccess }: { campaignId: string; onSuccess: () => void }) {
  const submitMut    = useSubmitApplication();
  const uploadResume = useUploadResume();

  const [form, setForm] = useState<FormState>({
    instagram_profile: "",
    instagram_followers: "",
    linkedin_profile: "",
    linkedin_followers: "",
    portfolio_url: "",
    motivation: "",
    previous_experience: "",
    resume_file: null,
  });
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  function set(field: keyof FormState, value: string | File | null) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!form.motivation.trim()) {
      setError("Please write your motivation.");
      return;
    }

    try {
      let resume_url: string | undefined;

      if (form.resume_file) {
        setUploading(true);
        resume_url = await uploadResume.mutateAsync({
          campaignId,
          file: form.resume_file,
        });
        setUploading(false);
      }

      await submitMut.mutateAsync({
        campaign_id: campaignId,
        instagram_profile: form.instagram_profile.trim() || undefined,
        instagram_followers: form.instagram_followers ? parseInt(form.instagram_followers) : undefined,
        linkedin_profile: form.linkedin_profile.trim() || undefined,
        linkedin_followers: form.linkedin_followers ? parseInt(form.linkedin_followers) : undefined,
        portfolio_url: form.portfolio_url.trim() || undefined,
        motivation: form.motivation.trim(),
        previous_experience: form.previous_experience.trim() || undefined,
        resume_url,
      });

      onSuccess();
    } catch (err: any) {
      setUploading(false);
      setError(err?.message ?? "Failed to submit application. Please try again.");
    }
  }

  const isLoading = submitMut.isPending || uploading;

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Social Presence */}
      <div className="bg-[#141414] border border-[#222222] rounded-2xl p-6">
        <h3 className="font-label text-[10px] uppercase tracking-widest text-slate-500 mb-4">Social Presence</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="font-label text-xs text-slate-400 mb-1.5 block">Instagram Username</label>
            <input
              value={form.instagram_profile}
              onChange={(e) => set("instagram_profile", e.target.value)}
              placeholder="@yourhandle"
              className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all"
            />
          </div>
          <div>
            <label className="font-label text-xs text-slate-400 mb-1.5 block">Instagram Followers</label>
            <input
              type="number"
              value={form.instagram_followers}
              onChange={(e) => set("instagram_followers", e.target.value)}
              placeholder="e.g. 5000"
              className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all"
            />
          </div>
          <div>
            <label className="font-label text-xs text-slate-400 mb-1.5 block">LinkedIn Profile URL</label>
            <input
              value={form.linkedin_profile}
              onChange={(e) => set("linkedin_profile", e.target.value)}
              placeholder="https://linkedin.com/in/..."
              className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all"
            />
          </div>
          <div>
            <label className="font-label text-xs text-slate-400 mb-1.5 block">LinkedIn Connections</label>
            <input
              type="number"
              value={form.linkedin_followers}
              onChange={(e) => set("linkedin_followers", e.target.value)}
              placeholder="e.g. 500"
              className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all"
            />
          </div>
        </div>
      </div>

      {/* Portfolio + Resume */}
      <div className="bg-[#141414] border border-[#222222] rounded-2xl p-6">
        <h3 className="font-label text-[10px] uppercase tracking-widest text-slate-500 mb-4">Portfolio & Resume</h3>
        <div className="space-y-4">
          <div>
            <label className="font-label text-xs text-slate-400 mb-1.5 block">Portfolio URL</label>
            <input
              value={form.portfolio_url}
              onChange={(e) => set("portfolio_url", e.target.value)}
              placeholder="https://yourportfolio.com"
              className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all"
            />
          </div>
          <div>
            <label className="font-label text-xs text-slate-400 mb-1.5 block">Resume (PDF / DOCX) — optional</label>
            <div className="relative">
              <input
                type="file"
                accept=".pdf,.doc,.docx"
                onChange={(e) => set("resume_file", e.target.files?.[0] ?? null)}
                className="hidden"
                id="resume-upload"
              />
              <label
                htmlFor="resume-upload"
                className="flex items-center gap-3 w-full bg-[#0a0a0a] border border-dashed border-[#333333] rounded-xl px-4 py-3 text-sm text-slate-400 cursor-pointer hover:border-primary/50 hover:text-primary transition-all"
              >
                <span className="material-symbols-outlined text-[18px]">description</span>
                {form.resume_file ? form.resume_file.name : "Click to upload resume"}
              </label>
            </div>
          </div>
        </div>
      </div>

      {/* Motivation */}
      <div className="bg-[#141414] border border-[#222222] rounded-2xl p-6">
        <h3 className="font-label text-[10px] uppercase tracking-widest text-slate-500 mb-4">Your Application *</h3>
        <div className="space-y-4">
          <div>
            <label className="font-label text-xs text-slate-400 mb-1.5 block">Why do you want to join this program?</label>
            <textarea
              value={form.motivation}
              onChange={(e) => set("motivation", e.target.value)}
              rows={5}
              required
              placeholder="Tell us about yourself, why you're passionate about this brand, and what makes you a great ambassador..."
              className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all resize-none"
            />
            <p className="text-slate-600 text-xs mt-1 text-right">{form.motivation.length} chars</p>
          </div>
          <div>
            <label className="font-label text-xs text-slate-400 mb-1.5 block">Previous ambassador / brand experience — optional</label>
            <textarea
              value={form.previous_experience}
              onChange={(e) => set("previous_experience", e.target.value)}
              rows={3}
              placeholder="List any past collaborations, brand deals, or campus ambassador roles..."
              className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all resize-none"
            />
          </div>
        </div>
      </div>

      {error && (
        <p className="text-rose-400 text-sm bg-rose-500/5 border border-rose-500/10 rounded-xl px-4 py-3">{error}</p>
      )}

      <button
        type="submit"
        disabled={isLoading}
        className="w-full py-4 rounded-xl bg-primary text-black font-bold uppercase tracking-tight hover:brightness-110 transition-all shadow-[0_0_20px_rgba(204,255,0,0.15)] flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {isLoading ? (
          <>
            <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
            {uploading ? "Uploading resume..." : "Submitting..."}
          </>
        ) : (
          <>
            <span className="material-symbols-outlined">send</span>
            Submit Application
          </>
        )}
      </button>
    </form>
  );
}

// ── Main Page ────────────────────────────────────────────────────────────────

export default function ProgramDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();

  const { data: campaign, isLoading } = useCampaignById(id);
  const { data: myApp, isLoading: appLoading } = useMyApplicationForCampaign(id);
  const [submitted, setSubmitted] = useState(false);

  if (isLoading || appLoading) {
    return (
      <main className="p-6 lg:p-12 pb-24">
        <div className="flex items-center justify-center py-24">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      </main>
    );
  }

  if (!campaign) {
    return (
      <main className="p-6 lg:p-12 pb-24">
        <div className="text-center py-24">
          <p className="text-slate-400">Program not found.</p>
          <Link href="/student/programs" className="text-primary text-sm mt-4 inline-block hover:brightness-125 transition-all">
            ← Back to Programs
          </Link>
        </div>
      </main>
    );
  }

  const application = myApp ?? null;
  const appStatus = application?.status ?? null;
  const statusInfo = appStatus ? APP_STATUS[appStatus] : null;
  const hasApplied = !!application;
  const isSelected = appStatus === "SELECTED";
  const isOpen = campaign.campaign_type === "OPEN";

  const deadline = formatDate(campaign.application_deadline);
  const startDate = formatDate(campaign.start_date);
  const endDate = formatDate(campaign.end_date);

  return (
    <main className="pb-24">
      {/* ── Hero Banner ── */}
      <div className="relative w-full h-64 lg:h-80 bg-[#0a0a0a] overflow-hidden">
        {campaign.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={campaign.image_url}
            alt={campaign.title}
            className="absolute inset-0 w-full h-full object-cover opacity-60"
            onError={(e) => ((e.target as HTMLImageElement).style.display = "none")}
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-violet-500/20 via-primary/10 to-transparent" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-black/30 to-transparent" />
        <div className="absolute bottom-0 left-0 p-6 lg:p-12">
          <div className="flex items-center gap-2 mb-3">
            <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-violet-500/20 text-violet-400 border border-violet-500/30 flex items-center gap-1">
              <span className="material-symbols-outlined text-[12px]">how_to_reg</span>
              Selective Program
            </span>
            <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
              campaign.status === "ACTIVE" ? "bg-primary/10 text-primary border-primary/20" : "bg-white/5 text-slate-400 border-white/10"
            }`}>
              {campaign.status}
            </span>
          </div>
          <h1 className="font-accent text-3xl lg:text-5xl font-black uppercase tracking-tight leading-tight">
            {campaign.title}
          </h1>
          {campaign.brand_name && (
            <p className="text-slate-400 mt-1 font-label text-sm uppercase tracking-widest">{campaign.brand_name}</p>
          )}
        </div>

        <Link
          href="/student/programs"
          className="absolute top-6 left-6 flex items-center gap-2 text-white/60 hover:text-white text-sm transition-colors"
        >
          <span className="material-symbols-outlined text-base">arrow_back</span>
          Programs
        </Link>
      </div>

      <div className="p-6 lg:p-12 max-w-6xl">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">

          {/* ── LEFT: Program Info ── */}
          <div className="lg:col-span-2 space-y-6">

            {/* Application Status Card (if applied) */}
            {(hasApplied || submitted) && statusInfo && (
              <div className={`rounded-2xl border p-6 ${statusInfo.card}`}>
                <div className="flex items-center gap-3 mb-2">
                  <span className="material-symbols-outlined text-2xl">{statusInfo.icon}</span>
                  <h2 className="font-bold text-lg">{statusInfo.label}</h2>
                </div>
                <p className="text-sm opacity-80">{statusInfo.sub}</p>
                {isSelected && (
                  <Link
                    href="/student/tasks"
                    className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-black bg-primary px-4 py-2 rounded-xl hover:brightness-110 transition-all"
                  >
                    <span className="material-symbols-outlined text-base">task</span>
                    View Campaign Tasks
                  </Link>
                )}
              </div>
            )}

            {/* Success notice after just submitting */}
            {submitted && !hasApplied && (
              <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 rounded-2xl p-6 flex items-center gap-3">
                <span className="material-symbols-outlined text-2xl">check_circle</span>
                <div>
                  <p className="font-bold">Application Submitted!</p>
                  <p className="text-sm opacity-80 mt-1">You'll be notified once the admin reviews your application.</p>
                </div>
              </div>
            )}

            {/* About */}
            <div className="bg-[#141414] border border-[#222222] rounded-2xl p-6">
              <h2 className="font-accent text-sm uppercase tracking-widest text-slate-400 mb-3">About This Program</h2>
              <p className="text-slate-200 leading-relaxed text-sm">
                {campaign.description ?? "No description provided."}
              </p>
            </div>

            {/* Eligibility */}
            {campaign.eligibility_criteria && (
              <div className="bg-[#141414] border border-[#222222] rounded-2xl p-6">
                <h2 className="font-accent text-sm uppercase tracking-widest text-slate-400 mb-3 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px]">verified_user</span>
                  Eligibility Criteria
                </h2>
                <p className="text-slate-200 leading-relaxed text-sm">{campaign.eligibility_criteria}</p>
              </div>
            )}

            {/* Skills */}
            {campaign.skills && campaign.skills.length > 0 && (
              <div className="bg-[#141414] border border-[#222222] rounded-2xl p-6">
                <h2 className="font-accent text-sm uppercase tracking-widest text-slate-400 mb-4">Skills You'll Gain</h2>
                <div className="flex flex-wrap gap-2">
                  {campaign.skills.map((skill) => (
                    <span
                      key={skill}
                      className="px-3 py-1 rounded-full bg-primary/10 text-primary border border-primary/20 text-xs font-bold uppercase tracking-wider"
                    >
                      {skill.replace(/_/g, " ")}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Application Form (only if not applied and campaign is active) */}
            {!hasApplied && !submitted && campaign.campaign_type === "SELECTIVE" && campaign.status === "ACTIVE" && (
              <div className="bg-[#141414] border border-[#222222] rounded-2xl p-6">
                <h2 className="font-accent text-sm uppercase tracking-widest text-slate-400 mb-6 flex items-center gap-2">
                  <span className="material-symbols-outlined text-[16px]">edit_note</span>
                  Apply for This Program
                </h2>
                <ApplicationForm campaignId={id} onSuccess={() => setSubmitted(true)} />
              </div>
            )}
          </div>

          {/* ── RIGHT: Meta Card ── */}
          <div className="space-y-4">
            <div className="bg-[#141414] border border-[#222222] rounded-2xl p-5 space-y-5">
              {[
                deadline    && { icon: "event_upcoming", label: "Apply By",       value: deadline },
                startDate   && { icon: "play_circle",    label: "Program Starts", value: startDate },
                endDate     && { icon: "stop_circle",    label: "Program Ends",   value: endDate },
                campaign.max_participants && { icon: "group", label: "Max Spots", value: `${campaign.max_participants} students` },
              ].filter(Boolean).map((m: any) => (
                <div key={m.label} className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#0a0a0a] border border-[#222222] flex items-center justify-center flex-shrink-0">
                    <span className="material-symbols-outlined text-primary text-sm">{m.icon}</span>
                  </div>
                  <div>
                    <p className="font-label text-[10px] uppercase tracking-widest text-slate-500">{m.label}</p>
                    <p className="text-white text-sm font-bold">{m.value}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Timeline */}
            <div className="bg-[#141414] border border-[#222222] rounded-2xl p-5">
              <h3 className="font-label text-[10px] uppercase tracking-widest text-slate-500 mb-4">Timeline</h3>
              <ol className="relative border-l border-[#333333] space-y-4 pl-4">
                {[
                  { label: "Applications Open",  icon: "how_to_reg",       done: true },
                  { label: "Applications Close", icon: "event_busy",        done: !!(deadline), note: deadline ?? "TBD" },
                  { label: "Results Announced",  icon: "campaign",          done: false },
                  { label: "Program Starts",     icon: "rocket_launch",     done: false, note: startDate ?? "TBD" },
                ].map((step) => (
                  <li key={step.label} className="relative">
                    <div className={`absolute -left-[18px] w-4 h-4 rounded-full border-2 flex items-center justify-center ${
                      step.done ? "border-primary bg-primary/20" : "border-[#444] bg-[#0a0a0a]"
                    }`}>
                      <span className={`material-symbols-outlined text-[10px] ${step.done ? "text-primary" : "text-slate-600"}`}>
                        {step.done ? "check" : "radio_button_unchecked"}
                      </span>
                    </div>
                    <p className="text-sm text-slate-300 font-bold">{step.label}</p>
                    {(step as any).note && (
                      <p className="text-xs text-slate-500">{(step as any).note}</p>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
