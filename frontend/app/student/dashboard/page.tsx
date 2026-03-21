import StudentSidebar from "@/components/navigation/StudentSidebar";
import ProgressBar from "@/components/ui/ProgressBar";
import SectionLabel from "@/components/ui/SectionLabel";
import Link from "next/link";

// Mock data — replace with API calls
const MOCK_USER = { name: "PARSH", totalPts: 2450, level: 12, levelName: "Explorer", nextLevel: "Elite", ptsToNext: 150, levelProgress: 75 };
const MOCK_ONGOING = [
  { id: "1", title: "Finish UI/UX Module 4", pts: 250, icon: "menu_book" },
  { id: "2", title: "Algorithmic Challenge", pts: 500, icon: "code" },
];
const MOCK_BADGES = [
  { icon: "workspace_premium", label: "Early Bird", unlocked: true },
  { icon: "local_fire_department", label: "7 Day Streak", unlocked: true },
  { icon: "lock", label: "Top 1%", unlocked: false },
  { icon: "lock", label: "Master", unlocked: false },
];
const MOCK_COMPLETED = [
  { id: "1", title: "Intro to Typography", pts: 100, time: "2h ago" },
  { id: "2", title: "Vector Mastery Quiz", pts: 50, time: "Yesterday" },
];
const WEEKLY_ACTIVITY = [
  { day: "MON", pct: 45 }, { day: "TUE", pct: 85 },
  { day: "WED", pct: 60 }, { day: "THU", pct: 30 }, { day: "FRI", pct: 70 },
];
const FEATURED_CAMPAIGN = {
  label: "Featured Campaigns",
  endsIn: "3 days",
  title: "University Tech Expo Ambassador Program",
  desc: "Promote the upcoming Fall Tech Expo across your social channels and campus groups to earn premium rewards.",
  reward: "450 Coins",
  effort: "Moderate",
  effortPct: 50,
};

export const metadata = { title: "Dashboard — Grove Growth" };

