"use client";

import React, { useRef, useEffect } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger);

const BRANDS = ["Apple", "Red Bull", "The North Face", "Spotify", "Nike", "Adobe", "Lululemon", "Tesla", "Google", "Samsung", "Gymshark", "Vans"];

export default function BrandScroll() {
  const containerRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const singleBlockRef = useRef<HTMLDivElement>(null);

  // 1. Pure constant-speed marquee with NO scroll influence
  useEffect(() => {
    let animationFrameId: number;
    let offset = 0;

    const render = () => {
      offset += 1.5; // Constant revolving velocity

      const blockWidth = singleBlockRef.current?.clientWidth || 0;
      if (blockWidth > 0 && scrollRef.current) {
        if (offset >= blockWidth) {
          offset -= blockWidth;
        } 
        scrollRef.current.style.transform = `translate3d(-${offset}px, 0, 0)`;
      }

      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);

    return () => cancelAnimationFrame(animationFrameId);
  }, []);

  // 2. Scroll-triggered Neon Lines & Section Pinning
  useGSAP(() => {
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: containerRef.current,
        start: "center center", 
        end: "+=150%", // The amount of vertical scroll required to draw the lines
        pin: true,
        scrub: 1,
      }
    });

    tl.fromTo(".neon-line", 
      { scaleX: 0, transformOrigin: "left center" }, 
      { scaleX: 1, ease: "none" }
    );
  }, { scope: containerRef });

  return (
    <section ref={containerRef} className="relative py-16 bg-[#000000] overflow-hidden flex flex-col justify-center">
      
      {/* Top Neon Path Background Line (Faint) */}
      <div className="absolute top-0 left-0 w-full h-[2px] bg-[#222222]" />
      {/* Top Neon Scroll Line (Active) */}
      <div className="neon-line absolute top-0 left-0 w-full h-[2px] bg-primary shadow-[0_0_15px_rgba(204,255,0,0.6)] z-10" />

      <div 
        ref={scrollRef} 
        className="flex w-max items-center"
      >
        {[0, 1, 2, 3].map((blockIndex) => (
          <div 
            key={blockIndex} 
            ref={blockIndex === 0 ? singleBlockRef : null} 
            className="flex gap-16 px-8 items-center shrink-0 w-max"
          >
            {BRANDS.map((brand, i) => (
              <span 
                key={i} 
                className="font-headline font-black text-5xl md:text-6xl uppercase text-[#222222] shrink-0 select-none hover:text-primary transition-colors duration-500"
              >
                {brand}
              </span>
            ))}
          </div>
        ))}
      </div>

      {/* Bottom Neon Path Background Line (Faint) */}
      <div className="absolute bottom-0 left-0 w-full h-[2px] bg-[#222222]" />
      {/* Bottom Neon Scroll Line (Active) */}
      <div className="neon-line absolute bottom-0 left-0 w-full h-[2px] bg-primary shadow-[0_0_15px_rgba(204,255,0,0.6)] z-10" />

    </section>
  );
}
