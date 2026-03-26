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
