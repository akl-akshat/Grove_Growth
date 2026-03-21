"use client";

import { useState } from "react";
import Link from "next/link";
import StudentSidebar from "@/components/navigation/StudentSidebar";

export default function SubmissionPage({ params }: { params: { taskId: string } }) {
  const [form, setForm] = useState({ url: "", notes: "", agreed: false });
  const [file, setFile] = useState<File | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    setForm((prev) => ({ ...prev, [name]: type === "checkbox" ? (e.target as HTMLInputElement).checked : value }));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div className="min-h-screen bg-[#0a0a0a] text-[#f5f6f8] font-display flex items-center justify-center">
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200" />
        <StudentSidebar />
        <div className="lg:ml-20 flex flex-col items-center gap-6 text-center p-8 max-w-lg">
          <div className="size-24 rounded-full bg-primary/10 border-2 border-primary flex items-center justify-center shadow-[0_0_40px_rgba(204,255,0,0.2)] animate-pulse">
            <span className="material-symbols-outlined text-primary text-5xl">task_alt</span>
          </div>
          <h1 className="font-accent text-4xl font-black uppercase tracking-tight">Submission Received!</h1>
          <p className="text-[#94a3b8] text-lg">Your proof has been submitted and is pending review. You'll be notified once it's approved.</p>
          <div className="flex flex-col sm:flex-row gap-4 mt-4 w-full">
            <Link href="/student/tasks" className="flex-1 bg-primary text-black font-bold py-4 rounded-xl uppercase tracking-tight hover:brightness-110 transition-all text-center">
              Back to Tasks
            </Link>
            <Link href="/student/dashboard" className="flex-1 bg-[#161616] border border-[#222222] text-[#94a3b8] font-bold py-4 rounded-xl uppercase tracking-tight hover:bg-[#1a1a1a] transition-all text-center">
              Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-[#f5f6f8] font-display">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200" />
      <StudentSidebar activeIcon="assignment" />

      <main className="lg:ml-20 p-6 lg:p-12 pb-24 max-w-4xl mx-auto">
        {/* ── BREADCRUMB ── */}
        <div className="flex items-center gap-2 text-[#94a3b8] text-sm mb-8 font-label">
          <Link href="/student/tasks" className="hover:text-primary transition-colors">Campaign Tasks</Link>
          <span className="material-symbols-outlined text-sm">chevron_right</span>
          <Link href={`/student/tasks/${params.taskId}`} className="hover:text-primary transition-colors">Task Details</Link>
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

          {/* Task Reference */}
          <div className="bg-[#161616] rounded-2xl p-6 border border-[#222222] flex items-center gap-4">
            <div className="size-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
              <span className="material-symbols-outlined text-primary">task</span>
            </div>
            <div>
              <p className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8]">Submitting for</p>
              <p className="font-bold text-lg">Unboxing Reel (Instagram)</p>
              <p className="text-[#94a3b8] text-sm">Summer Referral Blast · 500 XP</p>
            </div>
          </div>

          {/* File Upload */}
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
                  <p className="text-[#94a3b8] text-sm mt-1">{file ? `${(file.size / 1024 / 1024).toFixed(2)} MB` : "Supports MP4, MOV, JPG, PNG, PDF — Max 100MB"}</p>
                </div>
                {!file && (
                  <span className="px-6 py-2 bg-[#1a1a1a] border border-[#333333] rounded-full text-sm font-bold font-label uppercase tracking-wider hover:border-primary transition-colors">
                    Browse Files
                  </span>
                )}
              </div>
            </label>
          </div>

          {/* OR Divider */}
          <div className="flex items-center gap-4">
            <div className="flex-1 h-px bg-[#222222]" />
            <span className="font-label text-xs uppercase tracking-widest text-[#94a3b8]">or paste a link</span>
            <div className="flex-1 h-px bg-[#222222]" />
          </div>

          {/* Public URL */}
          <div className="bg-[#161616] rounded-2xl p-8 border border-[#222222]">
            <h3 className="font-accent text-sm uppercase tracking-widest text-[#94a3b8] mb-6">Public Post URL</h3>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 material-symbols-outlined text-[#94a3b8]">link</span>
              <input
                type="url"
                name="url"
                value={form.url}
                onChange={handleChange}
                placeholder="https://www.instagram.com/reel/..."
                className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl pl-12 pr-4 py-4 text-[#f5f6f8] placeholder:text-[#94a3b8]/50 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-sm"
              />
            </div>
          </div>

          {/* Notes */}
          <div className="bg-[#161616] rounded-2xl p-8 border border-[#222222]">
            <h3 className="font-accent text-sm uppercase tracking-widest text-[#94a3b8] mb-6">Additional Notes <span className="text-[10px] normal-case tracking-normal text-[#94a3b8]/50">(Optional)</span></h3>
            <textarea
              name="notes"
              value={form.notes}
              onChange={handleChange}
              rows={4}
              placeholder="Describe the work you completed, any challenges, or additional context..."
              className="w-full bg-[#0a0a0a] border border-[#222222] rounded-xl p-4 text-[#f5f6f8] placeholder:text-[#94a3b8]/50 focus:ring-1 focus:ring-primary focus:border-primary outline-none transition-all text-sm resize-none"
            />
          </div>

          {/* Agreement */}
          <label className="flex items-start gap-4 cursor-pointer group">
            <div className={`size-5 rounded flex items-center justify-center border-2 mt-0.5 transition-all ${form.agreed ? "bg-primary border-primary" : "border-[#333333] group-hover:border-[#94a3b8]"}`}>
              {form.agreed && <span className="material-symbols-outlined text-black text-sm">check</span>}
            </div>
            <input type="checkbox" name="agreed" checked={form.agreed} onChange={handleChange} className="hidden" />
            <p className="text-sm text-[#94a3b8] leading-relaxed">
              I confirm that this submission is original work, meets all campaign requirements, and does not violate any platform terms of service.
            </p>
          </label>

          {/* Submit CTA */}
          <div className="flex flex-col sm:flex-row gap-4 pt-4">
            <button
              type="submit"
              disabled={!form.agreed || (!file && !form.url)}
              className="flex-1 bg-primary text-black font-bold py-4 rounded-xl uppercase tracking-tight hover:brightness-110 transition-all disabled:opacity-30 disabled:cursor-not-allowed shadow-[0_0_15px_rgba(204,255,0,0.15)] flex items-center justify-center gap-2"
            >
              <span className="material-symbols-outlined">send</span>
              Submit Proof
            </button>
            <Link href={`/student/tasks/${params.taskId}`} className="sm:w-1/3 bg-[#1a1a1a] border border-[#222222] text-[#94a3b8] font-bold py-4 rounded-xl uppercase tracking-tight hover:bg-[#222222] transition-all text-center">
              Cancel
            </Link>
          </div>
        </form>
      </main>
    </div>
  );
}
