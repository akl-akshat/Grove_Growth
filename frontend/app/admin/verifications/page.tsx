"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { getUsers, updateUserVerification } from "@/lib/api/queries";
import { supabase } from "@/lib/supabase";

const STATUS_TABS = [
  { key: "all", label: "All" },
  { key: "PENDING", label: "Pending" },
  { key: "VERIFIED", label: "Verified" },
  { key: "REJECTED", label: "Rejected" },
];

const STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-amber-500/10 text-amber-500 border-amber-500/20",
  VERIFIED: "bg-primary/10 text-primary border-primary/20",
  REJECTED: "bg-[#d53d18]/10 text-[#d53d18] border-[#d53d18]/20",
};

export default function AdminVerificationsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState("all");
  const [search, setSearch] = useState("");

  const { data: users, isLoading } = useQuery({
    queryKey: ["admin_users", "STUDENT"],
    queryFn: () => getUsers({ role: "STUDENT" }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ userId, status }: { userId: string; status: "VERIFIED" | "REJECTED" }) =>
      updateUserVerification(userId, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin_users"] });
    },
    onError: (err) => {
      alert(`Update failed: ${err.message}`);
    }
  });

  const getDocUrl = (url: string | null | undefined) => {
    if (!url) return null;
    if (url.startsWith("http")) return url;
    // Fallback if it's a supabase storage path
    const { data } = supabase.storage.from("verifications").getPublicUrl(url);
    return data.publicUrl;
  };

  const filtered = (users || []).filter((u) => {
    const matchesTab = activeTab === "all" || u.verification_status === activeTab;
    const matchesSearch =
      u.full_name?.toLowerCase().includes(search.toLowerCase()) ||
      u.email?.toLowerCase().includes(search.toLowerCase()) ||
      (u.college as any)?.name?.toLowerCase().includes(search.toLowerCase());
    return matchesTab && matchesSearch;
  });

  const pendingCount = (users || []).filter((u) => u.verification_status === "PENDING").length;

  return (
    <main className="min-h-screen min-w-0">
      {/* ═══ HEADER ═══ */}
      <header className="p-8 lg:p-12 pb-0">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-3xl lg:text-4xl font-extrabold text-white tracking-tight">Verifications</h2>
              {pendingCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/10 text-amber-500 text-[10px] font-black border border-amber-500/20">
                  {pendingCount} pending
                </span>
              )}
            </div>
            <p className="text-slate-400 mt-1 text-lg">Review and verify student identities and college documents.</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative group">
              <span className="material-symbols-outlined absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 group-focus-within:text-primary transition-colors">
                search
              </span>
              <input
                className="bg-[#141414] border border-white/5 text-sm rounded-xl pl-12 pr-6 py-3 w-full sm:w-64 focus:ring-1 focus:ring-primary focus:border-primary transition-all text-slate-200 placeholder:text-slate-500 outline-none"
                placeholder="Search students..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* ═══ STATUS TABS ═══ */}
        <div className="mt-8 flex items-center gap-1 border-b border-[#222222]">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`font-label text-xs tracking-widest uppercase px-5 py-3 border-b-2 transition-all ${
                activeTab === tab.key
                  ? "text-primary border-primary font-bold"
                  : "text-slate-500 border-transparent hover:text-white hover:border-[#333333]"
              }`}
            >
              {tab.label}
              {tab.key !== "all" && users && (
                <span className="ml-2 text-[0.6rem] text-slate-600">
                  {users.filter((u) => u.verification_status === tab.key).length}
                </span>
              )}
            </button>
          ))}
        </div>
      </header>

      {/* ═══ USER LIST ═══ */}
      <section className="p-8 lg:px-12">
        {isLoading ? (
          <div className="flex justify-center items-center py-20">
            <span className="material-symbols-outlined animate-spin text-4xl text-primary">progress_activity</span>
          </div>
        ) : (
          <>
            <div className="space-y-3">
              {filtered.map((user) => {
                const docUrl = getDocUrl(user.verification_doc_url);
                return (
                  <div
                    key={user.id}
                    className={`group flex items-center justify-between p-5 rounded-2xl border transition-all duration-300 border-l-4 ${
                      user.verification_status === "PENDING"
                        ? "border-[#222222] bg-[#121212] hover:border-[#333333] border-l-amber-500"
                        : user.verification_status === "VERIFIED"
                        ? "border-[#222222] bg-[#121212] hover:border-[#333333] border-l-primary"
                        : "border-[#222222] bg-[#121212] hover:border-[#333333] border-l-[#d53d18]"
                    }`}
                  >
                    <div className="flex items-center gap-4 flex-1 min-w-0">
                      {/* Avatar */}
                      <div className="w-10 h-10 rounded-full bg-[#1a1a1a] border border-[#222222] flex items-center justify-center flex-shrink-0 overflow-hidden">
                        {user.avatar_url ? (
                          <img src={user.avatar_url} alt={user.full_name} className="w-full h-full object-cover" />
                        ) : (
                          <span className="material-symbols-outlined text-slate-400">person</span>
                        )}
                      </div>

                      {/* Content */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-3 flex-wrap">
                          <h4 className="font-bold text-sm text-white group-hover:text-primary transition-colors">
                            {user.full_name}
                          </h4>
                          <span className="font-label text-[0.6rem] text-slate-600 tracking-widest uppercase truncate max-w-[150px]">
                            {(user.college as any)?.name || "Unknown College"}
                          </span>
                        </div>
                        <p className="text-sm text-slate-500 mt-0.5 truncate">{user.email}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 flex-shrink-0">
                      {/* Document Link */}
                      {docUrl ? (
                        <a
                          href={docUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1 text-xs text-primary hover:underline hover:brightness-110"
                        >
                          <span className="material-symbols-outlined text-[16px]">description</span>
                          <span className="hidden sm:inline">View ID</span>
                        </a>
                      ) : (
                        <span className="text-[0.6rem] text-slate-600 uppercase font-bold tracking-widest">
                          No Document
                        </span>
                      )}

                      {/* Status pill */}
                      <span
                        className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase border whitespace-nowrap ${
                          STATUS_STYLES[user.verification_status] || "bg-slate-800 text-slate-400 border-slate-700"
                        }`}
                      >
                        {user.verification_status}
                      </span>

                      {/* Actions for pending */}
                      {user.verification_status === "PENDING" && (
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => updateMutation.mutate({ userId: user.id, status: "VERIFIED" })}
                            disabled={updateMutation.isPending}
                            className="w-8 h-8 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary flex items-center justify-center transition-colors disabled:opacity-50"
                            title="Verify"
                          >
                            <span className="material-symbols-outlined text-[18px]">check</span>
                          </button>
                          <button
                            onClick={() => updateMutation.mutate({ userId: user.id, status: "REJECTED" })}
                            disabled={updateMutation.isPending}
                            className="w-8 h-8 rounded-lg bg-[#1a1a1a] hover:bg-[#222222] text-slate-400 flex items-center justify-center transition-colors disabled:opacity-50"
                            title="Reject"
                          >
                            <span className="material-symbols-outlined text-[18px]">close</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {filtered.length === 0 && (
              <div className="text-center py-20">
                <span className="material-symbols-outlined text-4xl text-slate-700 mb-3 block">assignment_ind</span>
                <p className="text-slate-500 font-label text-sm tracking-widest">No students found.</p>
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}
