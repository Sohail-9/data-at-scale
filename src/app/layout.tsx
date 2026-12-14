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
  metadataBase: new URL("https://data-at-scale-dun.vercel.app"),
  title: "Data at Scale | Interactive Visual Data Engineering",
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
  openGraph: {
    title: "Data at Scale | Interactive Visual Data Engineering",
    description:
      "26 interactive data engineering lessons, production blueprints, cheatsheets, and scenario practice.",
    url: "https://data-at-scale-dun.vercel.app",
    siteName: "Data at Scale",
    images: [{ url: "/og.jpg", width: 1200, height: 675, alt: "Data at Scale" }],
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Data at Scale | Interactive Visual Data Engineering",
    description:
      "26 interactive data engineering lessons, production blueprints, cheatsheets, and scenario practice.",
    images: ["/og.jpg"],
  },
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
        className={`${inter.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable} ${instrumentSerif.variable} antialiased min-h-screen bg-[#f4f1ea] text-[#241e38] font-sans`}
      >
        <PlatformNavbar />
        <main className="min-h-[calc(100vh-7rem)]">{children}</main>
        <footer className="mt-4 pb-4 px-4 sm:px-6 lg:px-8">
          <div className="clay-panel w-full px-5 py-2.5 flex items-center justify-center sm:justify-start text-[11px] text-[#595075]">
            <div>
              <span className="font-bold text-[#241e38]">DataScale</span> — Visual Data
              Engineering (6 Modules · 26 Interactive Lessons)
            </div>
          </div>
        </footer>
        <Analytics />
      </body>
    </html>
  );
}
