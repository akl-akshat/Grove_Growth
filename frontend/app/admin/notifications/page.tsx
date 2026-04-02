"use client";

import { useState } from "react";
import {
  useNotifications,
  useUnreadCount,
  useMarkNotificationRead,
  useMarkAllRead,
  usePendingRedemptions,
  useProcessRedemption,
} from "@/hooks/useSupabase";
import type { NotificationItem, RedemptionRequest } from "@/types/api";

// ─── Filter tabs ───────────────────────────────────────────────

const FILTER_TABS = [
  { key: "all",      label: "All",        icon: "inbox" },
  { key: "unread",   label: "Unread",     icon: "mark_email_unread" },
  { key: "redemptions", label: "Rewards", icon: "redeem" },
  { key: "submissions", label: "Submissions", icon: "upload" },
  { key: "alerts",   label: "Alerts",     icon: "warning" },
  { key: "system",   label: "System",     icon: "settings" },
];

// ─── Icon / colour by notification type ───────────────────────

function getIconForType(type: string): { icon: string; color: string } {
  switch (type) {
    case "REWARD_REQUEST":    return { icon: "redeem",       color: "bg-amber-500/10 text-amber-400" };
    case "REWARD_REDEEMED":   return { icon: "redeem",       color: "bg-emerald-500/10 text-emerald-400" };
    case "SUBMISSION_APPROVED": return { icon: "task_alt",   color: "bg-emerald-500/10 text-emerald-400" };
    case "SUBMISSION_REJECTED": return { icon: "cancel",     color: "bg-rose-500/10 text-rose-400" };
    case "BADGE_EARNED":      return { icon: "emoji_events", color: "bg-primary/10 text-primary" };
    case "CAMPAIGN_LAUNCHED": return { icon: "campaign",     color: "bg-sky-500/10 text-sky-400" };
    case "POINTS_AWARDED":    return { icon: "workspace_premium", color: "bg-primary/10 text-primary" };
    case "SYSTEM":            return { icon: "update",       color: "bg-slate-500/10 text-slate-400" };
    default:                  return { icon: "notifications", color: "bg-slate-500/10 text-slate-400" };
  }
}

function filterCategory(type: string): string {
  if (type === "REWARD_REQUEST") return "redemptions";
  if (type.startsWith("SUBMISSION_")) return "submissions";
  if (type === "CAMPAIGN_LAUNCHED" || type === "TASK_DEADLINE") return "alerts";
  return "system";
}

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

// ─── Redemption Action Card ─────────────────────────────────────

function RedemptionActionCard({
  notification,
  redemption,
}: {
  notification: NotificationItem;
  redemption: RedemptionRequest | undefined;
}) {
  const processMutation = useProcessRedemption();
  const markRead = useMarkNotificationRead();
  const [done, setDone] = useState<"APPROVE" | "REJECT" | null>(null);
  const { icon, color } = getIconForType(notification.type);

  const handleAction = async (action: "APPROVE" | "REJECT") => {
    if (!redemption) return;
    try {
      await processMutation.mutateAsync({
        redemptionId: redemption.id,
        action,
      });
      setDone(action);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Action failed");
    }
  };

  const isAlreadyProcessed = redemption
    ? redemption.status !== "PENDING"
    : !redemption; // if no redemption found, it was processed by another admin and refreshed away

  const isActing = processMutation.isPending;

  return (
    <div
      className={`group flex items-start gap-4 p-5 rounded-2xl border transition-all duration-300 ${
        !notification.is_read
          ? "border-amber-500/20 bg-amber-500/[0.03] border-l-4 border-l-amber-400"
          : "border-[#222222] bg-[#121212] hover:border-[#333333] border-l-4 border-l-transparent"
      }`}
    >
      {/* Icon */}
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${color}`}>
        <span className="material-symbols-outlined text-xl">{icon}</span>
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-4 mb-1">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h4 className={`font-bold text-sm ${!notification.is_read ? "text-white" : "text-slate-300"}`}>
                {notification.title}
              </h4>
              {!notification.is_read && <span className="w-1.5 h-1.5 rounded-full bg-amber-400 flex-shrink-0" />}
            </div>
            <p className="text-sm text-slate-500 mt-0.5">{notification.message}</p>
          </div>
          <span className="font-label text-[0.6rem] text-slate-600 tracking-widest whitespace-nowrap flex-shrink-0">
            {timeAgo(notification.created_at)}
          </span>
        </div>

        {/* Redemption details */}
        {redemption && (
          <div className="mt-3 p-3 bg-[#1a1a1a] rounded-xl border border-[#2a2a2a] grid grid-cols-3 gap-3">
            <div>
              <p className="font-label text-[9px] uppercase tracking-widest text-slate-600 mb-0.5">Student</p>
              <p className="text-xs font-bold text-slate-200 truncate">{redemption.user.full_name}</p>
            </div>
            <div>
              <p className="font-label text-[9px] uppercase tracking-widest text-slate-600 mb-0.5">Reward</p>
              <p className="text-xs font-bold text-slate-200 truncate">{redemption.reward.name}</p>
            </div>
            <div>
              <p className="font-label text-[9px] uppercase tracking-widest text-slate-600 mb-0.5">Points</p>
              <p className="text-xs font-black text-primary">{redemption.points_spent.toLocaleString()} pts</p>
            </div>
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center gap-3 mt-3">
          {done ? (
            <span className={`text-xs font-bold px-3 py-1.5 rounded-lg ${
              done === "APPROVE"
                ? "bg-emerald-500/10 text-emerald-400 border border-emerald-500/20"
                : "bg-rose-500/10 text-rose-400 border border-rose-500/20"
            }`}>
              {done === "APPROVE" ? "✓ Approved" : "✗ Rejected"}
            </span>
          ) : isAlreadyProcessed ? (
            <span className="text-xs text-slate-600 font-label">Already processed</span>
          ) : (
            <>
              <button
                id={`approve-${notification.reference_id}`}
                onClick={() => handleAction("APPROVE")}
                disabled={isActing}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500/10 text-emerald-400 text-xs font-bold hover:bg-emerald-500/20 transition-colors border border-emerald-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isActing ? (
                  <span className="w-3 h-3 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin" />
                ) : (
                  <span className="material-symbols-outlined text-[14px]">check_circle</span>
                )}
                Approve
              </button>
              <button
                id={`reject-${notification.reference_id}`}
                onClick={() => handleAction("REJECT")}
                disabled={isActing}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-500/10 text-rose-400 text-xs font-bold hover:bg-rose-500/20 transition-colors border border-rose-500/20 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isActing ? (
                  <span className="w-3 h-3 border-2 border-rose-400 border-t-transparent rounded-full animate-spin" />
                ) : (
                  <span className="material-symbols-outlined text-[14px]">cancel</span>
                )}
                Reject
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Regular Notification Row ───────────────────────────────────

function NotificationRow({ notification }: { notification: NotificationItem }) {
  const markRead = useMarkNotificationRead();
  const { icon, color } = getIconForType(notification.type);

  return (
    <div
      className={`group flex items-start gap-4 p-5 rounded-2xl border transition-all duration-300 cursor-pointer ${
        !notification.is_read
          ? "border-primary/10 bg-primary/[0.03] border-l-4 border-l-primary"
          : "border-[#222222] bg-[#121212] hover:border-[#333333] border-l-4 border-l-transparent"
      }`}
      onClick={() => !notification.is_read && markRead.mutate(notification.id)}
    >
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${color}`}>
        <span className="material-symbols-outlined text-xl">{icon}</span>
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h4 className={`font-bold text-sm ${!notification.is_read ? "text-white" : "text-slate-300"}`}>
                {notification.title}
              </h4>
              {!notification.is_read && <span className="w-1.5 h-1.5 rounded-full bg-primary flex-shrink-0" />}
            </div>
            <p className="text-sm text-slate-500 mt-0.5 line-clamp-2">{notification.message}</p>
          </div>
          <span className="font-label text-[0.6rem] text-slate-600 tracking-widest whitespace-nowrap flex-shrink-0">
            {timeAgo(notification.created_at)}
          </span>
        </div>
      </div>
    </div>
  );
}

