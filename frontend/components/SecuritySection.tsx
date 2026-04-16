"use client";

import React, { useRef, useEffect } from "react";
import gsap from "gsap";

const SECURITY_ITEMS = [
  {
    title: "Secure Verification",
    desc: "Our multi-layered ID verification protocol ensures only active, genuine students enter the network.",
    icon: "admin_panel_settings"
  },
  {
    title: "Verified Network",
    desc: "Join a curated elite circle of ambassadors who represent global standards of brand excellence.",
    icon: "verified"
  },
  {
    title: "Data Privacy",
    desc: "Your personal data is encrypted and never sold. We monetize attention, not privacy.",
    icon: "lock"
  }
];

export default function SecuritySection() {
  const containerRef = useRef<HTMLDivElement>(null);
  const sliderRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!containerRef.current || !sliderRef.current) return;
    const firstItem = containerRef.current.querySelector(".sec-item") as HTMLElement;
    if (firstItem) {
      gsap.set(sliderRef.current, {
        y: firstItem.offsetTop,
        height: firstItem.offsetHeight,
        opacity: 0 // Keep hidden until hover
      });
    }
  }, []);

  const handleHover = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!containerRef.current || !sliderRef.current) return;
    
    const target = e.currentTarget;
    const y = target.offsetTop;
    const height = target.offsetHeight;

    gsap.to(sliderRef.current, {
      y,
      height,
      opacity: 1,
      duration: 0.5,
      ease: "power3.out",
      overwrite: true
    });

    const allItems = containerRef.current.querySelectorAll('.sec-item');
    
    allItems.forEach((item) => {
        const isTarget = item === target;
        gsap.to(item.querySelector(".sec-title"), {
          color: isTarget ? "#000000" : "#f5f6f8",
          duration: 0.4,
          overwrite: true
        });
        gsap.to(item.querySelector(".sec-desc"), {
          color: isTarget ? "#1a2e05" : "#94a3b8", // Darker green text 
          duration: 0.4,
          overwrite: true
        });
        gsap.to(item.querySelector(".sec-icon"), {
          color: isTarget ? "#000000" : "#94a3b8",
          scale: isTarget ? 1.15 : 1.0,
          duration: 0.4,
          ease: "back.out(2)",
          overwrite: true
        });
        
        // Reverse nested icon box border so it stands out against green
        const iconBox = item.querySelector('.sec-icon-box');
        if (iconBox) {
            gsap.to(iconBox, { borderColor: isTarget ? "rgba(0,0,0,0.2)" : "#222222", overwrite: true, duration: 0.4 });
        }
    });
  };

  const handleLeave = () => {
    if (!containerRef.current || !sliderRef.current) return;
    
    gsap.to(sliderRef.current, {
      opacity: 0,
      duration: 0.4,
      ease: "power3.out",
      overwrite: true
    });

    const allItems = containerRef.current.querySelectorAll('.sec-item');
    allItems.forEach((item) => {
        gsap.to(item.querySelector(".sec-title"), { color: "#f5f6f8", duration: 0.4, overwrite: true });
        gsap.to(item.querySelector(".sec-desc"), { color: "#94a3b8", duration: 0.4, overwrite: true });
        gsap.to(item.querySelector(".sec-icon"), { color: "#94a3b8", scale: 1.0, duration: 0.4, overwrite: true });
        
        const iconBox = item.querySelector('.sec-icon-box');
        if (iconBox) {
            gsap.to(iconBox, { borderColor: "#222222", duration: 0.4, overwrite: true });
        }
    });
  };

  return (
    <section id="impact" className="py-28 px-8 md:px-16 max-w-4xl mx-auto">
      <div className="text-center mb-16 relative">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 bg-primary/5 rounded-full blur-[80px] pointer-events-none -z-10" />

        <div className="inline-flex items-center gap-2 bg-[#121212] px-6 py-3 rounded-full border border-[#222222] mb-6">
          <span className="material-symbols-outlined text-primary text-sm">verified_user</span>
          <span className="font-label text-xs uppercase tracking-widest text-[#94a3b8]">Enterprise-Grade Standards</span>
        </div>
        <h2 className="font-headline text-2xl md:text-4xl font-black tracking-tight text-white mb-4">
          Trust is our Currency
        </h2>
        <p className="text-[#94a3b8] max-w-xl mx-auto">
          We maintain absolute integrity across our platform to protect both brands and creators.
        </p>
      </div>

      <div 
        ref={containerRef}
        className="relative flex flex-col gap-2 p-2 border border-[#222222]/30 rounded-[2rem] bg-[#0c0c0c]/80 backdrop-blur-xl shadow-2xl"
        onMouseLeave={handleLeave}
      >
        {/* Sliding Green Frosted Glass Highlighter */}
        <div 
          ref={sliderRef}
          className="absolute left-2 w-[calc(100%-1rem)] bg-primary/80 backdrop-blur-lg border border-primary rounded-2xl z-0 opacity-0 pointer-events-none shadow-[0_0_20px_rgba(204,255,0,0.3)]"
        />

        {SECURITY_ITEMS.map((item) => (
          <div
            key={item.title}
            className="sec-item relative z-10 flex cursor-pointer p-6 gap-6 items-center"
            onMouseEnter={handleHover}
          >
            <div className="sec-icon-box w-14 h-14 bg-black/40 border border-[#222222] rounded-2xl flex items-center justify-center shrink-0 shadow-inner">
              <span className="sec-icon material-symbols-outlined text-2xl text-[#94a3b8]">{item.icon}</span>
            </div>
            <div>
              <h3 className="sec-title font-headline text-lg md:text-xl font-bold mb-1 text-[#f5f6f8]">{item.title}</h3>
              <p className="sec-desc text-[#94a3b8] leading-relaxed text-sm md:text-base">{item.desc}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
