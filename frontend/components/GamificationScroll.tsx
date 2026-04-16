"use client";

import React, { useRef, useState, useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger);

// ─── Data ────────────────────────────────────────────────────────────────────

const INITIAL_FEED = [
  { task: "Adobe Workshop", pts: "+250 PTS", time: "2h ago" },
  { task: "Spotify Social Post", pts: "+100 PTS", time: "Yesterday" },
  { task: "Nike Launch Event", pts: "+500 PTS", time: "2 days ago" },
  { task: "Red Bull Sampling", pts: "+150 PTS", time: "3 days ago" },
];

const TICKER_POOL = [
  { task: "Google Campus Talk", pts: "+300 PTS", time: "Just now" },
  { task: "Puma Brand Drop", pts: "+200 PTS", time: "Just now" },
  { task: "Swiggy Promo Reel", pts: "+175 PTS", time: "Just now" },
  { task: "Boat Influencer Kit", pts: "+220 PTS", time: "Just now" },
  { task: "Zomato Food Festival", pts: "+400 PTS", time: "Just now" },
  { task: "Cred Campus Drive", pts: "+350 PTS", time: "Just now" },
  { task: "Myntra Style Shoot", pts: "+280 PTS", time: "Just now" },
  { task: "Razorpay Hackathon", pts: "+500 PTS", time: "Just now" },
];

const TOP_AMBASSADORS = [
  { rank: "01", name: "Parsh J.", rawPts: 4200, displayPts: "4.2k PTS", top: true },
  { rank: "02", name: "Akshat L.", rawPts: 3800, displayPts: "3.8k PTS", top: false },
  { rank: "03", name: "Ashutosh T.", rawPts: 3500, displayPts: "3.5k PTS", top: false },
  { rank: "04", name: "Anuraag T.", rawPts: 3100, displayPts: "3.1k PTS", top: false },
  { rank: "05", name: "Mia C.", rawPts: 2900, displayPts: "2.9k PTS", top: false },
];

// ─── Component ───────────────────────────────────────────────────────────────

