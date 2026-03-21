"use client";

import { cn } from "@/lib/utils";
import { ButtonHTMLAttributes } from "react";

interface NeonButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean;
  variant?: "primary" | "ghost" | "outline";
  size?: "sm" | "md" | "lg";
}

export default function NeonButton({
  children,
  loading,
  variant = "primary",
  size = "md",
  className,
  disabled,
  ...props
}: NeonButtonProps) {
  return (
    <button
      disabled={disabled || loading}
      className={cn(
        "inline-flex items-center justify-center gap-2 font-label font-bold uppercase tracking-tighter rounded-full transition-all duration-200 cursor-pointer",
        // Size
        size === "sm" && "px-4 py-2 text-xs",
        size === "md" && "px-6 py-3 text-sm",
        size === "lg" && "px-8 py-4 text-base",
        // Variant
        variant === "primary" &&
          "bg-[#ccff00] text-black hover:bg-[#beee00] shadow-[0_0_20px_rgba(204,255,0,0.15)] hover:shadow-[0_0_30px_rgba(204,255,0,0.25)]",
        variant === "ghost" &&
          "bg-white/5 text-white border border-white/10 hover:bg-white/10",
        variant === "outline" &&
          "bg-transparent text-[#ccff00] border border-[#ccff00]/40 hover:bg-[#ccff00]/10",
        // Disabled
        (disabled || loading) && "opacity-50 cursor-not-allowed",
        className
      )}
      {...props}
    >
      {loading && (
        <span className="w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
      )}
      {children}
    </button>
  );
}
