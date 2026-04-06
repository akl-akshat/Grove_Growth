import Link from "next/link";
import HeroIntro from "../components/HeroIntro";
import BrandScroll from "../components/BrandScroll";
import BlueprintScroll from "../components/BlueprintScroll";
import BentoScroll from "../components/BentoScroll";
import GamificationScroll from "../components/GamificationScroll";

export const metadata = {
  title: "Grove Growth | Architecting Student Influence",
  description: "Become a Campus Ambassador. Complete brand campaigns, earn points, climb leaderboards, and unlock rewards.",
};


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
      <GamificationScroll />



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
