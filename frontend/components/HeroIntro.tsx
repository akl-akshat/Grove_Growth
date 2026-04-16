"use client";

import React, { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import Link from 'next/link';

const FRAME_COUNT = 57;

const ACTIVITY_FEED = [
  { task: "Adobe Workshop", pts: "+250 PTS", time: "2h ago" },
  { task: "Spotify Social Post", pts: "+100 PTS", time: "Yesterday" },
  { task: "Nike Launch Event", pts: "+500 PTS", time: "2 days ago" },
];

export default function HeroIntro() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const canvasContainerRef = useRef<HTMLDivElement>(null);

  const [images, setImages] = useState<HTMLImageElement[]>([]);
  const [ready, setReady] = useState(false);

  // ── Preload all 57 frames ──────────────────────────────────────────────
  useEffect(() => {
    const loadedImages: HTMLImageElement[] = new Array(FRAME_COUNT);
    let loadedCount = 0;

    for (let i = 0; i < FRAME_COUNT; i++) {
      const img = new Image();
      const indexStr = i.toString().padStart(3, '0');
      img.src = `/frames/frame_${indexStr}.webp`;
      img.onload = () => {
        loadedImages[i] = img;
        loadedCount++;
        if (loadedCount === FRAME_COUNT) {
          setImages(loadedImages);
          setReady(true);
        }
      };
      img.onerror = () => {
        // Count error frames too so we don't hang forever
        loadedCount++;
        if (loadedCount === FRAME_COUNT) {
          setImages(loadedImages);
          setReady(true);
        }
      };
    }
  }, []);

  // ── Draw a single frame onto the canvas ───────────────────────────────
  const renderFrame = (index: number) => {
    if (!canvasRef.current || images.length === 0) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx || !canvas.parentElement) return;

    const img = images[Math.round(index)];
    if (!img) return;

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

  // ── Draw frame 0 as soon as images are ready ──────────────────────────
  useEffect(() => {
    if (ready) renderFrame(0);
  }, [ready]);

  // ── Handle canvas resize ──────────────────────────────────────────────
  useEffect(() => {
    const handleResize = () => renderFrame(0);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [images]);

  // ── Master cinematic timeline  ────────────────────────────────────────
  // Only runs after all 57 images are loaded — no scroll, pure time-based
  useGSAP(() => {
    if (!ready) return;

    // Set initial invisible states
    gsap.set('.hero-scanline',  { scaleX: 0, opacity: 0 });
    gsap.set('.hero-logo',      { opacity: 0, scale: 0.8, y: 10 });
    gsap.set(canvasContainerRef.current, { opacity: 0 });
    gsap.set('.hero-curtain-left',  { x: '0%' });
    gsap.set('.hero-curtain-right', { x: '0%' });
    gsap.set('.hero-text-col',  { opacity: 0, x: -50 });
    gsap.set('.hero-dashboard', { opacity: 0, y: 50, scale: 0.92 });
    gsap.set('.hero-label',     { opacity: 0, y: 14 });
    gsap.set('.hero-headline',  { opacity: 0, y: 22 });
    gsap.set('.hero-sub',       { opacity: 0, y: 14 });
    gsap.set('.hero-cta',       { opacity: 0, y: 14 });

    const tl = gsap.timeline({ delay: 0.2 });

    // ── PHASE 1: Logo flicker while canvas fades in ──────────────────────
    // Scanline flash
    tl.to('.hero-scanline', { scaleX: 1, opacity: 1, duration: 0.5, ease: 'power2.out' }, 0);
    tl.to('.hero-scanline', { opacity: 0, duration: 0.4, ease: 'power1.in' }, 0.5);

    // Logo materialises
    tl.to('.hero-logo', {
      keyframes: {
        "0%":   { opacity: 0,   scale: 0.8,  filter: "blur(6px)" },
        "35%":  { opacity: 1,   scale: 1.04, filter: "blur(0px)", color: "#ccff00" },
        "55%":  { opacity: 0.3, scale: 1.0,  filter: "blur(1px)" },
        "75%":  { opacity: 1,   scale: 1.02, filter: "blur(0px)", color: "#ccff00" },
        "100%": { opacity: 1,   scale: 1.0,  filter: "blur(0px)" }
      },
      duration: 1.2,
      ease: 'none'
    }, 0.1);

    // Canvas appears behind logo
    tl.to(canvasContainerRef.current, { opacity: 1, duration: 0.8, ease: 'power2.out' }, 0.5);

    // ── PHASE 2: Play all 57 frames as a smooth auto-animation ──────────
    // This is purely time-based — just like a video. No scroll at all.
    const frameObj = { frame: 0 };
    tl.to(frameObj, {
      frame: FRAME_COUNT - 1,
      duration: 3.5,          // Full trick sequence plays over 3.5 seconds
      ease: 'none',           // Linear frame progression = natural video playback
      onUpdate: () => renderFrame(frameObj.frame),
    }, 0.8);                  // Starts shortly after logo appears

    // ── PHASE 3: Logo chases skater & explodes ───────────────────────────
    // Logo sweeps right as skater finishes trick
    tl.to('.hero-logo', {
      x: '35vw', duration: 0.8, ease: 'power3.in'
    }, 3.5);
    
    // As the sequencer finishes (around 4.3s), the canvas massively scales up towards the camera
    tl.to(canvasContainerRef.current, {
      scale: 4.5, filter: 'blur(30px)', opacity: 0, duration: 1.4, ease: 'power3.inOut'
    }, 4.0);

    // The logo explodes in a blurry ghost effect
    tl.to('.hero-logo', {
      scale: 3.5, opacity: 0, filter: 'blur(40px)', duration: 0.8, ease: 'power2.in'
    }, 4.2);
    
    // ── PHASE 4: Dark Shockwave Climax ───────────────────────────────────
    // Expanding neon ring that provides an impact without blinding brightness
    tl.to('.hero-shockwave', { opacity: 1, duration: 0.1 }, 4.1);
    tl.to('.hero-shockwave', {
      scale: 350, // Massive expansion across screen
      borderWidth: '0px', // Fades into nothingness
      opacity: 0,
      duration: 1.5,
      ease: 'power4.out'
    }, 4.1);

    // ── PHASE 5: Hero Content Reveal ─────────────────────────────────────
    // Text + Dashboard staggered entrance right as the shockwave ripples out
    tl.to('.hero-text-col',  { opacity: 1, x: 0, duration: 0.8, ease: 'power3.out' }, 4.3);
    tl.to('.hero-label',     { opacity: 1, y: 0, duration: 0.6, ease: 'power2.out' }, 4.4);
    tl.to('.hero-headline',  { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out' }, 4.7);
    tl.to('.hero-sub',       { opacity: 1, y: 0, duration: 0.7, ease: 'power2.out' }, 5.3);
    tl.to('.hero-cta',       { opacity: 1, y: 0, duration: 0.7, ease: 'power2.out' }, 5.8);
    tl.to('.hero-dashboard', { opacity: 1, y: 0, scale: 1, duration: 1.2, ease: 'back.out(1.2)' }, 4.5);

  }, { dependencies: [ready], scope: containerRef });

  return (
    <section
      ref={containerRef}
      className="relative w-full h-screen bg-[#000000] overflow-hidden flex items-center"
    >
      {/* ── CINEMATIC SHOCKWAVE (replaces blinding flash) ────────────── */}
      <div className="hero-shockwave absolute left-1/2 top-1/2 w-[10px] h-[10px] rounded-full border-[10px] border-[#ccff00] z-50 pointer-events-none opacity-0 -translate-x-1/2 -translate-y-1/2 shadow-[0_0_60px_rgba(204,255,0,0.8)]" />

      {/* ── PHASES 1-3 OVERLAY: canvas + logo ─────────────────────────── */}
      <div className="absolute inset-0 z-40 pointer-events-none flex items-center justify-center">

        {/* 57-frame canvas — full-screen during intro */}
        <div
          ref={canvasContainerRef}
          className="absolute inset-0 flex items-center justify-center pt-20"
        >
          <canvas ref={canvasRef} className="w-full h-full object-cover" />
        </div>

        {/* Scanline flash */}
        <div
          className="hero-scanline absolute h-[2px] w-64 bg-primary shadow-[0_0_20px_rgba(204,255,0,0.8)]"
          style={{ transformOrigin: 'center' }}
        />

        {/* Logo — materialises at centre, chases skater, bursts */}
        <div className="hero-logo text-center select-none">
          <div className="text-6xl md:text-8xl font-black font-headline tracking-tighter uppercase drop-shadow-[0_0_24px_rgba(204,255,0,0.5)]">
            <span className="text-white">Grove</span>
            <span className="text-primary italic">Growth</span>
          </div>
        </div>

      </div>

      {/* ── HERO CONTENT — revealed when curtains split ──────────────── */}
      <div className="relative z-20 w-full h-full max-w-7xl mx-auto px-10 md:px-16 flex items-center pt-20">

        {/* Left: Text */}
        <div className="hero-text-col w-1/2 flex flex-col justify-center pr-[6%]">
          <span className="hero-label font-label uppercase tracking-[0.35em] text-primary text-xs mb-5 block">
            Engineered for Influence
          </span>
          <h1 className="hero-headline font-headline text-4xl md:text-6xl font-extrabold leading-[0.9] tracking-tight mb-6">
            Become a Campus{" "}
            <span className="italic text-primary block mt-2">Ambassador.</span>
            <span className="block mt-4 text-3xl text-[#e2e8f0]">
              Earn Points.<br />Unlock Rewards.
            </span>
          </h1>
          <p className="hero-sub text-[#94a3b8] text-base md:text-lg max-w-md mb-8 leading-relaxed font-body">
            Complete brand campaigns, earn points, climb leaderboards, and
            redeem exciting rewards — all in one high-performance platform.
          </p>
          <div className="hero-cta flex flex-wrap gap-4">
            <Link
              href="/register"
              className="bg-primary text-black font-bold px-7 py-3.5 rounded-full text-base hover:scale-105 active:scale-90 transition-transform flex items-center gap-2 shadow-[0_0_24px_rgba(204,255,0,0.3)]"
            >
              Register Now{" "}
              <span className="material-symbols-outlined">arrow_forward</span>
            </Link>
            <a
              href="#features"
              className="border border-[#333333] bg-[#121212]/60 backdrop-blur-md text-[#f5f6f8] font-bold px-7 py-3.5 rounded-full text-base hover:bg-[#1a1a1a] transition-colors"
            >
              Explore Brands
            </a>
          </div>
        </div>

        {/* Right: Dashboard */}
        <div className="w-1/2 h-full flex items-center justify-center pl-8">
          <div className="hero-dashboard relative w-full max-w-lg">
            <div className="absolute -inset-6 bg-primary/10 blur-[80px] rounded-full pointer-events-none" />

            <div className="bg-[#121212] border border-[#222222] p-4 rounded-[2rem] shadow-2xl rotate-1 hover:rotate-0 transition-transform duration-700 overflow-hidden relative">
              <div className="rounded-[1.5rem] w-full aspect-[16/10] bg-[#0d0d0d] border border-[#1a1a1a] overflow-hidden relative flex flex-col">
                {/* Browser top bar */}
                <div className="flex items-center gap-2 px-4 py-3 border-b border-[#1a1a1a] flex-shrink-0">
                  <div className="w-3 h-3 rounded-full bg-[#ff5f57]" />
                  <div className="w-3 h-3 rounded-full bg-[#febc2e]" />
                  <div className="w-3 h-3 rounded-full bg-[#28c840]" />
                  <span className="ml-3 text-[#444444] text-xs font-label tracking-widest uppercase">
                    Grove Growth Dashboard
                  </span>
                </div>
                {/* Dashboard body */}
                <div className="flex-1 p-4 grid grid-cols-2 gap-3">
                  <div className="col-span-2 bg-[#111111] rounded-xl p-4 border border-[#1e1e1e] flex items-center justify-between">
                    <div>
                      <p className="text-[10px] text-[#94a3b8] uppercase tracking-widest font-label mb-1">Total XP Earned</p>
                      <p className="text-2xl font-black font-headline text-primary">4,250 <span className="text-sm text-[#94a3b8] font-normal">pts</span></p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-[#94a3b8] uppercase tracking-widest font-label mb-1">Global Rank</p>
                      <p className="text-2xl font-black font-headline text-white">#42</p>
                    </div>
                  </div>
                  {ACTIVITY_FEED.map((item, i) => (
                    <div
                      key={i}
                      className={`${i === 0 ? 'col-span-2' : 'col-span-1'} bg-[#111111] rounded-xl p-3 border border-[#1e1e1e] flex items-center gap-3`}
                    >
                      <div className="w-7 h-7 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
                        <span className="material-symbols-outlined text-primary text-xs">check_circle</span>
                      </div>
                      <div className="overflow-hidden">
                        <p className="text-xs font-bold text-white truncate">{item.task}</p>
                        <p className="text-[9px] text-primary font-bold">{item.pts}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Floating badge */}
            <div className="absolute -bottom-5 -left-8 bg-[#121212] border border-primary/60 p-4 rounded-2xl shadow-[0_0_20px_rgba(204,255,0,0.2)] hidden md:block">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-primary flex items-center justify-center flex-shrink-0">
                  <span className="material-symbols-outlined text-black text-base">workspace_premium</span>
                </div>
                <div>
                  <p className="font-label text-[9px] text-primary tracking-widest uppercase">Gold Tier Unlocked</p>
                  <p className="font-headline font-bold text-white text-base">750 / 1000 XP</p>
                </div>
              </div>
              <div className="mt-3 h-1 bg-[#222222] rounded-full overflow-hidden">
                <div className="w-3/4 h-full bg-primary shadow-[0_0_8px_rgba(204,255,0,0.5)]" />
              </div>
            </div>
          </div>
        </div>

      </div>
    </section>
  );
}
