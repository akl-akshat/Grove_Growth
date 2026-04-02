"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import NeonButton from "@/components/ui/NeonButton";
import { useAuthStore } from "@/lib/authStore";

export default function UpdatePasswordPage() {
  const router = useRouter();
  const { updatePassword, logout, isLoading, error, clearError } = useAuthStore();
  
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [validationError, setValidationError] = useState("");

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    clearError();
    setValidationError("");

    if (password.length < 8) {
      setValidationError("Password must be at least 8 characters long.");
      return;
    }

    if (password !== confirmPassword) {
      setValidationError("Passwords do not match.");
      return;
    }

    try {
      await updatePassword(password);
      // Sign out to ensure clean re-authentication visually
      await logout();
      router.push("/login?reset_success=true");
    } catch {
      // Handled by authStore error
    }
  }

  const displayError = validationError || error;

  return (
    <div className="min-h-screen bg-[#080808] flex flex-col justify-center items-center p-6 lg:p-12">
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200"
      />

      <Link href="/" className="font-headline font-black text-[#ccff00] italic text-xl tracking-tighter mb-10">
        GROVEgrowth
      </Link>

      <div className="w-full max-w-md bg-[#121212] border border-[#222222] rounded-2xl p-8 shadow-xl">
        <div className="mb-8">
          <h1 className="font-accent text-3xl font-extrabold tracking-tight text-white mb-2">
            Set New Password
          </h1>
          <p className="text-slate-400 text-sm">
            Please enter your new password below to secure your account.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block font-label text-[0.65rem] tracking-[0.2em] text-[#94a3b8] uppercase mb-2">
              New Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                placeholder="Min 8 characters"
                required
                minLength={8}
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

          <div>
            <label className="block font-label text-[0.65rem] tracking-[0.2em] text-[#94a3b8] uppercase mb-2">
              Re-enter New Password
            </label>
            <input
              type={showPassword ? "text" : "password"}
              placeholder="Confirm new password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full bg-[#121212] border border-[#333333] focus:border-[#ccff00] focus:shadow-[0_0_0_2px_rgba(204,255,0,0.1)] rounded-xl px-4 py-3 text-[#f5f6f8] text-sm font-body placeholder:text-slate-600 outline-none transition-all"
            />
          </div>

          {displayError && (
            <div className="bg-[#d53d18]/10 border border-[#d53d18]/30 rounded-xl px-4 py-3">
              <p className="text-[#d53d18] text-xs font-body">{displayError}</p>
            </div>
          )}

          <NeonButton type="submit" loading={isLoading} className="w-full" size="lg">
            Update Password
          </NeonButton>
        </form>
      </div>
    </div>
  );
}
