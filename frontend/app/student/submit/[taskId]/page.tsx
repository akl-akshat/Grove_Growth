"use client";

import { useState, use, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTaskById, useEnrollmentForTask, useSubmitTask, useSubmissionForEnrollment } from "@/hooks/useSupabase";
import { useAuthStore } from "@/lib/authStore";
import { supabase } from "@/lib/supabase";

// ── Page ─────────────────────────────────────────────────────────

export default function SubmissionPage({ params }: { params: Promise<{ taskId: string }> }) {
  const { taskId } = use(params);
  const router = useRouter();
  const userId = useAuthStore((s) => s.userId);

  const { data: task, isLoading: taskLoading } = useTaskById(taskId);
  const { data: enrollment, isLoading: enrollLoading } = useEnrollmentForTask(taskId);
  const submitMutation = useSubmitTask();
  const { data: existingSubmission, isLoading: subLoading } = useSubmissionForEnrollment(enrollment?.id);

  // Form state
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  const [formText, setFormText] = useState("");
  const [notes, setNotes] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  // ── Submission handler ──
  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrollment || !task || !userId) return;
    setSubmitError(null);

    try {
      let fileUrl: string | undefined;
      let linkUrl: string | undefined;
      let formData: Record<string, unknown> | undefined;

      // Handle by submission type
      switch (task.submission_type) {
        case "FILE": {
          if (!file) { setSubmitError("Please select a file to upload."); return; }
          setUploading(true);

          const ext = file.name.split(".").pop() ?? "bin";
          const path = `${userId}/${enrollment.id}/${Date.now()}.${ext}`;

          const { error: uploadError } = await supabase.storage
            .from("submissions")
            .upload(path, file, { upsert: false });

          if (uploadError) {
            setSubmitError(`Upload failed: ${uploadError.message}`);
            setUploading(false);
            return;
          }

          // Get the full path (not signed URL — edge function stores the path)
          fileUrl = path;
          setUploading(false);
          break;
        }
        case "URL": {
          if (!url.trim()) { setSubmitError("Please enter a URL."); return; }
          try { new URL(url); } catch { setSubmitError("Invalid URL format."); return; }
          linkUrl = url.trim();
          break;
        }
        case "FORM": {
          if (!formText.trim()) { setSubmitError("Please enter a description."); return; }
          formData = { description: formText.trim() };
          break;
        }
      }

      // Call edge function
      submitMutation.mutate(
        {
          enrollment_id: enrollment.id,
          ...(fileUrl && { file_url: fileUrl }),
          ...(linkUrl && { link_url: linkUrl }),
          ...(formData && { form_data: formData }),
          ...(notes.trim() && { notes: notes.trim() }),
        },
        {
          onSuccess: () => setSubmitted(true),
          onError: (err) => setSubmitError(err instanceof Error ? err.message : "Submission failed"),
        }
      );
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : "Unexpected error");
      setUploading(false);
    }
  }, [enrollment, task, userId, file, url, formText, notes, submitMutation]);

  // ── Loading state ──
  if (taskLoading || enrollLoading || subLoading) {
    return (
      <main className="p-6 lg:p-12 pb-24 flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <span className="text-slate-500 text-sm">Loading task...</span>
        </div>
      </main>
    );
  }

  // ── Guard: Task not found ──
  if (!task) {
    return (
      <main className="p-6 lg:p-12 pb-24 flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <span className="material-symbols-outlined text-4xl text-slate-600 mb-4 block">error</span>
          <p className="text-slate-400 text-lg">Task not found.</p>
          <Link href="/student/tasks" className="text-primary text-sm mt-4 block hover:brightness-125">← Back to Tasks</Link>
        </div>
      </main>
    );
  }

  // ── Guard: Not enrolled ──
  if (!enrollment) {
    return (
      <main className="p-6 lg:p-12 pb-24 flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <span className="material-symbols-outlined text-4xl text-amber-500 mb-4 block">warning</span>
          <p className="text-slate-400 text-lg">You must enroll in this task before submitting.</p>
          <Link href={`/student/tasks/${taskId}`} className="text-primary text-sm mt-4 block hover:brightness-125">← Enroll in Task</Link>
        </div>
      </main>
    );
  }

  // ── Guard: Submission already PENDING (under verification) ──
  if (existingSubmission?.status === "PENDING" && !submitted) {
    return (
      <main className="p-6 lg:p-12 pb-24 flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-6 text-center max-w-lg">
          <div className="size-24 rounded-full bg-amber-500/10 border-2 border-amber-500 flex items-center justify-center shadow-[0_0_40px_rgba(245,158,11,0.2)] animate-pulse">
            <span className="material-symbols-outlined text-amber-400 text-5xl">hourglass_top</span>
          </div>
          <h1 className="font-accent text-3xl font-black uppercase tracking-tight text-white">Under Verification</h1>
          <p className="text-[#94a3b8] text-base">
            Your proof for <span className="text-white font-bold">{task?.title}</span> is currently being reviewed by the admin.
            You&apos;ll receive a notification once it&apos;s approved.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 mt-2 w-full">
            <Link href={`/student/tasks/${taskId}`} className="flex-1 bg-primary text-black font-bold py-4 rounded-xl uppercase tracking-tight hover:brightness-110 transition-all text-center">
              View Task
            </Link>
            <Link href="/student/dashboard" className="flex-1 bg-[#161616] border border-[#222222] text-[#94a3b8] font-bold py-4 rounded-xl uppercase tracking-tight hover:bg-[#1a1a1a] transition-all text-center">
              Dashboard
            </Link>
          </div>
          <button
            onClick={() => {/* allow re-render to pass through to form */}}
            className="text-[10px] font-label uppercase tracking-widest text-slate-600 hover:text-slate-400 transition-colors mt-2"
          >
            Replace submission anyway →
          </button>
        </div>
      </main>
    );
  }

  // ── Guard: Task not active ──
  if (task.status !== "ACTIVE") {
    return (
      <main className="p-6 lg:p-12 pb-24 flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <span className="material-symbols-outlined text-4xl text-slate-600 mb-4 block">lock</span>
          <p className="text-slate-400 text-lg">This task is no longer accepting submissions.</p>
          <Link href="/student/tasks" className="text-primary text-sm mt-4 block hover:brightness-125">← Back to Tasks</Link>
        </div>
      </main>
    );
  }

  // ── Success state ──
  if (submitted) {
    return (
      <main className="p-6 lg:p-12 pb-24 flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-6 text-center max-w-lg">
          <div className="size-24 rounded-full bg-primary/10 border-2 border-primary flex items-center justify-center shadow-[0_0_40px_rgba(204,255,0,0.2)] animate-pulse">
            <span className="material-symbols-outlined text-primary text-5xl">task_alt</span>
          </div>
          <h1 className="font-accent text-4xl font-black uppercase tracking-tight">Submission Received!</h1>
          <p className="text-[#94a3b8] text-lg">Your proof has been submitted and is pending review. You&apos;ll be notified once it&apos;s approved.</p>
          <div className="flex flex-col sm:flex-row gap-4 mt-4 w-full">
            <Link href="/student/tasks" className="flex-1 bg-primary text-black font-bold py-4 rounded-xl uppercase tracking-tight hover:brightness-110 transition-all text-center">
              Back to Tasks
            </Link>
            <Link href="/student/dashboard" className="flex-1 bg-[#161616] border border-[#222222] text-[#94a3b8] font-bold py-4 rounded-xl uppercase tracking-tight hover:bg-[#1a1a1a] transition-all text-center">
              Dashboard
            </Link>
          </div>
        </div>
      </main>
    );
  }

  // ── Derived ──
  const isPending = uploading || submitMutation.isPending;
  const canSubmit =
    agreed &&
    !isPending &&
    (task.submission_type === "FILE" ? !!file
      : task.submission_type === "URL" ? !!url.trim()
      : !!formText.trim());

  return (
    <main className="p-6 lg:p-12 pb-24 max-w-4xl mx-auto">
      {/* ── BREADCRUMB ── */}
      <div className="flex items-center gap-2 text-[#94a3b8] text-sm mb-8 font-label">
        <Link href="/student/tasks" className="hover:text-primary transition-colors">Campaign Tasks</Link>
        <span className="material-symbols-outlined text-sm">chevron_right</span>
        <Link href={`/student/tasks/${taskId}`} className="hover:text-primary transition-colors">Task Details</Link>
        <span className="material-symbols-outlined text-sm">chevron_right</span>
        <span className="text-[#f5f6f8]">Submit Proof</span>
      </div>

      {/* ── HEADING ── */}
      <div className="mb-10">
        <span className="font-label uppercase tracking-[0.3em] text-primary text-xs mb-3 block">Proof of Work</span>
        <h1 className="font-accent text-4xl lg:text-5xl font-black uppercase tracking-tight leading-none mb-3">
          Submit Proof
        </h1>
        <p className="text-[#94a3b8] text-lg">Provide evidence that you have completed the task requirements.</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">

        {/* Task Reference Card */}
        <div className="bg-[#161616] rounded-2xl p-6 border border-[#222222] flex items-center gap-4">
          <div className="size-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
            <span className="material-symbols-outlined text-primary">task</span>
          </div>
          <div>
            <p className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8]">Submitting for</p>
            <p className="font-bold text-lg">{task.title}</p>
            <p className="text-[#94a3b8] text-sm">{task.campaign?.title ?? "Campaign"}</p>
            <div className="flex items-center gap-3 mt-1">
              <span className="flex items-center gap-1 text-primary text-xs font-bold">
                <span className="material-symbols-outlined text-[14px]">database</span>
                {task.points_reward} PTS
              </span>
              <span className="text-slate-600 text-xs">+</span>
              <span className="flex items-center gap-1 text-primary text-xs font-bold">
                <span className="material-symbols-outlined text-[14px]">military_tech</span>
                {task.xp_reward} XP
              </span>
            </div>
          </div>
        </div>

        {/* ── Submission Type: FILE ── */}
        {task.submission_type === "FILE" && (
          <div className="bg-[#161616] rounded-2xl p-8 border border-[#222222]">
            <h3 className="font-accent text-sm uppercase tracking-widest text-[#94a3b8] mb-6">Upload Proof File</h3>
            <label className="block w-full">
              <input
                type="file"
                className="hidden"
                accept="video/*,image/*,.pdf"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
              <div className="border-2 border-dashed border-[#333333] hover:border-primary rounded-2xl p-12 flex flex-col items-center gap-4 cursor-pointer transition-colors group">
                <div className="size-16 rounded-2xl bg-primary/5 border border-primary/20 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <span className="material-symbols-outlined text-primary text-3xl">upload_file</span>
                </div>
                <div className="text-center">
                  <p className="font-bold text-lg">{file ? file.name : "Drop your file here"}</p>
                  <p className="text-[#94a3b8] text-sm mt-1">
                    {file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : "Supports MP4, MOV, JPG, PNG, PDF — Max 50MB"}
                  </p>
                </div>
                {!file && (
                  <span className="px-6 py-2 bg-[#1a1a1a] border border-[#333333] rounded-full text-sm font-bold font-label uppercase tracking-wider hover:border-primary transition-colors">
                    Browse Files
                  </span>
                )}
              </div>
            </label>
          </div>
        )}

        {/* ── Submission Type: URL ── */}
        {task.submission_type === "URL" && (
          <div className="bg-[#161616] rounded-2xl p-8 border border-[#222222]">
            <h3 className="font-accent text-sm uppercase tracking-widest text-[#94a3b8] mb-6">Public Post URL</h3>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-[#94a3b8]">link</span>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://www.instagram.com/reel/..."
                className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl pl-12 pr-4 py-4 text-[#f5f6f8] placeholder:text-[#94a3b8]/50 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-sm"
              />
            </div>
          </div>
        )}

        {/* ── Submission Type: FORM ── */}
        {task.submission_type === "FORM" && (
          <div className="bg-[#161616] rounded-2xl p-8 border border-[#222222]">
            <h3 className="font-accent text-sm uppercase tracking-widest text-[#94a3b8] mb-6">Describe Your Work</h3>
            <textarea
              value={formText}
              onChange={(e) => setFormText(e.target.value)}
              rows={6}
              placeholder="Describe what you did, how you completed the task, and any relevant details..."
              className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl p-4 text-[#f5f6f8] placeholder:text-[#94a3b8]/50 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-sm resize-none"
            />
          </div>
        )}

        {/* Notes (always shown) */}
        <div className="bg-[#161616] rounded-2xl p-8 border border-[#222222]">
          <h3 className="font-accent text-sm uppercase tracking-widest text-[#94a3b8] mb-6">
            Additional Notes <span className="text-[10px] normal-case tracking-normal text-[#94a3b8]/50">(Optional)</span>
          </h3>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={4}
            placeholder="Any extra context, challenges faced, or things the reviewer should know..."
            className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl p-4 text-[#f5f6f8] placeholder:text-[#94a3b8]/50 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-sm resize-none"
          />
        </div>

        {/* Agreement */}
        <label className="flex items-start gap-4 cursor-pointer group">
          <div className={`size-5 rounded flex items-center justify-center border-2 mt-0.5 transition-all ${agreed ? "bg-primary border-primary" : "border-[#333333] group-hover:border-[#94a3b8]"}`}>
            {agreed && <span className="material-symbols-outlined text-black text-sm">check</span>}
          </div>
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="hidden" />
          <p className="text-sm text-[#94a3b8] leading-relaxed">
            I confirm that this submission is original work, meets all campaign requirements, and does not violate any platform terms of service.
          </p>
        </label>

        {/* Error */}
        {submitError && (
          <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-4 flex items-center gap-3">
            <span className="material-symbols-outlined text-rose-400">error</span>
            <p className="text-rose-400 text-sm">{submitError}</p>
          </div>
        )}

        {/* Submit CTA */}
        <div className="flex flex-col sm:flex-row gap-4 pt-4">
          <button
            type="submit"
            disabled={!canSubmit}
            className="flex-1 bg-primary text-black font-bold py-4 rounded-xl uppercase tracking-tight hover:brightness-110 transition-all disabled:opacity-30 disabled:cursor-not-allowed shadow-[0_0_15px_rgba(204,255,0,0.15)] flex items-center justify-center gap-2"
          >
            {isPending ? (
              <>
                <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                {uploading ? "Uploading..." : "Submitting..."}
              </>
            ) : (
              <>
                <span className="material-symbols-outlined">send</span>
                Submit Proof
              </>
            )}
          </button>
          <Link href={`/student/tasks/${taskId}`} className="sm:w-1/3 bg-[#1a1a1a] border border-[#222222] text-[#94a3b8] font-bold py-4 rounded-xl uppercase tracking-tight hover:bg-[#222222] transition-all text-center">
            Cancel
          </Link>
        </div>
      </form>
    </main>
  );
}
