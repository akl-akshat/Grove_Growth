"use client";

import { useState } from "react";
import {
  useCommunityCategories,
  useCreateChannel,
  useUpdateChannel,
  useDeleteChannel,
} from "@/hooks/useSupabase";
import type { CommunityCategory, CommunityChannel } from "@/types/api";

// ─── Constants ────────────────────────────────────────────────────────────────

const MATERIAL_ICONS = [
  "forum", "chat", "groups", "school", "local_fire_department",
  "emoji_events", "sports_esports", "music_note", "book", "code",
  "science", "business_center", "volunteer_activism", "campaign",
  "lightbulb", "diversity_3", "handshake", "trending_up", "star",
  "workspace_premium",
];

const CATEGORY_COLORS = [
  "#ccff00", "#38bdf8", "#c084fc", "#fbbf24", "#f87171",
  "#34d399", "#fb923c", "#a78bfa", "#f472b6", "#67e8f9",
];

// ─── Channel Form Modal ────────────────────────────────────────────────────────

interface ChannelFormValues {
  title: string;
  description: string;
  icon: string;
  is_pinned: boolean;
  post_permission: "all" | "admin_only" | "enrolled_only";
  category_id: string;
}

const EMPTY_CHANNEL_FORM: ChannelFormValues = {
  title: "",
  description: "",
  icon: "forum",
  is_pinned: false,
  post_permission: "all",
  category_id: "",
};

