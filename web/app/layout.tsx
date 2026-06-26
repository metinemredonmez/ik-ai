import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { ConsentBanner } from "@/components/app/consent";
import "./globals.css";

const geistSans = Geist({ variable: "--font-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "İK-AI — Eşleş, görüş, işe başla",
  description: "Çift taraflı, açıklanabilir AI iş eşleştirme platformu.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="tr" className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {children}
        <ConsentBanner />
        <Toaster richColors position="top-center" />
      </body>
    </html>
  );
}
