"use client";

import Link from "next/link";

/* ─── MOCK DATA ── */
const ACTION_ITEMS = [
  { icon: "pending_actions", label: "Pending Verifications", count: 342, momentum: "+48 today", href: "/admin/monitoring", urgent: true },
  { icon: "schedule", label: "Campaigns Ending Soon", count: 5, momentum: "this week", href: "/admin/campaigns", urgent: true },
  { icon: "rate_review", label: "Submissions to Review", count: 89, momentum: "+12 since morning", href: "/admin/campaigns", urgent: false },
];

const CAMPAIGNS = [
  { id: 1, title: "Winter Fest *Promotion*", status: "LIVE", statusColor: "text-primary bg-primary/10", duration: "14 Days", tasks: 24, completed: 18, endingSoon: true },
  { id: 2, title: "Campus Ambassador V2", status: "UPCOMING", statusColor: "text-slate-400 bg-slate-800", duration: "30 Days", tasks: 8, completed: 0, endingSoon: false },
  { id: 3, title: "Neon Launch Viral", status: "ENDED", statusColor: "text-slate-600 border border-slate-700", duration: "7 Days", tasks: 12, completed: 12, endingSoon: false, locked: true },
];

const AMBASSADORS = [
  { rank: 1, name: "Ishaan Sharma", college: "BITS Pilani", pts: "1,240", tasksCompleted: 18, gold: true },
  { rank: 2, name: "Priya Verma", college: "SRCC, Delhi", pts: "1,185", tasksCompleted: 15, gold: false },
  { rank: 3, name: "Rohan Das", college: "IIT Kharagpur", pts: "1,090", tasksCompleted: 12, gold: false },
];

const ACTIVITY = [
  { icon: "person_add", iconColor: "bg-primary", text: "New registration: <span class='text-primary'>Arjun Mehta</span> from IIT Bombay", time: "2 MINUTES AGO", category: "registration" },
  { icon: "redeem", iconColor: "bg-amber-500", text: "Amazon Voucher redeemed by <span class='text-white'>Sara Khan</span>", time: "14 MINUTES AGO", category: "reward" },
  { icon: "upload", iconColor: "bg-sky-500", text: "Video Submission: <span class='italic'>\"My Campus Life\"</span>", time: "45 MINUTES AGO", category: "submission" },
  { icon: "emoji_events", iconColor: "bg-primary", text: "Milestone reached: <span class='text-primary'>100 Ambassadors</span> in Delhi NCR", time: "1 HOUR AGO", category: "milestone" },
  { icon: "task_alt", iconColor: "bg-emerald-500", text: "Task approved: <span class='text-white'>Campus Poster Design</span> by Ria Sharma", time: "2 HOURS AGO", category: "approval" },
];

const VERIFICATION_QUEUE = [
  { name: "Rahul Sharma", college: "IIT DELHI", task: "Unboxing Reel", type: "upload_file" },
  { name: "Ananya Verma", college: "DTU", task: "Trustpilot Review", type: "link" },
  { name: "Karan Singh", college: "BITS GOA", task: "Campus Poster", type: "upload_file" },
];

const TOP_COLLEGES = [
  { name: "IIT Bombay", ambassadors: 48, activity: 92, trend: "up" },
  { name: "BITS Pilani", ambassadors: 36, activity: 87, trend: "up" },
  { name: "SRCC Delhi", ambassadors: 28, activity: 74, trend: "down" },
  { name: "IIT Delhi", ambassadors: 24, activity: 71, trend: "up" },
  { name: "DTU", ambassadors: 18, activity: 65, trend: "up" },
];

const REWARD_ALERTS = [
  { name: "Amazon Voucher", stock: 3, total: 50, icon: "redeem", status: "critical" },
  { name: "Spotify Premium", stock: 12, total: 30, icon: "music_note", status: "low" },
];

