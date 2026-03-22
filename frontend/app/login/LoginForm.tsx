"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import NeonButton from "@/components/ui/NeonButton";
import { useAuthStore } from "@/lib/authStore";

export default function LoginForm() {
  const router = useRouter();
  const { login, isLoading, error, clearError } = useAuthStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    clearError();
    try {
      const { role } = await login(email, password);
      // Redirect based on role.
      // When backend is connected: role comes from the JWT payload.
      if (role === "admin") {
        router.push("/admin/dashboard");
      } else {
        router.push("/student/dashboard");
      }
    } catch {
      // Error is set in the store — rendered below
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {/* Email */}
      <div>
        <label className="block font-label text-[0.65rem] tracking-[0.2em] text-[#94a3b8] uppercase mb-2">
          Email or Mobile
        </label>
        <input
          type="text"
          placeholder="you@college.edu"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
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
          value={password}
          onChange={(e) => setPassword(e.target.value)}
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
      <NeonButton type="submit" loading={isLoading} className="w-full" size="lg">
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
