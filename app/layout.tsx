import type { Metadata } from "next";
import localFont from "next/font/local";
import Link from "next/link";
import "./globals.css";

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
  description: "Virginia DBHDS State Reporting POC Demo - Fairfax CSB (27A)",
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
        {/* Navigation Header */}
        <nav className="bg-gradient-to-r from-blue-900 to-blue-700 text-white shadow-lg">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between h-16">
              {/* Logo and Brand */}
              <div className="flex items-center">
                <Link href="/" className="flex items-center space-x-3">
                  <div className="w-10 h-10 bg-white rounded-lg flex items-center justify-center">
                    <span className="text-blue-900 font-bold text-xl">P</span>
                  </div>
                  <div>
                    <div className="font-bold text-lg">Pryzma SRE</div>
                    <div className="text-xs text-blue-200">State Reporting Engine</div>
                  </div>
                </Link>
              </div>

              {/* Navigation Links */}
              <div className="hidden md:flex items-center space-x-4">
                <Link
                  href="/"
                  className="px-3 py-2 rounded-md text-sm font-medium hover:bg-blue-800 transition-colors"
                >
                  Dashboard
                </Link>
                <Link
                  href="/admission"
                  className="px-3 py-2 rounded-md text-sm font-medium hover:bg-blue-800 transition-colors"
                >
                  CSB Admission
                </Link>
                <Link
                  href="/pipeline"
                  className="px-3 py-2 rounded-md text-sm font-medium hover:bg-blue-800 transition-colors"
                >
                  Pipeline
                </Link>
                <Link
                  href="/batches"
                  className="px-3 py-2 rounded-md text-sm font-medium hover:bg-blue-800 transition-colors"
                >
                  Batches
                </Link>
                <Link
                  href="/rejections"
                  className="px-3 py-2 rounded-md text-sm font-bold bg-red-600 hover:bg-red-700 transition-colors"
                >
                  Rejections
                </Link>
                <Link
                  href="/mirth"
                  className="px-3 py-2 rounded-md text-sm font-bold bg-orange-600 hover:bg-orange-700 transition-colors"
                >
                  Mirth Connect
                </Link>
                <Link
                  href="/help"
                  className="px-3 py-2 rounded-md text-sm font-medium bg-green-600 hover:bg-green-700 transition-colors"
                >
                  Help / Docs
                </Link>
                <Link
                  href="/spec-manager"
                  className="px-3 py-2 rounded-md text-sm font-bold bg-purple-600 hover:bg-purple-700 transition-colors"
                >
                  Spec Manager
                </Link>
              </div>

              {/* Agency Badge */}
              <div className="flex items-center space-x-2">
                <div className="bg-blue-800 px-3 py-1 rounded-full text-xs font-medium">
                  Fairfax CSB (27A)
                </div>
                <div className="hidden sm:block text-xs text-blue-200">
                  DBHDS Demo
                </div>
              </div>
            </div>
          </div>
        </nav>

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
                <span>Agency: 27A</span>
                <span>|</span>
                <span>Mirth Connect</span>
              </div>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
