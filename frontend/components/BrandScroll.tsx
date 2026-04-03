"use client";

import React, { useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';

gsap.registerPlugin(ScrollTrigger);

const BRANDS = ["Apple", "Red Bull", "The North Face", "Spotify", "Nike", "Adobe", "Lululemon", "Tesla", "Google", "Samsung", "Gymshark", "Vans"];

export default function BrandScroll() {
  const containerRef = useRef<HTMLElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useGSAP(() => {
    gsap.to(scrollRef.current, {
      // Moves it left based on scroll progress
      xPercent: -25,
      ease: "none",
      scrollTrigger: {
        trigger: containerRef.current,
        start: "top bottom", 
        end: "bottom top",
        scrub: 1.5,
      }
    });
  }, { scope: containerRef });

  // Triple concat so we never run out of visual brands during the shift
  const DISPLAY_BRANDS = [...BRANDS, ...BRANDS, ...BRANDS, ...BRANDS];

  return (
    <section ref={containerRef} className="py-16 bg-[#000000] border-y border-[#222222] overflow-hidden">
      <div ref={scrollRef} className="flex gap-16 whitespace-nowrap items-center px-8 w-max">
        {DISPLAY_BRANDS.map((brand, i) => (
          <span key={i} className="font-headline font-black text-5xl uppercase text-[#333333] shrink-0 select-none hover:text-primary transition-colors duration-500">
            {brand}
          </span>
        ))}
      </div>
    </section>
  );
}
