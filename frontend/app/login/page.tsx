import Link from "next/link";
import NeonButton from "@/components/ui/NeonButton";
import LoginForm from "./LoginForm";

export const metadata = {
  title: "Login — Grove Growth",
  description: "Log in to your Grove Growth Ambassador account.",
};

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-[#080808] flex flex-col lg:flex-row">
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200"
      />

      {/* Left panel — branding */}
      <div className="hidden lg:flex lg:w-1/2 bg-[#080808] border-r border-[#222222] flex-col justify-between p-12">
        <Link href="/" className="font-headline font-black text-[#ccff00] italic text-xl tracking-tighter">
          GROVEgrowth
        </Link>

        <div>
          <p className="font-label text-[0.65rem] tracking-[0.3em] text-[#94a3b8] uppercase mb-6">
            Engineered for Influence
          </p>
          <h2 className="font-accent text-5xl font-extrabold tracking-tighter leading-tight text-white mb-6">
            Welcome back,{" "}
            <br />
            <span className="text-[#ccff00] italic">Ambassador.</span>
          </h2>
          <p className="text-slate-400 text-base max-w-sm leading-relaxed">
            Your campaigns are waiting. Continue building your influence and climbing the
            leaderboard.
          </p>
        </div>

        {/* Fake stat strip */}
        <div className="flex items-center gap-8 border-t border-[#222222] pt-8">
          <div>
            <p className="font-accent text-2xl font-black text-[#ccff00]">10k+</p>
            <p className="font-label text-[0.6rem] text-slate-500 uppercase tracking-widest">Ambassadors</p>
          </div>
          <div>
            <p className="font-accent text-2xl font-black text-white">50+</p>
            <p className="font-label text-[0.6rem] text-slate-500 uppercase tracking-widest">Partner Brands</p>
          </div>
          <div>
            <p className="font-accent text-2xl font-black text-white">₹2M+</p>
            <p className="font-label text-[0.6rem] text-slate-500 uppercase tracking-widest">Rewards Given</p>
          </div>
        </div>
      </div>

      {/* Right panel — form */}
      <div className="flex-1 flex flex-col justify-center items-center p-6 lg:p-12">
        {/* Mobile logo */}
        <Link href="/" className="font-headline font-black text-[#ccff00] italic text-xl tracking-tighter block lg:hidden mb-10">
          GROVEgrowth
        </Link>

        <div className="w-full max-w-md">
          <div className="mb-8">
            <h1 className="font-accent text-3xl font-extrabold tracking-tight text-white mb-2">
              Sign In
            </h1>
            <p className="text-slate-400 text-sm">
              Don&apos;t have an account?{" "}
              <Link href="/register" className="text-[#ccff00] hover:brightness-125 transition-all font-medium">
                Register here
              </Link>
            </p>
          </div>

          <LoginForm />

          <div className="mt-6 text-center">
            <Link
              href="/admin/dashboard"
              className="font-label text-[0.6rem] tracking-widest text-slate-600 uppercase hover:text-slate-400 transition-colors"
            >
              Admin Console →
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
