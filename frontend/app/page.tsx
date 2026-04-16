import Link from "next/link";
import HeroIntro from "../components/HeroIntro";
import BrandScroll from "../components/BrandScroll";
import BlueprintScroll from "../components/BlueprintScroll";
import BentoScroll from "../components/BentoScroll";
import GamificationScroll from "../components/GamificationScroll";
import Navbar from "../components/Navbar";
import SecuritySection from "../components/SecuritySection";
import MouseGlow from "../components/MouseGlow";

export const metadata = {
  title: "Grove Growth | Architecting Student Influence",
  description: "Become a Campus Ambassador. Complete brand campaigns, earn points, climb leaderboards, and unlock rewards.",
};


export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#000000] text-[#f5f6f8] font-body selection:bg-primary selection:text-black p-3 md:p-5">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200" />
      {/* ── CURSOR GLOW ── */}
      <MouseGlow />



      {/* ── NAVBAR ── */}
      <div className="bg-[#080808] rounded-[2rem] md:rounded-[2.5rem] border border-[#1a1a1a] overflow-hidden">
      <Navbar />

      {/* ── HERO ── */}
      <HeroIntro />

      {/* ── BRAND SCROLL ── */}
      <BrandScroll />

      {/* ── HOW IT WORKS (SCROLL SEQUENCE) ── */}
      <div id="process">
        <BlueprintScroll />
      </div>

      {/* ── BENTO VALUE PROP (ANIMATED) ── */}
      <div id="features">
        <BentoScroll />
      </div>

      {/* ── GAMIFICATION SECTION ── */}
      <div id="ambassadors">
        <GamificationScroll />
      </div>



      {/* ── SECURITY ── */}
      <SecuritySection />

      {/* ── CLOSE FRAME DIV ── */}

      {/* ── FINAL CTA ── */}
      <section className="py-20 px-8 md:px-16">
        <div className="max-w-5xl mx-auto bg-primary text-black rounded-[2.5rem] p-10 md:p-16 text-center relative overflow-hidden group">
          <div className="absolute -top-10 -right-10 w-40 h-40 bg-white/20 rounded-full blur-3xl group-hover:scale-150 transition-transform duration-700" />
          <div className="relative z-10">
            <h2 className="font-headline text-3xl md:text-5xl font-black mb-8 italic uppercase leading-none">
              Start Your Ambassador <br /> Journey Today
            </h2>
            <Link href="/register" className="bg-black text-white font-bold px-8 py-4 rounded-full text-lg hover:scale-105 transition-transform inline-block">
              Register Now
            </Link>
          </div>
        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer className="bg-[#080808] border-t border-[#1a1a1a] py-12">
        <div className="flex flex-col md:flex-row justify-between items-center px-8 md:px-16 max-w-7xl mx-auto w-full gap-8 font-label uppercase tracking-[0.2em] text-[0.75rem]">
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
        <div className="max-w-7xl mx-auto px-8 md:px-16 mt-10 text-center md:text-left text-slate-600 font-label tracking-widest text-[10px]">
          © 2024 Grove Growth. Architecting the future of student influence.
        </div>
      </footer>
      </div>
    </div>
  );
}