export default function StudentDashboard() {
  return (
    <div className="min-h-screen bg-[#080808]">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200" />
      <StudentSidebar />

      <main className="lg:ml-20 p-4 lg:p-8 pb-24 lg:pb-8 max-w-7xl mx-auto">
        {/* ── HEADER ── */}
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <h1 className="font-accent text-4xl lg:text-6xl font-extrabold tracking-tight leading-none mb-2">
              WELCOME BACK,<br />
              <span className="text-[#ccff00] uppercase">{MOCK_USER.name}!</span>
            </h1>
            <p className="text-slate-400 text-lg">You&apos;re in the top 5% this week. Keep crushing it.</p>
          </div>
          {/* Total points card */}
          <div className="bg-[#ccff00] p-6 rounded-2xl flex items-center justify-between min-w-[280px] shadow-[0_0_30px_rgba(204,255,0,0.15)]">
            <div>
              <p className="text-black font-bold uppercase text-[0.65rem] tracking-widest opacity-70 font-label">Total Earnings</p>
              <p className="text-black font-accent text-4xl leading-none font-black">
                {MOCK_USER.totalPts.toLocaleString()}{" "}
                <span className="text-2xl font-body font-bold">PTS</span>
              </p>
            </div>
            <div className="bg-black/10 p-2 rounded-xl">
              <span className="material-symbols-outlined text-black text-3xl">database</span>
            </div>
          </div>
        </header>

        {/* ── BENTO GRID ── */}
        <div className="bento-grid">

          {/* Level & Progress — 8 cols */}
          <div className="col-span-12 lg:col-span-8 bg-[#121212] rounded-2xl p-8 flex flex-col justify-between border border-[#222222]">
            <div className="flex justify-between items-start mb-6">
              <div>
                <h3 className="font-accent text-3xl uppercase leading-none mb-1 font-extrabold">
                  Level {MOCK_USER.level} {MOCK_USER.levelName}
                </h3>
                <p className="text-slate-500 font-medium text-sm">{MOCK_USER.ptsToNext} pts until Level {MOCK_USER.level + 1} {MOCK_USER.nextLevel}</p>
              </div>
              <div className="font-accent text-[#ccff00] text-4xl font-black">{MOCK_USER.levelProgress}%</div>
            </div>
            <ProgressBar percent={MOCK_USER.levelProgress} height="h-4" />
          </div>

          {/* Quick Actions — 4 cols */}
          <div className="col-span-12 lg:col-span-4 flex flex-col gap-4">
            <Link href="/student/dashboard" className="flex-1 bg-[#ccff00]/10 hover:bg-[#ccff00]/20 border border-[#ccff00]/20 text-[#ccff00] p-4 rounded-2xl flex items-center justify-between group transition-all">
              <div className="flex items-center gap-4">
                <span className="material-symbols-outlined text-2xl">event_available</span>
                <span className="font-body font-bold uppercase tracking-tight text-sm">Daily Check-in</span>
              </div>
              <span className="material-symbols-outlined group-hover:translate-x-1 transition-transform">arrow_forward</span>
            </Link>
            <Link href="/student/dashboard" className="flex-1 bg-white/5 hover:bg-white/10 text-white p-4 rounded-2xl flex items-center justify-between group transition-all border border-transparent">
              <div className="flex items-center gap-4">
                <span className="material-symbols-outlined text-[#ccff00] text-2xl">casino</span>
                <span className="font-body font-bold uppercase tracking-tight text-sm">Spin the Wheel</span>
              </div>
              <span className="material-symbols-outlined group-hover:translate-x-1 transition-transform">arrow_forward</span>
            </Link>
          </div>

          {/* Ongoing Tasks — 6 cols */}
          <div className="col-span-12 lg:col-span-6 bg-[#121212] rounded-2xl p-6 border border-[#222222]">
            <div className="flex items-center justify-between mb-6">
              <h4 className="font-accent text-xl uppercase tracking-wider font-bold flex items-center gap-2">
                <span className="w-2 h-2 bg-[#ccff00] rounded-full neon-ping inline-block" />
                Ongoing Tasks
              </h4>
              <span className="font-label text-[0.65rem] text-slate-500 uppercase tracking-widest">{MOCK_ONGOING.length} Remaining</span>
            </div>
            <div className="space-y-3">
              {MOCK_ONGOING.map((task) => (
                <Link key={task.id} href={`/student/tasks/${task.id}`} className="bg-white/[0.03] p-4 rounded-xl flex items-center justify-between hover:bg-white/[0.06] transition-colors cursor-pointer group border border-transparent hover:border-[#ccff00]/10">
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-lg bg-[#080808] flex items-center justify-center text-[#ccff00] border border-[#222222]">
                      <span className="material-symbols-outlined text-lg">{task.icon}</span>
                    </div>
                    <div>
                      <p className="font-body font-bold text-sm">{task.title}</p>
                      <p className="font-label text-[0.65rem] text-slate-500 uppercase tracking-wider">Earn +{task.pts} PTS</p>
                    </div>
                  </div>
                  <span className="material-symbols-outlined opacity-0 group-hover:opacity-100 transition-opacity text-slate-400">chevron_right</span>
                </Link>
              ))}
            </div>
            <Link href="/student/tasks" className="mt-4 flex items-center gap-1 font-label text-[0.65rem] text-[#ccff00] uppercase tracking-widest hover:brightness-125 transition-all">
              Browse All Tasks <span className="material-symbols-outlined text-xs">arrow_forward</span>
            </Link>
          </div>

          {/* Your Badges — 6 cols */}
          <div className="col-span-12 lg:col-span-6 bg-[#121212] rounded-2xl p-6 overflow-hidden border border-[#222222]">
            <div className="flex items-center justify-between mb-6">
              <h4 className="font-accent text-xl uppercase tracking-wider font-bold">Your Badges</h4>
              <Link href="/student/profile" className="font-label text-[0.65rem] font-bold text-[#ccff00] uppercase border-b border-[#ccff00]/20 hover:brightness-125 transition-all">
                View Collection
              </Link>
            </div>
            <div className="flex gap-4 overflow-x-auto hide-scrollbar pb-2">
              {MOCK_BADGES.map((badge) => (
                <div
                  key={badge.label}
                  className={`min-w-[90px] flex flex-col items-center gap-2 p-3 rounded-2xl border ${
                    badge.unlocked ? "border-[#ccff00]/20 bg-[#ccff00]/5" : "border-[#222222] bg-white/[0.02] opacity-40"
                  }`}
                >
                  <div className={`w-12 h-12 rounded-full flex items-center justify-center ${badge.unlocked ? "bg-[#ccff00]/10" : "bg-white/5"}`}>
                    <span className={`material-symbols-outlined text-2xl ${badge.unlocked ? "text-[#ccff00]" : "text-slate-600"}`}>
                      {badge.icon}
                    </span>
                  </div>
                  <span className="font-label text-[0.55rem] font-bold uppercase text-center leading-tight">{badge.label}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Featured Campaign — 8 cols */}
          <div className="col-span-12 lg:col-span-8 bg-[#121212] rounded-2xl p-8 border border-[#222222] relative overflow-hidden">
            <div className="flex items-center gap-3 mb-4">
              <span className="bg-[#ccff00] text-black font-label text-[0.6rem] font-bold px-3 py-1 rounded-full uppercase tracking-tighter">
                {FEATURED_CAMPAIGN.label}
              </span>
              <span className="text-slate-500 text-xs">Ends in {FEATURED_CAMPAIGN.endsIn}</span>
            </div>
            <h2 className="font-accent text-3xl lg:text-4xl uppercase leading-none mb-4 font-extrabold tracking-tighter">
              {FEATURED_CAMPAIGN.title}
            </h2>
            <p className="text-slate-400 text-base mb-8 max-w-xl">{FEATURED_CAMPAIGN.desc}</p>

            <div className="bg-[#080808]/60 rounded-2xl p-6 border border-[#222222]">
              <div className="flex justify-between items-start mb-6">
                <div>
                  <p className="font-label text-[0.6rem] tracking-widest text-slate-500 mb-1 uppercase">Est. Reward</p>
                  <p className="text-[#ccff00] font-accent text-4xl font-black">{FEATURED_CAMPAIGN.reward}</p>
                </div>
                <div className="text-right">
                  <p className="font-label text-[0.6rem] tracking-widest text-slate-500 mb-1 uppercase">Effort Level</p>
                  <p className="text-white font-accent text-2xl font-bold">{FEATURED_CAMPAIGN.effort}</p>
                </div>
              </div>
              {/* Effort slider visual */}
              <div className="relative py-4 mb-6">
                <div className="h-0.5 bg-white/10 rounded-full w-full" />
                <div
                  className="absolute top-1/2 -translate-y-1/2 w-4 h-4 bg-[#ccff00] rounded-full shadow-[0_0_15px_rgba(204,255,0,0.8)] border-4 border-[#080808]"
                  style={{ left: `${FEATURED_CAMPAIGN.effortPct - 2}%` }}
                />
                <div className="flex justify-between mt-3">
                  <span className="font-label text-[0.6rem] text-slate-600 uppercase tracking-widest">Low</span>
                  <span className="font-label text-[0.6rem] text-slate-400 uppercase tracking-widest">Medium</span>
                  <span className="font-label text-[0.6rem] text-slate-600 uppercase tracking-widest">High</span>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <button className="flex-1 bg-[#ccff00] hover:bg-[#beee00] text-black font-body font-bold py-3 rounded-xl uppercase tracking-tighter transition-colors text-sm">
                  Accept Campaign
                </button>
                <button className="sm:w-1/3 bg-white/5 hover:bg-white/10 text-slate-400 font-body font-bold py-3 rounded-xl uppercase tracking-tighter border border-white/5 transition-colors text-sm">
                  Reject
                </button>
              </div>
            </div>
          </div>

          {/* Recently Completed — 4 cols */}
          <div className="col-span-12 lg:col-span-4 bg-[#121212] rounded-2xl p-6 flex flex-col border border-[#222222]">
            <h4 className="font-accent text-xl uppercase tracking-wider font-bold mb-6">Recently Completed</h4>
            {/* Weekly Activity */}
            <div className="mb-6">
              <SectionLabel className="mb-4">Weekly Activity</SectionLabel>
              <div className="space-y-3">
                {WEEKLY_ACTIVITY.map((d) => (
                  <div key={d.day} className="flex items-center gap-3">
                    <span className="font-label text-[0.6rem] font-bold text-slate-500 w-8">{d.day}</span>
                    <div className="flex-1 h-2 bg-white/5 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#ccff00] rounded-full"
                        style={{ width: `${d.pct}%`, opacity: d.pct > 70 ? 1 : d.pct > 50 ? 0.7 : d.pct > 30 ? 0.6 : 0.4 }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
            {/* Completed tasks */}
            <div className="space-y-3">
              {MOCK_COMPLETED.map((task) => (
                <div key={task.id} className="flex items-center justify-between p-4 bg-[#080808] rounded-xl border border-[#222222]">
                  <div className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-[#ccff00] text-lg">check_circle</span>
                    <div>
                      <p className="text-sm font-bold">{task.title}</p>
                      <p className="font-label text-[0.6rem] text-slate-500 uppercase tracking-tighter">Completed {task.time}</p>
                    </div>
                  </div>
                  <span className="font-label text-xs font-bold text-[#ccff00]">+{task.pts} PTS</span>
                </div>
              ))}
            </div>
          </div>

        </div>
      </main>
    </div>
  );
}
