import Link from "next/link";
import HeroIntro from "../components/HeroIntro";
import BrandScroll from "../components/BrandScroll";
import BlueprintScroll from "../components/BlueprintScroll";
import BentoScroll from "../components/BentoScroll";

export const metadata = {
  title: "Grove Growth | Architecting Student Influence",
  description: "Become a Campus Ambassador. Complete brand campaigns, earn points, climb leaderboards, and unlock rewards.",
};
const ACTIVITY_FEED = [
  { task: "Adobe Workshop", pts: "+250 PTS", time: "2h ago" },
  { task: "Spotify Social Post", pts: "+100 PTS", time: "Yesterday" },
  { task: "Nike Launch Event", pts: "+500 PTS", time: "2 days ago" },
  { task: "Red Bull Sampling", pts: "+150 PTS", time: "3 days ago" },
];

const TOP_AMBASSADORS = [
  { rank: "01", name: "Parsh J.", pts: "4.2k PTS", top: true },
  { rank: "02", name: "Alex M.", pts: "3.8k PTS", top: false },
  { rank: "03", name: "Sarah K.", pts: "3.5k PTS", top: false },
  { rank: "04", name: "Leo W.", pts: "3.1k PTS", top: false },
  { rank: "05", name: "Mia C.", pts: "2.9k PTS", top: false },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#080808] text-[#f5f6f8] font-body selection:bg-primary selection:text-black">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200" />

      {/* ── NAVBAR ── */}
      <nav className="fixed top-0 w-full z-50 bg-[#080808]/80 backdrop-blur-xl border-b border-[#222222] shadow-[0_0_20px_rgba(204,255,0,0.05)]">
        <div className="flex justify-between items-center px-8 h-20 w-full max-w-7xl mx-auto font-headline tracking-tight">
          <div className="text-xl font-black tracking-tighter text-primary uppercase">
            Grove Growth
          </div>
          <div className="hidden md:flex gap-8 items-center">
            <a className="text-primary font-bold border-b-2 border-primary pb-1" href="#features">Features</a>
            <a className="text-[#94a3b8] hover:text-white transition-colors" href="#process">Process</a>
            <a className="text-[#94a3b8] hover:text-white transition-colors" href="#ambassadors">Ambassadors</a>
            <a className="text-[#94a3b8] hover:text-white transition-colors" href="#impact">Impact</a>
          </div>
          <div className="flex gap-4 items-center">
            <Link href="/login" className="text-[#94a3b8] hover:text-white font-medium px-4 py-2 transition-all">Login</Link>
            <Link href="/register" className="bg-primary text-black font-bold px-6 py-2.5 rounded-full hover:scale-95 active:scale-90 transition-transform">
              Register
            </Link>
          </div>
        </div>
      </nav>

      {/* ── HERO ── */}
      <HeroIntro />

      {/* ── BRAND SCROLL ── */}
      <BrandScroll />

      {/* ── HOW IT WORKS (SCROLL SEQUENCE) ── */}
      <div id="process">
        <BlueprintScroll />
      </div>

      {/* ── BENTO VALUE PROP (ANIMATED) ── */}
      <BentoScroll />

      {/* ── GAMIFICATION SECTION ── */}
      <section id="ambassadors" className="py-12 md:py-16 bg-[#0c0c0c]">
        <div className="max-w-7xl mx-auto px-8">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-8 mb-8">
            <div className="flex-1 max-w-3xl">
              <span className="font-label uppercase tracking-[0.4em] text-primary text-xs">Gamification</span>
              <h2 className="font-headline text-4xl md:text-5xl lg:text-[3.5rem] font-black mt-4 leading-[1.1] tracking-tight">
                Stay motivated with a fully <span className="italic">gamified experience</span>
              </h2>
            </div>
            <div className="md:max-w-sm shrink-0">
              <p className="text-[#94a3b8] text-sm md:text-base leading-relaxed border-l-2 border-primary/30 pl-5 py-1">
                Unlock achievements, climb ranks, and turn your brand advocacy into a rewarding journey.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
            {/* Activity Feed — 4 col */}
            <div className="md:col-span-4 bg-[#121212] border border-[#222222] rounded-3xl p-5 md:p-6 hover:border-primary hover:shadow-[0_0_20px_rgba(204,255,0,0.15)] transition-all flex flex-col h-[360px]">
              <div className="flex items-center justify-between mb-4">
                <h4 className="font-headline text-lg font-bold">Activity Feed</h4>
                <span className="material-symbols-outlined text-primary text-sm">history</span>
              </div>
              <div className="space-y-3 flex-1 overflow-hidden">
                {ACTIVITY_FEED.map((item, i) => (
                  <div key={i} className="flex items-center justify-between p-3 bg-[#080808]/50 rounded-2xl border border-[#222222]/50">
                    <div className="flex items-center gap-3">
                      <span className="material-symbols-outlined text-primary text-sm">check_circle</span>
                      <div>
                        <p className="text-xs font-bold">{item.task}</p>
                        <p className="text-[9px] text-[#94a3b8] uppercase">{item.time}</p>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold text-primary">{item.pts}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Leaderboard — 5 col */}
            <div className="md:col-span-5 bg-[#121212] border border-[#222222] rounded-3xl p-5 md:p-6 hover:border-primary hover:shadow-[0_0_20px_rgba(204,255,0,0.15)] transition-all flex flex-col h-[360px]">
              <div className="flex items-center justify-between mb-4">
                <h4 className="font-headline text-lg font-bold">Top Ambassadors</h4>
                <span className="bg-primary/20 text-primary text-[9px] px-2 py-1 rounded-full font-bold uppercase">Weekly</span>
              </div>
              <div className="space-y-2 flex-1 overflow-hidden">
                {TOP_AMBASSADORS.map((a) => (
                  <div key={a.rank} className={`flex items-center gap-3 p-3 rounded-2xl font-bold text-sm ${a.top ? "bg-primary text-black" : "bg-[#080808]/50 border border-[#222222]/50"}`}>
                    <span className={`w-5 text-center text-xs ${!a.top ? "text-[#94a3b8]" : ""}`}>{a.rank}</span>
                    <div className={`w-8 h-8 rounded-full ${a.top ? "bg-black/10 border border-black/10" : "bg-[#1a1a1a]"}`} />
                    <span className="flex-1">{a.name}</span>
                    <span className={`text-xs ${!a.top ? "text-[#94a3b8]" : ""}`}>{a.pts}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Badges + Spin Wheel — 3 col */}
            <div className="md:col-span-3 flex flex-col gap-4 h-[360px]">
              {/* Badges */}
              <div className="bg-[#121212] border border-[#222222] rounded-3xl p-4 md:p-5 flex-1 hover:border-primary hover:shadow-[0_0_20px_rgba(204,255,0,0.15)] transition-all overflow-hidden flex flex-col">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="font-headline text-base font-bold">Badges</h4>
                </div>
                <div className="grid grid-cols-2 gap-2 flex-1">
                  {[
                    { icon: "workspace_premium", label: "Early Bird", locked: false },
                    { icon: "local_fire_department", label: "Streak", locked: false },
                    { icon: "lock", label: "Master", locked: true },
                    { icon: "lock", label: "Legend", locked: true },
                  ].map((badge) => (
                    <div
                      key={badge.label}
                      className={`aspect-square bg-[#080808]/50 rounded-2xl border flex flex-col items-center justify-center p-2 text-center transition-colors ${badge.locked ? "border-[#222222]/50 opacity-30" : "border-[#222222]/50 hover:border-primary"}`}
                    >
                      <span className={`material-symbols-outlined text-2xl mb-1 ${badge.locked ? "text-[#94a3b8]" : "text-primary"}`}>
                        {badge.icon}
                      </span>
                      <span className="text-[7px] font-label uppercase tracking-widest">{badge.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Spin Wheel */}
              <div className="bg-primary border border-primary rounded-3xl p-4 flex-1 flex flex-col items-center justify-center text-black cursor-pointer hover:shadow-[0_0_20px_rgba(204,255,0,0.15)] relative overflow-hidden group">
                <div className="relative z-10 text-center">
                  <div className="w-16 h-16 rounded-full bg-black/10 border-2 border-black/20 flex items-center justify-center mb-2 mx-auto animate-spin" style={{ animationDuration: "10s" }}>
                    <div className="absolute inset-1 bg-primary rounded-full flex items-center justify-center border-2 border-black/10">
                      <span className="material-symbols-outlined text-xl">casino</span>
                    </div>
                  </div>
                  <h4 className="font-headline font-black uppercase text-xs tracking-tighter italic">Spin the Wheel</h4>
                  <p className="text-[8px] font-bold opacity-70">DAILY REWARDS</p>
                </div>
                <div className="absolute -right-4 -bottom-4 opacity-10">
                  <span className="material-symbols-outlined text-[80px]">stars</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── SECURITY ── */}
      <section id="impact" className="py-24 px-8 max-w-5xl mx-auto text-center">
        <div className="inline-flex items-center gap-2 bg-[#121212] px-6 py-3 rounded-full border border-[#222222] mb-10">
          <span className="material-symbols-outlined text-primary text-sm">verified_user</span>
          <span className="font-label text-xs uppercase tracking-widest">Enterprise-Grade Security</span>
        </div>
        <div className="grid md:grid-cols-2 gap-12">
          <div>
            <h3 className="font-headline text-2xl font-bold mb-4">Secure Verification</h3>
            <p className="text-[#94a3b8] leading-relaxed">Our multi-layered ID verification protocol ensures only active, genuine students enter the network.</p>
          </div>
          <div>
            <h3 className="font-headline text-2xl font-bold mb-4">Verified Network</h3>
            <p className="text-[#94a3b8] leading-relaxed">Join a curated elite circle of ambassadors who represent global standards of brand excellence.</p>
          </div>
        </div>
      </section>

      {/* ── FINAL CTA ── */}
      <section className="py-24 px-8">
        <div className="max-w-5xl mx-auto bg-primary text-black rounded-[3rem] p-12 md:p-20 text-center relative overflow-hidden group">
          <div className="absolute -top-10 -right-10 w-40 h-40 bg-white/20 rounded-full blur-3xl group-hover:scale-150 transition-transform duration-700" />
          <div className="relative z-10">
            <h2 className="font-headline text-4xl md:text-6xl font-black mb-8 italic uppercase leading-none">
              Start Your Ambassador <br /> Journey Today
            </h2>
            <Link href="/register" className="bg-black text-white font-bold px-10 py-5 rounded-full text-xl hover:scale-105 transition-transform inline-block">
              Register Now
            </Link>
          </div>
        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer className="bg-[#080808] border-t border-[#222222] py-12">
        <div className="flex flex-col md:flex-row justify-between items-center px-8 max-w-7xl mx-auto w-full gap-8 font-label uppercase tracking-[0.2em] text-[0.75rem]">
          <div className="text-lg font-black text-white">Grove Growth</div>
          <div className="flex flex-wrap justify-center gap-8">
            {["Privacy Policy","Terms of Service","Cookie Settings","Contact Support"].map((item) => (
              <a key={item} href="#" className="text-slate-500 hover:text-primary hover:tracking-[0.3em] transition-all duration-500">{item}</a>
            ))}
          </div>
          <div className="flex gap-4">
            <div className="w-10 h-10 rounded-full border border-[#222222] flex items-center justify-center hover:border-primary transition-colors cursor-pointer group">
              <span className="material-symbols-outlined text-slate-500 group-hover:text-primary transition-colors">public</span>
            </div>
            <div className="w-10 h-10 rounded-full border border-[#222222] flex items-center justify-center hover:border-primary transition-colors cursor-pointer group">
              <span className="material-symbols-outlined text-slate-500 group-hover:text-primary transition-colors">group</span>
            </div>
          </div>
        </div>
        <div className="max-w-7xl mx-auto px-8 mt-12 text-center md:text-left text-slate-600 font-label tracking-widest text-[10px]">
          © 2024 Grove Growth. Architecting the future of student influence.
        </div>
      </footer>
    </div>
  );
}
