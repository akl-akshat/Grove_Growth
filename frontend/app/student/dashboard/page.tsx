import StudentSidebar from "@/components/navigation/StudentSidebar";

const MOCK_USER = { name: "Parsh", totalPts: 2450, level: 12, levelName: "Explorer", nextLevel: "Elite", ptsToNext: 150, levelProgress: 75 };
const MOCK_ONGOING = [
  { id: "1", title: "Finish UI/UX Module 4", pts: 250, icon: "menu_book" },
  { id: "2", title: "Algorithmic Challenge", pts: 500, icon: "code" },
];
const MOCK_BADGES = [
  { icon: "workspace_premium", label: "Early Bird", locked: false },
  { icon: "local_fire_department", label: "7 Day Streak", locked: false },
  { icon: "lock", label: "Top 1%", locked: true },
  { icon: "lock", label: "Master", locked: true },
];
const MOCK_COMPLETED = [
  { id: "1", title: "Intro to Typography", pts: 100, time: "2h ago" },
  { id: "2", title: "Vector Mastery Quiz", pts: 50, time: "Yesterday" },
];
const WEEKLY = [
  { day: "MON", pct: 45, opacity: "bg-primary/40" },
  { day: "TUE", pct: 85, opacity: "bg-primary shadow-[0_0_10px_rgba(217,255,0,0.5)]" },
  { day: "WED", pct: 60, opacity: "bg-primary/60" },
  { day: "THU", pct: 30, opacity: "bg-primary/30" },
  { day: "FRI", pct: 70, opacity: "bg-primary/70" },
];

export const metadata = { title: "Dashboard — Grove Growth" };

