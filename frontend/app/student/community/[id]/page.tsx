"use client";

import { use, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  usePostById,
  useComments,
  useCreateComment,
  useToggleLike,
  useCurrentUser,
} from "@/hooks/useSupabase";
import type { PostComment } from "@/types/api";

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
// Page
// ──────────────────────────────────────────────────────────────────

export default function PostDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);

  const { data: post, isLoading: postLoading, error: postError } = usePostById(id);
  const { data: comments = [], isLoading: commentsLoading } = useComments(id);
  const createComment = useCreateComment(id);
  const toggle = useToggleLike();
  const { data: me } = useCurrentUser();

  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);

  async function submitComment() {
    if (!text.trim()) return;
    await createComment.mutateAsync(text.trim());
    setText("");
  }

  function handleShare() {
    navigator.clipboard.writeText(window.location.href).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    });
  }

  // ── Loading ──
  if (postLoading) {
    return (
      <main className="min-h-screen bg-[#080808] flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          <span className="text-slate-500 text-sm font-label uppercase tracking-widest">Loading post…</span>
        </div>
      </main>
    );
  }

  // ── Error / Not found ──
  if (postError || !post) {
    return (
      <main className="min-h-screen bg-[#080808] flex items-center justify-center">
        <div className="text-center">
          <span className="material-symbols-outlined text-5xl text-slate-600 mb-4 block">forum</span>
          <p className="text-slate-400 text-lg mb-4">Post not found.</p>
          <Link href="/student/community" className="text-primary text-sm hover:brightness-125 font-label uppercase tracking-widest">← Back to Community</Link>
        </div>
      </main>
    );
  }

  const authorInitial = post.user?.full_name?.[0]?.toUpperCase() ?? "?";
  const authorName = post.user?.full_name ?? "Student";
  const myInitial = me?.full_name?.[0]?.toUpperCase() ?? "?";

  return (
    <main className="min-h-screen bg-[#080808] text-[#f5f6f8] font-body">
      <div className="max-w-2xl mx-auto px-4 py-10">

        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-[#94a3b8] text-sm mb-8 font-label">
          <Link href="/student/community" className="hover:text-primary transition-colors">Community</Link>
          <span className="material-symbols-outlined text-sm">chevron_right</span>
          <span className="text-[#f5f6f8]">Post</span>
        </div>

        {/* ── Post Card ── */}
        <article className="bg-[#121212] rounded-2xl border border-[#222222] p-6 mb-6">

          {/* Author */}
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              {post.user?.avatar_url ? (
                <Image src={post.user.avatar_url} alt={authorName} width={48} height={48} className="w-12 h-12 rounded-full border-2 border-primary object-cover" />
              ) : (
                <div className="w-12 h-12 rounded-full border-2 border-primary bg-[#1a1a1a] flex items-center justify-center text-primary font-bold text-lg">{authorInitial}</div>
              )}
              <div>
                <h2 className="font-headline font-bold text-[#f5f6f8]">{authorName}</h2>
                <p className="text-xs text-[#94a3b8] font-label uppercase tracking-tighter">{timeAgo(post.created_at)}</p>
              </div>
            </div>
            {post.tag && <span className="text-[10px] font-label text-primary uppercase tracking-widest font-bold">{post.tag}</span>}
          </div>

          {/* Content */}
          <p className="text-[#f5f6f8] text-lg leading-relaxed mb-5 whitespace-pre-wrap">{post.content}</p>

          {/* Media */}
          {post.media_url && (
            <div className="rounded-xl overflow-hidden mb-5 border border-[#222222]">
              {isVideo(post.media_url) ? (
                <video src={post.media_url} controls className="w-full bg-black" playsInline />
              ) : (
                <Image src={post.media_url} alt="Post media" width={800} height={600} className="w-full object-cover" />
              )}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center gap-6 pt-4 border-t border-[#333333]">
            {/* Like */}
            <button
              onClick={() => toggle.mutate(post.id)}
              disabled={toggle.isPending}
              className={`flex items-center gap-2 transition-colors ${post.liked_by_me ? "text-primary" : "text-[#94a3b8] hover:text-primary"}`}
            >
              <span className="material-symbols-outlined text-xl" style={{ fontVariationSettings: post.liked_by_me ? "'FILL' 1" : "'FILL' 0" }}>favorite</span>
              <span className="font-label text-sm">{post.likes_count}</span>
            </button>

            {/* Comment count */}
            <div className="flex items-center gap-2 text-[#94a3b8]">
              <span className="material-symbols-outlined text-xl">chat_bubble</span>
              <span className="font-label text-sm">{comments.length}</span>
            </div>

            {/* Share */}
            <button
              onClick={handleShare}
              className={`flex items-center gap-2 transition-colors ml-auto ${copied ? "text-primary" : "text-[#94a3b8] hover:text-primary"}`}
            >
              <span className="material-symbols-outlined text-xl">{copied ? "check_circle" : "share"}</span>
              <span className="font-label text-xs uppercase tracking-widest">{copied ? "Link Copied!" : "Share"}</span>
            </button>
          </div>
        </article>

        {/* ── Comments ── */}
        <section className="bg-[#121212] rounded-2xl border border-[#222222] p-6">
          <h3 className="text-sm font-label uppercase tracking-widest text-[#94a3b8] mb-5 flex items-center gap-2">
            <span className="material-symbols-outlined text-lg text-primary">forum</span>
            Comments {!commentsLoading && comments.length > 0 && `(${comments.length})`}
          </h3>

          {/* Comment input at top */}
          <div className="flex items-center gap-3 mb-6">
            <div className="w-8 h-8 rounded-full border border-primary/40 bg-[#1a1a1a] flex items-center justify-center text-primary text-xs font-bold flex-shrink-0">{myInitial}</div>
            <div className="flex-1 flex items-center gap-2 bg-[#0a0a0a] rounded-full border border-[#333333] px-4 pr-2 py-2 focus-within:border-primary/50 transition-colors">
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submitComment(); } }}
                placeholder="Write a comment…"
                className="flex-1 bg-transparent text-sm text-[#f5f6f8] placeholder:text-[#94a3b8]/60 outline-none"
              />
              <button
                onClick={submitComment}
                disabled={!text.trim() || createComment.isPending}
                className="w-8 h-8 rounded-full bg-primary flex items-center justify-center disabled:opacity-30 transition-opacity flex-shrink-0"
              >
                {createComment.isPending
                  ? <div className="w-3 h-3 border-2 border-black border-t-transparent rounded-full animate-spin" />
                  : <span className="material-symbols-outlined text-black text-sm">send</span>
                }
              </button>
            </div>
          </div>

          {/* Comment list */}
          {commentsLoading && (
            <div className="space-y-4">
              {[0, 1].map((i) => (
                <div key={i} className="flex items-start gap-3 animate-pulse">
                  <div className="w-8 h-8 rounded-full bg-[#222222] flex-shrink-0" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 bg-[#222222] rounded w-1/4" />
                    <div className="h-4 bg-[#222222] rounded w-3/4" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {!commentsLoading && comments.length === 0 && (
            <div className="text-center py-10 text-slate-600">
              <span className="material-symbols-outlined text-3xl mb-2 block">chat_bubble_outline</span>
              <p className="text-sm font-label uppercase tracking-widest">No comments yet. Start the conversation!</p>
            </div>
          )}

          {!commentsLoading && comments.length > 0 && (
            <div className="space-y-4">
              {comments.map((c: PostComment) => {
                const cInitial = c.user?.full_name?.[0]?.toUpperCase() ?? "?";
                const cName = c.user?.full_name ?? "Student";
                return (
                  <div key={c.id} className="flex items-start gap-3">
                    {c.user?.avatar_url ? (
                      <Image src={c.user.avatar_url} alt={cName} width={32} height={32} className="w-8 h-8 rounded-full border border-primary/40 object-cover flex-shrink-0 mt-0.5" />
                    ) : (
                      <div className="w-8 h-8 rounded-full border border-primary/40 bg-[#1a1a1a] flex items-center justify-center text-primary text-xs font-bold flex-shrink-0 mt-0.5">{cInitial}</div>
                    )}
                    <div className="flex-1 bg-[#0a0a0a] rounded-2xl px-4 py-3 border border-[#222222]">
                      <p className="text-xs font-bold text-[#f5f6f8] mb-1">
                        {cName}
                        <span className="text-[#94a3b8] font-normal ml-2">{timeAgo(c.created_at)}</span>
                      </p>
                      <p className="text-sm text-[#d0d4de] leading-relaxed whitespace-pre-wrap">{c.content}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
