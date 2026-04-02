"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import NeonButton from "@/components/ui/NeonButton";
import { useAuthStore } from "@/lib/authStore";
import { supabase } from "@/lib/supabase";
import GuestGuard from "@/components/auth/GuestGuard";

export default function RegisterForm() {
  const { signup, isLoading, error, clearError } = useAuthStore();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [admissionNo, setAdmissionNo] = useState("");
  const [college, setCollege] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [colleges, setColleges] = useState<{ id: string; name: string }[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  // Fetch real colleges from Supabase
  useEffect(() => {
    async function loadColleges() {
      const { data } = await supabase
        .from("college")
        .select("id, name")
        .order("name", { ascending: true });
      if (data) setColleges(data);
    }
    loadColleges();
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    clearError();
    setValidationError(null);

    // Client-side validation
    if (password !== confirmPassword) {
      setValidationError("Passwords do not match");
      return;
    }
    if (password.length < 8) {
      setValidationError("Password must be at least 8 characters");
      return;
    }

    try {
      const result = await signup(email, password, fullName, college || undefined, {
        phone: phone || undefined,
        admissionNo: admissionNo || undefined,
      });

      if (result.needsEmailConfirmation) {
        setSuccess(true);
      } else {
        // Auto-logged in — but student needs verification, show success
        setSuccess(true);
      }
    } catch {
      // Error displayed from store.error below
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) setFileName(file.name);
  }

  if (success) {
    return (
      <GuestGuard>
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
      </GuestGuard>
    );
  }

  const displayError = validationError || error;

  return (
    <GuestGuard>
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
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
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
            value={email}
            onChange={(e) => setEmail(e.target.value)}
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
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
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
            value={admissionNo}
            onChange={(e) => setAdmissionNo(e.target.value)}
            className="w-full bg-[#121212] border border-[#333333] focus:border-[#ccff00] focus:shadow-[0_0_0_2px_rgba(204,255,0,0.1)] rounded-xl px-4 py-3 text-[#f5f6f8] text-sm placeholder:text-slate-600 outline-none transition-all"
          />
        </div>
      </div>

      {/* College dropdown — real data from Supabase */}
      <div>
        <label className="block font-label text-[0.65rem] tracking-[0.2em] text-[#94a3b8] uppercase mb-2">
          College
        </label>
        <select
          required
          value={college}
          onChange={(e) => setCollege(e.target.value)}
          className="w-full bg-[#121212] border border-[#333333] focus:border-[#ccff00] focus:shadow-[0_0_0_2px_rgba(204,255,0,0.1)] rounded-xl px-4 py-3 text-sm outline-none transition-all text-[#f5f6f8] appearance-none cursor-pointer"
        >
          <option value="" className="bg-[#121212] text-slate-500">Select your college…</option>
          {colleges.map((col) => (
            <option key={col.id} value={col.id} className="bg-[#121212]">{col.name}</option>
          ))}
        </select>
      </div>

      {/* Row: Password + Confirm */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block font-label text-[0.65rem] tracking-[0.2em] text-[#94a3b8] uppercase mb-2">
            Password
          </label>
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              placeholder="Min 8 characters"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-[#121212] border border-[#333333] focus:border-[#ccff00] focus:shadow-[0_0_0_2px_rgba(204,255,0,0.1)] rounded-xl px-4 py-3 pr-12 text-[#f5f6f8] text-sm placeholder:text-slate-600 outline-none transition-all"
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
            Confirm Password
          </label>
          <div className="relative">
            <input
              type={showConfirmPassword ? "text" : "password"}
              placeholder="Repeat password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full bg-[#121212] border border-[#333333] focus:border-[#ccff00] focus:shadow-[0_0_0_2px_rgba(204,255,0,0.1)] rounded-xl px-4 py-3 pr-12 text-[#f5f6f8] text-sm placeholder:text-slate-600 outline-none transition-all"
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword(!showConfirmPassword)}
              className="absolute right-4 top-[50%] -translate-y-[50%] text-slate-500 hover:text-white transition-colors flex items-center justify-center p-1"
            >
              <span className="material-symbols-outlined text-[1.1rem]">
                {showConfirmPassword ? "visibility_off" : "visibility"}
              </span>
            </button>
          </div>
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

      {/* Error display */}
      {displayError && (
        <div className="bg-[#d53d18]/10 border border-[#d53d18]/30 rounded-xl px-4 py-3">
          <p className="text-[#d53d18] text-xs font-body">{displayError}</p>
        </div>
      )}

      <NeonButton type="submit" loading={isLoading} className="w-full mt-2" size="lg">
        Create Account
      </NeonButton>

      <p className="text-center font-label text-[0.6rem] text-slate-600 leading-relaxed">
        By registering, you agree to Grove Growth&apos;s Terms of Service and Privacy Policy.
      </p>
    </form>
    </GuestGuard>
  );
}
