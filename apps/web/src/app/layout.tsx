import type { Metadata } from "next";
import { Exo_2, Geist_Mono, Michroma, Space_Grotesk } from "next/font/google";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-grotesk",
});
const exo2 = Exo_2({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-eurostile",
});
const michroma = Michroma({
  subsets: ["latin"],
  weight: ["400"],
  variable: "--font-extended",
});
const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  title: "ERLANG SHEN — Creative Film For You",
  description:
    "Every film already holds its story. ERLANG SHEN finds it, scripts it and gives it a voice.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="vi"
      className={`${spaceGrotesk.variable} ${exo2.variable} ${michroma.variable} ${geistMono.variable}`}
    >
      <body className="min-h-screen bg-black text-white antialiased selection:bg-white selection:text-black">
        <Navbar />
        <main>{children}</main>
        <Footer />
      </body>
    </html>
  );
}
