"use client";

import { use, useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSubmissionById, useReviewSubmission } from "@/hooks/useSupabase";
import { supabase } from "@/lib/supabase";

// ── Page ─────────────────────────────────────────────────────────

export default function SubmissionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();

  const { data: submission, isLoading, error } = useSubmissionById(id);
  const reviewMutation = useReviewSubmission();

  const [reviewNotes, setReviewNotes] = useState("");
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  // Generate a signed URL valid for 30 min and open in new tab
  const handleViewFile = useCallback(async (filePath: string) => {
    setFileLoading(true);
    setFileError(null);
    try {
      const { data, error } = await supabase.storage
        .from("submissions")
        .createSignedUrl(filePath, 60 * 30); // 30 minutes

      if (error || !data?.signedUrl) {
        throw new Error(error?.message || "Could not generate file link");
      }
      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      setFileError(err instanceof Error ? err.message : "Failed to open file");
    } finally {
      setFileLoading(false);
    }
  }, []);

  function handleReview(action: "APPROVED" | "REJECTED") {
    setReviewError(null);
    reviewMutation.mutate(
      {
        submission_id: id,
        action,
        ...(reviewNotes.trim() && { review_notes: reviewNotes.trim() }),
      },
      {
        onSuccess: () => router.push("/admin/submissions"),
        onError: (err) => setReviewError(err instanceof Error ? err.message : "Review failed"),
      }
    );
  }

  // ── Loading ──
  if (isLoading) {
    return (
      <main className="p-6 lg:p-12 min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <span className="text-slate-500 text-sm">Loading submission...</span>
        </div>
      </main>
    );
  }

  // ── Error / Not found ──
  if (error || !submission) {
    return (
      <main className="p-6 lg:p-12 min-h-screen flex items-center justify-center">
        <div className="text-center">
          <span className="material-symbols-outlined text-4xl text-slate-600 mb-4 block">error</span>
          <p className="text-slate-400 text-lg">{error ? "Failed to load submission." : "Submission not found."}</p>
          <Link href="/admin/submissions" className="text-primary text-sm mt-4 block hover:brightness-125">← Back to Queue</Link>
        </div>
      </main>
    );
  }

  // ── Derived ──
  const enrollment = submission.enrollment;
  const user = enrollment?.user;
  const task = enrollment?.task;
  const alreadyReviewed = submission.status !== "PENDING";

  // Determine submission content type
  const contentType: "FILE" | "URL" | "FORM" | "UNKNOWN" =
    submission.file_url ? "FILE"
    : submission.link_url ? "URL"
    : submission.form_data ? "FORM"
    : "UNKNOWN";

  return (
    <main className="p-6 lg:p-12 min-h-screen min-w-0">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[#94a3b8] text-sm mb-8 font-label">
        <Link href="/admin/submissions" className="hover:text-primary transition-colors">Review Queue</Link>
        <span className="material-symbols-outlined text-sm">chevron_right</span>
        <span className="text-[#f5f6f8]">Submission Detail</span>
      </div>

      {/* Header */}
      <div className="mb-10">
        <div className="flex items-center gap-3 mb-3">
          <span className="font-label uppercase tracking-[0.3em] text-primary text-xs">Review Submission</span>
          <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-label font-bold uppercase tracking-widest ${
            submission.status === "PENDING"
              ? "bg-amber-500/10 text-amber-400 border border-amber-500/20"
              : submission.status === "APPROVED"
              ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
              : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
          }`}>
            {submission.status}
          </span>
        </div>
        <h1 className="font-headline text-3xl lg:text-4xl font-black tracking-tight">{task?.title ?? "Submission"}</h1>
        {task?.campaign && (
          <p className="text-slate-500 mt-1">{task.campaign.title} · <span className="text-primary font-semibold">{task?.points_reward ?? 0} PTS + XP</span></p>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 max-w-7xl">

        {/* ── LEFT: Content ── */}
        <div className="lg:col-span-8 space-y-6">

          {/* Student Info */}
          <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
            <h3 className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8] mb-4">Submitted By</h3>
            <div className="flex items-center gap-4">
              <div className="size-12 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center">
                <span className="material-symbols-outlined text-primary text-xl">person</span>
              </div>
              <div>
                <p className="font-bold text-white text-lg">{user?.full_name ?? "Unknown"}</p>
                <p className="text-[#94a3b8] text-sm">{user?.email ?? ""}</p>
              </div>
            </div>
          </div>

          {/* Submission Content */}
          <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
            <h3 className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8] mb-4">Submission Content</h3>

            {contentType === "FILE" && (
              <div className="bg-[#0a0a0a] rounded-xl p-6 border border-[#222222]">
                <div className="flex items-center gap-4">
                  <div className="size-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
                    <span className="material-symbols-outlined text-primary text-xl">upload_file</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-white truncate">{submission.file_url?.split("/").pop() ?? "File"}</p>
                    <p className="text-[#94a3b8] text-xs">Uploaded file — click to open with secure signed link</p>
                  </div>
                  <button
                    onClick={() => handleViewFile(submission.file_url!)}
                    disabled={fileLoading}
                    className="px-4 py-2 rounded-lg bg-primary/10 border border-primary/20 text-primary text-xs font-bold font-label uppercase tracking-wider hover:bg-primary/20 transition-all disabled:opacity-50 disabled:cursor-wait flex items-center gap-1.5"
                  >
                    {fileLoading ? (
                      <><div className="w-3 h-3 border-2 border-primary border-t-transparent rounded-full animate-spin" /> Opening...</>
                    ) : (
                      <><span className="material-symbols-outlined text-sm">open_in_new</span> View File</>
                    )}
                  </button>
                </div>
                {fileError && (
                  <div className="mt-3 flex items-center gap-2 bg-rose-500/10 border border-rose-500/20 rounded-lg p-3">
                    <span className="material-symbols-outlined text-rose-400 text-sm">error</span>
                    <p className="text-rose-400 text-xs">{fileError}</p>
                  </div>
                )}
              </div>
            )}

            {contentType === "URL" && (
              <div className="bg-[#0a0a0a] rounded-xl p-6 border border-[#222222]">
                <div className="flex items-center gap-4">
                  <div className="size-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
                    <span className="material-symbols-outlined text-primary text-xl">link</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-white truncate">{submission.link_url}</p>
                    <p className="text-[#94a3b8] text-xs">External link</p>
                  </div>
                  <a
                    href={submission.link_url!}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 rounded-lg bg-primary/10 border border-primary/20 text-primary text-xs font-bold font-label uppercase tracking-wider hover:bg-primary/20 transition-all"
                  >
                    Open Link
                  </a>
                </div>
              </div>
            )}

            {contentType === "FORM" && (
              <div className="bg-[#0a0a0a] rounded-xl p-6 border border-[#222222]">
                <div className="flex items-start gap-4">
                  <div className="size-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                    <span className="material-symbols-outlined text-primary text-xl">quiz</span>
                  </div>
                  <div className="flex-1">
                    <p className="font-bold text-white mb-2">Form Response</p>
                    <pre className="text-[#f5f6f8] text-sm whitespace-pre-wrap bg-[#161616] rounded-lg p-4 border border-[#222222]">
                      {typeof submission.form_data === "object"
                        ? JSON.stringify(submission.form_data, null, 2)
                        : String(submission.form_data)}
                    </pre>
                  </div>
                </div>
              </div>
            )}

            {contentType === "UNKNOWN" && (
              <p className="text-[#94a3b8]">No submission content found.</p>
            )}
          </div>

          {/* Student Notes */}
          {submission.notes && (
            <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
              <h3 className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8] mb-4">Student Notes</h3>
              <p className="text-[#f5f6f8] leading-relaxed">{submission.notes}</p>
            </div>
          )}
        </div>

        {/* ── RIGHT: Review Panel ── */}
        <div className="lg:col-span-4 space-y-6">

          {/* Task Info Card */}
          <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
            <h3 className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8] mb-4">Task Info</h3>
            <div className="space-y-3">
              <div className="flex justify-between">
                <span className="text-[#94a3b8] text-sm">Reward</span>
                <div className="flex items-center gap-2">
                  <span className="text-primary font-bold text-sm">{task?.points_reward ?? 0} PTS</span>
                  <span className="text-slate-600 text-xs">+</span>
                  <span className="text-primary font-bold text-sm">{task?.xp_reward ?? 0} XP</span>
                </div>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94a3b8] text-sm">Type</span>
                <span className="text-white text-sm">{task?.submission_type ?? "—"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94a3b8] text-sm">Submitted</span>
                <span className="text-white text-sm">
                  {new Date(submission.submitted_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                </span>
              </div>
            </div>
          </div>

          {/* Review form — only if PENDING */}
          {!alreadyReviewed ? (
            <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
              <h3 className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8] mb-4">Review</h3>

              {/* Feedback textarea */}
              <textarea
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                rows={4}
                placeholder="Add review notes (optional)..."
                className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl p-4 text-[#f5f6f8] placeholder:text-[#94a3b8]/50 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-sm resize-none mb-4"
              />

              {/* Error */}
              {reviewError && (
                <div className="bg-rose-500/10 border border-rose-500/20 rounded-lg p-3 mb-4 flex items-center gap-2">
                  <span className="material-symbols-outlined text-rose-400 text-sm">error</span>
                  <p className="text-rose-400 text-xs">{reviewError}</p>
                </div>
              )}

              {/* Action Buttons */}
              <div className="space-y-3">
                <button
                  onClick={() => handleReview("APPROVED")}
                  disabled={reviewMutation.isPending}
                  className="w-full bg-emerald-500 text-white font-bold py-3.5 rounded-xl uppercase tracking-tight hover:brightness-110 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-[0_0_15px_rgba(16,185,129,0.15)]"
                >
                  {reviewMutation.isPending ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      Processing...
                    </>
                  ) : (
                    <>
                      <span className="material-symbols-outlined text-base">check_circle</span>
                      Approve & Award {task?.points_reward ?? 0} PTS + {task?.xp_reward ?? 0} XP
                    </>
                  )}
                </button>

                <button
                  onClick={() => handleReview("REJECTED")}
                  disabled={reviewMutation.isPending}
                  className="w-full bg-[#1a1a1a] text-rose-400 font-bold py-3.5 rounded-xl uppercase tracking-tight border border-rose-500/20 hover:bg-rose-500/10 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  <span className="material-symbols-outlined text-base">cancel</span>
                  Reject Submission
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
              <h3 className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8] mb-4">Review Status</h3>
              <div className={`flex items-center gap-3 p-4 rounded-xl ${
                submission.status === "APPROVED"
                  ? "bg-emerald-500/10 border border-emerald-500/20"
                  : "bg-rose-500/10 border border-rose-500/20"
              }`}>
                <span className={`material-symbols-outlined text-xl ${
                  submission.status === "APPROVED" ? "text-emerald-400" : "text-rose-400"
                }`}>
                  {submission.status === "APPROVED" ? "check_circle" : "cancel"}
                </span>
                <div>
                  <p className={`font-bold ${submission.status === "APPROVED" ? "text-emerald-400" : "text-rose-400"}`}>
                    {submission.status === "APPROVED" ? "Approved" : "Rejected"}
                  </p>
                  {submission.reviewed_at && (
                    <p className="text-[#94a3b8] text-xs">
                      {new Date(submission.reviewed_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                    </p>
                  )}
                </div>
              </div>
              {submission.review_notes && (
                <div className="mt-4">
                  <p className="text-[#94a3b8] text-xs font-label uppercase tracking-widest mb-2">Review Notes</p>
                  <p className="text-[#f5f6f8] text-sm">{submission.review_notes}</p>
                </div>
              )}
            </div>
          )}

          {/* Back button */}
          <Link
            href="/admin/submissions"
            className="w-full bg-[#1a1a1a] text-[#94a3b8] font-bold py-3.5 rounded-xl uppercase tracking-tight border border-[#222222] hover:bg-[#222222] transition-all flex items-center justify-center gap-2"
          >
            <span className="material-symbols-outlined text-base">arrow_back</span>
            Back to Queue
          </Link>
        </div>
      </div>
    </main>
  );
}
