"use client";

import { useState } from "react";

const MOCK_NOTIFICATIONS = [
  { id: 1, icon: "task_alt", title: "Task Approved", desc: "Your 'Unboxing Reel' submission was approved!", time: "2 min ago", category: "submissions", unread: true },
  { id: 2, icon: "emoji_events", title: "New Rank!", desc: "You climbed to Rank #42 on the leaderboard.", time: "1 hour ago", category: "system", unread: true },
  { id: 3, icon: "redeem", title: "Reward Unlocked", desc: "You have enough coins to redeem the Amazon Voucher.", time: "3 hours ago", category: "rewards", unread: true },
  { id: 4, icon: "campaign", title: "New Campaign Available", desc: "Green Future 2026 just launched. Check out the tasks!", time: "5 hours ago", category: "campaigns", unread: false },
  { id: 5, icon: "warning", title: "Deadline Approaching", desc: "Summer Referral Blast ends in 3 days. Submit your tasks.", time: "Yesterday", category: "campaigns", unread: false },
  { id: 6, icon: "update", title: "Platform Update", desc: "New leaderboard filters are now available.", time: "2 days ago", category: "system", unread: false },
];

const ICON_COLORS: Record<string, string> = {
  task_alt: "bg-emerald-500/10 text-emerald-400",
  emoji_events: "bg-primary/10 text-primary",
  redeem: "bg-amber-500/10 text-amber-400",
  campaign: "bg-sky-500/10 text-sky-400",
  warning: "bg-rose-500/10 text-rose-400",
  update: "bg-slate-500/10 text-slate-400",
};

const TABS = [
  { key: "all", label: "All" },
  { key: "unread", label: "Unread" },
  { key: "campaigns", label: "Campaigns" },
  { key: "submissions", label: "Submissions" },
  { key: "rewards", label: "Rewards" },
];

export default function StudentNotificationsPage() {
  const [activeTab, setActiveTab] = useState("all");
  const [notifs, setNotifs] = useState(MOCK_NOTIFICATIONS);

  const filtered = notifs.filter((n) => {
    if (activeTab === "all") return true;
    if (activeTab === "unread") return n.unread;
    return n.category === activeTab;
  });

  const unreadCount = notifs.filter((n) => n.unread).length;

  function markAllRead() {
    setNotifs((prev) => prev.map((n) => ({ ...n, unread: false })));
  }

  return (
    <main className="p-6 lg:p-12 min-h-screen min-w-0">

      {/* ── HEADER ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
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
            onClick={markAllRead}
            className="px-4 py-2 text-xs font-label font-bold uppercase tracking-widest border border-[#333333] rounded-xl text-slate-400 hover:text-primary hover:border-primary/30 transition-all"
          >
            Mark All Read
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
        {filtered.length === 0 ? (
          <div className="text-center py-20 text-slate-600">
            <span className="material-symbols-outlined text-5xl block mb-3">notifications_off</span>
            <p className="font-label uppercase tracking-widest text-sm">No notifications here</p>
          </div>
        ) : (
          filtered.map((n) => (
            <div
              key={n.id}
              className={`flex items-start gap-4 p-5 rounded-2xl border transition-all ${
                n.unread
                  ? "bg-primary/[0.03] border-primary/15 shadow-[0_0_15px_rgba(204,255,0,0.04)]"
                  : "bg-[#121212] border-[#222222]"
              }`}
            >
              <div className={`flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center ${ICON_COLORS[n.icon] ?? "bg-white/5 text-slate-400"}`}>
                <span className="material-symbols-outlined text-xl leading-none">{n.icon}</span>
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <p className={`font-bold text-sm ${n.unread ? "text-white" : "text-slate-300"}`}>{n.title}</p>
                  {n.unread && <div className="flex-shrink-0 w-2 h-2 rounded-full bg-primary mt-1.5" />}
                </div>
                <p className="text-slate-500 text-xs mt-0.5 leading-relaxed">{n.desc}</p>
                <p className="text-[10px] text-slate-600 font-label uppercase tracking-widest mt-2">{n.time}</p>
              </div>
            </div>
          ))
        )}
      </div>
    </main>
  );
}
