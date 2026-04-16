"use client";

import React, { useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger);

const STEPS = [
  { num: "01", title: "Register & Verify", desc: "Upload student ID for instant verification." },
  { num: "02", title: "Browse Campaigns", desc: "Filter by brands and interest categories." },
  { num: "03", title: "Enroll & Activate", desc: "Single-click activation for selected tasks." },
  { num: "04", title: "Submit Proof", desc: "Link socials or upload evidence files." },
  { num: "05", title: "Earn & Redeem", desc: "Get approved and unlock marketplace rewards." },
];

export default function BlueprintScroll() {
  const containerRef = useRef<HTMLElement>(null);

  useGSAP(() => {
    // Master timeline mapped to Scroll scrub
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: containerRef.current,
        start: "center center", 
        end: "+=275%", // Spans a height to give ample scrolling space for 5 cards
        pin: true,
        scrub: 1,
      }
    });

    // 1. Section Entry (Focus Shift & Title Flicker)
    tl.to(".bg-darken", { opacity: 0.6, duration: 1 }, 0);
    
    // Lightning Reveal Keyframes
    tl.to(".title-flicker", { 
       keyframes: {
          "0%": { opacity: 0, scale: 0.95, filter: "brightness(1) blur(2px)" },
          "30%": { opacity: 1, scale: 1.0, filter: "brightness(2) blur(0px)", color: "#ccff00" },
          "50%": { opacity: 0.2, filter: "brightness(1)", color: "#ffffff" },
          "70%": { opacity: 1, filter: "brightness(3)", color: "#ccff00" },
          "100%": { opacity: 1, scale: 1, filter: "brightness(1)", color: "#ffffff" }
       },
       duration: 1.5,
       ease: "none"
    }, 0);

    // At the start, reveal the slider
    tl.to(".blueprint-slider", { opacity: 1, duration: 1 }, 1.0);

    // 2. Sequential Card Storytelling
    const cards = gsap.utils.toArray<HTMLDivElement>('.b-card');
    const indexItems = gsap.utils.toArray<HTMLDivElement>('.blueprint-index-item');
    
    cards.forEach((card, index) => {
        const startTime = 1.5 + (index * 2); // Start after title, spaced by 2 scroll units each
        const content = card.querySelector('.b-content');
        const glowBorder = card.querySelector('.b-border');
        
        // Slide the glass block to current index
        // height is 48px (h-12), gap is 16px (gap-4) => 64px offset
        tl.to(".blueprint-slider", {
            y: index * 64,
            duration: 1,
            ease: "power2.inOut"
        }, startTime - 0.5);

        // Highlight text color inside index
        tl.to(indexItems[index], {
            color: "#ffffff",
            scale: 1.1,
            duration: 0.5
        }, startTime);

        // Dim previous index item
        if (index > 0) {
            tl.to(indexItems[index - 1], {
                color: "#64748b", // slate-500
                scale: 1.0,
                duration: 0.5
            }, startTime);
        }

        // Step A: Entry Motion (slide from left + rotation + momentum)
        tl.fromTo(card,
            { x: -50, rotation: -6, opacity: 0, scale: 0.9 },
            { x: 0, rotation: 0, opacity: 1, scale: 1.0, duration: 1, ease: "power2.out" },
            startTime
        );

        // Step B: Activation Glow (Border emits neon pulse temporarily)
        tl.to(glowBorder, { 
            opacity: 1, 
            boxShadow: "0 0 15px rgba(204,255,0,0.4)", 
            borderColor: "#ccff00",
            duration: 0.5 
        }, startTime + 0.5);
        
        // settle back to subtle neon
        tl.to(glowBorder, { 
            opacity: 0.5, 
            boxShadow: "0 0 5px rgba(204,255,0,0.1)",
            borderColor: "#222222",
            duration: 0.5 
        }, startTime + 2.0);
        
        // Step D: Content Reveal inside card
        tl.fromTo(content, 
           { y: 20, opacity: 0 }, 
           { y: 0, opacity: 1, duration: 0.8, ease: "power2.out" },
           startTime + 0.5
        );
    });

    // End padding so user catches the final frame before unpinning
    tl.to({}, { duration: 2 });

    // Refresh globally instantly afterwards in case of dynamic DOM shifts (failsafe)
    ScrollTrigger.sort();
    ScrollTrigger.refresh();

  }, { scope: containerRef });

  return (
    <section ref={containerRef} className="bg-[#080808] h-screen relative overflow-hidden flex flex-col justify-center">
      {/* Background dark overlay for focus shift */}
      <div className="bg-darken absolute inset-0 bg-black opacity-0 z-0 pointer-events-none" />
      
      <div className="relative z-10 w-full max-w-7xl mx-auto px-10 md:px-16 flex flex-col md:flex-row gap-8 lg:gap-16 items-center">
        
        {/* Left Sidebar Index Tracker (Hidden on mobile) */}
        <div className="hidden md:flex flex-col gap-4 relative w-24 shrink-0 justify-center">
            {/* Sliding Frosted Glass Block */}
            <div className="blueprint-slider absolute top-0 left-0 w-full h-12 bg-primary/20 backdrop-blur-md rounded-2xl border border-primary/50 z-0 opacity-0 pointer-events-none shadow-[0_4px_24px_rgba(204,255,0,0.2)]" />
            
            {STEPS.map((step, i) => (
                <div key={"idx"+i} className="blueprint-index-item relative z-10 h-12 flex items-center justify-center font-headline font-black text-slate-500 text-xl transition-colors">
                    {step.num}
                </div>
            ))}
        </div>

        {/* Main Content Area */}
        <div className="flex-1 w-full flex flex-col justify-center">
          {/* Title Block */}
          <div className="text-left mb-14">
            <span className="font-label uppercase tracking-[0.4em] text-primary text-xs block mb-4">The Protocol</span>
            <h2 className="title-flicker font-headline text-3xl md:text-4xl font-extrabold opacity-0">
              5-Step Ambassador <span className="italic">Blueprint</span>
            </h2>
          </div>

          {/* Cards Wrapper */}
          <div className="flex flex-col md:flex-row gap-4 lg:gap-6 w-full items-stretch">
            {STEPS.map((step, i) => (
               <div key={i} className="b-card bg-[#121212] p-7 lg:p-9 rounded-[1.5rem] relative opacity-0 flex-1 flex flex-col transform-gpu">
                  
                  {/* Glowing border node triggered by GSAP */}
                  <div className="b-border absolute inset-0 rounded-[1.5rem] border border-[#222222] opacity-100 transition-colors pointer-events-none" />
                  
                  <div className="b-content flex flex-col relative z-10 opacity-0">
                      <div className="w-10 h-10 bg-primary/10 rounded-full flex items-center justify-center text-primary font-black mb-6 shrink-0 shadow-inner">
                          {step.num}
                      </div>
                      <h3 className="font-headline font-bold text-lg mb-3 text-white leading-tight">
                          {step.title}
                      </h3>
                      <p className="text-[#94a3b8] text-xs lg:text-sm leading-relaxed">
                          {step.desc}
                      </p>
                  </div>
               </div>
            ))}
          </div>
        </div>
        
      </div>
    </section>
  );
}
