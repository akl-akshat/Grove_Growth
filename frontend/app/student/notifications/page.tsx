"use client";

import { useNotifications, useMarkNotificationRead, useMarkAllRead, useUnreadCount } from "@/hooks/useSupabase";
import { NotificationItem } from "@/types/api";
import { useState } from "react";

const ICON_MAP: Record<string, string> = {
  SUBMISSION_APPROVED: "task_alt",
  SUBMISSION_REJECTED: "error",
  REWARD_REQUEST: "redeem",
  SYSTEM: "update",
  BADGE_EARNED: "emoji_events",
  POINTS_AWARDED: "add_circle",
};

const ICON_COLORS: Record<string, string> = {
  task_alt: "bg-emerald-500/10 text-emerald-400",
  error: "bg-rose-500/10 text-rose-400",
  redeem: "bg-amber-500/10 text-amber-400",
  emoji_events: "bg-primary/10 text-primary",
  update: "bg-slate-500/10 text-slate-400",
  add_circle: "bg-sky-500/10 text-sky-400",
};

const TABS = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
];

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export default function StudentNotificationsPage() {
  const [activeTab, setActiveTab] = useState("all");
  const { data: notifications, isLoading } = useNotifications(50);
  const { data: unreadCount = 0 } = useUnreadCount();
  
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllRead();

  const filtered = (notifications ?? []).filter((n) => {
    if (activeTab === "all") return true;
    if (activeTab === "unread") return !n.is_read;
    return true;
  });

  return (
    <main className="p-6 lg:p-12 min-h-screen min-w-0">
      {/* ── HEADER ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8 text-white">
        <div>
          <span className="font-label uppercase tracking-[0.3em] text-primary text-xs mb-2 block">Inbox</span>
          <h1 className="font-headline text-4xl font-black tracking-tight flex items-center gap-3">
            Notifications
            {unreadCount > 0 && (
              <span className="bg-primary text-black text-xs font-black px-2.5 py-1 rounded-full">
                {unreadCount}
              </span>
            )}
          </h1>
        </div>
        {unreadCount > 0 && (
          <button
            onClick={() => markAllRead.mutate()}
            disabled={markAllRead.isPending}
            className="px-4 py-2 text-xs font-label font-bold uppercase tracking-widest border border-[#333333] rounded-xl text-slate-400 hover:text-primary hover:border-primary/30 transition-all disabled:opacity-50"
          >
            {markAllRead.isPending ? "Marking..." : "Mark All Read"}
          </button>
        )}
      </div>

      {/* ── FILTER TABS ── */}
      <div className="flex gap-2 overflow-x-auto pb-1 mb-8 border-b border-[#222222]">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`flex-shrink-0 px-4 py-2.5 pb-3 text-xs font-label font-bold uppercase tracking-widest transition-all border-b-2 -mb-px ${
              activeTab === tab.key
                ? "text-primary border-primary"
                : "text-slate-500 border-transparent hover:text-white"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── NOTIFICATION LIST ── */}
      <div className="max-w-2xl space-y-3">
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20 text-slate-600">
            <span className="material-symbols-outlined text-5xl block mb-3">notifications_off</span>
            <p className="font-label uppercase tracking-widest text-sm">No notifications here</p>
          </div>
        ) : (
          filtered.map((n: NotificationItem) => {
            const icon = ICON_MAP[n.type] || "notifications";
            const colorClass = ICON_COLORS[icon] || "bg-white/5 text-slate-400";
            
            return (
              <div
                key={n.id}
                onClick={() => !n.is_read && markRead.mutate(n.id)}
                className={`flex items-start gap-4 p-5 rounded-2xl border transition-all cursor-pointer ${
                  !n.is_read
                    ? "bg-primary/[0.03] border-primary/15 shadow-[0_0_15px_rgba(204,255,0,0.04)]"
                    : "bg-[#121212] border-[#222222] opacity-70"
                }`}
              >
                <div className={`flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center ${colorClass}`}>
                  <span className="material-symbols-outlined text-xl leading-none">{icon}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className={`font-bold text-sm ${!n.is_read ? "text-white" : "text-slate-300"}`}>{n.title}</p>
                    {!n.is_read && <div className="flex-shrink-0 w-2 h-2 rounded-full bg-primary mt-1.5" />}
                  </div>
                  <p className="text-slate-500 text-xs mt-0.5 leading-relaxed">{n.message}</p>
                  <p className="text-[10px] text-slate-600 font-label uppercase tracking-widest mt-2">{timeAgo(n.created_at)}</p>
                </div>
              </div>
            );
          })
        )}
      </div>
    </main>
  );
}
