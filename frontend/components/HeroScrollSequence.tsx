"use client";

import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import Link from 'next/link';

gsap.registerPlugin(ScrollTrigger);

const FRAME_COUNT = 57;

export default function HeroScrollSequence() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const canvasContainerRef = useRef<HTMLDivElement>(null);
  
  const labelRef = useRef<HTMLSpanElement>(null);
  const headlineRef = useRef<HTMLHeadingElement>(null);
  const subheadingRef = useRef<HTMLParagraphElement>(null);
  const ctaRef = useRef<HTMLDivElement>(null);
  const logoRef = useRef<HTMLDivElement>(null);
  
  const dashboardRef = useRef<HTMLDivElement>(null);

  const [images, setImages] = useState<HTMLImageElement[]>([]);

  // Preload images
  useEffect(() => {
    const loadedImages: HTMLImageElement[] = [];
    let loadedCount = 0;

    for (let i = 0; i < FRAME_COUNT; i++) {
        const img = new Image();
        const indexStr = i.toString().padStart(3, '0');
        img.src = `/frames/frame_${indexStr}.webp`;
        img.onload = () => {
            loadedCount++;
            if (loadedCount === FRAME_COUNT) {
                setImages(loadedImages);
            }
        };
        loadedImages.push(img);
    }
  }, []);

  const renderFrame = (index: number) => {
      if (!canvasRef.current || images.length !== FRAME_COUNT) return;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx || !canvas.parentElement) return;

      const img = images[index];
      if (!img) return;

      // Update inner pixel tracking
      canvas.width = canvas.parentElement.clientWidth;
      canvas.height = canvas.parentElement.clientHeight;

      const scale = Math.max(canvas.width / img.width, canvas.height / img.height);
      const drawWidth = img.width * scale;
      const drawHeight = img.height * scale;
      const offsetX = (canvas.width - drawWidth) / 2;
      const offsetY = (canvas.height - drawHeight) / 2;

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);
  };

  useEffect(() => {
      const handleResize = () => {
          renderFrame(0);
          ScrollTrigger.refresh();
      };
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
  }, [images]);

  useEffect(() => {
      if (images.length === FRAME_COUNT) {
          renderFrame(0);
      }
  }, [images]);

  useGSAP(() => {
    if (images.length !== FRAME_COUNT) return;

    const scrollObj = { frame: 0 };
    
    // tl spans a 400vh trigger range
    // scrub: 2 significantly smooths out frame jumps between images!
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: containerRef.current,
        start: "top top",
        end: "+=250%", // Reduced scroll distance for a faster, punchier animation sequence
        pin: true,
        scrub: 2, 
      }
    });

    // We use a timeline duration mapping logic 0->10
    
    // Initial static states
    gsap.set(canvasContainerRef.current, { width: '100vw', left: '0vw' });
    gsap.set(logoRef.current, { left: '50vw', xPercent: -50, top: '50vh', yPercent: -50, scale: 1, opacity: 1, filter: 'blur(0px)' });
    gsap.set(dashboardRef.current, { opacity: 0, scale: 0.9, y: 30 });
    gsap.set([labelRef.current, headlineRef.current, subheadingRef.current, ctaRef.current], { 
      opacity: 0, y: 50 
    });

    // ---- THE TIMELINE SEQUENCE ---- //

    // 1. Scrub Canvas Frames globally across the scroll distance
    tl.to(scrollObj, {
      frame: FRAME_COUNT - 1,
      snap: "frame",
      ease: "power1.inOut",
      duration: 10,
      onUpdate: () => renderFrame(Math.floor(scrollObj.frame)),
    }, 0);

    // 2. Shrink and Shift the canvas to the right half
    tl.to(canvasContainerRef.current, {
        width: '50vw',
        left: '50vw',
        duration: 2.5,
        ease: 'power2.inOut',
    }, 0.5); // Starts slightly after scrolling begins

    // Logo moves synchronously with the canvas center (from 50vw to 75vw)
    tl.to(logoRef.current, {
        left: '75vw',
        duration: 2.5,
        ease: 'power2.inOut',
    }, 0.5);

    // Beautiful 'Pop' flash effect for the logo when it reaches its right destination
    tl.to(logoRef.current, {
        scale: 1.8,
        opacity: 0,
        filter: 'blur(12px)',
        duration: 0.8,
        ease: 'power2.in',
    }, 2.5); // Fires exactly as it glides into final position

    // 3. Staggered Text Entrances dynamically on the left side
    // (Notice these animations start shortly after the canvas begins its shift right)
    tl.to(labelRef.current, { opacity: 1, y: 0, duration: 1.5, ease: 'power2.out' }, 1.5);
    tl.to(headlineRef.current, { opacity: 1, y: 0, duration: 2, ease: 'power3.out' }, 2.5);
    tl.to(subheadingRef.current, { opacity: 1, y: 0, duration: 2, ease: 'power3.out' }, 4);
    tl.to(ctaRef.current, { opacity: 1, y: 0, duration: 2, ease: 'power3.out' }, 5.5);

    // 4. The Final Swaps on the Right Column (Canvas out, Dashboard in)
    tl.to(canvasRef.current, { opacity: 0, duration: 1.5, ease: 'power2.inOut' }, 8.5);
    tl.to(dashboardRef.current, { opacity: 1, scale: 1, y: 0, duration: 1.5, ease: 'power3.out' }, 8.5);

    // 5. Add dead-space to the end of the timeline to make the final state "linger"
    tl.to({}, { duration: 3 });

    // CRITICAL FIX: Since this massive 250vh pin is injected asynchronously (after 57 images load),
    // we MUST force GSAP to globally re-measure all triggers on the page so downstream pinned sections
    // (like BrandScroll) don't overlap or break.
    ScrollTrigger.sort();
    ScrollTrigger.refresh();

  }, { dependencies: [images], scope: containerRef });

  return (
    <section ref={containerRef} className="relative w-full h-screen bg-[#000000] overflow-hidden">
      <div className="w-full h-full flex items-center border-b border-[#222222]">
        
        {/* DYNAMIC BACKGROUND / ANIMATION LAYER */}
        {/* Translates dynamically from 100vw/0vw to 50vw/50vw */}
        <div ref={canvasContainerRef} className="absolute h-screen z-0 top-0 flex items-center justify-center pt-20">
          <canvas ref={canvasRef} className="w-full h-full object-cover" />
        </div>

        {/* LOGO LAYER (Animates and Pops out) */}
        <div ref={logoRef} className="absolute z-10 pointer-events-none text-center">
          <div className="text-5xl md:text-8xl font-black font-headline tracking-tighter uppercase drop-shadow-[0_0_20px_rgba(204,255,0,0.4)]">
            <span className="text-white">Grove</span><span className="text-primary italic">Growth</span>
          </div>
        </div>

        {/* UI FOREGROUND LAYER */}
        <div className="relative z-10 w-full h-full max-w-7xl mx-auto px-8 flex pt-20">
          
          {/* Left Column (Text) */}
          <div className="w-1/2 h-full flex flex-col justify-center pr-[10%] pointer-events-none">
            <span ref={labelRef} className="font-label uppercase tracking-[0.3em] text-primary text-xs mb-4 block opacity-0 pointer-events-none">
              Engineered for Influence
            </span>
            <h1 ref={headlineRef} className="font-headline text-5xl md:text-7xl font-extrabold leading-[0.9] tracking-tight mb-6 opacity-0 pointer-events-none">
              Become a Campus{" "}
              <span className="italic text-primary block mt-1">Ambassador.</span>
              <span className="block mt-4 text-4xl text-[#e2e8f0]">Earn Points.<br/>Unlock Rewards.</span>
            </h1>
            <p ref={subheadingRef} className="text-[#94a3b8] text-lg md:text-xl max-w-md mb-10 leading-relaxed font-body opacity-0 pointer-events-none">
              Complete brand campaigns, earn points, climb leaderboards, and redeem exciting rewards—all in one high-performance platform.
            </p>
            <div ref={ctaRef} className="flex flex-wrap gap-4 opacity-0 pointer-events-auto">
              <Link href="/register" className="bg-primary text-black font-bold px-8 py-4 rounded-full text-lg hover:scale-105 active:scale-90 transition-transform flex items-center gap-2">
                Register Now <span className="material-symbols-outlined">arrow_forward</span>
              </Link>
              <a href="#features" className="border border-[#222222] bg-[#121212]/50 backdrop-blur-md text-[#f5f6f8] font-bold px-8 py-4 rounded-full text-lg hover:bg-[#1a1a1a] transition-colors">
                Explore Brands
              </a>
            </div>
          </div>
          
          {/* Right Column (Dashboard Output) */}
          <div className="w-1/2 h-full relative flex items-center justify-center pl-8 pointer-events-none">
            <div ref={dashboardRef} className="relative w-full opacity-0 pointer-events-auto">
              <div className="absolute -inset-4 bg-primary/10 blur-[100px] rounded-full" />
              <div className="bg-[#121212] border border-[#222222] p-4 rounded-[2rem] shadow-2xl rotate-2 hover:rotate-0 transition-transform duration-500 overflow-hidden">
                <div className="rounded-[1.5rem] w-full aspect-[4/3] bg-[#1a1a1a] flex items-center justify-center opacity-90">
                  <div className="text-center">
                    <span className="material-symbols-outlined text-primary text-5xl mb-3 block">monitoring</span>
                    <p className="font-headline font-black text-2xl text-white uppercase">Dashboard</p>
                    <p className="text-[#94a3b8] text-sm mt-1">Your performance hub</p>
                  </div>
                </div>
              </div>
              <div className="absolute -bottom-6 -left-10 bg-[#1a1a1a] border border-primary p-6 rounded-2xl shadow-xl hidden md:block max-w-[240px]">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center">
                    <span className="material-symbols-outlined text-black">workspace_premium</span>
                  </div>
                  <div>
                    <p className="font-label text-[10px] text-primary tracking-widest uppercase">Global Rank</p>
                    <p className="font-headline font-bold text-white text-xl">#42</p>
                  </div>
                </div>
                <div className="h-1 bg-[#222222] rounded-full overflow-hidden">
                  <div className="w-3/4 h-full bg-primary" />
                </div>
                <p className="text-[10px] mt-2 text-[#94a3b8] uppercase tracking-tighter">750 / 1000 XP to Gold Tier</p>
              </div>
            </div>
          </div>

        </div>

      </div>
    </section>
  );
}
