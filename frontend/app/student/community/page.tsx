"use client";

import { useState } from "react";
import StudentSidebar from "@/components/navigation/StudentSidebar";

const POSTS = [
  {
    id: "1", author: "Parsh Jain", college: "IIT Bombay", timeAgo: "2h ago",
    content: `Just finished my first campaign with <span class="text-primary font-bold">@RedBull</span>! 🚀 The energy on campus was insane. 400+ samples distributed in record time. Accelerating the <span class="italic font-bold">journey</span>.`,
    likes: 124, comments: 18, tag: "#RedBullRush", hasImage: true, live: true,
    imageColor: "from-red-900/30 to-red-600/20",
  },
  {
    id: "2", author: "Ananya Rao", college: "BITS Pilani", timeAgo: "5h ago",
    content: `Wrapped up the <span class="text-primary font-bold">#NikeCampus</span> workshop today. The design thinking session had some amazing insights. Pushing the limits of what's possible.`,
    likes: 89, comments: 12, tag: "#NikeCampus24", hasImage: false, live: false,
    imageColor: "",
  },
];

export default function CommunityPage() {
  const [newPost, setNewPost] = useState("");

  return (
    <div className="min-h-screen bg-[#080808] text-[#f5f6f8] font-body">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200" />
      <StudentSidebar activeIcon="groups" />

      {/* Top Bar */}
      <header className="fixed top-0 left-20 right-0 z-40 bg-[#080808]/80 backdrop-blur-xl border-b border-[#222222] shadow-[0_0_20px_rgba(204,255,0,0.05)] flex justify-between items-center px-6 h-16">
        <div className="flex items-center gap-4">
          <div className="flex items-center justify-center text-primary">
            <span className="material-symbols-outlined text-3xl">bolt</span>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <button className="text-[#94a3b8] hover:text-primary transition-colors active:scale-95">
            <span className="material-symbols-outlined">notifications</span>
          </button>
          <button className="text-[#94a3b8] hover:text-primary transition-colors active:scale-95">
            <span className="material-symbols-outlined">mail</span>
          </button>
          <button className="text-[#94a3b8] hover:text-primary transition-colors active:scale-95">
            <span className="material-symbols-outlined">settings</span>
          </button>
          <div className="h-8 w-8 rounded-full border-2 border-primary bg-[#1a1a1a] flex items-center justify-center text-primary font-bold text-sm">
            P
          </div>
        </div>
      </header>

      <main className="lg:ml-20 pt-16 min-h-screen grid grid-cols-12 gap-0">

        {/* ── FEED COLUMN ── */}
        <section className="col-span-12 xl:col-span-8 px-6 py-8 border-r border-[#222222]">
          <div className="max-w-3xl mx-auto w-full">

            {/* Post Creation Box */}
            <div className="bg-[#121212] rounded-xl p-6 mb-8 border border-[#222222]">
              <div className="flex gap-4">
                <div className="w-10 h-10 rounded-full border-2 border-primary flex-shrink-0 bg-[#1a1a1a] flex items-center justify-center text-primary font-bold">
                  P
                </div>
                <div className="flex-1">
                  <textarea
                    value={newPost}
                    onChange={(e) => setNewPost(e.target.value)}
                    className="w-full bg-transparent border-none focus:ring-0 text-[#f5f6f8] text-lg resize-none min-h-[80px] placeholder:text-[#94a3b8] font-body outline-none"
                    placeholder="Share your achievement..."
                  />
                  <div className="flex items-center justify-between pt-4 border-t border-[#333333]">
                    <div className="flex items-center gap-4">
                      <button className="text-[#94a3b8] hover:text-primary transition-colors flex items-center gap-1">
                        <span className="material-symbols-outlined text-xl">image</span>
                        <span className="text-[10px] font-label uppercase tracking-widest hidden sm:inline">Media</span>
                      </button>
                      <button className="text-[#94a3b8] hover:text-primary transition-colors flex items-center gap-1">
                        <span className="material-symbols-outlined text-xl">videocam</span>
                        <span className="text-[10px] font-label uppercase tracking-widest hidden sm:inline">Video</span>
                      </button>
                    </div>
                    <button className="px-6 py-2 bg-primary text-black font-bold rounded-full text-xs tracking-widest uppercase hover:opacity-90 transition-opacity font-label">
                      POST_CORE
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Feed Posts */}
            <div className="space-y-8">
              {POSTS.map((post) => (
                <article key={post.id} className="bg-[#121212] rounded-2xl overflow-hidden border border-[#222222] transition-all duration-300 hover:border-primary hover:shadow-[0_0_20px_rgba(204,255,0,0.05)]">
                  <div className="p-6">
                    {/* Author */}
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-full border-2 border-primary p-0.5 bg-[#1a1a1a] flex items-center justify-center text-primary font-bold">
                          {post.author[0]}
                        </div>
                        <div>
                          <h3 className="font-headline font-bold text-[#f5f6f8] flex items-center gap-2">
                            {post.author}
                            {post.live && <span className="w-1.5 h-1.5 bg-primary rounded-full animate-pulse inline-block" />}
                          </h3>
                          <p className="text-xs text-[#94a3b8] font-label uppercase tracking-tighter">{post.college} • {post.timeAgo}</p>
                        </div>
                      </div>
                      <button className="text-[#94a3b8] hover:text-[#f5f6f8]">
                        <span className="material-symbols-outlined">more_horiz</span>
                      </button>
                    </div>

                    {/* Content */}
                    <p className="text-[#f5f6f8] mb-6 leading-relaxed font-body" dangerouslySetInnerHTML={{ __html: post.content }} />

                    {/* Image placeholder */}
                    {post.hasImage && (
                      <div className={`rounded-xl overflow-hidden mb-6 aspect-video bg-gradient-to-br ${post.imageColor} border border-[#222222] flex items-center justify-center`}>
                        <span className="material-symbols-outlined text-primary text-6xl opacity-50">image</span>
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex items-center justify-between pt-4 border-t border-[#333333]">
                      <div className="flex items-center gap-6">
                        <button className="flex items-center gap-2 text-[#94a3b8] hover:text-primary transition-colors">
                          <span className="material-symbols-outlined text-xl">favorite</span>
                          <span className="text-sm font-label">{post.likes}</span>
                        </button>
                        <button className="flex items-center gap-2 text-[#94a3b8] hover:text-primary transition-colors">
                          <span className="material-symbols-outlined text-xl">chat_bubble</span>
                          <span className="text-sm font-label">{post.comments}</span>
                        </button>
                        <button className="flex items-center gap-2 text-[#94a3b8] hover:text-primary transition-colors">
                          <span className="material-symbols-outlined text-xl">share</span>
                        </button>
                      </div>
                      <span className="text-[10px] font-label text-primary uppercase tracking-widest font-bold">{post.tag}</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ── RIGHT SIDEBAR ── */}
        <aside className="hidden xl:flex xl:col-span-4 flex-col gap-8 p-8 sticky top-16 h-[calc(100vh-64px)] overflow-y-auto">
          {/* Performance Analytics */}
          <div className="bg-[#121212] rounded-2xl p-6 border border-[#222222]">
            <h2 className="text-sm font-label uppercase tracking-widest text-[#94a3b8] mb-6 flex items-center gap-2">
              <span className="material-symbols-outlined text-lg text-primary">analytics</span>
              Performance Analytics
            </h2>
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-[#0c0c0c] p-4 rounded-xl border border-[#333333]">
                <p className="text-2xl font-headline font-bold text-primary">15.4k</p>
                <p className="text-[10px] font-label uppercase tracking-wider text-[#94a3b8]">Post Reach</p>
              </div>
              <div className="bg-[#0c0c0c] p-4 rounded-xl border border-[#333333]">
                <p className="text-2xl font-headline font-bold text-primary">8.2%</p>
                <p className="text-[10px] font-label uppercase tracking-wider text-[#94a3b8]">Eng. Rate</p>
              </div>
              <div className="bg-[#0c0c0c] p-4 rounded-xl border border-[#333333] col-span-2">
                <div className="flex justify-between items-end mb-1">
                  <p className="text-sm font-headline font-bold text-[#f5f6f8]">Weekly Trend</p>
                  <p className="text-[10px] font-label text-primary uppercase font-bold">+12% vs last week</p>
                </div>
                <div className="h-1.5 w-full bg-[#222222] rounded-full overflow-hidden">
                  <div className="h-full bg-primary w-3/4 rounded-full" />
                </div>
              </div>
            </div>
          </div>

          {/* Leaderboard Top 3 */}
          <div className="bg-[#121212] rounded-2xl p-6 border border-[#222222]">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-sm font-label uppercase tracking-widest text-[#94a3b8] flex items-center gap-2">
                <span className="material-symbols-outlined text-lg text-primary">emoji_events</span>
                Leaderboard Top 3
              </h2>
              <a href="/student/leaderboard" className="text-[10px] font-label text-primary uppercase tracking-widest font-bold hover:underline">View All</a>
            </div>
            <div className="space-y-4">
              {[
                { rank: "01", name: "PRIYA_PATEL", pts: "12,850 PTS", gold: true, border: "border-primary", badgeBg: "bg-primary", badgeText: "star" },
                { rank: "02", name: "ARJUN_SHARMA", pts: "8,420 PTS", gold: false, border: "border-slate-500/30", badgeBg: "bg-slate-500", badgeText: "2" },
                { rank: "03", name: "ROHAN_GUPTA", pts: "7,110 PTS", gold: false, border: "border-[#cd7f32]/30", badgeBg: "bg-[#cd7f32]", badgeText: "3" },
              ].map((u) => (
                <div key={u.rank} className={`${u.gold ? "bg-primary/5 border-primary/20" : "bg-[#0c0c0c] border-[#222222]/30"} rounded-2xl p-4 border relative overflow-hidden group`}>
                  <div className="absolute -right-2 -top-2 font-black text-4xl italic opacity-10" style={{ color: u.gold ? "#ccff00" : u.rank === "02" ? "#94a3b8" : "#cd7f32" }}>{u.rank}</div>
                  <div className="flex items-center gap-4 relative z-10">
                    <div className="relative">
                      <div className={`w-12 h-12 rounded-full border-2 ${u.border} p-0.5 bg-[#1a1a1a] flex items-center justify-center text-primary font-bold`}>
                        {u.name[0]}
                      </div>
                      <div className={`absolute -bottom-1 -right-1 ${u.badgeBg} ${u.gold ? "text-black" : "text-white"} size-5 rounded-full flex items-center justify-center border-2 border-[#121212]`}>
                        {u.gold ? <span className="material-symbols-outlined text-[10px]">star</span> : <span className="text-[8px] font-black">{u.badgeText}</span>}
                      </div>
                    </div>
                    <div>
                      <h3 className="font-headline font-bold text-[#f5f6f8] text-sm italic">{u.name}</h3>
                      <p className="text-[9px] font-label text-[#94a3b8] uppercase tracking-widest">{u.pts}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
