import type { Metadata } from "next";
import {
  Inter,
  Plus_Jakarta_Sans,
  Space_Grotesk,
  Bricolage_Grotesque,
} from "next/font/google";
import "./globals.css";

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
      <body className="min-h-screen bg-[#080808] text-[#f5f6f8] antialiased">
        {children}
      </body>
    </html>
  );
}