// Auto-generate a slug from a title
function toSlug(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

function ChannelModal({
  mode,
  initial,
  categories,
  defaultCategoryId,
  onClose,
}: {
  mode: "add" | "edit";
  initial?: CommunityChannel;
  categories: CommunityCategory[];
  defaultCategoryId?: string;
  onClose: () => void;
}) {
  const [form, setForm] = useState<ChannelFormValues>(
    initial
      ? {
          title: initial.title,
          description: initial.description ?? "",
          icon: initial.icon ?? "forum",
          is_pinned: initial.is_pinned ?? false,
          post_permission: initial.post_permission ?? "all",
          category_id: initial.category_id,
        }
      : { ...EMPTY_CHANNEL_FORM, category_id: defaultCategoryId ?? (categories[0]?.id ?? "") }
  );
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const createChannel = useCreateChannel();
  const updateChannel = useUpdateChannel();
  const isLoading = createChannel.isPending || updateChannel.isPending;

  const set = (field: keyof ChannelFormValues, value: string | boolean) =>
    setForm((f) => ({ ...f, [field]: value }));

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) { setError("Title is required."); return; }
    if (!form.category_id) { setError("Please select a category."); return; }
    setError(null);
    try {
      if (mode === "add") {
        await createChannel.mutateAsync({
          title: form.title.trim(),
          slug: toSlug(form.title.trim()),
          description: form.description.trim() || undefined,
          icon: form.icon,
          is_pinned: form.is_pinned,
          post_permission: form.post_permission,
          category_id: form.category_id,
        });
      } else if (initial) {
        await updateChannel.mutateAsync({
          id: initial.id,
          updates: {
            title: form.title.trim(),
            slug: toSlug(form.title.trim()),
            description: form.description.trim() || undefined,
            icon: form.icon,
            is_pinned: form.is_pinned,
            post_permission: form.post_permission,
            category_id: form.category_id,
          },
        });
      }
      setSuccess(true);
      setTimeout(() => onClose(), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed. Try again.");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-md bg-[#111111] border border-[#2a2a2a] rounded-3xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-8 py-6 border-b border-[#222222]">
          <div>
            <h3 className="font-headline text-xl font-black">
              {mode === "add" ? "New Channel" : "Edit Channel"}
            </h3>
            <p className="text-slate-500 text-sm mt-0.5">
              {mode === "add" ? "Create a new discussion channel." : "Update this channel."}
            </p>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg bg-[#1a1a1a] flex items-center justify-center text-slate-400 hover:text-white transition-colors">
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        {success && (
          <div className="mx-8 mt-4 flex items-center gap-2 px-4 py-3 rounded-xl bg-primary/10 border border-primary/20 text-primary text-sm font-medium">
            <span className="material-symbols-outlined text-base">check_circle</span>
            Channel {mode === "add" ? "created" : "updated"} successfully!
          </div>
        )}
        {error && (
          <div className="mx-8 mt-4 flex items-center gap-2 px-4 py-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-400 text-sm">
            <span className="material-symbols-outlined text-base">error</span>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="px-8 py-6 space-y-5 overflow-y-auto max-h-[70vh]">
          {/* Title */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Channel Name *</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              placeholder="e.g. Study Groups"
              className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
            />
          </div>

          {/* Description */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              placeholder="What is this channel for?"
              className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-3 text-sm text-white placeholder:text-slate-600 outline-none resize-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
            />
          </div>

          {/* Category */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Category *</label>
            <select
              value={form.category_id}
              onChange={(e) => set("category_id", e.target.value)}
              className="w-full bg-[#0d0d0d] border border-[#2a2a2a] rounded-xl px-4 py-3 text-sm text-white outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all"
            >
              <option value="">Select a category...</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>{cat.name}</option>
              ))}
            </select>
          </div>

          {/* Icon Picker */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Icon</label>
            <div className="grid grid-cols-10 gap-2">
              {MATERIAL_ICONS.map((icon) => (
                <button
                  key={icon}
                  type="button"
                  onClick={() => set("icon", icon)}
                  title={icon}
                  className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${
                    form.icon === icon
                      ? "bg-primary text-black"
                      : "bg-[#1a1a1a] text-slate-400 hover:text-white hover:bg-[#2a2a2a]"
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]">{icon}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Toggles */}
          <div className="space-y-3">
            <div className="flex items-center justify-between p-4 bg-[#0d0d0d] rounded-xl border border-[#222222]">
              <div>
                <p className="text-sm font-bold text-slate-200">Pinned</p>
                <p className="text-xs text-slate-600">Show this channel at the top of the sidebar</p>
              </div>
              <button
                type="button"
                onClick={() => set("is_pinned", !form.is_pinned)}
                className={`relative w-12 h-6 rounded-full transition-colors ${form.is_pinned ? "bg-primary" : "bg-[#333333]"}`}
              >
                <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${form.is_pinned ? "left-6" : "left-0.5"}`} />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-widest text-slate-400 mb-2">Post Permission</label>
              <div className="grid grid-cols-3 gap-2">
                {(["all", "enrolled_only", "admin_only"] as const).map((perm) => (
                  <button
                    key={perm}
                    type="button"
                    onClick={() => set("post_permission", perm)}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold transition-all ${
                      form.post_permission === perm
                        ? "border-primary/60 bg-primary/10 text-primary"
                        : "border-[#2a2a2a] bg-[#0d0d0d] text-slate-400 hover:border-[#444]"
                    }`}
                  >
                    {perm === "all" ? "Everyone" : perm === "enrolled_only" ? "Enrolled" : "Admin Only"}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-2 border-t border-[#222222]">
            <button
              type="submit"
              disabled={isLoading || success}
              className="flex-1 flex items-center justify-center gap-2 bg-primary text-black font-bold px-6 py-3 rounded-xl hover:brightness-110 transition-all disabled:opacity-60"
            >
              {isLoading
                ? <span className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                : <span className="material-symbols-outlined text-[18px]">{mode === "add" ? "add_circle" : "save"}</span>
              }
              {isLoading ? "Saving…" : mode === "add" ? "Create Channel" : "Save Changes"}
            </button>
            <button type="button" onClick={onClose} className="px-6 py-3 rounded-xl border border-[#2a2a2a] text-slate-400 hover:text-white font-medium text-sm transition-all">
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Delete Confirmation Modal ─────────────────────────────────────────────────

function DeleteChannelModal({ channel, onClose }: { channel: CommunityChannel; onClose: () => void }) {
  const deleteChannel = useDeleteChannel();

  async function handleDelete() {
    try {
      await deleteChannel.mutateAsync(channel.id);
      onClose();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to delete channel.");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-sm bg-[#111111] border border-rose-500/20 rounded-2xl p-8 shadow-2xl">
        <div className="w-12 h-12 rounded-xl bg-rose-500/10 flex items-center justify-center mb-4">
          <span className="material-symbols-outlined text-rose-400 text-2xl">delete_forever</span>
        </div>
        <h3 className="font-headline text-xl font-black mb-2">Delete Channel?</h3>
        <p className="text-slate-400 text-sm mb-1">
          You are about to permanently delete the <strong className="text-white">{channel.title}</strong> channel.
        </p>
        <p className="text-rose-400/70 text-xs mb-6">
          All posts in this channel will become orphaned (they will still exist, but lose their channel association).
        </p>
        <div className="flex gap-3">
          <button
            onClick={handleDelete}
            disabled={deleteChannel.isPending}
            className="flex-1 flex items-center justify-center gap-2 bg-rose-500 text-white font-bold px-5 py-3 rounded-xl hover:brightness-110 transition-all disabled:opacity-60"
          >
            {deleteChannel.isPending
              ? <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              : <span className="material-symbols-outlined text-[18px]">delete_forever</span>
            }
            {deleteChannel.isPending ? "Deleting…" : "Delete"}
          </button>
          <button onClick={onClose} className="px-5 py-3 rounded-xl border border-[#2a2a2a] text-slate-400 hover:text-white font-medium text-sm transition-all">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Channel Card ─────────────────────────────────────────────────────────────

function ChannelCard({
  channel,
  onEdit,
  onDelete,
}: {
  channel: CommunityChannel;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const updateChannel = useUpdateChannel();

  async function togglePin() {
    await updateChannel.mutateAsync({
      id: channel.id,
      updates: { is_pinned: !channel.is_pinned },
    });
  }

  return (
    <div className={`bg-[#0d0d0d] border rounded-2xl p-4 flex items-center justify-between gap-4 transition-all ${channel.is_pinned ? "border-primary/30" : "border-[#222]"}`}>
      <div className="flex items-center gap-4 min-w-0">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${channel.is_pinned ? "bg-primary/10 border border-primary/30" : "bg-[#1a1a1a] border border-[#2a2a2a]"}`}>
          <span className={`material-symbols-outlined text-[18px] ${channel.is_pinned ? "text-primary" : "text-slate-400"}`}>{channel.icon}</span>
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <p className="text-sm font-bold text-white truncate">{channel.title}</p>
            {channel.is_pinned && (
              <span className="text-[9px] font-label text-primary uppercase tracking-widest bg-primary/10 border border-primary/20 px-2 py-0.5 rounded-full flex-shrink-0">Pinned</span>
            )}
            {channel.post_permission !== "all" && (
              <span className="text-[9px] font-label text-amber-400 uppercase tracking-widest bg-amber-400/10 border border-amber-400/20 px-2 py-0.5 rounded-full flex-shrink-0">
                {channel.post_permission === "admin_only" ? "Admin Only" : "Enrolled"}
              </span>
            )}
          </div>
          {channel.description && (
            <p className="text-xs text-slate-500 truncate">{channel.description}</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 flex-shrink-0">
        <button
          onClick={togglePin}
          disabled={updateChannel.isPending}
          title={channel.is_pinned ? "Unpin" : "Pin"}
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all ${channel.is_pinned ? "text-primary bg-primary/10 hover:bg-primary/20" : "text-slate-500 hover:text-primary hover:bg-primary/10"}`}
        >
          <span className="material-symbols-outlined text-[16px]">{channel.is_pinned ? "keep" : "keep_off"}</span>
        </button>
        <button
          onClick={onEdit}
          title="Edit"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-sky-400 hover:bg-sky-400/10 transition-all"
        >
          <span className="material-symbols-outlined text-[16px]">edit</span>
        </button>
        <button
          onClick={onDelete}
          title="Delete"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-rose-400 hover:bg-rose-400/10 transition-all"
        >
          <span className="material-symbols-outlined text-[16px]">delete</span>
        </button>
      </div>
    </div>
  );
}

// ─── Category Section ─────────────────────────────────────────────────────────

function CategorySection({
  category,
  onAddChannel,
  onEditChannel,
  onDeleteChannel,
}: {
  category: CommunityCategory;
  onAddChannel: (categoryId: string) => void;
  onEditChannel: (channel: CommunityChannel) => void;
  onDeleteChannel: (channel: CommunityChannel) => void;
}) {
  const [expanded, setExpanded] = useState(true);
  const channels = category.channels ?? [];

  return (
    <div className="bg-[#121212] border border-[#222222] rounded-2xl overflow-hidden">
      {/* Category Header */}
      <div
        className="flex items-center justify-between px-6 py-4 cursor-pointer hover:bg-[#1a1a1a] transition-colors"
        onClick={() => setExpanded(!expanded)}
      >
        <div className="flex items-center gap-3">
          <span
            className="w-3 h-3 rounded-full flex-shrink-0"
            style={{ backgroundColor: category.color, boxShadow: `0 0 8px ${category.color}55` }}
          />
          <h3 className="font-headline font-bold text-base text-white">{category.name}</h3>
          <span className="text-xs font-label text-slate-500 uppercase tracking-widest">{channels.length} channel{channels.length !== 1 ? "s" : ""}</span>
          {category.description && (
            <span className="hidden lg:block text-xs text-slate-600 truncate max-w-xs">· {category.description}</span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={(e) => { e.stopPropagation(); onAddChannel(category.id); }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/20 text-primary text-xs font-bold hover:bg-primary/20 transition-all"
          >
            <span className="material-symbols-outlined text-[14px]">add</span>
            Add Channel
          </button>
          <span className={`material-symbols-outlined text-slate-500 text-[20px] transition-transform ${expanded ? "rotate-180" : ""}`}>expand_more</span>
        </div>
      </div>

      {/* Channels List */}
      {expanded && (
        <div className="px-6 pb-6 space-y-3">
          {channels.length === 0 ? (
            <div className="text-center py-8 text-slate-600">
              <span className="material-symbols-outlined text-3xl block mb-2">forum</span>
              <p className="text-xs font-label uppercase tracking-widest">No channels yet</p>
              <button
                onClick={() => onAddChannel(category.id)}
                className="mt-3 text-xs text-primary font-bold hover:underline"
              >
                Create the first channel →
              </button>
            </div>
          ) : (
            channels.map((ch) => (
              <ChannelCard
                key={ch.id}
                channel={ch}
                onEdit={() => onEditChannel(ch)}
                onDelete={() => onDeleteChannel(ch)}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
}

// ─── Main Admin Community Page ────────────────────────────────────────────────

export default function AdminCommunityPage() {
  const { data: categories = [], isLoading, error } = useCommunityCategories();

  const [showAddChannel, setShowAddChannel] = useState(false);
  const [addChannelCategoryId, setAddChannelCategoryId] = useState<string | undefined>(undefined);
  const [editChannel, setEditChannel] = useState<CommunityChannel | null>(null);
  const [deleteChannel, setDeleteChannel] = useState<CommunityChannel | null>(null);

  const totalChannels = categories.reduce((acc, cat) => acc + (cat.channels?.length ?? 0), 0);

  function handleAddChannel(categoryId: string) {
    setAddChannelCategoryId(categoryId);
    setShowAddChannel(true);
  }

  // ── Stats bar ──
  const pinnedCount = categories.flatMap(c => c.channels ?? []).filter(ch => ch.is_pinned).length;
  const membersOnlyCount = categories.flatMap(c => c.channels ?? []).filter(ch => ch.post_permission !== "all").length;

  return (
    <div className="p-6 lg:p-10 min-h-screen">
      {/* Modals */}
      {showAddChannel && (
        <ChannelModal
          mode="add"
          categories={categories}
          defaultCategoryId={addChannelCategoryId}
          onClose={() => { setShowAddChannel(false); setAddChannelCategoryId(undefined); }}
        />
      )}
      {editChannel && (
        <ChannelModal
          mode="edit"
          initial={editChannel}
          categories={categories}
          onClose={() => setEditChannel(null)}
        />
      )}
      {deleteChannel && (
        <DeleteChannelModal
          channel={deleteChannel}
          onClose={() => setDeleteChannel(null)}
        />
      )}

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <span className="font-label uppercase tracking-[0.3em] text-primary text-xs mb-2 block">Admin Console</span>
          <h1 className="font-headline text-4xl font-black tracking-tight">Community Manager</h1>
          <p className="text-slate-500 text-sm mt-1">Manage channels, categories, pinning, and access settings.</p>
        </div>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[
          { icon: "category",             label: "Categories",    value: categories.length, color: "text-primary" },
          { icon: "forum",                label: "Total Channels", value: totalChannels,     color: "text-sky-400" },
          { icon: "keep",                 label: "Pinned",        value: pinnedCount,       color: "text-amber-400" },
          { icon: "lock",                 label: "Members Only",  value: membersOnlyCount,  color: "text-violet-400" },
        ].map((stat) => (
          <div key={stat.label} className="bg-[#121212] border border-[#222222] rounded-2xl p-5 flex items-center gap-4">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${stat.color === "text-primary" ? "bg-primary/10" : stat.color === "text-sky-400" ? "bg-sky-400/10" : stat.color === "text-amber-400" ? "bg-amber-400/10" : "bg-violet-400/10"}`}>
              <span className={`material-symbols-outlined text-xl ${stat.color}`}>{stat.icon}</span>
            </div>
            <div>
              <p className={`text-2xl font-black tabular-nums ${stat.color}`}>{stat.value}</p>
              <p className="text-xs font-label text-slate-500 uppercase tracking-widest">{stat.label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Loading / Error */}
      {isLoading && (
        <div className="space-y-4">
          {[0, 1, 2].map((i) => (
            <div key={i} className="bg-[#121212] border border-[#222222] rounded-2xl p-6 animate-pulse">
              <div className="flex items-center gap-4 mb-4">
                <div className="w-3 h-3 rounded-full bg-[#2a2a2a]" />
                <div className="h-4 bg-[#2a2a2a] rounded w-32" />
              </div>
              <div className="space-y-3">
                {[0, 1].map((j) => <div key={j} className="h-12 bg-[#1a1a1a] rounded-xl" />)}
              </div>
            </div>
          ))}
        </div>
      )}

      {error && (
        <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-6 text-center">
          <span className="material-symbols-outlined text-rose-400 text-3xl mb-2 block">error</span>
          <p className="text-rose-400">Failed to load community data.</p>
        </div>
      )}

      {/* Category Sections */}
      {!isLoading && !error && (
        <div className="space-y-6">
          {categories.length === 0 ? (
            <div className="text-center py-24 text-slate-600">
              <span className="material-symbols-outlined text-5xl block mb-4">category</span>
              <p className="font-label uppercase tracking-widest text-sm">No categories found.</p>
              <p className="text-xs mt-2 text-slate-700">Categories are seeded by the database migration. Run the migration to populate them.</p>
            </div>
          ) : (
            categories.map((cat) => (
              <CategorySection
                key={cat.id}
                category={cat}
                onAddChannel={handleAddChannel}
                onEditChannel={setEditChannel}
                onDeleteChannel={setDeleteChannel}
              />
            ))
          )}
        </div>
      )}

      {/* Floating Add Channel button (when categories exist) */}
      {!isLoading && categories.length > 0 && (
        <div className="mt-8 flex justify-center">
          <button
            onClick={() => handleAddChannel(categories[0]?.id ?? "")}
            className="flex items-center gap-2 px-6 py-3 rounded-full bg-primary text-black font-bold text-sm hover:brightness-110 transition-all shadow-[0_0_20px_rgba(204,255,0,0.15)]"
          >
            <span className="material-symbols-outlined">add</span>
            Add New Channel
          </button>
        </div>
      )}
    </div>
  );
}
