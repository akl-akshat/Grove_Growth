"use client";

import { useState } from "react";
import Link from "next/link";
import NeonButton from "@/components/ui/NeonButton";
import { useAuthStore } from "@/lib/authStore";

export default function ForgotPasswordPage() {
  const { requestPasswordReset, isLoading, error, clearError } = useAuthStore();
  const [email, setEmail] = useState("");
  const [success, setSuccess] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    clearError();
    try {
      await requestPasswordReset(email);
      setSuccess(true);
    } catch {
      // Error is handled by authStore and rendered below
    }
  }

  return (
    <div className="min-h-screen bg-[#080808] flex flex-col lg:flex-row">
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200"
      />

      <div className="hidden lg:flex lg:w-1/2 bg-[#080808] border-r border-[#222222] flex-col justify-between p-12">
        <Link href="/" className="font-headline font-black text-[#ccff00] italic text-xl tracking-tighter">
          GROVEgrowth
        </Link>

        <div>
          <h2 className="font-accent text-5xl font-extrabold tracking-tighter leading-tight text-white mb-6">
            Forgot your <br />
            <span className="text-[#ccff00] italic">Password?</span>
          </h2>
          <p className="text-slate-400 text-base max-w-sm leading-relaxed">
            No worries. Enter your registered email address and we will send you a link to securely reset it.
          </p>
        </div>
      </div>

      <div className="flex-1 flex flex-col justify-center items-center p-6 lg:p-12">
        <Link href="/" className="font-headline font-black text-[#ccff00] italic text-xl tracking-tighter block lg:hidden mb-10">
          GROVEgrowth
        </Link>

        <div className="w-full max-w-md">
          <div className="mb-8">
            <h1 className="font-accent text-3xl font-extrabold tracking-tight text-white mb-2">
              Reset Password
            </h1>
            <p className="text-slate-400 text-sm">
              Remembered it?{" "}
              <Link href="/login" className="text-[#ccff00] hover:brightness-125 transition-all font-medium">
                Log in here
              </Link>
            </p>
          </div>

          {success ? (
            <div className="text-center py-8">
              <div className="w-16 h-16 rounded-full bg-[#ccff00]/10 border border-[#ccff00]/30 flex items-center justify-center mx-auto mb-6">
                <span className="material-symbols-outlined text-[#ccff00] text-3xl">mark_email_read</span>
              </div>
              <h2 className="font-accent text-2xl font-extrabold tracking-tight mb-3">
                Check your inbox!
              </h2>
              <p className="text-slate-400 text-sm mx-auto leading-relaxed mb-8">
                If an account exists for <span className="text-white font-medium">{email}</span>, we&apos;ve sent a password reset link.
              </p>
              <Link href="/login">
                <NeonButton variant="ghost">Back to Login</NeonButton>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block font-label text-[0.65rem] tracking-[0.2em] text-[#94a3b8] uppercase mb-2">
                  Email Address
                </label>
                <input
                  type="email"
                  placeholder="you@college.edu"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full bg-[#121212] border border-[#333333] focus:border-[#ccff00] focus:shadow-[0_0_0_2px_rgba(204,255,0,0.1)] rounded-xl px-4 py-3 text-[#f5f6f8] text-sm font-body placeholder:text-slate-600 outline-none transition-all"
                />
              </div>

              {error && (
                <div className="bg-[#d53d18]/10 border border-[#d53d18]/30 rounded-xl px-4 py-3">
                  <p className="text-[#d53d18] text-xs font-body">{error}</p>
                </div>
              )}

              <NeonButton type="submit" loading={isLoading} className="w-full" size="lg">
                Send Reset Link
              </NeonButton>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
