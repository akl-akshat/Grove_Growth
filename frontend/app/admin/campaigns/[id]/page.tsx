"use client";

import { use } from "react";
import Link from "next/link";
import { useCampaignById, useTasks } from "@/hooks/useSupabase";
import type { Task } from "@/types/api";

const STATUS_STYLES: Record<string, string> = {
  ACTIVE: "bg-primary/10 text-primary border-primary/20",
  DRAFT: "bg-orange-500/10 text-orange-500 border-orange-500/20",
  ENDED: "bg-white/5 text-slate-500 border-white/5",
  CLOSED: "bg-white/5 text-slate-500 border-white/5",
};

const SUB_ICONS: Record<string, string> = { FILE: "upload_file", URL: "link", FORM: "quiz" };

export default function CampaignDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: campaign, isLoading: cLoading, error } = useCampaignById(id);
  const { data: allTasks, isLoading: tLoading } = useTasks({ campaign_id: id });

  const tasks = allTasks ?? [];

  // Loading
  if (cLoading || tLoading) {
    return (
      <main className="p-6 lg:p-12 min-h-screen flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </main>
    );
  }

  // Error / not found
  if (error || !campaign) {
    return (
      <main className="p-6 lg:p-12 min-h-screen flex items-center justify-center">
        <div className="text-center">
          <span className="material-symbols-outlined text-4xl text-slate-600 mb-4 block">error</span>
          <p className="text-slate-400 text-lg">Campaign not found.</p>
          <Link href="/admin/campaigns" className="text-primary text-sm mt-4 block">← Back to Campaigns</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="p-6 lg:p-12 min-h-screen min-w-0">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-[#94a3b8] text-sm mb-8 font-label">
        <Link href="/admin/campaigns" className="hover:text-primary transition-colors">Campaigns</Link>
        <span className="material-symbols-outlined text-sm">chevron_right</span>
        <span className="text-[#f5f6f8]">{campaign.title}</span>
      </div>

      {/* Campaign Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 mb-10">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <h1 className="font-headline text-3xl lg:text-4xl font-black tracking-tight">{campaign.title}</h1>
            <span className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${STATUS_STYLES[campaign.status] ?? STATUS_STYLES.DRAFT}`}>
              {campaign.status}
            </span>
          </div>
          {campaign.brand_name && <p className="text-slate-400">{campaign.brand_name}</p>}
          {campaign.description && <p className="text-slate-500 mt-2 max-w-2xl">{campaign.description}</p>}
        </div>
        <Link
          href={`/admin/tasks/new?campaignId=${id}`}
          className="flex items-center gap-2 bg-primary text-black px-6 py-3 rounded-xl font-bold hover:brightness-110 transition-all shadow-[0_0_15px_rgba(204,255,0,0.2)] whitespace-nowrap flex-shrink-0"
        >
          <span className="material-symbols-outlined text-[20px]">add_circle</span>
          Add Task
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-10">
        {[
          { label: "Total Tasks", value: tasks.length, icon: "task" },
          { label: "Active", value: tasks.filter((t: Task) => t.status === "ACTIVE").length, icon: "play_circle" },
          { label: "Draft", value: tasks.filter((t: Task) => t.status === "DRAFT").length, icon: "edit_note" },
          { label: "Closed", value: tasks.filter((t: Task) => t.status === "CLOSED").length, icon: "lock" },
        ].map((s) => (
          <div key={s.label} className="bg-[#121212] border border-[#222222] rounded-2xl p-5">
            <div className="flex items-center gap-2 mb-2">
              <span className="material-symbols-outlined text-primary text-sm">{s.icon}</span>
              <span className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8]">{s.label}</span>
            </div>
            <p className="font-headline text-2xl font-black">{s.value}</p>
          </div>
        ))}
      </div>

      {/* Tasks List */}
      <div className="mb-6 flex items-center justify-between">
        <h3 className="font-label text-xs tracking-[0.2em] text-slate-500 uppercase font-bold">Tasks in this Campaign</h3>
        <span className="font-label text-[0.6rem] text-slate-600 tracking-widest">{tasks.length} TASKS</span>
      </div>

      {tasks.length === 0 ? (
        <div className="bg-[#121212] border border-[#222222] rounded-2xl p-12 text-center">
          <span className="material-symbols-outlined text-3xl text-slate-600 mb-3 block">playlist_add</span>
          <p className="text-slate-400">No tasks yet.</p>
          <Link href={`/admin/tasks/new?campaignId=${id}`} className="text-primary text-sm mt-2 inline-block hover:brightness-125">Add your first task →</Link>
        </div>
      ) : (
        <div className="space-y-3">
          {tasks.map((task: Task) => {
            const enrolled = task.enrollment_count ?? 0;
            const maxCap = task.max_capacity;
            return (
              <div key={task.id} className="bg-[#121212] border border-[#222222] rounded-2xl p-5 flex items-center gap-4 hover:border-[#333333] transition-all">
                <div className="size-10 rounded-xl bg-primary/5 border border-primary/20 flex items-center justify-center flex-shrink-0">
                  <span className="material-symbols-outlined text-primary text-sm">{SUB_ICONS[task.submission_type] ?? "help"}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-white truncate">{task.title}</p>
                  <p className="text-slate-500 text-xs truncate">{task.description ?? ""}</p>
                </div>
                <div className="hidden sm:flex items-center gap-6 flex-shrink-0">
                  <span className="text-primary font-bold text-sm">{task.points_reward} PTS + XP</span>
                  <span className="text-slate-400 text-xs">{maxCap ? `${enrolled}/${maxCap}` : "∞"}</span>
                  <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase border ${STATUS_STYLES[task.status] ?? STATUS_STYLES.DRAFT}`}>
                    {task.status}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
