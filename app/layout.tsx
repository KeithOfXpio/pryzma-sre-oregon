import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import NavBar from "@/components/NavBar";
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
  description: "Virginia DBHDS State Reporting POC Demo - Fairfax CSB (23A)",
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
          {/* Navigation Header */}
          <NavBar />

          {/* Main Content */}
          <main className="min-h-screen">
            {children}
          </main>

          {/* Footer */}
          <footer className="bg-gray-800 text-gray-200 py-4 mt-8">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col sm:flex-row justify-between items-center text-sm">
                <div>
                  Pryzma State Reporting Engine POC - Virginia DBHDS ADT Submission
                </div>
                <div className="flex items-center space-x-4 mt-2 sm:mt-0">
                  <span>HL7 v2.8</span>
                  <span>|</span>
                  <span>Agency: 23A</span>
                  <span>|</span>
                  <span>NextGen Mirth</span>
                </div>
              </div>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
