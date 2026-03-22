"use client";

import Link from "next/link";
import { usePendingSubmissions } from "@/hooks/useSupabase";
import type { Submission } from "@/types/api";

// ── Helpers ──────────────────────────────────────────────────────

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

function submissionTypeLabel(s: Submission): { label: string; icon: string } {
  if (s.file_url)  return { label: "File", icon: "upload_file" };
  if (s.link_url)  return { label: "URL",  icon: "link" };
  if (s.form_data) return { label: "Form", icon: "quiz" };
  return { label: "Unknown", icon: "help" };
}

// ── Page ─────────────────────────────────────────────────────────

export default function AdminSubmissionsPage() {
  const { data: submissions, isLoading, error } = usePendingSubmissions();

  return (
    <main className="p-6 lg:p-12 min-h-screen min-w-0">
      {/* Header */}
      <div className="mb-10">
        <span className="font-label uppercase tracking-[0.3em] text-primary text-xs mb-3 block">Review Queue</span>
        <h1 className="font-headline text-4xl font-black tracking-tight">Pending Submissions</h1>
        <p className="text-slate-500 text-sm mt-1">Review and approve student submissions.</p>
      </div>

      {/* Loading */}
      {isLoading && (
        <div className="flex items-center justify-center py-24">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-6 text-center">
          <span className="material-symbols-outlined text-rose-400 text-3xl mb-2 block">error</span>
          <p className="text-rose-400">Failed to load submissions.</p>
        </div>
      )}

      {/* Empty */}
      {!isLoading && !error && submissions?.length === 0 && (
        <div className="flex flex-col items-center justify-center py-24 gap-4">
          <div className="size-16 rounded-2xl bg-primary/5 border border-primary/20 flex items-center justify-center">
            <span className="material-symbols-outlined text-primary text-3xl">inbox</span>
          </div>
          <p className="text-slate-400 text-lg">No pending submissions</p>
          <p className="text-slate-500 text-sm">All submissions have been reviewed.</p>
        </div>
      )}

      {/* Table */}
      {submissions && submissions.length > 0 && (
        <div className="bg-[#121212] border border-[#222222] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#222222] text-[#94a3b8]">
                  <th className="text-left py-4 px-6 font-label text-[10px] uppercase tracking-widest">Student</th>
                  <th className="text-left py-4 px-6 font-label text-[10px] uppercase tracking-widest">Task</th>
                  <th className="text-left py-4 px-6 font-label text-[10px] uppercase tracking-widest">Type</th>
                  <th className="text-left py-4 px-6 font-label text-[10px] uppercase tracking-widest">XP</th>
                  <th className="text-left py-4 px-6 font-label text-[10px] uppercase tracking-widest">Submitted</th>
                  <th className="text-right py-4 px-6 font-label text-[10px] uppercase tracking-widest">Action</th>
                </tr>
              </thead>
              <tbody>
                {submissions.map((sub: Submission) => {
                  const enrollment = sub.enrollment as Submission["enrollment"];
                  const user = enrollment?.user;
                  const task = enrollment?.task;
                  const st = submissionTypeLabel(sub);

                  return (
                    <tr key={sub.id} className="border-b border-[#222222]/50 hover:bg-white/[0.02] transition-colors">
                      {/* Student */}
                      <td className="py-4 px-6">
                        <div className="flex items-center gap-3">
                          <div className="size-8 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
                            <span className="material-symbols-outlined text-primary text-sm">person</span>
                          </div>
                          <div>
                            <p className="font-medium text-white">{user?.full_name ?? "Unknown"}</p>
                            <p className="text-[#94a3b8] text-xs">{user?.email ?? ""}</p>
                          </div>
                        </div>
                      </td>

                      {/* Task */}
                      <td className="py-4 px-6">
                        <p className="font-medium text-white truncate max-w-[200px]">{task?.title ?? "Unknown Task"}</p>
                        <p className="text-[#94a3b8] text-xs">{task?.campaign?.title ?? ""}</p>
                      </td>

                      {/* Type */}
                      <td className="py-4 px-6">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#1a1a1a] border border-[#222222] text-xs font-label">
                          <span className="material-symbols-outlined text-primary text-sm">{st.icon}</span>
                          {st.label}
                        </span>
                      </td>

                      {/* XP */}
                      <td className="py-4 px-6">
                        <span className="text-primary font-bold">{task?.points_reward ?? 0}</span>
                      </td>

                      {/* Time */}
                      <td className="py-4 px-6 text-[#94a3b8]">
                        {timeAgo(sub.submitted_at)}
                      </td>

                      {/* Action */}
                      <td className="py-4 px-6 text-right">
                        <Link
                          href={`/admin/submissions/${sub.id}`}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary/10 border border-primary/20 text-primary text-xs font-bold font-label uppercase tracking-wider hover:bg-primary/20 transition-all"
                        >
                          Review
                          <span className="material-symbols-outlined text-sm">arrow_forward</span>
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-[#222222] flex items-center justify-between">
            <p className="text-[#94a3b8] text-xs font-label">
              {submissions.length} pending submission{submissions.length !== 1 ? "s" : ""}
            </p>
          </div>
        </div>
      )}
    </main>
  );
}
