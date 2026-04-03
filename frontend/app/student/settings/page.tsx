"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/lib/authStore";
import { useCurrentUser, useUpdateProfile, useUpdateEmail } from "@/hooks/useSupabase";

export default function StudentSettingsPage() {
  const router = useRouter();
  const { logout, isLoading } = useAuthStore();
  const { data: user } = useCurrentUser();
  
  const updateProfileMutation = useUpdateProfile();
  const updateEmailMutation = useUpdateEmail();

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState("");
  
  const [editingEmail, setEditingEmail] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [emailMsg, setEmailMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  async function handleLogout() {
    await logout();
    router.push("/login");
  }

  async function handleSaveName() {
    if (!nameInput.trim() || nameInput === user?.full_name) {
      setEditingName(false);
      return;
    }
    setErrorMsg("");
    try {
      await updateProfileMutation.mutateAsync({ full_name: nameInput });
      setEditingName(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to update name");
    }
  }

  async function handleSaveEmail() {
    if (!emailInput.trim() || emailInput === user?.email) {
      setEditingEmail(false);
      return;
    }
    setErrorMsg("");
    setEmailMsg("");
    try {
      await updateEmailMutation.mutateAsync(emailInput);
      setEmailMsg("A confirmation link has been sent to both your old and new email addresses.");
      setEditingEmail(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to update email");
    }
  }

  async function handleTogglePref(key: string) {
    const currentPrefs = user?.notification_preferences || {
      campaign_updates: true,
      task_deadlines: true,
      leaderboard_changes: false,
      new_reward_alerts: true,
    };
    const newPrefs = {
      ...currentPrefs,
      [key]: !currentPrefs[key],
    };
    setErrorMsg("");
    try {
      await updateProfileMutation.mutateAsync({ notification_preferences: newPrefs });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to update preferences");
    }
  }

  const prefs = user?.notification_preferences || {
    campaign_updates: true,
    task_deadlines: true,
    leaderboard_changes: false,
    new_reward_alerts: true,
  };

  return (
    <main className="p-6 lg:p-12 min-h-screen min-w-0">

      {/* ── HEADER ── */}
      <div className="mb-10">
        <span className="font-label uppercase tracking-[0.3em] text-primary text-xs mb-3 block">Account</span>
        <h1 className="font-headline text-4xl font-black tracking-tight mb-2">Settings</h1>
        <p className="text-slate-500 text-sm">Manage your account and preferences.</p>
        
        {errorMsg && (
          <div className="mt-4 p-4 bg-[#d53d18]/10 border border-[#d53d18]/50 text-[#d53d18] rounded text-sm font-medium">
            {errorMsg}
          </div>
        )}

        {emailMsg && !errorMsg && (
          <div className="mt-4 p-4 bg-primary/10 border border-primary text-primary rounded text-sm">
            {emailMsg}
          </div>
        )}
      </div>

      <div className="max-w-2xl space-y-6">

        {/* ── Profile Card ── */}
        <section className="bg-[#121212] border border-[#222222] rounded-2xl p-8">
          <h2 className="font-label text-xs uppercase tracking-[0.2em] text-slate-500 mb-6">Profile Information</h2>
          <div className="flex items-center gap-5 mb-8">
            <div className="w-16 h-16 rounded-full bg-primary/10 border-2 border-primary/30 flex items-center justify-center flex-shrink-0">
              <span className="material-symbols-outlined text-primary text-3xl leading-none">person</span>
            </div>
            <div>
              <p className="font-headline font-black text-xl">{user?.full_name ?? "Student"}</p>
              <p className="text-slate-500 text-sm mt-0.5">{user?.email ?? "—"}</p>
              <span className="mt-2 inline-block px-3 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-[10px] font-label font-bold uppercase tracking-widest">
                Campus Ambassador
              </span>
            </div>
          </div>

          <div className="space-y-3">
            {/* NAME ROW */}
            <div className="flex items-center justify-between py-3 border-t border-[#222222]">
              <div className="flex-1">
                <p className="font-label text-[10px] uppercase tracking-widest text-slate-500 mb-0.5">Name</p>
                {editingName ? (
                  <input
                    autoFocus
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    className="bg-transparent border-b border-primary text-sm font-medium focus:outline-none w-full max-w-xs"
                  />
                ) : (
                  <p className="text-sm font-medium">{user?.full_name ?? "—"}</p>
                )}
              </div>
              <div>
                {editingName ? (
                  <div className="flex gap-3">
                    <button onClick={() => setEditingName(false)} className="text-xs text-slate-500 uppercase font-label">Cancel</button>
                    <button onClick={handleSaveName} disabled={updateProfileMutation.isPending} className="text-xs text-primary uppercase font-label">Save</button>
                  </div>
                ) : (
                  <button onClick={() => { setNameInput(user?.full_name || ""); setEditingName(true); }} className="text-xs text-primary font-label uppercase tracking-widest hover:brightness-125 transition-all">
                    Edit
                  </button>
                )}
              </div>
            </div>

            {/* EMAIL ROW */}
            <div className="flex items-center justify-between py-3 border-t border-[#222222]">
              <div className="flex-1">
                <p className="font-label text-[10px] uppercase tracking-widest text-slate-500 mb-0.5">Email</p>
                {editingEmail ? (
                  <input
                    autoFocus
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    className="bg-transparent border-b border-primary text-sm font-medium focus:outline-none w-full max-w-xs"
                  />
                ) : (
                  <p className="text-sm font-medium">{user?.email ?? "—"}</p>
                )}
              </div>
              <div>
                {editingEmail ? (
                  <div className="flex gap-3">
                    <button onClick={() => setEditingEmail(false)} className="text-xs text-slate-500 uppercase font-label">Cancel</button>
                    <button onClick={handleSaveEmail} disabled={updateEmailMutation.isPending} className="text-xs text-primary uppercase font-label">Save</button>
                  </div>
                ) : (
                  <button onClick={() => { setEmailInput(user?.email || ""); setEditingEmail(true); }} className="text-xs text-primary font-label uppercase tracking-widest hover:brightness-125 transition-all">
                    Edit
                  </button>
                )}
              </div>
            </div>

            {/* USER ID ROW */}
            <div className="flex items-center justify-between py-3 border-t border-[#222222]">
              <div>
                <p className="font-label text-[10px] uppercase tracking-widest text-slate-500 mb-0.5">User ID</p>
                <p className="text-sm font-medium font-mono text-slate-400">{user?.id ?? "—"}</p>
              </div>
            </div>
          </div>
        </section>

        {/* ── Preferences ── */}
        <section className="bg-[#121212] border border-[#222222] rounded-2xl p-8">
          <h2 className="font-label text-xs uppercase tracking-[0.2em] text-slate-500 mb-6">Notifications</h2>
          <div className="space-y-3">
            {[
              { key: "campaign_updates", label: "Campaign updates" },
              { key: "task_deadlines", label: "Task deadlines" },
              { key: "leaderboard_changes", label: "Leaderboard changes" },
              { key: "new_reward_alerts", label: "New reward alerts" },
            ].map((pref) => {
              const isOn = !!prefs[pref.key];
              return (
                <div key={pref.key} className="flex items-center justify-between py-3 border-t border-[#222222]">
                  <p className="text-sm font-medium">{pref.label}</p>
                  <button
                    onClick={() => handleTogglePref(pref.key)}
                    disabled={updateProfileMutation.isPending}
                    className={`w-10 h-5 rounded-full flex items-center px-0.5 cursor-pointer transition-colors ${isOn ? "bg-primary" : "bg-[#333333]"} disabled:opacity-50`}
                  >
                    <div className={`w-4 h-4 rounded-full bg-black transition-transform ${isOn ? "translate-x-5" : "translate-x-0"}`} />
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* ── Danger Zone / Logout ── */}
        <section className="bg-[#121212] border border-[#3a1a1a] rounded-2xl p-8">
          <h2 className="font-label text-xs uppercase tracking-[0.2em] text-[#d53d18]/70 mb-4">Danger Zone</h2>
          
          <div className="flex items-center justify-between pb-6 border-b border-[#222222] mb-6">
            <div>
              <p className="font-medium text-sm text-white">Sign out of your account</p>
              <p className="text-slate-500 text-xs mt-0.5">You will be redirected to the login page.</p>
            </div>
            <button
              onClick={handleLogout}
              disabled={isLoading}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/5 border border-white/10 text-white text-sm font-bold font-label uppercase tracking-wider hover:bg-white/10 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span className="material-symbols-outlined text-base leading-none">logout</span>
              {isLoading ? "Signing out..." : "Sign Out"}
            </button>
          </div>

          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-sm text-[#d53d18]">Delete your account</p>
              <p className="text-slate-500 text-xs mt-0.5 max-w-sm">
                Permanently delete your account, stats, and submissions. This action cannot be undone.
              </p>
            </div>
            <button
              onClick={async () => {
                const confirmed = window.confirm(
                  "Are you absolutely sure you want to delete your account? All progress, badges, and submissions will be permanently wiped."
                );
                if (confirmed) {
                  try {
                    await useAuthStore.getState().deleteAccount();
                    router.push("/login");
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : "Failed to delete account");
                  }
                }
              }}
              disabled={isLoading}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#d53d18]/10 border border-[#d53d18]/30 text-[#d53d18] text-sm font-bold font-label uppercase tracking-wider hover:bg-[#d53d18]/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span className="material-symbols-outlined text-base leading-none">delete</span>
              Delete Account
            </button>
          </div>
        </section>
      </div>
    </main>
  );
}
