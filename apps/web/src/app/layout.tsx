import type { Metadata } from "next";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { SmoothScroll } from "@/components/SmoothScroll";
import { SystemNotice } from "@/components/SystemNotice";
import { LanguageProvider } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "ERLANG SHEN — Creative Film For You",
  description:
    "Every film already holds its story. ERLANG SHEN finds it, scripts it and gives it a voice.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" data-scroll-behavior="smooth">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Exo+2:wght@400;500;600;700&family=Geist+Mono:wght@400;500;600&family=Michroma&family=Space+Grotesk:wght@400;500;600;700&display=swap"
        />
      </head>
      <body className="min-h-screen bg-black text-white antialiased selection:bg-white selection:text-black">
        <LanguageProvider>
          <SmoothScroll />
          <Navbar />
          <main>{children}</main>
          <Footer />
          <SystemNotice />
        </LanguageProvider>
      </body>
    </html>
  );
}