// ─── Page ────────────────────────────────────────────────────────

export default function AdminNotificationsPage() {
  const [activeFilter, setActiveFilter] = useState("all");

  const { data: notifications = [], isLoading } = useNotifications(50);
  const { data: unreadCount = 0 } = useUnreadCount();
  const { data: pendingRedemptions = [] } = usePendingRedemptions();
  const markAllRead = useMarkAllRead();

  // Build a map: redemption.id → RedemptionRequest for O(1) lookup
  const redemptionMap = new Map<string, RedemptionRequest>(
    pendingRedemptions.map((r) => [r.id, r])
  );

  const filtered = notifications.filter((n) => {
    if (activeFilter === "all")    return true;
    if (activeFilter === "unread") return !n.is_read;
    return filterCategory(n.type) === activeFilter;
  });

  return (
    <main className="min-h-screen min-w-0">
      {/* ═══ HEADER ═══ */}
      <header className="p-8 lg:p-12 pb-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-3xl lg:text-4xl font-extrabold text-white tracking-tight">Notifications</h2>
              {unreadCount > 0 && (
                <span className="px-2.5 py-0.5 rounded-full bg-primary text-black text-[10px] font-black">
                  {unreadCount}
                </span>
              )}
            </div>
            <p className="text-slate-400 mt-1 text-lg">
              Stay updated on submissions, reward requests, and system events.
            </p>
          </div>
          <button
            onClick={() => markAllRead.mutate()}
            disabled={markAllRead.isPending || unreadCount === 0}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#222222] text-slate-400 hover:text-white hover:border-[#333333] transition-all text-sm font-medium disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <span className="material-symbols-outlined text-[18px]">done_all</span>
            Mark All Read
          </button>
        </div>

        {/* ═══ FILTER TABS ═══ */}
        <div className="mt-8 flex items-center gap-1 border-b border-[#222222] overflow-x-auto hide-scrollbar">
          {FILTER_TABS.map((tab) => {
            const count =
              tab.key === "unread" ? unreadCount
              : tab.key === "redemptions" ? pendingRedemptions.length
              : 0;
            return (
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
                {count > 0 && (
                  <span className={`text-[0.55rem] px-1.5 py-0.5 rounded-full font-bold ${
                    tab.key === "redemptions"
                      ? "bg-amber-500/10 text-amber-400"
                      : "bg-primary/10 text-primary"
                  }`}>
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </header>

      {/* ═══ NOTIFICATION LIST ═══ */}
      <section className="px-8 lg:px-12 py-8">
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <div className="space-y-2">
            {filtered.map((n) =>
              n.type === "REWARD_REQUEST" ? (
                <RedemptionActionCard
                  key={n.id}
                  notification={n}
                  redemption={n.reference_id ? redemptionMap.get(n.reference_id) : undefined}
                />
              ) : (
                <NotificationRow key={n.id} notification={n} />
              )
            )}

            {filtered.length === 0 && (
              <div className="text-center py-20">
                <span className="material-symbols-outlined text-4xl text-slate-700 mb-3 block">
                  notifications_off
                </span>
                <p className="text-slate-500 font-label text-sm">No notifications in this category</p>
              </div>
            )}
          </div>
        )}
      </section>
    </main>
  );
}
