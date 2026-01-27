'use client';

import Link from 'next/link';
import { useState } from 'react';
import RejectionBadge from './RejectionBadge';

export default function NavBar() {
  const [operationsOpen, setOperationsOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);

  return (
    <nav className="bg-gradient-to-r from-blue-900 to-blue-700 text-white shadow-lg">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-14">
          {/* Logo and Brand */}
          <Link href="/" className="flex items-center space-x-2">
            <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center">
              <span className="text-blue-900 font-bold text-lg">P</span>
            </div>
            <span className="font-bold text-base hidden sm:block">Pryzma SRE</span>
          </Link>

          {/* Navigation Links - Consolidated */}
          <div className="flex items-center space-x-1">
            <Link
              href="/"
              className="px-3 py-1.5 rounded text-sm font-medium hover:bg-blue-800 transition-colors"
            >
              Dashboard
            </Link>
            <Link
              href="/admission"
              className="px-3 py-1.5 rounded text-sm font-medium hover:bg-blue-800 transition-colors"
            >
              Admission
            </Link>
            <Link
              href="/batches"
              className="px-3 py-1.5 rounded text-sm font-medium hover:bg-blue-800 transition-colors"
            >
              Batches
            </Link>
            <Link
              href="/rejections"
              className="px-3 py-1.5 rounded text-sm font-medium bg-red-600 hover:bg-red-700 transition-colors flex items-center gap-1"
            >
              Rejections
              <RejectionBadge />
            </Link>
            <Link
              href="/ai-monitor"
              className="px-3 py-1.5 rounded text-sm font-medium bg-purple-600 hover:bg-purple-700 transition-colors flex items-center gap-1"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
              </svg>
              AI Monitor
            </Link>

            {/* Operations Dropdown */}
            <div className="relative">
              <button
                onClick={() => { setOperationsOpen(!operationsOpen); setAdminOpen(false); }}
                onBlur={() => setTimeout(() => setOperationsOpen(false), 150)}
                className="px-3 py-1.5 rounded text-sm font-medium bg-blue-600 hover:bg-blue-500 transition-colors flex items-center gap-1"
              >
                Operations
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              {operationsOpen && (
                <div className="absolute right-0 mt-1 w-40 bg-white rounded-md shadow-lg z-50">
                  <Link href="/pipeline" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                    Pipeline
                  </Link>
                  <Link href="/scheduler" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                    Scheduler
                  </Link>
                  <Link href="/mirth" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                    Mirth Connect
                  </Link>
                </div>
              )}
            </div>

            {/* Admin Dropdown */}
            <div className="relative">
              <button
                onClick={() => { setAdminOpen(!adminOpen); setOperationsOpen(false); }}
                onBlur={() => setTimeout(() => setAdminOpen(false), 150)}
                className="px-3 py-1.5 rounded text-sm font-medium bg-gray-600 hover:bg-gray-500 transition-colors flex items-center gap-1"
              >
                Admin
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                </svg>
              </button>
              {adminOpen && (
                <div className="absolute right-0 mt-1 w-48 bg-white rounded-md shadow-lg z-50">
                  <Link href="/architecture" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                    System Architecture
                  </Link>
                  <Link href="/database" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                    Database Schema
                  </Link>
                  <Link href="/api-docs" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                    API Reference
                  </Link>
                  <Link href="/ai-admin" className="block px-4 py-2 text-sm text-purple-700 hover:bg-purple-50 font-medium">
                    🤖 AI Administration
                  </Link>
                  <div className="border-t border-gray-100 my-1"></div>
                  <Link href="/spec-manager" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                    Spec Manager
                  </Link>
                  <Link href="/help" className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100">
                    Help / Docs
                  </Link>
                </div>
              )}
            </div>
          </div>

          {/* Agency Badge */}
          <div className="bg-blue-800 px-2 py-1 rounded text-xs font-medium hidden sm:block">
            27A
          </div>
        </div>
      </div>
    </nav>
  );
}
