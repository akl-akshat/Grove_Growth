"use client";

import { useState, useRef, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  useCommunityPosts,
  useCreatePost,
  useToggleLike,
  useLeaderboard,
  useCurrentUser,
  useComments,
  useCreateComment,
  useComments,
  useCreateComment,
} from "@/hooks/useSupabase";
import { useAuthStore } from "@/lib/authStore";
import type { LeaderboardEntry, CommunityPost, PostComment } from "@/types/api";

// ──────────────────────────────────────────────────────────────────
// Helpers
// ──────────────────────────────────────────────────────────────────

function timeAgo(dateStr: string): string {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function isVideo(url: string) {
  return /\.(mp4|webm|mov|quicktime)(\?|$)/i.test(url);
}

// ──────────────────────────────────────────────────────────────────
// LiveLeaderboard
// ──────────────────────────────────────────────────────────────────

const MEDAL = [
  { border: "border-primary", badgeBg: "bg-primary", badgeTextColor: "text-black", ghost: "bg-primary/5 border-primary/20", rankColor: "#ccff00", icon: "star" },
  { border: "border-slate-500/30", badgeBg: "bg-slate-400", badgeTextColor: "text-black", ghost: "bg-[#0c0c0c] border-[#222222]/30", rankColor: "#94a3b8", icon: null },
  { border: "border-[#cd7f32]/30", badgeBg: "bg-[#cd7f32]", badgeTextColor: "text-white", ghost: "bg-[#0c0c0c] border-[#222222]/30", rankColor: "#cd7f32", icon: null },
  { border: "border-sky-500/30", badgeBg: "bg-sky-600", badgeTextColor: "text-white", ghost: "bg-[#0c0c0c] border-[#222222]/30", rankColor: "#38bdf8", icon: null },
  { border: "border-violet-500/30", badgeBg: "bg-violet-600", badgeTextColor: "text-white", ghost: "bg-[#0c0c0c] border-[#222222]/30", rankColor: "#a78bfa", icon: null },
];

function LiveLeaderboard() {
  const { data: entries, isLoading } = useLeaderboard("all", 5);
  const myUserId = useAuthStore((s) => s.userId);
  const top5 = (entries ?? []).slice(0, 5) as LeaderboardEntry[];

  return (
    <div className="bg-[#121212] rounded-2xl p-6 border border-[#222222]">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-sm font-label uppercase tracking-widest text-[#94a3b8] flex items-center gap-2">
          <span className="material-symbols-outlined text-lg text-primary">emoji_events</span>
          Leaderboard Top 5
        </h2>
        <Link href="/student/leaderboard" className="text-[10px] font-label text-primary uppercase tracking-widest font-bold hover:underline">
          View All
        </Link>
      </div>

      {isLoading && (
        <div className="space-y-4">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-[#0c0c0c] rounded-2xl p-4 border border-[#222222]/30 animate-pulse">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-[#222222]" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 bg-[#222222] rounded w-2/3" />
                  <div className="h-2 bg-[#222222] rounded w-1/3" />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {!isLoading && top5.length === 0 && (
        <div className="text-center py-8 text-slate-600">
          <span className="material-symbols-outlined text-3xl block mb-2">leaderboard</span>
          <p className="text-xs font-label uppercase tracking-widest">No data yet</p>
        </div>
      )}

      {!isLoading && top5.length > 0 && (
        <div className="space-y-4">
          {top5.map((entry, i) => {
            const m = MEDAL[i] ?? MEDAL[4];
            const rankLabel = String(i + 1).padStart(2, "0");
            const initial = entry.full_name?.[0]?.toUpperCase() ?? "?";
            const pts = entry.cached_points.toLocaleString();
            return (
              <Link href={entry.user_id === myUserId ? "/student/profile" : `/student/profile/${entry.user_id}`} key={entry.user_id} className={`${m.ghost} rounded-2xl p-4 border relative overflow-hidden block transition-transform hover:scale-[1.02]`}>
                <div className="absolute -right-2 -top-2 font-black text-4xl italic opacity-10 select-none" style={{ color: m.rankColor }}>{rankLabel}</div>
                <div className="flex items-center gap-4 relative z-10">
                  <div className="relative flex-shrink-0">
                    <div className={`w-12 h-12 rounded-full border-2 ${m.border} bg-[#1a1a1a] flex items-center justify-center text-primary font-bold text-lg`}>{initial}</div>
                    <div className={`absolute -bottom-1 -right-1 ${m.badgeBg} ${m.badgeTextColor} size-5 rounded-full flex items-center justify-center border-2 border-[#121212]`}>
                      {m.icon ? <span className="material-symbols-outlined text-[10px]">{m.icon}</span> : <span className="text-[8px] font-black">{i + 1}</span>}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-headline font-bold text-[#f5f6f8] text-sm italic truncate uppercase group-hover:text-primary transition-colors">{entry.full_name.replace(/\s+/g, "_")}</h3>
                    <p className="text-[9px] font-label text-[#94a3b8] uppercase tracking-widest">{pts} pts{entry.college_name ? ` · ${entry.college_name}` : ""}</p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────
// InlineComments — shown when comment button is toggled
// ──────────────────────────────────────────────────────────────────

function InlineComments({ postId }: { postId: string }) {
  const { data: comments = [], isLoading } = useComments(postId);
  const createComment = useCreateComment(postId);
  const { data: me } = useCurrentUser();
  const myUserId = useAuthStore((s) => s.userId);

  const [text, setText] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  async function submit() {
    if (!text.trim()) return;
    await createComment.mutateAsync(text.trim());
    setText("");
    inputRef.current?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); }
  }

  const myInitial = me?.full_name?.[0]?.toUpperCase() ?? "?";

  return (
    <div className="border-t border-[#222222] pt-4 mt-2 space-y-3">
      {/* Existing comments */}
      {isLoading && (
        <div className="flex items-center gap-2 text-[#94a3b8] text-sm">
          <div className="w-4 h-4 border border-primary border-t-transparent rounded-full animate-spin" />
          Loading comments…
        </div>
      )}

      {!isLoading && comments.length === 0 && (
        <p className="text-[#94a3b8] text-xs font-label uppercase tracking-widest">No comments yet. Be the first!</p>
      )}

      {!isLoading && comments.map((c: PostComment) => {
        const initial = c.user?.full_name?.[0]?.toUpperCase() ?? "?";
        const name = c.user?.full_name ?? "Student";
        const profileUrl = c.user_id === myUserId ? "/student/profile" : `/student/profile/${c.user_id}`;
        return (
          <div key={c.id} className="flex items-start gap-3">
            <Link href={profileUrl} className="flex-shrink-0 mt-0.5 hover:scale-105 transition-transform">
              {c.user?.avatar_url ? (
                <Image src={c.user.avatar_url} alt={name} width={28} height={28} className="w-7 h-7 rounded-full border border-primary/40 object-cover" />
              ) : (
                <div className="w-7 h-7 rounded-full border border-primary/40 bg-[#1a1a1a] flex items-center justify-center text-primary text-xs font-bold">{initial}</div>
              )}
            </Link>
            <div className="flex-1 bg-[#0a0a0a] rounded-xl px-3 py-2 border border-[#222222]">
              <p className="text-[#f5f6f8] text-xs font-bold mb-0.5"><Link href={profileUrl} className="hover:underline hover:text-primary transition-colors">{name}</Link> <span className="text-[#94a3b8] font-normal">· {timeAgo(c.created_at)}</span></p>
              <p className="text-[#d0d4de] text-sm leading-relaxed whitespace-pre-wrap">{c.content}</p>
            </div>
          </div>
        );
      })}

      {/* New comment input */}
      <div className="flex items-center gap-3 pt-1">
        <div className="w-7 h-7 rounded-full border border-primary/40 bg-[#1a1a1a] flex items-center justify-center text-primary text-xs font-bold flex-shrink-0">{myInitial}</div>
        <div className="flex-1 flex items-center gap-2 bg-[#0a0a0a] rounded-full border border-[#333333] px-4 pr-2 py-1.5 focus-within:border-primary/50 transition-colors">
          <input
            ref={inputRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Add a comment…"
            className="flex-1 bg-transparent text-sm text-[#f5f6f8] placeholder:text-[#94a3b8]/60 outline-none"
          />
          <button
            onClick={submit}
            disabled={!text.trim() || createComment.isPending}
            className="w-7 h-7 rounded-full bg-primary flex items-center justify-center disabled:opacity-30 transition-opacity flex-shrink-0"
          >
            {createComment.isPending
              ? <div className="w-3 h-3 border-2 border-black border-t-transparent rounded-full animate-spin" />
              : <span className="material-symbols-outlined text-black text-sm">send</span>
            }
          </button>
        </div>
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────
// PostCard
// ──────────────────────────────────────────────────────────────────

function PostCard({ post }: { post: CommunityPost }) {
  const toggle = useToggleLike();
  const { data: comments = [] } = useComments(post.id);

  const [showComments, setShowComments] = useState(false);
  const [copied, setCopied] = useState(false);
  const myUserId = useAuthStore((s) => s.userId);

  const initial = post.user?.full_name?.[0]?.toUpperCase() ?? "?";
  const name = post.user?.full_name ?? "Student";
  const profileUrl = post.user_id === myUserId ? "/student/profile" : `/student/profile/${post.user_id}`;

  function handleShare() {
    const url = `${window.location.origin}/student/community/${post.id}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    });
  }

  return (
    <article className="bg-[#121212] rounded-2xl overflow-hidden border border-[#222222] transition-all duration-300 hover:border-primary/40 hover:shadow-[0_0_20px_rgba(204,255,0,0.05)]">
      <div className="p-6">
        {/* Author */}
        <div className="flex items-center justify-between mb-4">
          <Link href={profileUrl} className="flex items-center gap-3 group">
            {post.user?.avatar_url ? (
              <Image src={post.user.avatar_url} alt={name} width={48} height={48} className="w-12 h-12 rounded-full border-2 border-primary object-cover" />
            ) : (
              <div className="w-12 h-12 rounded-full border-2 border-primary p-0.5 bg-[#1a1a1a] flex items-center justify-center text-primary font-bold text-lg">{initial}</div>
            )}
            <div>
              <h3 className="font-headline font-bold text-[#f5f6f8] group-hover:text-primary transition-colors">{name}</h3>
              <p className="text-xs text-[#94a3b8] font-label uppercase tracking-tighter">{timeAgo(post.created_at)}</p>
            </div>
          </Link>
          {post.tag && (
            <span className="text-[10px] font-label text-primary uppercase tracking-widest font-bold">{post.tag}</span>
          )}
        </div>

        {/* Content */}
        <p className="text-[#f5f6f8] mb-4 leading-relaxed font-body whitespace-pre-wrap">{post.content}</p>

        {/* Media */}
        {post.media_url && (
          <div className="rounded-xl overflow-hidden mb-4 border border-[#222222]">
            {isVideo(post.media_url) ? (
              <video src={post.media_url} controls className="w-full max-h-[360px] bg-black" playsInline />
            ) : (
              <Image src={post.media_url} alt="Post media" width={800} height={450} className="w-full object-cover max-h-[360px]" />
            )}
          </div>
        )}

        {/* Actions */}
        <div className="flex items-center justify-between pt-4 border-t border-[#333333]">
          <div className="flex items-center gap-5">
            {/* Like */}
            <button
              onClick={() => toggle.mutate(post.id)}
              disabled={toggle.isPending}
              className={`flex items-center gap-1.5 transition-colors ${post.liked_by_me ? "text-primary" : "text-[#94a3b8] hover:text-primary"}`}
            >
              <span className="material-symbols-outlined text-xl" style={{ fontVariationSettings: post.liked_by_me ? "'FILL' 1" : "'FILL' 0" }}>favorite</span>
              <span className="text-sm font-label">{post.likes_count}</span>
            </button>

            {/* Comment toggle */}
            <button
              onClick={() => setShowComments((v) => !v)}
              className={`flex items-center gap-1.5 transition-colors ${showComments ? "text-primary" : "text-[#94a3b8] hover:text-primary"}`}
            >
              <span className="material-symbols-outlined text-xl" style={{ fontVariationSettings: showComments ? "'FILL' 1" : "'FILL' 0" }}>chat_bubble</span>
              <span className="text-sm font-label">{comments.length > 0 ? comments.length : ""}</span>
            </button>

            {/* Share */}
            <button
              onClick={handleShare}
              className={`flex items-center gap-1.5 transition-colors ${copied ? "text-primary" : "text-[#94a3b8] hover:text-primary"}`}
            >
              <span className="material-symbols-outlined text-xl">{copied ? "check_circle" : "share"}</span>
              {copied && <span className="text-xs font-label text-primary">Copied!</span>}
            </button>
          </div>

          {/* View post link */}
          <Link href={`/student/community/${post.id}`} className="text-[10px] font-label text-[#94a3b8] hover:text-primary uppercase tracking-widest transition-colors">
            View post
          </Link>
        </div>

        {/* Inline comment section */}
        {showComments && <InlineComments postId={post.id} />}
      </div>
    </article>
  );
}

// ──────────────────────────────────────────────────────────────────
// PostComposer
// ──────────────────────────────────────────────────────────────────

function PostComposer() {
  const { data: me } = useCurrentUser();
  const createPost = useCreatePost();

  const [content, setContent] = useState("");
  const [tag, setTag] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const initial = me?.full_name?.[0]?.toUpperCase() ?? "?";

  const pickFile = useCallback((accept: string) => {
    if (fileRef.current) {
      fileRef.current.accept = accept;
      fileRef.current.click();
    }
  }, []);

  function onFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;

    // 5MB limit
    if (f.size > 5 * 1024 * 1024) {
      setError("File size must be less than 5MB");
      e.target.value = "";
      return;
    }

    setFile(f);
    setPreview(URL.createObjectURL(f));
    e.target.value = "";
    setError(null);
  }

  function removeFile() {
    if (preview) URL.revokeObjectURL(preview);
    setFile(null);
    setPreview(null);
  }

  async function handleSubmit() {
    if (!content.trim()) { setError("Write something first."); return; }
    setError(null);
    try {
      await createPost.mutateAsync({ content: content.trim(), file: file ?? undefined, tag: tag.trim() || undefined });
      setContent("");
      setTag("");
      removeFile();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to post");
    }
  }

  return (
    <div className="bg-[#121212] rounded-xl p-6 mb-8 border border-[#222222]">
      <div className="flex gap-4">
        <div className="w-10 h-10 rounded-full border-2 border-primary flex-shrink-0 bg-[#1a1a1a] flex items-center justify-center text-primary font-bold">{initial}</div>
        <div className="flex-1">
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="w-full bg-transparent border-none focus:ring-0 text-[#f5f6f8] text-lg resize-none min-h-[80px] placeholder:text-[#94a3b8] font-body outline-none"
            placeholder="Share your achievement..."
          />
          <input
            type="text"
            value={tag}
            onChange={(e) => setTag(e.target.value)}
            placeholder="#tag (optional)"
            className="w-full bg-transparent border-none focus:ring-0 text-[#94a3b8] text-sm resize-none placeholder:text-[#94a3b8]/50 font-body outline-none mb-3"
          />
          {preview && file && (
            <div className="relative mb-4 rounded-xl overflow-hidden border border-[#333333]">
              {file.type.startsWith("video/") ? (
                <video src={preview} className="w-full max-h-52 bg-black object-cover" controls playsInline />
              ) : (
                <Image src={preview} alt="Preview" width={600} height={300} className="w-full max-h-52 object-cover" />
              )}
              <button onClick={removeFile} className="absolute top-2 right-2 w-7 h-7 bg-black/70 rounded-full flex items-center justify-center text-white hover:bg-black">
                <span className="material-symbols-outlined text-sm">close</span>
              </button>
            </div>
          )}
          {error && <p className="text-rose-400 text-xs mb-2 flex items-center gap-1"><span className="material-symbols-outlined text-sm">error</span>{error}</p>}
          <div className="flex items-center justify-between pt-4 border-t border-[#333333]">
            <div className="flex items-center gap-4">
              <button onClick={() => pickFile("image/*")} className="text-[#94a3b8] hover:text-primary transition-colors flex items-center gap-1" title="Attach image">
                <span className="material-symbols-outlined text-xl">image</span>
                <span className="text-[10px] font-label uppercase tracking-widest hidden sm:inline">Image</span>
              </button>
              <button onClick={() => pickFile("video/*")} className="text-[#94a3b8] hover:text-primary transition-colors flex items-center gap-1" title="Attach video">
                <span className="material-symbols-outlined text-xl">videocam</span>
                <span className="text-[10px] font-label uppercase tracking-widest hidden sm:inline">Video</span>
              </button>
            </div>
            <button
              onClick={handleSubmit}
              disabled={createPost.isPending || !content.trim()}
              className="px-6 py-2 bg-primary text-black font-bold rounded-full text-xs tracking-widest uppercase hover:opacity-90 transition-all disabled:opacity-40 disabled:cursor-not-allowed font-label flex items-center gap-2"
            >
              {createPost.isPending ? <><div className="w-3 h-3 border-2 border-black border-t-transparent rounded-full animate-spin" />Posting...</> : "POST"}
            </button>
          </div>
          <input ref={fileRef} type="file" className="hidden" onChange={onFileChange} />
        </div>
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────
// Main Page
// ──────────────────────────────────────────────────────────────────

export default function CommunityPage() {
  const { data: posts, isLoading, error } = useCommunityPosts();

  return (
    <div className="min-h-screen bg-[#080808] text-[#f5f6f8] font-body">
      <main className="min-h-screen grid grid-cols-12 gap-0 min-w-0">
        {/* ── FEED COLUMN ── */}
        <section className="col-span-12 xl:col-span-8 px-6 py-8 border-r border-[#222222]">
          <div className="max-w-3xl mx-auto w-full">
            <div className="mb-8">
              <span className="font-label uppercase tracking-[0.3em] text-primary text-xs mb-2 block">Live Feed</span>
              <h1 className="font-headline text-4xl font-black tracking-tight">Community</h1>
              <p className="text-slate-500 text-sm mt-1">Share your campus moments with the Grove Growth network.</p>
            </div>
            <PostComposer />
            {isLoading && (
              <div className="space-y-6">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="bg-[#121212] rounded-2xl border border-[#222222] p-6 animate-pulse">
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-12 h-12 rounded-full bg-[#222222]" />
                      <div className="flex-1 space-y-2"><div className="h-3 bg-[#222222] rounded w-1/3" /><div className="h-2 bg-[#222222] rounded w-1/5" /></div>
                    </div>
                    <div className="space-y-2"><div className="h-4 bg-[#222222] rounded w-full" /><div className="h-4 bg-[#222222] rounded w-3/4" /></div>
                  </div>
                ))}
              </div>
            )}
            {error && (
              <div className="bg-rose-500/10 border border-rose-500/20 rounded-xl p-6 text-center">
                <span className="material-symbols-outlined text-rose-400 text-3xl mb-2 block">error</span>
                <p className="text-rose-400">Failed to load posts.</p>
              </div>
            )}
            {!isLoading && !error && posts?.length === 0 && (
              <div className="flex flex-col items-center justify-center py-24 gap-4 text-slate-600">
                <span className="material-symbols-outlined text-5xl">forum</span>
                <p className="font-label uppercase tracking-widest text-sm">No posts yet. Be the first!</p>
              </div>
            )}
            {!isLoading && posts && posts.length > 0 && (
              <div className="space-y-8">
                {posts.map((post: CommunityPost) => <PostCard key={post.id} post={post} />)}
              </div>
            )}
          </div>
        </section>

        {/* ── RIGHT SIDEBAR ── */}
        <aside className="hidden xl:flex xl:col-span-4 flex-col gap-8 p-8 sticky top-16 h-[calc(100vh-64px)] overflow-y-auto">
          <LiveLeaderboard />
        </aside>
      </main>
    </div>
  );
}
