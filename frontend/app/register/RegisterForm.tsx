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
  const fileRef = useRef<HTMLInputElement>(null);

  const [isCollegeDropdownOpen, setIsCollegeDropdownOpen] = useState(false);
  const [collegeSearchQuery, setCollegeSearchQuery] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsCollegeDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const RAW_COLLEGES = [
    {id:"c0000001-0000-0000-0000-000000000002",name:"BITS Pilani",city:"Pilani",state:"Rajasthan",is_active:true},
    {id:"a3192289-9858-4385-8678-3cce04239c9f",name:"BITS Pilani Goa",city:"Sancoale",state:"Goa",is_active:true},
    {id:"c0000001-0000-0000-0000-000000000005",name:"DTU",city:"New Delhi",state:"Delhi",is_active:true},
    {id:"c0000001-0000-0000-0000-000000000001",name:"IIIT Delhi",city:"New Delhi",state:"Delhi",is_active:true},
    {id:"c0000001-0000-0000-0000-000000000003",name:"IIIT Hyderabad",city:"Hyderabad",state:"Telangana",is_active:true},
    {id:"c1d83095-0733-4ee4-b6f9-3e0233fe00a7",name:"IIT Bombay",city:"Mumbai",state:"Maharashtra",is_active:true},
    {id:"bb051a9c-4557-42ec-a787-1a1bc41a8db4",name:"IIT Delhi",city:"New Delhi",state:"Delhi",is_active:true},
    {id:"cf690fec-9ff0-4ffe-91e9-4e3e4468bdf7",name:"IIT Madras",city:"New Delhi",state:"Tamil Nadu",is_active:true},
    {id:"d6e583b5-03cf-45cf-961a-7e29358058fb",name:"MIT Manipal",city:"Manipal",state:"Karnataka",is_active:true},
    {id:"c0000001-0000-0000-0000-000000000004",name:"NIT Trichy",city:"Trichy",state:"Tamil Nadu",is_active:true},
    {id:"286f0976-5775-40e5-b09c-17dba8b7494e",name:"NSUT",city:"New Delhi",state:"Delhi",is_active:true},
    {id:"45c1394c-a61f-40e6-a8b8-78bd194740b7",name:"SRCC",city:"New Delhi",state:"Delhi",is_active:true},
    {id:"d684ab93-c5de-492f-8e2b-4ed399b97f55",name:"VIT Vellore",city:"Vellore",state:"Tamil Nadu",is_active:true}
  ];

  const colleges = RAW_COLLEGES.filter(c => c.is_active);

  const filteredColleges = colleges.filter(col => 
    col.name.toLowerCase().includes(collegeSearchQuery.toLowerCase())
  );

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    clearError();
    setValidationError(null);

    // Client-side validation
    if (!college) {
      setValidationError("Please select your college");
      return;
    }
    if (!email.toLowerCase().endsWith("@iiitd.ac.in")) {
      setValidationError("Registration is currently restricted to @iiitd.ac.in emails only");
      return;
    }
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

      {/* College Dropdown with Search */}
      <div className="relative" ref={dropdownRef}>
        <label className="block font-label text-[0.65rem] tracking-[0.2em] text-[#94a3b8] uppercase mb-2">
          College
        </label>
        <div 
          onClick={() => setIsCollegeDropdownOpen(!isCollegeDropdownOpen)}
          className="w-full bg-[#121212] border border-[#333333] focus-within:border-[#ccff00] focus-within:shadow-[0_0_0_2px_rgba(204,255,0,0.1)] rounded-xl px-4 py-3 min-h-[46px] flex items-center justify-between cursor-pointer transition-all"
        >
          {college ? (
            <span className="text-sm text-[#f5f6f8]">
              {colleges.find(c => c.id === college)?.name}
            </span>
          ) : (
            <span className="text-sm text-slate-500">Select your college…</span>
          )}
          <span className="material-symbols-outlined text-slate-500 text-lg">
            {isCollegeDropdownOpen ? "expand_less" : "expand_more"}
          </span>
        </div>

        {isCollegeDropdownOpen && (
          <div className="absolute z-50 w-full mt-2 bg-[#121212] border border-[#333333] rounded-xl shadow-2xl overflow-hidden">
            <div className="p-2 border-b border-[#333333]">
              <div className="relative">
                <span className="absolute left-3 top-[50%] -translate-y-[50%] material-symbols-outlined text-slate-500 text-sm">
                  search
                </span>
                <input
                  type="text"
                  placeholder="Search college..."
                  value={collegeSearchQuery}
                  onChange={(e) => setCollegeSearchQuery(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full bg-[#1a1a1a] border border-[#333333] focus:border-[#ccff00] rounded-lg pl-9 pr-3 py-2 text-sm text-[#f5f6f8] placeholder:text-slate-500 outline-none transition-all"
                  autoFocus
                />
              </div>
            </div>
            <div className="max-h-56 overflow-y-auto">
              {filteredColleges.length > 0 ? (
                filteredColleges.map((col) => (
                  <div
                    key={col.id}
                    onClick={() => {
                      setCollege(col.id);
                      setIsCollegeDropdownOpen(false);
                      setCollegeSearchQuery("");
                    }}
                    className={`px-4 py-3 text-sm cursor-pointer transition-colors ${
                      college === col.id 
                        ? "bg-[#ccff00]/10 text-[#ccff00]" 
                        : "text-[#f5f6f8] hover:bg-[#1a1a1a]"
                    }`}
                  >
                    {col.name}
                  </div>
                ))
              ) : (
                <div className="px-4 py-4 text-sm text-slate-500 text-center">
                  No colleges found
                </div>
              )}
            </div>
          </div>
        )}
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
