import { cn } from "@/lib/utils";

interface ProgressBarProps {
  percent: number;
  glowActive?: boolean;
  className?: string;
  height?: string;
}

export default function ProgressBar({
  percent,
  glowActive = true,
  className,
  height = "h-3",
}: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, percent));
  return (
    <div className={cn("w-full bg-white/5 rounded-full overflow-hidden", height, className)}>
      <div
        className={cn(
          "h-full bg-[#ccff00] rounded-full transition-all duration-500",
          glowActive && "shadow-[0_0_15px_rgba(204,255,0,0.5)]"
        )}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