export default function AdminDashboardPage() {
  return (
    <main className="p-6 lg:p-8 min-h-screen min-w-0 overflow-x-hidden">

      {/* ═══ 1. ACTION REQUIRED BANNER ═══ */}
      <section className="mb-10">
        <div className="flex items-center gap-2 mb-5">
          <span className="material-symbols-outlined text-primary text-lg">priority_high</span>
          <h2 className="font-label text-xs tracking-[0.25em] text-primary uppercase font-bold">Action Required</h2>
          <span className="font-label text-[0.6rem] text-slate-500 tracking-widest ml-auto">UPDATED JUST NOW</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {ACTION_ITEMS.map((item, i) => (
            <Link
              key={i}
              href={item.href}
              className={`group relative p-5 rounded-2xl border transition-all duration-300 hover:translate-y-[-2px] ${
                item.urgent
                  ? "border-primary/20 bg-primary/5 hover:border-primary/40 hover:shadow-[0_0_25px_rgba(204,255,0,0.1)]"
                  : "border-[#222222] bg-[#121212] hover:border-[#333333]"
              }`}
            >
              <div className="flex items-start justify-between mb-3">
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                  item.urgent ? "bg-primary/10 text-primary" : "bg-[#1a1a1a] text-slate-400"
                }`}>
                  <span className="material-symbols-outlined">{item.icon}</span>
                </div>
                <span className="material-symbols-outlined text-slate-600 group-hover:text-primary transition-colors text-sm">arrow_forward</span>
              </div>
              <p className="text-2xl font-headline font-extrabold tracking-tighter">{item.count}</p>
              <p className="text-sm text-slate-400 font-medium mt-0.5">{item.label}</p>
              <p className="font-label text-[0.6rem] text-primary tracking-widest mt-2 uppercase">{item.momentum}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* ═══ 2. SYSTEM SUMMARY STRIP ═══ */}
      <section className="mb-10 overflow-x-auto hide-scrollbar">
        <div className="flex items-center whitespace-nowrap gap-12 text-slate-400 font-label text-sm py-2 border-y border-[#222222]/50">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            <span><strong className="text-white">1,248</strong> students</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-primary">•</span>
            <span><strong className="text-white">84</strong> active colleges</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-primary">•</span>
            <span><strong className="text-white">12</strong> active campaigns</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-primary">•</span>
            <span><strong className="text-primary">↑ 18%</strong> engagement this week</span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-12 gap-6">
        {/* ═══ 3. LEFT COLUMN — Campaign Flow + Submissions ═══ */}
        <div className="col-span-12 lg:col-span-7 space-y-10">

          {/* CAMPAIGN PROGRESS BLOCKS */}
          <div className="space-y-6">
            <div className="flex justify-between items-end border-b border-[#222222] pb-4">
              <h2 className="font-headline text-3xl font-extrabold tracking-tighter uppercase italic">Campaigns</h2>
              <Link className="font-label text-xs tracking-widest text-primary hover:underline underline-offset-4" href="/admin/campaigns">VIEW ALL ARCHIVES</Link>
            </div>
            <div className="space-y-1">
              {CAMPAIGNS.map(c => {
                const pct = c.tasks > 0 ? Math.round((c.completed / c.tasks) * 100) : 0;
                return (
                  <div key={c.id} className="group flex items-center justify-between py-5 border-b border-[#222222]/30 hover:bg-[#121212] px-4 transition-colors rounded-xl">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-3">
                        <h3 className={`font-headline text-xl font-bold truncate ${c.locked ? "italic text-slate-400" : ""}`}>{c.title}</h3>
                      </div>
                      <div className="flex items-center gap-4 mt-1.5">
                        <span className={`font-label text-[0.65rem] tracking-[0.2em] px-2 py-0.5 rounded ${c.statusColor}`}>{c.status}</span>
                        <span className="text-slate-500 text-xs">Duration: {c.duration}</span>
                      </div>
                      {/* Progress bar — inline, contextual */}
                      {!c.locked && (
                        <div className="mt-3 flex items-center gap-3">
                          <div className="flex-1 h-1.5 bg-[#1a1a1a] rounded-full overflow-hidden max-w-[200px]">
                            <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="font-label text-[0.6rem] text-slate-400 tracking-widest">{c.completed}/{c.tasks} TASKS</span>
                        </div>
                      )}
                    </div>
                    <div className="text-right flex items-center gap-6 flex-shrink-0">
                      <div className="bg-[#222222] h-10 w-[1px] hidden sm:block" />
                      {c.endingSoon ? (
                        <span className="font-label text-[0.6rem] text-[#d53d18] font-bold tracking-widest animate-pulse w-24 text-right">ENDING SOON</span>
                      ) : c.locked ? (
                        <span className="material-symbols-outlined text-slate-800 w-24 text-right leading-none flex justify-end">lock</span>
                      ) : (
                        <span className="material-symbols-outlined text-slate-600 group-hover:text-primary w-24 text-right leading-none flex justify-end">arrow_forward</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* SUBMISSIONS OVERVIEW */}
          <div className="bg-[#121212] p-8 rounded-[1.5rem] border border-[#222222]">
            <h3 className="font-label text-xs tracking-[0.3em] text-primary mb-6 uppercase font-bold">Submissions Overview</h3>
            <div className="space-y-8">
              <div className="space-y-3">
                <div className="flex h-4 w-full rounded-full overflow-hidden bg-[#1a1a1a]">
                  <div className="bg-primary w-[65%]" title="Approved" />
                  <div className="bg-slate-500 w-[25%]" title="Pending" />
                  <div className="bg-[#d53d18] w-[10%]" title="Rejected" />
                </div>
                <div className="flex justify-between items-center text-[0.65rem] font-label tracking-widest">
                  <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-primary" /><span className="text-slate-300">65% APPROVED</span></div>
                  <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-slate-500" /><span className="text-slate-300">25% PENDING</span></div>
                  <div className="flex items-center gap-2"><span className="w-2 h-2 rounded-full bg-[#d53d18]" /><span className="text-slate-300">10% REJECTED</span></div>
                </div>
              </div>
              <div className="pt-6 border-t border-[#222222]">
                <h4 className="font-label text-[0.7rem] tracking-[0.2em] text-slate-500 mb-4 uppercase">Campaign Performance</h4>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Critical Deadlines</span>
                    <span className="text-[0.65rem] font-label font-bold text-[#d53d18] border border-[#d53d18]/30 px-3 py-1 rounded-full uppercase tracking-tighter">5 tasks ending this week</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">Attention Required</span>
                    <span className="text-[0.65rem] font-label font-bold text-primary border border-primary/30 px-3 py-1 rounded-full uppercase tracking-tighter">3 tasks with high activity</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ANALYTICS (Minimal) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div className="space-y-4">
              <p className="font-label text-[0.65rem] tracking-widest text-slate-500">SUBMISSIONS OVER TIME</p>
              <div className="h-24 w-full flex items-end gap-1">
                {[40, 60, 55, 90, 75].map((h, i) => (
                  <div key={i} className={`w-full rounded-t-sm transition-colors cursor-pointer hover:bg-primary ${i === 4 ? "bg-primary/40" : "bg-primary/20"}`} style={{ height: `${h}%` }} />
                ))}
                <div className="bg-primary w-full h-[100%] rounded-t-sm shadow-[0_0_15px_rgba(204,255,0,0.3)]" />
              </div>
            </div>
            <div className="flex flex-col justify-center">
              <p className="font-label text-[0.65rem] tracking-widest text-primary mb-2">ENGAGEMENT SNAPSHOT</p>
              <p className="text-xl font-headline font-bold leading-tight">Submissions increased *significantly* compared to yesterday&apos;s baseline.</p>
            </div>
          </div>
        </div>

        {/* ═══ 4. RIGHT COLUMN — Activity + Queue + Context ═══ */}
        <div className="col-span-12 lg:col-span-5 space-y-10">

          {/* TOP AMBASSADORS LEADERBOARD */}
          <div className="bg-[#121212] p-8 rounded-[1.5rem] border border-[#222222]">
            <h3 className="font-label text-xs tracking-[0.3em] text-slate-500 mb-6 uppercase font-bold">Top Ambassadors</h3>
            <div className="space-y-5">
              {AMBASSADORS.map(a => (
                <div key={a.rank} className="flex items-center justify-between group">
                  <div className="flex items-center gap-4">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-headline font-black italic ${a.gold ? "bg-primary/10 border border-primary/20 text-primary" : "bg-[#1a1a1a] border border-[#222222] text-slate-400"}`}>
                      {a.rank}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-white">{a.name}</p>
                      <p className="font-label text-[0.6rem] text-slate-500 uppercase tracking-widest">{a.college}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-bold text-primary tracking-tight">{a.pts} <span className="text-[0.6rem] text-slate-600 font-label uppercase">PTS</span></p>
                    <p className="text-[0.55rem] text-slate-600 font-label">{a.tasksCompleted} tasks</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-6 pt-5 border-t border-[#222222]">
              <Link className="text-[0.6rem] font-label text-primary block uppercase tracking-[0.2em] font-bold text-center hover:brightness-125 transition-all" href="#">View Full Leaderboard</Link>
            </div>
          </div>

          {/* LIVE PULSE — Enhanced with category icons */}
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-primary shadow-[0_0_10px_rgba(204,255,0,0.8)]" />
                <h3 className="font-label text-xs tracking-widest text-white uppercase font-bold">Live Pulse</h3>
              </div>
              <Link href="/admin/notifications" className="font-label text-[0.6rem] text-primary tracking-widest uppercase hover:brightness-125">VIEW ALL →</Link>
            </div>
            <div className="space-y-5 relative before:absolute before:left-3 before:top-2 before:bottom-2 before:w-[1px] before:bg-[#222222]">
              {ACTIVITY.map((act, i) => (
                <div key={i} className="pl-10 relative group">
                  <div className={`absolute left-[7px] top-1.5 w-3 h-3 rounded-full border-2 border-[#080808] ${act.iconColor}`} />
                  <p className="text-sm font-medium" dangerouslySetInnerHTML={{ __html: act.text }} />
                  <p className="text-[0.7rem] text-slate-600 mt-0.5">{act.time}</p>
                </div>
              ))}
            </div>
          </div>

          {/* VERIFICATION QUEUE — Enhanced with actions */}
          <div className="border border-primary/20 bg-primary/5 p-6 rounded-xl space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-headline font-bold text-lg">Verification Queue</h3>
              <span className="font-label text-[0.6rem] bg-white text-[#080808] px-2 py-0.5 rounded font-bold">{VERIFICATION_QUEUE.length} PENDING</span>
            </div>
            <div className="space-y-2">
              {VERIFICATION_QUEUE.map((q, i) => (
                <div key={i} className="flex items-center justify-between text-xs py-2.5 border-b border-[#222222] last:border-0">
                  <div className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-[16px] text-slate-400">{q.type}</span>
                    <div>
                      <span className="text-slate-200 font-medium">{q.name}</span>
                      <p className="text-[0.6rem] text-slate-500 font-label">{q.task}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button className="w-7 h-7 rounded-lg bg-primary/10 hover:bg-primary/20 text-primary flex items-center justify-center transition-colors" title="Approve">
                      <span className="material-symbols-outlined text-[16px]">check</span>
                    </button>
                    <button className="w-7 h-7 rounded-lg bg-[#1a1a1a] hover:bg-[#222222] text-slate-400 flex items-center justify-center transition-colors" title="Reject">
                      <span className="material-symbols-outlined text-[16px]">close</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <Link className="block text-center font-label text-[0.7rem] tracking-widest text-primary pt-2 hover:brightness-125" href="/admin/monitoring">VIEW FULL QUEUE</Link>
          </div>
        </div>
      </div>

      {/* ═══ 5. BOTTOM CONTEXTUAL INSIGHTS ═══ */}
      <section className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-8 border-t border-[#222222] pt-10">
        {/* Campus Heatmap — Top colleges by activity */}
        <div>
          <h3 className="font-label text-xs tracking-widest text-slate-500 mb-6 uppercase italic font-bold">Campus Activity</h3>
          <div className="space-y-4">
            {TOP_COLLEGES.map((c, i) => (
              <div key={i} className="flex items-center justify-between group">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <span className="font-headline font-black italic text-slate-600 w-6 text-right">{i + 1}</span>
                  <span className="text-sm font-medium truncate">{c.name}</span>
                </div>
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-1">
                    <span className="material-symbols-outlined text-[14px] text-slate-500">group</span>
                    <span className="text-xs text-slate-400 font-label">{c.ambassadors}</span>
                  </div>
                  <div className="w-20 h-1.5 bg-[#1a1a1a] rounded-full overflow-hidden">
                    <div className="h-full bg-primary rounded-full" style={{ width: `${c.activity}%` }} />
                  </div>
                  <span className={`material-symbols-outlined text-[14px] ${c.trend === "up" ? "text-primary" : "text-[#d53d18]"}`}>
                    {c.trend === "up" ? "trending_up" : "trending_down"}
                  </span>
                </div>
              </div>
            ))}
          </div>
          <Link href="/admin/colleges" className="block font-label text-[0.6rem] text-primary tracking-widest uppercase mt-4 hover:brightness-125">VIEW ALL COLLEGES →</Link>
        </div>

        {/* Reward Stock Alerts — Only show what needs attention */}
        <div>
          <h3 className="font-label text-xs tracking-widest text-slate-500 mb-6 uppercase italic font-bold">Reward Stock Alerts</h3>
          <div className="space-y-4">
            {REWARD_ALERTS.map((r, i) => (
              <div key={i} className={`flex items-center justify-between p-4 rounded-xl border ${
                r.status === "critical"
                  ? "border-[#d53d18]/30 bg-[#d53d18]/5"
                  : "border-[#222222] bg-[#121212]"
              }`}>
                <div className="flex items-center gap-3">
                  <span className={`material-symbols-outlined ${r.status === "critical" ? "text-[#d53d18]" : "text-primary"}`}>{r.icon}</span>
                  <div>
                    <span className="font-bold text-sm">{r.name}</span>
                    <div className="flex items-center gap-2 mt-0.5">
                      <div className="w-16 h-1 bg-[#1a1a1a] rounded-full overflow-hidden">
                        <div className={`h-full rounded-full ${r.status === "critical" ? "bg-[#d53d18]" : "bg-amber-500"}`} style={{ width: `${(r.stock / r.total) * 100}%` }} />
                      </div>
                      <span className="font-label text-[0.55rem] text-slate-500">{r.stock}/{r.total}</span>
                    </div>
                  </div>
                </div>
                <span className={`font-label text-[0.6rem] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${
                  r.status === "critical"
                    ? "text-[#d53d18] border-[#d53d18]/30"
                    : "text-amber-500 border-amber-500/30"
                }`}>
                  {r.status === "critical" ? "CRITICAL" : "LOW"}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
