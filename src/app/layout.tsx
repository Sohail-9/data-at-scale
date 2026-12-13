import type { Metadata } from "next";
import { Inter, Space_Grotesk, JetBrains_Mono, Instrument_Serif } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import PlatformNavbar from "@/components/platform/Navbar";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  variable: "--font-instrument-serif",
  display: "swap",
  weight: "400",
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "DataScale | Interactive Visual Data Engineering",
  description:
    "Learn 26 core data engineering concepts across 6 modules through step-by-step animated diagrams: Parquet, Spark shuffles, CDC, Iceberg, dbt, and real-time pipelines.",
  keywords: [
    "data engineering",
    "system design",
    "parquet",
    "apache iceberg",
    "spark shuffle",
    "kafka cdc",
    "dbt incremental",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="scroll-smooth" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className={`${inter.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable} ${instrumentSerif.variable} antialiased min-h-screen bg-[#f2effa] text-[#241e38] font-sans`}
      >
        <PlatformNavbar />
        <main className="min-h-[calc(100vh-3.5rem)]">{children}</main>
        <footer className="mt-10 pb-6 px-4 sm:px-6 lg:px-8">
          <div className="clay-panel w-full px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#595075]">
            <div>
              <span className="font-bold text-[#241e38]">DataScale</span> — Visual Data
              Engineering (6 Modules · 26 Interactive Lessons)
            </div>
            <div className="text-center sm:text-right">
              Inspired by{" "}
              <a
                href="https://designed-to-scale.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#5b21b6] hover:underline"
              >
                Designed to Scale
              </a>{" "}
              by{" "}
              <a
                href="https://x.com/DilumSanjaya"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#5b21b6] hover:underline"
              >
                Dilum Sanjaya (@DilumSanjaya)
              </a>
            </div>
          </div>
        </footer>
        <Analytics />
      </body>
    </html>
  );
}
