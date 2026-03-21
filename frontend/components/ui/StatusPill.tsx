import { cn } from "@/lib/utils";

interface StatusPillProps {
  status: "live" | "upcoming" | "ended" | "pending" | "approved" | "rejected" | "ongoing" | "available" | "completed";
  className?: string;
}

const STATUS_CONFIG = {
  live: { label: "LIVE", className: "text-[#ccff00] bg-[#ccff00]/10 border-[#ccff00]/20" },
  upcoming: { label: "UPCOMING", className: "text-slate-400 bg-slate-800 border-slate-700" },
  ended: { label: "ENDED", className: "text-slate-600 border border-slate-700" },
  pending: { label: "PENDING", className: "text-slate-400 bg-slate-800 border-slate-700" },
  approved: { label: "APPROVED", className: "text-[#ccff00] bg-[#ccff00]/10 border-[#ccff00]/20" },
  rejected: { label: "REJECTED", className: "text-[#d53d18] bg-[#d53d18]/10 border-[#d53d18]/20" },
  ongoing: { label: "ONGOING", className: "text-blue-400 bg-blue-500/10 border-blue-500/20" },
  available: { label: "AVAILABLE", className: "text-[#ccff00] bg-[#ccff00]/10 border-[#ccff00]/20" },
  completed: { label: "COMPLETED", className: "text-slate-400 bg-slate-800 border-slate-700" },
};

export default function StatusPill({ status, className }: StatusPillProps) {
  const config = STATUS_CONFIG[status];
  return (
    <span
      className={cn(
        "inline-flex items-center px-2 py-0.5 rounded border font-label text-[0.6rem] font-bold tracking-[0.15em] uppercase",
        config.className,
        className
      )}
    >
      {config.label}
    </span>
  );
}
