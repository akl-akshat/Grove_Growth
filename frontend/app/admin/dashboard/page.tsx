export const metadata = { title: "Admin Dashboard — Grove Growth" };

const CAMPAIGNS = [
  { id: 1, title: "Winter Fest *Promotion*", status: "LIVE", statusColor: "text-primary bg-primary/10", duration: "14 Days", tasks: 24, endingSoon: true },
  { id: 2, title: "Campus Ambassador V2", status: "UPCOMING", statusColor: "text-slate-400 bg-slate-800", duration: "30 Days", tasks: 8, endingSoon: false },
  { id: 3, title: "Neon Launch Viral", status: "ENDED", statusColor: "text-slate-600 border border-slate-700", duration: "7 Days", tasks: 12, endingSoon: false, locked: true },
];

const AMBASSADORS = [
  { rank: 1, name: "Ishaan Sharma", college: "BITS Pilani", pts: "1,240", gold: true },
  { rank: 2, name: "Priya Verma", college: "SRCC, Delhi", pts: "1,185", gold: false },
  { rank: 3, name: "Rohan Das", college: "IIT Kharagpur", pts: "1,090", gold: false },
];

const ACTIVITY = [
  { iconColor: "bg-primary", text: "New registration: <span class='text-primary'>Arjun Mehta</span> from IIT Bombay", time: "2 MINUTES AGO" },
  { iconColor: "bg-slate-700", text: "Amazon Voucher redeemed by <span class='text-white'>Sara Khan</span>", time: "14 MINUTES AGO" },
  { iconColor: "bg-slate-700", text: "Video Submission: <span class='italic'>\"My Campus Life\"</span>", time: "45 MINUTES AGO" },
  { iconColor: "bg-slate-700", text: "Milestone reached: <span class='text-primary'>100 Ambassadors</span> in Delhi NCR", time: "1 HOUR AGO" },
];

