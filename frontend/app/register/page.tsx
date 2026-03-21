import Link from "next/link";
import RegisterForm from "./RegisterForm";

export const metadata = {
  title: "Register — Grove Growth",
  description: "Create your Grove Growth Ambassador account.",
};

export default function RegisterPage() {
  return (
    <div className="min-h-screen bg-[#080808] flex flex-col lg:flex-row">
      <link
        rel="stylesheet"
        href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200"
      />

      {/* Left branding */}
      <div className="hidden lg:flex lg:w-2/5 bg-[#080808] border-r border-[#222222] flex-col justify-between p-12">
        <Link href="/" className="font-headline font-black text-[#ccff00] italic text-xl tracking-tighter">
          GROVEgrowth
        </Link>

        <div>
          <p className="font-label text-[0.65rem] tracking-[0.3em] text-[#94a3b8] uppercase mb-6">
            Join the Network
          </p>
          <h2 className="font-accent text-4xl font-extrabold tracking-tighter leading-tight text-white mb-6">
            Your{" "}
            <span className="text-[#ccff00] italic">influence</span>
            <br />
            starts here.
          </h2>
          <p className="text-slate-400 text-sm max-w-xs leading-relaxed">
            Register and represent top brands on your campus. Verification typically takes 24–48
            hours.
          </p>
        </div>

        {/* Steps */}
        <div className="space-y-4 border-t border-[#222222] pt-8">
          {[
            { num: "01", text: "Create your account" },
            { num: "02", text: "Upload student ID for verification" },
            { num: "03", text: "Browse and enroll in campaigns" },
          ].map((step) => (
            <div key={step.num} className="flex items-center gap-4">
              <div className="w-7 h-7 rounded bg-[#ccff00]/10 border border-[#ccff00]/20 flex items-center justify-center shrink-0">
                <span className="font-label text-[0.6rem] text-[#ccff00] font-bold">{step.num}</span>
              </div>
              <p className="text-slate-400 text-sm">{step.text}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Right: form */}
      <div className="flex-1 flex flex-col justify-center items-center p-6 lg:p-12 overflow-y-auto">
        <Link href="/" className="font-headline font-black text-[#ccff00] italic text-xl tracking-tighter block lg:hidden mb-10">
          GROVEgrowth
        </Link>

        <div className="w-full max-w-lg">
          <div className="mb-8">
            <h1 className="font-accent text-3xl font-extrabold tracking-tight text-white mb-2">
              Create Account
            </h1>
            <p className="text-slate-400 text-sm">
              Already have an account?{" "}
              <Link href="/login" className="text-[#ccff00] hover:brightness-125 transition-all font-medium">
                Sign in
              </Link>
            </p>
          </div>

          <RegisterForm />
        </div>
      </div>
    </div>
  );
}
