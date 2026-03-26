import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import NavBar from "@/components/NavBar";
import FooterBar from "@/components/FooterBar";
import Providers from "@/components/Providers";

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});

export const metadata: Metadata = {
  title: "Pryzma SRE - State Reporting Engine",
  description: "State Reporting Engine - Multi-Agency Platform",
};

/* Layout strategy: h-screen + overflow-hidden on the outer div locks the
 * viewport so the header and footer never scroll off-screen.  Only <main>
 * gets overflow-y-auto, making it the sole scrollable region.
 *
 * This replaced the earlier min-h-screen approach, which allowed the body
 * to grow taller than the viewport and caused the footer to push below
 * the fold on long pages.  With this pattern, every page — regardless of
 * content length — keeps the nav pinned at the top and footer at the
 * bottom without any position:fixed hacks that interfere with z-index
 * stacking of dropdowns and drawers.
 *
 * To reuse: wrap your shell in `flex flex-col h-screen overflow-hidden`,
 * mark header/footer `shrink-0`, and give the content area `flex-1
 * overflow-y-auto`. */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-gray-50`}
      >
        <Providers>
          <div className="flex flex-col h-screen overflow-hidden">
            {/* Navigation Header — always visible, never collapses */}
            <div className="shrink-0">
              <NavBar />
            </div>

            {/* Main Content — only scrollable area */}
            <main className="flex-1 overflow-y-auto">
              {children}
            </main>

            {/* Footer — always visible, never collapses */}
            <div className="shrink-0">
              <FooterBar />
            </div>
          </div>
        </Providers>
      </body>
    </html>
  );
}
