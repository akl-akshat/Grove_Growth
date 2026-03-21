import Link from "next/link";
import StudentSidebar from "@/components/navigation/StudentSidebar";

export const metadata = { title: "Task Details — Grove Growth" };

const TASK = {
  id: "1",
  title: "Unboxing Reel (Instagram)",
  campaign: "Summer Referral Blast",
  brand: "EcoLife Essentials",
  pts: 500,
  submissionType: "Video File",
  deadline: "Jul 15, 2026",
  deadlineNote: "12 Days Left",
  deadlineColor: "text-rose-400",
  capacity: { used: 45, max: 50 },
  status: "active",
  description: "Record a high-quality unboxing video of the EcoLife starter pack and post it to your Instagram Reels. The video must be at least 30 seconds long, feature your genuine reaction, and include the campaign hashtag #EcoLifeGrow.",
  requirements: [
    "Minimum 30 seconds video duration",
    "Must use #EcoLifeGrow and #GroveGrowth hashtags",
    "Tag @ecolifeessentials in caption",
    "Post to Instagram Reels (not Stories)",
    "Account must be public during review",
    "Submit within 48 hours of posting",
  ],
  steps: [
    { num: "1", label: "Accept Task", done: true },
    { num: "2", label: "Create Content", done: false },
    { num: "3", label: "Post & Submit Proof", done: false },
    { num: "4", label: "Await Approval", done: false },
    { num: "5", label: "Earn Rewards", done: false },
  ],
};

