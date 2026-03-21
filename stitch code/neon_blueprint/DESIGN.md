# Neon Blueprint Design System

### 1. Overview & Creative North Star
**Creative North Star: "The Architectural Pulse"**
Neon Blueprint is a design system that marries the raw, structural energy of brutalism with high-performance digital aesthetics. It is defined by its high-contrast, "ink-trap" typography and a signature neon accent that cuts through deep monochromatic voids. The system intentionally breaks the standard 12-column grid to favor "Bento" layouts and asymmetric shifts that guide the user's eye through a rhythmic, editorial flow rather than a predictable template.

### 2. Colors
The palette is built on a foundation of absolute blacks and deep grays, providing a high-performance stage for the primary neon lime (#ccff00).

*   **Primary (Neon Lime):** Reserved for high-priority CTAs, status indicators, and critical brand moments.
*   **Secondary/Tertiary:** Utilized as monochromatic stabilizers (Black/White/Slate) to ensure the neon remains impactful and does not fatigue the eye.
*   **The "No-Line" Rule:** Sectioning is achieved through color blocks (#080808 vs #121212) rather than 1px borders. If a boundary is required for a card, use a subtle 1px border (#222) that only activates or glows on interaction.
*   **Surface Hierarchy:** 
    *   `Surface Container`: #121212 (The default card background).
    *   `Surface Container High`: #1a1a1a (Used for nested elements or hover states).
*   **Glass & Gradient:** Use background blurs (80% opacity) for navigation bars to maintain context of the underlying "Pulse" (subtle radial glows).

### 3. Typography
The system employs a high-contrast pairing of a "Display" face for impact and a "Sans" face for utility.

*   **Display (Bricolage Grotesque/Plus Jakarta Sans):** Used for headlines (H1-H3). Characterized by tight tracking and aggressive scaling. 
    *   *Scale Truths:* 3.75rem (H1), 3rem (H2), 2.25rem (H3).
*   **Body (Inter):** Used for all long-form content and UI labels. 
    *   *Scale Truths:* 1.125rem (Lg Body), 0.875rem (Standard).
*   **Labels (Space Grotesk):** All-caps, wide tracking (0.1em - 0.3em) for technical metadata and "eyebrow" text (0.75rem).
*   **The Italic Shift:** Use italics within display headlines to emphasize "action" or "transformation" words (e.g., "ACCELERATE YOUR *JOURNEY*").

### 4. Elevation & Depth
Depth is perceived through luminosity rather than traditional drop shadows.

*   **The Layering Principle:** Stacking #080808 (Background) → #121212 (Card) → #1a1a1a (Inner Element).
*   **Ambient Shadows:** Use the "Neon Glow" for interactive elements. 
    *   *Ground Truth Value:* `0 0 20px rgba(204, 255, 0, 0.15)`.
*   **The "Ghost Border":** For inactive states, use a 1px border at #222. On hover, this border transitions to the primary neon color or increases in luminosity.
*   **Backdrop Blur:** Use 12px - 20px blurs for floating menus to create a "frosted tech" feel.

### 5. Components
*   **Bento Cards:** Large radius (1rem - 1.5rem) containers with inner padding of 2rem. Content should be pinned to corners to emphasize the "grid-less" feel.
*   **Buttons:** 
    *   *Primary:* Pill-shaped, #ccff00 background, black text, 1.125rem font size.
    *   *Ghost:* 1px border white/10%, backdrop blur, white text.
*   **Badges:** Tiny uppercase labels with a pulsing dot indicator (animate-ping) to denote "live" or "active" statuses.
*   **Avatars:** Circular with a 2px primary neon border to denote "Elite" or "Active" status.

### 6. Do's and Don'ts
*   **Do:** Use extreme scale differences between headlines and subtext.
*   **Do:** Use uppercase tracking for metadata to create a "technical blueprint" aesthetic.
*   **Don't:** Use standard blue for links; all interactive highlights must be the primary neon color.
*   **Don't:** Use drop shadows on text. If readability is an issue, increase the background-dim or use a subtle text-stroke.
*   **Do:** Ensure the primary neon (#ccff00) is always paired with high-contrast dark backgrounds for WCAG AA accessibility compliance.