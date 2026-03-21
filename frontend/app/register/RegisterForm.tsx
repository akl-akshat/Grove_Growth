"use client";

import { useState, useRef } from "react";
import Link from "next/link";
import NeonButton from "@/components/ui/NeonButton";

const MOCK_COLLEGES = [
  "IIT Bombay", "IIT Delhi", "IIT Madras", "IIT Kharagpur", "BITS Pilani",
  "SRCC Delhi", "DTU Delhi", "NIT Trichy", "IIIT Hyderabad", "Jadavpur University",
  "VIT Vellore", "Manipal Institute", "Christ University", "Amity University",
];

export default function RegisterForm() {
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    await new Promise((r) => setTimeout(r, 1500));
    setLoading(false);
    setSuccess(true);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) setFileName(file.name);
  }

  if (success) {
    return (
      <div className="text-center py-8">
        <div className="w-16 h-16 rounded-full bg-[#ccff00]/10 border border-[#ccff00]/30 flex items-center justify-center mx-auto mb-6">
          <span className="material-symbols-outlined text-[#ccff00] text-3xl">check_circle</span>
        </div>
        <h2 className="font-accent text-2xl font-extrabold tracking-tight mb-3">
          Registration Submitted!
        </h2>
        <p className="text-slate-400 text-sm max-w-xs mx-auto leading-relaxed mb-8">
          Your account is pending verification. We&apos;ll review your documents within 24–48 hours
          and notify you once approved.
        </p>
        <Link href="/login">
          <NeonButton variant="ghost">Back to Login</NeonButton>
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Row: Full Name + Email */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block font-label text-[0.65rem] tracking-[0.2em] text-[#94a3b8] uppercase mb-2">
            Full Name
          </label>
          <input
            type="text"
            placeholder="Parsh Jain"
            required
            className="w-full bg-[#121212] border border-[#333333] focus:border-[#ccff00] focus:shadow-[0_0_0_2px_rgba(204,255,0,0.1)] rounded-xl px-4 py-3 text-[#f5f6f8] text-sm placeholder:text-slate-600 outline-none transition-all"
          />
        </div>
        <div>
          <label className="block font-label text-[0.65rem] tracking-[0.2em] text-[#94a3b8] uppercase mb-2">
            Email
          </label>
          <input
            type="email"
            placeholder="you@college.edu"
            required
            className="w-full bg-[#121212] border border-[#333333] focus:border-[#ccff00] focus:shadow-[0_0_0_2px_rgba(204,255,0,0.1)] rounded-xl px-4 py-3 text-[#f5f6f8] text-sm placeholder:text-slate-600 outline-none transition-all"
          />
        </div>
      </div>

      {/* Row: Phone + Admission No. */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block font-label text-[0.65rem] tracking-[0.2em] text-[#94a3b8] uppercase mb-2">
            Phone
          </label>
          <input
            type="tel"
            placeholder="+91 98765 43210"
            required
            className="w-full bg-[#121212] border border-[#333333] focus:border-[#ccff00] focus:shadow-[0_0_0_2px_rgba(204,255,0,0.1)] rounded-xl px-4 py-3 text-[#f5f6f8] text-sm placeholder:text-slate-600 outline-none transition-all"
          />
        </div>
        <div>
          <label className="block font-label text-[0.65rem] tracking-[0.2em] text-[#94a3b8] uppercase mb-2">
            Admission No.
          </label>
          <input
            type="text"
            placeholder="2024BTCS001"
            required
            className="w-full bg-[#121212] border border-[#333333] focus:border-[#ccff00] focus:shadow-[0_0_0_2px_rgba(204,255,0,0.1)] rounded-xl px-4 py-3 text-[#f5f6f8] text-sm placeholder:text-slate-600 outline-none transition-all"
          />
        </div>
      </div>

      {/* College dropdown */}
      <div>
        <label className="block font-label text-[0.65rem] tracking-[0.2em] text-[#94a3b8] uppercase mb-2">
          College
        </label>
        <select
          required
          className="w-full bg-[#121212] border border-[#333333] focus:border-[#ccff00] focus:shadow-[0_0_0_2px_rgba(204,255,0,0.1)] rounded-xl px-4 py-3 text-sm outline-none transition-all text-[#f5f6f8] appearance-none cursor-pointer"
        >
          <option value="" className="bg-[#121212] text-slate-500">Select your college…</option>
          {MOCK_COLLEGES.map((col) => (
            <option key={col} value={col} className="bg-[#121212]">{col}</option>
          ))}
        </select>
      </div>

      {/* Row: Password + Confirm */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block font-label text-[0.65rem] tracking-[0.2em] text-[#94a3b8] uppercase mb-2">
            Password
          </label>
          <input
            type="password"
            placeholder="Min 8 characters"
            required
            minLength={8}
            className="w-full bg-[#121212] border border-[#333333] focus:border-[#ccff00] focus:shadow-[0_0_0_2px_rgba(204,255,0,0.1)] rounded-xl px-4 py-3 text-[#f5f6f8] text-sm placeholder:text-slate-600 outline-none transition-all"
          />
        </div>
        <div>
          <label className="block font-label text-[0.65rem] tracking-[0.2em] text-[#94a3b8] uppercase mb-2">
            Confirm Password
          </label>
          <input
            type="password"
            placeholder="Repeat password"
            required
            className="w-full bg-[#121212] border border-[#333333] focus:border-[#ccff00] focus:shadow-[0_0_0_2px_rgba(204,255,0,0.1)] rounded-xl px-4 py-3 text-[#f5f6f8] text-sm placeholder:text-slate-600 outline-none transition-all"
          />
        </div>
      </div>

      {/* Student ID Upload */}
      <div>
        <label className="block font-label text-[0.65rem] tracking-[0.2em] text-[#94a3b8] uppercase mb-2">
          Student ID / Document
        </label>
        <div
          onClick={() => fileRef.current?.click()}
          className="w-full bg-[#121212] border border-dashed border-[#333333] hover:border-[#ccff00]/40 rounded-xl px-4 py-5 flex flex-col items-center gap-2 cursor-pointer transition-all group"
        >
          <span className="material-symbols-outlined text-[#ccff00] text-3xl group-hover:scale-110 transition-transform">
            upload_file
          </span>
          {fileName ? (
            <div className="flex items-center gap-2">
              <span className="text-sm text-[#f5f6f8] font-medium">{fileName}</span>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setFileName(null); if (fileRef.current) fileRef.current.value = ""; }}
                className="material-symbols-outlined text-slate-500 hover:text-[#d53d18] text-sm transition-colors"
              >
                close
              </button>
            </div>
          ) : (
            <>
              <p className="text-sm text-slate-400">Click to upload or drag & drop</p>
              <p className="font-label text-[0.6rem] text-slate-600 uppercase tracking-wider">
                JPG, PNG, PDF — Max 5MB
              </p>
            </>
          )}
          <input
            ref={fileRef}
            type="file"
            accept=".jpg,.jpeg,.png,.pdf"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      </div>

      <NeonButton type="submit" loading={loading} className="w-full mt-2" size="lg">
        Create Account
      </NeonButton>

      <p className="text-center font-label text-[0.6rem] text-slate-600 leading-relaxed">
        By registering, you agree to Grove Growth&apos;s Terms of Service and Privacy Policy.
      </p>
    </form>
  );
}
