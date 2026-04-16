"use client";

import React, { useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger);

export default function BentoScroll() {
  const containerRef = useRef<HTMLElement>(null);
  
  useGSAP(() => {
    // Master Sequence Timeline
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: containerRef.current,
        start: "center center", // Fire when it locks perfectly into the center
        end: "+=120%", // Pin the section for 1.2 scroll heights
        pin: true,
        toggleActions: "play none none reverse", // Time-based fluid cinematic playback
      }
    });

    // 1. Entry / Assembly Phase
    // Zoom background context slowly using the inner wrapper
    tl.fromTo('.bento-inner', { scale: 1.05 }, { scale: 1.0, duration: 2.5, ease: "power2.out" }, 0);
    
    // Animate Section Title
    tl.fromTo('.bento-heading', { opacity: 0, y: -30 }, { opacity: 1, y: 0, duration: 1.5, ease: "power2.out" }, 0);
    
    // Top Row: Earn & Game
    tl.fromTo('.card-earn', 
      { x: -150, rotation: -4, opacity: 0, scale: 0.9 }, 
      { x: 0, rotation: 0, opacity: 1, scale: 1.0, duration: 1.5, ease: "back.out(1.2)" }, 0);
    tl.fromTo('.card-game', 
      { x: 150, rotation: 4, opacity: 0, scale: 0.9 }, 
      { x: 0, rotation: 0, opacity: 1, scale: 1.0, duration: 1.5, ease: "back.out(1.2)" }, 0);
      
    // Bottom Row: Compete & Rewards (Wait for Top Row to almost finish)
    tl.fromTo('.card-compete', 
      { x: -150, rotation: 4, opacity: 0, scale: 0.9 }, 
      { x: 0, rotation: 0, opacity: 1, scale: 1.0, duration: 1.5, ease: "back.out(1.2)" }, 1.0);
    tl.fromTo('.card-rewards', 
      { x: 150, rotation: -4, opacity: 0, scale: 0.9 }, 
      { x: 0, rotation: 0, opacity: 1, scale: 1.0, duration: 1.5, ease: "back.out(1.2)" }, 1.0);

    // 2. Alignment & Lock Phase (Occurs exactly as Bottom Row snaps in)
    tl.to(['.card-earn', '.card-game', '.card-compete', '.card-rewards'], { scale: 1.02, duration: 0.3, ease: "power1.inOut" }, 2.5);
    tl.to(['.card-earn', '.card-game', '.card-compete', '.card-rewards'], { scale: 1.0, duration: 0.2, ease: "power1.out" }, 2.8);

    // 3. Activation Phase (Starts at 3.0s)
    
    // --- GAMIFIED (Liquid Fill - Ultra Slow) ---
    tl.fromTo('.liquid-fill', 
      { clipPath: "polygon(0% 0%, 0% 0%, 0% 100%, 0% 100%)" },
      { clipPath: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)", duration: 3.5, ease: "power2.inOut" }, 
    3.0);
    tl.fromTo('.liquid-streak', 
      { x: "-100%" }, 
      { x: "200%", duration: 3.5, ease: "power1.inOut" }, 
    3.0);
    // Icon pulse and text pop when liquid arrives
    tl.to('.game-icon-pulse', { scale: 1.2, color: "#ffffff", duration: 0.5, yoyo: true, repeat: 1 }, 6.2);
    tl.to('.game-text', { color: "#000000", filter: "brightness(2)", duration: 0.5 }, 6.2);

    // --- COMPETE (Vertical Slide + Bar) ---
    // Slide up instead of 180deg flip which can cause clipping bugs on thin elements
    tl.fromTo('.compete-bar-wrapper', { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.8, ease: "back.out(1.5)" }, 3.0);
    // Fill the percentage very deliberately over a long phase
    tl.fromTo('.compete-bar-fill', { width: "0%" }, { width: "98%", duration: 3.0, ease: "power1.inOut" }, 3.8);
    tl.fromTo('.compete-label-left', { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5 }, 6.8);
    tl.fromTo('.compete-label-right', { y: 10, opacity: 0 }, { y: 0, opacity: 1, duration: 0.5 }, 6.8);
    
    // --- EARN (Flicker + Noise) ---
    tl.fromTo('.earn-noise', { opacity: 0 }, { opacity: 0.2, duration: 1.0 }, 3.0);
    tl.fromTo('.earn-learn-text', 
      { color: "white" }, 
      { color: "#ccff00", duration: 0.1, yoyo: true, repeat: 3 }, 
    3.3);
    tl.to('.earn-subtext', { opacity: 1, y: 0, duration: 0.8 }, 3.4);

    // --- REWARDS (3D Tilt & Float) ---
    tl.to('.card-rewards', { rotationX: 5, rotationY: -10, duration: 0.8, ease: "power1.out" }, 3.0);
    tl.to('.rewards-icon', { rotation: 180, scale: 1.2, duration: 1.0, ease: "back.out(2)" }, 3.1);
    tl.fromTo('.rewards-btn', { scale: 0, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.6, ease: "power2.out" }, 4.0);

    // Launch an independent CSS floating animation outside of the scroll timeline!
    gsap.to('.card-rewards', { 
        y: -15, 
        duration: 2, 
        ease: "sine.inOut", 
        yoyo: true, 
        repeat: -1, 
        delay: 5.0 
    });

    ScrollTrigger.sort();
    ScrollTrigger.refresh();
  }, { scope: containerRef });

  return (
    <section ref={containerRef} className="bg-[#080808] w-full h-screen pt-24 flex flex-col justify-center items-center overflow-hidden origin-center">
      <div className="bento-inner w-full max-w-7xl mx-auto px-10 md:px-16 relative z-10">
        
        {/* Overarching Section Heading matching Navbar */}
        <div className="bento-heading text-center mb-12">
          <div className="inline-flex items-center gap-2 bg-[#121212] px-6 py-3 rounded-full border border-[#222222] mb-6">
            <span className="material-symbols-outlined text-primary text-sm">stars</span>
            <span className="font-label text-xs uppercase tracking-widest text-[#94a3b8]">Platform Capabilities</span>
          </div>
          <h2 className="font-headline text-2xl md:text-4xl font-black tracking-tight text-white mb-4 uppercase italic">
            Core Features
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 h-[auto] min-h-[500px] perspective-[1000px]">
          
          {/* EARN WHILE YOU LEARN (8 col) */}
          <div className="card-earn md:col-span-8 bg-[#121212] border border-[#222222] rounded-[1.5rem] p-8 flex flex-col justify-between overflow-hidden relative shadow-2xl transform-gpu will-change-transform">
            <div className="earn-noise absolute inset-0 bg-[url('https://grainy-gradients.vercel.app/noise.svg')] opacity-0 mix-blend-overlay z-0 pointer-events-none" />
            <div className="relative z-10">
              <span className="font-label text-primary tracking-widest text-xs uppercase mb-3 block">Professional Growth</span>
              <h3 className="font-headline text-3xl font-black mb-3">
                Earn While You <span className="earn-learn-text italic transition-colors">Learn.</span>
              </h3>
              <p className="earn-subtext opacity-0 translate-y-4 text-[#94a3b8] max-w-md text-sm">Build real-world marketing experience with global top-tier brands while earning income on your own schedule.</p>
            </div>
            <div className="absolute bottom-0 right-0 w-2/3 h-2/3 opacity-20 pointer-events-none">
              <span className="material-symbols-outlined text-[200px] text-primary translate-x-[30%] translate-y-[30%]">monitoring</span>
            </div>
          </div>

          {/* GAMIFIED (4 col) */}
          <div className="card-game md:col-span-4 bg-[#121212] border border-[#222222] rounded-[1.5rem] p-0 flex flex-col justify-center items-center text-center shadow-2xl overflow-hidden relative transform-gpu will-change-transform">
            {/* Base Dark State */}
            <div className="absolute inset-0 p-6 flex flex-col justify-center items-center z-10 pointer-events-none">
              <div className="bg-white/5 w-16 h-16 rounded-full flex items-center justify-center mb-4">
                <span className="game-icon-pulse material-symbols-outlined text-3xl text-[#94a3b8]">casino</span>
              </div>
              <h3 className="game-text font-headline text-xl font-black mb-1 uppercase italic text-[#94a3b8]">Gamified</h3>
              <p className="game-text font-medium text-xs text-white/30 px-4">Spin wheels, unlock badges, and level up your influence.</p>
            </div>
            
            {/* Liquid Fill Overlay */}
            <div className="liquid-fill absolute inset-0 bg-primary z-20 flex flex-col justify-center items-center text-black pointer-events-none" style={{ clipPath: "polygon(0% 0%, 0% 0%, 0% 100%, 0% 100%)" }}>
              {/* Internal Streak passing through liquid */}
              <div className="liquid-streak absolute top-0 bottom-0 w-32 bg-gradient-to-r from-transparent via-white/50 to-transparent skew-x-[-20deg] will-change-transform" />
              
              <div className="bg-black/10 w-16 h-16 rounded-full flex items-center justify-center mb-4 border border-black/10">
                <span className="material-symbols-outlined text-3xl">casino</span>
              </div>
              <h3 className="font-headline text-xl font-black mb-1 uppercase italic shadow-sm">Gamified</h3>
              <p className="font-medium text-xs text-black/70 px-4">Spin wheels, unlock badges, and level up your influence.</p>
              
              {/* Uneven leading edge glow simulating liquid volume */}
              <div className="absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-r from-transparent to-[#ffffff]/30 blur-md pointer-events-none" />
            </div>
          </div>

          {/* COMPETE & GROW (4 col) */}
          <div className="card-compete md:col-span-4 bg-[#121212] border border-[#222222] rounded-[1.5rem] p-6 shadow-[0_0_30px_rgba(0,0,0,0.8)] flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <span className="material-symbols-outlined text-primary text-2xl">leaderboard</span>
                <h3 className="font-headline text-lg font-bold">Compete &amp; Grow</h3>
              </div>
              <p className="text-[#94a3b8] mb-4 text-sm">Track your rank on national leaderboards and benchmark against the best.</p>
            </div>
            
            <div className="space-y-2">
              <div className="flex justify-between items-center text-[10px] font-label opacity-60">
                <span className="compete-label-left opacity-0 translate-y-2">TOP 1% PEER GROUP</span>
                <span className="compete-label-right opacity-0 translate-y-2">98th PERCENTILE</span>
              </div>
              
              <div className="compete-bar-wrapper transform-gpu" style={{ perspective: "500px" }}>
                <div className="h-1.5 bg-[#222222] rounded-full w-full overflow-hidden shadow-inner">
                  <div className="compete-bar-fill h-full bg-primary w-[0%] relative">
                    {/* Light sweep inside bar */}
                    <div className="absolute top-0 bottom-0 w-10 bg-gradient-to-r from-transparent via-white to-transparent opacity-50 animate-pulse skew-x-[-20deg]" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* REWARDS MARKETPLACE (8 col) */}
          <div className="card-rewards md:col-span-8 bg-[#121212] border border-[#222222] rounded-[1.5rem] p-8 flex items-center gap-8 shadow-[0_0_30px_rgba(0,0,0,0.8)] overflow-hidden relative transform-gpu" style={{ transformStyle: "preserve-3d" }}>
            <div className="flex-1 relative z-10 translate-z-[20px]">
              <h3 className="font-headline text-2xl font-black mb-3 uppercase drop-shadow-md">
                Rewards <br /><span className="italic text-primary">Marketplace.</span>
              </h3>
              <p className="text-[#94a3b8] mb-6 drop-shadow-sm text-sm">Redeem earned points for limited-edition swag, exclusive vouchers, and event access.</p>
              <button className="rewards-btn scale-0 opacity-0 bg-white text-black font-bold px-5 py-2 rounded-full hover:bg-primary transition-colors shadow-xl text-sm">
                Browse Store
              </button>
            </div>
            <div className="hidden md:block w-1/3 relative z-10 translate-z-[40px]">
              <div className="bg-[#1a1a1a] p-4 rounded-xl border border-[#222222] rotate-6 translate-y-2 flex items-center justify-center h-32 shadow-2xl">
                <span className="rewards-icon material-symbols-outlined text-primary text-5xl drop-shadow-[0_0_15px_rgba(204,255,0,0.5)]">redeem</span>
              </div>
            </div>
            
            {/* Dynamic background element for depth */}
            <div className="absolute right-0 bottom-0 w-64 h-64 bg-primary/5 rounded-full blur-[100px] translate-z-[-10px] pointer-events-none" />
          </div>

        </div>
      </div>
    </section>
  );
}
