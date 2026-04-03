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
        end: "+=350%", // Spans a massive height to give ample scrolling space for 5 cards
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

    // 2. Sequential Card Storytelling
    const cards = gsap.utils.toArray<HTMLDivElement>('.b-card');
    
    cards.forEach((card, index) => {
        const startTime = 1.5 + (index * 2); // Start after title, spaced by 2 scroll units each
        const content = card.querySelector('.b-content');
        const glowBorder = card.querySelector('.b-border');
        
        // Step A: Entry Motion (slide from left + rotation + momentum)
        tl.fromTo(card,
            { x: -200, rotation: -12, opacity: 0, scale: 0.8 },
            { x: 0, rotation: 0, opacity: 1, scale: 1.05, duration: 1, ease: "power2.out" },
            startTime
        );

        // Step B: Impact Feedback (Overshoot settle)
        tl.to(card, { scale: 1.0, duration: 0.5, ease: "bounce.out" }, startTime + 1);

        // Step C: Activation Glow (Border emits neon pulse)
        tl.to(glowBorder, { 
            opacity: 1, 
            boxShadow: "0 0 25px rgba(204,255,0,0.8)", 
            borderColor: "#ccff00",
            duration: 0.5 
        }, startTime + 1);
        
        // settle back to subtle neon
        tl.to(glowBorder, { 
            opacity: 0.5, 
            boxShadow: "0 0 5px rgba(204,255,0,0.2)",
            borderColor: "#445500",
            duration: 0.5 
        }, startTime + 3.0);
        
        // Step D: Content Reveal inside card
        tl.fromTo(content, 
           { y: 30, opacity: 0 }, 
           { y: 0, opacity: 1, duration: 0.8, ease: "power2.out" },
           startTime + 1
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
      
      <div className="relative z-10 w-full max-w-7xl mx-auto px-8">
        
        {/* Title Block */}
        <div className="text-center mb-16">
          <span className="font-label uppercase tracking-[0.4em] text-primary text-xs block mb-4">The Protocol</span>
          <h2 className="title-flicker font-headline text-4xl md:text-5xl font-extrabold opacity-0">
            5-Step Ambassador <span className="italic">Blueprint</span>
          </h2>
        </div>

        {/* Cards Wrapper */}
        <div className="flex flex-col md:flex-row gap-4 w-full items-stretch">
          {STEPS.map((step, i) => (
             <div key={i} className="b-card bg-[#121212] p-8 rounded-[1.5rem] relative opacity-0 flex-1 flex flex-col transform-gpu">
                
                {/* Glowing border node triggered by GSAP */}
                <div className="b-border absolute inset-0 rounded-[1.5rem] border border-[#222222] opacity-100 transition-colors pointer-events-none" />
                
                <div className="b-content flex flex-col relative z-10 opacity-0">
                    <div className="w-12 h-12 bg-primary rounded-full flex items-center justify-center text-black font-black mb-6 shrink-0 shadow-[0_0_15px_rgba(204,255,0,0.4)]">
                        {step.num}
                    </div>
                    <h3 className="font-headline font-bold text-xl mb-3 text-white leading-tight">
                        {step.title}
                    </h3>
                    <p className="text-[#94a3b8] text-sm leading-relaxed">
                        {step.desc}
                    </p>
                </div>
             </div>
          ))}
        </div>
        
      </div>
    </section>
  );
}
