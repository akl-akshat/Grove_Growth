"use client";

import React, { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

export default function GlobalSkateboardScroller() {
  const scrollerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    let frameId: number;

    const updatePosition = () => {
      const scroller = scrollerRef.current;
      if (!scroller) return;

      const scrollY = window.scrollY;
      const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
      
      // Calculate scroll progress from 0 to 1
      const progress = maxScroll > 0 ? Math.min(1, Math.max(0, scrollY / maxScroll)) : 0;
      
      // Calculate how far down the screen it can travel (subtracting its own height)
      const availableHeight = window.innerHeight - scroller.offsetHeight - 32; // 32px accounts for top/bottom padding
      
      const yPos = progress * availableHeight;
      
      scroller.style.transform = `translate3d(0, ${yPos}px, 0)`;
    };

    const onScroll = () => {
      cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(updatePosition);
    };

    // Run once on mount and also when window completely resolves dynamic layouts
    updatePosition();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', updatePosition);
    
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', updatePosition);
      cancelAnimationFrame(frameId);
    };
  }, []);

  return (
    <div 
      className="fixed right-4 top-4 w-12 h-12 z-[100] pointer-events-none drop-shadow-[0_0_15px_rgba(204,255,0,0.6)] mix-blend-screen"
      ref={scrollerRef}
    >
      <img 
        src="/assets/neon_skateboard.png" 
        alt="Scroll Indicator" 
        className="w-full h-full object-contain rotate-90"
      />
    </div>
  );
}
