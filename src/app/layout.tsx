import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { MOTION_SCRIPT, ScrollReveal } from "@/components/scroll-reveal";
import "./globals.css";

// Fonts are self-hosted (./fonts, from github.com/google/fonts, SIL OFL) so builds never
// depend on reaching Google Fonts. Manrope has no cedi sign (₵); browsers take that one
// glyph from the system font.

// Headings: DM Serif Display ships a single weight (400) plus italic.
const dmSerif = localFont({
  variable: "--font-dm-serif",
  src: [
    { path: "./fonts/DMSerifDisplay-Regular.ttf", weight: "400", style: "normal" },
    { path: "./fonts/DMSerifDisplay-Italic.ttf", weight: "400", style: "italic" },
  ],
  fallback: ["Georgia", "serif"],
});

// Everything people read or act on: navigation, descriptions, prices, forms, buttons.
const manrope = localFont({
  variable: "--font-manrope",
  src: "./fonts/Manrope-Variable.ttf",
  weight: "200 800",
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

export const metadata: Metadata = {
  title: { default: "Elara Spa", template: "%s · Elara Spa" },
  description: "Massages, facials and body treatments. Book your appointment online.",
};

export const viewport: Viewport = {
  themeColor: "#1f3d2b",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${dmSerif.variable} ${manrope.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: MOTION_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col font-sans">
        {children}
        <ScrollReveal />
      </body>
    </html>
  );
}
