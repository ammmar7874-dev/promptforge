import type { Metadata } from "next";
import { Archivo_Black, Inter_Tight, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";

const display = Archivo_Black({ subsets: ["latin"], weight: "400", variable: "--font-display" });
const sans = Inter_Tight({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-sans" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500", "700"], variable: "--font-mono" });

export const metadata: Metadata = {
  title: "PromptForge — PROMPT / FORGE / PROVE",
  description: "Swiss-poster prompt engineering studio: versioned prompts with diffs, live free AI playground, datasets, eval runs scored on real outputs, traces. No key needed, $0 to start.",
  icons: { icon: "/logo.png", apple: "/logo.png" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${sans.variable} ${mono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