export default function StudentDashboard() {
  return (
    <div className="min-h-screen bg-[#0a0a0a] font-display text-slate-100">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200" />
      <StudentSidebar />

      <main className="lg:ml-20 p-4 lg:p-8 pb-24 lg:pb-8 max-w-7xl mx-auto">

        {/* ── HEADER ── */}
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <h1 className="font-accent text-4xl lg:text-6xl tracking-tight leading-none mb-2">
              WELCOME BACK,<br />
              <span className="text-primary uppercase">{MOCK_USER.name}!</span>
            </h1>
            <p className="text-slate-400 text-lg">You&apos;re in the top 5% this week. Keep crushing it.</p>
          </div>
          <div className="bg-primary p-6 rounded-xl flex items-center justify-between min-w-[280px] shadow-[0_0_30px_rgba(217,255,0,0.15)]">
            <div>
              <p className="text-black font-bold uppercase text-xs tracking-widest opacity-70">Total Earnings</p>
              <p className="text-black font-accent text-4xl leading-none">
                {MOCK_USER.totalPts.toLocaleString()}{" "}
                <span className="text-2xl font-display font-bold">PTS</span>
              </p>
            </div>
            <div className="bg-black/10 p-2 rounded-lg">
              <span className="material-symbols-outlined text-black text-3xl">database</span>
            </div>
          </div>
        </header>

        {/* ── BENTO GRID ── */}
        <div className="bento-grid">

          {/* Level & Progress — 8 col */}
          <div className="col-span-12 lg:col-span-8 bg-[#161616] rounded-xl p-8 flex flex-col justify-between">
            <div className="flex justify-between items-start mb-6">
              <div>
                <h3 className="font-accent text-3xl uppercase leading-none mb-1">
                  Level {MOCK_USER.level} {MOCK_USER.levelName}
                </h3>
                <p className="text-slate-500 font-medium">{MOCK_USER.ptsToNext} pts until Level {MOCK_USER.level + 1} {MOCK_USER.nextLevel}</p>
              </div>
              <div className="font-accent text-primary text-4xl">{MOCK_USER.levelProgress}%</div>
            </div>
            <div className="w-full h-4 bg-white/5 rounded-full overflow-hidden">
              <div
                className="h-full bg-primary shadow-[0_0_15px_rgba(217,255,0,0.5)]"
                style={{ width: `${MOCK_USER.levelProgress}%` }}
              />
            </div>
          </div>

          {/* Quick Access — 4 col */}
          <div className="col-span-12 lg:col-span-4 flex flex-col gap-4">
            <button className="flex-1 bg-primary/10 hover:bg-primary/20 border border-primary/20 text-primary p-4 rounded-xl flex items-center justify-between group transition-all">
              <div className="flex items-center gap-4">
                <span className="material-symbols-outlined text-2xl">event_available</span>
                <span className="font-bold uppercase tracking-tight">Daily Check-in</span>
              </div>
              <span className="material-symbols-outlined group-hover:translate-x-1 transition-transform">arrow_forward</span>
            </button>
            <button className="flex-1 bg-white/5 hover:bg-white/10 text-white p-4 rounded-xl flex items-center justify-between group transition-all border border-transparent">
              <div className="flex items-center gap-4">
                <span className="material-symbols-outlined text-primary text-2xl">casino</span>
                <span className="font-bold uppercase tracking-tight">Spin the Wheel</span>
              </div>
              <span className="material-symbols-outlined group-hover:translate-x-1 transition-transform">arrow_forward</span>
            </button>
          </div>

          {/* Ongoing Tasks — 6 col */}
          <div className="col-span-12 lg:col-span-6 bg-[#161616] rounded-xl p-6">
            <div className="flex items-center justify-between mb-6">
              <h4 className="font-accent text-xl uppercase tracking-wider flex items-center gap-2">
                <span className="size-2 bg-primary rounded-full animate-pulse inline-block" />
                Ongoing Tasks
              </h4>
              <span className="text-xs text-slate-500 font-bold uppercase">{MOCK_ONGOING.length} Remaining</span>
            </div>
            <div className="space-y-3">
              {MOCK_ONGOING.map((task) => (
                <div key={task.id} className="bg-white/[0.03] p-4 rounded-lg flex items-center justify-between hover:bg-white/[0.05] transition-colors cursor-pointer group">
                  <div className="flex items-center gap-4">
                    <div className="size-10 rounded bg-[#0a0a0a] flex items-center justify-center text-primary border border-white/5">
                      <span className="material-symbols-outlined">{task.icon}</span>
                    </div>
                    <div>
                      <p className="font-bold text-sm">{task.title}</p>
                      <p className="text-xs text-slate-500">Earn +{task.pts} PTS</p>
                    </div>
                  </div>
                  <span className="material-symbols-outlined opacity-0 group-hover:opacity-100 transition-opacity">chevron_right</span>
                </div>
              ))}
            </div>
          </div>

          {/* Badges Preview — 6 col */}
          <div className="col-span-12 lg:col-span-6 bg-[#161616] rounded-xl p-6 overflow-hidden">
            <div className="flex items-center justify-between mb-6">
              <h4 className="font-accent text-xl uppercase tracking-wider">Your Badges</h4>
              <button className="text-xs font-bold text-primary uppercase border-b border-primary/20">View Collection</button>
            </div>
            <div className="flex gap-4 overflow-x-auto hide-scrollbar pb-2">
              {MOCK_BADGES.map((badge) => (
                <div
                  key={badge.label}
                  className={`min-w-[100px] flex flex-col items-center gap-2 p-3 bg-white/[0.03] rounded-xl border border-white/5 ${badge.locked ? "opacity-40" : ""}`}
                >
                  <div className={`size-14 rounded-full flex items-center justify-center border ${badge.locked ? "bg-white/5 border-white/10" : "bg-primary/10 border-primary/20"}`}>
                    <span className={`material-symbols-outlined text-3xl ${badge.locked ? "text-white" : "text-primary"}`}>
                      {badge.icon}
                    </span>
                  </div>
                  <span className="text-[10px] font-bold uppercase text-center">{badge.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Featured Campaign + Recently Completed — full row */}
          <div className="col-span-12 grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Featured Campaign — 8 col */}
            <div className="lg:col-span-8 bg-[#161616] rounded-xl p-8 border border-white/5 relative overflow-hidden">
              <div className="flex items-center gap-3 mb-4">
                <span className="bg-primary text-black text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-tighter">Featured Campaigns</span>
                <span className="text-slate-500 text-xs">Ends in 3 days</span>
              </div>
              <h2 className="font-accent text-4xl lg:text-5xl uppercase leading-none mb-4 text-white">
                University Tech Expo<br />Ambassador Program
              </h2>
              <p className="text-slate-400 text-lg mb-10 max-w-xl">
                Promote the upcoming Fall Tech Expo across your social channels and campus groups to earn premium rewards.
              </p>
              <div className="bg-[#0a0a0a]/50 rounded-2xl p-6 border border-white/5">
                <div className="flex justify-between items-start mb-8">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1">
                      Est. Reward <span className="text-primary/60">Est. Budget:</span>
                    </p>
                    <p className="text-primary font-accent text-4xl">450 Coins</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-1">Effort Level</p>
                    <p className="text-white font-accent text-2xl">Moderate</p>
                  </div>
                </div>
                {/* Effort slider */}
                <div className="relative py-4 mb-8">
                  <div className="h-1 bg-white/10 rounded-full w-full" />
                  <div className="absolute top-1/2 -translate-y-1/2 left-1/2 -translate-x-1/2 size-5 bg-primary rounded-full shadow-[0_0_15px_rgba(217,255,0,0.8)] border-4 border-[#0a0a0a]" />
                  <div className="flex justify-between mt-4">
                    <span className="text-[10px] font-bold text-slate-600 uppercase tracking-widest">Low</span>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Medium</span>
                    <span className="text-[10px] font-bold text-slate-600 uppercase tracking-widest">High</span>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-4">
                  <button className="flex-1 bg-primary hover:bg-primary/90 text-black font-bold py-4 rounded-xl uppercase tracking-tighter transition-colors">Accept Campaign</button>
                  <button className="sm:w-1/3 bg-white/5 hover:bg-white/10 text-slate-400 font-bold py-4 rounded-xl uppercase tracking-tighter border border-white/5 transition-colors">Reject</button>
                </div>
              </div>
            </div>

            {/* Recently Completed — 4 col */}
            <div className="lg:col-span-4 bg-[#161616] rounded-xl p-6 flex flex-col">
              <div className="flex items-center justify-between mb-6">
                <h4 className="font-accent text-xl uppercase tracking-wider">Recently Completed</h4>
              </div>
              <div className="flex flex-col gap-3">
                {/* Weekly Activity */}
                <div className="mb-8">
                  <h5 className="font-accent text-xs uppercase tracking-widest text-slate-500 mb-4">Weekly Activity</h5>
                  <div className="space-y-3">
                    {WEEKLY.map((d) => (
                      <div key={d.day} className="flex items-center gap-3">
                        <span className="text-[10px] font-bold text-slate-500 w-8">{d.day}</span>
                        <div className="flex-1 h-2 bg-white/5 rounded-full overflow-hidden">
                          <div className={`h-full ${d.opacity}`} style={{ width: `${d.pct}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                {/* Completed tasks */}
                {MOCK_COMPLETED.map((task) => (
                  <div key={task.id} className="flex items-center justify-between p-4 bg-[#0a0a0a] rounded-lg border border-white/5">
                    <div className="flex items-center gap-3">
                      <span className="material-symbols-outlined text-primary">check_circle</span>
                      <div>
                        <p className="text-sm font-bold">{task.title}</p>
                        <p className="text-[10px] text-slate-500 uppercase tracking-tighter">Completed {task.time}</p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-primary">+{task.pts} PTS</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

        </div>
      </main>
    </div>
  );
}
