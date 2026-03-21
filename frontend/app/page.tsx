import Link from "next/link";

export const metadata = {
  title: "Grove Growth | Architecting Student Influence",
  description: "Become a Campus Ambassador. Complete brand campaigns, earn points, climb leaderboards, and unlock rewards.",
};

const BRANDS = ["Apple", "Red Bull", "The North Face", "Spotify", "Nike", "Adobe", "Lululemon", "Tesla"];

const STEPS = [
  { num: "01", title: "Register & Verify", desc: "Upload student ID for instant verification." },
  { num: "02", title: "Browse Campaigns", desc: "Filter by brands and interest categories." },
  { num: "03", title: "Enroll & Activate", desc: "Single-click activation for selected tasks." },
  { num: "04", title: "Submit Proof", desc: "Link socials or upload evidence files." },
  { num: "05", title: "Earn & Redeem", desc: "Get approved and unlock marketplace rewards." },
];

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
      <section id="features" className="relative pt-36 pb-20 overflow-hidden">
        <div className="max-w-7xl mx-auto px-8 grid grid-cols-1 lg:grid-cols-2 gap-16 items-center">
          {/* Left */}
          <div className="z-10">
            <span className="font-label uppercase tracking-[0.3em] text-primary text-xs mb-4 block">
              Engineered for Influence
            </span>
            <h1 className="font-headline text-5xl md:text-7xl font-extrabold leading-[0.9] tracking-tight mb-6">
              Become a Campus{" "}
              <span className="italic text-primary">Ambassador.</span>
              {" "}Earn Points. Unlock Rewards.
            </h1>
            <p className="text-[#94a3b8] text-lg md:text-xl max-w-xl mb-10 leading-relaxed">
              Complete brand campaigns, earn points, climb leaderboards, and redeem exciting rewards—all in one high-performance platform.
            </p>
            <div className="flex flex-wrap gap-4">
              <Link href="/register" className="bg-primary text-black font-bold px-8 py-4 rounded-full text-lg hover:scale-105 transition-transform flex items-center gap-2">
                Register Now <span className="material-symbols-outlined">arrow_forward</span>
              </Link>
              <a href="#features" className="border border-[#222222] bg-[#121212]/50 backdrop-blur-md text-[#f5f6f8] font-bold px-8 py-4 rounded-full text-lg hover:bg-[#1a1a1a] transition-colors">
                Explore Brands
              </a>
            </div>
          </div>

          {/* Right: dashboard preview card */}
          <div className="relative">
            <div className="absolute -inset-4 bg-primary/10 blur-[100px] rounded-full" />
            <div className="bg-[#121212] border border-[#222222] p-4 rounded-[2rem] shadow-2xl rotate-2 hover:rotate-0 transition-transform duration-500 overflow-hidden">
              <div className="rounded-[1.5rem] w-full aspect-[4/3] bg-[#1a1a1a] flex items-center justify-center opacity-90">
                <div className="text-center">
                  <span className="material-symbols-outlined text-primary text-5xl mb-3 block">monitoring</span>
                  <p className="font-headline font-black text-2xl text-white uppercase">Dashboard</p>
                  <p className="text-[#94a3b8] text-sm mt-1">Your performance hub</p>
                </div>
              </div>
            </div>
            {/* Floating rank card */}
            <div className="absolute -bottom-6 -left-10 bg-[#1a1a1a] border border-primary p-6 rounded-2xl shadow-xl hidden md:block max-w-[240px]">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center">
                  <span className="material-symbols-outlined text-black">workspace_premium</span>
                </div>
                <div>
                  <p className="font-label text-[10px] text-primary tracking-widest uppercase">Global Rank</p>
                  <p className="font-headline font-bold text-white text-xl">#42</p>
                </div>
              </div>
              <div className="h-1 bg-[#222222] rounded-full overflow-hidden">
                <div className="w-3/4 h-full bg-primary" />
              </div>
              <p className="text-[10px] mt-2 text-[#94a3b8] uppercase tracking-tighter">750 / 1000 XP to Gold Tier</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── BRAND SCROLL ── */}
      <section className="py-12 bg-[#000000] border-y border-[#222222] overflow-hidden">
        <div className="flex gap-12 whitespace-nowrap items-center px-8 overflow-x-auto hide-scrollbar">
          {BRANDS.concat(BRANDS).map((brand, i) => (
            <span key={i} className="font-headline font-black text-4xl uppercase text-slate-400 shrink-0">
              {brand}
            </span>
          ))}
        </div>
      </section>

      {/* ── HOW IT WORKS ── */}
      <section id="process" className="py-24 px-8 max-w-7xl mx-auto">
        <div className="text-center mb-20">
          <span className="font-label uppercase tracking-[0.4em] text-primary text-xs">The Protocol</span>
          <h2 className="font-headline text-4xl md:text-5xl font-extrabold mt-4">
            5-Step Ambassador <span className="italic">Blueprint</span>
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-4 relative">
          {/* connector line */}
          <div className="hidden md:block absolute top-1/2 left-0 w-full h-px bg-[#222222] -z-10" />
          {STEPS.map((step) => (
            <div key={step.num} className="bg-[#121212] p-6 rounded-2xl border border-[#222222] hover:border-primary hover:shadow-[0_0_20px_rgba(204,255,0,0.15)] transition-all">
              <div className="w-12 h-12 bg-primary rounded-full flex items-center justify-center text-black font-black mb-6">
                {step.num}
              </div>
              <h3 className="font-headline font-bold mb-2">{step.title}</h3>
              <p className="text-[#94a3b8] text-sm">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── BENTO VALUE PROP ── */}
      <section className="py-24 px-8 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 h-auto md:h-[600px]">
          {/* Earn While You Learn — 8 col */}
          <div className="md:col-span-8 bg-[#121212] border border-[#222222] rounded-[2rem] p-10 flex flex-col justify-between overflow-hidden relative hover:border-primary hover:shadow-[0_0_20px_rgba(204,255,0,0.15)] group transition-all">
            <div className="relative z-10">
              <span className="font-label text-primary tracking-widest text-xs uppercase mb-4 block">Professional Growth</span>
              <h3 className="font-headline text-4xl font-black mb-4">Earn While You <span className="italic">Learn.</span></h3>
              <p className="text-[#94a3b8] max-w-md">Build real-world marketing experience with global top-tier brands while earning income on your own schedule.</p>
            </div>
            <div className="absolute bottom-0 right-0 w-2/3 h-2/3 opacity-20 group-hover:opacity-40 transition-opacity">
              <span className="material-symbols-outlined text-[300px] text-primary translate-x-1/4 translate-y-1/4">monitoring</span>
            </div>
          </div>

          {/* Gamified — 4 col */}
          <div className="md:col-span-4 bg-primary text-black border border-primary rounded-[2rem] p-8 flex flex-col justify-center items-center text-center hover:shadow-[0_0_20px_rgba(204,255,0,0.15)] group">
            <div className="bg-black/10 w-20 h-20 rounded-full flex items-center justify-center mb-6">
              <span className="material-symbols-outlined text-4xl">casino</span>
            </div>
            <h3 className="font-headline text-2xl font-black mb-2 uppercase italic">Gamified</h3>
            <p className="font-medium text-black/70">Spin wheels, unlock badges, and level up your influence.</p>
          </div>

          {/* Compete & Grow — 4 col */}
          <div className="md:col-span-4 bg-[#121212] border border-[#222222] rounded-[2rem] p-8 hover:border-primary hover:shadow-[0_0_20px_rgba(204,255,0,0.15)] transition-all">
            <div className="flex items-center gap-4 mb-6">
              <span className="material-symbols-outlined text-primary text-3xl">leaderboard</span>
              <h3 className="font-headline text-xl font-bold">Compete &amp; Grow</h3>
            </div>
            <p className="text-[#94a3b8] mb-6">Track your rank on national leaderboards and benchmark against the best.</p>
            <div className="space-y-3">
              <div className="flex justify-between items-center text-xs font-label opacity-60">
                <span>TOP 1% PEER GROUP</span>
                <span>98th PERCENTILE</span>
              </div>
              <div className="h-1 bg-[#222222] rounded-full w-full">
                <div className="h-full bg-primary w-[98%]" />
              </div>
            </div>
          </div>

          {/* Rewards Marketplace — 8 col */}
          <div className="md:col-span-8 bg-[#121212] border border-[#222222] rounded-[2rem] p-10 flex items-center gap-12 hover:border-primary hover:shadow-[0_0_20px_rgba(204,255,0,0.15)] transition-all overflow-hidden relative">
            <div className="flex-1">
              <h3 className="font-headline text-3xl font-black mb-4 uppercase">
                Rewards <br /><span className="italic text-primary">Marketplace.</span>
              </h3>
              <p className="text-[#94a3b8] mb-8">Redeem earned points for limited-edition swag, exclusive vouchers, and event access.</p>
              <button className="bg-white text-black font-bold px-6 py-3 rounded-full hover:bg-primary transition-colors">
                Browse Store
              </button>
            </div>
            <div className="hidden md:block w-1/3">
              <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#222222] rotate-6 translate-y-4 flex items-center justify-center h-40">
                <span className="material-symbols-outlined text-primary text-6xl">redeem</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── GAMIFICATION SECTION ── */}
      <section id="ambassadors" className="py-24 bg-[#0c0c0c]">
        <div className="max-w-7xl mx-auto px-8">
          <div className="flex flex-col md:flex-row justify-between items-end gap-8 mb-16">
            <div className="max-w-2xl">
              <span className="font-label uppercase tracking-[0.4em] text-primary text-xs">Gamification</span>
              <h2 className="font-headline text-4xl md:text-6xl font-black mt-4">
                Stay motivated with a fully <span className="italic">gamified experience</span>
              </h2>
            </div>
            <p className="text-[#94a3b8] max-w-sm mb-2">Unlock achievements, climb ranks, and turn your brand advocacy into a rewarding journey.</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
            {/* Activity Feed — 4 col */}
            <div className="md:col-span-4 bg-[#121212] border border-[#222222] rounded-3xl p-8 hover:border-primary hover:shadow-[0_0_20px_rgba(204,255,0,0.15)] transition-all flex flex-col h-[480px]">
              <div className="flex items-center justify-between mb-8">
                <h4 className="font-headline text-xl font-bold">Activity Feed</h4>
                <span className="material-symbols-outlined text-primary">history</span>
              </div>
              <div className="space-y-4 flex-1 overflow-hidden">
                {ACTIVITY_FEED.map((item, i) => (
                  <div key={i} className="flex items-center justify-between p-4 bg-[#080808]/50 rounded-2xl border border-[#222222]/50">
                    <div className="flex items-center gap-3">
                      <span className="material-symbols-outlined text-primary">check_circle</span>
                      <div>
                        <p className="text-sm font-bold">{item.task}</p>
                        <p className="text-[10px] text-[#94a3b8] uppercase">{item.time}</p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-primary">{item.pts}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Leaderboard — 5 col */}
            <div className="md:col-span-5 bg-[#121212] border border-[#222222] rounded-3xl p-8 hover:border-primary hover:shadow-[0_0_20px_rgba(204,255,0,0.15)] transition-all h-[480px]">
              <div className="flex items-center justify-between mb-8">
                <h4 className="font-headline text-xl font-bold">Top Ambassadors</h4>
                <span className="bg-primary/20 text-primary text-[10px] px-3 py-1 rounded-full font-bold uppercase">Weekly</span>
              </div>
              <div className="space-y-3">
                {TOP_AMBASSADORS.map((a) => (
                  <div key={a.rank} className={`flex items-center gap-4 p-4 rounded-2xl font-bold ${a.top ? "bg-primary text-black" : "bg-[#080808]/50 border border-[#222222]/50"}`}>
                    <span className={`w-6 text-center ${!a.top ? "text-[#94a3b8]" : ""}`}>{a.rank}</span>
                    <div className={`w-10 h-10 rounded-full ${a.top ? "bg-black/10 border border-black/10" : "bg-[#1a1a1a]"}`} />
                    <span className="flex-1">{a.name}</span>
                    <span className={!a.top ? "text-[#94a3b8]" : ""}>{a.pts}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Badges + Spin Wheel — 3 col */}
            <div className="md:col-span-3 flex flex-col gap-8 h-[480px]">
              {/* Badges */}
              <div className="bg-[#121212] border border-[#222222] rounded-3xl p-6 flex-1 hover:border-primary hover:shadow-[0_0_20px_rgba(204,255,0,0.15)] transition-all overflow-hidden">
                <div className="flex items-center justify-between mb-4">
                  <h4 className="font-headline text-lg font-bold">Badges</h4>
                </div>
                <div className="grid grid-cols-2 gap-3">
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
                      <span className={`material-symbols-outlined text-3xl mb-1 ${badge.locked ? "text-[#94a3b8]" : "text-primary"}`}>
                        {badge.icon}
                      </span>
                      <span className="text-[8px] font-label uppercase tracking-widest">{badge.label}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Spin Wheel */}
              <div className="bg-primary border border-primary rounded-3xl p-6 flex-1 flex flex-col items-center justify-center text-black cursor-pointer hover:shadow-[0_0_20px_rgba(204,255,0,0.15)] relative overflow-hidden group">
                <div className="relative z-10 text-center">
                  <div className="w-24 h-24 rounded-full bg-black/10 border-2 border-black/20 flex items-center justify-center mb-3 animate-spin" style={{ animationDuration: "10s" }}>
                    <div className="absolute inset-1 bg-primary rounded-full flex items-center justify-center border-2 border-black/10">
                      <span className="material-symbols-outlined text-3xl">casino</span>
                    </div>
                  </div>
                  <h4 className="font-headline font-black uppercase text-sm tracking-tighter italic">Spin the Wheel</h4>
                  <p className="text-[10px] font-bold opacity-70">DAILY REWARDS</p>
                </div>
                <div className="absolute -right-4 -bottom-4 opacity-10">
                  <span className="material-symbols-outlined text-[100px]">stars</span>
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
