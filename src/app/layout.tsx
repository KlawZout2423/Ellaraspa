import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { MOTION_SCRIPT, ScrollReveal } from "@/components/scroll-reveal";
import { siteUrl } from "@/lib/site";
import "./globals.css";

// Fonts are self-hosted (./fonts, from github.com/google/fonts, SIL OFL) so builds never
// depend on reaching Google Fonts. Cut down to Western characters, the cedi sign and
// arrows, so they stay light on mobile data.

// Headings, in a serif that sits well beside the owner's logo.
const cormorant = localFont({
  variable: "--font-cormorant",
  src: [
    { path: "./fonts/CormorantGaramond-Variable.woff2", weight: "300 600", style: "normal" },
    { path: "./fonts/CormorantGaramond-Italic-Variable.woff2", weight: "300 500", style: "italic" },
  ],
  fallback: ["Georgia", "serif"],
});

// Everything people read or act on, in the sans used on the owner's flyers.
const montserrat = localFont({
  variable: "--font-montserrat",
  src: "./fonts/Montserrat-Variable.woff2",
  weight: "300 700",
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

const description =
  "Massage therapy, facial treatments, body treatments, nail care, wellness and relaxation. Book your appointment online.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "Elara Spa & Wellness Center", template: "%s · Elara Spa & Wellness Center" },
  description,
  openGraph: {
    title: "Elara Spa & Wellness Center",
    description,
    siteName: "Elara Spa & Wellness Center",
    type: "website",
    locale: "en_GH",
  },
};

export const viewport: Viewport = {
  themeColor: "#4b6234",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${cormorant.variable} ${montserrat.variable} h-full antialiased`}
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
