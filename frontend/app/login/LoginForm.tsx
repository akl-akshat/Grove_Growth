"use client";

import { useState } from "react";
import Link from "next/link";
import NeonButton from "@/components/ui/NeonButton";
import { useAuthStore } from "@/lib/authStore";
import GuestGuard from "@/components/auth/GuestGuard";

export default function LoginForm() {
  const { login, isLoading, error, clearError } = useAuthStore();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    clearError();
    try {
      await login(email, password);
      // GuestGuard handles role-based redirect automatically
    } catch {
      // Error is set in the store — rendered below
    }
  }

  const handleQuickLogin = async (eEmail: string, ePass: string) => {
    setEmail(eEmail);
    setPassword(ePass);
    clearError();
    try {
      await login(eEmail, ePass);
    } catch {
      // Error is set in the store
    }
  };

  return (
    <GuestGuard>
      <>
        {/* Quick Login Buttons (Fixed Top Right) */}
        <div className="fixed top-4 right-4 z-50 flex gap-2 items-center">
          <span className="text-[0.55rem] text-slate-500 uppercase tracking-widest mr-1 hidden sm:block">Quick Login</span>
          <button
            type="button"
            onClick={() => handleQuickLogin("admin@grovegrowth.com", "password123")}
            className="w-9 h-9 rounded-full bg-[#1a1a1a] border border-[#333333] text-[#ccff00] text-xs font-black hover:bg-[#ccff00] hover:text-black hover:scale-110 active:scale-95 transition-all flex items-center justify-center shadow-lg"
            title="Admin Login — admin@grovegrowth.com / password123"
          >
            A
          </button>
          <button
            type="button"
            onClick={() => handleQuickLogin("ishaan.sharma@test.com", "password123")}
            className="w-9 h-9 rounded-full bg-[#1a1a1a] border border-[#333333] text-[#ccff00] text-xs font-black hover:bg-[#ccff00] hover:text-black hover:scale-110 active:scale-95 transition-all flex items-center justify-center shadow-lg"
            title="Student Login — ishaan.sharma@test.com / password123"
          >
            S
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
      {/* Email */}
      <div>
        <label className="block font-label text-[0.65rem] tracking-[0.2em] text-[#94a3b8] uppercase mb-2">
          Email or Mobile
        </label>
        <input
          type="text"
          placeholder="akshat@college.edu"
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
          <Link
            href="/forgot-password"
            className="font-label text-[0.6rem] tracking-widest text-[#ccff00] uppercase hover:brightness-125 transition-all"
          >
            Forgot Password
          </Link>
        </div>
        <div className="relative">
          <input
            type={showPassword ? "text" : "password"}
            placeholder="••••••••"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full bg-[#121212] border border-[#333333] focus:border-[#ccff00] focus:shadow-[0_0_0_2px_rgba(204,255,0,0.1)] rounded-xl px-4 py-3 pr-12 text-[#f5f6f8] text-sm font-body placeholder:text-slate-600 outline-none transition-all"
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-4 top-[50%] -translate-y-[50%] text-slate-500 hover:text-white transition-colors flex items-center justify-center p-1"
          >
            <span className="material-symbols-outlined text-[1.1rem]">
              {showPassword ? "visibility_off" : "visibility"}
            </span>
          </button>
        </div>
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
      </>
    </GuestGuard>
  );
}