export default function TaskDetailPage() {
  return (
    <div className="min-h-screen bg-[#0a0a0a] text-[#f5f6f8] font-display">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200" />
      <StudentSidebar activeIcon="assignment" />

      <main className="lg:ml-20 p-6 lg:p-12 pb-24">
        {/* ── BREADCRUMB ── */}
        <div className="flex items-center gap-2 text-[#94a3b8] text-sm mb-8 font-label">
          <Link href="/student/tasks" className="hover:text-primary transition-colors">Campaign Tasks</Link>
          <span className="material-symbols-outlined text-sm">chevron_right</span>
          <span className="text-[#f5f6f8]">{TASK.title}</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 max-w-7xl">

          {/* ── LEFT / MAIN ── */}
          <div className="lg:col-span-8 space-y-6">

            {/* Title Card */}
            <div className="bg-[#161616] rounded-2xl p-8 border border-[#222222]">
              <div className="flex flex-wrap items-start gap-4 mb-6">
                <span className="bg-primary/10 text-primary border border-primary/20 px-3 py-1 rounded-full text-[10px] font-label font-bold uppercase tracking-widest">
                  {TASK.status}
                </span>
                <span className="bg-[#1a1a1a] text-[#94a3b8] border border-[#222222] px-3 py-1 rounded-full text-[10px] font-label font-bold uppercase tracking-widest">
                  {TASK.submissionType}
                </span>
              </div>
              <h1 className="font-accent text-3xl lg:text-4xl font-black tracking-tight uppercase leading-tight mb-2">
                {TASK.title}
              </h1>
              <p className="text-[#94a3b8] text-lg">{TASK.campaign} · <span className="text-primary font-bold">{TASK.brand}</span></p>
            </div>

            {/* Progress Steps */}
            <div className="bg-[#161616] rounded-2xl p-8 border border-[#222222]">
              <h3 className="font-accent text-sm uppercase tracking-widest text-[#94a3b8] mb-6">Task Progress</h3>
              <div className="flex items-center gap-0">
                {TASK.steps.map((step, i) => (
                  <div key={step.num} className="flex items-center flex-1">
                    <div className="flex flex-col items-center">
                      <div className={`size-9 rounded-full flex items-center justify-center font-black text-sm border-2 transition-all ${step.done ? "bg-primary border-primary text-black shadow-[0_0_10px_rgba(204,255,0,0.4)]" : "bg-[#1a1a1a] border-[#333333] text-[#94a3b8]"}`}>
                        {step.done ? <span className="material-symbols-outlined text-sm">check</span> : step.num}
                      </div>
                      <span className="text-[9px] font-label uppercase tracking-tighter text-center mt-2 text-[#94a3b8] max-w-[64px] leading-tight">{step.label}</span>
                    </div>
                    {i < TASK.steps.length - 1 && (
                      <div className={`flex-1 h-px mx-2 ${step.done ? "bg-primary/40" : "bg-[#222222]"}`} />
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Description */}
            <div className="bg-[#161616] rounded-2xl p-8 border border-[#222222]">
              <h3 className="font-accent text-sm uppercase tracking-widest text-[#94a3b8] mb-4">About This Task</h3>
              <p className="text-[#f5f6f8] leading-relaxed text-base">{TASK.description}</p>
            </div>

            {/* Requirements */}
            <div className="bg-[#161616] rounded-2xl p-8 border border-[#222222]">
              <h3 className="font-accent text-sm uppercase tracking-widest text-[#94a3b8] mb-6">Requirements</h3>
              <div className="space-y-3">
                {TASK.requirements.map((req, i) => (
                  <div key={i} className="flex items-start gap-4 p-3 bg-[#0a0a0a] rounded-xl border border-[#222222]/50">
                    <div className="size-6 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <span className="material-symbols-outlined text-primary text-sm">check</span>
                    </div>
                    <span className="text-sm text-[#f5f6f8]">{req}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* ── RIGHT SIDEBAR ── */}
          <div className="lg:col-span-4 space-y-6">

            {/* Reward Card */}
            <div className="bg-primary rounded-2xl p-8 text-black">
              <p className="font-label text-[10px] uppercase tracking-widest opacity-70 mb-2">Estimated Reward</p>
              <p className="font-accent text-5xl font-black leading-none mb-1">{TASK.pts}</p>
              <p className="font-label font-bold uppercase tracking-widest opacity-70 text-sm">XP Points</p>
            </div>

            {/* Meta Info */}
            <div className="bg-[#161616] rounded-2xl p-6 border border-[#222222] space-y-5">
              {[
                { icon: "schedule", label: "Deadline", val: TASK.deadline, extra: TASK.deadlineNote, extraColor: TASK.deadlineColor },
                { icon: "upload_file", label: "Submission Type", val: TASK.submissionType },
                { icon: "group", label: "Spots", val: `${TASK.capacity.used} / ${TASK.capacity.max} Enrolled`, pct: (TASK.capacity.used / TASK.capacity.max) * 100 },
              ].map((m) => (
                <div key={m.label} className="flex items-start gap-4">
                  <div className="size-10 rounded-xl bg-[#0a0a0a] border border-[#222222] flex items-center justify-center flex-shrink-0">
                    <span className="material-symbols-outlined text-primary">{m.icon}</span>
                  </div>
                  <div className="flex-1">
                    <p className="font-label text-[10px] uppercase tracking-widest text-[#94a3b8]">{m.label}</p>
                    <p className="font-bold text-sm">{m.val}</p>
                    {m.extra && <p className={`text-[10px] font-bold uppercase ${m.extraColor}`}>{m.extra}</p>}
                    {m.pct !== undefined && (
                      <div className="mt-2 h-1 w-full bg-[#222222] rounded-full overflow-hidden">
                        <div className="h-full bg-primary" style={{ width: `${m.pct}%` }} />
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* CTA Buttons */}
            <div className="space-y-3">
              <Link
                href={`/student/submit/${TASK.id}`}
                className="w-full bg-primary text-black font-bold py-4 rounded-xl uppercase tracking-tight hover:brightness-110 transition-all block text-center shadow-[0_0_15px_rgba(204,255,0,0.15)] flex items-center justify-center gap-2"
              >
                <span className="material-symbols-outlined">upload</span>
                Submit Proof
              </Link>
              <button className="w-full bg-[#1a1a1a] text-[#94a3b8] font-bold py-4 rounded-xl uppercase tracking-tight border border-[#222222] hover:bg-[#222222] transition-all">
                Save for Later
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
