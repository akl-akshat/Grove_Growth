import Link from "next/link";
import NeonButton from "@/components/ui/NeonButton";

const BRANDS = ["APPLE", "RED BULL", "THE NORTH FACE", "SPOTIFY", "NIKE", "ADOBE", "SAMSUNG", "UNILEVER"];

const HOW_IT_WORKS = [
  { step: "01", title: "Register & Verify", desc: "Upload student ID for instant verification." },
  { step: "02", title: "Browse Campaigns", desc: "Filter by brands and interest categories." },
  { step: "03", title: "Enroll & Activate", desc: "Single-click activation for selected tasks." },
  { step: "04", title: "Submit Proof", desc: "Link socials or upload evidence files." },
  { step: "05", title: "Earn & Redeem", desc: "Get approved and unlock marketplace rewards." },
];

const ACTIVITY_FEED = [
  { task: "Adobe Workshop", pts: "+290 PTS", time: "1 MIN AGO" },
  { task: "Spotify Social Post", pts: "+190 PTS", time: "4 MIN AGO" },
  { task: "Nike Launch Event", pts: "+800 PTS", time: "12 MIN AGO" },
  { task: "Red Bull Sampling", pts: "+180 PTS", time: "1 HR AGO" },
];

const TOP_AMBASSADORS = [
  { rank: "01", name: "Parsh J.", pts: "4.2k" },
  { rank: "02", name: "Alex M.", pts: "3.8k" },
  { rank: "03", name: "Sarah K.", pts: "3.5k" },
  { rank: "04", name: "Leo W.", pts: "3.1k" },
  { rank: "05", name: "Mia C.", pts: "2.9k" },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#080808] text-[#f5f6f8]">
      {/* Google Material Symbols */}
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200"
      />

      {/* ── NAVBAR ── */}
      <header className="fixed top-0 left-0 right-0 z-50 bg-[#080808]/80 backdrop-blur-xl border-b border-[#222222]/50">
        <div className="max-w-7xl mx-auto px-6 lg:px-10 h-16 flex items-center justify-between">
          {/* Logo */}
          <span className="font-headline font-black text-[#ccff00] italic text-xl tracking-tighter">
            GROVEgrowth
          </span>
          {/* Nav links */}
          <nav className="hidden md:flex items-center gap-8">
            {["Features", "Process", "Ambassadors", "Impact"].map((item) => (
              <a
                key={item}
                href={`#${item.toLowerCase()}`}
                className="font-label text-xs tracking-widest text-slate-400 hover:text-white uppercase transition-colors"
              >
                {item}
              </a>
            ))}
          </nav>
          {/* Actions */}
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="font-label text-xs tracking-widest text-slate-300 hover:text-white uppercase transition-colors hidden sm:block"
            >
              Login
            </Link>
            <Link href="/register">
              <NeonButton size="sm">Register</NeonButton>
            </Link>
          </div>
        </div>
      </header>

      {/* ── HERO ── */}
      <section id="features" className="pt-32 pb-24 px-6 lg:px-10 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          {/* Left: Copy */}
          <div>
            <p className="font-label text-[0.65rem] tracking-[0.3em] text-[#94a3b8] uppercase mb-6">
              Engineered for Influence
            </p>
            <h1 className="font-accent text-5xl md:text-6xl lg:text-7xl font-extrabold leading-[0.9] tracking-tighter mb-6">
              Become a<br />
              Campus{" "}
              <span className="text-[#ccff00] italic">Ambassador.</span>
              <br />
              Earn Points.
              <br />
              Unlock Rewards.
            </h1>
            <p className="text-[#94a3b8] text-lg max-w-lg mb-10">
              Complete brand campaigns, earn points, climb leaderboards, and redeem
              exciting rewards—all in one high-performance platform.
            </p>
            <div className="flex flex-wrap gap-4">
              <Link href="/register">
                <NeonButton size="lg">
                  Register Now
                  <span className="material-symbols-outlined text-base">arrow_forward</span>
                </NeonButton>
              </Link>
              <a href="#features">
                <NeonButton size="lg" variant="ghost">
                  Explore Brands
                </NeonButton>
              </a>
            </div>
          </div>

          {/* Right: Floating rank card */}
          <div className="hidden lg:flex items-center justify-center">
            <div className="relative">
              {/* Mock app UI card */}
              <div className="bg-[#121212] border border-[#222222] rounded-3xl p-8 w-[340px] shadow-[0_0_80px_rgba(204,255,0,0.08)]">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <p className="font-label text-[0.6rem] tracking-widest text-[#94a3b8] uppercase">Global Rank</p>
                    <p className="font-accent text-5xl font-black text-[#ccff00]">#42</p>
                  </div>
                  <div className="w-14 h-14 rounded-full bg-[#ccff00]/10 border border-[#ccff00]/30 flex items-center justify-center">
                    <span className="material-symbols-outlined text-[#ccff00] text-2xl">workspace_premium</span>
                  </div>
                </div>
                <ProgressBar percent={72} />
                <p className="font-label text-[0.6rem] tracking-widest text-[#94a3b8] mt-3 uppercase">
                  168 pts away to Gold Tier
                </p>
              </div>
              {/* Floating badge */}
              <div className="absolute -bottom-4 -right-4 bg-[#ccff00] text-black rounded-2xl px-4 py-2 font-label text-xs font-black uppercase tracking-tight">
                +2,450 PTS
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── BRAND SCROLL ── */}
      <section className="py-8 border-y border-[#222222]/50 overflow-hidden">
        <div className="flex animate-none">
          <div className="flex items-center gap-16 whitespace-nowrap px-10 hide-scrollbar overflow-x-auto w-full">
            {BRANDS.concat(BRANDS).map((brand, i) => (
              <span
                key={i}
                className="font-headline font-black text-slate-700 hover:text-slate-400 transition-colors text-lg tracking-tighter shrink-0 cursor-default"
              >
                {brand}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ── HOW IT WORKS ── */}
      <section id="process" className="py-24 px-6 lg:px-10 max-w-7xl mx-auto">
        <div className="text-center mb-16">
          <p className="font-label text-[0.65rem] tracking-[0.3em] text-[#94a3b8] uppercase mb-4">
            The Protocol
          </p>
          <h2 className="font-accent text-4xl md:text-5xl font-extrabold tracking-tighter">
            5-Step Ambassador{" "}
            <span className="italic text-[#ccff00]">Blueprint</span>
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5 gap-6">
          {HOW_IT_WORKS.map((item) => (
            <div
              key={item.step}
              className="bg-[#121212] border border-[#222222] rounded-2xl p-6 hover:border-[#ccff00]/20 transition-colors group"
            >
              <div className="w-8 h-8 rounded bg-[#ccff00]/10 border border-[#ccff00]/20 flex items-center justify-center mb-4">
                <span className="font-label text-[0.65rem] text-[#ccff00] font-bold tracking-widest">
                  {item.step}
                </span>
              </div>
              <h3 className="font-headline font-bold text-sm mb-2 group-hover:text-[#ccff00] transition-colors">
                {item.title}
              </h3>
              <p className="text-slate-500 text-xs leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── BENEFITS ── */}
      <section className="py-24 px-6 lg:px-10 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Left: Earn copy */}
          <div className="bg-[#121212] border border-[#222222] rounded-3xl p-10">
            <p className="font-label text-[0.65rem] tracking-[0.3em] text-[#94a3b8] uppercase mb-4">
              Professional Growth
            </p>
            <h2 className="font-accent text-4xl font-extrabold tracking-tighter leading-tight mb-4">
              Earn While You <span className="text-[#ccff00] italic">Learn.</span>
            </h2>
            <p className="text-slate-400 text-base leading-relaxed mb-8">
              Build real-world marketing experience with global top-tier brands while earning
              income on your own schedule.
            </p>
            <div className="bg-[#1a1a1a] rounded-xl p-6 border border-[#222222]">
              <div className="flex items-center justify-between mb-3">
                <p className="font-label text-[0.6rem] tracking-widest text-slate-500 uppercase">Top 1% Region</p>
                <p className="font-label text-[0.6rem] tracking-widest text-[#ccff00] uppercase">98th Percentile</p>
              </div>
              <ProgressBar percent={98} />
            </div>
          </div>

          {/* Right: two stacked cards */}
          <div className="flex flex-col gap-6">
            {/* Gamified */}
            <div className="bg-[#ccff00] rounded-3xl p-8 flex flex-col gap-2">
              <span className="material-symbols-outlined text-black text-3xl">casino</span>
              <p className="font-label text-[0.65rem] tracking-[0.2em] text-black/70 uppercase font-bold">
                Gamified
              </p>
              <p className="font-headline font-bold text-black text-sm leading-relaxed">
                Spin wheels, unlock badges, and level up your influence.
              </p>
            </div>

            {/* Rewards marketplace */}
            <div className="bg-[#121212] border border-[#222222] rounded-3xl p-8 flex items-center justify-between">
              <div>
                <h3 className="font-accent text-2xl font-extrabold tracking-tighter mb-2">
                  REWARDS{" "}
                  <span className="text-[#ccff00] italic">MARKETPLACE.</span>
                </h3>
                <p className="text-slate-400 text-sm mb-6 max-w-xs">
                  Redeem earned points for limited-edition swag, exclusive vouchers, and event
                  access.
                </p>
                <Link href="/register">
                  <NeonButton size="sm" variant="ghost">
                    Browse Store
                  </NeonButton>
                </Link>
              </div>
              <div className="hidden lg:flex w-20 h-20 bg-[#1a1a1a] rounded-2xl items-center justify-center">
                <span className="material-symbols-outlined text-[#ccff00] text-3xl">redeem</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── GAMIFICATION PREVIEW ── */}
      <section id="ambassadors" className="py-24 px-6 lg:px-10 max-w-7xl mx-auto">
        <div className="mb-16">
          <p className="font-label text-[0.65rem] tracking-[0.3em] text-[#94a3b8] uppercase mb-4">
            Gamification
          </p>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-end">
            <h2 className="font-accent text-4xl md:text-5xl font-extrabold tracking-tighter leading-tight">
              Stay motivated with a<br />
              fully{" "}
              <span className="italic text-[#ccff00]">gamified experience</span>
            </h2>
            <p className="text-slate-400 text-base max-w-sm">
              Unlock achievements, climb ranks, and turn your brand advocacy into a rewarding
              journey.
            </p>
          </div>
        </div>

        {/* Preview grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Activity Feed */}
          <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
            <div className="flex items-center justify-between mb-5">
              <p className="font-headline font-bold text-sm">Activity Feed</p>
              <span className="material-symbols-outlined text-[#ccff00] text-sm">bolt</span>
            </div>
            <div className="space-y-3">
              {ACTIVITY_FEED.map((item, i) => (
                <div key={i} className="flex items-center justify-between py-2 border-b border-[#222222]/50 last:border-0">
                  <div>
                    <p className="text-xs font-medium text-[#f5f6f8]">{item.task}</p>
                    <p className="font-label text-[0.6rem] text-slate-600 uppercase tracking-widest">{item.time}</p>
                  </div>
                  <span className="font-label text-[0.6rem] text-[#ccff00] font-bold">{item.pts}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Top Ambassadors */}
          <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
            <div className="flex items-center justify-between mb-5">
              <p className="font-headline font-bold text-sm">Top Ambassadors</p>
              <span className="font-label text-[0.6rem] text-[#ccff00] border border-[#ccff00]/30 px-2 py-0.5 rounded uppercase font-bold">
                Weekly
              </span>
            </div>
            <div className="space-y-3">
              {TOP_AMBASSADORS.map((a, i) => (
                <div
                  key={i}
                  className={`flex items-center justify-between py-2 ${
                    i === 0 ? "bg-[#ccff00]/5 rounded-lg px-2" : ""
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className={`font-label text-xs font-bold ${i === 0 ? "text-[#ccff00]" : "text-slate-600"}`}>
                      {a.rank}
                    </span>
                    <div className="w-6 h-6 rounded-full bg-[#1a1a1a] border border-[#333333]" />
                    <span className="text-sm font-medium">{a.name}</span>
                  </div>
                  <span className="font-label text-xs text-slate-400 font-bold">{a.pts} PTS</span>
                </div>
              ))}
            </div>
          </div>

          {/* Badges */}
          <div className="bg-[#121212] border border-[#222222] rounded-2xl p-6">
            <p className="font-headline font-bold text-sm mb-5">Badges</p>
            <div className="grid grid-cols-3 gap-3 mb-6">
              {[
                { icon: "local_fire_department", label: "Early Bird", unlocked: true },
                { icon: "workspace_premium", label: "7 Day Streak", unlocked: true },
                { icon: "lock", label: "Top 1%", unlocked: false },
                { icon: "lock", label: "Titan", unlocked: false },
              ].map((badge, i) => (
                <div
                  key={i}
                  className={`flex flex-col items-center gap-1 p-2 rounded-xl border ${
                    badge.unlocked
                      ? "border-[#ccff00]/20 bg-[#ccff00]/5"
                      : "border-[#222222] opacity-40"
                  }`}
                >
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center ${badge.unlocked ? "bg-[#ccff00]/10" : "bg-white/5"}`}>
                    <span className={`material-symbols-outlined text-lg ${badge.unlocked ? "text-[#ccff00]" : "text-slate-600"}`}>
                      {badge.icon}
                    </span>
                  </div>
                  <span className="font-label text-[0.55rem] text-center uppercase tracking-tight leading-tight">
                    {badge.label}
                  </span>
                </div>
              ))}
            </div>
            {/* Spin wheel preview */}
            <div className="bg-[#1a1a1a] border border-[#333333] rounded-xl p-4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-[#ccff00]/10 border border-[#ccff00]/20 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[#ccff00] text-lg">casino</span>
              </div>
              <div>
                <p className="font-label text-[0.6rem] text-[#ccff00] uppercase tracking-widest font-bold">
                  Spin the Wheel
                </p>
                <p className="text-slate-400 text-xs">Unlock bonus rewards</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── SECURITY ── */}
      <section id="impact" className="py-24 px-6 lg:px-10 max-w-7xl mx-auto border-t border-[#222222]/50">
        <div className="text-center mb-4">
          <p className="font-label text-[0.65rem] tracking-[0.3em] text-[#94a3b8] uppercase mb-12">
            Enterprise-Grade Security
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-12 max-w-3xl mx-auto">
          <div>
            <h3 className="font-headline font-bold text-xl mb-3">Secure Verification</h3>
            <p className="text-slate-400 text-sm leading-relaxed">
              Our multi-layered ID verification protocol ensures only active, genuine students
              enter the network.
            </p>
          </div>
          <div>
            <h3 className="font-headline font-bold text-xl mb-3">Verified Network</h3>
            <p className="text-slate-400 text-sm leading-relaxed">
              Join a curated elite circle of ambassadors who represent global standards of brand
              excellence.
            </p>
          </div>
        </div>
      </section>

      {/* ── CTA BANNER ── */}
      <section className="py-4 px-6 lg:px-10 max-w-7xl mx-auto mb-16">
        <div className="bg-[#ccff00] rounded-3xl p-12 md:p-16 text-center">
          <h2 className="font-accent text-4xl md:text-6xl font-black tracking-tighter text-black italic mb-8 uppercase">
            Start Your Ambassador<br />Journey Today
          </h2>
          <Link href="/register">
            <button className="bg-black text-white font-label font-bold uppercase tracking-tighter px-10 py-4 rounded-full text-sm hover:bg-[#1a1a1a] transition-colors">
              Register Now
            </button>
          </Link>
        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer className="border-t border-[#222222]/50 py-8 px-6 lg:px-10">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <span className="font-headline font-black text-[#ccff00] italic tracking-tighter">
            GROVEgrowth
          </span>
          <div className="flex flex-wrap items-center gap-6">
            {["Privacy Policy", "Terms of Service", "Cookie Settings", "Contact Support"].map((item) => (
              <a
                key={item}
                href="#"
                className="font-label text-[0.6rem] tracking-widest text-slate-600 hover:text-slate-400 uppercase transition-colors"
              >
                {item}
              </a>
            ))}
          </div>
          <p className="font-label text-[0.6rem] text-slate-700">
            © 2026 Grove Growth Ambassador Program
          </p>
        </div>
      </footer>
    </div>
  );
}

// Inline ProgressBar for landing page (avoids separate import just for display)
function ProgressBar({ percent }: { percent: number }) {
  return (
    <div className="w-full bg-white/5 rounded-full overflow-hidden h-2">
      <div
        className="h-full bg-[#ccff00] rounded-full shadow-[0_0_10px_rgba(204,255,0,0.4)]"
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
