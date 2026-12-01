import type { Metadata, Viewport } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import "./globals.css";

// next/font downloads these at build time and serves them from our own domain,
// so visitors' browsers never contact Google. Each sets a CSS variable that
// globals.css maps to Tailwind's font-sans / font-display.
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: {
    // Pages set their own title, e.g. "Films" → "Films · London Cinema".
    template: "%s · London Cinema",
    default: "London Cinema",
  },
  description:
    "Showtimes across London's cinemas, from the big chains to the independents.",
  applicationName: "London Cinema",
  // Defaults for link previews (WhatsApp, Slack, social media). Pages
  // override title and description. Absolute URLs (metadataBase, sitemap)
  // need the production domain, so they come with deployment.
  openGraph: {
    siteName: "London Cinema",
    locale: "en_GB",
    type: "website",
  },
  twitter: { card: "summary" },
};

export const viewport: Viewport = {
  themeColor: "#101114",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: the script below adds a class to <html>
    // before React hydrates (this element only; children are still checked).
    <html
      lang="en-GB"
      className={`${inter.variable} ${playfair.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Progressive enhancement: marks the page as having JavaScript
            before it's painted. Without JavaScript nothing is collapsed or
            hidden (see "js" in globals.css). */}
        <script
          dangerouslySetInnerHTML={{
            __html: "document.documentElement.classList.add('js')",
          }}
        />
      </head>
      <body className="flex min-h-dvh flex-col">
        {/* First stop for keyboard users: jump past the header and navigation.
            Invisible until focused. */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-gold focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-background"
        >
          Skip to content
        </a>
        <SiteHeader />
        {/* tabIndex -1 lets the skip link move focus here. */}
        <main id="main-content" tabIndex={-1} className="flex-1 outline-none">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