export default function AdminDashboardPage() {
  return (
    <main className="md:pl-64 p-8 min-h-screen">
      {/* 1. SYSTEM SUMMARY STRIP */}
      <section className="mb-12 overflow-x-auto hide-scrollbar">
        <div className="flex items-center whitespace-nowrap gap-12 text-slate-400 font-label text-sm py-2 border-y border-[#222222]/50">
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            <span><strong className="text-white">1,248</strong> students</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-primary">•</span>
            <span><strong className="text-white">342</strong> pending verifications</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-primary">•</span>
            <span><strong className="text-white">12</strong> active campaigns</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-primary">•</span>
            <span><strong className="text-white">89</strong> submissions awaiting review</span>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-12 gap-6">
        {/* 2. MAIN SECTION - LEFT (Campaign & Tasks) */}
        <div className="col-span-12 lg:col-span-7 space-y-12">
          
          {/* CAMPAIGNS */}
          <div className="space-y-6">
            <div className="flex justify-between items-end border-b border-[#222222] pb-4">
              <h2 className="font-headline text-3xl font-extrabold tracking-tighter uppercase italic">Campaigns</h2>
              <a className="font-label text-xs tracking-widest text-primary hover:underline underline-offset-4" href="/admin/campaigns">VIEW ALL ARCHIVES</a>
            </div>
            <div className="space-y-1">
              {CAMPAIGNS.map(c => (
                <div key={c.id} className="group flex items-center justify-between py-5 border-b border-[#222222]/30 hover:bg-[#121212] px-4 transition-colors rounded-xl">
                  <div className="flex-1">
                    <h3 className={`font-headline text-xl font-bold ${c.locked ? "italic text-slate-400" : ""}`}>{c.title}</h3>
                    <div className="flex items-center gap-4 mt-1">
                      <span className={`font-label text-[0.65rem] tracking-[0.2em] px-2 py-0.5 rounded ${c.statusColor}`}>{c.status}</span>
                      <span className="text-slate-500 text-xs">Duration: {c.duration}</span>
                    </div>
                  </div>
                  <div className="text-right flex items-center gap-8">
                    <div className="hidden sm:block">
                      <p className="font-label text-[0.65rem] text-slate-500 tracking-widest">TASKS</p>
                      <p className={`font-bold ${c.locked ? "text-slate-500" : ""}`}>{c.tasks}</p>
                    </div>
                    <div className="bg-[#222222] h-10 w-[1px]" />
                    {c.endingSoon ? (
                      <span className="font-label text-[0.6rem] text-[#d53d18] font-bold tracking-widest animate-pulse w-24 text-right">ENDING SOON</span>
                    ) : c.locked ? (
                      <span className="material-symbols-outlined text-slate-800 w-24 text-right leading-none flex justify-end">lock</span>
                    ) : (
                      <span className="material-symbols-outlined text-slate-600 group-hover:text-primary w-24 text-right leading-none flex justify-end">arrow_forward</span>
                    )}
                  </div>
                </div>
              ))}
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
              <p className="text-xl font-headline font-bold leading-tight">Submissions increased *significantly* compared to yesterday's baseline.</p>
            </div>
          </div>

        </div>

        {/* 2. MAIN SECTION - RIGHT (Activity & Snapshots) */}
        <div className="col-span-12 lg:col-span-5 space-y-12">
          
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
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-6 pt-5 border-t border-[#222222]">
              <a className="text-[0.6rem] font-label text-primary block uppercase tracking-[0.2em] font-bold text-center hover:brightness-125 transition-all" href="#">View Full Leaderboard</a>
            </div>
          </div>

          {/* RECENT ACTIVITY */}
          <div className="space-y-6">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-primary shadow-[0_0_10px_rgba(204,255,0,0.8)]" />
              <h3 className="font-label text-xs tracking-widest text-white uppercase font-bold">Live Pulse</h3>
            </div>
            <div className="space-y-6 relative before:absolute before:left-3 before:top-2 before:bottom-2 before:w-[1px] before:bg-[#222222]">
              {ACTIVITY.map((act, i) => (
                <div key={i} className="pl-10 relative">
                  <div className={`absolute left-[7px] top-1.5 w-3 h-3 rounded-full border-2 border-[#080808] ${act.iconColor}`} />
                  <p className="text-sm font-medium" dangerouslySetInnerHTML={{ __html: act.text }} />
                  <p className="text-[0.7rem] text-slate-600 mt-0.5">{act.time}</p>
                </div>
              ))}
            </div>
          </div>

          {/* QUEUE SNAPSHOT */}
          <div className="border border-primary/20 bg-primary/5 p-6 rounded-xl space-y-4">
            <div className="flex justify-between items-center">
              <h3 className="font-headline font-bold text-lg">Verification Queue</h3>
              <a className="font-label text-[0.6rem] bg-white text-background px-2 py-0.5 rounded font-bold" href="#">12 PENDING</a>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs py-2 border-b border-[#222222]">
                <span className="text-slate-300">Rahul Sharma</span>
                <span className="text-slate-500 font-label">IIT DELHI</span>
              </div>
              <div className="flex items-center justify-between text-xs py-2 border-b border-[#222222]">
                <span className="text-slate-300">Ananya Verma</span>
                <span className="text-slate-500 font-label">DTU</span>
              </div>
            </div>
            <a className="block text-center font-label text-[0.7rem] tracking-widest text-primary pt-2 hover:brightness-125" href="#">VIEW FULL QUEUE</a>
          </div>
        </div>
      </div>

      {/* 3. REWARDS & COLLEGES (Bottom Horizontal Sections) */}
      <section className="mt-16 grid grid-cols-1 md:grid-cols-2 gap-12 border-t border-[#222222] pt-12">
        {/* Rewards */}
        <div>
          <h3 className="font-label text-xs tracking-widest text-slate-500 mb-6 uppercase italic font-bold">Inventory & Rewards</h3>
          <div className="space-y-4">
            <div className="flex items-center justify-between group cursor-default">
              <div className="flex items-center gap-3">
                <span className="material-symbols-outlined text-primary">redeem</span>
                <span className="font-bold">Amazon Voucher</span>
              </div>
              <span className="font-label text-[0.6rem] text-[#d53d18] border border-[#d53d18]/30 px-2 py-0.5 rounded">LOW STOCK</span>
            </div>
            <div className="flex items-center justify-between">
              <p className="text-slate-400 text-sm">Activity today</p>
              <p className="font-bold">20 redemptions</p>
            </div>
          </div>
        </div>
        
        {/* Colleges */}
        <div>
          <h3 className="font-label text-xs tracking-widest text-slate-500 mb-6 uppercase italic font-bold">Institutional Reach</h3>
          <div className="flex items-end gap-12">
            <div>
              <p className="text-4xl font-headline font-black italic tracking-tighter text-primary">84</p>
              <p className="font-label text-[0.65rem] text-slate-500 uppercase mt-1">Active Colleges</p>
            </div>
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-2">
                <span className="material-symbols-outlined text-primary text-sm">trending_up</span>
                <span className="text-xs font-medium text-slate-300">Participation Trend</span>
              </div>
              <div className="w-full h-1 bg-[#222222] rounded-full overflow-hidden">
                <div className="h-full bg-primary w-[78%]" />
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
