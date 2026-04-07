import type { Metadata } from "next";
import {
  Inter,
  Plus_Jakarta_Sans,
  Space_Grotesk,
  Bricolage_Grotesque,
} from "next/font/google";
import "./globals.css";
import Providers from "./providers";
import GlobalSkateboardScroller from "@/components/GlobalSkateboardScroller";

// Material Symbols is not available via next/font — load via link tag below

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "700", "800"],
});

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  display: "swap",
  weight: ["300", "400", "700"],
});

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  display: "swap",
  weight: ["400", "600", "800"],
});

export const metadata: Metadata = {
  title: "Grove Growth — Ambassador Program",
  description:
    "Become a Campus Ambassador. Complete brand campaigns, earn points, climb leaderboards, and unlock rewards.",
  keywords: ["ambassador", "campus", "brands", "rewards", "student"],
  openGraph: {
    title: "Grove Growth Ambassador Program",
    description: "Earn while you represent top brands on your campus.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${plusJakarta.variable} ${spaceGrotesk.variable} ${bricolage.variable} dark`}
    >
      <head>
        {/* Material Symbols Outlined — required for all icon usage across the app */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=block"
        />
      </head>
      <body suppressHydrationWarning className="min-h-screen bg-[#080808] text-[#f5f6f8] antialiased">
        <GlobalSkateboardScroller />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
