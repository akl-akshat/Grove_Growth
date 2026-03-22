"use client";

import { useState } from "react";

/* ─── MOCK DATA ── */
const NOTIFICATIONS = [
  { id: 1, icon: "upload", title: "New Submission Received", desc: "Arjun Mehta submitted 'Unboxing Reel' for Summer Referral Blast", time: "2 min ago", category: "submissions", unread: true, actionable: true, actionLabel: "Review" },
  { id: 2, icon: "warning", title: "Campaign Expiring", desc: "Winter Fest Promotion ends in 3 days. 6 tasks still pending.", time: "15 min ago", category: "alerts", unread: true, actionable: true, actionLabel: "View" },
  { id: 3, icon: "person_add", title: "New Registration", desc: "Sara Khan from DTU registered as a campus ambassador", time: "1 hour ago", category: "system", unread: true, actionable: false },
  { id: 4, icon: "inventory_2", title: "Low Stock Alert", desc: "Amazon Voucher stock is critically low (3 remaining)", time: "2 hours ago", category: "alerts", unread: false, actionable: true, actionLabel: "Restock" },
  { id: 5, icon: "task_alt", title: "Task Auto-Approved", desc: "Trustpilot Review by Priya Verma was auto-approved (matched criteria)", time: "3 hours ago", category: "submissions", unread: false, actionable: false },
  { id: 6, icon: "update", title: "System Update", desc: "Platform analytics module updated to v2.4. New engagement metrics available.", time: "5 hours ago", category: "system", unread: false, actionable: false },
  { id: 7, icon: "emoji_events", title: "Milestone Reached", desc: "100 ambassadors milestone reached in Delhi NCR region", time: "6 hours ago", category: "system", unread: false, actionable: false },
  { id: 8, icon: "upload", title: "Bulk Submissions", desc: "12 new submissions pending review for Campus Ambassador V2", time: "8 hours ago", category: "submissions", unread: false, actionable: true, actionLabel: "Review All" },
];

const FILTER_TABS = [
  { key: "all", label: "All", icon: "inbox" },
  { key: "unread", label: "Unread", icon: "mark_email_unread" },
  { key: "submissions", label: "Submissions", icon: "upload" },
  { key: "alerts", label: "Alerts", icon: "warning" },
  { key: "system", label: "System", icon: "settings" },
];

const ICON_COLORS: Record<string, string> = {
  upload: "bg-sky-500/10 text-sky-400",
  warning: "bg-[#d53d18]/10 text-[#d53d18]",
  person_add: "bg-primary/10 text-primary",
  inventory_2: "bg-amber-500/10 text-amber-500",
  task_alt: "bg-emerald-500/10 text-emerald-500",
  update: "bg-slate-500/10 text-slate-400",
  emoji_events: "bg-primary/10 text-primary",
};

export default function AdminNotificationsPage() {
  const [activeFilter, setActiveFilter] = useState("all");

  const filtered = NOTIFICATIONS.filter(n => {
    if (activeFilter === "all") return true;
    if (activeFilter === "unread") return n.unread;
    return n.category === activeFilter;
  });

  const unreadCount = NOTIFICATIONS.filter(n => n.unread).length;

  return (
    <main className="min-h-screen min-w-0">
      {/* ═══ HEADER ═══ */}
      <header className="p-8 lg:p-12 pb-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-3xl lg:text-4xl font-extrabold text-white tracking-tight">Notifications</h2>
              {unreadCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-primary text-black text-[10px] font-black">{unreadCount}</span>
              )}
            </div>
            <p className="text-slate-400 mt-1 text-lg">Stay updated on submissions, alerts, and system events.</p>
          </div>
          <button className="flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#222222] text-slate-400 hover:text-white hover:border-[#333333] transition-all text-sm font-medium">
            <span className="material-symbols-outlined text-[18px]">done_all</span>
            Mark All Read
          </button>
        </div>

        {/* ═══ FILTER TABS ═══ */}
        <div className="mt-8 flex items-center gap-1 border-b border-[#222222] overflow-x-auto hide-scrollbar">
          {FILTER_TABS.map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveFilter(tab.key)}
              className={`flex items-center gap-2 font-label text-xs tracking-widest uppercase px-5 py-3 border-b-2 transition-all whitespace-nowrap ${
                activeFilter === tab.key
                  ? "text-primary border-primary font-bold"
                  : "text-slate-500 border-transparent hover:text-white hover:border-[#333333]"
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">{tab.icon}</span>
              {tab.label}
              {tab.key === "unread" && unreadCount > 0 && (
                <span className="text-[0.55rem] bg-primary/10 text-primary px-1.5 py-0.5 rounded-full font-bold">{unreadCount}</span>
              )}
            </button>
          ))}
        </div>
      </header>

      {/* ═══ NOTIFICATION LIST ═══ */}
      <section className="px-8 lg:px-12 py-8">
        <div className="space-y-2">
          {filtered.map(n => (
            <div
              key={n.id}
              className={`group flex items-start gap-4 p-5 rounded-2xl border transition-all duration-300 ${
                n.unread
                  ? "border-primary/10 bg-primary/[0.03] border-l-4 border-l-primary"
                  : "border-[#222222] bg-[#121212] hover:border-[#333333] border-l-4 border-l-transparent"
              }`}
            >
              {/* Icon */}
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${ICON_COLORS[n.icon] || "bg-slate-500/10 text-slate-400"}`}>
                <span className="material-symbols-outlined text-xl">{n.icon}</span>
              </div>

              {/* Content */}
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className={`font-bold text-sm ${n.unread ? "text-white" : "text-slate-300"}`}>{n.title}</h4>
                      {n.unread && <span className="w-1.5 h-1.5 rounded-full bg-primary flex-shrink-0" />}
                    </div>
                    <p className="text-sm text-slate-500 mt-0.5 line-clamp-2">{n.desc}</p>
                  </div>
                  <span className="font-label text-[0.6rem] text-slate-600 tracking-widest whitespace-nowrap flex-shrink-0">{n.time}</span>
                </div>

                {/* Actions */}
                {n.actionable && (
                  <div className="flex items-center gap-3 mt-3">
                    <button className="px-4 py-1.5 rounded-lg bg-primary/10 text-primary text-xs font-bold hover:bg-primary/20 transition-colors border border-primary/20">
                      {n.actionLabel}
                    </button>
                    <button className="px-4 py-1.5 rounded-lg bg-[#1a1a1a] text-slate-400 text-xs font-medium hover:bg-[#222222] transition-colors border border-[#222222]">
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {filtered.length === 0 && (
          <div className="text-center py-20">
            <span className="material-symbols-outlined text-4xl text-slate-700 mb-3 block">notifications_off</span>
            <p className="text-slate-500 font-label text-sm">No notifications in this category</p>
          </div>
        )}
      </section>
    </main>
  );
}
