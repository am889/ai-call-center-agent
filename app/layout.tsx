import "./globals.css";
import type { Metadata } from "next";
import { StoreProvider } from "@/components/store";

export const metadata: Metadata = {
  title: "SawtDesk AI — voice call center agent in Egyptian Arabic & English",
  description:
    "An AI call center platform: a voice agent that speaks Egyptian Arabic and English, runs workflows and APIs, answers from a knowledge base, opens tickets, books callbacks, records calls and hands off to a human.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600;700&family=Space+Grotesk:wght@400;500;700&family=Noto+Sans+Arabic:wght@400;600&display=swap" rel="stylesheet" />
      </head>
      <body><StoreProvider>{children}</StoreProvider></body>
    </html>
  );
}
