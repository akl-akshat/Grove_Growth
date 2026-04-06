"use client";

import Link from "next/link";
import React, { useRef, useState, useEffect } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

const NAV_LINKS = [
  { label: "Process", href: "#process" },
  { label: "Features", href: "#features" },
  { label: "Ambassadors", href: "#ambassadors" },
  { label: "Impact", href: "#impact" },
];

export default function Navbar() {
  const containerRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  
  const [activeHash, setActiveHash] = useState("#process");
  const [hoverHash, setHoverHash] = useState<string | null>(null);

  // ScrollSpy Logic inside ScrollTrigger (Replaces highly variable IntersectionObserver)
  useGSAP(() => {
    // Wait a brief tick to ensure DOM is fully hydrated for ScrollTrigger bounds calculation
    setTimeout(() => {
      NAV_LINKS.forEach(link => {
         const sectionId = link.href; // e.g. "#process"
         const el = document.querySelector(sectionId);
         if (el) {
             ScrollTrigger.create({
                 trigger: el,
                 start: "top center", // Trigger when top of section hits middle of viewport
                 end: "bottom center", // Untrigger when bottom passes middle
                 onToggle: (self) => {
                     // When this section becomes active in the viewport, update hash
                     if (self.isActive) {
                        setActiveHash(sectionId);
                     }
                 }
             });
         }
      });
      ScrollTrigger.refresh();
    }, 100);
  }, []);

  // Sync Pill Position to current state
  useEffect(() => {
    if (!containerRef.current || !pillRef.current) return;
    
    // The target is the hovered link if present, else the active section link
    const targetHash = hoverHash !== null ? hoverHash : activeHash;
    const allLinks = Array.from(containerRef.current.querySelectorAll('.nav-link')) as HTMLElement[];
    const targetLink = allLinks.find(el => el.getAttribute('href') === targetHash) || allLinks[0];

    if (targetLink) {
        const containerRect = containerRef.current.getBoundingClientRect();
        const linkRect = targetLink.getBoundingClientRect();
        
        gsap.to(pillRef.current, {
            x: linkRect.left - containerRect.left,
            width: linkRect.width,
            opacity: 1,
            duration: 0.4,
            ease: "power3.out",
            overwrite: "auto"
        });

        // Colorize all links depending on if they are the target
        allLinks.forEach((link) => {
           const isTarget = link === targetLink;
           gsap.to(link, { 
             color: isTarget ? "#ffffff" : "#94a3b8", 
             fontWeight: isTarget ? "700" : "500", 
             duration: 0.3,
             overwrite: "auto"
           });
        });
    }
  }, [activeHash, hoverHash]);

  return (
    <nav className="fixed top-0 w-full z-50 bg-[#080808]/80 backdrop-blur-xl border-b border-[#222222] shadow-[0_0_20px_rgba(204,255,0,0.05)]">
      <div className="flex justify-between items-center px-8 h-20 w-full max-w-7xl mx-auto font-headline tracking-tight">
        <div className="text-xl font-black tracking-tighter text-primary uppercase">
          Grove Growth
        </div>
        
        {/* Dynamic Nav Links with Sliding Green Frosted Glass */}
        <div 
          ref={containerRef}
          className="hidden md:flex items-center relative py-2 px-2"
          onMouseLeave={() => setHoverHash(null)} // Reset back to scroll active section
        >
          {/* Sliding Green Frosted Glass Pill */}
          <div 
            ref={pillRef}
            className="absolute left-0 top-0 h-full bg-primary/20 backdrop-blur-md rounded-full border border-primary/50 z-0 opacity-1 pointer-events-none shadow-[0_0_15px_rgba(204,255,0,0.4)]"
          />
          
          {NAV_LINKS.map((link) => (
            <a
              key={link.label}
              href={link.href}
              className="nav-link relative z-10 px-5 py-2 font-medium transition-none flex items-center justify-center text-sm text-[#94a3b8]"
              onMouseEnter={() => setHoverHash(link.href)}
            >
              {link.label}
            </a>
          ))}
        </div>

        <div className="flex gap-4 items-center">
          <Link href="/login" className="text-[#94a3b8] hover:text-white font-medium px-4 py-2 transition-all">Login</Link>
          <Link href="/register" className="bg-primary text-black font-bold px-6 py-2.5 rounded-full hover:scale-95 active:scale-90 transition-transform">
            Register
          </Link>
        </div>
      </div>
    </nav>
  );
}