export default function GamificationScroll() {
  const sectionRef = useRef<HTMLElement>(null);
  const [feed, setFeed] = useState(INITIAL_FEED);
  const [incomingIdx, setIncomingIdx] = useState(0); // new item highlight
  const tickerIdxRef = useRef(0);

  // ── Option D: Live Activity Feed Ticker ───────────────────────────────────
  useEffect(() => {
    const interval = setInterval(() => {
      const next = TICKER_POOL[tickerIdxRef.current % TICKER_POOL.length];
      tickerIdxRef.current++;
      setFeed((prev) => [next, ...prev.slice(0, 3)]);
      setIncomingIdx(0); // newest item is always index 0
      // clear highlight after 1.5s
      setTimeout(() => setIncomingIdx(-1), 1500);
    }, 3000);

    return () => clearInterval(interval);
  }, []);

  // ── Option A: Pinned Cinematic Wow Factor Animation ────────────────────────
  useGSAP(
    () => {
      // Create auto-playing timeline bounded to a pinned section
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: sectionRef.current,
          start: "center center", // Lock exactly in the middle of the screen
          end: "+=100%", // Stay pinned briefly while playing
          pin: true,
          toggleActions: "play none none reverse", // Play automatically, reverse on scroll up
        },
      });

      // Initially prepare 3D perspective
      gsap.set(".gami-card-feed, .gami-card-leader, .gami-card-right", { 
        transformPerspective: 1200 
      });

      // 1. Text reveals with dramatic scale/blur
      tl.fromTo(
        ".gami-label",
        { y: 50, opacity: 0, scale: 0.8 },
        { y: 0, opacity: 1, scale: 1, duration: 0.5, ease: "power2.out" },
        0
      );
      tl.fromTo(
        ".gami-headline",
        { y: 80, opacity: 0, scale: 0.9, filter: "blur(10px)" },
        { y: 0, opacity: 1, scale: 1, filter: "blur(0px)", duration: 1.0, ease: "power3.out" },
        0.2
      );
      tl.fromTo(
        ".gami-subtitle",
        { x: 50, opacity: 0 },
        { x: 0, opacity: 1, duration: 0.8, ease: "power2.out" },
        0.5
      );

      // 2. Wrap Cards in from deep 3D space
      tl.fromTo(
        ".gami-card-feed",
        { z: -800, rotationY: -45, rotationX: 10, opacity: 0, x: -200 },
        { z: 0, rotationY: 0, rotationX: 0, opacity: 1, x: 0, duration: 1.5, ease: "power3.out" },
        1.0
      );

      tl.fromTo(
        ".gami-card-leader",
        { z: -1000, rotationX: 20, opacity: 0, y: 150, scale: 0.8 },
        { z: 0, rotationX: 0, opacity: 1, y: 0, scale: 1, duration: 1.5, ease: "power3.out" },
        1.2
      );

      tl.fromTo(
        ".gami-card-right",
        { z: -800, rotationY: 45, rotationX: 10, opacity: 0, x: 200 },
        { z: 0, rotationY: 0, rotationX: 0, opacity: 1, x: 0, duration: 1.5, ease: "power3.out" },
        1.4
      );

      // 3. Stagger inner rows
      tl.fromTo(
        ".gami-leader-row",
        { x: -50, opacity: 0 },
        { x: 0, opacity: 1, duration: 0.8, stagger: 0.15 },
        2.0
      );
      tl.fromTo(
        ".gami-feed-row",
        { x: -30, opacity: 0 },
        { x: 0, opacity: 1, duration: 0.8, stagger: 0.15 },
        2.2
      );
      tl.fromTo(
        ".gami-badge-icon",
        { scale: 0, opacity: 0, rotation: -90 },
        { scale: 1, opacity: 1, rotation: 0, duration: 1.0, ease: "back.out(2)", stagger: 0.2 },
        2.4
      );

      // 4. PTS counters scrub with the scroll
      TOP_AMBASSADORS.forEach((amb, i) => {
        const el = document.querySelector(`.gami-pts-${i}`);
        if (!el) return;
        const target = amb.rawPts;
        tl.fromTo(
          el,
          { innerText: 0 },
          {
            innerText: target,
            duration: 2.0, // Lasts for a long stretch of the scroll
            snap: { innerText: 50 },
            onUpdate() {
              const val = Math.round(parseFloat((el as HTMLElement).innerText));
              (el as HTMLElement).innerText =
                val >= 1000 ? `${(val / 1000).toFixed(1)}k PTS` : `${val} PTS`;
            },
          },
          2.5 + i * 0.1
        );
      });

      // 5. Sliding Glass Highlight Sequence
      const slideDur = 0.8;
      const easeStr = "power3.inOut";
      
      const hlRow = { color: "#000", borderColor: "transparent", ease: easeStr, duration: slideDur };
      const hlAvatar = { backgroundColor: "rgba(0,0,0,0.1)", borderColor: "rgba(0,0,0,0.1)", ease: easeStr, duration: slideDur };
      
      const neutralRow = { color: "#f5f6f8", borderColor: "rgba(34,34,34,0.5)", ease: easeStr, duration: slideDur };
      const neutralAvatar = { backgroundColor: "#1a1a1a", borderColor: "transparent", ease: easeStr, duration: slideDur };

      const timeStarts = [6.0, 7.0, 8.0, 9.0];

      // Enable the block shadow glow before sliding
      tl.to(".gami-slider-block", {
        boxShadow: "0 0 20px rgba(204,255,0,0.3)",
        duration: 0.3,
      }, 5.7);

      // Slide 0 -> 1
      tl.to(".gami-slider-block", { y: 64, ease: easeStr, duration: slideDur }, timeStarts[0]);
      tl.to(".gami-row-0", neutralRow, timeStarts[0]);
      tl.to(".gami-avatar-0", neutralAvatar, timeStarts[0]);
      tl.to(".gami-row-1", hlRow, timeStarts[0]);
      tl.to(".gami-avatar-1", hlAvatar, timeStarts[0]);

      // Slide 1 -> 2
      tl.to(".gami-slider-block", { y: 128, ease: easeStr, duration: slideDur }, timeStarts[1]);
      tl.to(".gami-row-1", neutralRow, timeStarts[1]);
      tl.to(".gami-avatar-1", neutralAvatar, timeStarts[1]);
      tl.to(".gami-row-2", hlRow, timeStarts[1]);
      tl.to(".gami-avatar-2", hlAvatar, timeStarts[1]);

      // Slide 2 -> 3
      tl.to(".gami-slider-block", { y: 192, ease: easeStr, duration: slideDur }, timeStarts[2]);
      tl.to(".gami-row-2", neutralRow, timeStarts[2]);
      tl.to(".gami-avatar-2", neutralAvatar, timeStarts[2]);
      tl.to(".gami-row-3", hlRow, timeStarts[2]);
      tl.to(".gami-avatar-3", hlAvatar, timeStarts[2]);

      // Slide 3 -> 0 (Back to Top)
      tl.to(".gami-slider-block", { y: 0, ease: easeStr, duration: slideDur }, timeStarts[3]);
      tl.to(".gami-row-3", neutralRow, timeStarts[3]);
      tl.to(".gami-avatar-3", neutralAvatar, timeStarts[3]);
      tl.to(".gami-row-0", hlRow, timeStarts[3]);
      tl.to(".gami-avatar-0", hlAvatar, timeStarts[3]);

      // Final Bloom
      tl.to(".gami-slider-block", { boxShadow: "0 0 45px rgba(204,255,0,0.8)", duration: 0.6 }, timeStarts[3] + slideDur);

      ScrollTrigger.sort();
      ScrollTrigger.refresh();
    },
    { scope: sectionRef }
  );

  return (
    <section
      ref={sectionRef}
      id="ambassadors"
      className="bg-[#0c0c0c] w-full h-screen flex flex-col justify-center items-center overflow-hidden"
    >
      <div className="w-full max-w-7xl mx-auto px-10 md:px-16 relative z-10">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-8 mb-10">
          <div className="flex-1 max-w-3xl perspective-[1000px]">
            <span className="gami-label font-label uppercase tracking-[0.4em] text-primary text-xs block relative">
              Gamification
            </span>
            <h2 className="gami-headline font-headline text-3xl md:text-4xl lg:text-[3rem] font-black mt-4 leading-[1.1] tracking-tight relative">
              Stay motivated with a fully{" "}
              <span className="italic relative inline-block text-primary drop-shadow-[0_0_15px_rgba(204,255,0,0.4)]">gamified experience</span>
            </h2>
          </div>
          <div className="gami-subtitle md:max-w-sm shrink-0">
            <p className="text-[#94a3b8] text-sm md:text-base leading-relaxed border-l-2 border-primary/50 pl-5 py-1 backdrop-blur-sm bg-primary/5 rounded-r-xl">
              Unlock achievements, climb ranks, and turn your brand advocacy
              into a rewarding journey.
            </p>
          </div>
        </div>

        {/* Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8">

          {/* ── Activity Feed ── */}
          <div className="gami-card-feed md:col-span-4 bg-[#121212] border border-[#222222] rounded-3xl p-5 md:p-6 hover:border-primary hover:shadow-[0_0_20px_rgba(204,255,0,0.15)] transition-all flex flex-col h-[360px]">
            <div className="flex items-center justify-between mb-4">
              <h4 className="font-headline text-lg font-bold">Activity Feed</h4>
              <span className="material-symbols-outlined text-primary text-sm">
                history
              </span>
            </div>

            {/* Live incoming indicator */}
            <div className="flex items-center gap-1.5 mb-3">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
              <span className="text-[9px] text-primary font-label uppercase tracking-widest">
                Live
              </span>
            </div>

            <div className="space-y-3 flex-1 overflow-hidden">
              {feed.map((item, i) => (
                <div
                  key={`${item.task}-${i}`}
                  className={`gami-feed-row flex items-center justify-between p-3 rounded-2xl border transition-all duration-500 ${
                    i === incomingIdx
                      ? "bg-primary/10 border-primary/40 scale-[1.01]"
                      : "bg-[#080808]/50 border-[#222222]/50"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="material-symbols-outlined text-primary text-sm">
                      check_circle
                    </span>
                    <div>
                      <p className="text-xs font-bold">{item.task}</p>
                      <p className="text-[9px] text-[#94a3b8] uppercase">
                        {item.time}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-bold text-primary">
                    {item.pts}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* ── Leaderboard ── */}
          <div className="gami-card-leader md:col-span-5 bg-[#121212] border border-[#222222] rounded-3xl p-5 md:p-6 hover:border-primary hover:shadow-[0_0_20px_rgba(204,255,0,0.15)] transition-all flex flex-col h-[360px]">
            <div className="flex items-center justify-between mb-4">
              <h4 className="font-headline text-lg font-bold">
                Top Ambassadors
              </h4>
              <span className="bg-primary/20 text-primary text-[9px] px-2 py-1 rounded-full font-bold uppercase">
                Weekly
              </span>
            </div>
            <div className="space-y-2 flex-1 overflow-hidden relative">
              {/* Sliding Glass Highlights Background Block */}
              <div 
                className="gami-slider-block absolute top-0 left-0 w-full h-[56px] rounded-2xl z-0" 
                style={{ backgroundColor: "#ccff00" }} 
              />

              {TOP_AMBASSADORS.map((a, i) => (
                <div
                  key={a.rank}
                  className={`gami-leader-row gami-row-${i} relative z-10 flex items-center gap-3 p-3 rounded-2xl font-bold text-sm ${
                    a.top
                      ? "text-black border border-transparent"
                      : "text-[#f5f6f8] border border-[#222222]/50"
                  }`}
                >
                  <span className={`w-5 text-center text-xs opacity-60`}>
                    {a.rank}
                  </span>
                  <div
                    className={`gami-avatar-${i} w-8 h-8 rounded-full ${
                      a.top
                        ? "bg-black/10 border border-black/10"
                        : "bg-[#1a1a1a]"
                    }`}
                  />
                  <span className="flex-1">{a.name}</span>
                  <span className={`gami-pts-${i} text-xs tabular-nums opacity-60`}>
                    {a.displayPts}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* ── Badges + Spin Wheel ── */}
          <div className="gami-card-right md:col-span-3 flex flex-col gap-4 h-[360px]">
            {/* Badges */}
            <div className="bg-[#121212] border border-[#222222] rounded-3xl p-4 md:p-5 flex-1 hover:border-primary hover:shadow-[0_0_20px_rgba(204,255,0,0.15)] transition-all overflow-hidden flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-headline text-base font-bold">Badges</h4>
              </div>
              <div className="grid grid-cols-2 gap-2 flex-1">
                {[
                  { icon: "workspace_premium", label: "Early Bird", locked: false },
                  { icon: "local_fire_department", label: "Streak", locked: false },
                  { icon: "lock", label: "Master", locked: true },
                  { icon: "lock", label: "Legend", locked: true },
                ].map((badge) => (
                  <div
                    key={badge.label}
                    className={`gami-badge-icon aspect-square bg-[#080808]/50 rounded-2xl border flex flex-col items-center justify-center p-2 text-center transition-colors ${
                      badge.locked
                        ? "border-[#222222]/50 opacity-30"
                        : "border-[#222222]/50 hover:border-primary"
                    }`}
                  >
                    <span
                      className={`material-symbols-outlined text-2xl mb-1 ${
                        badge.locked ? "text-[#94a3b8]" : "text-primary"
                      }`}
                    >
                      {badge.icon}
                    </span>
                    <span className="text-[7px] font-label uppercase tracking-widest">
                      {badge.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Spin Wheel */}
            <div className="bg-primary border border-primary rounded-3xl p-4 flex-1 flex flex-col items-center justify-center text-black cursor-pointer hover:shadow-[0_0_20px_rgba(204,255,0,0.15)] relative overflow-hidden group">
              <div className="relative z-10 text-center">
                <div
                  className="w-16 h-16 rounded-full bg-black/10 border-2 border-black/20 flex items-center justify-center mb-2 mx-auto animate-spin"
                  style={{ animationDuration: "10s" }}
                >
                  <div className="absolute inset-1 bg-primary rounded-full flex items-center justify-center border-2 border-black/10">
                    <span className="material-symbols-outlined text-xl">
                      casino
                    </span>
                  </div>
                </div>
                <h4 className="font-headline font-black uppercase text-xs tracking-tighter italic">
                  Spin the Wheel
                </h4>
                <p className="text-[8px] font-bold opacity-70">DAILY REWARDS</p>
              </div>
              <div className="absolute -right-4 -bottom-4 opacity-10">
                <span className="material-symbols-outlined text-[80px]">
                  stars
                </span>
              </div>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}
