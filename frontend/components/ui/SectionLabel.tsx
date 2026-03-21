import { cn } from "@/lib/utils";

interface SectionLabelProps {
  children: React.ReactNode;
  className?: string;
}

export default function SectionLabel({ children, className }: SectionLabelProps) {
  return (
    <p
      className={cn(
        "font-label text-[0.65rem] tracking-[0.25em] text-[#94a3b8] uppercase font-bold",
        className
      )}
    >
      {children}
    </p>
  );
}
