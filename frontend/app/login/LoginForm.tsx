"use client";

import { useState } from "react";
import Link from "next/link";
import NeonButton from "@/components/ui/NeonButton";

export default function LoginForm() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    // TODO: Replace with actual API call
    await new Promise((r) => setTimeout(r, 1000));
    setLoading(false);
    // Simulate error for demo
    setError("Invalid credentials. Please check your email and password.");
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Email / Mobile */}
      <div>
        <label className="block font-label text-[0.65rem] tracking-[0.2em] text-[#94a3b8] uppercase mb-2">
          Email or Mobile
        </label>
        <input
          type="text"
          placeholder="you@college.edu"
          required
          className="w-full bg-[#121212] border border-[#333333] focus:border-[#ccff00] focus:shadow-[0_0_0_2px_rgba(204,255,0,0.1)] rounded-xl px-4 py-3 text-[#f5f6f8] text-sm font-body placeholder:text-slate-600 outline-none transition-all"
        />
      </div>

      {/* Password */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <label className="block font-label text-[0.65rem] tracking-[0.2em] text-[#94a3b8] uppercase">
            Password
          </label>
          <button
            type="button"
            className="font-label text-[0.6rem] tracking-widest text-[#ccff00] uppercase hover:brightness-125 transition-all"
          >
            Forgot Password
          </button>
        </div>
        <input
          type="password"
          placeholder="••••••••"
          required
          className="w-full bg-[#121212] border border-[#333333] focus:border-[#ccff00] focus:shadow-[0_0_0_2px_rgba(204,255,0,0.1)] rounded-xl px-4 py-3 text-[#f5f6f8] text-sm font-body placeholder:text-slate-600 outline-none transition-all"
        />
      </div>

      {/* Error */}
      {error && (
        <div className="bg-[#d53d18]/10 border border-[#d53d18]/30 rounded-xl px-4 py-3">
          <p className="text-[#d53d18] text-xs font-body">{error}</p>
        </div>
      )}

      {/* Submit */}
      <NeonButton type="submit" loading={loading} className="w-full" size="lg">
        Sign In
      </NeonButton>

      {/* Divider */}
      <div className="flex items-center gap-4 py-2">
        <div className="flex-1 h-px bg-[#222222]" />
        <span className="font-label text-[0.6rem] text-slate-600 uppercase tracking-widest">or</span>
        <div className="flex-1 h-px bg-[#222222]" />
      </div>

      {/* Register link */}
      <Link href="/register">
        <NeonButton type="button" variant="ghost" className="w-full" size="lg">
          Create New Account
        </NeonButton>
      </Link>
    </form>
  );
}
