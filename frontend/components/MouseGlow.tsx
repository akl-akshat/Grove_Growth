"use client";

import { useEffect, useRef } from "react";

// Ring follows the cursor precisely (feels snappy)
// Blob follows with a CSS transition lag (the "linger/bend" feel)

export default function MouseGlow() {
  const ringRef = useRef<HTMLDivElement>(null);
  const blobRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ring = ringRef.current;
    const blob = blobRef.current;
    if (!ring || !blob) return;

    // Hide the system cursor site-wide
    document.documentElement.style.cursor = "none";

    const onMove = (e: MouseEvent) => {
      const { clientX: x, clientY: y } = e;
      // Ring: tight to the real cursor
      ring.style.transform = `translate(${x - 16}px, ${y - 16}px)`;
      // Blob: CSS transition on the element handles the lag
      blob.style.transform = `translate(${x - 150}px, ${y - 150}px)`;
    };

    window.addEventListener("mousemove", onMove, { passive: true });

    return () => {
      window.removeEventListener("mousemove", onMove);
      document.documentElement.style.cursor = "";
    };
  }, []);

  return (
    <>
      {/* ── Outer glow blob — follows with lag via CSS transition ── */}
      <div
        ref={blobRef}
        aria-hidden
        style={{
          position:      "fixed",
          top:           0,
          left:          0,
          width:         "300px",
          height:        "300px",
          borderRadius:  "50%",
          pointerEvents: "none",
          zIndex:        9990,
          background:
            "radial-gradient(circle, rgba(204,255,0,0.07) 0%, rgba(204,255,0,0.025) 45%, transparent 70%)",
          mixBlendMode:  "screen",
          /* CSS transition = free GPU-interpolated lag, zero JS cost */
          transition:    "transform 0.18s cubic-bezier(0.22, 1, 0.36, 1)",
          willChange:    "transform",
        }}
      />

      {/* ── Neon ring — tight custom cursor replacement ── */}
      <div
        ref={ringRef}
        aria-hidden
        style={{
          position:      "fixed",
          top:           0,
          left:          0,
          width:         "32px",
          height:        "32px",
          borderRadius:  "50%",
          pointerEvents: "none",
          zIndex:        9999,
          border:        "1.5px solid rgba(204,255,0,0.75)",
          boxShadow:
            "0 0 8px rgba(204,255,0,0.5), 0 0 20px rgba(204,255,0,0.15), inset 0 0 6px rgba(204,255,0,0.1)",
          backdropFilter: "blur(2px) brightness(1.25) saturate(2.5)",
          WebkitBackdropFilter: "blur(2px) brightness(1.25) saturate(2.5)",
          willChange:    "transform",
        }}
      />
    </>
  );
}
